/** The rooms around NEXUS the scientist: his lab, and the spaceship at the place of a deep dive. He stands between Behind and Front. */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useResolvedTheme } from '../themeHook';
import { journey, PLACE_NAME, type Phase, type Place } from './journey';
import './scientist.css';

const pic = (n: string) => `${import.meta.env.BASE_URL}scientist/${n}`;
export const useJourney = () => useSyncExternalStore(journey.subscribe, journey.get);
/** stars drifting past, then streaming by at full speed */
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
export function Behind({ onShip }: { onShip: (aboard: boolean) => void }) {
  const j = useJourney(); const dark = useResolvedTheme() === 'dark'; const [there, setThere] = useState<Place | null>(null);
  // the view is fetched while the ship is flying
  useEffect(() => { if (j.at !== 'ship') return; const im = new Image(); im.onload = () => setThere(j.place); im.src = pic(`d-${j.place}.jpg`); }, [j.at, j.place]);
  const aboard = j.at === 'ship'; useEffect(() => { onShip(aboard); return () => onShip(false); }, [aboard, onShip]);
  const arrived = j.phase === 'here' || j.phase === 'landing';
  return (
    <div className={`sci-behind at-${j.at} ph-${j.phase}`} data-testid="scientist-scene" data-at={j.at} data-phase={j.phase} data-place={j.at === 'ship' ? j.place : ''} aria-hidden>
      <img className="sc-lab" src={pic(dark ? 'lab-night.jpg' : 'lab-day.jpg')} alt="" />
      {j.at === 'ship' && <div className="sc-ship">{(!arrived || there !== j.place) && <Stars phase={j.phase} />}{arrived && there === j.place && <img className="sc-view" key={j.place} src={pic(`d-${j.place}.jpg`)} alt="" />}<img className="sc-hull" src={pic('hull.webp')} alt="" /><img className="sc-seat" src={pic('seat.webp')} alt="" /></div>}
      <i className="sc-flash" key={`${j.at}${j.phase}`} />
    </div>
  );
}
export function Front() {
  const j = useJourney(); const ship = j.at === 'ship';
  return (
    <div className={`sci-front at-${j.at}`} aria-hidden>
      <picture><source media="(max-width: 899px)" srcSet={pic(ship ? 'console-m.webp' : 'table-m.webp')} /><img key={j.at} src={pic(ship ? 'console.webp' : 'table.webp')} alt="" /></picture>
      <i className="sc-fill" />
      {ship && j.phase === 'here' && <span className="sc-place" key={j.place}>Arrived: {PLACE_NAME[j.place]}</span>}
    </div>
  );
}
