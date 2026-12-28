/** [A200] Scientist mode: the words that start a deep dive, the whiteboard's text, the places, and real references for every question. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { build } from '../../character3d/outfits/scientist';
import { isDeepDive, modeAsked, scholarQuery, subjectOf, wantsLab } from '../../../shared/scientist';
import { citedIn, pagesOf, parseBoard } from '../../scientist/board';
import { PLACES, PLACE_NAME, journey, placeFor } from '../../scientist/journey';
import { BOLT, CUT, cutAt, FULL, lengthOf, PANEL_AT, SAYS, shake, SHAKE, shield, SHORT, SLEEVES, STROKES, startOf, type CutId } from '../../scientist/cutscene/script';
import { bake } from '../../scientist/cutscene/bake';
import { makeSkirt } from '../../scientist/cutscene/cloth';
import { between, FACES } from '../../scientist/cutscene/actor';
import { BrainService } from '../../../server/brainService';
import { readConfig } from '../../../server/config';
import { ChatRequestSchema, type StreamEvent } from '../../../shared/schema';
import { speakable } from '../../voice/speakable';
import type { CompletionRequest, LLMProvider } from '../../../server/providers/types';
import type { ResearchProvider } from '../../../server/research';

const user = (...t: string[]) => t.map((content) => ({ role: 'user' as const, content }));
const plain = (b: ReturnType<typeof parseBoard>[number]) => b.words.map((w) => w.bits.map((x) => x.t).join('')).join(' ');

describe('[A200] what the user says', () => {
  it('[A200] a deep dive is heard, and its subject is found (or taken from the question before)', () => {
    for (const t of ['deep dive in black holes', 'Nexus, do a deep dive on volcanoes', 'can you dive deeper into quantum entanglement?', 'explain vaccines in depth']) expect(isDeepDive(t), t).toBe(true);
    for (const t of ['what is gravity?', 'how deep is the ocean', 'scuba diving tips']) expect(isDeepDive(t), t).toBe(false);
    expect(subjectOf('deep dive in black holes')).toMatch(/^black holes$/i); expect(subjectOf('deep dive into this')).toBeNull();
    expect(scholarQuery(user('what is photosynthesis?', 'deep dive into this'))).toMatch(/photosynthesis/i); expect(scholarQuery(user('why?'))).toBeNull();
  });
  it('[A200] modes and the way home can be asked for in words; ordinary questions are left alone', () => {
    expect(modeAsked('scientist mode')).toBe('scientist'); expect(modeAsked('switch to normal mode')).toBe('default'); expect(modeAsked('what is dark mode')).toBeNull(); expect(modeAsked('how does scientist mode work?')).toBeNull();
    expect(wantsLab('go back to the lab')).toBe(true); expect(wantsLab('what is a lab')).toBe(false);
  });
});

describe('[A200] the whiteboard', () => {
  const text = '# Black Holes\nGravity so strong that light stays in. [1]\n## How they form\n- A **massive star** runs out of fuel [2, 3]\n1. It collapses\n= r = 2GM/c^2\n> Nothing gets out\n## Size\n- About 3 km per solar mass\n\nReferences:\n1. A book I made up';
  it('[A200] marks become titles, points, steps, formulas and the key idea; a reference list written by the AI is dropped', () => {
    const b = parseBoard(text); expect(b.map((x) => x.k)).toEqual(['title', 'p', 'head', 'li', 'step', 'formula', 'key', 'head', 'li']);
    expect(b.map(plain).join(' ')).not.toMatch(/made up|References/); expect([...citedIn(b)]).toEqual([1, 2, 3]);
    expect(b[5].words.flatMap((w) => w.bits).some((x) => x.m === 'sup' && x.t === '2')).toBe(true); expect(b[3].words.flatMap((w) => w.bits).some((x) => x.m === 'b')).toBe(true);
    b.forEach((x, i) => { expect(x.to - x.from).toBe(x.words.length); if (i) expect(x.from).toBe(b[i - 1].to); });            // every word has its turn
  });
  it('[A200] a deep dive has one board per section, a normal answer one board', () => { const b = parseBoard(text); expect(pagesOf(b, false)).toHaveLength(1); const p = pagesOf(b, true); expect(p).toHaveLength(2); expect(p[1].blocks[0].k).toBe('head'); expect(p[0].to).toBe(p[1].from); });
  it('[A200] LaTeX is written as plain characters; formulas are read aloud, other text stays as it is', () => {
    expect(plain(parseBoard('= $E = mc^2$')[0])).toBe('E = mc2'); expect(speakable('= E = mc^2')).toBe('E equals mc squared'); expect(speakable('Sure: 3 + 4 = 7.')).toBe('Sure: 3 + 4 = 7.');
  });
});

describe('[A200] the spaceship', () => {
  afterEach(() => { journey.home(true); vi.useRealTimers(); });
  it('[A200] every subject has a place', () => {
    for (const [t, p] of [['black holes', 'blackhole'], ['the human cell', 'cell'], ['photosynthesis', 'forest'], ['quantum entanglement', 'atoms'], ['the roman empire', 'temple'], ['machine learning', 'circuit'], ['volcanoes', 'volcano'], ['Mars', 'planet'], ['sky blue', 'earth'], ['DNA', 'dna'], ['something else', 'galaxy']] as const) expect(placeFor(t), t).toBe(p);
    for (const p of PLACES) expect(PLACE_NAME[p]).toBeTruthy();
  });
  it('[A200] the film runs until it says that it is over; it can be skipped; and home again', () => {
    vi.useFakeTimers(); journey.dive('black holes'); expect(journey.get()).toMatchObject({ at: 'ship', phase: 'film', film: 'full', place: 'blackhole' }); vi.advanceTimersByTime(lengthOf('full') * 1000); expect(journey.get().phase).toBe('film'); journey.skip(); expect(journey.get().phase).toBe('here');
    journey.dive('volcanoes'); expect(journey.get()).toMatchObject({ phase: 'film', film: 'short' }); vi.advanceTimersByTime(lengthOf('short') * 1000 + 18_100); expect(journey.get()).toMatchObject({ phase: 'here', place: 'volcano' });   // from place to place only the flight; and never stuck in it
    journey.home(); vi.advanceTimersByTime(3000); expect(journey.get()).toMatchObject({ at: 'lab', phase: 'here' });
    journey.dive('the sun', true); expect(journey.get()).toMatchObject({ at: 'ship', phase: 'here', place: 'sun' });             // reduced motion: no flight
  });
  it('[A200] boarding, the storm, the fall as a comic page, the floor, the whiteboard: every moment belongs to one cut', () => {
    const order = ['walk', 'cockpit', 'liftoff', 'jump', 'bolts', 'panels', 'crash', 'floor', 'rise', 'wheel', 'ready'] as CutId[]; expect(order.map((c) => startOf('full', c))).toEqual([...order.map((c) => startOf('full', c))].sort((x, y) => x - y));
    for (const f of ['full', 'short'] as const) { let last = -1; for (let t = 0; t < lengthOf(f); t += 0.05) { const c = cutAt(f, t)!; const i = (f === 'full' ? FULL : SHORT).indexOf(c.id); expect(i).toBeGreaterThanOrEqual(last); expect(c.u).toBeGreaterThanOrEqual(0); expect(c.u).toBeLessThan(1); last = i; } expect(cutAt(f, lengthOf(f) + 0.01)).toBeNull(); }
    expect(lengthOf('full')).toBeLessThan(50); expect(lengthOf('short')).toBeLessThan(10); expect(PANEL_AT.at(-1)!).toBeLessThan(CUT.panels - 1.5); for (const c of Object.keys(SAYS)) expect(CUT[c as CutId]).toBeGreaterThan(1.1);
  });
  it('[A200] lightning never flickers, the shield only goes down, and the ground does not shake', () => {
    const at = (Object.entries(BOLT) as [CutId, number][]).map(([c, u]) => startOf('full', c) + u * CUT[c]); for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBeGreaterThan(1);
    const s = (['jolt', 'bolts', 'wrestle', 'eyes'] as CutId[]).flatMap((c) => [0, 0.3, 0.6, 1].map((u) => shield(c, u))); expect(s[0]).toBe(100); expect(s.at(-1)).toBe(0); s.reduce((x, y) => { expect(y).toBeLessThanOrEqual(x); return y; }); for (const c of ['floor', 'rise', 'ready'] as CutId[]) expect(shake(c, 0.5)).toBe(0);
  });
  it('[A200] a pose between two keys is a real pose, and starts and ends at the keys', () => {
    const keys = [[0, { hip: [0, 0.58, 0], rot: [-88, 0, 0] }], [1, { hip: [0, 1.34, 0], rot: [0, 0, 0], aL: { at: [0.3, 0.6, 0.6] } }]] as Parameters<typeof between>[0]; expect(between(keys, 0).hip[1]).toBe(0.58); expect(between(keys, 9).hip[1]).toBe(1.34); const m = between(keys, 0.5); expect(m.rot[0]).toBeCloseTo(-44); for (const a of m.arms) for (const q of a) expect(Math.hypot(...q)).toBeCloseTo(1, 5); expect(Object.keys(FACES).length).toBeGreaterThan(5);
  });
});

describe('[A200] the outfit', () => {
  it('[A200] his coat hangs when he stands and lies on the floor when he falls: it neither stretches nor sticks out', () => {
    const root = new THREE.Group(), torso = new THREE.Group(); root.add(torso); torso.add(build(THREE).find((p) => p.object.name === 'Outfit_Scientist')!.object); const legs = [1, -1].map((s) => { const a = new THREE.Group(), b = new THREE.Group(), c = new THREE.Group(); a.position.set(0.3 * s, 0, 0); b.position.y = c.position.y = -0.57; a.add(b); b.add(c); torso.add(a); return [a, b, c] as [THREE.Object3D, THREE.Object3D, THREE.Object3D]; });
    const coat = makeSkirt(THREE, torso.children[0], { legs }); const at = (y: number, tilt: number) => { root.position.y = y; root.rotation.x = tilt; root.updateMatrixWorld(true); };
    at(1.34, 0); coat.move(null, { floor: 0 }); const up = coat.measure(); expect(up.low).toBeGreaterThan(0.45); expect(up.low).toBeLessThan(0.85); expect(up.long).toBeLessThan(1.2);
    at(0.58, -Math.PI / 2); coat.move(null, { floor: 0 }, 90); const down = coat.measure(); expect(down.low).toBeGreaterThan(-0.01); expect(down.low).toBeLessThan(0.1); expect(down.long).toBeLessThan(1.35);
    torso.traverse((o) => { const p = (o as THREE.Mesh).geometry?.getAttribute('position'); if (p) for (const v of p.array) expect(Number.isFinite(v)).toBe(true); }); let t = 0; for (let i = 0; i < 100; i++) { coat.move(0.0069, { floor: 0 }); t++; } expect(t).toBe(100); expect(coat.measure().low).toBeGreaterThan(-0.01);
  });
  it('[A200] joining still shapes keeps every triangle where it was, and the parts that move stay their own', () => {
    const a = new THREE.MeshStandardMaterial(), b = new THREE.MeshStandardMaterial(), root = new THREE.Group(); root.position.set(5, 1, 0); const box = (m: THREE.Material, x: number, to: THREE.Object3D) => { const o = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m); o.position.x = x; to.add(o); return o; }; box(a, 0, root); box(a, 3, root); box(b, 9, root); const arm = new THREE.Group(), face = new THREE.Group(); root.add(arm, face); arm.position.y = 4; box(a, 1, arm); box(a, 2, arm); box(a, 1, face); box(a, 2, face);
    const size = () => new THREE.Box3().setFromObject(root), before = size(); const count = () => { let n = 0, t = 0; root.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g) { n++; t += (g.index?.count ?? g.getAttribute('position').count) / 3; } }); return [n, t]; }; const t0 = count()[1]; bake(THREE, root, [arm], [face]); expect(count()).toEqual([5, t0]); const after = size(); expect(after.min.distanceTo(before.min)).toBeLessThan(1e-5); expect(after.max.distanceTo(before.max)).toBeLessThan(1e-5); expect(arm.children).toHaveLength(1); expect(face.children).toHaveLength(2);
  });
  it('[A200] every stroke of his hand is within reach and in time', () => { for (const k of [...STROKES.map((x) => [x.from, x.to]), ...SLEEVES, SHAKE]) { expect(k[0]).toBeLessThan(k[1]); expect(k[1]).toBeLessThan(CUT.clean); } for (const k of STROKES) for (const p of [k.a, k.b]) expect(Math.hypot(p[0] - (k.hand === 'L' ? 0.58 : -0.58), p[1] - 0.78, 0.64)).toBeLessThan(1.25); });
  it('[A200] a coat, belt, badge, gloves and goggles made of few parts, with no broken numbers in their shapes', () => {
    const pieces = build(THREE); const names = pieces.map((p) => p.object.name); for (const n of ['Outfit_Scientist', 'Outfit_Badge', 'Outfit_Vials', 'Outfit_Goggles', 'Outfit_Glove_L', 'Outfit_Glove_R']) expect(names).toContain(n);
    let meshes = 0; for (const p of pieces) p.object.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; meshes++; const a = m.geometry.getAttribute('position').array; for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) throw new Error(`${m.name}: broken point ${i}`); });
    expect(meshes).toBeLessThan(75);
  });
});

describe('[A200] references', () => {
  class Fake implements LLMProvider { readonly id = 'fake'; readonly model = 'f'; readonly supportsStreaming = true; readonly supportsVision = false; calls: CompletionRequest[] = []; configured() { return { ok: true }; } label() { return 'fake'; } async complete(r: CompletionRequest) { this.calls.push(r); return '# x'; } async stream(r: CompletionRequest, _s: AbortSignal, on: (t: string) => void) { this.calls.push(r); on('# Black Holes\nLight stays in. [1]'); return ''; } }
  const looked: string[] = []; const lib: ResearchProvider = { id: 'wikipedia', configured: () => ({ ok: true }), search: async (q) => { looked.push(q); return [{ id: 1, title: 'Black hole', url: 'https://en.wikipedia.org/wiki/Black_hole', snippet: 'A black hole is …', provider: 'wikipedia', retrievedAt: new Date().toISOString() }] as never; } };
  const cfg = readConfig({ LLM_PROVIDER: 'openai', OPENAI_API_KEY: 'k' } as NodeJS.ProcessEnv);
  const ask = (mode: string, ...t: string[]) => ChatRequestSchema.parse({ messages: user(...t), mode });
  it('[A200] scientist mode looks sources up for a real question without being asked, once per subject, and gives the board more room; other modes do not', async () => {
    const p = new Fake(); const b = new BrainService(cfg, p, null, null, lib); const s = () => new AbortController().signal;
    const events: StreamEvent[] = []; await b.handle(ask('scientist', 'deep dive in black holes'), s(), (e) => events.push(e)); expect(looked).toEqual([expect.stringMatching(/^black holes$/i)]); expect(events.some((e) => e.type === 'sources' && e.sources.length === 1)).toBe(true); expect(p.calls[0].maxTokens).toBeGreaterThanOrEqual(2600);
    await b.handle(ask('scientist', 'deep dive in black holes'), s(), () => undefined); expect(looked).toHaveLength(1);
    await b.handle(ask('scientist', 'thanks!'), s(), () => undefined); await b.handle(ask('default', 'what is a black hole?'), s(), () => undefined); expect(looked).toHaveLength(1);
  });
});
