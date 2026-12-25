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

const looks = new Map<string, { regular: Uint8Array; bold: Uint8Array } | null>();
/** a font a presentation can be set in (shared/look.ts), or null when its files are missing */
export function lookFont(name: string): { regular: Uint8Array; bold: Uint8Array } | null {
  const hit = looks.get(name); if (hit !== undefined) return hit;
  const dir = fontDir(); const r = dir && join(dir, `${name}-Regular.ttf`), b = dir && join(dir, `${name}-Bold.ttf`);
  const out = r && b && existsSync(r) && existsSync(b) ? { regular: readFileSync(r), bold: readFileSync(b) } : null;
  looks.set(name, out); return out;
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
