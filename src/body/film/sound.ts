/** The sound of the film, made on the spot (no files): the glass closes, the ring hums them small, a dive, the heart beats through the blood, the guard's siren and roar, a chime, and the organ. */
import { CARD, CUT, cutsOf, lengthOf, READ, startOf, type CutId, type Film } from './script';

/** Plays the whole film's sound from now on. Returns how to stop it. */
export function bodySound(volume: number, film: Film): () => void {
  try {
    const AC = (globalThis as unknown as { AudioContext?: typeof AudioContext }).AudioContext; if (!AC) return () => undefined;
    const ctx = new AC(); void ctx.resume?.(); const out = ctx.createGain(); out.gain.value = 0.5 * Math.max(0, Math.min(1, volume)); const lim = ctx.createDynamicsCompressor(); out.connect(lim).connect(ctx.destination);
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; const T = ctx.currentTime + 0.04; const has = (c: CutId) => cutsOf(film).includes(c), at = (c: CutId, s = 0) => T + startOf(film, c) + s;
    const tone = (when: number, f: number, dur: number, k: number, type: OscillatorType = 'sine', f2 = f, soft = 0.02) => { const a = ctx.createOscillator(), g = ctx.createGain(); a.type = type; a.frequency.setValueAtTime(f, when); if (f2 !== f) a.frequency.exponentialRampToValueAtTime(f2, when + dur * 0.85); g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(k, when + Math.min(soft, dur * 0.5)); g.gain.exponentialRampToValueAtTime(0.0001, when + dur); a.connect(g).connect(out); a.start(when); a.stop(when + dur + 0.05); };
    const puff = (when: number, dur: number, k: number, type: BiquadFilterType, f: number, f2 = f, attack = 0.01) => { const n = ctx.createBufferSource(); n.buffer = buf; n.loop = true; const F = ctx.createBiquadFilter(); F.type = type; F.Q.value = 0.9; F.frequency.setValueAtTime(f, when); F.frequency.exponentialRampToValueAtTime(f2, when + dur); const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(k, when + attack); g.gain.exponentialRampToValueAtTime(0.0001, when + dur); n.connect(F).connect(g).connect(out); n.start(when, Math.random()); n.stop(when + dur + 0.05); };
    const bell = (w: number, f: number, k = 0.08) => { tone(w, f, 1.2, k); tone(w, f * 2.01, 0.7, k * 0.4); }; const beat = (w: number, k = 0.7) => { tone(w, 74, 0.2, k, 'sine', 42); tone(w + 0.2, 62, 0.2, k * 0.7, 'sine', 38); }; const blub = (w: number) => tone(w, 260 + Math.random() * 240, 0.09, 0.05, 'sine', 700);
    if (has('clinic')) {
      [659, 988].forEach((f, i) => bell(at('clinic', 0.05 + i * 0.12), f, 0.05)); puff(at('clinic'), CUT.clinic, 0.03, 'lowpass', 300, 300, 0.4);
      puff(at('board', 0.38), 0.14, 0.4, 'lowpass', 500, 180); puff(at('board', 0.62), 0.3, 0.2, 'bandpass', 900, 2600, 0.2); tone(at('board', 0.82), 420, 0.1, 0.2, 'triangle', 190); bell(at('board', 1.05), 1175, 0.06);
      tone(at('shrink'), 90, 0.7, 0.14, 'triangle', 130); tone(at('shrink', 0.5), 1400, 1.5, 0.09, 'sine', 180, 0.2); tone(at('shrink', 0.5), 1407, 1.5, 0.07, 'triangle', 184, 0.2); for (let i = 0; i < 9; i++) bell(at('shrink', 0.6 + i * 0.13), 2093 * 0.89 ** i, 0.03);
      puff(at('dive'), CUT.dive, 0.5, 'bandpass', 400, 2400, 1.2); puff(at('dive', 1.35), 0.6, 0.6, 'lowpass', 1800, 240);
    }
    const under = (c: CutId) => { puff(at(c), CUT[c], 0.24, 'lowpass', 420, 320, 0.2); for (let i = 0; i < CUT[c] * 3; i++) blub(at(c, i * 0.33 + Math.random() * 0.2)); }; under('stream'); for (let i = 0; i < 3; i++) beat(at('stream', 0.25 + i * 0.86));
    if (has('spot')) {
      under('spot'); tone(at('spot', 0.05), 120, 0.7, 0.3, 'sawtooth', 58, 0.2); for (let i = 0; i < 5; i++) tone(at('spot', 0.5 + i * 0.36), i % 2 ? 620 : 830, 0.34, 0.07, 'square'); tone(at('spot', 1.1), 180, 0.5, 0.26, 'sawtooth', 110, 0.05);
      under('chase'); for (let i = 0; i < 9; i++) tone(at('chase', i * 0.37), i % 2 ? 620 : 830, 0.35, 0.05, 'square'); const run = [196, 233, 262, 233, 196, 233, 294, 262]; for (let i = 0; i < 21; i++) { tone(at('chase', i * 0.16), run[i % 8], 0.13, 0.12, 'triangle'); if (i % 2 === 0) tone(at('chase', i * 0.16), 82, 0.12, 0.3, 'sine', 50); }
      under('pass'); puff(at('pass'), 0.4, 0.35, 'bandpass', 1500, 400); [784, 1175].forEach((f, i) => bell(at('pass', CARD + i * 0.1), f, 0.08)); [523, 659, 784, 1047].forEach((f, i) => bell(at('pass', READ + 0.08 + i * 0.09), f, 0.07)); tone(at('pass', READ + 0.1), 150, 0.3, 0.16, 'triangle', 210);
    }
    puff(at('arrive'), 1.7, 0.3, 'bandpass', 1600, 300, 0.1); for (let i = 0; i < 3; i++) beat(at('arrive', 0.5 + i * 0.86), 0.4); [392, 523, 659, 784].forEach((f, i) => bell(at('arrive', 1.1 + i * 0.13), f, 0.08));
    const h = setTimeout(() => void ctx.close(), (lengthOf(film) + 2) * 1000); return () => { clearTimeout(h); const t = ctx.currentTime; out.gain.setTargetAtTime(0, t, 0.12); setTimeout(() => void ctx.close().catch(() => undefined), 700); };
  } catch { return () => undefined; }
}
