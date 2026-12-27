/**
 * The sound of the film of a deep dive, made on the spot (no files): steps on the ramp, the engine, the storm and its alarm,
 * the fall, the crash, the quiet after it, and the wheels of the whiteboard. Each sound follows the cuts of cutscene/script.ts.
 */
import { BOLT, CUT, PANEL_AT, SHAKE, SLEEVES, STROKES, cutsOf, lengthOf, startOf, type CutId, type Film } from './cutscene/script';

/** Plays the whole film's sound from now on. Returns how to stop it. */
export function flightSound(volume: number, film: Film): () => void {
  try {
    const AC = (globalThis as unknown as { AudioContext?: typeof AudioContext }).AudioContext; if (!AC) return () => undefined;
    const ctx = new AC(); void ctx.resume?.(); const out = ctx.createGain(); out.gain.value = 0.5 * Math.max(0, Math.min(1, volume)); const lim = ctx.createDynamicsCompressor(); out.connect(lim).connect(ctx.destination);
    const len = ctx.sampleRate * 3, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0); let b = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = (b + 0.03 * w) / 1.03; d[i] = b * 3.2 + w * 0.08; }
    const T = ctx.currentTime + 0.04, end = T + lengthOf(film); const has = (c: CutId) => cutsOf(film).includes(c); const at = (c: CutId, u = 0) => T + startOf(film, c) + u * CUT[c];
    const noise = (type: BiquadFilterType, f: number, q = 0.7) => { const n = ctx.createBufferSource(); n.buffer = buf; n.loop = true; const F = ctx.createBiquadFilter(); F.type = type; F.frequency.value = f; F.Q.value = q; const g = ctx.createGain(); g.gain.value = 0.0001; n.connect(F).connect(g).connect(out); n.start(T); n.stop(end + 1); return { f: F.frequency, g: g.gain }; };
    const to = (p: AudioParam, v: number, when: number, over = 0.25) => p.setTargetAtTime(v, when, over);
    const tone = (when: number, f: number, dur: number, k: number, type: OscillatorType = 'sine', f2 = f) => { const a = ctx.createOscillator(), g = ctx.createGain(); a.type = type; a.frequency.setValueAtTime(f, when); if (f2 !== f) a.frequency.exponentialRampToValueAtTime(f2, when + dur * 0.8); g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(k, when + Math.min(0.02, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, when + dur); a.connect(g).connect(out); a.start(when); a.stop(when + dur + 0.05); };
    /** a burst of noise: a step, a hiss, a whoosh, a crack */
    const puff = (when: number, dur: number, k: number, type: BiquadFilterType, f: number, f2 = f, attack = 0.01) => { const n = ctx.createBufferSource(); n.buffer = buf; n.loop = true; const F = ctx.createBiquadFilter(); F.type = type; F.Q.value = 0.9; F.frequency.setValueAtTime(f, when); F.frequency.exponentialRampToValueAtTime(f2, when + dur); const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(k, when + attack); g.gain.exponentialRampToValueAtTime(0.0001, when + dur); n.connect(F).connect(g).connect(out); n.start(when, Math.random() * 2); n.stop(when + dur + 0.05); };
    const boom = (w: number, k: number) => { tone(w, 96, 0.8, k, 'sine', 30); puff(w, 0.35, k * 0.6, 'lowpass', 900, 120); }; const step = (w: number, k = 0.3) => { tone(w, 150, 0.09, k, 'triangle', 70); puff(w, 0.07, k, 'bandpass', 1500); };
    const E = noise('lowpass', 120), wind = noise('bandpass', 500, 0.9), H = ctx.createOscillator(), hg = ctx.createGain(), hf = ctx.createBiquadFilter(); H.type = 'sawtooth'; H.frequency.value = 42; hg.gain.value = 0.0001; hf.type = 'lowpass'; hf.frequency.value = 260; H.connect(hf).connect(hg).connect(out); H.start(T); H.stop(end + 1);
    if (has('walk')) {
      to(E.g, 0.12, T, 0.3); for (let i = 0; i < 8; i++) step(at('walk') + 0.16 + i / 3.1, 0.12 + 0.016 * i); for (let i = 0; i < 3; i++) step(at('boots') + 0.12 + i / 3.1, 0.4); puff(at('walk', 0.1), 1.2, 0.12, 'highpass', 3000, 1800, 0.3);
      tone(at('door') + 0.86, 900, 0.07, 0.16, 'square', 1500); tone(at('door') + 0.94, 1500, 0.06, 0.12, 'square', 700); tone(at('door') + 1.15, 1320, 0.35, 0.09); tone(at('door') + 1.24, 1760, 0.4, 0.08);
      puff(at('cockpit'), 0.5, 0.35, 'highpass', 2500, 900); boom(at('cockpit') + 0.02, 0.35); for (const [k, f] of [[0.2, 660], [0.36, 880], [0.52, 1100]]) tone(at('cockpit') + k, f, 0.1, 0.07, 'triangle'); tone(at('cockpit') + 1.05, 180, 0.12, 0.4, 'square', 80); to(E.g, 0.6, at('cockpit') + 1.05, 0.25); to(E.f, 420, at('cockpit') + 1.05, 0.3);
      boom(at('liftoff') + 0.1, 0.8); to(E.g, 1.15, at('liftoff'), 0.2); to(E.f, 700, at('liftoff'), 0.4); to(E.f, 180, at('liftoff', 0.75), 0.3); to(E.g, 0.5, at('liftoff', 0.8), 0.3);
    }
    puff(at('flyby'), 1.5, 0.9, 'bandpass', 1900, 160, 0.22); to(E.g, 0.4, at('flyby', 0.3), 0.3); to(hg.gain, 0.16, at('jump'), 0.2); H.frequency.setTargetAtTime(128, at('jump'), 0.6); tone(at('jump', 0.2), 70, 1.1, 0.3, 'sawtooth', 420);
    // the storm
    const S = at('jolt'); H.frequency.setTargetAtTime(58, S, 0.2); to(wind.g, 0.5, S, 0.2); to(E.g, 0.8, S, 0.2); for (let k = 0; k < 9; k++) to(wind.f, 350 + ((k * 367) % 600), S + k * 0.5, 0.15);
    for (const [c, u] of Object.entries(BOLT) as [CutId, number][]) if (has(c)) { puff(at(c, u), 0.5, 0.75, 'highpass', 900, 500); boom(at(c, u) + 0.04, 0.8); }
    const calm = has('panels') ? at('panels') : at('fall'); for (let w = S + 0.4; w < calm - 0.3; w += 0.62) { tone(w, 740, 0.15, 0.1, 'triangle'); tone(w + 0.16, 560, 0.15, 0.1, 'triangle'); }
    if (has('panels')) {
      // the page: the noise of the storm stops, and each panel lands with its own sound
      const P = at('panels'); to(wind.g, 0.08, P, 0.05); to(E.g, 0.1, P, 0.05); to(hg.gain, 0.0001, P, 0.05); PANEL_AT.slice(0, 3).forEach((a, i) => { puff(P + a, 0.2, 0.4, 'bandpass', 700, 2600, 0.1); tone(P + a + 0.16, 130, 0.16, 0.7, 'triangle', 55); puff(P + a + 0.16, 0.1, 0.5, 'highpass', 1800); if (i === 0) for (let k = 0; k < 6; k++) tone(P + 0.24 + k * 0.05, 320 - k * 14, 0.05, 0.16, 'square'); });
      tone(P + PANEL_AT[1] + 0.2, 500, 0.35, 0.16, 'sine', 1500); puff(P + PANEL_AT[2] + 0.15, 0.95, 0.9, 'bandpass', 400, 2600, 0.6); tone(P + PANEL_AT[2] + 0.2, 1300, 0.9, 0.12, 'sine', 260);
      boom(P + PANEL_AT[3], 1.2); puff(P + PANEL_AT[3], 0.7, 1, 'lowpass', 3000, 160); for (const [k, f] of [[0.05, 1900], [0.12, 1240], [0.3, 1560], [0.52, 980]]) tone(P + PANEL_AT[3] + k, f, 0.25, 0.09, 'triangle', f * 0.8); boom(P + PANEL_AT[3] + 0.55, 0.4);
    }
    // down it goes
    const D = at('fall'); to(hg.gain, 0.0001, D, 0.2); to(wind.g, 0.95, D, 0.15); wind.f.setTargetAtTime(1500, D, 0.9); to(E.g, 1.1, D, 0.2); to(E.f, 420, D, 0.6); tone(D, 1150, CUT.fall + CUT.burn + 0.4, 0.08, 'sine', 240); const C = at('crash', 0.42); boom(C, 1.3); puff(C, 0.9, 1, 'lowpass', 2600, 120); to(wind.g, 0.0001, C, 0.08); to(E.g, 0.0001, C + 0.1, 0.2);
    if (has('floor')) {
      // a ringing in his ears, a drip of sparks, and then the whiteboard
      const F = at('black'); tone(F, 2950, 3.2, 0.035); to(E.g, 0.07, F + 1, 0.8); for (const k of [0.4, 1.15, 1.7]) puff(at('floor') + k, 0.14, 0.2, 'highpass', 3800); tone(at('blink') + 0.55, 300, 0.5, 0.07, 'triangle', 210); step(at('rise') + 0.8, 0.2); step(at('rise') + 1.6, 0.35); step(at('rise') + 1.95, 0.3); tone(at('notice') + 0.35, 420, 0.4, 0.09, 'triangle', 260); for (const [w, e] of [...STROKES.map((k): [number, number] => [k.from, k.to]), ...SLEEVES]) puff(at('clean') + w, e - w + 0.06, 0.4, 'bandpass', 1500, 700, 0.05); for (let i = 0; i < 3; i++) puff(at('clean') + SHAKE[0] + i * 0.2, 0.17, 0.5, 'lowpass', 900, 300, 0.03); [1568, 2093].forEach((f, i) => tone(at('clean') + SHAKE[1] + i * 0.08, f, 0.4, 0.04));
      [523, 659, 784].forEach((f, i) => tone(at('see') + 0.95 + i * 0.09, f, 0.55, 0.08)); for (let i = 0; i < 6; i++) { tone(at('wheel') + 0.12 + i * 0.27, 1500 + (i % 2) * 260, 0.12, 0.022, 'triangle', 1900); step(at('wheel') + 0.16 + i / 3.2, 0.16); } puff(at('wheel'), 1.7, 0.2, 'lowpass', 500, 380, 0.2); step(at('wheel') + 1.75, 0.5);
      for (const k of [0.55, 0.8]) puff(at('ready') + k, 0.18, 0.3, 'bandpass', 1500, 800, 0.04); tone(at('ready') + 1.05, 2093, 0.4, 0.05); tone(at('ready') + 1.7, 880, 0.3, 0.07); tone(at('ready') + 1.8, 1175, 0.4, 0.07); puff(at('ready') + 2.0, 1.1, 0.3, 'lowpass', 420, 260, 0.15); tone(at('ready') + 3.1, 120, 0.15, 0.4, 'triangle', 60);
    }
    // a little music: a hopeful chord that grows until take-off, a pulse under the storm, and a warm chord when he sees where he is
    const chord = (when: number, dur: number, notes: number[], k: number, f: number) => { const F = ctx.createBiquadFilter(), g = ctx.createGain(); F.type = 'lowpass'; F.frequency.setValueAtTime(f * 0.4, when); F.frequency.linearRampToValueAtTime(f, when + dur * 0.7); g.gain.setValueAtTime(0.0001, when); g.gain.linearRampToValueAtTime(k, when + dur * 0.6); g.gain.linearRampToValueAtTime(0.0001, when + dur); F.connect(g).connect(out); for (const n of notes) for (const c of [-4, 4]) { const a = ctx.createOscillator(); a.type = 'sawtooth'; a.frequency.value = n; a.detune.value = c; a.connect(F); a.start(when); a.stop(when + dur + 0.05); } };
    if (has('walk')) { chord(T, 3.8, [130.8, 196, 293.7], 0.05, 900); chord(at('door'), 3.8, [174.6, 220, 329.6], 0.06, 1200); chord(at('cockpit', 0.7), 3.4, [196, 246.9, 392], 0.09, 2200); chord(at('see', 0.2), 3, [174.6, 261.6, 329.6, 392], 0.06, 1500); chord(at('ready'), CUT.ready + 0.6, [130.8, 196, 261.6, 329.6], 0.06, 1500); }
    for (let w = S + 0.1, i = 0; w < calm - 0.15; w += 0.21, i++) tone(w, [55, 55, 65.4, 55, 58.3, 55, 82.4, 77.8][i % 8], 0.17, 0.32, 'triangle');
    const close = setTimeout(() => void ctx.close(), (lengthOf(film) + 1.2) * 1000); return () => { clearTimeout(close); out.gain.setTargetAtTime(0, ctx.currentTime, 0.08); setTimeout(() => void ctx.close(), 450); };
  } catch { return () => undefined; }
}
