/** The film of NEXUS going into the textbook as a list of cuts, without drawing (the pictures are in director.ts, the comic pages in pages.ts, the sound in sound.ts). */
export type CutId = 'cover' | 'open' | 'pull' | 'fall' | 'flat' | 'peel' | 'pop' | 'fly' | 'blank' | 'rub' | 'run' | 'hop' | 'smudge' | 'draw' | 'redraw' | 'world';
/** seconds */
export const CUT: Record<CutId, number> = {
  cover: 2.4, open: 1.5, pull: 1.5, fall: 1.8,   // the book takes him in
  flat: 1.8, peel: 1.9, pop: 1.3,                // as a drawing first
  fly: 2.6, blank: 2,                            // on a paper plane, until the page turns white behind him
  rub: 4.4,                                      // a page of a comic: the eraser
  run: 2.6, hop: 2.3, smudge: 1.9,               // it takes him for a scribble
  draw: 5.2,                                     // a page of a comic: nothing left, and a pencil
  redraw: 2.7, world: 3,                         // the colours come back
};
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
/** what is said, and where the bubble stands (per cent from the left and the top); `rub` = the eraser says it */
export const SAYS: Partial<Record<CutId, [string, number, number, 'rub'?]>> = { cover: ['Why only read it? Come inside!', 60, 17], pull: ['Whoaaa!', 66, 22], peel: ['Umm… am I a drawing?', 60, 22], fly: ['Best lesson EVER!', 7, 13], blank: ['Who is rubbing out my page?!', 54, 13], run: ['I am NOT a scribble!', 7, 13], smudge: ['My plane! MY PLANE!', 7, 14], redraw: ['Ooh! A moustache!', 60, 13, 'rub'], world: ['Welcome to page one!', 56, 14] };
/** when the pages of the world stand up (seconds into `world`), from the back to the front */
export const RISE = [0.1, 0.4, 0.7, 1];
/** when he is round again (0–1 of `pop`) */
export const POP = 0.52;
/** when the panels of the two comic pages land, and the last one bursts over them (seconds into the cut) */
export const RUB_AT = [0, 0.75, 1.45, 2.4], DRAW_AT = [0, 0.8, 1.6, 2.95];
/** seconds: the white comes; the eraser lands, left and right; the plane is gone; the pencil touches the page */
export const WHITE = 0.55, HOPS = [0.35, 0.95, 1.55, 2.12], GONE = 1.3, TOUCH = 0.55;
