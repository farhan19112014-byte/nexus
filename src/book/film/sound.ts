/** The sound of the film, made on the spot (no files): the cover creaks, light rings, pages flutter, he falls, lands like a sheet of paper, pops, and the world stands up. */
import { CUT, cutsOf, lengthOf, POP, RISE, startOf, type CutId, type Film } from './script';

/** Plays the whole film's sound from now on. Returns how to stop it. */
export function bookSound(volume: number, film: Film): () => void {
  try {
    const AC = (globalThis as unknown as { AudioContext?: typeof AudioContext }).AudioContext; if (!AC) return () => undefined;
    const ctx = new AC(); void ctx.resume?.(); const out = ctx.createGain(); out.gain.value = 0.5 * Math.max(0, Math.min(1, volume)); const lim = ctx.createDynamicsCompressor(); out.connect(lim).connect(ctx.destination);
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; const T = ctx.currentTime + 0.04; const has = (c: CutId) => cutsOf(film).includes(c), at = (c: CutId, s = 0) => T + startOf(film, c) + s;
    const tone = (when: number, f: number, dur: number, k: number, type: OscillatorType = 'sine', f2 = f) => { const a = ctx.createOscillator(), g = ctx.createGain(); a.type = type; a.frequency.setValueAtTime(f, when); if (f2 !== f) a.frequency.exponentialRampToValueAtTime(f2, when + dur * 0.85); g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(k, when + Math.min(0.02, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, when + dur); a.connect(g).connect(out); a.start(when); a.stop(when + dur + 0.05); };
    const puff = (when: number, dur: number, k: number, type: BiquadFilterType, f: number, f2 = f, attack = 0.01) => { const n = ctx.createBufferSource(); n.buffer = buf; n.loop = true; const F = ctx.createBiquadFilter(); F.type = type; F.Q.value = 0.9; F.frequency.setValueAtTime(f, when); F.frequency.exponentialRampToValueAtTime(f2, when + dur); const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(k, when + attack); g.gain.exponentialRampToValueAtTime(0.0001, when + dur); n.connect(F).connect(g).connect(out); n.start(when, Math.random()); n.stop(when + dur + 0.05); };
    const flutter = (w: number, k = 0.25) => puff(w, 0.13, k, 'bandpass', 3200, 1300, 0.03); const bell = (w: number, f: number, k = 0.08) => { tone(w, f, 1.3, k); tone(w, f * 2.01, 0.8, k * 0.4); };
    if (has('cover')) {
      for (let i = 0; i < 6; i++) tone(at('cover', 1.75 + i * 0.13), 150 + i * 9, 0.1, 0.1, 'sawtooth', 120); puff(at('cover', 1.8), 1.2, 0.1, 'highpass', 2600, 5200, 0.8);
      [523, 659, 784, 1047, 1319].forEach((f, i) => bell(at('open', 0.1 + i * 0.11), f)); for (let i = 0; i < 8; i++) flutter(at('open', 0.5 + i * 0.14)); puff(at('open'), 1.8, 0.16, 'bandpass', 300, 1100, 1.4);
      puff(at('pull'), 1.65, 0.6, 'bandpass', 420, 2600, 1.3); tone(at('pull', 0.9), 240, 0.8, 0.14, 'sine', 920);
    }
    puff(at('fall'), CUT.fall, 0.42, 'bandpass', 900, 360, 0.15); for (let i = 0; i < 15; i++) flutter(at('fall', 0.06 + i * 0.15), 0.16); tone(at('fall', 0.1), 1250, 2, 0.05, 'sine', 330);
    if (has('flat')) {
      for (let i = 0; i < 4; i++) puff(at('flat', 0.1 + i * 0.38), 0.34, 0.12, 'bandpass', 700, 1300, 0.16); puff(at('flat', 1.55), 0.1, 0.45, 'bandpass', 1800, 700); tone(at('flat', 1.55), 190, 0.1, 0.16, 'triangle', 90);
      puff(at('peel', 0.12), 0.45, 0.26, 'bandpass', 900, 2600, 0.3); flutter(at('peel', 0.95)); flutter(at('peel', 1.85)); tone(at('peel', 1.2), 330, 0.3, 0.07, 'triangle', 250);
      const p = at('pop', POP * CUT.pop); tone(at('pop', 0.08), 180, POP * CUT.pop - 0.1, 0.12, 'triangle', 520); tone(p, 210, 0.16, 0.5, 'sine', 760); puff(p, 0.12, 0.5, 'highpass', 1500, 4000); [784, 988, 1175].forEach((f, i) => bell(p + 0.08 + i * 0.07, f, 0.07));
    }
    RISE.forEach((s, i) => { puff(at('world', s), 0.4, 0.26, 'bandpass', 600, 1900, 0.2); tone(at('world', s + 0.34), 130 + i * 16, 0.12, 0.2, 'triangle', 80); bell(at('world', s + 0.36), [523, 659, 784, 1047][i], 0.09); });
    const h = setTimeout(() => void ctx.close(), (lengthOf(film) + 2) * 1000); return () => { clearTimeout(h); const t = ctx.currentTime; out.gain.setTargetAtTime(0, t, 0.12); setTimeout(() => void ctx.close().catch(() => undefined), 700); };
  } catch { return () => undefined; }
}
