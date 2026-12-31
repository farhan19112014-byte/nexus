/** The film of NEXUS going into his own mind as a list of cuts, without drawing (the pictures are in director.ts, the comic pages in pages.ts, the sound in sound.ts). */
export type CutId = 'think' | 'idea' | 'lift' | 'through' | 'wonder' | 'glide' | 'ping' | 'alarm' | 'run' | 'swarm' | 'out' | 'quiet' | 'relight' | 'arrive';
/** seconds */
export const CUT: Record<CutId, number> = {
  think: 2.4, idea: 1.9, lift: 1.7, through: 1.7,   // he thinks, a bright idea comes, and it takes him along
  wonder: 2.8, glide: 2.4, ping: 2.3,               // it is beautiful in there, until somebody wants something
  alarm: 4.4,                                       // a page of a comic: the notifications
  run: 2.6, swarm: 2.3, out: 1.9,                   // they want him to look, and the idea goes out
  quiet: 5.2,                                       // a page of a comic: one thing at a time
  relight: 2.8, arrive: 3,
};
export type Film = 'full' | 'short';
export const FULL = Object.keys(CUT) as CutId[];
/** from one place to the next: only the flight */
export const SHORT: CutId[] = ['glide', 'arrive'];
export const cutsOf = (f: Film) => (f === 'full' ? FULL : SHORT);
export const lengthOf = (f: Film) => cutsOf(f).reduce((n, c) => n + CUT[c], 0);
export const startOf = (f: Film, id: CutId) => { let t = 0; for (const c of cutsOf(f)) { if (c === id) return t; t += CUT[c]; } return -1; };
/** the cut at `t` seconds, how long it has been on, and how far through it is (0–1); null after the end */
export function cutAt(f: Film, t: number): { id: CutId; s: number; u: number } | null {
  let a = 0; for (const id of cutsOf(f)) { if (t < a + CUT[id]) { const s = Math.max(0, t - a); return { id, s, u: s / CUT[id] }; } a += CUT[id]; } return null;
}
/** what is said, and where the bubble stands (per cent from the left and the top); `ping` = the notifications say it */
export const SAYS: Partial<Record<CutId, [string, number, number, 'ping'?]>> = { think: ['Hmm… let me think about that.', 7, 14], lift: ['Whoa! That’s a BIG idea!', 64, 56], wonder: ['So THIS is my mind? Wow!', 7, 13], ping: ['Just one little notification…', 7, 13], run: ['Not now! I’m THINKING!', 7, 13], out: ['My idea! It’s gone!', 57, 14], relight: ['Zzz… ping… zzz…', 62, 13, 'ping'], arrive: ['Where were we? Ah, yes!', 55, 14] };
/** when the panels of the two comic pages land, and the last one bursts over them (seconds into the cut) */
export const ALARM_AT = [0, 0.75, 1.45, 2.4], QUIET_AT = [0, 0.8, 1.6, 2.95];
/** seconds: the bulb comes on; the red dots arrive; the little ones land on the bulb; it goes out; it is on again */
export const ON = 0.55, DOTS = [0.4, 0.95, 1.3, 1.5, 1.65, 1.76, 1.86, 1.94], LANDS = [0.3, 0.6, 0.85, 1.05, 1.25, 1.45, 1.6, 1.75], DARK = 0.55, AGAIN = 0.6;
