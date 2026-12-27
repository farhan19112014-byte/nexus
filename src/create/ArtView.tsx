/** A 3D object on a slide preview: its picture is loaded once and recoloured for the look (shared/art3d.ts). */
import { memo, useEffect, useState, type CSSProperties } from 'react';
import { tintArt, type ArtName } from '../../shared/art3d';
import type { Prim } from '../../shared/deckLayout';

const files = new Map<ArtName, Promise<Uint8Array | null>>(); const urls = new Map<string, string>(); const KEEP = 90;
function file(name: ArtName) {
  let p = files.get(name);
  if (!p) { p = fetch(`${import.meta.env.BASE_URL}art3d/${name}.png`).then(async (r) => (r.ok ? new Uint8Array(await r.arrayBuffer()) : null)).catch(() => null); files.set(name, p); void p.then((b) => { if (!b) files.delete(name); }); }
  return p;
}
export const ArtView = memo(function ArtView({ q, style }: { q: Extract<Prim, { k: 'art' }>; style: CSSProperties }) {
  const key = `${q.name}-${q.a}-${q.b}-${q.c}`; const [, seen] = useState(''); const url = urls.get(key);
  useEffect(() => {
    if (urls.has(key)) return; let on = true;
    void file(q.name).then((b) => {
      if (!b) return;
      if (!urls.has(key)) { urls.set(key, URL.createObjectURL(new Blob([tintArt(b, q.a, q.b, q.c) as Uint8Array<ArrayBuffer>], { type: 'image/png' }))); if (urls.size > KEEP) { const old = urls.keys().next().value!; URL.revokeObjectURL(urls.get(old)!); urls.delete(old); } }
      if (on) seen(key);
    });
    return () => { on = false; };
  }, [key, q.name, q.a, q.b, q.c]);
  return url ? <img className="cs-art" src={url} alt="" draggable={false} style={style} /> : null;
});
