/** The two moments of the film that are drawn as pages of a Korean webcomic: the bug bites into the road, and the patch lands. */
import { FALL, type Sheet } from '../../scientist/cutscene/panels';
import { CUT, PATCH_AT, SCREECH_AT } from './script';
const [A, B, C] = FALL.panels; const left = { at: [0.095, 0.37, 0.07, -0.12], atTall: [0.2, 0.195, 0.05, -0.12] } satisfies Partial<typeof A>;
export const SCREECH: Sheet = {
  id: 'screech', length: CUT.screech, at: SCREECH_AT, panels: [
    { ...A, ...left, sfx: ['두근!', 'BA-DUMP'], tint: '#ff6bd0' },
    { ...B, sfx: ['끼이익!', 'SCREECH!'], at: [0.87, 0.35, 0.075, -0.1], tint: '#ff2d6a', focus: [0.55, 0.5], say: ['YUM! FRESH CODE!', [0.79, 0.095], [0.68, 0.285]] },
    { ...C, sfx: ['와그작!', 'CRUNCH!'], at: [0.8, 0.65, 0.105, 0.1], atTall: [0.68, 0.57, 0.07, 0.1], tint: '#ffd23f', across: false, focus: [0.45, 0.6] },
  ],
  burst: [{ sfx: ['쾅!!', 'CRASH!'], wide: [0.2, 0.27, 0.15, -0.14], tall: [0.36, 0.17, 0.26, -0.14], tint: '#ff2d6a', at: 0.06 }, { sfx: ['두근 두근', 'RUN!!'], wide: [0.83, 0.83, 0.07, 0.08], tall: [0.62, 0.86, 0.12, 0.08], tint: '#ffd23f', at: 0.6 }],
};
export const PATCH: Sheet = {
  id: 'patch', length: CUT.patch, at: PATCH_AT, panels: [
    { ...A, ...left, sfx: ['쩌적!', 'CRACK'], tint: '#6fe8ff' },
    { ...B, sfx: ['번뜩!', 'AHA!'], at: [0.88, 0.345, 0.085, 0.1], tint: '#ffd23f', say: ['EVERY BUG HAS A FIX!', [0.56, 0.1], [0.35, 0.29], true] },
    { ...C, sfx: ['휘익!', 'SWOOSH'], at: [0.17, 0.66, 0.1, -0.1], atTall: [0.28, 0.58, 0.075, -0.1], tint: '#7dffb0', across: true, focus: [0.6, 0.5] },
  ],
  burst: [{ sfx: ['찰싹!!', 'PATCHED!'], wide: [0.79, 0.25, 0.13, -0.12], tall: [0.5, 0.16, 0.23, -0.12], tint: '#7dffb0', at: 0.08 }],
};
