/** The rooms around NEXUS the scientist: his lab, and the spaceship at the place of a deep dive. He stands between Behind and Front. */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { useResolvedTheme } from '../themeHook';
import { journey, PLACE_NAME, type Phase, type Place } from './journey';
import { companion, memory } from '../core/runtime';
import { Cutscene, readyFilm } from './cutscene/Cutscene';
import { flightSound } from './flight';
import './scientist.css';

const pic = (n: string) => `${import.meta.env.BASE_URL}scientist/${n}`;
export const useJourney = () => useSyncExternalStore(journey.subscribe, journey.get);
/** what is seen through the windows: stars drifting, streaming by at full speed on the way home */
function Stars({ phase }: { phase: Phase }) {
  const ref = useRef<HTMLCanvasElement>(null); const ph = useRef(phase); ph.current = phase;
  useEffect(() => {
    const c = ref.current, g = c?.getContext('2d'); if (!c || !g) return; let raf = 0, last = performance.now(), v = 0.05;
    const fit = () => { c.width = Math.min(1400, c.clientWidth); c.height = Math.round(c.width * (c.clientHeight / Math.max(1, c.clientWidth))); }; fit();
    const S = Array.from({ length: 420 }, () => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random() * 0.95 + 0.05, h: Math.random() }));
    const step = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000); last = t; const goal = ph.current === 'warp' ? 1.9 : 0.05; v += (goal - v) * Math.min(1, dt * 2.6); const w = c.width, h = c.height, cx = w / 2, cy = h * 0.42;
      g.fillStyle = `rgba(4,6,22,${v > 0.5 ? 0.42 : 1})`; g.fillRect(0, 0, w, h); g.lineCap = 'round';
      for (const s of S) {
        const z0 = s.z; s.z -= v * dt; if (s.z < 0.03) { s.z = 1; s.x = Math.random() * 2 - 1; s.y = Math.random() * 2 - 1; continue; }
        const k = 1 / s.z, k0 = 1 / Math.min(1, z0 + v * 0.03); g.strokeStyle = s.h < 0.25 ? '#9fd8ff' : s.h < 0.4 ? '#ffc7ee' : '#ffffff'; g.globalAlpha = Math.min(1, 1.25 - s.z); g.lineWidth = Math.min(4, 0.9 * k * 0.6);
        g.beginPath(); g.moveTo(cx + s.x * k0 * w * 0.3, cy + s.y * k0 * w * 0.3); g.lineTo(cx + s.x * k * w * 0.3 + 0.6, cy + s.y * k * w * 0.3); g.stroke();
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
  useEffect(() => { if (flying) return () => companion.holdSpeech(false); }, [flying]);   // the voice waits for the end of the film
  const arrived = j.phase !== 'warp';
  return (
    <div className={`sci-behind at-${j.at} ph-${j.phase}`} data-testid="scientist-scene" data-at={j.at} data-phase={j.phase} data-place={j.at === 'ship' ? j.place : ''} aria-hidden>
      <img className="sc-lab" src={pic(dark ? 'lab-night.jpg' : 'lab-day.jpg')} alt="" />{j.at === 'lab' && <Air of="lab" />}
      {j.at === 'ship' && <div className="sc-ship">{(!arrived || there !== j.place) && <Stars phase={j.phase} />}{arrived && there === j.place && <img className="sc-view" key={j.place} src={pic(`d-${j.place}.jpg`)} alt="" />}{j.phase === 'here' && there === j.place && <Air key={`air-${j.place}`} of={j.place} />}<img className="sc-hull" src={pic('hull.webp')} alt="" /><img className="sc-seat" src={pic('seat.webp')} alt="" /></div>}
      <i className="sc-flash" key={`${j.at}${j.phase}`} />
    </div>
  );
}
export function Front() {
  const j = useJourney(); const ship = j.at === 'ship', flying = ship && j.phase !== 'here', film = ship && j.phase === 'film'; const [, again] = useState(0);
  // the last picture of the film melts into the page
  const show = useRef<{ id: number; film: typeof j.film; place: Place } | null>(null); if (film && !show.current) show.current = { id: Date.now(), film: j.film, place: j.place }; useEffect(() => { if (film || !show.current) return; const t = setTimeout(() => { show.current = null; again((n) => n + 1); }, 700); return () => clearTimeout(t); }, [film]);
  const sound = useRef<(() => void) | null>(null); const start = useCallback(() => { const s = memory.settings; if (!s.quietMode && (s.voiceOutput || s.sounds)) sound.current = flightSound(s.speechVolume, journey.get().film); }, []); useEffect(() => { if (!film) return; return () => { sound.current?.(); sound.current = null; }; }, [film]);
  useEffect(() => { if (!flying) return; const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); journey.skip(); } }; addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true); }, [flying]);
  const f = show.current;
  return (<>
    <i className="sc-light" style={{ '--glow': ship ? (j.phase === 'warp' ? '#7fc4ff' : LIGHT[j.place]) : '#ffdca0' } as CSSProperties} aria-hidden />
    <div className={`sci-front at-${j.at}`} aria-hidden>
      <picture><source media="(max-width: 899px)" srcSet={pic(ship ? 'console-m.webp' : 'table-m.webp')} /><img key={j.at} src={pic(ship ? 'console.webp' : 'table.webp')} alt="" /></picture>
      <i className="sc-fill" /><i className="sc-shade" />
      {ship && j.phase === 'here' && <span className="sc-place" key={j.place}>Arrived: {PLACE_NAME[j.place]}</span>}
    </div>
    {f && <div className={`film-wrap${film ? '' : ' over'}`} key={f.id}><Cutscene film={f.film} place={f.place} title={PLACE_NAME[f.place].replace(/^the inside of /, 'Inside ').replace(/^./, (x) => x.toUpperCase())} light={LIGHT[f.place]} onStart={start} onEnd={journey.skip} /></div>}
    {film && <button type="button" className="film-skip" onClick={() => journey.skip()} data-testid="skip-flight">Skip</button>}
    <span className="sr-only" role="status">{flying ? `Flying to ${PLACE_NAME[j.place]}` : ship ? `Arrived: ${PLACE_NAME[j.place]}` : ''}</span>
  </>);
}
