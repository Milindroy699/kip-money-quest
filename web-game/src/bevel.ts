import * as THREE from 'three';

/**
 * A box with its edges taken off (44 triangles). Faces keep flat normals and the narrow edge strips
 * blend between them, so every edge catches a line of light instead of ending like cut paper.
 * Texture coordinates are in metres / `tile`, so stone and brick keep their real size.
 */
export function bevelBox(w: number, h: number, d: number, r: number, tile = 1, ou = 0, ov = 0): THREE.BufferGeometry {
  const half = [w / 2, h / 2, d / 2], pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  const at = new Map<string, number>();
  // [normal axis, u axis, u direction for the + face, v axis, v direction for the + face], as in BoxGeometry.
  for (const [n, ua, va] of [[0, 2, 1], [1, 0, 2], [2, 0, 1]]) for (const s of [-1, 1]) {
    const us = n === 0 ? -s : n === 1 ? 1 : s, vs = n === 1 ? -s : 1;
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const p = [0, 0, 0], q = [0, 0, 0], sg = [0, 0, 0];
      p[n] = s * half[n]; p[ua] = a * (half[ua] - r); p[va] = b * (half[va] - r);
      q[n] = s;
      sg[n] = s; sg[ua] = a; sg[va] = b;
      at.set(`${n}|${sg}`, pos.length / 3);
      pos.push(...p); nor.push(...q);
      uv.push(ou + (us * p[ua] + half[ua]) / tile, ov + (vs * p[va] + half[va]) / tile);
    }
  }
  const tri = (a: number, b: number, c: number) => {
    const P = (i: number) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    const pa = P(a), n = P(b).sub(pa).cross(P(c).sub(pa));
    if (n.dot(pa.add(P(b)).add(P(c))) < 0) idx.push(a, c, b); else idx.push(a, b, c);
  };
  const quad = (a: number, b: number, c: number, e: number) => { tri(a, b, c); tri(a, c, e); };
  const v = (n: number, x: number, y: number, z: number) => at.get(`${n}|${[x, y, z]}`)!;
  const S = [-1, 1];
  for (const s of S) {
    quad(v(0, s, -1, -1), v(0, s, 1, -1), v(0, s, 1, 1), v(0, s, -1, 1));
    quad(v(1, -1, s, -1), v(1, 1, s, -1), v(1, 1, s, 1), v(1, -1, s, 1));
    quad(v(2, -1, -1, s), v(2, 1, -1, s), v(2, 1, 1, s), v(2, -1, 1, s));
    for (const t of S) {
      quad(v(0, s, t, -1), v(0, s, t, 1), v(1, s, t, 1), v(1, s, t, -1));
      quad(v(0, s, -1, t), v(0, s, 1, t), v(2, s, 1, t), v(2, s, -1, t));
      quad(v(1, -1, s, t), v(1, 1, s, t), v(2, 1, s, t), v(2, -1, s, t));
      for (const k of S) tri(v(0, s, t, k), v(1, s, t, k), v(2, s, t, k));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
