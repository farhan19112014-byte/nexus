/**
 * Department 8 — image and screenshot understanding. Turns a picked, dropped or pasted image into a data URL the
 * server accepts (JPEG/PNG/WebP ≤ VISION_LIMITS.maxImageBytes): large pictures are scaled down to ATTACH_MAX_SIDE
 * on the longest side and re-encoded as JPEG, lowering the quality until it fits. Nothing is uploaded here.
 */
import { VISION_LIMITS, parseImageDataUrl } from '../../shared/vision';

export const ATTACH_MAX_SIDE = 1600;
/** files larger than this are refused before decoding (a phone photo is ~2–8 MB) */
export const ATTACH_MAX_FILE_BYTES = 20 * 1024 * 1024;
const ACCEPT = /^image\/(jpeg|png|webp|gif|bmp|heic|heif|avif)$/i;

export type Prepared = { ok: true; dataUrl: string; name: string } | { ok: false; error: string };

/** Scale (w, h) so the longest side is at most max, keeping the aspect ratio. */
export function fitSize(w: number, h: number, max = ATTACH_MAX_SIDE): { w: number; h: number } {
  const k = Math.min(1, max / Math.max(w, h, 1));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

export async function prepareImage(file: Blob & { name?: string }): Promise<Prepared> {
  const name = (file.name || 'pasted image').slice(0, 80);
  if (!ACCEPT.test(file.type)) return { ok: false, error: 'That file is not an image NEXUS can read (use JPEG, PNG or WebP).' };
  if (file.size > ATTACH_MAX_FILE_BYTES) return { ok: false, error: 'That image is larger than 20 MB.' };
  let bmp: ImageBitmap;
  try { bmp = await createImageBitmap(file); } catch { return { ok: false, error: 'The image could not be opened (it may be damaged or in an unsupported format).' }; }
  try {
    const { w, h } = fitSize(bmp.width, bmp.height);
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d'); if (!ctx) return { ok: false, error: 'This browser cannot process images.' };
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);   // transparent PNGs become white, not black, as JPEG
    ctx.drawImage(bmp, 0, 0, w, h);
    for (const q of [0.88, 0.78, 0.66, 0.5]) {
      const url = canvas.toDataURL('image/jpeg', q);
      if (parseImageDataUrl(url)) return { ok: true, dataUrl: url, name };
    }
    return { ok: false, error: `The image is too detailed to send (over ${Math.round(VISION_LIMITS.maxImageBytes / 1000)} KB even after compressing).` };
  } finally { bmp.close?.(); }
}

/** The first image in a paste or drop, if any. */
export function imageFromTransfer(dt: DataTransfer | null): File | null {
  if (!dt) return null;
  for (const item of Array.from(dt.items ?? [])) if (item.kind === 'file' && item.type.startsWith('image/')) { const f = item.getAsFile(); if (f) return f; }
  for (const f of Array.from(dt.files ?? [])) if (f.type.startsWith('image/')) return f;
  return null;
}
