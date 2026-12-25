/** Fonts used by creations: fetched once from the NEXUS server by name (the files it also puts into PDFs) and registered in the page. */
import { API_BASE, WEB_DEMO } from '../webDemo';
import { fontInfo } from '../../shared/look';

type Loaded = { regular: ArrayBuffer; bold: ArrayBuffer };
const jobs = new Map<string, Promise<Loaded | null>>(); const ready = new Map<string, Loaded>();
/** loads a font; false when there is none of that name (or no server to ask) */
export async function needFont(id: string): Promise<boolean> {
  const info = fontInfo(id); if (info.pdf) return true; if (WEB_DEMO || typeof FontFace === 'undefined') return false;
  let p = jobs.get(info.id);
  if (!p) {
    const get = async (w: number) => { const r = await fetch(`${API_BASE}/api/fonts/${encodeURIComponent(info.id)}/${w}?all=1`, { signal: AbortSignal.timeout(40_000) }); return r.ok ? r.arrayBuffer() : null; };
    p = (async () => {
      const regular = await get(400); if (!regular) return null; const bold = (await get(700)) ?? regular;
      for (const [b, weight] of [[regular, '400'], [bold, '700']] as const) document.fonts.add(await new FontFace(`NX ${info.id}`, b.slice(0), { weight }).load());
      const l = { regular, bold }; ready.set(info.id, l); fontStore.bump(); return l;
    })().catch(() => null);
    jobs.set(info.id, p); void p.then((l) => { if (!l) jobs.delete(info.id); });
  }
  return !!(await p);
}
class FontStore { version = 0; private subs = new Set<() => void>(); subscribe(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f); }; } bump() { this.version++; this.subs.forEach((f) => f()); } }
/** changes when a font has arrived (pictures with text are drawn again) */
export const fontStore = new FontStore();
const css = new Map<string, string>();
const b64 = (a: ArrayBuffer) => { const u = new Uint8Array(a); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
/** @font-face rules with the loaded fonts inside, for SVG pictures (which cannot use the page's fonts) */
export const fontCss = (ids: string[]) => ids.map((id) => { const l = ready.get(id); if (!l) return ''; let c = css.get(id); if (!c) { c = `@font-face{font-family:'NX ${id}';font-weight:400;src:url(data:font/ttf;base64,${b64(l.regular)})}@font-face{font-family:'NX ${id}';font-weight:700;src:url(data:font/ttf;base64,${b64(l.bold)})}`; css.set(id, c); } return c; }).join('');
