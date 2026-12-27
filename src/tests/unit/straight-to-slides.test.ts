/** Asking for a presentation gives the presentation: every usual wording is understood, and the outline is only a stop when asked for. */
import { describe, expect, it } from 'vitest';
import { creationKind, routeMessage, wantsOutline } from '../../create/chatIntent';
import type { ChatCreation } from '../../../shared/chatCreation';
const none = { current: null, fresh: true, awaitingTopic: null };
describe('ways of asking', () => {
  it.each(['give me a presentation about the moon', 'i want a presentation on the moon', 'I need a ppt on the moon', 'presentation about the moon', '5 slide ppt on the moon', 'can you give me a ppt about the moon', 'make a presentaion about the moon', 'can you do a presentation on the moon', 'show me a presentation about the moon', 'moon presentation please', 'moon par ek ppt de do', 'Put together a powerpoint on the moon'])('%s → slides', (t) => { expect(routeMessage(t, none)).toMatchObject({ type: 'new', kind: 'deck' }); });
  it.each([['give me a poster for my science fair', 'design'], ['I need a report on bees', 'document'], ['give me a spreadsheet of my expenses', 'sheet']])('%s → %s', (t, k) => { const r = routeMessage(t, none); expect(r).toMatchObject({ type: 'new', kind: k }); expect((r as { text: string }).text).toMatch(/^make a/); });
  it.each(['give me tips for my presentation', 'give me ideas for a presentation', 'I have a presentation tomorrow, I am nervous', 'the presentation about the moon was good', 'show me your presentation skills', 'i want to give a presentation about the moon, how do i start', 'give me a hint', 'do me a favour', 'present the facts about persian cats', 'i want to know about the moon', 'give me the report'])('%s stays in the conversation', (t) => { expect(creationKind(t)).toBeNull(); });
  it('no topic yet: asks for it', () => { for (const t of ['give me a ppt', 'I want a presentation', 'I need a report']) expect(routeMessage(t, none)?.type).toBe('ask-topic'); });
  it('"give me a ppt" after slides were made is their file', () => { const current: ChatCreation = { ref: 'r', kind: 'deck', state: 'ready', request: 'x' }; expect(routeMessage('give me a ppt', { ...none, current })?.type).toBe('change'); expect(routeMessage('give me a ppt about bees', { ...none, current })).toMatchObject({ type: 'new', kind: 'deck' }); });
});
it('the outline first only when asked for', () => {
  for (const t of ['make a presentation about bees, outline first', 'show me the outline for a presentation about bees', 'make an outline for a presentation about bees']) expect(wantsOutline(t), t).toBe(true);
  for (const t of ['make a presentation about bees', 'write a business plan report', 'make a 6 slide presentation about how to plan a trip']) expect(wantsOutline(t), t).toBe(false);
});
