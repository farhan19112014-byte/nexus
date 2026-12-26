/**
 * NEXUS in winter: a knitted hat, a scarf whose ends swing along, snow on the ground and a puff of it under each step.
 * Added to the model's own nodes and taken off again without a trace; its own small chunk, loaded only when it is worn.
 */
import type * as T3 from 'three';
import { buildSnowman } from './snowman3d';
import { surfaceZ, TORSO } from '../character3d/outfits/kit';
type THREE = typeof T3;
export interface WalkInfo { root: number[]; yaw: number; roll: number; steps: number; feet: Record<'L' | 'R', { x: number; z: number; swinging: boolean }> }
export interface WinterLook { step(dt: number, w: WalkInfo | null): void; scarf(on: boolean): void; dispose(): void }

const RED = '#7E0A20', CREAM = '#E9DFCF';
const TAU = Math.PI * 2; const mix = (a: number, b: number, k: number) => a + (b - a) * k; const smooth = (a: number, b: number, x: number) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

/** knitted wool: rows of V stitches, as colour (with stripes, from the top) and as relief */
function wool(THREE: THREE, keep: <T extends { dispose(): void }>(x: T) => T, colour: string, repeat: [number, number], stripes: [number, number][] = []): T3.MeshStandardMaterial {
  const W = 128, H = stripes.length ? 512 : 128; const draw = (relief: boolean) => {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!; g.fillStyle = relief ? '#000' : colour; g.fillRect(0, 0, W, H);
    if (!relief) for (const [a, b] of stripes) { g.fillStyle = CREAM; g.fillRect(0, a * H, W, (b - a) * H); }
    g.lineCap = 'round';
    for (let y = -8; y < H + 8; y += 8) for (let x = 0; x < W; x += 16) for (const d of [0, 1]) {
      g.beginPath(); g.moveTo(x + (d ? 15 : 1), y); g.lineTo(x + 8 + (d ? 1.4 : -1.4), y + 8);
      g.lineWidth = 5.4; g.strokeStyle = relief ? '#777' : 'rgba(0,0,0,.10)'; g.stroke(); g.lineWidth = 2.6; g.strokeStyle = relief ? '#fff' : 'rgba(255,255,255,.10)'; g.stroke();
    }
    const t = keep(new THREE.CanvasTexture(c)); t.wrapS = THREE.RepeatWrapping; t.wrapT = stripes.length ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = 4; if (!relief) t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  return keep(new THREE.MeshStandardMaterial({ map: draw(false), bumpMap: draw(true), bumpScale: 1.6, roughness: 1, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.4 }));
}
/** a closed surface from rings of points: at(u, v) with u along it (0…1) and v round it (0…1) */
function loft(THREE: THREE, nu: number, nv: number, at: (u: number, v: number) => [number, number, number]): T3.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= nu; i++) for (let k = 0; k <= nv; k++) { pos.push(...at(i / nu, k / nv)); uv.push(k / nv, 1 - i / nu); }
  for (let i = 0; i < nu; i++) for (let k = 0; k < nv; k++) { const a = i * (nv + 1) + k, b = a + nv + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  // the seam (v = 0 and 1) shares its normals, so no line shows
  const n = g.attributes.normal; for (let i = 0; i <= nu; i++) { const a = i * (nv + 1), b = a + nv; const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); }
  return g;
}
/** a soft round dot */
const soft = (THREE: THREE, stops: [number, string][]) => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; const r = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  stops.forEach(([o, s]) => r.addColorStop(o, s)); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
};
/** the height of the snow behind and beside him: low drifts, flat where he walks */
export const drift = (x: number, z: number): number => {
  const back = smooth(-0.55, -1.7, z); const waves = 0.5 + 0.28 * Math.sin(x * 0.9 + 0.6) + 0.16 * Math.sin(x * 2.1 + 2.2) + 0.1 * Math.sin(x * 3.7 - 0.8 + z);
  return Math.max(0, back * waves * 0.34);
};

export function dressForWinter(THREE: THREE, scene: T3.Scene, node: (name: string) => T3.Object3D | undefined, light: boolean, snowman = false): WinterLook {
  const added: T3.Object3D[] = []; const trash: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { trash.push(x); return x; };
  const put = (parent: T3.Object3D | undefined, o: T3.Object3D) => { if (parent) { parent.add(o); added.push(o); } };
  const mesh = (geo: T3.BufferGeometry, mat: T3.Material, name: string) => { const m = new THREE.Mesh(keep(geo), mat); m.name = name; return m; };

  const man = snowman ? buildSnowman(THREE, node) : null;

  // ---- the hat: a ribbed beanie fitted to his own head — its rim is measured on the shell, higher in front, lower behind
  const shell = man?.head ?? (node('Head_Shell') as T3.Mesh | undefined); const probe = shell ? new THREE.Mesh(shell.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })) : null; const ray = new THREE.Raycaster(); const rim: { r: number; y: number }[] = []; const NR = 72;
  for (let i = 0; i < NR; i++) {
    const a = (i / NR) * TAU; const y = 1.36 + 0.085 * Math.sin(a); let r = 0.8;   // sin = toward the front
    if (probe) { ray.set(new THREE.Vector3(Math.cos(a) * 3, y - 0.76, Math.sin(a) * 3), new THREE.Vector3(-Math.cos(a), 0, -Math.sin(a))); const hit = ray.intersectObject(probe)[0]; if (hit) r = 3 - hit.distance; }
    rim.push({ r, y });
  }
  (probe?.material as T3.Material | undefined)?.dispose();
  const rimAt = (v: number) => { const t = (((v % 1) + 1) % 1) * NR, i = Math.floor(t), k = t - i; const a = rim[i % NR], b = rim[(i + 1) % NR]; return { r: mix(a.r, b.r, k), y: mix(a.y, b.y, k) }; };
  const crownR = Math.min(0.76, rim.reduce((a, b) => a + b.r, 0) / NR);
  const RIBS = 44; const rib = (v: number) => Math.cos(v * TAU * RIBS);
  const hat = new THREE.Group(); hat.name = 'Winter_Hat';
  const crown = mesh(loft(THREE, 26, RIBS * 4, (u, v) => {
    const a = v * TAU, m = rimAt(v); const k = Math.cos((u * Math.PI) / 2) ** 0.5; const round = mix(m.r, crownR, smooth(0, 0.7, u));   // from the shape of the head to a round top
    const r = (round + 0.035 + rib(v) * 0.011 * (1 - u * 0.6)) * k; const top = Math.sin((u * Math.PI) / 2); return [Math.cos(a) * r, mix(m.y, 1.4, top) + top * 0.54, Math.sin(a) * r - top * top * 0.05];
  }), wool(THREE, keep, RED, [RIBS / 4, 5]), 'Winter_Hat_Crown');
  const cuff = mesh(loft(THREE, 14, RIBS * 4, (u, v) => {
    const a = v * TAU, m = rimAt(v), t = u * TAU; const out = 0.05 + 0.052 * Math.cos(t) + (Math.cos(t) > 0 ? rib(v) * 0.012 : 0); const r = m.r + out; return [Math.cos(a) * r, m.y + 0.045 + 0.105 * Math.sin(t), Math.sin(a) * r];
  }), wool(THREE, keep, RED, [RIBS / 4, 2]), 'Winter_Hat_Cuff');
  // the bobble: a few hundred soft strands
  const N0 = 760; const strand = keep(new THREE.ConeGeometry(0.0085, 0.13, 4, 1)); strand.translate(0, 0.065, 0);
  const bobble = new THREE.InstancedMesh(strand, keep(new THREE.MeshStandardMaterial({ color: '#D9CDBA', roughness: 1, metalness: 0, envMapIntensity: 0.5 })), N0); bobble.name = 'Winter_Hat_Bobble';
  { const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), c = new THREE.Color();
    for (let i = 0; i < N0; i++) { const y = 1 - ((i + 0.5) / N0) * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996; const w = Math.sin(i * 12.9898) * 0.5; d.set(Math.cos(a) * r + w * 0.12, y, Math.sin(a) * r + Math.sin(i * 7.7) * 0.06).normalize(); q.setFromUnitVectors(up, d); m.compose(d.clone().multiplyScalar(0.062), q, new THREE.Vector3(1.6, 0.86 + w * 0.2, 1.6)); bobble.setMatrixAt(i, m); bobble.setColorAt(i, c.setScalar(0.84 + 0.16 * Math.abs(w) * 2)); } }
  const core = mesh(new THREE.SphereGeometry(0.115, 20, 14), bobble.material as T3.Material, 'Winter_Hat_Bobble_Core'); bobble.add(core); bobble.position.set(0, 2.03, -0.05); trash.push({ dispose: () => bobble.dispose() }); hat.add(crown, cuff, bobble); put(node('Head'), hat);

  // ---- the scarf: two soft turns round the neck, a knot, and two ends of cloth that hang on his chest and bend
  const scarf = new THREE.Group(); scarf.name = 'Winter_Scarf'; const yarn = wool(THREE, keep, RED, [16, 2]);
  const turn = (R: number, y: number, tube: number, tilt: number, ph: number, name: string) => mesh(loft(THREE, 14, 96, (u, v) => {
    const a = v * TAU, t = u * TAU; const fold = 1 + 0.05 * Math.sin(3 * a + ph) + 0.07 * Math.sin(t * 3 + a * 2 + ph); const r = R + Math.cos(t) * tube * 0.92 * fold; return [Math.cos(a) * r * 1.13, y + Math.sin(t) * tube * fold + Math.sin(a) * tilt, Math.sin(a) * r * 0.84 + 0.02];
  }), yarn, name);
  scarf.add(turn(0.41, 0.93, 0.098, -0.035, 0, 'Winter_Scarf_Turn_1'), turn(0.36, 1.0, 0.09, 0.02, 2, 'Winter_Scarf_Turn_2'));
  const knot = mesh(loft(THREE, 16, 28, (u, v) => { const a = v * TAU, b = u * Math.PI; const f = 1 + 0.07 * Math.sin(a * 4 + b * 2); return [0.35 + Math.sin(b) * Math.cos(a) * 0.1 * f, 0.885 + Math.cos(b) * 0.115, 0.37 + Math.sin(b) * Math.sin(a) * 0.085 * f]; }), wool(THREE, keep, RED, [3, 2]), 'Winter_Scarf_Knot'); scarf.add(knot);
  const chest = man ? man.chest : (x: number, y: number) => surfaceZ(x, y - TORSO.cy, TORSO.a, TORSO.b, TORSO.c, TORSO.e1, TORSO.e2);
  const fringeMat = keep(new THREE.MeshStandardMaterial({ color: CREAM, roughness: 1, metalness: 0, envMapIntensity: 0.4 }));
  /** one end: a flat soft tube from the knot down; `lay` puts it on his chest, bent by the swing (more toward the tip) */
  const end = (len: number, x0: number, lean: number, lift: number, name: string) => {
    const U = 22, V = 20; const map = wool(THREE, keep, RED, [2, 1], [[0.71, 0.76], [0.82, 0.9]]);
    const geo = loft(THREE, U, V, () => [0, 0, 0]); const m = mesh(geo, map, name); m.frustumCulled = false; const threads: T3.Mesh[] = []; const tg = keep(new THREE.CapsuleGeometry(0.0085, 0.06, 3, 6));
    for (let i = 0; i < 7; i++) { const t = new THREE.Mesh(tg, fringeMat); t.name = 'Winter_Scarf_Fringe'; threads.push(t); scarf.add(t); }
    const spine = (u: number, a: number, f: number) => { const b = lean + a * (0.35 + 0.65 * u); const x = x0 + Math.sin(b) * len * u, y = 0.87 - Math.cos(b) * len * u; const z = Math.max(chest(Math.max(-0.5, Math.min(0.5, x)), y), 0.3) + 0.035 + lift + Math.max(0, f) * u * u * len; return { x, y, z, b }; };
    const lay = (a: number, f: number) => {
      const p = geo.attributes.position; let q = 0;
      for (let i = 0; i <= U; i++) { const u = i / U, s = spine(u, a, f); const w = mix(0.062, 0.098, smooth(0, 0.45, u)), th = mix(0.05, 0.02, smooth(0, 0.4, u)) * (u > 0.97 ? 0.75 : 1);
        for (let k = 0; k <= V; k++) { const t = (k / V) * TAU; const across = Math.cos(t), pleat = 0.010 * Math.sin(across * 5 + 0.6) * (1 - u * 0.45); p.setXYZ(q++, s.x + Math.cos(s.b) * across * w, s.y + Math.sin(s.b) * across * w, s.z + Math.sin(t) * th + pleat); } }
      p.needsUpdate = true; geo.computeVertexNormals(); const e = spine(1, a, f);
      threads.forEach((t, i) => { const c = (i / 6 - 0.5) * 0.17; t.position.set(e.x + Math.cos(e.b) * c + Math.sin(e.b) * 0.035, e.y + Math.sin(e.b) * c - Math.cos(e.b) * 0.035, e.z); t.rotation.z = e.b + a * 0.4; });
    };
    lay(0, 0); scarf.add(m); return lay;
  };
  const long = end(0.52, 0.37, 0.1, 0.012, 'Winter_Scarf_End_1'), short = end(0.33, 0.32, -0.05, 0.05, 'Winter_Scarf_End_2'); put(node('Body'), scarf);

  // ---- snow on the ground: one soft field that rises behind him and fades out at its edges
  const field = new THREE.PlaneGeometry(17, 4.2, 120, 26); field.rotateX(-Math.PI / 2); field.translate(0, 0, -0.55);
  { const p = field.attributes.position, col = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, drift(x, z) + 0.001); const a = smooth(8.4, 4.2, Math.abs(x)) * smooth(-2.65, -1.75, z) * smooth(1.5, -0.5, z); col.set([1, 1, 1, a], i * 4); } field.setAttribute('color', new THREE.BufferAttribute(col, 4)); field.computeVertexNormals(); }
  const snow = mesh(field, keep(new THREE.MeshStandardMaterial({ color: light ? 0xdbe8f7 : 0x182c4c, vertexColors: true, transparent: true, depthWrite: false, opacity: light ? 0.95 : 0.9, roughness: 1, metalness: 0, envMapIntensity: light ? 0.8 : 0.16 })), 'Winter_Ground'); snow.renderOrder = -2; put(scene, snow);
  { const n = 90, g = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const x = ((i * 0.618034) % 1) * 13 - 6.5, z = -0.35 - ((i * 0.414214) % 1) * 1.5; g.set([x, drift(x, z) + 0.012, z], i * 3); } const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(g, 3)); const glint = new THREE.Points(keep(b), keep(new THREE.PointsMaterial({ color: light ? 0xffffff : 0xcfe4ff, size: 0.022, transparent: true, opacity: 0.75, depthWrite: false }))); glint.name = 'Winter_Glints'; put(scene, glint); }

  // ---- a puff under each step
  const N = 48; const pos = new Float32Array(N * 3).fill(-50); const vel = new Float32Array(N * 3), age = new Float32Array(N).fill(9); let next = 0;
  const puffGeo = keep(new THREE.BufferGeometry()); puffGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const puffs = new THREE.Points(puffGeo, keep(new THREE.PointsMaterial({ map: keep(soft(THREE, [[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,255,255,.6)'], [1, 'rgba(255,255,255,0)']])), color: light ? 0xb9d2ee : 0xffffff, size: 0.1, transparent: true, depthWrite: false, opacity: 0.85 }))); puffs.name = 'Winter_Puffs'; puffs.frustumCulled = false; put(scene, puffs);
  const puff = (x: number, z: number) => { for (let i = 0; i < 9; i++) { const k = next++ % N; const a = Math.random() * Math.PI * 2, s = 0.25 + Math.random() * 0.4; pos.set([x + Math.cos(a) * 0.14, 0.04, z + Math.sin(a) * 0.2], k * 3); vel.set([Math.cos(a) * s, 0.5 + Math.random() * 0.5, Math.sin(a) * s], k * 3); age[k] = 0; } };

  // ---- what swings: the scarf ends and the bobble follow his movement a little late
  const sw = { a: 0, v: 0, f: 0, fv: 0 }; let last: WalkInfo | null = null; const down = { L: true, R: true }; let flying = false; let laid = 0, laidF = 0;
  if (man) for (let i = 0; i < 5; i++) puff(Math.cos(i * 1.26) * 0.7, Math.sin(i * 1.26) * 0.5 + 0.2);   // he arrives in a puff of snow
  return {
    step(dtIn, w) {
      const dt = Math.min(0.05, Math.max(0, dtIn));
      if (man) { const v = w && last && dtIn > 0 ? ((w.root[0] - last.root[0]) * Math.sin(w.yaw) + (w.root[2] - last.root[2]) * Math.cos(w.yaw)) / dtIn : 0; man.step(dtIn, v); }
      if (!dt) return;
      if (w) {
        const vx = last ? (w.root[0] - last.root[0]) / Math.max(dt, dtIn) : 0; const vz = last ? (w.root[2] - last.root[2]) / Math.max(dt, dtIn) : 0;
        const side = vx * Math.cos(w.yaw) - vz * Math.sin(w.yaw), fwd = vx * Math.sin(w.yaw) + vz * Math.cos(w.yaw);
        const ta = Math.max(-0.5, Math.min(0.5, -w.roll * 1.3 - side * 0.2)), tf = Math.max(-0.05, Math.min(0.5, fwd * 0.12));
        sw.v += ((ta - sw.a) * 70 - sw.v * 6) * dt; sw.a += sw.v * dt; sw.fv += ((tf - sw.f) * 60 - sw.fv * 7) * dt; sw.f += sw.fv * dt;
        if (Math.abs(sw.a - laid) > 0.002 || Math.abs(sw.f - laidF) > 0.002) { laid = sw.a; laidF = sw.f; long(laid, laidF); short(laid * 0.75, laidF * 0.8); }
        bobble.rotation.z = sw.a * 0.5; bobble.position.x = -sw.a * 0.07;
        for (const s of ['L', 'R'] as const) { if (w.steps > 0 && !w.feet[s].swinging && !down[s]) puff(w.feet[s].x, w.feet[s].z); down[s] = !w.feet[s].swinging; }
        last = { ...w, root: [...w.root] };
      }
      let any = false;
      for (let k = 0; k < N; k++) { if (age[k] > 0.8) { if (pos[k * 3 + 1] > -40) { pos[k * 3 + 1] = -50; any = true; } continue; } any = true; age[k] += dt; vel[k * 3 + 1] -= 2.4 * dt; for (let q = 0; q < 3; q++) pos[k * 3 + q] += vel[k * 3 + q] * dt; if (pos[k * 3 + 1] < 0) age[k] = 9; }
      if (any || flying) puffGeo.attributes.position.needsUpdate = true; flying = any;
    },
    scarf(on) { scarf.visible = on; },
    dispose() { man?.dispose(); added.forEach((o) => o.removeFromParent()); trash.forEach((t) => t.dispose()); },
  };
}
