import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Merges a static prop's meshes into one mesh per material, so a market stall made of 34 boxes
 * costs a handful of draw calls instead of 34. Only for things that never move their parts.
 * Sprites, skinned/instanced meshes, multi-material meshes and anything marked
 * `userData.keep` are left as they are.
 */
export function bake(root: THREE.Object3D): THREE.Object3D {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map<string, { mat: THREE.Material; meshes: THREE.Mesh[] }>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.userData.keep || Array.isArray(m.material) || (m as THREE.SkinnedMesh).isSkinnedMesh || (m as THREE.InstancedMesh).isInstancedMesh || !m.visible) return;
    if (m.geometry.morphAttributes && Object.keys(m.geometry.morphAttributes).length) return;
    const attrs = Object.keys(m.geometry.attributes).filter((k) => ['position', 'normal', 'uv', 'color'].includes(k)).sort().join(',');
    const key = `${m.material.uuid}|${attrs}`;
    const b = buckets.get(key) ?? { mat: m.material, meshes: [] };
    b.meshes.push(m);
    buckets.set(key, b);
  });
  const tmp = new THREE.Matrix4();
  for (const { mat, meshes } of buckets.values()) {
    if (meshes.length < 2) continue;
    const geos = meshes.map((m) => {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
      g.clearGroups();
      g.applyMatrix4(tmp.multiplyMatrices(inv, m.matrixWorld));
      return g;
    });
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    const out = new THREE.Mesh(merged, mat);
    out.castShadow = meshes.some((m) => m.castShadow);
    out.receiveShadow = true;
    out.renderOrder = meshes[0].renderOrder;
    for (const m of meshes) m.removeFromParent();
    root.add(out);
  }
  // Drop the empty groups left behind.
  const empties: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (o !== root && o.type === 'Group' && o.children.length === 0) empties.push(o);
  });
  for (const e of empties) e.removeFromParent();
  return root;
}
