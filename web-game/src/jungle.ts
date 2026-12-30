/**
 * The forest's own trees: a scanned-bark trunk and a crown of leaf-cluster cards (photo-scanned
 * plants rendered in Blender, see blender/scripts/build_foliage.py). Every card is shaded as part
 * of a round crown, dark inside and glowing where the sun shines through, so a few dozen cards read
 * as thousands of leaves. Each variant is one instanced draw for wood and one for leaves.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CLOCK, patch, SUN } from './realism';
import { mossy } from './temple';

type Variant = { parts: { geo: THREE.BufferGeometry; mat: THREE.Material }[]; size: THREE.Vector3 };
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Atlas tiles: big rainforest leaves, bright broadleaf, heart-shaped leaves, hanging vines. */
type Tile = 'a' | 'b' | 'c' | 'd';
const TILE: Record<Tile, { u: number; v: number; gain: [number, number, number] }> = {
  a: { u: 0, v: 0.5, gain: [2.1, 3.5, 1.5] },
  b: { u: 0.5, v: 0.5, gain: [0.95, 1.55, 0.7] },
  c: { u: 0, v: 0, gain: [0.95, 1.7, 0.95] },
  d: { u: 0.5, v: 0, gain: [0.95, 1.6, 0.7] },
};

let leafMat: THREE.MeshLambertMaterial | null = null;
export function leafMaterial(puffs: THREE.Texture) {
  if (leafMat) return leafMat;
  puffs.wrapS = puffs.wrapT = THREE.ClampToEdgeWrapping;
  puffs.anisotropy = 4;
  const m = new THREE.MeshLambertMaterial({ map: puffs, alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true });
  patch(m, 'leaves', (sh) => {
    sh.uniforms.uClock = CLOCK.time;
    sh.vertexShader = 'uniform float uClock;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec2 at = vec2(0.0);
        #ifdef USE_INSTANCING
          at = instanceMatrix[3].xy + instanceMatrix[0].xz * 5.0;
        #endif
        float k = min(position.y * 0.02, 0.25);
        transformed.x += sin(uClock * 0.9 + at.x + position.y * 0.3) * k + sin(uClock * 2.7 + position.x * 2.1 + position.z * 1.7) * 0.035;
        transformed.y += sin(uClock * 2.1 + position.x * 1.3 + position.z * 2.3) * 0.03; }`);
    sh.fragmentShader = sh.fragmentShader
      // Distant leaves shrink away as the texture blurs: hold their coverage.
      .replace('#include <map_fragment>', `#include <map_fragment>
        { vec2 tx = vMapUv * 1024.0; vec2 dx = dFdx(tx), dy = dFdy(tx);
          float lod = 0.5 * log2(max(max(dot(dx, dx), dot(dy, dy)), 1.0));
          diffuseColor.a *= 1.0 + lod * 0.28; }`)
      // The crown's own round normals, whichever way a card faces.
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <opaque_fragment>', `{
          vec3 wd = normalize((vec4(vFogP, 0.0) * viewMatrix).xyz);
          vec3 wn = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
          float into = pow(max(dot(wd, vec3(${SUN.toArray().map((x) => x.toFixed(4)).join(',')})), 0.0), 3.0);
          float lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
          // Sky light from above, green bounce from below, and sun shining through the leaf.
          vec3 sky = mix(vec3(0.16, 0.30, 0.13), vec3(0.72, 0.92, 0.72), wn.y * 0.5 + 0.5);
          outgoingLight = outgoingLight * 0.85 + diffuseColor.rgb * sky * 0.62
            + diffuseColor.rgb * vec3(1.5, 1.55, 0.35) * (0.1 + into * 1.5) * smoothstep(0.02, 0.22, lum) * (0.55 + 0.45 * wn.y);
        }
        #include <opaque_fragment>`);
  });
  return (leafMat = m);
}

let barkMat: THREE.MeshStandardMaterial | null = null;
function bark(t: { map: THREE.Texture; normal: THREE.Texture }) {
  if (barkMat) return barkMat;
  barkMat = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normal, roughness: 0.95, color: new THREE.Color(1.15, 1.02, 0.85) });
  mossy(barkMat);
  return barkMat;
}

/** Collects leaf cards. */
class Crown {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  uv: number[] = [];
  idx: number[] = [];
  /** A card centred on p, `s` metres wide, lit as part of a ball around c; `lit` darkens the inside. */
  card(tile: Tile, p: THREE.Vector3, s: number, c: THREE.Vector3, lit: number, yaw = rand(0, TAU), pitch = rand(-0.45, 0.45), hang = false) {
    const T = TILE[tile], b = this.pos.length / 3, flip = Math.random() < 0.5 ? 1 : 0;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, hang ? 0 : rand(-0.35, 0.35), 'YXZ'));
    const tone = rand(0.82, 1.18), warm = rand(0.9, 1.15), v = new THREE.Vector3(), n = new THREE.Vector3();
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      v.set((x - 0.5) * s, (y - (hang ? 1 : 0.5)) * s, 0).applyQuaternion(q).add(p);
      n.copy(v).sub(c).normalize().multiplyScalar(0.8).add(V(0, 0.35, 0)).normalize();
      this.pos.push(v.x, v.y, v.z);
      this.nor.push(n.x, n.y, n.z);
      // Shade gathers low in the crown and toward its middle.
      const k = lit * tone * (hang ? 0.6 + 0.4 * y : 0.7 + 0.3 * y);
      this.col.push(T.gain[0] * k * warm, T.gain[1] * k, T.gain[2] * k);
      this.uv.push(T.u + (flip ? 1 - x : x) * 0.5, T.v + y * 0.5);
    }
    this.idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }
  /** A ball of leaves. */
  clump(tiles: Tile[], c: THREE.Vector3, r: number, n: number, crown: THREE.Vector3, crownR: number) {
    for (let i = 0; i < n; i++) {
      const z = 1 - (2 * (i + 0.5)) / n, a = i * 2.4 + rand(0, 0.8), q = Math.sqrt(1 - z * z);
      const p = V(q * Math.cos(a) * r, z * r * 0.7, q * Math.sin(a) * r).multiplyScalar(rand(0.35, 0.8)).add(c);
      const out = Math.min(1, p.distanceTo(crown) / crownR);
      this.card(tiles[(Math.random() * tiles.length) | 0], p, r * rand(1.7, 2.3), crown, 0.42 + 0.5 * out + 0.22 * Math.max(-0.6, (p.y - crown.y) / crownR));
    }
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    return g;
  }
}

/** A tapering limb along a curve; `flare` spreads buttress roots at its foot. */
function limb(pts: THREE.Vector3[], r0: number, r1: number, seg: number, sides: number, flare = 0) {
  const curve = new THREE.CatmullRomCurve3(pts), L = curve.getLength(), fr = curve.computeFrenetFrames(seg);
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], ph = rand(0, 6), fins = 4 + ((Math.random() * 3) | 0);
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, p = curve.getPointAt(t), y = t * L;
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * TAU;
      const root = flare * Math.exp(-y * 0.95) * (0.35 + Math.pow(0.5 + 0.5 * Math.cos(a * fins + ph), 2) * 1.5);
      const r = (r0 + (r1 - r0) * Math.pow(t, 0.8)) * (1 + root) * (1 + 0.05 * Math.sin(a * 3 + y));
      const n = fr.normals[i], b = fr.binormals[i];
      pos.push(p.x + (n.x * Math.cos(a) + b.x * Math.sin(a)) * r, Math.max(-0.2, p.y + (n.y * Math.cos(a) + b.y * Math.sin(a)) * r), p.z + (n.z * Math.cos(a) + b.z * Math.sin(a)) * r);
      uv.push((j / sides) * Math.max(1, Math.round(r0 * 3)), y / 2.2);
      if (i && j) {
        const q = i * (sides + 1) + j, k = q - sides - 1;
        idx.push(k - 1, q - 1, k, k, q - 1, q);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function jungle(puffs: THREE.Texture, barkTex: { map: THREE.Texture; normal: THREE.Texture }): Record<string, Variant[]> {
  const leaves = leafMaterial(puffs), wood = bark(barkTex);
  const done = (w: THREE.BufferGeometry[], c: Crown, h: number): Variant => ({
    parts: [...(w.length ? [{ geo: mergeGeometries(w)!, mat: wood as THREE.Material }] : []), { geo: c.geo(), mat: leaves }],
    size: V(1.6, h, 1.6), // the footprint is the trunk; crowns may reach over the trail
  });

  /** A tall rainforest tree: buttressed trunk, three or four boughs, a layered crown, trailing vines. */
  const tree = (tiles: Tile[], H: number, spread: number): Variant => {
    const c = new Crown(), top = V(rand(-1, 1), H * 0.62, rand(-1, 1));
    const w = [limb([V(0, -0.3, 0), V(top.x * 0.2, H * 0.2, top.z * 0.6), V(top.x * 0.9, H * 0.42, top.z * 0.7), top], 0.46, 0.24, 9, 9, 1.5)];
    const mid = V(top.x, H * 0.76, top.z), R = spread * 1.15, n = 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rand(-0.3, 0.3), low = i % 2;
      const p = V(top.x + Math.cos(a) * spread * (low ? 0.85 : 0.6), H * (low ? 0.66 : 0.82) + rand(-0.4, 0.4), top.z + Math.sin(a) * spread * (low ? 0.85 : 0.6));
      if (low || i === 0) w.push(limb([V(top.x * 0.9, H * rand(0.46, 0.58), top.z * 0.9), top.clone().lerp(p, 0.5).add(V(0, -0.4, 0)), p], 0.17, 0.05, 4, 5));
      c.clump(tiles, p, spread * 0.44, 6, mid, R);
      if (low) for (let k = 0; k < 2; k++) c.card('d', p.clone().add(V(rand(-1, 1), -spread * 0.12, rand(-1, 1))), rand(2.6, 4.2), mid, 0.62, rand(0, TAU), 0, true);
    }
    c.clump(tiles, V(top.x, H * 0.93, top.z), spread * 0.46, 7, mid, R);
    return done(w, c, H);
  };

  /** Leans in from the left (+x is over the trail): together these close the canopy overhead. */
  const leaning = (tiles: Tile[]): Variant => {
    const c = new Crown(), H = 11, reach = rand(4.6, 6.2);
    const tip = V(reach, H * 0.93, rand(-1, 1)), mid = V(reach * 0.55, H, 0);
    const w = [limb([V(0, -0.3, 0), V(-0.5, 3.2, 0.2), V(0.5, 7, 0), V(reach * 0.5, 9.6, 0), tip], 0.4, 0.1, 12, 8, 1.3)];
    for (const [x, y, z, r] of [[-1.6, 9.2, -1.4, 2.2], [-1.2, 9.6, 1.8, 2.2], [0.9, 10.6, 0, 2.5], [2.8, 10.9, -1.5, 2.2], [3.2, 11, 1.6, 2.2], [reach, 10.8, 0, 2]]) c.clump(tiles, V(x, y, z), r, 7, mid, 5.5);
    for (let i = 0; i < 5; i++) c.card('d', V(rand(-1.5, 2.2), rand(8.4, 9.6), rand(-2, 2)), rand(2.6, 4.4), mid, 0.7, rand(-0.5, 0.5), 0, true);
    return done(w, c, H);
  };

  /** The undergrowth wall: a chest-high tangle of mixed leaves that hides where the trunks meet the ground. */
  const thicket = (tiles: Tile[]): Variant => {
    const c = new Crown(), mid = V(0, 0.9, 0);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + rand(-0.2, 0.2), hi = i % 3 === 0;
      c.card(tiles[i % tiles.length], V(Math.cos(a) * rand(0.4, 1.3), hi ? rand(1.7, 2.3) : rand(0.6, 1.2), Math.sin(a) * rand(0.4, 1.3)), rand(1.9, 2.7), mid, hi ? 1.05 : 0.74);
    }
    return done([], c, 3);
  };

  return {
    jtree: [tree(['a', 'a', 'c'], 15, 4.6), tree(['a', 'b'], 14, 4.2), tree(['b', 'c', 'a'], 13, 4.4)],
    leaning: [leaning(['a', 'a', 'b']), leaning(['a', 'c'])],
    thicket: [thicket(['b', 'c', 'a']), thicket(['c', 'c', 'b']), thicket(['a', 'b', 'a'])],
  };
}
