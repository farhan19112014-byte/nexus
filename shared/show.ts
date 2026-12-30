/**
 * What stands up from the page while NEXUS explains inside the textbook. The model writes one short line under each
 * heading ("@flow Sunlight [sun] > Leaf [plant] > Sugar"); it is read here into plain data and drawn by the app, never
 * spoken and never shown as text. Anything that does not fit is dropped: the page then shows an object for its heading.
 */
import { ART, artFor, type ArtName } from './art3d';
import { LINE, untag, words } from './showLines';

export interface Item { label: string; art: ArtName | null }
export type Show =
  | { k: 'picture'; query: string; caption: string; art?: ArtName }
  /** things from the text itself, when the show line was missing or about something else */
  | { k: 'things'; items: Item[] }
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
  if (k === 'picture') { const [q, c = ''] = t.split('|'); const i = item(q), query = cut(q.replace(/\[[^\]]*\]/g, ''), 80); return i && query.length > 1 ? { k, query, caption: cut(c, 120), ...(/\[/.test(q) && i.art ? { art: i.art } : {}) } : null; }
  if (k === 'flow' || k === 'cycle') { const list = items(t, /\s*(?:>|→|->)\s*/, 6); return list.length >= (k === 'flow' ? 2 : 3) ? { k, items: list } : null; }
  if (k === 'parts') { const i = t.indexOf(':'); if (i < 1) return null; const whole = item(t.slice(0, i)), list = items(t.slice(i + 1), /\s*[,;]\s*/, 6); return whole && list.length > 1 ? { k, whole, items: list } : null; }
  if (k === 'compare') { const side = (x: string): Side | null => { const i = x.indexOf(':'); if (i < 1) return null; const title = item(x.slice(0, i)), points = x.slice(i + 1).split(/\s*[,;]\s*/).map((p) => cut(p, 48)).filter(Boolean).slice(0, 4); return title && points.length ? { title, points } : null; }; const [a, b] = t.split(/\s+(?:\/|vs\.?)\s+/i).map(side); return a && b ? { k, sides: [a, b] } : null; }
  if (k === 'timeline') { const events = t.split(/\s*(?:>|→|->)\s*/).flatMap((e) => { const i = e.indexOf(':'); const it = i > 0 ? item(e.slice(i + 1)) : null; return it ? [{ date: cut(e.slice(0, i), 16), item: it }] : []; }).slice(0, 5); return events.length > 1 ? { k, events } : null; }
  if (k === 'sum') return { k, text: cut(t.replace(/\$+|\\\(|\\\)/g, ''), 70) };
  if (k === 'bars') { const i = t.indexOf(':'); const bars = t.slice(i + 1).split(/\s*[,;]\s*(?!\d{3}\b)/).flatMap((b) => { const x = /^(.*?)\s*=?\s*(\d[\d,]*(?:\.\d+)?)\s*[^\d\s]*$/.exec(b.trim()); const v = x ? Number(x[2].replace(/,/g, '')) : NaN; return x && x[1] && Number.isFinite(v) ? [{ label: cut(x[1], 26), value: v }] : []; }).slice(0, 6); return bars.length > 1 && bars.some((b) => b.value > 0) ? { k, unit: i > 0 ? cut(t.slice(0, i), 24) : '', bars } : null; }
  return null;
}
/** a reply written inside the book: its title and first words, then one page per "## " heading; null when it has no such pages */
export function chapterOf(reply: string): Chapter | null {
  const text = words(reply, (x) => x.split('\n').map((l) => (LINE.test(l) ? l : l.replace(/[ \t]*\[\d{1,2}(?:\s*,\s*\d{1,2})*\](?!\()/g, ''))).join('\n'));   // no reference marks on the page: the source stands on the last one
  let title = ''; const intro: string[] = []; const parts: Part[] = []; let body: string[] = []; let code = false;
  const close = () => { const p = parts.at(-1); if (p) p.body = untag(body.join('\n')).trim(); else intro.push(...body); body = []; };
  for (const l of text.split('\n')) {
    if (/^\s*```/.test(l)) code = !code; const h = code ? null : /^\s*(#{1,4})\s+(.+?)\s*#*$/.exec(l);
    if (h) { const t = cut(h[2].replace(/:$/, ''), 70); if (h[1].length === 1 && !title && !parts.length) { title = t; continue; } close(); parts.push({ head: t, show: null, body: '' }); continue; }
    if (!code && LINE.test(l)) { const p = parts.at(-1); if (p && !p.show) p.show = readShow(l); continue; }
    if (!code && /^\s*@[a-z]{0,8}$/i.test(l)) continue; body.push(l);
  }
  close(); if (!parts.length) return null;
  // "Whole" is the name of the place in the pattern, not of the thing
  for (const p of parts) if (p.show?.k === 'parts' && /^(?:the )?(?:whole|thing|a)$/i.test(p.show.whole.label)) p.show = { ...p.show, whole: { label: title || p.head, art: p.show.whole.art ?? artFor(title || p.head) } };
  return { title, intro: untag(intro.join('\n')).trim(), parts };
}
const NOUNS: [RegExp, ArtName][] = [
  [/^sun(?:light|shine)?s?$/, 'sun'], [/^(?:water|rain|rivers?|oceans?|drops?|blood|oil)$/, 'drop'], [/^(?:plants?|lea(?:f|ves)|trees?|roots?|seeds?|crops?|flowers?|forests?|soil)$/, 'plant'], [/^(?:food|sugar|glucose|starch|meals?)$/, 'food'], [/^(?:hearts?|lungs?|muscles?|body)$/, 'heart'], [/^(?:earth|world|countr(?:y|ies)|india|continents?)$/, 'globe'],
  [/^(?:moon|night)$/, 'moon'], [/^(?:planets?|stars?|space|galax(?:y|ies))$/, 'planet'], [/^(?:energy|electricity|current|lightning|batter(?:y|ies))$/, 'bolt'], [/^(?:atoms?|molecules?|electrons?|protons?|nucleus)$/, 'atom'], [/^(?:acids?|chemicals?|solutions?|gas(?:es)?|oxygen|carbon|hydrogen)$/, 'flask'], [/^(?:volcano(?:es)?|lava|magma)$/, 'volcano'], [/^(?:rockets?|satellites?)$/, 'rocket'],
  [/^(?:machines?|engines?|gears?|factor(?:y|ies)|cars?|wheels?)$/, 'gear'], [/^(?:computers?|phones?|internet|software)$/, 'laptop'], [/^(?:money|coins?|taxes|trade|banks?)$/, 'coins'], [/^(?:temples?|kings?|empires?|parliament|court|government)$/, 'temple'], [/^(?:books?|letters?|stor(?:y|ies)|poems?|laws?|constitution)$/, 'book'], [/^(?:clocks?|hours?|minutes?|seconds?)$/, 'clock'], [/^(?:balls?|cricket|football)$/, 'ball'], [/^(?:students?|teachers?|schools?)$/, 'cap'], [/^(?:pencils?|pens?|writing)$/, 'pencil'],
];
const plain = (t: string) => t.replace(/[*_`#]+/g, ''); const wordsIn = (t: string) => plain(t).match(/[\p{L}\p{M}]+/gu) ?? [];
/** up to four things that the text names, in its order, each with its own object */
export function thingsIn(text: string): Item[] {
  const out: Item[] = []; for (const w of wordsIn(text)) { const l = w.toLowerCase(), art = NOUNS.find(([r]) => r.test(l))?.[1]; if (!art || out.some((x) => x.art === art)) continue; out.push({ label: w[0].toUpperCase() + w.slice(1), art }); if (out.length === 4) break; } return out;
}
/** What really stands on a finished page: pieces that the text never names help nobody, so then things from the text itself stand there. */
export function fitting(p: Part): Show | null {
  const s = p.show; const own = (): Show | null => { const items = thingsIn(p.body); return items.length > 1 ? { k: 'things', items } : null; }; if (!s) return own();
  if (s.k === 'bars') { const text = plain(p.body).replace(/(\d),(?=\d{3})/g, '$1'); return s.bars.every((b) => new RegExp(`(?<![\\d.])${String(b.value).replace('.', '\\.')}(?![\\d])`).test(text)) ? s : own(); }   // figures that the text does not state may be made up
  const labels = s.k === 'flow' || s.k === 'cycle' || s.k === 'parts' ? s.items.map((i) => i.label) : null; if (!labels) return s;
  const said = named(plain(`${p.head} ${p.body}`), labels).length; return said >= Math.min(2, labels.length) ? s : own() ?? (said ? s : null);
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
const stem = (w: string) => (w.length > 4 ? w.replace(/(?:ies|es|s|um|us|[aeiy])$/, '') : w);
