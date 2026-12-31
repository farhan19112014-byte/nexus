/** NEXUS as an actor in a film: his own model in the clothes of the mode, posed by keys, and thin as paper when the story asks for it. */
import type * as T3 from 'three';
import { applyChannels, RIG_NODES, type Rest, type Rig } from '../../character3d/rig3d';
import { skin3d } from '../../character3d/skins3d';
import { COVERED_PARTS, type Piece } from '../../character3d/outfits/kit';
import { SKELETON } from '../../character3d/body/skeleton';
import { restPose, type ChannelValues } from '../../../shared/channels';
import type { Palette } from '../../theme/palette';
import type { between } from '../../scientist/cutscene/actor';
import { bake } from '../../scientist/cutscene/bake';

type Solved = ReturnType<typeof between>;
export interface Performer { /** where he stands; its scale makes him flat */ group: T3.Group; pose: (p: Solved, face: ChannelValues) => void }
export function makePerformer(THREE: typeof T3, model: T3.Group, skin: 'dark' | 'light', pal: Palette | null, env: T3.Texture, plain: boolean, /** null: as he is */ clothes: ((three: typeof T3) => Piece[]) | null): Performer {
  const group = new THREE.Group(), hips = new THREE.Group(); hips.rotation.order = 'YXZ'; group.add(hips); hips.add(model); model.position.y = -SKELETON.hipHeight; const get = (n: string) => model.getObjectByName(n) as T3.Object3D;
  const rig = {} as Rig, rest: Rest = {}; for (const n of RIG_NODES) { const o = get(n); rig[n] = o as unknown as Rig[typeof n]; rest[n] = { x: o.position.x, y: o.position.y, z: o.position.z }; }
  if (plain) { const swap = new Map<T3.Material, T3.Material>(); model.traverse((o) => { const m = o as T3.Mesh, mat = m.material as T3.MeshPhysicalMaterial | undefined; if (!mat?.isMeshPhysicalMaterial) return; let q = swap.get(mat); if (!q) { q = new THREE.MeshStandardMaterial(); THREE.MeshStandardMaterial.prototype.copy.call(q, mat); q.name = mat.name; swap.set(mat, q); } m.material = q; }); }
  const own = (mesh: string, name: string) => { const o = get(mesh) as T3.Mesh | undefined; if (!o) return; const m = (o.material as T3.MeshStandardMaterial).clone(); m.name = name; o.material = m; }; own('Antenna_Ball', 'NX_Antenna'); own('Forehead_LED', 'NX_Forehead');
  const mats: Record<string, T3.MeshStandardMaterial> = {}; const k = skin3d(skin, pal); model.traverse((o) => { const m = (o as T3.Mesh).material as T3.MeshStandardMaterial | undefined; if (m?.name) mats[m.name] = m; });
  for (const [n, c] of Object.entries(k.materials)) { const m = mats[n]; if (!m) continue; m.color.set(c.color); if (c.emissive) m.emissive.set(c.emissive); }
  for (const n of ['NX_Eye', 'NX_Pupil', 'NX_Mouth', 'NX_Brow', 'NX_Trim', 'NX_Core', 'NX_LED_Blue', 'NX_Spark', 'NX_Forehead', 'NX_Cheek']) { const m = mats[n]; if (!m) continue; m.roughness = 1; m.toneMapped = false; m.emissiveIntensity *= k.glow[n] ?? 1; }
  if (mats.NX_Forehead) { mats.NX_Forehead.color.set(k.indicator); mats.NX_Forehead.emissive.set(k.indicator); } if (mats.NX_Screen) { mats.NX_Screen.envMap = env; mats.NX_Screen.envMapIntensity = 0.08; }
  const lids = (['L', 'R'] as const).map((s) => { const lid = get(`EyeLid_${s}`) as T3.Mesh, m = mats.NX_Screen.clone(); const planes = [new THREE.Plane(), new THREE.Plane(), new THREE.Plane()]; m.clippingPlanes = planes; lid.material = m; return { eye: get(`Eye_${s}`), lid, planes }; });
  if (clothes) { for (const n of COVERED_PARTS) { const o = get(n); if (o) o.visible = false; } for (const p of clothes(THREE)) get(p.attach)?.add(p.object); }
  model.traverse((o) => { if ((o as T3.Mesh).isMesh) { o.castShadow = !/Eye|Mouth|Brow|Pupil|Cheek|Lens|LED|Trim/.test(o.name); o.frustumCulled = false; } });
  { const face = get('Face'); const inside = (o: T3.Object3D) => { for (let p: T3.Object3D | null = o; p; p = p.parent) if (p === face) return true; return false; }; bake(THREE, model, RIG_NODES.map(get).filter((o) => !inside(o)), [face]); }
  const rad = Math.PI / 180, up = new THREE.Vector3(), side = new THREE.Vector3(), pt = new THREE.Vector3(); const limbs = [['Arm_L', 'Forearm_L', 'Hand_L'], ['Arm_R', 'Forearm_R', 'Hand_R']].map((n) => n.map(get));
  return { group, pose(p, face) {
    const v = { ...restPose(), ...face }; applyChannels(rig, rest, v); if (mats.NX_Cheek) mats.NX_Cheek.opacity = (v.cheeks ?? 0) * 0.75;
    hips.position.set(...p.hip); hips.rotation.set(p.rot[0] * rad, p.rot[1] * rad, p.rot[2] * rad); get('Head').rotation.set(p.head[0] * rad, p.head[1] * rad, p.head[2] * rad);
    limbs.forEach((n, i) => n.forEach((b, j) => b.quaternion.set(...p.arms[i][j]))); (['L', 'R'] as const).forEach((s, i) => { const [th, kn, an] = p.legs[i]; get(`Leg_${s}`).rotation.set(th[0] * rad, th[1] * rad, th[2] * rad); get(`Shin_${s}`).rotation.set(kn * rad, 0, 0); get(`Foot_${s}`).rotation.set(an * rad, 0, 0); });
    group.updateMatrixWorld(true);
    for (const { eye, lid, planes } of lids) { if (!lid.visible) continue; up.set(0, 1, 0).transformDirection(eye.matrixWorld); side.set(1, 0, 0).transformDirection(eye.matrixWorld); const at = (x: number, y: number) => pt.set(x, y, 0).applyMatrix4(eye.matrixWorld); planes[0].setFromNormalAndCoplanarPoint(up, at(0, -0.23)); planes[1].setFromNormalAndCoplanarPoint(side, at(-0.18, 0)); planes[2].setFromNormalAndCoplanarPoint(side.clone().negate(), at(0.18, 0)); }
  } };
}
