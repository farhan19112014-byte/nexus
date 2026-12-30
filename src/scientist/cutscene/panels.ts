/** The fall as a page of a Korean webcomic: slanted panels slam in one after another, inked from the live 3D scene, with speed
 * lines and hand-cut sound words; the last one bursts over the page. Drawn on a 2D canvas above the film. */
import { CUT, PANEL_AT } from './script';
import { dice } from './sets';
import type { View } from './director';

type G = CanvasRenderingContext2D; type P2 = [number, number]; const clamp = (v: number) => Math.max(0, Math.min(1, v));
/** a stage that can print a picture of a panel */
export interface Press { frame: (id: never, s: number, u: number, v: View, panel?: number) => void; ink: (v: View) => void; canvas: HTMLCanvasElement }
export interface Panel { wide: P2[]; tall: P2[]; from: P2; /** the sound: Korean, then English */ sfx: [string, string]; /** where, how large, how turned (wide / tall) */ at: [number, number, number, number]; atTall: [number, number, number, number]; tint: string; focus: P2; /** lines that run across instead of towards a point */ across?: boolean; /** what is said in it: words, where (wide / tall), and whether NEXUS says it */ say?: [string, P2, P2, boolean?] }
type Word = { sfx: [string, string]; wide: [number, number, number, number]; tall: [number, number, number, number]; tint: string; at: number };
/** a page: the cut it is, its three panels, when each lands and the last one bursts over them, and the words of the burst */
export interface Sheet { id: string; length: number; at: number[]; panels: Panel[]; burst: Word[] }
export const FALL: Sheet = { id: 'panels', length: CUT.panels, at: PANEL_AT, burst: [{ sfx: ['쾅!!', 'CRASH!'], wide: [0.76, 0.27, 0.16, -0.14], tall: [0.5, 0.24, 0.3, -0.14], tint: '#ff3b30', at: 0.06 }, { sfx: ['쿵', 'THUD'], wide: [0.16, 0.8, 0.075, 0.12], tall: [0.24, 0.8, 0.15, 0.12], tint: '#ffd23f', at: 0.55 }], panels: [
  { wide: [[0.02, 0.035], [0.42, 0.035], [0.36, 0.475], [0.02, 0.475]], tall: [[0.03, 0.02], [0.97, 0.02], [0.97, 0.21], [0.03, 0.265]], from: [-0.6, 0], sfx: ['덜컹', 'RATTLE'], at: [0.085, 0.43, 0.078, -0.12], atTall: [0.2, 0.235, 0.06, -0.12], tint: '#ffd23f', focus: [0.5, 0.45] },
  { wide: [[0.44, 0.035], [0.98, 0.035], [0.98, 0.475], [0.38, 0.475]], tall: [[0.03, 0.285], [0.97, 0.23], [0.97, 0.47], [0.03, 0.43]], from: [0.6, 0], sfx: ['미끌', 'SLIP!'], at: [0.87, 0.36, 0.1, 0.1], atTall: [0.78, 0.4, 0.06, 0.1], tint: '#6fe8ff', focus: [0.5, 0.55] },
  { wide: [[0.02, 0.515], [0.98, 0.515], [0.98, 0.965], [0.02, 0.965]], tall: [[0.03, 0.45], [0.97, 0.49], [0.97, 0.98], [0.03, 0.98]], from: [0, 0.7], sfx: ['슈우욱', 'WHOOOSH'], at: [0.24, 0.63, 0.115, -0.1], atTall: [0.34, 0.56, 0.07, -0.1], tint: '#ff8ad4', focus: [0.6, 0.5], across: true },
] };
const FONT = "'NX Manhwa', 'Black Han Sans', Impact, sans-serif";
/** loads the letters of the sound words before they are needed */
export const readyLetters = () => (typeof document !== 'undefined' && document.fonts?.load ? document.fonts.load(`40px 'NX Manhwa'`, '쾅A').then(() => undefined, () => undefined) : Promise.resolve());

function word(g: G, [ko, en]: [string, string], x: number, y: number, size: number, rot: number, tint: string, k: number) {
  if (k <= 0) return; const s = size * (1 + 0.9 * (1 - k) ** 2); g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = Math.min(1, k * 3); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.transform(1, 0, -0.16, 1, 0, 0);
  const put = (t: string, px: number, dy: number) => { g.font = `${px}px ${FONT}`; g.lineWidth = px * 0.3; g.strokeStyle = '#0b0714'; g.strokeText(t, px * 0.05, dy + px * 0.05); g.lineWidth = px * 0.17; g.strokeStyle = '#fff'; g.strokeText(t, 0, dy); g.fillStyle = tint; g.fillText(t, 0, dy); g.save(); g.beginPath(); g.rect(-px * 9, dy, px * 18, px); g.clip(); g.globalAlpha *= 0.22; g.fillStyle = '#000'; g.fillText(t, 0, dy); g.restore(); };
  put(ko, s, 0); put(en, s * 0.36, s * 0.78); g.restore();
}
/** a bubble with spikes for somebody who shouts, a round one for NEXUS */
function bubble(g: G, text: string, x: number, y: number, px: number, spiky: boolean, k: number) {
  if (k <= 0) return; g.save(); g.translate(x, y); const z = 0.5 + 0.5 * (1 - (1 - k) ** 3) + 0.12 * Math.sin(k * Math.PI); g.scale(z, z); g.globalAlpha = k; g.font = `${px}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(text).width / 2 + px * 0.9, h = px * 1.15; g.beginPath(); const n = spiky ? 40 : 48, d = dice(5); for (let i = 0; i < n; i++) { const q = (i / n) * 6.283, r = spiky ? (i % 2 ? 1 : 1.24 + d() * 0.22) : 1; g.lineTo(Math.cos(q) * w * r * 1.08, Math.sin(q) * h * r * 1.12); } g.closePath(); g.lineJoin = 'round'; g.lineWidth = px * 0.2; g.strokeStyle = '#0b0714'; g.stroke(); g.fillStyle = '#fff'; g.fill(); g.fillStyle = '#0b0714'; g.fillText(text, 0, px * 0.06); g.restore();
}
/** lines that rush towards a point */
function rush(g: G, x: number, y: number, R: number, inner: number, n: number, seed: number, color: string, a: number) {
  const d = dice(seed); g.save(); g.fillStyle = color; g.globalAlpha = a; g.beginPath(); for (let i = 0; i < n; i++) { const q = ((i + d()) / n) * 6.283, w = 0.006 + d() * 0.02, r = inner * (0.85 + d() * 0.7); g.moveTo(x + Math.cos(q) * r, y + Math.sin(q) * r * 0.75); g.lineTo(x + Math.cos(q - w) * R, y + Math.sin(q - w) * R); g.lineTo(x + Math.cos(q + w) * R, y + Math.sin(q + w) * R); g.closePath(); } g.fill(); g.restore();
}
function across(g: G, x: number, y: number, w: number, h: number, seed: number, color: string, a: number) { const d = dice(seed); g.save(); g.fillStyle = color; g.globalAlpha = a; g.beginPath(); for (let i = 0; i < 34; i++) { const q = y + d() * h, l = w * (0.25 + d() * 0.6), s = x + d() * (w - l * 0.5) - w * 0.1, t = h * (0.003 + d() * 0.012); if (Math.abs(q - y - h / 2) < h * 0.2 && d() < 0.75) continue; g.moveTo(s, q); g.lineTo(s + l, q - t); g.lineTo(s + l, q + t); g.closePath(); } g.fill(); g.restore(); }

export class Page {
  private shots: { c: HTMLCanvasElement; step: number }[];
  constructor(private stage: Press, private sheet: Sheet = FALL) { this.shots = [...sheet.panels, null].map(() => ({ c: document.createElement('canvas'), step: -1 })); }
  /** the picture of a panel: redrawn twelve times a second while it is new, then it stands still like a print */
  private picture(i: number, t: number, w: number, h: number) {
    const s = this.shots[i], step = Math.min(13, Math.floor(t * 12)); if (s.step === step && s.c.width === w && s.c.height === h) return s.c;
    const v: View = { w, h }; this.stage.frame(this.sheet.id as never, step / 12, 0, v, i); this.stage.ink(v); if (s.c.width !== w) s.c.width = w; if (s.c.height !== h) s.c.height = h; s.c.getContext('2d')?.drawImage(this.stage.canvas, 0, this.stage.canvas.height - h, w, h, 0, 0, w, h); s.step = step; return s.c;
  }
  draw(g: G, W: number, H: number, t: number) {
    const PAGE = this.sheet.panels, PANEL_AT = this.sheet.at; const tall = W < H, hit = t - PANEL_AT[3]; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = '#0d0918'; g.fillRect(0, 0, W, H); g.fillStyle = '#2a1f4a'; { const q = Math.max(9, W / 90); g.beginPath(); for (let y = 0, r = 0; y < H + q; y += q * 0.5, r++) for (let x = r % 2 ? q / 2 : 0; x < W + q; x += q) { const k = q * 0.3 * (y / H) ** 1.5; if (k > 0.4) { g.moveTo(x + k, y); g.arc(x, y, k, 0, 6.3); } } g.fill(); }
    // the paper jumps when a panel lands
    const jolt = PANEL_AT.reduce((n, a, i) => (t > a + 0.14 ? n + (i === 3 ? 0.028 : 0.009) * Math.exp(-(t - a - 0.14) * 9) : n), 0); g.translate(Math.sin(t * 91) * jolt * W, Math.cos(t * 77) * jolt * W * 0.7);
    PAGE.forEach((p, i) => {
      const s = t - PANEL_AT[i]; if (s < 0 || hit > 0.35) return; const k = clamp(s / 0.3), e = 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2; const poly = (tall ? p.tall : p.wide).map(([x, y]): P2 => [x * W, y * H]); const xs = poly.map((q) => q[0]), ys = poly.map((q) => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0; const step = Math.floor(t * 12);
      g.save(); g.translate(p.from[0] * (1 - e) * W, p.from[1] * (1 - e) * H); const path = () => { g.beginPath(); poly.forEach(([x, y], j) => (j ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }; g.save(); path(); g.clip(); g.drawImage(this.picture(i, Math.max(0, s), Math.round(w), Math.round(h)), x0, y0, w, h);
      if (p.across) across(g, x0, y0, w, h, 40 + step, '#fff', 0.85); else rush(g, x0 + w * p.focus[0], y0 + h * p.focus[1], Math.hypot(w, h), Math.min(w, h) * (i ? 0.62 : 0.66), i ? 46 : 60, 10 * i + (s < 1.1 ? step : 0), i ? '#fff' : '#0b0714', i ? 0.8 : 0.72); g.restore();
      path(); g.lineJoin = 'miter'; const line = Math.max(3, Math.min(W, H) * 0.0085); g.lineWidth = line * 2.2; g.strokeStyle = '#f7f2e8'; g.stroke(); g.lineWidth = line * 0.7; g.strokeStyle = '#0b0714'; g.stroke(); g.restore();
      const a = tall ? p.atTall : p.at; word(g, p.sfx, a[0] * W, a[1] * H, a[2] * (tall ? H : W) * 0.86, a[3], p.tint, clamp((s - 0.16) / 0.18)); if (p.say) bubble(g, p.say[0], (tall ? p.say[2] : p.say[1])[0] * W, (tall ? p.say[2] : p.say[1])[1] * H, Math.min(W * 0.034, H * 0.05) * (tall ? 1.35 : 1), !p.say[3], clamp((s - 0.3) / 0.2));
    });
    if (hit > 0) {
      // the impact: a torn star that opens over the whole page
      const o = clamp(hit / 0.26), R = Math.hypot(W, H) * (0.12 + 0.62 * (1 - (1 - o) ** 3)), cx = W * 0.5, cy = H * 0.52, d = dice(77); g.save(); g.beginPath(); for (let i = 0; i < 44; i++) { const q = (i / 44) * 6.283, r = R * (i % 2 ? 0.74 + d() * 0.1 : 1 + d() * 0.3); g.lineTo(cx + Math.cos(q) * r, cy + Math.sin(q) * r); } g.closePath(); g.lineWidth = Math.min(W, H) * 0.03; g.strokeStyle = '#0b0714'; g.stroke(); g.clip();
      const z = 1.12 - 0.08 * clamp(hit / 1.8) + 0.25 * Math.exp(-hit * 9); g.drawImage(this.picture(3, hit, W, H), (W - W * z) / 2, (H - H * z) / 2, W * z, H * z); rush(g, cx, cy, Math.hypot(W, H), Math.min(W, H) * (0.62 + 0.05 * clamp(hit)), 90, 300 + Math.min(9, Math.floor(hit * 12)), '#fff', 0.92); rush(g, cx, cy, Math.hypot(W, H), Math.min(W, H) * 0.78, 60, 500 + Math.min(9, Math.floor(hit * 12)), '#0b0714', 0.9); g.restore();
      if (hit < 0.12) { g.globalAlpha = 0.75 * (1 - hit / 0.12); g.fillStyle = '#fff'; g.fillRect(-W, -H, 3 * W, 3 * H); g.globalAlpha = 1; }
      for (const w of this.sheet.burst) { const a = tall ? w.tall : w.wide; word(g, w.sfx, W * a[0], H * a[1], W * a[2], a[3], w.tint, clamp((hit - w.at) / 0.16)); }
    }
    const out = clamp((t - (this.sheet.length - 0.4)) / 0.4); g.setTransform(1, 0, 0, 1, 0, 0); if (out) { g.globalAlpha = out; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
  }
}
