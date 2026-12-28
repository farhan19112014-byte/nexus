/** The rooms around NEXUS the scientist: his lab, and the spaceship at the place of a deep dive. He stands between Behind and Front. */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { useResolvedTheme } from '../themeHook';
import { journey, PLACE_NAME, type Phase, type Place } from './journey';
import { companion, memory } from '../core/runtime';
import { Cutscene, readyFilm } from './cutscene/Cutscene';
import { flightSound } from './flight';
import { Air } from './Air';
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
      {j.at === 'ship' && <div className="sc-ship">{(!arrived || there !== j.place) && <Stars phase={j.phase} />}{arrived && there === j.place && <img className="sc-view" key={j.place} src={pic(`d-${j.place}.jpg`)} alt="" />}{j.phase === 'here' && there === j.place && <Air key={`air-${j.place}`} of={j.place} />}<img className="sc-hull" src={pic('hull.webp')} alt="" /></div>}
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
