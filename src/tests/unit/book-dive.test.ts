/** [A230] The deep dive of Educational mode: what stands on a page is read from the reply and never spoken or shown as text, the pages follow the voice, and every world can be drawn. */
import { afterEach, describe, expect, it } from 'vitest';
import { chapterOf, fitting, named, pageOf, readShow } from '../../../shared/show';
import { ShowGate, stripShow } from '../../../shared/showLines';
import { modeBlock } from '../../../server/modes/prompts';
import { speakable } from '../../voice/speakable';
import { trip, WORLDS, worldFor } from '../../book/trip';
import { sheetsOf } from '../../book/worlds';
import { CUT, cutAt, cutsOf, DRAW_AT, FULL, GONE, HOPS, lengthOf, POP, RISE, RUB_AT, SAYS, SHORT, TOUCH, WHITE } from '../../book/film/script';

const REPLY = '# Photosynthesis\nWe stand by a leaf.\n## What it is\n@flow Sunlight [sun] > Leaf [plant] > Sugar [food]\nThe **sunlight** falls. The leaf catches it.\n## The recipe\n@sum 6CO2 + 6H2O → C6H12O6 + 6O2\nSix parts go in.\n## Your turn\nWhat happens at night?';
describe('[A230] what stands on a page', () => {
  it('[A230] every kind of show line is read', () => {
    expect(readShow('@flow Sunlight [sun] > Leaf [plant] -> Sugar')).toEqual({ k: 'flow', items: [{ label: 'Sunlight', art: 'sun' }, { label: 'Leaf', art: 'plant' }, expect.objectContaining({ label: 'Sugar' })] });
    expect(readShow('@picture Taj Mahal | four towers')).toEqual({ k: 'picture', query: 'Taj Mahal', caption: 'four towers' }); expect(readShow('@cycle A > B > C')).toMatchObject({ k: 'cycle' });
    expect(readShow('@parts Plant cell: Nucleus, Cell wall')).toMatchObject({ k: 'parts', whole: { label: 'Plant cell' }, items: [{ label: 'Nucleus' }, { label: 'Cell wall' }] });
    expect(readShow('@compare Arteries: thick, from the heart / Veins: thin, to the heart')).toMatchObject({ k: 'compare', sides: [{ points: ['thick', 'from the heart'] }, { title: { label: 'Veins' } }] });
    expect(readShow('@timeline 1857: Revolt > 1947: Independence')).toMatchObject({ k: 'timeline', events: [{ date: '1857' }, { date: '1947', item: { label: 'Independence' } }] });
    expect(readShow('@bars Speed in km/h: Cheetah 110, Light 1,080,000,000')).toEqual({ k: 'bars', unit: 'Speed in km/h', bars: [{ label: 'Cheetah', value: 110 }, { label: 'Light', value: 1_080_000_000 }] }); expect(readShow('@sum a^2 + b^2 = c^2')).toEqual({ k: 'sum', text: 'a^2 + b^2 = c^2' });
  });
  it('[A230] what does not fit is dropped, an unknown object too', () => { for (const t of ['@flow only one', '@compare a b', '@bars Nothing here', '@dance now', 'mail me @flow', '@picture']) expect(readShow(t), t).toBeNull(); const s = readShow('@flow Thing [dragon] > Other'); expect(s).toMatchObject({ items: [{ label: 'Thing', art: null }, { label: 'Other' }] }); });
  it('[A230] a reply becomes pages; one without headings does not', () => {
    const c = chapterOf(REPLY)!; expect(c.title).toBe('Photosynthesis'); expect(c.parts.map((p) => p.head)).toEqual(['What it is', 'The recipe', 'Your turn']); expect(c.parts[0].show?.k).toBe('flow'); expect(c.parts[2].show).toBeNull(); expect(c.parts.every((p) => !p.body.includes('@'))).toBe(true);
    expect(chapterOf('Gravity pulls.')).toBeNull(); expect(chapterOf('## Code\n```\n## not a page\n```')!.parts).toHaveLength(1);
  });
});
describe('[A231] what a real model gets wrong', () => {
  it('[A231] an object named after a picture is not part of what is looked for', () => { expect(readShow('@ picture Sunlight [sun] | bright rays')).toEqual({ k: 'picture', query: 'Sunlight', caption: 'bright rays', art: 'sun' }); });
  it('[A231] pieces the text never names make way for things from the text', () => {
    const c = chapterOf('# P\nHi [1].\n## The output\n@ parts Plant cell [plant]: Nucleus, Cell wall, Chloroplast\nIt makes glucose, a sugar that feeds the plant. Oxygen goes into the air [1].\n## Steps\n@flow Sunlight > Leaf > Sugar\nSunlight falls on the leaf.\n## Bare\n@parts Car: Wheel, Door\nNothing here fits.')!;
    expect(c.intro).toBe('Hi.'); expect(c.parts[0].body).not.toMatch(/\[1\]/); expect(fitting(c.parts[0])).toEqual({ k: 'things', items: [{ label: 'Glucose', art: 'food' }, { label: 'Plant', art: 'plant' }, { label: 'Oxygen', art: 'flask' }] }); expect(fitting(c.parts[1])?.k).toBe('flow'); expect(fitting(c.parts[2])).toBeNull();
    expect(fitting({ head: 'x', show: null, body: 'The sun warms the water.' })).toMatchObject({ k: 'things', items: [{ art: 'sun' }, { art: 'drop' }] });
  });
});
describe('[A232] the page about the heart', () => {
  const HEART = '# The Human Heart\nHere we are.\n## Chambers\n@parts Whole: Right Atrium, Right Ventricle, Left Atrium, Left Ventricle\nThe top two are the atria, which collect blood coming into the heart [heart]. The bottom two are the ventricles [target].';
  it('[A232] "Whole" becomes the name of the thing, and Latin plurals still name their piece', () => { const p = chapterOf(HEART)!.parts[0]; expect(p.body).not.toMatch(/\[/); const s = fitting(p); expect(s).toMatchObject({ k: 'parts', whole: { label: 'The Human Heart', art: 'heart' } }); const l = (s as { items: { label: string }[] }).items.map((i) => i.label); expect(named('The top two are the atria.', l)).toEqual([0, 2]); expect(named('The bottom two are the ventricles.', l)).toEqual([1, 3]); });
  it('[A232] names of objects in a sentence are not said or shown, but only where there are pages', () => { expect(stripShow(HEART)).not.toMatch(/\[(?:heart|target)\]/); const g = new ShowGate(); g.next(HEART); expect(g.clean('into the heart [heart].')).toBe('into the heart.'); expect(new ShowGate().clean('see [heart]')).toBe('see [heart]'); expect(stripShow('mail a@b.in about [heart]')).toBe('mail a@b.in about [heart]'); });
});
describe('[A230] show lines are not words', () => {
  it('[A230] never said, however the text is cut on its way', () => {
    const want = stripShow(REPLY); expect(want).not.toMatch(/@/);
    for (const n of [1, 2, 3, 7, 13, 40, 500]) { const g = new ShowGate(); let out = ''; for (let i = 0; i < REPLY.length; i += n) out += g.next(REPLY.slice(i, i + n)); out += g.end(); expect(out, `pieces of ${n}`).toBe(want); }
    const g = new ShowGate(); expect(g.next('## A\n@flow x > ') + g.end()).toBe('## A\n');
  });
  it('[A230] ordinary text with an @ stays', () => { const t = 'Write to a@b.in\n@farhan said hello\nend'; expect(stripShow(t)).toBe(t); const g = new ShowGate(); expect(g.next(t) + g.end()).toBe(t); });
});
describe('[A230] the voice turns the pages', () => {
  const pages = chapterOf(REPLY)!.parts.map((p) => speakable(`${p.head}\n${p.body}`));
  it('[A230] forward to the page of the sentence, never back', () => { expect(pageOf('What it is. The sunlight falls.', pages, 0)).toBe(0); expect(pageOf('The recipe. Six parts go in.', pages, 0)).toBe(1); expect(pageOf('What happens at night?', pages, 1)).toBe(2); expect(pageOf('The leaf catches it.', pages, 2)).toBe(2); expect(pageOf('Something else entirely.', pages, 1)).toBe(1); });
  it('[A230] the piece he names is found, also in the plural and in Hindi', () => { const l = ['Sunlight', 'Leaf', 'Cell wall', 'प्रकाश']; expect(named('The sunlight falls.', l)).toEqual([0]); expect(named('Around it is the cell wall.', l)).toEqual([2]); expect(named('यहाँ प्रकाश आता है', l)).toEqual([3]); expect(named('Nothing of it.', l)).toEqual([]); expect(named('Two arteries', ['Artery', 'Arteries'])).toContain(1); });
});
describe('[A230] into the book and out again', () => {
  afterEach(() => { trip.leave(); });
  it('[A230] each subject has its world', () => { for (const [t, w] of [['photosynthesis', 'life'], ['the human heart', 'body'], ['black holes', 'space'], ['quadratic equations', 'numbers'], ['the Quit India freedom struggle', 'past'], ['friction', 'matter'], ['nouns and verbs', 'words'], ['volcanoes', 'earth'], ['kindness', 'words']] as const) expect(worldFor(t), t).toBe(w); });
  it('[A230] the whole film from the classroom, the short one from topic to topic, none under reduced motion', () => { trip.enter('volcanoes'); expect(trip.get()).toMatchObject({ at: 'book', phase: 'film', film: 'full', world: 'earth' }); trip.skip(); expect(trip.get().phase).toBe('here'); trip.enter('fractions'); expect(trip.get()).toMatchObject({ film: 'short', world: 'numbers' }); trip.leave(); expect(trip.get().at).toBe('class'); trip.enter('friction', true); expect(trip.get()).toMatchObject({ at: 'book', phase: 'here' }); });
  it('[A230] the film is short, without gaps, and its moments lie inside their cuts', () => { expect(lengthOf('full')).toBeLessThan(40); expect(lengthOf('short')).toBeLessThan(6.5); for (const f of ['full', 'short'] as const) { let t = 0; for (const c of cutsOf(f)) { expect(cutAt(f, t + 0.01)?.id).toBe(c); t += CUT[c]; } expect(cutAt(f, t + 0.01)).toBeNull(); } expect(SHORT.every((c) => FULL.includes(c))).toBe(true); expect(Math.max(...RISE)).toBeLessThan(CUT.world - 1); expect(POP).toBeLessThan(0.8);expect(WHITE).toBeLessThan(CUT.blank); expect(Math.max(...HOPS)).toBeLessThan(CUT.hop); expect(GONE).toBeLessThan(CUT.smudge); expect(TOUCH).toBeLessThan(CUT.redraw); expect(SAYS.redraw?.[3]).toBe('rub'); });
  it('[A246] two comic pages: three panels and a burst each, in order, and every letter is in the font file', async () => {
    const { DRAW, RUB } = await import('../../book/film/pages'); for (const [p, at] of [[RUB, RUB_AT], [DRAW, DRAW_AT]] as const) { expect(p.panels).toHaveLength(3); expect(p.at).toBe(at); expect([...at].sort((a, b) => a - b)).toEqual(at); expect(at[3]).toBeLessThan(CUT[p.id as 'rub'] - 1); }
    const letters = new Set([" !.?,-'’ABCDEFGHIJKLMNOPQRSTUVWXYZ두근크아앙쾅번뜩휘익툭쓱싹짠"].join('')); for (const p of [RUB, DRAW]) for (const w of [...p.panels.flatMap((x) => [...x.sfx, x.say?.[0] ?? '']), ...p.burst.flatMap((b) => b.sfx)]) for (const ch of w) expect(letters.has(ch), ch).toBe(true);
  });
  it('[A230] every world is four sheets of sound SVG', () => { for (const w of WORLDS) { const s = sheetsOf(w); expect(s, w).toHaveLength(4); for (const u of s) { const x = decodeURIComponent(u.split(',').slice(1).join(',')); expect(x).toMatch(/^<svg .*<\/svg>$/s); expect(x).not.toMatch(/NaN|undefined|<script/); } } });
  it('[A230] only the modes that explain in pages are told how to write one', () => { expect(modeBlock('education', undefined)).toContain('SHOW lines'); for (const m of ['default', 'scientist'] as const) expect(modeBlock(m, undefined)).not.toContain('SHOW line'); });
});
describe('[A242] what a real model gets wrong, in medicine', () => {
  it('[A242] a chart whose figures the text does not state is not shown', () => { const p = (body: string) => ({ head: 'Signs', show: readShow('@bars Signs: Wheezing 85, Coughing 75'), body }); expect(fitting(p('People notice wheezing and coughing.'))?.k).not.toBe('bars'); expect(fitting(p('Wheezing in 85 of 100 people, coughing in 75.'))?.k).toBe('bars'); });
  it('[A242] made-up objects in square brackets are left out, links stay', () => { expect(stripShow('@flow A > B\nIt opens for breathing [wind]. Tests [stethoscope] help. See [this](https://a.b).')).toBe('It opens for breathing. Tests help. See [this](https://a.b).'); });
  it('[A242] Medical mode asks for no charts', () => { expect(modeBlock('medical', undefined)).not.toContain('@bars'); expect(modeBlock('medical', undefined)).toMatch(/never invent percentages/); });
});
