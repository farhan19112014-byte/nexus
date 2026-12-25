/** How things look: colours and fonts from words, readability of any combination, and the files that follow them. */
import { describe, expect, it } from 'vitest';
import { contrast, forSlide, lookForTopic, lookInRequest, LOOK_FONTS, LOOK_PRESETS, nextLook, parseLook } from '../../../shared/look';
import { DeckSchema, themeFor, type Deck } from '../../../shared/deck';
import { layoutSlide } from '../../../shared/deckLayout';
import { deckToPdf, deckToPptx } from '../../../server/files/deckRender';
import { DesignSchema, designToSvg } from '../../../shared/design';
import { routeMessage } from '../../create/chatIntent';

const look = (t: string) => parseLook(t)?.look ?? null;
describe('a look in words', () => {
  it('names one part at a time, or several', () => {
    expect(look('make the background black')).toEqual({ page: '101010', cover: '101010' }); expect(look('make the text white')).toEqual({ text: 'FFFFFF' });
    expect(look('black background with yellow text')).toEqual({ page: '101010', cover: '101010', text: 'FFD600' }); expect(look('make the headings gold and the text white')).toEqual({ head: 'D4AF37', text: 'FFFFFF' });
    expect(look('make the background and the cover white')).toEqual({ page: 'FFFFFF', cover: 'FFFFFF' }); expect(look('change the accent colour to #ff6600')).toEqual({ accent: 'FF6600' }); expect(look('cover slide #f0a')).toEqual({ cover: 'FF00AA' });
  });
  it('one or two colours recolour everything', () => {
    expect(parseLook('make it pink')).toMatchObject({ whole: true, look: { cover: 'EC5C9A', page: 'FFFFFF' } }); expect(parseLook('Black and gold')).toMatchObject({ whole: true, look: { cover: '101010', page: '101010', accent: 'D4AF37' } });
    expect(look('change the presentation to dark red')?.cover).not.toBe(look('change the presentation to light red')?.cover);
    expect(look('use red instead of blue')?.cover).toBe('D32F2F'); expect(look('change it from blue to green')?.cover).toBe('2E8B57'); expect(look('dark mode')).toMatchObject({ page: '15181E' });
  });
  it('fonts and shapes', () => {
    expect(look('use a handwritten font')).toEqual({ headFont: 'Caveat', bodyFont: 'Caveat' }); expect(look('make the heading font Playfair Display')).toEqual({ headFont: 'Playfair Display' });
    expect(look('change the font to times new roman')).toEqual({ headFont: 'Times New Roman', bodyFont: 'Times New Roman' }); expect(look('remove the circles')).toEqual({ shapes: false }); expect(look('add the shapes back')).toEqual({ shapes: true });
  });
  it.each(['why is it only blue', 'i don\'t like the blue', 'try a different colour', 'another colour', 'surprise me with new colours'])('%s asks for other colours', (t) => { expect(parseLook(t)?.shuffle).toBe(true); });
  it.each(['change slide 2 to Green Revolution', 'add a slide about red blood cells', 'make slide 3 about the White House', 'make slide 3 shorter', 'tell me about gold', 'what is a black hole', 'don\'t change the colours', 'thanks', 'make it more formal', 'rewrite the text', 'change the title to Black Holes'])('%s is not about the look', (t) => { expect(parseLook(t)).toBeNull(); });
  it('one slide takes the colour as its background', () => { const c = parseLook('make slide 3 red')!; expect(forSlide(c)).toMatchObject({ page: 'D32F2F', accent: 'FFFFFF' }); });
  it('is found inside a request, and otherwise suits the topic', () => {
    expect(lookInRequest('make a red presentation about bees')).toMatchObject({ cover: 'D32F2F' }); expect(lookInRequest('create a 6-slide presentation about cricket with a black background and yellow text')).toMatchObject({ page: '101010', text: 'FFD600' });
    expect(lookInRequest('make a presentation about bees in pink')).toMatchObject({ cover: 'EC5C9A' }); expect(lookInRequest('make a presentation about the Green Revolution in India')).toBeNull(); expect(lookInRequest('make a presentation about black holes')).toBeNull();
    expect(new Set(['solar energy', 'forests', 'cricket', 'the moon', 'Indian history', 'our school trip'].map((t) => lookForTopic(t).cover)).size).toBeGreaterThanOrEqual(5);
    expect(nextLook('0B1433').look.cover).not.toBe('0B1433');
  });
  it('the chat sends it to the presentation', () => {
    const c = { current: { ref: 'r', kind: 'deck' as const, state: 'ready' as const, request: 'x' }, fresh: true, awaitingTopic: null };
    for (const t of ['but why is it only blue', 'black and gold', 'handwritten font please', 'red']) expect(routeMessage(t, c)?.type, t).toBe('change');
    expect(routeMessage('black and gold', { ...c, fresh: false })).toBeNull();
  });
});

const slides = [{ layout: 'title', title: 'Bees', subtitle: 'Small workers' }, { layout: 'bullets', title: 'Points', bullets: ['One thing', 'Another'] }, { layout: 'comparison', title: 'Two', left: { heading: 'A', bullets: ['x'] }, right: { heading: 'B', bullets: ['y'] } }, { layout: 'stats', title: 'Numbers', stats: [{ value: '10', label: 'a' }, { value: '20', label: 'b' }] },
  { layout: 'process', title: 'Steps', steps: [{ title: 'First', text: 'a' }, { title: 'Then', text: 'b' }] }, { layout: 'timeline', title: 'When', items: [{ label: 'Now', text: 'a' }, { label: 'Later', text: 'b' }] }, { layout: 'table', title: 'Table', header: ['a', 'b'], rows: [['1', '2'], ['3', '4']] },
  { layout: 'chart', title: 'Chart', chart: { labels: ['a', 'b'], series: [{ name: 's', values: [1, 2] }] }, takeaway: 'It grows' }, { layout: 'section', title: 'Part' }, { layout: 'quote', title: '', quote: 'Be brief', attribution: 'x' }, { layout: 'closing', title: 'Thanks', bullets: ['Go'] }];
const deck = (l: object): Deck => DeckSchema.parse({ title: 'T', slides, look: l });
describe('any look stays readable', () => {
  const over = (d: Deck) => {
    const bad: string[] = [];
    d.slides.forEach((s, i) => { const L = layoutSlide(s, d, i + 1, d.slides.length); const under: { x: number; y: number; w: number; h: number; fill: string }[] = [];
      for (const q of L.prims) { if ((q.k === 'rect' || q.k === 'ellipse') && q.fill) under.push({ ...q, fill: q.fill }); if (q.k !== 'text') continue; const cx = q.x + Math.min(q.w, 0.4) / 2, cy = q.y + q.h / 2; const b = under.filter((u) => cx >= u.x && cx <= u.x + u.w && cy >= u.y && cy <= u.y + u.h).at(-1)?.fill ?? L.bg; const k = contrast(q.color, b); if (k < 2) bad.push(`${s.layout}: ${q.color} on ${b} = ${k.toFixed(2)}`); } });
    return bad;
  };
  it('every preset, and every named colour as the whole look', () => {
    for (const x of LOOK_PRESETS) expect(over(deck(x.look)), x.name).toEqual([]);
    for (const c of ['red', 'yellow', 'white', 'black', 'grey', 'pink', 'cream', 'lime', 'navy', 'gold and white', 'white and yellow', 'yellow and white', 'black and navy', 'silver']) expect(over(deck(parseLook(`make it ${c}`)!.look)), c).toEqual([]);
  });
  it('one part changed on its own', () => { for (const page of ['000000', 'FFFFFF', 'FFD600', '7D838C', 'D32F2F', '1D6FD8']) for (const part of ['page', 'cover', 'accent', 'accent2'] as const) expect(over(deck({ [part]: page })), `${part} ${page}`).toEqual([]); });
  it('a chosen text colour is kept unless it would vanish', () => { expect(themeFor('midnight', undefined, { page: '000000', text: 'FFD600' }).text).toBe('FFD600'); expect(themeFor('midnight', undefined, { page: 'FFFFFF', text: 'FFFFFF' }).text).not.toBe('FFFFFF'); });
  it('a slide can differ from the rest', () => { const d = deck({ page: 'FFFFFF' }); d.slides[1].look = { page: 'D32F2F' }; expect(layoutSlide(d.slides[1], d, 2, 9).bg).toBe('D32F2F'); expect(layoutSlide(d.slides[3], d, 4, 9).bg).toBe('FFFFFF'); expect(DeckSchema.safeParse(d).success).toBe(true); });
  it('refuses anything that is not a colour or a known font', () => { expect(DeckSchema.safeParse({ title: 'T', slides, look: { page: 'red;x' } }).success).toBe(false); expect(DeckSchema.safeParse({ title: 'T', slides, look: { headFont: 'url(x)' } }).success).toBe(false); });
});
describe('files', () => {
  it('every font makes a PDF, and the embedded ones are really inside it', async () => {
    const plain = (await deckToPdf(deck({ headFont: 'Arial', bodyFont: 'Arial' }))).length;
    for (const f of LOOK_FONTS) { const b = await deckToPdf(deck({ headFont: f.id, bodyFont: f.id, page: '101010' })); expect(b.subarray(0, 5).toString()).toBe('%PDF-'); if ('file' in f) expect(b.length, f.id).toBeGreaterThan(plain + 4000); }
  }, 60_000);
  it('PowerPoint takes the look too', async () => { expect((await deckToPptx(deck({ page: '101010', headFont: 'Poppins' }))).length).toBeGreaterThan(5000); });
  it('posters take any colours', () => { const svg = designToSvg(DesignSchema.parse({ kind: 'poster', headline: 'Fair', cta: 'Join', look: { cover: 'FFD600', accent: 'D32F2F', shapes: false } })).svg; expect(svg).toContain('#FFD600'); expect(svg).not.toContain('<circle'); });
});
