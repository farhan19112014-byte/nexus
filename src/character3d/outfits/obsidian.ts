/** Obsidian NEXUS (dark mode): an original night knight. Smooth, rounded plates of polished black over a dark suit, broad
 * layered shoulders, a close helm, a few thin lines of violet light and a long cape lined in violet. Nothing on him sticks out. */
import type * as T3 from 'three';
import { TORSO, headAt, type Node, type Piece } from './kit';

type Three = typeof T3; type P3 = [number, number, number]; type Surface = (a: number, y: number, lift: number) => P3;
const sp = (w: number, m: number) => Math.sign(w) * Math.abs(w) ** m; const TAU = Math.PI * 2; const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); }; const steps = (n: number, a: number, b: number) => Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n));

/** round the chest by t: 0 = the middle of the front, 1 = the middle of the back, minus = his right */
const chestAt: Surface = (t, y, lift) => {
  const s = sp(Math.max(-0.999, Math.min(0.999, (y - TORSO.cy) / (TORSO.b * 1.03))), 1 / TORSO.e1), r = sp(Math.sqrt(1 - s * s), TORSO.e1) * 1.03 + lift; const u = Math.abs(t); const g = Math.min(1, Math.sin(Math.PI * Math.min(1, u)) ** 0.9); const a = Math.asin(g ** (1 / 0.55)); const k = u > 0.5 ? Math.PI - a : a;
  return [Math.sign(t) * TORSO.a * r * sp(Math.sin(k), 0.55), y, TORSO.c * r * 1.05 * sp(Math.cos(k), 0.55)];
};
const limb = (r: (y: number) => number): Surface => (a, y, lift) => { const R = r(y) + lift; return [Math.sin(a) * R, y, Math.cos(a) * R]; };
const headOn: Surface = (a, y, lift) => { const R = headAt(a, y) + lift; return [Math.sin(a) * R, y, Math.cos(a) * R]; };

export function build(THREE: Three): Piece[] {
  const plate = new THREE.MeshPhysicalMaterial({ color: 0x0c0e16, roughness: 0.52, metalness: 0.1, clearcoat: 0.22, clearcoatRoughness: 0.42, specularIntensity: 0.55, side: THREE.DoubleSide });
  const suit = new THREE.MeshStandardMaterial({ color: 0x0a0b12, roughness: 0.85, metalness: 0, side: THREE.DoubleSide }); const steel = new THREE.MeshStandardMaterial({ color: 0x9a9fb8, roughness: 0.34, metalness: 0.8 });
  const lamp = new THREE.MeshStandardMaterial({ color: 0x12042a, emissive: 0x8347ff, emissiveIntensity: 1.5, roughness: 1 }); lamp.toneMapped = false;
  const cloth = new THREE.MeshStandardMaterial({ color: 0x0b0b13, roughness: 0.95, side: THREE.FrontSide }), lining = new THREE.MeshStandardMaterial({ color: 0x4a22b8, roughness: 0.75, emissive: 0x1c0a55, emissiveIntensity: 0.6, side: THREE.BackSide });

  const sheet = (mat: T3.Material, rows: number, cols: number, f: (r: number, c: number) => P3, name: string) => {
    const pos: number[] = [], idx: number[] = []; for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) pos.push(...f(i / rows, j / cols));
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const p = i * (cols + 1) + j, q = p + cols + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.name = name; return m;
  };
  /** a plate with rolled edges: from a0 to a1 round the body, between the curves lo and hi */
  const pad = (f: Surface, a0: number, a1: number, lo: (t: number) => number, hi: (t: number) => number, lift: number, name: string, ridge = 0) => sheet(plate, 18, 30, (r, c) => {
    const roll = (t: number, w: number) => Math.sqrt(1 - (1 - Math.min(1, Math.min(t, 1 - t) / w)) ** 2); const e = Math.min(roll(r, 0.12), roll(c, 0.07)); return f(mix(a0, a1, c), mix(lo(c), hi(c), r), lift * e + ridge * Math.exp(-(((c - 0.5) / 0.09) ** 2)) * e);
  }, name);
  const line = (pts: P3[], w: number, name: string, mat: T3.Material = lamp) => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), pts.length * 3, w, 7), mat); m.name = name; return m; };
  const ball = (mat: T3.Material, r: number, at: P3, scale: P3, name: string) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 36, 24), mat); m.position.set(...at); m.scale.set(...scale); m.name = name; return m; };
  const out: Piece[] = []; const put = (attach: Node, name: string, ...o: T3.Object3D[]) => { const g = new THREE.Group(); g.name = `Outfit_${name}`; g.add(...o); out.push({ attach, object: g }); };
  const K = (v: number) => () => v; const arch = (mid: number, side: number) => (c: number) => mix(side, mid, Math.cos((c - 0.5) * Math.PI) ** 1.4);

  // --- breastplate, three bands over the belly, back plate; two lines of light run from the shoulders to the middle
  const vee = (s: number): P3[] => steps(14, 0, 1).map((t) => chestAt(s * mix(0.27, 0, t ** 0.85), mix(0.79, 0.52, t), 0.09 + 0.014 * t));
  put('Torso', 'Obsidian', sheet(suit, 24, 72, (r, c) => chestAt(mix(-1, 1, c), mix(0, 0.945, r), 0), 'Outfit_Suit'),
    pad(chestAt, -0.47, 0.47, arch(0.35, 0.47), K(0.94), 0.085, 'Outfit_Breastplate', 0.016), pad(chestAt, 0.51, 1, K(0.12), K(0.93), 0.06, 'Outfit_BackL'), pad(chestAt, -1, -0.51, K(0.12), K(0.93), 0.06, 'Outfit_BackR'),
    pad(chestAt, -0.46, 0.46, K(0.06), arch(0.36, 0.48), 0.045, 'Outfit_Belly'), line(steps(40, 0.03, 0.97).map((c) => chestAt(mix(-0.47, 0.47, c), arch(0.35, 0.47)(c) + 0.022, 0.078)), 0.011, 'Outfit_BreastTrim', steel), line([...vee(1), ...vee(-1).reverse().slice(1)], 0.0105, 'Outfit_ChestLine'));
  // --- belt and rounded hip plates
  const hang: Surface = (a, y, lift) => { const k = 1 + 0.36 * (0.06 - y); return [Math.sin(a) * (0.545 * k + lift), y, Math.cos(a) * (0.45 * k + lift)]; }; const round = (y0: number) => (c: number) => y0 + 0.11 * Math.abs(2 * c - 1) ** 3;
  const belt = new THREE.Mesh(new THREE.TorusGeometry(1, 0.055, 14, 72), steel); belt.rotation.x = Math.PI / 2; belt.scale.set(0.575, 0.478, 0.7); belt.position.y = 0.035; belt.name = 'Outfit_Belt';
  put('Torso', 'Hips', belt, ...([[0.16, 0.86, -0.31], [0.9, 1.75, -0.34], [1.8, 2.72, -0.31]] as P3[]).flatMap(([a, b, y]) => [pad(hang, a, b, round(y), K(0.03), 0.045, 'Outfit_Hip'), pad(hang, -b, -a, round(y), K(0.03), 0.045, 'Outfit_Hip')]));
  // --- a low collar, and the cape that hangs from it
  const folds = (c: number, r: number) => Math.cos((c - 0.5) * 21) * 0.05 * r; const cape = (r: number, c: number): P3 => { const x = 2 * c - 1; const w = mix(0.6, 1.02, ease(r) * 0.55 + r * 0.45); return [x * w, mix(0.88, -0.98, r) + 0.05 * x * x * r, mix(-0.53, -0.78, r) + folds(c, r) + (0.3 - 0.1 * r) * x * x]; };
  put('Torso', 'Cape', sheet(cloth, 40, 90, cape, 'Outfit_CapeBack'), sheet(lining, 40, 90, cape, 'Outfit_CapeLining'), line(steps(60, 0, 1).map((c) => cape(1, c)), 0.011, 'Outfit_CapeHem', steel));
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.052, 14, 56), plate); collar.rotation.x = Math.PI / 2; collar.scale.z = 1.2; collar.position.y = 0.93; collar.name = 'Outfit_CollarRing'; put('Torso', 'Collar', collar);
  for (const [side, k] of [['L', 1], ['R', -1]] as const) {
    // shoulders: two broad rounded plates
    const dome = (cx: number, cy: number, R: number): Surface => (a, v, lift) => { const r = R + lift; return [k * (cx + Math.cos(a) * Math.sin(v) * r * 1.16), cy + Math.cos(v) * r * 0.94, Math.sin(a) * Math.sin(v) * r * 1.12]; }; const D = [dome(0.62, 0.715, 0.235), dome(0.61, 0.76, 0.25), dome(0.61, 0.76, 0.265)];
    put('Torso', `Shoulder_${side}`, pad(D[0], -1.8, 1.8, K(0.8), K(1.62), 0.03, 'Outfit_Shoulder0'), pad(D[2], -2.1, 2.1, K(0.02), K(1.28), 0.05, 'Outfit_Shoulder1'), line(steps(30, -1.9, 1.9).map((a) => D[2](a, 1.235, 0.042)), 0.011, 'Outfit_ShoulderTrim', steel));
    const up = limb(K(0.146)); put(`Arm_${side}`, `UpperArm_${side}`, sheet(suit, 6, 32, (r, c) => up(c * TAU, mix(-0.44, 0.06, r), 0), 'Outfit_Sleeve'), pad(up, k * 1.57 - 1.35, k * 1.57 + 1.35, K(-0.36), K(-0.06), 0.028, 'Outfit_ArmPlate'));
    const low = limb((y) => 0.146 + 0.04 * ease((0.08 - y) / 0.3)); put(`Forearm_${side}`, `Gauntlet_${side}`, sheet(suit, 6, 32, (r, c) => low(c * TAU, mix(-0.2, 0.1, r), 0), 'Outfit_Elbow'), pad(low, 0.001, TAU - 0.001, K(-0.25), K(0.05), 0.03, 'Outfit_GauntletPlate'), line(steps(36, 0, 1).map((c) => low(c * TAU, -0.225, 0.03)), 0.01, 'Outfit_GauntletTrim', steel));
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.1, 6, 18), plate); thumb.position.set(k * 0.1, 0.06, 0.05); thumb.rotation.z = k * 0.6; thumb.name = 'Outfit_Thumb'; put(`Hand_${side}`, `Glove_${side}`, ball(plate, 0.16, [0, -0.03, 0], [1, 1, 1], 'Outfit_Fist'), thumb);
    const th = limb(K(0.2)); put(`Leg_${side}`, `Thigh_${side}`, sheet(suit, 6, 32, (r, c) => th(c * TAU, mix(-0.58, 0.02, r), 0), 'Outfit_Trouser'), pad(th, k * 0.4 - 1.5, k * 0.4 + 1.5, round(-0.54), K(-0.02), 0.03, 'Outfit_ThighPlate'));
    const cal = limb((y) => 0.188 + 0.03 * ease(-y / 0.4)); put(`Shin_${side}`, `Greave_${side}`, sheet(suit, 6, 32, (r, c) => cal(c * TAU, mix(-0.44, 0.08, r), 0), 'Outfit_Calf'), pad(cal, -Math.PI, Math.PI, K(-0.44), K(0.07), 0.03, 'Outfit_GreavePlate'), pad(cal, -0.75, 0.75, (c) => -0.13 + 0.16 * (2 * c - 1) ** 2, (c) => 0.15 - 0.08 * (2 * c - 1) ** 2, 0.065, 'Outfit_Knee'), line(steps(36, 0, 1).map((c) => cal(c * TAU, -0.415, 0.03)), 0.01, 'Outfit_GreaveTrim', steel));
  }
  // --- the helm: one smooth shell round the head, open over the face, with a line of light along its brow
  const brow = (a: number) => { const u = Math.abs(a); return u < 1.0 ? 1.25 : mix(1.25, 1.06, ease((u - 1.0) / 0.22)) - 0.24 * ease((u - 1.75) / 0.9); };
  put('Head', 'Helm', sheet(plate, 20, 120, (r, c) => { const a = mix(-Math.PI, Math.PI, c), y = mix(brow(a), 1.5, r); const e = Math.sqrt(1 - (1 - Math.min(1, Math.min(r / 0.2, (1 - r) / 0.45))) ** 2); return headOn(a, y, -0.004 + 0.052 * e); }, 'Outfit_HelmShell'), line(steps(60, -1.75, 1.75).map((a) => headOn(a, brow(a) + 0.03, 0.043)), 0.011, 'Outfit_BrowTrim', steel));
  return out;
}
