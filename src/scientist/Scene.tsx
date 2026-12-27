/** The rooms around NEXUS the scientist: his lab, and the spaceship at the place of a deep dive. He stands between Behind and Front. */
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { useResolvedTheme } from '../themeHook';
import { journey, PLACE_NAME, type Phase, type Place } from './journey';
import { companion, expressions, memory } from '../core/runtime';
import { Film, readyFilm } from './Film';
import { BOLTS, FILM, OUTSIDE, SAYS, flightSound, shake, shield, type Shot } from './flight';
import './scientist.css';

const pic = (n: string) => `${import.meta.env.BASE_URL}scientist/${n}`;
export const useJourney = () => useSyncExternalStore(journey.subscribe, journey.get);
type Rock = { x: number; y: number; z: number; r: number; a: number; v: number; n: number[] };
/** what is seen through the windows: stars drifting, streaming by at full speed, and then the storm */
function Stars({ phase }: { phase: Phase }) {
  const ref = useRef<HTMLCanvasElement>(null); const ph = useRef({ p: phase, at: 0 }); if (ph.current.p !== phase) ph.current = { p: phase, at: performance.now() };
  useEffect(() => {
    const c = ref.current, g = c?.getContext('2d'); if (!c || !g) return; let raf = 0, last = performance.now(), v = 0.05, storm = 0;
    const fit = () => { c.width = Math.min(1400, c.clientWidth); c.height = Math.round(c.width * (c.clientHeight / Math.max(1, c.clientWidth))); }; fit();
    const S = Array.from({ length: 420 }, () => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random() * 0.95 + 0.05, h: Math.random() }));
    const cloud = document.createElement('canvas'); cloud.width = cloud.height = 256; const k2 = cloud.getContext('2d'); if (k2) for (let i = 0; i < 26; i++) { const x = 128 + (Math.random() - 0.5) * 130, y = 128 + (Math.random() - 0.5) * 100, r = 26 + Math.random() * 46; const q = k2.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, i % 4 ? (i % 2 ? 'rgba(9,5,26,.5)' : 'rgba(34,22,84,.3)') : 'rgba(96,44,150,.2)'); q.addColorStop(1, 'transparent'); k2.fillStyle = q; k2.fillRect(0, 0, 256, 256); }
    const C = Array.from({ length: 34 }, () => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random(), r: Math.random() * 6.3 }));
    const R: Rock[] = Array.from({ length: 13 }, () => ({ x: Math.random() * 2 - 1, y: Math.random() * 1.6 - 0.8, z: Math.random(), r: 0.7 + Math.random() * 1.3, a: Math.random() * 6, v: Math.random() * 3 - 1.5, n: Array.from({ length: 9 }, () => 0.72 + Math.random() * 0.4) }));
    let bolt: { p: [number, number][][]; t: number } | null = null, struck = -1;
    const strike = (w: number, h: number) => { const x0 = w * (0.12 + Math.random() * 0.3); const main: [number, number][] = [[x0, -10]]; const p = [main]; let x = x0, y = -10; while (y < h * 0.72) { y += h * (0.05 + Math.random() * 0.05); x += (Math.random() - 0.45) * w * 0.07; main.push([x, y]); if (Math.random() < 0.3) { let bx = x, by = y; const fork: [number, number][] = [[bx, by]]; for (let i = 0; i < 4; i++) { by += h * 0.045; bx += (Math.random() - 0.3) * w * 0.07; fork.push([bx, by]); } p.push(fork); } } bolt = { p, t: 0 }; };
    const step = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000); last = t; const P = ph.current.p, goal = P === 'warp' ? 1.9 : P === 'storm' ? 0.9 : 0.05; v += (goal - v) * Math.min(1, dt * 2.6); storm += ((P === 'storm' ? 1 : 0) - storm) * Math.min(1, dt * 3); const w = c.width, h = c.height, cx = w / 2, cy = h * 0.42;
      g.fillStyle = storm > 0.3 ? `rgba(4,2,14,.75)` : `rgba(4,6,22,${v > 0.5 ? 0.42 : 1})`; g.fillRect(0, 0, w, h); g.lineCap = 'round';
      for (const s of S) {
        const z0 = s.z; s.z -= v * dt; if (s.z < 0.03) { s.z = 1; s.x = Math.random() * 2 - 1; s.y = Math.random() * 2 - 1; continue; }
        const k = 1 / s.z, k0 = 1 / Math.min(1, z0 + v * 0.03); g.strokeStyle = s.h < 0.25 ? '#9fd8ff' : s.h < 0.4 ? '#ffc7ee' : '#ffffff'; g.globalAlpha = Math.min(1, 1.25 - s.z) * (1 - storm * 0.6); g.lineWidth = Math.min(4, 0.9 * k * 0.6);
        g.beginPath(); g.moveTo(cx + s.x * k0 * w * 0.3, cy + s.y * k0 * w * 0.3); g.lineTo(cx + s.x * k * w * 0.3 + 0.6, cy + s.y * k * w * 0.3); g.stroke();
      }
      if (storm > 0.02) {
        for (const q of C) { q.z -= dt * 0.75; if (q.z < 0.05) { q.z = 1; q.x = Math.random() * 2 - 1; q.y = Math.random() * 2 - 1; } const k = 0.5 / q.z, d = w * 0.55 * k; g.globalAlpha = storm * Math.min(1, (1 - q.z) * 2.4) * Math.min(1, q.z * 5); g.save(); g.translate(cx + q.x * w * 0.5 * k, cy + q.y * h * 0.55 * k); g.rotate(q.r + t / 9000); g.drawImage(cloud, -d / 2, -d / 2, d, d); g.restore(); }
        for (const r of R) { r.z -= dt * 0.62; r.a += r.v * dt; if (r.z < 0.06) { r.z = 1; r.x = Math.random() * 2 - 1; r.y = Math.random() * 1.6 - 0.8; } const k = 0.22 / r.z, d = w * 0.05 * r.r * k, x = cx + r.x * w * 1.5 * k, y = cy + r.y * h * 1.6 * k; g.globalAlpha = storm * Math.min(1, (1 - r.z) * 4); const f = g.createLinearGradient(x - d, y - d, x + d, y + d); f.addColorStop(0, '#b9aedb'); f.addColorStop(0.45, '#574a78'); f.addColorStop(1, '#120d24'); g.fillStyle = f; g.beginPath(); r.n.forEach((m, i) => { const a = r.a + (i / r.n.length) * 6.283; g.lineTo(x + Math.cos(a) * d * m, y + Math.sin(a) * d * m); }); g.closePath(); g.fill(); }
        const u = (performance.now() - ph.current.at) / FILM.storm; const n = P === 'storm' ? BOLTS.filter((b) => u > b).length - 1 : struck; if (n > struck) { struck = n; strike(w, h); } if (P !== 'storm') struck = -1;
        if (bolt) { bolt.t += dt; const a = Math.max(0, 1 - bolt.t / 0.55); if (!a) bolt = null; else { g.globalAlpha = a ** 4 * 0.38; g.fillStyle = '#cfc4ff'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'lighter'; for (const [lw, col, al] of [[26, '#6a3dff', 0.3], [10, '#b79dff', 0.6], [3.6, '#ffffff', 1]] as [number, string, number][]) { g.strokeStyle = col; g.globalAlpha = a * al; bolt.p.forEach((q, i) => { g.lineWidth = lw * (i ? 0.5 : 1) * (w / 1400); g.beginPath(); q.forEach(([x, y], j) => (j ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }); } g.globalCompositeOperation = 'source-over'; } }
      }
      g.globalAlpha = 1; raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step); const ro = new ResizeObserver(fit); ro.observe(c); return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);
  return <canvas className="sc-stars" ref={ref} />;
}
/** the light each place throws on him */
const LIGHT: Record<Place, string> = { moon: '#cfd9ea', planet: '#ffb27a', ocean: '#4fd0ff', cell: '#ff7ab8', neurons: '#7fb4ff', atoms: '#8fb0ff', dna: '#6fc3ff', volcano: '#ff6a1f', forest: '#b9f0a0', temple: '#ffd38f', circuit: '#5fe0ff', blackhole: '#ffb36a', sun: '#ffb13b', galaxy: '#b9a5ff', earth: '#7fc0ff' };
type Mote = { x: number; y: number; s: number; v: number; p: number; h: number };
/** what floats in the air: dust in the lab's light, embers, bubbles, sand, stardust */
const AIR: Partial<Record<Place | 'lab', { n: number; up: number; side: number; size: number; colors: string[]; ring?: boolean; glow?: boolean }>> = {
  lab: { n: 26, up: 0.008, side: 0.01, size: 1.5, colors: ['#fff3d0', '#ffffff'] }, volcano: { n: 70, up: 0.12, side: 0.05, size: 2.4, colors: ['#ffd27a', '#ff8a2b', '#ff5a1f'], glow: true }, ocean: { n: 46, up: 0.07, side: 0.012, size: 4.4, colors: ['#e8fbff'], ring: true },
  cell: { n: 40, up: 0.012, side: 0.02, size: 3.4, colors: ['#ffd9ec', '#ffc06a'] }, forest: { n: 34, up: 0.014, side: 0.03, size: 2.2, colors: ['#fff6b8', '#ffffff'], glow: true }, temple: { n: 60, up: 0.004, side: 0.11, size: 1.5, colors: ['#ffe9c2', '#f4cf95'] },
  neurons: { n: 46, up: 0.02, side: 0.05, size: 2, colors: ['#9fe8ff', '#ff9fd0'], glow: true }, atoms: { n: 40, up: 0.02, side: 0.03, size: 2, colors: ['#bfe0ff', '#ffc7ee'], glow: true }, dna: { n: 40, up: 0.02, side: 0.02, size: 2.2, colors: ['#d8f1ff'], glow: true }, circuit: { n: 46, up: 0.06, side: 0, size: 1.8, colors: ['#5ff0ff', '#ff7ad1', '#ffd36a'], glow: true },
  sun: { n: 60, up: 0.05, side: 0.05, size: 2.2, colors: ['#ffe2a0', '#ffab45'], glow: true }, blackhole: { n: 46, up: 0.01, side: -0.06, size: 1.6, colors: ['#ffd9a8', '#cfe6ff'], glow: true }, moon: { n: 18, up: 0.003, side: 0.006, size: 1.3, colors: ['#e8eef8'] },
};
function Air({ of }: { of: Place | 'lab' }) {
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
export function Behind({ onShip }: { onShip: (aboard: boolean, flying: boolean) => void }) {
  const j = useJourney(); const dark = useResolvedTheme() === 'dark'; const [there, setThere] = useState<Place | null>(null);
  // the view is fetched while the ship is flying
  useEffect(() => { if (j.at !== 'ship') return; const im = new Image(); im.onload = () => setThere(j.place); im.src = pic(`d-${j.place}.jpg`); }, [j.at, j.place]);
  const aboard = j.at === 'ship', flying = aboard && j.phase !== 'here'; useEffect(() => { onShip(aboard, flying); return () => onShip(false, false); }, [aboard, flying, onShip]); useEffect(readyFilm, []);
  // while the film runs the voice waits, and the ship can be heard (when spoken replies or sounds are on)
  useEffect(() => { if (!flying) return; const s = memory.settings; const quiet = s.quietMode || !(s.voiceOutput || s.sounds); const stop = quiet ? null : flightSound(s.speechVolume, journey.get().phase as Shot); return () => { stop?.(); companion.holdSpeech(false); }; }, [flying]);
  // the cabin shakes, and he does not like it
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (j.at !== 'ship' || j.phase === 'here') return; const face: Partial<Record<Phase, [string, number]>> = { warp: ['excited', 0.8], storm: ['concerned', 1], landing: ['happy', 1] }; const f = face[j.phase]; if (f) expressions.set('reaction', f[0], f[1], FILM[j.phase] / 1000 + 0.3); const startled = j.phase === 'storm' ? BOLTS.flatMap((b) => [setTimeout(() => expressions.set('reaction', 'surprised', 1, 1), b * FILM.storm), setTimeout(() => expressions.set('reaction', 'concerned', 1, FILM.storm / 1000), b * FILM.storm + 620)]) : [];
    const el = root.current?.closest<HTMLElement>('.robot-view'); if (!el) return; const shot = j.phase; let raf = 0; const t0 = performance.now();
    const step = (now: number) => { const k = shake(shot, Math.min(1, (now - t0) / FILM[shot])) * el.clientWidth * 0.011; const n = (q: number) => Math.sin(now / (31 + q * 7) + q * 2) * 0.6 + Math.sin(now / (17 + q * 5) + q) * 0.4; el.style.setProperty('--shx', `${(n(0) * k).toFixed(1)}px`); el.style.setProperty('--shy', `${(n(1) * k * (shot === 'landing' ? 1.8 : 1)).toFixed(1)}px`); el.style.setProperty('--shr', `${(n(2) * k * 0.09).toFixed(2)}deg`); raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => { cancelAnimationFrame(raf); startled.forEach(clearTimeout); for (const v of ['--shx', '--shy', '--shr']) el.style.removeProperty(v); };
  }, [j.at, j.phase]);
  const arrived = j.phase === 'here' || j.phase === 'landing';
  return (
    <div ref={root} className={`sci-behind at-${j.at} ph-${j.phase}`} data-testid="scientist-scene" data-at={j.at} data-phase={j.phase} data-place={j.at === 'ship' ? j.place : ''} aria-hidden>
      <img className="sc-lab" src={pic(dark ? 'lab-night.jpg' : 'lab-day.jpg')} alt="" />{j.at === 'lab' && <Air of="lab" />}
      {j.at === 'ship' && <div className="sc-ship">{(!arrived || there !== j.place) && <Stars phase={j.phase} />}{arrived && there === j.place && <img className="sc-view" key={j.place} src={pic(`d-${j.place}.jpg`)} alt="" />}{arrived && there === j.place && <Air key={`air-${j.place}`} of={j.place} />}<img className="sc-hull" src={pic('hull.webp')} alt="" /><img className="sc-seat" src={pic('seat.webp')} alt="" /></div>}
      <i className="sc-flash" key={`${j.at}${j.phase}`} />
    </div>
  );
}
export function Front() {
  const j = useJourney(); const ship = j.at === 'ship', flying = ship && j.phase !== 'here'; const says = flying ? SAYS[j.phase as Shot] : undefined;
  useEffect(() => { if (!flying) return; const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); journey.skip(); } }; addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true); }, [flying]);
  return (<>
    <i className="sc-light" style={{ '--glow': ship ? (j.phase === 'warp' ? '#7fc4ff' : LIGHT[j.place]) : '#ffdca0' } as CSSProperties} aria-hidden />
    <div className={`sci-front at-${j.at}`} aria-hidden>
      <picture><source media="(max-width: 899px)" srcSet={pic(ship ? 'console-m.webp' : 'table-m.webp')} /><img key={j.at} src={pic(ship ? 'console.webp' : 'table.webp')} alt="" /></picture>
      <i className="sc-fill" /><i className="sc-shade" />
      {ship && j.phase === 'here' && <span className="sc-place" key={j.place}>Arrived: {PLACE_NAME[j.place]}</span>}
    </div>
    {says?.alert && <Alert label={says.alert} />}
    {j.phase === 'storm' && ship && <i className="sc-alarm" aria-hidden />}
    {says && <span className="sc-says" key={j.phase} aria-hidden>{says.bubble}</span>}
    {flying && OUTSIDE(j.phase) && <Film key={j.phase} shot={j.phase as 'boarding' | 'entry'} place={j.place} light={LIGHT[j.place]} />}
    {flying && <div className="film-bars" aria-hidden><i /><i />{j.phase === 'boarding' && <span><small>Deep dive</small>{PLACE_NAME[j.place].replace(/^the inside of /, 'Inside ').replace(/^./, (x) => x.toUpperCase())}</span>}</div>}
    {flying && <button type="button" className="film-skip" onClick={() => journey.skip()} data-testid="skip-flight">Skip</button>}
    <span className="sr-only" role="status">{flying ? `Flying to ${PLACE_NAME[j.place]}` : ship ? `Arrived: ${PLACE_NAME[j.place]}` : ''}</span>
  </>);
}
/** the ship's warning, with its shield going down */
function Alert({ label }: { label: string }) {
  const n = useRef<HTMLElement>(null), bar = useRef<HTMLElement>(null);
  useEffect(() => { const t0 = performance.now(); const t = setInterval(() => { const v = shield((performance.now() - t0) / FILM.storm); if (n.current) n.current.textContent = `Shield ${v}%`; if (bar.current) bar.current.style.width = `${v}%`; }, 80); return () => clearInterval(t); }, []);
  return <span className="sc-alert"><b>{label}</b><em ref={n}>Shield 100%</em><i><i ref={bar} /></i></span>;
}
