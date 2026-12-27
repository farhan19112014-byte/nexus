/**
 * Snowballs on the type box: the rules, without any drawing. Ten balls make the tallest snowman; one more and all of it
 * comes down as loose snow, a pile as big as the balls that were in it.
 */
export const MAX_BALLS = 10, MIN_R = 8, MAX_R = 38, GROW = 17;   // radius in px; growth per second while the snow is held
export interface Ball { r: number; seed: number }
/** where each ball of a stack stands: its centre above the snow, all scaled down together when the page is too low */
export function stand(balls: Ball[], room: number): { k: number; at: { y: number; r: number }[]; top: number } {
  const sink = 0.2; let h = 0; const raw = balls.map((b, i) => { const under = balls[i - 1]; const lap = under ? Math.min(b.r, under.r) * sink * 2 : b.r * 0.16; h += b.r - lap; const y = h; h += b.r; return { y, r: b.r }; });
  const k = h > room && h > 0 ? Math.max(0.2, room / h) : 1; return { k, at: raw.map((p) => ({ y: p.y * k, r: p.r * k })), top: h * k };
}
/** the snow in the balls, as px² of pile */
export const snowIn = (balls: { r: number }[]) => balls.reduce((n, b) => n + Math.PI * b.r * b.r * 0.72, 0);

/** snow lying on the type box: a height for every few px, which slides down where it is too steep */
export class Drift {
  h: Float32Array; readonly step: number;
  constructor(public left: number, public width: number, n = 180) { this.h = new Float32Array(n); this.step = width / (n - 1); }
  add(x: number, area: number, spread = 10) {
    const i0 = (x - this.left) / this.step, s = spread / this.step; let sum = 0; const lo = Math.max(0, Math.floor(i0 - s * 3)), hi = Math.min(this.h.length - 1, Math.ceil(i0 + s * 3)); if (hi < lo) return;
    for (let i = lo; i <= hi; i++) sum += Math.exp(-0.5 * ((i - i0) / s) ** 2); if (!sum) return;
    for (let i = lo; i <= hi; i++) this.h[i] += (Math.exp(-0.5 * ((i - i0) / s) ** 2) / sum) * (area / this.step);
  }
  /** loose snow slides until no side is steeper than `slope`; returns whether anything moved */
  settle(rounds = 6, slope = 0.62): boolean {
    const lim = slope * this.step, h = this.h; let moved = false;
    for (let r = 0; r < rounds; r++) for (let q = 1; q < h.length; q++) { const i = r % 2 ? h.length - q : q; const d = h[i] - h[i - 1]; if (Math.abs(d) > lim) { const m = ((Math.abs(d) - lim) / 2) * Math.sign(d); h[i] -= m; h[i - 1] += m; if (Math.abs(m) > 0.02) moved = true; } }
    h[0] = 0; h[h.length - 1] = 0;   // what slides over the ends is gone
    return moved;
  }
  /** the outline that is drawn: rounded, with soft lumps */
  soft(): Float32Array {
    const h = this.h, n = h.length, out = new Float32Array(n), w = 7; for (let i = 0; i < n; i++) { let s = 0, m = 0; for (let j = -w; j <= w; j++) { const k = i + j; const g = Math.exp(-((j / 3.6) ** 2)); m += g; if (k >= 0 && k < n) s += h[k] * g; } out[i] = (s / m) * (1 + 0.05 * Math.sin(i * 0.42) + 0.035 * Math.sin(i * 0.93 + 1)); } return out;
  }
  at(x: number): number { const f = (x - this.left) / this.step, i = Math.floor(f); if (i < 0 || i >= this.h.length - 1) return 0; return this.h[i] + (this.h[i + 1] - this.h[i]) * (f - i); }
  get area() { return this.h.reduce((n, v) => n + v, 0) * this.step; }
  get peak() { return this.h.reduce((n, v) => Math.max(n, v), 0); }
  melt(k: number) { for (let i = 0; i < this.h.length; i++) this.h[i] *= k; }
}
