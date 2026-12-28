/** Directs the film: for every cut the light, the camera, the ship and NEXUS himself, all as a function of time, so that any
 * moment can be drawn on its own. */
import type * as T3 from 'three';
import { between, FACES, makeActor, stride, type Face, type Hand, type Key, type Pose } from './actor';
import { kit, makeCabin, makePad, makeShip, makeSpace, PAD_Y, SHIP_K } from './sets';
import { BOLT, CUT, shake, SHAKE, SLEEVES, STROKES, type CutId } from './script';
import type { Around } from './cloth';
import { bake } from './bake';
import type { Palette } from '../../theme/palette';

type Three = typeof T3; type P3 = [number, number, number];
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)); const ease = (t: number) => { const k = clamp(t); return k * k * (3 - 2 * k); }; const ramp = (t: number, a: number, b: number) => ease((t - a) / (b - a)); const mix = (a: number, b: number, k: number) => a + (b - a) * k; const mix3 = (a: P3, b: P3, k: number): P3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
/** a decaying wobble that starts at `at` */
const kick = (u: number, at: number, k = 1, d = 5, f = 26) => (u < at ? 0 : k * Math.exp(-(u - at) * d) * Math.cos((u - at) * f));

/** how he sits at the controls, with both hands on the stick (dx, dz: where it is pushed) */
const HOLD = (s: 1 | -1, dx = 0, dz = 0): Hand => ({ at: [s * 0.36 + dx, 0.5, 0.68 + dz], pole: [s * 0.8, -0.9, -0.2] });
const SEATED: Pose = { hip: [0, 1.5, 0], rot: [4, 0, 0], aL: HOLD(1), aR: HOLD(-1), lL: { th: [-84, 0, 10], kn: 78 }, lR: { th: [-84, 0, -10], kn: 78 } };
const LYING: Pose = { hip: [0, 0.58, 0], rot: [-88, 0, 4], head: [6, 14, 6], aL: { sh: [4, 0, 74], el: [-14, 0, 12] }, aR: { sh: [-6, 0, -112], el: [-20, 0, -30] }, lL: { th: [-4, 0, 14], kn: 6, an: 16 }, lR: { th: [-16, 0, -10], kn: 34, an: 10 } };
const TUG = (y: number, z = 0.56): Pose => ({ aL: { at: [0.24, y, z], pole: [1, -0.5, -0.1], wrist: [-20, 0, 0] }, aR: { at: [-0.24, y, z], pole: [-1, -0.5, -0.1], wrist: [-20, 0, 0] } });
const THUMB: Hand = { at: [-0.44, 0.82, 0.6], pole: [-0.6, -1, -0.2], wrist: [0, 155, 0] };

export interface View { w: number; h: number }
export interface Stage { frame: (id: CutId, s: number, u: number, v: View, panel?: number) => void; draw: (v: View) => void; ink: (v: View) => void; warm: () => Promise<void>; /** 0 = everything; from 1 on = no glow, and new shadows every second picture */ ease: (level: number) => void; dispose: () => void; canvas: HTMLCanvasElement }
export interface Cast { THREE: Three; model: T3.Group; room: (r: T3.WebGLRenderer) => T3.Texture; canvas: HTMLCanvasElement; skin: 'dark' | 'light'; palette: Palette | null; light: string; plain: boolean; pictures: { earth: HTMLImageElement | null; there: HTMLImageElement | null; desk: HTMLImageElement | null } }

export function makeStage({ THREE, model, room, canvas, skin, palette, light, plain, pictures }: Cast): Stage {
  const r = new THREE.WebGLRenderer({ canvas, antialias: !plain, powerPreference: 'high-performance' }); r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace; r.localClippingEnabled = true; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.autoClear = true;
  const scene = new THREE.Scene(); const env = room(r); scene.environment = env; const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 480); scene.add(cam); scene.fog = new THREE.Fog(0x141c3f, 40, 210);
  const K = kit(THREE), pad = makePad(THREE, K), space = makeSpace(THREE, K), cabin = makeCabin(THREE, K), ship = makeShip(THREE, K), nx = makeActor(THREE, model, skin, palette, env, plain); scene.add(pad.group, space.group, cabin.group, ship.group, nx.group); cam.add(space.back); bake(THREE, pad.group, []); bake(THREE, cabin.group, cabin.live); bake(THREE, ship.group, ship.live);
  const tex = (im: HTMLImageElement | null) => { if (!im) return null; const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }; const earth = tex(pictures.earth), there = tex(pictures.there);
  // always the same four lights, so that nothing is compiled anew at a cut
  const sky = new THREE.HemisphereLight(0xffffff, 0x223355, 0.5), key = new THREE.DirectionalLight(0xffffff, 2), rim = new THREE.DirectionalLight(0xffffff, 1), lamp = new THREE.PointLight(0xffffff, 0, 40, 1.4); scene.add(sky, key, key.target, rim, rim.target, lamp);
  key.castShadow = true; key.shadow.mapSize.set(plain ? 512 : 1536, plain ? 512 : 1536); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03; const sc = key.shadow.camera; sc.near = 1; sc.far = 90;
  const V = (p: P3) => new THREE.Vector3(...p); let size = 0;
  const lit = (o: { env: number; sky: [number, number, number]; key: [number, number, P3, P3, number]; rim: [number, number, P3]; lamp?: [number, number, P3]; exp?: number; bg?: number }) => {
    scene.environmentIntensity = o.env; sky.color.set(o.sky[0]); sky.groundColor.set(o.sky[1]); sky.intensity = o.sky[2]; key.color.set(o.key[0]); key.intensity = o.key[1]; key.position.set(...o.key[2]); key.target.position.set(...o.key[3]); if (size !== o.key[4]) { size = o.key[4]; sc.left = sc.bottom = -size; sc.right = sc.top = size; sc.updateProjectionMatrix(); }
    rim.color.set(o.rim[0]); rim.intensity = o.rim[1]; rim.position.set(...o.rim[2]); lamp.color.set(o.lamp?.[0] ?? 0xffffff); lamp.intensity = o.lamp?.[1] ?? 0; lamp.position.set(...(o.lamp?.[2] ?? [0, 0, 0])); r.toneMappingExposure = o.exp ?? 1; scene.background = new THREE.Color(o.bg ?? 0x04061a);
  };
  /** the camera; on a narrow screen it sees as much from side to side as on a wide one, up to a point */
  const look = (v: View, pos: P3, at: P3, fov: number, roll = 0, off = 0) => { const a = v.w / v.h, half = Math.tan((fov * Math.PI) / 360), wide = Math.min(half * 2.1, (half * 1.25) / a); cam.fov = (Math.atan(Math.max(half, wide)) * 360) / Math.PI; cam.aspect = a; cam.position.set(...pos); cam.up.set(0, 1, 0); cam.lookAt(...at); cam.rotateZ(roll); if (off) cam.rotateX(off); cam.updateProjectionMatrix(); };
  const tremble = (t: number, k: number, far = 1) => { if (k <= 0) return; const n = (q: number) => Math.sin(t * (29 + q * 7) + q * 2) * 0.6 + Math.sin(t * (53 + q * 5) + q) * 0.4; cam.rotateX(n(0) * k * 0.02 * far); cam.rotateY(n(1) * k * 0.02 * far); cam.rotateZ(n(2) * k * 0.016); cam.position.y += n(3) * k * 0.05; };
  /** hangs a picture behind everything, filling the frame `zoom` times, shifted by (x, y) of what is left over */
  const behind = (v: View, map: T3.Texture | null, zoom: number, x: number, y: number, dim = 1) => { const b = space.back, im = map?.image as HTMLImageElement | undefined; b.visible = !!map; if (!map || !im) return; if (b.material.map !== map) { b.material.map = map; b.material.needsUpdate = true; } b.material.color.setScalar(dim); const h = 2 * 300 * Math.tan((cam.fov * Math.PI) / 360), w = h * (v.w / v.h), a = im.naturalWidth / im.naturalHeight, H = Math.max(h, w / a) * zoom, W = H * a; b.scale.set(W, H, 1); b.position.set(((W - w) / 2) * x, ((H - h) / 2) * y, -300); };
  const on = (o: { pad?: boolean; space?: boolean; cabin?: boolean; ship?: boolean; nx?: boolean; storm?: boolean }) => { pad.group.visible = !!o.pad; space.group.visible = !!o.space; cabin.group.visible = !!o.cabin; ship.group.visible = !!o.ship; nx.group.visible = !!o.nx; space.storm.visible = !!o.storm; space.back.visible = false; };
  const place = (p: P3, deg: number) => { nx.group.position.set(...p); nx.group.rotation.set(0, (deg * Math.PI) / 180, 0); }; const act = (keys: Key[], t: number, f: Face) => nx.pose(between(keys, t), f); const F = FACES;
  /** turns the ship's nose to `dir`, rolled by `roll` */
  const aim = (dir: P3, roll = 0) => { const m = new THREE.Matrix4().lookAt(V(dir), new THREE.Vector3(), new THREE.Vector3(0, 1, 0)); ship.group.quaternion.setFromRotationMatrix(m); ship.group.rotateZ(roll); };
  const legs = (b: boolean) => { ship.legs.visible = b; };
  let around: Around = { floor: 0 }; const night = (): void => { around = { floor: 0, wind: [3, 0, 2.4] }; lit({ env: 0.32, sky: [0x8fa6ff, 0x1c2440, 0.75], key: [0xc3d2ff, 2.1, [26, 34, 22], [5, 3, 2], 24], rim: [0xff9d5c, 1.3, [-20, 8, -26]], lamp: [0xffce85, 60, [7.2, 6.4, 2.6]], exp: 1.12, bg: 0x0a1230 }); };
  const indoors = (red = 0, day = 0, flash = 0): void => { lit({ env: 0.42 - 0.2 * red, sky: [flash > 0.05 ? 0xcabfff : 0xbfd2ff, red > 0 ? 0x5a1026 : 0x3a3050, 0.8 - 0.3 * red + flash * 1.5], key: [day ? new THREE.Color(light).lerp(new THREE.Color(0xffffff), 0.55).getHex() : new THREE.Color(0xfff0d8).lerp(new THREE.Color(0xff5a5a), red * 0.75).getHex(), 1.9 - 0.8 * red, [4.5, 13, 5], [0, 0, 1], 10], rim: [day ? new THREE.Color(light).getHex() : flash > 0.05 ? 0xc9b8ff : 0x6fb4ff, 1.5 + 1.3 * day + 3 * flash, [0, 5, -20]], lamp: [red > 0 ? 0xff2434 : 0xffe2b0, red > 0 ? 190 * red : 14, red > 0 ? [0, 7, -2.8] : [0, 7, 3]], exp: 1.02 }); cabin.alarm(red); };
  const alarm = (t: number) => 0.55 + 0.45 * Math.sin(t * 5);   // slowly up and down, never a flicker
  const outside = (tint = 0xffffff): void => { legs(false); lit({ env: 0.4, sky: [0x9fb6ff, 0x1a1c3c, 0.6], key: [tint, 2.8, [-26, 22, 30], [0, 0, 0], 13], rim: [0x7f8cff, 2.4, [22, 8, -26]], exp: 1.05 }); };
  const window2 = (t: number, speed: number, len: number, tint: number, k = 1) => { space.group.visible = true; space.group.position.z = -128; space.starry.visible = false; space.stream(t, speed, len, 1, tint, k); };
  const swing = (x: number, z = 0) => { cabin.stick.rotation.set(-z, 0, -x); };

  const cut: Record<Exclude<CutId, 'black'>, (t: number, u: number, v: View, panel: number) => void> = {
    walk(t, u, v) {
      on({ pad: true, ship: true, nx: true }); night(); pad.steam(t + 3, 0.16); pad.smoke(0, 0.1, 0); ship.door(ease(u * 1.6)); ship.engine(0.08); const x = mix(20.4, 15.4, u); place([x, 0, 2.38], -90); const f = t * 3.1; act([[0, stride({ head: [-9, 0, 0] }, f)]], 0, F.calm); nx.goggles(0);
      look(v, mix3([29.5, 1, 13.5], [26, 2.4, 14.6], ease(u)), mix3([9.6, 4.9, 1.5], [8, 4.8, 1.2], u), 40);
    },
    boots(t, u, v) {
      on({ pad: true, ship: true, nx: true }); night(); pad.steam(t + 6, 0.16); pad.smoke(0, 0.1, 0); ship.door(1); const x = mix(13.2, 10.9, u), up = (y: number) => ((PAD_Y - 0.72 * SHIP_K) * (14.6 - y)) / (14.6 - 1.42 * SHIP_K); place([x, up(x), 2.38], -90); around.floor = null; act([[0, stride({ rot: [6, 0, 0] }, t * 3.1 + 0.4)]], 0, F.calm);
      look(v, [x - 2.7, up(x) + 0.75, 5.9], [x - 0.2, up(x) + 0.72, 2.4], 27, -0.06);
    },
    door(t, u, v) {
      on({ pad: true, ship: true, nx: true }); night(); pad.steam(t + 7, 0.16); pad.smoke(0, 0.1, 0); ship.door(1); const x = 6.6, y = ((PAD_Y - 0.72 * SHIP_K) * (14.6 - x)) / (14.6 - 1.42 * SHIP_K); around.floor = null; place([x, y - 0.02, 2.38], mix(-90, 62, ramp(t, 0.1, 0.62)));
      act([[0, { rot: [4, 0, 0] }], [0.55, { rot: [0, 0, 0], head: [0, 6, 0] }], [0.78, { head: [-13, 0, 0] }], [0.95, { head: [12, 0, 0], aR: { at: [-0.72, 0.4, 0.4] } }], [1.2, { head: [-3, -4, 7], rot: [0, 0, 3], aR: THUMB }], [1.9, { head: [-4, -4, 9], rot: [0, 0, 3], aR: { ...THUMB, at: [-0.45, 0.86, 0.6] } }]], t, t < 0.9 ? F.keen : F.glad); nx.goggles(ramp(t, 0.84, 0.98));
      look(v, mix3([12.6, y + 3.1, 6.9], [11.2, y + 2.9, 6], ease(u)), [x + 0.1, y + 2.35, 2.5], 31);
    },
    cockpit(t, u, v) {
      on({ cabin: true, nx: true, space: true }); indoors(); window2(t, 0, 0.2, 0xffffff, 0); space.starry.visible = true; swing(0); cabin.lever.rotation.x = mix(0.5, -0.45, ramp(t, 0.75, 1.1)); place([0, 0, -1.55], 180);
      const reach = (z: number): Hand => ({ at: [-1.02, 0.66, z], pole: [-0.9, -0.8, -0.3] }); act([[0, { ...SEATED, head: [0, 0, 0] }], [0.5, { ...SEATED, aR: reach(0.2), head: [10, -26, 0] }], [0.78, { ...SEATED, aR: reach(0.2), head: [4, -14, 0] }], [1.1, { ...SEATED, aR: reach(0.62), head: [-2, 0, 0], rot: [9, 0, 0] }], [1.7, { ...SEATED, aR: reach(0.62), head: [-4, 0, 0], rot: [2, 0, 0] }]], t, F.keen); nx.goggles(1);
      look(v, mix3([-1.5, 3.1, -5.35], [-0.7, 3.2, -5.1], ease(u)), [0.12, 2.95, -1.6], 40, 0.03); tremble(t, 0.5 * ramp(t, 0.95, 1.7), 0.5);
    },
    liftoff(t, u, v) {
      on({ pad: true, ship: true }); night(); ship.door(0); const up = ((clamp(u - 0.24) / 0.76) ** 2.3) * 62; ship.group.position.set(0, PAD_Y + up, up * 0.55); ship.group.rotation.set(-0.95 * ramp(u, 0.26, 0.8), 0, 0.02 * Math.sin(t * 40) * (1 - u)); ship.engine(ramp(u, 0.03, 0.2) * 1.25, Math.sin(t * 47)); pad.steam(t + 9, 0.16, 1 - u); pad.smoke(t, 0.55, ramp(u, 0.04, 0.24)); legs(u < 0.55);
      lamp.color.set(0x8feaff); lamp.intensity = 260 * ramp(u, 0.05, 0.2) * (1 - ramp(u, 0.5, 0.9)); lamp.position.set(0, 2.5 + up * 0.5, -10);
      look(v, mix3([19, 1.3, 25], [22, 1.6, 28], u), [0, 6 + up * 0.72, up * 0.4], 46); tremble(t, shake('liftoff', u));
    },
    flyby(t, u, v) {
      on({ space: true, ship: true }); outside(0xfff1dc); space.group.position.z = 0; space.starry.visible = true; const e = u ** 1.25, p = mix3([10, -5.5, 16], [-30, 17, -118], e), q = mix3([10, -5.5, 16], [-30, 17, -118], (u + 0.02) ** 1.25); ship.group.position.set(...p); aim([q[0] - p[0], q[1] - p[1], q[2] - p[2]], 0.5 - 0.9 * u); ship.engine(1.1 + 1.1 * ramp(u, 0.72, 1), Math.sin(t * 43)); space.stream(t, 0.25, 2 + 26 * ramp(u, 0.6, 1), 1, 0xcfe4ff, 0.55);
      look(v, [0, 0, 0], [mix(3, -7, ease(u)), mix(-1.5, 3.5, ease(u)), -26], 42, mix(-0.1, 0.05, u)); behind(v, earth, mix(1.55, 1.3, u), mix(0.75, 0.35, u), mix(-0.4, 0.1, u)); tremble(t, 0.7 * Math.exp(-((u - 0.12) ** 2) * 90));
    },
    jump(t, u, v) {
      on({ cabin: true, nx: true, space: true }); indoors(); const go = ramp(u, 0.16, 0.5); window2(t * (0.4 + go), 0.25 + 1.1 * go, 1 + 44 * go, 0xbfe2ff); rim.intensity = 1.6 + 5 * go; swing(0, 0.12 * go); place([0, 0, -1.55], 180); act([[0, SEATED], [0.45, { ...SEATED, rot: [10, 0, 0], head: [4, 0, 0] }], [0.75, { ...SEATED, rot: [-9, 0, 0], head: [-9, 0, 0] }], [1.6, { ...SEATED, rot: [-5, 0, 0], head: [-5, 0, 0] }]], t, F.keen);
      look(v, mix3([2.7, 4.6, 3.9], [2.2, 4.4, 2.6], ease(u)), [-0.5, 3.5, -6], mix(44, 56, go), 0.05); tremble(t, shake('jump', u));
    },
    jolt(t, u, v) {
      const at = 0.12 * CUT.jolt, k = kick(t, at, 1, 3.2, 15), red = t > at ? alarm(t) : 0; on({ cabin: true, nx: true, space: true }); indoors(red, 0, t > at ? Math.exp(-(t - at) * 6) : 0); window2(t, 0.6, 14, 0xb79dff, 0.8); swing(0.2 * k); place([0, 0, -1.55], 180);
      act([[0, SEATED], [at, SEATED], [at + 0.13, { ...SEATED, hip: [0.1, 1.72, 0], rot: [-15, 0, -13], head: [-9, 10, -12] }], [at + 0.4, { ...SEATED, rot: [13, 0, 9], head: [11, -6, 8] }], [1.3, { ...SEATED, rot: [6, 0, -3], head: [-2, 24, -3] }]], t, t < at ? F.keen : t < at + 0.62 ? F.shocked : F.worried);
      look(v, mix3([0.5, 3.3, -5.4], [0.9, 3.2, -5], u), [0, 3, -1.6], 39, mix(0.02, -0.14, ramp(t, at, at + 0.2))); tremble(t, shake('jolt', u) * 1.5);
    },
    bolts(t, u, v) {
      const at = BOLT.bolts!, a = u < at ? 0 : Math.exp(-(u - at) * 6), k = kick(u, at, 1, 4, 20); on({ space: true, ship: true, storm: true }); outside(0xb9aaff); space.group.position.z = 0; space.starry.visible = false; space.stream(t, 0.8, 9, -1, 0x8f86ff, 0.35); space.clouds(t + 4, 0.35); space.rocks(t + 1, 0.55); rim.intensity = 2.4 + 9 * a; sky.intensity = 0.6 + 2.4 * a;
      ship.group.position.set(Math.sin(t * 3) * 0.6 + k * 1.6, 0.4 + Math.sin(t * 4.3) * 0.5 - k * 0.8, 0); aim([0.12 + 0.1 * k, 0.08 * Math.sin(t * 5), 1], 0.12 * Math.sin(t * 3.7) + 0.55 * k); ship.engine(1 - 0.7 * a, Math.sin(t * 43)); if (space.bolt.userData.seed !== 3) { space.bolt.userData.seed = 3; space.strike(3, [-14, 21, -12], [0.4, 1.6, 0]); } space.boltFade(a);
      look(v, mix3([-11.5, 2.5, 17], [-9, 4, 16], u), [0.6, 0.3, 0], 43, -0.1); tremble(t, shake('bolts', u));
    },
    wrestle(t, u, v) {
      const at = BOLT.wrestle! * CUT.wrestle, a = t < at ? 0 : Math.exp(-(t - at) * 6); on({ cabin: true, nx: true, space: true }); indoors(alarm(t + 1.3), 0, a); window2(t, 0.7, 14, 0xb79dff, 0.8); cabin.sparks(t, 1.7, t > at ? 1 : 0); const s = Math.sin(t * 5.4) * 0.8 + kick(t, at, 0.7, 4, 18); swing(0.24 * s); place([0, 0, -1.55], 180);
      act([[0, { ...SEATED, rot: [8, 0, 9 * s], head: [4, 0, -13 * s], aL: HOLD(1, -0.22 * s), aR: HOLD(-1, -0.22 * s) }]], 0, F.strain); look(v, mix3([4.2, 2.1, -4.1], [3.5, 2.3, -4], u), [0.05, 2.85, -1.75], 41, 0.2); tremble(t, shake('wrestle', u) * 1.3);
    },
    eyes(t, u, v) {
      on({ cabin: true, nx: true, space: true }); indoors(alarm(t + 2.7)); window2(t, 0.7, 14, 0xb79dff, 0.8); swing(0.1); place([0, 0, -1.55], 180); act([[0, { ...SEATED, rot: [5, 0, 0] }], [0.8, { ...SEATED, rot: [1, 0, 0], head: [-3, 0, 0] }]], t, { ...F.shocked, 'mouth.round': 1, 'mouth.open': 0.1, 'pupil.y': -0.2 }); look(v, mix3([0, 3.42, -4.9], [0, 3.42, -4.35], u), [0, 3.42, -1.6], 27, 0.03); tremble(t, 0.5);
    },
    // the page of the comic: each panel is a moment of the same fall
    panels(t, _u, v, panel) {
      on({ cabin: true, nx: true, space: panel < 3 }); indoors(panel < 3 ? 0.55 : 0.25); sky.intensity = 1.2; window2(0.4 * t, 0.7, 14, 0xb79dff, 0.8); const k = ease(t / 1.1); cabin.mess.visible = panel === 3; place([0, 0, -1.55], 180);
      if (panel === 0) { act([[0, { ...SEATED, rot: [-4, 0, 7], head: [0, 0, 6] }]], 0, F.shocked); look(v, [0.35, 3.45, mix(-5, -4.75, k)], [0.05, 3.42, -1.6], 24, 0.12); }
      else if (panel === 1) { swing(0.12 - 0.3 * k, 0.5); act([[0, { ...SEATED, rot: [-17, 0, 5], hip: [0, 1.6, 0], head: [-6, 0, 0], aL: { at: [0.62, 0.86 + 0.1 * k, 0.66], pole: [1, -0.6, 0], wrist: [-50, 0, 30] }, aR: { at: [-0.6, 0.94 + 0.1 * k, 0.64], pole: [-1, -0.6, 0], wrist: [-60, 0, -30] } }]], 0, F.shocked); look(v, [1.5, 3.05, mix(-5.1, -4.95, k)], [0, 2.42, -2], 34, -0.16); }
      else if (panel === 2) { place([0, 0, mix(0.7, 1.7, k)], 222); around = { floor: 0, wind: [9 * Math.sin(t * 7), 19, -20] }; act([[0, { hip: [0, 3.5, 0], rot: [-52, 0, 10], head: [18, 0, -8], aL: { sh: [-70, 0, 62], el: [-20, 0, 0] }, aR: { sh: [-88, 0, -50], el: [-34, 0, 0] }, lL: { th: [-46, 0, 16], kn: 18 }, lR: { th: [-14, 0, -12], kn: 62 } }]], 0, { ...F.shocked, 'mouth.open': 1 }); look(v, [-6.4, 2.5, -0.6], v.w > v.h * 2 ? [0, 4.1, 0.75] : [0, 3.8, 1.1], v.w > v.h * 2 ? 27 : 40, -0.1); }
      else { place([0, 0, 3.1], 180); nx.dirt(0.75, [], [1, 1]); around.wind = [0, 60 * Math.exp(-t * 5), 0]; const b = Math.max(0, kick(t, 0, 0.4, 5, 11)); act([[0, { ...LYING, hip: [0, 0.6 + b, 0], aL: { sh: [-10 - 40 * b, 0, 96], el: [-20, 0, 0] }, aR: { sh: [-14 - 60 * b, 0, -96], el: [-30, 0, 0] }, lL: { th: [-24 - 70 * b, 0, 20], kn: 20 }, lR: { th: [-50 - 60 * b, 0, -14], kn: 50 }, head: [4 + 30 * b, 0, 0] }]], 0, { ...F.out, 'mouth.curve': -1, 'mouth.width': 1 }); look(v, v.w > v.h ? [-2.6, 5.4, 0.3] : [-2.1, 5.4, 0], v.w > v.h ? [-0.75, 0.5, 4.1] : [0, 0.9, 3.75], 43, 0.24); }
    },
    fall(t, u, v) {
      on({ space: true, ship: true }); outside(0xffc79a); rim.color.set(light); rim.intensity = 4; space.starry.visible = false; space.stream(t, 1.2, 12, 1, 0xffb27a, 0.3); const e = 0.1 + 0.9 * u, p = mix3([15, 11, -24], [-8, -6, -40], e); ship.group.scale.setScalar(2.1); ship.group.position.set(...p); aim([-0.75, -0.72, -0.35], t * 2.7); ship.engine(0.25 + 0.2 * Math.sin(t * 17), 0); space.group.position.z = 0; look(v, [0, 0, 0], [0, 0, -30], 44, mix(0.12, -0.05, u)); behind(v, there, mix(1.12, 1.4, u * u), -0.3, 0.1, 0.72); tail(t, [p[0] + 1.6, p[1] + 1.5, p[2] + 0.7], [0.69, 0.66, 0.3], 6.5, 0.3 + 0.7 * ramp(u, 0, 0.4)); tremble(t, 0.4);
    },
    burn(t, u, v) {
      on({ space: true, ship: true }); outside(0xffb36a); rim.color.set(0xff5a1f); rim.intensity = 5; space.starry.visible = false; space.group.position.z = 0; space.stream(t, 1.9, 17, 1, 0xffa055, 0.55); ship.group.position.set(0.5 * Math.sin(t * 6), 0.3 * Math.sin(t * 8), 0); aim([-0.8, -0.5, 0.55], 0.25 * Math.sin(t * 5)); ship.engine(0.15); look(v, mix3([-19, 0.5, 21], [-15.5, -1.2, 18], u), [-2, -0.4, 0], 44, -0.24); behind(v, there, mix(1.5, 2.3, u * u), -0.2, -0.1, 0.62); tail(t, [-7.4, -4.5, 5.2], [0.73, 0.46, -0.5], 8, 1, true); tremble(t, 0.9);
    },
    crash(t, u, v) {
      on({ space: true, ship: true }); outside(0xffe0c0); rim.color.set(light); rim.intensity = 4; space.starry.visible = false; space.stream(t, 0, 1, 1, 0, 0); space.group.position.z = 0; const hit = 0.42, d = clamp(u / hit), after = Math.max(0, u - hit); const p: P3 = [mix(15, 1.5, d) - 9 * (1 - Math.exp(-after * 4)), mix(15, -3.2, d ** 1.3) + 1.6 * Math.exp(-after * 7) * Math.sin(Math.min(1, after * 5) * Math.PI), -9]; ship.group.scale.setScalar(2.4); ship.group.position.set(...p); aim([-0.9, mix(-0.75, 0.02, ramp(u, hit, hit + 0.12)), 0.35], 0.3 - after * 0.5); ship.engine(0.05); look(v, [0, -2.2, 17], [0, 0.4, -9], 40, 0.03); behind(v, there, 1.18, -0.1, 0.2, 0.9); tail(t, [p[0] + 2, p[1] + 2, p[2]], [0.68, 0.72, -0.1], 6, 1 - ramp(u, hit, hit + 0.1)); dustCloud(after * 1.1, u > hit ? 1 - after * 0.8 : 0); tremble(t, shake('crash', u) * 2.2);
    },
    // inside, on the floor
    floor(t, u, v) {
      aground(t); cabin.sparks(t, 0.9, 0.9); place([0, 0, 3.1], 180); const b = Math.sin(t * 1.7) * 1; act([[0, { ...LYING, hip: [0, 0.58 + 0.008 * b, 0] }], [1.5, { ...LYING, head: [6, 14, 6] }], [1.75, { ...LYING, head: [2, 4, 2], aR: { sh: [-6, 0, -100], el: [-40, 0, -30] } }], [2.2, { ...LYING, head: [4, 8, 4] }]], t, F.out); nx.goggles(0.18); look(v, mix3([0.3, 8.2, 3.75], [-0.4, 6.9, 3.8], ease(u)), [0, 0, 3.81], 42, mix(-0.5, 0.05, ease(u)));
    },
    blink(t, u, v) {
      aground(t + 2); place([0, 0, 3.1], 180); const o = t < 0.25 ? 0.06 : t < 0.5 ? mix(0.06, 0.45, ramp(t, 0.25, 0.5)) : t < 0.72 ? mix(0.45, 0.06, ramp(t, 0.5, 0.6)) : mix(0.06, 0.85, ramp(t, 0.72, 1)); act([[0, { ...LYING, head: [4, 8, 4] }], [0.7, { ...LYING, head: [2, 6, 3] }], [1.5, { ...LYING, head: [16, -8, -4] }]], t, { ...F.dazed, 'eyeL.open': o, 'eyeR.open': o * 0.85, dizzy: t }); nx.goggles(0.18);
      look(v, mix3([-1.5, 3.5, 2.1], [-1.1, 3.3, 2.3], u), [0, 0.95, 4.75], 33, 0.34);
    },
    rise(t, u, v) {
      aground(t + 4); place([0, 0, 3.1], 180); nx.goggles(mix(0.18, 0, ramp(t, 2.1, 2.3))); const shin = (th: number, kn: number, an: number, w = 8) => ({ lL: { th: [th, 0, w], kn, an }, lR: { th: [th, 0, -w], kn, an } }) as Pose;
      act([[0, LYING], [0.3, { ...LYING, rot: [-70, 0, 2], head: [22, 0, 0], aL: { sh: [40, 0, 44], el: [-10, 0, 0] }, aR: { sh: [40, 0, -44], el: [-10, 0, 0] } }],
        [0.85, { hip: [0, 0.3, 0], rot: [-10, 0, 0], head: [16, 0, 4], aL: { sh: [42, 0, 24], el: [0, 0, 0] }, aR: { sh: [42, 0, -24], el: [0, 0, 0] }, ...shin(-82, 8, 6, 12) }], [1.15, { hip: [0, 0.3, 0], rot: [-6, 0, 0], head: [8, 18, 10], aL: { sh: [42, 0, 24], el: [0, 0, 0] }, aR: { sh: [42, 0, -24], el: [0, 0, 0] }, ...shin(-82, 8, 6, 12) }],
        [1.55, { hip: [0, 0.72, 0.25], rot: [34, 0, 0], head: [-14, 0, 0], aL: { at: [0.62, 0.02, 0.6] }, aR: { at: [-0.62, 0.02, 0.6] }, ...shin(-112, 104, -26, 12) }], [2, { hip: [0, 1.36, 0.45], rot: [7, 0, -9], head: [4, 0, 12], aL: { sh: [0, 0, 66], el: [-14, 0, 0] }, aR: { sh: [0, 0, -40], el: [-14, 0, 0] } }],
        [2.35, { hip: [0, 1.34, 0.4], rot: [-4, 0, 8], head: [2, 0, -12], aL: { sh: [0, 0, 36], el: [-20, 0, 0] }, aR: { sh: [0, 0, -62], el: [-20, 0, 0] } }], [2.9, { hip: [0, 1.34, 0.4], head: [0, 0, 0] }]], t, t < 1.3 ? { ...F.dazed, dizzy: t + 1.5 } : t < 2.4 ? { ...F.worried } : F.calm);
      look(v, mix3([-4.9, 0.7, -0.5], [-4.1, 1.7, -1.5], ease(u)), mix3([0, 1.05, 3.3], [0, 2.3, 2.6], ramp(t, 0.9, 2.1)), 42, 0.04);
    },
    see(t, u, v) {
      aground(t + 7); place([-0.6, 0, 1.6], mix(180, 366, ramp(t, 0.5, 1))); act([[0, { head: [-6, 0, 0] }], [0.45, { head: [-9, 0, 0] }], [0.95, { head: [2, 0, 0] }], [1.25, { head: [-6, 4, 6], aL: { sh: [-14, 0, 42], el: [-66, 0, 0] }, aR: { sh: [-14, 0, -42], el: [-66, 0, 0] } }], [1.7, { head: [-6, 4, 7], aL: { sh: [-16, 0, 46], el: [-70, 0, 0] }, aR: { sh: [-16, 0, -46], el: [-70, 0, 0] } }]], t, t < 0.9 ? F.calm : F.glad);
      look(v, mix3([1.6, 3.5, 9.4], [0.7, 3.1, 8.7], ease(u)), [0.1, 3, -2], 42);
    },
    // … and then he looks down
    notice(t, u, v) {
      aground(t + 9); place([-0.6, 0, 1.6], 6); act([[0, { head: [-4, 4, 4], aL: { sh: [-16, 0, 46], el: [-70, 0, 0] }, aR: { sh: [-16, 0, -46], el: [-70, 0, 0] } }], [0.32, { head: [20, 0, 0], aL: { sh: [-20, 0, 40], el: [-60, 0, 0] }, aR: { sh: [-20, 0, -40], el: [-60, 0, 0] } }], [0.62, { head: [17, 13, 0], aL: { sh: [-34, 0, 52], el: [-52, 0, 0] }, aR: { sh: [-8, 0, -30], el: [-50, 0, 0] } }], [0.95, { head: [17, -13, 0], aL: { sh: [-8, 0, 30], el: [-50, 0, 0] }, aR: { sh: [-34, 0, -52], el: [-52, 0, 0] } }], [1.2, { head: [4, 0, 0] }]], t, t < 0.2 ? F.glad : { ...F.shocked, 'pupil.y': 0.8 });
      look(v, mix3([0.1, 2.9, 6.2], [0, 2.8, 5.7], ease(u)), [-0.6, 2.25, 1.6], 37);
    },
    clean(t, u, v) {
      aground(t + 10); place([-0.6, 0, 1.6], 8); const z = 0.64; const rest = (h: 1 | -1): Hand => ({ sh: [-6, 0, h * 20], el: [-26, 0, 0] }); const keys: Key[] = [[0, { head: [6, 0, 0] }]];
      for (const k of STROKES) { const s = k.hand === 'R' ? 1 : -1, hand = (p: [number, number], lift: number): Hand => ({ at: [p[0], p[1], z + lift], pole: [-s, -0.5, -0.1], wrist: [-20, 0, 0] }), p = (h: Hand, nod: number): Pose => ({ head: [nod, s * 13, 0], rot: [2, 0, s * 2], ...(s > 0 ? { aR: h, aL: rest(1) } : { aL: h, aR: rest(-1) }) }); keys.push([k.from - 0.07, p(hand(k.a, 0.07), 15)], [k.from + 0.02, p(hand(k.a, 0), 16)], [k.to, p(hand(k.b, 0), 20)]); }
      SLEEVES.forEach(([a, b], i) => { const s = i ? -1 : 1, arm: Hand = { at: [s * 0.3, 0.36, 0.7], pole: [s, -0.3, -0.2] }, wipe = (x: number, y: number): Hand => ({ at: [s * x, y, 0.72], pole: [-s, -0.2, 0.3], wrist: [-30, 0, 0] }); for (const [w, q] of [[a, wipe(0.42, 0.72)], [b, wipe(0.12, 0.52)]] as [number, Hand][]) keys.push([w, { head: [16, s * 10, 0], ...(s > 0 ? { aL: arm, aR: q } : { aR: arm, aL: q }) }]); });
      const [a, b] = SHAKE, hold = (y: number): Pose => ({ aL: { at: [0.5, y, 0.52], pole: [1, -0.2, -0.3] }, aR: { at: [-0.5, y, 0.52], pole: [-1, -0.2, -0.3] } }); keys.push([a, { ...hold(0.16), head: [12, 0, 0] }]); for (let i = 0; i < 3; i++) keys.push([a + 0.1 + i * 0.2, { ...hold(0.34), hip: [0, 1.36, 0], rot: [0, 0, 3], head: [8, 0, 4] }], [a + 0.2 + i * 0.2, { ...hold(0.12), hip: [0, 1.3, 0], rot: [0, 0, -3], head: [11, 0, -4], lL: { th: [-13, 0, 3], kn: 26, an: -13 }, lR: { th: [-13, 0, -3], kn: 26, an: -13 } }]); keys.push([b + 0.2, { head: [-3, 0, 4], aL: { sh: [-10, 0, 34], el: [-60, 0, 0] }, aR: { sh: [-10, 0, -34], el: [-60, 0, 0] } }]);
      act(keys, t, t < a ? { ...F.calm, 'mouth.curve': -0.2, 'pupil.y': 0.7, 'browL.tilt': -0.5, 'browR.tilt': -0.5 } : t < b ? F.strain : F.glad);
      // where the hand has been, the coat is white again; the dust flies
      const wiped: [number, number, number, number][] = []; for (const k of STROKES) for (let i = 0; i < 2; i++) { const w = ramp(t, k.from + i * 0.12, k.from + 0.16 + i * 0.12), p = i ? k.b : k.a; wiped.push([p[0] * 1.08, p[1], 0.47, Math.max(0.0001, 0.34 * w)]); } const off = 1 - ramp(t, a + 0.05, b - 0.05); nx.dirt(off, wiped, [1 - ramp(t, ...SLEEVES[0]), 1 - ramp(t, ...SLEEVES[1])], 1 - off);
      const now = STROKES.find((k) => t > k.from && t < k.to + 0.25), sl = SLEEVES.findIndex(([p, q]) => t > p && t < q + 0.2), palm = new THREE.Vector3(); if (now || sl >= 0) { nx.bone(`Hand_${now ? now.hand : sl ? 'L' : 'R'}`).getWorldPosition(palm); cabin.brush(t, [palm.x, palm.y, palm.z + 0.12], 0.3, 1); } else if (t > a) cabin.brush(t, [-0.6, 0.95, 2], 1.5, 1 - ramp(t, b - 0.1, b + 0.2));
      if (t > a && t < b) around.wind = [0, 6 + 13 * Math.sin((t - a) * 31), 6 * Math.sin((t - a) * 19)];
      look(v, mix3([0.6, 2.75, 6.4], [0.1, 2.6, 6.9], ease(u)), [-0.55, 2.1, 1.6], 38);
    },
    wheel(t, u, v) {
      aground(t + 9); nx.dirt(0, [], [0, 0], 1); nx.goggles(0); cabin.board.visible = true; const go = ramp(t, 0.05, 1.75), x = mix(5.5, 2.75, go); cabin.board.position.set(x, 0, 0.8); cabin.board.rotation.set(0, 0, 0.02 * kick(t, 1.7, 1, 4, 16)); cabin.wheels.forEach((w) => { w.rotation.z = -x * 6; }); const moving = 1 - ramp(t, 1.55, 1.8); place([x - 3.75, 0, 1.15], -90 + 60 * ramp(t, 1.75, 2.15));
      const grab: Hand = { at: [-0.5, 0.62, -0.62], pole: [-1, 0.1, -0.4] }; act([[0, stride({ aR: grab, rot: [9, 0, 0], head: [-6, -26, 0] }, t * 3.2, moving)], [1.7, stride({ aR: grab, rot: [9, 0, 0], head: [-6, -10, 0] }, t * 3.2, moving)], [2.2, { head: [0, 0, 0] }]], t, t < 1.6 ? F.keen : F.glad);
      look(v, mix3([-3.4, 2.1, 9], [-1.2, 2.6, 9.2], ease(u)), mix3([1.6, 2.4, 0.6], [v.w < v.h ? -0.9 : 0.6, 2.7, 0], ease(u)), 42);
    },
    ready(t, u, v) {
      aground(t + 12); cabin.rear.visible = false; const wide = v.w > v.h * 1.2; const go = ease((t - 1.9) / 1.6); cabin.board.visible = true; place([-2.55, 0, 1.6], mix(8, 14, go)); const point: Hand = { at: [0.98, 1, 0.42], pole: [0.4, -1, -0.4], wrist: [0, 0, 60] };
      // one spot is left; now it is really clean
      const rub = (x: number, y: number): Pose => ({ aL: { at: [x, y, 0.63], pole: [1, -0.5, -0.1], wrist: [-20, 0, 0] }, head: [19, -9, 0] }); nx.dirt(0, [], [0, 0], 1 - ramp(t, 0.55, 0.95));
      act([[0, { head: [4, 10, 0] }], [0.28, { head: [20, -8, 0] }], [0.5, rub(-0.2, 0.34)], [0.64, rub(-0.3, 0.2)], [0.76, rub(-0.2, 0.34)], [0.92, rub(-0.3, 0.2)], [1.15, { ...TUG(0.72, 0.6), head: [8, 0, 0] }], [1.4, { ...TUG(0.44, 0.62), head: [-3, 0, 4] }], [1.75, { aL: point, head: [-2, 26, 3] }], [2.3, { aL: { ...point, at: [1, 1.04, 0.4] }, head: [0, 22, 3] }], [2.9, { head: [0, 0, 0] }], [4, { head: [0, 0, 0] }]], t, t < 0.2 ? F.glad : t < 1 ? { ...F.calm, 'pupil.y': 0.7 } : F.glad);
      if (!wide) { cabin.board.position.set(2.75, 0, 0.8); look(v, mix3([-1.6, 2.7, 9.3], [-1.4, 2.85, 8.9], ease(u)), [-1.35, 2.8, 0], 42); return; }
      // the camera glides to exactly where the page sees him from, and his console rises before him: so the film becomes the page
      const a = v.w / v.h, seen = Math.max((4.9 * 1.04) / 0.845, (3.5 * 1.05) / a), tan = Math.tan((13 * Math.PI) / 180), d = seen / 2 / tan, cx = -2.55 + 0.275 * seen * a; const fov = mix(42, 26, go); look(v, mix3(mix3([0.1, 2.7, 9.3], [0.2, 2.8, 9.1], u), [cx, 2.25 + d * 0.05, 1.6 + d], go), mix3([0.35, 2.8, 0], [cx, 2.2, 1.6], go), fov); cam.fov = mix(cam.fov, 26, go); const sy = -0.1225 * go; cam.setViewOffset(v.w, v.h, 0, sy * v.h, v.w, v.h); cam.updateProjectionMatrix();
      const half = tan * (d + 0.8), bw = 0.563 * 2 * half * a, k = mix(1, bw / 6.04, go); cabin.board.scale.setScalar(k); cabin.board.position.set(mix(2.75, cx + (0.6965 * 2 - 1) * half * a, go), mix(0, 2.2 + half * (1 - 2 * (0.39 - 0.1225)) - 3.15 * k, go), 0.8); cabin.board.rotation.set(0, 0, 0);
      const im = deskTop?.image as HTMLImageElement | undefined; if (im) { const up = ease((t - 2) / 1.15), z = 1, h = 2 * z * Math.tan((cam.fov * Math.PI) / 360), px = h / v.h, fw = Math.max(v.w, 1.36 * v.h) * px, fh = fw / 3, top = (0.76 * v.h) * px - fh * 0.41 + (1 - up) * 0.62 * h, off = sy * h; front.visible = true; const y = (p: number) => h / 2 - p - off; front.children[0].scale.set(fw, fh, 1); front.children[0].position.set((fw - v.w * px) / 2, y(top + fh / 2), -z); front.children[1].scale.set(v.w * px * 1.1, h, 1); front.children[1].position.set(0, y(top + fh + h / 2 - 0.004 * h), -z); }
    },
  };
  const aground = (t: number) => { on({ cabin: true, nx: true }); indoors(0, 1); cabin.mess.visible = true; swing(0.5, 0.2); nx.goggles(0); nx.dirt(1, [], [1, 1]); cabin.haze(t, 0.09, t < 7 ? 1 : t < 9 ? 0.45 : 0); lamp.intensity = 10 + 5 * Math.sin(t * 3) * Math.sin(t * 1.3); };
  // fire before the nose and a trail behind the falling ship; dust where it lands (in the colour of the place)
  const trail = new THREE.Group(); scene.add(trail); let T: { p: P3; d: P3; s: number; nose: boolean } = { p: [0, 0, 0], d: [0, 1, 0], s: 1, nose: false }; const hot = new THREE.Color(light).lerp(new THREE.Color(0xffffff), 0.35).getHex();
  const fire = K.puffs(trail, 110, true, (k, i, q) => {
    const at = (c: number, o: P3, w: number, size: number, a: number): { p: P3; s: number; a: number; c: number } => ({ p: [T.p[0] + T.d[0] * c + o[0] * w, T.p[1] + T.d[1] * c + o[1] * w, T.p[2] + T.d[2] * c + o[2] * w], s: size, a, c: i % 5 === 0 ? 0xfff0c8 : i % 2 ? 0xff8a2b : 0xff4a18 }); const o: P3 = [q[1] - 0.5, q[2] - 0.5, q[3] - 0.5];
    if (!T.nose) return at(T.s * 3.4 * k, o, T.s * 0.48 * (0.4 + k), T.s * (0.25 + 0.55 * k) * (0.6 + q[1] * 0.7), 0.55 * (1 - k) * Math.min(1, k * 9));
    const dn = o[0] * T.d[0] + o[1] * T.d[1] + o[2] * T.d[2], e: P3 = [o[0] - dn * T.d[0], o[1] - dn * T.d[1], o[2] - dn * T.d[2]], l = Math.hypot(...e) || 1; return at(T.s * (3.3 * k - 0.3), [e[0] / l, e[1] / l, e[2] / l], T.s * 0.72 * Math.sqrt(k), T.s * (0.42 + 0.5 * k) * (0.6 + q[1] * 0.7), 0.5 * (1 - k * k) * Math.min(1, k * 12)); });
  const soot = K.puffs(trail, 26, false, (k, _i, q) => ({ p: [T.p[0] + T.d[0] * T.s * (0.8 + 4.4 * k) + (q[1] - 0.5) * T.s * k, T.p[1] + T.d[1] * T.s * (0.8 + 4.4 * k) + (q[2] - 0.5) * T.s * k, T.p[2] + T.d[2] * T.s * (0.8 + 4.4 * k) + (q[3] - 0.5) * T.s * k], s: T.s * (0.4 + 1.5 * k), a: 0.6 * (1 - k) * Math.min(1, k * 6), c: 0x2a2030 }));
  const tail = (t: number, p: P3, d: P3, s: number, power: number, nose = false) => { T = { p, d, s, nose }; fire(t, nose ? 1.9 : 1.3, power); soot(t, 0.8, nose ? 0 : power); };
  const heap = K.puffs(trail, 54, false, (k, i, q) => { const a = q[1] * Math.PI, w = 3 + k * 15 * (0.4 + q[2]); return { p: [Math.cos(a) * w * 1.25 - 2, -6.6 + Math.sin(a) * w * 0.72 * q[3] + k * 3, -6 + (q[4] - 0.5) * 10], s: 4 + k * 13, a: 0.75 * Math.min(1, k * 7) * (1 - k * 0.6), c: i % 3 ? hot : 0x5b5064 }; }); const dustCloud = (k: number, power: number) => heap(0.0001 + k, 1, power);

  // ink: the picture of a panel, drawn like a comic: few tones, outlines, dots in the shade
  let rt: T3.WebGLRenderTarget | null = null; const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { map: { value: null }, z: { value: null }, px: { value: new THREE.Vector2() }, nf: { value: new THREE.Vector2() }, grain: { value: 5 } }, vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `
    varying vec2 q; const vec3 K = vec3(.299, .587, .114); uniform sampler2D map, z; uniform vec2 px, nf; uniform float grain;
    float dist(vec2 p){ float d = texture2D(z, p).x; return nf.x * nf.y / (nf.y - d * (nf.y - nf.x)); }
    float lum(vec2 p){ vec3 c = texture2D(map, p).rgb; c = c / (c + .8); return dot(c, K); }
    void main(){
      vec3 c = texture2D(map, q).rgb; c = 1.65 * c / (c + .62); c = pow(clamp(c, 0., 1.), vec3(1. / 2.2)); float l = dot(c, K); c = mix(vec3(l), c, 1.28);
      float s = floor(l * 5. + .35) / 5.; c *= mix(1., (s + .1) / (l + .1), .85);
      vec2 g = gl_FragCoord.xy / grain; g = mat2(.707, -.707, .707, .707) * g; float r = length(fract(g) - .5); float shade = smoothstep(.5, .12, l); c *= 1. - .5 * step(r, .46 * shade);
      float d0 = dist(q); float e = 0., f = 0.; for (int i = 0; i < 8; i++) { float a = float(i) * .7854; vec2 o = vec2(cos(a), sin(a)) * px; e = max(e, dist(q + o * 1.7) - d0); f += abs(lum(q + o) - lum(q - o)); }
      float line = max(smoothstep(.035, .11, e / d0), smoothstep(.55, 1.05, f)); c = mix(c, vec3(.035, .03, .07), line); gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
    }` })); quad.frustumCulled = false; const flat = new THREE.Scene(), eye = new THREE.Camera(); flat.add(quad); const qu = (quad.material as T3.ShaderMaterial).uniforms; quad.material.toneMapped = false;
  let level = 0, count = 0; let W = 0, H = 0; const fit = (v: View) => { if (v.w > W || v.h > H || !W) { W = Math.max(W, v.w); H = Math.max(H, v.h); r.setPixelRatio(1); r.setSize(W, H, false); } };
  const reset = () => { trail.visible = true; fire(0, 1, 0); soot(0, 1, 0); heap(0, 1, 0); cabin.board.visible = false; cabin.mess.visible = false; cabin.sparks(0, 1, 0); cabin.lever.rotation.x = -0.45; ship.group.scale.setScalar(SHIP_K); ship.group.position.set(0, PAD_Y, 0); ship.group.rotation.set(0, 0, 0); ship.door(0); legs(true); nx.goggles(1); space.boltFade(0); around = { floor: 0, seat: { x: 0, z: -1.45, w: 0.95, d: 0.85, y: 1.17 } }; nx.dirt(0, [], [0, 0]); cabin.haze(0, 1, 0); cabin.brush(0, [0, 0, 0], 1, 0); cabin.rear.visible = true; cabin.board.scale.setScalar(1); front.visible = false; cam.clearViewOffset(); space.starry.visible = true; if (there && cabin.view.material.map !== there) { cabin.view.material.map = there; cabin.view.material.color.set(0xffffff); cabin.view.material.needsUpdate = true; } };
  // the console of the page, as flat as it is there: only for the last seconds
  const front = new THREE.Group(); front.visible = false; cam.add(front); const deskTop = tex(pictures.desk); { const m = (o: T3.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ ...o, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false }); [m({ map: deskTop }), m({ color: 0x35425f })].forEach((q, i) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), q); o.renderOrder = 60 - i; o.frustumCulled = false; front.add(o); }); }
  let last = { cut: '', s: 0 };
  // light that is brighter than the picture can show spills over its edges
  const small = { w: 0, h: 0 }; const pass = (frag: string, u: Record<string, T3.IUniform>, add = false) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: add, blending: add ? THREE.AdditiveBlending : THREE.NoBlending, uniforms: u, toneMapped: false, vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 q; ${frag}` })); m.frustumCulled = false; const s = new THREE.Scene(); s.add(m); return { s, u, m }; };
  const blur = pass('uniform sampler2D map; uniform vec2 d; uniform float cut; vec3 g(vec2 p){ vec3 c = min(texture2D(map, p).rgb, vec3(6.)); return cut > 0. ? c * smoothstep(cut, cut + .9, max(c.r, max(c.g, c.b))) : c; } void main(){ vec3 c = g(q) * .2; for (int i = 1; i < 6; i++) { float f = float(i), w = .16 * exp(-f * f * .09); c += (g(q + d * f) + g(q - d * f)) * w; } gl_FragColor = vec4(c, 1.); }', { map: { value: null }, d: { value: new THREE.Vector2() }, cut: { value: 0 } }), spill = pass('uniform sampler2D map; void main(){ vec3 c = texture2D(map, q).rgb; gl_FragColor = vec4(pow(c / (1. + c), vec3(.8)) * .42, 1.); }', { map: { value: null } }, true); let gl: T3.WebGLRenderTarget[] = [];
  const bloom = (v: View) => { const w = Math.max(2, v.w >> 2), h = Math.max(2, v.h >> 2); if (small.w !== w || small.h !== h) { gl.forEach((x) => x.dispose()); small.w = w; small.h = h; gl = [0, 1].map((i) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: !i })); } r.shadowMap.autoUpdate = false; const desk = front.visible; front.visible = false; r.setRenderTarget(gl[0]); r.render(scene, cam); front.visible = desk; blur.u.map.value = gl[0].texture; blur.u.d.value.set(1.3 / w, 0); blur.u.cut.value = 1.3; r.setRenderTarget(gl[1]); r.render(blur.s, eye); blur.u.cut.value = 0; for (const [a, b, x, y] of [[1, 0, 0, 1.3], [0, 1, 2.6, 0], [1, 0, 0, 2.6]]) { blur.u.map.value = gl[a].texture; blur.u.d.value.set(x / w, y / h); r.setRenderTarget(gl[b]); r.render(blur.s, eye); } r.setRenderTarget(null); r.autoClear = false; r.setViewport(0, 0, v.w, v.h); spill.u.map.value = gl[0].texture; r.render(spill.s, eye); r.autoClear = true; r.shadowMap.autoUpdate = true; };
  const stage: Stage = {
    canvas,
    frame(id, s, u, v, panel = 0) { if (id === 'black') { on({}); lit({ env: 0, sky: [0, 0, 0], key: [0, 0, [0, 1, 0], [0, 0, 0], 10], rim: [0, 0, [0, 1, 0]], bg: 0 }); return; } reset(); cut[id](s, u, v, panel); const key = `${id}${panel}`, dt = s - last.s; if (nx.group.visible) nx.coat(last.cut === key && dt >= 0 && dt < 0.35 ? dt : null, around, id === 'panels' ? 12 : 50); last = { cut: key, s }; cabin.view.visible = !space.group.visible; if (['fall', 'burn', 'crash'].includes(id) === false) trail.visible = false; },
    ease(l) { level = l; r.shadowMap.autoUpdate = true; },
    draw(v) { fit(v); if (level) { r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = count++ % 2 === 0; } r.setRenderTarget(null); r.setViewport(0, 0, v.w, v.h); r.render(scene, cam); if (!plain && !level) bloom(v); },
    ink(v) { fit(v); if (!rt || rt.width !== v.w || rt.height !== v.h) { rt?.dispose(); rt = new THREE.WebGLRenderTarget(v.w, v.h, { type: THREE.HalfFloatType, samples: plain ? 0 : 4 }); rt.depthTexture = new THREE.DepthTexture(v.w, v.h); } r.setRenderTarget(rt); r.render(scene, cam); r.setRenderTarget(null); qu.map.value = rt.texture; qu.z.value = rt.depthTexture; qu.px.value.set(1 / v.w, 1 / v.h).multiplyScalar(Math.max(1, v.h / 420)); qu.nf.value.set(cam.near, cam.far); qu.grain.value = Math.max(4, v.h / 95); r.setViewport(0, 0, v.w, v.h); r.render(flat, eye); },
    // everything is uploaded and compiled before the first picture
    async warm() { on({ pad: true, space: true, cabin: true, ship: true, nx: true, storm: true }); space.back.visible = true; cabin.board.visible = cabin.mess.visible = true; await r.compileAsync(scene, cam); for (const t of [earth, there]) if (t) r.initTexture(t); },
    dispose() { scene.traverse((o) => { const m = o as T3.Mesh; m.geometry?.dispose(); for (const x of ([] as (T3.Material | undefined)[]).concat(m.material as never)) { if (!x) continue; for (const q of Object.values(x)) if ((q as T3.Texture | null)?.isTexture) (q as T3.Texture).dispose(); x.dispose(); } }); quad.geometry.dispose(); quad.material.dispose(); rt?.dispose(); gl.forEach((x) => x.dispose()); for (const x of [blur, spill]) { x.m.geometry.dispose(); x.m.material.dispose(); } deskTop?.dispose(); env.dispose(); earth?.dispose(); there?.dispose(); r.dispose(); r.forceContextLoss(); },
  };
  return stage;
}
