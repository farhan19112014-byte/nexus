/** Scientist outfit: a tailored white lab coat to the knee, belted, with graphite lapels and turned-back cuffs and teal piping;
 * under it a ribbed black turtleneck with a glowing atom. Lab gloves, an ID badge, pens, glowing vials on the belt, and
 * brass goggles pushed up on the forehead. */
import type * as T3 from 'three';
import { SHIRT, TORSO, cloth, glow, headAt, metal, onLayer, torsoLayer, trousers, type Piece } from './kit';

type Three = typeof T3; type P3 = [number, number, number];
const sp = (w: number, m: number) => Math.sign(w) * Math.abs(w) ** m;
const mix = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t)); const ease = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
const TOP = 0.945, HEM = -0.66, BELT = 0.085;
/** the coat's cut: the body's shape above the chest, straight to a drawn-in waist, then flared to the knee */
function radius(y: number): number {
  if (y > 0.46) { const s = sp(Math.min(1, (y - TORSO.cy) / (TORSO.b * 1.03)), 1 / TORSO.e1); return sp(Math.sqrt(Math.max(0, 1 - s * s)), TORSO.e1); }
  return y > BELT ? mix(0.945, 1, ease((y - BELT) / 0.36)) : 0.945 + 0.125 * ((BELT - y) / (BELT - HEM)) ** 1.25;
}
const A = TORSO.a * 1.08, C = TORSO.c * 1.13;
/** half the width of the opening: a V above the belt, falling open below it */
const open = (y: number) => (y > BELT ? 0.035 + 0.27 * ease((y - BELT) / 0.95) ** 0.8 : 0.035 + 0.13 * ((BELT - y) / (BELT - HEM)) ** 0.9);
/** a point of the coat's surface at the angle u (0 = front, + = his left) */
/** the skirt falls in soft folds that grow towards the hem */
const fold = (u: number, y: number) => (y < BELT ? 1 + 0.034 * Math.sin(u * 8 + 0.6) * ((BELT - y) / (BELT - HEM)) ** 0.8 * Math.min(1, Math.abs(Math.sin(u / 2)) * 1.6) : 1);
const at = (u: number, y: number, q = 1): P3 => { const k = q * fold(u, y); return [A * radius(y) * k * sp(Math.sin(u), TORSO.e2), y, C * radius(y) * k * sp(Math.cos(u), TORSO.e2)]; };
const angle = (x: number, y: number) => Math.asin(Math.max(-1, Math.min(1, sp(x / Math.max(1e-4, A * radius(y)), 1 / TORSO.e2))));
/** the same, by its distance x from the middle, `lift` off the cloth */
const on = (x: number, y: number, lift = 0): P3 => { const [px, , pz] = at(angle(x, y), y); return [px + lift * 0.35 * Math.sign(x) * Math.min(1, Math.abs(x) / 0.4), y, pz + lift]; };

/** the coat below the belt as a cloth: a point of its rest shape, `c` = 0–1 from one front edge round the back to the other; and back again */
export const SKIRT = { top: BELT - 0.03, hem: HEM };
export function skirtAt(c: number, y: number): P3 { const u0 = angle(open(y), y); return at(u0 + (2 * Math.PI - 2 * u0) * c, y); }
export function skirtParam(x: number, y: number, z: number): number { const r = radius(y); let u = Math.atan2(sp(x / (A * r), 1 / TORSO.e2), sp(z / (C * r), 1 / TORSO.e2)); if (u < 0) u += Math.PI * 2; const u0 = angle(open(y), y); return (u - u0) / (2 * Math.PI - 2 * u0); }

function sheet(THREE: Three, mat: T3.Material, rows: number, cols: number, f: (r: number, c: number) => P3, name: string): T3.Mesh {
  const pos: number[] = [], idx: number[] = [], uv: number[] = [];
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) { pos.push(...f(i / rows, j / cols)); uv.push(j / cols, i / rows); }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const p = i * (cols + 1) + j, q = p + cols + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.name = name; return m;
}
function cord(THREE: Three, mat: T3.Material, pts: P3[], r: number, name: string): T3.Mesh {
  const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), pts.length * 3, r, 7), mat); m.name = name; return m;
}
const steps = (n: number, a: number, b: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

/** paints soft shade into the cloth: `f` says how much light reaches a point (1 = all of it) */
function shade(THREE: Three, m: T3.Mesh, mat: T3.MeshStandardMaterial, f: (x: number, y: number, z: number) => number): T3.Mesh {
  const p = m.geometry.getAttribute('position'), col: number[] = []; for (let i = 0; i < p.count; i++) { const k = Math.max(0, Math.min(1, f(p.getX(i), p.getY(i), p.getZ(i)))); const e = k * k; col.push(0.13 + 0.87 * e, 0.18 + 0.82 * e, 0.3 + 0.7 * e); }   // shade on white cloth is blue
  m.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); m.material = mat; return m;
}
const bump = (d: number, w: number) => Math.exp(-((d / w) ** 2));
/** joins the small parts of a group that share a material, so that he costs a few draws and not a hundred */
function pack(THREE: Three, root: T3.Object3D): T3.Object3D {
  root.updateMatrixWorld(true); const back = root.matrixWorld.clone().invert(); const by = new Map<T3.Material, T3.Mesh[]>();
  root.traverse((o) => { const m = o as T3.Mesh; if (m.isMesh && !Array.isArray(m.material) && !(m.material as T3.MeshStandardMaterial).vertexColors) by.set(m.material, [...(by.get(m.material) ?? []), m]); });
  for (const [mat, list] of by) {
    if (list.length < 2) continue; const pos: number[] = [], nor: number[] = [], idx: number[] = []; const v = new THREE.Vector3(), M = new THREE.Matrix4(), N = new THREE.Matrix3();
    for (const m of list) { const g = m.geometry, p = g.getAttribute('position'), n = g.getAttribute('normal'), at0 = pos.length / 3; M.multiplyMatrices(back, m.matrixWorld); N.getNormalMatrix(M); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(M); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(N).normalize(); nor.push(v.x, v.y, v.z); } const I = g.index; for (let i = 0; i < (I ? I.count : p.count); i++) idx.push(at0 + (I ? I.getX(i) : i)); m.removeFromParent(); g.dispose(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); const one = new THREE.Mesh(g, mat); one.name = `${root.name}_${list[0].name || 'Part'}`; root.add(one);
  }
  return root;
}
function atom(THREE: Three, mat: T3.Material, r: number, wire: number): T3.Group {
  const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const o = new THREE.Mesh(new THREE.TorusGeometry(r, wire, 8, 44), mat); o.scale.y = 0.36; o.rotation.z = (i * Math.PI) / 3; g.add(o); }
  g.add(new THREE.Mesh(new THREE.SphereGeometry(r * 0.24, 14, 10), mat)); return g;
}
/** the face of his ID card, drawn once */
function card(THREE: Three): T3.Material {
  if (typeof document === 'undefined') return cloth(THREE, 0xf4f8fc, { roughness: 0.35 });
  const c = document.createElement('canvas'); c.width = 192; c.height = 256; const g = c.getContext('2d'); if (!g) return cloth(THREE, 0xf4f8fc, { roughness: 0.35 });
  g.fillStyle = '#f6fafd'; g.fillRect(0, 0, 192, 256); g.fillStyle = '#0f9f93'; g.fillRect(0, 0, 192, 52); g.fillStyle = '#ffffff'; g.font = '700 25px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('NEXUS LAB', 96, 35);
  g.fillStyle = '#d7e6f0'; g.beginPath(); g.roundRect(50, 66, 92, 92, 12); g.fill(); g.fillStyle = '#22304a'; g.beginPath(); g.roundRect(60, 82, 72, 58, 16); g.fill(); g.fillStyle = '#4fd8f5'; g.beginPath(); g.roundRect(73, 98, 14, 19, 6); g.roundRect(105, 98, 14, 19, 6); g.fill(); g.fillRect(85, 125, 22, 4);
  g.fillStyle = '#14233a'; g.font = '800 28px system-ui, sans-serif'; g.fillText('DR. NEXUS', 96, 192); g.fillStyle = '#5b6f86'; g.font = '600 18px system-ui, sans-serif'; g.fillText('Chief Scientist', 96, 216);
  for (let i = 0; i < 24; i++) if ((i * 7) % 5 !== 1) { g.fillStyle = '#14233a'; g.fillRect(36 + i * 5, 228, 2 + (i % 3), 16); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.32 });
}

export function build(THREE: Three): Piece[] {
  const coat = cloth(THREE, 0xe2e7ee, { roughness: 0.74 }), lining = cloth(THREE, 0x7f8da6, { roughness: 0.9, side: THREE.BackSide }), graphite = cloth(THREE, 0x263247, { roughness: 0.55 }), seam = cloth(THREE, 0xaab5c4, { roughness: 0.9 });
  const black = cloth(THREE, 0x10151f, { roughness: 0.86 }), teal = glow(THREE, 0x12b8a8, 0.35), cyan = glow(THREE, 0x39e6ff, 1.4), leather = cloth(THREE, 0x3a2a22, { roughness: 0.5 }), pants = cloth(THREE, 0x1b2536, { roughness: 0.78 });
  const brass = metal(THREE, 0xc9963c), steel = metal(THREE, 0xc4ced8), rubber = cloth(THREE, 0x1a202b, { roughness: 0.6 }), glove = cloth(THREE, 0x17a598, { roughness: 0.46 });
  const torso = new THREE.Group(); torso.name = 'Outfit_Scientist'; const add = (...o: T3.Object3D[]) => torso.add(...o);
  // --- turtleneck: a ribbed, folded collar
  add(torsoLayer(THREE, black, { scale: SHIRT, name: 'Outfit_Shirt', hem: -0.06 }));
  for (const [i, y] of [0.945, 0.972, 0.999, 1.026].entries()) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.246 - i * 0.004, 0.021, 8, 48), black); t.rotation.x = Math.PI / 2; t.position.y = y; t.name = 'Outfit_Turtleneck'; add(t); }
  const emblem = atom(THREE, cyan, 0.092, 0.0068); emblem.name = 'Outfit_Emblem'; emblem.position.set(0, 0.62, onLayer(0, 0.62, SHIRT) + 0.022); add(emblem);
  // --- the coat, one piece from the collar to the knee
  coat.side = THREE.FrontSide; const white = coat.clone(); white.vertexColors = true; white.color.set(0xd6dce6); const sleeveWhite = white.clone(); sleeveWhite.side = THREE.DoubleSide;
  // light that does not reach under the lapels, the belt, the arms and the head
  const reach = (x: number, y: number, z: number) => {
    const ax = Math.abs(x), front = z > 0 ? 1 : 0; const edge = y > 0.36 && y < 0.93 ? open(y) + (y < 0.75 ? 0.012 + 0.165 * ease((y - 0.36) / 0.385) ** 0.85 : 0.1) : 9;
    return 1 - 0.42 * front * bump(ax - edge - 0.02, 0.04) - 0.5 * (y < BELT ? bump(y - BELT + 0.05, 0.06) : 0.55 * bump(y - BELT - 0.05, 0.05)) - 0.4 * ease((ax - 0.42) / 0.2) * bump(y - 0.42, 0.34) * (y > BELT ? 1 : 0) - 0.4 * ease((y - 0.8) / 0.16) - (y < BELT ? 0.22 * (0.5 - 0.5 * Math.sin(Math.atan2(x / A, z / C) * 8 + 0.6)) * ((BELT - y) / (BELT - HEM)) ** 0.6 : 0);
  };
  for (const m of [coat, lining]) { const s = sheet(THREE, m, 64, 84, (r, c) => { const y = mix(HEM, TOP, r); const u0 = angle(open(y), y); return at(u0 + (2 * Math.PI - 2 * u0) * c, y, m === lining ? 0.985 : 1); }, m === coat ? 'Outfit_Shell' : 'Outfit_Lining'); add(m === coat ? shade(THREE, s, white, reach) : s); }
  for (const s of [1, -1]) {
    const S = s > 0 ? 'L' : 'R';
    add(cord(THREE, teal, steps(30, HEM, 0.9).map((y) => on(s * open(y), y, 0.004)), 0.0115, `Outfit_Piping_${S}`));
    // the lapel, and above the notch the collar: they stand off the cloth and are lined
    const flap = (y0: number, y1: number, w: (t: number) => number, slant: number, name: string) => {
      const p = (r: number, c: number): P3 => { const y = mix(y0, y1, r); const e = open(y); return on(s * (e - 0.004 + w(r) * c), y + slant * c, 0.012 + 0.03 * Math.sin(c * 2.1) + 0.006); };
      const mat = graphite; add(sheet(THREE, mat, 22, 8, p, name)); const rim: P3[] = [...steps(6, 0, 1).map((c) => p(0, c)), ...steps(12, 0, 1).slice(1).map((r) => p(r, 1)), ...steps(6, 1, 0).slice(1).map((c) => p(1, c))]; add(cord(THREE, mat, rim, 0.0075, `${name}_Edge`));
    };
    flap(0.36, 0.745, (t) => 0.012 + 0.165 * ease(t) ** 0.85, 0.004, `Outfit_Lapel_${S}`); flap(0.782, 0.915, (t) => 0.112 - 0.03 * t, 0.012, `Outfit_Collar_${S}`);
    // seams that follow the body
    add(cord(THREE, seam, steps(14, BELT + 0.05, 0.56).map((y) => on(s * (0.4 + 0.03 * Math.sin(y * 3)), y, 0.002)), 0.0034, `Outfit_Seam_${S}`), cord(THREE, seam, steps(14, HEM + 0.04, BELT - 0.05).map((y) => on(s * (0.43 + (BELT - y) * 0.06), y, 0.002)), 0.0034, `Outfit_Seam_${S}2`));
    // skirt pockets with a graphite flap
    add(sheet(THREE, graphite, 6, 10, (r, c) => on(s * mix(0.24, 0.45, c), -0.235 + 0.075 * r - 0.012 * Math.sin(c * Math.PI), 0.03 - 0.012 * r), `Outfit_SkirtPocket_${S}`));
    for (const y of [0.2, 0.31]) { if (s < 0) continue; const b = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, 0.014, 20), steel); b.rotation.x = Math.PI / 2; b.position.set(...on(open(y) + 0.05, y, 0.01)); b.name = 'Outfit_Button'; add(b); }
  }
  add(cord(THREE, coat, steps(48, 0, 1).map((c) => { const u0 = angle(open(HEM), HEM); return at(u0 + (2 * Math.PI - 2 * u0) * c, HEM); }), 0.013, 'Outfit_Hem'), cord(THREE, seam, steps(20, HEM + 0.02, 0.86).map((y) => at(Math.PI, y, 1.004)), 0.0036, 'Outfit_BackSeam'));
  // the collar stands up behind the neck
  for (const [m, k] of [[graphite, 1], [coat, 1.03]] as const) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.335 * k, 0.315 * k, 0.1, 44, 1, true, 1.62, Math.PI * 2 - 3.24), m); c.scale.z = 0.94; c.position.y = 0.965; c.name = 'Outfit_StandCollar'; add(c); }
  // --- the belt: buckle, vials, pouch
  add(sheet(THREE, leather, 4, 84, (r, c) => { const y = BELT - 0.043 + 0.086 * r; return at(c * Math.PI * 2, BELT, 1.032 + 0.014 * Math.sin(r * Math.PI)).map((v, i) => (i === 1 ? y : v)) as P3; }, 'Outfit_Belt'));
  const buckle = new THREE.Group(); buckle.name = 'Outfit_Buckle'; const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.026, 6), brass); plate.rotation.set(Math.PI / 2, Math.PI / 6, 0); const core = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.012, 6), graphite); core.rotation.copy(plate.rotation); core.position.z = 0.015; const mark = atom(THREE, cyan, 0.032, 0.0036); mark.position.z = 0.026; buckle.add(plate, core, mark); buckle.position.set(0, BELT, at(0, BELT, 1.05)[2] + 0.012); add(buckle);
  const vials = new THREE.Group(); vials.name = 'Outfit_Vials'; const empty = cloth(THREE, 0xa9c3d0, { roughness: 0.2 });
  for (const [i, col] of [0x0088b8, 0xc4005e, 0x4a9a00].entries()) { const v = new THREE.Group(); const liquid = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.066, 6, 18), cloth(THREE, col, { roughness: 0.4 })); liquid.position.y = -0.017; const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.0255, 0.0255, 0.06, 18), empty); shell.position.y = 0.04; const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.026, 16), steel); cap.position.y = 0.074; const loop = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.009, 8, 20), leather); loop.rotation.x = Math.PI / 2; loop.position.y = 0.012; v.add(liquid, shell, cap, loop); const p = on(-(0.2 + i * 0.075), BELT, 0.05); v.position.set(p[0], BELT + 0.012, p[2]); vials.add(v); }
  const pouch = new THREE.Group(); pouch.name = 'Outfit_Pouch'; const bag = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.07, 6, 18), leather); bag.rotation.z = Math.PI / 2; bag.scale.set(1.15, 1, 0.62); const lid = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.105, 6, 16), graphite); lid.rotation.z = Math.PI / 2; lid.position.set(0, 0.034, 0.012); lid.scale.set(1, 1, 0.9); const snap = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 10), brass); snap.position.set(0, 0.012, 0.042); pouch.add(bag, lid, snap); { const p = on(0.3, BELT, 0.045); pouch.position.set(p[0], BELT - 0.01, p[2]); pouch.rotation.y = 0.32; }
  // --- chest: pocket and pens on his left, the ID card on his right
  const pocket = new THREE.Group(); pocket.name = 'Outfit_Pocket'; pocket.add(sheet(THREE, coat, 8, 8, (r, c) => on(mix(0.29, 0.45, c), mix(0.34, 0.5, r) - 0.014 * Math.sin(c * Math.PI) * (1 - r), 0.012), 'Outfit_PocketBag'), cord(THREE, seam, [on(0.29, 0.5, 0.013), on(0.288, 0.35, 0.013), on(0.37, 0.326, 0.013), on(0.452, 0.35, 0.013), on(0.45, 0.5, 0.013)], 0.0036, 'Outfit_PocketStitch'), sheet(THREE, graphite, 3, 8, (r, c) => on(mix(0.284, 0.456, c), mix(0.478, 0.512, r), 0.017), 'Outfit_PocketWelt'));
  for (const [x, col, h] of [[0.33, 0xe8443a, 0.545], [0.372, 0x2f7bff, 0.553], [0.413, 0x16202e, 0.538]] as const) { const pen = new THREE.Group(); const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.0115, 0.07, 5, 12), cloth(THREE, col, { roughness: 0.3 })); const clip = new THREE.Mesh(new THREE.BoxGeometry(0.0055, 0.06, 0.005), steel); clip.position.set(0, -0.004, 0.014); pen.add(body, clip); pen.position.set(...on(x, h, 0.012)); pocket.add(pen); }
  const id = new THREE.Group(); id.name = 'Outfit_Badge'; const face = card(THREE); const plain = cloth(THREE, 0xeaf1f7, { roughness: 0.35 }); const pvc = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.2, 0.01), [plain, plain, plain, plain, face, plain]); pvc.position.y = -0.125; const strap = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.05, 0.006), teal); strap.position.y = -0.012; const grip = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.022, 0.016), steel); id.add(pvc, strap, grip); { const p = on(-0.37, 0.52, 0.03); id.position.set(...p); id.rotation.set(-0.02, -0.3, 0.05); }
  // --- arms: sleeves with turned-back cuffs, a patch on the shoulder, gloves
  const out: Piece[] = [{ attach: 'Torso', object: torso }, ...[vials, pouch, pocket, id].map((object): Piece => ({ attach: 'Torso', object, accessory: true }))];
  const ring = (mat: T3.Material, r: number, tube: number, y: number, name: string) => { const t = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 10, 36), mat); t.rotation.x = Math.PI / 2; t.position.y = y; t.name = name; return t; };
  const sleeve = (pts: [number, number][], name: string, mat: T3.Material, light?: (x: number, y: number) => number) => { const m = new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(26), 32), mat); m.name = name; return light ? shade(THREE, m, sleeveWhite, light) : m; };
  const cloth2 = cloth(THREE, 0xe2e7ee, { roughness: 0.74 });
  for (const s of ['L', 'R'] as const) {
    const k = s === 'L' ? 1 : -1;
    out.push({ attach: `Arm_${s}`, object: sleeve([[0.001, 0.165], [0.09, 0.145], [0.152, 0.08], [0.168, 0], [0.16, -0.1], [0.151, -0.2], [0.157, -0.26], [0.15, -0.31], [0.153, -0.36], [0.14, -0.43]], `Outfit_Sleeve_${s}`, cloth2, (x, y) => 1 - 0.35 * bump(y + 0.43, 0.1) - 0.3 * ease((-k * x - 0.02) / 0.14) - 0.16 * bump(y + 0.2, 0.03) - 0.14 * bump(y + 0.31, 0.025)) });
    out.push({ attach: `Forearm_${s}`, object: sleeve([[0.12, 0.13], [0.147, 0.06], [0.153, 0], [0.144, -0.05], [0.147, -0.1], [0.143, -0.19]], `Outfit_Forearm_${s}`, cloth2, (x, y) => 1 - 0.55 * bump(y + 0.12, 0.05) - 0.3 * ease((-k * x - 0.02) / 0.14) - 0.14 * bump(y + 0.05, 0.02)) });
    const cuff = new THREE.Group(); cuff.name = `Outfit_Cuff_${s}`; cuff.add(sleeve([[0.13, -0.245], [0.158, -0.243], [0.165, -0.2], [0.168, -0.13], [0.16, -0.122], [0.14, -0.125]], 'Outfit_CuffBand', graphite), ring(teal, 0.166, 0.008, -0.135, 'Outfit_CuffPiping')); const stud = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10), steel); stud.position.set(k * 0.166, -0.19, 0.02); cuff.add(stud); out.push({ attach: `Forearm_${s}`, object: cuff });
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), graphite); elbow.scale.set(0.95, 1.05, 0.62); elbow.position.set(0, 0.0, -0.1); elbow.name = `Outfit_ElbowPatch_${s}`; out.push({ attach: `Forearm_${s}`, object: elbow });
    const hand = new THREE.Group(); hand.name = `Outfit_Glove_${s}`; const palm = new THREE.Mesh(new THREE.SphereGeometry(0.157, 32, 22), glove); palm.position.y = -0.03; const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.1, 6, 18), glove); thumb.position.set(k * 0.1, 0.06, 0.05); thumb.rotation.z = k * 0.6; hand.add(palm, thumb, ring(glove, 0.108, 0.017, 0.098, 'Outfit_GloveRim')); out.push({ attach: `Hand_${s}`, object: hand, accessory: true });
  }
  const patch = new THREE.Group(); patch.name = 'Outfit_Patch'; const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.012, 32), graphite); disc.rotation.x = Math.PI / 2; const edge = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.007, 8, 36), teal); const small = atom(THREE, cyan, 0.044, 0.0045); small.position.z = 0.012; patch.add(disc, edge, small); patch.position.set(0.12, -0.05, 0.112); patch.rotation.y = 0.82; out.push({ attach: 'Arm_L', object: patch, accessory: true });
  // --- goggles, pushed up: rubber seal, brass ring with rivets, a domed lens from teal to violet
  const gog = new THREE.Group(); gog.name = 'Outfit_Goggles'; const lens = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.05, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.04, emissive: 0x0b5566, emissiveIntensity: 0.35 });
  // the strap runs round the head, over the ears: from the goggles down to the back
  const strap2 = (a: number) => 1.27 + 0.13 * Math.cos(a) + 0.02 * Math.cos(2 * a); const around = (a: number, y: number, off: number): P3 => { const R = headAt(a, y) + off; return [Math.sin(a) * R, y, Math.cos(a) * R]; };
  const a0 = 0.56, a1 = Math.PI * 2 - 0.56; gog.add(sheet(THREE, rubber, 6, 90, (r, c) => { const a = mix(a0, a1, c); return around(a, strap2(a) - 0.055 + 0.11 * r, 0.012 + 0.02 * Math.sin(r * Math.PI) ** 0.5); }, 'Outfit_Strap'));
  for (const e of [-0.045, 0.045]) gog.add(cord(THREE, leather, steps(60, a0, a1).map((a) => around(a, strap2(a) + e, 0.027)), 0.0065, 'Outfit_StrapEdge'));
  for (const s of [1, -1]) {
    const eye = new THREE.Group(); const part = (g: T3.BufferGeometry, m: T3.Material, z: number) => { const o = new THREE.Mesh(g, m); o.rotation.x = Math.PI / 2; o.position.z = z; eye.add(o); return o; };
    part(new THREE.CylinderGeometry(0.205, 0.238, 0.1, 44), rubber, -0.05); part(new THREE.CylinderGeometry(0.208, 0.208, 0.07, 48), brass, 0.03);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.025, 14, 56), brass); lip.position.z = 0.068; eye.add(lip);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.39; const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.0105, 10, 8), steel); rivet.position.set(Math.cos(a) * 0.193, Math.sin(a) * 0.193, 0.091); eye.add(rivet); }
    const dome = new THREE.SphereGeometry(0.176, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2); const q = dome.getAttribute('position'); const col: number[] = []; const c1 = new THREE.Color(0x24e0e6), c2 = new THREE.Color(0x5a4dff), t = new THREE.Color(); for (let i = 0; i < q.count; i++) { t.copy(c1).lerp(c2, Math.max(0, Math.min(1, 0.5 + (q.getZ(i) * 0.9 + q.getX(i) * 0.5) / 0.3))); col.push(t.r, t.g, t.b); } dome.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const glass = part(dome, lens, 0.062); glass.scale.y = 0.36; const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.05, 14), brass); knob.rotation.z = Math.PI / 2; knob.position.set(s * 0.228, 0.03, 0.03); eye.add(knob);
    eye.position.set(s * 0.27, 1.45, 0.66); eye.rotation.set(-0.5, s * 0.13, 0); gog.add(eye);
    const clasp = new THREE.Group(); for (const [w, h, x, y] of [[0.018, 0.15, -0.05, 0], [0.018, 0.15, 0.05, 0], [0.118, 0.018, 0, 0.066], [0.118, 0.018, 0, -0.066]]) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.02), brass); o.position.set(x, y, 0); clasp.add(o); }
    const ca = 1.32; clasp.position.set(...around(s * ca, strap2(ca), 0.04)); clasp.rotation.set(0, s * (ca + 0.12), 0); gog.add(clasp);
  }
  for (const dy of [-0.022, 0.022]) { const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.11, 4, 12), brass); b.rotation.z = Math.PI / 2; b.position.set(0, 1.46 + dy, 0.71); gog.add(b); }
  for (const p of out) { const { position, quaternion } = p.object; const at0 = position.clone(), q0 = quaternion.clone(); position.set(0, 0, 0); quaternion.identity(); pack(THREE, p.object); position.copy(at0); quaternion.copy(q0); }
  return [...out, { attach: 'Head', object: pack(THREE, gog), accessory: true }, ...trousers(THREE, pants)];
}
