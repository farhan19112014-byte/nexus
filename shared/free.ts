/**
 * Creation Studio — free design. A slide or poster can leave the ready-made layouts and become a list of elements
 * placed anywhere: text, boxes, circles, lines, the picture, the chart or table. The AI arranges them from a
 * description, or the user drags them; preview, PDF, PowerPoint and SVG are all drawn from this list.
 *
 * Units fit any canvas: x, y, w, h are percent of its width / height; text size, corner radius and line width are
 * percent of its shorter side (a title is about 8, body text about 3.5).
 */
import { z } from 'zod';
import type { LookTheme } from './deck';
import type { Prim } from './deckLayout';
import { contrast, fontInfo, FONT_NAME, inkOn } from './look';

/** named colours follow the look, so recolouring a presentation still works on free slides */
export const TOKENS = ['page', 'cover', 'panel', 'head', 'text', 'muted', 'accent', 'accent2', 'onAccent', 'onCover'] as const;
const Colour = z.string().transform((s) => s.replace(/^#/, '')).refine((s) => (TOKENS as readonly string[]).includes(s) || /^[0-9A-Fa-f]{6}$/.test(s), 'a colour is a 6-digit hex code or a named colour').transform((s) => (/^[0-9A-Fa-f]{6}$/.test(s) ? s.toUpperCase() : s));
const At = z.number().min(-60).max(160), Len = z.number().min(0).max(220), Thin = z.number().min(0).max(10);
const at = { x: At, y: At, w: Len, h: Len };
export const FreeElSchema = z.discriminatedUnion('t', [
  z.object({ t: z.literal('text'), ...at, text: z.string().max(1200), size: z.number().min(0.8).max(60).default(3.5), color: Colour.default('text'), font: z.string().regex(FONT_NAME).default('body'), bold: z.boolean().default(false), italic: z.boolean().default(false), align: z.enum(['left', 'center', 'right']).default('left'), valign: z.enum(['top', 'middle', 'bottom']).default('top'), list: z.enum(['none', 'dot', 'num', 'check']).default('none') }).strip(),
  z.object({ t: z.literal('rect'), ...at, fill: Colour.optional(), line: Colour.optional(), lineW: Thin.default(0.3), r: z.number().min(0).max(50).default(0), o: z.number().min(0).max(1).default(1) }).strip(),
  z.object({ t: z.literal('ellipse'), ...at, fill: Colour.optional(), line: Colour.optional(), lineW: Thin.default(0.3), o: z.number().min(0).max(1).default(1) }).strip(),
  /** from (x, y) to (x + w, y + h); w and h may be negative */
  z.object({ t: z.literal('line'), x: At, y: At, w: z.number().min(-200).max(200), h: z.number().min(-200).max(200), color: Colour.default('accent'), lineW: Thin.default(0.4), arrow: z.boolean().default(false), dash: z.boolean().default(false) }).strip(),
  z.object({ t: z.literal('image'), ...at, r: z.number().min(0).max(50).default(0) }).strip(),
  /** the slide's own chart or table */
  z.object({ t: z.literal('data'), ...at }).strip(),
]);
export type FreeEl = z.infer<typeof FreeElSchema>;
export const FreeSchema = z.object({ bg: Colour.default('page'), /** the scenery of the presentation's mode stays behind it */ deco: z.boolean().optional(), els: z.array(FreeElSchema).min(1).max(60) }).strip();
export type Free = z.infer<typeof FreeSchema>;

export function colourOf(c: string, th: LookTheme): string {
  switch (c) { case 'page': return th.bg; case 'cover': return th.dark; case 'panel': return th.surface; case 'head': return th.head; case 'text': return th.text; case 'muted': return th.muted; case 'accent': return th.accent; case 'accent2': return th.accent2; case 'onAccent': return th.onAccent; case 'onCover': return th.darkText; default: return c; }
}
export const freeTexts = (f: Free) => f.els.flatMap((e) => (e.t === 'text' ? [e.text] : []));
export const freeFonts = (f: Free) => [...new Set(f.els.flatMap((e) => (e.t === 'text' && e.font !== 'head' && e.font !== 'body' ? [e.font] : [])))];
const fill = (t: string, n: number, total: number) => t.replace(/\{nn\}/g, String(n).padStart(2, '0')).replace(/\{n\}/g, String(n)).replace(/\{total\}/g, String(total));

/** elements → what the slide renderers draw. `data` is the chart or table of the slide's ready-made layout. */
export function freeToPrims(f: Free, th: LookTheme, o: { W: number; H: number; n: number; total: number; image?: string; data?: Prim }): Prim[] {
  const S = Math.min(o.W, o.H), px = (v: number) => (v / 100) * o.W, py = (v: number) => (v / 100) * o.H, ps = (v: number) => (v / 100) * S; const c = (v?: string) => (v ? colourOf(v, th) : undefined);
  return f.els.flatMap((e, i): Prim[] => {
    const b = { x: px(e.x), y: py(e.y), w: px(e.w), h: py(e.h) };
    switch (e.t) {
      case 'rect': return [{ k: 'rect', ...b, fill: c(e.fill), line: c(e.line), lineW: ps(e.lineW) * 72, r: ps(e.r), ...(e.o < 1 ? { o: e.o } : {}) }];
      case 'ellipse': return [{ k: 'ellipse', ...b, fill: c(e.fill), line: c(e.line), lineW: ps(e.lineW) * 72, ...(e.o < 1 ? { o: e.o } : {}) }];
      case 'line': return [{ k: 'line', x1: b.x, y1: b.y, x2: b.x + b.w, y2: b.y + b.h, color: c(e.color)!, w: ps(e.lineW) * 72, arrow: e.arrow, dash: e.dash }];
      case 'image': return o.image ? [{ k: 'image', ...b, data: o.image, r: ps(e.r) }] : [];
      case 'data': {
        const d = o.data; if (!d) return [];
        if (d.k === 'chart') return [{ ...d, ...b }];
        if (d.k === 'table') { const k = b.w / d.w; return [{ ...d, x: b.x, y: b.y, w: b.w, colW: d.colW.map((v) => v * k), rowH: b.h / d.rows.length }]; }
        return [];
      }
      case 'text': {
        const text = fill(e.text, o.n, o.total); const items = e.list === 'none' ? undefined : text.split('\n').filter((x) => x.trim());
        return [{ k: 'text', ...b, text: items ? '' : text, ...(items ? { items, bullet: e.list as 'dot' | 'num' | 'check', gap: ps(e.size) * 72 * 0.35 } : {}), size: ps(e.size) * 72, color: c(e.color)!, bulletColor: contrast(th.accentInk, under(f, i, th)) >= 2 ? th.accentInk : c(e.color)!, font: e.font === 'head' ? 'head' : 'body', ...(e.font !== 'head' && e.font !== 'body' ? { face: e.font } : {}), bold: e.bold, italic: e.italic, align: e.align, valign: e.valign, free: true }];
      }
    }
  });
}
/** a ready-made slide → the same slide as free elements (where hand editing and the AI start from) */
export function primsToFree(bg: string, prims: Prim[], th: LookTheme, W: number, H: number, n: number, total: number): Free {
  const S = Math.min(W, H); const r2 = (v: number) => Math.round(v * 100) / 100; const X = (v: number) => r2((v / W) * 100), Y = (v: number) => r2((v / H) * 100), Z = (v: number) => r2((v / S) * 100);
  const tok = (h: string, first: string[] = []) => [...first, ...TOKENS].find((t) => colourOf(t, th) === h) ?? h;
  const els: FreeEl[] = [];
  for (const q of prims) {
    if (q.k === 'rect' || q.k === 'ellipse') els.push({ t: q.k, x: X(q.x), y: Y(q.y), w: X(q.w), h: Y(q.h), ...(q.fill ? { fill: tok(q.fill, ['accent', 'cover', 'panel']) } : {}), ...(q.line ? { line: tok(q.line, ['accent']) } : {}), lineW: Z((q.lineW ?? 1) / 72), ...(q.k === 'rect' ? { r: Z(q.r ?? 0) } : {}), o: 1 } as FreeEl);
    else if (q.k === 'line') els.push({ t: 'line', x: X(q.x1), y: Y(q.y1), w: X(q.x2 - q.x1), h: Y(q.y2 - q.y1), color: tok(q.color, ['accent']), lineW: Z(q.w / 72), arrow: !!q.arrow, dash: !!q.dash });
    else if (q.k === 'image') els.push({ t: 'image', x: X(q.x), y: Y(q.y), w: X(q.w), h: Y(q.h), r: Z(q.r ?? 0) });
    else if (q.k === 'chart') els.push({ t: 'data', x: X(q.x), y: Y(q.y), w: X(q.w), h: Y(q.h) });
    else if (q.k === 'table') els.push({ t: 'data', x: X(q.x), y: Y(q.y), w: X(q.w), h: Y(q.rowH * q.rows.length) });
    else if (q.k === 'text') {
      const raw = q.items ? q.items.join('\n') : q.text; if (!raw.trim()) continue;
      const text = raw === `${n} / ${total}` ? '{n} / {total}' : raw === String(n).padStart(2, '0') ? '{nn}' : raw;
      els.push({ t: 'text', x: X(q.x), y: Y(q.y), w: X(q.w), h: Y(q.h), text, size: Z(q.size / 72), color: tok(q.color, ['text', 'head', 'onCover']), font: q.font, bold: !!q.bold, italic: !!q.italic, align: q.align ?? 'left', valign: q.valign ?? 'top', list: q.items ? q.bullet ?? 'dot' : 'none' });
    }
  }
  return { bg: tok(bg, ['page', 'cover']), els: els.length ? els : [{ t: 'text', x: 5, y: 10, w: 90, h: 20, text: 'Text', size: 6, color: 'text', font: 'head', bold: true, italic: false, align: 'left', valign: 'top', list: 'none' }] };
}

/* ------------------------------------------------------------------ making a design safe to show */
/** what lies directly under a point: the last filled shape there, else the background */
export function under(f: Free, i: number, th: LookTheme): string {
  const e = f.els[i]; if (e.t !== 'text') return colourOf(f.bg, th);
  const cx = e.x + (e.align === 'center' ? e.w / 2 : e.align === 'right' ? e.w - Math.min(6, e.w / 2) : Math.min(6, e.w / 2)), cy = e.y + (e.valign === 'middle' ? e.h / 2 : e.valign === 'bottom' ? e.h - Math.min(3, e.h / 2) : Math.min(3, e.h / 2));
  for (let k = i - 1; k >= 0; k--) { const b = f.els[k]; if ((b.t === 'rect' || b.t === 'ellipse') && b.fill && b.o > 0.55 && cx >= b.x && cx <= b.x + b.w && cy >= b.y && cy <= b.y + b.h) return colourOf(b.fill, th); }
  return colourOf(f.bg, th);
}
/** text the AI placed off the canvas comes back onto it, and text that cannot be read gets a readable colour */
export function repair(f: Free, th: LookTheme, ratio = 1): Free {
  const els = f.els.map((e): FreeEl => {
    // equal percentages are an oval on a wide canvas: a circle was meant (the smaller side decides, the centre stays)
    if (e.t === 'ellipse' && ratio !== 1 && Math.abs(e.w - e.h) <= 0.15 * Math.max(e.w, e.h)) { const w = ratio > 1 ? e.h / ratio : e.w, h = ratio > 1 ? e.h : e.w * ratio; return { ...e, x: e.x + (e.w - w) / 2, y: e.y + (e.h - h) / 2, w, h }; }
    if (e.t !== 'text' && e.t !== 'data') return e; const w = Math.min(e.w, 98), h = Math.min(e.h, 98); return { ...e, w, h, x: Math.max(1, Math.min(99 - w, e.x)), y: Math.max(1, Math.min(99 - h, e.y)) }; });
  const g = { ...f, els };
  return { ...g, els: els.map((e, i) => { if (e.t !== 'text') return e; const b = under(g, i, th); return contrast(colourOf(e.color, th), b) < 2.6 ? { ...e, color: inkOn(b) } : e; }) };
}
/**
 * A big text whose box is too low for it would be drawn smaller than asked ("make the title bigger" with the old box).
 * It gets the height it needs; what stands below moves down when there is room, else it takes the space that is free.
 */
export function makeRoom(f: Free, th: LookTheme, ratio: number): Free {
  const els = f.els.map((e) => ({ ...e })); const W = ratio, H = 1, S = Math.min(W, H); const bottom = (e: FreeEl) => (e.t === 'line' ? Math.max(e.y, e.y + e.h) : e.y + e.h);
  for (const [i, e] of els.entries()) {
    if (e.t !== 'text' || e.size < 5 || e.valign !== 'top' || !e.text.trim()) continue;
    const info = fontInfo(e.font === 'head' ? th.headFont : e.font === 'body' ? th.bodyFont : e.font); const size = (e.size / 100) * S; const per = Math.max(3, Math.floor(((e.w / 100) * W) / (size * (e.bold ? 0.58 : 0.52) * info.wide)));
    let n = 0; for (const p of e.text.split('\n')) { let len = 0; n++; for (const w of p.split(/\s+/).filter(Boolean)) { if (len && len + w.length > per) { n++; len = 0; } len += w.length + 1; } }
    const old = e.y + e.h; let need = e.y + ((n * size * 1.18) / H) * 100 + 0.5; if (need <= old + 0.3) continue;
    // inside a panel it stays inside it
    for (const b of els.slice(0, i)) if (b.t === 'rect' && b.h < 95 && b.x <= e.x + 1 && b.x + b.w >= e.x + e.w - 1 && b.y <= e.y + 0.5 && bottom(b) >= old - 0.5) need = Math.min(need, bottom(b) - 0.5);
    const below = els.filter((o) => o !== e && o.y >= old - 1.5 && bottom(o) <= 99.5 && !(o.t === 'rect' && o.w > 95 && o.h > 30)).sort((a, b) => a.y - b.y);
    const moves = new Map<FreeEl, number>(); let edge = need;
    for (let k = 0; k < below.length;) {
      const group = [below[k]]; let end = bottom(below[k]); let q = k + 1; while (q < below.length && below[q].y < end - 0.2) { group.push(below[q]); end = Math.max(end, bottom(below[q])); q++; }   // a button and its label move together
      const d = edge + 0.5 - below[k].y; if (d <= 0) break; group.forEach((o) => moves.set(o, d)); edge = end + d; k = q;
    }
    if (edge <= 98.5) { moves.forEach((d, o) => { o.y += d; }); e.h = need - e.y; }
    else { const free = Math.min(98, need, below.length ? below[0].y - 0.3 : 98); if (free > old) e.h = free - e.y; }
  }
  return { ...f, els };
}
/** pairs of texts lying on top of each other (the AI is asked to try again) */
export function clashes(f: Free): string | null {
  const t = f.els.filter((e): e is Extract<FreeEl, { t: 'text' }> => (e.t === 'text' && !!e.text.trim()));
  for (let i = 0; i < t.length; i++) for (let k = i + 1; k < t.length; k++) {
    const a = t[i], b = t[k]; const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (w > 0 && h > 0 && w * h > 0.3 * Math.min(a.w * a.h, b.w * b.h)) return `the texts "${a.text.slice(0, 30)}" and "${b.text.slice(0, 30)}" overlap — give each its own space`;
  }
  return null;
}

/* ------------------------------------------------------------------ posters: elements → SVG */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function freeToSvg(f: Free, th: LookTheme, W: number, H: number, image?: string): string {
  const S = Math.min(W, H); const n = (v: number) => Math.round(v * 10) / 10; const c = (v: string) => `#${colourOf(v, th)}`;
  const out = [`<rect width="${W}" height="${H}" fill="${c(f.bg)}"/>`];
  f.els.forEach((e, i) => {
    const x = (e.x / 100) * W, y = (e.y / 100) * H, w = (e.w / 100) * W, h = (e.h / 100) * H;
    if (e.t === 'rect' || e.t === 'ellipse') { const paint = `fill="${e.fill ? c(e.fill) : 'none'}"${e.line ? ` stroke="${c(e.line)}" stroke-width="${n((e.lineW / 100) * S)}"` : ''}${e.o < 1 ? ` opacity="${e.o}"` : ''}`; out.push(e.t === 'rect' ? `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n((e.r / 100) * S)}" ${paint}/>` : `<ellipse cx="${n(x + w / 2)}" cy="${n(y + h / 2)}" rx="${n(w / 2)}" ry="${n(h / 2)}" ${paint}/>`); }
    else if (e.t === 'line') {
      const lw = Math.max(1, (e.lineW / 100) * S), a = Math.atan2(h, w), s = lw * 4 + 6;
      out.push(`<line x1="${n(x)}" y1="${n(y)}" x2="${n(x + w)}" y2="${n(y + h)}" stroke="${c(e.color)}" stroke-width="${n(lw)}" stroke-linecap="round"${e.dash ? ` stroke-dasharray="${n(lw * 3)} ${n(lw * 2.5)}"` : ''}/>`);
      if (e.arrow) out.push(`<path d="M${n(x + w)} ${n(y + h)} L${n(x + w - s * Math.cos(a - 0.45))} ${n(y + h - s * Math.sin(a - 0.45))} L${n(x + w - s * Math.cos(a + 0.45))} ${n(y + h - s * Math.sin(a + 0.45))} Z" fill="${c(e.color)}"/>`);
    } else if (e.t === 'image' && image) out.push(`<defs><clipPath id="fr${i}"><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n((e.r / 100) * S)}"/></clipPath></defs><image href="${image}" x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#fr${i})"/>`);
    else if (e.t === 'text' && e.text.trim()) {
      const name = e.font === 'head' ? th.headFont : e.font === 'body' ? th.bodyFont : e.font; const info = fontInfo(name); const k = (e.bold ? 0.58 : 0.52) * info.wide;
      const wrap = (size: number) => e.text.split('\n').flatMap((p, li) => { const mark = e.list === 'dot' ? '• ' : e.list === 'check' ? '✓ ' : e.list === 'num' ? `${li + 1}. ` : ''; const per = Math.max(3, Math.floor(w / (size * k))); const L: string[] = []; let line = mark; for (const word of p.split(/\s+/).filter(Boolean)) { if (line && line !== mark && (line + word).length > per) { L.push(line.trimEnd()); line = ''; } line += `${word} `; } L.push(line.trimEnd()); return L; });
      let size = (e.size / 100) * S, lines = wrap(size); const wide = () => Math.max(...lines.map((l) => l.length)) * size * k > w * 1.05;   // one long word is not cut off by the edge
      while ((lines.length * size * 1.18 > h + 1 || wide()) && size > S * 0.008) { size *= 0.95; lines = wrap(size); }
      const th0 = lines.length * size * 1.18, ty = e.valign === 'middle' ? y + (h - th0) / 2 : e.valign === 'bottom' ? y + h - th0 : y; const tx = e.align === 'center' ? x + w / 2 : e.align === 'right' ? x + w : x;
      out.push(`<text font-family="${esc(info.css)}" font-size="${n(size)}" fill="${c(e.color)}"${e.bold ? ' font-weight="700"' : ''}${e.italic ? ' font-style="italic"' : ''}${e.align !== 'left' ? ` text-anchor="${e.align === 'center' ? 'middle' : 'end'}"` : ''}>${lines.map((l, j) => `<tspan x="${n(tx)}" y="${n(ty + size * 0.92 + j * size * 1.18)}">${esc(l)}</tspan>`).join('')}</text>`);
    }
  });
  return out.join('');
}

/** asks about arrangement and style rather than words: these go to the free design, not to a rewrite of the text */
export const asksForDesign = (text: string) => /\b(re-?design\w*|design|layout|re-?arrange|arrange|position|place|put|cent(?:er|re)(?:d|ed)?|align(?:ed)?|side by side|full[- ]?(?:width|screen)|behind|overlap\w*|spacing|margins?|minimal(?:ist)?|modern|creative|fancy|stylish|elegant|futuristic|retro|vintage|playful|magazine|editorial|bold(?:er)?|decorat\w*|borders?|frames?|boxe?s?|circles?|stripes?|shapes?|triangles?|bigger|larger|smaller|to the (?:left|right|top|bottom|middle)|on the (?:left|right)|at the (?:top|bottom)|corners?|beautiful|attractive|professional[- ]looking|like (?:yours|claude|apple|canva))\b/i.test(text) && !/\b(shorter|simpler|rewrite|wording|longer)\b/i.test(text);
