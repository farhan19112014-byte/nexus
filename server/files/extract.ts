/**
 * Department 3 — document reading. Turns an uploaded file into text + tables, kept separate from the chat engine.
 * Supported: PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx), CSV/TSV, plain text, Markdown, JSON and code.
 *
 * Safety: the type is decided from the file's own bytes (never trusted from its name alone); Office files are ZIP
 * archives, so their declared uncompressed size is checked before any library opens them (zip bombs); legacy binary
 * formats with macros (.doc/.xls/.ppt) are refused; nothing in a file is ever executed. Uploads are processed in
 * memory and never written to disk or kept.
 */
import { Inflate, unzipSync } from 'fflate';
import { ProviderError } from '../providers/types';

export const FILE_LIMITS = {
  /** upload size accepted by /api/files/extract */
  maxUploadBytes: 10 * 1024 * 1024,
  /** total uncompressed size of an Office (ZIP) file */
  maxUnzippedBytes: 80 * 1024 * 1024,
  maxZipEntries: 4000,
  /** text returned to the browser */
  maxTextChars: 200_000,
  maxPdfPages: 300,
  maxSheets: 20, maxRows: 5000, maxCols: 60, maxCellChars: 500,
} as const;

export type FileKind = 'pdf' | 'docx' | 'xlsx' | 'pptx' | 'csv' | 'text';
export interface ExtractedTable { name: string; rows: string[][] }
export interface Extracted {
  kind: FileKind; name: string; bytes: number;
  text: string; tables: ExtractedTable[];
  /** pages (PDF) or slides (PowerPoint) */
  pages: number | null;
  truncated: boolean; warnings: string[];
}

const fail = (msg: string, status = 415) => new ProviderError(msg, 'invalid_request', status);

const TOO_BIG = () => fail('This file expands to more than 80 MB, so NEXUS will not open it.', 413);
const DAMAGED = () => fail('The file looks like an Office document but its archive is damaged.', 422);

/**
 * The entries of a ZIP archive, read from its central directory — the same index the Word/Excel libraries use.
 * Each entry's REAL uncompressed size is measured by inflating it in small slices and stopping as soon as the
 * running total passes the limit. The sizes an archive declares about itself are never trusted: a zip bomb can
 * claim "1 KB" in its headers while its data expands to gigabytes.
 */
export function zipEntries(buf: Uint8Array, maxBytes: number = FILE_LIMITS.maxUnzippedBytes, maxEntries: number = FILE_LIMITS.maxZipEntries): string[] {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const u16 = (o: number) => { if (o + 2 > buf.length) throw DAMAGED(); return dv.getUint16(o, true); };
  const u32 = (o: number) => { if (o + 4 > buf.length) throw DAMAGED(); return dv.getUint32(o, true); };
  // end-of-central-directory record: within the last 64 KB + 22 bytes
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw DAMAGED();
  const count = u16(eocd + 10); let p = u32(eocd + 16);
  if (count === 0xffff || p === 0xffffffff) throw DAMAGED();   // ZIP64: no Office file under 10 MB needs it
  if (count > maxEntries) throw TOO_BIG();
  const names: string[] = []; const dec = new TextDecoder(); let total = 0;
  for (let n = 0; n < count; n++) {
    if (u32(p) !== 0x02014b50) throw DAMAGED();
    const method = u16(p + 10), csize = u32(p + 20), nameLen = u16(p + 28), extraLen = u16(p + 30), commentLen = u16(p + 32), local = u32(p + 42);
    names.push(dec.decode(buf.subarray(p + 46, p + 46 + nameLen)));
    p += 46 + nameLen + extraLen + commentLen;
    if (u32(local) !== 0x04034b50) throw DAMAGED();
    const start = local + 30 + u16(local + 26) + u16(local + 28), end = start + csize;
    if (end > buf.length) throw DAMAGED();
    if (method === 0) { total += csize; if (total > maxBytes) throw TOO_BIG(); continue; }
    if (method !== 8) throw DAMAGED();   // Office files use stored or deflate only
    let over = false;
    const inf = new Inflate((chunk) => { total += chunk.length; if (total > maxBytes) over = true; });
    try {
      // 4 KB of input at a time, so one step can never expand to more than a few MB in memory
      for (let o = start; o < end && !over; o += 4096) inf.push(buf.subarray(o, Math.min(o + 4096, end)), o + 4096 >= end);
    } catch { throw DAMAGED(); }
    if (over) throw TOO_BIG();
  }
  return names;
}

/** ZIP-based Office file: which one, after checking the archive is not a zip bomb. */
export function officeKind(buf: Uint8Array): 'docx' | 'xlsx' | 'pptx' | null {
  const names = zipEntries(buf);
  if (names.includes('word/document.xml')) return 'docx';
  if (names.includes('xl/workbook.xml')) return 'xlsx';
  if (names.includes('ppt/presentation.xml')) return 'pptx';
  return null;
}

const isPdf = (b: Uint8Array) => b.length > 4 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;
const isZip = (b: Uint8Array) => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
const isOle = (b: Uint8Array) => b.length > 8 && b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;

/** Plain text if the bytes decode as UTF-8 without control characters (binary files fail this). */
export function asText(b: Uint8Array): string | null {
  let s: string;
  try { s = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return null; }
  // eslint-disable-next-line no-control-regex
  const ctrl = (s.slice(0, 20000).match(/[\x00-\x08\x0e-\x1f]/g) ?? []).length;
  return ctrl > 2 ? null : s.replace(/^\uFEFF/, '');
}

/** RFC 4180 CSV (quotes, escaped quotes, newlines in quotes); the delimiter is guessed from the first line. */
export function parseCsv(text: string, max = FILE_LIMITS.maxRows): { rows: string[][]; truncated: boolean } {
  const first = text.slice(0, text.indexOf('\n') >>> 0 || text.length);
  const delim = [',', ';', '\t', '|'].map((d) => [d, first.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let q = false; let truncated = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"' && cell === '') { q = true; continue; }
    if (c === delim) { row.push(cell); cell = ''; continue; }
    if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = ''; if (row.some((x) => x.trim() !== '')) rows.push(row); row = [];
      if (rows.length >= max) { truncated = i < text.length - 1; break; }
      continue;
    }
    cell += c;
  }
  if (!truncated && (cell !== '' || row.length)) { row.push(cell); if (row.some((x) => x.trim() !== '')) rows.push(row); }
  return { rows: rows.map((r) => r.slice(0, FILE_LIMITS.maxCols).map((x) => x.trim().slice(0, FILE_LIMITS.maxCellChars))), truncated };
}

const tableText = (t: ExtractedTable) => `## ${t.name}\n${t.rows.slice(0, 200).map((r) => r.join(' | ')).join('\n')}${t.rows.length > 200 ? `\n… ${t.rows.length - 200} more rows` : ''}`;
const decodeXml = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, '&');

async function pdf(buf: Uint8Array, warnings: string[]): Promise<{ text: string; pages: number }> {
  const { getDocumentProxy } = await import('unpdf');
  let doc;
  try { doc = await getDocumentProxy(new Uint8Array(buf)); } catch (e) { throw fail(/password/i.test(String((e as Error).message)) ? 'This PDF is password-protected, so NEXUS cannot read it.' : 'The PDF could not be opened (it may be damaged).', 422); }
  try {
    const pages = doc.numPages;
    if (pages > FILE_LIMITS.maxPdfPages) warnings.push(`Only the first ${FILE_LIMITS.maxPdfPages} of ${pages} pages were read.`);
    // only the pages that are kept are parsed, one at a time (a 10 MB file can hold tens of thousands of pages);
    // the text of each page is built the same way as unpdf's extractText
    const list: string[] = [];
    for (let i = 1; i <= Math.min(pages, FILE_LIMITS.maxPdfPages); i++) {
      const tc = await (await doc.getPage(i)).getTextContent();
      list.push(tc.items.map((it) => ('str' in it ? it.str + (it.hasEOL ? '\n' : '') : '')).join(''));
    }
    const joined = list.map((t, i) => `--- Page ${i + 1} ---\n${t.trim()}`).join('\n\n');
    if (list.join('').trim().length < 20) warnings.push('Almost no text was found: this PDF is probably a scanned image. Attach a page as an image instead so NEXUS can read it.');
    return { text: joined, pages };
  } finally { void doc.loadingTask.destroy().catch(() => {}); }   // release the parser's memory and worker state
}

async function docx(buf: Uint8Array, warnings: string[]): Promise<{ text: string; tables: ExtractedTable[] }> {
  const mammoth = (await import('mammoth')).default;
  const b = Buffer.from(buf);
  const raw = await mammoth.extractRawText({ buffer: b });
  // tables, read from the HTML conversion (mammoth keeps their cells in order)
  const html = (await mammoth.convertToHtml({ buffer: b })).value;
  const tables: ExtractedTable[] = [];
  for (const [i, t] of [...html.matchAll(/<table>([\s\S]*?)<\/table>/g)].entries()) {
    const rows = [...t[1].matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((c) => decodeXml(c[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, FILE_LIMITS.maxCellChars)));
    if (rows.length) tables.push({ name: `Table ${i + 1}`, rows: rows.slice(0, FILE_LIMITS.maxRows) });
  }
  if (raw.messages.some((m) => m.type === 'error')) warnings.push('Some parts of the document could not be read.');
  return { text: raw.value, tables };
}

async function xlsx(buf: Uint8Array, warnings: string[]): Promise<ExtractedTable[]> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(Buffer.from(buf) as unknown as ArrayBuffer); } catch { throw fail('The spreadsheet could not be opened (it may be damaged or password-protected).', 422); }
  const out: ExtractedTable[] = [];
  wb.eachSheet((ws) => {
    if (out.length >= FILE_LIMITS.maxSheets) return;
    const rows: string[][] = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      if (rows.length >= FILE_LIMITS.maxRows) return;
      const cells: string[] = [];
      for (let c = 1; c <= Math.min(row.cellCount, FILE_LIMITS.maxCols); c++) {
        const v = row.getCell(c);
        // the cached result of a formula is read; formulas themselves are never evaluated
        cells.push(String(v.text ?? '').slice(0, FILE_LIMITS.maxCellChars));
      }
      rows.push(cells);
    });
    if (ws.rowCount > FILE_LIMITS.maxRows) warnings.push(`Sheet "${ws.name}": only the first ${FILE_LIMITS.maxRows} rows were read.`);
    if (rows.length) out.push({ name: ws.name.slice(0, 60), rows });
  });
  return out;
}

function pptx(buf: Uint8Array): { text: string; pages: number } {
  const files = unzipSync(buf, { filter: (f) => /^ppt\/(slides\/slide\d+|notesSlides\/notesSlide\d+)\.xml$/.test(f.name) });
  const num = (n: string) => Number(/(\d+)\.xml$/.exec(n)?.[1] ?? 0);
  const slides = Object.keys(files).filter((n) => n.startsWith('ppt/slides/')).sort((a, b) => num(a) - num(b));
  const dec = new TextDecoder();
  const textOf = (xml: string) => [...xml.matchAll(/<a:p>([\s\S]*?)<\/a:p>/g)].map((p) => [...p[1].matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((t) => decodeXml(t[1])).join('')).filter((l) => l.trim()).join('\n');
  const text = slides.map((n) => {
    const notes = files[`ppt/notesSlides/notesSlide${num(n)}.xml`];
    const nt = notes ? textOf(dec.decode(notes)).replace(/^\d+$/m, '').trim() : '';
    return `--- Slide ${num(n)} ---\n${textOf(dec.decode(files[n]))}${nt ? `\n[Speaker notes] ${nt}` : ''}`;
  }).join('\n\n');
  return { text, pages: slides.length };
}

export async function extractFile(input: Uint8Array, name = 'file'): Promise<Extracted> {
  const buf = input;
  const safeName = name.replace(/[^\p{L}\p{N} ._()-]/gu, '').slice(0, 120) || 'file';
  if (!buf.length) throw fail('The file is empty.', 400);
  if (buf.length > FILE_LIMITS.maxUploadBytes) throw fail('The file is larger than 10 MB.', 413);
  const warnings: string[] = [];
  let kind: FileKind; let text = ''; let tables: ExtractedTable[] = []; let pages: number | null = null; let truncated = false;
  if (isOle(buf)) throw fail('Old Office formats (.doc, .xls, .ppt) are not supported — save the file as .docx, .xlsx or .pptx and try again.');
  if (isPdf(buf)) { kind = 'pdf'; ({ text, pages } = await pdf(buf, warnings)); }
  else if (isZip(buf)) {
    const k = officeKind(buf);
    if (!k) throw fail('This ZIP file is not a Word, Excel or PowerPoint document.');
    kind = k;
    if (k === 'docx') ({ text, tables } = await docx(buf, warnings));
    else if (k === 'xlsx') { tables = await xlsx(buf, warnings); text = tables.map(tableText).join('\n\n'); }
    else ({ text, pages } = pptx(buf));
  } else {
    const t = asText(buf);
    if (t === null) throw fail('NEXUS cannot read this kind of file. Supported: PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx), CSV and text files.');
    if (/\.(csv|tsv)$/i.test(safeName)) {
      kind = 'csv'; const p = parseCsv(t); tables = [{ name: safeName.replace(/\.(csv|tsv)$/i, ''), rows: p.rows }];
      if (p.truncated) warnings.push(`Only the first ${FILE_LIMITS.maxRows} rows were read.`);
      text = tables.map(tableText).join('\n\n');
    } else { kind = 'text'; text = t; }
  }
  if (text.length > FILE_LIMITS.maxTextChars) { text = text.slice(0, FILE_LIMITS.maxTextChars); truncated = true; warnings.push('The text was shortened to 200,000 characters.'); }
  return { kind, name: safeName, bytes: buf.length, text, tables, pages, truncated, warnings };
}
