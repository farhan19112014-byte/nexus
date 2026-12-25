/** Found by using the live site (25 December 2026). */
import { describe, expect, it } from 'vitest';
import { creationKind, lacksTopic, routeMessage, type RouteContext } from '../../create/chatIntent';
import { answerToDraft, splitLook } from '../../create/chatCreate';
import { sheetChange } from '../../create/sheetController';
import { parseSheetCommand, SheetSchema } from '../../../shared/sheetBook';
import { parseDesignCommand } from '../../../shared/design';
import { nothingToPicture, topicFromText } from '../../../shared/visual';
import { clashes, FreeSchema, freeToSvg, makeRoom } from '../../../shared/free';
import { themeFor } from '../../../shared/deck';
import { StreamParser } from '../../../shared/streamParser';
import type { ChatCreation, ChatCreationKind } from '../../../shared/chatCreation';

const at = (kind: ChatCreationKind, state: ChatCreation['state'], fresh = true): RouteContext => ({ current: { ref: 'r', kind, state, request: 'x' }, fresh, awaitingTopic: null });
const none: RouteContext = { current: null, fresh: false, awaitingTopic: null };

describe('Hindi and Hinglish', () => {
  it.each([['mujhe cricket par ek presentation banao', 'deck'], ['diwali pe poster bana do', 'design'], ['kya tum solar energy par ppt bana sakte ho', 'deck'], ['pradushan par report likho', 'document'], ['kharche ka excel sheet bana do', 'sheet'], ['क्रिकेट पर एक प्रेजेंटेशन बनाओ', 'deck'], ['mujhe paani bachao par poster chahiye', 'design']])('%s', (t, k) => { expect(routeMessage(t, none)).toEqual({ type: 'new', kind: k, text: t }); });
  it.each(['presentation kaise banate hain', 'kaise ho', 'cricket kya hai', 'khana banao', 'I like banana'])('%s is conversation', (t) => { expect(routeMessage(t, none)).toBeNull(); });
  it('asks for the topic', () => { expect(lacksTopic('mujhe ek presentation banao')).toBe(true); expect(creationKind('ek ppt bana do')).toBe('deck'); });
  it('answers and changes', () => {
    expect(routeMessage('rehne do', at('deck', 'outline'))).toEqual({ type: 'cancel' }); expect(routeMessage('हाँ', at('deck', 'outline'))).toEqual({ type: 'approve' });
    expect(routeMessage('iska rang neela kar do', at('deck', 'ready'))).toMatchObject({ type: 'change', text: expect.stringMatching(/blue/) });
    expect(routeMessage('slide 2 chhota karo', at('deck', 'ready'))).toMatchObject({ type: 'change' });
    expect(routeMessage('isko pdf bana do', { ...none })).toEqual({ type: 'answer-pdf' });
  });
});
it('"no, forget it" drops the outline', () => { for (const t of ['no, forget it', 'never mind', 'ok forget about it', 'actually, cancel that']) expect(routeMessage(t, at('deck', 'outline'))).toEqual({ type: 'cancel' }); expect(routeMessage('forget it, what is rain?', at('deck', 'outline'))).toBeNull(); });
it('a look alone is not a topic', () => { expect(routeMessage('make the slides blue', none)?.type).toBe('ask-topic'); expect(routeMessage('make a red poster', none)?.type).toBe('ask-topic'); expect(routeMessage('make a red poster about bees', none)?.type).toBe('new'); });
it('two wishes in one message', () => {
  expect(splitLook('make the background dark green and the title bigger')).toEqual({ look: 'make the background dark green', rest: 'make the title bigger' });
  expect(splitLook('make it black and gold')).toBeNull(); expect(splitLook('add a slide about red and white blood cells')).toBeNull(); expect(splitLook('make the title shorter')).toBeNull();
  expect(parseDesignCommand('change the headline to Green Revolution', { kind: 'poster' })).toMatchObject({ kind: 'rewrite' });
});
it('a saved answer has a tidy title', () => { expect(answerToDraft('Plants…', 'explain photosynthesis simply').title).toMatch(/^photosynthesis$/i); expect(answerToDraft('x', 'what is gravity in simple words?').title).toMatch(/gravity$/i); });
describe('spreadsheets', () => {
  const s = SheetSchema.parse({ name: 'A', columns: [{ name: 'Month' }, { name: 'Rent', type: 'currency' }], rows: [['Jan', null], ['Feb', null]] });
  it('says what changed, or that nothing did', () => {
    expect(sheetChange(s, { ...s, note: 'new note' })).toBeNull(); expect(sheetChange(s, { ...s, rows: [['Jan', 15000], ['Feb', 15000]] })).toBe('Filled in or changed 2 cells.');
    expect(sheetChange(s, { ...s, rows: [...s.rows, ['Mar', 1]] })).toBe('Added 1 row.'); expect(sheetChange(s, { ...s, columns: [s.columns[0], { ...s.columns[1], name: 'Food' }] })).toBe('Renamed “Rent” to “Food”.');
  });
  it('named rows are not just empty rows', () => { expect(parseSheetCommand('add 2 rows for electricity and water').kind).not.toBe('addRows'); expect(parseSheetCommand('add 5 rows')).toEqual({ kind: 'addRows', n: 5 }); });
});
it('no picture search for sums, corrections and goodbyes', () => { for (const t of ['no, forget it', 'make it bigger', 'rehne do', 'what is 17*23', '2+2?']) { expect(nothingToPicture(t)).toBe(true); expect(topicFromText(t)).toBeNull(); } for (const t of ['Apollo 11', 'who is Einstein', 'the Eiffel Tower', 'what is 5G', 'stop motion animation']) expect(nothingToPicture(t)).toBe(false); });
describe('replies never show the format around them', () => {
  const run = (text: string, n: number) => { const p = new StreamParser(); let vis = ''; for (let i = 0; i < text.length; i += n) vis += p.feed(text.slice(i, i + n)).delta; return { vis: vis.trim(), text: p.end().text }; };
  it.each([1, 3, 7, 500])('in pieces of %i', (n) => {
    expect(run('HEAD {"expression":"happy"}\nBilkul!\n\n<<슐타>>', n)).toEqual({ vis: 'Bilkul!', text: 'Bilkul!' });
    expect(run('HEAD {"expression":"happy"}\nHi.\n<<<MATA>>>\n{"actions":[]}', n)).toEqual({ vis: 'Hi.', text: 'Hi.' });
    expect(run('HEAD {"expression":"happy"}}}\nHello', n).text).toBe('Hello'); expect(run('HEAD {"a":1}\n}}\nHello', n).text).toBe('Hello');
    expect(run('HEAD {"a":1}\nOne\n<<note>>\nTwo', n).text).toBe('One\nTwo');
    expect(run('Use:\n```\ncat <<EOF\nx\nEOF\n```\ncout << a >> b;', n).text).toBe('Use:\n```\ncat <<EOF\nx\nEOF\n```\ncout << a >> b;');
  });
});
describe('a bigger title is drawn bigger', () => {
  const th = themeFor('midnight'); const t = (y: number, h: number, text: string, size: number) => ({ t: 'text' as const, x: 7, y, w: 86, h, text, size, bold: true });
  const poster = (size: number) => FreeSchema.parse({ bg: 'cover', els: [t(16, 20, 'Explore the Wonders of Science', size), t(38, 6, 'Join us for a day of innovation', 3.8), t(46, 14, 'Witness amazing student projects', 2.8), { t: 'rect', x: 7, y: 86, w: 34, h: 6, fill: 'accent' }, { ...t(86, 6, 'Join us', 3), w: 34 }] });
  const drawn = (f: ReturnType<typeof poster>) => Number(/font-size="([\d.]+)"/.exec(freeToSvg(f, th, 1000, 1414))![1]);
  it('gets the height it needs and moves what is below', () => {
    expect(drawn(poster(12))).toBeLessThan(100); const f = makeRoom(poster(12), th, 1000 / 1414); expect(drawn(f)).toBeCloseTo(120, 0); expect(clashes(f)).toBeNull();
    const y = f.els.map((e) => e.y); expect(y[1]).toBeGreaterThan(38); expect([y[3], y[4]]).toEqual([86, 86]);
  });
  it('never runs off the canvas or over the rest', () => { for (const s of [14.5, 20, 40]) { const f = makeRoom(poster(s), th, 1000 / 1414); expect(clashes(f)).toBeNull(); for (const e of f.els) expect(e.y + e.h).toBeLessThanOrEqual(99.5); } });
  it('a design that fits is left alone', () => { const f = poster(6); expect(makeRoom(f, th, 1000 / 1414)).toEqual(f); });
});
