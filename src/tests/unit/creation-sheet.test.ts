/** Creation Studio — spreadsheets: formulas, values, imports, commands and the .xlsx file (formulas, formats, rules, native charts). */
import { describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { BookSchema, bookIssues, cellNumber, checkFormula, computeSheet, evaluate, fmtCell, isSheetRequest, missingCells, parseDelimited, parseFormula, parseSheetCommand, sheetCsv, sheetFromRows, toExcel, totalMode, type Sheet } from '../../../shared/sheetBook';
import { bookToXlsx } from '../../../server/files/sheetRender';
import { numbersIn } from '../../../server/creation';

const sales = (): Sheet => BookSchema.parse({ title: 'Shop', sheets: [{ name: 'Sales', columns: [
  { name: 'Month', type: 'text' }, { name: 'Units', type: 'number', decimals: 0 }, { name: 'Price', type: 'currency' },
  { name: 'Revenue', type: 'currency', formula: '[Units] * [Price]' }, { name: 'Margin', type: 'percent' }, { name: 'Profit', type: 'currency', formula: 'ROUND([Revenue] * [Margin], 2)' },
], rows: [['Jan', 120, 45, null, 0.18], ['Feb', 150, '₹45', null, '21%'], ['Mar', null, 48, null, 0.2]], totals: 'sum' }] }).sheets[0];

describe('formulas', () => {
  it('parses arithmetic, comparisons and the allowed functions; rejects anything else', () => {
    const get = (n: string) => ({ a: 2, b: 5, c: null } as Record<string, number | null>)[n.toLowerCase()] ?? null;
    expect(evaluate(parseFormula('=[a] * ([b] + 1) ^ 2 / 4'), get)).toBe(18);
    expect(evaluate(parseFormula('IF([a] > [b], 1, MAX([a], [b], 3))'), get)).toBe(5);
    expect(evaluate(parseFormula('ROUND(10 / 3, 2) + ABS(-1) + 50%'), get)).toBeCloseTo(4.83);
    expect(evaluate(parseFormula('[a] / 0'), get)).toBeNull();
    expect(evaluate(parseFormula('[a] - [c]'), get)).toBeNull(); expect(evaluate(parseFormula('[a] + [c] + [b]'), get)).toBe(7); expect(evaluate(parseFormula('[c] + [c]'), get)).toBeNull();
    expect(() => parseFormula('SUM([a])')).toThrow(/unknown function/);
    expect(() => parseFormula('[a] +')).toThrow();
    expect(() => parseFormula('[a]; DROP')).toThrow();
    expect(() => parseFormula('IF([a], 1)')).toThrow(/three parts/);
  });
  it('becomes an Excel formula that stays blank while an input is blank', () => {
    const colOf = (n: string) => ['month', 'units', 'price'].indexOf(n.toLowerCase());
    expect(toExcel(parseFormula('[Units] * [Price]'), colOf, 7)).toBe('IF(COUNT(B7,C7)<2,"",(B7*C7))');
    expect(toExcel(parseFormula('[Units] + [Price]'), colOf, 7)).toBe('IF(COUNT(B7,C7)=0,"",SUM(B7,C7))');
    expect(toExcel(parseFormula('2 * 3'), colOf, 2)).toBe('(2*3)');
  });
  it('checks names, types, self-reference and loops', () => {
    const sh = sales();
    expect(checkFormula(sh, 3, sh.columns[3].formula)).toBeNull();
    expect(checkFormula(sh, 3, '[Nope] * 2')).toMatch(/no column called "Nope"/);
    expect(checkFormula(sh, 3, '[Month] * 2')).toMatch(/not a number column/);
    expect(checkFormula(sh, 3, '[Revenue] + 1')).toMatch(/cannot use itself/);
    expect(checkFormula(sh, 3, '[Profit] + 1')).toMatch(/loop/);
  });
});

describe('values', () => {
  it('reads numbers in everyday forms', () => {
    expect(cellNumber('₹1,200.50', 'currency')).toBe(1200.5);
    expect(cellNumber('Rs. 300', 'currency')).toBe(300);
    expect(cellNumber('(300)', 'number')).toBe(-300);
    expect(cellNumber('18%', 'percent')).toBe(0.18);
    expect(cellNumber('18', 'percent')).toBe(0.18);
    expect(cellNumber('0.18', 'percent')).toBe(0.18);
    expect(cellNumber('n/a', 'number')).toBeNull();
  });
  it('computes formula columns like Excel; missing inputs stay empty and are counted', () => {
    const v = computeSheet(sales());
    expect(v[0]).toEqual(['Jan', 120, 45, 5400, 0.18, 972]);
    expect(v[1][3]).toBe(6750); expect(v[1][4]).toBe(0.21);
    expect(v[2][3]).toBeNull(); expect(v[2][5]).toBeNull();
    expect(missingCells(sales())).toBe(1);
    expect(fmtCell(5400, sales().columns[3])).toBe('₹5,400.00');
    expect(fmtCell(0.18, sales().columns[4])).toBe('18%');
  });
  it('totals: percentages are averaged, others follow the sheet, columns can opt out', () => {
    const c = sales().columns;
    expect(totalMode(c[1], 'sum')).toBe('sum'); expect(totalMode(c[4], 'sum')).toBe('average'); expect(totalMode(c[0], 'sum')).toBe('none');
    expect(totalMode({ ...c[2], total: 'none' }, 'sum')).toBe('none'); expect(totalMode(c[1], 'none')).toBe('none');
  });
  it('imports pasted CSV/TSV exactly, guessing column types', () => {
    const rows = parseDelimited('Item\tCost\tShare\tWhen\n"Tea, masala"\t₹40\t20%\t2026-01-05\nCoffee\t₹60\t30%\t2026-01-06');
    const s = sheetFromRows('Shop: Jan', rows);
    expect(s.name).toBe('Shop  Jan');
    expect(s.columns.map((c) => c.type)).toEqual(['text', 'currency', 'percent', 'date']);
    expect(s.rows[0]).toEqual(['Tea, masala', 40, 0.2, '2026-01-05']);
    expect(sheetCsv(s).split('\r\n')[1]).toBe('"Tea, masala",40,0.2,2026-01-05');
  });
});

describe('requests and commands', () => {
  it('recognises spreadsheet requests without taking presentations or questions', () => {
    expect(isSheetRequest('NEXUS, create a monthly budget spreadsheet')).toBe(true);
    expect(isSheetRequest('make an expense tracker in excel')).toBe(true);
    expect(isSheetRequest('make a presentation with a sheet of numbers')).toBe(false);
    expect(isSheetRequest('how do I make a spreadsheet?')).toBe(false);
  });
  it('parses edits', () => {
    expect(parseSheetCommand('export this as an Excel file')).toEqual({ kind: 'export', format: 'xlsx' });
    expect(parseSheetCommand('download it as csv')).toEqual({ kind: 'export', format: 'csv' });
    expect(parseSheetCommand('add a pie chart')).toEqual({ kind: 'chart', type: 'pie' });
    expect(parseSheetCommand('show the trend as a chart')).toEqual({ kind: 'chart', type: 'line' });
    expect(parseSheetCommand('remove the chart')).toEqual({ kind: 'removeChart' });
    expect(parseSheetCommand('add totals')).toEqual({ kind: 'totals', mode: 'sum' });
    expect(parseSheetCommand('add 20 more rows')).toEqual({ kind: 'addRows', n: 20 });
    expect(parseSheetCommand('add a profit column')).toMatchObject({ kind: 'ai' });
  });
  it('the number guard knows which figures the user actually wrote', () => {
    const n = numbersIn('Rent is 8,000 a month and I save 15% of 42000.50');
    expect(n.has(8000)).toBe(true); expect(n.has(0.15)).toBe(true); expect(n.has(42000.5)).toBe(true); expect(n.has(9000)).toBe(false);
  });
});

describe('the Excel file', () => {
  it('has live formulas, number formats, totals, highlights, a summary and native charts', async () => {
    const book = BookSchema.parse({ title: 'Shop', sheets: [
      { ...sales(), rules: [{ column: 'Margin', op: 'lt', value: 0.2, color: 'red' }, { column: 'Units', op: 'scale', color: 'green' }], chart: { type: 'column', title: 'Revenue', label: 'Month', values: ['Revenue'] } },
      { name: 'Mix', columns: [{ name: 'Product', type: 'text' }, { name: 'Share', type: 'percent' }], rows: [['Tea', 0.6], ['Coffee', 0.4]], chart: { type: 'pie', label: 'Product', values: ['Share'] } },
    ] });
    expect(bookIssues(book)).toEqual([]);
    const z = unzipSync(new Uint8Array(await bookToXlsx(book)));
    const s1 = strFromU8(z['xl/worksheets/sheet1.xml']);
    expect(s1).toContain('IF(COUNT(B2,C2)&lt;2,&quot;&quot;,(B2*C2))');
    expect(s1).toContain('SUM(B2:B4)'); expect(s1).toContain('AVERAGE(E2:E4)'); expect(s1).not.toContain('SUM(E2:E4)');
    expect(s1).toContain('conditionalFormatting'); expect(s1).toContain('colorScale');
    expect(s1).toMatch(/<drawing r:id="rIdNexusDrawing1"\/>/);
    expect(strFromU8(z['xl/styles.xml'])).toContain('&quot;₹&quot;#,##0.00');
    expect(strFromU8(z['xl/charts/chart1.xml'])).toContain('<c:barChart>');
    expect(strFromU8(z['xl/charts/chart1.xml'])).toContain("'Sales'!$D$2:$D$4");
    expect(strFromU8(z['xl/charts/chart2.xml'])).toContain('<c:pieChart>');
    expect(strFromU8(z['[Content_Types].xml'])).toContain('/xl/charts/chart2.xml');
    expect(strFromU8(z['xl/worksheets/_rels/sheet2.xml.rels'])).toContain('../drawings/drawing2.xml');
    const wb = strFromU8(z['xl/workbook.xml']); expect(wb).toContain('name="Summary"');
    expect(strFromU8(z['xl/worksheets/sheet3.xml'])).toContain('SUM(&apos;Sales&apos;!B2:B4)');
  });
  it('rejects broken workbooks before building them', () => {
    expect(BookSchema.safeParse({ title: 'x', sheets: [{ name: 'A/B', columns: [{ name: 'a' }], rows: [] }] }).success).toBe(false);
    expect(BookSchema.safeParse({ title: 'x', sheets: [{ name: 'A', columns: [{ name: 'a' }, { name: 'A' }], rows: [] }] }).success).toBe(false);
    expect(BookSchema.safeParse({ title: 'x', summary: true, sheets: [{ name: 'Summary', columns: [{ name: 'a' }], rows: [] }] }).success).toBe(false);
    const bad = BookSchema.parse({ title: 'x', sheets: [{ name: 'A', columns: [{ name: 'a', type: 'number' }, { name: 'b', type: 'number', formula: '[zzz]' }], rows: [] }] });
    expect(bookIssues(bad)[0]).toMatch(/no column called "zzz"/);
  });
});
