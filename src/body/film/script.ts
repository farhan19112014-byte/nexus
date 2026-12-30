/** The film of NEXUS going into the body as a list of cuts, without drawing (the pictures are in director.ts, the comic pages in pages.ts, the sound in sound.ts). */
export type CutId = 'clinic' | 'board' | 'shrink' | 'dive' | 'stream' | 'dark' | 'eyes' | 'roar' | 'run' | 'weave' | 'boost' | 'caught' | 'pass' | 'launch' | 'arrive';
/** seconds */
export const CUT: Record<CutId, number> = {
  clinic: 2.2, board: 1.7, shrink: 2, dive: 1.4,   // small, and in
  stream: 2.3, dark: 1.9, eyes: 1.9,               // it is lovely, until it is not
  roar: 4.4,                                       // a page of a comic: the guard
  run: 2.6, weave: 2.2, boost: 2.1,                // for his life
  caught: 5.2,                                     // a page of a comic: caught, and the pass
  pass: 2.5, launch: 1.7, arrive: 3,               // a misunderstanding, and a push
};
export type Film = 'full' | 'short';
export const FULL = Object.keys(CUT) as CutId[];
/** from one organ to the next: only the ride */
export const SHORT: CutId[] = ['stream', 'arrive'];
export const cutsOf = (f: Film) => (f === 'full' ? FULL : SHORT);
export const lengthOf = (f: Film) => cutsOf(f).reduce((n, c) => n + CUT[c], 0);
export const startOf = (f: Film, id: CutId) => { let t = 0; for (const c of cutsOf(f)) { if (c === id) return t; t += CUT[c]; } return -1; };
/** the cut at `t` seconds, how long it has been on, and how far through it is (0–1); null after the end */
export function cutAt(f: Film, t: number): { id: CutId; s: number; u: number } | null {
  let a = 0; for (const id of cutsOf(f)) { if (t < a + CUT[id]) { const s = Math.max(0, t - a); return { id, s, u: s / CUT[id] }; } a += CUT[id]; } return null;
}
/** what is said, and where the bubble stands (per cent from the left and the top); `guard` = the white blood cell says it. On the comic pages it is drawn into the panels */
export const SAYS: Partial<Record<CutId, [string, number, number, 'guard'?]>> = { clinic: ['Let’s look from the inside!', 54, 15], shrink: ['Going down…', 60, 20], stream: ['Wow. This is blood!', 58, 15], dark: ['…why is it so dark?', 57, 16], run: ['I’m not a germ! I’m a robot!', 7, 13], boost: ['FULL POWER!', 60, 15], pass: ['Oh. A visitor! …Sorry.', 56, 13, 'guard'], launch: ['Let me give you a push!', 7, 13, 'guard'], arrive: ['Best. Taxi. Ever.', 57, 14] };
/** when the panels of the two comic pages land, and the last one bursts over them (seconds into the cut) */
export const ROAR_AT = [0, 0.75, 1.45, 2.4], CAUGHT_AT = [0, 0.8, 1.6, 2.95];
/** seconds: the eyes open; the guard has pushed him */
export const OPEN = 0.55, PUSH = 0.85;
/** the heart beats faster and faster (seconds into the cut) */
export const BEATS: Partial<Record<CutId, number[]>> = { stream: [0.25, 1.1, 1.95], dark: [0.5, 1.25], eyes: [0.05, 0.6, 1.05, 1.4, 1.7], arrive: [0.5, 1.35, 2.2] };
