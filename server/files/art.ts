/** The 3D objects (public/art3d) for files made on the server, in the colours a slide asks for. */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tintArt, type ArtName } from '../../shared/art3d';

function dir(): string | null {
  let here = ''; try { here = dirname(fileURLToPath(import.meta.url)); } catch { /* not an ES module path */ }
  return [here && join(here, 'art3d'), resolve('public/art3d'), resolve('dist-server/art3d'), resolve(process.env.NEXUS_DIST_DIR ?? 'dist', 'art3d')].filter(Boolean).find((d) => existsSync(join(d, 'shapes.png'))) ?? null;
}
const files = new Map<ArtName, Buffer | null>();
/** the object as a PNG, or null when its file is missing (the slide is then made without it) */
export function artPng(q: { name: ArtName; a: string; b: string; c: string }): Buffer | null {
  if (!files.has(q.name)) { const d = dir(), f = d && join(d, `${q.name}.png`); files.set(q.name, f && existsSync(f) ? readFileSync(f) : null); }
  const f = files.get(q.name); return f ? Buffer.from(tintArt(f, q.a, q.b, q.c)) : null;
}
