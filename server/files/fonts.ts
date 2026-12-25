/**
 * Unicode fonts for PDFs. The PDF standard fonts (Helvetica) cover Latin text only, so any document with Hindi or
 * other Devanagari text is drawn with Noto Sans Devanagari (SIL Open Font License, see server/assets/fonts/OFL.txt),
 * which also covers Latin. fontkit does the OpenType shaping (matras, conjuncts), so ि, क्ष, श्र and the like come out right.
 *
 * Where the files are: server/assets/fonts while developing and testing, dist-server/fonts after `npm run build`
 * (the build copies them), which is also inside the packaged desktop app.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const FILES = { regular: 'NotoSansDevanagari-Regular.ttf', bold: 'NotoSansDevanagari-Bold.ttf' } as const;

function fontDir(): string | null {
  let here = '';
  try { here = dirname(fileURLToPath(import.meta.url)); } catch { /* not an ES module path */ }
  const candidates = [
    process.env.NEXUS_FONT_DIR ?? '',
    here && join(here, 'fonts'), // dist-server/fonts (bundled server)
    here && join(here, '..', 'assets', 'fonts'), // server/files → server/assets/fonts (tsx, tests)
    resolve('server/assets/fonts'),
    resolve('dist-server/fonts'),
  ].filter(Boolean);
  return candidates.find((d) => existsSync(join(d, FILES.regular))) ?? null;
}

let cache: { regular: Uint8Array; bold: Uint8Array } | null | undefined;
/** The Devanagari font files, or null when they are missing (the PDF then falls back to "?" for those characters). */
export function devanagariFonts(): { regular: Uint8Array; bold: Uint8Array } | null {
  if (cache !== undefined) return cache;
  const dir = fontDir();
  cache = dir ? { regular: readFileSync(join(dir, FILES.regular)), bold: readFileSync(join(dir, FILES.bold)) } : null;
  return cache;
}

export interface FontFiles { regular: Uint8Array; bold: Uint8Array }
/** the font files that come with NEXUS (trimmed to Latin letters) */
function bundled(name: string): FontFiles | null {
  const dir = fontDir(); const f = name.replace(/ /g, ''); const r = dir && join(dir, `${f}-Regular.ttf`), b = dir && join(dir, `${f}-Bold.ttf`);
  return r && b && existsSync(r) && existsSync(b) ? { regular: readFileSync(r), bold: readFileSync(b) } : null;
}
const FONT_HOST = 'https://fonts.gstatic.com/', MAX_FONT = 6 * 1024 * 1024, KEEP = 14;
const got = new Map<string, Promise<FontFiles | null>>();
const isFont = (b: Uint8Array) => { const m = Buffer.from(b.subarray(0, 4)).toString('latin1'); return m === '\x00\x01\x00\x00' || m === 'OTTO' || m === 'true'; };
/**
 * A Google Font by its name: the stylesheet lists the font files, which are fetched from Google's font host only,
 * checked and kept in memory. Null when there is no font of that name.
 */
async function googleFont(name: string, get: typeof fetch): Promise<FontFiles | null> {
  // to a client that names no browser, this address answers with plain TrueType files holding every script of the font
  const css = async (w: string) => { const r = await get(`https://fonts.googleapis.com/css?family=${encodeURIComponent(name).replace(/%20/g, '+')}${w}`, { signal: AbortSignal.timeout(10_000), headers: { 'user-agent': 'NEXUS' } }); return r.ok ? r.text() : null; };
  const file = async (text: string | null, weight: number) => {
    const block = (text ?? '').split('@font-face').find((x) => new RegExp(`font-weight:\\s*${weight}\\b`).test(x)); const url = /url\((https:[^)]+)\)/.exec(block ?? '')?.[1];
    if (!url || !url.startsWith(FONT_HOST)) return null;
    const r = await get(url, { signal: AbortSignal.timeout(20_000), redirect: 'error' }); if (!r.ok || Number(r.headers.get('content-length') ?? 0) > MAX_FONT) return null;
    const b = new Uint8Array(await r.arrayBuffer()); return b.length <= MAX_FONT && isFont(b) ? b : null;
  };
  // Hindi letters and the rupee sign come only when asked for
  const more = '&subset=latin,latin-ext,devanagari'; const both = (await css(`:400,700${more}`)) ?? (await css(':400,700')); const regular = (await file(both, 400)) ?? (await file((await css(more)) ?? (await css('')), 400)); if (!regular) return null;
  return { regular, bold: (await file(both, 700)) ?? regular };
}
/** a font by name: the one that comes with NEXUS, else a Google Font. `allScripts` skips the trimmed files (Hindi text). */
export function fontFiles(name: string, o: { allScripts?: boolean; get?: typeof fetch } = {}): Promise<FontFiles | null> {
  if (!/^[A-Za-z][A-Za-z0-9 ]{1,39}$/.test(name)) return Promise.resolve(null);
  if (!o.allScripts) { const b = bundled(name); if (b) return Promise.resolve(b); }
  const hit = got.get(name); if (hit) { got.delete(name); got.set(name, hit); return hit; }
  const p = googleFont(name, o.get ?? fetch).catch(() => { got.delete(name); return null; });
  got.set(name, p); if (got.size > KEEP) got.delete(got.keys().next().value!);
  return p;
}

/** fontkit for pdf-lib. Its Indic shaper needs the regenerator runtime, loaded first. */
export async function loadFontkit() {
  await import('regenerator-runtime/runtime.js');
  return (await import('@pdf-lib/fontkit')).default;
}

/** True when the text has characters the PDF standard fonts cannot draw (after the usual punctuation swaps). */
export const needsUnicodeFont = (texts: string[]) => texts.some((t) => /[^\t\n\r\x20-\x7E\xA0-\xFF‘’“”–—•…]/.test(t));

const SUB = '₀₁₂₃₄₅₆₇₈₉', SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** A stand-in for a character a font cannot draw: subscript digits become plain digits (CO₂ → CO2), superscript
 *  digits become ^n (x² → x^2), a few signs get ASCII spellings; anything else becomes "?". */
export function fallbackChar(ch: string): string {
  const sub = SUB.indexOf(ch); if (sub >= 0) return String(sub);
  const sup = SUP.indexOf(ch); if (sup >= 0) return `^${sup}`;
  return ({ '→': '->', '←': '<-', '≤': '<=', '≥': '>=', '≠': '!=', '−': '-', '×': 'x', '÷': '/', '√': 'sqrt', '∞': 'infinity', '°': ' deg' } as Record<string, string>)[ch] ?? '?';
}
