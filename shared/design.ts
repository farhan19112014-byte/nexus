/**
 * Creation Studio — designs: posters, banners, infographics, flowcharts, mind maps and process diagrams. One validated
 * description per design, laid out here into a standalone SVG (the same code draws the preview and the download), so
 * every word stays editable and nothing depends on a drawing service. Text is escaped; pictures are PNG/JPEG data URLs.
 */
import { asEnglishAsk } from './hinglish';
import { z } from 'zod';
import { FreeSchema, freeFonts, freeToSvg, type Free, type FreeEl } from './free';
import { fontInfo, inkOn, LookSchema } from './look';
import { DECK_THEMES, ImageSchema, THEME_IDS, themeFor } from './deck';

export const DESIGN_KINDS = ['poster', 'banner', 'infographic', 'flowchart', 'mindmap', 'process'] as const;
export type DesignKind = (typeof DESIGN_KINDS)[number];
export const DESIGN_KIND_LABEL: Record<DesignKind, string> = { poster: 'Poster', banner: 'Banner', infographic: 'Infographic', flowchart: 'Flowchart', mindmap: 'Mind map', process: 'Process diagram' };
export const DESIGN_SIZES = {
  poster: { a4: [1240, 1754, 'A4 portrait'], square: [1080, 1080, 'Square'] },
  banner: { social: [1200, 628, 'Social post (1200 × 628)'], header: [1500, 500, 'Header (1500 × 500)'], square: [1080, 1080, 'Square (1080 × 1080)'] },
} as const;

const S = (n: number) => z.string().max(n);
const base = { id: S(40).default(''), title: S(120).default(''), theme: z.enum(THEME_IDS).default('midnight'), accent: z.string().regex(/^[0-9A-Fa-f]{6}$/).optional(), look: LookSchema.optional(), /** arranged freely instead of by the ready-made layout */ free: FreeSchema.optional(), image: ImageSchema.optional() };
const FLOW_SHAPES = ['start', 'process', 'decision', 'io', 'end'] as const;
export const DesignSchema = z.discriminatedUnion('kind', [
  z.object({ ...base, kind: z.literal('poster'), size: z.enum(['a4', 'square']).default('a4'), headline: S(80).min(1), subhead: S(140).default(''), body: S(400).default(''), details: z.array(S(80).min(1)).max(4).default([]), cta: S(40).default(''), footer: S(80).default('') }).strict(),
  z.object({ ...base, kind: z.literal('banner'), size: z.enum(['social', 'header', 'square']).default('social'), headline: S(60).min(1), subhead: S(120).default(''), cta: S(30).default('') }).strict(),
  z.object({ ...base, kind: z.literal('infographic'), headline: S(80).min(1), subhead: S(160).default(''), stats: z.array(z.object({ value: S(16).min(1), label: S(60).min(1) }).strict()).max(4).default([]), points: z.array(z.object({ heading: S(50).min(1), text: S(160).default('') }).strict()).min(1).max(6), source: S(160).default('') }).strict(),
  z.object({ ...base, kind: z.literal('flowchart'), nodes: z.array(z.object({ id: S(20).min(1), label: S(60).min(1), shape: z.enum(FLOW_SHAPES).default('process') }).strict()).min(2).max(16), edges: z.array(z.object({ from: S(20).min(1), to: S(20).min(1), label: S(20).default('') }).strict()).max(24) }).strict()
    .refine((d) => new Set(d.nodes.map((n) => n.id)).size === d.nodes.length, 'node ids must be different')
    .refine((d) => d.edges.every((e) => d.nodes.some((n) => n.id === e.from) && d.nodes.some((n) => n.id === e.to)), 'every arrow must join two existing boxes'),
  z.object({ ...base, kind: z.literal('mindmap'), center: S(40).min(1), branches: z.array(z.object({ label: S(40).min(1), children: z.array(S(40).min(1)).max(5).default([]) }).strict()).min(2).max(8) }).strict(),
  z.object({ ...base, kind: z.literal('process'), steps: z.array(z.object({ title: S(40).min(1), text: S(120).default('') }).strict()).min(2).max(8) }).strict(),
]);
export type Design = z.infer<typeof DesignSchema>;
export type DesignOf<K extends DesignKind> = Extract<Design, { kind: K }>;

/* ------------------------------------------------------------------ text */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cw = (bold: boolean) => (bold ? 0.6 : 0.53);
/** greedy word wrap with an average-width estimate (generous, so real fonts fit) */
export function wrap(text: string, width: number, size: number, bold = false): string[] {
  const per = Math.max(3, Math.floor(width / (size * cw(bold))));
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      let w = word;
      while (w.length > per) { if (line) { out.push(line); line = ''; } out.push(w.slice(0, per - 1) + '-'); w = w.slice(per - 1); }
      if (!line) line = w; else if ((line + ' ' + w).length <= per) line += ' ' + w; else { out.push(line); line = w; }
    }
    out.push(line);
  }
  return out;
}
/** the largest size (max → min) at which the text fits the box; at min, lines are cut with "…" */
export function fit(text: string, width: number, height: number, max: number, min: number, bold = false, lh = 1.18): { size: number; lines: string[] } {
  for (let s = max; s >= min; s -= Math.max(1, Math.round(s / 24))) { const l = wrap(text, width, s, bold); if (l.length * s * lh <= height) return { size: s, lines: l }; }
  const l = wrap(text, width, min, bold); const n = Math.max(1, Math.floor(height / (min * lh)));
  return { size: min, lines: l.length > n ? [...l.slice(0, n - 1), `${l[n - 1].slice(0, Math.max(1, l[n - 1].length - 1))}…`] : l };
}
const PLAIN = "Inter, 'Segoe UI', Arial, Helvetica, sans-serif";
/** the font of the design being drawn (set by designToSvg) */
let FONT = PLAIN;
const designFont = (d: Design) => { const f = d.look?.headFont ?? d.look?.bodyFont; return f ? fontInfo(f).css : PLAIN; };
export const designFonts = (d: Design) => [...new Set([d.look?.headFont, d.look?.bodyFont, ...(d.free ? freeFonts(d.free) : [])].filter((f): f is string => !!f && !fontInfo(f).pdf))];
type TextOpt = { size: number; color: string; bold?: boolean; anchor?: 'start' | 'middle' | 'end'; lh?: number; weight?: number; italic?: boolean; spacing?: number; upper?: boolean };
function text(x: number, y: number, lines: string[], o: TextOpt): string {
  const lh = o.size * (o.lh ?? 1.18);
  return `<text x="${x}" y="${y + o.size * 0.86}" font-family="${FONT}" font-size="${o.size}" fill="#${o.color}" font-weight="${o.weight ?? (o.bold ? 700 : 400)}"${o.italic ? ' font-style="italic"' : ''}${o.anchor && o.anchor !== 'start' ? ` text-anchor="${o.anchor}"` : ''}${o.spacing ? ` letter-spacing="${o.spacing}"` : ''}>${lines.map((l, i) => `<tspan x="${x}" dy="${i ? lh : 0}">${esc(o.upper ? l.toUpperCase() : l)}</tspan>`).join('')}</text>`;
}
/** fit a string into a box and draw it (top-aligned unless valign is given) */
function box(x: number, y: number, w: number, h: number, t: string, o: Omit<TextOpt, 'size'> & { max: number; min: number; valign?: 'top' | 'middle' | 'bottom' }): string {
  if (!t.trim()) return '';
  const f = fit(o.upper ? t.toUpperCase() : t, w, h, o.max, o.min, o.bold, o.lh);
  const th = f.lines.length * f.size * (o.lh ?? 1.18);
  const ty = o.valign === 'middle' ? y + (h - th) / 2 : o.valign === 'bottom' ? y + h - th : y;
  const tx = o.anchor === 'middle' ? x + w / 2 : o.anchor === 'end' ? x + w : x;
  return text(tx, ty, f.lines, { ...o, size: f.size, upper: false });
}
const rect = (x: number, y: number, w: number, h: number, fill: string, r = 0, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#${fill}"${extra}/>`;

/* ------------------------------------------------------------------ palette */
function palette(d: Design) {
  const t = themeFor(d.theme, d.accent, d.look);
  return { ...t, light: 'FFFFFF' };
}
export const designThemes = DECK_THEMES.map((t) => ({ id: t.id, name: t.name }));

/* ------------------------------------------------------------------ layouts */
export function designSize(d: Design): [number, number] {
  if (d.kind === 'poster') return [DESIGN_SIZES.poster[d.size][0], DESIGN_SIZES.poster[d.size][1]];
  if (d.kind === 'banner') return [DESIGN_SIZES.banner[d.size][0], DESIGN_SIZES.banner[d.size][1]];
  if (d.kind === 'infographic') return [1080, 1350 + Math.max(0, d.points.length - 4) * 150 + (d.stats.length ? 0 : -200)];
  if (d.kind === 'process') return d.steps.length <= 4 ? [1600, 760] : [1600, 1180];
  if (d.kind === 'mindmap') return [1600, 1000];
  return flowLayout(d).size;
}
const image = (d: Design, x: number, y: number, w: number, h: number, r: number, id: string) => d.image
  ? `<defs><clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/></clipPath></defs><image href="${d.image.data}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})"><title>${esc(d.image.alt)}</title></image>` : '';

function poster(d: DesignOf<'poster'>): string {
  const p = palette(d); const [W, H] = designSize(d); const M = W * 0.08; const out: string[] = []; const top: string[] = [];
  out.push(rect(0, 0, W, H, p.dark));
  if (p.shapes) out.push(`<circle cx="${W * 0.92}" cy="${H * 0.08}" r="${W * 0.36}" fill="none" stroke="#${p.darkAccent}" stroke-width="3" opacity=".55"/><circle cx="${W * 0.05}" cy="${H * 0.95}" r="${W * 0.28}" fill="none" stroke="#${p.darkAccent2}" stroke-width="2" opacity=".45"/>`);
  // the bottom block (details, button, footer) is anchored to the foot of the page
  const foot = (d.cta ? 120 : 0) + (d.footer ? 70 : 0) + (d.details.length ? 90 : 0);
  let y = M;
  if (d.image) { const ih = H * (d.size === 'square' ? 0.36 : 0.4); out.push(image(d, M, y, W - 2 * M, ih, 28, 'poster-img')); y += ih + M * 0.6; }
  top.push(rect(M, y, 120, 10, p.darkAccent, 5)); y += 46;
  const hh = (d.image ? 0.2 : 0.3) * H;
  const head = fit(d.headline, W - 2 * M, hh, d.size === 'square' ? 110 : 128, 44, true, 1.05);
  top.push(text(M, y, head.lines, { size: head.size, color: p.darkText, bold: true, lh: 1.05 })); y += head.lines.length * head.size * 1.05 + 30;
  if (d.subhead) { const f = fit(d.subhead, W - 2 * M, H * 0.09, 52, 26); top.push(text(M, y, f.lines, { size: f.size, color: p.darkAccent2 === p.darkAccent ? p.darkMuted : p.darkAccent2, weight: 600 })); y += f.lines.length * f.size * 1.18 + 28; }
  if (d.body) { const room = H - M - foot - y - 20; if (room > 60) { const f = fit(d.body, W - 2 * M, room, 36, 20); top.push(text(M, y, f.lines, { size: f.size, color: p.darkMuted, lh: 1.35 })); y += f.lines.length * f.size * 1.35; } }
  // without a picture the words sit in the middle of the free space instead of leaving a gap under them
  const spare = H - M - foot - y - 30; const shift = d.image ? 0 : Math.max(0, spare * 0.45);
  out.push(shift ? `<g transform="translate(0 ${shift.toFixed(1)})">${top.join('')}</g>` : top.join(''));
  let by = H - M - foot;
  if (d.details.length) {
    let x = M; const size = 26;
    for (const t of d.details) { const tw = Math.min(W - 2 * M, t.length * size * 0.56 + 48); if (x + tw > W - M) break; out.push(rect(x, by, tw, 60, p.darkAccent, 30, ' fill-opacity=".18"'), text(x + tw / 2, by + 15, [t], { size, color: p.darkText, anchor: 'middle', weight: 600 })); x += tw + 16; }
    by += 90;
  }
  if (d.cta) { const tw = Math.min(W - 2 * M, d.cta.length * 34 * 0.6 + 90); out.push(rect(M, by, tw, 88, p.darkAccent, 44), box(M, by, tw, 88, d.cta, { max: 34, min: 20, color: inkOn(p.darkAccent), bold: true, anchor: 'middle', valign: 'middle' })); by += 120; }
  if (d.footer) out.push(box(M, by + 10, W - 2 * M, 50, d.footer, { max: 24, min: 16, color: p.darkMuted }));
  return out.join('');
}

function banner(d: DesignOf<'banner'>): string {
  const p = palette(d); const [W, H] = designSize(d); const out: string[] = [];
  const M = Math.min(W, H) * 0.12; const sq = d.size === 'square';
  out.push(rect(0, 0, W, H, p.dark));
  if (p.shapes) out.push(`<circle cx="${W}" cy="0" r="${H * 0.9}" fill="#${p.darkAccent}" opacity=".16"/><circle cx="${W * 0.86}" cy="${H}" r="${H * 0.55}" fill="none" stroke="#${p.darkAccent2}" stroke-width="3" opacity=".6"/>`);
  const imgW = d.image && !sq ? W * 0.38 : 0;
  if (d.image) out.push(sq ? image(d, M, M, W - 2 * M, H * 0.42, 24, 'banner-img') : image(d, W - imgW - M * 0.6, M * 0.6, imgW, H - M * 1.2, 24, 'banner-img'));
  const x = M, tw = W - 2 * M - (imgW ? imgW + M * 0.4 : 0);
  let y = sq && d.image ? M + H * 0.42 + M * 0.5 : M * (d.size === 'header' ? 0.7 : 1);
  out.push(rect(x, y, 90, 8, p.darkAccent, 4)); y += 30;
  const ah = H - y - M * 0.8 - (d.cta ? 90 : 0) - (d.subhead ? H * 0.16 : 0);
  const head = fit(d.headline, tw, Math.max(60, ah), d.size === 'header' ? 84 : 96, 32, true, 1.05);
  out.push(text(x, y, head.lines, { size: head.size, color: p.darkText, bold: true, lh: 1.05 })); y += head.lines.length * head.size * 1.05 + 20;
  if (d.subhead) { const f = fit(d.subhead, tw, H * 0.16, 40, 20); out.push(text(x, y, f.lines, { size: f.size, color: p.darkMuted })); y += f.lines.length * f.size * 1.18 + 26; }
  if (d.cta) { const cwid = Math.min(tw, d.cta.length * 28 * 0.6 + 70); out.push(rect(x, Math.min(y, H - M * 0.6 - 70), cwid, 70, p.darkAccent, 35), box(x, Math.min(y, H - M * 0.6 - 70), cwid, 70, d.cta, { max: 28, min: 16, color: inkOn(p.darkAccent), bold: true, anchor: 'middle', valign: 'middle' })); }
  return out.join('');
}

function infographic(d: DesignOf<'infographic'>): string {
  const p = palette(d); const [W, H] = designSize(d); const M = 72; const out: string[] = [];
  out.push(rect(0, 0, W, H, p.bg));
  const headH = d.image ? 520 : 380;
  out.push(rect(0, 0, W, headH, p.dark));
  if (d.image) out.push(`<g opacity=".35">${image(d, 0, 0, W, headH, 0, 'info-img')}</g>`);
  out.push(rect(M, 70, 100, 10, p.darkAccent, 5));
  out.push(box(M, 110, W - 2 * M, headH - 230, d.headline, { max: 86, min: 40, color: p.darkText, bold: true, lh: 1.05, valign: 'bottom' }));
  out.push(box(M, headH - 110, W - 2 * M, 80, d.subhead, { max: 32, min: 20, color: p.darkMuted }));
  let y = headH + 56;
  if (d.stats.length) {
    const n = d.stats.length; const gap = 24; const bw = (W - 2 * M - gap * (n - 1)) / n;
    d.stats.forEach((s, i) => { const x = M + i * (bw + gap); out.push(rect(x, y, bw, 220, p.surface, 22), box(x + 20, y + 26, bw - 40, 90, s.value, { max: 72, min: 30, color: p.accentInk, bold: true, anchor: 'middle', valign: 'middle' }), box(x + 20, y + 128, bw - 40, 72, s.label, { max: 22, min: 15, color: p.muted, anchor: 'middle' })); });
    y += 220 + 56;
  }
  const foot = d.source ? 80 : 40; const ph = (H - y - foot) / d.points.length;
  d.points.forEach((pt, i) => {
    const py = y + i * ph;
    out.push(`<circle cx="${M + 34}" cy="${py + 38}" r="34" fill="#${i % 2 ? p.accent2 : p.accent}"/>`, text(M + 34, py + 20, [String(i + 1)], { size: 34, color: i % 2 ? p.onAccent2 : p.onAccent, bold: true, anchor: 'middle' }));
    out.push(box(M + 96, py + 6, W - 2 * M - 96, 44, pt.heading, { max: 34, min: 22, color: p.text, bold: true }));
    out.push(box(M + 96, py + 54, W - 2 * M - 96, ph - 70, pt.text, { max: 24, min: 16, color: p.muted, lh: 1.3 }));
    if (i < d.points.length - 1) out.push(`<line x1="${M + 34}" y1="${py + 80}" x2="${M + 34}" y2="${py + ph}" stroke="#${p.line}" stroke-width="3"/>`);
  });
  if (d.source) out.push(box(M, H - 64, W - 2 * M, 40, `Source: ${d.source}`, { max: 18, min: 13, color: p.muted, italic: true }));
  return out.join('');
}

function processDiagram(d: DesignOf<'process'>): string {
  const p = palette(d); const [W, H] = designSize(d); const M = 70; const out: string[] = [];
  out.push(rect(0, 0, W, H, p.bg));
  out.push(box(M, 50, W - 2 * M, 90, d.title || 'Process', { max: 56, min: 30, color: p.text, bold: true }));
  out.push(rect(M, 150, 90, 8, p.accent, 4));
  const rows = d.steps.length <= 4 ? 1 : 2; const per = Math.ceil(d.steps.length / rows);
  const gap = 70; const bw = (W - 2 * M - gap * (per - 1)) / per; const bh = rows === 1 ? 420 : 390; const top = 210;
  d.steps.forEach((s, i) => {
    const r = Math.floor(i / per); const c = r % 2 === 0 ? i % per : per - 1 - (i % per);
    const x = M + c * (bw + gap); const y = top + r * (bh + 90);
    out.push(rect(x, y, bw, bh, p.surface, 24), rect(x, y, bw, 10, i % 2 ? p.accent2 : p.accent, 5));
    out.push(`<circle cx="${x + 54}" cy="${y + 74}" r="36" fill="#${p.accent}"/>`, text(x + 54, y + 56, [String(i + 1)], { size: 34, color: p.onAccent, bold: true, anchor: 'middle' }));
    out.push(box(x + 28, y + 130, bw - 56, 96, s.title, { max: 36, min: 20, color: p.text, bold: true }));
    out.push(box(x + 28, y + 232, bw - 56, bh - 256, s.text, { max: 24, min: 15, color: p.muted, lh: 1.3 }));
    if (i < d.steps.length - 1) {
      const nr = Math.floor((i + 1) / per);
      if (nr === r) { const dir = r % 2 === 0 ? 1 : -1; const ax = dir > 0 ? x + bw + 10 : x - 10; const bx = dir > 0 ? x + bw + gap - 12 : x - gap + 12; out.push(arrow(ax, y + bh / 2, bx, y + bh / 2, p.accent)); }
      else out.push(arrow(x + bw / 2, y + bh + 10, x + bw / 2, y + bh + 78, p.accent));
    }
  });
  return out.join('');
}
function arrow(x1: number, y1: number, x2: number, y2: number, color: string, w = 5, dashed = false): string {
  const a = Math.atan2(y2 - y1, x2 - x1); const s = 18; const ex = x2 - Math.cos(a) * s * 0.6, ey = y2 - Math.sin(a) * s * 0.6;
  const p1 = [x2 - s * Math.cos(a - 0.5), y2 - s * Math.sin(a - 0.5)], p2 = [x2 - s * Math.cos(a + 0.5), y2 - s * Math.sin(a + 0.5)];
  return `<line x1="${x1}" y1="${y1}" x2="${ex}" y2="${ey}" stroke="#${color}" stroke-width="${w}" stroke-linecap="round"${dashed ? ' stroke-dasharray="10 8"' : ''}/><path d="M${x2} ${y2} L${p1[0]} ${p1[1]} L${p2[0]} ${p2[1]} Z" fill="#${color}"/>`;
}

function mindmap(d: DesignOf<'mindmap'>): string {
  const p = palette(d); const [W, H] = designSize(d); const cx = W / 2, cy = H / 2 + 20; const out: string[] = [];
  out.push(rect(0, 0, W, H, p.bg));
  if (d.title) out.push(box(60, 36, W - 120, 60, d.title, { max: 40, min: 24, color: p.text, bold: true }));
  const cols = [p.accent, p.accent2, '10B981', 'F59E0B', '8B5CF6', 'EF4444', '0EA5E9', 'EC4899'];
  const n = d.branches.length; const rx = W * 0.24, ry = H * 0.29;
  d.branches.forEach((b, i) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2; const bx = cx + Math.cos(a) * rx, by = cy + Math.sin(a) * ry; const col = cols[i % cols.length];
    out.push(`<path d="M${cx} ${cy} Q ${(cx + bx) / 2 + Math.sin(a) * 40} ${(cy + by) / 2 - Math.cos(a) * 40} ${bx} ${by}" fill="none" stroke="#${col}" stroke-width="6" stroke-linecap="round"/>`);
    const right = Math.cos(a) >= -0.01; const kids = b.children;
    kids.forEach((c, k) => {
      const ky = by + (k - (kids.length - 1) / 2) * 58; const kx = bx + (right ? 1 : -1) * 200;
      out.push(`<path d="M${bx} ${by} C ${(bx + kx) / 2} ${by} ${(bx + kx) / 2} ${ky} ${kx + (right ? -6 : 6)} ${ky}" fill="none" stroke="#${col}" stroke-width="3" opacity=".7"/>`);
      out.push(`<circle cx="${kx}" cy="${ky}" r="7" fill="#${col}"/>`, box(right ? kx + 16 : kx - 16 - 190, ky - 24, 190, 48, c, { max: 22, min: 14, color: p.text, anchor: right ? 'start' : 'end', valign: 'middle' }));
    });
    const bw = 230, bh = 70;
    out.push(rect(bx - bw / 2, by - bh / 2, bw, bh, col, 35), box(bx - bw / 2 + 16, by - bh / 2, bw - 32, bh, b.label, { max: 24, min: 15, color: inkOn(col), bold: true, anchor: 'middle', valign: 'middle' }));
  });
  out.push(`<ellipse cx="${cx}" cy="${cy}" rx="170" ry="90" fill="#${p.dark}"/>`, box(cx - 140, cy - 70, 280, 140, d.center, { max: 34, min: 18, color: p.darkText, bold: true, anchor: 'middle', valign: 'middle' }));
  return out.join('');
}

/* flowchart: layered top-down layout */
const NODE = { w: 280, h: 96, gx: 70, gy: 90, top: 140, side: 80 };
export function flowLayout(d: DesignOf<'flowchart'>): { size: [number, number]; pos: Map<string, { x: number; y: number; w: number; h: number }>; layers: string[][] } {
  const ids = d.nodes.map((n) => n.id); const out = new Map(ids.map((i) => [i, [] as string[]])); const indeg = new Map(ids.map((i) => [i, 0]));
  for (const e of d.edges) { out.get(e.from)!.push(e.to); }
  // layer = longest path from a root, ignoring edges that close a loop
  const layer = new Map<string, number>(); const visiting = new Set<string>(); const done = new Set<string>(); const back = new Set<string>();
  const roots = ids.filter((i) => !d.edges.some((e) => e.to === i)); if (!roots.length) roots.push(ids[0]);
  const dfs = (u: string) => { if (done.has(u)) return; visiting.add(u); for (const v of out.get(u)!) { if (visiting.has(v)) { back.add(`${u}>${v}`); continue; } dfs(v); } visiting.delete(u); done.add(u); };
  roots.forEach(dfs); ids.forEach(dfs);
  for (const e of d.edges) if (!back.has(`${e.from}>${e.to}`)) indeg.set(e.to, indeg.get(e.to)! + 1);
  const q = ids.filter((i) => indeg.get(i) === 0); q.forEach((i) => layer.set(i, 0));
  for (let k = 0; k < q.length; k++) { const u = q[k]; for (const v of out.get(u)!) { if (back.has(`${u}>${v}`)) continue; layer.set(v, Math.max(layer.get(v) ?? 0, layer.get(u)! + 1)); indeg.set(v, indeg.get(v)! - 1); if (indeg.get(v) === 0) q.push(v); } }
  ids.forEach((i) => { if (!layer.has(i)) layer.set(i, 0); });
  const layers: string[][] = []; ids.forEach((i) => { const l = layer.get(i)!; (layers[l] ??= []).push(i); });
  const widest = Math.max(...layers.map((l) => l?.length ?? 0));
  const W = Math.max(1200, widest * (NODE.w + NODE.gx) - NODE.gx + 2 * NODE.side + 160);
  const pos = new Map<string, { x: number; y: number; w: number; h: number }>();
  layers.forEach((l, li) => { const row = l ?? []; const tw = row.length * (NODE.w + NODE.gx) - NODE.gx; row.forEach((id, k) => { const node = d.nodes.find((n) => n.id === id)!; const h = node.shape === 'decision' ? NODE.h + 34 : NODE.h; pos.set(id, { x: (W - tw) / 2 + k * (NODE.w + NODE.gx), y: NODE.top + li * (NODE.h + 34 + NODE.gy), w: NODE.w, h }); }); });
  const H = NODE.top + layers.length * (NODE.h + 34 + NODE.gy) + 20;
  return { size: [W, Math.max(700, H)], pos, layers };
}
function flowchart(d: DesignOf<'flowchart'>): string {
  const p = palette(d); const { size: [W, H], pos } = flowLayout(d); const out: string[] = []; let loops = 0;
  out.push(rect(0, 0, W, H, p.bg));
  out.push(box(NODE.side, 40, W - 2 * NODE.side, 70, d.title || 'Flowchart', { max: 44, min: 26, color: p.text, bold: true }));
  for (const e of d.edges) {
    const a = pos.get(e.from)!, b = pos.get(e.to)!;
    let path: string; let lx: number, ly: number;
    if (b.y > a.y) { const x1 = a.x + a.w / 2, y1 = a.y + a.h, x2 = b.x + b.w / 2, y2 = b.y; out.push(arrow(x1, y1, x1 === x2 ? x2 : x2, y2 - 2, p.muted, 3)); lx = (x1 + x2) / 2; ly = (y1 + y2) / 2; path = ''; }
    else {
      // a loop back up (or sideways): route around the right side
      const x1 = a.x + a.w, y1 = a.y + a.h / 2, x2 = b.x + b.w, y2 = b.y + b.h / 2;
      // clear every box between the two rows
      const ox = Math.max(x1, x2, ...[...pos.values()].filter((q) => q.y + q.h >= Math.min(a.y, b.y) && q.y <= Math.max(a.y, b.y) + a.h).map((q) => q.x + q.w)) + 40 + (loops++ % 3) * 18;
      path = `<path d="M${x1} ${y1} L${ox} ${y1} L${ox} ${y2} L${x2 + 14} ${y2}" fill="none" stroke="#${p.muted}" stroke-width="3" stroke-dasharray="10 8"/>` + arrow(x2 + 30, y2, x2 + 2, y2, p.muted, 3);
      lx = ox; ly = (y1 + y2) / 2;
    }
    if (path) out.push(path);
    if (e.label) { const tw = e.label.length * 18 * 0.58 + 20; out.push(rect(lx - tw / 2, ly - 16, tw, 32, p.bg, 8, ` stroke="#${p.line}"`), text(lx, ly - 11, [e.label], { size: 18, color: p.text, anchor: 'middle', weight: 600 })); }
  }
  for (const n of d.nodes) {
    const q = pos.get(n.id)!; const fill = n.shape === 'start' || n.shape === 'end' ? p.dark : n.shape === 'decision' ? p.accent : p.surface;
    const ink = n.shape === 'process' || n.shape === 'io' ? p.text : inkOn(fill);
    if (n.shape === 'decision') out.push(`<path d="M${q.x + q.w / 2} ${q.y} L${q.x + q.w} ${q.y + q.h / 2} L${q.x + q.w / 2} ${q.y + q.h} L${q.x} ${q.y + q.h / 2} Z" fill="#${fill}"/>`);
    else if (n.shape === 'io') out.push(`<path d="M${q.x + 26} ${q.y} L${q.x + q.w} ${q.y} L${q.x + q.w - 26} ${q.y + q.h} L${q.x} ${q.y + q.h} Z" fill="#${fill}" stroke="#${p.accent}" stroke-width="2"/>`);
    else out.push(rect(q.x, q.y, q.w, q.h, fill, n.shape === 'process' ? 16 : q.h / 2, n.shape === 'process' ? ` stroke="#${p.line}" stroke-width="2"` : ''));
    const pad = n.shape === 'decision' ? 62 : 22;
    out.push(box(q.x + pad, q.y + 8, q.w - 2 * pad, q.h - 16, n.label, { max: 24, min: 13, color: ink, bold: n.shape !== 'process', anchor: 'middle', valign: 'middle' }));
  }
  return out.join('');
}

/** The whole design as a standalone SVG document. */
/** `fontCss`: @font-face rules with the fonts inside, so the picture keeps them wherever it is opened */
export function designToSvg(d: Design, fontCss = ''): { svg: string; width: number; height: number } {
  const [width, height] = designSize(d);
  FONT = designFont(d);
  const body = d.free ? freeToSvg(d.free, palette(d), width, height, d.image?.data) : d.kind === 'poster' ? poster(d) : d.kind === 'banner' ? banner(d) : d.kind === 'infographic' ? infographic(d) : d.kind === 'process' ? processDiagram(d) : d.kind === 'mindmap' ? mindmap(d) : flowchart(d);
  const label = esc(d.title || (d.kind === 'poster' || d.kind === 'banner' || d.kind === 'infographic' ? d.headline : d.kind === 'mindmap' ? d.center : DESIGN_KIND_LABEL[d.kind]));
  return { width, height, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${label}"><title>${label}</title>${fontCss ? `<style>${fontCss}</style>` : ''}${body}</svg>` };
}

/** a poster or banner as free elements, to arrange by hand (null: the other kinds are rearranged by the AI first) */
export function designToFree(d: Design): Free | null {
  if (d.free) return d.free; if (d.kind !== 'poster' && d.kind !== 'banner') return null;
  const wide = d.kind === 'banner', pic = !!d.image; const els: FreeEl[] = [];
  const say = (y: number, h: number, text: string, size: number, color: string, bold = false) => { if (text) els.push({ t: 'text', x: 7, y, w: pic && wide ? 48 : 86, h, text, size, color, font: 'head', bold, italic: false, align: 'left', valign: 'top', list: 'none' }); };
  if (pic) els.push({ t: 'image', ...(wide ? { x: 60, y: 10, w: 33, h: 80 } : { x: 7, y: 6, w: 86, h: 34 }), r: 2 });
  const y0 = wide ? 19 : pic ? 47 : 16;
  els.push({ t: 'rect', x: 7, y: y0 - 4, w: 9, h: wide ? 1.4 : 0.6, fill: 'accent', lineW: 0, r: 0.4, o: 1 });
  say(y0, wide ? 36 : 20, d.headline, wide ? 13 : 9.5, 'onCover', true); say(y0 + (wide ? 38 : 21), wide ? 14 : 6, d.subhead, wide ? 5.5 : 3.8, 'onCover', true);
  if (d.kind === 'poster') { if (!pic) say(y0 + 29, 14, d.body, 2.8, 'onCover'); say(pic ? 75 : 74, 9, d.details.join('\n'), 2.8, 'onCover', true); say(95, 3, d.footer, 1.9, 'onCover'); }
  if (d.cta) { const b = { x: 7, y: wide ? 76 : 86, w: wide ? 24 : 34, h: wide ? 14 : 6 }; els.push({ t: 'rect', ...b, fill: 'accent', lineW: 0, r: 4, o: 1 }, { t: 'text', ...b, text: d.cta, size: wide ? 5 : 3, color: 'onAccent', font: 'head', bold: true, italic: false, align: 'center', valign: 'middle', list: 'none' }); }
  return { bg: 'cover', els };
}

/* ------------------------------------------------------------------ AI brief, requests and commands */
export const DesignBriefSchema = z.object({ kind: z.enum(DESIGN_KINDS), prompt: z.string().trim().min(3).max(2000), details: z.string().max(3000).default('') }).strict();
export type DesignBrief = z.infer<typeof DesignBriefSchema>;
export const designFileName = (title: string, ext: 'svg' | 'png' | 'pdf') => `${(title.normalize('NFKD').replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, ' ').slice(0, 60) || 'NEXUS design')}.${ext}`;
export function kindFromRequest(text: string): DesignKind | null {
  const t = asEnglishAsk(text).toLowerCase();
  if (/\bflow ?chart\b/.test(t)) return 'flowchart';
  if (/\bmind ?map\b/.test(t)) return 'mindmap';
  if (/\b(process|workflow|steps?) (diagram|chart|graphic)\b/.test(t)) return 'process';
  if (/\binfographic\b/.test(t)) return 'infographic';
  if (/\b(banner|social (media )?post|cover image|header image|thumbnail)\b/.test(t)) return 'banner';
  if (/\b(poster|flyer|leaflet|notice)\b/.test(t)) return 'poster';
  return null;
}
export function isDesignRequest(text: string): boolean {
  const t = asEnglishAsk(text).toLowerCase();
  return /\b(create|make|design|draw|build|generate|prepare)\b/.test(t) && kindFromRequest(t) !== null && !/\bhow (do|can|to)\b/.test(t) && !/\b(presentation|slides?|deck|spreadsheet)\b/.test(t);
}
export type DesignCommand =
  | { kind: 'export'; format: 'svg' | 'png' | 'pdf' }
  | { kind: 'theme'; theme: (typeof THEME_IDS)[number] }
  | { kind: 'size'; size: string }
  | { kind: 'image' }
  | { kind: 'removeImage' }
  | { kind: 'rewrite'; instruction: string }
  | { kind: 'unknown'; text: string };
const COLOUR: [RegExp, (typeof THEME_IDS)[number]][] = [[/\bnavy\b/, 'midnight'], [/\bblue\b/, 'ocean'], [/\bgreen\b/, 'forest'], [/\b(red|orange|warm)\b/, 'sunset'], [/\b(purple|violet)\b/, 'royal'], [/\b(black|grey|gray|mono)/, 'mono'], [/\b(classic|serif|elegant)\b/, 'classic']];
export function parseDesignCommand(text: string, d: Pick<Design, 'kind'>): DesignCommand {
  const t = text.toLowerCase().replace(/^(nexus|hey nexus|ok nexus)[,:]?\s*/, '').trim();
  if (/\b(export|download|save)\b/.test(t) && /\bsvg\b/.test(t)) return { kind: 'export', format: 'svg' };
  if (/\b(export|download|save)\b/.test(t) && /\bpdf\b/.test(t)) return { kind: 'export', format: 'pdf' };
  if (/\b(export|download|save)\b/.test(t) && /\b(png|image|picture)\b/.test(t)) return { kind: 'export', format: 'png' };
  if (/\b(theme|colou?rs?|palette)\b/.test(t) || /\b(make|turn|change)\b.*\b(navy|blue|green|red|orange|purple|black|grey|gray)\b/.test(t) && !/\b(headline|title|subhead|text|words?|name|say|says)\b/.test(t)) { const c = COLOUR.find(([r]) => r.test(t)); if (c) return { kind: 'theme', theme: c[1] }; }
  if ((d.kind === 'poster' || d.kind === 'banner') && /\b(square|a4|portrait|header|social)\b/.test(t) && /\b(make|change|resize|switch|use)\b/.test(t)) return { kind: 'size', size: /\bsquare\b/.test(t) ? 'square' : /\bheader\b/.test(t) ? 'header' : /\bsocial\b/.test(t) ? 'social' : 'a4' };
  if (/\b(remove|delete|drop)\b.*\b(image|picture|photo)\b/.test(t)) return { kind: 'removeImage' };
  if (/\b(add|generate|create|make)\b.*\b(image|picture|illustration|photo)\b/.test(t)) return { kind: 'image' };
  if (/\b(make|rewrite|change|add|remove|shorten|improve|simplify|expand|update|rename|more|less)\b/.test(t)) return { kind: 'rewrite', instruction: text.trim().slice(0, 400) };
  return { kind: 'unknown', text };
}
