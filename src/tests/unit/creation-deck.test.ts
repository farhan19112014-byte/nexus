/** Creation Studio — presentation model, layout engine, commands and file renderers. */
import { describe, expect, it } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { convertSlide, DeckSchema, exportIssues, isPresentationRequest, LAYOUTS, parseDeckCommand, requestedSlideCount, SlideSchema, slideRef, THEME_IDS, tidyDeck, type Deck, type Slide } from '../../../shared/deck';
import { expandChart, fitText, layoutSlide, SLIDE_H, SLIDE_W, textHeight, type Prim } from '../../../shared/deckLayout';
import { deckToPdf, deckToPptx, scalePath } from '../../../server/files/deckRender';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const long = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');
export const SAMPLE: Deck = DeckSchema.parse({
  title: 'AI in schools', theme: 'midnight', slides: [
    { layout: 'title', title: 'AI in schools', subtitle: 'A short briefing' },
    { layout: 'section', title: 'Context', subtitle: 'Where we are' },
    { layout: 'bullets', title: 'Three ways it helps', bullets: ['Practice questions', 'Explanations', 'After-class help'] },
    { layout: 'bullets', title: 'Rules', bullets: ['One', 'Two', 'Three', 'Four', 'Five', 'Six'], image: { data: PNG, alt: '' } },
    { layout: 'two-column', title: 'Strengths and limits', left: { heading: 'Strengths', bullets: ['Patient'] }, right: { heading: 'Limits', bullets: ['Can be wrong'] } },
    { layout: 'comparison', title: 'Chat vs voice', left: { heading: 'Chat', bullets: ['Typing'] }, right: { heading: 'Voice', bullets: ['Speaking'] } },
    { layout: 'stats', title: 'Scale', stats: [{ value: '14.67 lakh', label: 'schools' }, { value: '1.03 cr', label: 'teachers' }], source: 'UDISE+' },
    { layout: 'chart', title: 'Market', chart: { type: 'column', labels: ['2024', '2030'], series: [{ name: 'USD bn', values: [13.2, 49.9] }] }, takeaway: 'Growing fast.', source: 'MarketsandMarkets' },
    { layout: 'chart', title: 'Split', chart: { type: 'pie', labels: ['A', 'B', 'C'], series: [{ name: 'Share', values: [50, 30, 20] }] } },
    { layout: 'chart', title: 'Trend', chart: { type: 'line', labels: ['Q1', 'Q2', 'Q3'], series: [{ name: 'A', values: [1, 3, 2] }, { name: 'B', values: [2, 2, 4] }] } },
    { layout: 'table', title: 'Options', header: ['Option', 'Cost'], rows: [['A', 'Low'], ['B', 'High']] },
    { layout: 'timeline', title: 'Plan', items: [{ label: 'Week 1', text: 'Start' }, { label: 'Week 2', text: 'Run' }, { label: 'Week 3', text: 'Review' }, { label: 'Week 4', text: 'Decide' }, { label: 'Week 5', text: 'Scale' }] },
    { layout: 'process', title: 'Flow', steps: [{ title: 'Ask', text: 'Speak' }, { title: 'Answer', text: 'Reply' }] },
    { layout: 'quote', quote: 'A real quotation.', attribution: 'Someone' },
    { layout: 'image', title: 'Picture', caption: 'Caption', image: { data: PNG, alt: '' } },
    { layout: 'closing', title: 'Thank you', bullets: ['Start small'], subtitle: 'Questions' },
  ],
});

const inBounds = (q: Prim) => {
  if (q.k === 'line') return [q.x1, q.x2].every((x) => x >= -0.01 && x <= SLIDE_W + 0.01) && [q.y1, q.y2].every((y) => y >= -0.01 && y <= SLIDE_H + 0.01);
  if (q.k === 'path') return true;
  if (q.k === 'table') return q.x >= 0 && q.x + q.w <= SLIDE_W + 0.01 && q.y + q.rowH * q.rows.length <= SLIDE_H;
  return q.x >= 0 && q.y >= 0 && q.x + q.w <= SLIDE_W + 0.01 && q.y + q.h <= SLIDE_H + 0.01;
};
// the decorative rings of title / closing slides deliberately run off the edge
const decorative = (q: Prim) => q.k === 'ellipse' && !q.fill;

describe('layout engine', () => {
  it('every layout, in every theme, keeps its content on the slide', () => {
    for (const theme of THEME_IDS) for (const [i, s] of SAMPLE.slides.entries()) {
      const L = layoutSlide(s, { ...SAMPLE, theme }, i + 1, SAMPLE.slides.length);
      expect(L.prims.length, `${s.layout}`).toBeGreaterThan(0);
      for (const q of L.prims) if (!decorative(q)) expect(inBounds(q), `${theme} ${s.layout} ${q.k} ${JSON.stringify(q).slice(0, 120)}`).toBe(true);
    }
  });
  it('long text shrinks, then is shortened — it never overflows its box', () => {
    const items = [long(60), long(80), long(40), long(90), long(70), long(50), long(60), long(30)];
    const f = fitText(items, 6, 3, 20, 13, { gap: 8, indent: 0.35 });
    expect(f.size).toBe(13);
    expect(textHeight(f.items, 6, f.size, { gap: 8, indent: 0.35 })).toBeLessThanOrEqual(3);
    expect(f.items.length).toBeLessThan(items.length);
    const short = fitText(['Short point'], 6, 3, 20, 13); expect(short.size).toBe(20);
  });
  it('bullet slides with few points become numbered cards; many points a list', () => {
    const cards = layoutSlide(SAMPLE.slides[2], SAMPLE, 3, 16).prims.filter((q) => q.k === 'rect');
    expect(cards.length).toBe(3);
    const list = layoutSlide({ ...SAMPLE.slides[3], image: undefined } as Slide, SAMPLE, 4, 16).prims.find((q) => q.k === 'text' && q.items);
    expect(list && list.k === 'text' && list.items?.length).toBe(6);
  });
  it('charts expand into shapes for the PDF and preview (column, bar, line, pie, doughnut)', () => {
    for (const type of ['column', 'bar', 'line', 'pie', 'doughnut'] as const) {
      const parts = expandChart({ k: 'chart', x: 0.6, y: 1.8, w: 8, h: 4.5, type, labels: ['A', 'B', 'C'], series: [{ name: 'S', values: [1, 2, 3] }], unit: '', colors: ['111111', '222222'], text: '555555', grid: 'DDDDDD' });
      expect(parts.length, type).toBeGreaterThan(3);
      if (type === 'pie' || type === 'doughnut') expect(parts.filter((p) => p.k === 'path').length).toBe(3);
    }
  });
  it('custom accent colour reaches the slide', () => {
    const L = layoutSlide(SAMPLE.slides[2], { ...SAMPLE, accent: 'FF0066' }, 3, 16);
    expect(JSON.stringify(L.prims)).toContain('FF0066');
  });
});

describe('deck model', () => {
  it('converting a slide to every layout gives a valid slide that keeps the title', () => {
    for (const from of SAMPLE.slides) for (const l of LAYOUTS) {
      const c = convertSlide(from, l);
      expect(SlideSchema.safeParse(c).success, `${from.layout} → ${l}`).toBe(true);
      expect(c.title).toBe(from.title);
    }
  });
  it('a chart without data, or an image slide without a picture, blocks export with a clear reason', () => {
    expect(exportIssues(SAMPLE)).toEqual([]);
    const d = { ...SAMPLE, slides: [convertSlide(SAMPLE.slides[2], 'chart'), convertSlide(SAMPLE.slides[2], 'image')] };
    const issues = exportIssues(d);
    expect(issues[0]).toMatch(/Slide 1: the chart has no data yet/);
    expect(issues[1]).toMatch(/Slide 2: add an image/);
  });
  it('model-provided images must be real PNG/JPEG data URLs', () => {
    expect(SlideSchema.safeParse({ layout: 'image', image: { data: 'https://evil.example/x.png' } }).success).toBe(false);
    expect(SlideSchema.safeParse({ layout: 'image', image: { data: 'data:image/svg+xml;base64,PHN2Zz4=' } }).success).toBe(false);
  });
});

describe('voice and text commands', () => {
  const d = { slides: [{ title: 'AI in schools' }, { title: 'Introduction' }, { title: 'Benefits' }, { title: 'Risks' }, { title: 'Thank you', layout: 'closing' }] as unknown as Slide[] };
  it('finds slides by number, ordinal, word and title', () => {
    expect(slideRef('make slide 4 shorter', d)).toBe(3);
    expect(slideRef('the 2nd slide', d)).toBe(1);
    expect(slideRef('the third slide', d)).toBe(2);
    expect(slideRef('slide two', d)).toBe(1);
    expect(slideRef('the last slide', d)).toBe(4);
    expect(slideRef('remove the introduction slide', d)).toBe(1);
    expect(slideRef('slide 9', d)).toBeNull();
  });
  it('understands the brief\'s example commands', () => {
    expect(parseDeckCommand('Make slide 4 more professional.', d)).toEqual({ kind: 'regenerate', index: 3, instruction: 'Make slide 4 more professional.' });
    expect(parseDeckCommand('Change the entire presentation to a blue theme.', d)).toEqual({ kind: 'theme', theme: 'ocean' });
    expect(parseDeckCommand('Add a comparison chart.', d, 2)).toMatchObject({ kind: 'add', after: 2, layout: 'chart' });
    expect(parseDeckCommand('Remove the introduction slide.', d)).toEqual({ kind: 'remove', index: 1 });
    expect(parseDeckCommand('Export this as a PDF.', d)).toEqual({ kind: 'export', format: 'pdf' });
  });
  it('more commands: move, layout change, accent, PowerPoint export, unknown', () => {
    expect(parseDeckCommand('move slide 4 to 2', d)).toEqual({ kind: 'move', from: 3, to: 1 });
    expect(parseDeckCommand('turn slide 3 into a timeline', d)).toEqual({ kind: 'layout', index: 2, layout: 'timeline' });
    expect(parseDeckCommand('change the accent colour to #ff6600', d)).toEqual({ kind: 'accent', accent: 'FF6600' });
    expect(parseDeckCommand('NEXUS, download the PowerPoint', d)).toEqual({ kind: 'export', format: 'pptx' });
    expect(parseDeckCommand('add a timeline slide about the rollout after slide 3', d)).toMatchObject({ kind: 'add', after: 2, layout: 'timeline', about: 'the rollout after slide 3' });
    expect(parseDeckCommand('what is the weather?', d).kind).toBe('unknown');
  });
  it('recognises a presentation request in the conversation and its slide count', () => {
    expect(isPresentationRequest('NEXUS, create a 15-slide presentation about artificial intelligence')).toBe(true);
    expect(isPresentationRequest('make me a pitch deck for my startup')).toBe(true);
    expect(isPresentationRequest('how do I make a good presentation?')).toBe(false);
    expect(isPresentationRequest('what is a presentation?')).toBe(false);
    expect(requestedSlideCount('create a 15-slide presentation')).toBe(15);
    expect(requestedSlideCount('a deck with 8 slides')).toBe(8);
    expect(requestedSlideCount('a presentation about AI')).toBeNull();
  });
});

describe('file renderers', () => {
  it('PowerPoint: one slide per deck slide, native charts, notes, no folder entries in the zip', async () => {
    const withNotes = { ...SAMPLE, slides: SAMPLE.slides.map((s, i) => (i === 2 ? { ...s, notes: 'Say this aloud.' } : s)) };
    const files = unzipSync(new Uint8Array(await deckToPptx(withNotes)));
    const names = Object.keys(files);
    expect(names.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).length).toBe(SAMPLE.slides.length);
    expect(names.filter((n) => /^ppt\/charts\/chart\d+\.xml$/.test(n)).length).toBe(3);
    expect(names.some((n) => n.endsWith('/'))).toBe(false);
    expect(Object.entries(files).some(([n, b]) => n.startsWith('ppt/notesSlides/') && strFromU8(b).includes('Say this aloud.'))).toBe(true);
    expect(strFromU8(files['ppt/slides/slide3.xml'])).toContain('Three ways it helps');
  });
  it('PDF: one page per slide, text extractable', async () => {
    const { getDocumentProxy, extractText } = await import('unpdf');
    const doc = await getDocumentProxy(new Uint8Array(await deckToPdf(SAMPLE)));
    expect(doc.numPages).toBe(SAMPLE.slides.length);
    const { text } = await extractText(doc, { mergePages: true });
    expect(text).toContain('Three ways it helps'); expect(text).toContain('14.67 lakh');
  });
  it('PDF handles Hindi text with the embedded Devanagari font', async () => {
    const hi = DeckSchema.parse({ title: 'कृत्रिम बुद्धिमत्ता', slides: [{ layout: 'title', title: 'कृत्रिम बुद्धिमत्ता', subtitle: 'स्कूलों में' }, { layout: 'bullets', title: 'लाभ', bullets: ['अभ्यास प्रश्न', 'सरल व्याख्या'] }] });
    const buf = await deckToPdf(hi);
    expect(buf.length).toBeGreaterThan(5000);
  });
  it('SVG arcs are scaled without touching their flags', () => {
    expect(scalePath('M 1 1 A 2 2 0 1 1 3 3 Z', 72)).toBe('M 72 72 A 144 144 0 1 1 216 216 Z');
  });
});

describe('commands never restart a deck by accident', () => {
  const d = { slides: [{ title: 'A' }, { title: 'B' }] as unknown as Slide[] };
  it('"make the presentation blue" changes the theme; a topic request does not', () => {
    expect(parseDeckCommand('make the presentation blue', d)).toEqual({ kind: 'theme', theme: 'ocean' });
    expect(parseDeckCommand('make a presentation about green energy', d).kind).toBe('unknown');
  });
});

describe('editing leftovers', () => {
  it('tidyDeck drops blank points and rows so a half-edited deck still exports', () => {
    const raw = { id: 'x', title: '  ', subtitle: '', project: '', audience: '', purpose: '', theme: 'midnight', slides: [
      { id: 'a', title: 'T', notes: '', layout: 'bullets', bullets: ['One', '  ', ''] },
      { id: 'b', title: 'Empty', notes: '', layout: 'bullets', bullets: [''] },
      { id: 'c', title: 'C', notes: '', layout: 'comparison', left: { heading: 'L', bullets: ['', 'x'] }, right: { heading: 'R', bullets: [] } },
      { id: 'd', title: 'Tbl', notes: '', layout: 'table', header: ['A', 'B'], rows: [['', ' '], ['1', '2']], source: '' },
    ] } as unknown as Deck;
    expect(DeckSchema.safeParse(raw).success).toBe(false);
    const t = tidyDeck(raw);
    expect(DeckSchema.safeParse(t).success).toBe(true);
    expect(t.title).toBe('Untitled presentation');
    expect((t.slides[0] as Extract<Slide, { layout: 'bullets' }>).bullets).toEqual(['One']);
    expect((t.slides[1] as Extract<Slide, { layout: 'bullets' }>).bullets).toEqual(['Empty']);
    expect((t.slides[3] as Extract<Slide, { layout: 'table' }>).rows).toEqual([['1', '2']]);
  });
  it('tidyDeck fills fields left blank in numbers, timelines, steps, quotes and charts so the deck reopens and exports', () => {
    const raw = { id: 'x', title: 'T', subtitle: '', project: '', audience: '', purpose: '', theme: 'midnight', slides: [
      { id: 'a', title: '', notes: '', layout: 'stats', stats: [{ value: '', label: 'Users' }, { value: '', label: '' }], source: '' },
      { id: 'b', title: '', notes: '', layout: 'timeline', items: [{ label: '', text: 'x' }, { label: '2026', text: '' }] },
      { id: 'c', title: '', notes: '', layout: 'process', steps: [{ title: ' ', text: '' }, { title: 'Go', text: '' }] },
      { id: 'd', title: '', notes: '', layout: 'quote', quote: '', attribution: '' },
      { id: 'e', title: '', notes: '', layout: 'chart', chart: { type: 'column', labels: ['', 'B'], series: [{ name: '', values: [1, 2] }], unit: '' }, takeaway: '', source: '', needsData: false },
    ] } as unknown as Deck;
    expect(DeckSchema.safeParse(raw).success).toBe(false);
    const t = tidyDeck(raw); expect(DeckSchema.safeParse(t).success).toBe(true);
    expect((t.slides[0] as Extract<Slide, { layout: 'stats' }>).stats).toEqual([{ value: '—', label: 'Users' }]);
    expect((t.slides[2] as Extract<Slide, { layout: 'process' }>).steps[0].title).toBe('Step 1');
  });
});
