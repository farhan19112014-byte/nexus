/**
 * What is written on the whiteboard: the reply's few marks (# title, ## section, - point, 1. step, = formula, > key idea)
 * as blocks of words. Every word has a number, so the board can write them one after another. Pure; tested.
 */
export type Mark = 'b' | 'i' | 'sup' | 'sub' | 'cite' | 'code';
export interface Bit { t: string; m?: Mark; href?: string; n?: number }
export interface Word { bits: Bit[]; at: number }
export interface Block { k: 'title' | 'head' | 'p' | 'li' | 'step' | 'formula' | 'key'; words: Word[]; num?: number; from: number; to: number }
export interface Page { blocks: Block[]; from: number; to: number }

/** "E = mc^2", "H_2O", "10^{-3}" → raised and lowered parts */
function scripts(t: string, m?: Mark): Bit[] {
  const out: Bit[] = []; let last = 0;
  for (const x of t.matchAll(/(\^|_)(?:\{([^}]{1,12})\}|\(([^)]{1,12})\)|([-+−]?\d{1,4}|[a-zA-Z](?![a-zA-Z])))/g)) {
    if (x[1] === '_' && !/[\p{L})\]]$/u.test(t.slice(0, x.index))) continue;
    if (x.index > last) out.push({ t: t.slice(last, x.index), m }); out.push({ t: x[2] ?? x[3] ?? x[4], m: x[1] === '^' ? 'sup' : 'sub' }); last = x.index + x[0].length;
  }
  if (last < t.length) out.push({ t: t.slice(last), m }); return out;
}
const TOKEN = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]{1,120})\]\((https?:\/\/[^)\s]+)\)|\[(\d{1,2}(?:\s*,\s*\d{1,2})*)\](?!\()|(?<![\p{L}\d*])\*([^*\s][^*]*?)\*(?![\p{L}\d*])/gu;
function bits(line: string): Bit[] {
  const out: Bit[] = []; let last = 0;
  for (const m of line.matchAll(TOKEN)) {
    if (m.index > last) out.push(...scripts(line.slice(last, m.index)));
    if (m[1]) out.push(...scripts(m[1], 'b')); else if (m[2]) out.push({ t: m[2], m: 'code' }); else if (m[3]) out.push({ t: m[3], href: m[4] });
    else if (m[5]) for (const n of m[5].split(',')) out.push({ t: `[${n.trim()}]`, m: 'cite', n: Number(n) }); else if (m[6]) out.push({ t: m[6], m: 'i' });
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push(...scripts(line.slice(last))); return out;
}
/** cut at the spaces: a word may hold a bold part and a raised number */
function words(line: string, at: number): Word[] {
  const out: Word[] = []; let cur: Bit[] = [];
  const flush = () => { if (cur.length) { out.push({ bits: cur, at: at + out.length }); cur = []; } };
  for (const b of bits(line)) { const parts = b.t.split(/(\s+)/); for (const p of parts) { if (!p) continue; if (/^\s+$/.test(p)) flush(); else cur.push({ ...b, t: p }); } }
  flush(); return out;
}
const clean = (l: string) => l.replace(/\\\(|\\\)|\\\[|\\\]|\$\$?/g, '').replace(/\\(?:times|cdot)/g, '×').replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '$1/$2').replace(/\\(?:text|mathrm)\{([^}]*)\}/g, '$1').replace(/\\([A-Za-z]+)/g, '$1');
export function parseBoard(text: string): Block[] {
  const out: Block[] = []; let at = 0, step = 0;
  // the app writes the references itself
  const body = text.replace(/\n+\s*(?:#{1,3}\s*)?(?:\*\*)?(?:references|sources?|further reading)(?:\*\*)?\s*:?\s*(?:\*\*)?\s*\n[\s\S]*$/i, '').replace(/\n+\s*sources?:[^\n]*$/i, '');
  for (const raw of body.replace(/```[a-z]*\n?|```/gi, '').split('\n')) {
    const l = clean(raw).trim(); if (!l || /^[-=_*]{3,}$/.test(l)) { continue; }
    let k: Block['k'] = 'p', t = l, num: number | undefined;
    let m: RegExpExecArray | null;
    if ((m = /^#\s+(.+)/.exec(l))) { k = out.some((b) => b.k === 'title') ? 'head' : 'title'; t = m[1]; } else if ((m = /^#{2,4}\s+(.+)/.exec(l))) { k = 'head'; t = m[1]; } else if ((m = /^=\s+(.+)/.exec(l))) { k = 'formula'; t = m[1]; } else if ((m = /^>\s*(.+)/.exec(l))) { k = 'key'; t = m[1]; }
    else if ((m = /^[-*•]\s+(.+)/.exec(l))) { k = 'li'; t = m[1]; } else if ((m = /^(\d{1,2})[.)]\s+(.+)/.exec(l))) { k = 'step'; t = m[2]; num = Number(m[1]); }
    if (k === 'step') { step = num === 1 ? 1 : step + 1; num = step; } else if (k !== 'li') step = 0;
    if (k === 'title' || k === 'head') t = t.replace(/\*\*/g, '').replace(/:$/, '');
    const w = words(t, at); if (!w.length) continue; out.push({ k, words: w, num, from: at, to: at + w.length }); at += w.length;
  }
  return out;
}
/** a deep dive fills several boards, one per section; the title and opening stay with the first */
export function pagesOf(blocks: Block[], several: boolean): Page[] {
  const cuts: Block[][] = [[]]; let heads = 0;
  for (const b of blocks) { if (several && b.k === 'head' && ++heads > 1) cuts.push([]); cuts[cuts.length - 1].push(b); }
  return cuts.map((c) => ({ blocks: c, from: c[0]?.from ?? 0, to: c.at(-1)?.to ?? 0 }));
}
export const citedIn = (blocks: Block[]) => new Set(blocks.flatMap((b) => b.words.flatMap((w) => w.bits.flatMap((x) => (x.m === 'cite' && x.n ? [x.n] : [])))));
/** a small, steady tilt per word: written by hand, not set in type */
export function wobble(i: number): { r: number; y: number } { const a = Math.sin(i * 12.9898) * 43758.5453, b = Math.sin(i * 78.233) * 12543.123; return { r: ((a - Math.floor(a)) - 0.5) * 1.5, y: ((b - Math.floor(b)) - 0.5) * 1.6 }; }
