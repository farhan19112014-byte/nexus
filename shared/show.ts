/**
 * What stands up from the page while NEXUS explains inside the textbook. The model writes one short line under each
 * heading ("@flow Sunlight [sun] > Leaf [plant] > Sugar"); it is read here into plain data and drawn by the app, never
 * spoken and never shown as text. Anything that does not fit is dropped: the page then shows an object for its heading.
 */
import { ART, artFor, type ArtName } from './art3d';
import { LINE } from './showLines';

export interface Item { label: string; art: ArtName | null }
export type Show =
  | { k: 'picture'; query: string; caption: string }
  | { k: 'flow' | 'cycle'; items: Item[] }
  | { k: 'parts'; whole: Item; items: Item[] }
  | { k: 'compare'; sides: [Side, Side] }
  | { k: 'timeline'; events: { date: string; item: Item }[] }
  | { k: 'sum'; text: string }
  | { k: 'bars'; unit: string; bars: { label: string; value: number }[] };
export interface Side { title: Item; points: string[] }
export interface Part { head: string; show: Show | null; body: string }
export interface Chapter { title: string; intro: string; parts: Part[] }

const cut = (t: string, n: number) => { const s = t.replace(/[*_`]+/g, '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s; };
/** "Leaf [plant]": a label and the object that stands for it; without a (known) one the label itself decides */
export function item(t: string): Item | null {
  const m = /^(.*?)\s*\[([a-z]+)\]\s*$/i.exec(t.trim()); const label = cut(m ? m[1] : t.replace(/\[[^\]]*\]/g, ''), 34); if (!label) return null;
  const named = m?.[2].toLowerCase(); return { label, art: named && (ART as readonly string[]).includes(named) ? named as ArtName : artFor(label) };
}
const items = (t: string, by: RegExp, max: number) => t.split(by).map(item).filter((x): x is Item => !!x).slice(0, max);
export function readShow(line: string): Show | null {
  const m = LINE.exec(line); if (!m) return null; const k = m[1].toLowerCase(), t = m[2].trim(); if (!t) return null;
  if (k === 'picture') { const [q, c = ''] = t.split('|'); const query = cut(q, 80); return query.length > 1 ? { k, query, caption: cut(c, 120) } : null; }
  if (k === 'flow' || k === 'cycle') { const list = items(t, /\s*(?:>|→|->)\s*/, 6); return list.length >= (k === 'flow' ? 2 : 3) ? { k, items: list } : null; }
  if (k === 'parts') { const i = t.indexOf(':'); if (i < 1) return null; const whole = item(t.slice(0, i)), list = items(t.slice(i + 1), /\s*[,;]\s*/, 6); return whole && list.length > 1 ? { k, whole, items: list } : null; }
  if (k === 'compare') { const side = (x: string): Side | null => { const i = x.indexOf(':'); if (i < 1) return null; const title = item(x.slice(0, i)), points = x.slice(i + 1).split(/\s*[,;]\s*/).map((p) => cut(p, 48)).filter(Boolean).slice(0, 4); return title && points.length ? { title, points } : null; }; const [a, b] = t.split(/\s+(?:\/|vs\.?)\s+/i).map(side); return a && b ? { k, sides: [a, b] } : null; }
  if (k === 'timeline') { const events = t.split(/\s*(?:>|→|->)\s*/).flatMap((e) => { const i = e.indexOf(':'); const it = i > 0 ? item(e.slice(i + 1)) : null; return it ? [{ date: cut(e.slice(0, i), 16), item: it }] : []; }).slice(0, 5); return events.length > 1 ? { k, events } : null; }
  if (k === 'sum') return { k, text: cut(t.replace(/\$+|\\\(|\\\)/g, ''), 70) };
  if (k === 'bars') { const i = t.indexOf(':'); const bars = t.slice(i + 1).split(/\s*[,;]\s*(?!\d{3}\b)/).flatMap((b) => { const x = /^(.*?)\s*=?\s*(\d[\d,]*(?:\.\d+)?)\s*[^\d\s]*$/.exec(b.trim()); const v = x ? Number(x[2].replace(/,/g, '')) : NaN; return x && x[1] && Number.isFinite(v) ? [{ label: cut(x[1], 26), value: v }] : []; }).slice(0, 6); return bars.length > 1 && bars.some((b) => b.value > 0) ? { k, unit: i > 0 ? cut(t.slice(0, i), 24) : '', bars } : null; }
  return null;
}
/** a reply written inside the book: its title and first words, then one page per "## " heading; null when it has no such pages */
export function chapterOf(text: string): Chapter | null {
  let title = ''; const intro: string[] = []; const parts: Part[] = []; let body: string[] = []; let code = false;
  const close = () => { const p = parts.at(-1); if (p) p.body = body.join('\n').trim(); else intro.push(...body); body = []; };
  for (const l of text.split('\n')) {
    if (/^\s*```/.test(l)) code = !code; const h = code ? null : /^\s*(#{1,4})\s+(.+?)\s*#*$/.exec(l);
    if (h) { const t = cut(h[2].replace(/:$/, ''), 70); if (h[1].length === 1 && !title && !parts.length) { title = t; continue; } close(); parts.push({ head: t, show: null, body: '' }); continue; }
    if (!code && LINE.test(l)) { const p = parts.at(-1); if (p && !p.show) p.show = readShow(l); continue; }
    if (!code && /^\s*@[a-z]{0,8}$/i.test(l)) continue; body.push(l);
  }
  close(); return parts.length ? { title, intro: intro.join('\n').trim(), parts } : null;
}
/** letters and digits only: what is said and what is written differ in marks and spaces */
export const bare = (t: string) => t.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{M}\p{N}]+/gu, '');
/** which page a spoken sentence stands on, looking from the page before (he never goes back by himself) */
export function pageOf(said: string, pages: string[], from: number): number {
  const s = bare(said); if (s.length < 3) return from;
  for (let i = Math.max(0, from); i < pages.length; i++) if (bare(pages[i]).includes(s)) return i;
  const start = s.slice(0, 24); if (start.length >= 14) for (let i = Math.max(0, from); i < pages.length; i++) if (bare(pages[i]).includes(start)) return i;
  return from;
}
const STOP = new Set(['the', 'and', 'with', 'from', 'into', 'for', 'its', 'are', 'your', 'that', 'this', 'inside', 'more', 'less']);
/** the pieces of the pop-up that a sentence names */
export function named(said: string, labels: string[]): number[] {
  const words = new Set((said.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).map(stem)); const whole = bare(said);
  return labels.flatMap((l, i) => { if (bare(l).length > 2 && whole.includes(bare(l))) return [i]; const w = (l.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).filter((x) => x.length > 2 && !STOP.has(x)).map(stem); return w.length && w.filter((x) => words.has(x)).length >= Math.ceil(w.length / 2) ? [i] : []; });
}
const stem = (w: string) => (w.length > 4 ? w.replace(/(?:ies|es|s)$/, '') : w);
