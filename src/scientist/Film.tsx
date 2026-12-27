/** The two shots seen from outside: the ship leaving the Earth, and falling, on fire, towards the place it is going to. */
import { useEffect, useRef } from 'react';
import type { Place } from './journey';
import { FILM } from './flight';

const pic = (n: string) => `${import.meta.env.BASE_URL}scientist/${n}`; const cache = new Map<string, HTMLImageElement>();
const load = (n: string) => { let im = cache.get(n); if (!im) { im = new Image(); im.src = pic(n); cache.set(n, im); } return im; };
/** fetched when the lab opens, so that the first take-off has its pictures */
export const readyFilm = () => { load('ship-back.webp'); load('ship-front.webp'); load('d-earth.jpg'); };
const ok = (im: HTMLImageElement) => im.complete && im.naturalWidth > 0;
const ease = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); }; const mix = (a: number, b: number, t: number) => a + (b - a) * t;
type G = CanvasRenderingContext2D; interface Puff { x: number; y: number; vx: number; vy: number; r: number; a: number; life: number; c: string }

function cover(g: G, im: HTMLImageElement, w: number, h: number, zoom: number, fx: number, fy: number) { const k = Math.max(w / im.naturalWidth, h / im.naturalHeight) * zoom; const iw = im.naturalWidth * k, ih = im.naturalHeight * k; g.drawImage(im, (w - iw) * fx, (h - ih) * fy, iw, ih); }
function glow(g: G, x: number, y: number, r: number, c: string, a: number) { const s = g.createRadialGradient(x, y, 0, x, y, Math.max(1, r)); s.addColorStop(0, c); s.addColorStop(1, 'transparent'); g.globalAlpha = a; g.fillStyle = s; g.beginPath(); g.arc(x, y, Math.max(1, r), 0, 6.3); g.fill(); g.globalAlpha = 1; }

export function Film({ shot, place, light }: { shot: 'boarding' | 'entry'; place: Place; light: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current, g = c?.getContext('2d'); if (!c || !g) return; let raf = 0; const t0 = performance.now(); let last = t0; const puffs: Puff[] = []; const back = load('ship-back.webp'), front = load('ship-front.webp'), earth = load('d-earth.jpg'), dest = load(`d-${place}.jpg`);
    const fit = () => { const k = Math.min(1, 1500 / Math.max(1, c.clientWidth)); c.width = Math.round(c.clientWidth * k); c.height = Math.round(c.clientHeight * k); }; fit(); const ro = new ResizeObserver(fit); ro.observe(c);
    const stars = Array.from({ length: 190 }, () => [Math.random(), Math.random(), Math.random()]);
    const emit = (n: number, f: () => Puff) => { for (let i = 0; i < n; i++) if (puffs.length < 420) puffs.push(f()); };
    const smoke = (dt: number, add: boolean) => { g.globalCompositeOperation = add ? 'lighter' : 'source-over'; for (let i = puffs.length - 1; i >= 0; i--) { const p = puffs[i]; p.life -= dt; if (p.life <= 0) { puffs.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.r * dt * 1.1; glow(g, p.x, p.y, p.r, p.c, p.a * Math.min(1, p.life * 2)); } g.globalCompositeOperation = 'source-over'; };
    const ship = (im: HTMLImageElement, x: number, y: number, s: number, rot: number) => { if (!ok(im)) return; g.save(); g.translate(x, y); g.rotate(rot); g.drawImage(im, -s / 2, -s / 2, s, s); g.restore(); };
    const takeOff = (t: number, dt: number, w: number, h: number) => {
      const u = Math.max(w, h * 1.35); g.fillStyle = '#04061a'; g.fillRect(0, 0, w, h); if (ok(earth)) cover(g, earth, w, h, mix(1.5, 1.22, ease(t)), mix(0.15, 0.4, t), mix(0.7, 0.45, t));
      for (const [x, y, z] of stars) { g.globalAlpha = 0.25 + z * 0.6; g.fillStyle = '#fff'; g.fillRect(((x + t * 0.05 * z) % 1) * w, y * h * 0.75, 1 + z, 1 + z); } g.globalAlpha = 1;
      // the engine lights, the ship trembles, and then it is gone
      const fire = ease((t - 0.1) / 0.22), go = ease((t - 0.34) / 0.6) ** 1.7; const jit = fire * (1 - go) * u * 0.0032; const s = u * mix(0.62, 0.035, go), x = mix(w * 0.6, w * 0.2, go) + (Math.random() - 0.5) * jit, y = mix(h * 0.62, h * 0.2, go) + Math.sin(t * 9) * h * 0.006 * (1 - go) + (Math.random() - 0.5) * jit;
      const ex = x + s * 0.25, ey = y + s * 0.09;   // where the engine is in the picture
      if (go > 0.02) { const gx = mix(ex, w * 1.02, Math.min(1, go * 2.4)), gy = mix(ey, h * 0.98, Math.min(1, go * 2.4)); const tr = g.createLinearGradient(ex, ey, gx, gy); tr.addColorStop(0, 'rgba(190,250,255,.95)'); tr.addColorStop(0.25, 'rgba(70,215,255,.5)'); tr.addColorStop(1, 'transparent'); g.globalCompositeOperation = 'lighter'; g.strokeStyle = tr; g.lineCap = 'round'; for (const [k, a] of [[0.2, 0.35], [0.1, 0.6], [0.035, 1]]) { g.globalAlpha = a * (1 - ease((t - 0.86) / 0.14) * 0.7); g.lineWidth = Math.max(1.5, s * k); g.beginPath(); g.moveTo(ex, ey); g.lineTo(gx, gy); g.stroke(); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
      if (fire > 0.05 && go < 0.7) emit(Math.round(dt * 170), () => ({ x: ex + (Math.random() - 0.5) * s * 0.06, y: ey + (Math.random() - 0.5) * s * 0.06, vx: u * (0.16 + Math.random() * 0.3), vy: u * (0.06 + Math.random() * 0.14), r: s * (0.03 + Math.random() * 0.05), a: 0.3 * fire, life: 0.5 + Math.random() * 0.6, c: Math.random() < 0.6 ? '#6fe6ff' : '#c9f6ff' })); smoke(dt, true);
      ship(back, x, y, s, mix(0.05, -0.1, go)); g.globalCompositeOperation = 'lighter'; glow(g, ex, ey, s * (0.2 + 0.2 * fire + Math.random() * 0.03), 'rgba(120,235,255,.95)', 0.85 * fire); if (go > 0.93) glow(g, x, y, u * 0.14 * ease((go - 0.93) / 0.07), 'rgba(255,255,255,.95)', 1); g.globalCompositeOperation = 'source-over';
    };
    const fall = (t: number, dt: number, w: number, h: number) => {
      const u = Math.max(w, h * 1.35), q = 0.35 + 0.65 * t; const jx = (Math.random() - 0.5) * u * 0.006 * q, jy = (Math.random() - 0.5) * u * 0.006 * q; g.save(); g.translate(jx, jy);
      g.fillStyle = '#070512'; g.fillRect(-20, -20, w + 40, h + 40); if (ok(dest)) cover(g, dest, w, h, mix(1.04, 1.95, t * t), 0.24, 0.5); g.fillStyle = `rgba(6,4,20,${0.45 * (1 - t)})`; g.fillRect(-20, -20, w + 40, h + 40);
      // down and to the left, a cap of fire before it and smoke behind
      const e = 0.12 + 0.88 * (t * t * 0.45 + t * 0.55); const s = u * mix(0.2, 0.42, e), x = mix(w * 1.02, w * 0.3, e), y = mix(-h * 0.08, h * 0.66, e), a = Math.atan2(h * 0.74, -w * 0.72); const dx = Math.cos(a), dy = Math.sin(a), nx = x + dx * s * 0.4, ny = y + dy * s * 0.34; const hot = ease(t / 0.3) * (1 - 0.35 * ease((t - 0.8) / 0.2));
      emit(Math.round(dt * 420), () => { const k = Math.random(), o = (Math.random() - 0.5) * s * 0.55; return { x: nx - dx * s * k * 0.5 - dy * o, y: ny - dy * s * k * 0.5 + dx * o, vx: -dx * u * (0.5 + Math.random() * 0.5), vy: -dy * u * (0.5 + Math.random() * 0.5), r: s * (0.06 + Math.random() * 0.12), a: 0.5 * hot, life: 0.35 + Math.random() * 0.6, c: Math.random() < 0.45 ? '#ffb347' : Math.random() < 0.6 ? '#ff5a1f' : light }; }); smoke(dt, true);
      ship(front, x, y, s, -0.62); g.globalCompositeOperation = 'lighter';
      for (const [r, k, col] of [[0.74, 0.55, 'rgba(255,70,16,.85)'], [0.48, 0.7, 'rgba(255,150,40,.9)'], [0.24, 0.7, 'rgba(255,238,200,.95)']] as [number, number, string][]) glow(g, nx - dx * s * 0.06, ny - dy * s * 0.06, s * r * (0.94 + Math.random() * 0.12), col, k * hot);
      g.lineCap = 'round'; for (let i = 0; i < 26; i++) { const o = (Math.random() - 0.5) * s * 0.7, l = s * (0.6 + Math.random() * 1.6); g.strokeStyle = i % 3 ? 'rgba(255,170,80,.5)' : 'rgba(255,245,220,.75)'; g.globalAlpha = hot * 0.6; g.lineWidth = 1 + Math.random() * 2; const px = nx - dy * o, py = ny + dx * o; g.beginPath(); g.moveTo(px, py); g.lineTo(px - dx * l, py - dy * l); g.stroke(); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      const v = g.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, u * 0.72); v.addColorStop(0, 'transparent'); v.addColorStop(1, 'rgba(255,90,20,.42)'); g.globalAlpha = hot; g.fillStyle = v; g.fillRect(-20, -20, w + 40, h + 40); g.globalAlpha = 1; g.restore(); const wh = ease((t - 0.88) / 0.12); if (wh > 0) { g.globalAlpha = wh; g.fillStyle = '#fff3df'; g.fillRect(0, 0, w, h); g.globalAlpha = 1; }
    };
    const step = (now: number) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = Math.min(1, (now - t0) / FILM[shot]); (shot === 'boarding' ? takeOff : fall)(t, dt, c.width, c.height); raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [shot, place, light]);
  return <canvas className={`film film-${shot}`} ref={ref} aria-hidden data-testid="film" />;
}
