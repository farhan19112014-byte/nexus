/**
 * Build a snowman from the snow on the type box: hold the snow and a ball grows (rolling it along makes it grow faster),
 * let go and it hops onto the stack. The top ball is the head. Ten is the limit: the eleventh brings the snowman down.
 * Drawn on a canvas over the page that only runs while something moves and never takes the pointer.
 */
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { memory } from '../core/runtime';
import { useResolvedTheme } from '../themeHook';
import { Drift, GROW, MAX_BALLS, MAX_R, MIN_R, snowIn, stand, type Ball } from './snowballs';

type G = CanvasRenderingContext2D; interface Loose { x: number; y: number; vx: number; vy: number; r: number; rot: number; vr: number; seed: number; age: number; gone?: boolean }
interface Bit { x: number; y: number; vx: number; vy: number; r: number; area: number; life: number }
interface Thing { kind: 'carrot' | 'hat' | 'stick'; x: number; y: number; vx: number; vy: number; rot: number; vr: number; k: number; rest?: boolean }
/** the snowman survives a change of mode or page (until the page is closed) */
const kept: { balls: Ball[]; at: number } = { balls: [], at: 0.86 };
const rand = (s: number) => { const v = Math.sin(s * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

function drawBall(g: G, x: number, y: number, r: number, rot: number, seed: number, light: boolean, sx = 1, sy = 1) {
  g.save(); g.translate(x, y); g.scale(sx, sy);
  const outline = () => { g.beginPath(); const n = 26; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; const k = r * (1 + 0.022 * Math.sin(a * 3 + rot + seed) + 0.014 * Math.sin(a * 7 + rot * 2 + seed * 2)); if (i) g.lineTo(Math.cos(a) * k, Math.sin(a) * k); else g.moveTo(Math.cos(a) * k, Math.sin(a) * k); } g.closePath(); };
  g.shadowColor = light ? 'rgba(70,110,165,.38)' : 'rgba(0,10,40,.5)'; g.shadowBlur = Math.min(12, r * 0.4); g.shadowOffsetY = r * 0.08; outline(); g.fillStyle = '#fff'; g.fill(); g.shadowColor = 'transparent'; g.save(); outline(); g.clip();
  const s = g.createRadialGradient(-r * 0.36, -r * 0.42, r * 0.1, -r * 0.08, -r * 0.08, r * 1.2); s.addColorStop(0, '#ffffff'); s.addColorStop(0.5, light ? '#f3f8fe' : '#eef5fd'); s.addColorStop(0.8, light ? '#cfdff1' : '#bcd2ee'); s.addColorStop(1, light ? '#a9c3e2' : '#86a7d3'); g.fillStyle = s; g.fillRect(-r * 1.1, -r * 1.1, r * 2.2, r * 2.2);
  // grain: little hollows and glints that turn with the ball
  const n = Math.round(10 + r * 0.9); for (let i = 0; i < n; i++) { const a = rand(seed + i) * 6.283 + rot, d = Math.sqrt(rand(seed + i * 1.7 + 3)) * r * 0.94, q = 0.5 + rand(seed + i * 2.3) * r * 0.05; const px = Math.cos(a) * d, py = Math.sin(a) * d; g.fillStyle = i % 3 ? 'rgba(120,155,205,.22)' : 'rgba(255,255,255,.9)'; g.beginPath(); g.ellipse(px, py, q * 1.5, q, a, 0, 6.3); g.fill(); }
  g.restore(); g.restore();
}
function drawCarrot(g: G, x: number, y: number, k: number, rot: number) { g.save(); g.translate(x, y); g.rotate(rot); g.scale(k, k); const c = g.createLinearGradient(0, -3.6, 0, 3.6); c.addColorStop(0, '#ffa24a'); c.addColorStop(1, '#e8630f'); g.fillStyle = c; g.beginPath(); g.moveTo(0, -3.6); g.quadraticCurveTo(9, -2.6, 17, 1.4); g.quadraticCurveTo(8, 3.6, 0, 3.4); g.quadraticCurveTo(-2.4, 0, 0, -3.6); g.fill(); g.strokeStyle = 'rgba(160,60,0,.5)'; g.lineWidth = 0.7; for (const u of [4, 8]) { g.beginPath(); g.moveTo(u, -2.2); g.lineTo(u + 0.6, 0.2); g.stroke(); } g.restore(); }
function drawHat(g: G, x: number, y: number, k: number, rot: number) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(k, k); const c = g.createLinearGradient(-12, 0, 12, 0); c.addColorStop(0, '#d23a4c'); c.addColorStop(0.45, '#e8566a'); c.addColorStop(1, '#a31f33'); g.fillStyle = c; g.beginPath(); g.moveTo(-12.5, 0); g.bezierCurveTo(-13, -15, 13, -15, 12.5, 0); g.closePath(); g.fill();
  g.fillStyle = '#f6fafe'; g.beginPath(); g.roundRect(-14, -3.4, 28, 6.6, 3.2); g.fill(); g.strokeStyle = 'rgba(120,150,190,.45)'; g.lineWidth = 0.7; for (let i = -11; i <= 11; i += 3.6) { g.beginPath(); g.moveTo(i, -2.4); g.lineTo(i, 2.4); g.stroke(); } g.fillStyle = '#fff'; g.beginPath(); g.arc(0, -13.5, 4.6, 0, 6.3); g.fill(); g.restore();
}
function drawStick(g: G, x: number, y: number, k: number, rot: number) { g.save(); g.translate(x, y); g.rotate(rot); g.scale(k, k); g.strokeStyle = '#6b4327'; g.lineCap = 'round'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(10, -3, 20, -1); g.stroke(); g.lineWidth = 1.4; g.beginPath(); g.moveTo(14, -2); g.lineTo(19, -8); g.moveTo(16, -1.6); g.lineTo(22, 4); g.stroke(); g.restore(); }

export function Snowballs() {
  const light = useResolvedTheme() === 'light'; const lightRef = useRef(light); lightRef.current = light; const canvas = useRef<HTMLCanvasElement>(null), grab = useRef<HTMLButtonElement>(null); const [said, setSaid] = useState('');
  const api = useRef<{ press(x: number, y: number): void; move(x: number, y: number): void; release(): void; add(r: number): void } | null>(null);
  useEffect(() => {
    const c = canvas.current, btn = grab.current, bar = btn?.parentElement, g = c?.getContext('2d'); if (!c || !btn || !bar || !g) return;
    let W = 0, H = 0, raf = 0, last = 0, awake = 0; const calm = () => memory.settings.reducedMotion || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    let held: { x: number; y: number; r: number; rot: number; seed: number; lx: number } | null = null; let fly: { x0: number; y0: number; t: number; b: Ball; rot: number } | null = null;
    let touched = -1e9; let squash = 0, sway = 0, swayV = 0, phase = 0, doom = -1; const loose: Loose[] = [], bits: Bit[] = [], things: Thing[] = []; let drift: Drift | null = null, rest = 0; let box = bar.getBoundingClientRect();
    const floor = () => box.top - 1, home = () => box.left + 34 + kept.at * (box.width - 68), room = () => Math.max(90, box.top - 78);
    const fit = () => { const d = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; c.width = Math.round(W * d); c.height = Math.round(H * d); g.setTransform(d, 0, 0, d, 0, 0); box = bar.getBoundingClientRect(); };
    const wake = () => { awake = performance.now(); if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    const tell = (n: number) => setSaid(n === 1 ? '1 snowball' : `${n} snowballs${n === MAX_BALLS ? '. That is the tallest snowman there is' : ''}`);
    const puff = (x: number, y: number, n: number, v: number) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.3; bits.push({ x, y, vx: Math.cos(a) * v * Math.random(), vy: -Math.abs(Math.sin(a)) * v * Math.random(), r: 0.8 + Math.random() * 1.7, area: 0, life: 0.7 }); } };
    /** a ball breaks into loose snow */
    const burst = (b: Loose) => { b.gone = true; const n = Math.round(9 + b.r * 0.9), area = snowIn([b]) / n; for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, d = Math.sqrt(Math.random()) * b.r; bits.push({ x: b.x + Math.cos(a) * d, y: b.y + Math.sin(a) * d, vx: b.vx * 0.45 + Math.cos(a) * 70 * Math.random(), vy: Math.min(0, -b.vy * 0.18) + Math.sin(a) * 60 * Math.random() - 30, r: 1.4 + Math.random() * Math.min(5.5, b.r * 0.2), area, life: 9 }); } };
    const place = (b: Ball) => {
      const s = stand([...kept.balls, b], room()); kept.balls.push(b); squash = 1; swayV += (Math.random() - 0.5) * 0.02 * kept.balls.length; const p = s.at[s.at.length - 1]; puff(home(), floor() - p.y + p.r, 7, 70);
      if (kept.balls.length > MAX_BALLS) { setSaid('One too many: the snowman falls into a big pile of snow'); doom = 0.22; } else tell(kept.balls.length);
    };
    const fall = () => {
      doom = -1; const s = stand(kept.balls, room()), x = home(), dir = Math.random() < 0.5 ? -1 : 1, n = kept.balls.length; if (drift && drift.peak < 1) drift = null; drift ??= new Drift(box.left + 14, box.width - 28); rest = 0;
      if (calm()) { for (const [i, p] of s.at.entries()) drift.add(x + dir * i * 5, snowIn([p]), 26); while (drift.settle(20)) { /* until it lies still */ } kept.balls = []; return; }
      s.at.forEach((p, i) => { const up = i / n; loose.push({ x: x + Math.sin(sway * i) * p.r, y: floor() - p.y, vx: dir * (26 + 150 * up * up) + (Math.random() - 0.5) * 70, vy: -50 * up * Math.random(), r: p.r, rot: 0, vr: dir * (1 + 3 * up), seed: kept.balls[i].seed, age: 0 }); });
      const top = s.at[s.at.length - 1], hk = Math.max(0.35, top.r / 15); things.push({ kind: 'hat', x, y: floor() - top.y - top.r, vx: dir * 130, vy: -170, rot: 0, vr: dir * 5, k: hk }, { kind: 'carrot', x, y: floor() - top.y, vx: dir * 190, vy: -110, rot: 0, vr: 9, k: hk }, { kind: 'stick', x: x - 20, y: floor() - (s.at[s.at.length - 2]?.y ?? 0), vx: -90, vy: -120, rot: 0.4, vr: -5, k: hk }, { kind: 'stick', x: x + 20, y: floor() - (s.at[s.at.length - 2]?.y ?? 0), vx: 110, vy: -140, rot: -0.6, vr: 6, k: hk });
      kept.balls = [];
    };
    const ground = (x: number) => (x > box.left + 14 && x < box.right - 14 ? floor() - (drift?.at(x) ?? 0) : H + 80);
    const paintMan = () => {
      const L = lightRef.current, n = kept.balls.length; if (!n) return; const s = stand(kept.balls, room()), x0 = home(); const pts = s.at.map((p, i) => { const lean = Math.sin(sway) * p.y * (0.4 + 0.6 * (i / Math.max(1, n - 1))); return { x: x0 + lean + (rand(kept.balls[i].seed) - 0.5) * p.r * 0.12, y: floor() - p.y, r: p.r }; });
      const sq = 1 - 0.13 * squash; pts.forEach((p, i) => { const b = kept.balls[i]; const f = i >= n - 2 ? sq : 1 - 0.04 * squash; drawBall(g, p.x, p.y + p.r * (1 - f), p.r, b.seed, b.seed, L, 1 + (1 - f) * 0.8, f); });
      if (n < 2) return; const h = pts[n - 1], b = pts[n - 2], k = h.r / 15; const y = h.y + h.r * (1 - sq);
      // arms, scarf and buttons on the ball below the head
      drawStick(g, b.x + b.r * 0.86, b.y - b.r * 0.25, Math.max(0.45, b.r / 20), -0.5 + sway * 2); g.save(); g.translate(b.x - b.r * 0.86, b.y - b.r * 0.25); g.scale(-1, 1); drawStick(g, 0, 0, Math.max(0.45, b.r / 20), -0.35 - sway * 2); g.restore();
      const nx = (h.x + b.x) / 2, ny = y + h.r * 0.84, nw = Math.min(h.r, b.r) * 0.82; g.strokeStyle = '#d8394d'; g.lineCap = 'round'; g.lineWidth = Math.max(2.4, nw * 0.34); g.beginPath(); g.moveTo(nx - nw, ny - nw * 0.1); g.quadraticCurveTo(nx, ny + nw * 0.32, nx + nw, ny - nw * 0.1); g.stroke(); g.beginPath(); g.moveTo(nx + nw * 0.5, ny + nw * 0.1); g.lineTo(nx + nw * 0.66, ny + nw * 0.95); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = Math.max(0.8, nw * 0.07); g.beginPath(); g.moveTo(nx + nw * 0.44, ny + nw * 0.72); g.lineTo(nx + nw * 0.8, ny + nw * 0.66); g.stroke();
      g.fillStyle = '#20293a'; for (const u of [0.12, 0.52]) { g.beginPath(); g.arc(b.x, b.y + b.r * u, Math.max(1.1, b.r * 0.075), 0, 6.3); g.fill(); }
      // the face
      for (const e of [-1, 1]) { g.fillStyle = '#1b2333'; g.beginPath(); g.ellipse(h.x + e * h.r * 0.34, y - h.r * 0.14, h.r * 0.095, h.r * 0.125, 0, 0, 6.3); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(h.x + e * h.r * 0.34 - h.r * 0.03, y - h.r * 0.18, h.r * 0.035, 0, 6.3); g.fill(); g.fillStyle = 'rgba(255,120,150,.32)'; g.beginPath(); g.ellipse(h.x + e * h.r * 0.52, y + h.r * 0.16, h.r * 0.13, h.r * 0.085, 0, 0, 6.3); g.fill(); }
      g.strokeStyle = '#1b2333'; g.lineWidth = Math.max(1, h.r * 0.07); g.beginPath(); g.arc(h.x, y + h.r * 0.16, h.r * 0.34, 0.35, Math.PI - 0.35); g.stroke(); drawCarrot(g, h.x, y + h.r * 0.06, k * 0.8, 0.08); drawHat(g, h.x, y - h.r * 0.62, k * 0.98, 0.1 + sway);
    };
    const paintDrift = () => {
      if (!drift || drift.peak < 0.4) return; const L = lightRef.current, d = drift, y0 = floor() + 5, soft = d.soft(), n = soft.length; const P = (i: number): [number, number] => [d.left + i * d.step, floor() + 4 - soft[i]];
      g.save(); g.shadowColor = L ? 'rgba(70,110,165,.4)' : 'rgba(0,10,40,.55)'; g.shadowBlur = 8; g.beginPath(); g.moveTo(d.left, y0); for (let i = 0; i < n; i++) { const [x, y] = P(i); if (i) { const [px, py] = P(i - 1); g.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2); } else g.lineTo(x, y); } g.lineTo(d.left + d.width, y0); g.closePath(); const s = g.createLinearGradient(0, floor() - d.peak, 0, y0); s.addColorStop(0, '#ffffff'); s.addColorStop(0.55, L ? '#eef5fc' : '#e6effb'); s.addColorStop(1, L ? '#c6d9ee' : '#a9c3e6'); g.fillStyle = s; g.fill(); g.restore();
      for (let i = 0; i < 90; i++) { const u = rand(i * 3.1), x = d.left + u * d.width, h = d.at(x); if (h < 4) continue; const y = floor() + 3 - h * rand(i * 5.7 + 1) * 0.92; g.fillStyle = i % 2 ? 'rgba(120,155,205,.25)' : 'rgba(255,255,255,.95)'; g.beginPath(); g.ellipse(x, y, 1.6 + rand(i) * 1.6, 1 + rand(i), 0, 0, 6.3); g.fill(); }
    };
    function frame(now: number) {
      raf = 0; let left = Math.min(0.24, (now - last) / 1000); last = now; box = bar!.getBoundingClientRect(); const L = lightRef.current;
      let busy = false; do { const dt = Math.min(0.03, left); left -= dt; busy = advance(dt); } while (left > 0.002);   // slow computers take several small steps per picture
      paint(L); if (busy) awake = now; if (now - awake < 200) raf = requestAnimationFrame(frame);
    }
    function advance(dt: number): boolean {
      let busy = false;
      if (held) { held.r = Math.min(MAX_R, held.r + GROW * dt); busy = true; }
      if (fly) { fly.t += dt / (calm() ? 0.001 : 0.42); if (fly.t >= 1) { const b = fly.b; fly = null; place(b); } busy = true; }
      if (doom >= 0) { doom -= dt; swayV += dt * 0.9 * (sway >= 0 ? 1 : -1); if (doom < 0) fall(); busy = true; }
      // a tall snowman sways
      const n = kept.balls.length; if (n && !calm()) { phase += dt; swayV += (-sway * 46 - swayV * 2.6) * dt; sway += swayV * dt; const tall = Math.max(0, n - 5) * 0.0022; sway += Math.sin(phase * 1.9) * tall * dt * 6; if (Math.abs(sway) + Math.abs(swayV) > 0.0012 || tall) busy = true; } else { sway = 0; swayV = 0; }
      if (squash > 0.01) { squash *= Math.exp(-dt * 9); busy = true; } else squash = 0;
      for (const b of loose) {
        b.vy += 1150 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vr * dt; b.age += dt; const gy = ground(b.x); if (b.y + b.r > gy) { if (b.vy > 330 || b.age > 0.8) burst(b); else { b.y = gy - b.r; b.vy *= -0.2; b.vx *= 0.9; } } if (b.y - b.r > H + 60) b.gone = true;
        for (const o of loose) { if (o === b || o.gone || b.gone) continue; const dx = b.x - o.x, dy = b.y - o.y, d = Math.hypot(dx, dy) || 1, m = (b.r + o.r) * 0.86; if (d < m) { const p = (m - d) / 2, ux = dx / d, uy = dy / d; b.x += ux * p; b.y += uy * p; o.x -= ux * p; o.y -= uy * p; b.vx += ux * 14; o.vx -= ux * 14; } }
      }
      for (let i = loose.length - 1; i >= 0; i--) if (loose[i].gone) loose.splice(i, 1);
      for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.vy += 900 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; const gy = ground(b.x); if (b.area && b.y > gy) { drift?.add(b.x, b.area, 7 + b.r * 1.6); bits.splice(i, 1); } else if (b.life < 0 || b.y > H + 40) bits.splice(i, 1); }
      for (const t of things) { if (t.rest) { t.y = ground(t.x) - 3; continue; } t.vy += 800 * dt; t.x += t.vx * dt; t.y += t.vy * dt; t.rot += t.vr * dt; if (t.vy > 0 && t.y > ground(t.x) - 3 && ground(t.x) < H) { if (t.vy > 160) { t.vy *= -0.25; t.vx *= 0.5; t.vr *= 0.4; } else { t.rest = true; } } }
      for (let i = things.length - 1; i >= 0; i--) if (things[i].y > H + 60) things.splice(i, 1);
      if (loose.length || bits.length || things.some((t) => !t.rest)) busy = true;
      if (drift) { if (drift.settle(5)) busy = true; if (!loose.length && !bits.length) { rest += dt; if (rest > 7) { drift.melt(1 - dt * 0.42); if (drift.peak < 0.8) { drift = null; things.length = 0; } } busy = true; } }
      return busy;
    }
    function paint(L: boolean) {
      g!.clearRect(0, 0, W, H); paintDrift(); for (const t of things) { g!.globalAlpha = drift && rest > 7 ? Math.min(1, drift.peak / 14) : 1; (t.kind === 'hat' ? drawHat : t.kind === 'carrot' ? drawCarrot : drawStick)(g!, t.x, t.y, t.k, t.rot); g!.globalAlpha = 1; }
      paintMan(); for (const b of loose) drawBall(g!, b.x, b.y, b.r, b.rot, b.seed, L); g!.fillStyle = L ? '#e9f2fc' : '#ffffff'; for (const b of bits) { g!.globalAlpha = Math.min(1, b.life * 3); g!.beginPath(); g!.arc(b.x, b.y, b.r, 0, 6.3); g!.fill(); if (L) { g!.strokeStyle = 'rgba(140,175,215,.6)'; g!.lineWidth = 0.6; g!.stroke(); } } g!.globalAlpha = 1;
      if (held) drawBall(g!, held.x, held.y, held.r, held.rot, held.seed, L);
      if (fly) { const s = stand([...kept.balls, fly.b], room()), p = s.at[s.at.length - 1], e = fly.t * fly.t * (3 - 2 * fly.t), y1 = floor() - p.y; const x = fly.x0 + (home() - fly.x0) * e, hop = Math.min(120, 40 + Math.abs(y1 - fly.y0) * 0.25); drawBall(g!, x, fly.y0 + (y1 - fly.y0) * e - Math.sin(Math.PI * fly.t) * hop, fly.b.r + (p.r - fly.b.r) * e, fly.rot + e * 2, fly.b.seed, L); }
    }
    /** a ball still on its way lands at once when the next one is started */
    const land = () => { if (fly) { const b = fly.b; fly = null; place(b); } return doom < 0 && !held; };
    api.current = {
      press(x, y) { if (!land()) return; c.style.opacity = '1'; held = { x, y: Math.min(y, floor() - MIN_R), r: MIN_R, rot: 0, seed: Math.random() * 100, lx: x }; wake(); },
      move(x, y) { if (!held) return; const dx = x - held.lx; held.lx = x; held.rot += dx / Math.max(8, held.r); if (y > floor() - held.r * 2.4) held.r = Math.min(MAX_R, held.r + Math.abs(dx) * 0.045); held.x = x; held.y = Math.min(y, floor() - held.r * 0.86); wake(); },
      release() { if (!held) return; touched = performance.now(); const h = held; held = null; if (!kept.balls.length) kept.at = Math.max(0, Math.min(1, (h.x - box.left - 34) / Math.max(1, box.width - 68))); fly = { x0: h.x, y0: h.y, t: 0, b: { r: h.r, seed: h.seed }, rot: h.rot }; wake(); },
      add(r) { if (!land()) return; fly = { x0: home(), y0: floor() - r, t: 0, b: { r, seed: Math.random() * 100 }, rot: 0 }; wake(); },
    };
    fit(); wake(); const onSize = () => { fit(); wake(); }; addEventListener('resize', onSize);
    // the type box moves when its text grows or the page changes: stay on it
    let seen = ''; const watch = setInterval(() => {
      // a longer answer behind him stays readable: he turns see-through while nobody is building
      const words = bar.closest('.talk')?.querySelector('.captions')?.textContent?.length ?? 0; c.style.opacity = words > 170 && !held && !fly && !loose.length && !bits.length && performance.now() - touched > 2500 ? '.28' : '1';
      if (!kept.balls.length && !drift) return; const r = bar.getBoundingClientRect(), k = `${r.left | 0},${r.top | 0},${r.width | 0},${lightRef.current}`; if (k !== seen) { seen = k; wake(); } }, 220);
    return () => { api.current = null; cancelAnimationFrame(raf); clearInterval(watch); removeEventListener('resize', onSize); };
  }, []);
  const down = (e: PointerEvent<HTMLButtonElement>) => { if (e.button) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); api.current?.press(e.clientX, e.clientY); };
  return <>
    <button type="button" ref={grab} className="snow-grab" aria-label="Snow: hold to roll a snowball and build a snowman" title="Hold the snow to roll a snowball" data-testid="snow-grab" onPointerDown={down} onPointerMove={(e) => api.current?.move(e.clientX, e.clientY)} onPointerUp={() => api.current?.release()} onPointerCancel={() => api.current?.release()} onContextMenu={(e) => e.preventDefault()} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) api.current?.add(14 + Math.random() * 12); } }} />
    <span className="sr-only" role="status" data-testid="snow-status">{said}</span>
    {createPortal(<canvas ref={canvas} className="snow-canvas" aria-hidden data-testid="snow-canvas" />, document.body)}
  </>;
}
