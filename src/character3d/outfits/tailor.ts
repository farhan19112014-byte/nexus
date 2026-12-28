/**
 * The tailor: what the specialists' clothes are cut from. A garment is one piece from collar to hem that follows the body, with
 * a front that opens, soft folds, a lining, lapels that stand off the cloth, and shade painted into it where light does not reach.
 */
import type * as T3 from 'three';
import { TORSO, cloth, type Piece } from './kit';

export type Three = typeof T3; export type P3 = [number, number, number];
const sp = (w: number, m: number) => Math.sign(w) * Math.abs(w) ** m;
export const mix = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t)); export const ease = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
export const steps = (n: number, a: number, b: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
export const bump = (d: number, w: number) => Math.exp(-((d / w) ** 2));

export function sheet(THREE: Three, mat: T3.Material, rows: number, cols: number, f: (r: number, c: number) => P3, name: string): T3.Mesh {
  const pos: number[] = [], idx: number[] = []; for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) pos.push(...f(i / rows, j / cols));
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const p = i * (cols + 1) + j, q = p + cols + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.name = name; return m;
}
export function cord(THREE: Three, mat: T3.Material, pts: P3[], r: number, name: string): T3.Mesh { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), pts.length * 3, r, 7), mat); m.name = name; return m; }
export function ring(THREE: Three, mat: T3.Material, r: number, tube: number, y: number, name: string): T3.Mesh { const t = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 10, 36), mat); t.rotation.x = Math.PI / 2; t.position.y = y; t.name = name; return t; }
/** soft shade painted into the cloth: `f` is how much light reaches a point */
export function shade(THREE: Three, m: T3.Mesh, f: (x: number, y: number, z: number) => number): T3.Mesh {
  const p = m.geometry.getAttribute('position'), col: number[] = []; for (let i = 0; i < p.count; i++) { const k = Math.max(0, Math.min(1, f(p.getX(i), p.getY(i), p.getZ(i)))); const e = k * k; col.push(0.2 + 0.8 * e, 0.22 + 0.78 * e, 0.32 + 0.68 * e); }
  m.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return m;
}
/** a cloth that takes painted shade */
export const dyed = (THREE: Three, color: number, o: Partial<T3.MeshStandardMaterialParameters> = {}) => cloth(THREE, color, { vertexColors: true, ...o });

export interface Cut { top?: number; hem: number; /** the waist, or where the front stops being closed */ waist: number; pinch?: number; flare?: number; fold?: number; wide?: [number, number]; /** half the width of the front opening */ open: (y: number) => number }
export function cutOf(c: Cut) {
  const top = c.top ?? 0.945, pinch = c.pinch ?? 0.955, flare = c.flare ?? 0.1, A = TORSO.a * (c.wide?.[0] ?? 1.08), C = TORSO.c * (c.wide?.[1] ?? 1.13);
  const below = (y: number) => Math.max(0, (c.waist - y) / (c.waist - c.hem));
  const radius = (y: number) => { if (y > 0.46) { const s = sp(Math.min(1, (y - TORSO.cy) / (TORSO.b * 1.03)), 1 / TORSO.e1); return sp(Math.sqrt(Math.max(0, 1 - s * s)), TORSO.e1); } return y > c.waist ? mix(pinch, 1, ease((y - c.waist) / (0.46 - c.waist))) : pinch + flare * below(y) ** 1.25; };
  const fold = (u: number, y: number) => 1 + (c.fold ?? 0) * Math.sin(u * 8 + 0.6) * below(y) ** 0.8 * Math.min(1, Math.abs(Math.sin(u / 2)) * 1.6);
  const at = (u: number, y: number, q = 1): P3 => { const k = q * fold(u, y); return [A * radius(y) * k * sp(Math.sin(u), TORSO.e2), y, C * radius(y) * k * sp(Math.cos(u), TORSO.e2)]; };
  const angle = (x: number, y: number) => Math.asin(Math.max(-1, Math.min(1, sp(x / Math.max(1e-4, A * radius(y)), 1 / TORSO.e2))));
  /** a point `x` from the middle at height `y`, `lift` off the cloth */
  const on = (x: number, y: number, lift = 0): P3 => { const [px, , pz] = at(angle(x, y), y); return [px + lift * 0.35 * Math.sign(x) * Math.min(1, Math.abs(x) / 0.4), y, pz + lift]; };
  const around = (t: number, y: number, q = 1): P3 => { const u0 = angle(c.open(y), y); return at(u0 + (2 * Math.PI - 2 * u0) * t, y, q); };
  return { ...c, top, at, on, angle, around, A, C, below };
}
export type Pattern = ReturnType<typeof cutOf>;

/** the garment itself: shell, lining, hem, piping along the front, and a seam down the back */
export function garment(THREE: Three, p: Pattern, o: { shell: T3.MeshStandardMaterial; lining: T3.Material; seam: T3.Material; piping?: T3.Material; edge?: number; reach?: (x: number, y: number, z: number) => number }): T3.Object3D[] {
  const { hem, top, waist } = p; const body = sheet(THREE, o.shell, 60, 84, (r, c) => p.around(c, mix(hem, top, r)), 'Outfit_Shell'); const inner = sheet(THREE, o.lining, 40, 60, (r, c) => p.around(c, mix(hem, top, r), 0.985), 'Outfit_Lining');
  shade(THREE, body, (x, y, z) => { const ax = Math.abs(x); return 1 - 0.32 * ease((ax - 0.42) / 0.2) * bump(y - 0.42, 0.34) * (y > waist ? 1 : 0) - 0.4 * ease((y - 0.8) / 0.16) - (y < waist ? (p.fold ? 0.24 : 0) * (0.5 - 0.5 * Math.sin(Math.atan2(x / p.A, z / p.C) * 8 + 0.6)) * p.below(y) ** 0.6 : 0) - (o.reach?.(x, y, z) ?? 0); });
  const out: T3.Object3D[] = [body, inner, cord(THREE, o.seam, steps(48, 0, 1).map((c) => p.around(c, hem)), 0.012, 'Outfit_Hem'), cord(THREE, o.seam, steps(20, hem + 0.02, 0.86).map((y) => p.at(Math.PI, y, 1.004)), 0.0036, 'Outfit_BackSeam')];
  if (o.piping) for (const s of [1, -1]) out.push(cord(THREE, o.piping, steps(30, hem, 0.9).map((y) => p.on(s * p.open(y), y, 0.004)), o.edge ?? 0.0105, `Outfit_Piping_${s > 0 ? 'L' : 'R'}`));
  return out;
}
/** a lapel or collar: stands off the cloth from the edge of the opening, `w(t)` wide from bottom to top */
export function flap(THREE: Three, p: Pattern, mat: T3.Material, s: number, y0: number, y1: number, w: (t: number) => number, slant: number, name: string, rim: T3.Material = mat): T3.Object3D[] {
  const f = (r: number, c: number): P3 => { const y = mix(y0, y1, r); return p.on(s * (p.open(y) - 0.004 + w(r) * c), y + slant * c, 0.018 + 0.03 * Math.sin(c * 2.1)); };
  return [sheet(THREE, mat, 22, 8, f, name), cord(THREE, rim, [...steps(6, 0, 1).map((c) => f(0, c)), ...steps(12, 0, 1).slice(1).map((r) => f(r, 1)), ...steps(6, 1, 0).slice(1).map((c) => f(1, c))], 0.0075, `${name}_Edge`)];
}
/** sleeves with folds at the elbow; `bell` widens them towards the hand */
export function sleeve(THREE: Three, mat: T3.MeshStandardMaterial, o: { bell?: number; short?: boolean } = {}): Piece[] {
  const lathe = (pts: [number, number][], name: string, f: (x: number, y: number) => number) => { const m = new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(26), 32), mat); m.name = name; return shade(THREE, m, f); }; const b = o.bell ?? 0;
  return (['L', 'R'] as const).flatMap((s): Piece[] => { const k = s === 'L' ? 1 : -1; const side = (x: number) => 0.3 * ease((-k * x - 0.02) / 0.14);
    return [{ attach: `Arm_${s}`, object: lathe([[0.001, 0.165], [0.09, 0.145], [0.152, 0.08], [0.168, 0], [0.16, -0.1], [0.151 + b * 0.2, -0.2], [0.157 + b * 0.25, -0.26], [0.15 + b * 0.3, -0.31], [0.153 + b * 0.3, -0.36], [0.14 + b * 0.2, -0.43]], `Outfit_Sleeve_${s}`, (x, y) => 1 - 0.35 * bump(y + 0.43, 0.1) - side(x) - 0.14 * bump(y + 0.31, 0.025)) },
      { attach: `Forearm_${s}`, object: lathe(b ? [[0.12, 0.13], [0.152, 0.06], [0.165 + b * 0.4, 0], [0.17 + b * 0.7, -0.08], [0.172 + b, -0.17], [0.165 + b, -0.19], [0.13, -0.17]] : [[0.12, 0.13], [0.147, 0.06], [0.153, 0], [0.144, -0.05], [0.147, -0.1], [0.143, -0.19]], `Outfit_Forearm_${s}`, (x, y) => 1 - 0.4 * bump(y + 0.16, 0.05) - side(x) - 0.14 * bump(y + 0.05, 0.02)) }]; });
}
/** hands in gloves; the thumb is his own shape */
export function gloves(THREE: Three, mat: T3.Material, rim: T3.Material): Piece[] {
  return (['L', 'R'] as const).map((s): Piece => { const k = s === 'L' ? 1 : -1; const g = new THREE.Group(); g.name = `Outfit_Glove_${s}`; const palm = new THREE.Mesh(new THREE.SphereGeometry(0.157, 32, 22), mat); palm.position.y = -0.03; const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.1, 6, 18), mat); thumb.position.set(k * 0.1, 0.06, 0.05); thumb.rotation.z = k * 0.6; g.add(palm, thumb, ring(THREE, rim, 0.108, 0.017, 0.098, 'Outfit_GloveRim')); return { attach: `Hand_${s}`, object: g, accessory: true }; });
}
/** joins the small parts that share a material: a few draws instead of a hundred */
export function pack(THREE: Three, pieces: Piece[]): Piece[] {
  for (const { object: root } of pieces) {
    const at = root.position.clone(), q = root.quaternion.clone(), sc = root.scale.clone(); root.position.set(0, 0, 0); root.quaternion.identity(); root.scale.set(1, 1, 1); root.updateMatrixWorld(true); const by = new Map<T3.Material, T3.Mesh[]>();
    root.traverse((o) => { const m = o as T3.Mesh; if (m !== root && m.isMesh && !Array.isArray(m.material) && !(m.material as T3.MeshStandardMaterial).vertexColors && !(m.material as T3.MeshStandardMaterial).map) by.set(m.material, [...(by.get(m.material) ?? []), m]); });
    for (const [mat, list] of by) { if (list.length < 2) continue; const pos: number[] = [], nor: number[] = [], idx: number[] = []; const v = new THREE.Vector3(), N = new THREE.Matrix3();
      for (const m of list) { const g = m.geometry, p = g.getAttribute('position'), n = g.getAttribute('normal'), i0 = pos.length / 3; N.getNormalMatrix(m.matrixWorld); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(N).normalize(); nor.push(v.x, v.y, v.z); } const I = g.index; for (let i = 0; i < (I ? I.count : p.count); i++) idx.push(i0 + (I ? I.getX(i) : i)); m.removeFromParent(); g.dispose(); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); const one = new THREE.Mesh(g, mat); one.name = `${root.name}_${list[0].name || 'Part'}`; root.add(one); }
    root.position.copy(at); root.quaternion.copy(q); root.scale.copy(sc);
  }
  return pieces;
}
/** a printed card or label, drawn once */
export function printed(THREE: Three, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, plain: number): T3.Material {
  const c = typeof document === 'undefined' ? null : document.createElement('canvas'); if (c) { c.width = w; c.height = h; } const g = c?.getContext('2d'); if (!c || !g) return cloth(THREE, plain, { roughness: 0.35 });
  draw(g); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.32 });
}
