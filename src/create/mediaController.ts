/**
 * Creation Studio — Media Studio: plan videos (script, storyboard, shot list from one plan of scenes) and turn
 * recordings into transcripts and summaries. NEXUS writes and plans; it does not generate video or audio.
 */
import { MediaPlanSchema, audioToDoc, formatFromText, isMediaRequest, mediaFileName, mediaToBook, mediaToDeck, mediaToDoc, parseMediaCommand, secondsFromText, viewFromText,
  type AudioFocus, type AudioNote, type AudioSummary, type MediaBrief, type MediaPlan, type MediaView, type Scene } from '../../shared/media';
import { newId } from '../../shared/deck';
import { saveBlob, studioPost, StudioError } from '../studios/api';
import { API_BASE, WEB_DEMO } from '../webDemo';
import { creations, debouncedSave } from './store';
import { deckFile } from './deckController';
import { sheetFile } from './sheetController';
import { DocSpecSchema } from '../../shared/docSpec';
import { imageToDataUrl } from './ui';

export type MediaMode = 'video' | 'audio';
export interface MediaState {
  mode: MediaMode; brief: MediaBrief; plan: MediaPlan | null; selected: number; audio: AudioNote | null;
  busy: string | null; error: string | null; note: string | null; artifactId: string | null; audioId: string | null;
}
export type MediaData = { type: 'plan'; plan: MediaPlan; brief?: MediaBrief } | { type: 'audio'; note: AudioNote };
const emptyBrief = (): MediaBrief => ({ view: 'script', format: 'youtube', targetSeconds: 120, prompt: '', audience: '', tone: '', source: '', sourceName: '' });
export const MAX_AUDIO = 24 * 1024 * 1024;

/** a Word/PDF built from a DocSpec through the same server builder as documents */
async function specFile(spec: unknown, format: 'docx' | 'pdf'): Promise<Blob> {
  const p = DocSpecSchema.safeParse(spec); if (!p.success) throw new StudioError('That file could not be prepared.');
  if (WEB_DEMO) throw new StudioError('Exporting needs the NEXUS server (this is the offline web demo).');
  let r: Response;
  try { r = await fetch(`${API_BASE}/api/files/create`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ format, doc: p.data }), signal: AbortSignal.timeout(90_000) }); }
  catch { throw new StudioError('Could not reach the NEXUS server.'); }
  if (!r.ok) { const j = await r.json().catch(() => ({})) as { error?: string }; throw new StudioError(j.error ?? 'The file could not be created.'); }
  return r.blob();
}

export class MediaController {
  version = 0;
  private saver = debouncedSave(() => this.save());
  private audioSaver = debouncedSave(() => this.saveAudio());
  s: MediaState = { mode: 'video', brief: emptyBrief(), plan: null, selected: 0, audio: null, busy: null, error: null, note: null, artifactId: null, audioId: null };
  onAnnounce: ((text: string) => void) | null = null;
  private subs = new Set<() => void>();
  subscribe(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f); }; }
  private set(p: Partial<MediaState>) { this.s = { ...this.s, ...p }; this.version++; this.subs.forEach((f) => f()); }
  private say(t: string) { this.set({ note: t }); this.onAnnounce?.(t); }
  /** forget the last message or error (the chat reads the next one as the answer to its own step) */
  clearStatus() { this.set({ note: null, error: null }); }
  private async run<T>(label: string, f: () => Promise<T>): Promise<T | undefined> {
    this.set({ busy: label, error: null });
    try { return await f(); } catch (e) { this.set({ error: (e as Error).message }); return undefined; } finally { this.set({ busy: null }); }
  }
  setMode(mode: MediaMode) { this.set({ mode, error: null, note: null }); }
  setBrief(p: Partial<MediaBrief>) { this.set({ brief: { ...this.s.brief, ...p } }); }
  resetVideo() { this.set({ plan: null, brief: emptyBrief(), selected: 0, artifactId: null, error: null, note: null }); }
  resetAudio() { this.set({ audio: null, audioId: null, error: null, note: null }); }

  /* -------------------------------------------------------------- video plans */
  async makePlan() {
    const b = this.s.brief; if (b.prompt.trim().length < 3) { this.set({ error: 'Describe the video first.' }); return; }
    const r = await this.run('Planning the video', () => studioPost<{ plan: MediaPlan }>('/api/create/media/plan', b, 150_000));
    if (!r) return;
    const plan: MediaPlan = { ...r.plan, id: newId(), scenes: r.plan.scenes.map((s) => ({ ...s, id: newId() })) };
    this.set({ plan, selected: 0, artifactId: null }); await this.save();
    this.say(`Your ${r.plan.view === 'storyboard' ? 'storyboard' : r.plan.view === 'shotlist' ? 'shot list' : 'script'} “${plan.title}” is ready: ${plan.scenes.length} scenes. It is a plan to film or record — NEXUS doesn't make the video itself.`);
  }
  private edit(f: (p: MediaPlan) => MediaPlan, selected?: number) {
    if (!this.s.plan) return; const plan = f(this.s.plan);
    this.set({ plan, ...(selected !== undefined ? { selected: Math.max(0, Math.min(plan.scenes.length - 1, selected)) } : {}) }); this.saver.soon();
  }
  select(i: number) { this.set({ selected: i }); }
  setPlan(p: Partial<Pick<MediaPlan, 'title' | 'logline' | 'targetSeconds' | 'view' | 'format' | 'audience'>>) { this.edit((x) => ({ ...x, ...p })); }
  patchScene(i: number, p: Partial<Scene>) { this.edit((x) => ({ ...x, scenes: x.scenes.map((s, k) => (k === i ? { ...s, ...p } : s)) })); }
  addScene(after: number, heading = 'New scene') { if ((this.s.plan?.scenes.length ?? 0) >= 40) return; this.edit((x) => ({ ...x, scenes: [...x.scenes.slice(0, after + 1), { id: newId(), heading, seconds: 10, visual: '', narration: '', onScreenText: '', audio: '', shots: [], notes: '' }, ...x.scenes.slice(after + 1)] }), after + 1); }
  removeScene(i: number) { if ((this.s.plan?.scenes.length ?? 0) <= 1) { this.set({ error: 'A plan needs at least one scene.' }); return; } this.edit((x) => ({ ...x, scenes: x.scenes.filter((_, k) => k !== i) }), Math.max(0, i - 1)); }
  moveScene(i: number, to: number) { this.edit((x) => { if (to < 0 || to >= x.scenes.length) return x; const s = x.scenes.slice(); const [y] = s.splice(i, 1); s.splice(to, 0, y); return { ...x, scenes: s }; }, to); }
  async rewriteScene(i: number, instruction = '', fresh = false) {
    const p = this.s.plan; if (!p) return;
    const brief = { ...this.s.brief, prompt: this.s.brief.prompt || p.title, format: p.format, targetSeconds: p.targetSeconds, view: p.view };
    const r = await this.run(fresh ? 'Writing the new scene' : `Rewriting scene ${i + 1}`, () => studioPost<{ scene: Scene }>('/api/create/media/scene', { brief, title: p.title, headings: p.scenes.map((s) => s.heading), index: i, scene: p.scenes[i], instruction, fresh }, 90_000));
    if (!r) return;
    this.edit((x) => ({ ...x, scenes: x.scenes.map((s, k) => (k === i ? { ...r.scene, id: s.id } : s)) }), i);
    this.say(fresh ? `Added scene ${i + 1}.` : `Scene ${i + 1} is rewritten.`);
  }
  async setFrame(i: number, f: File) { try { const data = await imageToDataUrl(f, 1280); this.patchScene(i, { frame: { data, alt: f.name.replace(/\.[^.]+$/, '') } }); } catch (e) { this.set({ error: (e as Error).message }); } }
  removeFrame(i: number) { this.edit((x) => ({ ...x, scenes: x.scenes.map((s, k) => { if (k !== i) return s; const { frame: _f, ...rest } = s; return rest; }) })); }
  async generateFrame(i: number) {
    const p = this.s.plan; const s = p?.scenes[i]; if (!p || !s) return;
    const prompt = `Storyboard frame, simple illustrated style: ${s.visual || s.heading}`.slice(0, 1500);
    const r = await this.run('Drawing the frame', () => studioPost<{ mime: string; data: string }>('/api/studio/image', { prompt, aspect: p.format === 'short' || p.format === 'reel' ? '9:16' : '16:9' }, 100_000));
    if (!r) return;
    try { const blob = await (await fetch(`data:${r.mime};base64,${r.data}`)).blob(); const data = await imageToDataUrl(new File([blob], 'frame', { type: r.mime }), 1280); this.patchScene(i, { frame: { data, alt: `AI sketch: ${s.heading}` } }); this.say('Added an AI-drawn frame (a sketch for planning, not footage).'); }
    catch (e) { this.set({ error: (e as Error).message }); }
  }
  async exportPlan(format: 'docx' | 'pdf' | 'pptx' | 'xlsx', view?: MediaView) {
    const p = MediaPlanSchema.safeParse(this.s.plan); if (!p.success) { this.set({ error: `Fix this first: ${p.error.issues[0].path.join(' › ')} — ${p.error.issues[0].message}` }); return; }
    const v = view ?? p.data.view;
    const label = format === 'pptx' ? 'storyboard slides' : format === 'xlsx' ? 'shot list' : `${v === 'shotlist' ? 'shot list' : v}`;
    await this.run(`Creating the ${label}`, async () => {
      if (format === 'pptx') saveBlob(await deckFile(mediaToDeck(p.data), 'pptx'), mediaFileName(`${p.data.title} storyboard`, 'pptx'));
      else if (format === 'xlsx') saveBlob(await sheetFile(mediaToBook(p.data)), mediaFileName(`${p.data.title} shot list`, 'xlsx'));
      else if (v === 'storyboard' && format === 'pdf') saveBlob(await deckFile(mediaToDeck(p.data), 'pdf'), mediaFileName(`${p.data.title} storyboard`, 'pdf'));
      else saveBlob(await specFile(mediaToDoc(p.data, v), format), mediaFileName(`${p.data.title} ${v === 'shotlist' ? 'shot list' : v}`, format));
    });
    if (!this.s.error) this.say(`Downloaded the ${label}.`);
  }

  /* -------------------------------------------------------------- audio */
  async transcribe(file: Blob, name: string) {
    if (file.size > MAX_AUDIO) { this.set({ error: 'That recording is larger than 24 MB. Trim it or split it into parts.' }); return; }
    if (WEB_DEMO) { this.set({ error: 'Transcription needs the NEXUS server (this is the offline web demo).' }); return; }
    const text = await this.run('Transcribing (this can take a minute)', async () => {
      let r: Response;
      try { r = await fetch(`${API_BASE}/api/create/transcribe`, { method: 'POST', headers: { 'content-type': file.type || 'application/octet-stream' }, body: file, signal: AbortSignal.timeout(200_000) }); }
      catch { throw new StudioError('Could not reach the NEXUS server.'); }
      const j = await r.json().catch(() => ({})) as { text?: string; error?: string };
      if (!r.ok) throw new StudioError(j.error ?? `Transcription failed (${r.status}).`);
      return (j.text ?? '').trim();
    });
    if (text === undefined) return;
    if (!text) { this.set({ error: 'No speech was found in that recording.' }); return; }
    this.set({ audio: { name: name.slice(0, 120), transcript: text, focus: this.s.audio?.focus ?? 'general', summary: null, createdAt: Date.now() }, audioId: null });
    await this.saveAudio();
    this.say(`Transcribed “${name}”: ${text.split(/\s+/).length.toLocaleString()} words. Check it, then summarise.`);
  }
  /** a transcript the user already has (pasted) */
  useTranscript(name: string, text: string) { this.set({ mode: 'audio', audio: { name: name.slice(0, 120), transcript: text.slice(0, 100_000), focus: 'general', summary: null, createdAt: Date.now() }, audioId: null, error: null }); void this.saveAudio(); }
  setTranscript(t: string) { if (this.s.audio) { this.set({ audio: { ...this.s.audio, transcript: t.slice(0, 100_000) } }); this.audioSaver.soon(); } }
  setFocus(f: AudioFocus) { if (this.s.audio) this.set({ audio: { ...this.s.audio, focus: f } }); }
  async summarise() {
    const a = this.s.audio; if (!a || a.transcript.trim().length < 20) { this.set({ error: 'The transcript is too short to summarise.' }); return; }
    const r = await this.run('Summarising', () => studioPost<{ summary: AudioSummary }>('/api/create/audio/summary', { name: a.name, focus: a.focus, transcript: a.transcript }, 120_000));
    if (!r) return;
    this.set({ audio: { ...a, summary: r.summary } }); await this.saveAudio();
    this.say('Summary ready.');
  }
  async exportAudio(format: 'docx' | 'pdf' | 'txt') {
    const a = this.s.audio; if (!a) return;
    if (format === 'txt') { saveBlob(new Blob([a.transcript], { type: 'text/plain;charset=utf-8' }), mediaFileName(`${a.name} transcript`, 'txt')); return; }
    await this.run('Creating the file', async () => saveBlob(await specFile(audioToDoc(a), format), mediaFileName(a.summary?.title || a.name, format)));
  }

  /* -------------------------------------------------------------- saving */
  async save() {
    const p = this.s.plan; if (!p) return;
    // only a complete plan is saved, so a half-typed field never makes the saved copy unopenable
    if (!MediaPlanSchema.safeParse(p).success) return;
    const id = this.s.artifactId ?? p.id; const now = Date.now(); const old = await creations.get(id).catch(() => undefined);
    await creations.put({ id, kind: 'media', name: p.title, project: '', createdAt: old?.createdAt ?? now, updatedAt: now, data: { type: 'plan', plan: p, brief: this.s.brief } satisfies MediaData, prompt: this.s.brief.prompt }).catch(() => this.set({ note: 'This browser could not save the plan; download it to keep it.' }));
    if (!this.s.artifactId) this.set({ artifactId: id });
  }
  async saveAudio() {
    const a = this.s.audio; if (!a) return;
    const id = this.s.audioId ?? newId(); const now = Date.now(); const old = await creations.get(id).catch(() => undefined);
    await creations.put({ id, kind: 'media', name: a.summary?.title || a.name, project: '', createdAt: old?.createdAt ?? now, updatedAt: now, data: { type: 'audio', note: a } satisfies MediaData }).catch(() => undefined);
    if (!this.s.audioId) this.set({ audioId: id });
  }
  load(id: string, d: MediaData) {
    if (d.type === 'audio') { this.set({ mode: 'audio', audio: d.note, audioId: id, error: null, note: null }); return; }
    const p = MediaPlanSchema.safeParse(d.plan); if (!p.success) { this.set({ error: 'That saved plan could not be opened.' }); return; }
    this.set({ mode: 'video', plan: p.data, brief: d.brief ?? { ...emptyBrief(), prompt: p.data.title }, selected: 0, artifactId: id, error: null, note: null });
  }

  /* -------------------------------------------------------------- voice / text */
  async command(text: string): Promise<string> {
    const t = text.trim(); if (!t) return '';
    if (/\b(summari[sz]e|transcribe)\b/i.test(t) && this.s.audio) { this.setMode('audio'); await this.summarise(); return ''; }
    const p = this.s.plan;
    if (!p || isMediaRequest(t)) {
      if (!isMediaRequest(t)) { this.setMode('video'); this.setBrief({ prompt: t }); return 'Got it — check the format and length, then press “Plan the video”.'; }
      this.setMode('video'); this.resetVideo();
      this.setBrief({ prompt: t, view: viewFromText(t), format: formatFromText(t), targetSeconds: secondsFromText(t) ?? (/\b(short|reel)\b/i.test(t) ? 45 : 120) });
      this.say('Planning the video…');
      await this.makePlan(); return '';
    }
    const c = parseMediaCommand(t, p, this.s.selected);
    switch (c.kind) {
      case 'export': await this.exportPlan(c.format); return '';
      case 'view': this.setPlan({ view: c.view }); this.say(`Showing the ${c.view === 'shotlist' ? 'shot list' : c.view}.`); return '';
      case 'remove': this.removeScene(c.index); this.say(`Removed scene ${c.index + 1}.`); return '';
      case 'add': this.addScene(c.after); await this.rewriteScene(c.after + 1, `Write a new scene about: ${c.about}`, true); return '';
      case 'rewrite': this.select(c.index); await this.rewriteScene(c.index, c.instruction); return '';
      default: { const msg = 'I can rewrite, add or remove scenes, switch between script, storyboard and shot list, or export — e.g. “make the hook punchier”.'; this.set({ note: msg }); return msg; }
    }
  }
}
export const mediaCtl = new MediaController();
