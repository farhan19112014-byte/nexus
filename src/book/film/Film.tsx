/** Plays a film of NEXUS going somewhere (the textbook, the body) over the whole robot page. When the 3D view cannot run, or is too
 * slow to be a film, he is simply there. */
import { useEffect, useRef, useState } from 'react';
import type * as T3 from 'three';
import { useResolvedTheme } from '../../themeHook';
import { usePalette } from '../../theme/usePalette';
import { loadModelBytes } from '../../character3d/Robot3D';
import { smallGpu, softwareRenderer, webglAvailable } from '../../character3d/webgl';
import { staging } from '../../character3d/staging';
import { withBase } from '../../webDemo';
import type { Palette } from '../../theme/palette';
import { Page, readyLetters, type Press, type Sheet } from '../../scientist/cutscene/panels';

const tools = () => Promise.all([import('three'), import('three/examples/jsm/loaders/GLTFLoader.js'), import('three/examples/jsm/environments/RoomEnvironment.js'), loadModelBytes()]);
/** fetched when the classroom opens, so that the first trip does not wait */
export const readyFilm = () => { if (webglAvailable()) void tools().catch(() => undefined); };
/** a film: its cuts, what is said in them, and who draws it */
export interface View { w: number; h: number }
export interface Drawn { frame: (id: string, s: number, u: number, v: View) => void; draw: (v: View) => void; warm: () => Promise<void>; ease: (level: number) => void; dispose: () => void; /** for films with comic pages */ ink?: (v: View) => void; canvas?: HTMLCanvasElement }
export interface Set { THREE: typeof T3; model: T3.Group; room: (r: T3.WebGLRenderer) => T3.Texture; canvas: HTMLCanvasElement; skin: 'dark' | 'light'; palette: Palette | null; plain: boolean; pictures: (HTMLImageElement | null)[] }
export interface Reel { id: string; small: string; title: string; cuts: string[]; length: number; at: (t: number) => { id: string; s: number; u: number } | null; says: Partial<Record<string, readonly [string, number, number, string?]>>; pictures: string[]; make: (set: Set) => Drawn; /** cuts with paper flying past */ white?: string[]; /** cuts that are pages of a comic */ pages?: Sheet[] }
const image = (src: string) => new Promise<HTMLImageElement | null>((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
interface Props { reel: Reel; onStart: () => void; onEnd: () => void }
export function Film({ reel, onStart, onEnd }: Props) {
  const box = useRef<HTMLDivElement>(null), gl = useRef<HTMLCanvasElement>(null), paper = useRef<HTMLCanvasElement>(null); const [cut, setCut] = useState<string | null>(null); const skin = useResolvedTheme(), palette = usePalette(); const call = useRef({ onStart, onEnd }); call.current = { onStart, onEnd };
  useEffect(() => {
    const el = box.current, c = gl.current; if (!el || !c) return; let dead = false, raf = 0, stage: Drawn | null = null; if (!webglAvailable()) { call.current.onEnd(); return; }
    staging.cover(true);   // the robot under the film rests meanwhile
    const late = setTimeout(() => { if (!stage) call.current.onEnd(); }, 14_000);
    void (async () => {
      const [[THREE, { GLTFLoader }, { RoomEnvironment }, bytes], pictures] = await Promise.all([tools(), Promise.all(reel.pictures.map(image)), reel.pages?.length ? readyLetters() : null]); if (dead) return; const gltf = await new GLTFLoader().parseAsync(bytes.slice(0), withBase('/models/')); if (dead) return; const plain = softwareRenderer(), small = smallGpu();
      const st = reel.make({ THREE, model: gltf.scene as unknown as T3.Group, canvas: c, skin, palette, plain, pictures, room: (r) => { const p = new THREE.PMREMGenerator(r), t = p.fromScene(new RoomEnvironment(), 0.04).texture; p.dispose(); return t; } }); await st.warm(); if (dead) { st.dispose(); return; } stage = st;
      let level = small ? 1 : 0, pace = 16, wait = 0; st.ease(level); const view = (): View => { const w = el.clientWidth || 640, h = el.clientHeight || 360, k = plain ? Math.min(0.75, 860 / w) : Math.min(window.devicePixelRatio || 1, small ? 1.1 : 1.5, 1920 / w) * [1, 0.85, 0.72, 0.6, 0.5][level]; return { w: Math.max(2, Math.round(w * k)), h: Math.max(2, Math.round(h * k)) }; };
      // one tiny picture of every scene: whatever the graphics card has to prepare, it prepares now and not at a cut
      const tiny = { w: 64, h: 36 }; for (const id of reel.cuts) { st.frame(id, 1.3, 0.6, tiny); st.draw(tiny); await new Promise((r) => setTimeout(r)); if (dead) return; }
      const comics = new Map((reel.pages ?? []).map((x) => [x.id, new Page(st as unknown as Press, x)])), sheet = paper.current, g2 = sheet?.getContext('2d'); if (comics.size && st.ink) { st.frame(reel.pages![0].id, 0, 0, tiny); st.ink(tiny); }
      // and one in its full size: making room for it takes a moment, which must not cost the film its beginning
      { const v = view(); if (comics.size && st.ink) { st.frame(reel.pages![0].id, 0, 0, v); st.ink(v); } st.frame(reel.cuts[0], 0, 0, v); st.draw(v); await new Promise((r) => requestAnimationFrame(() => setTimeout(r))); if (dead) return; }
      let t0 = 0, prev = 1e12, slow = 0, shown: string | null = null; const total = reel.length;
      const step = (now: number) => {
        if (dead) return; if (!t0) { t0 = now; call.current.onStart(); } const t = (now - t0) / 1000, at = reel.at(t); if (!at || t >= total) { call.current.onEnd(); return; }
        const gap = now - prev; prev = now; if (gap > 0 && gap < 1000 && !document.hidden) { pace += (Math.min(gap, 150) - pace) * 0.12; if (++wait > 14 && pace > 27 && level < 4) { level++; wait = 0; pace = 16; st.ease(level); el.dataset.quality = String(4 - level); } } if (gap > 200 && gap < 2000 && ++slow > 12) { call.current.onEnd(); return; }   // fewer than five pictures a second are not a film
        if (at.id !== shown) { shown = at.id; setCut(at.id); el.dataset.cut = at.id; } const v = view(), page = comics.get(at.id); if (page && g2 && sheet) { if (sheet.width !== v.w || sheet.height !== v.h) { sheet.width = v.w; sheet.height = v.h; } page.draw(g2, v.w, v.h, at.s); sheet.style.visibility = 'visible'; } else { if (sheet) sheet.style.visibility = 'hidden'; st.frame(at.id, at.s, at.u, v); st.draw(v); } raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    })().catch(() => { if (!dead) call.current.onEnd(); });
    return () => { dead = true; clearTimeout(late); cancelAnimationFrame(raf); staging.cover(false); stage?.dispose(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const says = cut ? reel.says[cut] : undefined;
  return <div className={`film bk-film${cut ? ' on' : ''}${reel.pages?.some((x) => x.id === cut) ? ' comic' : ''}`} ref={box} data-testid={`${reel.id}-film`} aria-hidden>
    <canvas ref={gl} />{!!reel.pages?.length && <canvas className="film-page" ref={paper} />}<i className="film-lens" />{!cut && <span className="film-title"><small>{reel.small}</small>{reel.title}</span>}<i className="film-bar" /><i className="film-bar" />{cut && reel.white?.includes(cut) ? <i className="bk-white" key={cut} data-at={cut} /> : null}
    {says && <span className={`film-says${says[3] ? ` by-${says[3]}` : ''}`} key={cut} style={{ '--x': `${says[1]}%`, '--y': `${says[2]}%` } as React.CSSProperties}>{says[0]}</span>}
  </div>;
}
