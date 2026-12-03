/**
 * AI model router (Department 1). Wraps the existing provider adapters — it does not replace them.
 *
 *  - Task routing: each task type (chat, vision, tasks) gets an ordered chain of providers. LLM_ROUTE_<TASK> puts one
 *    provider first for that task, e.g. LLM_ROUTE_VISION=gemini while chat runs on Groq.
 *  - Fallback: LLM_FALLBACK_PROVIDERS (comma list) are tried, in order, when the one before fails with an error another
 *    provider could fix (network, rate limit, overload, rejected key, missing model). Only CONFIGURED providers join.
 *  - Never on cancellation or timeout of the request itself, never after streamed text reached the user (no mixed
 *    answers), never with the demo brain as a "fallback" (the demo is not an AI and must not silently replace one).
 *  - Requests with images skip providers that cannot see.
 */
import type { ServerConfig } from '../config';
import { ProviderError, type CompletionRequest, type LLMProvider } from './types';

export const ROUTE_TASKS = ['chat', 'vision', 'tasks'] as const;
export type RouteTask = (typeof ROUTE_TASKS)[number];
export type ProviderName = ServerConfig['provider'];
const NAMES: ProviderName[] = ['gemini', 'openai', 'anthropic', 'demo'];
const asName = (v: string | undefined): ProviderName | null => { const s = (v ?? '').trim().toLowerCase(); return (NAMES as string[]).includes(s) ? (s as ProviderName) : null; };

export interface RoutingConfig { fallback: ProviderName[]; routes: Partial<Record<RouteTask, ProviderName>> }

export function readRouting(env: NodeJS.ProcessEnv): RoutingConfig {
  const fallback = (env.LLM_FALLBACK_PROVIDERS ?? '').split(',').map(asName).filter((n): n is ProviderName => !!n && n !== 'demo');
  const routes: RoutingConfig['routes'] = {};
  for (const t of ROUTE_TASKS) { const n = asName(env[`LLM_ROUTE_${t.toUpperCase()}`]); if (n && n !== 'demo') routes[t] = n; }
  return { fallback: [...new Set(fallback)], routes };
}

/** Errors where another provider may well succeed. Bad output (malformed) and cancellations are not among them. */
export function shouldFallBack(e: unknown, signal: AbortSignal): boolean {
  if (signal.aborted) return false;
  if (!(e instanceof ProviderError)) return false;
  if (e.code === 'cancelled' || e.code === 'malformed' || e.code === 'timeout') return false;
  return e.code === 'network' || e.code === 'rate_limited' || e.code === 'unconfigured' || e.code === 'provider' || e.retryable;
}

/** Ordered, de-duplicated chain for one task: the task's route, then the primary provider, then the fallbacks. */
export function chainFor(task: RouteTask, primary: ProviderName, r: RoutingConfig): ProviderName[] {
  const first = r.routes[task];
  const order = [...(first ? [first] : []), primary, ...r.fallback];
  return [...new Set(order)];
}

export class RoutedProvider implements LLMProvider {
  private last: LLMProvider;
  /** which provider answered the latest request (null until one did) — shown in status and reply meta */
  lastServedBy: string | null = null;
  constructor(public readonly task: RouteTask, private readonly chain: LLMProvider[], private readonly log?: (m: string) => void) {
    if (!chain.length) throw new Error('RoutedProvider needs at least one provider');
    this.last = chain[0];
  }
  get primary(): LLMProvider { return this.chain[0]; }
  /** the routed provider's identity is its first provider's: "demo" checks and local-model checks keep working */
  get id() { return this.primary.id; }
  /** the model that actually answered last (a fallback's when one was used), else the first provider's */
  get model() { return this.last.model; }
  get supportsStreaming() { return this.primary.supportsStreaming; }
  get supportsVision() { return this.chain.some((p) => p.supportsVision); }
  providers(): { id: string; model: string | null; configured: boolean; vision: boolean }[] {
    return this.chain.map((p) => ({ id: p.id, model: p.model, configured: p.configured().ok, vision: p.supportsVision }));
  }
  configured() { return this.primary.configured().ok ? this.primary.configured() : (this.chain.find((p) => p.configured().ok)?.configured() ?? this.primary.configured()); }
  label() { const extra = this.chain.length - 1; return extra > 0 ? `${this.primary.label()} (+${extra} fallback${extra > 1 ? 's' : ''})` : this.primary.label(); }

  private candidates(req: CompletionRequest): LLMProvider[] {
    // the first provider is always tried (its own error explains a misconfiguration); later ones only when ready
    const ready = this.chain.filter((p, i) => i === 0 || p.configured().ok);
    return req.images?.length ? ready.filter((p) => p.supportsVision) : ready;
  }
  private async run<T>(req: CompletionRequest, signal: AbortSignal, call: (p: LLMProvider, emitted: () => boolean) => Promise<T>, emitted: () => boolean): Promise<T> {
    const list = this.candidates(req);
    if (!list.length) throw new ProviderError('No configured AI model on this server can take images.', 'unconfigured', 503);
    let lastErr: unknown;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      try {
        const out = await call(p, emitted);
        this.last = p; this.lastServedBy = p.id;
        return out;
      } catch (e) {
        lastErr = e;
        const more = i < list.length - 1;
        if (!more || emitted() || !shouldFallBack(e, signal)) throw e;
        this.log?.(`router(${this.task}): ${p.id} failed (${(e as ProviderError).code}); trying ${list[i + 1].id}`);
      }
    }
    throw lastErr;
  }
  complete(req: CompletionRequest, signal: AbortSignal): Promise<string> {
    return this.run(req, signal, (p) => p.complete(req, signal), () => false);
  }
  stream(req: CompletionRequest, signal: AbortSignal, onText: (t: string) => void): Promise<string> {
    let sent = false;
    return this.run(req, signal, (p) => (p.supportsStreaming
      ? p.stream(req, signal, (t) => { if (t) sent = true; onText(t); })
      : p.complete(req, signal).then((t) => { sent = true; onText(t); return t; })), () => sent);
  }
}
