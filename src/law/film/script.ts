/** The film of NEXUS going into the hidden archive as a list of cuts, without drawing (the pictures are in director.ts, the comic pages in pages.ts, the sound in sound.ts). */
export type CutId = 'library' | 'wall' | 'reveal' | 'ride' | 'grab' | 'rise' | 'run' | 'snare' | 'fly' | 'stamp' | 'tidy' | 'order' | 'arrive';
/** seconds */
export const CUT: Record<CutId, number> = {
  library: 2.6, wall: 2.2, reveal: 3,     // one little book, and the wall is a door
  ride: 2.8, grab: 2.2,                   // after the case file, which has wings
  rise: 4.4,                              // a page of a comic: the paperwork wakes up
  run: 2.6, snare: 2.4, fly: 2.2,         // it wants signatures
  stamp: 5.2,                             // a page of a comic: swallowed, and the stamp
  tidy: 2.9, order: 2.1, arrive: 3,       // a wig, a gavel, and the place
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
/** what is said, and where the bubble stands (per cent from the left and the top); `judge` = a voice from the bench */
export const SAYS: Partial<Record<CutId, [string, number, number, 'judge'?]>> = { library: ['Just one little law book…', 54, 13], reveal: ['Whoa. Every law EVER!', 7, 13], ride: ['Come back, case file!', 7, 13], grab: ['Got you! …oh no.', 56, 14], run: ['I only wanted ONE page!', 7, 13], fly: ['Objection! OBJECTIOOON!', 7, 14], tidy: ['…how do I look?', 55, 14], order: ['ORDER! ORDER!', 57, 13, 'judge'], arrive: ['The case is open!', 55, 14] };
/** when the panels of the two comic pages land, and the last one bursts over them (seconds into the cut) */
export const RISE_AT = [0, 0.75, 1.45, 2.4], STAMP_AT = [0, 0.8, 1.6, 2.95];
/** seconds: the book gives way; the wall opens; the file flies past; he holds it; the first sheet falls; the wig lands; the gavel falls */
export const CLICK = 1.75, OPEN = [0.45, 1.7] as const, PASS = 1.25, HOLD = 0.75, SHEET = 1.25, WIG = 1.0, GAVEL = [0.35, 0.72, 1.09];
