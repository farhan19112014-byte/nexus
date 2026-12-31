/** The two moments of the film that are drawn as pages of a Korean webcomic: the notifications come, and he puts them to sleep. */
import { FALL, type Sheet } from '../../scientist/cutscene/panels';
import { ALARM_AT, CUT, QUIET_AT } from './script';
const [A, B, C] = FALL.panels; const left = { at: [0.095, 0.37, 0.07, -0.12], atTall: [0.2, 0.195, 0.05, -0.12] } satisfies Partial<typeof A>;
export const ALARM: Sheet = {
  id: 'alarm', length: CUT.alarm, at: ALARM_AT, panels: [
    { ...A, ...left, sfx: ['띠링!', 'PING!'], tint: '#ff5a6a' },
    { ...B, sfx: ['띠링띠링!', 'PING PING!'], at: [0.86, 0.35, 0.075, -0.08], tint: '#ffd23f', focus: [0.5, 0.55], say: ['LOOK AT ME! NOW!', [0.8, 0.1], [0.68, 0.285]] },
    { ...C, sfx: ['쾅!', 'BOOM!'], at: [0.18, 0.65, 0.12, -0.1], atTall: [0.28, 0.57, 0.09, -0.1], tint: '#ffd23f', across: false, focus: [0.55, 0.6] },
  ],
  burst: [{ sfx: ['띠리링!!', '99+ NEW!'], wide: [0.21, 0.27, 0.13, -0.14], tall: [0.42, 0.15, 0.2, -0.12], tint: '#ffd23f', at: 0.06 }, { sfx: ['두근 두근', 'RUN!!'], wide: [0.83, 0.83, 0.07, 0.08], tall: [0.62, 0.88, 0.12, 0.08], tint: '#7de8ff', at: 0.6 }],
};
export const QUIET: Sheet = {
  id: 'quiet', length: CUT.quiet, at: QUIET_AT, panels: [
    { ...A, ...left, sfx: ['깜깜...', 'SO DARK'], tint: '#9fb4ff' },
    { ...B, sfx: ['번뜩!', 'AHA!'], at: [0.88, 0.345, 0.085, 0.1], tint: '#ff5a9a', say: ['ONE THING AT A TIME!', [0.57, 0.1], [0.35, 0.29], true] },
    { ...C, sfx: ['딸깍!', 'CLICK'], at: [0.17, 0.66, 0.1, -0.1], atTall: [0.28, 0.58, 0.075, -0.1], tint: '#ffd23f', across: true, focus: [0.6, 0.5] },
  ],
  burst: [{ sfx: ['쿨쿨...', 'GOOD NIGHT!'], wide: [0.8, 0.22, 0.12, -0.1], tall: [0.5, 0.15, 0.2, -0.1], tint: '#9fd0ff', at: 0.08 }],
};
