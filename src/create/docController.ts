/**
 * Creation Studio — the document session: brief → section plan (reviewable) → sections written in batches →
 * edit / rewrite single sections → Word or PDF. Driven by the page, voice commands and the chat hand-off alike.
 */
import { DOC_KIND_LABEL, DocDraftSchema, defaultStyle, docFileName, docPlaceholders, draftToSpec, isDocumentRequest, kindFromText, parseDocCommand,
  type DocBrief, type DocDraft, type DocKind, type DocPlan, type DocSection } from '../../shared/docDraft';
import { DocSpecSchema, type DocStyle } from '../../shared/docSpec';
import { newId } from '../../shared/deck';
import { nextLook, parseLook, withoutMode } from '../../shared/look';
import { missingFont } from './deckController';
import { saveBlob, studioPost, StudioError } from '../studios/api';
import { API_BASE, WEB_DEMO } from '../webDemo';
import { creations, debouncedSave } from './store';

export type DocPhase = 'brief' | 'plan' | 'doc';
export interface DocState {
  phase: DocPhase; brief: DocBrief; plan: DocPlan | null; doc: DocDraft | null; selected: number;
  busy: string | null; progress: { done: number; total: number } | null; error: string | null; note: string | null;
  artifactId: string | null;
  /** bumped when a section's text is replaced from outside the editor (AI rewrite, load), so the editor reloads it */
  rev: number;
}
export interface DocData { doc: DocDraft; brief?: DocBrief }
const emptyBrief = (): DocBrief => ({ prompt: '', kind: 'general', length: 'medium', tone: 'neutral', audience: '', details: '', source: '', sourceName: '' });
const BATCH = 2;

/** Builds the Word or PDF file on the NEXUS server (nothing is stored there). */
export async function docFile(d: DocDraft, format: 'docx' | 'pdf'): Promise<Blob> {
  const spec = DocSpecSchema.safeParse(draftToSpec(d)); if (!spec.success) throw new StudioError(`This document has a problem: ${spec.error.issues[0].message}`);
  if (WEB_DEMO) throw new StudioError('Exporting needs the NEXUS server (this is the offline web demo).');
  let r: Response;
  try { r = await fetch(`${API_BASE}/api/files/create`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ format, doc: spec.data }), signal: AbortSignal.timeout(90_000) }); }
  catch { throw new StudioError('Could not reach the NEXUS server.'); }
  if (!r.ok) { const j = await r.json().catch(() => ({})) as { error?: string; issues?: string[] }; throw new StudioError(`${j.error ?? 'The file could not be created.'}${j.issues?.length ? ` — ${j.issues[0]}` : ''}`); }
  return r.blob();
}

export class DocController {
  version = 0;
  private saver = debouncedSave(() => this.save());
  s: DocState = { phase: 'brief', brief: emptyBrief(), plan: null, doc: null, selected: 0, busy: null, progress: null, error: null, note: null, artifactId: null, rev: 0 };
  onAnnounce: ((text: string) => void) | null = null;
  private subs = new Set<() => void>();
  private ctl: AbortController | null = null;
  subscribe(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f); }; }
  private set(p: Partial<DocState>) { this.s = { ...this.s, ...p }; this.version++; this.subs.forEach((f) => f()); }
  private say(t: string) { this.set({ note: t }); this.onAnnounce?.(t); }
  /** forget the last message or error (the chat reads the next one as the answer to its own step) */
  clearStatus() { this.set({ note: null, error: null }); }
  private async run<T>(label: string, f: () => Promise<T>): Promise<T | undefined> {
    this.set({ busy: label, error: null });
    try { return await f(); } catch (e) { if ((e as Error).name !== 'AbortError') this.set({ error: (e as Error).message }); return undefined; } finally { this.set({ busy: null, progress: null }); }
  }
  reset() { this.cancel(); this.set({ phase: 'brief', brief: emptyBrief(), plan: null, doc: null, selected: 0, error: null, note: null, artifactId: null, progress: null }); }
  setBrief(p: Partial<DocBrief>) { this.set({ brief: { ...this.s.brief, ...p } }); }
  cancel() { this.ctl?.abort(); this.ctl = null; if (this.s.busy) this.set({ busy: null, progress: null, note: 'Stopped.' }); }

  /* -------------------------------------------------------------- plan */
  async makePlan(auto = false) {
    const b = this.s.brief;
    if (b.prompt.trim().length < 3) { this.set({ error: 'Describe the document first.' }); return; }
    const r = await this.run('Planning the sections', () => studioPost<{ plan: DocPlan }>('/api/create/doc/plan', b, 90_000));
    if (!r) return;
    this.set({ plan: r.plan, phase: 'plan' });
    if (auto) await this.write(); else this.say(`Here is a ${r.plan.sections.length}-section plan for “${r.plan.title}”. Review it, then write the document.`);
  }
  /** a plan kept elsewhere (the chat message that shows it) becomes the open one */
  openPlan(brief: DocBrief, plan: DocPlan) { this.cancel(); this.set({ phase: 'plan', brief, plan, doc: null, selected: 0, error: null, note: null, artifactId: null }); }
  editPlan(f: (p: DocPlan) => DocPlan) { if (this.s.plan) this.set({ plan: f(this.s.plan) }); }
  planSection(i: number, p: Partial<DocPlan['sections'][number]>) { this.editPlan((x) => ({ ...x, sections: x.sections.map((s, k) => (k === i ? { ...s, ...p } : s)) })); }
  planAdd(after: number) { this.editPlan((x) => (x.sections.length >= 20 ? x : { ...x, sections: [...x.sections.slice(0, after + 1), { heading: 'New section', intent: '' }, ...x.sections.slice(after + 1)] })); }
  planRemove(i: number) { this.editPlan((x) => (x.sections.length <= 1 ? x : { ...x, sections: x.sections.filter((_, k) => k !== i) })); }
  planMove(i: number, d: -1 | 1) { this.editPlan((x) => { const j = i + d; if (j < 0 || j >= x.sections.length) return x; const s = x.sections.slice(); [s[i], s[j]] = [s[j], s[i]]; return { ...x, sections: s }; }); }

  /* -------------------------------------------------------------- writing */
  async write() {
    const plan = this.s.plan; if (!plan) return;
    this.ctl = new AbortController();
    const brief = this.s.brief; const out: DocSection[] = []; const n = plan.sections.length;
    const ok = await this.run('Writing the document', async () => {
      for (let from = 0; from < n; from += BATCH) {
        if (this.ctl?.signal.aborted) throw Object.assign(new Error('stopped'), { name: 'AbortError' });
        const to = Math.min(n, from + BATCH);
        this.set({ progress: { done: from, total: n }, busy: `Writing section${to - from > 1 ? `s ${from + 1}–${to}` : ` ${to}`} of ${n}` });
        const r = await studioPost<{ sections: DocSection[] }>('/api/create/doc/sections', { brief, plan, from, to }, 150_000);
        out.push(...r.sections.map((s) => ({ ...s, id: newId() })));
      }
      return true;
    });
    if (!ok) return;
    const prev = this.s.doc;
    const doc: DocDraft = { id: prev?.id || newId(), title: plan.title, subtitle: plan.subtitle, project: prev?.project ?? '', style: prev?.style ?? { ...defaultStyle(brief.kind), ...(brief.kind === 'letter' ? { date: new Date().toLocaleDateString(undefined, { dateStyle: 'long' }) } : {}) }, sections: out };
    this.set({ doc, phase: 'doc', selected: 0, rev: this.s.rev + 1 });
    await this.save();
    const ph = docPlaceholders(doc).length;
    this.say(`Your ${DOC_KIND_LABEL[doc.style.kind].toLowerCase()} “${doc.title}” is ready.${ph ? ` It has ${ph} placeholder${ph > 1 ? 's' : ''} in [brackets] for details only you can fill in.` : ' Edit any section, or download it as Word or PDF.'}`);
  }
  async rewrite(i: number, instruction = '', fresh = false) {
    const d = this.s.doc; if (!d) return;
    const brief = { ...this.s.brief, prompt: this.s.brief.prompt || d.title, kind: d.style.kind };
    const r = await this.run(fresh ? 'Writing the new section' : `Rewriting section ${i + 1}`, () => studioPost<{ section: DocSection }>('/api/create/doc/section', { brief, title: d.title, headings: d.sections.map((s) => s.heading), index: i, section: d.sections[i], instruction, fresh }, 90_000));
    if (!r) return;
    this.edit((x) => ({ ...x, sections: x.sections.map((s, k) => (k === i ? { ...r.section, id: s.id, pageBreak: s.pageBreak } : s)) }), i);
    this.set({ rev: this.s.rev + 1 });
    this.say(fresh ? `Added section ${i + 1}.` : `Section ${i + 1} is rewritten.`);
  }
  async rewriteAll(instruction: string) {
    const d = this.s.doc; if (!d) return;
    this.set({ error: null });
    for (let i = 0; i < d.sections.length; i++) { if (this.s.error) return; this.set({ progress: { done: i, total: d.sections.length } }); await this.rewrite(i, instruction); }
    this.say('Every section is rewritten.');
  }

  /* -------------------------------------------------------------- editing */
  private edit(f: (d: DocDraft) => DocDraft, selected?: number) {
    if (!this.s.doc) return;
    const doc = f(this.s.doc);
    this.set({ doc, ...(selected !== undefined ? { selected: Math.max(0, Math.min(doc.sections.length - 1, selected)) } : {}) });
    this.saver.soon();
  }
  select(i: number) { this.set({ selected: i }); }
  patchSection(i: number, p: Partial<DocSection>) { this.edit((d) => ({ ...d, sections: d.sections.map((s, k) => (k === i ? { ...s, ...p } : s)) })); }
  addSection(after: number, about = '') {
    if ((this.s.doc?.sections.length ?? 0) >= 30) { this.set({ error: 'A document can have at most 30 sections.' }); return; }
    const heading = about ? about.charAt(0).toUpperCase() + about.slice(1, 80) : 'New section';
    this.edit((d) => ({ ...d, sections: [...d.sections.slice(0, after + 1), { id: newId(), heading: d.style.kind === 'letter' ? '' : heading, blocks: [{ type: 'paragraph', text: 'Write here.' }], pageBreak: false }, ...d.sections.slice(after + 1)] }), after + 1);
    this.set({ rev: this.s.rev + 1 });
  }
  removeSection(i: number) { if ((this.s.doc?.sections.length ?? 0) <= 1) { this.set({ error: 'A document needs at least one section.' }); return; } this.edit((d) => ({ ...d, sections: d.sections.filter((_, k) => k !== i) }), Math.min(i, (this.s.doc?.sections.length ?? 2) - 2)); this.set({ rev: this.s.rev + 1 }); }
  moveSection(from: number, to: number) { this.edit((d) => { if (to < 0 || to >= d.sections.length) return d; const s = d.sections.slice(); const [x] = s.splice(from, 1); s.splice(to, 0, x); return { ...d, sections: s }; }, to); this.set({ rev: this.s.rev + 1 }); }
  setStyle(p: Partial<DocStyle>) { this.edit((d) => ({ ...d, style: { ...d.style, ...p } })); }
  setMeta(p: Partial<Pick<DocDraft, 'title' | 'subtitle' | 'project'>>) { this.edit((d) => ({ ...d, ...p })); }

  /* -------------------------------------------------------------- files */
  async exportFile(format: 'docx' | 'pdf') {
    const d = this.s.doc; if (!d) return;
    await this.run(`Creating the ${format === 'docx' ? 'Word' : 'PDF'} file`, async () => saveBlob(await docFile(d, format), docFileName(d.title, format)));
    if (!this.s.error) this.say(`Downloaded “${docFileName(d.title, format)}”.`);
  }
  async save() {
    const d = this.s.doc; if (!d) return;
    const id = this.s.artifactId ?? d.id; const now = Date.now();
    const old = await creations.get(id).catch(() => undefined);
    await creations.put({ id, kind: 'document', name: d.title, project: d.project, createdAt: old?.createdAt ?? now, updatedAt: now, data: { doc: d, brief: this.s.brief } satisfies DocData, prompt: this.s.brief.prompt })
      .catch(() => this.set({ note: 'This browser could not save the document; download it to keep it.' }));
    if (!this.s.artifactId) this.set({ artifactId: id });
  }
  load(id: string, data: DocData) {
    const p = DocDraftSchema.safeParse(data.doc); if (!p.success) { this.set({ error: 'That saved document could not be opened.' }); return; }
    this.set({ doc: p.data, brief: data.brief ?? { ...emptyBrief(), prompt: p.data.title, kind: p.data.style.kind }, plan: null, phase: 'doc', selected: 0, artifactId: id, error: null, note: null, rev: this.s.rev + 1 });
  }

  /** "blue headings", "cream paper", "use the Lora font": true when the words were about the look */
  async restyle(text: string): Promise<boolean> {
    const c = withoutMode(parseLook(text)); const st = this.s.doc?.style; if (!st || !c) return false;
    const font = await missingFont(c.look); if (font) { this.set({ error: `I couldn't find a font called “${font}”. Try its exact name from fonts.google.com.` }); return true; }
    const l = c.shuffle ? nextLook(st.accent).look : c.look; const p: Partial<DocStyle> = {};
    const main = l.head ?? l.accent ?? (c.whole || c.shuffle ? l.cover : undefined); if (main && main !== 'FFFFFF') p.accent = main;
    if (!c.whole && !c.shuffle && l.page) p.paper = l.page; if (c.whole && c.colours !== 1 && l.page && l.page !== 'FFFFFF') p.paper = l.page;
    if (l.text) p.ink = l.text; if (l.bodyFont ?? l.headFont) p.face = l.bodyFont ?? l.headFont;
    if (!Object.keys(p).length) return false;
    this.setStyle(p); this.say(c.shuffle ? 'Changed the colours.' : c.say); return true;
  }
  /* -------------------------------------------------------------- voice / text */
  /** kind, length and tone as a request implies them */
  briefFrom(t: string) {
    const kind: DocKind = kindFromText(t);
    this.setBrief({ prompt: t, kind, length: kind === 'letter' ? 'short' : /\b(detailed|long|comprehensive|in-depth)\b/i.test(t) ? 'long' : /\b(short|brief|one[- ]page|quick)\b/i.test(t) ? 'short' : 'medium', tone: kind === 'letter' || kind === 'proposal' || kind === 'resume' ? 'formal' : 'neutral' });
  }
  async command(text: string): Promise<string> {
    const t = text.trim(); if (!t) return '';
    const d = this.s.doc;
    const c = d ? parseDocCommand(t, d, this.s.selected) : null;
    if (!d || (c?.kind === 'unknown' && isDocumentRequest(t))) {
      if (!isDocumentRequest(t)) { this.setBrief({ prompt: t, kind: kindFromText(t) }); return 'Got it — set the details and press “Plan the sections”.'; }
      this.reset();
      this.briefFrom(t);
      this.say(`Writing a ${DOC_KIND_LABEL[this.s.brief.kind].toLowerCase()}. I'll plan the sections, then write each one.`);
      await this.makePlan(true);
      return '';
    }
    if (!c) return '';
    if (await this.restyle(t)) return '';
    switch (c.kind) {
      case 'export': await this.exportFile(c.format); return '';
      case 'font': this.setStyle({ font: c.font }); this.say(`Switched to ${c.font === 'serif' ? 'a serif' : 'a sans-serif'} font.`); return '';
      case 'accent': this.setStyle({ accent: c.accent }); this.say('Changed the heading colour.'); return '';
      case 'pageNumbers': this.setStyle({ pageNumbers: c.on }); this.say(c.on ? 'Page numbers are on.' : 'Page numbers are off.'); return '';
      case 'remove': this.removeSection(c.index); this.say(`Removed section ${c.index + 1}.`); return '';
      case 'move': this.moveSection(c.from, c.to); this.say(`Moved section ${c.from + 1} to position ${c.to + 1}.`); return '';
      case 'add': this.addSection(c.after, c.about); await this.rewrite(c.after + 1, `Write a new section about: ${c.about}`, true); return '';
      case 'rewrite': this.select(c.index); await this.rewrite(c.index, c.instruction); return '';
      case 'rewriteAll': await this.rewriteAll(c.instruction); return '';
      default: { const msg = 'I can rewrite, add, move or remove sections, change the font, heading colour or page numbers, or export — e.g. “make section 2 shorter”.'; this.set({ note: msg }); return msg; }
    }
  }
}
export const docCtl = new DocController();
