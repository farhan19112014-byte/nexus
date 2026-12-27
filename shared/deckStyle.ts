/**
 * The modes of a presentation: 3D, Pop, Gradient, Neon and Classic. The words and boxes come from the ordinary layouts
 * (shared/deckLayout.ts); a mode decides what they are made of and what stands around them.
 */
import type { Deck, LookTheme, Slide } from './deck';
import type { Prim } from './deckLayout';
import { artFor, artPlan, type ArtName } from './art3d';
import { contrast, luminance, mix, visibleOn, type Look, type StyleId } from './look';

export const STYLES: { id: StyleId; name: string; about: string }[] = [
  { id: '3d', name: '3D', about: 'Bright, with 3D objects' }, { id: 'pop', name: 'Pop', about: 'Loud colours, thick outlines' }, { id: 'gradient', name: 'Gradient', about: 'Colours that flow into each other' },
  { id: 'neon', name: 'Neon', about: 'Glowing lines in the dark' }, { id: 'classic', name: 'Classic', about: 'Plain and formal' },
];
const p = (name: string, cover: string, page: string, accent: string, accent2: string) => ({ name, look: { cover, page, accent, accent2 } as Look });
const BRIGHT = [
  p('Sunshine', 'FFC21A', 'FFF7DC', 'FF5230', '3557FF'), p('Bubblegum', 'FF5C9F', 'FFEFF6', '6A35FF', 'FFC83D'), p('Sky', '2F9BFF', 'EAF5FF', 'FF6B1A', 'FFD23F'), p('Mint', '19C79A', 'E6FAF3', 'FF4F78', 'FFC93C'),
  p('Grape', '7B3FF2', 'F3EDFF', 'FF4F9A', 'FFC93C'), p('Tangerine', 'FF7A2F', 'FFF1E7', '2A6BFF', 'FFD84D'), p('Lime', 'B4E033', 'F6FCE3', '7A3FF2', 'FF6A3D'), p('Cherry', 'F2344E', 'FFEEF0', '2456E6', 'FFC93C'),
];
const FLOW = [
  p('Sunset', 'F0347F', 'FFFFFF', 'D81F6E', 'FF9A3C'), p('Aurora', '5B3DF5', 'FFFFFF', '5B3DF5', '16C8C0'), p('Candy', '8E3DF5', 'FFFFFF', '8E3DF5', 'FF5FA2'), p('Lagoon', '1E6BFF', 'FFFFFF', '1E6BFF', '22D3C5'),
  p('Lava', 'E8283C', 'FFFFFF', 'E8283C', 'FFA62B'), p('Meadow', '0E9F6E', 'FFFFFF', '0E8F63', 'B6D93A'), p('Berry', '6A2BE8', 'FFFFFF', '6A2BE8', 'F5317F'),
];
const GLOW = [
  p('Cyber', '0B0A24', '0D0C2B', '18E7FF', 'FF2BD6'), p('Arcade', '160A2B', '180B30', 'FF3DF0', 'FFE53D'), p('Acid', '08130F', '0A1813', 'B6FF2E', '18E7FF'), p('Ember', '1A0A12', '1E0B15', 'FF7A1A', 'FF2B6D'), p('Ice', '071426', '08182E', '4FB8FF', '9DFFF0'),
];
export const STYLE_LOOKS: Record<StyleId, { name: string; look: Look }[]> = { '3d': BRIGHT, pop: BRIGHT, gradient: FLOW, neon: GLOW, classic: [] };
const HUES: [RegExp, [number, number, number]][] = [   // the look for a subject: [3D and pop, gradient, neon]
  [/\b(volcan\w*|lava|fire|heart|blood|cricket|emergency|safety|love|war)\b/i, [7, 4, 3]], [/\b(space|universe|planets?|stars?|galax\w*|moon|quantum|ai|artificial intelligence|robot\w*|magic|night)\b/i, [4, 1, 0]],
  [/\b(solar|sun|energy|electric\w*|summer|bees?|honey|food|cooking|recipes?|happy)\b/i, [0, 0, 1]], [/\b(environment|nature|forests?|plants?|trees?|farm\w*|agricultur\w*|recycl\w*|ecology|animals?|health\w*|medical)\b/i, [3, 5, 2]],
  [/\b(water|rivers?|ocean|rain|sky|weather|climate|business|company|technology|computers?|internet|travel)\b/i, [2, 3, 4]], [/\b(art|music|dance|fashion|creative|design|birthday|party|love|friends?)\b/i, [1, 2, 1]], [/\b(history|culture|ancient|sports?|football|games?|marketing)\b/i, [5, 0, 1]],
];
const slot = (s: StyleId) => (s === 'gradient' ? 1 : s === 'neon' ? 2 : 0);
/** the colours a mode starts with for this subject */
export function styleLook(style: StyleId, about: string): Look {
  const list = STYLE_LOOKS[style]; if (!list.length) return { style };
  const hit = HUES.find(([r]) => r.test(about))?.[1][slot(style)]; let h = 7; for (const c of about.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { ...list[(hit ?? h) % list.length].look, style };
}
/** the mode for a new presentation when none was asked for */
export function styleForTopic(text: string): StyleId {
  if (/\b(formal|professional|corporate|official|plain|simple|minimal(?:ist)?|serious|thesis|legal|funeral|memorial|condolences?)\b/i.test(text)) return 'classic';
  if (/\b(gaming|video ?games?|esports|cyber\w*|hack\w*|dj|disco|nightlife|futuristic|retro)\b/i.test(text)) return 'neon';
  if (/\b(kids?|children|cartoons?|comics?|party|birthday|festivals?|carnival|fashion|pop)\b/i.test(text)) return 'pop';
  return '3d';
}
export const nextStyle = (s: StyleId | undefined): StyleId => { const ids = STYLES.map((x) => x.id); return ids[(ids.indexOf(s ?? 'classic') + 1) % ids.length]; };
const ready = (l: Look) => (['3d', 'gradient', 'neon'] as const).some((s) => STYLE_LOOKS[s].some((x) => x.look.cover === l.cover && x.look.page === l.page));

/* ------------------------------------------------------------------ the page of each slide */
const W = 13.333, H = 7.5, M = 0.6;
const COVERS = new Set<Slide['layout']>(['title', 'section', 'closing']);
/** the page colour a slide has in this mode, and what its boxes are made of */
export function stylePage(style: StyleId, look: Look, s: Slide, n: number): { page: string; card: string } {
  const own = s.look?.page; let page = own ?? look.page ?? 'FFFFFF';
  if (style === 'pop' && !own && ready(look)) page = [look.accent2!, look.cover!, mix(look.accent!, 'FFFFFF', 0.45)][n % 3];
  if (style === 'gradient' && !own) page = s.look?.cover ?? look.cover ?? page;
  const dark = luminance(own ?? look.page ?? 'FFFFFF') < 0.2;
  return { page, card: style === 'neon' || dark ? mix(luminance(page) < 0.2 ? page : '101018', 'FFFFFF', style === 'neon' ? 0.05 : 0.1) : 'FFFFFF' };
}

/* ------------------------------------------------------------------ building blocks */
type Rect = Extract<Prim, { k: 'rect' }>;
const INK = '15131F';
const poly = (pts: [number, number][], fill: string, x: Partial<Extract<Prim, { k: 'path' }>> = {}): Prim => ({ k: 'path', d: `M ${pts.map(([a, b]) => `${a.toFixed(3)} ${b.toFixed(3)}`).join(' L ')} Z`, fill, ...x });
const starPts = (cx: number, cy: number, r: number, r2: number, n: number, a0 = 0): [number, number][] => Array.from({ length: n * 2 }, (_, i) => { const a = a0 + (i * Math.PI) / n, q = i % 2 ? r2 : r; return [cx + q * Math.cos(a), cy + q * Math.sin(a)]; });
const lines = (pts: [number, number][], color: string, w: number): Prim[] => pts.slice(1).map((q, i) => ({ k: 'line', x1: pts[i][0], y1: pts[i][1], x2: q[0], y2: q[1], color, w }));
const back = (list: Prim[]): Prim[] => list.map((q) => ({ ...q, bk: true }));
const orb = (x: number, y: number, d: number, c: string, sh = true): Prim => ({ k: 'ellipse', x, y, w: d, h: d, fill: c, g: { a: mix(c, 'FFFFFF', 0.62), b: mix(c, '000000', 0.2), ball: true }, ...(sh ? { sh: { o: 0.28, blur: d * 0.35, dy: d * 0.18, c: mix(c, '000000', 0.6) } } : {}) });
/** two colours that are easy to tell apart, by brightness or by hue (gold on blue) */
const differ = (c: string, bg: string) => { const q = (h: string) => [0, 2, 4].map((o) => parseInt(h.slice(o, o + 2), 16)); const x = q(c), y = q(bg); return contrast(c, bg) >= 1.3 || Math.abs(luminance(c) - luminance(bg)) > 0.2 || Math.hypot(...x.map((v, i) => v - y[i])) > 130; };
/** a colour for an object that can be seen in front of `bg` */
const apart = (c: string, bg: string) => (differ(c, bg) ? c : luminance(bg) > 0.45 ? mix(c, '000000', 0.35) : mix(c, 'FFFFFF', 0.55));
/** things everybody knows by their colour: [main parts, second parts], and another pair for a page of that very colour */
const NATURAL: Partial<Record<ArtName, [string | null, string | null][]>> = {
  sun: [['FF7A1A', 'FFD23F'], ['FF5230', 'FF8A1F']], volcano: [['FF4B2B', 'FFC23F'], ['B3122E', 'FFD84D']], plant: [['2FBF71', null], ['0B7A4B', null], ['C9F27B', null]], drop: [['2F9BFF', '7CC8FF'], ['1557D6', 'BFE4FF'], ['C8EBFF', 'FFFFFF']],
  heart: [['F2344E', null], ['FFFFFF', null], ['B3122E', null]], moon: [[null, 'FFD23F'], [null, 'FFFFFF']], trophy: [[null, 'FFC531'], [null, 'E88A00'], [null, 'FFFFFF']], coins: [[null, 'FFC531'], [null, 'E88A00'], [null, 'FFFFFF']], bulb: [[null, 'FFD23F'], [null, 'FFFFFF']], bolt: [[null, 'FFD23F'], [null, 'FF6A1F']], globe: [['2F9BFF', null], ['1557D6', null], ['19B38A', null]],
};
const seen = (c: string | null, bg: string) => !c || differ(c, bg);
const art = (name: ArtName, x: number, y: number, size: number, th: LookTheme, bg: string, natural = false): Prim => {
  const own = natural ? NATURAL[name]?.find((p2) => p2.every((c) => seen(c, bg))) : undefined;
  const a = own?.[0] ?? apart(th.accent, bg); let b = own?.[1] ?? apart(th.accent2, bg); if (contrast(a, b) < 1.15) b = mix(b, 'FFFFFF', 0.5);
  return { k: 'art', name, x, y, w: size, h: size, a, b, c: luminance(bg) > 0.86 ? 'E9EDF7' : 'F7F9FF' };
};

export interface Dress { slide: Slide; deck: Pick<Deck, 'title' | 'look'> & { slides?: Deck['slides'] }; n: number; total: number; prims: Prim[]; /** the slide's own theme */ th: LookTheme; bg: string }
/** the ready-made layout → the same slide in this mode */
export function dress(style: Exclude<StyleId, 'classic'>, d: Dress): Prim[] {
  const { slide: s, n, th } = d; const cover = COVERS.has(s.layout); const deco = th.shapes;
  const name = artPlan({ title: d.deck.title, slides: d.deck.slides })[n - 1] ?? artFor(`${s.title} ${d.deck.title}`) ?? 'shapes';
  const behind = scenery(style, d, cover, deco, name); let prims = d.prims;
  // slides whose words lie on the bare page get a board to stand on
  const body = prims.filter((q) => !('role' in q && q.role)); const boarded = ['timeline', 'chart', 'table', 'quote'].includes(s.layout) || (s.layout === 'bullets' && !prims.some((q) => q.k === 'rect')) || (s.layout === 'image' && !!s.image);
  if (!cover && boarded && body.length) {
    const x0 = M - 0.25, w0 = W - 2 * x0; const box: Rect = s.layout === 'bullets' && s.image ? { k: 'rect', x: x0, y: 1.68, w: 7.05, h: 5.2, r: 0.2 } : s.layout === 'image' ? { k: 'rect', x: 9.12, y: 1.68, w: W - 9.12 - x0, h: 5.2, r: 0.2 } : s.layout === 'quote' ? { k: 'rect', x: 0.95, y: 1.72, w: W - 1.9, h: 4.6, r: 0.3 } : { k: 'rect', x: x0, y: 1.68, w: w0, h: 5.1, r: 0.22 };
    // no taller than what stands on it
    if (s.layout === 'timeline' && s.items.length <= 4) { box.y = 2.75; box.h = 3.5; } const tb = body.find((q) => q.k === 'table'); if (tb?.k === 'table') box.h = Math.min(5.1, tb.rowH * tb.rows.length + 0.46 + (s.layout === 'table' && s.source ? 5 : 0));
    if (s.layout !== 'image' || s.caption) prims = [{ ...box, fill: boardOf(d) }, ...prims];
  }
  return [...back(behind), ...prims.flatMap((q) => material(style, q, d, cover))];
}
const boardOf = (d: Dress) => stylePage(d.deck.look!.style!, d.deck.look!, d.slide, d.n).card;

/* ------------------------------------------------------------------ what stands behind and around */
function scenery(style: Exclude<StyleId, 'classic'>, d: Dress, cover: boolean, deco: boolean, name: ArtName): Prim[] {
  const { slide: s, th, bg, n } = d; const out: Prim[] = []; const full = (g: NonNullable<Rect['g']>): Prim => ({ k: 'rect', x: 0, y: 0, w: W, h: H, fill: bg, g }); const photo = !!s.image && s.layout !== 'section'; const natural = ready(d.deck.look ?? {}) && !s.look;   // colours the user chose win
  if (style === '3d') {
    out.push(full(cover ? { a: mix(bg, 'FFFFFF', luminance(bg) < 0.03 ? 0.08 : 0.24), b: mix(bg, '000000', 0.1), ang: 45 } : { a: mix(bg, 'FFFFFF', 0.5), b: mix(bg, th.dark, 0.13), ang: 60 }));
    if (!deco) return out;
    if (cover) {
      const soft = mix(bg, 'FFFFFF', 0.2);
      out.push({ k: 'ellipse', x: 7.0, y: -0.9, w: 8.2, h: 8.2, fill: soft, o: 0.5 }); 
      if (!photo) { out.push({ k: 'ellipse', x: 8.1, y: 6.25, w: 3.9, h: 0.55, fill: mix(bg, '000000', 0.45), o: 0.16 }, { k: 'ellipse', x: 8.7, y: 6.35, w: 2.7, h: 0.35, fill: mix(bg, '000000', 0.45), o: 0.16 }, art(name, 7.35, 0.75, 5.5, th, bg, natural)); }
      out.push(orb(6.55, -0.35, 1.0, apart(th.accent2, bg)), orb(12.7, 5.0, 1.3, apart(th.accent, bg)));
      if (s.layout !== 'section') out.push(orb(-0.45, 6.75, 1.25, mix(bg, 'FFFFFF', 0.35)));
    } else {
      out.push({ k: 'ellipse', x: 10.7, y: -2.1, w: 4.4, h: 4.4, fill: th.dark, o: 0.13 }, art(name, 11.3, 0.02, 1.62, th, bg, natural));
    }
  } else if (style === 'pop') {
    if (!deco) return out; const c1 = th.accent, c2 = contrast(th.accent2, bg) < 1.3 ? 'FFFFFF' : th.accent2, k = 4, L = { line: INK, lineW: k };
    if (cover) {
      if (!photo) out.push(poly(starPts(10.2, 3.75, 3.65, 2.95, 16, n * 0.1), c2, L), { k: 'ellipse', x: 8.35, y: 1.9, w: 3.7, h: 3.7, fill: c1, ...L }, art(name, 8.3, 1.85, 3.8, { ...th, accent: apart('FFFFFF', c1), accent2: c2 }, c1, natural));
      out.push(...lines(Array.from({ length: 8 }, (_, i) => [0.6 + i * 0.32, 6.62 + (i % 2) * 0.26] as [number, number]), INK, 5), { k: 'rect', x: 12.35, y: 0.45, w: 0.62, h: 0.62, fill: c1, ...L }, poly([[7.1, 0.5], [7.75, 0.75], [7.2, 1.2]], 'FFFFFF', L), { k: 'ellipse', x: 12.35, y: 5.75, w: 0.75, h: 0.75, fill: 'FFFFFF', ...L });
    } else {
      for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) out.push({ k: 'ellipse', x: 10.0 + i * 0.26, y: 0.4 + j * 0.26, w: 0.09, h: 0.09, fill: INK });
      out.push(poly(starPts(12.35, 0.85, 0.72, 0.42, n % 2 ? 5 : 12, -Math.PI / 2), c2 === bg ? c1 : c2, { line: INK, lineW: 3 }));
    }
  } else if (style === 'gradient') {
    const end = d.slide.look?.cover ? mix(bg, '000000', 0.25) : mix(d.deck.look?.accent2 ?? th.accent2, '000000', 0.06); out.push(full({ a: bg, b: end, ang: cover ? 35 : 25 }));
    if (!deco) return out;
    out.push({ k: 'ellipse', x: 8.6, y: -2.6, w: 7.2, h: 7.2, fill: 'FFFFFF', o: 0.13 }, { k: 'ellipse', x: 5.4, y: 4.2, w: 6.4, h: 6.4, fill: 'FFFFFF', o: 0.09 }, { k: 'ellipse', x: -2.2, y: -2.4, w: 5.4, h: 5.4, fill: 'FFFFFF', o: 0.08 });
    if (cover && !photo) for (let i = 0; i < 4; i++) { const r = 2.6 - i * 0.62; out.push({ k: 'ellipse', x: 10.1 - r, y: 3.7 - r, w: 2 * r, h: 2 * r, fill: 'FFFFFF', o: 0.12 + i * 0.05 }); }
    if (cover && !photo) out.push(art(name, 8.25, 1.85, 3.7, { ...th, accent: 'FFFFFF', accent2: luminance(bg) > 0.4 ? th.accent : 'FFD84D' }, bg, natural && name !== 'drop'));
  } else {
    out.push(full({ a: mix(bg, th.accent, 0.04), b: mix(bg, th.accent2, cover ? 0.24 : 0.12), ang: 90 })); if (!deco) return out;
    const lo = (c: string, k: number) => mix(bg, c, k); const glow = (x1: number, y1: number, x2: number, y2: number, c: string, w = 1.6): Prim[] => [[w * 5, 0.16], [w * 2.6, 0.38], [w, 1]].map(([v, k]) => ({ k: 'line', x1, y1, x2, y2, color: lo(c, k), w: v }));
    if (cover) {
      const hz = 5.55;
      if (!photo) { for (let i = 5; i > 0; i--) out.push({ k: 'ellipse', x: 10 - 2.05 - i * 0.16, y: 3.35 - 2.05 - i * 0.16, w: 4.1 + i * 0.32, h: 4.1 + i * 0.32, fill: th.accent2, o: 0.05 }); out.push({ k: 'ellipse', x: 7.95, y: 1.3, w: 4.1, h: 4.1, fill: th.accent2, g: { a: th.accent2, b: mix(th.accent, th.accent2, 0.25), ang: 90 } }, art(name, 8.1, 1.45, 3.8, { ...th, accent: mix(bg, th.accent, 0.55), accent2: th.accent }, bg)); }
      out.push({ k: 'rect', x: 0, y: hz, w: W, h: H - hz, fill: lo(th.accent2, 0.06) }); for (let i = -9; i <= 9; i++) out.push({ k: 'line', x1: W / 2 + i * 0.75, y1: hz, x2: W / 2 + i * 2.35, y2: H, color: lo(th.accent2, 0.42), w: 1 });
      for (const y of [0.12, 0.3, 0.58, 0.98, 1.5]) out.push({ k: 'line', x1: 0, y1: hz + y, x2: W, y2: hz + y, color: lo(th.accent2, 0.42), w: 1 }); out.push(...glow(0, hz, W, hz, th.accent2, 2));
    } else out.push(...glow(M, 1.55, 3.4, 1.55, th.accent, 2), ...glow(12.75, 0.35, 12.75, 1.25, th.accent2, 2), ...glow(11.85, 0.35, 12.75, 0.35, th.accent2, 2));
  }
  return out;
}

/* ------------------------------------------------------------------ what the boxes and marks are made of */
function material(style: Exclude<StyleId, 'classic'>, q: Prim, d: Dress, cover: boolean): Prim[] {
  const { th } = d; const big = q.k === 'rect' && !!q.fill && q.h > 0.9 && q.w > 1;
  if (style === '3d') {
    if (q.k === 'rect' && big) {   // a block with an edge, lying on the page
      const deep = luminance(q.fill!) > 0.8 ? mix(q.fill!, th.dark, 0.32) : mix(q.fill!, '000000', 0.3); const e: Rect = { ...q, y: q.y + 0.1, fill: deep, sh: { o: 0.2, blur: 0.32, dy: 0.16, c: mix(th.dark, '000000', 0.65) } };
      return [e, { ...q, g: { a: mix(q.fill!, 'FFFFFF', 0.16), b: luminance(q.fill!) > 0.8 ? mix(q.fill!, th.dark, 0.05) : mix(q.fill!, '000000', 0.08), ang: 90 } }];
    }
    if (q.k === 'ellipse' && q.fill && q.w <= 1) return [orb(q.x, q.y, q.w, q.fill)];
    if (q.k === 'line' && q.w >= 3) return [{ ...q, color: mix(q.color, th.accent, 0.35), w: 9 }, { ...q, y1: q.y1 - 0.02, y2: q.y2 - 0.02, color: mix(q.color, 'FFFFFF', 0.45), w: 3 }];
    if (q.k === 'chart') return [{ ...q, depth: true }];
    return [q];
  }
  if (style === 'pop') {
    if (q.k === 'rect' && q.fill && !q.r && q.h <= 0.31) return [{ ...q, x: q.x + 0.021, w: q.w - 0.042 }, { k: 'line', x1: q.x, y1: q.y + q.h, x2: q.x + q.w, y2: q.y + q.h, color: INK, w: 2 }];   // the lower half of a heading strip
    if (q.k === 'rect' && q.fill && q.h > 0.3 && !cover) { const k = big ? 0.12 : 0; return [...(k ? [{ ...q, x: q.x + k, y: q.y + k, fill: INK, line: INK, lineW: 3 } as Rect] : []), { ...q, line: INK, lineW: big ? 3 : 2 }]; }
    if (q.k === 'ellipse' && q.fill && q.w <= 1) return [{ ...q, line: INK, lineW: 2.5 }];
    if (q.k === 'line') return [{ ...q, color: INK, w: Math.max(q.w, 3) }];
    if (q.k === 'table') return [{ ...q, line: INK }];
    return [q];
  }
  if (style === 'gradient') {
    if (q.k === 'rect' && big) return [{ ...q, sh: { o: 0.2, blur: 0.4, dy: 0.12, c: mix(th.dark, '000000', 0.6) }, ...(luminance(q.fill!) < 0.8 ? { g: { a: q.fill!, b: mix(q.fill!, th.accent2, 0.45), ang: 45 } } : {}) }];
    if (q.k === 'ellipse' && q.fill && q.w <= 1) return [{ ...q, g: { a: q.fill, b: mix(q.fill, th.accent2, 0.6), ang: 45 } }];
    return [q];
  }
  if (q.k === 'rect' && big && q.fill) return [0.1, 0.055].map((k, i): Prim => ({ ...q, x: q.x - k, y: q.y - k, w: q.w + 2 * k, h: q.h + 2 * k, r: (q.r ?? 0) + k, fill: th.accent, o: 0.06 + i * 0.1 })).concat({ ...q, line: visibleOn(th.accent, q.fill, 2), lineW: 1.75 });
  if (q.k === 'line' && q.w >= 2) return [{ ...q, color: mix(d.bg, th.accent2, 0.35), w: q.w * 3, arrow: false }, { ...q, color: th.accent2 }];
  return [q];
}
