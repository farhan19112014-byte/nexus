/**
 * NEXUS in winter: a knitted hat, a scarf whose end swings along, snow on the ground and a puff of it under each step.
 * Added to the model's own nodes and taken off again without a trace; its own small chunk, loaded only when it is worn.
 */
import type * as T3 from 'three';
type THREE = typeof T3;
export interface WalkInfo { root: number[]; yaw: number; roll: number; steps: number; feet: Record<'L' | 'R', { x: number; z: number; swinging: boolean }> }
export interface WinterLook { step(dt: number, w: WalkInfo | null): void; scarf(on: boolean): void; dispose(): void }

const RED = '#B3182E', CREAM = '#EFE6D8', SNOW = 0xb9cfec;

/** ribbed knitting with broad stripes, drawn once */
function knit(THREE: THREE, stripes: string[], repeat: [number, number]) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d')!;
  stripes.forEach((s, i) => { g.fillStyle = s; g.fillRect(0, (i * 128) / stripes.length, 64, 128 / stripes.length + 1); });
  for (let x = 0; x < 64; x += 8) for (let y = 0; y < 128; y += 8) { g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 4, y + 6); g.lineTo(x + 8, y); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const soft = (THREE: THREE, stops: [number, string][]) => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; const r = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  stops.forEach(([o, s]) => r.addColorStop(o, s)); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
};

export function dressForWinter(THREE: THREE, scene: T3.Scene, node: (name: string) => T3.Object3D | undefined, light: boolean): WinterLook {
  const added: T3.Object3D[] = []; const trash: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { trash.push(x); return x; };
  const put = (parent: T3.Object3D | undefined, o: T3.Object3D) => { if (parent) { parent.add(o); added.push(o); } };
  const mesh = (geo: T3.BufferGeometry, mat: T3.Material, name: string) => { const m = new THREE.Mesh(keep(geo), mat); m.name = name; return m; };
  const wool = (map: T3.Texture) => keep(new THREE.MeshStandardMaterial({ map: keep(map), roughness: 0.95, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.35 }));
  const red = wool(knit(THREE, [RED], [14, 3])), cream = wool(knit(THREE, [CREAM], [18, 1])), striped = wool(knit(THREE, [RED, RED, CREAM], [2, 3])), ring = wool(knit(THREE, [RED], [3, 14]));

  // ---- the hat: sits on the head, the antenna comes out at the top through its bobble
  const hat = new THREE.Group(); hat.name = 'Winter_Hat';
  const pts: T3.Vector2[] = []; for (let i = 0; i <= 14; i++) { const u = i / 14; pts.push(new THREE.Vector2(0.66 * Math.cos((u * Math.PI) / 2) ** 0.72 + 0.03, 0.46 * Math.sin((u * Math.PI) / 2))); }
  const crown = mesh(new THREE.LatheGeometry(pts, 40), red, 'Winter_Hat_Crown'); crown.position.y = 0.06;
  const cuff = mesh(new THREE.TorusGeometry(0.69, 0.1, 14, 48), cream, 'Winter_Hat_Cuff'); cuff.rotation.x = Math.PI / 2; cuff.scale.z = 1.25; cuff.position.y = 0.06;
  const bobble = new THREE.Group(); bobble.name = 'Winter_Hat_Bobble'; const tuft = keep(new THREE.IcosahedronGeometry(0.1, 1));
  for (let i = 0; i < 14; i++) { const a = i * 2.4, y = 1 - (i / 13) * 2, r = Math.sqrt(1 - y * y); const t = new THREE.Mesh(tuft, cream); t.position.set(Math.cos(a) * r * 0.09, y * 0.08, Math.sin(a) * r * 0.09); bobble.add(t); }
  bobble.position.y = 0.55; hat.add(crown, cuff, bobble); hat.scale.set(1.02, 1, 0.84); hat.position.set(0, 1.43, -0.02); hat.rotation.x = -0.05; put(node('Head'), hat);

  // ---- the scarf: round the neck, one long end hanging from the knot
  const scarf = new THREE.Group(); scarf.name = 'Winter_Scarf';
  const loop = mesh(new THREE.TorusGeometry(0.4, 0.13, 14, 44), ring, 'Winter_Scarf_Loop'); loop.rotation.x = Math.PI / 2; loop.scale.set(1.12, 0.98, 0.82); loop.position.set(0, 0.95, 0.03);
  const knot = mesh(new THREE.SphereGeometry(0.135, 20, 14), red, 'Winter_Scarf_Knot'); knot.scale.set(1, 0.9, 0.7); knot.position.set(0.36, 0.9, 0.36);
  const end = (len: number, x: number, z: number, tilt: number) => {
    const h = new THREE.Group(); h.position.set(x, 0.87, z); h.rotation.z = tilt; const cloth = mesh(new THREE.BoxGeometry(0.2, len, 0.05, 1, 8, 1), striped, 'Winter_Scarf_End'); cloth.position.y = -len / 2; h.add(cloth);
    for (let i = 0; i < 5; i++) { const f = mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.09, 6), cream, 'Winter_Scarf_Fringe'); f.position.set(-0.08 + i * 0.04, -len - 0.04, 0); h.add(f); }
    scarf.add(h); return h;
  };
  const long = end(0.54, 0.42, 0.42, 0.1), short = end(0.32, 0.31, 0.46, -0.06); scarf.add(loop, knot); put(node('Body'), scarf);

  // ---- snow on the ground
  const groundTex = keep(soft(THREE, [[0, 'rgba(255,255,255,.95)'], [0.4, 'rgba(255,255,255,.62)'], [0.75, 'rgba(255,255,255,.18)'], [1, 'rgba(255,255,255,0)']]));
  const ground = mesh(new THREE.PlaneGeometry(15, 4.6), keep(new THREE.MeshBasicMaterial({ map: groundTex, transparent: true, depthWrite: false, opacity: light ? 0.9 : 0.42, color: light ? 0xcfe1f5 : 0x6fa2e8 })), 'Winter_Ground'); ground.rotation.x = -Math.PI / 2; ground.position.y = 0.002; ground.renderOrder = -2; put(scene, ground);
  const heapMat = keep(new THREE.MeshStandardMaterial({ color: SNOW, roughness: 1, metalness: 0, envMapIntensity: 0.45 })); const heapGeo = keep(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2));
  for (const [x, z, w, h] of [[-1.5, -1.0, 0.42, 0.2], [-1.05, -1.25, 0.3, 0.12], [1.62, -0.9, 0.5, 0.25], [2.15, -1.15, 0.36, 0.15], [-4.5, -1.1, 0.5, 0.22], [4.3, -1.1, 0.42, 0.2]] as const) { const m = new THREE.Mesh(heapGeo, heapMat); m.name = 'Winter_Heap'; m.scale.set(w, h, w * 0.5); m.position.set(x, 0, z); put(scene, m); }

  // ---- a puff under each step
  const N = 48; const pos = new Float32Array(N * 3).fill(-50); const vel = new Float32Array(N * 3), age = new Float32Array(N).fill(9); let next = 0;
  const puffGeo = keep(new THREE.BufferGeometry()); puffGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const puffs = new THREE.Points(puffGeo, keep(new THREE.PointsMaterial({ map: keep(soft(THREE, [[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,255,255,.6)'], [1, 'rgba(255,255,255,0)']])), color: light ? 0xb9d2ee : 0xffffff, size: 0.13, transparent: true, depthWrite: false, opacity: 0.85 }))); puffs.name = 'Winter_Puffs'; puffs.frustumCulled = false; put(scene, puffs);
  const puff = (x: number, z: number) => { for (let i = 0; i < 7; i++) { const k = next++ % N; const a = Math.random() * Math.PI * 2, s = 0.25 + Math.random() * 0.4; pos.set([x + Math.cos(a) * 0.14, 0.04, z + Math.sin(a) * 0.2], k * 3); vel.set([Math.cos(a) * s, 0.5 + Math.random() * 0.5, Math.sin(a) * s], k * 3); age[k] = 0; } };

  // ---- what swings: the scarf ends and the bobble follow his movement a little late
  const sw = { a: 0, v: 0, f: 0, fv: 0 }; let last: WalkInfo | null = null; const down = { L: true, R: true }; let flying = false;
  return {
    step(dtIn, w) {
      const dt = Math.min(0.05, Math.max(0, dtIn)); if (!dt) return;
      if (w) {
        const vx = last ? (w.root[0] - last.root[0]) / Math.max(dt, dtIn) : 0; const vz = last ? (w.root[2] - last.root[2]) / Math.max(dt, dtIn) : 0;
        const side = vx * Math.cos(w.yaw) - vz * Math.sin(w.yaw), fwd = vx * Math.sin(w.yaw) + vz * Math.cos(w.yaw);
        const ta = Math.max(-0.5, Math.min(0.5, -w.roll * 1.3 - side * 0.2)), tf = Math.max(-0.05, Math.min(0.5, fwd * 0.12));
        sw.v += ((ta - sw.a) * 70 - sw.v * 6) * dt; sw.a += sw.v * dt; sw.fv += ((tf - sw.f) * 60 - sw.fv * 7) * dt; sw.f += sw.fv * dt;
        long.rotation.z = 0.1 + sw.a; short.rotation.z = -0.06 + sw.a * 0.8; long.rotation.x = short.rotation.x = -Math.abs(sw.f) * 0.5; bobble.rotation.z = sw.a * 0.6; bobble.position.x = -sw.a * 0.1;
        for (const s of ['L', 'R'] as const) { if (w.steps > 0 && !w.feet[s].swinging && !down[s]) puff(w.feet[s].x, w.feet[s].z); down[s] = !w.feet[s].swinging; }
        last = { ...w, root: [...w.root] };
      }
      let any = false;
      for (let k = 0; k < N; k++) { if (age[k] > 0.8) { if (pos[k * 3 + 1] > -40) { pos[k * 3 + 1] = -50; any = true; } continue; } any = true; age[k] += dt; vel[k * 3 + 1] -= 2.4 * dt; for (let q = 0; q < 3; q++) pos[k * 3 + q] += vel[k * 3 + q] * dt; if (pos[k * 3 + 1] < 0) age[k] = 9; }
      if (any || flying) puffGeo.attributes.position.needsUpdate = true; flying = any;
    },
    scarf(on) { scarf.visible = on; },
    dispose() { added.forEach((o) => o.removeFromParent()); trash.forEach((t) => t.dispose()); },
  };
}
