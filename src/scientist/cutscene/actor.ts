/** NEXUS as an actor: his own model in the scientist's clothes, posed by keys (hands by where they reach) with a face for each moment. */
import type * as T3 from 'three';
import { applyChannels, RIG_NODES, type Rig, type Rest } from '../../character3d/rig3d';
import { skin3d } from '../../character3d/skins3d';
import { COVERED_PARTS, headAt } from '../../character3d/outfits/kit';
import { build as clothes } from '../../character3d/outfits/scientist';
import { SKELETON } from '../../character3d/body/skeleton';
import { twoBoneIK } from '../../character3d/body/ik';
import { qeulerDeg, slerp, smooth, type Q, type V3 } from '../../character3d/body/math';
import { restPose, type ChannelValues } from '../../../shared/channels';
import type { Palette } from '../../theme/palette';
import { makeSkirt, type Around } from './cloth';
import { bake } from './bake';

type Three = typeof T3;
/** a hand: where the palm is (from the hips, x = his left, z = forward), where the elbow points and how the wrist turns — or plain angles */
export interface Hand { at?: V3; pole?: V3; wrist?: V3; sh?: V3; el?: V3 }
export interface Leg { th: V3; kn?: number; an?: number }
export interface Pose { hip?: V3; rot?: V3; head?: V3; aL?: Hand; aR?: Hand; lL?: Leg; lR?: Leg }
export type Key = [t: number, pose: Pose];
interface Solved { hip: V3; rot: V3; head: V3; arms: [Q, Q, Q][]; legs: [V3, number, number][] }

const REST_ARM = (s: 1 | -1): Hand => ({ sh: [0, 0, s * 12], el: [-8, 0, 0] });
const mixV = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
function solve(p: Pose): Solved {
  const arm = (h: Hand, s: 1 | -1): [Q, Q, Q] => {
    if (h.at) { const ik = twoBoneIK(SKELETON.shoulder(s > 0 ? 'L' : 'R'), h.at, SKELETON.upperArm, SKELETON.forearm + SKELETON.palm.offset, h.pole ?? [s * 0.6, -1, -0.35], 'x', [0, 0, 0, 1], -1); return [ik.upper, ik.lower, qeulerDeg(h.wrist ?? [0, 0, 0])]; }
    return [qeulerDeg(h.sh ?? [0, 0, 0]), qeulerDeg(h.el ?? [0, 0, 0]), qeulerDeg(h.wrist ?? [0, 0, 0])];
  };
  const leg = (l: Leg | undefined, s: 1 | -1): [V3, number, number] => [l?.th ?? [0, 0, s * 2], l?.kn ?? 0, l?.an ?? 0];
  return { hip: p.hip ?? [0, SKELETON.hipHeight, 0], rot: p.rot ?? [0, 0, 0], head: p.head ?? [0, 0, 0], arms: [arm(p.aL ?? REST_ARM(1), 1), arm(p.aR ?? REST_ARM(-1), -1)], legs: [leg(p.lL, 1), leg(p.lR, -1)] };
}
/** the pose at `t` between keys, easing in and out of each */
export function between(keys: Key[], t: number): Solved {
  let i = 0; while (i < keys.length - 1 && keys[i + 1][0] <= t) i++; const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)]; const A = solve(a[1]); if (a === b || t <= a[0]) return A;
  const k = smooth((t - a[0]) / (b[0] - a[0])), B = solve(b[1]); const q = (x: [Q, Q, Q], y: [Q, Q, Q]): [Q, Q, Q] => [slerp(x[0], y[0], k), slerp(x[1], y[1], k), slerp(x[2], y[2], k)]; const m = (x: number, y: number) => x + (y - x) * k;
  return { hip: mixV(A.hip, B.hip, k), rot: mixV(A.rot, B.rot, k), head: mixV(A.head, B.head, k), arms: [q(A.arms[0], B.arms[0]), q(A.arms[1], B.arms[1])], legs: [0, 1].map((n) => [mixV(A.legs[n][0], B.legs[n][0], k), m(A.legs[n][1], B.legs[n][1]), m(A.legs[n][2], B.legs[n][2])]) as Solved['legs'] };
}
/** a step cycle: `f` = steps taken so far; laid over a pose */
export function stride(p: Pose, f: number, k = 1): Pose {
  const a = Math.sin(f * Math.PI), leg = (s: number): Leg => ({ th: [-26 * s * k, 0, 0], kn: (8 + 38 * Math.max(0, Math.cos(f * Math.PI) * s)) * k, an: -4 * s * k });
  return { ...p, hip: [p.hip?.[0] ?? 0, (p.hip?.[1] ?? SKELETON.hipHeight) - 0.03 * k + 0.05 * k * Math.abs(Math.cos(f * Math.PI)), p.hip?.[2] ?? 0], rot: [(p.rot?.[0] ?? 0) + 3 * k, p.rot?.[1] ?? 0, (p.rot?.[2] ?? 0) + 2.5 * k * a], lL: leg(a), lR: leg(-a), aL: p.aL ?? { sh: [28 * a * k, 0, 12], el: [-24, 0, 0] }, aR: p.aR ?? { sh: [-28 * a * k, 0, -12], el: [-24, 0, 0] } };
}

export interface Face extends ChannelValues { /** eyes of the dizzy */ dizzy?: number }
export const FACES = {
  calm: { 'mouth.curve': 0.5 }, glad: { 'mouth.curve': 1, 'eyes.happy': 0.9, cheeks: 1 }, keen: { 'mouth.curve': 0.8, 'browL.tilt': -0.6, 'browR.tilt': -0.6, 'eyeL.open': 0.86, 'eyeR.open': 0.86 },
  worried: { 'mouth.curve': -0.7, 'browL.tilt': 0.9, 'browR.tilt': 0.9, 'browL.y': 0.5, 'browR.y': 0.5, 'eyes.size': 1.08 }, shocked: { 'mouth.round': 1, 'mouth.open': 0.9, 'eyes.size': 1.24, 'browL.y': 1.4, 'browR.y': 1.4, 'browL.tilt': 0.5, 'browR.tilt': 0.5 },
  out: { 'eyeL.open': 0.06, 'eyeR.open': 0.06, 'mouth.curve': -0.35, 'mouth.width': 0.7 }, dazed: { 'eyeL.open': 0.55, 'eyeR.open': 0.4, 'mouth.curve': -0.4, 'mouth.skew': 0.7, 'browL.tilt': 0.7, 'browR.tilt': -0.2 }, strain: { 'mouth.curve': -0.9, 'browL.tilt': -1, 'browR.tilt': -1, 'eyeL.open': 0.62, 'eyeR.open': 0.62 },
} satisfies Record<string, Face>;
export type FaceName = keyof typeof FACES;

export interface Actor { group: T3.Group; bone: (n: string) => T3.Object3D; pose: (p: Solved, face: Face) => void; /** 0 = on the forehead, 1 = over his eyes */ goggles: (k: number) => void; /** the coat moves on for dt seconds, or is laid out anew (null) */ coat: (dt: number | null, around: Around, settle?: number) => void; /** 0–1: how dirty; what has been wiped: x, y, z, radius on the torso; and how dirty the sleeves still are */ dirt: (k: number, wiped: [number, number, number, number][], sleeves: [number, number], /** one last spot: 0–1 */ spot?: number) => void }

export function makeActor(THREE: Three, model: T3.Group, skin: 'dark' | 'light', pal: Palette | null, env: T3.Texture, plain: boolean): Actor {
  const group = new THREE.Group(), hips = new THREE.Group(); hips.rotation.order = 'YXZ'; group.add(hips); hips.add(model); model.position.y = -SKELETON.hipHeight; const get = (n: string) => model.getObjectByName(n) as T3.Object3D;
  const rig = {} as Rig, rest: Rest = {}; for (const n of RIG_NODES) { const o = get(n); rig[n] = o as unknown as Rig[typeof n]; rest[n] = { x: o.position.x, y: o.position.y, z: o.position.z }; }
  if (plain) { const swap = new Map<T3.Material, T3.Material>(); model.traverse((o) => { const m = o as T3.Mesh, mat = m.material as T3.MeshPhysicalMaterial | undefined; if (!mat?.isMeshPhysicalMaterial) return; let n = swap.get(mat); if (!n) { n = new THREE.MeshStandardMaterial(); THREE.MeshStandardMaterial.prototype.copy.call(n, mat); n.name = mat.name; swap.set(mat, n); } m.material = n; }); }
  // the colours of the theme, as on the robot page
  const mats: Record<string, T3.MeshStandardMaterial> = {}, base: Record<string, number> = {}; const k = skin3d(skin, pal);
  const own = (mesh: string, name: string) => { const o = get(mesh) as T3.Mesh | undefined; if (!o) return; const m = (o.material as T3.MeshStandardMaterial).clone(); m.name = name; o.material = m; }; own('Antenna_Ball', 'NX_Antenna'); own('Forehead_LED', 'NX_Forehead');
  model.traverse((o) => { const m = (o as T3.Mesh).material as T3.MeshStandardMaterial | undefined; if (m?.name) { mats[m.name] = m; base[m.name] = m.emissiveIntensity; } });
  for (const [n, c] of Object.entries(k.materials)) { const m = mats[n]; if (!m) continue; m.color.set(c.color); if (c.emissive) m.emissive.set(c.emissive); }
  for (const n of ['NX_Eye', 'NX_Pupil', 'NX_Mouth', 'NX_Brow', 'NX_Trim', 'NX_Core', 'NX_LED_Blue', 'NX_Spark', 'NX_Forehead', 'NX_Cheek']) { const m = mats[n]; if (!m) continue; m.roughness = 1; m.toneMapped = false; m.emissiveIntensity = base[n] * (k.glow[n] ?? 1); }
  if (mats.NX_Forehead) { mats.NX_Forehead.color.set(k.indicator); mats.NX_Forehead.emissive.set(k.indicator); }
  if (mats.NX_Screen) { mats.NX_Screen.envMap = env; mats.NX_Screen.envMapIntensity = 0.08; }
  const lids = (['L', 'R'] as const).map((s) => { const lid = get(`EyeLid_${s}`) as T3.Mesh, m = mats.NX_Screen.clone(); const planes = [new THREE.Plane(), new THREE.Plane(), new THREE.Plane()]; m.clippingPlanes = planes; lid.material = m; return { eye: get(`Eye_${s}`), lid, planes }; });
  // his clothes; soot and dust are painted into the cloth by its shader, except where he has wiped
  for (const n of COVERED_PARTS) get(n).visible = false;
  const WIPES = 14, uDirt = { value: 0 }, uWipe = { value: Array.from({ length: WIPES }, () => new THREE.Vector4(0, 0, 0, 0.0001)) }, uSleeve = [{ value: 1 }, { value: 1 }], uSpot = { value: 0 };
  const soiled = new Map<string, T3.Material>(); const soil = (root: T3.Object3D, zone: 0 | 1 | 2) => root.traverse((o) => {
    const mesh = o as T3.Mesh; if (!mesh.isMesh || Array.isArray(mesh.material)) return; const m0 = mesh.material as T3.MeshStandardMaterial; if (!m0.isMeshStandardMaterial || m0.metalness > 0.5 || m0.emissiveIntensity * m0.emissive.getHex() > 0) return; const pos = mesh.geometry.getAttribute('position'); mesh.geometry.setAttribute('aRest', new THREE.BufferAttribute((pos.array as Float32Array).slice(), 3));
    const id = `${m0.uuid}${zone}`; let m = soiled.get(id); if (!m) { m = m0.clone(); soiled.set(id, m); m.customProgramCacheKey = () => `soil${zone ? 1 : 0}`; m.onBeforeCompile = (sh) => {
      sh.uniforms.uDirt = uDirt; sh.uniforms.uSpot = uSpot; sh.uniforms.uWipe = uWipe; sh.uniforms.uSleeve = zone ? uSleeve[zone - 1] : { value: 1 }; sh.uniforms.uSeed = { value: zone * 3.7 };
      sh.vertexShader = `attribute vec3 aRest; varying vec3 vRest;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRest = aRest;');
      sh.fragmentShader = `varying vec3 vRest; uniform float uDirt, uSleeve, uSeed, uSpot; uniform vec4 uWipe[${WIPES}];
        float hash3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float grime(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }
        ${sh.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
        if (uDirt > .003) { vec3 q = vRest + uSeed; float n = grime(q * 3.6) * .6 + grime(q * 8.3) * .28 + grime(q * 21.) * .12; float soot = smoothstep(.5, .68, n), dust = smoothstep(.3, .62, grime(q * 2.1 + 9.) * .7 + grime(q * 14.) * .3); float left = uDirt * uSleeve;
          ${zone ? '' : `for (int i = 0; i < ${WIPES}; i++) left *= 1. - smoothstep(uWipe[i].w, uWipe[i].w * .62, distance(vRest * vec3(1., .8, 1.), uWipe[i].xyz * vec3(1., .8, 1.)));`}
          float l = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.32, .235, .16) * (.35 + .65 * l), dust * .55 * left); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.045, .038, .036), soot * .86 * left); }
        ${zone ? '' : `if (uSpot > .003) { float d = distance(vRest, vec3(-.27, .25, .47)) + (grime(vRest * 22.) - .5) * .07; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.05, .042, .04), smoothstep(.115, .07, d) * .88 * uSpot); }`}`);
    }; } mesh.material = m;
  });
  let gog: T3.Object3D | null = null;
  for (const p of clothes(THREE)) { get(p.attach).add(p.object); if (p.attach === 'Torso') soil(p.object, 0); else if (/^(Arm|Forearm|Hand)_/.test(p.attach)) soil(p.object, p.attach.endsWith('L') ? 1 : 2); if (p.attach === 'Head') gog = p.object; }
  // pulled down, the goggles are drawn wide enough for his eyes, which shine through the glass
  const down = new THREE.Group(); get('Head').add(down); { const brass = new THREE.MeshStandardMaterial({ color: 0xc9963c, roughness: 0.28, metalness: 0.9 }), rubber = new THREE.MeshStandardMaterial({ color: 0x1a202b, roughness: 0.6 }), glass = new THREE.MeshStandardMaterial({ color: 0x3ad6e8, roughness: 0.04, transparent: true, opacity: 0.2, depthWrite: false });
    for (const s of [1, -1]) { const e = new THREE.Group(); e.position.set(s * 0.38, 0.82, 0.8); e.rotation.y = s * 0.06; const ring = (r: number, t: number, z: number, m: T3.Material) => { const o = new THREE.Mesh(new THREE.TorusGeometry(r, t, 14, 52), m); o.position.z = z; e.add(o); }; ring(0.31, 0.045, 0, rubber); ring(0.305, 0.038, 0.06, brass); const g = new THREE.Mesh(new THREE.SphereGeometry(0.3, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), glass); g.rotation.x = Math.PI / 2; g.scale.y = 0.22; g.position.z = 0.05; e.add(g); for (let i = 0; i < 8; i++) { const o = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), rubber), q = (i / 8) * 6.283 + 0.39; o.position.set(Math.cos(q) * 0.305, Math.sin(q) * 0.305, 0.098); e.add(o); } down.add(e); }
    const nose = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.1, 4, 12), brass); nose.rotation.z = Math.PI / 2; nose.position.set(0, 0.84, 0.86); down.add(nose);
    const n = 70, pos: number[] = [], idx: number[] = []; for (let i = 0; i <= n; i++) { const a = 0.72 + ((Math.PI * 2 - 1.44) * i) / n; for (const h of [-0.07, 0.07]) { const y = 0.82 + h, R = headAt(a, y) + 0.035; pos.push(Math.sin(a) * R, y, Math.cos(a) * R); } if (i < n) idx.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const band = rubber.clone(); band.side = THREE.DoubleSide; down.add(new THREE.Mesh(g, band)); }
  model.traverse((o) => { if ((o as T3.Mesh).isMesh) { o.castShadow = !/Eye|Mouth|Brow|Pupil|Cheek|Lens|LED|Trim/.test(o.name); o.frustumCulled = false; } });
  { const leave = [get('Face'), get('Outfit_Scientist')], inside = (o: T3.Object3D) => { for (let p: T3.Object3D | null = o; p; p = p.parent) if (leave.includes(p)) return true; return false; }; const limbs = [...RIG_NODES.map(get), down, ...(gog ? [gog as T3.Object3D] : [])].filter((o) => !inside(o)); bake(THREE, model, limbs, leave); }   // one shape per limb and material
  const skirt = makeSkirt(THREE, get('Outfit_Scientist'), { legs: (['L', 'R'] as const).map((s) => [get(`Leg_${s}`), get(`Shin_${s}`), get(`Foot_${s}`)]) });
  const set = (n: string, q: Q) => get(n).quaternion.set(...q); const rad = Math.PI / 180; const nodes = { al: ['Arm_L', 'Forearm_L', 'Hand_L'], ar: ['Arm_R', 'Forearm_R', 'Hand_R'] };
  const up = new THREE.Vector3(), side = new THREE.Vector3(), pt = new THREE.Vector3();
  return {
    group, bone: get, coat: skirt.move,
    dirt(k, wiped, sleeves, spot = 0) { uDirt.value = k; uSpot.value = spot; uSleeve[0].value = sleeves[0]; uSleeve[1].value = sleeves[1]; uWipe.value.forEach((v, i) => { const w = wiped[i]; if (w) v.set(...w); else v.set(0, 0, 0, 0.0001); }); },
    goggles: (g) => { if (gog) { gog.visible = g < 0.5; gog.position.y = -0.5 * g; } down.visible = g >= 0.5; down.position.y = 0.6 * (1 - g); },
    pose(p, face) {
      const { dizzy, ...ch } = face; const v = { ...restPose(), ...ch }; if (dizzy) { const a = dizzy * 7; v['pupil.x'] = Math.sin(a) * 0.9; v['pupil.y'] = Math.cos(a) * 0.9; }
      applyChannels(rig, rest, v); const cheek = mats.NX_Cheek; if (cheek) cheek.opacity = (v.cheeks ?? 0) * 0.75;
      hips.position.set(...p.hip); hips.rotation.set(p.rot[0] * rad, p.rot[1] * rad, p.rot[2] * rad); get('Head').rotation.set(p.head[0] * rad, p.head[1] * rad, p.head[2] * rad);
      [nodes.al, nodes.ar].forEach((n, i) => n.forEach((b, j) => set(b, p.arms[i][j])));
      (['L', 'R'] as const).forEach((s, i) => { const [th, kn, an] = p.legs[i]; get(`Leg_${s}`).rotation.set(th[0] * rad, th[1] * rad, th[2] * rad); get(`Shin_${s}`).rotation.set(kn * rad, 0, 0); get(`Foot_${s}`).rotation.set(an * rad, 0, 0); });
      group.updateMatrixWorld(true);
      for (const { eye, lid, planes } of lids) { if (!lid.visible) continue; up.set(0, 1, 0).transformDirection(eye.matrixWorld); side.set(1, 0, 0).transformDirection(eye.matrixWorld); const at = (x: number, y: number) => pt.set(x, y, 0).applyMatrix4(eye.matrixWorld); planes[0].setFromNormalAndCoplanarPoint(up, at(0, -0.23)); planes[1].setFromNormalAndCoplanarPoint(side, at(-0.18, 0)); planes[2].setFromNormalAndCoplanarPoint(side.clone().negate(), at(0.18, 0)); }
    },
  };
}
