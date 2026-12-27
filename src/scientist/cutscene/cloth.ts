/** The skirt of his coat as real cloth, for the film: a net of points that hangs from the belt, falls, folds over his legs and
 * lies on the floor. Everything sewn to it (piping, pockets, seams, hem, lining) moves with it. */
import type * as T3 from 'three';
import { SKIRT, skirtAt, skirtParam } from '../../character3d/outfits/scientist';

type Three = typeof T3; const COLS = 45, ROWS = 12, N = COLS * ROWS, STEP = 1 / 60;
/** what the cloth lies on or is blown by: the height of the floor (none = null), a seat, and the wind */
export interface Around { floor: number | null; seat?: { x: number; z: number; w: number; d: number; y: number } | null; wind?: [number, number, number] }
interface Bound { mesh: T3.Mesh; idx: number[]; cell: Int32Array; w: Float32Array; off: Float32Array; nor: Float32Array }

export function makeSkirt(THREE: Three, torso: T3.Object3D, body: { legs: [T3.Object3D, T3.Object3D, T3.Object3D][] }) {
  const y = (r: number) => SKIRT.top + ((SKIRT.hem - SKIRT.top) * r) / (ROWS - 1); const rest = new Float32Array(N * 3); for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) rest.set(skirtAt(c / (COLS - 1), y(r)), (r * COLS + c) * 3);
  const pos = new Float32Array(N * 3), old = new Float32Array(N * 3), loc = new Float32Array(rest), goal = new Float32Array(N * 3); const at = (r: number, c: number) => r * COLS + c;
  // threads: along, down, across, and stiffer ones that keep it from crumpling
  const A: number[] = [], B: number[] = [], L: number[] = [], K: number[] = []; const tie = (a: number, b: number, k: number) => { A.push(a); B.push(b); L.push(Math.hypot(rest[a * 3] - rest[b * 3], rest[a * 3 + 1] - rest[b * 3 + 1], rest[a * 3 + 2] - rest[b * 3 + 2])); K.push(k); };
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { if (c + 1 < COLS) tie(at(r, c), at(r, c + 1), 1); if (r + 1 < ROWS) tie(at(r, c), at(r + 1, c), 1); if (r + 1 < ROWS && c + 1 < COLS) { tie(at(r, c), at(r + 1, c + 1), 0.4); tie(at(r + 1, c), at(r, c + 1), 0.4); } if (c + 2 < COLS) tie(at(r, c), at(r, c + 2), 0.12); if (r + 2 < ROWS) tie(at(r, c), at(r + 2, c), 0.16); }
  // the frame of the net at a point: along, down and out of the cloth
  const frame = (P: Float32Array, c: number, r: number, o: Float32Array) => { const c0 = Math.max(0, c - 1), c1 = Math.min(COLS - 1, c + 1), r0 = Math.max(0, r - 1), r1 = Math.min(ROWS - 1, r + 1); const a = at(r, c0) * 3, b = at(r, c1) * 3, d = at(r0, c) * 3, e = at(r1, c) * 3; let tx = P[b] - P[a], ty = P[b + 1] - P[a + 1], tz = P[b + 2] - P[a + 2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l; const vx = P[e] - P[d], vy = P[e + 1] - P[d + 1], vz = P[e + 2] - P[d + 2]; let nx = vy * tz - vz * ty, ny = vz * tx - vx * tz, nz = vx * ty - vy * tx; const m = Math.hypot(nx, ny, nz) || 1; nx /= m; ny /= m; nz /= m; const i = at(r, c) * 9; o[i] = tx; o[i + 1] = ty; o[i + 2] = tz; o[i + 3] = ny * tz - nz * ty; o[i + 4] = nz * tx - nx * tz; o[i + 5] = nx * ty - ny * tx; o[i + 6] = nx; o[i + 7] = ny; o[i + 8] = nz; };
  const frames = (P: Float32Array, o: Float32Array) => { for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) frame(P, c, r, o); }; const F0 = new Float32Array(N * 9), F = new Float32Array(N * 9); frames(rest, F0);
  const mixed = (src: Float32Array, n: number, k: number, cell: Int32Array, w: Float32Array, i: number) => src[cell[i * 4] * n + k] * w[i * 4] + src[cell[i * 4 + 1] * n + k] * w[i * 4 + 1] + src[cell[i * 4 + 2] * n + k] * w[i * 4 + 2] + src[cell[i * 4 + 3] * n + k] * w[i * 4 + 3];
  // everything below the belt is tied to the net where it lies on it
  const bound: Bound[] = []; torso.traverse((o) => {
    const mesh = o as T3.Mesh; if (!mesh.isMesh || mesh.parent !== torso || mesh.position.lengthSq() || mesh.name === 'Outfit_Belt') return; const g = mesh.geometry, p = g.getAttribute('position'), nr = g.getAttribute('normal'); const idx: number[] = []; for (let i = 0; i < p.count; i++) if (p.getY(i) < SKIRT.top && !(Math.abs(p.getX(i)) < 0.12 && p.getZ(i) > 0.3 && p.getY(i) > -0.03)) idx.push(i);   // the buckle stays on the belt
     if (!idx.length) return;
    const n = idx.length, b: Bound = { mesh, idx, cell: new Int32Array(n * 4), w: new Float32Array(n * 4), off: new Float32Array(n * 3), nor: new Float32Array(n * 3) };
    idx.forEach((v, i) => {
      const x = p.getX(v), yy = p.getY(v), z = p.getZ(v); const fc = Math.max(0, Math.min(COLS - 1.0001, skirtParam(x, yy, z) * (COLS - 1))), fr = Math.max(0, Math.min(ROWS - 1.0001, ((yy - SKIRT.top) / (SKIRT.hem - SKIRT.top)) * (ROWS - 1))); const c = Math.floor(fc), r = Math.floor(fr), a = fc - c, e = fr - r; b.cell.set([at(r, c), at(r, c + 1), at(r + 1, c), at(r + 1, c + 1)], i * 4); b.w.set([(1 - a) * (1 - e), a * (1 - e), (1 - a) * e, a * e], i * 4);
      const d = [x, yy, z].map((q, k) => q - mixed(rest, 3, k, b.cell, b.w, i)), m = [nr.getX(v), nr.getY(v), nr.getZ(v)]; for (let k = 0; k < 3; k++) { let q = 0, s = 0, l = 0; for (let j = 0; j < 3; j++) { const f = mixed(F0, 9, k * 3 + j, b.cell, b.w, i); q += d[j] * f; s += m[j] * f; l += f * f; } b.off[i * 3 + k] = q / (l || 1); b.nor[i * 3 + k] = s; }
    });
    (p as T3.BufferAttribute).setUsage(THREE.DynamicDrawUsage); (nr as T3.BufferAttribute).setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; bound.push(b);
  });
  const v = new THREE.Vector3(), inv = new THREE.Matrix4(); const caps = Array.from({ length: 6 }, () => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), r: 0 }));
  const toWorld = (src: Float32Array, dst: Float32Array) => { const M = torso.matrixWorld; for (let i = 0; i < N; i++) { v.set(src[i * 3], src[i * 3 + 1], src[i * 3 + 2]).applyMatrix4(M); dst[i * 3] = v.x; dst[i * 3 + 1] = v.y; dst[i * 3 + 2] = v.z; } };
  const bones = () => { const w = (o: T3.Object3D, t: T3.Vector3) => t.setFromMatrixPosition(o.matrixWorld); body.legs.forEach(([thigh, shin, foot], i) => { const [p, q, f] = [caps[i * 2], caps[i * 2 + 1], caps[4 + i]]; w(thigh, p.a); w(shin, p.b); p.r = 0.225; w(shin, q.a); w(foot, q.b); q.r = 0.205; f.a.set(0, -0.02, 0).applyMatrix4(torso.matrixWorld); f.b.copy(p.a); f.r = 0.27; }); };
  const collide = (i: number, e: Around) => {
    let x = pos[i], yy = pos[i + 1], z = pos[i + 2];
    for (const { a, b, r } of caps) { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z; const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (yy - a.y) * dy + (z - a.z) * dz) / (dx * dx + dy * dy + dz * dz || 1))); const qx = x - a.x - dx * t, qy = yy - a.y - dy * t, qz = z - a.z - dz * t, d = qx * qx + qy * qy + qz * qz; if (d < r * r) { const k = r / (Math.sqrt(d) || 1e-4); x = a.x + dx * t + qx * k; yy = a.y + dy * t + qy * k; z = a.z + dz * t + qz * k; old[i] += (x - old[i]) * 0.25; old[i + 1] += (yy - old[i + 1]) * 0.25; old[i + 2] += (z - old[i + 2]) * 0.25; } }
    let ground = e.floor ?? -1e9; const s = e.seat; if (s && Math.abs(x - s.x) < s.w && Math.abs(z - s.z) < s.d && yy > s.y - 0.35) ground = s.y; ground += 0.025; if (yy < ground) { yy = ground; old[i] = x + (old[i] - x) * 0.35; old[i + 2] = z + (old[i + 2] - z) * 0.35; old[i + 1] = yy; }   // cloth on the floor rubs
    pos[i] = x; pos[i + 1] = yy; pos[i + 2] = z;
  };
  let clock = 0;
  const step = (e: Around) => {
    clock += STEP; const [wx, wy, wz] = e.wind ?? [0, 0, 0], g = STEP * STEP, gust = 0.75 + 0.25 * Math.sin(clock * 9);
    for (let i = COLS; i < N; i++) { const j = i * 3, r = Math.floor(i / COLS) / (ROWS - 1), flut = Math.sin(clock * 13 + i * 0.7) * 0.25 + 1; for (let k = 0; k < 3; k++) { const p = pos[j + k], vel = (p - old[j + k]) * 0.965; old[j + k] = p; pos[j + k] = p + Math.max(-0.12, Math.min(0.12, vel)) + (k === 1 ? -15 + wy * gust * flut : (k ? wz : wx) * gust * flut) * g; const keep = 0.035 * (1 - r) ** 2; pos[j + k] += (goal[j + k] - pos[j + k]) * keep; } }
    for (let n = 0; n < 7; n++) {
      for (let q = 0; q < A.length; q++) { const a = A[q] * 3, b = B[q] * 3, dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2], d = Math.hypot(dx, dy, dz) || 1e-5; const pa = A[q] < COLS ? 0 : 1, pb = B[q] < COLS ? 0 : 1; if (!pa && !pb) continue; const k = ((d - L[q]) / d) * (K[q] / (pa + pb)); if (pa) { pos[a] += dx * k; pos[a + 1] += dy * k; pos[a + 2] += dz * k; } if (pb) { pos[b] -= dx * k; pos[b + 1] -= dy * k; pos[b + 2] -= dz * k; } }
      if (n % 2 === 0) for (let i = COLS; i < N; i++) collide(i * 3, e);
    }
  };
  let left = 0; const pin = () => { toWorld(rest, goal); for (let i = 0; i < COLS * 3; i++) pos[i] = old[i] = goal[i]; };
  /** lays the coat out anew for a cut (dt = null) or lets it move on for dt seconds */
  const move = (dt: number | null, e: Around, settle = 50) => { torso.updateWorldMatrix(true, true); bones(); pin(); if (dt === null) { left = 0; pos.set(goal); old.set(goal); for (let i = 0; i < settle; i++) step(e); } else { left = Math.min(left + dt, 8 * STEP); while (left >= STEP) { left -= STEP; step(e); } }
    inv.copy(torso.matrixWorld).invert(); for (let i = 0; i < N; i++) { v.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).applyMatrix4(inv); loc[i * 3] = v.x; loc[i * 3 + 1] = v.y; loc[i * 3 + 2] = v.z; } frames(loc, F);
    for (const b of bound) { const p = b.mesh.geometry.getAttribute('position') as T3.BufferAttribute, nr = b.mesh.geometry.getAttribute('normal') as T3.BufferAttribute; b.idx.forEach((q, i) => { const o: number[] = [], n: number[] = []; for (let k = 0; k < 3; k++) { let x = mixed(loc, 3, k, b.cell, b.w, i), m = 0; for (let j = 0; j < 3; j++) { const f = mixed(F, 9, j * 3 + k, b.cell, b.w, i); x += f * b.off[i * 3 + j]; m += f * b.nor[i * 3 + j]; } o.push(x); n.push(m); } p.setXYZ(q, o[0], o[1], o[2]); const l = Math.hypot(n[0], n[1], n[2]) || 1; nr.setXYZ(q, n[0] / l, n[1] / l, n[2] / l); }); p.needsUpdate = nr.needsUpdate = true; }
  };
  return { move, /** for tests: the lowest point, and the longest thread compared with how long it was sewn */ measure: () => { let low = 1e9, long = 0; for (let i = 0; i < N; i++) low = Math.min(low, pos[i * 3 + 1]); for (let q = 0; q < A.length; q++) { const a = A[q] * 3, b = B[q] * 3; if (K[q] === 1) long = Math.max(long, Math.hypot(pos[a] - pos[b], pos[a + 1] - pos[b + 1], pos[a + 2] - pos[b + 2]) / L[q]); } return { low, long }; } };
}
export type Skirt = ReturnType<typeof makeSkirt>;
