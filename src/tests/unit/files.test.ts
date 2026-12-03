import { describe, expect, it } from 'vitest';
import { zipSync } from 'fflate';
import { createFile, pdfSafe } from '../../../server/files/create';
import { extractFile, parseCsv, officeKind, asText } from '../../../server/files/extract';
import { DocSpecSchema, specFromExtracted, fileNameFor, type DocSpec } from '../../../shared/docSpec';

const spec: DocSpec = DocSpecSchema.parse({
  title: 'Solar System Notes', subtitle: 'Class 8 science',
  blocks: [
    { type: 'heading', text: 'The planets' },
    { type: 'paragraph', text: 'Eight planets orbit the Sun. Jupiter is the largest.' },
    { type: 'bullets', items: ['Mercury is closest', 'Neptune is farthest'] },
    { type: 'heading', text: 'Sizes' },
    { type: 'table', name: 'Planets', header: ['Planet', 'Moons'], rows: [['Earth', '1'], ['Mars', '2']] },
  ],
});

describe('Document studio: create real files and read them back', () => {
  for (const f of ['docx', 'xlsx', 'pptx', 'pdf'] as const) {
    it(`creates a real .${f} file that NEXUS can read back`, async () => {
      const buf = await createFile(f, spec);
      expect(buf.length).toBeGreaterThan(500);
      const x = await extractFile(new Uint8Array(buf), `notes.${f}`);
      expect(x.kind).toBe(f);
      const all = `${x.text}\n${x.tables.map((t) => t.rows.flat().join(' ')).join(' ')}`;
      expect(all).toMatch(/Mars/);
      if (f !== 'xlsx') expect(all).toMatch(/Jupiter is the largest/);
      if (f === 'pptx') expect(x.pages).toBeGreaterThanOrEqual(3);    // title + one slide per heading
      if (f === 'xlsx') expect(x.tables.find((t) => t.name === 'Planets')?.rows[0]).toEqual(['Planet', 'Moons']);
    }, 30000);
  }
  it('reads CSV with quotes, embedded commas and newlines; guesses ; and tab delimiters', () => {
    expect(parseCsv('name,note\n"Smith, J","said ""hi""\nthen left"\nA,B\n').rows).toEqual([['name', 'note'], ['Smith, J', 'said "hi"\nthen left'], ['A', 'B']]);
    expect(parseCsv('a;b\n1;2').rows).toEqual([['a', 'b'], ['1', '2']]);
    expect(parseCsv('a\tb\n1\t2').rows[1]).toEqual(['1', '2']);
  });
  it('refuses binary junk, legacy Office files, non-Office ZIPs and zip bombs', async () => {
    await expect(extractFile(new Uint8Array([0, 1, 2, 3, 0, 0, 0, 7, 9, 0]), 'x.bin')).rejects.toThrow(/cannot read this kind/);
    await expect(extractFile(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0]), 'old.doc')).rejects.toThrow(/Old Office formats/);
    await expect(extractFile(zipSync({ 'a.txt': new TextEncoder().encode('hi') }), 'x.zip')).rejects.toThrow(/not a Word, Excel or PowerPoint/);
    const bomb = zipSync({ 'word/document.xml': new Uint8Array(90 * 1024 * 1024) }, { level: 9 });
    expect(bomb.length).toBeLessThan(1024 * 1024);
    expect(() => officeKind(bomb)).toThrow(/more than 80 MB/);
    await expect(extractFile(new Uint8Array(0), 'e.txt')).rejects.toThrow(/empty/);
  });
  it('plain text and code are read as text; UTF-8 with control characters is not', async () => {
    expect((await extractFile(new TextEncoder().encode('# Hello\nनमस्ते'), 'a.md')).text).toBe('# Hello\nनमस्ते');
    expect(asText(new Uint8Array([104, 105, 0, 0, 0, 1]))).toBeNull();
  });
  it('converts an extracted file into a document spec (file conversion) and makes safe names', () => {
    const s = specFromExtracted('report.pdf', '--- Page 1 ---\nIntro text\n\n- one\n- two', []);
    expect(s.title).toBe('report');
    expect(s.blocks.map((b) => b.type)).toEqual(['heading', 'paragraph', 'bullets']);
    const t = specFromExtracted('data.csv', '## data\nx | y', [{ name: 'data', rows: [['x', 'y'], ['1', '2']] }]);
    expect(t.blocks).toEqual([{ type: 'table', name: 'data', header: ['x', 'y'], rows: [['1', '2']] }]);
    expect(fileNameFor('My: Report/2026?', 'pdf')).toBe('My Report2026.pdf');
    expect(pdfSafe('“Hi” — ok • नमस्ते')).toBe('"Hi" - ok - ??????');
  });
});
