/** The film of NEXUS going into the computer as a list of cuts, without drawing (the pictures are in director.ts, the comic pages in pages.ts, the sound in sound.ts). */
export type CutId = 'den' | 'scan' | 'wire' | 'ride' | 'dark' | 'eyes' | 'screech' | 'run' | 'twist' | 'leap' | 'patch' | 'fixed' | 'rebuild' | 'arrive';
/** seconds */
export const CUT: Record<CutId, number> = {
  den: 2.7, scan: 2.1, wire: 1.9,     // something eats his code; he goes in after it, as light
  ride: 2.7, dark: 1.9, eyes: 1.9,    // it is a wild ride, until the lights go out
  screech: 4.4,                       // a page of a comic: the bug
  run: 2.7, twist: 2.4, leap: 2.4,    // it eats the road he is on
  patch: 5.2,                         // a page of a comic: the end of the road, and the patch
  fixed: 2.8, rebuild: 1.9, arrive: 3,
};
export type Film = 'full' | 'short';
export const FULL = Object.keys(CUT) as CutId[];
/** from one place to the next: only the ride */
export const SHORT: CutId[] = ['ride', 'arrive'];
export const cutsOf = (f: Film) => (f === 'full' ? FULL : SHORT);
export const lengthOf = (f: Film) => cutsOf(f).reduce((n, c) => n + CUT[c], 0);
export const startOf = (f: Film, id: CutId) => { let t = 0; for (const c of cutsOf(f)) { if (c === id) return t; t += CUT[c]; } return -1; };
/** the cut at `t` seconds, how long it has been on, and how far through it is (0–1); null after the end */
export function cutAt(f: Film, t: number): { id: CutId; s: number; u: number } | null {
  let a = 0; for (const id of cutsOf(f)) { if (t < a + CUT[id]) { const s = Math.max(0, t - a); return { id, s, u: s / CUT[id] }; } a += CUT[id]; } return null;
}
/** what is said, and where the bubble stands (per cent from the left and the top); `bug` = the bug says it */
export const SAYS: Partial<Record<CutId, [string, number, number, 'bug'?]>> = { den: ['Hey! Something is eating my code!', 50, 13], ride: ['I’m made of LIGHT! Woohoo!', 56, 14], dark: ['…who turned off the lights?', 56, 15], run: ['That is a REAL bug!', 7, 13], leap: ['No road! NO ROAD!', 8, 14], fixed: ['Oh. I was just… hungry.', 55, 14, 'bug'], rebuild: ['Bug fixed. Ticket closed!', 7, 13], arrive: ['And now, let’s look closer.', 55, 14] };
/** when the panels of the two comic pages land, and the last one bursts over them (seconds into the cut) */
export const SCREECH_AT = [0, 0.75, 1.45, 2.4], PATCH_AT = [0, 0.8, 1.6, 2.95];
/** seconds: the laser runs down him; the board slides under his feet; the blocks go dark; the eyes open; he jumps and lands; it is small and kind */
export const SWEEP = [0.35, 1.45] as const, CATCH = 1.05, OFF = [0.35, 0.7, 1.05, 1.4], OPEN = [0.35, 0.47, 0.56, 0.66, 0.74, 0.82, 1.15] as const, JUMP = 0.62, LAND = 1.98, SMALL = 0.5;
