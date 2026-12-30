/** The two moments of the film that are drawn as pages of a Korean webcomic: the guard comes down on him, and he is caught. */
import { FALL, type Sheet } from '../../scientist/cutscene/panels';
import { CAUGHT_AT, CUT, ROAR_AT } from './script';
const [A, B, C] = FALL.panels;
export const ROAR: Sheet = {
  id: 'roar', length: CUT.roar, at: ROAR_AT, panels: [
    { ...A, sfx: ['두근!', 'BA-DUMP'], at: [0.095, 0.37, 0.07, -0.12], atTall: [0.2, 0.195, 0.05, -0.12], tint: '#ff6b81' },
    { ...B, sfx: ['크아앙!', 'ROAR!'], at: [0.6, 0.345, 0.088, -0.1], tint: '#ff3b30', focus: [0.55, 0.5], say: ['HALT! A GERM!', [0.79, 0.11], [0.7, 0.285]] },
    { ...C, sfx: ['쿠웅!', 'SLAM!'], at: [0.8, 0.65, 0.12, 0.1], atTall: [0.7, 0.57, 0.075, 0.1], tint: '#ffd23f', across: false, focus: [0.62, 0.62] },
  ],
  burst: [{ sfx: ['쾅!!', 'CRASH!'], wide: [0.2, 0.27, 0.15, -0.14], tall: [0.36, 0.17, 0.26, -0.14], tint: '#ff3b30', at: 0.06 }, { sfx: ['두근 두근', 'RUN!!'], wide: [0.83, 0.83, 0.07, 0.08], tall: [0.62, 0.86, 0.12, 0.08], tint: '#ffd23f', at: 0.6 }],
};
export const CAUGHT: Sheet = {
  id: 'caught', length: CUT.caught, at: CAUGHT_AT, panels: [
    { ...A, sfx: ['콰직!', 'CRUNCH'], at: [0.095, 0.37, 0.07, -0.12], atTall: [0.2, 0.195, 0.05, -0.12], tint: '#ffd23f' },
    { ...B, sfx: ['쩌적', 'CRACK'], at: [0.88, 0.345, 0.085, 0.1], tint: '#6fe8ff', say: ['NOT THE GLASS!', [0.56, 0.115], [0.33, 0.3], true] },
    { ...C, sfx: ['꿀꺽', 'GULP...'], at: [0.17, 0.66, 0.11, -0.1], atTall: [0.28, 0.58, 0.075, -0.1], tint: '#ff8ad4', across: false, focus: [0.62, 0.5] },
  ],
  burst: [{ sfx: ['번쩍!!', 'FLASH!'], wide: [0.78, 0.25, 0.13, -0.12], tall: [0.5, 0.16, 0.23, -0.12], tint: '#4dffe6', at: 0.08 }],
};
