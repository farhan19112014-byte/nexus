/**
 * Creation Studio — the one layout engine. A slide + theme become positioned primitives (inches on a 13.333 × 7.5
 * canvas). The browser preview, the PowerPoint file and the PDF are all drawn from these same primitives, so what
 * the user previews is what they download. Text is fitted here: long text shrinks to a minimum size, then is cut
 * with "…" — it never spills out of its box.
 */
import type { Deck, LookTheme, Slide } from './deck';
import { themeFor } from './deck';
import { colourOf, freeToPrims, primsToFree, type Free } from './free';
import { fontInfo, inkOn, visibleOn } from './look';

export const SLIDE_W = 13.333, SLIDE_H = 7.5;
export type Font = 'head' | 'body';
export interface Run { text: string; bold?: boolean; color?: string }
export type Prim =
  | { k: 'rect'; x: number; y: number; w: number; h: number; fill?: string; line?: string; lineW?: number; r?: number; o?: number }
  | { k: 'ellipse'; x: number; y: number; w: number; h: number; fill?: string; line?: string; lineW?: number; o?: number }
  | { k: 'line'; x1: number; y1: number; x2: number; y2: number; color: string; w: number; arrow?: boolean; dash?: boolean }
  | { k: 'text'; x: number; y: number; w: number; h: number; text: string; items?: string[]; bullet?: 'dot' | 'num' | 'check'; size: number; color: string; font: Font; bold?: boolean; italic?: boolean; align?: 'left' | 'center' | 'right'; valign?: 'top' | 'middle' | 'bottom'; gap?: number; bulletColor?: string; /** a font of its own */ face?: string; free?: boolean }
  | { k: 'image'; x: number; y: number; w: number; h: number; data: string; r?: number }
  | { k: 'table'; x: number; y: number; w: number; colW: number[]; rowH: number; rows: string[][]; size: number; headFill: string; headColor: string; color: string; stripe: string; base: string; line: string }
  | { k: 'chart'; x: number; y: number; w: number; h: number; type: 'column' | 'bar' | 'line' | 'pie' | 'doughnut'; labels: string[]; series: { name: string; values: number[] }[]; unit: string; colors: string[]; text: string; grid: string; bg?: string }
  /** an SVG path in inches (pie wedges); only produced by expandChart */
  | { k: 'path'; d: string; fill: string; line?: string };
export interface SlideLayout { bg: string; prims: Prim[] }

/* ------------------------------------------------------------------ text fitting */
const LINE = 1.22;
/** average character width as a share of the font size (conservative, so real text fits) */
const charW = (bold?: boolean, font: Font = 'body') => (font === 'head' || bold ? 0.56 : 0.5) * wide[font];
/** how wide the slide's fonts run compared with Arial (set by layoutSlide before anything is fitted) */
let wide: Record<Font, number> = { head: 1, body: 1 }, sizeK = 1;
function linesFor(t: string, wIn: number, size: number, bold?: boolean, font?: Font) {
  const perLine = Math.max(4, Math.floor((wIn * 72) / (size * charW(bold, font))));
  return t.split('\n').reduce((n, p) => n + Math.max(1, Math.ceil(p.length / perLine)), 0);
}
export function textHeight(items: string[], wIn: number, size: number, o: { bold?: boolean; font?: Font; gap?: number; indent?: number } = {}) {
  const w = wIn - (o.indent ?? 0);
  const lines = items.reduce((n, t) => n + linesFor(t, w, size, o.bold, o.font), 0);
  return (lines * size * LINE + Math.max(0, items.length - 1) * (o.gap ?? 0)) / 72;
}
/** largest size between max and min at which the items fit the box; at min, items are shortened until they fit */
export function fitText(items: string[], w: number, h: number, max: number, min: number, o: { bold?: boolean; font?: Font; gap?: number; indent?: number } = {}): { size: number; items: string[] } {
  max = Math.round(max * sizeK); min = Math.round(min * Math.min(1, sizeK));
  for (let s = max; s >= min; s -= 1) if (textHeight(items, w, s, o) <= h) return { size: s, items };
  let out = items.slice();
  while (out.length > 1 && textHeight(out, w, min, o) > h) out = out.slice(0, -1);
  while (out.length && textHeight(out, w, min, o) > h && out[out.length - 1].length > 8) { const last = out[out.length - 1]; out[out.length - 1] = `${last.slice(0, Math.floor(last.length * 0.85)).trimEnd()}…`; }
  return { size: min, items: out };
}
const fit1 = (t: string, w: number, h: number, max: number, min: number, o: { bold?: boolean; font?: Font } = {}) => { const f = fitText([t], w, h, max, min, o); return { size: f.size, text: f.items[0] ?? '' }; };

/* ------------------------------------------------------------------ helpers */
const M = 0.6, CW = SLIDE_W - 2 * M;
function header(p: Prim[], s: Slide, th: LookTheme, n: number, total: number, deckTitle: string) {
  p.push({ k: 'text', x: M, y: 0.42, w: 3, h: 0.3, text: String(n).padStart(2, '0'), size: 12, color: th.accentInk, font: 'head', bold: true });
  const t = fit1(s.title || ' ', CW, 0.85, 30, 20, { font: 'head', bold: true });
  p.push({ k: 'text', x: M, y: 0.72, w: CW, h: 0.85, text: t.text, size: t.size, color: th.head, font: 'head', bold: true, valign: 'top' });
  footer(p, th, n, total, deckTitle, false);
}
function footer(p: Prim[], th: LookTheme, n: number, total: number, deckTitle: string, dark: boolean) {
  p.push({ k: 'text', x: M, y: 7.0, w: 8, h: 0.25, text: deckTitle.slice(0, 80), size: 9, color: dark ? th.darkMuted : th.muted, font: 'body' });
  p.push({ k: 'text', x: SLIDE_W - M - 1.5, y: 7.0, w: 1.5, h: 0.25, text: `${n} / ${total}`, size: 9, color: dark ? th.darkMuted : th.muted, font: 'body', align: 'right' });
}
function bulletsBox(p: Prim[], items: string[], x: number, y: number, w: number, h: number, th: LookTheme, max = 20, min = 13, color = th.text, bullet: 'dot' | 'num' | 'check' = 'dot') {
  const f = fitText(items, w, h, max, min, { gap: 8, indent: 0.35 });
  p.push({ k: 'text', x, y, w, h, text: '', items: f.items, bullet, size: f.size, color, font: 'body', gap: 8, bulletColor: color === th.darkText ? th.darkAccent : th.accentInk });
}
function image(p: Prim[], s: Slide, x: number, y: number, w: number, h: number) {
  if (s.image) p.push({ k: 'image', x, y, w, h, data: s.image.data, r: 0.12 });
}
const inkOnLast = (th: LookTheme) => inkOn(th.darkAccent);
const darkSlide = (th: LookTheme) => th.dark;

/* ------------------------------------------------------------------ free design */
type DeckLook = Pick<Deck, 'title' | 'theme' | 'accent' | 'look'>;
const ready = (s: Slide): Slide => { const { free: _f, ...rest } = s; return rest as Slide; };
function freeLayout(s: Slide, deck: DeckLook, th: LookTheme, n: number, total: number): SlideLayout {
  const f = s.free!; const data = f.els.some((e) => e.t === 'data') ? layoutSlide(ready(s), deck, n, total).prims.find((q) => q.k === 'chart' || q.k === 'table') : undefined; const k = deck.look?.scale ?? 1;
  const prims = freeToPrims(f, th, { W: SLIDE_W, H: SLIDE_H, n, total, image: s.image?.data, data }).map((q): Prim => {
    if (q.k !== 'text') return q;
    // long text shrinks inside its box, as on the ready-made slides
    const keep = wide; wide = { head: q.face ? fontInfo(q.face).wide : keep.head, body: q.face ? fontInfo(q.face).wide : keep.body }; sizeK = 1;
    let size = Math.min(q.size * k, 200); const items = q.items ?? [q.text]; while (size > 7 && textHeight(items, q.w, size, { bold: q.bold, font: q.font, gap: q.gap, indent: q.items ? 0.35 : 0 }) > q.h + 0.02) size *= 0.95; wide = keep;
    return { ...q, size: Math.round(size * 10) / 10 };
  });
  return { bg: freeBg(f, th), prims };
}
const freeBg = (f: Free, th: LookTheme) => colourOf(f.bg, th);
/** any slide as free elements: its own design, or the ready-made layout taken apart */
export function slideToFree(s: Slide, deck: DeckLook, n: number, total: number): Free {
  if (s.free) return s.free;
  const L = layoutSlide(s, deck, n, total); return primsToFree(L.bg, L.prims, themeFor(deck.theme, deck.accent, { ...deck.look, ...s.look }), SLIDE_W, SLIDE_H, n, total);
}

/* ------------------------------------------------------------------ layouts */
export function layoutSlide(s: Slide, deck: Pick<Deck, 'title' | 'theme' | 'accent' | 'look'>, n: number, total: number): SlideLayout {
  const th = themeFor(deck.theme, deck.accent, { ...deck.look, ...s.look });
  wide = { head: fontInfo(th.headFont).wide, body: fontInfo(th.bodyFont).wide }; sizeK = deck.look?.scale ?? 1;
  if (s.free) return freeLayout(s, deck, th, n, total);
  const p: Prim[] = [];
  const dt = deck.title;
  switch (s.layout) {
    case 'title': {
      const img = !!s.image;
      if (th.shapes) p.push({ k: 'ellipse', x: 9.2, y: -1.6, w: 6.2, h: 6.2, line: th.darkAccent, lineW: 1.5 }, { k: 'ellipse', x: 10.4, y: 3.6, w: 4.4, h: 4.4, line: th.darkAccent2, lineW: 1 });
      if (img) image(p, s, 7.6, 1.2, 5.1, 5.1);
      if (th.shapes) p.push({ k: 'rect', x: M, y: 1.95, w: 0.9, h: 0.1, fill: th.darkAccent, r: 0.05 });
      const tw = img ? 6.6 : 9.4;
      const t = fit1(s.title || dt, tw, 2.1, 46, 28, { font: 'head', bold: true });
      p.push({ k: 'text', x: M, y: 2.3, w: tw, h: 2.1, text: t.text, size: t.size, color: th.darkHead, font: 'head', bold: true, valign: 'top' });
      if (s.subtitle) { const st = fit1(s.subtitle, tw, 1.2, 22, 14); p.push({ k: 'text', x: M, y: 4.55, w: tw, h: 1.2, text: st.text, size: st.size, color: th.darkMuted, font: 'body' }); }
      return { bg: darkSlide(th), prims: p };
    }
    case 'section': {
      p.push({ k: 'text', x: M, y: 1.7, w: 4, h: 1.4, text: String(n).padStart(2, '0'), size: 72, color: th.darkAccent, font: 'head', bold: true });
      const t = fit1(s.title || ' ', 10.5, 1.8, 40, 26, { font: 'head', bold: true });
      p.push({ k: 'text', x: M, y: 3.25, w: 10.5, h: 1.8, text: t.text, size: t.size, color: th.darkHead, font: 'head', bold: true });
      if (s.subtitle) { const st = fit1(s.subtitle, 10, 1, 20, 14); p.push({ k: 'text', x: M, y: 5.15, w: 10, h: 1, text: st.text, size: st.size, color: th.darkMuted, font: 'body' }); }
      if (th.shapes) p.push({ k: 'rect', x: SLIDE_W - 0.9, y: 0, w: 0.3, h: SLIDE_H, fill: th.darkAccent });
      footer(p, th, n, total, dt, true);
      return { bg: darkSlide(th), prims: p };
    }
    case 'bullets': {
      header(p, s, th, n, total, dt);
      const items = s.bullets;
      if (s.image) { bulletsBox(p, items, M, 1.85, 6.6, 4.9, th); image(p, s, 7.65, 1.85, 5.08, 4.85); }
      else if (items.length <= 4) {
        // few points: numbered cards in a grid, so the slide is not a plain list
        const cols = items.length <= 2 ? items.length : 2, rows = Math.ceil(items.length / cols);
        const gw = (CW - (cols - 1) * 0.3) / cols, gh = (4.9 - (rows - 1) * 0.3) / rows;
        items.forEach((t, i) => {
          const x = M + (i % cols) * (gw + 0.3), y = 1.85 + Math.floor(i / cols) * (gh + 0.3);
          p.push({ k: 'rect', x, y, w: gw, h: gh, fill: th.surface, r: 0.14 });
          p.push({ k: 'ellipse', x: x + 0.3, y: y + 0.3, w: 0.55, h: 0.55, fill: th.accent });
          p.push({ k: 'text', x: x + 0.3, y: y + 0.3, w: 0.55, h: 0.55, text: String(i + 1), size: 16, color: th.onAccent, font: 'head', bold: true, align: 'center', valign: 'middle' });
          const f = fit1(t, gw - 1.45, gh - 0.5, 22, 13);
          p.push({ k: 'text', x: x + 1.1, y: y + 0.28, w: gw - 1.4, h: gh - 0.5, text: f.text, size: f.size, color: th.text, font: 'body', valign: 'top' });
        });
      } else bulletsBox(p, items, M, 1.85, CW, 4.9, th);
      return { bg: th.bg, prims: p };
    }
    case 'two-column': case 'comparison': {
      header(p, s, th, n, total, dt);
      const cmp = s.layout === 'comparison';
      const gw = (CW - (cmp ? 1.0 : 0.4)) / 2;
      [s.left, s.right].forEach((c, i) => {
        const x = M + i * (gw + (cmp ? 1.0 : 0.4)), col = i === 0 ? th.accent : th.accent2;
        p.push({ k: 'rect', x, y: 1.85, w: gw, h: 4.9, fill: th.surface, r: 0.14 });
        if (cmp) p.push({ k: 'rect', x, y: 1.85, w: gw, h: 0.75, fill: col, r: 0.14 }, { k: 'rect', x, y: 2.3, w: gw, h: 0.3, fill: col });
        const hd = fit1(c.heading || ' ', gw - 0.6, 0.6, 20, 14, { bold: true, font: 'head' });
        p.push({ k: 'text', x: x + 0.3, y: cmp ? 1.92 : 2.05, w: gw - 0.6, h: 0.6, text: hd.text, size: hd.size, color: cmp ? (i === 0 ? th.onAccent : th.onAccent2) : i === 0 ? th.accentInk : th.accent2Ink, font: 'head', bold: true, valign: 'middle' });
        bulletsBox(p, c.bullets.length ? c.bullets : [' '], x + 0.3, 2.85, gw - 0.6, 3.7, th, 18, 12, th.text, cmp ? 'check' : 'dot');
      });
      if (cmp) { p.push({ k: 'ellipse', x: SLIDE_W / 2 - 0.4, y: 3.9, w: 0.8, h: 0.8, fill: th.panel }); p.push({ k: 'text', x: SLIDE_W / 2 - 0.4, y: 3.9, w: 0.8, h: 0.8, text: 'vs', size: 16, color: th.darkText, font: 'head', bold: true, align: 'center', valign: 'middle' }); }
      return { bg: th.bg, prims: p };
    }
    case 'stats': {
      header(p, s, th, n, total, dt);
      const k = s.stats.length, gw = (CW - (k - 1) * 0.3) / k;
      s.stats.forEach((st, i) => {
        const x = M + i * (gw + 0.3);
        p.push({ k: 'rect', x, y: 2.1, w: gw, h: 3.9, fill: i === 0 ? th.panel : th.surface, r: 0.16 });
        const v = fit1(st.value, gw - 0.6, 1.4, k <= 2 ? 72 : 56, 28, { bold: true, font: 'head' });
        p.push({ k: 'text', x: x + 0.3, y: 2.55, w: gw - 0.6, h: 1.4, text: v.text, size: v.size, color: i === 0 ? th.darkHead : th.accentInk, font: 'head', bold: true });
        const l = fit1(st.label, gw - 0.6, 1.6, 18, 12);
        p.push({ k: 'text', x: x + 0.3, y: 4.1, w: gw - 0.6, h: 1.6, text: l.text, size: l.size, color: i === 0 ? th.darkMuted : th.muted, font: 'body' });
      });
      if (s.source) p.push({ k: 'text', x: M, y: 6.35, w: CW, h: 0.3, text: `Source: ${s.source}`, size: 10, color: th.muted, font: 'body' });
      return { bg: th.bg, prims: p };
    }
    case 'chart': {
      header(p, s, th, n, total, dt);
      const hasTake = !!s.takeaway;
      const cw = hasTake ? 8.4 : CW;
      p.push({ k: 'chart', x: M, y: 1.8, w: cw, h: 4.6, type: s.chart.type, labels: s.chart.labels, series: s.chart.series.map((x) => ({ name: x.name, values: x.values.map((v) => v ?? 0) })), unit: s.chart.unit, colors: [th.accentInk, th.accent2Ink, th.muted, th.head], text: th.muted, grid: th.line, bg: th.bg });
      if (hasTake) {
        p.push({ k: 'rect', x: 9.3, y: 1.85, w: 3.43, h: 4.55, fill: th.panel, r: 0.16 });
        p.push({ k: 'text', x: 9.6, y: 2.15, w: 2.9, h: 0.3, text: 'KEY TAKEAWAY', size: 10, color: visibleOn(th.darkAccent2, th.panel, 2), font: 'head', bold: true });
        const f = fit1(s.takeaway, 2.85, 3.5, 20, 13, { bold: true });
        p.push({ k: 'text', x: 9.6, y: 2.6, w: 2.85, h: 3.5, text: f.text, size: f.size, color: th.darkText, font: 'body', bold: true });
      }
      if (s.source) p.push({ k: 'text', x: M, y: 6.5, w: CW, h: 0.3, text: `Source: ${s.source}`, size: 10, color: th.muted, font: 'body' });
      return { bg: th.bg, prims: p };
    }
    case 'table': {
      header(p, s, th, n, total, dt);
      const cols = Math.max(s.header.length, ...s.rows.map((r) => r.length));
      const rows = [s.header, ...s.rows].map((r) => Array.from({ length: cols }, (_, c) => r[c] ?? ''));
      const avail = 4.5, rowH = Math.min(0.62, avail / rows.length);
      const colW = Array.from({ length: cols }, () => CW / cols);
      const longest = Math.max(...rows.flat().map((t) => t.length), 1);
      const size = Math.max(10, Math.min(16, Math.floor(((CW / cols) * 72) / (Math.min(longest, 40) * 0.5) * 0.9)));
      p.push({ k: 'table', x: M, y: 1.9, w: CW, colW, rowH, rows, size, headFill: th.panel, headColor: th.darkText, color: th.text, stripe: th.surface, base: th.bg, line: th.line });
      if (s.source) p.push({ k: 'text', x: M, y: 6.5, w: CW, h: 0.3, text: `Source: ${s.source}`, size: 10, color: th.muted, font: 'body' });
      return { bg: th.bg, prims: p };
    }
    case 'timeline': {
      header(p, s, th, n, total, dt);
      const k = s.items.length, y0 = 4.0, step = CW / k;
      p.push({ k: 'line', x1: M, y1: y0, x2: SLIDE_W - M, y2: y0, color: th.line, w: 3 });
      s.items.forEach((it, i) => {
        const cx = M + step * (i + 0.5), up = k > 4 && i % 2 === 1;
        p.push({ k: 'ellipse', x: cx - 0.2, y: y0 - 0.2, w: 0.4, h: 0.4, fill: i === k - 1 ? th.accent2Ink : th.accentInk, line: th.bg, lineW: 3 });
        const bw = Math.min(step - 0.15, 3.2);
        const ly = up ? 2.0 : 4.45;
        const l = fit1(it.label, bw, 0.45, 20, 12, { bold: true, font: 'head' });
        p.push({ k: 'text', x: cx - bw / 2, y: ly, w: bw, h: 0.45, text: l.text, size: l.size, color: th.accentInk, font: 'head', bold: true, align: 'center' });
        if (it.text) { const f = fit1(it.text, bw, 1.4, 15, 11); p.push({ k: 'text', x: cx - bw / 2, y: ly + 0.48, w: bw, h: 1.4, text: f.text, size: f.size, color: th.text, font: 'body', align: 'center' }); }
      });
      return { bg: th.bg, prims: p };
    }
    case 'process': {
      header(p, s, th, n, total, dt);
      const k = s.steps.length, gap = 0.45, bw = (CW - (k - 1) * gap) / k;
      s.steps.forEach((st, i) => {
        const x = M + i * (bw + gap), last = i === k - 1;
        p.push({ k: 'rect', x, y: 2.2, w: bw, h: 3.9, fill: last ? th.panel : th.surface, r: 0.16 });
        p.push({ k: 'ellipse', x: x + 0.25, y: 2.45, w: 0.6, h: 0.6, fill: last ? th.darkAccent : th.accent });
        p.push({ k: 'text', x: x + 0.25, y: 2.45, w: 0.6, h: 0.6, text: String(i + 1), size: 16, color: last ? inkOnLast(th) : th.onAccent, font: 'head', bold: true, align: 'center', valign: 'middle' });
        const t = fit1(st.title, bw - 0.5, 0.9, 19, 12, { bold: true, font: 'head' });
        p.push({ k: 'text', x: x + 0.25, y: 3.25, w: bw - 0.5, h: 0.9, text: t.text, size: t.size, color: last ? th.darkText : th.text, font: 'head', bold: true });
        if (st.text) { const f = fit1(st.text, bw - 0.5, 1.8, 15, 10); p.push({ k: 'text', x: x + 0.25, y: 4.15, w: bw - 0.5, h: 1.8, text: f.text, size: f.size, color: last ? th.darkMuted : th.muted, font: 'body' }); }
        if (!last) p.push({ k: 'line', x1: x + bw + 0.05, y1: 4.15, x2: x + bw + gap - 0.05, y2: 4.15, color: th.accentInk, w: 2, arrow: true });
      });
      return { bg: th.bg, prims: p };
    }
    case 'quote': {
      p.push({ k: 'text', x: M, y: 0.9, w: 2, h: 1.6, text: '“', size: 120, color: th.accentInk, font: 'head', bold: true });
      const q = fit1(s.quote, 10.6, 3.2, 36, 20, { font: 'head' });
      p.push({ k: 'text', x: 1.4, y: 2.2, w: 10.6, h: 3.2, text: q.text, size: q.size, color: th.head, font: 'head', italic: true, valign: 'middle' });
      if (s.attribution) p.push({ k: 'text', x: 1.4, y: 5.6, w: 10.6, h: 0.45, text: `— ${s.attribution}`, size: 16, color: th.muted, font: 'body', bold: true });
      footer(p, th, n, total, dt, false);
      return { bg: th.surface, prims: p };
    }
    case 'image': {
      header(p, s, th, n, total, dt);
      if (s.image) image(p, s, M, 1.85, 8.4, 4.85);
      else { p.push({ k: 'rect', x: M, y: 1.85, w: 8.4, h: 4.85, fill: th.surface, line: th.line, r: 0.12 }); p.push({ k: 'text', x: M, y: 1.85, w: 8.4, h: 4.85, text: 'Image not added yet', size: 16, color: th.muted, font: 'body', align: 'center', valign: 'middle' }); }
      if (s.caption) { const f = fit1(s.caption, 3.4, 4.6, 20, 13); p.push({ k: 'text', x: 9.33, y: 1.95, w: 3.4, h: 4.6, text: f.text, size: f.size, color: th.text, font: 'body' }); }
      return { bg: th.bg, prims: p };
    }
    case 'closing': {
      if (th.shapes) p.push({ k: 'ellipse', x: -1.5, y: 4.2, w: 5, h: 5, line: th.darkAccent, lineW: 1.5 });
      const t = fit1(s.title || 'Thank you', 11, 1.5, 44, 26, { font: 'head', bold: true });
      p.push({ k: 'text', x: M, y: 1.2, w: 11, h: 1.5, text: t.text, size: t.size, color: th.darkHead, font: 'head', bold: true });
      if (s.bullets.length) bulletsBox(p, s.bullets, M, 2.95, 11.5, 2.9, th, 22, 14, th.darkText, 'check');
      if (s.subtitle) { const st = fit1(s.subtitle, 11.5, 0.6, 18, 12); p.push({ k: 'text', x: M, y: 6.1, w: 11.5, h: 0.6, text: st.text, size: st.size, color: th.darkMuted, font: 'body' }); }
      if (s.image) image(p, s, 9.3, 2.9, 3.43, 3.43);
      return { bg: darkSlide(th), prims: p };
    }
  }
}

/* ------------------------------------------------------------------ charts as basic shapes (PDF, preview) */
const nice = (v: number) => { if (v <= 0) return 1; const e = 10 ** Math.floor(Math.log10(v)); const f = v / e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e; };
export const fmtNum = (v: number) => (Math.abs(v) >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : Math.abs(v) >= 1e4 ? `${+(v / 1e3).toFixed(1)}k` : `${+v.toFixed(2)}`);
/** A chart primitive drawn with rectangles, lines, text and paths — for renderers without native charts. */
export function expandChart(c: Extract<Prim, { k: 'chart' }>): Prim[] {
  const out: Prim[] = []; const n = c.labels.length;
  const legend = c.series.length > 1 || c.type === 'pie' || c.type === 'doughnut';
  const legendItems = c.type === 'pie' || c.type === 'doughnut' ? c.labels : c.series.map((s) => s.name);
  if (c.type === 'pie' || c.type === 'doughnut') {
    const vals = c.series[0].values.map((v) => Math.max(0, v)); const sum = vals.reduce((a, b) => a + b, 0) || 1;
    const r = Math.min(c.h, c.w * 0.55) / 2 - 0.1, cx = c.x + r + 0.2, cy = c.y + c.h / 2;
    let a0 = -Math.PI / 2;
    vals.forEach((v, i) => {
      const a1 = a0 + (v / sum) * Math.PI * 2, large = a1 - a0 > Math.PI ? 1 : 0;
      const p0 = [cx + r * Math.cos(a0), cy + r * Math.sin(a0)], p1 = [cx + r * Math.cos(a1), cy + r * Math.sin(a1)];
      if (v > 0) out.push({ k: 'path', d: v === sum ? `M ${cx - r} ${cy} A ${r} ${r} 0 1 1 ${cx + r} ${cy} A ${r} ${r} 0 1 1 ${cx - r} ${cy} Z` : `M ${cx} ${cy} L ${p0[0]} ${p0[1]} A ${r} ${r} 0 ${large} 1 ${p1[0]} ${p1[1]} Z`, fill: pieColor(c.colors, i), line: c.bg ?? 'FFFFFF' });
      a0 = a1;
    });
    if (c.type === 'doughnut') out.push({ k: 'ellipse', x: cx - r * 0.55, y: cy - r * 0.55, w: r * 1.1, h: r * 1.1, fill: c.bg ?? 'FFFFFF' });
    legendItems.forEach((l, i) => {
      const ly = c.y + 0.3 + i * 0.42, lx = cx + r + 0.5;
      out.push({ k: 'rect', x: lx, y: ly + 0.06, w: 0.22, h: 0.22, fill: pieColor(c.colors, i), r: 0.04 });
      out.push({ k: 'text', x: lx + 0.35, y: ly, w: c.x + c.w - lx - 0.35, h: 0.34, text: `${l}  ${Math.round((vals[i] / sum) * 100)}%`, size: 12, color: c.text, font: 'body', valign: 'middle' });
    });
    return out;
  }
  const all = c.series.flatMap((s) => s.values); const max = nice(Math.max(...all, 0)), min = Math.min(0, ...all);
  const lw = c.type === 'bar' ? 1.6 : 0.6, top = c.y + (legend ? 0.45 : 0.1), bottom = c.y + c.h - (c.type === 'bar' ? 0.15 : 0.45);
  const left = c.x + lw, right = c.x + c.w - 0.1, ph = bottom - top, pw = right - left;
  if (legend) legendItems.forEach((l, i) => { const lx = c.x + lw + i * 2.0; out.push({ k: 'rect', x: lx, y: c.y + 0.08, w: 0.22, h: 0.22, fill: c.colors[i % c.colors.length], r: 0.04 }); out.push({ k: 'text', x: lx + 0.32, y: c.y + 0.02, w: 1.6, h: 0.34, text: l, size: 11, color: c.text, font: 'body', valign: 'middle' }); });
  const span = max - min || 1;
  for (let g = 0; g <= 4; g++) {
    const v = min + (span * g) / 4;
    if (c.type === 'bar') { const x = left + (pw * g) / 4; out.push({ k: 'line', x1: x, y1: top, x2: x, y2: bottom, color: c.grid, w: 0.75 }); out.push({ k: 'text', x: x - 0.5, y: bottom + 0.02, w: 1, h: 0.25, text: fmtNum(v), size: 9, color: c.text, font: 'body', align: 'center' }); }
    else { const y = bottom - (ph * g) / 4; out.push({ k: 'line', x1: left, y1: y, x2: right, y2: y, color: c.grid, w: 0.75 }); out.push({ k: 'text', x: c.x, y: y - 0.13, w: lw - 0.1, h: 0.26, text: fmtNum(v), size: 9, color: c.text, font: 'body', align: 'right' }); }
  }
  const S = c.series.length;
  if (c.type === 'line') {
    const xs = (i: number) => left + (n === 1 ? pw / 2 : (pw * i) / (n - 1)), ys = (v: number) => bottom - ((v - min) / span) * ph;
    c.series.forEach((s, si) => {
      const col = c.colors[si % c.colors.length];
      s.values.forEach((v, i) => { if (i) out.push({ k: 'line', x1: xs(i - 1), y1: ys(s.values[i - 1]), x2: xs(i), y2: ys(v), color: col, w: 2.5 }); });
      s.values.forEach((v, i) => out.push({ k: 'ellipse', x: xs(i) - 0.07, y: ys(v) - 0.07, w: 0.14, h: 0.14, fill: col }));
    });
    c.labels.forEach((l, i) => out.push({ k: 'text', x: xs(i) - 0.7, y: bottom + 0.08, w: 1.4, h: 0.3, text: l, size: 10, color: c.text, font: 'body', align: 'center' }));
    return out;
  }
  if (c.type === 'bar') {
    const band = ph / n, bh = (band * 0.7) / S;
    c.labels.forEach((l, i) => {
      out.push({ k: 'text', x: c.x, y: top + band * i, w: lw - 0.1, h: band, text: l, size: 10, color: c.text, font: 'body', align: 'right', valign: 'middle' });
      c.series.forEach((s, si) => { const v = s.values[i]; const x0 = left + ((0 - min) / span) * pw, x1 = left + ((v - min) / span) * pw; out.push({ k: 'rect', x: Math.min(x0, x1), y: top + band * i + band * 0.15 + bh * si, w: Math.max(0.01, Math.abs(x1 - x0)), h: bh * 0.92, fill: c.colors[si % c.colors.length] }); });
    });
    return out;
  }
  const band = pw / n, bw = (band * 0.7) / S;
  c.labels.forEach((l, i) => {
    out.push({ k: 'text', x: left + band * i, y: bottom + 0.08, w: band, h: 0.3, text: l, size: 10, color: c.text, font: 'body', align: 'center' });
    c.series.forEach((s, si) => { const v = s.values[i]; const y0 = bottom - ((0 - min) / span) * ph, y1 = bottom - ((v - min) / span) * ph; out.push({ k: 'rect', x: left + band * i + band * 0.15 + bw * si, y: Math.min(y0, y1), w: bw * 0.92, h: Math.max(0.01, Math.abs(y1 - y0)), fill: c.colors[si % c.colors.length] }); });
  });
  return out;
}
function pieColor(cols: string[], i: number) { const base = cols[i % cols.length]; const shade = Math.floor(i / cols.length); if (!shade) return base; const k = 1 - 0.25 * shade; return [0, 2, 4].map((o) => Math.round(parseInt(base.slice(o, o + 2), 16) * k + 255 * (1 - k)).toString(16).padStart(2, '0')).join('').toUpperCase(); }
