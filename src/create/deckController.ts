/**
 * Creation Studio — the presentation session. The page, the voice commands and the conversation hand-off all drive
 * this one controller: brief → outline (reviewable) → slides (written in batches, with progress) → edit / regenerate
 * single slides → export. Every change is saved to the local artifact workspace.
 */
import { convertSlide, DeckSchema, tidyDeck, deckFileName, exportIssues, isPresentationRequest, newId, parseDeckCommand, requestedSlideCount, slideRef, slideTexts, themeFor, THEME_IDS,
  type Deck, type DeckBrief, type Layout, type Outline, type OutlineSlide, type Slide } from '../../shared/deck';
import { nextStyle, STYLE_LOOKS, STYLES, styleForTopic, styleLook } from '../../shared/deckStyle';
import { asksForDesign, type Free } from '../../shared/free';
import { SLIDE_H, SLIDE_W, slideToFree } from '../../shared/deckLayout';
import { needFont } from './fonts';
import { COLOUR_PARTS, contrast, forSlide, lookForTopic, lookInRequest, nextLook, parseLook, type Look, type SlideLook, type StyleId } from '../../shared/look';
import { saveBlob, studioPost, StudioError } from '../studios/api';
import { API_BASE, WEB_DEMO } from '../webDemo';
import { creations, debouncedSave } from './store';

export type Phase = 'brief' | 'outline' | 'deck';
export interface DeckState {
  phase: Phase; brief: DeckBrief; outline: Outline | null; deck: Deck | null; selected: number;
  busy: string | null; progress: { done: number; total: number } | null; error: string | null; note: string | null;
  artifactId: string | null;
}
const emptyBrief = (): DeckBrief => ({ prompt: '', slides: 10, audience: '', purpose: '', source: '', sourceName: '' });
const BATCH = 4;
const plainSlide = (s: Slide): Slide => { const { look: _l, ...rest } = s; return rest as Slide; };

/** Builds the file on the NEXUS server (nothing is stored there) and returns it. */
export async function deckFile(deck: Deck, format: 'pptx' | 'pdf'): Promise<Blob> {
  const issues = exportIssues(deck); if (issues.length) throw new StudioError(issues[0]);
  if (WEB_DEMO) throw new StudioError('Exporting needs the NEXUS server (this is the offline web demo).');
  let r: Response;
  try { r = await fetch(`${API_BASE}/api/files/deck`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ format, deck }), signal: AbortSignal.timeout(90_000) }); }
  catch { throw new StudioError('Could not reach the NEXUS server.'); }
  if (!r.ok) { const j = await r.json().catch(() => ({})) as { error?: string; issues?: string[] }; throw new StudioError(`${j.error ?? 'The file could not be created.'}${j.issues?.length && !j.error?.includes(j.issues[0]) ? ` — ${j.issues[0]}` : ''}`); }
  return r.blob();
}

/** the first chosen font that cannot be loaded, if any */
export const missingFont = async (l: { headFont?: string; bodyFont?: string }) => { for (const f of new Set([l.headFont, l.bodyFont])) if (f && !(await needFont(f))) return f; return null; };

export class DeckController {
  /** a look chosen before there are any slides (while the outline is being agreed) */
  nextLook: Look | null = null;
  version = 0;
  private saver = debouncedSave(() => this.save());
  s: DeckState = { phase: 'brief', brief: emptyBrief(), outline: null, deck: null, selected: 0, busy: null, progress: null, error: null, note: null, artifactId: null };
  /** told about finished work (the page speaks it through the robot) */
  onAnnounce: ((text: string) => void) | null = null;
  private subs = new Set<() => void>();
  private ctl: AbortController | null = null;
  subscribe(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f); }; }
  private set(p: Partial<DeckState>) { this.s = { ...this.s, ...p }; this.version++; this.subs.forEach((f) => f()); }
  private say(t: string) { this.set({ note: t }); this.onAnnounce?.(t); }
  /** forget the last message or error (the chat reads the next one as the answer to its own step) */
  clearStatus() { this.set({ note: null, error: null }); }

  reset() { this.cancel(); this.set({ phase: 'brief', brief: emptyBrief(), outline: null, deck: null, selected: 0, error: null, note: null, artifactId: null, progress: null }); }
  setBrief(p: Partial<DeckBrief>) { this.set({ brief: { ...this.s.brief, ...p } }); }
  cancel() { this.ctl?.abort(); this.ctl = null; if (this.s.busy) this.set({ busy: null, progress: null, note: 'Stopped.' }); }

  private async run<T>(label: string, f: () => Promise<T>): Promise<T | undefined> {
    this.set({ busy: label, error: null });
    try { return await f(); } catch (e) { if ((e as Error).name !== 'AbortError') this.set({ error: (e as Error).message }); return undefined; } finally { this.set({ busy: null, progress: null }); }
  }

  /* -------------------------------------------------------------- outline */
  async makeOutline(auto = false) {
    const b = this.s.brief;
    if (b.prompt.trim().length < 3) { this.set({ error: 'Describe the presentation first.' }); return; }
    const r = await this.run('Planning the outline', () => studioPost<{ outline: Outline }>('/api/create/deck/outline', b, 90_000));
    if (!r) return;
    this.set({ outline: r.outline, phase: 'outline' });
    if (auto) await this.makeSlides(); else this.say(`Here is a ${r.outline.slides.length}-slide outline for “${r.outline.title}”. Review it, then generate the slides.`);
  }
  /** an outline kept elsewhere (the chat message that shows it) becomes the open one */
  openOutline(brief: DeckBrief, outline: Outline) { this.cancel(); this.set({ phase: 'outline', brief, outline, deck: null, selected: 0, error: null, note: null, artifactId: null }); }
  editOutline(f: (o: Outline) => Outline) { if (this.s.outline) this.set({ outline: f(this.s.outline) }); }
  outlineSlide(i: number, p: Partial<OutlineSlide>) { this.editOutline((o) => ({ ...o, slides: o.slides.map((s, k) => (k === i ? { ...s, ...p } : s)) })); }
  outlineAdd(after: number) { this.editOutline((o) => (o.slides.length >= 30 ? o : { ...o, slides: [...o.slides.slice(0, after + 1), { title: 'New slide', layout: 'bullets', intent: '' }, ...o.slides.slice(after + 1)] })); }
  outlineRemove(i: number) { this.editOutline((o) => (o.slides.length <= 2 ? o : { ...o, slides: o.slides.filter((_, k) => k !== i) })); }
  outlineMove(i: number, d: -1 | 1) { this.editOutline((o) => { const j = i + d; if (j < 0 || j >= o.slides.length) return o; const s = o.slides.slice(); [s[i], s[j]] = [s[j], s[i]]; return { ...o, slides: s }; }); }

  /* -------------------------------------------------------------- slides */
  async makeSlides() {
    const o = this.s.outline; if (!o) return;
    this.ctl = new AbortController();
    const brief = { prompt: this.s.brief.prompt, audience: this.s.brief.audience, purpose: this.s.brief.purpose, source: this.s.brief.source, sourceName: this.s.brief.sourceName };
    const slides: Slide[] = [];
    const ok = await this.run('Writing the slides', async () => {
      for (let from = 0; from < o.slides.length; from += BATCH) {
        if (this.ctl?.signal.aborted) throw Object.assign(new Error('stopped'), { name: 'AbortError' });
        const to = Math.min(o.slides.length, from + BATCH);
        this.set({ progress: { done: from, total: o.slides.length }, busy: `Writing slides ${from + 1}–${to} of ${o.slides.length}` });
        const r = await studioPost<{ slides: Slide[] }>('/api/create/deck/slides', { brief, outline: o, from, to }, 150_000);
        slides.push(...r.slides.map((s) => ({ ...s, id: newId() })));
      }
      return true;
    });
    if (!ok) return;
    const prev = this.s.deck;
    const deck: Deck = { id: prev?.id || newId(), title: o.title, subtitle: o.subtitle, project: prev?.project ?? '', audience: brief.audience, purpose: brief.purpose, theme: prev?.theme ?? 'midnight', ...(prev?.accent ? { accent: prev.accent } : {}), look: prev ? prev.look : this.firstLook(brief.prompt), slides };
    if (!deck.look) delete deck.look;
    this.nextLook = null;
    this.set({ deck, phase: 'deck', selected: 0 });
    await this.save();
    const needs = exportIssues(deck).length;
    this.say(`Your ${slides.length}-slide presentation “${deck.title}” is ready.${needs ? ` ${needs} slide${needs > 1 ? 's need' : ' needs'} your data before export.` : ' You can preview it, edit any slide, or download it.'}`);
  }

  async regenerate(i: number, instruction = '', layout?: Layout, fresh = false) {
    const d = this.s.deck; if (!d) return;
    if (d.slides[i]?.free && !fresh && !layout) return this.redesign(instruction || 'Improve this slide.', i);   // words and design change together
    const brief = { prompt: this.s.brief.prompt || d.title, audience: d.audience, purpose: d.purpose, source: this.s.brief.source, sourceName: this.s.brief.sourceName };
    const r = await this.run(fresh ? 'Writing the new slide' : `Rewriting slide ${i + 1}`, () => studioPost<{ slide: Slide }>('/api/create/deck/slide', { brief, deckTitle: d.title, titles: d.slides.map((s) => s.title || s.layout), index: i, slide: d.slides[i], instruction, ...(layout ? { layout } : {}), fresh }, 90_000));
    if (!r) return;
    this.updateSlide(i, { ...r.slide, id: d.slides[i].id, ...(d.slides[i].look ? { look: d.slides[i].look } : {}) });
    this.say(fresh ? `Added slide ${i + 1}.` : `Slide ${i + 1} is rewritten.`);
  }

  /** applies one instruction to the whole deck ("make it more formal"), slide count, order, layouts and pictures kept */
  async rewriteAll(instruction: string) {
    const d = this.s.deck; if (!d) return;
    const brief = { prompt: `${(this.s.brief.prompt || d.title).slice(0, 1400)}\n\nApply this change to every slide, keeping the facts: ${instruction.slice(0, 400)}`, audience: d.audience, purpose: d.purpose, source: this.s.brief.source, sourceName: this.s.brief.sourceName };
    const all: Slide[] = []; const n = d.slides.length; this.ctl = new AbortController();
    const ok = await this.run('Rewriting the slides', async () => {
      // a request holds one outline of at most 30 slides; longer decks are sent in parts
      for (let from = 0; from < n; from += BATCH) {
        if (this.ctl?.signal.aborted) throw Object.assign(new Error('stopped'), { name: 'AbortError' });
        const to = Math.min(n, from + BATCH); const base = Math.min(Math.max(0, n - 30), Math.floor(from / 24) * 24);
        const part = d.slides.slice(base, base + 30).map((s) => ({ title: s.title || s.layout, layout: s.layout, intent: `Now says: ${slideTexts(s).slice(1).join('; ')}`.slice(0, 240) }));
        this.set({ progress: { done: from, total: n }, busy: `Rewriting slides ${from + 1}–${to} of ${n}` });
        const outline = part.length > 1 ? part : [...part, { title: 'End', layout: 'closing' as const, intent: '' }];
        const r = await studioPost<{ slides: Slide[] }>('/api/create/deck/slides', { brief, outline: { title: d.title, subtitle: d.subtitle, slides: outline }, from: from - base, to: to - base }, 150_000);
        all.push(...r.slides.map((s, k): Slide => {
          const old = d.slides[from + k]; if (old.free) return old;   // rewritten below, in its own design
          // figures the deck already holds are kept as they are; only the words around them change
          if (old.layout === 'chart' || old.layout === 'table' || old.layout === 'stats') return { ...old, title: s.title || old.title, notes: s.notes || old.notes };
          return { ...s, id: old.id, ...(old.image ? { image: old.image } : {}), ...(old.look ? { look: old.look } : {}) };
        }));
      }
      return true;
    });
    if (!ok) return;
    this.edit((x) => ({ ...x, slides: all }));
    for (const [i, s] of all.entries()) if (s.free && !this.s.error) await this.redesign(`Keep the design. Change only the words: ${instruction}`, i);
    this.say('Every slide is rewritten.');
  }

  /* -------------------------------------------------------------- editing */
  private edit(f: (d: Deck) => Deck, selected?: number) {
    if (!this.s.deck) return;
    const deck = f(this.s.deck);
    this.set({ deck, ...(selected !== undefined ? { selected: Math.max(0, Math.min(deck.slides.length - 1, selected)) } : {}) });
    this.saver.soon();
  }
  select(i: number) { this.set({ selected: i }); }
  updateSlide(i: number, s: Slide) { this.edit((d) => ({ ...d, slides: d.slides.map((x, k) => (k === i ? s : x)) })); }
  patchSlide(i: number, p: Partial<Slide>) { const d = this.s.deck; if (d) this.updateSlide(i, { ...d.slides[i], ...p } as Slide); }
  setLayout(i: number, l: Layout) { const d = this.s.deck; if (d) this.updateSlide(i, convertSlide(d.slides[i], l)); }
  removeSlide(i: number) { if ((this.s.deck?.slides.length ?? 0) <= 1) { this.set({ error: 'A presentation needs at least one slide.' }); return; } this.edit((d) => ({ ...d, slides: d.slides.filter((_, k) => k !== i) }), Math.min(i, (this.s.deck?.slides.length ?? 2) - 2)); }
  moveSlide(from: number, to: number) { this.edit((d) => { if (to < 0 || to >= d.slides.length) return d; const s = d.slides.slice(); const [x] = s.splice(from, 1); s.splice(to, 0, x); return { ...d, slides: s }; }, to); }
  addSlide(after: number, l: Layout = 'bullets') {
    if ((this.s.deck?.slides.length ?? 0) >= 40) { this.set({ error: 'A presentation can have at most 40 slides.' }); return; }
    const s = convertSlide({ id: newId(), layout: 'bullets', title: 'New slide', notes: '', bullets: ['Add a point'] }, l);
    this.edit((d) => ({ ...d, slides: [...d.slides.slice(0, after + 1), { ...s, id: newId() }, ...d.slides.slice(after + 1)] }), after + 1);
  }
  duplicate(i: number) { const d = this.s.deck; if (d && d.slides.length < 40) this.edit((x) => ({ ...x, slides: [...x.slides.slice(0, i + 1), { ...x.slides[i], id: newId() }, ...x.slides.slice(i + 1)] }), i + 1); }
  /** a ready-made theme replaces the chosen colours; chosen fonts stay */
  setTheme(theme: string) { if (THEME_IDS.includes(theme)) this.edit((d) => { const { accent: _a, look, ...rest } = d; const { headFont, bodyFont, shapes } = look ?? {}; const l = { ...(headFont ? { headFont } : {}), ...(bodyFont ? { bodyFont } : {}), ...(shapes === undefined ? {} : { shapes }) }; return { ...rest, theme: theme as Deck['theme'], ...(Object.keys(l).length ? { look: l } : {}), slides: d.slides.map(plainSlide) }; }); }
  /** changes parts of the look; `whole` replaces every colour. With a slide index only that slide's colours change. */
  setLook(p: Look | SlideLook, o: { slide?: number; whole?: boolean } = {}) {
    if (o.slide !== undefined) { const i = o.slide; this.edit((d) => ({ ...d, slides: d.slides.map((s, k) => (k === i ? { ...s, look: { ...(o.whole ? {} : s.look), ...(p as SlideLook) } } : s)) })); return; }
    this.edit((d) => {
      const kept: Look = { ...d.look }; if (o.whole) for (const c of COLOUR_PARTS) delete kept[c];
      // a slide's own colour gives way when the same part is changed everywhere
      const slides = d.slides.map((s) => { if (!s.look) return s; if (o.whole) return plainSlide(s); const l = { ...s.look }; for (const c of COLOUR_PARTS) if (p[c]) delete l[c]; const { look: _l, ...rest } = s; return (Object.keys(l).length ? { ...rest, look: l } : rest) as Slide; });
      return { ...d, look: { ...kept, ...p }, slides };
    });
  }
  /* ---- free design: anything anywhere, by describing it or by hand */
  setFree(i: number, free: Free | null) { this.edit((d) => ({ ...d, slides: d.slides.map((s, k) => { if (k !== i) return s; const { free: _f, ...rest } = s; return (free ? { ...rest, free } : rest) as Slide; }) })); }
  /** the AI rearranges one slide, or every slide in one visual language */
  async redesign(instruction: string, slide: number | null) {
    const d = this.s.deck; if (!d) return; const idx = slide === null ? d.slides.map((_, k) => k) : [slide]; const n = d.slides.length;
    this.ctl = new AbortController(); const out = new Map<number, Free>(); let match: Free | null = null;
    const ok = await this.run('Designing', async () => {
      for (let k = 0; k < idx.length; k += 2) {
        if (this.ctl?.signal.aborted) throw Object.assign(new Error('stopped'), { name: 'AbortError' });
        const part = idx.slice(k, k + 2); this.set({ progress: { done: k, total: idx.length }, busy: `Designing slide${part.length > 1 ? `s ${part[0] + 1} and ${part[1] + 1}` : ` ${part[0] + 1}`}${idx.length > 1 ? ` of ${n}` : ''}` });
        const r: { designs: Free[] } = await studioPost('/api/create/free', { what: 'slide', ratio: SLIDE_W / SLIDE_H, title: d.title, instruction: instruction.slice(0, 500), theme: d.theme, look: { ...(d.accent ? { accent: d.accent } : {}), ...d.look, ...(part.length === 1 ? d.slides[part[0]].look : {}) }, first: part[0] + 1, total: n, match,
          items: part.map((i) => { const s = d.slides[i]; return { content: slideTexts(s).join('\n').slice(0, 5000), current: slideToFree(s, d, i + 1, n), image: !!s.image, data: s.layout === 'chart' ? 'chart' : s.layout === 'table' ? 'table' : null }; }) }, 120_000);
        part.forEach((i, j) => out.set(i, r.designs[j])); match ??= r.designs.at(-1)!;
      }
      return true;
    });
    if (!ok) return;
    this.edit((x) => ({ ...x, slides: x.slides.map((s, k) => (out.has(k) ? ({ ...s, free: out.get(k)! } as Slide) : s)) }), slide ?? undefined);
    this.say(slide === null ? 'Every slide has a new design.' : `Slide ${slide + 1} has a new design.`);
  }
  /** the look of a new presentation: the mode and colours asked for, else ones that suit the subject */
  private firstLook(prompt: string): Look {
    const asked: Look = { ...lookInRequest(prompt), ...this.nextLook }; const style = asked.style ?? styleForTopic(prompt);
    return { ...(style === 'classic' ? { ...lookForTopic(prompt), style } : styleLook(style, prompt)), ...asked };
  }
  /** 3D, Pop, Gradient, Neon or Classic. Its own colours come with it, unless others are named in the same breath. */
  setStyle(style: StyleId, also: Look = {}) {
    const d = this.s.deck; if (!d) return; const about = `${d.title} ${this.s.brief.prompt}`;
    this.setLook({ ...(style === 'classic' ? { ...lookForTopic(about), style } : styleLook(style, about)), ...also }, { whole: true });
  }
  resetSlideLook(i: number) { this.edit((d) => ({ ...d, slides: d.slides.map((s, k) => (k === i ? plainSlide(s) : s)) })); }
  /** "black background with gold headings", "make slide 3 red", "a different colour": true when the words were about the look */
  async restyle(text: string): Promise<boolean> {
    const d = this.s.deck; const c = parseLook(text); if (!d || !c) return false;
    const font = await missingFont(c.look); if (font) { this.set({ error: `I couldn't find a font called “${font}”. Try its exact name from fonts.google.com.` }); return true; }
    if (c.grow) c.look.scale = Math.min(1.8, Math.max(0.5, (d.look?.scale ?? 1) * c.grow));
    const styles = (id: StyleId) => STYLES.find((x) => x.id === id)!.name;
    if (c.nextStyle) { const id = nextStyle(d.look?.style); this.setStyle(id); this.say(`This is the ${styles(id)} style. Say “another style” for the next one.`); return true; }
    if (c.look.style) { this.setStyle(c.look.style, c.look); this.say(`${c.say} Say “another colour” to see it in other colours.`); return true; }
    if (c.shuffle) { const n = nextLook(themeFor(d.theme, d.accent, d.look).dark, d.look?.style ? STYLE_LOOKS[d.look.style] : undefined); this.setLook(n.look, { whole: true }); this.say(`Changed the colours to ${n.name}. Say “another colour” for the next one, or name the colours you want.`); return true; }
    const i = c.look.cover && !c.look.page ? null : slideRef(text, d);
    if (i !== null) { const l = forSlide(c); if (Object.keys(l).length) { this.setLook(l, { slide: i, whole: c.whole }); this.select(i); this.say(`Slide ${i + 1}: ${c.say.charAt(0).toLowerCase()}${c.say.slice(1)}`); return true; } }
    this.setLook(c.look, { whole: c.whole });
    const l = this.s.deck!.look ?? {}; const t = themeFor(d.theme, d.accent, l); const faint = (l.text && contrast(l.text, t.bg) < 3) || (l.head && contrast(l.head, t.bg) < 2.4);
    this.say(`${c.say}${faint ? ' That text is hard to read on this background, so you may want a stronger colour.' : ''}`); return true;
  }
  setAccent(accent: string | undefined) { this.edit((d) => { const { accent: _a, ...rest } = d; const { accent: _b, ...look } = d.look ?? {}; const next = { ...rest, ...(d.look ? { look } : {}) }; return accent ? { ...next, accent: accent.replace('#', '').toUpperCase() } : next; }); }
  setMeta(p: Partial<Pick<Deck, 'title' | 'subtitle' | 'project'>>) { this.edit((d) => ({ ...d, ...p })); }

  /* -------------------------------------------------------------- files */
  async exportFile(format: 'pptx' | 'pdf') {
    const d = this.s.deck; if (!d) return;
    const issues = exportIssues(d); if (issues.length) { this.set({ error: issues[0] }); return; }
    const p = DeckSchema.safeParse(tidyDeck(d)); if (!p.success) { this.set({ error: `This deck has a problem: ${p.error.issues[0].path.join('.')} — ${p.error.issues[0].message}` }); return; }
    await this.run(`Creating the ${format === 'pptx' ? 'PowerPoint' : 'PDF'} file`, async () => saveBlob(await deckFile(p.data, format), deckFileName(d.title, format)));
    if (!this.s.error) this.say(`Downloaded “${deckFileName(d.title, format)}”.`);
  }
  async save() {
    const d = this.s.deck; if (!d) return;
    const id = this.s.artifactId ?? d.id; const now = Date.now();
    const old = await creations.get(id).catch(() => undefined);
    await creations.put({ id, kind: 'deck', name: d.title, project: d.project, createdAt: old?.createdAt ?? now, updatedAt: now, data: { deck: d, brief: this.s.brief }, prompt: this.s.brief.prompt }).catch(() => this.set({ note: 'This browser could not save the presentation; download it to keep it.' }));
    if (!this.s.artifactId) this.set({ artifactId: id });
  }
  load(id: string, data: { deck: Deck; brief?: DeckBrief }) {
    const p = DeckSchema.safeParse(tidyDeck(data.deck)); if (!p.success) { this.set({ error: 'That saved presentation could not be opened.' }); return; }
    this.set({ deck: p.data, brief: data.brief ?? { ...emptyBrief(), prompt: p.data.title }, outline: null, phase: 'deck', selected: 0, artifactId: id, error: null, note: null });
  }

  /* -------------------------------------------------------------- voice / text */
  /** A spoken or typed instruction. Returns a short reply for the user. */
  async command(text: string): Promise<string> {
    const t = text.trim(); if (!t) return '';
    const d = this.s.deck;
    // with a deck open, edit commands come first; a new presentation is started only by an explicit request
    const c = d ? parseDeckCommand(t, d, this.s.selected) : null;
    if (!d || (c?.kind === 'unknown' && isPresentationRequest(t))) {
      if (!isPresentationRequest(t)) { this.setBrief({ prompt: t }); return 'Got it — set the details and press “Plan the outline”.'; }
      this.reset();
      this.setBrief({ prompt: t, slides: requestedSlideCount(t) ?? 10 });
      this.say(`Creating a ${this.s.brief.slides}-slide presentation. I'll plan it, then write every slide.`);
      await this.makeOutline(true);
      return '';
    }
    if (!c) return '';
    if (await this.restyle(t)) return '';
    // where things go, and slides with a design of their own, are for the free design
    const own = 'index' in c && !!d.slides[c.index]?.free;
    if ((c.kind === 'unknown' || c.kind === 'regenerate') && (asksForDesign(t) || own)) { await this.redesign(t, slideRef(t, d)); return ''; }
    if (c.kind === 'layout' && own) this.setFree(c.index, null);
    switch (c.kind) {
      case 'theme': this.setTheme(c.theme); this.say(`Switched to the ${c.theme} theme.`); return '';
      case 'accent': this.setAccent(c.accent); this.say('Changed the accent colour.'); return '';
      case 'remove': this.removeSlide(c.index); this.say(`Removed slide ${c.index + 1}.`); return '';
      case 'move': this.moveSlide(c.from, c.to); this.say(`Moved slide ${c.from + 1} to position ${c.to + 1}.`); return '';
      case 'layout': this.setLayout(c.index, c.layout); await this.regenerate(c.index, t, c.layout); return '';
      case 'regenerate': this.select(c.index); await this.regenerate(c.index, c.instruction); return '';
      case 'add': this.addSlide(c.after, c.layout); await this.regenerate(c.after + 1, c.about ? `${t}` : t, c.layout, true); return '';
      case 'export': await this.exportFile(c.format); return '';
      default: { const msg = 'I can change the theme, rewrite, add, move or remove slides, change a slide\'s layout, or export — e.g. “make slide 3 shorter”.'; this.set({ note: msg }); return msg; }
    }
  }
}
export const deckCtl = new DeckController();
