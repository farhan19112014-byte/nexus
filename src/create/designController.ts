/**
 * Creation Studio — the design session: posters, banners, infographics, flowcharts, mind maps, process diagrams.
 * The AI writes the words; the layout is drawn on this device as SVG (shared/design.ts), downloadable as SVG or PNG.
 */
import { DesignSchema, designFileName, designFonts, designSize, designToFree, designToSvg, isDesignRequest, kindFromRequest, parseDesignCommand, type Design, type DesignBrief, type DesignKind } from '../../shared/design';
import { newId, themeFor } from '../../shared/deck';
import { asksForDesign, type Free } from '../../shared/free';
import { fontCss, needFont } from './fonts';
import { missingFont } from './deckController';
import { COLOUR_PARTS, lookForTopic, lookInRequest, nextLook, parseLook, withoutMode, type Look } from '../../shared/look';
import { saveBlob, studioPost } from '../studios/api';
import { creations, debouncedSave } from './store';
import { imageToDataUrl } from './ui';
import { picturePdf } from './picturePdf';

export interface DesignState { phase: 'brief' | 'design'; brief: DesignBrief; design: Design | null; busy: string | null; error: string | null; note: string | null; artifactId: string | null }
export interface DesignData { design: Design; brief?: DesignBrief }
const emptyBrief = (): DesignBrief => ({ kind: 'poster', prompt: '', details: '' });

/** SVG → PNG on this device (2× for crisp text) */
export const svgToPng = (svg: string, width: number, height: number, scale = 2) => drawSvg(svg, width, height, scale, 'image/png');
async function drawSvg(svg: string, width: number, height: number, scale: number, type: 'image/png' | 'image/jpeg'): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image(); img.decoding = 'async';
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('This browser could not draw the design.')); img.src = url; });
    const c = document.createElement('canvas'); c.width = Math.round(width * scale); c.height = Math.round(height * scale);
    const g = c.getContext('2d'); if (!g) throw new Error('This browser cannot create pictures.');
    g.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('The picture could not be created.'))), type, 0.94));
  } finally { URL.revokeObjectURL(url); }
}

export class DesignController {
  version = 0;
  private saver = debouncedSave(() => this.save());
  s: DesignState = { phase: 'brief', brief: emptyBrief(), design: null, busy: null, error: null, note: null, artifactId: null };
  onAnnounce: ((text: string) => void) | null = null;
  private subs = new Set<() => void>();
  subscribe(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f); }; }
  private set(p: Partial<DesignState>) { this.s = { ...this.s, ...p }; this.version++; this.subs.forEach((f) => f()); }
  private say(t: string) { this.set({ note: t }); this.onAnnounce?.(t); }
  /** forget the last message or error (the chat reads the next one as the answer to its own step) */
  clearStatus() { this.set({ note: null, error: null }); }
  private async run<T>(label: string, f: () => Promise<T>): Promise<T | undefined> {
    this.set({ busy: label, error: null });
    try { return await f(); } catch (e) { this.set({ error: (e as Error).message }); return undefined; } finally { this.set({ busy: null }); }
  }
  reset() { this.set({ phase: 'brief', brief: emptyBrief(), design: null, error: null, note: null, artifactId: null }); }
  setBrief(p: Partial<DesignBrief>) { this.set({ brief: { ...this.s.brief, ...p } }); }

  async make() {
    const b = this.s.brief; if (b.prompt.trim().length < 3) { this.set({ error: 'Describe the design first.' }); return; }
    const prev = this.s.design;
    const r = await this.run('Writing the design', () => studioPost<{ design: Design }>('/api/create/design', b, 90_000));
    if (!r) return;
    const design = { ...r.design, id: newId(), ...(prev ? { theme: prev.theme, ...(prev.accent ? { accent: prev.accent } : {}), ...(prev.look ? { look: prev.look } : {}) } : { look: this.onBoard(r.design.kind, { ...lookForTopic(b.prompt), ...lookInRequest(b.prompt) }) }) } as Design;
    this.set({ design, phase: 'design', artifactId: null }); await this.save();
    this.say(`Your ${r.design.kind === 'mindmap' ? 'mind map' : r.design.kind} is ready. Edit any text, change the colours, or download it.`);
  }
  async rewrite(instruction: string) {
    const d = this.s.design; if (!d) return;
    const r = await this.run('Rewriting the design', () => studioPost<{ design: Design }>('/api/create/design/rewrite', { brief: { ...this.s.brief, kind: d.kind, prompt: this.s.brief.prompt || 'Design' }, design: d, instruction }, 90_000));
    if (!r) return;
    this.update(() => ({ ...r.design, id: d.id }));
    this.say('Done.');
  }
  update(f: (d: Design) => Design) {
    const d = this.s.design; if (!d) return;
    const n = f(d); const p = DesignSchema.safeParse(n);
    // keep what the user typed even while it is incomplete; the export checks it
    this.set({ design: p.success ? p.data : n, error: null }); this.saver.soon();
  }
  /** posters and banners are one coloured board: their background is the cover colour */
  private onBoard(kind: DesignKind, l: Look): Look { return (kind === 'poster' || kind === 'banner') && l.page && !l.cover ? { ...l, cover: l.page } : l; }
  setLook(p: Look, o: { whole?: boolean } = {}) {
    this.update((d) => { const kept: Look = { ...d.look }; if (o.whole) for (const c of COLOUR_PARTS) delete kept[c]; return { ...d, look: { ...kept, ...this.onBoard(d.kind, p) } } as Design; });
  }
  setFree(free: Free | null) { this.update((d) => { const { free: _f, ...rest } = d; return (free ? { ...rest, free } : rest) as Design; }); }
  /** the AI rearranges the design as described */
  async redesign(instruction: string) {
    const d = this.s.design; if (!d) return; const [w, h] = designSize(d); const { image: _i, look: _l, free, id: _d, theme: _t, accent: _a, ...words } = d;
    const r = await this.run('Designing', () => studioPost<{ designs: Free[] }>('/api/create/free', { what: d.kind === 'poster' || d.kind === 'banner' || d.kind === 'infographic' ? d.kind : 'diagram', ratio: w / h, title: d.title, instruction: instruction.slice(0, 500), theme: d.theme, look: { ...(d.accent ? { accent: d.accent } : {}), ...d.look }, items: [{ content: (free ? free.els.map((e) => (e.t === 'text' ? e.text : '')).filter(Boolean).join('\n') : JSON.stringify(words)).slice(0, 5000), current: designToFree(d), image: !!d.image, data: null }] }, 120_000));
    if (!r) return; this.setFree(r.designs[0]); this.say('Here is the new design.');
  }
  async restyle(text: string): Promise<boolean> {
    const d = this.s.design; const c = withoutMode(parseLook(text)); if (!d || !c) return false;
    const font = await missingFont(c.look); if (font) { this.set({ error: `I couldn't find a font called “${font}”. Try its exact name from fonts.google.com.` }); return true; }
    if (c.shuffle) { const n = nextLook(themeFor(d.theme, d.accent, d.look).dark); this.setLook(n.look, { whole: true }); this.say(`Changed the colours to ${n.name}.`); return true; }
    if (c.grow) { if (d.kind === 'poster' || d.kind === 'banner' || d.free) { const f = designToFree(d)!; this.setFree({ ...f, els: f.els.map((e) => (e.t === 'text' ? { ...e, size: Math.min(60, e.size * c.grow!) } : e)) }); } else { await this.redesign(text); return true; } }
    const { scale: _k, ...l } = c.look;
    this.setLook(l, { whole: c.whole }); this.say(c.say); return true;
  }
  patch(p: Partial<Design>) { this.update((d) => ({ ...d, ...p } as Design)); }
  async setImageFile(f: File) { try { const data = await imageToDataUrl(f); this.patch({ image: { data, alt: this.s.design?.image?.alt || f.name.replace(/\.[^.]+$/, '') } }); } catch (e) { this.set({ error: (e as Error).message }); } }
  removeImage() { this.update((d) => { const { image: _i, ...rest } = d as Design & { image?: unknown }; return rest as Design; }); }
  /** uses the server's image model when one is configured (Settings shows whether it is) */
  async generateImage(prompt: string) {
    const d = this.s.design; if (!d) return;
    const aspect = d.kind === 'banner' && d.size !== 'square' ? '16:9' : d.kind === 'poster' && d.size === 'a4' ? '4:3' : d.kind === 'infographic' ? '16:9' : '1:1';
    const r = await this.run('Creating the picture', () => studioPost<{ mime: string; data: string }>('/api/studio/image', { prompt: prompt.slice(0, 1500), aspect }, 100_000));
    if (!r) return;
    try {
      const blob = await (await fetch(`data:${r.mime};base64,${r.data}`)).blob();
      const data = await imageToDataUrl(new File([blob], 'generated', { type: r.mime }));
      this.patch({ image: { data, alt: prompt.slice(0, 200) } });
      this.say('Added the AI picture. It was generated by an image model — check it before you publish.');
    } catch (e) { this.set({ error: (e as Error).message }); }
  }

  /* -------------------------------------------------------------- files */
  check(): Design | null {
    const p = DesignSchema.safeParse(this.s.design);
    if (!p.success) { this.set({ error: `Fix this first: ${p.error.issues[0].path.join(' › ') || 'design'} — ${p.error.issues[0].message}` }); return null; }
    return p.data;
  }
  async exportFile(format: 'svg' | 'png' | 'pdf') {
    const d = this.check(); if (!d) return;
    const used = designFonts(d); for (const f of used) await needFont(f);
    const { svg, width, height } = designToSvg(d, fontCss(used)); const name = designFileName(d.title || ('headline' in d ? d.headline : d.kind), format);
    if (format === 'svg') saveBlob(new Blob([svg], { type: 'image/svg+xml' }), name);
    else if (format === 'pdf') {
      const a4 = d.kind === 'poster' && d.size === 'a4';
      const b = await this.run('Creating the PDF', async () => { const k = Math.min(3, 4000 / Math.max(width, height)); const jpg = await drawSvg(svg, width, height, k, 'image/jpeg'); return picturePdf(new Uint8Array(await jpg.arrayBuffer()), Math.round(width * k), Math.round(height * k), a4 ? 595.28 : width * 0.75, a4 ? 841.89 : height * 0.75); });
      if (!b) return; saveBlob(b, name);
    } else { const b = await this.run('Drawing the picture', () => svgToPng(svg, width, height)); if (!b) return; saveBlob(b, name); }
    this.say(`Downloaded “${name}”.`);
  }
  async save() {
    const d = this.s.design; if (!d) return;
    // only a complete design is saved, so a half-typed field never makes the saved copy unopenable
    if (!DesignSchema.safeParse(d).success) return;
    const id = this.s.artifactId ?? (d.id || newId()); const now = Date.now();
    const old = await creations.get(id).catch(() => undefined);
    const name = d.title || ('headline' in d ? d.headline : d.kind === 'mindmap' ? d.center : 'Design');
    await creations.put({ id, kind: 'design', name, project: '', createdAt: old?.createdAt ?? now, updatedAt: now, data: { design: d, brief: this.s.brief } satisfies DesignData, prompt: this.s.brief.prompt })
      .catch(() => this.set({ note: 'This browser could not save the design; download it to keep it.' }));
    if (!this.s.artifactId) this.set({ artifactId: id });
  }
  load(id: string, data: DesignData) {
    const p = DesignSchema.safeParse(data.design); if (!p.success) { this.set({ error: 'That saved design could not be opened.' }); return; }
    this.set({ design: p.data, brief: data.brief ?? { ...emptyBrief(), kind: p.data.kind }, phase: 'design', artifactId: id, error: null, note: null });
  }

  async command(text: string): Promise<string> {
    const t = text.trim(); if (!t) return '';
    const d = this.s.design;
    const asks: DesignKind | null = kindFromRequest(t);
    if (!d || (isDesignRequest(t) && asks && (asks !== d.kind || /\b(new|another)\b/i.test(t)))) {
      if (!isDesignRequest(t) || !asks) { this.setBrief({ prompt: t }); return 'Got it — pick the kind of design and press “Create design”.'; }
      this.reset(); this.setBrief({ kind: asks, prompt: t });
      this.say(`Making a ${asks === 'mindmap' ? 'mind map' : asks}…`);
      await this.make(); return '';
    }
    if (await this.restyle(t)) return '';
    const c = parseDesignCommand(t, d);
    if ((c.kind === 'unknown' || c.kind === 'rewrite') && (asksForDesign(t) || d.free)) { await this.redesign(t); return ''; }
    switch (c.kind) {
      case 'export': await this.exportFile(c.format); return '';
      case 'theme': this.update((x) => { const { look: _l, ...rest } = x; return { ...rest, theme: c.theme } as Design; }); this.say(`Switched to the ${c.theme} colours.`); return '';
      case 'size': if (d.kind === 'poster' && (c.size === 'a4' || c.size === 'square')) this.patch({ size: c.size } as Partial<Design>); else if (d.kind === 'banner' && (c.size === 'social' || c.size === 'header' || c.size === 'square')) this.patch({ size: c.size } as Partial<Design>); this.say('Changed the size.'); return '';
      case 'removeImage': this.removeImage(); this.say('Removed the picture.'); return '';
      case 'image': await this.generateImage(t.replace(/^(nexus[,:]?\s*)?(add|generate|create|make)\s+(an?\s+)?(ai\s+)?(image|picture|illustration|photo)\s*(of|showing|with)?\s*/i, '') || ('headline' in d ? d.headline : d.title)); return '';
      case 'rewrite': await this.rewrite(c.instruction); return '';
      default: { const msg = 'I can change the colours or size, rewrite the text, add or remove a picture, or export — e.g. “make the headline shorter”.'; this.set({ note: msg }); return msg; }
    }
  }
}
export const designCtl = new DesignController();
