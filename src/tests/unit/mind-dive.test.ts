/** [A247] The deep dive of Default mode: every question has its place in his mind, only a real "deep dive" goes there, the film has no gaps, and Default mode is otherwise unchanged. */
import { existsSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { modeBlock } from '../../../server/modes/prompts';
import { buildSystemPrompt } from '../../../server/prompts/system';
import { ChatRequestSchema } from '../../../shared/schema';
import { isMindDive, subjectOf } from '../../../shared/scientist';
import { MIND_LIGHT } from '../../mind/light';
import { mindPlaceFor, MIND_NAME, PLACES, thought } from '../../mind/thought';
import { AGAIN, ALARM_AT, CUT, cutAt, cutsOf, DARK, DOTS, LANDS, lengthOf, ON, QUIET_AT, SAYS, SHORT } from '../../mind/film/script';

describe('[A247] into his mind', () => {
  afterEach(() => { thought.leave(); });
  it('[A247] each topic has its place', () => { for (const [t, p] of [['black holes', 'wonder'], ['photosynthesis', 'garden'], ['how compound interest makes money grow', 'count'], ['the Maurya empire', 'story'], ['how music works', 'art'], ['cricket', 'play'], ['why we procrastinate', 'heart'], ['how a lock works', 'idea']] as const) expect(mindPlaceFor(t), t).toBe(p); });
  it('[A247] every place has a name, a light and a picture that is quick to load', () => { for (const p of PLACES) { expect(MIND_NAME[p]).toBeTruthy(); expect(MIND_LIGHT[p]).toMatch(/^#[0-9a-f]{6}$/); expect(existsSync(`public/mind/${p}.jpg`), p).toBe(true); expect(statSync(`public/mind/${p}.jpg`).size, p).toBeLessThan(300_000); } for (const f of ['desk', 'desk-m']) expect(existsSync(`public/mind/${f}.webp`), f).toBe(true); });
  it('[A247] only a deep dive that is meant as one goes there', () => {
    for (const t of ['deep dive in black holes', 'Deep dive into how memory works', 'can we dive deeper into this', 'black holes ki gehrai mein batao', 'dive into your mind']) expect(isMindDive(t), t).toBe(true);
    for (const t of ['go deeper', 'give me an in-depth plan', 'make a presentation with a deep dive into solar power', 'create a pdf report, a deep dive on tea', 'how deep dive a scuba diver can go', 'should I dive into the pool', 'hello']) expect(isMindDive(t), t).toBe(false);
    expect(subjectOf('deep dive in black holes')).toMatch(/black holes/i);
  });
  it('[A247] the whole film from out here, the flight from place to place, none under reduced motion or to the same place', () => {
    thought.enter('black holes'); expect(thought.get()).toMatchObject({ at: 'mind', phase: 'film', film: 'full', place: 'wonder' }); thought.skip(); expect(thought.get().phase).toBe('here'); thought.enter('galaxies'); expect(thought.get()).toMatchObject({ phase: 'here', topic: 'galaxies' });
    thought.enter('cricket'); expect(thought.get()).toMatchObject({ phase: 'film', film: 'short', place: 'play' }); thought.leave(); expect(thought.get()).toMatchObject({ at: 'out', phase: 'here' }); thought.enter('music', true); expect(thought.get()).toMatchObject({ at: 'mind', phase: 'here', place: 'art' });
  });
  it('[A247] the film has no gaps, its moments lie inside their cuts, and from place to place it is short', () => { expect(lengthOf('full')).toBeLessThan(40); expect(lengthOf('short')).toBeLessThan(6.5); for (const f of ['full', 'short'] as const) { let t = 0; for (const c of cutsOf(f)) { expect(cutAt(f, t + 0.001)?.id).toBe(c); t += CUT[c]; } expect(cutAt(f, t)).toBeNull(); } expect(SHORT.every((c) => CUT[c])).toBe(true); expect(ON).toBeLessThan(CUT.idea); expect(Math.max(...DOTS)).toBeLessThan(CUT.ping); expect(Math.max(...LANDS)).toBeLessThan(CUT.swarm); expect(DARK).toBeLessThan(CUT.out); expect(AGAIN).toBeLessThan(CUT.relight); expect(SAYS.relight?.[3]).toBe('ping'); });
  it('[A247] two comic pages: three panels and a burst each, in order, and every letter is in the font file', async () => {
    const { ALARM, QUIET } = await import('../../mind/film/pages'); for (const [p, at] of [[ALARM, ALARM_AT], [QUIET, QUIET_AT]] as const) { expect(p.panels).toHaveLength(3); expect(p.at).toBe(at); expect([...at].sort((a, b) => a - b)).toEqual(at); expect(at[3]).toBeLessThan(CUT[p.id as 'quiet'] - 1); }
    const letters = new Set([" !.?,-'’+0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ두근쾅번뜩띠링리깜딸깍쿨"].join('')); for (const p of [ALARM, QUIET]) for (const w of [...p.panels.flatMap((x) => [...x.sfx, x.say?.[0] ?? '']), ...p.burst.flatMap((b) => b.sfx)]) for (const ch of w) expect(letters.has(ch), ch).toBe(true);
  });
  it('[A247] Default mode gets its page rules only for a deep dive, and stays free of any mode', () => {
    expect(modeBlock('default', undefined)).toBe(''); expect(modeBlock('default', undefined, 'what is a black hole')).toBe(''); const p = modeBlock('default', undefined, 'deep dive in black holes'); expect(p).toContain('SHOW lines'); expect(p).toContain('INSIDE YOUR OWN MIND'); expect(p).toContain('## Think about it'); expect(p).not.toMatch(/ACTIVE MODE/); expect(modeBlock('legal', undefined, 'deep dive in bail')).not.toContain('INSIDE YOUR OWN MIND');
    const ask = (content: string) => buildSystemPrompt(ChatRequestSchema.parse({ messages: [{ role: 'user', content }] }), { streaming: true, sources: [] }); expect(ask('hi')).not.toContain('INSIDE YOUR OWN MIND'); const q = ask('deep dive in tea'); expect(q).toContain('INSIDE YOUR OWN MIND'); expect(q.indexOf('INSIDE YOUR OWN MIND')).toBeLessThan(q.indexOf('SAFETY (these rules'));
  });
});
