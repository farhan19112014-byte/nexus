/** Obsidian NEXUS (dark mode): an original guardian's armour of black volcanic glass. Large cut plates lie over a body of
 * violet light, which shines through the gaps between them; crystals crown the head and shoulders and float behind his back. */
import type * as T3 from 'three';
import { TORSO, headAt, type Node, type Piece } from './kit';

type Three = typeof T3; type P3 = [number, number, number]; type P2 = [number, number]; type Surface = (a: number, y: number, lift: number) => P3;
const sp = (w: number, m: number) => Math.sign(w) * Math.abs(w) ** m; const TAU = Math.PI * 2; const lerp = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const SHADES: P3[] = [[0.0032, 0.0034, 0.0056], [0.0042, 0.0042, 0.0084], [0.0056, 0.0044, 0.0125]];

/** collects the cut faces of one body part, and the light under them */
class Stone {
  pos: number[] = []; col: number[] = []; light: number[] = []; private n: number;
  constructor(private THREE: Three, seed: number) { this.n = seed; }
  private rnd() { this.n = (this.n * 1664525 + 1013904223) >>> 0; return this.n / 4294967296; }
  private tri(a: P3, b: P3, c: P3, s: P3, k: number) { this.pos.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) this.col.push(s[0] * k, s[1] * k, s[2] * k); }
  /** one cut plate: an outline on a surface, a bevelled rim and a slightly raised middle */
  plate(f: Surface, outline: P2[], o: { lift?: number; rim?: number; mirror?: boolean } = {}) {
    const lift = o.lift ?? 0.036, rim = o.rim ?? 0.17; const line = outline.flatMap((p, i) => [p, lerp(p, outline[(i + 1) % outline.length], 0.5)]); const c: P2 = [outline.reduce((s, p) => s + p[0], 0) / outline.length, outline.reduce((s, p) => s + p[1], 0) / outline.length];
    const shade = SHADES[Math.floor(this.rnd() * SHADES.length)]; const n = line.length;
    for (const m of o.mirror ? [1, -1] : [1]) {
      const at = (p: P2, h: number) => f(p[0] * m, p[1], h); const foot = line.map((p) => at(p, 0)), low = line.map((p) => at(p, lift * 0.55)), top = line.map((p) => at(lerp(p, c, rim), lift)), mid = at(c, lift * 1.3);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; const T = (a: P3, b: P3, d: P3, k: number) => (m > 0 ? this.tri(a, b, d, shade, k) : this.tri(a, d, b, shade, k)); T(foot[i], foot[j], low[i], 0.7); T(foot[j], low[j], low[i], 0.7); T(low[i], low[j], top[i], 2.1); T(low[j], top[j], top[i], 2.1); T(top[i], top[j], mid, 1 + 0.35 * Math.floor(i / 2) % 2); }
    }
    return this;
  }
  /** plates round a limb: `n` of them, each drawn down to a point */
  sleeve(f: Surface, n: number, y0: number, y1: number, turn = 0, o: { lift?: number; point?: number; gap?: number } = {}) {
    const g = o.gap ?? 0.07, w = TAU / n, tip = o.point ?? 0.22, h = y1 - y0; for (let i = 0; i < n; i++) { const a = turn + i * w; this.plate(f, [[a - w / 2 + g, y0], [a + w / 2 - g, y0], [a + w / 2 - g, y1 - h * tip], [a, y1], [a - w / 2 + g, y1 - h * tip]], o); } return this;
  }
  /** a clean six-sided crystal */
  shard(at: P3, dir: P3, h: number, r: number, flat = 1) {
    const T = this.THREE; const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(...dir).normalize()), o = new T.Vector3(...at); const shade = SHADES[Math.floor(this.rnd() * 3)]; const put = (x: number, y: number, z: number) => new T.Vector3(x, y, z).applyQuaternion(q).add(o).toArray() as P3;
    const ring = (y: number, k: number) => Array.from({ length: 6 }, (_, i) => put(Math.cos((i / 6) * TAU) * r * k, y * h, Math.sin((i / 6) * TAU) * r * k * flat)); const A = ring(0, 0.55), B = ring(0.3, 1), C = ring(0.66, 0.72), tip = put(0, h, 0), foot = put(0, -h * 0.14, 0);
    for (let i = 0; i < 6; i++) { const j = (i + 1) % 6, k = [1, 2, 1.3, 1, 1.8, 1.2][i]; this.tri(A[i], B[i], A[j], shade, k); this.tri(A[j], B[i], B[j], shade, k); this.tri(B[i], C[i], B[j], shade, k * 1.4); this.tri(B[j], C[i], C[j], shade, k * 1.4); this.tri(C[i], tip, C[j], shade, k * 2); this.tri(foot, A[i], A[j], shade, k); }
    return this;
  }
  /** the body of light under the plates */
  core(f: Surface, y0: number, y1: number, rows = 8, cols = 32) { const P = (i: number, j: number) => f((j / cols) * TAU, y0 + ((y1 - y0) * i) / rows, 0); for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) this.light.push(...P(i, j), ...P(i, j + 1), ...P(i + 1, j), ...P(i, j + 1), ...P(i + 1, j + 1), ...P(i + 1, j)); return this; }
  /** a vein of light along a path, thin at its ends */
  vein(path: P3[], w: number) {
    const T = this.THREE; for (let i = 0; i + 1 < path.length; i++) {
      const a = new T.Vector3(...path[i]), b = new T.Vector3(...path[i + 1]), d = b.clone().sub(a), e1 = new T.Vector3(0, 0, 1).cross(d).normalize(), e2 = d.clone().cross(e1).normalize(); const wa = i ? w : w * 0.15, wb = i + 2 === path.length ? w * 0.15 : w;
      const R = (p: T3.Vector3, k: number, s: number) => p.clone().addScaledVector(e1, Math.cos((s / 4) * TAU) * k).addScaledVector(e2, Math.sin((s / 4) * TAU) * k).toArray() as P3; for (let s = 0; s < 4; s++) this.light.push(...R(a, wa, s), ...R(a, wa, s + 1), ...R(b, wb, s), ...R(a, wa, s + 1), ...R(b, wb, s + 1), ...R(b, wb, s));
    }
    return this;
  }
  build(name: string, stone: T3.Material, lamp: T3.Material): T3.Group {
    const T = this.THREE; const g = new T.Group(); g.name = name; const add = (pos: number[], mat: T3.Material, n: string, col?: number[]) => { if (!pos.length) return; const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); if (col) b.setAttribute('color', new T.Float32BufferAttribute(col, 3)); b.computeVertexNormals(); const m = new T.Mesh(b, mat); m.name = n; g.add(m); };
    add(this.pos, stone, `${name}_Stone`, this.col); add(this.light, lamp, `${name}_Light`); return g;
  }
}

/** round the chest by t: 0 = the middle of the front, 1 = the middle of the back, minus = his right */
const chestAt: Surface = (t, y, lift) => {
  const s = sp(Math.max(-0.999, Math.min(0.999, (y - TORSO.cy) / (TORSO.b * 1.03))), 1 / TORSO.e1), r = sp(Math.sqrt(1 - s * s), TORSO.e1) * 1.045 + lift; const u = Math.abs(t); const g = Math.min(1, Math.sin(Math.PI * Math.min(1, u)) ** 0.9); const a = Math.asin(g ** (1 / 0.55)); const k = u > 0.5 ? Math.PI - a : a;
  return [Math.sign(t) * TORSO.a * r * sp(Math.sin(k), 0.55), y, TORSO.c * r * 1.05 * sp(Math.cos(k), 0.55)];
};
const limb = (r: (y: number) => number): Surface => (a, y, lift) => { const R = r(y) + lift * 0.62; return [Math.sin(a) * R, y, Math.cos(a) * R]; };
const headOn: Surface = (a, y, lift) => { const R = headAt(a, y) + 0.008 + lift; return [Math.sin(a) * R, y, Math.cos(a) * R]; };

export function build(THREE: Three): Piece[] {
  const stone = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.34, metalness: 0, clearcoat: 0.34, clearcoatRoughness: 0.1, specularIntensity: 0.3, side: THREE.DoubleSide });
  const lamp = new THREE.MeshStandardMaterial({ color: 0x12042a, emissive: 0x7a34ff, emissiveIntensity: 1.35, roughness: 1, side: THREE.DoubleSide }); lamp.toneMapped = false;
  const out: Piece[] = []; let seed = 7; const S = () => new Stone(THREE, (seed += 13)); const put = (attach: Node, s: Stone, name: string, accessory = false) => out.push({ attach, object: s.build(`Outfit_${name}`, stone, lamp), accessory });
  // --- chest and back
  const chest = S(); for (const [y0, y1] of [[0.02, 0.93]]) { const P = (i: number, j: number) => chestAt(-1 + (2 * j) / 48, y0 + ((y1 - y0) * i) / 14, 0); for (let i = 0; i < 14; i++) for (let j = 0; j < 48; j++) chest.light.push(...P(i, j), ...P(i, j + 1), ...P(i + 1, j), ...P(i, j + 1), ...P(i + 1, j + 1), ...P(i + 1, j)); }
  const both = { mirror: true };
  chest.plate(chestAt, [[0, 0.9], [0.066, 0.7], [0, 0.35], [-0.066, 0.7]], { lift: 0.075, rim: 0.3 });
  chest.plate(chestAt, [[0.022, 0.915], [0.2, 0.935], [0.305, 0.75], [0.235, 0.5], [0.03, 0.385], [0.088, 0.7]], { ...both, lift: 0.075, rim: 0.14 });
  chest.plate(chestAt, [[0.225, 0.925], [0.46, 0.91], [0.475, 0.5], [0.258, 0.49], [0.325, 0.75]], { ...both, lift: 0.05 });
  chest.plate(chestAt, [[0.03, 0.345], [0.225, 0.462], [0.245, 0.31], [0.098, 0.2]], { ...both, lift: 0.055 }); chest.plate(chestAt, [[0.252, 0.455], [0.475, 0.462], [0.47, 0.24], [0.268, 0.3]], { ...both, lift: 0.045 });
  chest.plate(chestAt, [[0, 0.315], [0.084, 0.185], [0.058, 0.03], [-0.058, 0.03], [-0.084, 0.185]], { lift: 0.06, rim: 0.24 }); chest.plate(chestAt, [[0.108, 0.17], [0.26, 0.27], [0.47, 0.205], [0.47, 0.03], [0.078, 0.03]], { ...both, lift: 0.045 });
  chest.plate(chestAt, [[0.492, 0.91], [0.72, 0.92], [0.77, 0.6], [0.492, 0.5]], both); chest.plate(chestAt, [[0.745, 0.92], [0.985, 0.9], [0.985, 0.5], [0.795, 0.585]], both); chest.plate(chestAt, [[0.492, 0.465], [0.77, 0.565], [0.76, 0.04], [0.492, 0.04]], both); chest.plate(chestAt, [[0.795, 0.545], [0.985, 0.46], [0.985, 0.04], [0.785, 0.04]], both);
  put('Torso', chest, 'Obsidian');
  // --- a gorget round the neck, and the plates hanging from the waist
  const gorget = S(); for (let i = 0; i < 8; i++) { const a = 0.8 + (i / 7) * (TAU - 1.6); gorget.shard([Math.sin(a) * 0.36, 0.86, Math.cos(a) * 0.31], [Math.sin(a) * 0.55, 1, Math.cos(a) * 0.55], 0.17, 0.075, 0.42); } put('Torso', gorget, 'Gorget');
  const hang: Surface = (a, y, lift) => { const k = 1 + 0.42 * (0.06 - y) + lift * 1.7; return [Math.sin(a) * 0.55 * k, y, Math.cos(a) * 0.45 * k]; };
  const skirt = S(); for (const [a, w, len] of [[0, 0.3, 0.42], [0.68, 0.32, 0.33], [1.42, 0.35, 0.36], [2.2, 0.36, 0.33], [Math.PI, 0.46, 0.36]] as P3[]) skirt.plate(hang, [[a - w, 0.075], [a + w, 0.075], [a + w * 0.9, 0.06 - len * 0.62], [a, 0.05 - len], [a - w * 0.9, 0.06 - len * 0.62]], { mirror: a > 0 && a < 3, lift: 0.05, rim: 0.2 });
  skirt.vein([hang(0, 0.0, 0.1), hang(0.05, -0.1, 0.1), hang(-0.04, -0.2, 0.098), hang(0, -0.31, 0.09)], 0.008); put('Torso', skirt, 'Tassets');
  for (const [side, k] of [['L', 1], ['R', -1]] as const) {
    // shoulders: three plates over each other and two crystals
    const sh = S(); const dome = (cx: number, R: number): Surface => (a, y, lift) => { const r = R + lift; const v = y * Math.PI; return [k * (cx + Math.cos(a) * Math.sin(v) * r * 1.12), 0.78 + Math.cos(v) * r, Math.sin(a) * Math.sin(v) * r]; };
    for (const [cx, R, y0, y1] of [[0.6, 0.2, 0.02, 0.36], [0.62, 0.185, 0.3, 0.62]]) for (const [a0, a1] of [[-1.5, -0.5], [-0.46, 0.46], [0.5, 1.5]]) sh.plate(dome(cx, R), [[a0, y0 + 0.02], [a1, y0 + 0.02], [a1, y1 - 0.05], [(a0 + a1) / 2, y1 + 0.03], [a0, y1 - 0.05]], { lift: 0.045 });
    sh.shard([k * 0.7, 0.88, -0.02], [k, 0.34, -0.1], 0.46, 0.085, 0.75).shard([k * 0.69, 0.8, 0.09], [k, 0.02, 0.32], 0.32, 0.065, 0.75).shard([k * 0.69, 0.8, -0.13], [k, 0.05, -0.45], 0.34, 0.068, 0.75); sh.vein([[k * 0.86, 0.945, 0.045], [k * 0.94, 0.985, 0.04], [k * 1.01, 0.99, 0.028], [k * 1.08, 1.025, 0.012]], 0.008); put('Torso', sh, `Pauldron_${side}`);
    const up = limb(() => 0.148); put(`Arm_${side}`, S().core(up, 0.04, -0.4, 4, 20).sleeve(up, 4, 0.02, -0.38, Math.PI / 4, { lift: 0.05 }), `UpperArm_${side}`);
    const low = limb((y) => 0.146 + 0.05 * Math.max(0, Math.min(1, (0.06 - y) / 0.32))); put(`Forearm_${side}`, S().core(low, 0.09, -0.27, 4, 20).sleeve(low, 4, 0.08, -0.26, Math.PI / 4, { lift: 0.055, point: 0.12 }).shard([k * 0.17, -0.2, -0.02], [k * 0.5, 1, -0.25], 0.36, 0.055, 0.5), `Gauntlet_${side}`);
    const ball: Surface = (a, y, lift) => { const v = y * Math.PI, r = 0.156 + lift; return [Math.sin(a) * Math.sin(v) * r, -0.03 + Math.cos(v) * r, Math.cos(a) * Math.sin(v) * r]; };
    put(`Hand_${side}`, S().core(ball, 0.02, 0.98, 10, 20).sleeve(ball, 5, 0.1, 0.56, 0, { lift: 0.026, gap: 0.05 }).sleeve(ball, 5, 0.5, 0.96, TAU / 10, { lift: 0.026, gap: 0.05 }).shard([k * 0.13, 0.0, 0.05], [k * -0.5, 1, 0.1], 0.16, 0.06), `Fist_${side}`);
    const th = limb((y) => 0.198 - 0.012 * y); put(`Leg_${side}`, S().core(th, 0.02, -0.56, 5, 22).sleeve(th, 4, 0.02, -0.34, Math.PI / 4, { lift: 0.05 }).sleeve(th, 4, -0.3, -0.58, 0, { lift: 0.045 }), `Thigh_${side}`);
    const cal = limb((y) => 0.186 + 0.045 * Math.max(0, Math.min(1, -y / 0.42))); put(`Shin_${side}`, S().core(cal, 0.06, -0.44, 5, 22).sleeve(cal, 4, 0.05, -0.43, Math.PI / 4, { lift: 0.05, point: 0.12 }).plate(cal, [[-0.42, 0.02], [0, 0.17], [0.42, 0.02], [0.3, -0.2], [0, -0.36], [-0.3, -0.2]], { lift: 0.12, rim: 0.3 }), `Greave_${side}`);
    // crystals that float behind him, like wings
    const wing = S(); for (const [x, y, dx, dy, h, r] of [[0.86, 0.72, 0.78, 0.6, 0.78, 0.12], [0.95, 0.38, 1, 0.1, 0.64, 0.1], [0.9, 0.08, 0.85, -0.42, 0.48, 0.085]]) { wing.shard([k * x, y, -0.42], [k * dx, dy, -0.1], h, r, 0.42); const L = Math.hypot(dx, dy); const q = (t: number, o: number): P3 => [k * (x + (dx / L) * h * t - (dy / L) * o), y + (dy / L) * h * t + (dx / L) * o, -0.42 + r * 0.46 - 0.06 * t]; wing.vein([q(0.06, 0), q(0.26, 0.012), q(0.44, -0.01), q(0.66, 0.006), q(0.82, 0)], 0.0085); } put('Torso', wing, `Wing_${side}`, true);
  }
  // --- the helm: a brow of plates, plates over the back of the head, a crown of crystals, blades by the ears
  const helm = S(); const H = { lift: 0.05, rim: 0.2 }; const B = { ...H, mirror: true };
  helm.plate(headOn, [[0, 1.44], [0.2, 1.4], [0.13, 1.25], [0, 1.2], [-0.13, 1.25], [-0.2, 1.4]], { lift: 0.075, rim: 0.28 }); helm.plate(headOn, [[0.24, 1.41], [0.55, 1.4], [0.56, 1.24], [0.16, 1.25]], B); helm.plate(headOn, [[0.59, 1.4], [0.98, 1.38], [1.04, 1.12], [0.72, 0.98], [0.6, 1.24]], B);
  helm.plate(headOn, [[1.05, 1.38], [1.75, 1.38], [1.72, 1.14], [1.1, 1.12]], B); helm.plate(headOn, [[1.82, 1.38], [2.5, 1.38], [2.55, 0.95], [1.8, 1.1]], B); helm.plate(headOn, [[2.57, 1.38], [3.1, 1.38], [3.1, 0.86], [2.62, 0.93]], B);
  for (const s of [1, -1]) {
    for (const [x, y, z, dx, dz, h, r] of [[0.2, 1.44, 0.3, 0.12, -0.3, 0.52, 0.1], [0.45, 1.42, 0.24, 0.32, -0.34, 0.42, 0.092], [0.69, 1.35, 0.16, 0.58, -0.38, 0.33, 0.082]]) helm.shard([s * x, y, z], [s * dx, 1, dz], h, r, 0.62);
    helm.vein([[s * 0.215, 1.5, 0.348], [s * 0.225, 1.6, 0.325], [s * 0.235, 1.68, 0.3], [s * 0.25, 1.78, 0.245]], 0.008);
    for (const [dy, dz, h] of [[0.75, -0.7, 0.44], [0, -1, 0.36], [-0.7, -0.75, 0.3]]) helm.shard([s * 1.12, 0.74 + dy * 0.14, -0.06 + dz * 0.08], [s * 0.3, dy, dz], h, 0.08, 0.42);
  }
  put('Head', helm, 'Helm');
  return out;
}
