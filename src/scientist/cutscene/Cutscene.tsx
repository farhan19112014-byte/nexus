/** Plays the film of a deep dive over the whole robot page: loads the actors, then draws the cut of the moment, the comic page,
 * and what is said. When the 3D view cannot run, or is too slow to be a film, he simply arrives. */
import { useEffect, useRef, useState } from 'react';
import type * as T3 from 'three';
import { useResolvedTheme } from '../../themeHook';
import { usePalette } from '../../theme/usePalette';
import { loadModelBytes } from '../../character3d/Robot3D';
import { smallGpu, softwareRenderer, webglAvailable } from '../../character3d/webgl';
import { staging } from '../../character3d/staging';
import { withBase } from '../../webDemo';
import { makeStage, type Stage, type View } from './director';
import { Page, readyLetters } from './panels';
import { cutAt, lengthOf, SAYS, shield, WARNS, type CutId, type Film } from './script';

const pic = (n: string) => `${import.meta.env.BASE_URL}scientist/${n}`; const image = (n: string) => new Promise<HTMLImageElement | null>((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = pic(n); });
const tools = () => Promise.all([import('three'), import('three/examples/jsm/loaders/GLTFLoader.js'), import('three/examples/jsm/environments/RoomEnvironment.js'), loadModelBytes()]);
/** fetched when the lab opens, so that the first take-off does not wait */
export const readyFilm = () => { if (!webglAvailable()) return; void tools().catch(() => undefined); void readyLetters(); void image('d-earth.jpg'); };
async function cast(canvas: HTMLCanvasElement, place: string, light: string, skin: 'dark' | 'light', palette: ReturnType<typeof usePalette>): Promise<Stage> {
  const [[THREE, { GLTFLoader }, { RoomEnvironment }, bytes], earth, there, desk] = await Promise.all([tools(), image('d-earth.jpg'), image(`d-${place}.jpg`), canvas.clientWidth >= 900 ? image('console.webp') : null, readyLetters()]).then(([a, b, c, d]) => [a, b, c, d] as const);
  const gltf = await new GLTFLoader().parseAsync(bytes.slice(0), withBase('/models/')); const model = gltf.scene as unknown as T3.Group;
  return makeStage({ THREE, model, canvas, skin, palette, light, plain: softwareRenderer(), pictures: { earth, there, desk }, room: (r) => { const p = new THREE.PMREMGenerator(r), t = p.fromScene(new RoomEnvironment(), 0.04).texture; p.dispose(); return t; } });
}

interface Props { film: Film; place: string; title: string; light: string; onStart: () => void; onEnd: () => void }
export function Cutscene({ film, place, title, light, onStart, onEnd }: Props) {
  const box = useRef<HTMLDivElement>(null), gl = useRef<HTMLCanvasElement>(null), page = useRef<HTMLCanvasElement>(null), gauge = useRef<HTMLElement>(null), bar = useRef<HTMLElement>(null); const [cut, setCut] = useState<CutId | null>(null);
  const skin = useResolvedTheme(), palette = usePalette(); const call = useRef({ onStart, onEnd }); call.current = { onStart, onEnd };
  useEffect(() => {
    const el = box.current, c = gl.current, p = page.current; if (!el || !c || !p) return; let dead = false, raf = 0, stage: Stage | null = null; if (!webglAvailable()) { call.current.onEnd(); return; }
    staging.cover(true);   // the robot under the film rests meanwhile
    const late = setTimeout(() => { if (!stage) call.current.onEnd(); }, 14_000);
    void (async () => {
      const st = await cast(c, place, light, skin, palette); if (dead) { st.dispose(); return; } await st.warm(); if (dead) { st.dispose(); return; } stage = st; const comic = new Page(st); const g = p.getContext('2d'); const plain = softwareRenderer();
      const small = smallGpu(); let level = small ? 1 : 0, pace = 16, wait = 0; st.ease(level);   // too slow: first without the glow, then with fewer dots
      const view = (): View => { const w = el.clientWidth || 640, h = el.clientHeight || 360, k = plain ? Math.min(0.75, 860 / w) : Math.min(window.devicePixelRatio || 1, small ? 1.1 : 1.5, 1920 / w) * [1, 1, 0.8, 0.62, 0.5][level]; return { w: Math.max(2, Math.round(w * k)), h: Math.max(2, Math.round(h * k)) }; };
// one tiny picture of every kind of scene: whatever the graphics card has to prepare, it prepares now and not at a cut
      const tiny = { w: 64, h: 36 }; for (const id of (film === 'full' ? ['walk', 'cockpit', 'liftoff', 'flyby', 'bolts', 'wrestle', 'burn', 'crash', 'floor', 'clean', 'ready'] : ['flyby', 'jump', 'bolts', 'burn', 'crash']) as CutId[]) { st.frame(id, 0.6, 0.5, tiny); st.draw(tiny); await new Promise((r) => setTimeout(r)); if (dead) return; } if (film === 'full') { st.frame('panels', 0, 0, tiny, 3); st.ink(tiny); }
      let t0 = 0, prev = 1e12, slow = 0, shown: CutId | null = null; const total = lengthOf(film);
      const step = (now: number) => {
        if (dead) return; if (!t0) { t0 = now; call.current.onStart(); } const t = (now - t0) / 1000, at = cutAt(film, t); if (!at || t >= total) { call.current.onEnd(); return; } const gap = now - prev; prev = now; if (gap > 0 && gap < 1000 && !document.hidden) { pace += (Math.min(gap, 150) - pace) * 0.12; if (++wait > 14 && pace > 27 && level < 4) { level++; wait = 0; pace = 16; st.ease(level); el.dataset.quality = String(4 - level); } } if (gap > 200 && gap < 2000 && ++slow > 12) { call.current.onEnd(); return; }   // fewer than five pictures a second are not a film (a longer gap: he looked at another tab)
        const v = view(); if (at.id !== shown) { shown = at.id; setCut(at.id); el.dataset.cut = at.id; }
        if (at.id === 'panels' && g) { if (p.width !== v.w || p.height !== v.h) { p.width = v.w; p.height = v.h; } comic.draw(g, v.w, v.h, at.s); p.style.visibility = 'visible'; } else { p.style.visibility = 'hidden'; st.frame(at.id, at.s, at.u, v); st.draw(v); }
        if (WARNS.includes(at.id)) { const s = shield(at.id, at.u); if (gauge.current) gauge.current.textContent = `Shield ${s}%`; if (bar.current) bar.current.style.width = `${s}%`; }
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    })().catch(() => { if (!dead) call.current.onEnd(); });
    return () => { dead = true; clearTimeout(late); cancelAnimationFrame(raf); staging.cover(false); stage?.dispose(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const says = cut ? SAYS[cut] : undefined; const comic = cut === 'panels';
  return (
    <div className={`film${cut ? ' on' : ''}${comic ? ' comic' : ''}`} ref={box} data-testid="film" aria-hidden>
      <canvas ref={gl} /><canvas className="film-page" ref={page} /><i className="film-lens" />
      {(!cut || cut === 'walk' || (film === 'short' && cut === 'flyby')) && <span className="film-title"><small>Deep dive</small>{title}</span>}
      <i className="film-bar" /><i className="film-bar" />
      {cut && WARNS.includes(cut) && <span className="film-warn"><b>Turbulence</b><em ref={gauge}>Shield 100%</em><i><i ref={bar} /></i></span>}
      {says && <span className="film-says" key={cut} style={{ '--x': `${says[1]}%`, '--y': `${says[2]}%` } as React.CSSProperties}>{says[0]}</span>}
    </div>
  );
}
