/**
 * Server-side brain (Assets 41–48, 72–75, 79): research → prompt → provider (streamed when supported)
 * → incremental parse → schema validation (invalid fields dropped, never passed through) → final response.
 * Retries are bounded and only happen before any text has been shown to the user.
 */
import { BrainHeadSchema, BrainResponseSchema, type BrainResponse, type ChatMessage, type ChatRequest, type ResponseMeta, type Source, type StreamEvent } from '../shared/schema';
import { StreamParser } from '../shared/streamParser';
import { demoBrain } from '../shared/demoBrain';
import { isLocalUrl } from './config';
import { buildSystemPrompt, extractJSON, PROMPT_VERSION } from './prompts/system';
import type { ServerConfig } from './config';
import { ProviderError, type ImagePart, type LLMProvider } from './providers/types';
import { parseImageDataUrl } from '../shared/vision';
import { researchQuery, type ResearchProvider } from './research';
import { freshQueryWith, isTimeSensitive, type Freshness } from '../shared/freshness';
import { officeLookup } from '../shared/offices';
import { resolveMode, type ModeId } from '../shared/modes';
import { checkCitations } from '../shared/citations';
import { isDeepDive, isMindDive, scholarQuery } from '../shared/scientist';
import { nothingToPicture } from '../shared/visual';
import { detectEmergency } from '../shared/safety';
import { allowedVisual, applyModePermissions } from './modes/permissions';

/** Asset 44 — context window policy: newest messages within count & char budgets, starting with a user turn. */
export function trimHistory(messages: ChatMessage[], maxMessages: number, maxChars: number): ChatMessage[] {
  const out: ChatMessage[] = []; let chars = 0;
  for (let i = messages.length - 1; i >= 0 && out.length < maxMessages; i--) {
    const m = messages[i];
    if (chars + m.content.length > maxChars && out.length) break;
    out.unshift(m); chars += m.content.length;
  }
  while (out.length && out[0].role !== 'user') out.shift();
  const merged: ChatMessage[] = [];
  for (const m of out) { const p = merged.at(-1); if (p && p.role === m.role) p.content = `${p.content}\n${m.content}`.slice(-6000); else merged.push({ ...m }); }
  return merged;
}

/** Asset 48 — validate, dropping invalid optional fields rather than passing them on. */
export function coerceBrainResponse(raw: unknown): { value: BrainResponse | null; dropped: string[]; error?: string } {
  const dropped: string[] = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { value: null, dropped, error: 'output is not a JSON object' };
  const obj: Record<string, unknown> = { ...(raw as Record<string, unknown>) };
  for (const k of Object.keys(obj)) if (!(k in BrainResponseSchema.shape)) { delete obj[k]; dropped.push(k); }
  for (let i = 0; i < 16; i++) {
    const r = BrainResponseSchema.safeParse(obj);
    if (r.success) return { value: r.data, dropped };
    const keys = new Set(r.error.issues.map((x) => String(x.path[0] ?? '')));
    if (keys.has('reply') || keys.has('')) return { value: null, dropped, error: r.error.issues.map((x) => `${x.path.join('.')}: ${x.message}`).join('; ') };
    for (const k of keys) { delete obj[k]; dropped.push(k); }
  }
  return { value: null, dropped, error: 'could not coerce output' };
}

type Emit = (e: StreamEvent) => void;

/** What the server records about a time-sensitive answer — decided from the real retrieval, never from model text. */
/** what a specialist looks up: the subject only. For code, the question without its code; for law, with the jurisdiction. */
export function subjectFor(mode: ModeId, req: ChatRequest): string | null {
  if (mode === 'it') { const t = req.messages.at(-1)!.content.replace(/```[\s\S]*?(?:```|$)/g, ' ').replace(/https?:\/\/\S+|\S*[/\\]\S*[/\\]\S*|\S+@\S+/g, ' '); const q = researchQuery(t).slice(0, 110); return q.split(/\s+/).length > 1 ? q : scholarQuery(req.messages); }
  const s = scholarQuery(req.messages); return s && mode === 'legal' && req.modeOptions?.jurisdiction ? `${s} ${req.modeOptions.jurisdiction}` : s;
}
export function freshnessOf(sources: Source[], meta: ResponseMeta, req: ChatRequest): Freshness {
  const best = sources[0];
  if (best) {
    // the newest page date among the sources: when every dated source is old, say so (a page's date is not the event's date)
    const dated = sources.map((s) => (s.publishedAt ? Date.parse(s.publishedAt) : NaN)).filter((n) => !Number.isNaN(n));
    const newest = dated.length ? Math.max(...dated) : null;
    const old = newest !== null && Date.now() - newest > 365 * 86_400_000;
    return { timeSensitive: true, verified: true, checkedAt: best.retrievedAt, source: { title: best.title, url: best.url, authority: best.authority ?? 'other', updatedAt: best.publishedAt ?? null }, count: sources.length, via: meta.research.provider ?? undefined, ...(old ? { note: `The newest dated source was last updated on ${new Date(newest!).toISOString().slice(0, 10)}; this may have changed since.` } : {}) };
  }
  const note = !resolveMode(req.mode).permissions.research ? 'Live research is not available in this mode.'
    : !req.verifyCurrent && !req.research ? 'Automatic checking of current facts is turned off.'
      : meta.research.error ?? 'No live source could be retrieved.';
  return { timeSensitive: true, verified: false, checkedAt: null, source: null, note };
}

export class BrainService {
  /** `freshResearch`: the search used to verify time-sensitive questions (defaults to the research provider) */
  constructor(private cfg: ServerConfig, private provider: LLMProvider, private research: ResearchProvider | null, private freshResearch: ResearchProvider | null = research, /** where scientist mode looks up its references */ private scholar: ResearchProvider | null = research, /** each specialist mode's own places (research/shelves.ts) */ private shelves: Partial<Record<ModeId, ResearchProvider>> = {}) {}
  /** recent verification searches, so the same question asked again within ten minutes costs no new search */
  private cache = new Map<string, { at: number; sources: Source[] }>();
  private cached(q: string): Source[] | null { const c = this.cache.get(q); if (!c) return null; if (Date.now() - c.at > 600_000) { this.cache.delete(q); return null; } return c.sources; }
  private remember(q: string, sources: Source[]) { if (this.cache.size >= 100) this.cache.delete(this.cache.keys().next().value!); this.cache.set(q, { at: Date.now(), sources }); }
  /** Small local models (Ollama, LM Studio) often run with a 2–4k token context: send them a compact prompt and shorter history. */
  get compact(): boolean {
    if (this.cfg.promptMode === 'compact') return true;
    if (this.cfg.promptMode === 'full') return false;
    return this.provider.id === 'openai' && isLocalUrl(this.cfg.openai.baseUrl);
  }

  /**
   * Live sources for this turn. Research runs when the user turned it on — and, for a time-sensitive question (who holds
   * an office now, dates, prices, "latest"…), automatically, so the answer does not rest on the model's stale training
   * data. Only where the mode permits research.
   */
  private async gatherSources(req: ChatRequest, signal: AbortSignal, emit: Emit, meta: ResponseMeta, fresh: boolean): Promise<Source[]> {
    const auto = fresh && req.verifyCurrent && !req.research;
    // a specialist mode looks up the subject of every real question on its own shelf (scientist mode puts the references on the board)
    const mode = resolveMode(req.mode).id; const shelf = this.shelves[mode] ?? (mode === 'scientist' ? this.scholar ?? this.research : null);
    const last = req.messages.at(-1)!.content; const topic = shelf && req.lookUp !== false && !fresh && !nothingToPicture(last) ? subjectFor(mode, req) : null;
    if ((!req.research && !auto && !topic) || !resolveMode(req.mode).permissions.research) return [];   // research only where the mode permits it
    if (auto) meta.autoResearch = true;
    const provider = fresh ? this.freshResearch ?? this.research : topic ? shelf : this.research;
    meta.research.provider = provider?.id ?? null;
    if (!provider || !provider.configured().ok) {
      meta.research.error = provider ? provider.configured().note : 'No research provider is configured on the server (RESEARCH_PROVIDER).';
      return [];
    }
    emit({ type: 'status', stage: 'researching' });
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), fresh ? 14000 : topic && mode !== 'scientist' ? 7000 : 9000);
    const onAbort = () => ctl.abort(); signal.addEventListener('abort', onAbort);
    try {
      const text = req.messages.at(-1)!.content;
      const previous = req.messages.filter((m) => m.role === 'user').at(-2)?.content;
      const q = fresh ? freshQueryWith(text, previous) || researchQuery(text) : topic ?? researchQuery(text);
      const key = fresh || topic ? `${provider.id}|${q.toLowerCase()}` : '';
      let s: Source[] = (key && this.cached(key)) || [];
      // "who is the chief minister of …" / "prime minister of …": read the office's own page first (one request, structured)
      const plan = fresh && !s.length ? officeLookup(text) : null;
      if (plan && provider.officeholders) s = await provider.officeholders(plan, ctl.signal).catch(() => []);
      if (!s.length && q) s = await provider.search(q, ctl.signal, { fresh, study: !!topic });
      if (!s.length && fresh && researchQuery(text) && researchQuery(text) !== q) s = await provider.search(researchQuery(text), ctl.signal, { fresh });
      if (key && s.length) this.remember(key, s);
      meta.research.used = s.length > 0; meta.research.count = s.length;
      if (!s.length) meta.research.error = 'The search returned no results.';
      emit({ type: 'sources', sources: s });
      return s;
    } catch (e) {
      meta.research.error = `Research failed: ${ctl.signal.aborted ? 'timed out' : (e as Error).message}`;
      return [];
    } finally { clearTimeout(t); signal.removeEventListener('abort', onAbort); }
  }

  async handle(req: ChatRequest, clientSignal: AbortSignal, emit: Emit = () => {}): Promise<{ response: BrainResponse; meta: ResponseMeta }> {
    const t0 = Date.now();
    const meta: ResponseMeta = { provider: this.provider.id, model: this.provider.model, isLLM: this.provider.id !== 'demo', latencyMs: 0, streamed: false, repaired: false, droppedFields: [], degraded: false, historySent: 0, promptVersion: PROMPT_VERSION, research: { used: false, provider: null, count: 0 } };
    // mode orchestration: an unknown or disabled mode runs as default; safety notices are decided here, not by the model
    const mode = resolveMode(req.mode); if (mode.id !== req.mode) req = { ...req, mode: mode.id };
    meta.mode = mode.id;
    const safety = detectEmergency(req.messages.at(-1)!.content); if (safety) meta.safety = safety;
    if (mode.notice) meta.notice = mode.notice;
    // the mode's permissions apply to everything the model sends: the early HEAD (visual) and the final answer
    const outer = emit; let read: Source[] = [];
    emit = (e) => outer(e.type === 'head' ? { ...e, head: { ...e.head, visual: allowedVisual(mode.id, e.head.visual) } } : e);
    // on the scientist's board a reference stays only where the page that was read supports the sentence
    const refs = (r: BrainResponse): BrainResponse => { if (mode.id !== 'scientist') return r; const c = checkCitations(r.reply, read); return { ...r, reply: c.text, citations: (r.citations ?? []).filter((n) => c.kept.includes(n)) }; };
    const permit = (r: BrainResponse) => { const x = applyModePermissions(mode.id, r); if (x.removed.length) meta.withheld = [...new Set([...(meta.withheld ?? []), ...x.removed])]; return refs(x.response); };
    // a frame this model cannot see (or that is not a valid image) is dropped, so the prompt never claims one is attached
    if (req.context?.vision?.frame && (!this.provider.supportsVision || !parseImageDataUrl(req.context.vision.frame))) req = { ...req, context: { ...req.context, vision: { ...req.context.vision, frame: undefined } } };
    const fresh = isTimeSensitive(req.messages.at(-1)!.content);
    const sources = read = await this.gatherSources(req, clientSignal, emit, meta, fresh);
    if (fresh) meta.freshness = freshnessOf(sources, meta, req);
    if (clientSignal.aborted) throw new ProviderError('Request cancelled', 'cancelled', 499);

    if (!meta.isLLM) {
      const response = permit(demoBrain(sources.length && !req.research ? { ...req, research: true } : req, sources));
      emit({ type: 'head', head: BrainHeadSchema.parse(response) });
      emit({ type: 'delta', text: response.reply });   // one chunk: the demo brain does not stream
      meta.latencyMs = Date.now() - t0;
      return { response, meta };
    }
    const status = this.provider.configured();
    if (!status.ok) throw new ProviderError(status.note ?? 'The AI provider is not configured.', 'unconfigured', 503);

    const history = this.compact
      ? trimHistory(req.messages, Math.min(this.cfg.historyMaxMessages, 10), Math.min(this.cfg.historyMaxChars, 6000))
      : trimHistory(req.messages, this.cfg.historyMaxMessages, this.cfg.historyMaxChars);
    meta.promptMode = this.compact ? 'compact' : 'full';
    meta.historySent = history.length;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort('timeout'), this.cfg.timeoutMs);
    const onAbort = () => ctl.abort('client'); clientSignal.addEventListener('abort', onAbort);
    const useStream = req.stream && this.provider.supportsStreaming;
    try {
      for (let attempt = 0; ; attempt++) {
        let sentText = false;
        try {
          const out = useStream
            ? await this.streamed(req, history, sources, ctl.signal, emit, meta, () => (sentText = true))
            : await this.json(req, history, sources, ctl.signal, meta);
          const permitted = permit(out);
          emit({ type: 'head', head: BrainHeadSchema.parse(permitted) });
          if (!useStream) emit({ type: 'delta', text: permitted.reply });
          meta.latencyMs = Date.now() - t0; meta.model = this.provider.model; meta.provider = this.provider.lastServedBy ?? this.provider.id;   // what actually answered (may be a fallback)
          return { response: permitted, meta };
        } catch (e) {
          const pe = e instanceof ProviderError ? e : new ProviderError((e as Error).message, 'internal', 500);
          if (!pe.retryable || sentText || attempt >= this.cfg.maxRetries || ctl.signal.aborted) throw pe;
          await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
        }
      }
    } catch (e) {
      if (ctl.signal.aborted) throw new ProviderError(ctl.signal.reason === 'client' ? 'Request cancelled' : `The AI provider did not respond within ${Math.round(this.cfg.timeoutMs / 1000)}s.`, ctl.signal.reason === 'client' ? 'cancelled' : 'timeout', ctl.signal.reason === 'client' ? 499 : 504);
      throw e;
    } finally { clearTimeout(timer); clientSignal.removeEventListener('abort', onAbort); }
  }

  /** a deep dive on the whiteboard, in the textbook or in the body needs more room than a chat reply */
  private room(req: ChatRequest) { const mode = resolveMode(req.mode).id; return mode === 'scientist' || (mode === 'default' && isMindDive(req.messages.at(-1)!.content)) || ((mode === 'education' || mode === 'medical' || mode === 'it' || mode === 'legal') && isDeepDive(req.messages.at(-1)!.content)) ? Math.max(this.cfg.maxTokens, 2600) : this.cfg.maxTokens; }
  /** Live Vision: the camera frame sent with this question goes to the model with the newest user message (vision models only) */
  private images(req: ChatRequest): { images?: ImagePart[] } {
    const img = this.provider.supportsVision ? parseImageDataUrl(req.context?.vision?.frame) : null;
    return img ? { images: [{ mime: img.mime, data: img.data }] } : {};
  }

  private async streamed(req: ChatRequest, history: ChatMessage[], sources: Source[], signal: AbortSignal, emit: Emit, meta: ResponseMeta, onSent: () => void): Promise<BrainResponse> {
    const parser = new StreamParser();
    const system = buildSystemPrompt(req, { streaming: true, sources, compact: this.compact, fresh: isTimeSensitive(req.messages.at(-1)!.content) });
    emit({ type: 'status', stage: 'thinking' });
    await this.provider.stream({ system, messages: history, maxTokens: this.room(req), temperature: this.cfg.temperature, json: false, ...this.images(req) }, signal, (chunk) => {
      const { delta, headParsed } = parser.feed(chunk);
      if (headParsed) { const h = BrainHeadSchema.safeParse(parser.head); if (h.success) emit({ type: 'head', head: h.data }); }
      if (delta) { onSent(); emit({ type: 'delta', text: delta }); }
    });
    meta.streamed = true;
    const p = parser.end();
    if (!p.text) throw new ProviderError('The model produced no reply text.', 'malformed', 502, true);
    const head = BrainHeadSchema.safeParse(p.head ?? {});
    if (!head.success || p.headError) meta.droppedFields.push('head');
    let extra: Record<string, unknown> = {};
    if (p.metaRaw) { try { extra = extractJSON(p.metaRaw) as Record<string, unknown>; } catch { meta.droppedFields.push('meta'); } }
    // a visual may come in the HEAD line or (some models) in META; a later valid one wins over an empty one
    const rawVisual = (extra as { visual?: unknown }).visual ?? (p.head as { visual?: unknown } | null)?.visual ?? null;
    const merged = { ...(head.success ? head.data : {}), ...extra, reply: p.text };
    if ((merged as { visual?: unknown }).visual == null && head.success && head.data.visual) (merged as { visual?: unknown }).visual = head.data.visual;
    const c = coerceBrainResponse(merged);
    meta.droppedFields.push(...c.dropped);
    if (rawVisual && c.value && !c.value.visual) meta.droppedFields.push('visual');
    if (!c.value) { meta.degraded = true; return BrainResponseSchema.parse({ reply: p.text.slice(0, 6000) }); }
    return c.value;
  }

  private async json(req: ChatRequest, history: ChatMessage[], sources: Source[], signal: AbortSignal, meta: ResponseMeta): Promise<BrainResponse> {
    const system = buildSystemPrompt(req, { streaming: false, sources, compact: this.compact, fresh: isTimeSensitive(req.messages.at(-1)!.content) });
    const call = (msgs: ChatMessage[]) => this.provider.complete({ system, messages: msgs, maxTokens: this.room(req), temperature: this.cfg.temperature, json: true, ...this.images(req) }, signal);
    let text = await call(history);
    let res: ReturnType<typeof coerceBrainResponse>;
    try { res = coerceBrainResponse(extractJSON(text)); } catch (e) { res = { value: null, dropped: [], error: (e as Error).message }; }
    if (!res.value) {
      meta.repaired = true;
      text = await call([...history, { role: 'assistant', content: text.slice(0, 3000) }, { role: 'user', content: `SYSTEM NOTICE: your previous output was invalid (${(res.error ?? '').slice(0, 200)}). Reply again with ONLY the JSON object described in the system prompt.` }]);
      try { res = coerceBrainResponse(extractJSON(text)); } catch (e) { res = { value: null, dropped: [], error: (e as Error).message }; }
    }
    if (!res.value) {
      meta.degraded = true;
      const plain = text.replace(/```[\s\S]*?```/g, '').replace(/[{}"]/g, '').trim().slice(0, 1500) || 'Sorry — the language model returned something I could not understand.';
      return BrainResponseSchema.parse({ reply: plain, expression: 'confused' });
    }
    meta.droppedFields.push(...res.dropped);
    return res.value;
  }

  async summarize(messages: ChatMessage[], signal: AbortSignal): Promise<string> {
    if (this.provider.id === 'demo') {
      const users = messages.filter((m) => m.role === 'user').map((m) => m.content.slice(0, 80));
      return `Demo session (${messages.length} messages, not an AI summary). Topics the user raised: ${users.slice(-5).join(' | ')}`.slice(0, 600);
    }
    const text = await this.provider.complete({
      system: 'Summarize this conversation in at most 3 short sentences for future context. Include only non-sensitive, useful facts and preferences the user shared. Plain text.',
      messages: trimHistory([...messages, { role: 'user', content: 'Summarize our conversation now.' }], 30, 16000), maxTokens: 200, temperature: 0.2, json: false,
    }, signal);
    return text.trim().slice(0, 600);
  }
}
