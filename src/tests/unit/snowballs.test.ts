/** [A201] Snowballs on the type box: how they stand, how much snow is in them, and how it piles up. [A202] Obsidian NEXUS. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Drift, MAX_BALLS, snowIn, stand } from '../../winter/snowballs';
import { obsidianAsked } from '../../../shared/scientist';
import { obsidianAllowed } from '../../winter/season';
import { build } from '../../character3d/outfits/obsidian';
import { OBSIDIAN_3D, SKIN_3D, skin3d } from '../../character3d/skins3d';

const balls = (...r: number[]) => r.map((x, seed) => ({ r: x, seed }));
describe('[A201] the snowman on the type box', () => {
  it('[A201] ten balls is the limit; each stands on the one below, and a tall one is scaled to fit the page', () => {
    expect(MAX_BALLS).toBe(10); const s = stand(balls(30, 24, 18), 900); expect(s.k).toBe(1); expect(s.at[0].y).toBeLessThan(s.at[1].y); expect(s.at[1].y).toBeLessThan(s.at[2].y); expect(s.at[1].y - s.at[0].y).toBeLessThan(54);
    const tall = stand(balls(...Array<number>(10).fill(38)), 300); expect(tall.top).toBeLessThanOrEqual(300.01); expect(tall.at).toHaveLength(10); expect(tall.at[0].r).toBeLessThan(38);
  });
  it('[A201] bigger balls leave a bigger pile, and no snow is lost while it slides to rest', () => {
    const pile = (r: number) => { const d = new Drift(0, 1400); const b = balls(...Array<number>(11).fill(r)); b.forEach((x, i) => d.add(700 + i * 4, snowIn([x]), 14)); const before = d.area; let n = 0; while (d.settle(20) && n++ < 400); expect(d.area).toBeCloseTo(before, 0); return d; };
    const small = pile(10), big = pile(34); expect(big.peak).toBeGreaterThan(small.peak * 2); expect(big.area).toBeGreaterThan(small.area * 8); expect(small.peak).toBeGreaterThan(4);
  });
});
describe('[A202] Obsidian NEXUS', () => {
  it('[A202] asked for in words; dark mode only; its own colours, whatever the chosen palette', () => {
    for (const t of ['obsidian mode', 'Nexus, become obsidian', 'switch to obsidian nexus', 'crystal armour on']) expect(obsidianAsked(t), t).toBe(true);
    for (const t of ['take off the armour', 'turn off obsidian mode']) expect(obsidianAsked(t), t).toBe(false); for (const t of ['what is obsidian?', 'crystal structure of salt', 'use mode']) expect(obsidianAsked(t), t).toBeNull();
    expect(obsidianAllowed('dark', false)).toBe(true); expect(obsidianAllowed('light', false)).toBe(false); expect(obsidianAllowed('dark', true)).toBe(false);
    expect(skin3d('dark', null, true)).toBe(OBSIDIAN_3D); expect(skin3d('dark', null)).toBe(SKIN_3D.dark); expect(Object.keys(OBSIDIAN_3D.materials).sort()).toEqual(Object.keys(SKIN_3D.dark.materials).sort());
  });
  it('[A202] the armour: nothing broken, few parts, and nothing sticks out like legs or feelers', () => {
    let meshes = 0; for (const p of build(THREE)) p.object.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; meshes++; const a = m.geometry.getAttribute('position'); for (let i = 0; i < a.array.length; i++) if (!Number.isFinite(a.array[i])) throw new Error(`${m.name}: broken point`); }); expect(meshes).toBeLessThan(70);
    const names = build(THREE).map((p) => p.object.name).join(' '); expect(names).toMatch(/Cape/); expect(names).not.toMatch(/Wing|Crown/); const helm = new THREE.Box3().setFromObject(build(THREE).find((p) => p.object.name === 'Outfit_Helm')!.object); expect(helm.max.y).toBeLessThan(1.6); expect(helm.max.x).toBeLessThan(1.15);
  });
});
