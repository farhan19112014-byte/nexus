/** [A240] The deep dive of Medical mode: every question has its place in the body, the film has no gaps, the rules of Medical mode hold inside too, and nobody waits for a film in an emergency. */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { modeBlock } from '../../../server/modes/prompts';
import { detectEmergency } from '../../../shared/safety';
import { isDeepDive } from '../../../shared/scientist';
import { ORGAN_NAME, ORGANS, organFor, voyage } from '../../body/voyage';
import { LIGHT } from '../../body/light';
import { BEATS, CAUGHT_AT, CUT, cutAt, cutsOf, lengthOf, OPEN, PUSH, ROAR_AT, SAYS, SHORT } from '../../body/film/script';

describe('[A240] inside the body', () => {
  afterEach(() => { voyage.leave(); });
  it('[A240] each topic has its place', () => {
    for (const [t, o] of [['the human heart', 'heart'], ['asthma', 'lungs'], ['high blood pressure', 'blood'], ['anaemia', 'blood'], ['migraine', 'brain'], ['a stroke', 'brain'], ['diabetes', 'gut'], ['jaundice', 'gut'], ['dengue fever', 'cells'], ['how vaccines work', 'cells'], ['cataract', 'eye'], ['acne', 'skin'], ['a bone fracture', 'bone'], ['kidney stones', 'kidney'], ['something else', 'blood']] as const) expect(organFor(t), t).toBe(o);
  });
  it('[A240] every place has a name, a light and a picture that is quick to load', () => { for (const o of ORGANS) { expect(ORGAN_NAME[o]).toBeTruthy(); expect(LIGHT[o]).toMatch(/^#[0-9a-f]{6}$/); expect(existsSync(`public/body/${o}.jpg`), o).toBe(true); expect(statSync(`public/body/${o}.jpg`).size, o).toBeLessThan(260_000); } for (const f of ['dome', 'panel', 'panel-m']) expect(existsSync(`public/body/${f}.webp`), f).toBe(true); });
  it('[A240] the whole film from the clinic, the ride from organ to organ, none under reduced motion or to the same place', () => {
    voyage.enter('the heart'); expect(voyage.get()).toMatchObject({ at: 'body', phase: 'film', film: 'full', organ: 'heart' }); voyage.skip(); expect(voyage.get().phase).toBe('here'); voyage.enter('heart valves'); expect(voyage.get()).toMatchObject({ phase: 'here', topic: 'heart valves' });
    voyage.enter('asthma'); expect(voyage.get()).toMatchObject({ phase: 'film', film: 'short', organ: 'lungs' }); voyage.leave(); expect(voyage.get()).toMatchObject({ at: 'clinic', phase: 'here' }); voyage.enter('acne', true); expect(voyage.get()).toMatchObject({ at: 'body', phase: 'here', organ: 'skin' });
  });
  it('[A241] the film has no gaps, its moments lie inside their cuts, and from organ to organ it is short', () => { expect(lengthOf('full')).toBeLessThan(40); expect(lengthOf('short')).toBeLessThan(6.5); for (const f of ['full', 'short'] as const) { let t = 0; for (const c of cutsOf(f)) { expect(cutAt(f, t + 0.001)?.id).toBe(c); t += CUT[c]; } expect(cutAt(f, t)).toBeNull(); } expect(SHORT.every((c) => CUT[c])).toBe(true); expect(OPEN + 0.6).toBeLessThan(CUT.eyes); expect(PUSH).toBeLessThan(CUT.launch); for (const [c, b] of Object.entries(BEATS)) expect(Math.max(...b)).toBeLessThan(CUT[c as keyof typeof CUT]); expect(SAYS.pass?.[3]).toBe('guard'); });
  it('[A241] two comic pages: three panels and a burst each, in order, and every letter is in the font file', async () => {
    const { ROAR, CAUGHT } = await import('../../body/film/pages'); for (const [p, at] of [[ROAR, ROAR_AT], [CAUGHT, CAUGHT_AT]] as const) { expect(p.panels).toHaveLength(3); expect(p.at).toBe(at); expect([...at].sort((a, b) => a - b)).toEqual(at); expect(at[3]).toBeLessThan(CUT[p.id as 'roar'] - 1); for (const x of p.panels) for (const poly of [x.wide, x.tall]) for (const [a, b] of poly) { expect(a).toBeGreaterThanOrEqual(0); expect(b).toBeLessThanOrEqual(1); } }
    const letters = new Set([" !.?,-'’ABCDEFGHIJKLMNOPQRSTUVWXYZ끌덜미슈우욱컹쾅쿵두근크아앙콰직쩌적꿀꺽번쩍쿠웅"].join('')); for (const p of [ROAR, CAUGHT]) for (const w of [...p.panels.flatMap((x) => [...x.sfx, x.say?.[0] ?? '']), ...p.burst.flatMap((b) => b.sfx)]) for (const ch of w) expect(letters.has(ch), ch).toBe(true);
  });
  it('[A240] the rules of Medical mode hold inside the body too, and no photos are asked for', () => { const p = modeBlock('medical', undefined); expect(p).toContain('SHOW lines'); expect(p).toMatch(/NEVER give a diagnosis/); expect(p).toMatch(/no diagnosis, no medicines or doses/); expect(p).toContain('## Ask a doctor'); expect(p).not.toContain('@picture'); expect(modeBlock('education', undefined)).toContain('@picture'); });
  it('[A240] an emergency gets its help at once, not a film', () => { const t = 'deep dive into this chest pain, I can’t breathe'; expect(isDeepDive(t)).toBe(true); expect(detectEmergency(t)).not.toBeNull(); expect(detectEmergency('deep dive into asthma')).toBeNull(); expect(readFileSync('src/components/RobotView.tsx', 'utf8')).toContain("if (den === 'medical' && detectEmergency(lastUser.text)) { void dives!().then((d) => d.way.leave()); return; }"); });
});
