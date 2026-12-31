/** [A245] The deep dive of Legal mode: every question has its place in the law, the film has no gaps, and the rules of Legal mode hold inside too. */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { modeBlock } from '../../../server/modes/prompts';
import { brief, LAW_NAME, LAW_PLACES, lawPlaceFor } from '../../law/brief';
import { LAW_LIGHT } from '../../law/light';
import { CLICK, CUT, cutAt, cutsOf, GAVEL, HOLD, lengthOf, OPEN, PASS, RISE_AT, SAYS, SHEET, SHORT, STAMP_AT, WIG } from '../../law/film/script';

describe('[A245] into the law', () => {
  afterEach(() => { brief.leave(); });
  it('[A245] each topic has its place', () => {
    for (const [t, p] of [['consumer rights in India', 'market'], ['how an FIR is filed', 'court'], ['bail', 'court'], ['fundamental rights', 'rights'], ['the right to information', 'rights'], ['a rent agreement', 'home'], ['tenant rights', 'home'], ['an NDA', 'contract'], ['breach of contract', 'contract'], ['copyright', 'ideas'], ['patents', 'ideas'], ['divorce', 'family'], ['how a will works', 'family'], ['starting a company', 'market'], ['jurisprudence', 'archive']] as const) expect(lawPlaceFor(t), t).toBe(p);
  });
  it('[A245] every place has a name, a light and a picture that is quick to load', () => { for (const p of LAW_PLACES) { expect(LAW_NAME[p]).toBeTruthy(); expect(LAW_LIGHT[p]).toMatch(/^#[0-9a-f]{6}$/); expect(existsSync(`public/law/${p}.jpg`), p).toBe(true); expect(statSync(`public/law/${p}.jpg`).size, p).toBeLessThan(300_000); } for (const f of ['desk', 'desk-m']) expect(existsSync(`public/law/${f}.webp`), f).toBe(true); });
  it('[A245] the whole film from the library, the ride from place to place, none under reduced motion or to the same place', () => {
    brief.enter('bail'); expect(brief.get()).toMatchObject({ at: 'law', phase: 'film', film: 'full', place: 'court' }); brief.skip(); expect(brief.get().phase).toBe('here'); brief.enter('evidence in a trial'); expect(brief.get()).toMatchObject({ phase: 'here', topic: 'evidence in a trial' });
    brief.enter('copyright'); expect(brief.get()).toMatchObject({ phase: 'film', film: 'short', place: 'ideas' }); brief.leave(); expect(brief.get()).toMatchObject({ at: 'library', phase: 'here' }); brief.enter('divorce', true); expect(brief.get()).toMatchObject({ at: 'law', phase: 'here', place: 'family' });
  });
  it('[A245] the film has no gaps, its moments lie inside their cuts, and from place to place it is short', () => { expect(lengthOf('full')).toBeLessThan(40); expect(lengthOf('short')).toBeLessThan(6.5); for (const f of ['full', 'short'] as const) { let t = 0; for (const c of cutsOf(f)) { expect(cutAt(f, t + 0.001)?.id).toBe(c); t += CUT[c]; } expect(cutAt(f, t)).toBeNull(); } expect(SHORT.every((c) => CUT[c])).toBe(true); expect(CLICK).toBeLessThan(CUT.library); expect(OPEN[1]).toBeLessThan(CUT.wall); expect(PASS).toBeLessThan(CUT.reveal); expect(HOLD).toBeLessThan(SHEET); expect(SHEET).toBeLessThan(CUT.grab); expect(WIG).toBeLessThan(CUT.tidy); expect(Math.max(...GAVEL)).toBeLessThan(CUT.order); expect(SAYS.order?.[3]).toBe('judge'); });
  it('[A245] two comic pages: three panels and a burst each, in order, and every letter is in the font file', async () => {
    const { RISE, STAMP } = await import('../../law/film/pages'); for (const [p, at] of [[RISE, RISE_AT], [STAMP, STAMP_AT]] as const) { expect(p.panels).toHaveLength(3); expect(p.at).toBe(at); expect([...at].sort((a, b) => a - b)).toEqual(at); expect(at[3]).toBeLessThan(CUT[p.id as 'stamp'] - 1); }
    const letters = new Set([" !.?,-'’ABCDEFGHIJKLMNOPQRSTUVWXYZ두근크아앙쾅번뜩휘익팔랑우르콰꿀꺽"].join('')); for (const p of [RISE, STAMP]) for (const w of [...p.panels.flatMap((x) => [...x.sfx, x.say?.[0] ?? '']), ...p.burst.flatMap((b) => b.sfx)]) for (const ch of w) expect(letters.has(ch), ch).toBe(true);
  });
  it('[A245] the rules of Legal mode hold inside the case file too', () => { const p = modeBlock('legal', undefined); expect(p).toContain('SHOW lines'); expect(p).toMatch(/Never fabricate legislation/); expect(p).toMatch(/no legal advice, no invented laws, sections or cases/); expect(p).toMatch(/which country or state a rule is from/); expect(p).toContain('## Ask a lawyer'); expect(p).not.toContain('@picture'); expect(p).not.toContain('@bars'); expect(readFileSync('src/law/Court.tsx', 'utf8')).toMatch(/not legal advice/); });
});
