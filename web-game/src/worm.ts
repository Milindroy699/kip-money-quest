/**
 * The sandworm: a colossal, eyeless burrower. A ringed trunk of cracked, sand-crusted hide ends in
 * one round mouth, its throat lined with hundreds of long, fine, inward-raked teeth. A bulge races
 * under the sand, the ground erupts, it rears up, turns that mouth on the trail, then crashes over
 * it and back under, pouring sand the whole way. Purely scenery.
 */
import * as THREE from 'three';
import { duneH } from './dunes';
import { CLOCK, NOISE, patch } from './realism';

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

// ---- Hide ---------------------------------------------------------------------------------------
/** Dry, cracked hide drawn in the shader: uneven rings, split into rough plates, caked with sand.
 * aH = (rings along the body, turns around it; 0 = spine). x < -50 means bare (mouth, teeth). */
const hide = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide, envMapIntensity: 0.75 });
patch(hide, 'sandworm', (sh) => {
  sh.vertexShader = 'attribute vec2 aH; varying vec2 vH;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vH = aH;');
  sh.fragmentShader = `varying vec2 vH;\n${NOISE}
    // Distance to the nearest crack between plates; the pattern wraps around the body.
    float plates(vec2 q, float wrap, out float id){
      vec2 c = floor(q), f = fract(q); float a = 9.0, b = 9.0;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        vec2 o = vec2(float(i), float(j)), k = vec2(c.x + o.x, mod(c.y + o.y, wrap));
        float h = rHash(k + 3.7);
        vec2 d = o + 0.15 + 0.7 * vec2(h, rHash(k + 41.3)) - f; float l = dot(d, d);
        if (l < a) { b = a; a = l; id = h; } else if (l < b) b = l;
      }
      return sqrt(b) - sqrt(a); }
    float wormH(vec2 h, out float groove, out float crack, out float id){
      float wob = (rNoise(vec2(h.x * 0.7, sin(h.y * 6.28318) * 2.0 + 5.0)) - 0.5) * 0.35;
      float r = fract(h.x + wob), big = abs(r * 2.0 - 1.0);
      groove = smoothstep(0.74, 1.0, big);
      float fine = abs(fract((h.x + wob) * 4.0) * 2.0 - 1.0);
      crack = (1.0 - 0.6 * smoothstep(0.1, 0.5, fwidth(h.x) * 3.0)) * (1.0 - smoothstep(0.02, 0.17, plates(vec2(h.x * 3.0, h.y * 34.0), 34.0, id)));
      float id2, near = 1.0 - smoothstep(0.25, 0.8, fwidth(h.x) * 9.0), small = near < 0.01 ? 0.0 : near - near * smoothstep(0.02, 0.2, plates(vec2(h.x * 9.0, h.y * 96.0), 96.0, id2));
      return 0.55 * sqrt(max(0.0, 1.0 - big * big)) - 0.16 * smoothstep(0.7, 1.0, fine) - crack * 0.24 - small * 0.09 + id * 0.12; }
    ` + sh.fragmentShader
    .replace('#include <color_fragment>', `#include <color_fragment>
      float hHt = 0.0, hGroove = 0.0, hCrack = 0.0, hId = 0.0;
      if (vH.x > -50.0) {
        hHt = wormH(vH, hGroove, hCrack, hId);
        float up = cos(vH.y * 6.28318) * 0.5 + 0.5;
        vec3 c = mix(vec3(0.20, 0.125, 0.075), vec3(0.40, 0.265, 0.16), hId * 0.6 + rNoise(vec2(vH.x * 1.7, vH.y * 21.0)) * 0.4);
        // Sand lies along its back and packs into the folds.
        float dust = smoothstep(0.42, 0.85, up * 0.55 + rFbm(vec2(vH.x * 1.1, vH.y * 13.0)) * 0.65);
        c = mix(c, vec3(0.66, 0.42, 0.22), dust * 0.6);
        c *= (1.0 - 0.72 * hGroove) * (1.0 - 0.6 * hCrack);
        diffuseColor.rgb *= c;
      }`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (vH.x > -50.0) {
        vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
        vec3 r1 = cross(py, normal), r2 = cross(normal, px);
        float det = dot(px, r1);
        vec3 grad = sign(det) * (clamp(dFdx(hHt), -0.35, 0.35) * r1 + clamp(dFdy(hHt), -0.35, 0.35) * r2) * 1.5;
        normal = normalize(abs(det) * normal - grad);
      }`);
});

// ---- Head ---------------------------------------------------------------------------------------
type Head = { group: THREE.Group; set: (open: number) => void };
type Row = [z: number, r: number];
// Outside of the neck, over the lip, down the throat: shut (a puckered snout) and wide open.
const SHUT: Row[] = [[-1.5, 1], [-1.0, 1.02], [-0.6, 1.05], [-0.1, 1.05], [0.5, 0.97], [0.95, 0.8], [1.28, 0.56], [1.46, 0.32], [1.47, 0.2], [1.3, 0.14], [1.0, 0.2], [0.6, 0.3], [0.15, 0.36], [-0.3, 0.3], [-0.7, 0.16], [-0.85, 0.01]];
const WIDE: Row[] = [[-1.5, 1], [-1.0, 1.03], [-0.6, 1.08], [-0.1, 1.15], [0.4, 1.23], [0.8, 1.29], [1.08, 1.3], [1.22, 1.22], [1.2, 1.1], [1.04, 1.02], [0.78, 0.95], [0.45, 0.85], [0.08, 0.7], [-0.32, 0.5], [-0.7, 0.26], [-0.85, 0.01]];
const LIP = 7;

let sculpted: THREE.Mesh | null = null;
/** A head, facing +z, sized so the neck's radius is 1. `open` runs 0..1. Sculpted once; copies share it. */
export function wormHead(): Head {
  sculpted ??= sculptHead();
  const group = new THREE.Group(), m = sculpted.clone();
  m.morphTargetInfluences = [0];
  group.add(m);
  return { group, set: (open) => void (m.morphTargetInfluences![0] = open) };
}
function sculptHead(): THREE.Mesh {
  const M = 96, idx: number[] = [], col: number[] = [], ah: number[] = [];
  const poses = [SHUT, WIDE].map(() => [] as number[]);
  const skin = new THREE.Color(1, 1, 1), lip = new THREE.Color(0.17, 0.10, 0.065), gum = new THREE.Color(0.24, 0.075, 0.05), dark = new THREE.Color(0.012, 0.004, 0.003), c = new THREE.Color();
  // Smooth the hand-placed profile into finer rows.
  const SUB = 3, N = (SHUT.length - 1) * SUB;
  const lines = [SHUT, WIDE].map((rows) => new THREE.CatmullRomCurve3(rows.map(([z, r]) => new THREE.Vector3(r, z, 0))));
  const pt = new THREE.Vector3();
  for (let i = 0; i <= N; i++) {
    const row = i / SUB, inside = row - LIP;
    for (let j = 0; j <= M; j++) {
      const a = (j / M) * TAU;
      lines.forEach((line, k) => {
        line.getPoint(i / N, pt);
        // Folds: deep puckers when shut, a ragged muscular rim when open.
        const near = Math.exp(-((row - LIP + 0.6) ** 2) / 5);
        const fold = (0.5 + 0.24 * Math.cos(a * 17 + 1.6 * Math.sin(a * 3)) + 0.16 * Math.cos(a * 29 + 2 * Math.sin(a * 4 + 1)) + 0.1 * Math.cos(a * 7)) * near;
        const r = Math.max(0.002, pt.x * (1 - fold * (k ? 0.05 : 0.2)) * (1 + near * (0.035 * Math.sin(a * 3 + 1) + 0.02 * Math.sin(a * 5))));
        poses[k].push(Math.sin(a) * r, Math.cos(a) * r, pt.y - fold * (k ? 0.07 : 0.03) + near * 0.05 * Math.sin(a * 7 + 2));
      });
      if (inside < 0.4) c.copy(skin);
      else if (inside < 1.4) c.copy(lip);
      else c.copy(gum).lerp(dark, Math.min(1, (inside - 1) / 4.5));
      c.toArray(col, col.length);
      ah.push(inside < 0.39 ? -(WIDE[0][0] + (row / LIP) * 2.7) * 2 + 0.2 : -100, j / M);
      if (i < N && j < M) { const p = i * (M + 1) + j, q = p + M + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); }
    }
  }
  // Teeth: ring behind ring of long needles, raked inward and down the throat.
  const root = new THREE.Vector3(), dir = new THREE.Vector3(), out = new THREE.Vector3(), tanv = new THREE.Vector3(), q = new THREE.Vector3();
  const bone = new THREE.Color(0.86, 0.70, 0.46), stain = new THREE.Color(0.20, 0.10, 0.05);
  const RINGS = [[8.5, 72, 0.4], [9.2, 66, 0.48], [9.9, 62, 0.52], [10.6, 54, 0.5], [11.3, 46, 0.44], [12, 38, 0.36], [12.7, 28, 0.26]];
  RINGS.forEach(([row, n, len], ring) => {
    for (let t = 0; t < n; t++) {
      const a = ((t + (ring % 2) * 0.5 + rand(-0.18, 0.18)) / n) * TAU, L = len * rand(0.72, 1.15), lean = rand(-0.12, 0.12), w = rand(0.017, 0.026);
      const base = poses[0].length / 3, shade = 1 - ring * 0.115;
      out.set(Math.sin(a), Math.cos(a), 0);
      tanv.set(Math.cos(a), -Math.sin(a), 0);
      lines.forEach((line, k) => {
        line.getPoint(row / (SHUT.length - 1), pt);
        root.copy(out).multiplyScalar(pt.x + 0.02).setZ(pt.y);
        // Open, the teeth stand across the mouth; shut, they fold flat along the throat.
        dir.copy(out).multiplyScalar(k ? -0.86 : -0.1).addScaledVector(tanv, k ? lean : 0).setZ(k ? 0.3 - ring * 0.03 : -1).normalize();
        const l = k ? L : L * 0.6;
        for (let s = 0; s <= 3; s++) {
          const f = s / 3, rad = w * (1 - f) ** 0.7;
          q.copy(root).addScaledVector(dir, l * f);
          q.z -= f * f * l * 0.45; // curved back like a hook
          for (let v = 0; v < 4; v++) {
            const b = (v / 4) * TAU;
            poses[k].push(q.x + tanv.x * Math.cos(b) * rad, q.y + tanv.y * Math.cos(b) * rad, q.z + Math.sin(b) * rad);
          }
        }
      });
      for (let s = 0; s <= 3; s++) for (let v = 0; v < 4; v++) {
        c.copy(stain).lerp(bone, Math.min(1, 0.25 + s * 0.4)).multiplyScalar(shade).toArray(col, col.length);
        ah.push(-100, 0);
        if (s < 3) { const p = base + s * 4 + v, r = base + s * 4 + ((v + 1) % 4); idx.push(p, r, p + 4, r, r + 4, p + 4); }
      }
    }
  });
  const shape = (pos: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const g = shape(poses[0]), wide = shape(poses[1]);
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aH', new THREE.Float32BufferAttribute(ah, 2));
  g.morphAttributes.position = [wide.attributes.position as THREE.BufferAttribute];
  g.morphAttributes.normal = [wide.attributes.normal as THREE.BufferAttribute];
  const m = new THREE.Mesh(g, hide);
  m.frustumCulled = false;
  return m;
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

export class Sandworm {
  group = new THREE.Group();
  /** Portrait phones see a narrow slice of the side: keep the arch inside it. */
  narrow = false;
  /** True while a rock arch or canyon would hide the show: it waits for open desert. */
  blocked?: () => boolean;
  /** Called when it breaks the surface (for a rumble and a camera nudge). */
  onBreach?: (distance: number) => void;
  private static ROWS = 38;
  private static RS = 5;
  private static SIDES = 32;
  private static GAP = 0.027;
  private body: THREE.Mesh;
  private bodyPos: THREE.BufferAttribute;
  private bodyNor: THREE.BufferAttribute;
  private spine: THREE.Vector3[] = [];
  private nrms: THREE.Vector3[] = [];
  private head = wormHead();
  private bulge: THREE.Mesh;
  private skirts: THREE.Mesh[] = [];
  private sand = new Sand();
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private side = new THREE.Vector3(1, 0, 0);
  private tan = new THREE.Vector3();
  private v = new THREE.Vector3();
  /** The way up, over and down, measured from hole one. */
  private path = new THREE.CatmullRomCurve3();
  private dur = 4;
  private wait = 6;
  private u = -1;
  private due = 0;
  private burst = [false, false];
  private quick = false;

  /** Radius along the body: one colossal trunk, barely thinning toward the tail. */
  private static radius(t: number) {
    return 7 * (1 - 0.3 * t ** 2);
  }

  constructor() {
    const { ROWS, RS, SIDES: S } = Sandworm, R = ROWS * RS + 1;
    const pos = new Float32Array(R * (S + 1) * 3), col = new Float32Array(pos.length), ah = new Float32Array(R * (S + 1) * 2), idx: number[] = [];
    col.fill(1);
    for (let i = 0; i < R; i++) {
      this.spine.push(new THREE.Vector3());
      this.nrms.push(new THREE.Vector3(0, 1, 0));
      for (let j = 0; j <= S; j++) {
        const o = i * (S + 1) + j;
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
    this.head.group.scale.setScalar(7);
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
    for (let i = 0; i < 2; i++) this.skirts.push(new THREE.Mesh(rough(lathe([[1.42, -0.1], [1.34, 0.08], [1.25, 0.34], [1.15, 0.6], [1.06, 0.68], [0.96, 0.45], [0.85, -0.2]]), 0.22), sandMat));
    this.group.add(this.body, this.head.group, this.bulge, ...this.skirts, this.sand.points);
    this.show(false);
    this.group.visible = false;
  }

  /** Test aid (?worm=1): breach in a moment, and again soon after. */
  testSoon() {
    this.wait = 0.5;
    this.quick = true;
  }

  private show(on: boolean) {
    this.body.visible = this.head.group.visible = on;
    this.bulge.visible = false;
    if (!on) for (const s of this.skirts) s.visible = false;
  }

  private at(u: number, out: THREE.Vector3) {
    const k = Math.min(1, Math.max(0, u));
    this.path.getPoint(k, out);
    out.y -= Math.abs(u - k) * 150; // before and after: straight down, under the sand
    out.z += this.a.z;
    return out;
  }

  private start() {
    const s = Math.random() < 0.5 ? -1 : 1, x = s * (this.narrow ? rand(15.5, 17) : rand(24, 30)), near = rand(14, 20), top = this.narrow ? rand(33, 36) : rand(34, 38);
    this.a.set(x, 0, -rand(160, 168));
    this.b.set(-x, 0, this.a.z + near);
    const g0 = ground(this.a), g1 = ground(this.b);
    // Straight up out of the dunes, a slow turn toward the trail, then the whole weight comes down.
    this.path.points = [[1, g0 - 16, 0], [1.04, g0 + 10, -1], [0.98, top * 0.8, 1], [0.6, top, near * 0.3], [0, top * 0.93, near * 0.66], [-0.72, top * 0.55, near * 0.92], [-1, g1 - 16, near]].map(([k, y, z]) => new THREE.Vector3(x * k, y, z));
    this.side.subVectors(this.b, this.a).setY(0).normalize().cross(THREE.Object3D.DEFAULT_UP).normalize();
    this.dur = rand(3.9, 4.3);
    this.burst = [false, false];
    this.due = 0;
    this.u = -0.999;
  }

  /** Where it broke out (0) and where it goes back in (1). */
  private hole(i: number, out: THREE.Vector3) {
    out.copy(i ? this.b : this.a);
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
    const { RS, SIDES: S } = Sandworm, R = this.spine.length, p = this.bodyPos.array as Float32Array, q = this.bodyNor.array as Float32Array;
    for (let i = 0; i < R; i++) {
      const c = this.spine[i], n = this.nrms[i];
      this.tan.subVectors(this.spine[Math.max(0, i - 1)], this.spine[Math.min(R - 1, i + 1)]).normalize();
      n.crossVectors(this.side, this.tan).normalize();
      // Ring after ring: each one swells, then pinches into a deep fold.
      const f = (i % RS) / RS, r = Sandworm.radius(i / (R - 1)) * (0.965 + 0.06 * Math.sqrt(Math.sin(Math.PI * f)));
      for (let j = 0; j <= S; j++) {
        const a = (j / S) * TAU, up = Math.cos(a), sn = Math.sin(a);
        const cy = up * r, sx = sn * r, o = (i * (S + 1) + j) * 3;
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
  }

  /** `move` keeps the whole show fixed to the landscape as the run scrolls past. */
  update(dt: number, move: number) {
    if (this.sand.live || this.u > -1) this.sand.update(dt, move);
    this.a.z += move;
    this.b.z += move;
    if (this.u <= -1) {
      this.wait -= dt;
      if (this.wait <= 0 && !this.blocked?.()) this.start();
      this.group.visible = this.sand.live > 0;
      return;
    }
    this.group.visible = true;
    const S = this.sand, v = this.v;
    if (this.u < 0) {
      // First the warning: a bulge ploughs in from the far dunes, throwing up a wake.
      this.u = Math.min(0, this.u + dt / 1.5);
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
    this.u += (dt / this.dur) * (1.35 - 0.85 * Math.sin(Math.PI * Math.min(1, this.u)) ** 2);
    const { ROWS, GAP, RS } = Sandworm, u = this.u;
    if (u > 1 + ROWS * GAP) {
      this.u = -1;
      this.wait = this.quick ? 1 : rand(9, 15);
      this.show(false);
      return;
    }
    this.show(true);
    this.spine.forEach((c, i) => {
      const k = i / RS;
      this.at(u - (k + 1.8) * GAP, c).addScaledVector(this.side, Math.sin(k * 0.42 - u * 9) * Math.min(1, k / 8) * 1.2);
    });
    this.build();
    const H = this.head.group;
    this.at(u, H.position);
    // At the top of the arch it swings its mouth round to face whoever is running below.
    this.at(u + 0.012, v).sub(H.position).normalize();
    const stare = THREE.MathUtils.smoothstep(u, 0.2, 0.4) * (1 - THREE.MathUtils.smoothstep(u, 0.6, 0.8));
    this.tan.set(0, 4, 0).sub(H.position).normalize();
    H.lookAt(v.lerp(this.tan, stare * 0.5).add(H.position));
    H.visible = H.position.y > -18;
    // The mouth peels open as it clears the sand and stays open into the dive.
    const open = THREE.MathUtils.smoothstep(u, 0.1, 0.28) * (1 - 0.55 * THREE.MathUtils.smoothstep(u, 0.78, 0.92));
    this.head.set(open * (0.96 + 0.04 * Math.sin(u * 60)));

    for (let i = 0; i < 2; i++) {
      const s = this.skirts[i], on = THREE.MathUtils.smoothstep(u, i ? 0.8 : 0.06, i ? 0.95 : 0.2), end = THREE.MathUtils.smoothstep(u, i ? 1.6 : 0.95, i ? 1.8 : 1.5);
      this.hole(i, s.position);
      s.visible = on > 0.01;
      s.scale.set(7, 6 * on * (1 - end * 0.75), 7);
    }
    if (!this.burst[0] && u > 0.07) {
      this.burst[0] = true;
      this.blast(this.hole(0, v), 1.25);
      this.onBreach?.(Math.hypot(v.x, v.z));
    }
    if (!this.burst[1] && u > 0.88) {
      this.burst[1] = true;
      this.blast(this.hole(1, v), 1.1);
    }
    // While it's up: curtains of sand slide off its flanks, and both holes keep smoking.
    for (this.due += dt * 60; this.due > 1; this.due--) {
      const i = Math.floor(rand(0, 0.8) * this.spine.length), c = this.spine[i];
      if (Math.random() < 0.78 && c.y > 4) {
        const r = Sandworm.radius(i / this.spine.length), s = Math.random() < 0.5 ? -1 : 1;
        S.add(c.x + this.side.x * r * s + rand(-2, 2), c.y - rand(0, r * 0.6), c.z + this.side.z * r * s, rand(-1, 1), -rand(1, 4), rand(-1, 1), rand(1.6, 3.2), 5, rand(1.2, 2.1), 0.6, 15, 0.25);
      } else if (u < 0.95 || u > 0.86) {
        this.hole(u > 0.86 && Math.random() < 0.6 ? 1 : 0, v);
        const a = rand(0, TAU);
        S.add(v.x + Math.cos(a) * 7, v.y + 2, v.z + Math.sin(a) * 7, Math.cos(a) * 5, rand(3, 9), Math.sin(a) * 4, 4, 10, rand(1.8, 3), 0.42, 3, 0.7);
      }
    }
  }
}
