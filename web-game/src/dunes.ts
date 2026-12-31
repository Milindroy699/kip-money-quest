/**
 * The desert's ground: one dune height function, written twice (shader and JS), so the sand, the
 * rocks, the cacti and the animals all agree on where the surface is. The mesh gives the shape;
 * the fragment shader re-evaluates it per pixel, so crests stay knife-sharp, and adds wind ripples.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CLOCK, NOISE, patch } from './realism';

const ss = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const fr = (x: number) => x - Math.floor(x);
/** Long gentle windward side, sharp crest, steep slip face. */
const ridge = (s: number) => (s < 0.74 ? Math.pow(s / 0.74, 1.7) : Math.pow((1 - s) / 0.26, 1.15));

/** Height of the sand (m) at x metres right of the trail's middle, z metres along the landscape. */
export function duneH(x: number, z: number) {
  const ax = Math.abs(x), far = ss(6.5, 23, ax);
  const w = x / 37 + z / 118 + 0.3 * Math.sin(z * 0.031 + 1.7) + 0.13 * Math.sin(z * 0.077 + x * 0.05) + 0.37;
  const amp = 0.62 + 0.38 * Math.sin(z * 0.023 + x * 0.031 + 0.6);
  const w2 = x / 10.5 + z / 24 + 0.22 * Math.sin(z * 0.17 + 2) + 0.12 * Math.sin(z * 0.31 + x * 0.2);
  return 0.16 * ss(4.4, 5.8, ax) + far * ridge(fr(w)) * 14 * amp + ss(6, 15, ax) * ridge(fr(w2)) * 0.85 + ss(55, 115, ax) * 9;
}
export const DUNE_GLSL = `
float dRidge(float s){ return s < 0.74 ? pow(max(s / 0.74, 0.0), 1.7) : pow(max((1.0 - s) / 0.26, 0.0), 1.15); }
float duneH(vec2 p){
  float x = p.x, z = p.y, ax = abs(x), far = smoothstep(6.5, 23.0, ax);
  float w = x / 37.0 + z / 118.0 + 0.3 * sin(z * 0.031 + 1.7) + 0.13 * sin(z * 0.077 + x * 0.05) + 0.37;
  float amp = 0.62 + 0.38 * sin(z * 0.023 + x * 0.031 + 0.6);
  float w2 = x / 10.5 + z / 24.0 + 0.22 * sin(z * 0.17 + 2.0) + 0.12 * sin(z * 0.31 + x * 0.2);
  return 0.16 * smoothstep(4.4, 5.8, ax) + far * dRidge(fract(w)) * 14.0 * amp + smoothstep(6.0, 15.0, ax) * dRidge(fract(w2)) * 0.85 + smoothstep(55.0, 115.0, ax) * 9.0;
}
`;

/** Sand: dune-lit per pixel, rippled by the wind; on the trail, packed by feet and wheels. */
function sandMaterial(tex: { map: THREE.Texture; normal: THREE.Texture }, trail: boolean) {
  const m = new THREE.MeshStandardMaterial({ map: tex.map, normalMap: tex.normal, roughness: 1, envMapIntensity: 0.75 });
  m.normalScale.set(0.55, 0.55);
  patch(m, 'sand' + trail, (sh) => {
    Object.assign(sh.uniforms, { uTravel: CLOCK.travel });
    sh.vertexShader = 'uniform float uTravel; varying vec2 vSand;\n' + DUNE_GLSL + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec4 wp = modelMatrix * vec4(position, 1.0); vSand = vec2(wp.x, wp.z - uTravel); ${trail ? '' : 'transformed.y += duneH(vSand);'} }`);
    sh.fragmentShader = 'varying vec2 vSand; float gLee; float gTrack;\n' + NOISE + DUNE_GLSL + sh.fragmentShader
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('vec3 normal = normalize( vNormal );', `
        vec3 normal; {
          vec2 p = vSand; float d = length(vViewPosition);
          vec2 g = vec2(0.0);
          ${trail ? '' : `float e = 0.12 + d * 0.004; float h0 = duneH(p);
          g = vec2(duneH(p + vec2(e, 0.0)) - h0, duneH(p + vec2(0.0, e)) - h0) / e;`}
          gLee = smoothstep(0.22, 0.6, g.x);
          // Wind ripples: crests a hand's width apart, wandering and forking, gone on the slip faces.
          vec2 dir = normalize(vec2(0.55, 0.84));
          float warp = rNoise(p * 0.42) * 7.0 + rNoise(p * 1.3) * 1.7;
          float ph = dot(p, dir) * 15.0 + warp;
          float r = cos(ph) + 0.35 * cos(ph * 2.0 + 0.8);
          float keep = (0.35 + 0.65 * smoothstep(0.3, 0.6, rNoise(p * 0.16 + 4.0))) * exp(-d * 0.026) * (1.0 - smoothstep(0.45, 0.8, length(g)));
          gTrack = 0.0;
          ${trail ? `// Two worn wheel lines and the scuffed strip between them.
          float wob = 0.22 * sin(p.y * 0.11) + 0.12 * sin(p.y * 0.27 + 1.0);
          float tx = abs(p.x - wob) - 1.35; gTrack = exp(-tx * tx * 9.0);
          g.x += tx * gTrack * 0.8 * sign(p.x - wob) * exp(-d * 0.03);
          keep *= (1.0 - gTrack * 0.9) * (0.4 + 0.6 * smoothstep(1.6, 3.4, abs(p.x)));` : ''}
          g += dir * r * 0.24 * keep;
          normal = normalize((viewMatrix * vec4(-g.x, 1.0, -g.y, 0.0)).xyz);
        }`))
      .replace('#include <map_fragment>', `
        { // The scan gives the grain; the colour is ours: apricot sand, rust where it slides, pale on the crests.
          vec3 t1 = texture2D(map, vMapUv).rgb, t2 = texture2D(map, vMapUv * 0.23 + 0.37).rgb;
          float gr = dot(t1, vec3(0.333)) / 0.19 * 0.55 + dot(t2, vec3(0.333)) / 0.19 * 0.45;
          float big = rFbm(vSand * 0.045), fine = rNoise(vSand * 0.9);
          vec3 c = mix(vec3(0.60, 0.27, 0.095), vec3(0.80, 0.46, 0.20), smoothstep(0.3, 0.68, big + (fine - 0.5) * 0.15));
          diffuseColor.rgb *= c * clamp(0.45 + 0.55 * gr, 0.4, 1.5);
        }`)
      .replace('#include <opaque_fragment>', `
        { // Slip faces run a shade redder; packed tracks darker; a few grains flash in the sun.
          outgoingLight *= mix(vec3(1.0), vec3(0.98, 0.86, 0.80), gLee) * (1.0 - gTrack * 0.13);
          float d = length(vViewPosition);
          vec2 cell = floor(vSand * 55.0); float s = rHash(cell);
          outgoingLight += vec3(1.0, 0.85, 0.6) * step(0.9965, s) * (0.5 + 0.5 * sin(d * 9.0 + s * 900.0)) * smoothstep(16.0, 4.0, d) * 0.55;
        }
        #include <opaque_fragment>`);
  });
  return m;
}

/** Two broad strips of dunes; the vertices ride with the landscape, so crests never shimmer. */
export class Dunes {
  group = new THREE.Group();
  private step = 300 / 150;
  constructor(tex: { map: THREE.Texture; normal: THREE.Texture }) {
    const map = tex.map.clone(), nor = tex.normal.clone();
    const mat = sandMaterial({ map, normal: nor }, false);
    const cols: number[] = [];
    for (let x = 4.3; x < 128; x += Math.min(3.1, 0.7 + (x - 4.3) * 0.06)) cols.push(x);
    for (const side of [-1, 1]) {
      const pos: number[] = [], uv: number[] = [], nr: number[] = [], idx: number[] = [], n = cols.length;
      for (let r = 0; r <= 150; r++) cols.forEach((x, c) => {
        const z = 24 - r * this.step;
        pos.push(side * x, 0, z);
        uv.push((side * x) / 3, z / 3);
        nr.push(0, 1, 0);
        if (r && c) {
          const a = (r - 1) * n + c - 1, b = r * n + c - 1;
          if (side > 0) idx.push(a, a + 1, b, a + 1, b + 1, b);
          else idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3));
      g.setIndex(idx);
      const m = new THREE.Mesh(g, mat);
      m.frustumCulled = false;
      m.userData.noShadow = true;
      m.receiveShadow = true;
      m.renderOrder = -2;
      this.group.add(m);
    }
    this.offset = map.offset;
    nor.offset = map.offset;
  }
  private offset: THREE.Vector2;
  update() {
    const t = CLOCK.travel.value, slide = t % this.step;
    for (const m of this.group.children) m.position.z = slide;
    this.offset.y = fr(-(t - slide) / 3);
  }
}
export const trailSand = (tex: { map: THREE.Texture; normal: THREE.Texture }) => sandMaterial(tex, true);

// ---- Sandstone ------------------------------------------------------------------------------------
type Variant = { parts: { geo: THREE.BufferGeometry; mat: THREE.Material }[]; size: THREE.Vector3 };
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Layered rock: beds of rust, orange and cream, streaked dark where water has run. */
function rockMaterial(tex: { map: THREE.Texture; normal: THREE.Texture }, mossy = false) {
  const m = new THREE.MeshStandardMaterial({ map: tex.map, normalMap: tex.normal, roughness: 0.96, envMapIntensity: 0.8 });
  m.normalScale.set(1.6, 1.6);
  patch(m, 'strata' + mossy, (sh) => {
    sh.vertexShader = 'varying vec3 vRk; varying float vRu;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vRk = position; vRu = normal.y;
      #ifdef USE_INSTANCING
        vRk = position + vec3(instanceMatrix[3].x * 0.01);
      #endif`);
    sh.fragmentShader = 'varying vec3 vRk; varying float vRu; float gPit = 1.0;\n' + NOISE + sh.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb *= gPit * gPit;').replace('#include <map_fragment>', `
      { float g = dot(texture2D(map, vMapUv).rgb, vec3(0.333)) / 0.22;
        float y = vRk.y + rNoise(vRk.xz * 0.35) * 0.5;
        float b = rNoise(vec2(y * 1.5, 3.0)), b2 = rNoise(vec2(y * 6.0, 9.0));
        vec3 c = mix(vec3(0.36, 0.115, 0.05), vec3(0.62, 0.26, 0.10), smoothstep(0.25, 0.7, b));
        c = mix(c, vec3(0.74, 0.47, 0.27), smoothstep(0.7, 0.92, b2) * 0.65);
        float ang = atan(vRk.z, vRk.x);
        c *= 1.0 - 0.45 * smoothstep(0.55, 0.85, rNoise(vec2(ang * 9.0, y * 0.25))) * (1.0 - clamp(vRu, 0.0, 1.0));
        c = mix(c, vec3(0.72, 0.40, 0.18), smoothstep(0.55, 0.85, vRu) * 0.8); // sand lies on every ledge
        ${mossy ? `c = mix(vec3(0.10, 0.105, 0.08), vec3(0.25, 0.24, 0.18), b);
        c = mix(c, vec3(0.10, 0.26, 0.04), smoothstep(0.38, 0.62, rNoise(vRk.xy * vec2(0.55, 0.3)) + 0.45 * vRu));
        gPit = 0.26 + 0.74 * smoothstep(-2.6, 0.1, vRk.y);` : 'gPit = 0.28 + 0.72 * smoothstep(-3.0, 0.1, vRk.y);'}
        diffuseColor.rgb *= c * clamp(0.35 + 0.65 * g, 0.35, 1.6); }`);
  });
  return m;
}

/** A tower standing on its own scree: sheer fluted walls, stepped beds, a flat broken top. 10 m tall. */
function butte(wide: number, lean = 0): THREE.BufferGeometry {
  const A = 44, R = 30, H = 10, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const ph = [rand(0, 6), rand(0, 6), rand(0, 6)], beds = Array.from({ length: R + 1 }, () => rand(-0.05, 0.05));
  for (let r = 0; r <= R; r++) {
    const t = r / R, y = t * H;
    for (let a = 0; a <= A; a++) {
      const th = (a / A) * Math.PI * 2;
      const plan = 1 + 0.2 * Math.sin(th * 2 + ph[0]) + 0.12 * Math.sin(th * 3 + ph[1]);
      const flute = 0.055 * Math.sin(th * 11 + ph[2]) + 0.035 * Math.sin(th * 23 + ph[0]);
      const scree = t < 0.36 ? Math.pow((0.36 - t) / 0.36, 1.25) * 1.5 : 0;
      const wall = 1 - t * 0.1 + beds[r] + (t > 0.62 ? -0.1 : 0) + (t > 0.86 ? -0.07 : 0) + flute * Math.min(1, t * 4);
      const rad = Math.max(0, wide * (plan * wall + scree * (1 + 0.1 * Math.sin(th * 7 + ph[1]))));
      const top = r === R ? 0.72 : 1;
      pos.push(Math.cos(th) * rad * top + lean * t * t, y + (t > 0.9 ? 0.25 * Math.sin(th * 5 + ph[1]) : 0), Math.sin(th) * rad * top);
      uv.push((a / A) * Math.round(wide * 2.2), y / 3.2);
      if (r && a) {
        const q = r * (A + 1) + a, k = q - A - 1;
        idx.push(k - 1, q - 1, k, k, q - 1, q);
      }
    }
  }
  const c = pos.length / 3;
  pos.push(lean, H + 0.1, 0);
  uv.push(0.5, 0.5);
  for (let a = 1; a <= A; a++) idx.push(R * (A + 1) + a, R * (A + 1) + a - 1, c);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A wind-cut arch, 10 m tall, one foot heavier than the other. */
function arch(): THREE.BufferGeometry {
  const N = 40, S = 16, pos: number[] = [], uv: number[] = [], idx: number[] = [], ph = rand(0, 6);
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = Math.PI * t, cx = -Math.cos(a) * 6.2, cy = Math.pow(Math.sin(a), 0.72) * 7.9 - 0.8;
    const foot = Math.pow(Math.abs(Math.cos(a)), 3);
    const r = 1.35 + foot * (t < 0.5 ? 2.3 : 1.5) + 0.22 * Math.sin(t * 17 + ph) + 0.13 * Math.sin(t * 41);
    const nx = -Math.cos(a), ny = Math.sin(a);
    for (let j = 0; j <= S; j++) {
      const b = (j / S) * Math.PI * 2, k = r * (1 + 0.1 * Math.sin(b * 3 + t * 9 + ph));
      pos.push(cx + nx * Math.cos(b) * k, cy + ny * Math.cos(b) * k, Math.sin(b) * k * 1.15);
      uv.push((j / S) * 3, t * 7);
      if (i && j) {
        const q = i * (S + 1) + j, p = q - S - 1;
        idx.push(p - 1, p, q - 1, p, q, q - 1);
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

/** The arch big enough to run under: clear of the outside lanes, 9 m of headroom. */
export function archCrossing(tex: { map: THREE.Texture; normal: THREE.Texture }) {
  const m = new THREE.Mesh(arch(), (rock ??= rockMaterial(tex)));
  m.scale.set(2.25, 1.62, 1.35);
  m.position.y = -0.4;
  return m;
}
let rock: THREE.MeshStandardMaterial | null = null;

export function sandstone(tex: { map: THREE.Texture; normal: THREE.Texture }): Record<string, Variant[]> {
  const mat = (rock ??= rockMaterial(tex));
  const mk = (...gs: THREE.BufferGeometry[]): Variant => {
    const geo = gs.length > 1 ? mergeGeometries(gs)! : gs[0];
    geo.computeBoundingBox();
    return { parts: [{ geo, mat }], size: geo.boundingBox!.getSize(new THREE.Vector3()) };
  };
  const spire = (x: number, z: number, k: number, w: number) => butte(w, rand(-0.4, 0.4)).scale(1, k, 1).translate(x, 0, z);
  return {
    butte: [mk(butte(3.4)), mk(butte(6.2)), mk(spire(0, 0, 1, 1.5), spire(3.6, 1.2, 0.74, 1.3), spire(-3, -1, 0.55, 1.6))],
    arch: [mk(arch())],
  };
}

/**
 * One 8 m bay of a slot canyon: two water-carved walls leaning together over the trail, a ribbon of
 * sky between them. The waves repeat every 8 m, so bays join without a seam.
 */
const slots: Record<string, THREE.BufferGeometry> = {};
export function slotWalls(tex: { map: THREE.Texture; normal: THREE.Texture }, end: 'in' | 'out' | null, roadW: number) {
  const make = () => {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [], ZN = 14, K = Math.PI / 4;
    for (const s of [-1, 1]) {
      const inner = (y: number, z: number) => roadW / 2 + 1.5 - 4.3 * ss(4, 13, y)
        + Math.min(1, y * 0.6) * (0.8 * Math.sin(y * 0.62 + 0.55 * Math.sin(K * z + s) + s * 1.3) + 0.26 * Math.sin(y * 1.75 + 0.9 * Math.sin(K * z + 2)) + 0.07 * Math.sin(y * 4.6 + 1.2 * Math.sin(K * z))
        + 0.38 * Math.sin(K * z + y * 0.12 + s * 2)) + Math.max(0, 0.5 - y) * -0.8;
      const ring = (z: number): [number, number][] => {
        const r: [number, number][] = [];
        for (let i = 0; i <= 26; i++) { const y = i / 2 - 0.3; r.push([inner(y, z), y]); }
        const w = Math.sin(K * z + s) * 0.5;
        r.push([4.5, 13.6 + w], [9, 13 + w], [13, 10.5 - w], [18, 7 + w], [25, 3], [32, -0.6]);
        return r;
      };
      const base = pos.length / 3, n = ring(0).length;
      for (let q = 0; q <= ZN; q++) {
        const z = 4 - (q / ZN) * 8;
        let arc = 0;
        ring(z).forEach(([x, y], i, all) => {
          if (i) arc += Math.hypot(x - all[i - 1][0], y - all[i - 1][1]);
          pos.push(s * x, y, z);
          uv.push((z / 8) * 3, arc / 2.7);
          if (q && i) {
            const b = base + q * n + i, a = b - n;
            if (s > 0) idx.push(a - 1, a, b - 1, a, b, b - 1);
            else idx.push(a - 1, b - 1, a, a, b - 1, b);
          }
        });
      }
      if (end) { // the cliff face where the canyon opens
        const z = end === 'in' ? 4 : -4, r = ring(z), b0 = pos.length / 3;
        for (const [x, y] of r) { pos.push(s * x, y, z); uv.push(x / 2.7, y / 2.7); }
        for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(r.map(([x, y]) => new THREE.Vector2(x, y)), [])) idx.push(b0 + a, b0 + b, b0 + c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.userData.shared = true;
    return g;
  };
  slotRock ??= Object.assign(rockMaterial(tex), { side: THREE.DoubleSide });
  const m = new THREE.Mesh((slots[end ?? 'mid'] ??= make()), slotRock);
  m.userData.keep = true;
  return m;
}
let slotRock: THREE.MeshStandardMaterial | null = null;

/** The sheer sides of the jump gap (z 0 to -11): ledges and buttresses of real rock, 26 m down. */
const gorgeGeos = new Map<string, THREE.BufferGeometry>();
let gorgeMat: THREE.MeshStandardMaterial | null = null;
export function gorge(tex: { map: THREE.Texture; normal: THREE.Texture }, mossy: boolean, half = 20, gap = 11, deep = 26) {
  const key = `${half}|${gap}`;
  let geo = gorgeGeos.get(key);
  if (!geo) {
    const parts: THREE.BufferGeometry[] = [];
    // [origin x, z, direction along the wall, outward normal]: far wall, near wall, two ends.
    for (const [ox, oz, dx, dz, nx, nz, len] of [[-half - 2, -gap, 1, 0, 0, 1, half * 2 + 4], [half + 2, 0, -1, 0, 0, -1, half * 2 + 4], [-half, 1, 0, -1, 1, 0, gap + 2], [half, -gap - 1, 0, 1, -1, 0, gap + 2]]) {
      const pos: number[] = [], uv: number[] = [], idx: number[] = [], U = Math.round(len * 1.4), Vn = 26;
      for (let r = 0; r <= Vn; r++) for (let c = 0; c <= U; c++) {
        const a = (c / U) * len, y = -(r / Vn) * deep, k = ox + dx * a + oz * 3;
        const bed = 0.5 * Math.sin(y * 1.9 + 0.5 * Math.sin(k * 0.4)) + 0.25 * Math.sin(y * 4.3 + k * 0.2);
        const out = (gap < 6 ? 0.1 : 1) * Math.min(1, -y * 0.8) * (0.55 + bed * 0.55 + 0.7 * Math.sin(k * 0.55) + 0.3 * Math.sin(k * 1.7 + y * 0.15)) + -y * 0.045 * Math.min(1, gap / 11);
        pos.push(ox + dx * a + nx * out, y, oz + dz * a + nz * out);
        uv.push(a / 3, y / 3);
        if (r && c) { const q = r * (U + 1) + c, p = q - U - 1; idx.push(p - 1, q - 1, p, p, q - 1, q); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      parts.push(g);
    }
    gorgeGeos.set(key, (geo = mergeGeometries(parts)!));
  }
  const m = new THREE.Mesh(geo, (gorgeMat ??= rockMaterial(tex, mossy)));
  m.userData.keep = true;
  return m;
}
