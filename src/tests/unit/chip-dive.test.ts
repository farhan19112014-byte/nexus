/** [A243] The deep dive of IT mode: every question has its place in the computer, the film has no gaps, and code stays code on the pages. */
import { existsSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { modeBlock } from '../../../server/modes/prompts';
import { chapterOf } from '../../../shared/show';
import { checkCitations } from '../../../shared/citations';
import { CHIP_NAME, chipPlaceFor, PLACES, signal } from '../../chip/signal';
import { CHIP_LIGHT } from '../../chip/light';
import { CATCH, CUT, cutAt, cutsOf, JUMP, LAND, lengthOf, OFF, OPEN, PATCH_AT, SAYS, SCREECH_AT, SHORT, SMALL, SWEEP } from '../../chip/film/script';

describe('[A243] inside the computer', () => {
  afterEach(() => { signal.leave(); });
  it('[A243] each topic has its place', () => {
    for (const [t, p] of [['recursion in Python', 'code'], ['git branches', 'code'], ['how the internet works', 'net'], ['REST APIs', 'net'], ['Docker', 'net'], ['SQL joins', 'data'], ['CSS flexbox', 'screen'], ['React components', 'screen'], ['password hashing', 'vault'], ['SQL injection', 'vault'], ['neural networks', 'mind'], ['machine learning', 'mind'], ['linked lists', 'memory'], ['pointers', 'memory'], ['how a CPU works', 'cpu'], ['binary search', 'cpu'], ['something else', 'code']] as const) expect(chipPlaceFor(t), t).toBe(p);
  });
  it('[A243] every place has a name, a light and a picture that is quick to load', () => { for (const p of PLACES) { expect(CHIP_NAME[p]).toBeTruthy(); expect(CHIP_LIGHT[p]).toMatch(/^#[0-9a-f]{6}$/); expect(existsSync(`public/chip/${p}.jpg`), p).toBe(true); expect(statSync(`public/chip/${p}.jpg`).size, p).toBeLessThan(300_000); } for (const f of ['desk', 'desk-m']) expect(existsSync(`public/chip/${f}.webp`), f).toBe(true); });
  it('[A243] the whole film from the den, the ride from place to place, none under reduced motion or to the same place', () => {
    signal.enter('SQL joins'); expect(signal.get()).toMatchObject({ at: 'chip', phase: 'film', film: 'full', place: 'data' }); signal.skip(); expect(signal.get().phase).toBe('here'); signal.enter('database indexes'); expect(signal.get()).toMatchObject({ phase: 'here', topic: 'database indexes' });
    signal.enter('CSS'); expect(signal.get()).toMatchObject({ phase: 'film', film: 'short', place: 'screen' }); signal.leave(); expect(signal.get()).toMatchObject({ at: 'den', phase: 'here' }); signal.enter('encryption', true); expect(signal.get()).toMatchObject({ at: 'chip', phase: 'here', place: 'vault' });
  });
  it('[A243] the film has no gaps, its moments lie inside their cuts, and from place to place it is short', () => { expect(lengthOf('full')).toBeLessThan(40); expect(lengthOf('short')).toBeLessThan(6.5); for (const f of ['full', 'short'] as const) { let t = 0; for (const c of cutsOf(f)) { expect(cutAt(f, t + 0.001)?.id).toBe(c); t += CUT[c]; } expect(cutAt(f, t)).toBeNull(); } expect(SHORT.every((c) => CUT[c])).toBe(true); expect(SWEEP[1]).toBeLessThan(CUT.scan); expect(CATCH).toBeLessThan(CUT.wire); expect(Math.max(...OFF)).toBeLessThan(CUT.dark); expect(OPEN[6] + 0.3).toBeLessThan(CUT.eyes); expect(JUMP).toBeLessThan(LAND); expect(LAND).toBeLessThan(CUT.leap); expect(SMALL).toBeLessThan(CUT.fixed); expect(SAYS.fixed?.[3]).toBe('bug'); });
  it('[A243] two comic pages: three panels and a burst each, in order, and every letter is in the font file', async () => {
    const { SCREECH, PATCH } = await import('../../chip/film/pages'); for (const [p, at] of [[SCREECH, SCREECH_AT], [PATCH, PATCH_AT]] as const) { expect(p.panels).toHaveLength(3); expect(p.at).toBe(at); expect([...at].sort((a, b) => a - b)).toEqual(at); expect(at[3]).toBeLessThan(CUT[p.id as 'patch'] - 1); }
    const letters = new Set([" !.?,-'’ABCDEFGHIJKLMNOPQRSTUVWXYZ두근끼이익와그작쾅쩌적번뜩휘찰싹"].join('')); for (const p of [SCREECH, PATCH]) for (const w of [...p.panels.flatMap((x) => [...x.sfx, x.say?.[0] ?? '']), ...p.burst.flatMap((b) => b.sfx)]) for (const ch of w) expect(letters.has(ch), ch).toBe(true);
  });
  it('[A243] IT mode is told to explain in windows, with one short piece of code and no photos or made-up figures', () => { const p = modeBlock('it', undefined); expect(p).toContain('SHOW lines'); expect(p).toContain('INSIDE the computer'); expect(p).toMatch(/one fenced code block of at most 10 short lines/); expect(p).not.toContain('@picture'); expect(p).not.toContain('@bars'); expect(p).toMatch(/You cannot run code/); });
  it('[A243] code stays code: comments are no headings, decorators no show lines, and list[0] or list[index] no marks', () => {
    const c = chapterOf('# Lists\nWe stand in the memory [1].\n\n## An example\n@flow List [box] > Item [ball]\nThe first item is `items[0]` [2], and `items[index]` is any [laptop].\n```python\n# the first one\n@cached\ndef first(items):\n    return items[0] or items[index]\n```\n\n## Try it\nBuild one.')!;
    expect(c.parts.map((p) => p.head)).toEqual(['An example', 'Try it']); expect(c.intro).toBe('We stand in the memory.'); expect(c.parts[0].body).toContain('    return items[0] or items[index]'); expect(c.parts[0].body).toContain('# the first one\n@cached'); expect(c.parts[0].body).toContain('`items[0]`, and `items[index]` is any.');
  });
  it('[A243] checking the sources of an answer leaves the code in it alone', () => {
    const t = 'A list keeps its items in order [9].\nThe first is `items[0]` here.\n```js\nconst a = items[0], b = grid[1, 2];\n```'; const r = checkCitations(t, [{ id: 1, title: 'Lists', snippet: 'A list keeps items in order.' }] as never); expect(r.text).toBe('A list keeps its items in order.\nThe first is `items[0]` here.\n```js\nconst a = items[0], b = grid[1, 2];\n```'); expect(r.removed).toBe(1);
  });
});
