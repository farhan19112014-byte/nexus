/** The two moments of the film that are drawn as pages of a Korean webcomic: the paperwork wakes up, and it is stamped. */
import { FALL, type Sheet } from '../../scientist/cutscene/panels';
import { CUT, RISE_AT, STAMP_AT } from './script';
const [A, B, C] = FALL.panels; const left = { at: [0.095, 0.37, 0.07, -0.12], atTall: [0.2, 0.195, 0.05, -0.12] } satisfies Partial<typeof A>;
export const RISE: Sheet = {
  id: 'rise', length: CUT.rise, at: RISE_AT, panels: [
    { ...A, ...left, sfx: ['팔랑...', 'FLUTTER'], tint: '#ffe08a' },
    { ...B, sfx: ['우르르!', 'RUMBLE!'], at: [0.86, 0.345, 0.08, -0.1], tint: '#ffb52e', focus: [0.5, 0.55] },
    { ...C, sfx: ['크아앙!', 'ROAR!'], at: [0.16, 0.65, 0.1, -0.1], atTall: [0.3, 0.57, 0.07, -0.1], tint: '#ff3b4a', across: false, focus: [0.6, 0.55], say: ['SIGN HERE! AND HERE!', [0.72, 0.565], [0.6, 0.93]] },
  ],
  burst: [{ sfx: ['콰르르!!', 'AVALANCHE!'], wide: [0.22, 0.27, 0.13, -0.14], tall: [0.42, 0.15, 0.2, -0.12], tint: '#ff3b4a', at: 0.06 }, { sfx: ['두근 두근', 'RUN!!'], wide: [0.83, 0.83, 0.07, 0.08], tall: [0.62, 0.88, 0.12, 0.08], tint: '#ffd23f', at: 0.6 }],
};
export const STAMP: Sheet = {
  id: 'stamp', length: CUT.stamp, at: STAMP_AT, panels: [
    { ...A, ...left, sfx: ['꿀꺽!', 'GULP'], tint: '#ff8ad4' },
    { ...B, sfx: ['번뜩!', 'AHA!'], at: [0.88, 0.345, 0.085, 0.1], tint: '#ffd23f', say: ['PAPERWORK? I FILE IT!', [0.57, 0.1], [0.35, 0.29], true] },
    { ...C, sfx: ['휘익!', 'SWOOSH'], at: [0.17, 0.66, 0.1, -0.1], atTall: [0.28, 0.58, 0.075, -0.1], tint: '#7dffb0', across: true, focus: [0.6, 0.5] },
  ],
  burst: [{ sfx: ['쾅!!', 'FILED!'], wide: [0.82, 0.24, 0.16, -0.12], tall: [0.5, 0.16, 0.26, -0.12], tint: '#ff3b4a', at: 0.08 }],
};
