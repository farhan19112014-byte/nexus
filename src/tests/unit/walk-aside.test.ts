/** NEXUS walks aside when something big is shown (staging.ts, presence.setHome). */
import { describe, expect, it } from 'vitest';
import { framing, staging } from '../../character3d/staging';
import { Locomotion } from '../../character3d/body/locomotion';
import { isLong } from '../../components/RobotView';

const until = (l: Locomotion, max = 12) => { let t = 0; let far = 0; while (l.busy() && t < max) { const x = l.x; l.update(1 / 60); far = Math.max(far, Math.abs(l.x - x) * 60); t += 1 / 60; } return { t, far }; };
describe('walking aside', () => {
  it('goes there on planted feet, in a few seconds, and faces the viewer', () => {
    const l = new Locomotion(); l.pace = 2; l.walkTo(-2.7, 0, 0.19); const { t, far } = until(l);
    expect(l.x).toBeCloseTo(-2.7, 1); expect(l.yaw).toBeCloseTo(0.19, 1); expect(l.steps).toBeGreaterThan(6); expect(t).toBeLessThan(6); expect(far).toBeLessThan(1.6); expect(l.slip).toBe(0);
  });
  it('turns round in the middle of a walk', () => { const l = new Locomotion(); l.walkTo(-2, 0, 0); for (let i = 0; i < 90; i++) l.update(1 / 60); expect(l.x).toBeLessThan(-0.2); const at = l.x; l.walkTo(0, 0, 0); until(l); expect(l.x).toBeCloseTo(0, 1); expect(at).toBeGreaterThan(-2); });
  it('is simply there when placed', () => { const l = new Locomotion(); l.place(-2, 0, 0.1); expect(l.x).toBe(-2); expect(l.busy()).toBe(false); });
});
it('the camera shows him in the free part of the stage, bigger when there is more of it', () => {
  const small = framing(1366, 716, { x: 0.5, top: 0, bottom: 330 }), big = framing(1366, 716, { x: 0.23, top: 0, bottom: 16 });
  expect(big.visible).toBeLessThan(small.visible); expect(small.shift).toBeCloseTo(165); expect(framing(390, 790, { x: 0.5, top: 0, bottom: 2000 }).visible).toBeLessThan(50);
});
it('small changes of the chat do not move him', () => { let n = 0; const off = staging.onSpot(() => n++); staging.stand({ x: -2, face: 0.1 }); staging.stand({ x: -2.01, face: 0.1 }); off(); expect(n).toBe(1); });
it('what counts as big', () => { expect(isLong('Short answer.')).toBe(false); expect(isLong('x'.repeat(600))).toBe(true); expect(isLong('```js\n1\n```')).toBe(true); expect(isLong('| a | b |\n|---|---|')).toBe(true); });
it('walks in real time also with two pictures a second', async () => {
  const { Presence } = await import('../../character3d/body/presence');
  const go = (dt: number) => { const p = new Presence(); p.setHome(0, 0); p.setHome(-2.6, 0.19); let t = 0; while (p.stageRoot().x > -2.5 && t < 20) { p.update(Math.min(0.25, dt), { elapsed: dt, state: 'IDLE', speaking: false, speech: 0, onset: 0, reduced: false, clipArms: 0, clipHead: 0, clipLegs: 0, clipRoot: 0, channelGesture: false } as Parameters<typeof p.update>[1]); t += dt; } return t; };
  const smooth = go(1 / 60), slow = go(0.5); expect(smooth).toBeLessThan(4); expect(Math.abs(slow - smooth)).toBeLessThan(2.2);
});
