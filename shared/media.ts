/**
 * Creation Studio — media planning: one plan of scenes (with shots) seen three ways — a script, a storyboard and a
 * shot list — plus summaries of transcribed audio. NEXUS plans and writes; it does not generate video or audio.
 * Each view becomes a real file through the existing builders: Word/PDF (DocSpec), PowerPoint/PDF (Deck), Excel (Book).
 */
import { asEnglishAsk } from './hinglish';
import { z } from 'zod';
import { ImageSchema, newId, type Deck, type Slide } from './deck';
import type { DocBlock, DocSpec } from './docSpec';
import type { Book } from './sheetBook';

export const MEDIA_VIEWS = ['script', 'storyboard', 'shotlist'] as const;
export type MediaView = (typeof MEDIA_VIEWS)[number];
export const MEDIA_VIEW_LABEL: Record<MediaView, string> = { script: 'Video script', storyboard: 'Storyboard', shotlist: 'Shot list' };
export const MEDIA_FORMATS = ['youtube', 'short', 'reel', 'ad', 'explainer', 'film', 'podcast', 'lesson'] as const;
export type MediaFormat = (typeof MEDIA_FORMATS)[number];
export const MEDIA_FORMAT_LABEL: Record<MediaFormat, string> = { youtube: 'YouTube video', short: 'YouTube Short', reel: 'Instagram Reel', ad: 'Advertisement', explainer: 'Explainer', film: 'Short film', podcast: 'Podcast episode', lesson: 'Video lesson' };
export const SHOT_TYPES = ['wide', 'medium', 'close-up', 'extreme close-up', 'over the shoulder', 'point of view', 'aerial', 'insert', 'screen recording', 'b-roll'] as const;
export const SHOT_MOVES = ['static', 'pan', 'tilt', 'dolly', 'tracking', 'handheld', 'zoom', 'crane'] as const;

const S = (n: number) => z.string().max(n);
const Secs = z.number().int().min(1).max(3600);
export const ShotSchema = z.object({ type: z.enum(SHOT_TYPES).default('medium'), move: z.enum(SHOT_MOVES).default('static'), description: S(240).min(1), seconds: Secs.default(5) }).strict();
export type Shot = z.infer<typeof ShotSchema>;
export const SceneSchema = z.object({
  id: S(40).default(''),
  heading: S(120).min(1),
  seconds: Secs.default(10),
  /** what we see */
  visual: S(800).default(''),
  /** voice-over or dialogue */
  narration: S(2000).default(''),
  onScreenText: S(200).default(''),
  /** music and sound effects */
  audio: S(240).default(''),
  shots: z.array(ShotSchema).max(12).default([]),
  /** a sketch or reference frame the user added (or an AI picture, when the server has an image model) */
  frame: ImageSchema.optional(),
  notes: S(400).default(''),
}).strict();
export type Scene = z.infer<typeof SceneSchema>;
export const MediaPlanSchema = z.object({
  id: S(40).default(''),
  title: S(140).min(1), logline: S(300).default(''),
  format: z.enum(MEDIA_FORMATS).default('youtube'),
  targetSeconds: Secs.default(120),
  audience: S(120).default(''),
  view: z.enum(MEDIA_VIEWS).default('script'),
  scenes: z.array(SceneSchema).min(1).max(40),
}).strict();
export type MediaPlan = z.infer<typeof MediaPlanSchema>;

export const MediaBriefSchema = z.object({
  view: z.enum(MEDIA_VIEWS).default('script'),
  format: z.enum(MEDIA_FORMATS).default('youtube'),
  targetSeconds: Secs.default(120),
  prompt: z.string().trim().min(3).max(2000),
  audience: z.string().trim().max(120).default(''),
  tone: z.string().trim().max(60).default(''),
  source: z.string().max(60_000).default(''), sourceName: z.string().max(120).default(''),
}).strict();
export type MediaBrief = z.infer<typeof MediaBriefSchema>;

export const totalSeconds = (p: Pick<MediaPlan, 'scenes'>) => p.scenes.reduce((a, s) => a + s.seconds, 0);
export const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;
/** words a narrator says per second at a calm pace (used to warn when narration cannot fit a scene) */
export const WORDS_PER_SECOND = 2.5;
export function timingIssues(p: MediaPlan): string[] {
  const out: string[] = [];
  const total = totalSeconds(p);
  if (Math.abs(total - p.targetSeconds) > Math.max(5, p.targetSeconds * 0.15)) out.push(`The scenes add up to ${clock(total)}; the target is ${clock(p.targetSeconds)}.`);
  p.scenes.forEach((s, i) => { const words = s.narration.split(/\s+/).filter(Boolean).length; const need = Math.ceil(words / WORDS_PER_SECOND); if (need > s.seconds * 1.25 && need - s.seconds > 3) out.push(`Scene ${i + 1}: the narration needs about ${need}s but the scene is ${s.seconds}s.`); });
  return out;
}
export const mediaFileName = (title: string, ext: string) => `${(title.normalize('NFKD').replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, ' ').slice(0, 60) || 'NEXUS media plan')}.${ext}`;

/* ------------------------------------------------------------------ views → files */
/** the script (or a printable shot list / storyboard text) as a document for Word / PDF */
export function mediaToDoc(p: MediaPlan, view: MediaView): DocSpec {
  const blocks: DocBlock[] = [];
  const meta = `${MEDIA_FORMAT_LABEL[p.format]} · target ${clock(p.targetSeconds)} · ${p.scenes.length} scenes · runs ${clock(totalSeconds(p))}${p.audience ? ` · for ${p.audience}` : ''}`;
  blocks.push({ type: 'paragraph', text: meta });
  if (view === 'shotlist') {
    const rows: string[][] = []; let t = 0;
    p.scenes.forEach((s, i) => { (s.shots.length ? s.shots : [{ type: '—', move: '—', description: s.visual || s.heading, seconds: s.seconds }]).forEach((sh, k) => { rows.push([`${i + 1}.${k + 1}`, clock(t), s.heading, String(sh.type), String(sh.move), sh.description, `${sh.seconds}s`]); t += sh.seconds; }); });
    blocks.push({ type: 'table', name: 'Shot list', header: ['Shot', 'Starts', 'Scene', 'Type', 'Movement', 'Description', 'Length'], rows });
  } else {
    let t = 0;
    p.scenes.forEach((s, i) => {
      blocks.push({ type: 'heading', text: `${i + 1}. ${s.heading}  (${clock(t)}–${clock(t + s.seconds)})`, level: 1 }); t += s.seconds;
      if (s.visual) blocks.push({ type: 'paragraph', text: `VISUAL: ${s.visual}` });
      if (s.narration) blocks.push({ type: 'paragraph', text: `${p.format === 'podcast' ? 'SPEAKER' : 'VOICE / DIALOGUE'}: ${s.narration}` });
      if (s.onScreenText) blocks.push({ type: 'paragraph', text: `ON SCREEN: ${s.onScreenText}` });
      if (s.audio) blocks.push({ type: 'paragraph', text: `SOUND: ${s.audio}` });
      if (view === 'storyboard' && s.shots.length) blocks.push({ type: 'bullets', ordered: true, items: s.shots.map((sh) => `${sh.type}, ${sh.move} — ${sh.description} (${sh.seconds}s)`) });
      if (s.notes) blocks.push({ type: 'paragraph', text: `NOTES: ${s.notes}` });
    });
  }
  return { title: `${p.title} — ${MEDIA_VIEW_LABEL[view].toLowerCase()}`, subtitle: p.logline, blocks: blocks.slice(0, 400), style: { kind: 'project', font: 'sans', accent: '1E40AF', header: MEDIA_VIEW_LABEL[view], footer: p.title.slice(0, 120), pageNumbers: true, author: '', date: '' } };
}
/** the storyboard as slides: one frame per scene (the picture if there is one), with what we see and hear */
export function mediaToDeck(p: MediaPlan): Deck {
  const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
  const slides: Slide[] = [{ id: newId(), layout: 'title', title: cut(p.title, 140), subtitle: cut(`${MEDIA_FORMAT_LABEL[p.format]} storyboard · ${p.scenes.length} scenes · ${clock(totalSeconds(p))}`, 200), notes: cut(p.logline, 2000) }];
  let t = 0;
  for (const [i, s] of p.scenes.slice(0, 38).entries()) {
    const head = cut(`${i + 1}. ${s.heading} · ${clock(t)}–${clock(t + s.seconds)}`, 140); t += s.seconds;
    const see = [s.visual, ...s.shots.map((sh) => `${sh.type} / ${sh.move}: ${sh.description}`)].filter(Boolean).map((x) => cut(x, 140)).slice(0, 6);
    const hear = [s.narration && `“${s.narration}”`, s.onScreenText && `On screen: ${s.onScreenText}`, s.audio && `Sound: ${s.audio}`].filter(Boolean).map((x) => cut(x as string, 140)).slice(0, 6);
    if (s.frame) slides.push({ id: newId(), layout: 'image', title: head, caption: cut([s.visual, s.narration && `“${s.narration}”`].filter(Boolean).join(' — '), 220), notes: cut(s.notes || s.narration, 2000), image: s.frame });
    else slides.push({ id: newId(), layout: 'two-column', title: head, left: { heading: 'We see', bullets: see.length ? see : ['—'] }, right: { heading: 'We hear', bullets: hear.length ? hear : ['—'] }, notes: cut(s.notes, 2000) });
  }
  return { id: p.id || newId(), title: cut(p.title, 140), subtitle: '', project: '', audience: '', purpose: '', theme: 'midnight', slides };
}
/** the shot list as a spreadsheet with running times */
export function mediaToBook(p: MediaPlan): Book {
  const rows: (string | number | null)[][] = []; let t = 0;
  p.scenes.forEach((s, i) => (s.shots.length ? s.shots : [{ type: '', move: '', description: s.visual || s.heading, seconds: s.seconds }]).forEach((sh, k) => { rows.push([`${i + 1}.${k + 1}`, s.heading.slice(0, 500), String(sh.type), String(sh.move), sh.description.slice(0, 500), sh.seconds, clock(t), '']); t += sh.seconds; }));
  return {
    id: '', title: `${p.title} — shot list`.slice(0, 140), project: '', summary: false,
    sheets: [{ id: '', name: 'Shot list', columns: [
      { name: 'Shot', type: 'text', formula: '', currency: 'INR', decimals: 0, total: 'auto' }, { name: 'Scene', type: 'text', formula: '', currency: 'INR', decimals: 0, total: 'auto' },
      { name: 'Type', type: 'text', formula: '', currency: 'INR', decimals: 0, total: 'auto' }, { name: 'Movement', type: 'text', formula: '', currency: 'INR', decimals: 0, total: 'auto' },
      { name: 'Description', type: 'text', formula: '', currency: 'INR', decimals: 0, total: 'auto' }, { name: 'Seconds', type: 'number', formula: '', currency: 'INR', decimals: 0, total: 'sum' },
      { name: 'Starts at', type: 'text', formula: '', currency: 'INR', decimals: 0, total: 'none' }, { name: 'Done', type: 'text', formula: '', currency: 'INR', decimals: 0, total: 'auto' },
    ], rows: rows.slice(0, 500), totals: 'sum', rules: [], chart: null, note: 'Tick “Done” as you film each shot.' }],
  };
}

/* ------------------------------------------------------------------ audio summaries */
export const AUDIO_FOCUS = ['general', 'meeting', 'lecture', 'interview'] as const;
export type AudioFocus = (typeof AUDIO_FOCUS)[number];
export const AudioSummarySchema = z.object({
  title: S(140).min(1), summary: S(2000).min(1),
  keyPoints: z.array(S(300).min(1)).max(12).default([]),
  decisions: z.array(S(300).min(1)).max(10).default([]),
  actions: z.array(z.object({ task: S(240).min(1), owner: S(60).default(''), due: S(40).default('') }).strict()).max(15).default([]),
  questions: z.array(S(300).min(1)).max(8).default([]),
}).strict();
export type AudioSummary = z.infer<typeof AudioSummarySchema>;
export interface AudioNote { name: string; transcript: string; focus: AudioFocus; summary: AudioSummary | null; createdAt: number }
export function audioToDoc(a: AudioNote): DocSpec {
  const blocks: DocBlock[] = [];
  if (a.summary) {
    const s = a.summary;
    blocks.push({ type: 'heading', text: 'Summary', level: 1 }, { type: 'paragraph', text: s.summary });
    if (s.keyPoints.length) blocks.push({ type: 'heading', text: 'Key points', level: 1 }, { type: 'bullets', items: s.keyPoints, ordered: false });
    if (s.decisions.length) blocks.push({ type: 'heading', text: 'Decisions', level: 1 }, { type: 'bullets', items: s.decisions, ordered: false });
    if (s.actions.length) blocks.push({ type: 'heading', text: 'Action items', level: 1 }, { type: 'table', name: 'Actions', header: ['Action', 'Owner', 'Due'], rows: s.actions.map((x) => [x.task, x.owner, x.due]) });
    if (s.questions.length) blocks.push({ type: 'heading', text: 'Open questions', level: 1 }, { type: 'bullets', items: s.questions, ordered: false });
  }
  blocks.push({ type: 'break' }, { type: 'heading', text: 'Transcript', level: 1 }, ...a.transcript.split(/\n{2,}/).map((t) => t.trim()).filter(Boolean).slice(0, 300).map((t): DocBlock => ({ type: 'paragraph', text: t.slice(0, 4000) })));
  return { title: a.summary?.title || a.name || 'Audio notes', subtitle: `From “${a.name}” — transcribed by speech recognition; check names and numbers against the recording.`, blocks: blocks.slice(0, 400), style: { kind: 'notes', font: 'sans', accent: '1E40AF', header: '', footer: a.name.slice(0, 120), pageNumbers: true, author: '', date: new Date(a.createdAt).toISOString().slice(0, 10) } };
}

/* ------------------------------------------------------------------ requests and commands */
export function isMediaRequest(text: string): boolean {
  const t = asEnglishAsk(text).toLowerCase();
  if (/\bhow (do|can|to)\b/.test(t)) return false;
  return /\b(write|create|make|draft|plan|prepare|generate)\b/.test(t) && /\b(video script|script for (a|my|the) (video|youtube|reel|short|ad)|youtube script|storyboard|shot ?list|reel script|podcast script|screenplay|ad script)\b/.test(t);
}
export function viewFromText(text: string): MediaView { const t = text.toLowerCase(); return /\bstoryboard\b/.test(t) ? 'storyboard' : /\bshot ?list\b/.test(t) ? 'shotlist' : 'script'; }
export function formatFromText(text: string): MediaFormat {
  const t = text.toLowerCase();
  return /\b(short|shorts)\b/.test(t) ? 'short' : /\breel\b/.test(t) ? 'reel' : /\b(ad|advert|advertisement|commercial)\b/.test(t) ? 'ad' : /\bpodcast\b/.test(t) ? 'podcast' : /\b(short film|film|screenplay)\b/.test(t) ? 'film' : /\b(lesson|lecture|class)\b/.test(t) ? 'lesson' : /\bexplainer\b/.test(t) ? 'explainer' : 'youtube';
}
/** "a 3-minute video", "60 second reel", "90s" → seconds */
export function secondsFromText(text: string): number | null {
  const m = /\b(\d{1,3}(?:\.\d)?)\s*[- ]?\s*(minutes?|mins?|m\b|seconds?|secs?|s\b)/i.exec(text); if (!m) return null;
  const n = Number(m[1]) * (/^m/i.test(m[2]) ? 60 : 1); return n >= 5 && n <= 3600 ? Math.round(n) : null;
}
export type MediaCommand =
  | { kind: 'export'; format: 'docx' | 'pdf' | 'pptx' | 'xlsx' }
  | { kind: 'view'; view: MediaView }
  | { kind: 'remove'; index: number }
  | { kind: 'add'; after: number; about: string }
  | { kind: 'rewrite'; index: number; instruction: string }
  | { kind: 'unknown'; text: string };
const ORD: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10 };
export function sceneRef(t: string, p: Pick<MediaPlan, 'scenes'>): number | null {
  const n = /\bscene\s+(\d{1,2})\b/.exec(t)?.[1]; if (n) { const k = Number(n) - 1; return k >= 0 && k < p.scenes.length ? k : null; }
  const o = /\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last)\s+scene\b/.exec(t)?.[1];
  if (o) { const k = o === 'last' ? p.scenes.length - 1 : ORD[o] - 1; return k < p.scenes.length ? k : null; }
  if (/\b(intro|opening|hook)\b/.test(t)) return 0;
  if (/\b(outro|ending|closing|call to action)\b/.test(t)) return p.scenes.length - 1;
  return null;
}
export function parseMediaCommand(text: string, p: Pick<MediaPlan, 'scenes'>, current = 0): MediaCommand {
  const t = text.toLowerCase().replace(/^(nexus|hey nexus|ok nexus)[,:]?\s*/, '').trim();
  if (/\b(export|download|save)\b/.test(t)) {
    if (/\b(pptx|powerpoint|slides)\b/.test(t)) return { kind: 'export', format: 'pptx' };
    if (/\b(xlsx|excel|spreadsheet)\b/.test(t)) return { kind: 'export', format: 'xlsx' };
    if (/\bpdf\b/.test(t)) return { kind: 'export', format: 'pdf' };
    if (/\b(word|docx|doc)\b/.test(t)) return { kind: 'export', format: 'docx' };
  }
  if (/\b(show|open|switch to|view)\b/.test(t) && /\b(storyboard|shot ?list|script)\b/.test(t)) return { kind: 'view', view: viewFromText(t) };
  const target = sceneRef(t, p) ?? (/\b(this|current) scene\b/.test(t) ? current : null);
  if (/\b(remove|delete|drop|cut)\b/.test(t) && target !== null) return { kind: 'remove', index: target };
  if (/\b(add|insert|include)\b/.test(t) && /\bscene\b/.test(t)) return { kind: 'add', after: target ?? p.scenes.length - 1, about: (/\b(?:about|showing|with|where|for)\s+(.{3,200})$/.exec(t)?.[1] ?? text).trim() };
  if (target !== null && /\b(make|rewrite|regenerate|redo|improve|shorten|simplify|expand|change|update|fix|add|punchier|funnier)\b/.test(t)) return { kind: 'rewrite', index: target, instruction: text.trim().slice(0, 400) };
  return { kind: 'unknown', text };
}
