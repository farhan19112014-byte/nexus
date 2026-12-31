/** The two moments of the film that are drawn as pages of a Korean webcomic: the eraser comes, and it gets a face. */
import { FALL, type Sheet } from '../../scientist/cutscene/panels';
import { CUT, DRAW_AT, RUB_AT } from './script';
const [A, B, C] = FALL.panels; const left = { at: [0.095, 0.37, 0.07, -0.12], atTall: [0.2, 0.195, 0.05, -0.12] } satisfies Partial<typeof A>;
export const RUB: Sheet = {
  id: 'rub', length: CUT.rub, at: RUB_AT, panels: [
    { ...A, ...left, sfx: ['툭...', 'PLOP'], tint: '#ff8ac0' },
    { ...B, sfx: ['쓱싹쓱싹!', 'RUB RUB RUB'], at: [0.84, 0.345, 0.072, -0.08], tint: '#ff5a9a', focus: [0.5, 0.55], say: ['A SCRIBBLE! RUB IT OUT!', [0.77, 0.1], [0.66, 0.285]] },
    { ...C, sfx: ['쾅!', 'SLAM!'], at: [0.18, 0.65, 0.12, -0.1], atTall: [0.28, 0.57, 0.09, -0.1], tint: '#ffd23f', across: false, focus: [0.55, 0.6] },
  ],
  burst: [{ sfx: ['크아앙!!', 'THE ERASER!'], wide: [0.22, 0.27, 0.13, -0.14], tall: [0.42, 0.15, 0.2, -0.12], tint: '#ff3b7a', at: 0.06 }, { sfx: ['두근 두근', 'RUN!!'], wide: [0.83, 0.83, 0.07, 0.08], tall: [0.62, 0.88, 0.12, 0.08], tint: '#ffd23f', at: 0.6 }],
};
export const DRAW: Sheet = {
  id: 'draw', length: CUT.draw, at: DRAW_AT, panels: [
    { ...A, ...left, sfx: ['싹...', 'ALL GONE'], tint: '#9fb4d8' },
    { ...B, sfx: ['번뜩!', 'AHA!'], at: [0.88, 0.345, 0.085, 0.1], tint: '#ff5a9a', say: ['THEN I DRAW IT BETTER!', [0.57, 0.1], [0.35, 0.29], true] },
    { ...C, sfx: ['휘익!', 'SWOOSH'], at: [0.17, 0.66, 0.1, -0.1], atTall: [0.28, 0.58, 0.075, -0.1], tint: '#7dffb0', across: true, focus: [0.6, 0.5] },
  ],
  burst: [{ sfx: ['짠!!', 'TA-DA!'], wide: [0.83, 0.24, 0.15, -0.12], tall: [0.5, 0.16, 0.26, -0.12], tint: '#ffd23f', at: 0.08 }],
};
