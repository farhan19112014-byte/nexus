/** The film of NEXUS going into the body as a list of cuts, without drawing (the pictures are in director.ts, the sound in sound.ts). */
export type CutId = 'clinic' | 'board' | 'shrink' | 'dive' | 'stream' | 'spot' | 'chase' | 'pass' | 'arrive';
/** seconds */
export const CUT: Record<CutId, number> = { clinic: 2.5, board: 1.9, shrink: 2.1, dive: 1.5, stream: 2.6, spot: 2.4, chase: 3.4, pass: 2.9, arrive: 3 };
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
/** what is said, and where the bubble stands (per cent from the left and the top); `guard` = the white blood cell says it */
export const SAYS: Partial<Record<CutId, [string, number, number, 'guard'?]>> = { clinic: ['Let’s look from the inside!', 54, 15], shrink: ['Going down…', 60, 20], stream: ['Wow. This is blood!', 58, 15], spot: ['HALT! A germ!', 13, 14, 'guard'], chase: ['I’m not a germ! I’m a robot!', 7, 13], pass: ['Oh. A visitor! Carry on.', 58, 14, 'guard'], arrive: ['Here we are!', 57, 14] };
/** seconds into `pass` when the card is shown, and when the guard has read it */
export const CARD = 0.45, READ = 1.25;
