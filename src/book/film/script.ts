/** The film of NEXUS going into the textbook as a list of cuts, without drawing (the pictures are in director.ts, the sound in sound.ts). */
export type CutId = 'cover' | 'open' | 'pull' | 'fall' | 'flat' | 'peel' | 'pop' | 'world';
/** seconds */
export const CUT: Record<CutId, number> = { cover: 2.6, open: 1.8, pull: 1.7, fall: 2.3, flat: 2.1, peel: 2.3, pop: 1.4, world: 3.2 };
export type Film = 'full' | 'short';
export const FULL = Object.keys(CUT) as CutId[];
/** from one topic to the next: through the pages, and the new world stands up */
export const SHORT: CutId[] = ['fall', 'world'];
export const cutsOf = (f: Film) => (f === 'full' ? FULL : SHORT);
export const lengthOf = (f: Film) => cutsOf(f).reduce((n, c) => n + CUT[c], 0);
export const startOf = (f: Film, id: CutId) => { let t = 0; for (const c of cutsOf(f)) { if (c === id) return t; t += CUT[c]; } return -1; };
/** the cut at `t` seconds, how long it has been on, and how far through it is (0–1); null after the end */
export function cutAt(f: Film, t: number): { id: CutId; s: number; u: number } | null {
  let a = 0; for (const id of cutsOf(f)) { if (t < a + CUT[id]) { const s = Math.max(0, t - a); return { id, s, u: s / CUT[id] }; } a += CUT[id]; } return null;
}
/** what he says, and where the bubble stands (per cent from the left and the top) */
export const SAYS: Partial<Record<CutId, [string, number, number]>> = { cover: ['Why only read it? Come inside!', 60, 17], pull: ['Whoaaa!', 66, 22], peel: ['Umm… am I a drawing?', 60, 22], world: ['Welcome to page one!', 56, 14] };
/** when the pages of the world stand up (seconds into `world`), from the back to the front */
export const RISE = [0.1, 0.4, 0.7, 1];
/** when he is round again (0–1 of `pop`) */
export const POP = 0.52;
