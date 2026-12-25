/** Creating things in the conversation: which messages belong to a creation, outline edits, and how the chat keeps them. */
import { describe, expect, it } from 'vitest';
import { creationKind, lacksTopic, routeMessage, usesConversation, type RouteContext } from '../../create/chatIntent';
import type { ChatCreation, ChatCreationKind } from '../../../shared/chatCreation';
import { editList, formatIn, hasFigures, outlineForChat, replanPrompt, slideCount } from '../../create/chatCreate';
import { buildContext, type UIMessage } from '../../ai/context';
import { toStored } from '../../core/chats';

const mk = (kind: ChatCreationKind, state: ChatCreation['state']): ChatCreation => ({ ref: 'r', kind, state, request: 'x' });
const ctx = (current: ChatCreation | null, fresh = true): RouteContext => ({ current, fresh, awaitingTopic: null });
const type = (t: string, c: RouteContext) => routeMessage(t, c)?.type ?? null;

describe('which messages start something', () => {
  it.each([['Make a 10-slide presentation about AI', 'deck'], ['create a ppt on water cycle', 'deck'], ['Nexus, write a report on air pollution', 'document'], ['make an excel tracker for my expenses', 'sheet'], ['design a poster for our science fair', 'design'], ['write a youtube script about black holes', 'media']])('%s → %s', (t, k) => {
    expect(routeMessage(t, ctx(null))).toMatchObject({ type: 'new', kind: k });
  });
  it.each(['What makes a good presentation?', 'How do I make a presentation?', 'Remind me to make a presentation tomorrow', 'should I write a report or a letter', 'hello', 'yes', 'make it shorter', 'download it'])('%s stays in the conversation', (t) => { expect(routeMessage(t, ctx(null))).toBeNull(); });
  it('asks for a topic when there is none, and takes the next message as the topic', () => {
    expect(lacksTopic('make a 5 slide presentation')).toBe(true); expect(lacksTopic('make a presentation about bees')).toBe(false);
    expect(type('Make a presentation', ctx(null))).toBe('ask-topic');
    const a = { ...ctx(null), awaitingTopic: { kind: 'deck' as const, text: 'make a presentation' } };
    expect(routeMessage('about the moon', a)).toEqual({ type: 'new', kind: 'deck', text: 'make a presentation about the moon' });
    expect(creationKind('make a presentation about the moon')).toBe('deck');
    expect(type('never mind, what time is it?', a)).toBeNull(); expect(type('cancel', a)).toBe('cancel');
  });
  it('knows when the conversation is the source', () => {
    expect(usesConversation('make a presentation about this')).toBe(true); expect(usesConversation('write a report on what we discussed')).toBe(true);
    expect(usesConversation('make a presentation about this new law in Bihar')).toBe(false);
  });
});

describe('answers to an outline', () => {
  const o = ctx(mk('deck', 'outline'));
  it.each(['yes', 'Yes, create it', 'ok looks good', 'Go ahead!', 'perfect 👍', 'haan', 'create the slides', 'generate the presentation'])('%s approves', (t) => { expect(type(t, o)).toBe('approve'); });
  it.each(['yes but make slide 3 about cost', 'remove slide 4', 'add a slide about safety', 'make it 8 slides', 'shorter please', 'can you change slide 2 to History?'])('%s changes it', (t) => { expect(type(t, o)).toBe('change'); });
  it('an early yes, while it is still being planned', () => { expect(type('yes', ctx(mk('deck', 'working')))).toBe('approve'); expect(type('what is rain?', ctx(mk('deck', 'working')))).toBeNull(); });
  it('no and cancel', () => { expect(type('no', o)).toBe('decline'); expect(type('cancel', o)).toBe('cancel'); });
  it('a yes to something said later is not an approval', () => { expect(type('yes', ctx(mk('deck', 'outline'), false))).toBeNull(); expect(type('create the slides', ctx(mk('deck', 'outline'), false))).toBe('approve'); });
  it.each(['what is photosynthesis?', 'tell me a joke', 'wave', 'set a timer for 5 minutes', 'who are you'])('%s is still conversation', (t) => { expect(type(t, o)).toBeNull(); });
});

describe('changes to a finished creation', () => {
  const d = ctx(mk('deck', 'ready')), later = ctx(mk('deck', 'ready'), false);
  it.each(['make slide 3 shorter', 'change the theme to green', 'make the presentation blue', 'make it more formal', 'download it', 'give me the pdf', 'add a slide about costs'])('%s', (t) => { expect(type(t, d)).toBe('change'); });
  it('after other talk, only messages that name it', () => { expect(type('make slide 3 shorter', later)).toBe('change'); expect(type('make it more formal', later)).toBeNull(); });
  it.each(['make me laugh', 'change your outfit', 'what is on slide 3?', 'thanks', 'yes', 'add this to memory', 'set an alarm for 6'])('%s is conversation', (t) => { expect(type(t, d)).toBeNull(); });
  it('a new one is new, another kind too', () => {
    expect(type('make another presentation about cricket', d)).toBe('new'); expect(type('create a presentation on cricket', d)).toBe('new');
    expect(routeMessage('make a poster for the event', d)).toMatchObject({ type: 'new', kind: 'design' });
  });
});

describe('outline edits without the AI', () => {
  const items = ['Intro', 'History', 'Uses', 'End'].map((title) => ({ title })); const make = (title: string) => ({ title });
  const run = (t: string) => { const r = editList(items, t, 'slide', make, { min: 2, max: 30 }); return r && 'items' in r ? r.items.map((x) => x.title) : r; };
  it('removes, moves, renames and adds', () => {
    expect(run('remove slide 2')).toEqual(['Intro', 'Uses', 'End']); expect(run('delete slides 2 and 3')).toEqual(['Intro', 'End']);
    expect(run('move slide 2 to 3')).toEqual(['Intro', 'Uses', 'History', 'End']);
    expect(run('change slide 3 to Real-life uses')).toEqual(['Intro', 'History', 'Real-life uses', 'End']); expect(run('make slide 3 about costs')).toEqual(['Intro', 'History', 'Costs', 'End']);
    expect(run('add a slide about safety')).toEqual(['Intro', 'History', 'Uses', 'Safety', 'End']); expect(run('add a slide about safety after slide 1')).toEqual(['Intro', 'Safety', 'History', 'Uses', 'End']);
  });
  it('refuses what cannot be done, and leaves the rest to planning again', () => { expect(run('remove slide 9')).toHaveProperty('error'); expect(run('remove slides 1, 2 and 3')).toHaveProperty('error'); expect(run('make it funnier')).toBeNull(); expect(run('make slide 2 shorter')).toBeNull(); });
  it('plans again within the request limit', () => { const p = replanPrompt('x'.repeat(2000), Array.from({ length: 30 }, () => 'y'.repeat(140)), 'z'.repeat(900)); expect(p.length).toBeLessThanOrEqual(2000); expect(p).toMatch(/30\. y/); });
  it('never plans a chart or picture that would block the PDF', () => {
    const o = { title: 'T', subtitle: '', slides: [{ title: 'a', layout: 'chart' as const, intent: '' }, { title: 'b', layout: 'image' as const, intent: '' }, { title: 'c', layout: 'quote' as const, intent: '' }] };
    expect(outlineForChat(o, false).slides.map((s) => s.layout)).toEqual(['bullets', 'bullets', 'quote']); expect(outlineForChat(o, true).slides[0].layout).toBe('chart');
    expect(hasFigures('a 10-slide presentation about AI in 2026')).toBe(false); expect(hasFigures('sales: Jan 40, Feb 55')).toBe(true);
  });
  it('slide counts stay within 3–30', () => { expect(slideCount('a 50-slide deck')).toEqual({ n: 30, asked: 50 }); expect(slideCount('2 slides')).toEqual({ n: 3, asked: 2 }); expect(slideCount('a deck').n).toBeNull(); });
});

it('a presentation is a PDF unless PowerPoint is named', () => {
  expect(formatIn('download it', 'deck')).toBe('pdf'); expect(formatIn('download the presentation', 'deck')).toBe('pdf'); expect(formatIn('download as powerpoint', 'deck')).toBe('pptx');
  expect(formatIn('give me the word file', 'document')).toBe('docx'); expect(formatIn('make slide 3 shorter', 'deck')).toBeNull();
});
it('the chat keeps a creation and tells the AI what is in it, once', () => {
  const c = { ...mk('deck', 'ready'), id: 'abc', summary: 'Slide 1: Bees' };
  const m = (id: string, role: 'user' | 'assistant', creation?: ChatCreation): UIMessage => ({ id, role, text: id, at: 1, status: 'complete', creation });
  const msgs = [m('u1', 'user'), m('a1', 'assistant', c), m('u2', 'user'), m('a2', 'assistant', c), m('u3', 'user')];
  expect(toStored(msgs)[1].creation).toEqual(c);
  expect(buildContext(msgs, 20).map((x) => x.content).join('\n').match(/Slide 1: Bees/g)).toHaveLength(1);
});
