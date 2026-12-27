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
describe('the waddle', () => {
  const inp = (e: number) => ({ elapsed: e, state: 'IDLE', speaking: false, speech: 0, onset: 0, reduced: false, clipArms: 0, clipHead: 0, clipLegs: 0, clipRoot: 0, channelGesture: false }) as never;
  const walk = async (dt: (i: number) => number, to = -2.65, face = 0.19) => {
    const { Presence } = await import('../../character3d/body/presence'); const p = new Presence(); p.setHome(0, 0); for (let i = 0; i < 60; i++) p.update(1 / 60, inp(1 / 60)); p.setHome(to, face);
    let t = 0, i = 0, px = 0, yaw = 0, turned = 0; const speed: number[] = [], roll: number[] = []; let there = 0;
    while (t < 9) { const d = dt(i++); const o = p.update(d, inp(d)); t += d; speed.push(Math.abs(o.root.pos[0] - px) / d); px = o.root.pos[0]; let y = o.root.yaw - yaw; if (y > Math.PI) y -= 2 * Math.PI; if (y < -Math.PI) y += 2 * Math.PI; turned += Math.abs(y); yaw = o.root.yaw; roll.push(o.info.roll); if (!there && Math.abs(px - to) < 0.08) there = t; }
    return { there, turned, speed, roll, x: px, yaw, slip: (p as unknown as { loco: Locomotion }).loco.slip };
  };
  it('has one speed on every device: uneven pictures do not make him lurch', async () => {
    const even = await walk(() => 1 / 60), uneven = await walk((i) => (i % 3 ? 1 / 60 : 0.07)), slow = await walk(() => 0.2);
    for (const r of [even, uneven, slow]) { expect(Math.max(...r.speed)).toBeLessThan(1.35); expect(Math.abs(r.there - even.there)).toBeLessThan(0.5); expect(r.x).toBeCloseTo(-2.65, 1); expect(r.slip).toBe(0); }
  });
  it('turns the short way when he arrives, never with a spin', async () => { for (const [to, face] of [[-2.65, 0.19], [-2, 0.15], [-3.1, 0.22], [2.2, -0.1]]) for (const f of [() => 1 / 60, () => 0.05, (i: number) => (i % 4 ? 0.016 : 0.09)]) { const r = await walk(f, to, face); expect(r.turned, `${to}`).toBeLessThan(4.2); expect(r.yaw).toBeCloseTo(face, 1); } });
  it('rocks from side to side and comes to rest', async () => { const r = await walk(() => 1 / 60); expect(Math.max(...r.roll)).toBeGreaterThan(0.08); expect(Math.min(...r.roll)).toBeLessThan(-0.08); expect(Math.max(...r.roll.map(Math.abs))).toBeLessThan(0.3); expect(Math.abs(r.roll[r.roll.length - 1])).toBeLessThan(0.005); });
  it('short ways are walked as before', () => { const l = new Locomotion(); l.walkTo(-0.6, 0, 0); let m = 0; while (l.busy()) m = Math.max(m, Math.abs(l.update(1 / 60).roll)); expect(m).toBe(0); });
});
it('winter runs from December to February by itself', async () => { const { isWinter } = await import('../../winter/season'); expect([11, 0, 1, 2, 6, 10].map((m) => isWinter('auto', new Date(2027, m, 10)))).toEqual([true, true, true, false, false, false]); expect(isWinter('on', new Date(2027, 6, 1))).toBe(true); expect(isWinter('off', new Date(2027, 0, 1))).toBe(false); });
it('the snow is flat where he walks and rises only behind him', async () => { const { drift } = await import('../../winter/winter3d'); for (let x = -4; x <= 4; x += 0.25) { expect(drift(x, 0)).toBe(0); expect(drift(x, -0.4)).toBe(0); expect(drift(x, -1.8)).toBeGreaterThanOrEqual(0); expect(drift(x, -1.8)).toBeLessThan(0.4); } });
it('the snowman leaves the robot exactly as it was', async () => {
  const THREE = await import('three'); const { buildSnowman } = await import('../../winter/snowman3d'); const { vi } = await import('vitest');
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: () => undefined }) }) });
  const root = new THREE.Group(); const add = (n: string, p: import('three').Object3D, mesh = false) => { const o = mesh ? new THREE.Mesh(new THREE.CircleGeometry(0.17), new THREE.MeshStandardMaterial({ color: 0x3399ff })) : new THREE.Group(); o.name = n; p.add(o); return o; };
  const br = add('Body_Root', root), body = add('Body', br), head = add('Head', body), eye = add('Eye_L', head); add('Head_Shell', head, true); add('Eye_L_LED', eye, true); add('EyeLid_L', eye, true); const arm = add('Arm_L', body); add('Boot_L', body, true).visible = false;
  const state = () => { const out: unknown[] = []; root.traverse((o) => { const m = o as import('three').Mesh; out.push([o.name, o.visible, m.isMesh ? [m.material, m.geometry] : 0]); }); return out; };
  const before = state(); const man = buildSnowman(THREE, (n) => root.getObjectByName(n)); man.step(0.016, 1);
  expect(root.getObjectByName('Head_Shell')!.visible).toBe(false); expect(root.getObjectByName('Eye_L_LED')!.visible).toBe(true); expect(root.getObjectByName('Snowman_Base')).toBeTruthy(); expect(arm.rotation.z).toBeGreaterThan(0.5);   // hanging arms stand out
  arm.rotation.z = 2; man.step(0.016, 0); expect(arm.rotation.z).toBe(2);   // a raised arm is left alone
  man.dispose(); const after = state(); expect(after.length).toBe(before.length); after.forEach((a, i) => { const [n, v, m] = a as [string, boolean, unknown[] | 0], [n2, v2, m2] = before[i] as [string, boolean, unknown[] | 0]; expect([n, v]).toEqual([n2, v2]); if (m && m2) { expect(m[0]).toBe(m2[0]); expect(m[1]).toBe(m2[1]); } }); vi.unstubAllGlobals();
});
