/**
 * The film of a deep dive, without drawing: its shots and their lengths, how hard the ship shakes at each moment, and the
 * sound of it (made on the spot, no files). The pictures are in Film.tsx and Scene.tsx.
 */
export type Shot = 'boarding' | 'warp' | 'storm' | 'entry' | 'landing';
/** take-off (seen from outside) · the jump · trouble · the burning approach (outside) · touchdown; in ms */
export const FILM: Record<Shot, number> = { boarding: 3000, warp: 2000, storm: 3600, entry: 2500, landing: 1300 };
export const SHOTS = Object.keys(FILM) as Shot[];
export const FILM_MS = SHOTS.reduce((n, s) => n + FILM[s], 0);
/** seen from outside: the ship itself is in the picture */
export const OUTSIDE = (s: string) => s === 'boarding' || s === 'entry';
/** 0–1: how hard the cabin shakes, `t` = 0–1 through the shot. The storm comes in three blows, each worse; the landing is one thud. */
export function shake(shot: string, t: number): number {
  if (shot === 'warp') return 0.12 + 0.1 * t;
  if (shot === 'storm') { const blow = (at: number, k: number) => (t < at ? 0 : k * Math.exp(-(t - at) * 7)); return Math.min(1, 0.24 + 0.16 * t + blow(0.06, 0.45) + blow(0.36, 0.6) + blow(0.66, 0.9)) * (t > 0.93 ? Math.max(0, (1 - t) / 0.07) : 1); }
  if (shot === 'landing') return Math.exp(-t * 6);
  return 0;
}
/** when lightning strikes in the storm: well apart, never a flicker */
export const BOLTS = [0.06, 0.36, 0.66];
/** what the ship reports, and what NEXUS says to that */
export const SAYS: Partial<Record<Shot, { alert?: string; bubble: string }>> = { warp: { bubble: 'Here we go!' }, storm: { alert: 'Turbulence', bubble: 'Uh-oh. Hold on tight!' }, landing: { bubble: 'We made it!' } };
export const shield = (t: number) => Math.round(100 - 69 * Math.min(1, [0.06, 0.36, 0.66].reduce((n, at, i) => n + (t > at ? Math.min(1, (t - at) / 0.1) * [0.25, 0.32, 0.43][i] : 0), 0)));

/** engine, storm, alarm and touchdown. Returns how to stop it. */
export function flightSound(volume: number, from: Shot = 'boarding'): () => void {
  try {
    const AC = (globalThis as unknown as { AudioContext?: typeof AudioContext }).AudioContext; if (!AC) return () => undefined;
    const ctx = new AC(); void ctx.resume?.(); const out = ctx.createGain(); out.gain.value = 0.5 * Math.max(0, Math.min(1, volume)); const lim = ctx.createDynamicsCompressor(); out.connect(lim).connect(ctx.destination);
    const len = ctx.sampleRate * 3, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0); let b = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = (b + 0.03 * w) / 1.03; d[i] = b * 3.2 + w * 0.08; }
    const T = ctx.currentTime + 0.05; const at: Partial<Record<Shot, number>> = {}; let t = 0; for (const s of SHOTS.slice(SHOTS.indexOf(from))) { at[s] = T + t; t += FILM[s] / 1000; } const end = T + t;
    const noise = (type: BiquadFilterType, f: number, q = 0.7) => { const n = ctx.createBufferSource(); n.buffer = buf; n.loop = true; const F = ctx.createBiquadFilter(); F.type = type; F.frequency.value = f; F.Q.value = q; const g = ctx.createGain(); g.gain.value = 0.0001; n.connect(F).connect(g).connect(out); n.start(T); n.stop(end + 2.5); return { f: F.frequency, g: g.gain }; };
    const to = (p: AudioParam, v: number, when: number, over = 0.25) => p.setTargetAtTime(v, when, over);
    // the engine's rumble and its hum
    const E = noise('lowpass', 120), H = ctx.createOscillator(), hg = ctx.createGain(); H.type = 'sawtooth'; H.frequency.value = 42; hg.gain.value = 0.0001; const hf = ctx.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 260; H.connect(hf).connect(hg).connect(out); H.start(T); H.stop(end + 2);
    if (at.boarding) { to(E.g, 0.5, at.boarding, 0.35); to(E.f, 520, at.boarding + 0.9, 0.5); to(E.g, 1.0, at.boarding + 0.9, 0.3); to(E.f, 160, at.boarding + 2.3, 0.4); to(E.g, 0.3, at.boarding + 2.3, 0.4); }
    if (at.warp) { to(hg.gain, 0.16, at.warp, 0.2); H.frequency.setTargetAtTime(128, at.warp, 0.7); to(E.g, 0.35, at.warp, 0.3); }
    const wind = noise('bandpass', 500, 0.9);
    if (at.storm) {
      H.frequency.setTargetAtTime(58, at.storm, 0.3); to(wind.g, 0.55, at.storm, 0.4); to(E.g, 0.85, at.storm, 0.2); const L = FILM.storm / 1000; for (let k = 0; k < 8; k++) to(wind.f, 350 + ((k * 367) % 600), at.storm + (k * L) / 8, 0.15);
      const crack = noise('highpass', 900); for (const x of BOLTS) { const w = at.storm + x * L; crack.g.setTargetAtTime(0.6, w, 0.008); crack.g.setTargetAtTime(0.0001, w + 0.05, 0.16); boom(w + 0.03, 0.8); }
      for (let k = 0; k < 5; k++) for (const [f, o] of [[740, 0], [560, 0.16]]) { const w = at.storm + 0.25 + k * 0.62 + o; const a = ctx.createOscillator(), g = ctx.createGain(); a.type = 'triangle'; a.frequency.value = f; g.gain.setValueAtTime(0.0001, w); g.gain.exponentialRampToValueAtTime(0.11, w + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, w + 0.15); a.connect(g).connect(out); a.start(w); a.stop(w + 0.2); }
    }
    if (at.entry) { to(hg.gain, 0.0001, at.entry, 0.2); to(wind.g, 0.9, at.entry, 0.3); wind.f.setTargetAtTime(1500, at.entry, 1.1); to(E.g, 1.1, at.entry, 0.4); to(E.f, 420, at.entry, 0.6); }
    if (at.landing) { to(wind.g, 0.0001, at.landing, 0.12); to(E.g, 0.0001, at.landing + 0.15, 0.4); boom(at.landing, 1.1); [523, 659, 784].forEach((f, i) => { const w = at.landing! + 0.62 + i * 0.09; const a = ctx.createOscillator(), g = ctx.createGain(); a.type = 'sine'; a.frequency.value = f; g.gain.setValueAtTime(0.0001, w); g.gain.exponentialRampToValueAtTime(0.09, w + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, w + 0.6); a.connect(g).connect(out); a.start(w); a.stop(w + 0.7); }); }
    function boom(w: number, k: number) { const a = ctx.createOscillator(), g = ctx.createGain(); a.type = 'sine'; a.frequency.setValueAtTime(96, w); a.frequency.exponentialRampToValueAtTime(30, w + 0.5); g.gain.setValueAtTime(0.0001, w); g.gain.exponentialRampToValueAtTime(k, w + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, w + 0.75); a.connect(g).connect(out); a.start(w); a.stop(w + 0.8); }
    const close = setTimeout(() => void ctx.close(), (t + 2.6) * 1000); return () => { clearTimeout(close); out.gain.setTargetAtTime(0, ctx.currentTime, 0.08); setTimeout(() => void ctx.close(), 450); };
  } catch { return () => undefined; }
}
