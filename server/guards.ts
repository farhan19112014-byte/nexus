/**
 * Backend safety layers that sit beside the existing ones (security headers, host / origin checks, per-minute rate
 * limits, daily budgets, body-size limits, zod validation):
 *
 *  1. fence()            user and file text sent to a model is wrapped as DATA; tag look-alikes, control characters and
 *                        bidirectional overrides that could disguise or escape the wrapper are removed.
 *  2. workGate()         heavy routes (file building, transcription, AI tasks) run a bounded number at a time, overall
 *                        and per visitor, so a burst of large exports cannot exhaust a small server's memory.
 *  3. LoadShedder        when the event loop is badly delayed (the server is overloaded), heavy routes answer
 *                        "busy, retry" instead of queueing more work; light routes (health, status) keep working.
 *  4. featureSwitch()    DISABLED_FEATURES=create,transcribe… turns whole route groups off without a redeploy of code.
 *  5. hardenHttpServer() slow-client and idle limits on the Node HTTP server itself.
 *  6. processGuards()    a stray promise rejection is logged instead of crashing; SIGTERM closes gracefully.
 */
import type { NextFunction, Request, Response } from 'express';
import type { Server } from 'node:http';
import { monitorEventLoopDelay, type IntervalHistogram } from 'node:perf_hooks';
import { visitorOf } from './budget';

/* ------------------------------------------------------------------ 1. model input */
// C0/C1 controls except tab and newline, bidirectional marks/embeddings/overrides/isolates, zero-width space, word
// joiners and BOM. ZWNJ/ZWJ (U+200C/D) are kept: Hindi and other Indic scripts, and emoji, need them.
const u = (c: number) => `\\u${c.toString(16).padStart(4, '0')}`;
const INVISIBLE = new RegExp(`[${([[0x0, 0x8], [0xB, 0xC], [0xE, 0x1F], [0x7F, 0x9F], [0x200B, 0x200B], [0x200E, 0x200F], [0x202A, 0x202E], [0x2060, 0x2064], [0x2066, 0x2069], [0xFEFF, 0xFEFF]] as const).map(([a, b]) => (a === b ? u(a) : `${u(a)}-${u(b)}`)).join('')}]`, 'g');
/** Text as it may go to a model: no invisible steering characters, line endings normalised. */
export function cleanForModel(text: string): string { return text.replace(/\r\n?/g, '\n').replace(INVISIBLE, ''); }
/** Wrap user / file text as data. Any look-alike of this tag (spaces, attributes, other case, escaped slashes) is removed so the text cannot close the wrapper early. */
export function fence(tag: string, text: string): string {
  const t = tag.replace(/[^a-z_]/gi, '');
  const look = new RegExp(`<\\s*(?:\\\\?/)?\\s*${t}\\b[^>]*>`, 'gi');
  let body = cleanForModel(text); let prev: string;
  do { prev = body; body = body.replace(look, ''); } while (body !== prev);   // nested remnants ("<user_<user_data>data>")
  return `<${t}>\n${body}\n</${t}>`;
}

/* ------------------------------------------------------------------ 2 + 3. bounded heavy work */
export class LoadShedder {
  private h: IntervalHistogram | null = null;
  private lagMs = 0; private timer: ReturnType<typeof setInterval> | null = null;
  constructor(private limitMs = Number(process.env.LOAD_SHED_LAG_MS ?? 750)) {}
  start() {
    if (this.timer || !this.limitMs) return this;
    this.h = monitorEventLoopDelay({ resolution: 20 }); this.h.enable();
    // the 99th percentile delay over each 2 s window
    this.timer = setInterval(() => { if (!this.h) return; this.lagMs = this.h.percentile(99) / 1e6; this.h.reset(); }, 2000);
    this.timer.unref?.();
    return this;
  }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; this.h?.disable(); this.h = null; }
  /** test hook */ setLag(ms: number) { this.lagMs = ms; }
  get lag() { return this.lagMs; }
  get overloaded() { return !!this.limitMs && this.lagMs > this.limitMs; }
}
/** one event-loop monitor for the whole process (several apps may be created, e.g. in tests) */
let shared: LoadShedder | null = null;
export function sharedShedder(): LoadShedder { return (shared ??= new LoadShedder().start()); }

export interface GateOptions { global: number; perVisitor: number; shedder?: LoadShedder; name?: string }
/** At most `global` requests of this kind at once (and `perVisitor` per visitor); the rest are refused quickly with Retry-After. */
export function workGate(o: GateOptions) {
  let running = 0; const per = new Map<string, number>();
  const gate = (req: Request, res: Response, next: NextFunction) => {
    const busy = (why: string, code: 'server_busy' | 'too_many_at_once') => { res.setHeader('retry-after', '5'); res.status(code === 'server_busy' ? 503 : 429).json({ error: why, code, retryable: true }); };
    if (o.shedder?.overloaded) { busy('The NEXUS server is very busy right now — please try again in a few seconds.', 'server_busy'); return; }
    const v = visitorOf(req.ip); const mine = per.get(v) ?? 0;
    if (mine >= o.perVisitor) { busy('You already have this kind of task running — wait for it to finish.', 'too_many_at_once'); return; }
    if (running >= o.global) { busy('The NEXUS server is busy with other work — please try again in a few seconds.', 'server_busy'); return; }
    running++; per.set(v, mine + 1);
    let done = false;
    const release = () => { if (done) return; done = true; running--; const n = (per.get(v) ?? 1) - 1; if (n <= 0) per.delete(v); else per.set(v, n); };
    res.on('finish', release); res.on('close', release);
    next();
  };
  // a live counter (Object.assign would copy the getter's value once)
  return Object.defineProperty(gate, 'running', { get: () => running }) as typeof gate & { readonly running: number };
}

/* ------------------------------------------------------------------ 4. switches */
export const FEATURES = ['create', 'transcribe', 'files', 'studio', 'vision', 'images'] as const;
export type Feature = (typeof FEATURES)[number];
export function disabledFeatures(raw = process.env.DISABLED_FEATURES ?? ''): Set<Feature> {
  return new Set(raw.split(',').map((x) => x.trim().toLowerCase()).filter((x): x is Feature => (FEATURES as readonly string[]).includes(x)));
}
export function featureSwitch(off: Set<Feature>, f: Feature) {
  return (_req: Request, res: Response, next: NextFunction) => { if (off.has(f)) { res.status(503).json({ error: 'This feature is turned off on this NEXUS server.', code: 'feature_disabled' }); return; } next(); };
}

/* ------------------------------------------------------------------ 5. HTTP server */
export function hardenHttpServer(s: Server, o: { publicMode: boolean }) {
  s.headersTimeout = 20_000;          // a client must send its headers within 20 s (slow-loris)
  s.requestTimeout = 240_000;         // the whole request (a 24 MB recording on a slow line included)
  s.keepAliveTimeout = o.publicMode ? 65_000 : 5_000;   // longer than the host's proxy, so it never reuses a closed socket
  s.maxHeadersCount = 100;
  s.maxRequestsPerSocket = 1000;
  return s;
}

/* ------------------------------------------------------------------ 6. process */
let installed = false;
export function processGuards(log: (l: string) => void, close?: () => Promise<void>) {
  if (installed) return; installed = true;
  process.on('unhandledRejection', (e) => log(`unhandled rejection: ${(e as Error)?.name ?? 'Error'}: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  process.on('uncaughtException', (e) => {
    // the process state is unknown: log, stop accepting work and exit so the host restarts a clean copy
    log(`uncaught exception: ${e.name}: ${e.message.slice(0, 200)}`);
    void (close?.() ?? Promise.resolve()).finally(() => process.exit(1));
    setTimeout(() => process.exit(1), 5000).unref();
  });
  const stop = (sig: string) => { log(`${sig}: closing`); void (close?.() ?? Promise.resolve()).finally(() => process.exit(0)); setTimeout(() => process.exit(0), 10_000).unref(); };
  process.once('SIGTERM', () => stop('SIGTERM'));
  process.once('SIGINT', () => stop('SIGINT'));
}
