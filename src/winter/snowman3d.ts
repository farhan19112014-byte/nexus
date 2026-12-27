/**
 * Snowman NEXUS (chosen by the visitor, light mode only). He is built on the robot's own joints, so everything he does — talking,
 * blinking, waving, looking round, walking — works as before; only what is seen changes. The robot's parts are hidden,
 * his face is turned to coal, and all of it is put back when the snowman goes.
 */
import type * as T3 from 'three';
type THREE = typeof T3;
export interface Snowman { head: T3.Mesh; chest(x: number, y: number): number; step(dt: number, fwd: number): void; dispose(): void }

/** middle ball on the Body joint, head ball on the Head joint (centre y, radii, how square) */
const MID = { y: 0.42, a: 0.68, b: 0.6, c: 0.63 }, HEAD = { a: 1.0, b: 0.84, c: 0.87, p: 2.5, face: 0.742 }, BASE = 0.84;
const FACE = /^(Eye|Pupil|EyeSpark|EyeLid|Brow|Cheek|Mouth)_/;

export function buildSnowman(THREE: THREE, node: (n: string) => T3.Object3D | undefined): Snowman {
  const added: T3.Object3D[] = [], trash: { dispose(): void }[] = [], hidden: T3.Object3D[] = [], restore: (() => void)[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { trash.push(x); return x; };
  const put = (n: string, o: T3.Object3D) => { const p = node(n); if (p) { p.add(o); added.push(o); } };
  const mat = (color: number, o: Partial<T3.MeshStandardMaterialParameters> = {}) => keep(new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0, envMapIntensity: 0.5, ...o }));
  // lumpy, never perfectly round: a few waves of different length
  const lump = (x: number, y: number, z: number) => Math.sin(x * 3.1 + 1) * Math.sin(y * 2.7 + 2) * Math.sin(z * 3.3) * 0.022 + Math.sin(x * 9 + y * 7) * Math.sin(z * 8 - y * 5) * 0.006;
  const ball = (shape: (d: T3.Vector3) => T3.Vector3, name: string) => {
    const g = new THREE.SphereGeometry(1, 72, 48); const p = g.attributes.position, d = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { d.set(p.getX(i), p.getY(i), p.getZ(i)); const q = shape(d); p.setXYZ(i, q.x, q.y, q.z); }
    g.computeVertexNormals(); { const n = g.attributes.normal, w = 73; for (let i = 0; i <= 48; i++) { const a = i * w, b = a + 72, v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); } }
    const m = new THREE.Mesh(keep(g), snow); m.name = name; return m;
  };
  // grainy snow: relief from a small noise picture
  const grain = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; const im = g.createImageData(128, 128); let r = 7; for (let i = 0; i < im.data.length; i += 4) { r = (r * 16807) % 2147483647; const v = 110 + (r % 110); im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); const t = keep(new THREE.CanvasTexture(c)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(7, 5); return t; })();
  const snow = mat(0xf3f8ff, { bumpMap: grain, bumpScale: 1.1, envMapIntensity: 0.62 });
  // sides that face the ground are bluish and darker; taken from the direction on screen, so it stays put while a ball rolls
  snow.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= mix(vec3(0.35, 0.52, 0.76), vec3(1.0), clamp(0.66 + normalize(vNormal).y * 0.62, 0.0, 1.0));'); };
  const coal = mat(0x07080a, { envMapIntensity: 0.12 }), stone = mat(0x15181d, { roughness: 0.6 }), wood = mat(0x5b3d28), carrot = mat(0xe8701a, { roughness: 0.75 });

  // ---- the robot's own parts step aside; the face stays and turns to coal
  node('Body_Root')?.traverse((o) => {
    const m = o as T3.Mesh; if (!m.isMesh || /^(Winter|Outfit|Snowman)_/.test(m.name)) return;
    if (!FACE.test(m.name)) { hidden.push(m); return; }
    const was = m.material; let now: T3.Material = coal;
    if (/^EyeLid/.test(m.name)) { now = keep((was as T3.MeshStandardMaterial).clone()); const l = now as T3.MeshStandardMaterial; l.color.set(0xf3f8ff); l.emissive?.set(0x0b0f15); l.roughness = 1; l.metalness = 0; l.envMapIntensity = 0.62; const g = m.geometry; m.geometry = keep(g.clone().scale(1.14, 1.04, 1)); m.userData.edge = [0.186, 0.234]; restore.push(() => { m.geometry = g; delete m.userData.edge; }); }   // his lids are snow
    else if (/^EyeSpark/.test(m.name)) now = keep(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    else if (/^Pupil/.test(m.name)) now = keep(new THREE.MeshStandardMaterial({ color: 0x1d232c, roughness: 0.8, envMapIntensity: 0.3 }));
    else if (/^Cheek/.test(m.name)) now = keep(new THREE.MeshStandardMaterial({ color: 0xf2a7a7, roughness: 1, transparent: true, opacity: 0.75 }));
    m.material = now; restore.push(() => { m.material = was; });
  });
  const seen = hidden.map((o) => o.visible); const hide = () => { for (const o of hidden) o.visible = false; }; hide();

  // ---- three balls of snow; the front of the head is pressed a little flat, there his face sits
  const head = ball((d) => {
    const k = (Math.abs(d.x) ** HEAD.p + Math.abs(d.y) ** HEAD.p + Math.abs(d.z) ** HEAD.p) ** (-1 / HEAD.p); const q = d.clone().multiplyScalar(k * (1 + lump(d.x, d.y, d.z))); q.set(q.x * HEAD.a, q.y * HEAD.b, q.z * HEAD.c);
    if (q.z > HEAD.face - 0.06) q.z = HEAD.face - 0.06 + 0.06 * Math.tanh((q.z - HEAD.face + 0.06) / 0.06); return q;
  }, 'Snowman_Head'); head.position.y = 0.76; put('Head', head);
  const mid = ball((d) => { const k = 1 + lump(d.x + 3, d.y, d.z); return new THREE.Vector3(d.x * MID.a * k, d.y * MID.b * k, d.z * MID.c * k); }, 'Snowman_Middle'); mid.position.y = MID.y; put('Body', mid);
  const base = ball((d) => { const q = d.clone().multiplyScalar(BASE * (1 + lump(d.x, d.y + 5, d.z) * 1.5)); q.x *= 1.09; return q; }, 'Snowman_Base'); base.position.y = BASE - 0.05; put('Body_Root', base);
  const chest = (x: number, y: number) => MID.c * Math.sqrt(Math.max(0, 1 - (x / MID.a) ** 2 - ((y - MID.y) / MID.b) ** 2));

  // ---- carrot, buttons, twigs
  const nose = new THREE.Group(); nose.name = 'Snowman_Nose';
  { const pts: T3.Vector2[] = []; for (let i = 0; i <= 22; i++) { const u = i / 22; pts.push(new THREE.Vector2(Math.max(0.001, 0.088 * (1 - u) ** 0.8 * (1 + 0.05 * Math.sin(u * 40)) + 0.006 * (1 - u)), u * 0.46)); } const g = keep(new THREE.LatheGeometry(pts, 20)); g.rotateX(Math.PI / 2); nose.add(new THREE.Mesh(g, carrot)); }
  nose.position.set(0, 0.62, HEAD.face - 0.05); nose.rotation.set(0.12, -0.32, 0); put('Head', nose);
  const lumpGeo = keep(new THREE.IcosahedronGeometry(0.062, 1)); for (const y of [0.66, 0.44, 0.22]) { const b = new THREE.Mesh(lumpGeo, stone); b.name = 'Snowman_Button'; b.scale.z = 0.6; b.rotation.z = y * 9; b.position.set(0, y, chest(0, y) + 0.008); put('Body', b); }
  const twig = (from: [number, number, number], to: [number, number, number], r0: number, r1: number, bend = 0.02) => {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), m1 = a.clone().lerp(b, 0.35).add(new THREE.Vector3(bend, 0, bend)), m2 = a.clone().lerp(b, 0.7).add(new THREE.Vector3(-bend, 0, bend * 0.5)); const curve = new THREE.CatmullRomCurve3([a, m1, m2, b]);
    const g = keep(new THREE.TubeGeometry(curve, 12, 1, 7, false)); const p = g.attributes.position; for (let i = 0; i <= 12; i++) { const c = curve.getPointAt(i / 12), r = (r0 + (r1 - r0) * (i / 12)) * (1 + 0.14 * Math.sin(i * 2.3)); for (let k = 0; k <= 7; k++) { const q = i * 8 + k; p.setXYZ(q, c.x + (p.getX(q) - c.x) * r, c.y + (p.getY(q) - c.y) * r, c.z + (p.getZ(q) - c.z) * r); } } g.computeVertexNormals();
    const m = new THREE.Mesh(g, wood); m.name = 'Snowman_Twig'; return m;
  };
  for (const s of ['L', 'R'] as const) {
    const k = s === 'L' ? 1 : -1;
    put(`Arm_${s}`, twig([-0.12 * k, 0.08, 0], [0, -0.39, 0], 0.045, 0.036)); put(`Forearm_${s}`, twig([0, 0.01, 0], [0, -0.37, 0], 0.037, 0.029, -0.015)); put(`Forearm_${s}`, twig([0, -0.17, 0], [0.13 * k, -0.27, 0.02], 0.02, 0.011, 0.006));
    for (const [x, y, z] of [[0.12, -0.15, 0.06], [0.01, -0.22, -0.02], [-0.1, -0.15, -0.07], [-0.02, -0.13, 0.13]] as const) put(`Hand_${s}`, twig([0, 0.01, 0], [x * k, y, z], 0.024, 0.011, 0.008));
  }

  const arms = ([['L', 1], ['R', -1]] as const).map(([s, k]) => ({ o: node(`Arm_${s}`), k })); const root = node('Body_Root');
  return {
    head, chest,
    step(dt, fwd) {
      hide();
      // hanging arms stand out from the round body; raised ones (a wave, a gesture) stay exactly where the movement puts them
      for (const { o, k } of arms) if (o) o.rotation.z += k * 0.62 * Math.max(0, 1 - (Math.abs(o.rotation.x) + Math.abs(o.rotation.z)) / 0.95);
      // the bottom ball rolls along the ground as he goes, and gives a little when he crouches or sits
      const y = root?.position.y ?? 0; const sink = Math.max(0, -y - 0.05); const sy = Math.max(0.55, 1 - sink * 0.6); base.scale.setScalar(1); base.position.y = BASE * sy - 0.05 - Math.min(0, y); if (sink) base.scale.y = sy;
      if (dt > 0) base.rotation.x += (fwd * dt) / BASE;
    },
    dispose() { restore.forEach((f) => f()); hidden.forEach((o, i) => { o.visible = seen[i]; }); added.forEach((o) => o.removeFromParent()); trash.forEach((t) => t.dispose()); },
  };
}
