/**
 * The reference check: a sentence keeps its [n] only when the text that was read from page n supports it. The model is
 * told to cite carefully but sometimes attaches a page about something near (a sentence on Tonga citing a page on North
 * America). This compares words, names and numbers; it cannot judge meaning, so it errs on the side of removing.
 */
export interface Page { id: number; title: string; snippet: string }
const STOP = new Set('about above across after again against almost along also although always among another any are around because been before being below between both but can could does doing down during each either every few for from further had has have having her here hers him his how however into its itself just like many may might more most much must near nearly not now off often once only onto other our ours out over own per rather same several she should since some such than that the their theirs them then there these they this those through too toward towards under until upon very was were what when where which while who whom whose why will with within without would you your called known make makes made using used uses use one two way ways part parts roughly approximately'.split(' '));
/** a word's rough root, so that "eruptions", "erupted" and "erupting" are the same */
const root = (w: string) => { let s = w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); s = s.replace(/(?:ically|ations?|ating|ated|ates?|ities|ity|ments?|ness|ings?|ions?|ies|ied|ical|ally|ous|ive|ed|es|er|al|ic|ly|s|y|e)$/, ''); return s.length < 3 ? w.toLowerCase() : s.slice(0, 7); };
const words = (t: string) => (t.match(/[A-Za-zÀ-ɏ][A-Za-zÀ-ɏ'’]{2,}/g) ?? []).filter((w) => !STOP.has(w.toLowerCase())).map(root);
const plain = (t: string) => t.replace(/\s*\[\d{1,2}(?:\s*,\s*\d{1,2})*\]/g, '').replace(/[*_`#>]|\$/g, '').replace(/^\s*(?:-|\d+\.)\s+/, '').trim();
const NUM = /(?<![\w.])\d[\d,]*(?:\.\d+)?/g; const nums = (t: string) => (t.match(NUM) ?? []).map((n) => n.replace(/,/g, '').replace(/\.$/, ''));
const SPELLED = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
/** names: capitalised words that do not merely begin the sentence */
const names = (t: string) => [...t.matchAll(/(?<![A-Za-z])([A-Z][A-Za-zÀ-ɏ'’]{2,})/g)].filter((m) => m.index > 0 && !/[.:!?]\s*$/.test(t.slice(0, m.index))).map((m) => root(m[1]));

/** does what was read from the page support this sentence? `common` = words that every page has (the subject itself) */
export function supports(sentence: string, page: Page, o: { common?: Set<string>; title?: boolean; wordsCompare?: boolean } = {}): boolean {
  const s = plain(sentence), read = `${page.title}. ${page.snippet}`; const have = new Set(words(read)); const low = read.toLowerCase(), digits = new Set(nums(read));
  for (const n of nums(s)) if (!digits.has(n) && !(Number(n) <= 12 && new RegExp(`\\b${SPELLED[Number(n)] ?? '\\u0000'}\\b`).test(low))) return false;   // a figure must be on the page
  if (!o.title) { const N = [...new Set(names(s))]; if (N.length && N.filter((n) => have.has(n)).length < N.length / 2) return false; }
  if (o.wordsCompare === false) return true;   // an answer in another language than its pages: only figures and names can be compared
  const all = [...new Set(words(s))]; const own = all.filter((w) => !o.common?.has(w)); const list = own.length ? own : all; if (!list.length) return false;
  const hit = list.filter((w) => have.has(w)).length; return list.length <= 2 ? hit >= 1 : hit >= 2 && hit / list.length >= 0.3;
}

/** may this page stand under an answer as something to read for it? Only when the answer speaks about most of what its title names */
export function readsWith(answer: string, title: string): boolean { const t = [...new Set(words(title.replace(/\((?:Stack Overflow|Wikipedia)\)\s*$/i, '')))], have = new Set(words(plain(answer))); return !t.length || !english(answer) || t.filter((w) => have.has(w) || (w.length > 4 && [...have].some((h) => h.length > 4 && (h.startsWith(w) || w.startsWith(h))))).length / t.length >= 0.5; }

const english = (t: string) => { const w = t.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []; return !w.length || w.filter((x) => /^(?:the|of|and|is|are|a|an|in|to|by|from|with|that|it|as|on|at|for|this|into|its)$/.test(x)).length / w.length > 0.09; };
/** the answer without the marks its pages do not support; `kept` are the pages still cited */
export function checkCitations(text: string, pages: readonly Page[]): { text: string; kept: number[]; removed: number } {
  if (!/\[\d/.test(text)) return { text, kept: [], removed: 0 };
  const sets = pages.map((p) => new Set(words(`${p.title} ${p.snippet}`))); const common = new Set(sets.length > 1 ? [...sets[0]].filter((w) => sets.every((x) => x.has(w))) : []);
  const wordsCompare = english(text.replace(/\[\d[^\]]*\]/g, '')); const kept = new Set<number>(); let removed = 0;
  let fence = false; const out = text.split('\n').map((line) => { if (/^\s*```/.test(line)) { fence = !fence; return line; } if (fence) return line; const code = [...line.matchAll(/`[^`]*`/g)].map((m) => [m.index, m.index + m[0].length]);   // list[0] in code is no mark
    return line.replace(/\s*\[(\d{1,2}(?:\s*,\s*\d{1,2})*)\](?!\()/g, (mark, ids: string, at: number) => {
    if (code.some(([a, b]) => at >= a && at < b)) return mark;
    // the sentence the mark closes: from the last full stop before it (initials like "R." do not end one)
    const before = plain(line.slice(0, at)).replace(/[\s.!?…]+$/, ''); const from = Math.max(...[...before.matchAll(/[a-z0-9)]{2}[.!?]["”]?\s+/g)].map((m) => m.index + m[0].length), 0); const sentence = before.slice(from);
    const all = ids.split(',').map((n) => Number(n)); const ok = [...new Set(all)].filter((id) => { const p = pages.find((x) => x.id === id); return !!p && supports(sentence, p, { common, title: /^\s*#/.test(line), wordsCompare }); });
    ok.forEach((id) => kept.add(id)); removed += all.length - ok.length; return ok.length ? `${/^\s/.test(mark) ? ' ' : ''}[${ok.join(', ')}]` : '';
    }); }).join('\n');
  return { text: out, kept: [...kept].sort((a, b) => a - b), removed };
}
