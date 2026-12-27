/** The modes of a presentation: readable in every colour set, the same slides in every file, and understood in words. */
import { readdirSync, readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { DeckSchema, type Deck } from '../../../shared/deck';
import { layoutSlide, slideToFree, SLIDE_H, SLIDE_W, type Prim } from '../../../shared/deckLayout';
import { STYLE_LOOKS, STYLES, styleForTopic, styleLook } from '../../../shared/deckStyle';
import { ART, artFor, artPlan, tintArt } from '../../../shared/art3d';
import { contrast, lookInRequest, parseLook, withoutMode, type Look } from '../../../shared/look';
import { deckToPdf, deckToPptx } from '../../../server/files/deckRender';

const slides = [{ layout: 'title', title: 'The Moon', subtitle: 'A short tour' }, { layout: 'bullets', title: 'Facts', bullets: ['One', 'Two', 'Three', 'Four', 'Five'] }, { layout: 'stats', title: 'Numbers', stats: [{ value: '27', label: 'days' }, { value: '6', label: 'landings' }], source: 'NASA' },
  { layout: 'comparison', title: 'Compared', left: { heading: 'Earth', bullets: ['Air'] }, right: { heading: 'Moon', bullets: ['Dust'] } }, { layout: 'timeline', title: 'History', items: [{ label: '1959', text: 'Luna 2' }, { label: '1969', text: 'Apollo 11' }] }, { layout: 'process', title: 'Steps', steps: [{ title: 'Go', text: 'up' }, { title: 'Land', text: 'down' }] },
  { layout: 'chart', title: 'Chart', chart: { type: 'column', labels: ['a', 'b'], series: [{ name: 's', values: [2, 3] }], unit: '' }, takeaway: 'More' }, { layout: 'table', title: 'Table', header: ['a', 'b'], rows: [['1', '2']] }, { layout: 'quote', title: 'q', quote: 'One small step', attribution: 'N. A.' }, { layout: 'section', title: 'Next', subtitle: 'What comes' }, { layout: 'closing', title: 'Thanks', subtitle: 'Bye', bullets: ['Ask'] }];
const deck = (look: Look): Deck => DeckSchema.parse({ title: 'The Moon', theme: 'midnight', look, slides });
/** what lies under the start of a text */
function under(prims: Prim[], i: number, bg: string): string {
  const q = prims[i] as Extract<Prim, { k: 'text' }>; const x = q.align === 'center' ? q.x + q.w / 2 : q.align === 'right' ? q.x + q.w - 0.2 : q.x + 0.15, y = q.valign === 'middle' ? q.y + q.h / 2 : q.y + 0.15;
  for (let k = i - 1; k >= 0; k--) { const b = prims[k]; if ((b.k === 'rect' || b.k === 'ellipse') && b.fill && (b.o ?? 1) > 0.5 && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.fill; }
  return bg;
}
describe('every mode', () => {
  const all = STYLES.filter((s) => s.id !== 'classic').flatMap((s) => STYLE_LOOKS[s.id].map((l) => [s.id, l.name, { ...l.look, style: s.id }] as const));
  it.each(all)('%s in %s: all words can be read and stay on the slide', (_s, _n, look) => {
    const d = deck(look);
    d.slides.forEach((s, i) => { const L = layoutSlide(s, d, i + 1, d.slides.length); L.prims.forEach((q, k) => { if (q.k !== 'text' || (!q.text.trim() && !q.items) || q.text === '“') return; const c = contrast(q.color, under(L.prims, k, L.bg)); expect(c, `slide ${i + 1} “${q.text || q.items?.[0]}” ${q.color} on ${under(L.prims, k, L.bg)}`).toBeGreaterThan(q.size >= 20 || q.bold ? 1.9 : 2.9); expect(q.x).toBeGreaterThanOrEqual(0); expect(q.x + q.w).toBeLessThanOrEqual(SLIDE_W + 0.01); expect(q.y + q.h).toBeLessThanOrEqual(SLIDE_H + 0.01); }); });
  });
  it('any own colour works in any mode', () => { for (const st of ['3d', 'pop', 'gradient', 'neon'] as const) for (const c of ['101010', 'FFFFFF', 'FFD600', '7B3FC4', 'EC5C9A']) { const d = deck({ style: st, cover: c, page: c }); d.slides.forEach((s, i) => { const L = layoutSlide(s, d, i + 1, 11); const k = L.prims.findIndex((q) => q.k === 'text' && q.role === 'title'); if (k >= 0) expect(contrast((L.prims[k] as { color: string }).color, L.bg)).toBeGreaterThan(2.9); }); } });
  it('makes a PDF and a PowerPoint with real gradients', async () => {
    for (const st of STYLES) { const d = deck(styleLook(st.id, 'the moon')); const pdf = await deckToPdf(d); expect(pdf.subarray(0, 5).toString()).toBe('%PDF-'); const z = unzipSync(new Uint8Array(await deckToPptx(d))); const x = strFromU8(z['ppt/slides/slide1.xml']); expect(x).not.toContain('nxg_'); if (st.id === '3d') { expect(x).toContain('<a:gradFill'); expect(Object.keys(z).some((k) => k.startsWith('ppt/media/') && k.endsWith('.png'))).toBe(true); } }
  }, 30_000);
  it('editing by hand keeps the scenery out of the pieces but behind them', () => { const d = deck(styleLook('3d', 'the moon')); const f = slideToFree(d.slides[1], d, 2, 11); expect(f.deco).toBe(true); expect(f.els.length).toBeLessThan(40); const s = { ...d.slides[1], free: f }; expect(layoutSlide(s, d, 2, 11).prims.some((q) => q.k === 'art')).toBe(true); });
  it('“remove the shapes” takes the objects away', () => { const d = deck({ ...styleLook('3d', 'the moon'), shapes: false }); d.slides.forEach((s, i) => expect(layoutSlide(s, d, i + 1, 11).prims.some((q) => q.k === 'art')).toBe(false)); });
});
describe('objects', () => {
  it('every one has its file, and recolouring keeps it a sound PNG of the same size', () => { expect(readdirSync('public/art3d').sort()).toEqual(ART.map((a) => `${a}.png`).sort()); const b = new Uint8Array(readFileSync('public/art3d/moon.png')); const t = tintArt(b, 'FF0000', '00FF00'); expect(t.length).toBe(b.length); expect(t).not.toEqual(b); });
  it('a sun is not blue, unless the user wants it so', () => { const sun = (look: Look) => { const d = DeckSchema.parse({ title: 'Solar energy', theme: 'midnight', look, slides }); return layoutSlide(d.slides[0], d, 1, 11).prims.find((q) => q.k === 'art') as Extract<Prim, { k: 'art' }>; }; const s = sun(styleLook('3d', 'solar energy')); expect(s.name).toBe('sun'); expect(parseInt(s.b.slice(0, 2), 16)).toBeGreaterThan(parseInt(s.b.slice(4), 16)); expect(sun({ style: '3d', cover: '222222', page: '222222', accent: '1D6FD8', accent2: '30C5BB' }).b).toBe('30C5BB'); });
  it('fit the subject', () => { expect(artFor('Volcanoes of the world')).toBe('volcano'); expect(artFor("Exploring Earth's Moon")).toBe('moon'); expect(artFor('Artificial intelligence in schools')).toBe('robot'); const p = artPlan({ title: 'Cricket', slides: [{ title: 'Cricket' }, { title: 'x' }, { title: 'y' }] }); expect(p[0]).toBe('ball'); expect(p[1]).not.toBe(p[2]); });
});
describe('in words', () => {
  it.each([['make it 3d', '3d'], ['3D style please', '3d'], ['give it a neon look', 'neon'], ['make it brighter', 'pop'], ['use a gradient background', 'gradient'], ['pop art style', 'pop'], ['make it more colourful', 'pop'], ["it's too boring", 'pop'], ['use the classic style', 'classic']])('%s', (t, st) => { expect(parseLook(t)?.look.style).toBe(st); });
  it('colours and fonts beside such words stay colours and fonts', () => { expect(parseLook('neon green background')?.look).toMatchObject({ page: expect.any(String) }); expect(parseLook('neon green background')?.look.style).toBeUndefined(); expect(parseLook('bright red')?.look.style).toBeUndefined(); expect(parseLook('a formal font')?.look.style).toBeUndefined(); expect(parseLook('make it 3d and pink')?.look).toMatchObject({ style: '3d', cover: 'EC5C9A' }); });
  it('“more formal” is about the words', () => { expect(parseLook('make it more formal')).toBeNull(); });
  it('the next style', () => { expect(parseLook('try another style')?.nextStyle).toBe(true); expect(parseLook('another colour')?.nextStyle).toBeUndefined(); });
  it('in the request itself', () => { expect(lookInRequest('make a 3d presentation about bees')?.style).toBe('3d'); expect(lookInRequest('make a neon presentation about gaming')?.style).toBe('neon'); expect(lookInRequest('make a presentation about 3d printing')).toBeNull(); });
  it('a new one is bright unless it should be formal', () => { expect(styleForTopic('make a presentation about bees')).toBe('3d'); expect(styleForTopic('a formal presentation for the board')).toBe('classic'); });
  it('modes are for presentations only', () => { expect(withoutMode(parseLook('make it 3d'))).toBeNull(); expect(withoutMode(parseLook('make it 3d and pink'))?.look.style).toBeUndefined(); });
});
