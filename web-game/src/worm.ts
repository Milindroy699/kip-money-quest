/**
 * The Creeper: the desert's giant burrower. An original animal, built from real diggers: a mole's
 * shovel snout, an antlion's side pincers, a pangolin's overlapping plates and a crest of blades.
 * A bulge races under the sand, the animal breaks out, arches over the trail and dives back in,
 * shedding sand the whole way. Purely scenery.
 */
import * as THREE from 'three';
import { duneH } from './dunes';
import { CLOCK } from './realism';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE, patch } from './realism';

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;
const C = (h: number) => new THREE.Color(h);
const SLATE = C(0x4d6470), RUST = C(0xa8562a), BELLY = C(0xb49a88), BONE = C(0xe9d9b8), HORN = C(0x3b2a26), FLESH = C(0x7d2f45), DARK = C(0x12070a);

// ---- Hide ---------------------------------------------------------------------------------------
/** Armour drawn in the shader: staggered plates with rusty rims, fine cracks, sand on the back.
 * aH = (plate rows along the body, turns around it; 0 = spine). x < -50 means smooth (teeth, flesh). */
const hide = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, side: THREE.DoubleSide });
patch(hide, 'burrower', (sh) => {
  sh.vertexShader = 'attribute vec2 aH; varying vec2 vH;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vH = aH;');
  sh.fragmentShader = `varying vec2 vH;\n${NOISE}
    float hideH(vec2 h, out float rim, out float crack){
      float n = 12.0, row = floor(h.x);
      vec2 c = vec2(fract(h.y * n + mod(row, 2.0) * 0.5), fract(h.x));
      float side = abs(c.x - 0.5) * 2.0;
      float lip = c.y + side * side * 0.22;            // rounded back edge of each plate
      rim = smoothstep(0.72, 0.9, lip) * (1.0 - smoothstep(0.98, 1.06, lip));
      float gap = max(smoothstep(0.98, 1.08, lip), smoothstep(0.88, 1.0, side));
      vec2 q = vec2(h.x * 3.0, h.y * 30.0);
      crack = smoothstep(0.1, 0.0, abs(rNoise(q) - 0.5)) * 0.7 + rNoise(q * 3.0) * 0.3;
      return c.y * 0.5 + rim * 0.25 - gap * 0.8 - crack * 0.18; }
    ` + sh.fragmentShader
    .replace('#include <color_fragment>', `#include <color_fragment>
      float hRim = 0.0, hCrack = 0.0, hHt = 0.0, armour = 0.0;
      if (vH.x > -50.0) {
        hHt = hideH(vH, hRim, hCrack);
        float up = cos(vH.y * 6.28318) * 0.5 + 0.5;
        armour = smoothstep(0.16, 0.4, up);
        diffuseColor.rgb *= 0.72 + 0.5 * rNoise(vec2(vH.x * 0.8, vH.y * 9.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.13, 0.035), hRim * armour * 0.75);
        diffuseColor.rgb *= 1.0 - 0.6 * smoothstep(0.05, -0.6, hHt) * armour;
        float dust = smoothstep(0.5, 0.95, up * 0.62 + rFbm(vec2(vH.x * 1.3, vH.y * 14.0)) * 0.6);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.47, 0.25), dust * 0.62);
      }`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (vH.x > -50.0) {
        vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
        vec3 r1 = cross(py, normal), r2 = cross(normal, px);
        float det = dot(px, r1);
        float k = mix(0.25, 0.9, armour);
        vec3 grad = sign(det) * (clamp(dFdx(hHt), -0.4, 0.4) * r1 + clamp(dFdy(hHt), -0.4, 0.4) * r2) * k;
        normal = normalize(abs(det) * normal - grad);
      }`);
});

// ---- Head ---------------------------------------------------------------------------------------
type Paint = (z: number, up: number) => THREE.Color;
/** Skin a row of [z, half width, height above, depth below] sections. */
function loft(rows: number[][], paint: Paint, brow = 0, armoured = true): THREE.BufferGeometry {
  const M = 28, pos: number[] = [], col: number[] = [], ah: number[] = [], idx: number[] = [];
  rows.forEach(([z, w, top, bot], i) => {
    for (let j = 0; j <= M; j++) {
      const a = (j / M) * TAU, s = Math.sin(a), c = Math.cos(a);
      const b = 1 + brow * Math.exp(-((Math.abs(Math.atan2(s, c)) - 0.85) ** 2) / 0.05) * Math.exp(-((z - 0.75) ** 2) / 0.35);
      pos.push(Math.sign(s) * Math.abs(s) ** 0.8 * w * b, (c > 0 ? c * top : c * bot) * b, z);
      paint(z, c).toArray(col, col.length);
      const smooth = !armoured || c < -0.2;
      ah.push(smooth ? -100 : z * 2.2, j / M);
      if (i < rows.length - 1 && j < M) {
        const p = i * (M + 1) + j, q = p + M + 1;
        idx.push(p, p + 1, q, p + 1, q + 1, q);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aH', new THREE.Float32BufferAttribute(ah, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** Give a plain shape the head's attributes: colour from base to tip, no plates. */
function dress(g: THREE.BufferGeometry, paint: (p: THREE.Vector3) => THREE.Color): THREE.BufferGeometry {
  const n = g.attributes.position.count, col = new Float32Array(n * 3), ah = new Float32Array(n * 2).fill(-100), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) paint(v.fromBufferAttribute(g.attributes.position, i)).toArray(col, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aH', new THREE.BufferAttribute(ah, 2));
  g.deleteAttribute('uv');
  return g;
}
function fang(len: number, r: number, x: number, y: number, z: number, down: boolean): THREE.BufferGeometry {
  const g = dress(new THREE.ConeGeometry(r, len, 7, 2).translate(0, len / 2, 0), (p) => C(0).copy(RUST).lerp(BONE, Math.min(1, 0.35 + p.y / len)));
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(down ? Math.PI - 0.25 : -0.2, 0, -Math.sign(x) * (down ? -0.22 : 0.2))), new THREE.Vector3(1, 1, 1)));
  return g;
}

type Head = { group: THREE.Group; set: (open: number) => void };
let sculpted: Head | null = null;
/** A head, facing +z, sized so the neck's radius is 1. `open` runs 0..1. Sculpted once; copies share its
 * shapes, so a second one (in the canyon) costs nothing mid-run. */
export function burrowerHead(): Head {
  sculpted ??= sculptHead();
  const group = sculpted.group.clone(true);
  const [, jaw, left, right] = group.children;
  return {
    group,
    set: (open) => {
      jaw.rotation.x = open * 0.72;
      left.rotation.y = -open * 0.55;
      right.rotation.y = open * 0.55;
    },
  };
}
/** Children, in order: skull, jaw, left pincer, right pincer, eyes. */
function sculptHead(): Head {
  const group = new THREE.Group();
  const t = new THREE.Color();
  const mouth = (z: number, up: number) => (z > 0.15 && up < -0.2 ? FLESH : t.copy(BELLY).lerp(SLATE, THREE.MathUtils.smoothstep(up, -0.3, 0.35)));
  const skullRows = [[-0.7, 1.05, 0.93, 0.93], [-0.2, 1.18, 1.06, 0.85], [0.3, 1.28, 1.08, 0.5], [0.8, 1.26, 0.96, 0.24], [1.3, 1.12, 0.76, 0.14], [1.8, 0.92, 0.55, 0.1], [2.3, 0.7, 0.36, 0.07], [2.7, 0.46, 0.2, 0.05], [2.95, 0.2, 0.08, 0.03], [3.0, 0.01, 0.01, 0.01]];
  const parts = [loft(skullRows, mouth, 0.16)];
  const width = (rows: number[][], z: number) => {
    for (let i = 1; i < rows.length; i++) if (z <= rows[i][0]) {
      const k = (z - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0]);
      return rows[i - 1].map((v, n) => v + (rows[i][n] - v) * k);
    }
    return rows[rows.length - 1];
  };
  for (const s of [-1, 1])
    for (let i = 0; i < 7; i++) {
      const z = 0.75 + i * 0.3, [, w, , b] = width(skullRows, z);
      parts.push(fang(i === 4 ? 0.52 : 0.3 - i * 0.012, i === 4 ? 0.1 : 0.075, s * w * 0.86, -b * 0.4, z, true));
    }
  // A dark gullet, so the open mouth is a depth and not a gap.
  parts.push(dress(new THREE.SphereGeometry(1, 16, 10).scale(0.98, 0.62, 0.5).translate(0, -0.42, 0), () => DARK));
  group.add(new THREE.Mesh(mergeGeometries(parts.map((g) => g.index ? g.toNonIndexed() : g)), hide));

  const jawRows = [[-0.6, 0.95, 0.1, 0.5], [0, 1.1, 0.12, 0.56], [0.7, 1.05, 0.1, 0.48], [1.4, 0.86, 0.08, 0.36], [2.0, 0.6, 0.06, 0.24], [2.4, 0.3, 0.04, 0.1], [2.5, 0.01, 0.01, 0.01]];
  const jparts = [loft(jawRows, (_z, up) => (up > 0.05 ? FLESH : t.copy(SLATE).lerp(BELLY, 0.6)), 0, false)];
  for (const s of [-1, 1])
    for (let i = 0; i < 5; i++) {
      const z = 0.8 + i * 0.32, [, w] = width(jawRows, z);
      jparts.push(fang(0.3 - i * 0.02, 0.075, s * w * 0.84, 0.02, z, false));
    }
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.42, -0.1);
  jaw.add(new THREE.Mesh(mergeGeometries(jparts.map((g) => g.index ? g.toNonIndexed() : g)), hide));
  group.add(jaw);

  // Pincers: thick curved horn, dark at the root and bone at the tip, that swing out and snap.
  for (const s of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([[0, 0, 0], [0.62, 0, 0.5], [0.86, -0.02, 1.35], [0.55, -0.04, 2.3], [-0.12, -0.05, 2.95]].map(([x, y, z]) => new THREE.Vector3(x * s, y, z)));
    const g = new THREE.TubeGeometry(curve, 20, 0.3, 9), p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3(), c = new THREE.Vector3();
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const k = Math.floor(i / 10) / 20;
      curve.getPointAt(k, c);
      v.fromBufferAttribute(p, i).sub(c).multiplyScalar(0.06 + 0.94 * (1 - k) ** 0.7).add(c);
      p.setXYZ(i, v.x, v.y, v.z);
      t.copy(HORN).lerp(RUST, Math.min(1, k * 1.6)).lerp(BONE, Math.max(0, k - 0.55) * 2).toArray(col, i * 3);
    }
    g.computeVertexNormals();
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aH', new THREE.BufferAttribute(new Float32Array(p.count * 2).fill(-100), 2));
    const pivot = new THREE.Group();
    pivot.position.set(s * 1.08, -0.2, 0.25);
    pivot.add(new THREE.Mesh(g, hide));
    group.add(pivot);
  }
  const eyes = mergeGeometries([-1, 1].flatMap((s) => [[1.2, 0.52, 0.72, 0.13], [1.13, 0.43, 1.08, 0.1], [1.0, 0.35, 1.4, 0.075]].map(([x, y, z, r]) => new THREE.SphereGeometry(r, 10, 8).translate(x * s, y, z))));
  const eye = new THREE.Mesh(eyes, new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.5, 0.25) }));
  eye.userData.noShadow = true;
  group.add(eye);
  return { group, set: () => {} };
}

// ---- Sand ---------------------------------------------------------------------------------------
/** Every grain, plume and pouring curtain in one draw call: soft lit puffs, moved on the CPU. */
class Sand {
  static N = 340;
  points: THREE.Points;
  private p = new Float32Array(Sand.N * 3);
  private c = new Float32Array(Sand.N * 4);
  private z = new Float32Array(Sand.N * 2);
  private q = Array.from({ length: Sand.N }, () => ({ x: 0, y: 0, z: 0, g: 0, drag: 0, life: 1, max: 0, size: 0, grow: 0, a: 0 }));
  private next = 0;
  live = 0;
  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.c, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aZ', new THREE.BufferAttribute(this.z, 2).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.PointsMaterial({ size: 1, vertexColors: true, transparent: true, depthWrite: false });
    patch(m, 'wormsand', (sh) => {
      sh.vertexShader = 'attribute vec2 aZ; varying float vSeed;\n' + sh.vertexShader.replace('gl_PointSize = size;', 'gl_PointSize = size * aZ.x; vSeed = aZ.y;');
      sh.fragmentShader = 'varying float vSeed;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 d = gl_PointCoord * 2.0 - 1.0; float r = length(d);
          float n = rFbm(gl_PointCoord * 3.2 + vSeed * 17.0);
          float a = smoothstep(1.0, 0.25, r + (n - 0.5) * 0.9);
          diffuseColor.a *= a;
          diffuseColor.rgb *= mix(0.62, 1.2, smoothstep(0.7, -0.8, d.y + d.x * 0.3 + (n - 0.5) * 0.9));
          if (diffuseColor.a < 0.01) discard; }`);
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.userData.noShadow = true;
    this.points.renderOrder = 3;
  }
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, grow: number, max: number, alpha: number, g: number, drag: number) {
    const i = this.next, o = this.q[i];
    this.next = (i + 1) % Sand.N;
    this.p.set([x, y, z], i * 3);
    Object.assign(o, { x: vx, y: vy, z: vz, g, drag, life: 0, max, size, grow, a: alpha });
    const t = rand(0.86, 1.08);
    this.c.set([0.8 * t, 0.53 * t, 0.29 * t, 0], i * 4);
    this.z.set([size, Math.random()], i * 2);
  }
  update(dt: number, move: number) {
    this.live = 0;
    for (let i = 0; i < Sand.N; i++) {
      const o = this.q[i];
      if (o.life >= o.max) { this.c[i * 4 + 3] = 0; this.z[i * 2] = 0; continue; }
      this.live++;
      o.life += dt;
      const k = Math.min(1, o.life / o.max), f = Math.exp(-o.drag * dt);
      o.x *= f; o.y = o.y * f - o.g * dt; o.z *= f;
      this.p[i * 3] += o.x * dt;
      this.p[i * 3 + 1] = Math.max(0.2, this.p[i * 3 + 1] + o.y * dt);
      this.p[i * 3 + 2] += o.z * dt + move;
      this.z[i * 2] = o.size + o.grow * Math.sqrt(k);
      this.c[i * 4 + 3] = o.a * Math.min(1, k * 10) * (1 - k) ** 1.2;
    }
    for (const n of ['position', 'color', 'aZ']) this.points.geometry.attributes[n].needsUpdate = true;
  }
}

// ---- The animal ---------------------------------------------------------------------------------
const ground = (p: THREE.Vector3) => duneH(p.x, p.z - CLOCK.travel.value);

export class Burrower {
  group = new THREE.Group();
  /** Portrait phones see a narrow slice of the side: keep the arch inside it. */
  narrow = false;
  /** Called when it breaks the surface (for a rumble and a camera nudge). */
  onBreach?: (distance: number) => void;
  private static ROWS = 30;
  private static RS = 5;
  private static SIDES = 24;
  private static GAP = 0.027;
  private static FINS = 24;
  private body: THREE.Mesh;
  private bodyPos: THREE.BufferAttribute;
  private bodyNor: THREE.BufferAttribute;
  private spine: THREE.Vector3[] = [];
  private nrms: THREE.Vector3[] = [];
  private head = burrowerHead();
  private fins: THREE.InstancedMesh;
  private bulge: THREE.Mesh;
  private skirts: THREE.Mesh[] = [];
  private sand = new Sand();
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private side = new THREE.Vector3(1, 0, 0);
  private tan = new THREE.Vector3();
  private v = new THREE.Vector3();
  private m = new THREE.Matrix4();
  private h = 30;
  private dur = 4;
  private wait = 6;
  private u = -1;
  private due = 0;
  private burst = [false, false];
  private quick = false;

  /** Radius along the body: a heavy neck and shoulders, then a long taper to the tail. */
  private static radius(t: number) {
    return 5.6 * (0.95 + 0.13 * Math.sin(Math.min(1, t * 4) * Math.PI)) * (1 - 0.72 * t ** 1.8);
  }

  constructor() {
    const { ROWS, RS, SIDES: S, FINS } = Burrower, R = ROWS * RS + 1;
    const pos = new Float32Array(R * (S + 1) * 3), col = new Float32Array(pos.length), ah = new Float32Array(R * (S + 1) * 2), idx: number[] = [], c = new THREE.Color();
    for (let i = 0; i < R; i++) {
      this.spine.push(new THREE.Vector3());
      this.nrms.push(new THREE.Vector3(0, 1, 0));
      for (let j = 0; j <= S; j++) {
        const o = i * (S + 1) + j, up = Math.cos((j / S) * TAU);
        c.copy(BELLY).lerp(SLATE, THREE.MathUtils.smoothstep(up, -0.65, 0.05)).toArray(col, o * 3);
        ah.set([i / RS, j / S], o * 2);
        if (i < R - 1 && j < S) idx.push(o, o + S + 1, o + 1, o + 1, o + S + 1, o + S + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    this.bodyPos = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
    geo.setAttribute('position', this.bodyPos);
    this.bodyNor = new THREE.BufferAttribute(new Float32Array(pos.length), 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
    geo.setAttribute('normal', this.bodyNor);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aH', new THREE.BufferAttribute(ah, 2));
    geo.setIndex(idx);
    this.body = new THREE.Mesh(geo, hide);
    this.body.frustumCulled = false;
    // The crest: swept-back blades, tallest over the shoulders.
    const blade = new THREE.Shape().moveTo(-0.5, -0.2).quadraticCurveTo(0.1, 0.75, 1.15, 1.25).quadraticCurveTo(0.62, 0.5, 0.6, -0.2).lineTo(-0.5, -0.2);
    const bg = dress(new THREE.ExtrudeGeometry(blade, { depth: 0.06, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.08, bevelSegments: 1, curveSegments: 5 }).translate(0, 0, -0.03), (p) => c.copy(HORN).lerp(RUST, THREE.MathUtils.clamp(p.y, 0, 1)).lerp(BONE, THREE.MathUtils.clamp(p.y - 0.8, 0, 1)));
    this.fins = new THREE.InstancedMesh(bg, hide, FINS);
    this.fins.frustumCulled = false;
    this.head.group.scale.setScalar(5.5);
    // Sand it moves: the racing bulge, and the torn-up rim it leaves where it breaks through.
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xd9a468, roughness: 1 });
    const rough = (g: THREE.BufferGeometry, k: number) => {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i);
        p.setY(i, p.getY(i) * (1 + k * (Math.sin(Math.atan2(z, x) * 7) * 0.5 + Math.sin(Math.atan2(z, x) * 13 + 1) * 0.35)));
      }
      g.computeVertexNormals();
      return g;
    };
    const lathe = (pts: number[][]) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 56);
    this.bulge = new THREE.Mesh(rough(lathe([[1.5, -0.06], [1.15, 0.04], [0.85, 0.22], [0.55, 0.62], [0.3, 0.9], [0.001, 1]]), 0.12), sandMat);
    for (let i = 0; i < 2; i++) this.skirts.push(new THREE.Mesh(rough(lathe([[1.95, -0.1], [1.7, 0.08], [1.48, 0.36], [1.27, 0.72], [1.12, 0.86], [0.98, 0.6], [0.85, -0.2]]), 0.22), sandMat));
    this.group.add(this.body, this.fins, this.head.group, this.bulge, ...this.skirts, this.sand.points);
    this.show(false);
    this.group.visible = false;
  }

  /** Test aid (?worm=1): breach in a moment, and again soon after. */
  testSoon() {
    this.wait = 0.5;
    this.quick = true;
  }

  private show(on: boolean) {
    this.body.visible = this.fins.visible = this.head.group.visible = on;
    this.bulge.visible = false;
    if (!on) for (const s of this.skirts) s.visible = false;
  }

  private at(u: number, out: THREE.Vector3) {
    out.lerpVectors(this.a, this.b, u);
    out.y += this.h * Math.sin(Math.PI * u);
    return out;
  }

  private start() {
    const s = Math.random() < 0.5 ? -1 : 1, z = -rand(138, 150), half = this.narrow ? rand(22, 24) : rand(28, 34);
    this.a.set(-s * half, -12, z);
    this.b.set(s * half, -12, z - rand(8, 18));
    // It comes up through the dunes, wherever their surface is.
    this.a.y += ground(this.a) * 0.8;
    this.b.y += ground(this.b) * 0.8;
    this.h = this.narrow ? rand(38, 41) : rand(35, 38);
    this.side.subVectors(this.b, this.a).setY(0).normalize().cross(THREE.Object3D.DEFAULT_UP).normalize();
    this.dur = rand(3.7, 4.1);
    this.burst = [false, false];
    this.due = 0;
    this.u = -0.999;
  }

  /** Where the arc crosses the sand on the way out (0) and back in (1). */
  private hole(i: number, out: THREE.Vector3) {
    const u = Math.asin(12 / this.h) / Math.PI;
    out.lerpVectors(this.a, this.b, i ? 1 - u : u);
    return out.setY(ground(out));
  }

  /** Sand blown out of the ground: a slow billow, flung clods and a low rolling skirt. */
  private blast(p: THREE.Vector3, power: number) {
    const S = this.sand;
    for (let i = 0; i < 26 * power; i++) {
      const a = rand(0, TAU), r = rand(3, 8);
      S.add(p.x + Math.cos(a) * r, p.y + rand(0, 3), p.z + Math.sin(a) * r, Math.cos(a) * rand(2, 9), rand(8, 26) * power, Math.sin(a) * rand(2, 7), rand(5, 9), rand(10, 18), rand(2.4, 4.4), 0.62, 5, 0.9);
    }
    for (let i = 0; i < 34 * power; i++) {
      const a = rand(0, TAU);
      S.add(p.x + Math.cos(a) * 6, p.y + 1, p.z + Math.sin(a) * 6, Math.cos(a) * rand(6, 17), rand(14, 34) * power, Math.sin(a) * rand(4, 12), rand(0.8, 2), 0.8, rand(1.6, 2.8), 0.95, 20, 0.1);
    }
    for (let i = 0; i < 16 * power; i++) {
      const a = (i / 16) * TAU;
      S.add(p.x + Math.cos(a) * 9, p.y + 1.5, p.z + Math.sin(a) * 9, Math.cos(a) * rand(12, 20), 1, Math.sin(a) * rand(8, 14), 7, 15, rand(3, 5), 0.42, 0, 1.1);
    }
  }

  private build() {
    const { RS, SIDES: S, FINS } = Burrower, R = this.spine.length, p = this.bodyPos.array as Float32Array, q = this.bodyNor.array as Float32Array;
    for (let i = 0; i < R; i++) {
      const c = this.spine[i], n = this.nrms[i];
      this.tan.subVectors(this.spine[Math.max(0, i - 1)], this.spine[Math.min(R - 1, i + 1)]).normalize();
      n.crossVectors(this.side, this.tan).normalize();
      if (n.y < 0) n.negate();
      // Overlapping plates: each row swells toward its back edge, then drops under it.
      const r = Burrower.radius(i / (R - 1)), saw = (i % RS) / (RS - 1);
      for (let j = 0; j <= S; j++) {
        const a = (j / S) * TAU, up = Math.cos(a), sn = Math.sin(a);
        const k = r * (1 + (saw - 0.5) * 0.13 * THREE.MathUtils.smoothstep(up, -0.7, 0.2));
        const cy = up * k * 0.95, sx = sn * k * 1.12, o = (i * (S + 1) + j) * 3;
        p[o] = c.x + n.x * cy + this.side.x * sx;
        p[o + 1] = c.y + n.y * cy + this.side.y * sx;
        p[o + 2] = c.z + n.z * cy + this.side.z * sx;
        // Straight out from the spine: far cheaper than averaging faces, and the plates are shaded in.
        q[o] = n.x * up + this.side.x * sn;
        q[o + 1] = n.y * up + this.side.y * sn;
        q[o + 2] = n.z * up + this.side.z * sn;
      }
    }
    this.bodyPos.needsUpdate = this.bodyNor.needsUpdate = true;
    for (let f = 0; f < FINS; f++) {
      const i = Math.min(R - 2, 2 + f * RS), t = i / (R - 1), n = this.nrms[i], c = this.spine[i];
      this.tan.subVectors(this.spine[i + 1], c).normalize(); // toward the tail: blades sweep back
      const r = Burrower.radius(t), k = r * (0.3 + 0.42 * Math.sin(Math.min(1, t * 2.4 + 0.12) * Math.PI * 0.62)) * (1 - t * 0.45);
      this.m.makeBasis(this.tan, n, this.v.crossVectors(this.tan, n)).scale(this.v.setScalar(k));
      this.m.setPosition(c.x + n.x * r * 0.93, c.y + n.y * r * 0.93, c.z + n.z * r * 0.93);
      this.fins.setMatrixAt(f, this.m);
    }
    this.fins.instanceMatrix.needsUpdate = true;
  }

  /** `move` keeps the whole show fixed to the landscape as the run scrolls past. */
  update(dt: number, move: number) {
    if (this.sand.live || this.u > -1) this.sand.update(dt, move);
    this.a.z += move;
    this.b.z += move;
    if (this.u <= -1) {
      this.wait -= dt;
      if (this.wait <= 0) this.start();
      this.group.visible = this.sand.live > 0;
      return;
    }
    this.group.visible = true;
    const S = this.sand, v = this.v;
    if (this.u < 0) {
      // First the warning: a bulge ploughs in from the far dunes, throwing up a wake.
      this.u = Math.min(0, this.u + dt / 1.7);
      const k = this.u + 1;
      this.show(false);
      this.bulge.visible = true;
      this.hole(0, v);
      const from = Math.sign(this.a.x) * 34 * (1 - k);
      this.bulge.position.set(v.x + from, 0, v.z - 26 * (1 - k));
      this.bulge.position.y = ground(this.bulge.position);
      this.bulge.scale.set(8 + k * 3, 2.2 + k * 3.2, 8 + k * 2);
      for (this.due += dt * 26; this.due > 1; this.due--) {
        const q = this.bulge.position;
        S.add(q.x + rand(-6, 6), q.y + rand(1, 4), q.z + rand(-3, 6), rand(-4, 4), rand(4, 10), rand(-2, 4), rand(2, 4), 7, rand(1, 2), 0.5, 7, 0.6);
      }
      return;
    }
    // It hangs at the top of the arch and accelerates into the dive: that's what sells the weight.
    this.u += (dt / this.dur) * (1.2 - 0.5 * Math.sin(Math.PI * Math.min(1, this.u)));
    const { ROWS, GAP, RS } = Burrower, u = this.u;
    if (u > 1 + ROWS * GAP) {
      this.u = -1;
      this.wait = this.quick ? 1 : rand(9, 15);
      this.show(false);
      return;
    }
    this.show(true);
    this.spine.forEach((c, i) => {
      const k = i / RS;
      this.at(u - (k + 0.4) * GAP, c).addScaledVector(this.side, Math.sin(k * 0.42 - u * 9) * Math.min(1, k / 6) * 1.6);
    });
    this.build();
    const H = this.head.group;
    this.at(u, H.position);
    H.lookAt(this.at(u + 0.012, v));
    H.visible = H.position.y > -14;
    // Jaws gape on the way up, then snap shut before it hits the sand.
    const open = THREE.MathUtils.smoothstep(u, 0.1, 0.3) * (1 - THREE.MathUtils.smoothstep(u, 0.66, 0.8));
    this.head.set(open * (0.9 + 0.1 * Math.sin(u * 40)));

    for (let i = 0; i < 2; i++) {
      const s = this.skirts[i], on = THREE.MathUtils.smoothstep(u, i ? 0.8 : 0.06, i ? 0.95 : 0.2), end = THREE.MathUtils.smoothstep(u, i ? 1.6 : 0.95, i ? 1.8 : 1.5);
      this.hole(i, s.position);
      s.visible = on > 0.01;
      s.scale.set(6.4, 5 * on * (1 - end * 0.75), 6.4);
    }
    if (!this.burst[0] && u > 0.07) {
      this.burst[0] = true;
      this.blast(this.hole(0, v), 1.1);
      this.onBreach?.(Math.hypot(v.x, v.z));
    }
    if (!this.burst[1] && u > 0.86) {
      this.burst[1] = true;
      this.blast(this.hole(1, v), 0.8);
    }
    // While it's up: curtains of sand slide off its flanks, and both holes keep smoking.
    for (this.due += dt * 46; this.due > 1; this.due--) {
      const i = Math.floor(rand(0, 0.8) * this.spine.length), c = this.spine[i];
      if (Math.random() < 0.72 && c.y > 4) {
        const r = Burrower.radius(i / this.spine.length), s = Math.random() < 0.5 ? -1 : 1;
        S.add(c.x + this.side.x * r * s + rand(-2, 2), c.y - rand(0, r * 0.6), c.z + this.side.z * r * s, rand(-1, 1), -rand(1, 4), rand(-1, 1), rand(1.6, 3.2), 5, rand(1.2, 2.1), 0.6, 15, 0.25);
      } else if (u < 0.95 || u > 0.86) {
        this.hole(u > 0.86 && Math.random() < 0.6 ? 1 : 0, v);
        const a = rand(0, TAU);
        S.add(v.x + Math.cos(a) * 7, v.y + 2, v.z + Math.sin(a) * 7, Math.cos(a) * 5, rand(3, 9), Math.sin(a) * 4, 4, 10, rand(1.8, 3), 0.42, 3, 0.7);
      }
    }
  }
}
