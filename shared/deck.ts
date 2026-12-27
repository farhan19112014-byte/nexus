/**
 * Creation Studio — the presentation model. One DeckSpec is written by the AI (outline → slides), edited in the
 * browser, previewed, and turned into .pptx or .pdf by the server. Validated at every boundary; nothing in it runs.
 */
import { asEnglishAsk } from './hinglish';
import { z } from 'zod';
import { FreeSchema, freeTexts } from './free';
import { contrast, inkOn, LookSchema, luminance, mix, SlideLookSchema, visibleOn, type Look, type SlideLook, lookFonts } from './look';

/* ------------------------------------------------------------------ themes */
export interface DeckTheme {
  id: string; name: string;
  /** dark background for title, section and closing slides */
  dark: string; darkText: string; darkMuted: string;
  bg: string; surface: string; text: string; muted: string; line: string;
  accent: string; accent2: string;
  headFont: string; bodyFont: string; serif: boolean;
}
/** a theme with every colour that depends on another one worked out */
export interface LookTheme extends DeckTheme {
  head: string; darkHead: string;
  /** text on an accent-coloured shape */ onAccent: string; onAccent2: string;
  /** the accents as text or thin lines on the page, on a panel, and on the cover */ accentInk: string; accent2Ink: string; darkAccent: string; darkAccent2: string;
  /** strong panels on content slides: the cover colour, or a step away from the page when they are the same */ panel: string;
  shapes: boolean;
}
const T = (t: DeckTheme) => t;
export const DECK_THEMES: DeckTheme[] = [
  T({ id: 'midnight', name: 'Midnight', dark: '0B1433', darkText: 'FFFFFF', darkMuted: 'A9B8E0', bg: 'FFFFFF', surface: 'F2F5FB', text: '1C2230', muted: '5B6478', line: 'DCE2EC', accent: '2F6BFF', accent2: '22C7E8', headFont: 'Arial', bodyFont: 'Calibri', serif: false }),
  T({ id: 'ocean', name: 'Ocean', dark: '0B3C5D', darkText: 'FFFFFF', darkMuted: 'A8CBE0', bg: 'FFFFFF', surface: 'EEF6FA', text: '17303F', muted: '557080', line: 'D3E3EC', accent: '1D8FCF', accent2: 'F2A541', headFont: 'Arial', bodyFont: 'Calibri', serif: false }),
  T({ id: 'forest', name: 'Forest', dark: '1F3B2D', darkText: 'FFFFFF', darkMuted: 'B5CDBE', bg: 'FFFFFF', surface: 'F1F6F2', text: '1E2A23', muted: '56665C', line: 'D9E4DC', accent: '2E8B57', accent2: 'C8A951', headFont: 'Arial', bodyFont: 'Calibri', serif: false }),
  T({ id: 'sunset', name: 'Sunset', dark: '2B1D3A', darkText: 'FFFFFF', darkMuted: 'CDB9DA', bg: 'FFFFFF', surface: 'FBF2F1', text: '2A2030', muted: '6A5E70', line: 'EBDDDB', accent: 'E8524F', accent2: 'F5A623', headFont: 'Arial', bodyFont: 'Calibri', serif: false }),
  T({ id: 'royal', name: 'Royal', dark: '1E1442', darkText: 'FFFFFF', darkMuted: 'BDB2E8', bg: 'FFFFFF', surface: 'F4F1FD', text: '211B33', muted: '625A78', line: 'E1DCF2', accent: '6D4AFF', accent2: '22C7E8', headFont: 'Arial', bodyFont: 'Calibri', serif: false }),
  T({ id: 'mono', name: 'Monochrome', dark: '111111', darkText: 'FFFFFF', darkMuted: 'B4B4B4', bg: 'FFFFFF', surface: 'F3F3F3', text: '1A1A1A', muted: '5F5F5F', line: 'DDDDDD', accent: '2B2B2B', accent2: '8A8A8A', headFont: 'Arial', bodyFont: 'Calibri', serif: false }),
  T({ id: 'classic', name: 'Classic', dark: '2A2522', darkText: 'FFFFFF', darkMuted: 'CFC6BE', bg: 'FFFFFF', surface: 'F6F3F0', text: '26211E', muted: '665C55', line: 'E2DBD5', accent: 'A33A2C', accent2: '2F5D8A', headFont: 'Cambria', bodyFont: 'Calibri', serif: true }),
];
export const THEME_IDS = DECK_THEMES.map((t) => t.id) as [string, ...string[]];
const HEX = /^[0-9A-Fa-f]{6}$/;
/** the theme with the chosen look on top; what was not chosen follows from what was, so text stays readable */
export function themeFor(id: string, accent?: string, look: Look | SlideLook = {}): LookTheme {
  const b = DECK_THEMES.find((x) => x.id === id) ?? DECK_THEMES[0];
  const l = look as Look; const t = { ...b, accent: l.accent ?? (accent && HEX.test(accent) ? accent.toUpperCase() : b.accent), accent2: l.accent2 ?? b.accent2 };
  if (l.cover) { t.dark = l.cover; t.darkText = inkOn(l.cover); t.darkMuted = mix(t.darkText, l.cover, 0.28); }
  if (l.page) t.bg = l.page;
  // a chosen text colour is respected unless it cannot be seen at all
  if (l.text) t.text = contrast(l.text, t.bg) >= 1.4 ? l.text : inkOn(t.bg); else if (contrast(t.text, t.bg) < 5) t.text = inkOn(t.bg) === 'FFFFFF' ? 'F4F5F7' : '15171C';
  if (l.page || l.text || l.accent) { t.surface = luminance(t.bg) > 0.8 ? mix(t.bg, t.accent, 0.08) : mix(t.bg, inkOn(t.bg), 0.08); t.muted = mix(t.text, t.bg, 0.3); t.line = mix(t.bg, t.text, 0.16); }
  if (l.text && contrast(l.text, t.dark) >= 3) { t.darkText = l.text; t.darkMuted = mix(l.text, t.dark, 0.25); }
  const head = l.head && contrast(l.head, t.bg) >= 1.4 ? l.head : l.head ? inkOn(t.bg) : t.text;
  const darkHead = l.head && contrast(l.head, t.dark) >= 2 ? l.head : t.darkText;
  const seen = (c: string, other: string) => (contrast(c, t.dark) >= 2 ? c : contrast(other, t.dark) >= 2 ? other : contrast(mix(t.dark, t.darkText, 0.6), t.dark) >= 2.1 ? mix(t.dark, t.darkText, 0.6) : t.darkText);
  const f = lookFonts(l); if (f.headFont) { t.headFont = f.headFont; t.serif = false; } if (f.bodyFont) t.bodyFont = f.bodyFont;
  return { ...t, panel: contrast(t.dark, t.bg) >= 1.15 ? t.dark : mix(t.bg, inkOn(t.bg), 0.18), head, darkHead, onAccent: inkOn(t.accent), onAccent2: inkOn(t.accent2), accentInk: visibleOn(t.accent, t.surface, 2.4), accent2Ink: visibleOn(t.accent2, t.surface, 1.7), darkAccent: seen(t.accent, t.accent2), darkAccent2: seen(t.accent2, t.accent), shapes: l.shapes ?? true };
}

/* ------------------------------------------------------------------ slides */
export const LAYOUTS = ['title', 'section', 'bullets', 'two-column', 'comparison', 'stats', 'chart', 'table', 'timeline', 'process', 'quote', 'image', 'closing'] as const;
export type Layout = (typeof LAYOUTS)[number];
export const LAYOUT_LABEL: Record<Layout, string> = {
  title: 'Title', section: 'Section divider', bullets: 'Key points', 'two-column': 'Two columns', comparison: 'Comparison', stats: 'Big numbers',
  chart: 'Chart', table: 'Table', timeline: 'Timeline', process: 'Process', quote: 'Quote', image: 'Image', closing: 'Closing',
};
const S = (n: number) => z.string().max(n);
const Points = (max: number, len = 160) => z.array(S(len).min(1)).max(max);
const Column = z.object({ heading: S(60).default(''), bullets: Points(6, 140).default([]) }).strict();
const NumOrNull = z.union([z.number().finite(), z.null()]);
export const ChartSchema = z.object({
  type: z.enum(['column', 'bar', 'line', 'pie', 'doughnut']).default('column'),
  labels: z.array(S(30).min(1)).min(2).max(12),
  series: z.array(z.object({ name: S(40).min(1), values: z.array(NumOrNull).max(12) }).strict()).min(1).max(4),
  unit: S(16).default(''),
}).strict().refine((c) => c.series.every((s) => s.values.length === c.labels.length), 'every series needs one value per label')
  .refine((c) => !['pie', 'doughnut'].includes(c.type) || c.series.length === 1, 'a pie chart has one series');
export const MAX_IMAGE_SIDE = 8000;
export const MAX_IMAGE_PIXELS = 40_000_000;
/** Width and height from a PNG or JPEG data URL's header (without decoding the picture); null when it is not one. */
export function imageSize(dataUrl: string): { width: number; height: number } | null {
  const m = /^data:image\/(png|jpeg);base64,/.exec(dataUrl); if (!m) return null;
  let bin: string; try { bin = atob(dataUrl.slice(m[0].length, m[0].length + 349_528).replace(/=+$/, '').slice(0, 349_524)); } catch { return null; }
  const b = (i: number) => bin.charCodeAt(i);
  const u16 = (i: number) => (b(i) << 8) | b(i + 1);
  const u32 = (i: number) => ((b(i) << 24) >>> 0) + (b(i + 1) << 16) + (b(i + 2) << 8) + b(i + 3);
  if (m[1] === 'png') {
    if (bin.length < 24 || bin.slice(0, 8) !== '\x89PNG\r\n\x1a\n' || bin.slice(12, 16) !== 'IHDR') return null;
    return { width: u32(16), height: u32(20) };
  }
  if (b(0) !== 0xff || b(1) !== 0xd8) return null;
  // walk the JPEG markers to the frame header (SOF0–SOF15, except DHT C4, JPG C8 and DAC CC)
  for (let i = 2; i + 9 < bin.length;) {
    if (b(i) !== 0xff) { i++; continue; }
    const mk = b(i + 1);
    if (mk === 0xff) { i++; continue; }
    if (mk === 0xd8 || mk === 0x01 || (mk >= 0xd0 && mk <= 0xd7)) { i += 2; continue; }
    if (mk >= 0xc0 && mk <= 0xcf && mk !== 0xc4 && mk !== 0xc8 && mk !== 0xcc) return { height: u16(i + 5), width: u16(i + 7) };
    if (mk === 0xd9 || mk === 0xda) return null;
    i += 2 + u16(i + 2);
  }
  return null;
}
/** a picture inside the deck, kept as a data URL (PNG or JPEG) */
export const ImageSchema = z.object({
  data: z.string().max(4_000_000).regex(/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/)
    // a small file can declare an enormous picture (a "decompression bomb") that would exhaust memory when decoded
    .refine((d) => { const s = imageSize(d); return !!s && s.width <= MAX_IMAGE_SIDE && s.height <= MAX_IMAGE_SIDE && s.width * s.height <= MAX_IMAGE_PIXELS; }, `the picture must be a real PNG or JPEG of at most ${MAX_IMAGE_SIDE} × ${MAX_IMAGE_SIDE} pixels`),
  alt: S(200).default(''),
}).strict();

const base = { id: S(40).default(''), title: S(140).default(''), notes: S(2000).default(''), image: ImageSchema.optional(), /** this slide's own colours */ look: SlideLookSchema.optional(), /** the slide's own free design, drawn instead of its ready-made layout */ free: FreeSchema.optional() };
export const SlideSchema = z.discriminatedUnion('layout', [
  z.object({ ...base, layout: z.literal('title'), subtitle: S(200).default('') }).strict(),
  z.object({ ...base, layout: z.literal('section'), subtitle: S(160).default('') }).strict(),
  z.object({ ...base, layout: z.literal('bullets'), bullets: Points(8).min(1) }).strict(),
  z.object({ ...base, layout: z.literal('two-column'), left: Column, right: Column }).strict(),
  z.object({ ...base, layout: z.literal('comparison'), left: Column, right: Column }).strict(),
  z.object({ ...base, layout: z.literal('stats'), stats: z.array(z.object({ value: S(16).min(1), label: S(90).min(1) }).strict()).min(1).max(4), source: S(160).default('') }).strict(),
  z.object({ ...base, layout: z.literal('chart'), chart: ChartSchema, takeaway: S(220).default(''), source: S(160).default(''), needsData: z.boolean().default(false) }).strict(),
  z.object({ ...base, layout: z.literal('table'), header: z.array(S(40)).min(1).max(6), rows: z.array(z.array(S(120)).max(6)).min(1).max(8), source: S(160).default('') }).strict(),
  z.object({ ...base, layout: z.literal('timeline'), items: z.array(z.object({ label: S(24).min(1), text: S(100).default('') }).strict()).min(2).max(6) }).strict(),
  z.object({ ...base, layout: z.literal('process'), steps: z.array(z.object({ title: S(40).min(1), text: S(100).default('') }).strict()).min(2).max(6) }).strict(),
  z.object({ ...base, layout: z.literal('quote'), quote: S(300).min(1), attribution: S(100).default('') }).strict(),
  z.object({ ...base, layout: z.literal('image'), caption: S(220).default('') }).strict(),
  z.object({ ...base, layout: z.literal('closing'), subtitle: S(200).default(''), bullets: Points(4, 140).default([]) }).strict(),
]);
export type Slide = z.infer<typeof SlideSchema>;
export type SlideOf<L extends Layout> = Extract<Slide, { layout: L }>;

export const DeckSchema = z.object({
  id: S(40).default(''),
  title: S(140).min(1), subtitle: S(200).default(''),
  project: S(80).default(''), audience: S(120).default(''), purpose: S(160).default(''),
  theme: z.enum(THEME_IDS).default('midnight'), accent: z.string().regex(HEX).optional(), look: LookSchema.optional(),
  slides: z.array(SlideSchema).min(1).max(40),
}).strict();
export type Deck = z.infer<typeof DeckSchema>;

/* ------------------------------------------------------------------ outline */
export const OutlineSlideSchema = z.object({ title: S(140).min(1), layout: z.enum(LAYOUTS), intent: S(240).default('') }).strict();
export const OutlineSchema = z.object({ title: S(140).min(1), subtitle: S(200).default(''), slides: z.array(OutlineSlideSchema).min(2).max(30) }).strict();
export type Outline = z.infer<typeof OutlineSchema>;
export type OutlineSlide = z.infer<typeof OutlineSlideSchema>;

export const DeckBriefSchema = z.object({
  prompt: z.string().trim().min(3).max(2000),
  slides: z.number().int().min(3).max(30).default(10),
  audience: z.string().trim().max(120).default(''),
  purpose: z.string().trim().max(160).default(''),
  source: z.string().max(60_000).default(''), sourceName: z.string().max(120).default(''),
}).strict();
export type DeckBrief = z.infer<typeof DeckBriefSchema>;

/* ------------------------------------------------------------------ helpers */
export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const deckFileName = (title: string, ext: 'pptx' | 'pdf') => `${(title.normalize('NFKD').replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, ' ').slice(0, 60) || 'NEXUS presentation')}.${ext}`;

/** Reasons a deck cannot be exported yet (a chart without data, an image slide without an image). Empty = ready. */
export function exportIssues(d: Deck): string[] {
  const out: string[] = [];
  d.slides.forEach((s, i) => {
    if (s.free && !s.free.els.some((e) => e.t === 'data')) return;
    if (s.layout === 'chart' && (s.needsData || s.chart.series.some((x) => x.values.some((v) => v === null)))) out.push(`Slide ${i + 1}: the chart has no data yet. Enter the values (NEXUS does not invent numbers).`);
    if (s.layout === 'image' && !s.image) out.push(`Slide ${i + 1}: add an image, or change the slide's layout.`);
  });
  return out;
}

/** Drops blank lines and rows left behind while editing (an empty bullet cannot be exported). */
export function tidyDeck(d: Deck): Deck {
  const pts = (a: string[]) => a.map((x) => x.trim()).filter(Boolean);
  const col = (c: { heading: string; bullets: string[] }) => ({ heading: c.heading.trim(), bullets: pts(c.bullets) });
  return {
    ...d, title: d.title.trim() || 'Untitled presentation',
    slides: d.slides.map((s): Slide => {
      switch (s.layout) {
        case 'bullets': { const b = pts(s.bullets); return { ...s, bullets: b.length ? b : [s.title || '—'] }; }
        case 'closing': return { ...s, bullets: pts(s.bullets) };
        case 'two-column': case 'comparison': return { ...s, left: col(s.left), right: col(s.right) };
        case 'table': { const rows = s.rows.filter((r) => r.some((c) => c.trim())); return { ...s, rows: rows.length ? rows : [s.header.map(() => '')] }; }
        // fields left blank while editing are shown as "—" rather than making the deck unreadable or unexportable
        case 'stats': { const st = s.stats.filter((x) => x.value.trim() || x.label.trim()).map((x) => ({ value: x.value.trim() || '—', label: x.label.trim() || '—' })); return { ...s, stats: st.length ? st : [{ value: '—', label: '—' }] }; }
        case 'timeline': return { ...s, items: s.items.map((x) => ({ ...x, label: x.label.trim() || '—' })) };
        case 'process': return { ...s, steps: s.steps.map((x, i) => ({ ...x, title: x.title.trim() || `Step ${i + 1}` })) };
        case 'quote': return { ...s, quote: s.quote.trim() || '—' };
        case 'chart': return { ...s, chart: { ...s.chart, labels: s.chart.labels.map((l, i) => l.trim() || `Item ${i + 1}`), series: s.chart.series.map((x, k) => ({ ...x, name: x.name.trim() || `Series ${k + 1}` })) } };
        default: return s;
      }
    }),
  };
}

/** An empty slide of a layout, carrying over whatever text fits (used when the user changes a slide's layout). */
export function convertSlide(s: Slide, layout: Layout): Slide {
  const texts = slideTexts(s).filter((t) => t !== s.title).slice(0, 8).map((t) => t.slice(0, 140));
  const keep = { id: s.id, title: s.title, notes: s.notes, ...(s.image ? { image: s.image } : {}), ...(s.look ? { look: s.look } : {}) };
  const pts = texts.length ? texts : ['Add a point'];
  const half = Math.ceil(pts.length / 2);
  switch (layout) {
    case 'title': return { ...keep, layout, subtitle: texts[0]?.slice(0, 200) ?? '' };
    case 'section': return { ...keep, layout, subtitle: texts[0]?.slice(0, 160) ?? '' };
    case 'bullets': return { ...keep, layout, bullets: pts };
    case 'two-column': case 'comparison': return { ...keep, layout, left: { heading: layout === 'comparison' ? 'Option A' : '', bullets: pts.slice(0, half).slice(0, 6) }, right: { heading: layout === 'comparison' ? 'Option B' : '', bullets: pts.slice(half).slice(0, 6) } };
    case 'stats': return { ...keep, layout, stats: pts.slice(0, 3).map((t) => ({ value: '—', label: t.slice(0, 90) })), source: '' };
    case 'chart': return { ...keep, layout, chart: { type: 'column', labels: ['A', 'B', 'C'], series: [{ name: 'Value', values: [null, null, null] }], unit: '' }, takeaway: '', source: '', needsData: true };
    case 'table': return { ...keep, layout, header: ['Item', 'Detail'], rows: pts.slice(0, 8).map((t) => [t.slice(0, 120), '']), source: '' };
    case 'timeline': return { ...keep, layout, items: (pts.length >= 2 ? pts : [...pts, 'Next']).slice(0, 6).map((t, i) => ({ label: `Step ${i + 1}`, text: t.slice(0, 100) })) };
    case 'process': return { ...keep, layout, steps: (pts.length >= 2 ? pts : [...pts, 'Next']).slice(0, 6).map((t, i) => ({ title: `Step ${i + 1}`, text: t.slice(0, 100) })) };
    case 'quote': return { ...keep, layout, quote: (texts[0] ?? s.title ?? 'Add a quote').slice(0, 300) || 'Add a quote', attribution: '' };
    case 'image': return { ...keep, layout, caption: texts[0]?.slice(0, 220) ?? '' };
    case 'closing': return { ...keep, layout, subtitle: '', bullets: pts.slice(0, 4) };
  }
}

/** Every piece of visible text on a slide (search, conversion, font checks). */
export function slideTexts(s: Slide): string[] {
  const t: string[] = [s.title];
  if (s.free) return [...t, ...freeTexts(s.free).filter((x) => x !== s.title && !/^\{n/.test(x))].filter(Boolean);
  switch (s.layout) {
    case 'title': case 'section': t.push(s.subtitle); break;
    case 'bullets': t.push(...s.bullets); break;
    case 'two-column': case 'comparison': t.push(s.left.heading, ...s.left.bullets, s.right.heading, ...s.right.bullets); break;
    case 'stats': s.stats.forEach((x) => t.push(`${x.value} ${x.label}`)); t.push(s.source); break;
    case 'chart': t.push(s.takeaway, s.source, ...s.chart.labels); break;
    case 'table': t.push(...s.header, ...s.rows.flat(), s.source); break;
    case 'timeline': s.items.forEach((x) => t.push(x.label, x.text)); break;
    case 'process': s.steps.forEach((x) => t.push(x.title, x.text)); break;
    case 'quote': t.push(s.quote, s.attribution); break;
    case 'image': t.push(s.caption); break;
    case 'closing': t.push(s.subtitle, ...s.bullets); break;
  }
  return t.filter(Boolean);
}

/* ------------------------------------------------------------------ voice / text commands */
export type DeckCommand =
  | { kind: 'theme'; theme: string }
  | { kind: 'accent'; accent: string }
  | { kind: 'remove'; index: number }
  | { kind: 'move'; from: number; to: number }
  | { kind: 'regenerate'; index: number; instruction: string }
  | { kind: 'add'; after: number; layout: Layout; about: string }
  | { kind: 'layout'; index: number; layout: Layout }
  | { kind: 'export'; format: 'pptx' | 'pdf' }
  | { kind: 'unknown'; text: string };

const COLOUR_THEME: [RegExp, string][] = [
  [/\b(navy|midnight|dark blue|nexus)\b/, 'midnight'], [/\b(blue|ocean|sea|teal)\b/, 'ocean'], [/\b(green|forest|nature)\b/, 'forest'],
  [/\b(red|orange|coral|sunset|warm)\b/, 'sunset'], [/\b(purple|violet|royal)\b/, 'royal'], [/\b(black|grey|gray|mono(chrome)?|black and white)\b/, 'mono'],
  [/\b(classic|serif|formal|traditional)\b/, 'classic'],
];
const ORD: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, last: -1 };
const WORD_NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const LAYOUT_WORDS: [RegExp, Layout][] = [
  [/\b(chart|graph|plot)\b/, 'chart'], [/\btable\b/, 'table'], [/\btimeline\b/, 'timeline'], [/\b(process|steps|workflow|flow)\b/, 'process'],
  [/\b(comparison|compare|versus|vs\.?)\b/, 'comparison'], [/\b(stats?|statistics|numbers|figures|kpis?)\b/, 'stats'], [/\bquote\b/, 'quote'],
  [/\b(two[- ]column|columns)\b/, 'two-column'], [/\b(section|divider)\b/, 'section'], [/\b(image|picture|photo)\b/, 'image'],
  [/\b(conclusion|closing|summary|thank you)\b/, 'closing'], [/\b(title|cover)\b/, 'title'], [/\b(bullet|points|list)\b/, 'bullets'],
];
const layoutIn = (t: string): Layout | null => LAYOUT_WORDS.find(([r]) => r.test(t))?.[1] ?? null;

/** "slide 4", "the 4th slide", "fourth slide", "the last slide", "the introduction slide" → 0-based index, or null */
export function slideRef(text: string, d: Pick<Deck, 'slides'>): number | null {
  const t = text.toLowerCase(); const n = d.slides.length;
  const num = /\bslide\s*(?:number\s*)?#?(\d{1,2})\b/.exec(t) ?? /\b(\d{1,2})(?:st|nd|rd|th)\s+slide\b/.exec(t);
  if (num) { const k = Number(num[1]); return k >= 1 && k <= n ? k - 1 : null; }
  const w = /\bslide\s+(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/.exec(t);
  if (w) { const k = WORD_NUM[w[1]]; return k <= n ? k - 1 : null; }
  const o = /\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last)\s+slide\b/.exec(t);
  if (o) { const k = ORD[o[1]]; return k === -1 ? n - 1 : k <= n ? k - 1 : null; }
  // "the introduction slide" / "the slide about pricing": match a slide title word
  const named = /\bthe\s+([a-z][\w\s-]{2,40}?)\s+slide\b/.exec(t) ?? /\bslide\s+(?:about|on|called|titled)\s+["']?([\w\s-]{3,40})["']?/.exec(t);
  if (named) {
    const key = named[1].trim().replace(/^(intro)$/, 'introduction');
    const hit = d.slides.findIndex((s) => s.title.toLowerCase().includes(key) || (key.startsWith('intro') && /\bintro/.test(s.title.toLowerCase())));
    if (hit >= 0) return hit;
    if (/^(title|cover|opening)$/.test(key)) { const i = d.slides.findIndex((s) => s.layout === 'title'); return i >= 0 ? i : 0; }
    if (/^(conclusion|closing|final|ending)$/.test(key)) { const i = d.slides.map((s) => s.layout).lastIndexOf('closing'); return i >= 0 ? i : n - 1; }
  }
  return null;
}

/** Deterministic understanding of edit commands spoken or typed while a deck is open. */
export function parseDeckCommand(text: string, d: Pick<Deck, 'slides'>, current = 0): DeckCommand {
  const t = text.toLowerCase().replace(/^(nexus|hey nexus|ok nexus)[,:]?\s*/, '').trim();
  const ref = slideRef(t, d);
  const target = ref ?? (/\b(this|current) slide\b/.test(t) ? current : null);
  if (/\b(export|download|save)\b/.test(t) && /\b(pdf)\b/.test(t)) return { kind: 'export', format: 'pdf' };
  if (/\b(export|download|save)\b/.test(t) && /\b(pptx|powerpoint|power point|slides|deck|presentation)\b/.test(t)) return { kind: 'export', format: 'pptx' };
  const hex = /#?\b([0-9a-f]{6})\b/i.exec(t);
  if (/\b(theme|colou?rs?|palette|look|presentation|deck|slides)\b/.test(t) && /\b(change|switch|make|use|set|turn|apply)\b/.test(t) && !/\b(about|on the topic of)\b/.test(t)) {
    if (hex && /\baccent\b/.test(t)) return { kind: 'accent', accent: hex[1].toUpperCase() };
    const hit = COLOUR_THEME.find(([r]) => r.test(t)); if (hit) return { kind: 'theme', theme: hit[1] };
  }
  if (/\b(remove|delete|drop|get rid of)\b/.test(t) && target !== null) return { kind: 'remove', index: target };
  const mv = /\bmove\b.*?\bto\s+(?:position\s+|slide\s+)?(\d{1,2})\b/.exec(t);
  if (mv && target !== null) { const to = Math.min(d.slides.length, Math.max(1, Number(mv[1]))) - 1; return { kind: 'move', from: target, to }; }
  if (/\b(add|insert|create|include)\b/.test(t)) {
    const layout = layoutIn(t) ?? 'bullets';
    const about = (/\b(?:about|on|for|showing|comparing)\s+(.{3,160})$/.exec(t)?.[1] ?? '').trim();
    const after = target !== null ? target : /\b(at the end|at the end of the deck)\b/.test(t) ? d.slides.length - 1 : current;
    return { kind: 'add', after, layout, about };
  }
  if (target !== null && /\b(turn|convert|change)\b.*\b(into|to)\b/.test(t)) { const l = layoutIn(t.split(/\b(?:into|to)\b/).slice(1).join(' ')); if (l) return { kind: 'layout', index: target, layout: l }; }
  if (target !== null && /\b(make|rewrite|regenerate|redo|improve|shorten|simplify|expand|change|update|fix|polish)\b/.test(t)) return { kind: 'regenerate', index: target, instruction: text.trim().slice(0, 300) };
  return { kind: 'unknown', text };
}

/** "NEXUS, create a 15-slide presentation about AI" in the conversation → a presentation request (for the hand-off). */
export function isPresentationRequest(text: string): boolean {
  const t = asEnglishAsk(text).toLowerCase();
  return /\b(create|make|build|generate|prepare|design|write|draft)\b/.test(t) && /\b(presentation|slide ?deck|slides|power ?point|ppts?|pptx|pitch deck|deck)\b/.test(t) && !/\bhow (do|can|to)\b/.test(t);
}
/** the slide count asked for in a request ("a 15-slide presentation", "with 8 slides"), if any */
export function requestedSlideCount(text: string): number | null {
  const m = /\b(\d{1,2})[- ]?(?:slides?|page)\b/i.exec(text) ?? /\bwith\s+(\d{1,2})\s+slides?\b/i.exec(text);
  if (!m) return null; const n = Number(m[1]); return n >= 3 && n <= 30 ? n : null;
}
