/** Joins everything in a set that never moves by itself into one shape per material: the same picture with a tenth of the drawing
 * commands, which is what makes a small graphics chip slow. `live` are the parts that do move; each is joined within itself; `leave` is not
 * touched at all. */
import type * as T3 from 'three';

export function bake(THREE: typeof T3, root: T3.Object3D, live: T3.Object3D[], leave: T3.Object3D[] = []) {
  const moves = new Set([...live, ...leave]); for (const o of [root, ...live]) join(THREE, o, moves);
}
function join(THREE: typeof T3, root: T3.Object3D, moves: Set<T3.Object3D>) {
  const sets = new Map<string, T3.Mesh[]>(); root.updateMatrixWorld(true); const back = root.matrixWorld.clone().invert();
  const walk = (o: T3.Object3D) => { for (const c of o.children) { if (moves.has(c)) continue; const m = c as T3.Mesh & { isInstancedMesh?: boolean }; if (m.isMesh && !m.isInstancedMesh && !Array.isArray(m.material) && !m.material.transparent && m.visible && !m.morphTargetInfluences?.length && m.geometry.getAttribute('position')) { const key = [m.material.uuid, m.castShadow, m.receiveShadow, m.frustumCulled, ...Object.keys(m.geometry.attributes).sort()].join(); const l = sets.get(key); if (l) l.push(m); else sets.set(key, [m]); } walk(c); } }; walk(root);
  for (const list of sets.values()) {
    if (list.length < 2) continue; const parts = list.map((m) => { const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); g.applyMatrix4(m.matrixWorld.clone().premultiply(back)); return g; });
    const all = new THREE.BufferGeometry(); for (const [name, { itemSize }] of Object.entries(parts[0].attributes)) { const out = new Float32Array(parts.reduce((n, g) => n + g.getAttribute(name).count, 0) * itemSize); let at = 0; for (const g of parts) { const a = g.getAttribute(name); for (let i = 0; i < a.count; i++) for (let k = 0; k < itemSize; k++) out[at++] = a.getComponent(i, k); } all.setAttribute(name, new THREE.BufferAttribute(out, itemSize)); }
    const one = new THREE.Mesh(all, list[0].material); one.castShadow = list[0].castShadow; one.receiveShadow = list[0].receiveShadow; one.frustumCulled = list[0].frustumCulled; root.add(one); parts.forEach((g) => g.dispose()); for (const m of list) { const kids = [...m.children]; if (kids.length) { m.geometry.dispose(); m.geometry = new THREE.BufferGeometry(); } else { m.removeFromParent(); m.geometry.dispose(); } }
  }
}
