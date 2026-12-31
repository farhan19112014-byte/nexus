/** What floats in the air of a room or a place: dust in the light, embers, bubbles, sand, sparks. */
import { useEffect, useRef } from 'react';
import { memory } from '../core/runtime';
import type { RoomId } from '../rooms/space';
import type { Organ } from '../body/voyage';
import type { MindPlace } from '../mind/thought';
import type { Place } from './journey';

type Mote = { x: number; y: number; s: number; v: number; p: number; h: number };
/** what floats in the air: dust in the lab's light, embers, bubbles, sand, stardust */
const AIR: Partial<Record<Place | 'lab' | RoomId | Organ | MindPlace, { n: number; up: number; side: number; size: number; colors: string[]; ring?: boolean; glow?: boolean }>> = {
  education: { n: 26, up: 0.006, side: 0.01, size: 1.6, colors: ['#fff6dc', '#ffffff'] }, medical: { n: 16, up: 0.005, side: 0.006, size: 1.2, colors: ['#ffffff', '#c9fff8'] }, legal: { n: 34, up: 0.007, side: 0.012, size: 1.6, colors: ['#ffdf9e', '#fff1cf'] }, it: { n: 40, up: 0.05, side: 0, size: 1.7, colors: ['#5ff0ff', '#ff7ad1', '#ffb45a'], glow: true },
  blood: { n: 46, up: 0.01, side: 0.09, size: 5, colors: ['#ff5a52', '#ffd08a', '#ff8a7a'] }, heart: { n: 36, up: 0.05, side: 0.05, size: 4.4, colors: ['#ff6a5e', '#ffb09a'] }, lungs: { n: 40, up: 0.05, side: 0.01, size: 4.2, colors: ['#eafaff'], ring: true }, brain: { n: 46, up: 0.02, side: 0.05, size: 2.1, colors: ['#9fe8ff', '#fff0b0'], glow: true }, gut: { n: 36, up: 0.012, side: 0.03, size: 2.6, colors: ['#fff1c4', '#ffd98a'] },
  bone: { n: 30, up: 0.01, side: 0.02, size: 3, colors: ['#ff8a7a', '#ffe2a8'] }, kidney: { n: 40, up: -0.04, side: 0.01, size: 3, colors: ['#ffe89a', '#fff6cf'] }, eye: { n: 40, up: 0.01, side: 0.02, size: 2, colors: ['#fff0c0'], glow: true }, skin: { n: 20, up: 0.012, side: 0.01, size: 2.2, colors: ['#ffffff'] }, cells: { n: 40, up: 0.014, side: 0.03, size: 3, colors: ['#ffe9a8', '#ffd6e4'] },
  ...Object.fromEntries(([['idea', '#ffe08a'], ['wonder', '#fff6d8'], ['garden', '#ffffff'], ['count', '#ffe9a8'], ['story', '#ffe2b0'], ['art', '#ffd0f4'], ['play', '#fff3b0'], ['heart', '#ffd6e0']] as const).map(([k, c]) => [k, { n: 34, up: 0.02, side: 0.02, size: 2.2, colors: [c, '#ffffff'], glow: true }])),
  lab: { n: 26, up: 0.008, side: 0.01, size: 1.5, colors: ['#fff3d0', '#ffffff'] }, volcano: { n: 70, up: 0.12, side: 0.05, size: 2.4, colors: ['#ffd27a', '#ff8a2b', '#ff5a1f'], glow: true }, ocean: { n: 46, up: 0.07, side: 0.012, size: 4.4, colors: ['#e8fbff'], ring: true },
  cell: { n: 40, up: 0.012, side: 0.02, size: 3.4, colors: ['#ffd9ec', '#ffc06a'] }, forest: { n: 34, up: 0.014, side: 0.03, size: 2.2, colors: ['#fff6b8', '#ffffff'], glow: true }, temple: { n: 60, up: 0.004, side: 0.11, size: 1.5, colors: ['#ffe9c2', '#f4cf95'] },
  neurons: { n: 46, up: 0.02, side: 0.05, size: 2, colors: ['#9fe8ff', '#ff9fd0'], glow: true }, atoms: { n: 40, up: 0.02, side: 0.03, size: 2, colors: ['#bfe0ff', '#ffc7ee'], glow: true }, dna: { n: 40, up: 0.02, side: 0.02, size: 2.2, colors: ['#d8f1ff'], glow: true }, circuit: { n: 46, up: 0.06, side: 0, size: 1.8, colors: ['#5ff0ff', '#ff7ad1', '#ffd36a'], glow: true },
  sun: { n: 60, up: 0.05, side: 0.05, size: 2.2, colors: ['#ffe2a0', '#ffab45'], glow: true }, blackhole: { n: 46, up: 0.01, side: -0.06, size: 1.6, colors: ['#ffd9a8', '#cfe6ff'], glow: true }, moon: { n: 18, up: 0.003, side: 0.006, size: 1.3, colors: ['#e8eef8'] },
};
export function Air({ of }: { of: Place | 'lab' | RoomId | Organ | MindPlace }) {
  const ref = useRef<HTMLCanvasElement>(null); const A = AIR[of];
  useEffect(() => {
    const c = ref.current, g = c?.getContext('2d'); if (!c || !g || !A || memory.settings.reducedMotion) return; let raf = 0, last = 0;
    const fit = () => { c.width = Math.min(1200, c.clientWidth); c.height = Math.round(c.width * (c.clientHeight / Math.max(1, c.clientWidth))); }; fit();
    const M: Mote[] = Array.from({ length: A.n }, () => ({ x: Math.random(), y: Math.random(), s: 0.4 + Math.random() * 0.6, v: 0.5 + Math.random(), p: Math.random() * 6.3, h: Math.floor(Math.random() * A.colors.length) }));
    const step = (t: number) => {
      raf = requestAnimationFrame(step); if (t - last < 32) return; const dt = Math.min(0.06, (t - last) / 1000); last = t; g.clearRect(0, 0, c.width, c.height);   // 30 pictures a second are plenty
      for (const m of M) {
        m.y -= A.up * m.v * dt; m.x += (A.side * m.v + Math.sin(t / 1400 + m.p) * 0.008) * dt; if (m.y < -0.03) { m.y = 1.03; m.x = Math.random(); } if (m.x > 1.03) m.x = -0.03; if (m.x < -0.03) m.x = 1.03;
        const x = m.x * c.width, y = m.y * c.height, r = A.size * m.s * (c.width / 1200 + 0.35); g.globalAlpha = (0.35 + 0.35 * Math.sin(t / 900 + m.p * 3)) * m.s + 0.12; g.fillStyle = g.strokeStyle = A.colors[m.h];
        if (A.ring) { g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.stroke(); g.beginPath(); g.arc(x - r * 0.35, y - r * 0.35, r * 0.22, 0, 6.3); g.fill(); continue; }
        if (A.glow) { const a = g.globalAlpha; g.globalAlpha = a * 0.22; g.beginPath(); g.arc(x, y, r * 2.6, 0, 6.3); g.fill(); g.globalAlpha = a; } g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill();
      }
    };
    raf = requestAnimationFrame(step); const ro = new ResizeObserver(fit); ro.observe(c); return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [A]);
  return A ? <canvas className="sc-air" ref={ref} /> : null;
}
