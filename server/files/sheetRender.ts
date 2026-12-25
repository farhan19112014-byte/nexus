/**
 * Creation Studio — a workbook → a real .xlsx: typed columns with number formats, live formulas (column formulas,
 * totals, a Summary sheet), conditional formatting, frozen headers and filters, and native Excel charts (written as
 * DrawingML parts, since the spreadsheet library has no chart support). Built in memory; nothing is stored.
 */
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { checkFormula, colLetter, computeSheet, isNumericType, sheetInks, parseFormula, toExcel, totalMode, type Book, type Cell, type Column, type Rule, type Sheet } from '../../shared/sheetBook';

const MISSING = 'FFF7D6';
const RULE_STYLE: Record<Rule['color'], { fill: string; font: string }> = { red: { fill: 'FDE2E1', font: 'B42318' }, green: { fill: 'DCFCE7', font: '166534' }, amber: { fill: 'FEF3C7', font: '92400E' }, blue: { fill: 'DBEAFE', font: '1E40AF' } };
const PALETTE = ['2563EB', '0EA5E9', 'F59E0B', '10B981', '8B5CF6', 'EF4444', '64748B', 'EC4899', '14B8A6', 'A3A3A3', '6366F1', 'F97316'];
const quote = (name: string) => `'${name.replace(/'/g, "''")}'`;
const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function numFmt(c: Column): string {
  const d = c.decimals > 0 ? `.${'0'.repeat(c.decimals)}` : '';
  if (c.type === 'currency') return `"${({ INR: '₹', USD: '$', EUR: '€', GBP: '£' })[c.currency]}"#,##0${d}`;
  if (c.type === 'percent') return `0${c.decimals > 1 ? `.${'0'.repeat(c.decimals - 1)}` : ''}%`;
  if (c.type === 'date') return 'dd mmm yyyy';
  if (c.type === 'number') return `#,##0${d}`;
  return '@';
}
const asDate = (v: Cell): Date | Cell => {
  if (typeof v !== 'string') return v;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.trim()); if (iso) return new Date(Date.UTC(+iso[1], +iso[2] - 1, +iso[3]));
  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(v.trim()); if (dmy) return new Date(Date.UTC(+dmy[3], +dmy[2] - 1, +dmy[1]));
  return v;
};

export async function bookToXlsx(book: Book): Promise<Buffer> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook(); wb.creator = 'NEXUS'; wb.title = book.title; wb.created = new Date();
  const k0 = sheetInks(book.style); const font = book.style?.font ? { name: book.style.font } : {}; const ink = { color: { argb: `FF${k0.ink}` } }; const styled = !!book.style; const solid = (h: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: `FF${h}` } });
  const charts: { sheetNo: number; sheet: Sheet; values: Cell[][] }[] = [];
  book.sheets.forEach((sh, sheetIdx) => {
    const ws = wb.addWorksheet(sh.name, { views: [{ state: 'frozen', ySplit: 1 }] });
    const values = computeSheet(sh); const n = sh.rows.length; const last = n + 1;
    const colOf = (name: string) => sh.columns.findIndex((c) => c.name.toLowerCase() === name.toLowerCase());
    const trees = sh.columns.map((c, k) => { if (!c.formula || checkFormula(sh, k, c.formula)) return null; try { return parseFormula(c.formula); } catch { return null; } });
    const head = ws.addRow(sh.columns.map((c) => c.name));
    head.font = { bold: true, ...font, color: { argb: `FF${k0.onHead}` } }; head.alignment = { vertical: 'middle' }; head.height = 20;
    head.eachCell((cell) => { cell.fill = solid(k0.head); });
    values.forEach((r, ri) => {
      const row = ws.getRow(ri + 2);
      sh.columns.forEach((c, k) => {
        const cell = row.getCell(k + 1);
        if (trees[k]) cell.value = { formula: toExcel(trees[k]!, colOf, ri + 2), result: r[k] ?? undefined } as never;
        else { const v = c.type === 'date' ? asDate(r[k]) : r[k]; cell.value = v === null || v === '' ? null : (v as never); }
        cell.numFmt = numFmt(c);
        if (isNumericType(c.type) && !trees[k] && (sh.rows[ri][k] === null || sh.rows[ri][k] === undefined || sh.rows[ri][k] === '')) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${MISSING}` } };
        const waiting = !!cell.fill;
        if (!waiting && (ri % 2 === 1 || book.style?.paper)) cell.fill = solid(ri % 2 === 1 ? k0.band : k0.paper);
        if (styled) cell.font = { ...font, ...(waiting ? {} : ink) };
      });
      row.commit();
    });
    if (sh.totals !== 'none' && n > 0) {
      const row = ws.getRow(last + 1);
      row.getCell(1).value = sh.totals === 'sum' ? 'Total' : 'Average';
      sh.columns.forEach((c, k) => {
        const mode = totalMode(c, sh.totals); if (k === 0 || mode === 'none') return;
        const L = colLetter(k); const nums = values.map((r) => r[k]).filter((v): v is number => typeof v === 'number');
        const result = nums.length ? (mode === 'sum' ? nums.reduce((a, b) => a + b, 0) : nums.reduce((a, b) => a + b, 0) / nums.length) : undefined;
        row.getCell(k + 1).value = { formula: mode === 'sum' ? `SUM(${L}2:${L}${last})` : `IFERROR(AVERAGE(${L}2:${L}${last}),"")`, result } as never;
        row.getCell(k + 1).numFmt = numFmt(c);
      });
      row.font = { bold: true, ...(styled ? { ...font, ...ink } : {}) }; row.eachCell((cell) => { cell.border = { top: { style: 'thin', color: { argb: `FF${k0.accent}` } } }; if (book.style?.paper) cell.fill = solid(k0.paper); });
      row.commit();
    }
    // conditional formatting on each rule's column (data rows only)
    let prio = 1;
    for (const r of sh.rules) {
      const k = colOf(r.column); if (k < 0 || n === 0) continue;
      const ref = `${colLetter(k)}2:${colLetter(k)}${last}`; const st = RULE_STYLE[r.color];
      const style = { fill: { type: 'pattern' as const, pattern: 'solid' as const, bgColor: { argb: `FF${st.fill}` } }, font: { color: { argb: `FF${st.font}` } } };
      const rule = r.op === 'gt' ? { type: 'cellIs', operator: 'greaterThan', formulae: [r.value], style }
        : r.op === 'lt' ? { type: 'cellIs', operator: 'lessThan', formulae: [r.value], style }
        : r.op === 'eq' ? { type: 'cellIs', operator: 'equal', formulae: [r.value], style }
        : r.op === 'between' ? { type: 'cellIs', operator: 'between', formulae: [Math.min(r.value, r.value2), Math.max(r.value, r.value2)], style }
        : r.op === 'negative' ? { type: 'cellIs', operator: 'lessThan', formulae: [0], style }
        : r.op === 'top' || r.op === 'bottom' ? { type: 'top10', rank: Math.max(1, Math.round(r.value) || 3), percent: false, bottom: r.op === 'bottom', style }
        : r.op === 'blank' ? { type: 'expression', formulae: [`LEN(TRIM(${colLetter(k)}2))=0`], style }
        : { type: 'colorScale', cfvo: [{ type: 'min' }, { type: 'max' }], color: [{ argb: 'FFFFFFFF' }, { argb: `FF${({ red: 'F87171', green: '4ADE80', amber: 'FBBF24', blue: '60A5FA' })[r.color]}` }] };
      ws.addConditionalFormatting({ ref, rules: [{ priority: prio++, ...rule } as never] });
    }
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(1, last), column: sh.columns.length } };
    sh.columns.forEach((c, k) => {
      const w = Math.max(c.name.length + 4, ...values.slice(0, 200).map((r) => String(r[k] ?? '').length + 3), c.type === 'date' ? 13 : 8);
      ws.getColumn(k + 1).width = Math.min(48, w);
    });
    const missing = sh.rows.reduce((a, r) => a + sh.columns.filter((c, k) => isNumericType(c.type) && !c.formula && (r[k] === null || r[k] === undefined || r[k] === '')).length, 0);
    const noteRow = last + (sh.totals !== 'none' && n > 0 ? 3 : 2);
    const notes = [sh.note, missing ? `${missing} highlighted cell${missing > 1 ? 's need' : ' needs'} data — NEXUS leaves numbers it was not given empty instead of guessing.` : ''].filter(Boolean);
    notes.forEach((t, j) => { const c = ws.getCell(noteRow + j, 1); c.value = t; c.font = { italic: true, color: { argb: 'FF5B6475' } }; });
    if (sh.chart && n > 0 && [sh.chart.label, ...sh.chart.values].every((c) => sh.columns.some((x) => x.name === c))) charts.push({ sheetNo: sheetIdx + 1, sheet: sh, values });
  });
  if (book.summary) summarySheet(wb, book);
  const raw = new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer);
  return Buffer.from(charts.length ? addCharts(raw, charts, book.style?.accent ?? book.style?.head) : raw);
}

function summarySheet(wb: import('exceljs').Workbook, book: Book) {
  const ws = wb.addWorksheet('Summary', { views: [{ state: 'frozen', ySplit: 1 }] });
  const head = ws.addRow(['Sheet', 'Column', 'Sum', 'Average', 'Minimum', 'Maximum', 'Count', 'Missing']);
  const k0 = sheetInks(book.style); const st = !!book.style;
  head.font = { bold: true, ...(book.style?.font ? { name: book.style.font } : {}), color: { argb: `FF${st ? k0.onHead : 'FFFFFF'}` } }; head.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${st ? k0.head : '1E40AF'}` } }; });
  let any = false;
  for (const sh of book.sheets) {
    const values = computeSheet(sh); const n = sh.rows.length; if (!n) continue;
    sh.columns.forEach((c, k) => {
      if (!isNumericType(c.type)) return; any = true;
      const rng = `${quote(sh.name)}!${colLetter(k)}2:${colLetter(k)}${n + 1}`;
      const nums = values.map((r) => r[k]).filter((v): v is number => typeof v === 'number');
      const sum = nums.reduce((a, b) => a + b, 0);
      const row = ws.addRow([sh.name, c.name,
        c.type === 'percent' ? '' : { formula: `SUM(${rng})`, result: sum }, { formula: `IFERROR(AVERAGE(${rng}),"")`, result: nums.length ? sum / nums.length : '' },
        { formula: `IFERROR(MIN(${rng}),"")`, result: nums.length ? Math.min(...nums) : '' }, { formula: `IFERROR(MAX(${rng}),"")`, result: nums.length ? Math.max(...nums) : '' },
        { formula: `COUNT(${rng})`, result: nums.length }, { formula: `ROWS(${rng})-COUNT(${rng})`, result: n - nums.length }] as never[]);
      for (const k2 of [3, 4, 5, 6]) row.getCell(k2).numFmt = numFmt(c);
    });
  }
  if (!any) ws.addRow(['No number columns yet.']);
  [16, 22, 14, 14, 14, 14, 9, 9].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
}

/* ------------------------------------------------------------------ native charts (DrawingML) */
function chartXml(sh: Sheet, values: Cell[][], first?: string): string {
  const CHART_COLOURS = first ? [first, ...PALETTE.filter((c) => c !== first)] : PALETTE;
  const ch = sh.chart!; const n = sh.rows.length; const ref = (k: number, a: number, b: number) => `${quote(sh.name)}!$${colLetter(k)}$${a}:$${colLetter(k)}$${b}`;
  const li = sh.columns.findIndex((c) => c.name === ch.label);
  const vi = ch.values.map((v) => sh.columns.findIndex((c) => c.name === v)).filter((k) => k >= 0).slice(0, ch.type === 'pie' ? 1 : 4);
  const strCache = (k: number) => `<c:strCache><c:ptCount val="${n}"/>${values.map((r, i) => `<c:pt idx="${i}"><c:v>${xml(String(r[k] ?? ''))}</c:v></c:pt>`).join('')}</c:strCache>`;
  const numCache = (k: number) => `<c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${n}"/>${values.map((r, i) => (typeof r[k] === 'number' ? `<c:pt idx="${i}"><c:v>${r[k]}</c:v></c:pt>` : '')).join('')}</c:numCache>`;
  const fill = (hex: string) => `<c:spPr><a:solidFill><a:srgbClr val="${hex}"/></a:solidFill></c:spPr>`;
  const line = (hex: string) => `<c:spPr><a:ln w="28575" cap="rnd"><a:solidFill><a:srgbClr val="${hex}"/></a:solidFill><a:round/></a:ln></c:spPr>`;
  const tx = (k: number) => `<c:tx><c:strRef><c:f>${xml(`${quote(sh.name)}!$${colLetter(k)}$1`)}</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>${xml(sh.columns[k].name)}</c:v></c:pt></c:strCache></c:strRef></c:tx>`;
  const cat = `<c:cat><c:strRef><c:f>${xml(ref(li, 2, n + 1))}</c:f>${strCache(li)}</c:strRef></c:cat>`;
  const val = (k: number) => `<c:val><c:numRef><c:f>${xml(ref(k, 2, n + 1))}</c:f>${numCache(k)}</c:numRef></c:val>`;
  const axes = `<c:catAx><c:axId val="5001"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${ch.type === 'bar' ? 'l' : 'b'}"/><c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="BFC5D0"/></a:solidFill></a:ln></c:spPr><c:crossAx val="5002"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>`
    + `<c:valAx><c:axId val="5002"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${ch.type === 'bar' ? 'b' : 'l'}"/><c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="E5E7EB"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr><c:crossAx val="5001"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>`;
  let plot: string;
  if (ch.type === 'pie') {
    const k = vi[0];
    const pts = values.map((_, i) => `<c:dPt><c:idx val="${i}"/><c:bubble3D val="0"/>${fill(CHART_COLOURS[i % CHART_COLOURS.length])}</c:dPt>`).join('');
    plot = `<c:pieChart><c:varyColors val="1"/><c:ser><c:idx val="0"/><c:order val="0"/>${tx(k)}${pts}<c:dLbls><c:numFmt formatCode="0%" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr><c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="1"/><c:showBubbleSize val="0"/><c:showLeaderLines val="1"/></c:dLbls>${cat}${val(k)}</c:ser><c:firstSliceAng val="0"/></c:pieChart>`;
  } else if (ch.type === 'line') {
    plot = `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${vi.map((k, j) => `<c:ser><c:idx val="${j}"/><c:order val="${j}"/>${tx(k)}${line(CHART_COLOURS[j])}<c:marker><c:symbol val="circle"/><c:size val="6"/>${fill(CHART_COLOURS[j])}</c:marker>${cat}${val(k)}<c:smooth val="0"/></c:ser>`).join('')}<c:marker val="1"/><c:axId val="5001"/><c:axId val="5002"/></c:lineChart>${axes}`;
  } else {
    plot = `<c:barChart><c:barDir val="${ch.type === 'bar' ? 'bar' : 'col'}"/><c:grouping val="clustered"/><c:varyColors val="0"/>${vi.map((k, j) => `<c:ser><c:idx val="${j}"/><c:order val="${j}"/>${tx(k)}${fill(CHART_COLOURS[j])}<c:invertIfNegative val="0"/>${cat}${val(k)}</c:ser>`).join('')}<c:gapWidth val="70"/><c:axId val="5001"/><c:axId val="5002"/></c:barChart>${axes}`;
  }
  const title = ch.title || (ch.type === 'pie' ? sh.columns[vi[0]]?.name : vi.map((k) => sh.columns[k].name).join(' and ')) || sh.name;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:roundedCorners val="0"/><c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1300" b="1"><a:solidFill><a:srgbClr val="0B1530"/></a:solidFill></a:defRPr></a:pPr><a:r><a:rPr lang="en-US" sz="1300" b="1"><a:solidFill><a:srgbClr val="0B1530"/></a:solidFill></a:rPr><a:t>${xml(title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>${plot}</c:plotArea><c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr></c:chartSpace>`;
}
const drawingXml = (fromCol: number) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>${fromCol}</xdr:col><xdr:colOff>152400</xdr:colOff><xdr:row>1</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>${fromCol + 8}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>20</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="2" name="Chart 1" descr="Chart of the table"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId1"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor></xdr:wsDr>`;
const AFTER_DRAWING = ['<legacyDrawing', '<legacyDrawingHF', '<drawingHF', '<picture', '<oleObjects', '<controls', '<webPublishItems', '<tableParts', '<extLst', '</worksheet>'];

/** Adds a chart part, a drawing and their relationships for each sheet that asks for a chart. */
function addCharts(raw: Uint8Array, list: { sheetNo: number; sheet: Sheet; values: Cell[][] }[], first?: string): Uint8Array {
  const z = unzipSync(raw);
  let types = strFromU8(z['[Content_Types].xml']);
  list.forEach(({ sheetNo, sheet, values }, j) => {
    const no = j + 1; const sheetPath = `xl/worksheets/sheet${sheetNo}.xml`; const relsPath = `xl/worksheets/_rels/sheet${sheetNo}.xml.rels`;
    if (!z[sheetPath]) return;
    z[`xl/charts/chart${no}.xml`] = strToU8(chartXml(sheet, values, first));
    z[`xl/drawings/drawing${no}.xml`] = strToU8(drawingXml(sheet.columns.length + 1));
    z[`xl/drawings/_rels/drawing${no}.xml.rels`] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart${no}.xml"/></Relationships>`);
    const rid = `rIdNexusDrawing${no}`;
    const rel = `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing${no}.xml"/>`;
    z[relsPath] = strToU8(z[relsPath] ? strFromU8(z[relsPath]).replace('</Relationships>', `${rel}</Relationships>`) : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rel}</Relationships>`);
    let s = strFromU8(z[sheetPath]);
    if (!/xmlns:r=/.test(s.slice(0, 600))) s = s.replace('<worksheet ', '<worksheet xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ');
    const at = Math.min(...AFTER_DRAWING.map((t) => s.indexOf(t)).filter((x) => x >= 0));
    s = `${s.slice(0, at)}<drawing r:id="${rid}"/>${s.slice(at)}`;
    z[sheetPath] = strToU8(s);
    types = types.replace('</Types>', `<Override PartName="/xl/charts/chart${no}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/><Override PartName="/xl/drawings/drawing${no}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>`);
  });
  z['[Content_Types].xml'] = strToU8(types);
  return zipSync(z, { level: 6 });
}
