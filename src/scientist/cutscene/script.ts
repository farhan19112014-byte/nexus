/**
 * The film of a deep dive as a list of cuts, without drawing: what is shown, for how long, and what is said. The pictures
 * are in director.ts, the comic page in panels.ts, the sound in ../flight.ts.
 */
export type CutId = 'walk' | 'boots' | 'door' | 'cockpit' | 'liftoff' | 'flyby' | 'jump' | 'jolt' | 'bolts' | 'wrestle' | 'eyes' | 'panels' | 'fall' | 'burn' | 'crash' | 'black' | 'floor' | 'blink' | 'rise' | 'see' | 'notice' | 'clean' | 'wheel' | 'ready';
/** seconds */
export const CUT: Record<CutId, number> = {
  walk: 2.5, boots: 1, door: 1.9, cockpit: 1.7, liftoff: 2.4,   // on the launch pad, at night
  flyby: 1.8, jump: 1.6,                                         // past the Earth, and away
  jolt: 1.3, bolts: 1.4, wrestle: 1.4, eyes: 0.8,                // the storm
  panels: 5,                                                     // the fall, as a page of a comic
  fall: 1.3, burn: 1.3, crash: 1.1, black: 0.8,                  // down, on fire
  floor: 2.2, blink: 1.5, rise: 2.9,                             // he wakes up on the floor of the cabin
  see: 1.7, notice: 1.2, clean: 3.8,                             // they are there; and his white coat is not white any more
  wheel: 2.3, ready: 4,                                          // the whiteboard
};
const all = Object.keys(CUT) as CutId[];
/** the whole film from the lab; from one place to the next only the flight */
export const FULL: CutId[] = all;
export const SHORT: CutId[] = ['flyby', 'jump', 'jolt', 'bolts', 'fall', 'burn', 'crash'];
export type Film = 'full' | 'short';
export const cutsOf = (f: Film) => (f === 'full' ? FULL : SHORT);
export const lengthOf = (f: Film) => cutsOf(f).reduce((n, c) => n + CUT[c], 0);
export const startOf = (f: Film, id: CutId) => { let t = 0; for (const c of cutsOf(f)) { if (c === id) return t; t += CUT[c]; } return -1; };
/** the cut at `t` seconds, how long it has been on, and how far through it is (0–1); null after the end */
export function cutAt(f: Film, t: number): { id: CutId; s: number; u: number } | null {
  let a = 0; for (const id of cutsOf(f)) { if (t < a + CUT[id]) { const s = Math.max(0, t - a); return { id, s, u: s / CUT[id] }; } a += CUT[id]; } return null;
}
/** what he says, and where the bubble stands (per cent from the left and the top) */
export const SAYS: Partial<Record<CutId, [string, number, number]>> = { door: ['Goggles on. Let’s go!', 64, 20], jump: ['Here we go!', 42, 24], jolt: ['Uh-oh.', 66, 22], wrestle: ['Hold on tight!', 8, 20], blink: ['…ow. My head.', 60, 62], see: ['We made it!', 58, 24], notice: ['Oh no. My coat!', 70, 18], ready: ['Right. Let me show you.', 38, 30] };
/** the ship's warning is on */
export const WARNS: CutId[] = ['jolt', 'bolts', 'wrestle', 'eyes'];
/** 0–1: how hard the picture shakes */
export function shake(id: CutId, u: number): number {
  const hit = (at: number, k: number, d = 6) => (u < at ? 0 : k * Math.exp(-(u - at) * d));
  switch (id) {
    case 'liftoff': return 0.15 + 0.45 * Math.sin(Math.min(1, u * 1.6) * Math.PI); case 'jump': return 0.1 + 0.25 * u; case 'jolt': return 0.15 + hit(0.12, 0.85, 4);
    case 'bolts': return 0.2 + hit(0.3, 0.6); case 'wrestle': return 0.4 + hit(0.55, 0.5); case 'eyes': return 0.3; case 'fall': return 0.25; case 'burn': return 0.5; case 'crash': return hit(0.42, 1, 3.4); default: return 0;
  }
}
/** when lightning strikes in a cut (0–1); strikes are always more than a second apart, never a flicker */
export const BOLT: Partial<Record<CutId, number>> = { jolt: 0.12, bolts: 0.3, wrestle: 0.55 };
/** the shield through the storm, in per cent */
export const shield = (id: CutId, u: number) => { const s = (a: number, b: number, at: number) => Math.round(a + (b - a) * Math.max(0, Math.min(1, (u - at) / 0.25))); return id === 'jolt' ? s(100, 78, 0.12) : id === 'bolts' ? s(78, 46, 0.3) : id === 'wrestle' ? s(46, 12, 0.55) : s(12, 0, 0.1); };
/** how he cleans his coat: from–to (seconds into `clean`), which hand, and where the palm goes on his chest (x = his left, y = up) */
export const STROKES: { from: number; to: number; hand: 'L' | 'R'; a: [number, number]; b: [number, number] }[] = [
  { from: 0.3, to: 0.6, hand: 'R', a: [0.3, 0.72], b: [0.36, 0.3] }, { from: 0.74, to: 1.0, hand: 'R', a: [0.1, 0.62], b: [0.16, 0.2] },
  { from: 1.2, to: 1.48, hand: 'L', a: [-0.3, 0.72], b: [-0.36, 0.34] }, { from: 1.6, to: 1.84, hand: 'L', a: [-0.1, 0.62], b: [-0.14, 0.22] },
];
/** the sleeves are brushed, and then the skirt is shaken out */
export const SLEEVES: [number, number][] = [[2.05, 2.35], [2.55, 2.85]]; export const SHAKE: [number, number] = [3.0, 3.6];
/** the panels of the comic page: when each one lands (seconds into `panels`) */
export const PANEL_AT = [0, 0.75, 1.5, 2.65];
