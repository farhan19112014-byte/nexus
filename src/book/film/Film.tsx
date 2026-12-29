/** Plays the film of NEXUS going into the textbook over the whole robot page. When the 3D view cannot run, or is too slow to be a
 * film, he is simply inside the book. */
import { useEffect, useRef, useState } from 'react';
import type * as T3 from 'three';
import { useResolvedTheme } from '../../themeHook';
import { usePalette } from '../../theme/usePalette';
import { loadModelBytes } from '../../character3d/Robot3D';
import { smallGpu, softwareRenderer, webglAvailable } from '../../character3d/webgl';
import { staging } from '../../character3d/staging';
import { withBase } from '../../webDemo';
import { sheetsOf } from '../worlds';
import type { World } from '../trip';
import { makeStage, type Stage, type View } from './director';
import { cutAt, cutsOf, lengthOf, SAYS, type CutId, type Film as Kind } from './script';

const tools = () => Promise.all([import('three'), import('three/examples/jsm/loaders/GLTFLoader.js'), import('three/examples/jsm/environments/RoomEnvironment.js'), loadModelBytes()]);
/** fetched when the classroom opens, so that the first trip does not wait */
export const readyFilm = () => { if (webglAvailable()) void tools().catch(() => undefined); };
const image = (src: string) => new Promise<HTMLImageElement | null>((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
interface Props { film: Kind; world: World; title: string; onStart: () => void; onEnd: () => void }
export function Film({ film, world, title, onStart, onEnd }: Props) {
  const box = useRef<HTMLDivElement>(null), gl = useRef<HTMLCanvasElement>(null); const [cut, setCut] = useState<CutId | null>(null); const skin = useResolvedTheme(), palette = usePalette(); const call = useRef({ onStart, onEnd }); call.current = { onStart, onEnd };
  useEffect(() => {
    const el = box.current, c = gl.current; if (!el || !c) return; let dead = false, raf = 0, stage: Stage | null = null; if (!webglAvailable()) { call.current.onEnd(); return; }
    staging.cover(true);   // the robot under the film rests meanwhile
    const late = setTimeout(() => { if (!stage) call.current.onEnd(); }, 14_000);
    void (async () => {
      const [[THREE, { GLTFLoader }, { RoomEnvironment }, bytes], sheets] = await Promise.all([tools(), Promise.all(sheetsOf(world).map(image))]); if (dead) return; const gltf = await new GLTFLoader().parseAsync(bytes.slice(0), withBase('/models/')); if (dead) return; const plain = softwareRenderer(), small = smallGpu();
      const st = makeStage({ THREE, model: gltf.scene as unknown as T3.Group, canvas: c, skin, palette, plain, world, title, sheets, room: (r) => { const p = new THREE.PMREMGenerator(r), t = p.fromScene(new RoomEnvironment(), 0.04).texture; p.dispose(); return t; } }); await st.warm(); if (dead) { st.dispose(); return; } stage = st;
      let level = small ? 1 : 0, pace = 16, wait = 0; st.ease(level); const view = (): View => { const w = el.clientWidth || 640, h = el.clientHeight || 360, k = plain ? Math.min(0.75, 860 / w) : Math.min(window.devicePixelRatio || 1, small ? 1.1 : 1.5, 1920 / w) * [1, 0.85, 0.72, 0.6, 0.5][level]; return { w: Math.max(2, Math.round(w * k)), h: Math.max(2, Math.round(h * k)) }; };
      // one tiny picture of every scene: whatever the graphics card has to prepare, it prepares now and not at a cut
      const tiny = { w: 64, h: 36 }; for (const id of cutsOf(film)) { st.frame(id, 1.3, 0.6, tiny); st.draw(tiny); await new Promise((r) => setTimeout(r)); if (dead) return; }
      let t0 = 0, prev = 1e12, slow = 0, shown: CutId | null = null; const total = lengthOf(film);
      const step = (now: number) => {
        if (dead) return; if (!t0) { t0 = now; call.current.onStart(); } const t = (now - t0) / 1000, at = cutAt(film, t); if (!at || t >= total) { call.current.onEnd(); return; }
        const gap = now - prev; prev = now; if (gap > 0 && gap < 1000 && !document.hidden) { pace += (Math.min(gap, 150) - pace) * 0.12; if (++wait > 14 && pace > 27 && level < 4) { level++; wait = 0; pace = 16; st.ease(level); el.dataset.quality = String(4 - level); } } if (gap > 200 && gap < 2000 && ++slow > 12) { call.current.onEnd(); return; }   // fewer than five pictures a second are not a film
        if (at.id !== shown) { shown = at.id; setCut(at.id); el.dataset.cut = at.id; } const v = view(); st.frame(at.id, at.s, at.u, v); st.draw(v); raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    })().catch(() => { if (!dead) call.current.onEnd(); });
    return () => { dead = true; clearTimeout(late); cancelAnimationFrame(raf); staging.cover(false); stage?.dispose(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const says = cut ? SAYS[cut] : undefined;
  return <div className={`film bk-film${cut ? ' on' : ''}`} ref={box} data-testid="book-film" aria-hidden>
    <canvas ref={gl} /><i className="film-lens" />{!cut && <span className="film-title"><small>Into the textbook</small>{title}</span>}<i className="film-bar" /><i className="film-bar" />{cut === 'pull' || cut === 'fall' ? <i className="bk-white" key={cut} data-at={cut} /> : null}
    {says && <span className="film-says" key={cut} style={{ '--x': `${says[1]}%`, '--y': `${says[2]}%` } as React.CSSProperties}>{says[0]}</span>}
  </div>;
}
