/**
 * Express API (Assets 42, 46, 47, 50, 92–95).
 *   GET  /api/status          capabilities (no secrets)
 *   POST /api/chat            JSON or Server-Sent Events stream (stream:true)
 *   POST /api/summarize       session summary
 *   GET  /api/config          secret-free configuration view
 *   PUT  /api/config          update runtime config (loopback only; secrets write-only)
 *   POST /api/config/test     connection test against the configured provider
 *   POST /api/speech          { text } → audio from the configured voice (ElevenLabs / Gemini / OpenAI-compatible); alias /api/tts
 *   GET  /api/speech/voices   ElevenLabs voices on the account (loopback only)
 * Logs contain method, path, status and duration only — never message content or secrets.
 */
import { ListenRequestSchema } from '../shared/teach';
import { listen } from './teach';
import { MarkRequestSchema } from '../shared/exam';
import { markAnswer } from './exam';
import { cloneUrlAllowed, listElevenVoices, SpeechError, sttStatus, synthesize, synthesizeElevenTimed, transcribe, ttsStatus, type Alignment, type CloneTiming } from './speech';
import express, { type NextFunction, type Request, type Response } from 'express';
import { existsSync, readFileSync } from 'node:fs';
import { baseSecurityHeaders, buildCsp, inlineScriptHashes } from './security';
import { resolve } from 'node:path';
import { ChatRequestSchema, SummarizeRequestSchema, type ServerCapabilities, type StreamEvent } from '../shared/schema';
import { applyRuntime, loadRuntime, publicConfig, readConfig, RuntimeConfigSchema, saveRuntime, type ServerConfig } from './config';
import { BrainService } from './brainService';
import { ProviderError, type LLMProvider } from './providers/types';
import { OpenAICompatibleProvider } from './providers/openai';
import { AnthropicProvider } from './providers/anthropic';
import { GeminiProvider } from './providers/gemini';
import { DemoProvider } from './providers/demo';
import { RoutedProvider, chainFor, type RouteTask } from './providers/router';
import { Combined, makeResearch, type ResearchProvider } from './research';
import { GoogleSearch } from './research/google';
import { makeShelves, type ShelfBases } from './research/shelves';
import { PROMPT_VERSION } from './prompts/system';
import { DailyBudget, makeCounterStore, visitorOf, type CounterStore, type Denied, type MeterName } from './budget';
import { createHash, timingSafeEqual } from 'node:crypto';
import { findImage } from '../shared/imageSearch';
import type { ImageResult } from '../shared/visual';
import { z } from 'zod';
import { analyzeFrame } from './vision';
import { parseImageDataUrl, VisionAnalyzeRequestSchema } from '../shared/vision';
import { designModel, editModel, HoloDesignRequestSchema, HoloEditRequestSchema } from './aiTasks';
import { extractFile, FILE_LIMITS } from './files/extract';
import { createFile } from './files/create';
import { CreateFileRequestSchema, DOC_MIME, fileNameFor } from '../shared/docSpec';
import { DeckSlidesRequestSchema, DocSectionRegenRequestSchema, DocSectionsRequestSchema, SlideRegenRequestSchema, deckOutline, deckSlides, docPlan, docSections, regenerateSection, regenerateSlide, SheetEnhanceRequestSchema, sheetDesign, sheetEnhance, DesignRewriteRequestSchema, designDraft, designRewrite, MediaSceneRequestSchema, mediaPlan, mediaScene, AudioSummaryRequestSchema, audioSummary } from './creation';
import { MediaBriefSchema } from '../shared/media';
import { DesignBriefSchema } from '../shared/design';
import { DocBriefSchema } from '../shared/docDraft';
import { FONT_NAME } from '../shared/look';
import { fontFiles } from './files/fonts';
import { FreeDesignRequestSchema, freeDesign } from './freeDesign';
import { disabledFeatures, featureSwitch, sharedShedder, workGate } from './guards';
import { BookSchema, SheetBriefSchema, bookFileName, bookIssues } from '../shared/sheetBook';
import { bookToXlsx } from './files/sheetRender';
import { deckToPdf, deckToPptx } from './files/deckRender';
import { DeckBriefSchema, DeckSchema, deckFileName, exportIssues } from '../shared/deck';
import { CodeRequestSchema, DocumentRequestSchema, ImageRequestSchema, InsightsRequestSchema, QuizRequestSchema, ReportRequestSchema, ScaffoldRequestSchema, codeTask, dataInsights, generateImage, imageStatus, makeDocument, makeQuiz, makePaper, PaperRequestSchema, makeReport, readImageConfig, reportToDoc, scaffold } from './studio';
import { draftSkill, reflect, ReflectRequestSchema, research as researchTask, ResearchRequestSchema, runSkill, SkillDraftRequestSchema, SkillRunRequestSchema } from './learn';
/** a deck to export as a file */
const DeckFileRequestSchema = z.object({ format: z.enum(['pptx', 'pdf']), deck: DeckSchema }).strict();

export function makeProvider(c: ServerConfig): LLMProvider {
  if (c.provider === 'openai') return new OpenAICompatibleProvider(c.openai);
  if (c.provider === 'anthropic') return new AnthropicProvider(c.anthropic);
  if (c.provider === 'gemini') return new GeminiProvider(c.gemini);
  return new DemoProvider();
}

/** Department 1 — the model router for one task type: the configured provider first, per-task routes and fallbacks around it. */
export function makeRouted(c: ServerConfig, task: RouteTask, log?: (m: string) => void): RoutedProvider {
  const routing = c.routing ?? { fallback: [], routes: {} };
  const chain = chainFor(task, c.provider, routing).map((name) => (name === c.provider ? makeProvider(c) : makeProvider({ ...c, provider: name })));
  return new RoutedProvider(task, chain, log);
}

/**
 * Per-visitor requests per minute (in memory: a one-minute window needs no durable store). Expired windows are
 * pruned; when too many visitors are active at once, new ones share one "overflow" window instead of everyone's
 * counts being wiped (which would let a flood of addresses reset the limit for a blocked visitor).
 */
export function rateLimiter(perMin: number, maxVisitors = 5000, now = () => Date.now()) {
  const hits = new Map<string, { n: number; reset: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    if (!perMin) return next();
    const t = now(); let k = visitorOf(req.ip);
    if (!hits.has(k) && hits.size >= maxVisitors) { for (const [key, h] of hits) if (h.reset <= t) hits.delete(key); if (hits.size >= maxVisitors) k = 'overflow'; }
    const h = hits.get(k);
    if (!h || h.reset <= t) { hits.set(k, { n: 1, reset: t + 60_000 }); return next(); }
    if (++h.n > perMin) { res.setHeader('retry-after', String(Math.ceil((h.reset - t) / 1000))); res.status(429).json({ error: 'Too many requests — please wait a moment.', code: 'rate_limited', retryable: true }); return; }
    next();
  };
}
/** How many proxies in front of the server add themselves to X-Forwarded-For (TRUST_PROXY; public servers default to 1). */
export function trustProxySetting(raw: string | undefined, publicMode: boolean): number | false {
  const v = (raw ?? '').trim().toLowerCase();
  if (!v) return publicMode ? 1 : false;
  if (['false', '0', 'no', 'off'].includes(v)) return false;
  const n = Number(v); if (Number.isInteger(n) && n > 0 && n <= 10) return n;
  throw new Error(`TRUST_PROXY must be a number of proxies (1–10) or false (got "${raw}")`);   // "true" would trust a client-written header
}
/** The last-resort error handler: client mistakes → 400/413; anything unexpected → 500 with a generic message (never the error's own text or stack). */
export function errorHandler(log?: (line: string) => void) {
  return (err: Error & { status?: number; type?: string }, _q: Request, res: Response, _n: NextFunction) => {
    void _n;
    const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
    if (status >= 500) { log?.(`internal error: ${err?.name ?? 'Error'}`); if (!res.headersSent) res.status(500).json({ error: 'Something went wrong on the NEXUS server.', code: 'internal' }); return; }
    res.status(status).json({ error: status === 413 ? 'Request too large' : 'Bad request', code: 'invalid_request' });
  };
}
const deny = (res: Response, d: Denied) => { res.setHeader('retry-after', String(d.retryAfterS)); res.status(d.status).json({ error: d.reason, code: d.code, retryable: d.status === 503 }); };
const isLoopback = (req: Request) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '');

/**
 * Also accepts the simple form { message, history? } (history = earlier { role, content } turns of this session)
 * and turns it into the full request; anything else is validated as-is by ChatRequestSchema.
 */
export function simpleChat(body: unknown): unknown {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return body;
  const b = body as Record<string, unknown>;
  if (typeof b.message !== 'string' || 'messages' in b) return body;
  const { message, history, ...rest } = b;
  return { ...rest, messages: [...(Array.isArray(history) ? history : []), { role: 'user', content: message.trim() }] };
}

export interface AppOptions {
  /** tests: other addresses for the modes' own places */ shelfBases?: ShelfBases;
  serveDist?: boolean; distDir?: string; log?: (line: string) => void; persistRuntime?: boolean; ollamaUrl?: string;
  /** tests: the budget counter store (default: chosen from the environment, see makeCounterStore) */
  counterStore?: CounterStore;
  /** tests: overrides TRUST_PROXY */
  trustProxy?: string;
  /** tests: speech / transcription time limits in ms (default 30 s / 45 s) */
  speechTimeoutMs?: number; transcribeTimeoutMs?: number;
}

/** Hosts the API answers to. Blocks DNS-rebinding: a web page on another domain cannot reach this local server through the browser. */
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
export function hostAllowed(host: string | undefined, extra: string[] = []): boolean {
  if (!host) return false;
  return LOCAL_HOST.test(host) || extra.includes(host.toLowerCase());
}
export function originAllowed(origin: string | undefined, extra: string[] = []): boolean {
  if (!origin) return true; // same-origin navigations, curl, tests
  if (origin === 'null') return false;
  try { const u = new URL(origin); return hostAllowed(u.host, extra) || extra.includes(u.host.toLowerCase()); } catch { return false; }
}

export function createApp(base: ServerConfig = readConfig(), opts: AppOptions = {}) {
  let cfg = base.allowRuntimeConfig && opts.persistRuntime !== false ? applyRuntime(base, loadRuntime(base.runtimeConfigPath)) : base;
  let runtime = opts.persistRuntime !== false && base.allowRuntimeConfig ? loadRuntime(base.runtimeConfigPath) : {};
  let provider = makeRouted(cfg, 'chat', opts.log);
  let visionProvider = makeRouted(cfg, 'vision', opts.log);
  let taskProvider = makeRouted(cfg, 'tasks', opts.log);
  let research: ResearchProvider | null = makeResearch(cfg.research);
  /** live verification of time-sensitive questions: Google Search (through the Gemini key) together with the configured research provider */
  const makeFresh = (): ResearchProvider | null => {
    const g = cfg.research.googleSearch !== false ? new GoogleSearch({ apiKey: cfg.gemini.apiKey, model: cfg.gemini.model, baseUrl: cfg.gemini.baseUrl }) : null;
    // with no research provider configured, Wikipedia (free, no key) still verifies current facts
    const base = research?.configured().ok ? research : makeResearch({ ...cfg.research, provider: 'wikipedia' });
    // officeholder look-ups read Wikipedia's office pages, whatever the configured search provider is
    const wiki = base?.id === 'wikipedia' ? null : makeResearch({ ...cfg.research, provider: 'wikipedia' });
    const parts = [g?.configured().ok ? g : null, base, wiki].filter(Boolean) as ResearchProvider[];
    return parts.length > 1 ? new Combined(parts) : parts[0] ?? research;
  };
  /** references for scientist mode: the configured research provider, else Wikipedia (free, no key) */
  const makeScholar = () => (research?.configured().ok ? research : makeResearch({ ...cfg.research, provider: 'wikipedia' }));
  const mkShelves = () => makeShelves(makeScholar(), makeResearch({ ...cfg.research, provider: 'wikipedia', wikipediaLang: 'simple' }), cfg.research.googleSearch !== false ? new GoogleSearch({ apiKey: cfg.gemini.apiKey, model: cfg.gemini.model, baseUrl: cfg.gemini.baseUrl }) : null, opts.shelfBases);
  let brain = new BrainService(cfg, provider, research, makeFresh(), makeScholar(), mkShelves());
  const rebuild = () => { cfg = applyRuntime(base, runtime); provider = makeRouted(cfg, 'chat', opts.log); visionProvider = makeRouted(cfg, 'vision', opts.log); taskProvider = makeRouted(cfg, 'tasks', opts.log); research = makeResearch(cfg.research); brain = new BrainService(cfg, provider, research, makeFresh(), makeScholar(), mkShelves()); };

  const app = express();
  app.disable('x-powered-by');
  // security headers on every response (pages, API, errors) — see server/security.ts
  const distDir = resolve(opts.distDir ?? process.env.NEXUS_DIST_DIR ?? 'dist');
  const indexHtml = opts.serveDist && existsSync(resolve(distDir, 'index.html')) ? readFileSync(resolve(distDir, 'index.html'), 'utf8') : '';
  const headers = { ...baseSecurityHeaders(base.publicMode), 'content-security-policy': buildCsp({ publicMode: base.publicMode, inlineScripts: inlineScriptHashes(indexHtml) }) };
  app.use((_req, res, next) => { for (const [k, v] of Object.entries(headers)) res.setHeader(k, v); next(); });
  app.use((req, res, next) => { const t0 = Date.now(); res.on('finish', () => opts.log?.(`${req.method} ${req.originalUrl.split("?")[0]} ${res.statusCode} ${Date.now() - t0}ms`)); next(); });
  // behind the host's HTTPS proxy: req.ip is the visitor, not the proxy (the right-most hops are the trusted proxies)
  const trust = trustProxySetting(opts.trustProxy ?? process.env.TRUST_PROXY, base.publicMode);
  if (trust) app.set('trust proxy', trust);
  const extraHosts = [...(process.env.ALLOWED_HOSTS ?? '').split(','), process.env.RENDER_EXTERNAL_HOSTNAME ?? ''].map((h) => h.trim().toLowerCase()).filter(Boolean);
  const corsOrigins = new Set(base.allowedOrigins.map((o) => o.toLowerCase()));
  const originOk = (o: string | undefined) => originAllowed(o, extraHosts) || (!!o && corsOrigins.has(o.toLowerCase()));
  app.use('/api', (req, res, next) => {
    // API answers are never cached by browsers or proxies (they can hold a visitor's conversation)
    res.setHeader('cache-control', 'no-store');
    // the liveness probe carries no data, so the host's health checker may use any Host header
    if (!(req.method === 'GET' && req.path === '/health') && !hostAllowed(req.headers.host, extraHosts)) { res.status(403).json({ error: 'Host not allowed', code: 'forbidden_host' }); return; }
    const origin = req.headers.origin;
    // CORS only for the exact origins in ALLOWED_ORIGINS (e.g. https://you.github.io); everyone else gets no CORS headers
    if (origin && corsOrigins.has(origin.toLowerCase())) {
      res.setHeader('access-control-allow-origin', origin); res.setHeader('vary', 'Origin');
      res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS'); res.setHeader('access-control-allow-headers', 'content-type, x-file-name'); res.setHeader('access-control-max-age', '600');
      res.setHeader('access-control-expose-headers', 'server-timing, x-nexus-audio');
      if (req.method === 'OPTIONS') { res.status(204).end(); return; }
    }
    if (req.method !== 'GET' && req.method !== 'HEAD' && !originOk(origin)) { res.status(403).json({ error: 'Cross-origin request refused', code: 'forbidden_origin' }); return; }
    // public server: AI and voice calls must come from a browser page on an allowed site. A script with no Origin header
    // (curl, a bot) would otherwise spend the owner's Gemini / voice quota; the voice-clone notebook has its own key.
    if (base.publicMode && req.method === 'POST' && !origin && req.path !== '/voice-clone/register') { res.status(403).json({ error: 'Requests must come from the NEXUS website.', code: 'forbidden_origin' }); return; }
    // browsers say where a request comes from: refuse one that another site's page sent without CORS (form posts, no-cors)
    const site = req.headers['sec-fetch-site'];
    if (base.publicMode && req.method === 'POST' && site === 'cross-site' && !(origin && corsOrigins.has(origin.toLowerCase()))) { res.status(403).json({ error: 'Cross-site request refused', code: 'forbidden_origin' }); return; }
    next();
  });
  if (base.publicMode) {
    // computer-only features make no sense (and must not run) on a public server; the connection test would let any
    // visitor make extra AI calls (the owner checks the live service with `npm run verify:live` instead)
    app.use(['/api/local-models', '/api/speech/voices', '/api/config/test'], (_req, res) => { res.status(404).json({ error: 'Not available on the public NEXUS server.', code: 'not_available' }); });
  }
  const { store: counterStore, note: storeNote } = opts.counterStore ? { store: opts.counterStore, note: undefined } : makeCounterStore(base.budgetStore, base.publicMode);
  if (storeNote) opts.log?.(`budget: ${storeNote}`);
  const budget = new DailyBudget(base.budget, counterStore);
  /** reserve or answer with the refusal; null = refused (already answered) */
  const take = async (res: Response, m: MeterName, ip: string | undefined, n: number) => { const r = await budget.reserve(m, ip, n); if (!r.ok) { deny(res, r); return null; } return r; };
  // ---- safety layers for heavy work (server/guards.ts); they run before the request body is read, so a refused
  // request never buffers its upload. Limits: FILES_CONCURRENCY, TRANSCRIBE_CONCURRENCY, AI_TASK_CONCURRENCY (overall).
  const off = disabledFeatures();
  if (off.size) opts.log?.(`features turned off: ${[...off].join(', ')}`);
  const envInt = (k: string, d: number) => { const n = Number(process.env[k]); return Number.isInteger(n) && n > 0 ? n : d; };
  const shedder = sharedShedder();
  const filesGate = workGate({ global: envInt('FILES_CONCURRENCY', base.publicMode ? 3 : 6), perVisitor: 2, shedder });
  const sttGate = workGate({ global: envInt('TRANSCRIBE_CONCURRENCY', 2), perVisitor: 1, shedder });
  const aiGate = workGate({ global: envInt('AI_TASK_CONCURRENCY', base.publicMode ? 8 : 16), perVisitor: 3, shedder });
  app.use('/api/create/transcribe', featureSwitch(off, 'transcribe'), sttGate);
  app.use('/api/create', featureSwitch(off, 'create'), (req, res, next) => (req.path === '/transcribe' ? next() : aiGate(req, res, next)));
  app.use(['/api/files/deck', '/api/files/sheet'], featureSwitch(off, 'create'));
  app.use('/api/files', featureSwitch(off, 'files'), filesGate);
  app.use('/api/studio', featureSwitch(off, 'studio'));
  app.use('/api/studio/image', featureSwitch(off, 'images'));
  app.use('/api/vision', featureSwitch(off, 'vision'));
  // a camera frame (Live Vision) is larger than a text request: these two routes accept up to 1 MB, everything else 128 KB
  app.use(['/api/vision/analyze', '/api/chat', '/api/studio', '/api/exam/mark'], express.json({ limit: '1mb' }));
  app.use('/api/files/create', express.json({ limit: '2mb' }));
  // Creation Studio: decks may carry the user's own pictures (each ≤ ~3 MB as a data URL)
  app.use(['/api/files/deck', '/api/create/deck/slide', '/api/create/design/rewrite', '/api/create/media/scene'], express.json({ limit: '25mb' }));
  app.use(['/api/files/sheet', '/api/create/sheet'], express.json({ limit: '4mb' }));
  app.use('/api/create', express.json({ limit: '1mb' }));
  app.use(express.json({ limit: '128kb' }));
  /** What the server sees as this visitor (their own address and the number of forwarding hops) — for checking the proxy setup. */
  app.get('/api/visitor', rateLimiter(30), (req, res) => {
    const xff = String(req.headers['x-forwarded-for'] ?? ''); const hops = xff ? xff.split(',').length : 0;
    res.setHeader('cache-control', 'no-store');
    res.json({ ip: req.ip ?? null, visitor: visitorOf(req.ip), forwardedEntries: hops, trustProxy: trust || 0 });
  });

  const caps = (): ServerCapabilities => {
    const st = provider.configured();
    const rs = research?.configured();
    return {
      provider: provider.id, label: provider.label(), model: provider.model, isLLM: provider.id !== 'demo', configured: st.ok,
      streaming: provider.supportsStreaming, promptVersion: PROMPT_VERSION, timeoutMs: cfg.timeoutMs, runtimeConfig: cfg.allowRuntimeConfig, hosted: cfg.publicMode, note: st.note,
      speech: { tts: ttsStatus(cfg.speech.tts), stt: sttStatus(cfg.speech.stt) },
      vision: visionProvider.id === 'demo' ? { available: false, note: 'Live Vision needs an AI model that can see images (this server is in demo mode).' }
        : !visionProvider.supportsVision ? { available: false, note: 'The configured AI model cannot take images.' }
        : { available: visionProvider.configured().ok, note: visionProvider.configured().ok ? `Frames are analysed by ${visionProvider.label()}.` : (visionProvider.configured().note ?? 'The AI model is not configured.') },
      image: imageStatus(readImageConfig(process.env)),
      routing: { chat: provider.providers(), vision: visionProvider.providers(), tasks: taskProvider.providers() },
      research: { provider: research?.id ?? 'none', configured: !!rs?.ok, note: research ? rs?.note : 'Set RESEARCH_PROVIDER (wikipedia, searxng or tavily) to enable live research.' },
    };
  };
  app.get('/api/health', (_q, r) => { r.json({ ok: true }); });
  app.get('/api/status', (_q, r) => { r.json(caps()); });

  const limit = rateLimiter(cfg.rateLimitPerMin);

  // visual presenter: a free, credited reference image for a topic (Wikipedia / Wikimedia Commons, no key).
  // Cached (same topic → one lookup), short timeout; a miss or an error is an honest {image:null}, never a 5xx.
  const imageCache = new Map<string, { at: number; image: ImageResult | null }>();
  const imageLimit = rateLimiter(Math.max(20, cfg.rateLimitPerMin * 2));
  app.get('/api/visual/image', imageLimit, async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    if (q.length < 2) { res.status(400).json({ error: 'Give a topic to look up (q).', code: 'invalid_request' }); return; }
    const key = q.toLowerCase(); const hit = imageCache.get(key);
    if (hit && Date.now() - hit.at < 6 * 3600_000) { res.json({ image: hit.image, cached: true }); return; }
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 8000);
    try {
      const image = await findImage(q, { base: cfg.research.wikipediaBase, lang: cfg.research.wikipediaLang, signal: ctl.signal, headers: { 'user-agent': 'NEXUS-companion/2.0 (visual presenter; https://github.com/farhan19112014-byte/nexus)' } });
      if (imageCache.size > 300) imageCache.delete(imageCache.keys().next().value as string);
      imageCache.set(key, { at: Date.now(), image });
      res.json({ image });
    } catch (e) {
      opts.log?.(`[visual] image lookup failed: ${(e as Error).message}`);
      res.json({ image: null, error: ctl.signal.aborted ? 'The image search took too long.' : 'The image search is unavailable right now.' });
    } finally { clearTimeout(timer); }
  });
  app.post('/api/chat', limit, async (req, res) => {
    const parsed = ChatRequestSchema.safeParse(simpleChat(req.body));
    if (!parsed.success) { res.status(400).json({ error: 'Invalid request', code: 'invalid_request', issues: parsed.error.issues.slice(0, 5).map((i) => `${i.path.join('.')}: ${i.message}`) }); return; }
    const metered = provider.id !== 'demo';
    const ticket = metered ? await take(res, 'chat', req.ip, 1) : null; if (metered && !ticket) return;
    // a request the AI service rejected before writing any reply is given back; one the visitor cancelled or that
    // timed out is not (the provider may already have done — and counted — the work)
    let produced = false;
    const refund = (pe: ProviderError) => { if (ticket && !produced && pe.code !== 'cancelled' && pe.code !== 'timeout') void ticket.refund(); };
    const ctl = new AbortController();
    res.on('close', () => { if (!res.writableEnded) ctl.abort('client'); });
    const body = parsed.data;
    if (body.stream) {
      res.status(200).setHeader('content-type', 'text/event-stream; charset=utf-8');
      res.setHeader('cache-control', 'no-cache, no-transform'); res.setHeader('connection', 'keep-alive');
      res.flushHeaders();
      const send = (e: StreamEvent) => { if (e.type === 'delta' || e.type === 'head') produced = true; if (!res.writableEnded) res.write(`data: ${JSON.stringify(e)}\n\n`); };
      try {
        const out = await brain.handle(body, ctl.signal, send);
        send({ type: 'final', response: out.response, meta: out.meta });
      } catch (e) {
        const pe = e instanceof ProviderError ? e : new ProviderError('Internal server error', 'internal', 500);
        refund(pe);
        if (pe.code !== 'cancelled') send({ type: 'error', error: pe.message, code: pe.code, retryable: pe.retryable });
      }
      res.end();
      return;
    }
    try { const out = await brain.handle(body, ctl.signal); res.json(out); }
    catch (e) {
      const pe = e instanceof ProviderError ? e : new ProviderError('Internal server error', 'internal', 500);
      refund(pe);
      if (!res.headersSent && pe.code !== 'cancelled') { if (pe.retryAfterS) res.setHeader('retry-after', String(pe.retryAfterS)); res.status(pe.status).json({ error: pe.message, code: pe.code, retryable: pe.retryable }); }
    }
  });

  app.post('/api/summarize', limit, async (req, res) => {
    const p = SummarizeRequestSchema.safeParse(req.body);
    if (!p.success) { res.status(400).json({ error: 'Invalid request', code: 'invalid_request' }); return; }
    const ticket = provider.id !== 'demo' ? await take(res, 'chat', req.ip, 1) : null; if (provider.id !== 'demo' && !ticket) return;
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort('timeout'), cfg.timeoutMs);
    res.on('close', () => { if (!res.writableEnded) ctl.abort('client'); });
    try { res.json({ summary: await brain.summarize(p.data.messages, ctl.signal) }); }
    catch (e) {
      const pe = e instanceof ProviderError ? e : new ProviderError('Internal server error', 'internal', 500);
      if (ticket && !ctl.signal.aborted && pe.code !== 'cancelled' && pe.code !== 'timeout') void ticket.refund();
      if (!res.headersSent && ctl.signal.reason !== 'client') res.status(ctl.signal.reason === 'timeout' ? 504 : pe.status).json({ error: ctl.signal.reason === 'timeout' ? 'The AI provider did not respond in time.' : pe.message, code: ctl.signal.reason === 'timeout' ? 'timeout' : pe.code });
    } finally { clearTimeout(t); }
  });

  /**
   * Structured AI tasks (HOLOBUILD, learning engine): one AI call (+ one repair) each, charged to the same daily chat
   * allowance as a message; given back when the AI service fails before answering. Demo mode answers 503 honestly.
   */
  const aiTask = <T>(schema: z.ZodType<T>, run: (body: T, signal: AbortSignal) => Promise<unknown>, minTimeoutMs = 45000) => async (req: Request, res: Response) => {
    const p = schema.safeParse(req.body);
    if (!p.success) { res.status(400).json({ error: 'Invalid request', code: 'invalid_request', issues: p.error.issues.slice(0, 5).map((i) => `${i.path.join('.')}: ${i.message}`) }); return; }
    if (provider.id === 'demo') { res.status(503).json({ error: 'No AI model is connected to this NEXUS server (demo mode), so this needs an AI model.', code: 'unconfigured' }); return; }
    const ticket = await take(res, 'chat', req.ip, 1); if (!ticket) return;
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort('timeout'), Math.max(cfg.timeoutMs, minTimeoutMs));
    res.on('close', () => { if (!res.writableEnded) ctl.abort('client'); });
    try { res.json(await run(p.data, ctl.signal)); }
    catch (e) {
      const pe = e instanceof ProviderError ? e : new ProviderError('Internal server error', 'internal', 500);
      if (!ctl.signal.aborted && pe.code !== 'cancelled' && pe.code !== 'timeout') void ticket.refund();
      const timeout = ctl.signal.reason === 'timeout';
      if (!res.headersSent && ctl.signal.reason !== 'client') res.status(timeout ? 504 : pe.status).json({ error: timeout ? 'The AI provider did not respond in time.' : pe.message, code: timeout ? 'timeout' : pe.code, retryable: pe.retryable });
    } finally { clearTimeout(t); }
  };
  /**
   * Live Vision: one camera frame → a validated observation (description, objects, legible text, cautious changes,
   * uncertainties, a people COUNT — never identities). The frame is forwarded to the configured AI model and not kept;
   * nothing about it is logged. Metered per visitor on a public server (DAILY_VISION_LIMIT…); a failure before the AI
   * answered is given back.
   */
  const visionLimit = rateLimiter(Math.max(40, cfg.rateLimitPerMin * 2));
  app.post('/api/vision/analyze', visionLimit, async (req, res) => {
    const p = VisionAnalyzeRequestSchema.safeParse(req.body);
    if (!p.success) { res.status(400).json({ error: 'Invalid vision request', code: 'invalid_request' }); return; }
    if (!parseImageDataUrl(p.data.image)) { res.status(400).json({ error: 'The camera frame was not a valid JPEG, PNG or WebP image (or it was too large).', code: 'invalid_request' }); return; }
    if (visionProvider.id === 'demo' || !visionProvider.supportsVision) { const pe = visionProvider.id === 'demo' ? 'Live Vision needs an AI model that can see images — this NEXUS server is in demo mode (no AI model connected).' : 'The AI model configured on this NEXUS server cannot take images, so Live Vision is unavailable.'; res.status(503).json({ error: pe, code: 'unconfigured' }); return; }
    const ticket = await take(res, 'vision', req.ip, 1); if (!ticket) return;
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort('timeout'), Math.min(cfg.timeoutMs, 30000));
    res.on('close', () => { if (!res.writableEnded) ctl.abort('client'); });
    try {
      const { observation, model } = await analyzeFrame(visionProvider, p.data, ctl.signal);
      res.setHeader('cache-control', 'no-store');
      res.json({ observation, at: Date.now(), model });
    } catch (e) {
      const pe = e instanceof ProviderError ? e : new ProviderError('Internal server error', 'internal', 500);
      if (!ctl.signal.aborted && pe.code !== 'cancelled' && pe.code !== 'timeout') void ticket.refund();
      const timeout = ctl.signal.reason === 'timeout';
      if (!res.headersSent && ctl.signal.reason !== 'client') res.status(timeout ? 504 : pe.status).json({ error: timeout ? 'The AI model did not analyse the frame in time.' : pe.message, code: timeout ? 'timeout' : pe.code, retryable: timeout || pe.retryable });
    } finally { clearTimeout(t); }
  });
  app.post('/api/holo/design', limit, aiTask(HoloDesignRequestSchema, (b, signal) => designModel(taskProvider, b.prompt, signal)));
  app.post('/api/holo/edit', limit, aiTask(HoloEditRequestSchema, (b, signal) => editModel(taskProvider, b, signal)));
  // learning engine (research, reflection, workflow skills) — same allowance, same refund rules
  app.post('/api/exam/mark', limit, aiTask(MarkRequestSchema, (b, signal) => markAnswer(b.image ? visionProvider : taskProvider, b, signal), 45_000)) /* a photo of an exam answer (or its text), marked */;
  app.post('/api/teach/listen', limit, aiTask(ListenRequestSchema, (b, signal) => listen(taskProvider, b, signal), 25_000)) /* the student teaches, NEXUS listens */;
  app.post('/api/learn/research', limit, aiTask(ResearchRequestSchema, (b, signal) => researchTask(taskProvider, research, b.question, signal)));
  app.post('/api/learn/reflect', limit, aiTask(ReflectRequestSchema, (b, signal) => reflect(taskProvider, b, signal)));
  app.post('/api/learn/skill/draft', limit, aiTask(SkillDraftRequestSchema, (b, signal) => draftSkill(taskProvider, b, signal)));
  app.post('/api/learn/skill/run', limit, aiTask(SkillRunRequestSchema, (b, signal) => runSkill(taskProvider, b, signal)));

  /* ---------------------------------------------------------------- studios (departments 2–7) */
  const fileLimit = rateLimiter(Math.max(20, cfg.rateLimitPerMin));
  // Department 3: read an uploaded document (bytes in, text + tables out; processed in memory, never stored)
  app.post('/api/files/extract', fileLimit, express.raw({ type: () => true, limit: FILE_LIMITS.maxUploadBytes }), async (req, res) => {
    const body = req.body as Buffer;
    if (!Buffer.isBuffer(body) || !body.length) { res.status(400).json({ error: 'No file was sent.', code: 'invalid_request' }); return; }
    // a malformed %-escape in the header is the client's mistake: keep the raw name rather than failing with a 500
    const rawName = String(req.headers['x-file-name'] ?? 'file');
    let name: string; try { name = decodeURIComponent(rawName); } catch { name = rawName; }
    name = name.slice(0, 200);
    try { res.json(await extractFile(new Uint8Array(body.buffer, body.byteOffset, body.length), name)); }
    catch (e) { const pe = e instanceof ProviderError ? e : new ProviderError('The file could not be read.', 'internal', 500); if (!(e instanceof ProviderError)) opts.log?.(`extract failed: ${(e as Error).message?.slice(0, 120)}`); res.status(pe.status).json({ error: pe.message, code: pe.code }); }
  });
  // Department 3: a document description → a real .docx / .xlsx / .pptx / .pdf download (no AI call)
  app.post('/api/files/create', fileLimit, async (req, res) => {
    const p = CreateFileRequestSchema.safeParse(req.body);
    if (!p.success) { res.status(400).json({ error: 'Invalid document', code: 'invalid_request', issues: p.error.issues.slice(0, 5).map((i) => `${i.path.join('.')}: ${i.message}`) }); return; }
    try {
      const buf = await createFile(p.data.format, p.data.doc);
      const name = fileNameFor(p.data.doc.title, p.data.format);
      res.setHeader('content-type', DOC_MIME[p.data.format]);
      res.setHeader('content-disposition', `attachment; filename="${name.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name)}`);
      res.setHeader('x-content-type-options', 'nosniff');
      res.send(buf);
    } catch (e) { opts.log?.(`create failed: ${(e as Error).message?.slice(0, 120)}`); res.status(500).json({ error: 'The file could not be created.', code: 'internal' }); }
  });
  /* ---------------------------------------------------------------- Creation Studio */
  app.post('/api/create/deck/outline', limit, aiTask(DeckBriefSchema, (b, signal) => deckOutline(taskProvider, b, signal), 60_000));
  app.post('/api/create/deck/slides', limit, aiTask(DeckSlidesRequestSchema, (b, signal) => deckSlides(taskProvider, b, signal), 120_000));
  app.post('/api/create/deck/slide', limit, aiTask(SlideRegenRequestSchema, (b, signal) => regenerateSlide(taskProvider, b, signal), 60_000));
  app.post('/api/create/doc/plan', limit, aiTask(DocBriefSchema, (b, signal) => docPlan(taskProvider, b, signal), 60_000));
  app.post('/api/create/doc/sections', limit, aiTask(DocSectionsRequestSchema, (b, signal) => docSections(taskProvider, b, signal), 120_000));
  app.post('/api/create/doc/section', limit, aiTask(DocSectionRegenRequestSchema, (b, signal) => regenerateSection(taskProvider, b, signal), 60_000));
  app.post('/api/create/media/plan', limit, aiTask(MediaBriefSchema, (b, signal) => mediaPlan(taskProvider, b, signal), 120_000));
  app.post('/api/create/media/scene', limit, aiTask(MediaSceneRequestSchema, (b, signal) => mediaScene(taskProvider, b, signal), 60_000));
  app.post('/api/create/audio/summary', limit, aiTask(AudioSummaryRequestSchema, (b, signal) => audioSummary(taskProvider, b, signal), 90_000));
  // a recording → its full transcript (long files; the voice endpoint is tuned for short commands). Nothing is stored.
  app.post('/api/create/transcribe', fileLimit, express.raw({ type: ['audio/*', 'video/mp4', 'video/webm', 'application/octet-stream'], limit: '24mb' }), async (req, res) => {
    const body = req.body as Buffer;
    if (!Buffer.isBuffer(body) || body.length < 100) { res.status(400).json({ error: 'No audio received', code: 'invalid_request' }); return; }
    const mime = String(req.headers['content-type'] ?? 'audio/webm').split(';')[0].trim().toLowerCase();
    if (!/^(audio\/[\w.+-]{1,40}|video\/(mp4|webm)|application\/octet-stream)$/.test(mime)) { res.status(415).json({ error: 'Unsupported audio type', code: 'invalid_request' }); return; }
    if (!sttStatus(cfg.speech.stt).configured) { res.status(503).json({ error: sttStatus(cfg.speech.stt).note, code: 'not_configured' }); return; }
    const ticket = await take(res, 'stt', req.ip, 3); if (!ticket) return;
    const ctl = new AbortController(); res.on('close', () => { if (!res.writableFinished) ctl.abort('client'); });
    const t = setTimeout(() => ctl.abort('timeout'), 180_000);
    try { res.json({ text: await transcribe(cfg.speech.stt, body, mime, ctl.signal, 100_000) }); }
    catch (e) {
      const why = ctl.signal.aborted ? ctl.signal.reason : null;
      if (why === 'timeout') { if (!res.headersSent) res.status(504).json({ error: 'The transcription service did not answer in time. Try a shorter recording.', code: 'timeout' }); return; }
      if (why === 'client') { if (!res.writableEnded) res.end(); return; }
      const se = e instanceof SpeechError ? e : new SpeechError('Transcription failed.', 500, 'internal');
      void ticket.refund();
      if (!res.headersSent) res.status(se.status === 499 ? 502 : se.status).json({ error: se.message, code: se.code });
    } finally { clearTimeout(t); }
  });
  app.post('/api/create/free', limit, aiTask(FreeDesignRequestSchema, (b, signal) => freeDesign(taskProvider, b, signal), 90_000));
  // a font by its name, for the previews (the same files the server puts into PDFs, so both look the same)
  app.get('/api/fonts/:name/:weight', rateLimiter(Math.max(60, cfg.rateLimitPerMin)), async (req, res) => {
    const w = String(req.params.weight), name = String(req.params.name);
    const f = FONT_NAME.test(name) && (w === '400' || w === '700') ? (await fontFiles(name, { allScripts: req.query.all === '1' })) ?? (await fontFiles(name)) : null;
    if (!f) { res.status(404).json({ error: `There is no font called “${name.slice(0, 40)}”.`, code: 'not_found' }); return; }
    res.setHeader('content-type', 'font/ttf'); res.setHeader('cache-control', 'public, max-age=604800'); res.send(Buffer.from(w === '700' ? f.bold : f.regular));
  });
  app.post('/api/create/design', limit, aiTask(DesignBriefSchema, (b, signal) => designDraft(taskProvider, b, signal), 60_000));
  app.post('/api/create/design/rewrite', limit, aiTask(DesignRewriteRequestSchema, (b, signal) => designRewrite(taskProvider, b, signal), 60_000));
  app.post('/api/create/sheet/design', limit, aiTask(SheetBriefSchema, (b, signal) => sheetDesign(taskProvider, b, signal), 90_000));
  app.post('/api/create/sheet/enhance', limit, aiTask(SheetEnhanceRequestSchema, (b, signal) => sheetEnhance(taskProvider, b, signal), 60_000));
  // a workbook → a real .xlsx (formulas, formats, conditional formatting, native charts; built in memory, never stored)
  app.post('/api/files/sheet', fileLimit, async (req, res) => {
    const p = z.object({ book: BookSchema }).strict().safeParse(req.body);
    if (!p.success) { res.status(400).json({ error: 'That spreadsheet is not valid.', code: 'bad_request', issues: p.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`) }); return; }
    // formulas, highlights and charts must point at real columns (else Excel would get broken formulas or a corrupt chart)
    const problems = bookIssues(p.data.book);
    if (problems.length) { res.status(422).json({ error: problems[0], code: 'invalid_request', issues: problems.slice(0, 5) }); return; }
    try {
      const buf = await bookToXlsx(p.data.book); const name = bookFileName(p.data.book.title, 'xlsx');
      res.setHeader('content-type', DOC_MIME.xlsx);
      res.setHeader('content-disposition', `attachment; filename="${name.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name)}`);
      res.setHeader('x-content-type-options', 'nosniff');
      res.send(buf);
    } catch (e) { opts.log?.(`sheet export failed: ${(e as Error).message?.slice(0, 160)}`); res.status(500).json({ error: 'The spreadsheet file could not be created.', code: 'internal' }); }
  });
  // a deck → a real .pptx or .pdf download (no AI call; built in memory, never stored)
  app.post('/api/files/deck', fileLimit, async (req, res) => {
    const p = DeckFileRequestSchema.safeParse(req.body);
    if (!p.success) { res.status(400).json({ error: 'Invalid presentation', code: 'invalid_request', issues: p.error.issues.slice(0, 5).map((i) => `${i.path.join('.')}: ${i.message}`) }); return; }
    const issues = exportIssues(p.data.deck);
    if (issues.length) { res.status(422).json({ error: issues[0], code: 'not_ready', issues }); return; }
    try {
      const buf = p.data.format === 'pptx' ? await deckToPptx(p.data.deck) : await deckToPdf(p.data.deck);
      const name = deckFileName(p.data.deck.title, p.data.format);
      res.setHeader('content-type', DOC_MIME[p.data.format]);
      res.setHeader('content-disposition', `attachment; filename="${name.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name)}`);
      res.setHeader('x-content-type-options', 'nosniff');
      res.send(buf);
    } catch (e) { opts.log?.(`deck export failed: ${(e as Error).message?.slice(0, 160)}`); res.status(500).json({ error: 'The presentation file could not be created.', code: 'internal' }); }
  });
  app.post('/api/studio/document', limit, aiTask(DocumentRequestSchema, (b, signal) => makeDocument(taskProvider, b, signal)));
  app.post('/api/studio/quiz', limit, aiTask(QuizRequestSchema, (b, signal) => makeQuiz(taskProvider, b, signal)));
  app.post('/api/studio/paper', limit, aiTask(PaperRequestSchema, (b, signal) => makePaper(taskProvider, b, signal), 150_000)); // a full board paper is long: up to 2½ min
  app.post('/api/studio/report', limit, aiTask(ReportRequestSchema, async (b, signal) => { const r = await makeReport(taskProvider, research ?? makeResearch({ ...cfg.research, provider: 'wikipedia' }), b, signal); return { ...r, doc: reportToDoc(r) }; }));
  app.post('/api/studio/code', limit, aiTask(CodeRequestSchema, (b, signal) => codeTask(taskProvider, b, signal)));
  app.post('/api/studio/scaffold', limit, aiTask(ScaffoldRequestSchema, (b, signal) => scaffold(taskProvider, b, signal)));
  app.post('/api/studio/insights', limit, aiTask(InsightsRequestSchema, (b, signal) => dataInsights(taskProvider, b, signal)));
  // Department 5: image generation (counts as 5 chat requests against the daily budget)
  app.post('/api/studio/image', limit, async (req, res) => {
    const p = ImageRequestSchema.safeParse(req.body);
    if (!p.success) { res.status(400).json({ error: 'Invalid image request', code: 'invalid_request' }); return; }
    const ic = readImageConfig(process.env); const st = imageStatus(ic);
    if (!st.configured) { res.status(503).json({ error: st.note, code: 'unconfigured' }); return; }
    const ticket = await take(res, 'chat', req.ip, 5); if (!ticket) return;
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort('timeout'), 90000);
    res.on('close', () => { if (!res.writableEnded) ctl.abort('client'); });
    try { res.json(await generateImage(ic, p.data, ctl.signal)); }
    catch (e) { const pe = e instanceof ProviderError ? e : new ProviderError('Internal server error', 'internal', 500); if (pe.code !== 'timeout' && pe.code !== 'cancelled') void ticket.refund(); if (!res.headersSent && ctl.signal.reason !== 'client') res.status(pe.status).json({ error: pe.message, code: pe.code, retryable: pe.retryable }); }
    finally { clearTimeout(t); }
  });

  app.get('/api/config', (_q, r) => { r.json(publicConfig(cfg)); });
  app.put('/api/config', (req, res) => {
    if (!cfg.allowRuntimeConfig) { res.status(403).json({ error: 'Runtime configuration is disabled (ALLOW_RUNTIME_CONFIG=false).' }); return; }
    if (!isLoopback(req)) { res.status(403).json({ error: 'Configuration can only be changed from this computer (loopback).' }); return; }
    const p = RuntimeConfigSchema.safeParse(req.body);
    if (!p.success) { res.status(400).json({ error: 'Invalid configuration', issues: p.error.issues.slice(0, 5).map((i) => `${i.path.join('.')}: ${i.message}`) }); return; }
    runtime = { ...runtime, ...p.data, openai: { ...runtime.openai, ...p.data.openai }, anthropic: { ...runtime.anthropic, ...p.data.anthropic }, gemini: { ...runtime.gemini, ...p.data.gemini }, research: { ...runtime.research, ...p.data.research }, speech: { ...runtime.speech, ...p.data.speech } };
    if (opts.persistRuntime !== false) { try { saveRuntime(cfg.runtimeConfigPath, runtime); } catch (e) { res.status(500).json({ error: `Could not write config: ${(e as Error).message}` }); return; } }
    rebuild();
    res.json({ ok: true, config: publicConfig(cfg), status: caps() });
  });
  app.post('/api/config/test', limit, async (_req, res) => {
    const t0 = Date.now();
    if (provider.id === 'demo') { res.json({ ok: true, provider: 'demo', message: 'Demo brain is active (no network test needed — it is not an LLM).', latencyMs: 0 }); return; }
    const st = provider.configured(); if (!st.ok) { res.json({ ok: false, message: st.note }); return; }
    { const b = await budget.reserve('chat', _req.ip, 1); if (!b.ok) { res.json({ ok: false, message: b.reason }); return; } }
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort('timeout'), Math.min(20000, cfg.timeoutMs));
    try {
      const text = await provider.complete({ system: 'Connection test. Reply with the single word OK.', messages: [{ role: 'user', content: 'Reply with OK.' }], maxTokens: 8, temperature: 0, json: false }, ctl.signal);
      res.json({ ok: true, provider: provider.id, model: provider.model, message: `Connected — the model replied "${text.trim().slice(0, 24)}".`, latencyMs: Date.now() - t0 });
    } catch (e) { res.json({ ok: false, provider: provider.id, message: (e as Error).message, latencyMs: Date.now() - t0 }); }
    finally { clearTimeout(t); }
  });

  /** Text-to-speech through the configured speech service (spec §12). Returns audio bytes; errors are JSON with a stable code. */
  const speechLimit = rateLimiter(Math.max(60, cfg.rateLimitPerMin * 4));
  /**
   * Recently generated audio, per visitor: replaying the same sentence (e.g. "repeat that", or a retry after a playback
   * error) is served again without a second provider call or a second charge. Small, short-lived, in memory, and keyed
   * by a hash that includes the visitor, so one visitor can never receive (or detect) another visitor's audio.
   */
  const audioCache = new Map<string, { audio: Buffer; mime: string; exp: number; alignment?: Alignment | null }>();
  const AUDIO_CACHE_MAX = 24, AUDIO_CACHE_TTL = 10 * 60_000, AUDIO_CACHE_BYTES = 12 * 1024 * 1024;
  const cacheKey = (ip: string | undefined, text: string, timed = false) => { const t = cfg.speech.tts; return createHash('sha256').update(JSON.stringify([visitorOf(ip), t.provider, t.baseUrl, t.model, t.voice, t.style, t.format, text, timed])).digest('base64url'); };
  const cachePut = (k: string, audio: Buffer, mime: string, alignment?: Alignment | null) => {
    if (audio.length > AUDIO_CACHE_BYTES / 4) return;
    audioCache.set(k, { audio, mime, exp: Date.now() + AUDIO_CACHE_TTL, alignment });
    let bytes = 0; for (const e of audioCache.values()) bytes += e.audio.length;
    for (const key of audioCache.keys()) { if (audioCache.size <= AUDIO_CACHE_MAX && bytes <= AUDIO_CACHE_BYTES) break; bytes -= audioCache.get(key)!.audio.length; audioCache.delete(key); }
  };
  /** POST /api/speech (and the older /api/tts): { text } → audio from the configured voice service. No other voice is substituted on failure. */
  // your own voice: the voice-clone Colab notebook registers its current public link + access code here (every minute
  // while it runs), authenticated by VOICE_CLONE_KEY — so the changing Colab link never has to be copied into Render
  const cloneSeen = { at: 0 };
  app.post('/api/voice-clone/register', rateLimiter(20), (req, res) => {
    const key = cfg.speech.cloneKey; const given = typeof req.headers['x-nexus-voice-key'] === 'string' ? req.headers['x-nexus-voice-key'] : '';
    const ok = key.length >= 16 && given.length === key.length && timingSafeEqual(Buffer.from(given), Buffer.from(key));
    if (!ok) { res.status(401).json({ error: 'Wrong or missing voice key (VOICE_CLONE_KEY on the server, NEXUS_VOICE_KEY in the notebook).', code: 'unauthorized' }); return; }
    if (cfg.speech.tts.provider !== 'clone') { res.status(409).json({ error: 'The server is not set to your own voice: set TTS_PROVIDER=clone in Render.', code: 'not_clone' }); return; }
    const url = typeof req.body?.url === 'string' ? req.body.url.trim().replace(/\/+$/, '') : ''; const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!cloneUrlAllowed(url) || code.length < 8 || code.length > 200) { res.status(400).json({ error: 'Send the notebook\'s https://….gradio.live link and its access code.', code: 'invalid_request' }); return; }
    const changed = url !== cfg.speech.tts.baseUrl || code !== cfg.speech.tts.apiKey;
    cfg.speech.tts.baseUrl = url; cfg.speech.tts.apiKey = code; cloneSeen.at = Date.now();
    if (changed) opts.log?.(`[voice] your own voice connected: ${new URL(url).hostname}`);
    res.json({ ok: true, changed });
  });

  app.post(['/api/speech', '/api/tts'], speechLimit, async (req, res) => {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text || text.length > 1200) { res.status(400).json({ error: 'Text must be 1–1200 characters', code: 'invalid_request' }); return; }
    if (!ttsStatus(cfg.speech.tts).configured) { res.status(503).json({ error: ttsStatus(cfg.speech.tts).note, code: 'not_configured' }); return; }
    // {timing:true} with ElevenLabs: JSON { audio (base64), mime, alignment } — same voice and cost, character timing for lip-sync
    const timed = req.body?.timing === true && cfg.speech.tts.provider === 'elevenlabs';
    const tStart = performance.now();
    const send = (audio: Buffer, mime: string, alignment: Alignment | null | undefined, replay: boolean, timing?: CloneTiming) => {
      res.setHeader('cache-control', 'no-store'); if (replay) res.setHeader('x-nexus-audio', 'replay');
      // where the time went (visible in the browser's network panel): voice server round trip, GPU inference, GPU queue
      const st = [`total;dur=${Math.round(performance.now() - tStart)}`];
      if (timing) { st.push(`voice;dur=${timing.totalMs};desc="${timing.lane}"`); if (timing.inferMs !== undefined) st.push(`infer;dur=${timing.inferMs}`); if (timing.queueMs !== undefined) st.push(`gpuqueue;dur=${timing.queueMs}`); if (timing.colabMs !== undefined) st.push(`net;dur=${Math.max(0, timing.totalMs - timing.colabMs)}`); }
      res.setHeader('server-timing', st.join(', '));
      if (timed) { res.json({ audio: audio.toString('base64'), mime, alignment: alignment ?? null }); return; }
      res.setHeader('content-type', mime); res.end(audio);
    };
    const key = cacheKey(req.ip, text, timed); const hit = audioCache.get(key);
    if (hit && hit.exp > Date.now()) { send(hit.audio, hit.mime, hit.alignment, true); return; }
    // spoken characters are reserved BEFORE the provider is called (parallel requests cannot share the same allowance)
    const ticket = await take(res, 'speech', req.ip, [...text].length); if (!ticket) return;
    const ctl = new AbortController(); res.on('close', () => { if (!res.writableFinished) ctl.abort('client'); });
    const t = setTimeout(() => ctl.abort('timeout'), opts.speechTimeoutMs ?? (cfg.speech.tts.provider === 'clone' ? 90000 : 30000));   // a free Colab GPU is slower than a speech API
    try {
      const out: { audio: Buffer; mime: string; alignment: Alignment | null; timing?: CloneTiming } = timed ? await synthesizeElevenTimed(cfg.speech.tts, text, ctl.signal) : { ...(await synthesize(cfg.speech.tts, text, ctl.signal)), alignment: null };
      cachePut(key, out.audio, out.mime, out.alignment);
      send(out.audio, out.mime, out.alignment, false, out.timing);
    } catch (e) {
      const why = ctl.signal.aborted ? ctl.signal.reason : null;
      if (why === 'timeout') {
        // our time limit: the service may still produce (and bill) the audio, so the characters stay counted
        if (!res.headersSent) res.status(504).json({ error: 'The voice service did not answer in time. The reply is shown as text.', code: 'timeout' });
        else res.end();
        return;
      }
      if (why === 'client') { if (!res.writableEnded) res.end(); return; }   // the visitor stopped it: counted, nothing to send
      // the service returned an error, so no audio was produced: give the characters back (once)
      const se = e instanceof SpeechError ? e : new SpeechError('Speech generation failed.', 500, 'internal');
      void ticket.refund();
      if (!res.headersSent) res.status(se.status === 499 ? 502 : se.status).json({ error: se.message, code: se.code });
      else if (!res.writableEnded) res.end();
    } finally { clearTimeout(t); }
  });
  /** The voices on the configured ElevenLabs account, for the picker in Settings (this computer only). */
  app.get('/api/speech/voices', speechLimit, async (req, res) => {
    if (!isLoopback(req)) { res.status(403).json({ error: 'The voice list is available only on this computer.', code: 'forbidden' }); return; }
    const t = cfg.speech.tts.provider === 'elevenlabs' ? cfg.speech.tts : { ...cfg.speech.tts, provider: 'elevenlabs' as const, baseUrl: cfg.speech.eleven.baseUrl, apiKey: cfg.speech.eleven.apiKey };
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 15000);
    try { res.json({ provider: 'elevenlabs', current: cfg.speech.tts.provider === 'elevenlabs' ? cfg.speech.tts.voice : null, voices: await listElevenVoices(t, ctl.signal) }); }
    catch (e) { const se = e instanceof SpeechError ? e : new SpeechError('Could not load the voice list.', 500, 'internal'); res.status(se.status === 499 ? 504 : se.status).json({ error: se.message, code: se.code }); }
    finally { clearTimeout(tm); }
  });
  /** Transcribes one recorded utterance (raw audio body, ≤ 8 MB). The audio is forwarded and not stored. */
  app.post('/api/transcribe', speechLimit, express.raw({ type: ['audio/*', 'application/octet-stream'], limit: '8mb' }), async (req, res) => {
    const body = req.body as Buffer;
    if (!Buffer.isBuffer(body) || body.length < 100) { res.status(400).json({ error: 'No audio received', code: 'invalid_request' }); return; }
    const mime = String(req.headers['content-type'] ?? 'audio/webm').split(';')[0].trim().toLowerCase();
    if (!/^(audio\/[\w.+-]{1,40}|application\/octet-stream)$/.test(mime)) { res.status(415).json({ error: 'Unsupported audio type', code: 'invalid_request' }); return; }
    if (!sttStatus(cfg.speech.stt).configured) { res.status(503).json({ error: sttStatus(cfg.speech.stt).note, code: 'not_configured' }); return; }
    const ticket = await take(res, 'stt', req.ip, 1); if (!ticket) return;
    const ctl = new AbortController(); res.on('close', () => { if (!res.writableFinished) ctl.abort('client'); });
    const t = setTimeout(() => ctl.abort('timeout'), opts.transcribeTimeoutMs ?? 45000);
    try { res.json({ text: await transcribe(cfg.speech.stt, body, mime, ctl.signal) }); }
    catch (e) {
      const why = ctl.signal.aborted ? ctl.signal.reason : null;
      if (why === 'timeout') { if (!res.headersSent) res.status(504).json({ error: 'The transcription service did not answer in time — please try again or type.', code: 'timeout' }); return; }
      if (why === 'client') { if (!res.writableEnded) res.end(); return; }
      const se = e instanceof SpeechError ? e : new SpeechError('Transcription failed.', 500, 'internal');
      void ticket.refund();
      if (!res.headersSent) res.status(se.status === 499 ? 502 : se.status).json({ error: se.message, code: se.code });
    } finally { clearTimeout(t); }
  });

  /** Detects a local Ollama install (free, offline models) so Settings can offer a one-click setup. Read-only, loopback only. */
  app.get('/api/local-models', async (req, res) => {
    if (!isLoopback(req)) { res.status(403).json({ error: 'Loopback only' }); return; }
    const base = (opts.ollamaUrl ?? process.env.OLLAMA_URL ?? 'http://127.0.0.1:11434').replace(/\/+$/, '');
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 1500);
    try {
      const r = await fetch(`${base}/api/tags`, { signal: ctl.signal });
      if (!r.ok) { res.json({ ollama: { reachable: false, baseUrl: `${base}/v1`, models: [], note: `Ollama answered HTTP ${r.status}` } }); return; }
      const j = (await r.json()) as { models?: { name?: unknown }[] };
      const models = (j.models ?? []).map((m) => String(m.name ?? '')).filter((n) => /^[\w.:/-]{1,120}$/.test(n)).slice(0, 50);
      res.json({ ollama: { reachable: true, baseUrl: `${base}/v1`, models, note: models.length ? `${models.length} model(s) installed` : 'Ollama is running but has no models yet — download one below' } });
    } catch { res.json({ ollama: { reachable: false, baseUrl: `${base}/v1`, models: [], note: 'Ollama is not running on this computer (install it free from ollama.com/download and start it)' } }); }
    finally { clearTimeout(t); }
  });

  /**
   * Downloads an Ollama model from inside the app (replaces the separate setup script). Loopback only; the model
   * name is validated and the request only ever goes to the configured local Ollama. Streams NDJSON progress:
   * {status, completed?, total?} lines, then one final {done:true, ok, message}. Closing the request cancels the download.
   */
  app.post('/api/local-models/pull', async (req, res) => {
    if (!isLoopback(req)) { res.status(403).json({ error: 'Loopback only' }); return; }
    const model = typeof req.body?.model === 'string' ? req.body.model.trim() : '';
    if (!/^[\w.:/-]{1,120}$/.test(model)) { res.status(400).json({ error: 'Invalid model name' }); return; }
    const base = (opts.ollamaUrl ?? process.env.OLLAMA_URL ?? 'http://127.0.0.1:11434').replace(/\/+$/, '');
    const ctl = new AbortController();
    res.on('close', () => { if (!res.writableFinished) ctl.abort(); });
    res.status(200).setHeader('content-type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    const send = (o: Record<string, unknown>) => { if (!res.writableEnded) res.write(`${JSON.stringify(o)}\n`); };
    const finish = (ok: boolean, message: string) => { send({ done: true, ok, message }); res.end(); };
    let r: globalThis.Response;
    try { r = await fetch(`${base}/api/pull`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model, name: model, stream: true }), signal: ctl.signal }); }
    catch { finish(false, 'Ollama is not running on this computer. Install it from ollama.com/download, start it, then try again.'); return; }
    if (!r.ok || !r.body) { finish(false, `Ollama refused the download (HTTP ${r.status}).`); return; }
    const reader = r.body.getReader(); const dec = new TextDecoder(); let buf = ''; let success = false; let error = '';
    try {
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue;
          let j: { status?: unknown; total?: unknown; completed?: unknown; error?: unknown };
          try { j = JSON.parse(line); } catch { continue; }
          if (typeof j.error === 'string') { error = j.error.slice(0, 200); continue; }
          const status = typeof j.status === 'string' ? j.status.slice(0, 80) : '';
          if (status === 'success') success = true;
          send({ status, ...(typeof j.total === 'number' ? { total: j.total } : {}), ...(typeof j.completed === 'number' ? { completed: j.completed } : {}) });
        }
      }
    } catch { if (ctl.signal.aborted) { res.end(); return; } error = error || 'The download was interrupted.'; }
    if (success) finish(true, `${model} is downloaded and ready.`);
    else finish(false, error ? `Ollama could not download ${model}: ${error}` : `The download of ${model} did not finish.`);
  });

  app.use('/api', (_q, r) => { r.status(404).json({ error: 'Not found' }); });
  if (opts.serveDist) {
    const dist = distDir;
    if (existsSync(dist)) {
      app.use(express.static(dist));
      // client-side routes (/app, /learning…) get the page; a missing file (/assets/old-hash.js) is a real 404, not HTML
      app.use((q, r, next) => {
        if ((q.method !== 'GET' && q.method !== 'HEAD') || /\.[a-z0-9]{1,8}$/i.test(q.path)) { r.status(404).type('text/plain').send('Not found'); return; }
        r.sendFile(resolve(dist, 'index.html'), (e) => { if (e) next(e); });
      });
    }
  }
  app.use(errorHandler(opts.log));
  return app;
}
