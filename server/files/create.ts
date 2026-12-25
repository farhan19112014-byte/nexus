/**
 * Department 3 — document creation: a validated DocSpec → a real Word, Excel, PowerPoint or PDF file (bytes).
 * Built in memory and streamed to the browser as a download; nothing is stored on the server.
 */
import type { DocBlock, DocFormat, DocSpec } from '../../shared/docSpec';
import { contrast, fontInfo, inkOn, mix } from '../../shared/look';
import { fontFiles, devanagariFonts, fallbackChar, loadFontkit, needsUnicodeFont } from './fonts';

const BLUE = '1E40AF', DARK = '0B1530', GREY = '5B6475';

export async function createFile(format: DocFormat, spec: DocSpec): Promise<Buffer> {
  if (format === 'docx') return docx(spec);
  if (format === 'xlsx') return xlsx(spec);
  if (format === 'pptx') return pptx(spec);
  return pdf(spec);
}

/** text colours for a page: the chosen ones, and shades that stay readable on the chosen paper */
function paperInks(st: DocSpec['style']) {
  const paper = st?.paper?.toUpperCase(); if (!paper && !st?.ink) return { ink: '1F2937', soft: GREY, strong: DARK, paper: undefined };
  const on = paper ?? 'FFFFFF'; const own = st?.ink?.toUpperCase(); const ink = own && contrast(own, on) >= 1.4 ? own : contrast('1F2937', on) >= 5 ? '1F2937' : inkOn(on);
  return { ink, soft: mix(ink, on, 0.3), strong: ink, paper };
}
/* ------------------------------------------------------------------ Word */
const lighten = (hex: string, k: number) => hex.match(/../g)!.map((h) => Math.round(parseInt(h, 16) + (255 - parseInt(h, 16)) * k).toString(16).padStart(2, '0')).join('').toUpperCase();
async function docx(spec: DocSpec): Promise<Buffer> {
  const d = await import('docx');
  const { Document, Packer, Paragraph, HeadingLevel, TextRun, Table, TableRow, TableCell, WidthType, PageBreak, LevelFormat, AlignmentType, Header, Footer, PageNumber, ShadingType, BorderStyle, TabStopType } = d;
  const st = spec.style; const accent = (st?.accent ?? BLUE).toUpperCase(); const kind = st?.kind ?? 'general';
  const { ink: INK, soft: GREY, strong: DARK, paper } = paperInks(st);
  const body = st?.face ?? (st?.font === 'serif' ? 'Cambria' : 'Calibri'), head = body;
  const children: (InstanceType<typeof Paragraph> | InstanceType<typeof Table>)[] = [];
  if (kind === 'letter') {
    if (st?.author) children.push(new Paragraph({ children: [new TextRun({ text: st.author, bold: true })] }));
    if (st?.date) children.push(new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { after: 240 }, children: [new TextRun(st.date)] }));
    if (spec.subtitle) for (const l of spec.subtitle.split(/\n+/)) children.push(new Paragraph({ children: [new TextRun(l)] }));
    children.push(new Paragraph({ spacing: { before: 240, after: 240 }, children: [new TextRun({ text: 'Subject: ', bold: true }), new TextRun({ text: spec.title, bold: true })] }));
  } else if (kind === 'resume') {
    children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: spec.title, bold: true, size: 40, color: accent, font: head })] }));
    if (spec.subtitle) children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: [new TextRun({ text: spec.subtitle, color: GREY, size: 20 })] }));
  } else {
    children.push(new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(spec.title)] }));
    if (spec.subtitle) children.push(new Paragraph({ spacing: { after: 160 }, children: [new TextRun({ text: spec.subtitle, italics: true, color: GREY })] }));
    if (st?.author || st?.date) children.push(new Paragraph({ spacing: { after: 240 }, children: [new TextRun({ text: [st.author, st.date].filter(Boolean).join(' · '), color: GREY, size: 20 })] }));
  }
  const H = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3];
  for (const b of spec.blocks) {
    if (b.type === 'heading') children.push(new Paragraph({ heading: H[b.level - 1], keepNext: true, ...(kind === 'resume' && b.level === 1 ? { border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: accent, space: 2 } } } : {}), children: [new TextRun(b.text)] }));
    else if (b.type === 'paragraph') for (const p of b.text.split(/\n+/)) children.push(new Paragraph({ children: [new TextRun(p)], spacing: { after: 120 } }));
    else if (b.type === 'bullets') for (const it of b.items) children.push(new Paragraph(b.ordered ? { numbering: { reference: 'nexus-numbers', level: 0 }, children: [new TextRun(it)] } : { bullet: { level: 0 }, children: [new TextRun(it)] }));
    else if (b.type === 'break') children.push(new Paragraph({ children: [new PageBreak()] }));
    else if (b.type === 'table') {
      const all = [...(b.header.length ? [b.header] : []), ...b.rows];
      const cols = Math.max(1, ...all.map((r) => r.length));
      if (!all.length) continue;
      children.push(new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: all.map((r, i) => {
          const hdr = i === 0 && b.header.length > 0;
          return new TableRow({ tableHeader: hdr, cantSplit: true, children: Array.from({ length: cols }, (_, c) => new TableCell({
            ...(hdr ? { shading: { type: ShadingType.CLEAR, color: 'auto', fill: paper ? mix(paper, accent, 0.2) : lighten(accent, 0.85) } } : {}),
            margins: { top: 60, bottom: 60, left: 100, right: 100 },
            children: [new Paragraph({ children: [new TextRun({ text: r[c] ?? '', bold: hdr, size: 20 })] })],
          })) });
        }),
      }));
      children.push(new Paragraph(''));
    }
  }
  const small = { size: 18, color: GREY };
  const headerText = st?.header ?? '';
  const footerRuns = [
    ...(st?.footer ? [new TextRun({ text: st.footer, ...small })] : []),
    ...((st?.pageNumbers ?? false) ? [new TextRun({ children: [st?.footer ? '\tPage ' : 'Page ', PageNumber.CURRENT, ' of ', PageNumber.TOTAL_PAGES], ...small })] : []),
  ];
  const doc = new Document({
    creator: st?.author || 'NEXUS', title: spec.title, ...(paper ? { background: { color: paper } } : {}),
    styles: {
      default: { document: { run: { font: body, size: 22, color: INK }, paragraph: { spacing: { line: 276 } } } },
      paragraphStyles: [
        { id: 'Title', name: 'Title', basedOn: 'Normal', next: 'Normal', run: { font: head, size: 52, bold: true, color: accent }, paragraph: { spacing: { after: 120 } } },
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: head, size: 32, bold: true, color: accent }, paragraph: { spacing: { before: 320, after: 120 } } },
        { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: head, size: 26, bold: true, color: DARK }, paragraph: { spacing: { before: 240, after: 80 } } },
        { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: head, size: 23, bold: true, color: GREY }, paragraph: { spacing: { before: 200, after: 60 } } },
      ],
    },
    numbering: { config: [{ reference: 'nexus-numbers', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.START }] }] },
    sections: [{
      properties: { page: { margin: { top: 1300, bottom: 1300, left: 1300, right: 1300 } } },
      ...(headerText ? { headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: headerText, ...small })] })] }) } } : {}),
      ...(footerRuns.length ? { footers: { default: new Footer({ children: [new Paragraph({ tabStops: [{ type: TabStopType.RIGHT, position: 9300 }], alignment: st?.footer ? AlignmentType.LEFT : AlignmentType.CENTER, children: footerRuns })] }) } } : {}),
      children,
    }],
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
  const hindi = needsUnicodeFont(texts); const letters = hindi ? [...new Set(Array.from(texts.join('')).filter((ch) => /[\u0900-\u097F]/.test(ch)))] : [];
  // a chosen font is embedded in the file; Hindi text needs one that has its letters
  const face = spec.style?.face && !fontInfo(spec.style.face).pdf ? await fontFiles(spec.style.face, { allScripts: hindi }) : null;
  let uni = hindi ? devanagariFonts() : null;
  if (face) { const kit = await loadFontkit() as unknown as { create: (b: Uint8Array) => { characterSet: number[] } }; const set = new Set(kit.create(face.regular).characterSet); if (letters.every((ch) => set.has(ch.codePointAt(0)!))) uni = face; }
  const std = spec.style?.face ? fontInfo(spec.style.face).pdf : undefined;
  let font: import('pdf-lib').PDFFont, bold: import('pdf-lib').PDFFont, safe = pdfSafe;
  if (uni) {
    doc.registerFontkit(await loadFontkit());
    font = await doc.embedFont(uni.regular, { subset: true }); bold = await doc.embedFont(uni.bold, { subset: true });
    // keep every character the font has (Latin + Devanagari); anything else (another script, emoji) becomes "?"
    const has = new Set(font.getCharacterSet());
    safe = (s: string) => Array.from(s.normalize('NFC')).map((ch) => (ch === '\n' || has.has(ch.codePointAt(0)!) ? ch : fallbackChar(ch))).join('');
  } else if (std === 'mono') { font = await doc.embedFont(StandardFonts.Courier); bold = await doc.embedFont(StandardFonts.CourierBold); }
  else if (std ? std === 'serif' : spec.style?.font === 'serif') { font = await doc.embedFont(StandardFonts.TimesRoman); bold = await doc.embedFont(StandardFonts.TimesRomanBold); }
  else { font = await doc.embedFont(StandardFonts.Helvetica); bold = await doc.embedFont(StandardFonts.HelveticaBold); }
  const st = spec.style; const kind = st?.kind ?? 'general';
  const hexRgb = (h: string) => rgb(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255);
  const wide = !!st?.landscape, W = wide ? 841.89 : 595.28, H = wide ? 595.28 : 841.89, M = wide ? 40 : 56, maxW = W - 2 * M;
  const inks = paperInks(st); const sheet = () => { const p = doc.addPage([W, H]); if (inks.paper) p.drawRectangle({ x: 0, y: 0, width: W, height: H, color: hexRgb(inks.paper) }); return p; };
  let page = sheet(); let y = H - M;
  const ink = hexRgb(inks.ink), blue = st ? hexRgb(st.accent) : rgb(0.118, 0.251, 0.686), grey = hexRgb(inks.soft);
  const newPage = () => { page = sheet(); y = H - M; };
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
  const write = (text: string, o: { f?: typeof font; size?: number; color?: ReturnType<typeof rgb>; indent?: number; gap?: number; align?: 'left' | 'center' | 'right' } = {}) => {
    const f = o.f ?? font, size = o.size ?? 11, lh = size * 1.4, x0 = M + (o.indent ?? 0), w = maxW - (o.indent ?? 0);
    for (const l of wrap(text, f, size, w)) {
      if (y - lh < M) newPage(); y -= lh;
      const tw = f.widthOfTextAtSize(l, size); const x = o.align === 'center' ? x0 + (w - tw) / 2 : o.align === 'right' ? x0 + w - tw : x0;
      page.drawText(l, { x, y, size, font: f, color: o.color ?? ink });
    }
    y -= o.gap ?? 6;
  };
  if (kind === 'letter') {
    if (st?.author) write(st.author, { f: bold, gap: 2 });
    if (st?.date) write(st.date, { align: 'right', gap: 14 });
    if (spec.subtitle) write(spec.subtitle, { gap: 12 });
    write(`Subject: ${spec.title}`, { f: bold, gap: 12 });
  } else if (kind === 'resume') {
    write(spec.title, { f: bold, size: 22, color: blue, gap: 2, align: 'center' });
    if (spec.subtitle) write(spec.subtitle, { size: 10, color: grey, align: 'center' });
    y -= 6;
  } else {
    write(spec.title, { f: bold, size: 22, color: blue, gap: 4 });
    if (spec.subtitle) write(spec.subtitle, { size: 12, color: grey });
    if (st?.author || st?.date) write([st.author, st.date].filter(Boolean).join(' · '), { size: 10, color: grey });
    y -= 8;
  }
  for (const b of spec.blocks) {
    if (b.type === 'heading') {
      y -= 6; if (y - 60 < M) newPage();
      write(b.text, { f: bold, size: [16, 13.5, 12][b.level - 1], color: b.level === 1 ? blue : ink, gap: kind === 'resume' && b.level === 1 ? 3 : 6 });
      if (kind === 'resume' && b.level === 1) { page.drawLine({ start: { x: M, y: y + 1 }, end: { x: W - M, y: y + 1 }, thickness: 0.8, color: blue }); y -= 6; }
    }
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
        if (hdr) page.drawRectangle({ x: M, y: y - rh, width: maxW, height: rh, color: blue, opacity: 0.14 });
        cells.forEach((lines, c) => lines.forEach((l, k) => page.drawText(l, { x: M + c * cw + 3, y: y - 4 - (k + 1) * size * 1.3 + 2, size, font: hdr ? bold : font, color: ink })));
        page.drawLine({ start: { x: M, y: y - rh }, end: { x: M + maxW, y: y - rh }, thickness: 0.5, color: rgb(0.8, 0.82, 0.86) });
        y -= rh;
      }
      y -= 10;
    }
  }
  // running header, footer and page numbers on every page
  const pages = doc.getPages(); const sz = 8.5;
  pages.forEach((pg, i) => {
    if (st?.header) { const t = wrap(st.header, font, sz)[0] ?? ''; pg.drawText(t, { x: W - M - font.widthOfTextAtSize(t, sz), y: H - M / 2 - 4, size: sz, font, color: grey }); }
    if (st?.footer) pg.drawText(wrap(st.footer, font, sz, maxW * 0.7)[0] ?? '', { x: M, y: M / 2, size: sz, font, color: grey });
    if (st?.pageNumbers) { const t = `Page ${i + 1} of ${pages.length}`; const tw = font.widthOfTextAtSize(t, sz); pg.drawText(t, { x: st.footer ? W - M - tw : (W - tw) / 2, y: M / 2, size: sz, font, color: grey }); }
  });
  return Buffer.from(await doc.save());
}
