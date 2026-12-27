/**
 * Creation Studio — the spreadsheet session. Data the user gives is placed into sheets exactly as given (the AI only
 * designs structure: formula columns, totals, highlights, charts); without data the AI designs a template whose number
 * cells stay empty. Every edit is saved to My files.
 */
import { BookSchema, bookToDoc, bookFileName, bookIssues, parseDelimited, parseSheetCommand, sheetCsv, sheetFromRows, isSheetRequest,
  type Book, type BookStyle, type Cell, type Column, type Rule, type Sheet, type SheetBrief, type SheetChart } from '../../shared/sheetBook';
import { newId } from '../../shared/deck';
import { nextLook, parseLook, withoutMode } from '../../shared/look';
import { missingFont } from './deckController';
import { saveBlob, studioPost, StudioError, type Extracted } from '../studios/api';
import { API_BASE, WEB_DEMO } from '../webDemo';
import { creations, debouncedSave } from './store';
import { specFile } from './specFile';

export type SheetPhase = 'brief' | 'book';
export interface SheetState { phase: SheetPhase; brief: SheetBrief; book: Book | null; selected: number; busy: string | null; error: string | null; note: string | null; artifactId: string | null; tables: { name: string; rows: string[][] }[] }
export interface SheetData { book: Book; brief?: SheetBrief }
type Patch = Pick<Sheet, 'name' | 'columns' | 'totals' | 'rules' | 'chart' | 'note'> & { rows?: Sheet['rows'] };
/** what a change did, in words; null when it did nothing */
export function sheetChange(a: Sheet, b: Sheet): string | null {
  const said: string[] = []; const low = (s: Sheet) => s.columns.map((c) => c.name.toLowerCase()); const A = low(a), B = low(b);
  const added = b.columns.filter((c) => !A.includes(c.name.toLowerCase())), gone = a.columns.filter((c) => !B.includes(c.name.toLowerCase())); const list = (x: { name: string }[]) => x.map((c) => `“${c.name}”`).join(', ');
  if (added.length && added.length === gone.length && a.columns.length === b.columns.length) said.push(`renamed ${list(gone)} to ${list(added)}`); else { if (added.length) said.push(`added the column${added.length > 1 ? 's' : ''} ${list(added)}`); if (gone.length) said.push(`removed the column${gone.length > 1 ? 's' : ''} ${list(gone)}`); }
  const d = b.rows.length - a.rows.length; if (d) said.push(`${d > 0 ? 'added' : 'removed'} ${Math.abs(d)} row${Math.abs(d) > 1 ? 's' : ''}`);
  if (d >= 0) { let n = 0; a.rows.forEach((row, i) => b.columns.forEach((c, k) => { const o = A.indexOf(c.name.toLowerCase()); if (o >= 0 && !c.formula && (row[o] ?? null) !== (b.rows[i][k] ?? null)) n++; })); if (n) said.push(`filled in or changed ${n} cell${n > 1 ? 's' : ''}`); }
  const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
  if (!said.length && !same(a.columns, b.columns)) said.push('changed the columns'); if (!same(a.rules, b.rules)) said.push('changed the highlights'); if (!same(a.chart, b.chart)) said.push(b.chart ? 'changed the chart' : 'removed the chart'); if (a.totals !== b.totals) said.push(b.totals === 'none' ? 'removed the totals row' : 'changed the totals row'); if (a.name !== b.name) said.push(`named the sheet “${b.name}”`);
  if (!said.length) return null; const s = said.length > 1 ? `${said.slice(0, -1).join(', ')} and ${said.at(-1)}` : said[0]; return `${s.charAt(0).toUpperCase()}${s.slice(1)}.`;
}
const emptyBrief = (): SheetBrief => ({ prompt: '', data: '', dataName: '' });

export async function sheetFile(b: Book): Promise<Blob> {
  const p = BookSchema.safeParse(b); if (!p.success) throw new StudioError(`This workbook has a problem: ${p.error.issues[0].path.join(' › ')} — ${p.error.issues[0].message}`);
  const issues = bookIssues(p.data); if (issues.length) throw new StudioError(issues[0]);
  if (WEB_DEMO) throw new StudioError('Exporting needs the NEXUS server (this is the offline web demo).');
  let r: Response;
  try { r = await fetch(`${API_BASE}/api/files/sheet`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ book: p.data }), signal: AbortSignal.timeout(90_000) }); }
  catch { throw new StudioError('Could not reach the NEXUS server.'); }
  if (!r.ok) { const j = await r.json().catch(() => ({})) as { error?: string; issues?: string[] }; throw new StudioError(`${j.error ?? 'The file could not be created.'}${j.issues?.length ? ` — ${j.issues[0]}` : ''}`); }
  return r.blob();
}
const uniqueName = (names: string[], base: string, max = 40) => { let n = base.slice(0, max); let k = 2; while (names.some((x) => x.toLowerCase() === n.toLowerCase())) n = `${base.slice(0, max - 3)} ${k++}`; return n; };

export class SheetController {
  version = 0;
  private saver = debouncedSave(() => this.save());
  s: SheetState = { phase: 'brief', brief: emptyBrief(), book: null, selected: 0, busy: null, error: null, note: null, artifactId: null, tables: [] };
  onAnnounce: ((text: string) => void) | null = null;
  private subs = new Set<() => void>();
  subscribe(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f); }; }
  private set(p: Partial<SheetState>) { this.s = { ...this.s, ...p }; this.version++; this.subs.forEach((f) => f()); }
  private say(t: string) { this.set({ note: t }); this.onAnnounce?.(t); }
  /** forget the last message or error (the chat reads the next one as the answer to its own step) */
  clearStatus() { this.set({ note: null, error: null }); }
  private async run<T>(label: string, f: () => Promise<T>): Promise<T | undefined> {
    this.set({ busy: label, error: null });
    try { return await f(); } catch (e) { this.set({ error: (e as Error).message }); return undefined; } finally { this.set({ busy: null }); }
  }
  reset() { this.set({ phase: 'brief', brief: emptyBrief(), book: null, selected: 0, error: null, note: null, artifactId: null, tables: [] }); }
  setBrief(p: Partial<SheetBrief>) { this.set({ brief: { ...this.s.brief, ...p } }); }
  /** an uploaded file's tables (CSV, Excel, Word tables…) become the data, kept exactly */
  useFile(x: Extracted) {
    const tables = x.tables.length ? x.tables : x.text.trim() ? [{ name: x.name.replace(/\.[^.]+$/, ''), rows: parseDelimited(x.text) }] : [];
    if (!tables.length) { this.set({ error: 'No table was found in that file.' }); return; }
    this.set({ tables: tables.slice(0, 6), brief: { ...this.s.brief, dataName: x.name, data: '' }, error: null });
  }
  clearData() { this.set({ tables: [], brief: { ...this.s.brief, data: '', dataName: '' } }); }

  /* -------------------------------------------------------------- make */
  async make() {
    const b = this.s.brief;
    const tables = this.s.tables.length ? this.s.tables : b.data.trim() ? [{ name: 'Data', rows: parseDelimited(b.data) }] : [];
    if (b.prompt.trim().length < 3 && !tables.length) { this.set({ error: 'Describe the spreadsheet, or add your data.' }); return; }
    if (!tables.length) {
      const r = await this.run('Designing the spreadsheet', () => studioPost<{ book: Book }>('/api/create/sheet/design', { prompt: b.prompt, data: '', dataName: '' }, 120_000));
      if (!r) return;
      const book: Book = { ...r.book, id: newId(), sheets: r.book.sheets.map((s) => ({ ...s, id: newId() })) };
      this.set({ book, phase: 'book', selected: 0 }); await this.save();
      const empty = book.sheets.reduce((a, s) => a + s.rows.reduce((q, row) => q + s.columns.filter((c, k) => c.type !== 'text' && c.type !== 'date' && !c.formula && row[k] === null).length, 0), 0);
      this.say(`Your spreadsheet “${book.title}” is ready${empty ? ` — ${empty} number cells are empty for you to fill in (NEXUS doesn't make up figures)` : ''}.`);
      return;
    }
    // the user's data, exactly as given; then the AI adds structure on top
    const used: string[] = [];
    const sheets = tables.slice(0, 6).map((t) => { const s = sheetFromRows(t.name, t.rows); const name = uniqueName(used, s.name.toLowerCase() === 'summary' ? 'Data' : s.name, 28); used.push(name); return { ...s, id: newId(), name }; });
    const book: Book = { id: newId(), title: (b.prompt.trim() || b.dataName.replace(/\.[^.]+$/, '') || 'Spreadsheet').slice(0, 140), project: '', summary: true, sheets };
    this.set({ book, phase: 'book', selected: 0 }); await this.save();
    if (b.prompt.trim().length >= 3) await this.enhance(0, `Organise this data for: ${b.prompt.trim()}. Add useful formula columns, a totals row, helpful highlight rules and a chart if they fit.`);
    else this.say(`Imported ${sheets.reduce((a, s) => a + s.rows.length, 0)} rows. Add formulas, totals, highlights or a chart — or ask me to.`);
  }
  /** the AI changes one sheet's structure (formula columns, totals, highlights, chart); the data stays as it is */
  async enhance(i: number, instruction: string) {
    const book = this.s.book; const sh = book?.sheets[i]; if (!book || !sh) return;
    const r = await this.run(`Updating “${sh.name}”`, () => studioPost<{ patch: Patch }>('/api/create/sheet/enhance', { prompt: this.s.brief.prompt, instruction, sheet: sh }, 90_000));
    if (!r) return;
    this.applyPatch(i, r.patch);
    const did = sheetChange(sh, this.s.book!.sheets[i]);
    if (did) this.say(did); else this.set({ error: 'nothing in the sheet was changed. Say which row or column and the value, like “rent for January is 15000”, or type it under **Edit in detail**.' });
  }
  applyPatch(i: number, p: Patch) {
    this.editSheet(i, (sh) => {
      const rows = p.rows ?? sh.rows.map((row) => p.columns.map((c) => { const k = sh.columns.findIndex((o) => o.name.toLowerCase() === c.name.toLowerCase()); return k >= 0 && !c.formula ? row[k] ?? null : null; }));
      return { ...sh, ...p, rows };
    });
  }

  /* -------------------------------------------------------------- editing */
  private edit(f: (b: Book) => Book, selected?: number) {
    if (!this.s.book) return;
    const book = f(this.s.book);
    this.set({ book, ...(selected !== undefined ? { selected: Math.max(0, Math.min(book.sheets.length - 1, selected)) } : {}) });
    this.saver.soon();
  }
  editSheet(i: number, f: (s: Sheet) => Sheet) { this.edit((b) => ({ ...b, sheets: b.sheets.map((s, k) => (k === i ? f(s) : s)) })); }
  select(i: number) { this.set({ selected: i }); }
  setMeta(p: Partial<Pick<Book, 'title' | 'project' | 'summary'>>) { this.edit((b) => ({ ...b, ...p })); }
  setCell(i: number, r: number, c: number, v: Cell) { this.editSheet(i, (s) => ({ ...s, rows: s.rows.map((row, k) => (k === r ? s.columns.map((_, j) => (j === c ? v : row[j] ?? null)) : row)) })); }
  addRows(i: number, n = 1) { this.editSheet(i, (s) => ({ ...s, rows: [...s.rows, ...Array.from({ length: Math.min(n, 500 - s.rows.length) }, () => s.columns.map(() => null))] })); }
  removeRow(i: number, r: number) { this.editSheet(i, (s) => ({ ...s, rows: s.rows.filter((_, k) => k !== r) })); }
  setColumn(i: number, c: number, p: Partial<Column>) {
    this.editSheet(i, (s) => {
      const old = s.columns[c]; const col = { ...old, ...p };
      // a renamed column keeps working in formulas, highlights and the chart
      const rename = (n: string) => (p.name !== undefined && n === old.name ? col.name : n);
      const fix = (f: string) => (p.name !== undefined && f ? f.replace(new RegExp(`\\[\\s*${old.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\]`, 'gi'), `[${col.name}]`) : f);
      return { ...s, columns: s.columns.map((x, k) => (k === c ? col : { ...x, formula: fix(x.formula) })), rules: s.rules.map((r) => ({ ...r, column: rename(r.column) })), chart: s.chart ? { ...s.chart, label: rename(s.chart.label), values: s.chart.values.map(rename) } : null };
    });
  }
  addColumn(i: number, formula = '') {
    this.editSheet(i, (s) => {
      if (s.columns.length >= 20) return s;
      const name = uniqueName(s.columns.map((c) => c.name), formula ? 'Calculated' : `Column ${s.columns.length + 1}`);
      return { ...s, columns: [...s.columns, { name, type: formula ? 'number' : 'text', formula, currency: 'INR', decimals: 2, total: 'auto' }], rows: s.rows.map((r) => [...s.columns.map((_, k) => r[k] ?? null), null]) };
    });
  }
  removeColumn(i: number, c: number) {
    this.editSheet(i, (s) => {
      if (s.columns.length <= 1) return s;
      const name = s.columns[c].name;
      const chart = s.chart && s.chart.label !== name ? { ...s.chart, values: s.chart.values.filter((v) => v !== name) } : null;
      return { ...s, columns: s.columns.filter((_, k) => k !== c), rows: s.rows.map((r) => r.filter((_, k) => k !== c)), rules: s.rules.filter((r) => r.column !== name), chart: chart && chart.values.length ? chart : null };
    });
  }
  moveColumn(i: number, c: number, d: -1 | 1) { this.editSheet(i, (s) => { const j = c + d; if (j < 0 || j >= s.columns.length) return s; const sw = <T,>(a: T[]) => { const b = a.slice(); [b[c], b[j]] = [b[j], b[c]]; return b; }; return { ...s, columns: sw(s.columns), rows: s.rows.map((r) => sw(s.columns.map((_, k) => r[k] ?? null))) }; }); }
  setSheet(i: number, p: Partial<Pick<Sheet, 'name' | 'totals' | 'note'>>) { this.editSheet(i, (s) => ({ ...s, ...p })); }
  setRules(i: number, rules: Rule[]) { this.editSheet(i, (s) => ({ ...s, rules })); }
  setChart(i: number, chart: SheetChart | null) { this.editSheet(i, (s) => ({ ...s, chart })); }
  /** a sensible chart for a sheet: the first text column against the first number columns */
  defaultChart(s: Sheet, type: SheetChart['type'] = 'column'): SheetChart | null {
    const label = s.columns.find((c) => c.type === 'text' || c.type === 'date'); const nums = s.columns.filter((c) => c.type !== 'text' && c.type !== 'date');
    if (!label || !nums.length) return null;
    return { type, title: '', label: label.name, values: (type === 'pie' ? nums.slice(-1) : nums.slice(0, 2)).map((c) => c.name) };
  }
  addSheet() {
    this.edit((b) => {
      if (b.sheets.length >= 8) return b;
      const name = uniqueName(b.sheets.map((s) => s.name).concat(b.summary ? ['Summary'] : []), `Sheet ${b.sheets.length + 1}`, 28);
      return { ...b, sheets: [...b.sheets, { id: newId(), name, columns: [{ name: 'Item', type: 'text', formula: '', currency: 'INR', decimals: 2, total: 'auto' }, { name: 'Amount', type: 'number', formula: '', currency: 'INR', decimals: 2, total: 'auto' }], rows: Array.from({ length: 5 }, () => [null, null]), totals: 'sum', rules: [], chart: null, note: '' }] };
    }, (this.s.book?.sheets.length ?? 1));
  }
  removeSheet(i: number) { if ((this.s.book?.sheets.length ?? 0) <= 1) { this.set({ error: 'A workbook needs at least one sheet.' }); return; } this.edit((b) => ({ ...b, sheets: b.sheets.filter((_, k) => k !== i) }), Math.max(0, i - 1)); }
  /** paste rows (first row = header) into a new sheet */
  pasteSheet(text: string) {
    const rows = parseDelimited(text); if (rows.length < 2) { this.set({ error: 'Paste at least a header row and one data row.' }); return; }
    this.edit((b) => { if (b.sheets.length >= 8) return b; const s = sheetFromRows('Pasted', rows); return { ...b, sheets: [...b.sheets, { ...s, id: newId(), name: uniqueName(b.sheets.map((x) => x.name).concat(['Summary']), 'Pasted', 28) }] }; }, (this.s.book?.sheets.length ?? 1));
  }

  /* -------------------------------------------------------------- files */
  async exportFile(format: 'xlsx' | 'csv' | 'pdf') {
    const b = this.s.book; if (!b) return;
    if (format === 'csv') { const s = b.sheets[this.s.selected] ?? b.sheets[0]; saveBlob(new Blob(['﻿', sheetCsv(s)], { type: 'text/csv;charset=utf-8' }), bookFileName(`${b.title} - ${s.name}`, 'csv')); this.say(`Downloaded “${s.name}” as CSV (values only — CSV files cannot keep formulas).`); return; }
    if (format === 'pdf') { await this.run('Creating the PDF', async () => saveBlob(await specFile(bookToDoc(b), 'pdf'), bookFileName(b.title, 'pdf'))); if (!this.s.error) this.say(`Downloaded “${bookFileName(b.title, 'pdf')}”.`); return; }
    await this.run('Creating the Excel file', async () => saveBlob(await sheetFile(b), bookFileName(b.title, 'xlsx')));
    if (!this.s.error) this.say(`Downloaded “${bookFileName(b.title, 'xlsx')}”.`);
  }
  async save() {
    const b = this.s.book; if (!b) return;
    const id = this.s.artifactId ?? b.id; const now = Date.now();
    const old = await creations.get(id).catch(() => undefined);
    await creations.put({ id, kind: 'sheet', name: b.title, project: b.project, createdAt: old?.createdAt ?? now, updatedAt: now, data: { book: b, brief: { ...this.s.brief, data: this.s.brief.data.slice(0, 20_000) } } satisfies SheetData, prompt: this.s.brief.prompt })
      .catch(() => this.set({ note: 'This browser could not save the spreadsheet; download it to keep it.' }));
    if (!this.s.artifactId) this.set({ artifactId: id });
  }
  load(id: string, data: SheetData) {
    const p = BookSchema.safeParse(data.book); if (!p.success) { this.set({ error: 'That saved spreadsheet could not be opened.' }); return; }
    this.set({ book: p.data, brief: data.brief ?? { ...emptyBrief(), prompt: p.data.title }, phase: 'book', selected: 0, artifactId: id, error: null, note: null, tables: [] });
  }

  setStyle(p: Partial<BookStyle>) { this.edit((b) => ({ ...b, style: { ...b.style, ...p } })); }
  async restyle(text: string): Promise<boolean> {
    const c = withoutMode(parseLook(text)); const b = this.s.book; if (!b || !c) return false;
    const font = await missingFont(c.look); if (font) { this.set({ error: `I couldn't find a font called “${font}”. Try its exact name from fonts.google.com.` }); return true; }
    const l = c.shuffle ? nextLook(b.style?.head ?? '0B1433').look : c.look; const p: Partial<BookStyle> = {};
    if (c.whole || c.shuffle) { p.head = l.cover; p.accent = l.accent; if (l.page && l.page !== 'FFFFFF') p.paper = l.page; else if (b.style?.paper) p.paper = 'FFFFFF'; }
    else { if (l.head) p.head = l.head; if (l.accent) p.accent = l.accent; if (l.page) p.paper = l.page; if (l.text) p.ink = l.text; }
    if (l.bodyFont ?? l.headFont) p.font = l.bodyFont ?? l.headFont;
    if (!Object.keys(p).length) return false;
    this.setStyle(p); this.say(c.shuffle ? 'Changed the colours.' : c.say); return true;
  }
  /* -------------------------------------------------------------- voice / text */
  async command(text: string): Promise<string> {
    const t = text.trim(); if (!t) return '';
    const b = this.s.book;
    if (!b || (isSheetRequest(t) && parseSheetCommand(t).kind === 'unknown')) {
      if (!isSheetRequest(t)) { this.setBrief({ prompt: t }); return 'Got it — add data if you have it, then press “Create spreadsheet”.'; }
      this.reset(); this.setBrief({ prompt: t });
      this.say('Designing the spreadsheet…');
      await this.make(); return '';
    }
    const i = Math.min(this.s.selected, b.sheets.length - 1); const sh = b.sheets[i];
    if (await this.restyle(t)) return '';
    const c = parseSheetCommand(t);
    switch (c.kind) {
      case 'export': await this.exportFile(c.format); return '';
      case 'totals': this.setSheet(i, { totals: c.mode }); this.say(c.mode === 'none' ? 'Removed the totals row.' : `Added ${c.mode === 'sum' ? 'a totals' : 'an averages'} row.`); return '';
      case 'removeChart': this.setChart(i, null); this.say('Removed the chart.'); return '';
      case 'chart': { const ch = this.defaultChart(sh, c.type); if (!ch) { await this.enhance(i, t); return ''; } this.setChart(i, ch); this.say(`Added a ${c.type} chart.`); return ''; }
      case 'addRows': this.addRows(i, c.n); this.say(`Added ${c.n} rows.`); return '';
      case 'summary': this.setMeta({ summary: c.on }); this.say(c.on ? 'The Summary sheet is on.' : 'The Summary sheet is off.'); return '';
      case 'ai': await this.enhance(i, c.instruction); return '';
      default: if (t.length > 8) { await this.enhance(i, t); return ''; } { const msg = 'I can add formula columns, totals, highlights or a chart, add rows, or export — e.g. “add a profit column”.'; this.set({ note: msg }); return msg; }
    }
  }
}
export const sheetCtl = new SheetController();
