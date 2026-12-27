/** Scientist outfit: a long white lab coat, open over a black turtleneck with a glowing atom, teal piping and cuffs,
 * pens in the pocket, and round goggles pushed up on the forehead (accessories). */
import type * as T3 from 'three';
import { SHIRT, badgeAt, cloth, collarBand, glow, metal, onLayer, sleeves, surfaceStrip, openLayer, torsoLayer, trousers, type Piece } from './kit';

const HEM = -0.03; const open = (y: number) => 0.1 + 0.3 * Math.max(0, y - HEM) ** 1.25;   // the coat hangs open
export function build(THREE: typeof T3): Piece[] {
  const coat = cloth(THREE, 0xdfe5ee, { roughness: 0.7 }), lining = cloth(THREE, 0x8d9ab0, { roughness: 0.9 }), black = cloth(THREE, 0x141a26, { roughness: 0.8 }), teal = glow(THREE, 0x0fae9f, 0.22), cyan = glow(THREE, 0x39e6ff, 1.3), pants = cloth(THREE, 0x1f2a3d, { roughness: 0.75 });
  const torso = new THREE.Group(); torso.name = 'Outfit_Scientist';
  torso.add(torsoLayer(THREE, black, { scale: SHIRT, name: 'Outfit_Shirt' }), collarBand(THREE, black, { tube: 0.055, y: 0.965 }), openLayer(THREE, coat, open, { hem: HEM }));
  for (const s of [1, -1]) { const pts: [number, number][] = []; for (let k = 0; k <= 14; k++) { const y = HEM + (0.9 - HEM) * (k / 14); pts.push([s * (open(y) + 0.008), y]); } torso.add(surfaceStrip(THREE, teal, pts, 0.024, 0.012, `Outfit_Piping_${s > 0 ? 'L' : 'R'}`)); }
  // lapels
  for (const s of [1, -1]) { const pts: [number, number][] = []; for (let k = 0; k <= 12; k++) { const y = 0.42 + 0.46 * (k / 12); pts.push([s * (open(y) + 0.03 + 0.055 * Math.sin(Math.min(1, k / 9) * Math.PI * 0.62)), y]); } torso.add(surfaceStrip(THREE, coat, pts, 0.1, 0.028, `Outfit_Lapel_${s > 0 ? 'L' : 'R'}`)); }
  // the skirt of the coat, open at the front, with a darker lining
  const inside = lining as T3.MeshStandardMaterial; inside.side = THREE.BackSide; const skirt = new THREE.Group(); skirt.name = 'Outfit_Skirt';
  for (const m of [coat, inside]) { const s = m === inside ? 0.985 : 1; const k = new THREE.Mesh(new THREE.CylinderGeometry(0.57 * s, 0.68 * s, 0.62, 48, 1, true, 0.24, Math.PI * 2 - 0.48), m); k.scale.z = 0.8; skirt.add(k); }
  skirt.position.y = -0.33; torso.add(skirt);
  // the atom on the chest
  const atom = new THREE.Group(); atom.name = 'Outfit_Emblem';
  for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.0065, 8, 40), cyan); r.scale.y = 0.36; r.rotation.z = (i * Math.PI) / 3; atom.add(r); }
  atom.add(new THREE.Mesh(new THREE.SphereGeometry(0.02, 14, 10), cyan)); atom.position.set(0, 0.6, onLayer(0, 0.6, SHIRT) + 0.02);
  torso.add(atom);
  // pocket with two pens (his left side)
  const pocket = new THREE.Group(); pocket.name = 'Outfit_Pocket';
  const flap = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.13, 0.012), coat); pocket.add(flap); const edge = new THREE.Mesh(new THREE.BoxGeometry(0.152, 0.012, 0.016), teal); edge.position.y = 0.062; pocket.add(edge);
  for (const [x, c] of [[-0.03, 0xe8443a], [0.02, 0x2f7bff]] as const) { const pen = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.07, 4, 10), cloth(THREE, c, { roughness: 0.35 })); pen.position.set(x, 0.09, 0.004); pocket.add(pen); }
  // goggles, pushed up
  const gog = new THREE.Group(); gog.name = 'Outfit_Goggles'; const frame = metal(THREE, 0xd9a441), strap = cloth(THREE, 0x2a3140, { roughness: 0.6 });
  const lens = new THREE.MeshPhysicalMaterial({ color: 0x19cfe0, roughness: 0.06, metalness: 0.1, clearcoat: 1, emissive: 0x0a7f93, emissiveIntensity: 0.45 });
  const band = new THREE.Mesh(new THREE.TorusGeometry(1, 0.045, 10, 72), strap); band.rotation.x = Math.PI / 2; band.scale.set(0.93, 0.7, 1.7); band.position.y = 1.34; gog.add(band);
  for (const s of [1, -1]) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.25, 0.16, 40), frame); cup.rotation.x = Math.PI / 2; const rim = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.032, 12, 44), frame); rim.position.z = 0.08;
    const glass = new THREE.Mesh(new THREE.SphereGeometry(0.205, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), lens); glass.scale.y = 0.3; glass.rotation.x = Math.PI / 2; glass.position.z = 0.06;
    const eye = new THREE.Group(); eye.add(cup, rim, glass); eye.position.set(s * 0.29, 1.4, 0.68); eye.rotation.set(-0.42, s * 0.14, 0); gog.add(eye);
  }
  const bridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.1, 4, 12), frame); bridge.rotation.z = Math.PI / 2; bridge.position.set(0, 1.41, 0.74); gog.add(bridge);
  return [{ attach: 'Torso', object: torso }, { attach: 'Torso', object: badgeAt(pocket, 0.4, 0.62), accessory: true }, { attach: 'Head', object: gog, accessory: true }, ...sleeves(THREE, coat, teal), ...trousers(THREE, pants)];
}
