/**
 * Department 3 — document creation: a validated DocSpec → a real Word, Excel, PowerPoint or PDF file (bytes).
 * Built in memory and streamed to the browser as a download; nothing is stored on the server.
 */
import type { DocBlock, DocFormat, DocSpec } from '../../shared/docSpec';
import { devanagariFonts, fallbackChar, loadFontkit, needsUnicodeFont } from './fonts';

const BLUE = '1E40AF', DARK = '0B1530', GREY = '5B6475';

export async function createFile(format: DocFormat, spec: DocSpec): Promise<Buffer> {
  if (format === 'docx') return docx(spec);
  if (format === 'xlsx') return xlsx(spec);
  if (format === 'pptx') return pptx(spec);
  return pdf(spec);
}

/* ------------------------------------------------------------------ Word */
async function docx(spec: DocSpec): Promise<Buffer> {
  const d = await import('docx');
  const { Document, Packer, Paragraph, HeadingLevel, TextRun, Table, TableRow, TableCell, WidthType, PageBreak, LevelFormat, AlignmentType } = d;
  const children: (InstanceType<typeof Paragraph> | InstanceType<typeof Table>)[] = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(spec.title)] }),
  ];
  if (spec.subtitle) children.push(new Paragraph({ children: [new TextRun({ text: spec.subtitle, italics: true, color: GREY })] }));
  const H = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3];
  for (const b of spec.blocks) {
    if (b.type === 'heading') children.push(new Paragraph({ heading: H[b.level - 1], children: [new TextRun(b.text)] }));
    else if (b.type === 'paragraph') for (const p of b.text.split(/\n+/)) children.push(new Paragraph({ children: [new TextRun(p)], spacing: { after: 120 } }));
    else if (b.type === 'bullets') for (const it of b.items) children.push(new Paragraph(b.ordered ? { numbering: { reference: 'nexus-numbers', level: 0 }, children: [new TextRun(it)] } : { bullet: { level: 0 }, children: [new TextRun(it)] }));
    else if (b.type === 'break') children.push(new Paragraph({ children: [new PageBreak()] }));
    else if (b.type === 'table') {
      const all = [...(b.header.length ? [b.header] : []), ...b.rows];
      const cols = Math.max(1, ...all.map((r) => r.length));
      if (!all.length) continue;
      children.push(new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: all.map((r, i) => new TableRow({ tableHeader: i === 0 && b.header.length > 0, children: Array.from({ length: cols }, (_, c) => new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: r[c] ?? '', bold: i === 0 && b.header.length > 0 })] })] })) })),
      }));
      children.push(new Paragraph(''));
    }
  }
  const doc = new Document({
    creator: 'NEXUS', title: spec.title,
    numbering: { config: [{ reference: 'nexus-numbers', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.START }] }] },
    sections: [{ children }],
  });
  return Packer.toBuffer(doc);
}

/* ------------------------------------------------------------------ Excel */
async function xlsx(spec: DocSpec): Promise<Buffer> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook(); wb.creator = 'NEXUS'; wb.title = spec.title;
  const used = new Set<string>();
  const sheetName = (n: string) => { let s = n.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 28) || 'Sheet'; let k = 2; const b = s; while (used.has(s.toLowerCase())) s = `${b.slice(0, 26)} ${k++}`; used.add(s.toLowerCase()); return s; };
  const tables = spec.blocks.filter((b): b is Extract<DocBlock, { type: 'table' }> => b.type === 'table');
  for (const t of tables) {
    const ws = wb.addWorksheet(sheetName(t.name));
    if (t.header.length) { const r = ws.addRow(t.header); r.font = { bold: true, color: { argb: 'FFFFFFFF' } }; r.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${BLUE}` } }; }); ws.views = [{ state: 'frozen', ySplit: 1 }]; }
    // numbers stay numbers, so the sheet can be sorted and calculated with
    for (const row of t.rows) ws.addRow(row.map((v) => (/^-?\d+(\.\d+)?$/.test(v.trim()) && v.trim().length < 16 ? Number(v) : v)));
    ws.columns.forEach((col) => { let w = 8; col.eachCell?.({ includeEmpty: false }, (c) => { w = Math.max(w, Math.min(60, String(c.value ?? '').length + 2)); }); col.width = w; });
    if (t.header.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: t.header.length } };
  }
  const notes = spec.blocks.filter((b) => b.type !== 'table' && b.type !== 'break');
  if (notes.length || !tables.length) {
    const ws = wb.addWorksheet(sheetName(tables.length ? 'Notes' : spec.title));
    ws.addRow([spec.title]).font = { bold: true, size: 14 };
    if (spec.subtitle) ws.addRow([spec.subtitle]);
    for (const b of notes) {
      if (b.type === 'heading') ws.addRow([b.text]).font = { bold: true };
      else if (b.type === 'paragraph') ws.addRow([b.text]);
      else if (b.type === 'bullets') for (const i of b.items) ws.addRow([`• ${i}`]);
    }
    ws.getColumn(1).width = 100; ws.getColumn(1).alignment = { wrapText: true };
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/* ------------------------------------------------------------------ PowerPoint */
async function pptx(spec: DocSpec): Promise<Buffer> {
  const PptxGenJS = (await import('pptxgenjs')).default;
  const p = new PptxGenJS(); p.layout = 'LAYOUT_WIDE'; p.title = spec.title; p.author = 'NEXUS';
  const title = p.addSlide(); title.background = { color: DARK };
  title.addText(spec.title, { x: 0.6, y: 2.4, w: 12.1, h: 1.4, fontSize: 40, bold: true, color: 'FFFFFF', fontFace: 'Calibri' });
  if (spec.subtitle) title.addText(spec.subtitle, { x: 0.6, y: 3.8, w: 12.1, h: 0.8, fontSize: 20, color: '9DB4FF', fontFace: 'Calibri' });
  // one slide per heading (or explicit break); its following blocks are the slide's body
  type S = { heading: string; body: DocBlock[] };
  const slides: S[] = []; let cur: S | null = null;
  for (const b of spec.blocks) {
    if (b.type === 'heading' || b.type === 'break') { cur = { heading: b.type === 'heading' ? b.text : '', body: [] }; slides.push(cur); continue; }
    if (!cur) { cur = { heading: '', body: [] }; slides.push(cur); }
    cur.body.push(b);
  }
  for (const s of slides) {
    if (!s.heading && !s.body.length) continue;
    const sl = p.addSlide(); sl.background = { color: 'FFFFFF' };
    sl.addShape(p.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.12, fill: { color: BLUE } });
    if (s.heading) sl.addText(s.heading, { x: 0.6, y: 0.35, w: 12.1, h: 0.9, fontSize: 28, bold: true, color: DARK, fontFace: 'Calibri' });
    let y = s.heading ? 1.4 : 0.6;
    for (const b of s.body) {
      if (y > 6.9) break;
      if (b.type === 'paragraph') { const h = Math.min(6.9 - y, 0.35 + Math.ceil(b.text.length / 110) * 0.32); sl.addText(b.text, { x: 0.6, y, w: 12.1, h, fontSize: 16, color: '1F2937', fontFace: 'Calibri', valign: 'top' }); y += h + 0.15; }
      else if (b.type === 'bullets') { const items = b.items.slice(0, 10); const h = Math.min(6.9 - y, items.length * 0.45 + 0.1); sl.addText(items.map((t) => ({ text: t, options: { bullet: b.ordered ? { type: 'number' as const } : true, breakLine: true } })), { x: 0.6, y, w: 12.1, h, fontSize: 18, color: '1F2937', fontFace: 'Calibri', valign: 'top', paraSpaceAfter: 6 }); y += h + 0.15; }
      else if (b.type === 'table') {
        const rows = [...(b.header.length ? [b.header] : []), ...b.rows].slice(0, 12);
        if (!rows.length) continue;
        const cols = Math.max(...rows.map((r) => r.length));
        const data = rows.map((r, i) => Array.from({ length: cols }, (_, c) => ({ text: r[c] ?? '', options: i === 0 && b.header.length ? { bold: true, color: 'FFFFFF', fill: { color: BLUE } } : {} })));
        const h = Math.min(6.9 - y, rows.length * 0.38);
        sl.addTable(data, { x: 0.6, y, w: 12.1, fontSize: 12, fontFace: 'Calibri', border: { type: 'solid', pt: 0.5, color: 'C7CDD8' }, autoPage: false });
        y += h + 0.2;
      }
    }
  }
  return Buffer.from(await p.write({ outputType: 'nodebuffer' }) as ArrayBuffer);
}

/* ------------------------------------------------------------------ PDF */
/** The PDF standard fonts cover Latin text only (WinAnsi); other characters become "?". Documents with Hindi /
 *  Devanagari text use the embedded Noto font instead (see fonts.ts); characters that font lacks also become "?". */
export const pdfSafe = (s: string) => s.normalize('NFC').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/•/g, '-').replace(/…/g, '...').replace(/[^\x20-\x7E\xA0-\xFF\n]/gu, fallbackChar);

async function pdf(spec: DocSpec): Promise<Buffer> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create(); doc.setTitle(spec.title); doc.setCreator('NEXUS'); doc.setProducer('NEXUS');
  const texts = [spec.title, spec.subtitle, ...spec.blocks.flatMap((b) => (b.type === 'heading' || b.type === 'paragraph' ? [b.text] : b.type === 'bullets' ? b.items : b.type === 'table' ? [...b.header, ...b.rows.flat()] : []))];
  const uni = needsUnicodeFont(texts) ? devanagariFonts() : null;
  let font: import('pdf-lib').PDFFont, bold: import('pdf-lib').PDFFont, safe = pdfSafe;
  if (uni) {
    doc.registerFontkit(await loadFontkit());
    font = await doc.embedFont(uni.regular, { subset: true }); bold = await doc.embedFont(uni.bold, { subset: true });
    // keep every character the font has (Latin + Devanagari); anything else (another script, emoji) becomes "?"
    const has = new Set(font.getCharacterSet());
    safe = (s: string) => Array.from(s.normalize('NFC')).map((ch) => (ch === '\n' || has.has(ch.codePointAt(0)!) ? ch : fallbackChar(ch))).join('');
  } else { font = await doc.embedFont(StandardFonts.Helvetica); bold = await doc.embedFont(StandardFonts.HelveticaBold); }
  const W = 595.28, H = 841.89, M = 56, maxW = W - 2 * M;
  let page = doc.addPage([W, H]); let y = H - M;
  const ink = rgb(0.12, 0.16, 0.22), blue = rgb(0.118, 0.251, 0.686);
  const newPage = () => { page = doc.addPage([W, H]); y = H - M; };
  const wrap = (text: string, f: typeof font, size: number, width = maxW) => {
    const out: string[] = [];
    for (const para of safe(text).split('\n')) {
      let line = '';
      for (const word of para.split(/\s+/)) {
        const t = line ? `${line} ${word}` : word;
        if (f.widthOfTextAtSize(t, size) <= width) { line = t; continue; }
        if (line) out.push(line);
        // a single word wider than the line is cut into pieces
        let w = word; while (f.widthOfTextAtSize(w, size) > width && w.length > 1) { let k = w.length; while (k > 1 && f.widthOfTextAtSize(w.slice(0, k), size) > width) k--; out.push(w.slice(0, k)); w = w.slice(k); }
        line = w;
      }
      out.push(line);
    }
    return out;
  };
  const write = (text: string, o: { f?: typeof font; size?: number; color?: ReturnType<typeof rgb>; indent?: number; gap?: number } = {}) => {
    const f = o.f ?? font, size = o.size ?? 11, lh = size * 1.4, x = M + (o.indent ?? 0);
    for (const l of wrap(text, f, size, maxW - (o.indent ?? 0))) { if (y - lh < M) newPage(); y -= lh; page.drawText(l, { x, y, size, font: f, color: o.color ?? ink }); }
    y -= o.gap ?? 6;
  };
  write(spec.title, { f: bold, size: 22, color: blue, gap: 4 });
  if (spec.subtitle) write(spec.subtitle, { size: 12, color: rgb(0.36, 0.39, 0.46) });
  y -= 8;
  for (const b of spec.blocks) {
    if (b.type === 'heading') { y -= 6; write(b.text, { f: bold, size: [16, 13.5, 12][b.level - 1], color: b.level === 1 ? blue : ink }); }
    else if (b.type === 'paragraph') write(b.text);
    else if (b.type === 'bullets') b.items.forEach((it, i) => write(`${b.ordered ? `${i + 1}.` : '-'} ${it}`, { indent: 12, gap: 2 }));
    else if (b.type === 'break') newPage();
    else if (b.type === 'table') {
      const rows = [...(b.header.length ? [b.header] : []), ...b.rows];
      const cols = Math.max(1, ...rows.map((r) => r.length)); const cw = maxW / cols, size = cols > 6 ? 8 : 9.5;
      for (const [i, r] of rows.entries()) {
        const hdr = i === 0 && b.header.length > 0;
        const cells = Array.from({ length: cols }, (_, c) => wrap(r[c] ?? '', hdr ? bold : font, size, cw - 6));
        const rh = Math.max(...cells.map((c) => c.length)) * size * 1.3 + 6;
        if (y - rh < M) newPage();
        if (hdr) page.drawRectangle({ x: M, y: y - rh, width: maxW, height: rh, color: rgb(0.89, 0.92, 0.98) });
        cells.forEach((lines, c) => lines.forEach((l, k) => page.drawText(l, { x: M + c * cw + 3, y: y - 4 - (k + 1) * size * 1.3 + 2, size, font: hdr ? bold : font, color: ink })));
        page.drawLine({ start: { x: M, y: y - rh }, end: { x: M + maxW, y: y - rh }, thickness: 0.5, color: rgb(0.8, 0.82, 0.86) });
        y -= rh;
      }
      y -= 10;
    }
  }
  return Buffer.from(await doc.save());
}
