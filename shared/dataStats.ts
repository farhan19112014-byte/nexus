/**
 * Department 7 — data analysis. Exact statistics computed in code (the AI only explains them afterwards and is told
 * to use these numbers only). Works on a table of strings (an extracted CSV / Excel sheet); the original data is
 * never modified — every function returns new values.
 */
export type ColType = 'number' | 'date' | 'category' | 'text' | 'empty';
export interface NumStats { count: number; missing: number; mean: number; median: number; min: number; max: number; std: number; sum: number; q1: number; q3: number; outliers: number }
export interface ColumnProfile {
  name: string; type: ColType; count: number; missing: number; unique: number;
  num?: NumStats; top?: { value: string; count: number }[];
  date?: { min: string; max: string };
  /** for number columns over rows in order (or over the date column, when there is one): slope per step + direction */
  trend?: { slope: number; r2: number; direction: 'rising' | 'falling' | 'flat' };
}
export interface DataProfile { rows: number; columns: ColumnProfile[]; correlations: { a: string; b: string; r: number }[]; dateColumn: string | null; warnings: string[] }

const MISSING = new Set(['', 'na', 'n/a', 'null', 'none', '-', 'nan', '#n/a']);
export const isMissing = (v: string | undefined) => v === undefined || MISSING.has(v.trim().toLowerCase());
/** "1,234.5", "₹ 1,200", "45%", "(30)" → numbers; plain words → null */
export function toNumber(v: string): number | null {
  let s = v.trim(); if (!s) return null;
  const neg = /^\(.*\)$/.test(s); if (neg) s = s.slice(1, -1);
  s = s.replace(/^[₹$€£¥]\s?/, '').replace(/\s?(%|[₹$€£¥])$/, '').replace(/,(?=\d{2,3}(\D|$))/g, '').replace(/\s/g, '');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
  const n = Number(s); return Number.isFinite(n) ? (neg ? -n : n) : null;
}
export function toDate(v: string): number | null {
  const s = v.trim();
  if (!/^\d{4}-\d{1,2}(-\d{1,2})?([ T].*)?$|^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$|^[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}$|^\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}$/.test(s)) return null;
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(s);
  // day/month/year (as used in India and most of the world) when ambiguous
  const t = dmy ? Date.UTC(Number(dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])) : Date.parse(s.length === 7 ? `${s}-01` : s);
  return Number.isFinite(t) ? t : null;
}
const quantile = (sorted: number[], q: number) => { if (!sorted.length) return NaN; const p = (sorted.length - 1) * q, lo = Math.floor(p), hi = Math.ceil(p); return sorted[lo] + (sorted[hi] - sorted[lo]) * (p - lo); };
export function numStats(xs: number[], missing: number): NumStats {
  const s = [...xs].sort((a, b) => a - b), n = s.length, sum = s.reduce((a, b) => a + b, 0), mean = n ? sum / n : NaN;
  const std = n > 1 ? Math.sqrt(s.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : 0;
  const q1 = quantile(s, 0.25), q3 = quantile(s, 0.75), iqr = q3 - q1;
  const outliers = iqr > 0 ? s.filter((x) => x < q1 - 1.5 * iqr || x > q3 + 1.5 * iqr).length : 0;
  return { count: n, missing, mean, median: quantile(s, 0.5), min: s[0] ?? NaN, max: s[n - 1] ?? NaN, std, sum, q1, q3, outliers };
}
/** least-squares line through (x, y); r² says how well a straight line fits */
export function linearFit(x: number[], y: number[]): { slope: number; intercept: number; r2: number } {
  const n = Math.min(x.length, y.length); if (n < 2) return { slope: 0, intercept: y[0] ?? 0, r2: 0 };
  const mx = x.slice(0, n).reduce((a, b) => a + b, 0) / n, my = y.slice(0, n).reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  const slope = sxx ? sxy / sxx : 0; return { slope, intercept: my - slope * mx, r2: sxx && syy ? (sxy * sxy) / (sxx * syy) : 0 };
}
export function pearson(a: number[], b: number[]): number { const f = linearFit(a, b); return Math.sign(f.slope) * Math.sqrt(f.r2); }

/** First row is the header when it has no numbers and the next row has some (or when it is all distinct text). */
export function splitHeader(rows: string[][]): { header: string[]; body: string[][] } {
  if (!rows.length) return { header: [], body: [] };
  const first = rows[0], second = rows[1] ?? [];
  const firstHasNum = first.some((v) => toNumber(v) !== null), secondHasNum = second.some((v) => toNumber(v) !== null);
  const isHeader = !firstHasNum && (secondHasNum || new Set(first).size === first.length);
  const width = Math.max(...rows.map((r) => r.length));
  const header = Array.from({ length: width }, (_, i) => (isHeader ? first[i]?.trim() : '') || `Column ${i + 1}`);
  return { header, body: isHeader ? rows.slice(1) : rows };
}

export function profile(rows: string[][]): DataProfile & { header: string[] } {
  const { header, body } = splitHeader(rows);
  const warnings: string[] = [];
  const cols: ColumnProfile[] = header.map((name, ci) => {
    const vals = body.map((r) => r[ci] ?? '');
    const present = vals.filter((v) => !isMissing(v)); const missing = vals.length - present.length;
    const nums = present.map(toNumber); const numOk = nums.filter((n): n is number => n !== null);
    const dates = present.map(toDate).filter((d): d is number => d !== null);
    const unique = new Set(present).size;
    const base = { name, count: present.length, missing, unique };
    if (!present.length) return { ...base, type: 'empty' as const };
    if (numOk.length >= present.length * 0.9) {
      if (numOk.length < present.length) warnings.push(`"${name}": ${present.length - numOk.length} value(s) are not numbers and were left out of its statistics.`);
      return { ...base, type: 'number' as const, num: numStats(numOk, missing) };
    }
    if (dates.length >= present.length * 0.9) return { ...base, type: 'date' as const, date: { min: new Date(Math.min(...dates)).toISOString().slice(0, 10), max: new Date(Math.max(...dates)).toISOString().slice(0, 10) } };
    const counts = new Map<string, number>(); for (const v of present) counts.set(v.trim(), (counts.get(v.trim()) ?? 0) + 1);
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([value, count]) => ({ value: value.slice(0, 80), count }));
    return { ...base, type: unique <= Math.max(20, present.length * 0.5) ? 'category' as const : 'text' as const, top };
  });
  const dateCol = cols.find((c) => c.type === 'date') ?? null;
  const ix = header.indexOf(dateCol?.name ?? '\u0000');
  // trend of each number column: over the date column when there is one, otherwise over row order
  for (const [ci, c] of cols.entries()) {
    if (c.type !== 'number') continue;
    const pts = body.map((r, i) => [ix >= 0 ? toDate(r[ix] ?? '') : i, toNumber(r[ci] ?? '')] as const).filter((p): p is readonly [number, number] => p[0] !== null && p[1] !== null).sort((a, b) => a[0] - b[0]);
    if (pts.length < 4) continue;
    const f = linearFit(pts.map((_, i) => i), pts.map((p) => p[1]));
    const rel = c.num && c.num.std ? Math.abs(f.slope) * pts.length / c.num.std : 0;
    c.trend = { slope: f.slope, r2: f.r2, direction: f.r2 < 0.2 || rel < 0.5 ? 'flat' : f.slope > 0 ? 'rising' : 'falling' };
  }
  const numCols = cols.map((c, i) => [c, i] as const).filter(([c]) => c.type === 'number').slice(0, 12);
  const correlations: DataProfile['correlations'] = [];
  for (let a = 0; a < numCols.length; a++) for (let b = a + 1; b < numCols.length; b++) {
    const pairs = body.map((r) => [toNumber(r[numCols[a][1]] ?? ''), toNumber(r[numCols[b][1]] ?? '')]).filter((p): p is [number, number] => p[0] !== null && p[1] !== null);
    if (pairs.length < 5) continue;
    const r = pearson(pairs.map((p) => p[0]), pairs.map((p) => p[1]));
    if (Number.isFinite(r)) correlations.push({ a: numCols[a][0].name, b: numCols[b][0].name, r });
  }
  correlations.sort((x, y) => Math.abs(y.r) - Math.abs(x.r));
  const missingCols = cols.filter((c) => c.missing > 0 && body.length && c.missing / body.length > 0.2);
  if (missingCols.length) warnings.push(`More than 20% missing values in: ${missingCols.map((c) => `"${c.name}"`).join(', ')}.`);
  if (body.length < 5) warnings.push('Very few rows: statistics will not be reliable.');
  return { rows: body.length, columns: cols, correlations: correlations.slice(0, 10), dateColumn: dateCol?.name ?? null, warnings, header };
}

const r3 = (n: number) => (Number.isFinite(n) ? Number(n.toPrecision(4)) : n);
/** Compact text of the profile for the AI explanation (numbers rounded to 4 significant digits). */
export function profileText(p: DataProfile): string {
  const lines = [`Rows: ${p.rows}. Columns: ${p.columns.length}.${p.dateColumn ? ` Date column: ${p.dateColumn}.` : ''}`];
  for (const c of p.columns) {
    let s = `- ${c.name} [${c.type}] values ${c.count}, missing ${c.missing}, unique ${c.unique}`;
    if (c.num) s += `; mean ${r3(c.num.mean)}, median ${r3(c.num.median)}, min ${r3(c.num.min)}, max ${r3(c.num.max)}, std ${r3(c.num.std)}, sum ${r3(c.num.sum)}, outliers ${c.num.outliers}`;
    if (c.trend) s += `; trend ${c.trend.direction} (slope ${r3(c.trend.slope)} per row, r² ${r3(c.trend.r2)})`;
    if (c.date) s += `; from ${c.date.min} to ${c.date.max}`;
    if (c.top) s += `; most common: ${c.top.slice(0, 5).map((t) => `${t.value} (${t.count})`).join(', ')}`;
    lines.push(s);
  }
  if (p.correlations.length) lines.push(`Correlations (Pearson r): ${p.correlations.slice(0, 6).map((c) => `${c.a}~${c.b} ${r3(c.r)}`).join('; ')}`);
  if (p.warnings.length) lines.push(`Data-quality notes: ${p.warnings.join(' ')}`);
  return lines.join('\n').slice(0, 20000);
}
