/** Free design: elements anywhere, in every file; any font by name; colours and fonts of documents and spreadsheets. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { asksForDesign, clashes, FreeSchema, repair, type Free } from '../../../shared/free';
import { convertSlide, DeckSchema, exportIssues, slideTexts, themeFor, type Deck } from '../../../shared/deck';
import { layoutSlide, slideToFree } from '../../../shared/deckLayout';
import { DesignSchema, designFonts, designToFree, designToSvg } from '../../../shared/design';
import { parseLook } from '../../../shared/look';
import { BookSchema, sheetInks } from '../../../shared/sheetBook';
import { DocSpecSchema } from '../../../shared/docSpec';
import { freeDesign, FreeDesignRequestSchema } from '../../../server/freeDesign';
import { deckToPdf, deckToPptx } from '../../../server/files/deckRender';
import { bookToXlsx } from '../../../server/files/sheetRender';
import { createFile } from '../../../server/files/create';
import { fontFiles } from '../../../server/files/fonts';
import type { LLMProvider } from '../../../server/providers/types';
import { routeMessage } from '../../create/chatIntent';

const slides = [{ layout: 'title', title: 'Bees', subtitle: 'Small workers' }, { layout: 'bullets', title: 'Points', bullets: ['One thing', 'Another'] }, { layout: 'chart', title: 'Chart', chart: { labels: ['a', 'b'], series: [{ name: 's', values: [1, 2] }] } }, { layout: 'table', title: 'Table', header: ['a', 'b'], rows: [['1', '2']] }, { layout: 'process', title: 'Steps', steps: [{ title: 'First', text: 'a' }, { title: 'Then', text: 'b' }] }];
const deck = (p: object = {}): Deck => DeckSchema.parse({ title: 'T', slides, ...p });
const el = (p: object) => ({ t: 'text', x: 10, y: 10, w: 50, h: 10, text: 'Hi', ...p });

describe('a slide as free elements', () => {
  it('every ready-made slide keeps its look and words when it is taken apart', () => {
    const d = deck(); d.slides.forEach((s, i) => {
      const f = FreeSchema.parse(slideToFree(s, d, i + 1, 5)); const a = layoutSlide(s, d, i + 1, 5), b = layoutSlide({ ...s, free: f }, d, i + 1, 5);
      expect(b.bg).toBe(a.bg); expect(b.prims.map((q) => q.k), s.layout).toEqual(a.prims.map((q) => q.k));
      b.prims.forEach((q, k) => { const o = a.prims[k]; if ('x' in q && 'x' in o) { expect(q.x).toBeCloseTo(o.x, 1); expect(q.y).toBeCloseTo(o.y, 1); } if (q.k === 'text' && o.k === 'text') { expect(q.text).toBe(o.text); expect(q.color).toBe(o.color); } });
    });
  });
  it('named colours follow the look; own colours stay', () => {
    const free = FreeSchema.parse({ bg: 'page', els: [el({ color: 'accent' }), el({ color: '#ff0000', y: 40 })] }); const d = deck({ look: { page: '101010', accent: '00AA88' } }); const L = layoutSlide({ ...d.slides[1], free }, d, 2, 5);
    expect(L.bg).toBe('101010'); expect(L.prims.map((q) => (q.k === 'text' ? q.color : ''))).toEqual(['00AA88', 'FF0000']);
  });
  it('page numbers stay right, words are found, and another layout replaces the design', () => {
    const d = deck(); const s = { ...d.slides[1], free: slideToFree(d.slides[1], d, 2, 5) }; expect(JSON.stringify(layoutSlide(s, d, 4, 9).prims)).toContain('4 / 9');
    expect(slideTexts(s)).toContain('One thing'); expect(convertSlide(s, 'quote').free).toBeUndefined();
    expect(exportIssues({ ...d, slides: [{ ...d.slides[2], needsData: true, free: FreeSchema.parse({ els: [el({})] }) } as Deck['slides'][number]] })).toEqual([]);
  });
  it('long text shrinks inside its box', () => { const d = deck(); const q = layoutSlide({ ...d.slides[1], free: FreeSchema.parse({ els: [el({ text: 'word '.repeat(120), size: 10 })] }) }, d, 2, 5).prims[0]; expect(q.k === 'text' && q.size).toBeLessThan(20); });
  it('repair brings text back and makes it readable; overlaps are noticed', () => {
    const th = themeFor('midnight'); const f = repair(FreeSchema.parse({ bg: 'FFFFFF', els: [{ t: 'rect', x: 0, y: 50, w: 100, h: 50, fill: '101010' }, el({ x: 90, w: 40, color: 'FFFFFF' }), el({ y: 60, color: '222222' })] }), th);
    const [, a, b] = f.els; expect(a.x + a.w).toBeLessThanOrEqual(100); expect(a.t === 'text' && a.color).toBe('15171C'); expect(b.t === 'text' && b.color).toBe('FFFFFF');
    expect(clashes(FreeSchema.parse({ els: [el({}), el({ text: 'No', y: 12 })] }))).toMatch(/overlap/);
  });
  it('equal percentages become a true circle; a meant oval stays', () => { const f = repair(FreeSchema.parse({ els: [{ t: 'ellipse', x: 60, y: 20, w: 32, h: 32 }, { t: 'ellipse', x: 0, y: 0, w: 80, h: 20 }] }), themeFor('midnight'), 1.6); const [a, b] = f.els; expect(a.w * 1.6).toBeCloseTo(a.h); expect(a.x + a.w / 2).toBeCloseTo(76); expect([b.w, b.h]).toEqual([80, 20]); });
  it('refuses bad input', () => { for (const x of [{ bg: 'url(x)', els: [el({})] }, { els: [] }, { els: [el({ color: 'red;' })] }, { els: [el({ font: 'a"b' })] }, { els: Array(61).fill(el({})) }]) expect(FreeSchema.safeParse(x).success).toBe(false); });
});

describe('the AI as art director', () => {
  const replies: unknown[] = []; const asked: string[] = [];
  const ai = { id: 'openai', model: 'm', configured: () => ({ ok: true }), complete: async (r: { messages: { content: string }[] }) => { asked.push(r.messages.at(-1)!.content); return JSON.stringify(replies.shift()); } } as unknown as LLMProvider;
  const req = (p: object = {}) => FreeDesignRequestSchema.parse({ what: 'slide', ratio: 1.78, title: 'Bees', instruction: 'put the title in the middle', theme: 'midnight', items: [{ content: 'Bees\nSmall workers', current: null }], ...p });
  const go = (p?: object) => freeDesign(ai, req(p), new AbortController().signal);
  it('returns checked designs; pictures only where there is one', async () => {
    replies.push({ designs: [{ bg: 'cover', els: [el({ text: 'Bees', align: 'center', color: 'onCover' }), { t: 'image', x: 0, y: 0, w: 50, h: 50 }] }] });
    const r = await go(); expect(r.designs[0].els).toHaveLength(1); expect(asked.at(-1)).toMatch(/<instruction>\nput the title/);
  });
  it('invented numbers and missing charts are sent back', async () => {
    replies.push({ designs: [{ els: [el({ text: '90% of bees' })] }] }, { designs: [{ els: [el({ text: 'Bees' })] }] }); expect((await go()).designs[0].els).toHaveLength(1); expect(asked.at(-1)).toMatch(/number 90/);
    replies.push({ designs: [{ els: [el({})] }] }, { designs: [{ els: [el({})] }] }); await expect(go({ items: [{ content: 'x', current: null, data: 'chart' }] })).rejects.toThrow(/must include the chart/);
  });
});

/** the names of the fonts inside a PDF */
const pdfFonts = async (b: Buffer) => { const { PDFDocument, PDFName, PDFDict } = await import('pdf-lib'); const d = await PDFDocument.load(new Uint8Array(b)); return d.context.enumerateIndirectObjects().flatMap(([, o]) => (o instanceof PDFDict && o.has(PDFName.of('BaseFont')) ? [String(o.get(PDFName.of('BaseFont')))] : [])).join(' '); };
describe('files', () => {
  const free: Free = FreeSchema.parse({ bg: 'F0E6D2', els: [{ t: 'ellipse', x: 60, y: 10, w: 30, h: 50, fill: 'FFD600', o: 0.5 }, el({ text: 'Centre stage', font: 'Lora', size: 9 }), { t: 'line', x: 10, y: 80, w: 60, h: -10, arrow: true }, { t: 'data', x: 10, y: 40, w: 40, h: 40 }] });
  it('PDF and PowerPoint draw free slides, with their own fonts', async () => {
    const d = deck(); d.slides[2] = { ...d.slides[2], free }; expect(await pdfFonts(await deckToPdf(d))).toMatch(/Lora/);
    const z = unzipSync(new Uint8Array(await deckToPptx(d))); const x = strFromU8(z['ppt/slides/slide3.xml']); expect(x).toContain('Centre stage'); expect(x).toContain('typeface="Lora"'); expect(x).toMatch(/alpha val="50000"/); expect(Object.keys(z).some((k) => /charts\/chart/.test(k))).toBe(true);
  }, 30_000);
  it('posters: by hand from the ready-made one, words escaped, fonts named', () => {
    const p = DesignSchema.parse({ kind: 'poster', headline: 'Fair <b>', cta: 'Join', details: ['Hall'], look: { headFont: 'Lobster' } }); const f = designToFree(p)!; expect(f.els.length).toBeGreaterThan(3);
    const svg = designToSvg({ ...p, free: f }, '@font-face{}').svg; expect(svg).toContain('Fair &lt;b&gt;'); expect(svg).toContain('NX Lobster'); expect(svg).toContain('<style>'); expect(designFonts(p)).toEqual(['Lobster']); expect(designToFree(DesignSchema.parse({ kind: 'mindmap', center: 'x', branches: [{ label: 'a' }, { label: 'b' }] }))).toBeNull();
  });
  it('documents take paper, ink and font', async () => {
    const doc = DocSpecSchema.parse({ title: 'T', blocks: [{ type: 'heading', text: 'H' }, { type: 'paragraph', text: 'Words' }], style: { face: 'Lora', ink: 'FFFFFF', paper: '101010', accent: 'FFD600' } });
    expect(await pdfFonts(await createFile('pdf', doc))).toMatch(/Lora/); const x = unzipSync(new Uint8Array(await createFile('docx', doc))); expect(strFromU8(x['word/document.xml'])).toMatch(/w:background[^>]*101010/); expect(strFromU8(x['word/styles.xml'])).toContain('Lora');
  });
  it('spreadsheets take colours and a font', async () => {
    const b = BookSchema.parse({ title: 'B', summary: false, style: { head: 'FFD600', paper: '101010', font: 'Poppins' }, sheets: [{ name: 'A', columns: [{ name: 'x' }, { name: 'n', type: 'number' }], rows: [['a', 1], ['b', 2]], totals: 'sum' }] });
    const s = strFromU8(unzipSync(new Uint8Array(await bookToXlsx(b)))['xl/styles.xml']); expect(s).toContain('FFFFD600'); expect(s).toContain('Poppins'); expect(s).toContain('FF101010'); expect(sheetInks(b.style)).toMatchObject({ onHead: '15171C', ink: 'FFFFFF' });
  });
});

describe('any font by name', () => {
  const ttf = readFileSync('server/assets/fonts/NotoSansDevanagari-Regular.ttf'); const seen: string[] = [];
  const google = (async (u: string) => { seen.push(u); if (u.includes('Nope')) return new Response('', { status: 400 }); if (u.startsWith('https://fonts.googleapis.com')) return new Response(`@font-face { font-weight: 400; src: url(${u.includes('Evil') ? 'https://evil.example/x.ttf' : 'https://fonts.gstatic.com/s/a.ttf'}) format('truetype'); }`); return new Response(new Uint8Array(ttf)); }) as unknown as typeof fetch;
  it('comes from Google, once, from its own font host only', async () => {
    expect((await fontFiles('Baloo 2', { get: google }))?.regular.length).toBe(ttf.length); const n = seen.length; await fontFiles('Baloo 2', { get: google }); expect(seen.length).toBe(n);
    expect(await fontFiles('Nope', { get: google })).toBeNull(); expect(await fontFiles('Evil Font', { get: google })).toBeNull(); expect(seen[0]).toMatch(/subset=.*devanagari/); expect(seen.some((u) => u.includes('evil'))).toBe(false); expect(await fontFiles('../etc', { get: google })).toBeNull();
  });
  it('Hindi slides use the chosen font when it has the letters', async () => { const d = deck({ look: { headFont: 'Baloo 2', bodyFont: 'Baloo 2' } }); d.slides[1] = { ...d.slides[1], title: 'मधुमक्खी' }; expect((await deckToPdf(d)).length).toBeGreaterThan(8000); }, 30_000);
  it('is understood in words', () => {
    expect(parseLook('use the Bebas Neue font')?.look).toEqual({ headFont: 'Bebas Neue', bodyFont: 'Bebas Neue' }); expect(parseLook('change the font to bungee shade')?.look.headFont).toBe('Bungee Shade'); expect(parseLook('use the font Baloo 2 for headings')?.look).toEqual({ headFont: 'Baloo 2' });
    expect(parseLook('make the text bigger')?.grow).toBeCloseTo(1.18); expect(parseLook('make the font a bit smaller')?.grow).toBeLessThan(1); expect(parseLook('make the font better')).toBeNull(); expect(parseLook('add a slide about fonts')).toBeNull();
  });
});
describe('wording', () => {
  it.each(['redesign slide 3', 'put the title in the center', 'make it look like Apple', 'make the design more modern', 'move the text to the right', 'add a big circle behind the title', 'make it minimal'])('%s is about design', (t) => { expect(asksForDesign(t)).toBe(true); });
  it.each(['make slide 3 shorter', 'make it more formal', 'rewrite slide 2 for children', 'add a slide about costs'])('%s is about words', (t) => { expect(asksForDesign(t)).toBe(false); });
  it('reaches what was made', () => { const c = (kind: 'deck' | 'sheet' | 'document' | 'design') => ({ current: { ref: 'r', kind, state: 'ready' as const, request: 'x' }, fresh: true, awaitingTopic: null }); for (const t of ['undo', 'redesign slide 3', 'put the title in the center', 'give slide 2 a border', 'use the Bebas Neue font']) expect(routeMessage(t, c('deck'))?.type, t).toBe('change'); expect(routeMessage('make the header green', c('sheet'))?.type).toBe('change'); expect(routeMessage('cream paper with brown text', c('document'))?.type).toBe('change'); expect(routeMessage('design a poster for the fair', c('deck'))).toMatchObject({ type: 'new', kind: 'design' }); });
});
