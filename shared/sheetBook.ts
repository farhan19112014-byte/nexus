/**
 * Creation Studio — spreadsheets. A workbook of typed tables: real Excel formulas (column formulas such as
 * "[Price] * [Qty]", totals, a summary sheet), number formats, conditional formatting and charts. Missing numbers stay
 * empty (and are highlighted) — nothing is filled in by guesswork. Formulas are parsed here (no eval) so the preview
 * computes the same results Excel will.
 */
import { asEnglishAsk } from './hinglish';
import { z } from 'zod';
import type { DocBlock, DocSpec } from './docSpec';
import { contrast, FONT_NAME, inkOn, mix } from './look';

export const COL_TYPES = ['text', 'number', 'currency', 'percent', 'date'] as const;
export type ColType = (typeof COL_TYPES)[number];
export const COL_TYPE_LABEL: Record<ColType, string> = { text: 'Text', number: 'Number', currency: 'Currency', percent: 'Percent', date: 'Date' };
export const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP'] as const;
export const CURRENCY_SIGN: Record<(typeof CURRENCIES)[number], string> = { INR: '₹', USD: '$', EUR: '€', GBP: '£' };
export const RULE_OPS = ['gt', 'lt', 'between', 'eq', 'top', 'bottom', 'negative', 'blank', 'scale'] as const;
export type RuleOp = (typeof RULE_OPS)[number];
export const RULE_LABEL: Record<RuleOp, string> = { gt: 'greater than', lt: 'less than', between: 'between', eq: 'equal to', top: 'top N', bottom: 'bottom N', negative: 'negative', blank: 'blank (missing)', scale: 'colour scale' };
export const RULE_COLOURS = ['red', 'green', 'amber', 'blue'] as const;
export const SHEET_CHARTS = ['column', 'bar', 'line', 'pie'] as const;

const S = (n: number) => z.string().max(n);
const Name = S(40).min(1);
export const ColumnSchema = z.object({
  name: Name, type: z.enum(COL_TYPES).default('text'),
  /** a computed column: "[Price] * [Qty]" — becomes a real Excel formula on every row */
  formula: S(200).default(''),
  currency: z.enum(CURRENCIES).default('INR'),
  decimals: z.number().int().min(0).max(4).default(2),
  /** what the totals row shows for this column ("auto": percentages are averaged, other numbers follow the sheet) */
  total: z.enum(['auto', 'sum', 'average', 'none']).default('auto'),
}).strict();
export type Column = z.infer<typeof ColumnSchema>;
export const CellSchema = z.union([z.string().max(500), z.number().finite(), z.null()]);
export type Cell = z.infer<typeof CellSchema>;
export const RuleSchema = z.object({ column: Name, op: z.enum(RULE_OPS), value: z.number().finite().default(0), value2: z.number().finite().default(0), color: z.enum(RULE_COLOURS).default('red') }).strict();
export type Rule = z.infer<typeof RuleSchema>;
export const SheetChartSchema = z.object({ type: z.enum(SHEET_CHARTS).default('column'), title: S(80).default(''), label: Name, values: z.array(Name).min(1).max(4) }).strict();
export type SheetChart = z.infer<typeof SheetChartSchema>;
export const SheetSchema = z.object({
  id: S(40).default(''),
  name: S(28).min(1).refine((n) => !/[\\/?*[\]:]/.test(n), 'a sheet name cannot contain \\ / ? * [ ] :'),
  columns: z.array(ColumnSchema).min(1).max(20),
  rows: z.array(z.array(CellSchema).max(20)).max(500),
  totals: z.enum(['none', 'sum', 'average']).default('none'),
  rules: z.array(RuleSchema).max(8).default([]),
  chart: SheetChartSchema.nullable().default(null),
  note: S(300).default(''),
}).strict()
  .refine((s) => new Set(s.columns.map((c) => c.name.toLowerCase())).size === s.columns.length, 'column names must be different')
  .refine((s) => s.rows.every((r) => r.length <= s.columns.length), 'a row has more cells than there are columns');
export type Sheet = z.infer<typeof SheetSchema>;
const Hex6 = z.string().regex(/^[0-9A-Fa-f]{6}$/);
export const BookStyleSchema = z.object({ head: Hex6.optional(), accent: Hex6.optional(), ink: Hex6.optional(), paper: Hex6.optional(), font: z.string().regex(FONT_NAME).optional() }).strict();
export type BookStyle = z.infer<typeof BookStyleSchema>;
/** every colour of a sheet, with the ones that were not chosen worked out */
export function sheetInks(s: BookStyle = {}) { const paper = s.paper ?? 'FFFFFF', head = s.head ?? s.accent ?? '0B1530'; const ink = s.ink && contrast(s.ink, paper) >= 1.4 ? s.ink : contrast('1F2937', paper) >= 5 ? '1F2937' : inkOn(paper); return { paper, head, onHead: inkOn(head), ink, band: s.paper || s.head || s.accent ? mix(paper, s.accent ?? head, 0.07) : 'F6F8FB', accent: s.accent ?? s.head ?? '1E40AF' }; }
export const BookSchema = z.object({
  id: S(40).default(''), title: S(140).min(1), project: S(80).default(''),
  sheets: z.array(SheetSchema).min(1).max(8),
  /** add a "Summary" sheet with Sum / Average / Min / Max / Count formulas for every number column */
  summary: z.boolean().default(true),
  /** colours and font of every sheet: header row, table text and cells, charts and lines */
  style: BookStyleSchema.optional(),
}).strict().refine((b) => new Set(b.sheets.map((s) => s.name.toLowerCase())).size === b.sheets.length, 'sheet names must be different')
  .refine((b) => !b.summary || !b.sheets.some((s) => s.name.toLowerCase() === 'summary'), 'a sheet is already called "Summary"');
export type Book = z.infer<typeof BookSchema>;

export const isNumericType = (t: ColType) => t === 'number' || t === 'currency' || t === 'percent';
export const colLetter = (i: number) => { let s = ''; let n = i + 1; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };

/* ------------------------------------------------------------------ formulas */
type Node =
  | { t: 'num'; v: number } | { t: 'ref'; name: string } | { t: 'neg'; a: Node }
  | { t: 'bin'; op: '+' | '-' | '*' | '/' | '^' | '>' | '<' | '>=' | '<=' | '=' | '<>'; a: Node; b: Node }
  | { t: 'fn'; name: 'ROUND' | 'MIN' | 'MAX' | 'ABS' | 'IF'; args: Node[] };
const FNS = ['ROUND', 'MIN', 'MAX', 'ABS', 'IF'] as const;
export class FormulaError extends Error {}
/** "[Price] * [Qty] * (1 - [Discount])" → a syntax tree. Only arithmetic, comparisons, column references and ROUND / MIN / MAX / ABS / IF. */
export function parseFormula(src: string): Node {
  const s = src.trim().replace(/^=/, ''); let i = 0;
  const ws = () => { while (/\s/.test(s[i] ?? '')) i++; };
  const peek = (t: string) => { ws(); return s.startsWith(t, i); };
  const eat = (t: string) => { if (!peek(t)) throw new FormulaError(`expected "${t}" at position ${i + 1}`); i += t.length; };
  const primary = (): Node => {
    ws(); const c = s[i];
    if (c === '(') { i++; const n = cmp(); eat(')'); return n; }
    if (c === '-') { i++; return { t: 'neg', a: primary() }; }
    if (c === '+') { i++; return primary(); }
    if (c === '[') { const j = s.indexOf(']', i); if (j < 0) throw new FormulaError('a column name is missing its "]"'); const name = s.slice(i + 1, j).trim(); i = j + 1; if (!name) throw new FormulaError('empty column name'); return { t: 'ref', name }; }
    const num = /^\d+(\.\d+)?%?/.exec(s.slice(i)); if (num) { i += num[0].length; return { t: 'num', v: num[0].endsWith('%') ? Number(num[0].slice(0, -1)) / 100 : Number(num[0]) }; }
    const fn = /^[A-Za-z]+/.exec(s.slice(i));
    if (fn) {
      const name = fn[0].toUpperCase() as (typeof FNS)[number];
      if (!FNS.includes(name)) throw new FormulaError(`unknown function "${fn[0]}" — use ROUND, MIN, MAX, ABS or IF, and [Column name] for columns`);
      i += fn[0].length; eat('('); const args: Node[] = [];
      if (!peek(')')) { args.push(cmp()); while (peek(',')) { i++; args.push(cmp()); } }
      eat(')');
      if (name === 'IF' && args.length !== 3) throw new FormulaError('IF needs three parts: IF(condition, if true, if false)');
      if ((name === 'ROUND') && args.length !== 2) throw new FormulaError('ROUND needs two parts: ROUND(value, digits)');
      if (name === 'ABS' && args.length !== 1) throw new FormulaError('ABS needs one value');
      if ((name === 'MIN' || name === 'MAX') && args.length < 1) throw new FormulaError(`${name} needs at least one value`);
      return { t: 'fn', name, args };
    }
    throw new FormulaError(c === undefined ? 'the formula ends too early' : `unexpected "${c}" at position ${i + 1}`);
  };
  const pow = (): Node => { let a = primary(); while (peek('^')) { i++; a = { t: 'bin', op: '^', a, b: primary() }; } return a; };
  const mul = (): Node => { let a = pow(); for (;;) { if (peek('*')) { i++; a = { t: 'bin', op: '*', a, b: pow() }; } else if (peek('/')) { i++; a = { t: 'bin', op: '/', a, b: pow() }; } else return a; } };
  const add = (): Node => { let a = mul(); for (;;) { if (peek('+')) { i++; a = { t: 'bin', op: '+', a, b: mul() }; } else if (peek('-')) { i++; a = { t: 'bin', op: '-', a, b: mul() }; } else return a; } };
  const cmp = (): Node => { const a = add(); for (const op of ['>=', '<=', '<>', '>', '<', '='] as const) if (peek(op)) { i += op.length; return { t: 'bin', op, a, b: add() }; } return a; };
  if (!s) throw new FormulaError('the formula is empty');
  const n = cmp(); ws(); if (i < s.length) throw new FormulaError(`unexpected "${s[i]}" at position ${i + 1}`);
  return n;
}
const refs = (n: Node): string[] => (n.t === 'ref' ? [n.name] : n.t === 'neg' ? refs(n.a) : n.t === 'bin' ? [...refs(n.a), ...refs(n.b)] : n.t === 'fn' ? n.args.flatMap(refs) : []);
/** Checks a column formula against the sheet: every [Column] exists, is a number column, and nothing refers to itself in a loop. */
export function checkFormula(sheet: Pick<Sheet, 'columns'>, colIndex: number, src: string): string | null {
  let n: Node; try { n = parseFormula(src); } catch (e) { return (e as Error).message; }
  for (const r of refs(n)) {
    const k = sheet.columns.findIndex((c) => c.name.toLowerCase() === r.toLowerCase());
    if (k < 0) return `there is no column called "${r}"`;
    if (k === colIndex) return 'a column cannot use itself';
    if (!isNumericType(sheet.columns[k].type)) return `"${r}" is not a number column`;
    if (sheet.columns[k].formula) { const seen = new Set([colIndex]); const walk = (j: number): boolean => { if (seen.has(j)) return true; seen.add(j); const f = sheet.columns[j].formula; if (!f) return false; try { return refs(parseFormula(f)).some((x) => { const q = sheet.columns.findIndex((c) => c.name.toLowerCase() === x.toLowerCase()); return q >= 0 && walk(q); }); } catch { return false; } }; if (walk(k)) return 'the formulas refer to each other in a loop'; }
  }
  return null;
}
/** what the totals row does for a column */
export function totalMode(c: Column, sheetMode: 'none' | 'sum' | 'average'): 'sum' | 'average' | 'none' {
  if (sheetMode === 'none' || !isNumericType(c.type) || c.total === 'none') return 'none';
  if (c.total !== 'auto') return c.total;
  return c.type === 'percent' ? 'average' : sheetMode;
}
/** a plain sum of columns ("[Rent] + [Food] + [Travel]"): an empty cell counts as nothing, so the total shows as soon as one is filled in */
const plainSum = (n: Node): boolean => n.t === 'bin' && n.op === '+' && [n.a, n.b].every((x) => x.t === 'ref' || plainSum(x));
/** Excel's text for a formula on one row ("C2*D2"); blank while any input is blank, like the preview. */
export function toExcel(n: Node, colOf: (name: string) => number, row: number): string {
  const ins = [...new Set(refs(n).map((r) => `${colLetter(colOf(r))}${row}`))];
  if (plainSum(n)) return `IF(COUNT(${ins.join(',')})=0,"",SUM(${refs(n).map((r) => `${colLetter(colOf(r))}${row}`).join(',')}))`;
  const body = toExcelExpr(n, colOf, row);
  return ins.length ? `IF(COUNT(${ins.join(',')})<${ins.length},"",${body})` : body;
}
function toExcelExpr(n: Node, colOf: (name: string) => number, row: number): string {
  const go = (x: Node): string => {
    switch (x.t) {
      case 'num': return String(x.v);
      case 'ref': return `${colLetter(colOf(x.name))}${row}`;
      case 'neg': return `-(${go(x.a)})`;
      case 'bin': return `(${go(x.a)}${x.op}${go(x.b)})`;
      case 'fn': return `${x.name}(${x.args.map(go).join(',')})`;
    }
  };
  return go(n);
}
/** The value a formula gives on one row (null when an input is missing or the maths is undefined, like Excel's #DIV/0!). */
export function evaluate(n: Node, get: (name: string) => number | null): number | null {
  if (plainSum(n)) { const v = refs(n).map(get).filter((x): x is number => x !== null); return v.length ? v.reduce((a, b) => a + b, 0) : null; }
  const go = (x: Node): number | null => {
    switch (x.t) {
      case 'num': return x.v;
      case 'ref': return get(x.name);
      case 'neg': { const a = go(x.a); return a === null ? null : -a; }
      case 'bin': {
        const a = go(x.a), b = go(x.b); if (a === null || b === null) return null;
        switch (x.op) {
          case '+': return a + b; case '-': return a - b; case '*': return a * b; case '/': return b === 0 ? null : a / b; case '^': { const r = a ** b; return Number.isFinite(r) ? r : null; }
          case '>': return +(a > b); case '<': return +(a < b); case '>=': return +(a >= b); case '<=': return +(a <= b); case '=': return +(a === b); case '<>': return +(a !== b);
        }
        return null;
      }
      case 'fn': {
        if (x.name === 'IF') { const c = go(x.args[0]); return c === null ? null : go(c ? x.args[1] : x.args[2]); }
        const v = x.args.map(go); if (v.some((q) => q === null)) return null; const n = v as number[];
        if (x.name === 'ROUND') { const k = 10 ** Math.round(n[1]); return Math.round(n[0] * k) / k; }
        if (x.name === 'ABS') return Math.abs(n[0]);
        return x.name === 'MIN' ? Math.min(...n) : Math.max(...n);
      }
    }
  };
  return go(n);
}

/* ------------------------------------------------------------------ values */
/** A typed cell → a number (or null): "₹1,200", "12.5%", "(300)" are understood. */
export function cellNumber(v: Cell, type: ColType): number | null {
  if (v === null || v === '') return null;
  if (typeof v === 'number') return v;
  let t = v.trim().replace(/[₹$€£,\s]/g, '').replace(/^(rs\.?|inr)/i, '');
  let neg = false; if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1); }
  const pct = t.endsWith('%'); if (pct) t = t.slice(0, -1);
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  let n = Number(t); if (neg) n = -n;
  return type === 'percent' && (pct || Math.abs(n) > 1) ? n / 100 : n;
}
/** Every row with formula columns worked out — what the preview shows and what Excel will calculate. */
export function computeSheet(sh: Sheet): Cell[][] {
  const idx = (name: string) => sh.columns.findIndex((c) => c.name.toLowerCase() === name.toLowerCase());
  const trees = sh.columns.map((c, k) => { if (!c.formula || checkFormula(sh, k, c.formula)) return null; try { return parseFormula(c.formula); } catch { return null; } });
  return sh.rows.map((r) => {
    const out: Cell[] = sh.columns.map((c, k) => (trees[k] ? null : isNumericType(c.type) ? cellNumber(r[k] ?? null, c.type) ?? (r[k] === undefined || r[k] === '' ? null : r[k]) : r[k] ?? null));
    const memo = new Map<number, number | null>();
    const val = (k: number, depth = 0): number | null => {
      if (memo.has(k)) return memo.get(k)!;
      const v = trees[k] && depth < 20 ? evaluate(trees[k]!, (n) => { const j = idx(n); return j < 0 ? null : val(j, depth + 1); }) : (typeof out[k] === 'number' ? out[k] as number : null);
      memo.set(k, v); return v;
    };
    sh.columns.forEach((_, k) => { if (trees[k]) out[k] = val(k); });
    return out;
  });
}
/** Number cells left empty — shown as "needs data", never guessed. */
export function missingCells(sh: Sheet): number { return sh.rows.reduce((a, r) => a + sh.columns.filter((c, k) => isNumericType(c.type) && !c.formula && (r[k] === null || r[k] === undefined || r[k] === '')).length, 0); }
export function bookIssues(b: Book): string[] {
  const out: string[] = [];
  b.sheets.forEach((s) => {
    s.columns.forEach((c, k) => { if (c.formula) { const e = checkFormula(s, k, c.formula); if (e) out.push(`${s.name} › ${c.name}: ${e}`); } });
    for (const r of s.rules) if (!s.columns.some((c) => c.name === r.column)) out.push(`${s.name}: a highlight rule uses a missing column "${r.column}"`);
    if (s.chart) for (const n of [s.chart.label, ...s.chart.values]) if (!s.columns.some((c) => c.name === n)) out.push(`${s.name}: the chart uses a missing column "${n}"`);
  });
  return out;
}
export const fmtCell = (v: Cell, c: Column): string => {
  if (v === null || v === '') return '';
  if (typeof v !== 'number') return String(v);
  const d = c.decimals;
  // the same grouping and signs as the Excel number formats the file uses
  if (c.type === 'percent') return `${(v * 100).toLocaleString('en-US', { maximumFractionDigits: Math.max(0, d - 1), minimumFractionDigits: 0 })}%`;
  const s = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: c.type === 'currency' ? d : 0, maximumFractionDigits: d });
  return `${v < 0 ? '-' : ''}${c.type === 'currency' ? CURRENCY_SIGN[c.currency] : ''}${s}`;
};
/** the workbook as a printable document: every sheet as a table with its calculated values and totals */
export function bookToDoc(b: Book): DocSpec {
  const k = sheetInks(b.style); const blocks: DocBlock[] = [];
  b.sheets.forEach((s, i) => {
    const values = computeSheet(s); const rows = values.map((r) => s.columns.map((c, j) => fmtCell(r[j], c)));
    if (s.totals !== 'none' && values.length) rows.push(s.columns.map((c, j) => {
      if (j === 0) return s.totals === 'sum' ? 'Total' : 'Average'; const mode = totalMode(c, s.totals); if (mode === 'none') return '';
      const n = values.map((r) => r[j]).filter((v): v is number => typeof v === 'number'); if (!n.length) return ''; const sum = n.reduce((x, y) => x + y, 0); return fmtCell(mode === 'sum' ? sum : sum / n.length, c);
    }));
    if (i) blocks.push({ type: 'break' });
    if (b.sheets.length > 1) blocks.push({ type: 'heading', text: s.name, level: 1 });
    blocks.push({ type: 'table', name: s.name.slice(0, 60), header: s.columns.map((c) => c.name), rows });
    if (s.note.trim()) blocks.push({ type: 'paragraph', text: s.note });
  });
  return { title: b.title, subtitle: '', blocks, style: { kind: 'general', font: 'sans', accent: k.accent === 'FFFFFF' ? '1E40AF' : k.accent, ...(b.style?.font ? { face: b.style.font } : {}), ...(b.style?.ink ? { ink: k.ink } : {}), ...(b.style?.paper ? { paper: k.paper } : {}), header: '', footer: '', pageNumbers: true, author: '', date: '', landscape: b.sheets.some((s) => s.columns.length > 6) } };
}
export const bookFileName = (title: string, ext: 'xlsx' | 'csv' | 'pdf') => `${(title.normalize('NFKD').replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, ' ').slice(0, 60) || 'NEXUS spreadsheet')}.${ext}`;
/** one sheet as CSV (computed values; formulas cannot live in a CSV) */
export function sheetCsv(sh: Sheet): string {
  // text that starts like a formula (= + - @, tab, CR) is prefixed with ' so a spreadsheet opening the CSV shows it
  // instead of running it ("CSV injection"); real numbers are written as numbers
  const q = (v: Cell) => { let s = v === null ? '' : String(v); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [sh.columns.map((c) => q(c.name)).join(','), ...computeSheet(sh).map((r) => r.map(q).join(','))].join('\r\n');
}
/** pasted or uploaded rows (first row = header) → a sheet with guessed column types; values are kept, not changed */
export function sheetFromRows(name: string, rows: string[][]): Sheet {
  const [header = [], ...body] = rows.filter((r) => r.some((c) => c.trim()));
  const width = Math.min(20, Math.max(header.length, ...body.map((r) => r.length), 1));
  const used = new Set<string>();
  const columns: Column[] = Array.from({ length: width }, (_, k) => {
    let n = (header[k] ?? '').trim().slice(0, 40) || `Column ${k + 1}`; const b = n; let j = 2; while (used.has(n.toLowerCase())) n = `${b.slice(0, 36)} ${j++}`; used.add(n.toLowerCase());
    const vals = body.map((r) => (r[k] ?? '').trim()).filter(Boolean);
    const type: ColType = !vals.length ? 'text' : vals.every((v) => /%$/.test(v) && cellNumber(v, 'percent') !== null) ? 'percent' : vals.every((v) => /^[₹$€£]|^rs\.?/i.test(v) && cellNumber(v, 'currency') !== null) ? 'currency' : vals.every((v) => cellNumber(v, 'number') !== null) ? 'number' : vals.every((v) => /^\d{4}-\d{2}-\d{2}$|^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(v)) ? 'date' : 'text';
    return { name: n, type, formula: '', total: 'auto' as const, currency: vals.some((v) => v.startsWith('$')) ? 'USD' : vals.some((v) => v.startsWith('€')) ? 'EUR' : vals.some((v) => v.startsWith('£')) ? 'GBP' : 'INR', decimals: 2 };
  });
  const out = body.slice(0, 500).map((r) => columns.map((c, k) => { const v = (r[k] ?? '').trim(); if (!v) return null; return isNumericType(c.type) ? cellNumber(v, c.type) : v.slice(0, 500); }));
  return { id: '', name: name.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 28) || 'Data', columns, rows: out, totals: 'none', rules: [], chart: null, note: '' };
}
/** CSV / TSV text → rows (handles quoted fields) */
export function parseDelimited(text: string): string[][] {
  const delim = (text.split('\n')[0].match(/\t/g)?.length ?? 0) > (text.split('\n')[0].match(/,/g)?.length ?? 0) ? '\t' : ',';
  const rows: string[][] = []; let row: string[] = []; let f = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; continue; }
    if (c === '"') q = true; else if (c === delim) { row.push(f); f = ''; } else if (c === '\n') { row.push(f.replace(/\r$/, '')); rows.push(row); row = []; f = ''; } else f += c;
  }
  if (f || row.length) { row.push(f.replace(/\r$/, '')); rows.push(row); }
  return rows.slice(0, 2001);
}

/* ------------------------------------------------------------------ AI brief, requests and commands */
export const SheetBriefSchema = z.object({
  prompt: z.string().trim().min(3).max(2000),
  /** data the user typed or pasted (kept exactly); without it numbers stay empty */
  data: z.string().max(60_000).default(''), dataName: z.string().max(120).default(''),
}).strict();
export type SheetBrief = z.infer<typeof SheetBriefSchema>;
export function isSheetRequest(text: string): boolean {
  const t = asEnglishAsk(text).toLowerCase();
  if (/\bhow (do|can|to)\b/.test(t)) return false;
  return /\b(create|make|build|generate|prepare|set up|design)\b/.test(t) && /\b(spreadsheet|excel|xlsx|workbook|budget sheet|tracker|expense sheet|sheet)\b/.test(t) && !/\b(presentation|slides?|deck)\b/.test(t);
}
export type SheetCommand =
  | { kind: 'export'; format: 'xlsx' | 'csv' | 'pdf' }
  | { kind: 'totals'; mode: 'sum' | 'average' | 'none' }
  | { kind: 'chart'; type: (typeof SHEET_CHARTS)[number] }
  | { kind: 'removeChart' }
  | { kind: 'addRows'; n: number }
  | { kind: 'summary'; on: boolean }
  | { kind: 'ai'; instruction: string }
  | { kind: 'unknown'; text: string };
export function parseSheetCommand(text: string): SheetCommand {
  const t = text.toLowerCase().replace(/^(nexus|hey nexus|ok nexus)[,:]?\s*/, '').trim();
  if (/\b(export|download|save)\b/.test(t) && /\bpdf\b/.test(t)) return { kind: 'export', format: 'pdf' };
  if (/\b(export|download|save)\b/.test(t) && /\bcsv\b/.test(t)) return { kind: 'export', format: 'csv' };
  if (/\b(export|download|save)\b/.test(t) && /\b(excel|xlsx|spreadsheet|workbook|file)\b/.test(t)) return { kind: 'export', format: 'xlsx' };
  if (/\b(remove|delete|hide)\b.*\bchart\b/.test(t)) return { kind: 'removeChart' };
  if (/\b(add|insert|make|create|show)\b.*\b(chart|graph)\b/.test(t)) return { kind: 'chart', type: /\bpie\b/.test(t) ? 'pie' : /\bline\b|\btrend\b/.test(t) ? 'line' : /\b(bar|horizontal)\b/.test(t) ? 'bar' : 'column' };
  if (/\b(total|totals|sum)\b/.test(t) && /\b(remove|hide|no|without)\b/.test(t)) return { kind: 'totals', mode: 'none' };
  if (/\b(add|show|include)\b.*\b(totals?|sum)\b/.test(t)) return { kind: 'totals', mode: 'sum' };
  if (/\b(add|show|include)\b.*\baverages?\b/.test(t)) return { kind: 'totals', mode: 'average' };
  if (/\bsummary\b/.test(t)) return { kind: 'summary', on: !/\b(remove|hide|no|without|delete)\b/.test(t) };
  const rows = /\badd\s+(\d{1,3})\s+(?:more\s+|empty\s+|blank\s+|new\s+)*rows?(?:\s+(?:please|at the end))?[\s.!]*$/.exec(t); if (rows) return { kind: 'addRows', n: Math.min(200, Number(rows[1])) };
  if (/\b(add|insert|create|change|rename|remove|delete|make|split|calculate|compute)\b/.test(t) && /\b(column|sheet|formula|tab|rows?|percentage|profit|margin|difference|growth)\b/.test(t)) return { kind: 'ai', instruction: text.trim().slice(0, 400) };
  return { kind: 'unknown', text };
}
