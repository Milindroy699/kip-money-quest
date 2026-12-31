/**
 * The 3D scene: a golden-hour Indian market street built from simple shapes (shops with signs,
 * water tanks on the roofs, bunting across the road, street lamps, trees), Kip and The Melt as
 * animated sprites from the app's art, and the things on the road.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

import { KIP3D, Kip3D } from './kip3d';
import { type Asset, ASSETS, BREAK_LEN, type Ent, JUMP_TIME, LEAP_TIME, jumpHeight, jumpNeed, LANE_W, SPOTS, type State, VEHICLES, JUMPABLE, STOP_LINE, STUN } from './game';
import { hasModel, model, vehicle, MODEL_HEIGHT, type ModelName } from './models';
import { buildSight, hoodAt, hoodGantry, hoodOf, HOODS, shopMat, sightFront, sightLen, sightSide } from './bengaluru';
import { buildLandmark, PAIRS, DISTRICT_LEN, DISTRICTS, districtGate, sign, standee, type LandmarkKind, type PropArt } from './landmarks';
import { bake } from './bake';
import { depthTwin, LensPass, litSprite, softFoot, Motes } from './fx';
import { mountains } from './terrain';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import * as B from './biomes';
import { Dunes, duneH, DUNE_GLSL, trailSand } from './dunes';
import { jungle } from './jungle';
import { adoptCacti, adoptJungle, adoptSandstone, NATURE, natureCrossing, natureLayers, natureObstacle, naturePost, Scatter, type Block, type Wild } from './nature';
import * as R from './realism';
import * as T from './temple';
import { Sandworm } from './worm';
import { PAL, WORLD, WORLD_DISTRICTS } from './theme';

const FOG = PAL.fog;
const CITY = WORLD === 'city';
const FOREST = WORLD === 'forest';
const DESERT = WORLD === 'desert';
/** Christmas season (Dec 15 - Jan 6, or ?xmas=1 / ?xmas=0): snowfall and festive clay props. */
const XMAS = CITY && // no snow in the jungle
  (() => {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('xmas') : null;
  if (q !== null) return q !== '0';
  const d = new Date();
  return (d.getMonth() === 11 && d.getDate() >= 15) || (d.getMonth() === 0 && d.getDate() <= 6);
})();
/** Colour of what Kip's feet kick up. */
const DUST = DESERT ? new THREE.Color(0.95, 0.62, 0.36) : FOREST ? new THREE.Color(0.42, 0.4, 0.2) : new THREE.Color(0.6, 0.52, 0.5);
const ANDROID = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
/** Budget phones (few cores or little memory): start at the lightest settings. */
const LOW_END =
  typeof navigator !== 'undefined' &&
  ANDROID &&
  ((navigator.hardwareConcurrency ?? 8) <= 4 || ((navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 8) <= 4);
const MOBILE = typeof navigator !== 'undefined' && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
const SUN_DIR = R.SUN;
const ROAD_W = LANE_W * 3 + 1.6;
/** Forest: a river runs along the right of the trail, from the bank's edge out to the far shore. */
const RIVER_X0 = ROAD_W / 2 + 2.5;
const RIVER_W = 9;
/** Metres between a linked pair of places. */
const PAIR_GAP = 20;
// Test aid: ?vehicle=auto makes all traffic that model.
const TEST_VEHICLE = new URLSearchParams(location.search).get('vehicle');
const TEST_TUNNEL = new URLSearchParams(location.search).has('tunnel');
/** Test aid: ?q=0..4 pins the quality tier. */
const LOCK_Q = new URLSearchParams(location.search).get('q');
const SEG = 10;
const SIDE_COUNT = 22;

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function signTexture(text: string, bg: string, fg: string, w = 512, h = 128, font = 'Baloo 2') {
  return canvasTexture(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.6)';
    g.lineWidth = 8;
    g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = fg;
    g.font = `800 ${Math.round(h * 0.62)}px "${font}", Inter, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + h * 0.04);
  });
}

/** An animated sprite from a sprite sheet (cols × rows). */
class SheetSprite {
  sprite: THREE.Sprite;
  private tex: THREE.Texture;
  private frame = -1;
  constructor(
    url: string,
    private cols: number,
    private rows: number,
    private count: number,
    private fps: number,
    height: number,
    aspect: number,
  ) {
    this.tex = new THREE.TextureLoader().load(url);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.repeat.set(1 / cols, 1 / rows);
    const mat = new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false });
    this.sprite = new THREE.Sprite(mat);
    this.sprite.center.set(0.5, 0);
    this.sprite.scale.set(height * aspect, height, 1);
    this.set(0);
  }
  set(i: number) {
    const f = i % this.count;
    if (f === this.frame) return;
    this.frame = f;
    const c = f % this.cols;
    const r = Math.floor(f / this.cols);
    this.tex.offset.set(c / this.cols, 1 - (r + 1) / this.rows);
  }
  tick(t: number) {
    this.set(Math.floor(t * this.fps));
  }
}

/**
 * Curved world: everything bends a little with distance (the road turns left and right, and the
 * horizon dips), done in the vertex shader of every material so the road really looks like it turns.
 */
const BEND = { value: new THREE.Vector2(0, 0.00055) };
/** Rolling hills: x = height (m), y = distance travelled, z = wavelength (m). */
const HILL = { value: new THREE.Vector3(0, 0, 70) };
const CURVE_GLSL = '{ float zz = min(max(-mvPosition.z, 0.0), 220.0); mvPosition.x += uBend.x * zz * zz; mvPosition.y -= uBend.y * zz * zz; float k = 6.2831 / uHill.z; float hz = (zz - 7.4) * smoothstep(7.4, 20.0, zz); mvPosition.y += uHill.x * (sin((hz + uHill.y) * k) - sin(uHill.y * k)); gl_Position = projectionMatrix * mvPosition; }';
function curve(m: THREE.Material) {
  if (m.userData.curved) return;
  m.userData.curved = true;
  const clay = m.name === 'clay_palette';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBend = BEND;
    sh.uniforms.uHill = HILL;
    sh.vertexShader = 'uniform vec2 uBend; uniform vec3 uHill;\n' + sh.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\n' + CURVE_GLSL,
    );
    if (clay) clayShader(sh);
    (m.userData.patch as ((s: typeof sh) => void) | undefined)?.(sh);
  };
  // Each surface patch is its own program; without this three would reuse the first one it compiled.
  m.customProgramCacheKey = () => `curve|${clay ? 'clay' : ''}|${m.userData.patchKey ?? ''}`;
  m.needsUpdate = true;
}
/**
 * Hand-made clay surface for the Blender models, all procedural (no textures to download):
 * - noise in model space -> tiny bumps (a derivative-based normal map) and roughness variation,
 *   like thumb-pressed modelling clay;
 * - fake subsurface scattering: a warm glow where the low sun shines through thin edges;
 * - a soft Fresnel rim that outlines shapes against the street.
 */
/** 1 = clay surface effects on (a switch for before/after comparisons). */
export const CLAY_FX = { value: 1 };
function clayShader(sh: THREE.WebGLProgramParametersWithUniforms) {
  sh.uniforms.uClayFx = CLAY_FX;
  sh.vertexShader = 'varying vec3 vClay;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vClay = position;');
  sh.fragmentShader =
    `varying vec3 vClay; uniform float uClayFx;
    float clayHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float clayNoise(vec3 x) {
      vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(clayHash(i), clayHash(i + vec3(1,0,0)), f.x), mix(clayHash(i + vec3(0,1,0)), clayHash(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(clayHash(i + vec3(0,0,1)), clayHash(i + vec3(1,0,1)), f.x), mix(clayHash(i + vec3(0,1,1)), clayHash(i + vec3(1,1,1)), f.x), f.y), f.z);
    }
    float clayH;
    ` +
    sh.fragmentShader
      // Weathering: grain, blotches and streaks in the colour, and dirt gathering toward the ground.
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float big = clayNoise(vClay * 0.9), streak = clayNoise(vClay * vec3(6.0, 0.55, 6.0));
          float wx = 0.68 + big * 0.32 + streak * 0.36;
          wx *= mix(0.72, 1.0, smoothstep(0.0, 1.1, vClay.y + big * 0.4));
          diffuseColor.rgb *= mix(1.0, wx, uClayFx * ${CITY ? '0.55' : '1.0'}); }`)
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        clayH = clayNoise(vClay * vec3(9.0, ${CITY ? '9.0' : '2.2'}, 9.0)) * 0.6 + clayNoise(vClay * 31.0) * 0.4;
        {
          vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
          float dhx = dFdx(clayH), dhy = dFdy(clayH);
          vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
          float det = dot(dpx, r1);
          vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
          normal = normalize(abs(det) * normal - grad * ${CITY ? '0.014' : '0.05'} * uClayFx);
        }`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + (clayH - 0.5) * 0.4 * uClayFx, 0.35, 1.0);')
      .replace(
        '#include <opaque_fragment>',
        `{
          vec3 V = normalize(vViewPosition);
          float ndv = clamp(dot(normal, V), 0.0, 1.0);
          float rim = pow(1.0 - ndv, 3.0);
          vec3 sss = vec3(0.0);
          #if NUM_DIR_LIGHTS > 0
            vec3 L = directionalLights[0].direction;
            float back = clamp(dot(-normal, L) * 0.5 + 0.5, 0.0, 1.0);
            sss = diffuseColor.rgb * vec3(1.0, 0.62, 0.45) * pow(back, 2.5) * (0.4 + rim) * 0.32;
          #endif
          outgoingLight += (sss + diffuseColor.rgb * vec3(1.0, 0.86, 0.72) * rim * 0.3) * uClayFx * ${CITY ? '0.7' : '0.35'};
        }
        #include <opaque_fragment>`,
      );
}

function prepare(o: THREE.Object3D) {
  o.traverse((c) => {
    const mesh = c as THREE.Mesh;
    if (!mesh.material) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) if (!(m instanceof THREE.ShaderMaterial) && !(m instanceof THREE.SpriteMaterial) && (!(m instanceof THREE.PointsMaterial) || m.userData.patch)) curve(m);
    if ((c as THREE.Mesh).isMesh && !c.userData.noShadow) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
}

/** Speed haze: a radial blur that only touches the edges of the screen. */
const SpeedShader = {
  uniforms: { tDiffuse: { value: null }, uAmount: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uAmount; varying vec2 vUv;
    void main(){
      vec2 c = vec2(0.5, 0.55);
      vec2 d = vUv - c;
      float edge = smoothstep(0.12, 0.6, length(d));
      vec4 col = vec4(0.0);
      for (int i = 0; i < 8; i++) col += texture2D(tDiffuse, c + d * (1.0 - uAmount * edge * float(i) / 8.0));
      gl_FragColor = col / 8.0;
    }`,
};

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uRich: { value: 1 }, uWarm: { value: new THREE.Vector3(...PAL.warm) }, uCool: { value: new THREE.Vector3(...PAL.cool) }, uHaze: { value: PAL.haze } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uRich; uniform vec3 uWarm; uniform vec3 uCool; uniform float uHaze; varying vec2 vUv;
    float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 uv = vUv;
      // Desert: heat shimmer in a band just above the horizon.
      if (uHaze > 0.0) {
        float band = smoothstep(0.42, 0.56, vUv.y) * (1.0 - smoothstep(0.56, 0.72, vUv.y));
        uv.x += sin(vUv.y * 260.0 + uTime * 7.0) * 0.0016 * band * uHaze;
        uv.y += sin(vUv.x * 90.0 + uTime * 5.0) * 0.0008 * band * uHaze;
      }
      vec4 c = texture2D(tDiffuse, uv);
      float l = dot(c.rgb, vec3(0.2126,0.7152,0.0722));
      // Vibrance: lift dull colours more than already-saturated ones (keeps the clay pastels, avoids neon).
      float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
      float sat = mx - mn;
      c.rgb = mix(vec3(l), c.rgb, 1.0 + 0.42 * uRich * (1.0 - sat));
      // Golden-hour split tone: warm highlights, soft plum shadows (the Melt's palette).
      c.rgb *= mix(uCool, uWarm, smoothstep(0.15, 0.75, l));
      // Gentle filmic S-curve, with lifted blacks so it stays soft and toy-like.
      c.rgb = clamp(c.rgb, 0.0, 1.0);
      c.rgb = mix(c.rgb, c.rgb * c.rgb * (3.0 - 2.0 * c.rgb), 0.55 * uRich);
      // Warm glow from the sun side of the frame (top), then vignette.
            vec2 d = (vUv - 0.5) * vec2(1.0, 1.15);
      c.rgb *= 1.0 - smoothstep(0.18, 0.75, dot(d, d) * 1.6) * 0.32;
      // Fine grain (also dithers away gradient banding in the sky).
      // Printed-poster grain, strongest in the mid-tones (like a risograph print).
      c.rgb += (rnd(vUv * 900.0 + uTime) - 0.5) * 0.016;
      gl_FragColor = c;
    }`,
};

/**
 * Roadside grass: thousands of little tufts in one instanced draw, swaying in the wind. They live
 * in a fixed band and scroll in the shader (uScroll), so nothing is recycled on the CPU. The curved
 * world bend is applied too, so they sit on the same horizon as everything else.
 */
interface FieldOpts { inner?: [number, number]; depth?: number | [number, number]; h?: [number, number]; blades?: number; clump?: boolean; base?: number; tip?: number; greens?: number[]; blooms?: number[]; bloomRate?: number; /** Grow in this many tight patches (desert) instead of a lawn. */ patches?: number }
function grassField(count: number, len: number, o: FieldOpts = {}) {
  const blade = new THREE.BufferGeometry();
  const pos: number[] = [], col: number[] = [];
  const base = new THREE.Color(o.base ?? 0x6f9e4f), tip = new THREE.Color(o.tip ?? 0xd4e69c);
  // Curved, tapering blades (two segments each), dark at the root and sunlit at the tip.
  const nb = o.blades ?? 5, [h0, h1] = o.h ?? [0.2, 0.34];
  for (let b = 0; b < nb; b++) {
    const a = Math.random() * Math.PI * 2, bw = 0.018 + Math.random() * 0.016, h = h0 + Math.random() * (h1 - h0);
    const spread = o.clump ? 0.05 : 0.26;
    const ox = (Math.random() - 0.5) * spread * 2, oz = (Math.random() - 0.5) * spread * 2;
    const lx = Math.cos(a) * h * (o.clump ? 0.55 : 0.32), lz = Math.sin(a) * h * (o.clump ? 0.55 : 0.32);
    const cx = -Math.sin(a) * bw + bw * 0.6, cz = Math.cos(a) * bw;
    const m = base.clone().lerp(tip, 0.5);
    const A = [ox - cx, 0, oz - cz], B = [ox + cx, 0, oz + cz];
    const C = [ox + lx * 0.35 - cx * 0.75, h * 0.58, oz + lz * 0.35 - cz * 0.75], D = [ox + lx * 0.35 + cx * 0.75, h * 0.58, oz + lz * 0.35 + cz * 0.75];
    const T = [ox + lx, h, oz + lz];
    pos.push(...A, ...B, ...C, ...C, ...B, ...D, ...C, ...D, ...T);
    for (const k of [base, base, m, m, base, m, m, m, tip]) col.push(k.r, k.g, k.b);
  }
  blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  blade.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  // Normals straight up: grass lit like a soft lawn, not like flat cards.
  blade.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const g = new THREE.InstancedBufferGeometry().copy(blade as unknown as THREE.InstancedBufferGeometry);
  g.instanceCount = count;
  const off = new Float32Array(count * 4), tint = new Float32Array(count * 3);
  const flowers = [new THREE.Color(0xf39a6b), new THREE.Color(0xf6c94c), new THREE.Color(0xf48fb1), new THREE.Color(0xfff4dc)];
  const spots = Array.from({ length: o.patches ?? 0 }, (_, i) => [(i % 2 ? 1 : -1) * (ROAD_W / 2 + 0.6 + Math.pow(Math.random(), 1.4) * 14), Math.random() * len]);
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1;
    // Dense along the pavement edge, thinning out behind (mostly hidden by buildings anyway).
    const depth = Array.isArray(o.depth) ? o.depth[side < 0 ? 0 : 1] : o.depth ?? 8;
    const d = Math.pow(Math.random(), 1.9) * depth;
    const inner = o.inner ? o.inner[side < 0 ? 0 : 1] : 5.15;
    const pt = o.patches ? spots[(Math.random() * spots.length) | 0] : null;
    const px = pt ? Math.max(ROAD_W / 2 + 0.6, Math.abs(pt[0]) + (Math.random() + Math.random() - 1) * 2.4) * Math.sign(pt[0]) : 0;
    if (pt) off.set([px, (pt[1] + (Math.random() + Math.random() - 1) * 3 + len) % len, 0.6 + Math.random() * 0.5, Math.random() * 6.28], i * 4);
    else off.set([side * (ROAD_W / 2 + inner + d), Math.random() * len, 0.6 + Math.random() * 0.4, Math.random() * 6.28], i * 4);
    const f = Math.random() < (o.bloomRate ?? 0.06) ? flowers[(Math.random() * 4) | 0] : null;
    const v = 0.85 + Math.random() * 0.3;
    tint.set(f ? [f.r * 1.6, f.g * 1.6, f.b * 1.6] : [v, v * (0.95 + Math.random() * 0.1), v * 0.9], i * 3);
  }
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4));
  g.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
  const uniforms = { uScroll: { value: 0 }, uTime: { value: 0 }, uLen: { value: len } };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.userData.curved = true; // has its own bend below; don't let prepare() replace this shader
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, { uBend: BEND, uHill: HILL, uTravel: R.CLOCK.travel });
    sh.vertexShader = 'uniform vec2 uBend; uniform vec3 uHill; uniform float uScroll; uniform float uTime; uniform float uLen; attribute vec4 aOff; attribute vec3 aTint; varying vec3 vTint; varying float vTip;\n' + (DESERT ? 'uniform float uTravel;\n' + DUNE_GLSL : '') + sh.vertexShader
      .replace('#include <begin_vertex>', `
        vec3 transformed = position; vTip = position.y;
        float cr = cos(aOff.w), sr = sin(aOff.w);
        transformed.xz = mat2(cr, -sr, sr, cr) * transformed.xz;
        transformed *= aOff.z;
        float zz0 = mod(aOff.y + uScroll, uLen) - (uLen - 16.0);
        float hh = transformed.y * transformed.y;
        float gust = sin(uTime * 1.7 + zz0 * 0.21 + aOff.x * 0.3) * 0.6 + sin(uTime * 3.1 + aOff.y) * 0.25;
        transformed.x += gust * 0.35 * hh;
        transformed.z += cos(uTime * 1.3 + aOff.y * 0.5) * 0.12 * hh;
        transformed += vec3(aOff.x, ${DESERT ? 'duneH(vec2(aOff.x, zz0 - uTravel)) - 0.03' : `abs(aOff.x) < ${(ROAD_W / 2 + 5).toFixed(2)} ? 0.22 : 0.0`}, zz0);
        vTint = aTint;`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n' + CURVE_GLSL);
    // Backlit: the low sun glows through the tips of blades that stand between it and the camera.
    sh.fragmentShader = 'varying vec3 vTint; varying float vTip;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= vTint;')
      .replace('#include <opaque_fragment>', `{ vec3 gd = normalize((vec4(vFogP, 0.0) * viewMatrix).xyz); float th = pow(max(dot(gd, vec3(${SUN_DIR.toArray().map((x) => x.toFixed(4)).join(',')})), 0.0), 5.0);
        outgoingLight += diffuseColor.rgb * vec3(1.5, 1.25, 0.6) * th * smoothstep(0.08, 0.5, vTip); }
        #include <opaque_fragment>`);
  };
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.receiveShadow = false; // shadow lookups on thousands of blades cost more than they show
  mesh.userData.noShadow = true;
  return { mesh, uniforms, count };
}

/**
 * Roadside bushes: rounded clay shrubs (some flowering) along the verge, one instanced draw that
 * scrolls in the shader like the grass. Darker at the base, lighter on top, like baked clay.
 */
function bushField(count: number, len: number, o: FieldOpts = {}) {
  // Shared vertices, so the lumps shade smooth like clay (not faceted).
  const geo = mergeVertices(new THREE.IcosahedronGeometry(0.55, 3).deleteAttribute('normal').deleteAttribute('uv'));
  const p = geo.attributes.position as THREE.BufferAttribute;
  const col: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // Lumpy, squashed blob sitting on the ground.
    const k = 1 + 0.08 * Math.sin(x * 9 + z * 7) + 0.06 * Math.sin(y * 11);
    p.setXYZ(i, x * k, (y * 0.78 + 0.36) * k, z * k);
    const t = (y + 0.55) / 1.1;
    const shade = 0.62 + 0.38 * t;
    col.push(shade, shade, shade);
  }
  geo.computeVertexNormals();
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const g = new THREE.InstancedBufferGeometry().copy(geo as unknown as THREE.InstancedBufferGeometry);
  g.instanceCount = count;
  const off = new Float32Array(count * 4), tint = new Float32Array(count * 3);
  const greens = (o.greens ?? [0x5f9e48, 0x76ad52, 0x8fbc5a, 0x4f8f4a]).map((c) => new THREE.Color(c));
  const blooms = (o.blooms ?? [0xf48fb1, 0xf39a6b, 0xf6c94c]).map((c) => new THREE.Color(c));
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1;
    const d = Math.pow(Math.random(), 1.6) * (typeof o.depth === 'number' ? o.depth : 7);
    const inner = o.inner ? o.inner[side < 0 ? 0 : 1] + 0.55 : 5.7;
    off.set([side * (ROAD_W / 2 + inner + d), Math.random() * len, 0.55 + Math.random() * 0.95, Math.random() * 6.28], i * 4);
    const c = Math.random() < (o.bloomRate ?? 0.12) ? blooms[(Math.random() * blooms.length) | 0] : greens[(Math.random() * greens.length) | 0];
    tint.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4));
  g.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
  const uniforms = { uScroll: { value: 0 }, uTime: { value: 0 }, uLen: { value: len } };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.userData.curved = true;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, { uBend: BEND, uHill: HILL });
    sh.vertexShader = 'uniform vec2 uBend; uniform vec3 uHill; uniform float uScroll; uniform float uTime; uniform float uLen; attribute vec4 aOff; attribute vec3 aTint; varying vec3 vTint;\n' + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `
        vec3 objectNormal = normal;
        { float cr = cos(aOff.w), sr = sin(aOff.w); objectNormal.xz = mat2(cr, -sr, sr, cr) * objectNormal.xz; }`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = position;
        float cr = cos(aOff.w), sr = sin(aOff.w);
        transformed.xz = mat2(cr, -sr, sr, cr) * transformed.xz;
        transformed *= aOff.z;
        float zz0 = mod(aOff.y + uScroll, uLen) - (uLen - 16.0);
        transformed.x += sin(uTime * 1.2 + aOff.y) * 0.03 * max(transformed.y, 0.0);
        transformed += vec3(aOff.x, 0.0, zz0);
        vTint = aTint;`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n' + CURVE_GLSL);
    sh.fragmentShader = 'varying vec3 vTint;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= vTint;');
  };
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.userData.noShadow = true;
  return { mesh, uniforms };
}

/** Clears depth (to the far plane) over the jump's gap, painting the warm haze far below. */
const HOLE_MAT = new THREE.ShaderMaterial({
  uniforms: { uBend: BEND, uHill: HILL, uFog: { value: new THREE.Color(...R.A.away).lerp(new THREE.Color(...R.A.sun), 0.25) }, uDeep: { value: new THREE.Vector3(...PAL.deep) } },
  vertexShader: 'uniform vec2 uBend; uniform vec3 uHill; varying float vDist; void main(){ vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); vDist = -mvPosition.z; ' + CURVE_GLSL + ' }',
  // Fogged like the world: far away the gap melts into the haze (no hard line on the horizon).
  fragmentShader: 'uniform vec3 uFog; uniform vec3 uDeep; varying float vDist; void main(){ float f = smoothstep(30.0, 120.0, vDist); gl_FragColor = vec4(mix(uDeep, uFog, f), 1.0); gl_FragDepth = 1.0; }',
  depthFunc: THREE.AlwaysDepth,
  depthWrite: true,
});

/**
 * Sun shafts: bright pixels smeared toward the sun's place on screen, added back in warm gold.
 * Cheap (one pass, 20 taps) and only where the frame is bright, so it reads as golden-hour air.
 */
const RaysShader = {
  uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.8) }, uAmt: { value: 0 }, uAspect: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 uSun; uniform float uAmt; uniform float uAspect; varying vec2 vUv;
    void main(){
      vec4 base = texture2D(tDiffuse, vUv);
      if (uAmt <= 0.001) { gl_FragColor = base; return; }
      vec2 dir = (uSun - vUv) / 12.0 * 0.85;
      vec2 p = vUv; float acc = 0.0, w = 1.0;
      for (int i = 0; i < 12; i++) {
        p += dir;
        vec3 c = texture2D(tDiffuse, clamp(p, 0.0, 1.0)).rgb;
        acc += smoothstep(0.9, 1.0, dot(c, vec3(0.33))) * w;
        w *= 0.89;
      }
      acc /= 6.0;
      vec2 dd = (vUv - uSun) * vec2(uAspect, 1.0);
      float glow = exp(-dot(dd, dd) * 7.0);
      base.rgb += vec3(1.0, 0.72, 0.42) * (acc * 0.1 + glow * 0.035) * uAmt * (1.0 - smoothstep(0.55, 0.95, dot(base.rgb, vec3(0.33))));
      gl_FragColor = base;
    }`,
};

/**
 * Forest river: ripples, glints, a foam line at the bank and the far shore mirrored in it.
 * With REFLECT it samples a real mirror render (three's Reflector); without, it fakes the mirror
 * from the sky colours (phones on the lighter quality tiers).
 */
const WATER_VS = `uniform mat4 textureMatrix; uniform vec2 uBend; uniform vec3 uHill;
varying vec4 vUv; varying vec3 vW; varying float vDist;
void main(){
  vUv = textureMatrix * vec4(position, 1.0);
  vW = (modelMatrix * vec4(position, 1.0)).xyz;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vDist = -mvPosition.z;
  ${CURVE_GLSL}
}`;
const WATER_FS = `uniform sampler2D tDiffuse; uniform vec3 color; uniform float uTime; uniform float uScroll; uniform vec3 uFog; uniform vec2 uFogR;
varying vec4 vUv; varying vec3 vW; varying float vDist;
${R.NOISE}
${R.SKY_GLSL}
${R.CAUSTIC}
float wave(vec2 p){ float t = uTime;
  return rNoise(p * vec2(0.9, 0.55) + vec2(t * 0.25, t * 0.75)) * 0.55 + rNoise(p * vec2(2.3, 1.5) + vec2(-t * 0.4, t * 1.3)) * 0.3 + rNoise(p * vec2(6.0, 4.0) + vec2(t * 0.6, t * 2.1)) * 0.15; }
void main(){
  vec2 p = vec2(vW.x, vW.z - uScroll);
  float off = vW.x - ${RIVER_X0.toFixed(2)};
  // Ripple normal from the wave height; it calms with distance so the far water stays a clean mirror.
  float e = 0.07 + vDist * 0.004, h = wave(p);
  float calm = 1.0 / (1.0 + vDist * 0.035);
  vec3 n = normalize(vec3((h - wave(p + vec2(e, 0.0))) / e * 0.34 * calm, 1.0, (h - wave(p + vec2(0.0, e))) / e * 0.34 * calm));
  vec3 V = normalize(vW - cameraPosition);
  vec3 rd = reflect(V, n); rd.y = abs(rd.y) + 0.01;
  vec3 sky = skyCol(rd);
  vec3 refl;
  #ifdef REFLECT
    vec4 uv = vUv;
    uv.xy += n.xz * 0.11 * uv.w;
    refl = texture2DProj(tDiffuse, uv).rgb;
  #else
    // No mirror pass: the photographed sky, with the far bank's tree line standing in it.
    float edge = 0.2 + 0.1 * rNoise(vec2(vW.z * 0.22 - uScroll * 0.22, 3.0)) + 0.05 * rNoise(vec2((vW.z - uScroll) * 0.9, 9.0));
    float line = smoothstep(edge + 0.04, edge - 0.04, rd.y / max(0.25, abs(rd.x) + abs(rd.z) * 0.35));
    refl = mix(sky, vec3(0.035, 0.06, 0.025) * (0.7 + 0.8 * rNoise(vec2((vW.z - uScroll) * 0.6, rd.y * 20.0))), line * 0.9);
  #endif
  float fres = 0.04 + 0.96 * pow(1.0 - clamp(dot(-V, n), 0.0, 1.0), 4.0);
  // Clear at the edge (stones show through), bottle-green in the middle.
  vec3 bed = mix(vec3(0.17, 0.13, 0.07), vec3(0.08, 0.1, 0.05), rFbm(p * 1.7)) ;
  bed += vec3(0.42, 0.46, 0.24) * caustic(p * 1.3 + n.xz * 0.5, uTime) * calm; // sunlight netted on the stones
  vec3 deep = vec3(0.012, 0.055, 0.045);
  vec3 body = mix(bed, deep, smoothstep(0.0, 3.4, off));
  vec3 col = mix(body, refl, clamp(fres * 1.15, 0.12, 0.96));
  // Sun glitter: sharp sparkles on the facets that face it.
  float g = pow(max(dot(rd, normalize(vec3(${SUN_DIR.x.toFixed(3)}, 0.3, ${SUN_DIR.z.toFixed(3)}))), 0.0), 160.0);
  col += vec3(1.0, 0.82, 0.5) * g * 5.0;
  // Broken foam where it meets the bank, and streaks on the current.
  float foam = smoothstep(0.55, 0.0, off - 0.25 * h) * smoothstep(0.42, 0.62, rFbm(p * 3.0 + vec2(0.0, uTime * 0.8)));
  foam += smoothstep(0.7, 0.86, rNoise(vec2(p.x * 1.6, p.y * 0.22 + uTime * 0.5))) * 0.22 * calm;
  col = mix(col, vec3(0.75, 0.8, 0.76), clamp(foam, 0.0, 0.8));
  gl_FragColor = vec4(mix(col, uFog, smoothstep(uFogR.x, uFogR.y, vDist) * 0.9), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
function riverWater() {
  const uniforms = {
    uTime: { value: 0 },
    uScroll: { value: 0 },
    uFog: { value: new THREE.Color(FOG) },
    uFogR: { value: new THREE.Vector2(PAL.fogNear, PAL.fogFar) },
    uSky: R.SKY,
    uBend: BEND,
    uHill: HILL,
  };
  const geo = () => new THREE.PlaneGeometry(RIVER_W + 3, 300, 1, 100); // 3 m tucked under the far bank (no seam)
  const place = (m: THREE.Mesh) => {
    m.rotation.x = -Math.PI / 2;
    m.position.set(RIVER_X0 + (RIVER_W + 3) / 2, -0.06, -130);
    m.renderOrder = -2;
    m.userData.noShadow = true;
    m.frustumCulled = false;
  };
  const fake = new THREE.Mesh(geo(), new THREE.ShaderMaterial({ uniforms: { ...uniforms, tDiffuse: { value: null }, textureMatrix: { value: new THREE.Matrix4() }, color: { value: new THREE.Color() } }, vertexShader: WATER_VS, fragmentShader: WATER_FS }));
  place(fake);
  // Real reflections: a mirror render of the scene (minus grass and particles, on layer 1) at low res.
  const real = new Reflector(geo(), {
    textureWidth: MOBILE ? 512 : 1024,
    textureHeight: MOBILE ? 288 : 576,
    clipBias: 0.003,
    multisample: 0,
    shader: { name: 'RiverShader', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } }, vertexShader: WATER_VS, fragmentShader: '#define REFLECT\n' + WATER_FS },
  });
  Object.assign((real.material as THREE.ShaderMaterial).uniforms, uniforms);
  place(real);
  fake.visible = false; // desktop starts on the real mirror; applyQuality() swaps them on phones
  return { real, fake, uniforms };
}

/** Forest fireflies: soft blinking glows drifting over the trail and the river (one draw). */
function fireflies(count: number, len: number) {
  const pos = new Float32Array(count * 3), ph = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos.set([rand(-(ROAD_W / 2 + 12), RIVER_X0 + RIVER_W - 3), rand(0.4, 3.4), Math.random() * len], i * 3);
    ph[i] = Math.random();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
  const uniforms = { uTime: { value: 0 }, uScroll: { value: 0 }, uLen: { value: len }, uPR: { value: 1 }, uBend: BEND, uHill: HILL };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime; uniform float uScroll; uniform float uLen; uniform float uPR; uniform vec2 uBend; uniform vec3 uHill; attribute float aPhase; varying float vBlink;
      void main(){
        vec3 p = position;
        p.z = mod(p.z + uScroll, uLen) - (uLen - 12.0);
        p.x += sin(uTime * 0.6 + aPhase * 6.0) * 0.7;
        p.y += sin(uTime * 0.9 + aPhase * 4.0) * 0.35;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        vBlink = 0.25 + 0.75 * pow(0.5 + 0.5 * sin(uTime * 2.2 + aPhase * 30.0), 3.0);
        gl_PointSize = 0.2 * uPR * 620.0 / max(1.0, -mvPosition.z);
        ${CURVE_GLSL}
      }`,
    fragmentShader: `varying float vBlink; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vec3(0.85, 1.0, 0.5) * (0.6 + a), a * vBlink); }`,
  });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  points.userData.noShadow = true;
  return { points, uniforms };
}

export class World {
  clayFx = CLAY_FX;
  /** Forest river (real mirror + cheap fallback), fireflies, the desert's sandworm. */
  private water?: ReturnType<typeof riverWater>;
  /** Forest/desert: the realistic, instanced roadside (photo-scanned assets). */
  private nature?: Scatter;
  private dunes?: Dunes;
  /** Metres per texture tile along the run (road, verges): how fast each scrolls. */
  private roadTile = 10;
  private sideTile = 4;
  private flies?: ReturnType<typeof fireflies>;
  private worm?: Sandworm;
  /** Called when the sandworm breaks the surface (distance in metres), for sound and a nudge. */
  onWorm?: (distance: number) => void;
  private fnoGlow?: THREE.MeshBasicMaterial;
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, 1, 0.1, 400);
  private kip: SheetSprite;
  private melt: SheetSprite;
  private meltLight = new THREE.PointLight(0xa970ff, 0, 14, 1.6);
  private kipShadow: THREE.Mesh;
  private kip3d?: Kip3D;
  private kip3dHurt = false;
  private roadTex: THREE.Texture;
  private sideTex: THREE.Texture;
  private props: THREE.Object3D[] = [];
  private overhead: THREE.Object3D[] = [];
  private ents = new Map<number, THREE.Object3D>();
  private pools: Record<string, THREE.Object3D[]> = {};
  private motes = new Motes();
  private lens!: LensPass;
  private sparkMat: THREE.SpriteMaterial;
  private shake = 0;
  /** Run intro: 0 = camera in front of Kip, 1 = behind him (normal play). */
  intro = 1;
  private kipFront!: THREE.Sprite;
  private kipBackW = 1;
  /** 0..1 whip-pan blur during the run-intro swing. */
  private whip = 0;
  private composer!: EffectComposer;
  private bloom!: UnrealBloomPass;
  private grade!: ShaderPass;
  private rays!: ShaderPass;
  private sunV = new THREE.Vector3();
  private speedPass!: ShaderPass;
  private petals!: THREE.Points;
  private snow: THREE.Points | null = null;
  private fauna!: R.Fauna;
  private shafts?: THREE.Mesh;
  private roadNor?: THREE.Texture;
  /** Set pieces placed along the journey, by road distance from the start. */
  private placed: { at: number; obj: THREE.Object3D; animate?: (t: number) => void; len: number; side: number }[] = [];
  private plan: { at: number; side?: number; half?: number; make: () => { obj: THREE.Object3D; animate?: (t: number) => void; len: number; side: number } }[] = [];
  private travelled = 0;
  private kerbTex!: THREE.CanvasTexture;
  private grass!: ReturnType<typeof grassField>;
  private bushes!: ReturnType<typeof bushField>;
  private startLine!: THREE.Mesh;
  private train?: THREE.Mesh;
  private halo = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.35, 40), new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.9, depthWrite: false }));
  private mats = {
    coin: new THREE.MeshStandardMaterial({ color: 0xffd65a, metalness: 0.8, roughness: 0.3, emissive: 0xffb000, emissiveIntensity: 0.16, envMapIntensity: 2.6 }),
    coinEdge: new THREE.MeshStandardMaterial({ color: 0xe8a800, metalness: 0.1, roughness: 0.4, emissive: 0x8a5a00, emissiveIntensity: 0.5 }),
    gate: new THREE.MeshStandardMaterial({ color: 0x22b573, roughness: 0.5 }),
    gateGlow: new THREE.MeshBasicMaterial({ color: 0x5df2a8, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    wood: new THREE.MeshStandardMaterial({ color: 0x9b6a3f, roughness: 0.8 }),
    red: new THREE.MeshStandardMaterial({ color: 0xe23c3c, roughness: 0.6 }),
    white: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2b2b33, roughness: 0.7 }),
    tank: new THREE.MeshStandardMaterial({ color: 0x1f2328, roughness: 0.6 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x3f9b4d, roughness: 0.9, flatShading: true }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x7a5233, roughness: 0.9 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0x444a55, roughness: 0.5 }),
    bulb: new THREE.MeshBasicMaterial({ color: 0xfff1b8 }),
    skin: new THREE.MeshStandardMaterial({ color: 0x9a6a4a, roughness: 0.8 }),
    pink: new THREE.MeshStandardMaterial({ color: 0xf48fb1, roughness: 0.85, flatShading: true }),
    pink2: new THREE.MeshStandardMaterial({ color: 0xe86aa0, roughness: 0.85, flatShading: true }),
    autoGreen: new THREE.MeshStandardMaterial({ color: 0x1f8a5f, roughness: 0.4, metalness: 0.1 }),
    autoYellow: new THREE.MeshStandardMaterial({ color: 0xffcc2e, roughness: 0.45 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x9fd3e8, roughness: 0.1, transparent: true, opacity: 0.5 }),
    cow: new THREE.MeshStandardMaterial({ color: 0xefe6da, roughness: 0.9 }),
    concrete: new THREE.MeshStandardMaterial({ color: 0xb3aaa0, roughness: 0.9 }),
    rail: new THREE.MeshStandardMaterial({ color: 0x3b3f4a, roughness: 0.6, metalness: 0.3 }),
    wire: new THREE.LineBasicMaterial({ color: 0x2b2633 }),
    shutter: new THREE.MeshStandardMaterial({ color: 0x8f97a3, roughness: 0.5, metalness: 0.4 }),
  };
  private signs = {
    invest: signTexture('INVEST ↑', '#148a55', '#ffffff'),
    sale: signTexture('SALE 70% OFF!', '#e23c3c', '#fff36b'),
    fee: signTexture('FEE ₹', '#ffffff', '#e23c3c', 256, 96),
  };
  private bars = canvasTexture(256, 32, (g) => {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? '#ffffff' : '#e23c3c';
      g.beginPath();
      g.moveTo(i * 32, 0);
      g.lineTo(i * 32 + 32, 0);
      g.lineTo(i * 32 + 16, 32);
      g.lineTo(i * 32 - 16, 32);
      g.fill();
    }
  });

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = PAL.exposure;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const s = this.scene;
    // Sky: a real photographed HDR sky, which also lights the whole scene.
    const sky = R.buildSky(this.renderer, s);
    s.fog = new THREE.Fog(FOG, PAL.fogNear, PAL.fogFar);

    s.add(new THREE.HemisphereLight(PAL.hemiSky, PAL.hemiGround, PAL.hemi * 0.28));
    // Warm fill from behind the camera, so Kip and the street fronts aren't flat against the low sun.
    const fill = new THREE.DirectionalLight(PAL.fill, 0.35);
    fill.position.set(6, 8, 18);
    s.add(fill);
    const sun = new THREE.DirectionalLight(PAL.sun, PAL.sunI);
    if (DESERT) sun.position.set(-26, 16, -28); // low and from the side: long shadows, dark slip faces
    else sun.position.set(-14, 16, -22);
    sun.target.position.set(0, 0, -6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 30, bottom: -30, near: 1, far: 90 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 3;
    s.add(sun, sun.target);
    s.add(this.meltLight);

    // Road, with lane dashes that scroll.
    this.roadTex = canvasTexture(512, 512, (g) => {
      if (!CITY) return B.paintRoad(WORLD as 'forest' | 'desert', g, ROAD_W / LANE_W);
      g.fillStyle = '#6b6f78';
      g.fillRect(0, 0, 512, 512);
      // Fine asphalt grain and two faint worn tyre tracks per lane: reads as a real surface, stays clean.
      for (let i = 0; i < 9000; i++) {
        const v = Math.random();
        g.fillStyle = v < 0.5 ? 'rgba(40,42,50,0.10)' : 'rgba(170,172,180,0.10)';
        g.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 2, 1 + Math.random() * 2);
      }
      const ln = 512 / (ROAD_W / LANE_W);
      g.fillStyle = 'rgba(40,40,48,0.07)';
      for (let k = -1; k <= 1; k++) for (const o of [-0.22, 0.22]) g.fillRect(256 + k * ln + o * ln - 9, 0, 18, 512);
      g.fillStyle = 'rgba(255,255,255,0.92)';
      const lane = 512 / (ROAD_W / LANE_W);
      for (const x of [256 - lane / 2, 256 + lane / 2]) for (let y = 0; y < 512; y += 128) g.fillRect(x - 5, y + 20, 10, 70);
    });
    this.roadTex.wrapT = THREE.RepeatWrapping;
    this.roadTex.repeat.set(1, 30);
    if (CITY && R.KIT.road) this.paintStreet();
    const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, 300, 1, 150), new THREE.MeshStandardMaterial({ map: this.roadTex, roughness: 0.95 }));
    if (CITY && R.KIT.road) {
      const rm = road.material as THREE.MeshStandardMaterial;
      const nor = R.KIT.road.normal.clone();
      nor.repeat.set(3, 90);
      this.roadNor = nor;
      rm.normalMap = nor;
      rm.normalScale.set(0.9, 0.9);
      R.wetRoad(rm);
    }
    road.rotation.x = -Math.PI / 2;
    road.position.z = -130;
    road.receiveShadow = true;
    road.renderOrder = -2;
    s.add(road);

    // Pavements either side.
    this.sideTex = canvasTexture(128, 128, (g) => {
      if (!CITY) return B.paintVerge(WORLD as 'forest' | 'desert', g);
      g.fillStyle = '#c9b3a0';
      g.fillRect(0, 0, 128, 128);
      g.strokeStyle = '#bea793';
      g.lineWidth = 2;
      for (let i = 0; i <= 128; i += 64) {
        g.beginPath();
        g.moveTo(0, i);
        g.lineTo(128, i);
        g.stroke();
        g.beginPath();
        g.moveTo(i, 0);
        g.lineTo(i, 128);
        g.stroke();
      }
    });
    this.sideTex.wrapS = this.sideTex.wrapT = THREE.RepeatWrapping;
    this.sideTex.repeat.set(2, 75);
    const verges: THREE.Mesh[] = [];
    for (const side of [-1, 1]) {
      const pave = new THREE.Mesh(new THREE.BoxGeometry(5, 0.25, 300, 1, 1, 150), new THREE.MeshStandardMaterial({ map: this.sideTex, roughness: 0.9 }));
      pave.position.set(side * (ROAD_W / 2 + 2.5), 0.12, -130);
      if (FOREST && side > 0) {
        pave.scale.x = 0.5; // the river runs close by: a narrow bank
        pave.position.x = ROAD_W / 2 + 1.25;
      }
      if (CITY && R.KIT.pave) {
        const pm = pave.material as THREE.MeshStandardMaterial;
        const map = R.KIT.pave.map.clone(), nor = R.KIT.pave.normal.clone();
        for (const x of [map, nor]) {
          x.repeat.set(2, 120);
          x.offset = this.sideTex.offset;
          x.anisotropy = 4;
        }
        this.sideTile = 2.5;
        Object.assign(pm, { map, normalMap: nor, color: new THREE.Color(1.5, 1.42, 1.36) });
        R.wetRoad(pm, 0.55);
      }
      pave.receiveShadow = true;
      pave.renderOrder = -2;
      s.add(pave);
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 300, DESERT ? 26 : 1, 150), new THREE.MeshStandardMaterial({ color: PAL.ground, roughness: 0.95 }));
      ground.rotation.x = -Math.PI / 2;
      ground.position.set(FOREST && side > 0 ? RIVER_X0 + RIVER_W + 30 : side * (ROAD_W / 2 + 34), 0.01, -130); // forest: the far shore, past the river
      ground.renderOrder = -2;
      s.add(ground);
      verges.push(pave, ground);
    }

    // Yellow-and-black kerbs.
    this.kerbTex = canvasTexture(64, 128, (g) => {
      if (!CITY) return B.paintEdge(WORLD as 'forest' | 'desert', g);
      g.fillStyle = '#f2c230';
      g.fillRect(0, 0, 64, 128);
      g.fillStyle = '#1f2328';
      g.fillRect(0, 0, 64, 64);
    });
    this.kerbTex.wrapT = THREE.RepeatWrapping;
    this.kerbTex.repeat.set(1, 120);
    // The box's side faces run their texture the wrong way round: turn it to follow the road.
    const kerbGeo = new THREE.BoxGeometry(0.35, 0.32, 300, 1, 1, 150);
    const ku = kerbGeo.attributes.uv as THREE.BufferAttribute, kn = kerbGeo.attributes.normal;
    for (let i = 0; i < ku.count; i++) {
      const nx = kn.getX(i), u = ku.getX(i);
      if (Math.abs(nx) > 0.5) ku.setXY(i, ku.getY(i), nx > 0 ? u : 1 - u);
    }
    for (const side of [-1, 1]) {
      const kerb = new THREE.Mesh(kerbGeo, new THREE.MeshStandardMaterial({ map: this.kerbTex, roughness: 0.7 }));
      kerb.position.set(side * (ROAD_W / 2 + 0.1), 0.16, -130);
      kerb.receiveShadow = true;
      kerb.renderOrder = -2;
      kerb.visible = CITY || FOREST || !NATURE; // a realistic trail has no painted kerb
      if (FOREST && NATURE) {
        // The causeway's low edge of mossy blocks.
        const b = NATURE.ground.block!;
        const bm = kerb.material as THREE.MeshStandardMaterial;
        const map = b.map.clone(), nor = b.normal.clone();
        for (const x of [map, nor]) {
          x.repeat.set(0.25, 120);
          x.offset = this.kerbTex.offset;
        }
        Object.assign(bm, { map, normalMap: nor, roughness: 0.95, color: new THREE.Color(0xc4d2ac) });
        kerb.scale.set(1.5, 1.35, 1);
      }
      s.add(kerb);
    }
    if (!CITY && NATURE) this.realGround(road, verges);
    if (DESERT && NATURE) {
      // One piece of country from the trail's edge to the skyline replaces the flat strips.
      for (const v of verges) v.visible = false;
      const tex = NATURE.ground.trail;
      this.dunes = new Dunes(tex);
      s.add(this.dunes.group);
      const old = road.material as THREE.MeshStandardMaterial;
      road.material = trailSand({ map: old.map!, normal: old.normalMap! });
    }
    verges.forEach((v, i) => {
      const m = v.material as THREE.MeshStandardMaterial;
      if (FOREST) R.variedGround(m, i % 2 ? [0.2, 0.5, 0.15] : [0.34, 0.6, 0.22], i % 2 ? [0.32, 0.86, 0.22] : [0.5, 1.0, 0.3], 'moss');
      if (CITY && i % 2 === 1) R.variedGround(m, [0.5, 0.46, 0.34], [0.62, 0.72, 0.4], 'lot');
      if (DESERT) R.variedGround(m, [1.0, 0.9, 0.78], [1.14, 1.04, 0.92], 'dune', i % 2 === 1);
    });
    if (FOREST) R.causeway(road.material as THREE.MeshStandardMaterial, ROAD_W / 2);
    if (DESERT && !NATURE) R.variedGround(road.material as THREE.MeshStandardMaterial, [0.92, 0.86, 0.8], [1.12, 1.06, 1.0], 'trail');
    // Sharp lane lines and tiles far down the road (cheap, big win at grazing angles).
    const aniso = Math.min(this.renderer.capabilities.getMaxAnisotropy(), MOBILE ? 4 : 8);
    for (const t of [this.roadTex, this.sideTex, this.kerbTex]) t.anisotropy = aniso;
    // Roadside grass.
    // Forest: lush undergrowth (on the far shore across the river too); desert: sparse dry tufts.
    const farShore = RIVER_X0 - ROAD_W / 2 + RIVER_W + 0.6;
    this.grass = FOREST
      ? grassField(MOBILE ? 8000 : 15000, 120, { inner: [0.25, 0.25], depth: [9, 2.2], base: 0x0f3309, tip: 0x74c22e, bloomRate: 0.03, h: [0.3, 0.75], blades: 7 })
      : DESERT
        ? grassField(MOBILE ? 420 : 800, 130, { inner: [0.5, 0.5], depth: 14, base: 0x9c8444, tip: 0xe0c67c, bloomRate: 0, h: [0.35, 0.8], blades: 14, clump: true, patches: 34 })
        : grassField(MOBILE ? 4000 : 8000, 160, { base: 0x2c4018, tip: 0x8fa850, h: [0.22, 0.5], blades: 6 });
    this.grass.mesh.renderOrder = -2;
    s.add(this.grass.mesh);
    this.bushes = FOREST
      ? bushField(MOBILE ? 220 : 420, 230, { inner: [5.15, farShore], depth: 10, greens: [0x2f6b3a, 0x3d7f3f, 0x4f8f4a, 0x2a5e45], blooms: [0xf3b6c8, 0xffe08a, 0xc9a0ff], bloomRate: 0.06 })
      : DESERT
        ? bushField(MOBILE ? 50 : 90, 230, { depth: 8, greens: [0x9a8a5a, 0x8a7a4a, 0xa89a6a, 0x7a8a5a], blooms: [0xf48fb1], bloomRate: 0.04 })
        : bushField(MOBILE ? 150 : 280, 230);
    if (FOREST) {
      this.water = riverWater();
      s.add(this.water.real, this.water.fake);
    }
    this.bushes.mesh.renderOrder = -2;
    this.bushes.mesh.visible = CITY || !NATURE; // real shrubs replace the clay ones
    s.add(this.bushes.mesh);

    // Chequered start line (scrolls away once the run begins).
    const checks = canvasTexture(256, 64, (g) => {
      for (let y = 0; y < 2; y++) for (let x = 0; x < 8; x++) {
        g.fillStyle = (x + y) % 2 ? '#1f2328' : '#f4f1ea';
        g.fillRect(x * 32, y * 32, 32, 32);
      }
    });
    this.startLine = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, 1.6), new THREE.MeshStandardMaterial({ map: checks, roughness: 0.8 }));
    this.startLine.rotation.x = -Math.PI / 2;
    this.startLine.position.set(0, 0.02, -3);
    s.add(this.startLine);

    // Elevated Metro line along the right, with a train gliding past now and then.
    if (CITY) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.2, 300, 1, 1, 100), this.mats.concrete);
    beam.position.set(ROAD_W / 2 + 13, 9, -130);
    s.add(beam);
    const trainTex = canvasTexture(512, 64, (g) => {
      g.fillStyle = '#f4f1ea';
      g.fillRect(0, 0, 512, 64);
      g.fillStyle = '#7b3fa0';
      g.fillRect(0, 44, 512, 8);
      g.fillStyle = '#2b3446';
      for (let x = 10; x < 512; x += 42) g.fillRect(x, 12, 30, 22);
    });
    trainTex.wrapS = THREE.RepeatWrapping;
    trainTex.repeat.set(3, 1);
    this.train = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.6, 60), [this.mats.white, this.mats.white, this.mats.white, this.mats.white, new THREE.MeshStandardMaterial({ map: trainTex }), new THREE.MeshStandardMaterial({ map: trainTex })]);
    this.train.rotation.y = 0;
    const sideTex = new THREE.MeshStandardMaterial({ map: trainTex });
    (this.train.material as THREE.Material[])[0] = sideTex;
    (this.train.material as THREE.Material[])[1] = sideTex;
    this.train.position.set(ROAD_W / 2 + 13, 11.2, -220);
    s.add(this.train);
    }

    // Distant skyline: domes and towers against the sunset.
    const skyline = R.buildHorizon();
    s.add(skyline, mountains(MOBILE));

    // Street: buildings, lamps and trees on both sides, bunting overhead; all recycled as you run.
    const clayRoadside = CITY || !NATURE;
    for (let i = 0; i < SIDE_COUNT; i++) {
      if (clayRoadside) for (const side of [-1, 1]) {
        const b = this.scenery(side);
        b.position.z = -i * SEG - rand(0, 3);
        this.props.push(b);
        s.add(b);
      }
      if (FOREST && clayRoadside) {
        // A second, deeper row of giants on the forest side: dense woods, not a single avenue.
        const t = B.giantTree(-1, ROAD_W);
        t.position.x -= rand(7, 14);
        t.position.z = -i * SEG - rand(4, 7);
        this.props.push(t);
        s.add(t);
      }
      if (clayRoadside && i % (CITY ? 3 : 2) === 0) {
        for (const side of [-1, 1]) {
          const p = this.kerbProp(side);
          p.position.z = -i * SEG - SEG / 2;
          this.props.push(p);
          s.add(p);
        }
      }
      if (CITY && i % 2 === 0) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 8.4, 1.4), this.mats.concrete);
        pillar.position.set(ROAD_W / 2 + 13, 4.2, -i * SEG);
        this.props.push(pillar);
        s.add(pillar);
      }
      if (clayRoadside && i % 6 === 2) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const p = CITY ? this.parked(side) : FOREST ? B.forestCritter(side, ROAD_W) : B.desertCritter(side, ROAD_W);
        p.position.z = -i * SEG - 3;
        this.props.push(p);
        s.add(p);
      }
      if (i % (FOREST ? 5 : 8) === 1 && (clayRoadside || DESERT)) {
        const bunting = CITY ? this.bunting() : FOREST ? B.bough(ROAD_W) : B.windFlags(ROAD_W);
        bunting.position.z = -i * SEG;
        this.overhead.push(bunting);
        s.add(bunting);
      }
    }

    if (!clayRoadside && NATURE) {
      adoptCacti();
      if (DESERT) adoptSandstone(T.junglePlants().palm);
      if (FOREST) {
        adoptJungle(T.junglePlants());
        if (NATURE.puffs) Object.assign(NATURE.models, jungle(NATURE.puffs, NATURE.ground.bark!));
        // Ruins of the lost temple stand all along the causeway.
        for (let i = 0; i < SIDE_COUNT; i++) for (const side of [-1, 1]) {
          if (side > 0 && i % 2) continue;
          const p = T.templeProp(side, ROAD_W, side > 0 ? i / 2 : i);
          p.position.z = -i * SEG - (side > 0 ? 6 : rand(0, 3));
          this.props.push(p);
          s.add(p);
        }
      }
      this.nature = new Scatter(NATURE, natureLayers(WORLD as Wild, ROAD_W, { x0: RIVER_X0, w: RIVER_W }), LOW_END ? 0.55 : MOBILE ? 0.8 : 1);
      prepare(this.nature.group);
      s.add(this.nature.group);
    }

    // Kip (running, from behind) and The Melt (chasing).
    this.kip = new SheetSprite(`kip_run_sheet.webp?v=${__BUILD__}`, 6, 3, 18, 22, 1.75, 268 / 360);
    litSprite(this.kip.sprite.material, 6, 3);
    depthTwin(this.kip.sprite);
    s.add(this.kip.sprite, this.motes.points);
    this.kipBackW = this.kip.sprite.scale.x;
    this.kipH = this.kip.sprite.scale.y;
    if (KIP3D) {
      this.kip3d = new Kip3D(1.45);
      s.add(this.kip3d.root);
    }
    const front = new THREE.TextureLoader().load('kip_front.webp');
    front.colorSpace = THREE.SRGBColorSpace;
    this.kipFront = new THREE.Sprite(new THREE.SpriteMaterial({ map: front, transparent: true, depthWrite: false }));
    litSprite(this.kipFront.material, 1, 1);
    this.kipFront.center.set(0.5, 0);
    this.kipFront.scale.set(1.75 * (242 / 354), 1.75, 1);
    this.kipFront.visible = false;
    depthTwin(this.kipFront);
    s.add(this.kipFront);
    this.kipShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 24),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }),
    );
    this.kipShadow.rotation.x = -Math.PI / 2;
    this.kipShadow.position.y = 0.02;
    s.add(this.kipShadow);
    this.melt = new SheetSprite(`melt_chase_sheet.webp?v=${__BUILD__}`, 6, 4, 24, 12, 2.6, 1.595);
    this.melt.sprite.material.opacity = 0.95;
    const m = this.melt.sprite, sink = [softFoot(m.material, m, 4), softFoot(depthTwin(m), m, 4)];
    m.onBeforeRender = () => sink.forEach((f) => f());
    s.add(this.melt.sprite);

    const dot = canvasTexture(64, 64, (g) => {
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, 'rgba(255,255,255,1)');
      r.addColorStop(0.35, 'rgba(255,255,255,0.7)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 64);
    });
    // Blossom petals drifting across the street.
    const petalTex = canvasTexture(32, 32, (g) => {
      if (DESERT) {
        // Wind-blown sand: soft streaks skimming low over the dunes.
        const gr = g.createLinearGradient(0, 16, 32, 16);
        gr.addColorStop(0, 'rgba(255,236,200,0)');
        gr.addColorStop(0.5, 'rgba(255,236,200,0.85)');
        gr.addColorStop(1, 'rgba(255,236,200,0)');
        g.fillStyle = gr;
        g.fillRect(0, 14, 32, 4);
        return;
      }
      g.fillStyle = FOREST ? '#8fc04a' : '#ffb3cf'; // falling leaves in the forest
      g.beginPath();
      g.ellipse(16, 16, 12, 7, 0.6, 0, Math.PI * 2);
      g.fill();
    });
    const N = MOBILE ? 140 : 260;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) pos.set([rand(-16, 16), DESERT ? rand(0.2, 2.5) : rand(0.3, 9), rand(-70, 8)], i * 3);
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.petals = new THREE.Points(pg, new THREE.PointsMaterial({ map: petalTex, size: DESERT ? 0.45 : 0.32, transparent: true, depthWrite: false, alphaTest: DESERT ? 0 : 0.1, opacity: DESERT ? 0.13 : 1 }));
    if (FOREST) {
      this.flies = fireflies(MOBILE ? 110 : 220, 140);
      s.add(this.flies.points);
    }
    if (DESERT) {
      this.worm = new Sandworm();
      this.worm.blocked = () => this.placed.some((p) => p.side >= 2 && p.obj.position.z > -185 && p.obj.position.z < -40);
      this.worm.onBreach = (d) => {
        if (d < 170) this.nudge(0.14);
        this.onWorm?.(d);
      };
      s.add(this.worm.group);
      if (new URLSearchParams(location.search).has('worm')) this.worm.testSoon();
    }
    s.add(this.petals);
    if (XMAS) {
      // Soft clay-white snowflakes, big and slow near the camera, drifting in the breeze.
      const SN = MOBILE ? 1100 : 2200;
      const sp = new Float32Array(SN * 3);
      for (let i = 0; i < SN; i++) sp.set([rand(-18, 18), rand(0, 12), rand(-80, 8)], i * 3);
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
      this.snow = new THREE.Points(sg, new THREE.PointsMaterial({ map: dot, size: 0.13, color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }));
      // A flake drifting right past the lens would fill a quarter of the screen: cap its size.
      (this.snow.material as THREE.PointsMaterial).onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <fog_vertex>', 'gl_PointSize = min(gl_PointSize, 16.0);\n#include <fog_vertex>');
      };
      this.snow.userData.noShadow = true;
      s.add(this.snow);
      this.petals.visible = false;
    }

    // Life and air: animals beside the trail, birds overhead, light shafts, blowing sand.
    const cu = { uBend: BEND, uHill: HILL };
    this.fauna = new R.Fauna(ROAD_W / 2, LOW_END ? 0.5 : 1);
    s.add(this.fauna.group);
    const sky2: THREE.Object3D[] = [R.birds(DESERT ? 'soar' : 'flock', DESERT ? 7 : 26, BEND)];
    if (FOREST) {
      sky2.push(R.birds('butterfly', 16, BEND));
      this.shafts = R.lightShafts(MOBILE ? 12 : 18, CURVE_GLSL, cu, -9, 7);
      sky2.push(this.shafts);
    }
    if (DESERT) {
      this.shafts = R.sandDrift(CURVE_GLSL, cu, 34);
      sky2.push(this.shafts);
    }
    s.add(...sky2);

    prepare(s);
    for (const o of [this.grass.mesh, this.bushes.mesh, this.petals, this.snow, this.flies?.points]) o?.layers.set(1);
    this.camera.layers.enable(1);
    // The river mirror only needs what a far bank shows: sky, clouds, skyline, ground and the trees.
    // Everything else (coins, gates, props, set pieces) stays out of the second render.
    if (this.water) {
      this.camera.layers.enable(2);
      this.water.real.camera.layers.set(2);
      for (const o of [sky, ...skyline.children, ...verges]) o.layers.enable(2);
      this.nature?.group.children.forEach((m) => m.userData.reflect && m.layers.enable(2));
    }
    this.halo.rotation.x = -Math.PI / 2;
    this.halo.visible = false;
    s.add(this.halo);
    this.sparkMat = new THREE.SpriteMaterial({ map: dot, color: 0xffe27a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });

    this.planJourney();

    // Post: bloom on the bright bits (coins, gates, lamps, the sun), then a warm poster-like grade.
    // Multisampled HDR target on desktop. Not on phones: every post pass would resolve it again (4-5 ms a frame).
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: MOBILE || LOW_END ? 0 : 4 }));
    // One depth texture each: the composer's second buffer is a clone, and a cloned texture shares its
    // memory, so a pass would read the very depth it is drawing over (a black screen, on phones only).
    for (const rt of [this.composer.renderTarget1, this.composer.renderTarget2]) rt.depthTexture = new THREE.DepthTexture(4, 4);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.lens = new LensPass(this.camera);
    this.composer.addPass(this.lens);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.5, 1.0);
    this.composer.addPass(this.bloom);
    this.speedPass = new ShaderPass(SpeedShader);
    this.composer.addPass(this.speedPass);
    this.rays = new ShaderPass(RaysShader);
    this.composer.addPass(this.rays);
    this.grade = new ShaderPass(GradeShader);
    // Tone-map first, then grade the finished picture (grading raw HDR clipped every highlight).
    this.composer.addPass(new OutputPass());
    this.composer.addPass(this.grade);
    if (MOBILE) this.applyQuality();
  }

  private plannedLevels = 0;

  /** Resets the journey: set pieces are planned a level at a time, forever. */
  private planJourney() {
    for (const p of this.placed) this.scene.remove(p.obj);
    this.placed = [];
    this.plan = [];
    this.travelled = 0;
    this.plannedLevels = 0;
    this.planLevel();
    this.planLevel();
    for (const p of this.props) this.dressPlot(p);
  }

  /** One level = one district (cycling Bazaar → City → Investing): gate, landmarks, scenery. */
  private planLevel() {
    const li = this.plannedLevels++;
    const di = li % DISTRICTS.length;
    const dist = DISTRICTS[di];
    const start = li * DISTRICT_LEN;
    const at = (d: number, make: (typeof this.plan)[number]['make'], side?: number) => this.plan.push({ at: d, make, side });
    at(start + (li === 0 ? 30 : 22), () => ({ obj: CITY ? districtGate(di, ROAD_W, li + 1, hoodOf(li)) : B.worldGate(WORLD as 'forest' | 'desert', ROAD_W, WORLD_DISTRICTS[WORLD]![di], li + 1, NATURE ? () => (FOREST ? T.templePost(8.2) : naturePost(WORLD as Wild, 8.4)) : undefined), len: 2, side: 0 }));
    // Landmarks; a pair's second place stands right after the first, same side, linked by a trail.
    const lx = (k: LandmarkKind, side: number) => side * (ROAD_W / 2 + 4.2 + (k === 'crypto' || k === 'lottery' || k === 'atm' ? -1.8 : 5));
    // The wild worlds keep only the linked pairs (bank → index fund, casino → crypto, sale → loans),
    // rebuilt in their own materials, so every world gets the same slow-mo money lessons.
    const kinds = CITY ? dist.landmarks : dist.landmarks.filter((k) => (B.WILD_KINDS as string[]).includes(k));
    const solo = kinds.filter((k, j) => !(j > 0 && PAIRS[kinds[j - 1]]?.to === k)).length;
    let cursor = start + (li === 0 ? 90 : 50), prevAt = 0, prevSide = 1, slot = 0;
    kinds.forEach((k, j) => {
      const prev = j > 0 ? kinds[j - 1] : null;
      const partner = prev && PAIRS[prev]?.to === k;
      const side = partner ? prevSide : (slot + li) % 2 ? 1 : -1;
      const d = partner ? prevAt + PAIR_GAP : cursor;
      if (!partner) {
        cursor += (DISTRICT_LEN - 110) / solo;
        slot++;
      }
      at(d, () => {
        const l = CITY ? buildLandmark(k, side) : B.wildLandmark(WORLD as 'forest' | 'desert', k as B.WildKind, side);
        l.group.position.x = lx(k, side);
        return { obj: l.group, animate: l.animate, len: l.length, side };
      }, side);
      if (partner && prev) {
        const good = PAIRS[prev]!.good;
        at(d - PAIR_GAP / 2, () => {
          const link = this.pairLink(lx(prev, side), lx(k, side), good);
          link.obj.userData.cue = prev;
          return { obj: link.obj, animate: link.animate, len: 1, side: 0 };
        });
      }
      prevAt = d;
      prevSide = side;
    });
    if (CITY) {
      // Bengaluru: each half of the level is a neighbourhood, with its own sights between the money places.
      const room = (d: number, side: number, len: number) => !this.plan.some((p) => p.side !== undefined && (p.side === side || p.side === 2) && Math.abs(p.at - d) < len / 2 + (p.half ?? 9) + 2);
      const tunnel = (d: number, len: number) => di === 1 && d > start + 128 - len / 2 && d < start + 272 + len / 2;
      for (const half of [0, 1]) for (const s of hoodOf(li, half).sights) {
        const len = sightLen(s), from = start + (half ? 232 : 48), to = start + (half ? DISTRICT_LEN - 34 : 214), want = sightSide(s);
        find: for (let d = from + len / 2 - 6; d < to - len / 2 + 6; d += 4) for (const side of want ? [want] : [-1, 1]) {
          if (tunnel(d, len) || !room(d, side, len)) continue;
          this.plan.push({ at: d, side, half: len / 2, make: () => { const b = buildSight(s, side as -1 | 1, ROAD_W); b.group.userData.sight = 1; b.group.name = s.name; b.group.userData.front = sightFront(s); return { obj: b.group, animate: b.animate, len, side }; } });
          break find;
        }
      }
      at(start + (di === 1 ? 276 : 222), () => ({ obj: hoodGantry(hoodOf(li, 1), hoodOf(li + 1), ROAD_W), len: 1, side: 0 }));
    }
    const busy = (d: number) => this.plan.some((p) => Math.abs(p.at - d) < Math.max(16, (p.half ?? 0) + 4)) || (di === 0 && d > start + 70 && d < start + 250);
    for (let d = start + 25; d < start + DISTRICT_LEN - 40; d += 70) {
      if (di === 1 && d > start + 115 && d < start + 275) continue; // keep the subway clear
      if (busy(d)) continue; // never on top of a landmark or the bazaar stalls
      at(d + rand(0, 6), () => {
        // Street life: chai carts, newspaper kiosks, bus stops, postboxes, planters, dogs (no vehicles on the pavement).
        const side = Math.random() < 0.5 ? -1 : 1;
        if (!CITY) {
          // Forest deer and rabbits, ferns and lanterns; desert foxes, scorpions, cacti and crates.
          const g = Math.random() < 0.55 && !Object.keys(R.KIT.fauna).length ? (FOREST ? B.forestCritter(side, ROAD_W) : B.desertCritter(side, ROAD_W)) : FOREST ? B.forestProp(side, ROAD_W, false) : B.desertProp(side, ROAD_W);
          return { obj: g, len: 3, side };
        }
        const kind = pick<ModelName | 'postbox'>(XMAS ? ['snowman', 'gifts', 'snowman', 'chai_cart', 'kiosk', 'bus_stop', 'dog'] : ['chai_cart', 'kiosk', 'bus_stop', 'postbox', 'planters', 'dog', 'dog']);
        const turn = side < 0 ? 0.55 : -0.55;
        const g = (kind === 'postbox' ? null : model(kind, turn)) ?? new THREE.Group();
        if (!g.children.length) g.add(standee('postbox', side));
        g.position.set(side * (ROAD_W / 2 + (kind === 'dog' ? 1.3 : kind === 'bus_stop' ? 3.4 : 2.4)), 0.25, 0); // stands on the pavement (0.25 high)
        return { obj: g, len: 3, side };
      });
    }
    if (CITY && di === 0) {
      // Bazaar stalls, leaving a gap wherever a landmark stands on that side.
      const marks = this.plan.filter((p) => p.at >= start && p.at < start + DISTRICT_LEN);
      const taken = (d: number, side: number) => marks.some((p) => p.side === side && Math.abs(p.at - d) < Math.max(14, (p.half ?? 0) + 5));
      for (let d = start + 80; d < start + 190; d += 7) for (const side of [-1, 1]) if (!taken(d, side)) at(d, () => ({ obj: this.bazaarStall(side), len: 6, side }));
    }
    if (XMAS) {
      // A decorated clay Christmas tree every ~60 m, alternating sides, wherever the pavement is free.
      // Hero trees: twice as tall, string lights and a glowing star, set back so they tower over
      // the street (they stand behind the pavement, so even the bazaar gets them).
      for (let d = start + 40, k = 0; d < start + DISTRICT_LEN - 45; d += 110, k++) {
        if (this.plan.some((p) => p.side !== undefined && Math.abs(p.at - d) < Math.max(14, (p.half ?? 0) + 4)) || (di === 1 && d > start + 115 && d < start + 275)) continue;
        const side = k % 2 ? -1 : 1;
        at(d, () => this.heroTree(side), side);
      }
      for (let d = start + 55, k = 0; d < start + DISTRICT_LEN - 50; d += 40, k++) {
        if (busy(d) || (di === 1 && d > start + 115 && d < start + 275)) continue;
        const side = k % 2 ? 1 : -1;
        at(d, () => {
          const g = model('xmas_tree') ?? new THREE.Group();
          g.position.set(side * (ROAD_W / 2 + 2.6), 0.25, 0);
          return { obj: g, len: 3, side };
        });
      }
    }
    // Overhead crossings you run under: a flyover and a ropeway, in free stretches of each level.
    // Only landmarks and other crossings block a spot (stalls and street life sit inside the pillars).
    const free = (d: number) => !this.plan.some((p) => p.side !== undefined && Math.abs(p.at - d) < Math.max(14, (p.half ?? 0) + 5)) && !(di === 1 && d > start + 120 && d < start + 280) && d > start + 45;
    const spot = (from: number) => {
      for (let d = from; d < start + DISTRICT_LEN - 60; d += 9) if (free(d)) return d;
      return -1;
    };
    const fly = spot(start + (di === 1 ? 290 : 265));
    if (fly > 0 && CITY && hasModel('overpass')) at(fly, () => ({ obj: model('overpass')!, len: 6, side: 3 }), 3);
    else if (fly > 0 && !CITY) at(fly, () => natureCrossing(WORLD as Wild, ROAD_W) ?? (FOREST ? B.ropeBridge(ROAD_W) : B.ribArch(ROAD_W)), 3);
    const rope = spot(start + (di === 1 ? 80 : 150));
    if (rope > 0 && CITY && hasModel('ropeway')) at(rope, () => this.ropeway(), 3);
    else if (rope > 0 && !CITY) at(rope, () => (FOREST && NATURE ? T.templeArch(ROAD_W) : null) ?? natureCrossing(WORLD as Wild, ROAD_W) ?? (FOREST ? B.logArch(ROAD_W) : B.rockArch(ROAD_W)), 3);
    // Test aid: ?tunnel=1 puts the subway at the start of level 1.
    const tunnelHere = di === 1 || (li === 0 && TEST_TUNNEL);
    const t0 = li === 0 && TEST_TUNNEL ? start + 60 : start + 140;
    if (tunnelHere) for (let d = t0, k = 0; d < t0 + 120; d += 8, k++) {
      const end = k === 0 ? 'in' : d + 8 >= t0 + 120 ? 'out' : null;
      at(d, () => ({ obj: CITY ? this.tunnelBay(end) : FOREST ? this.passage(end) : B.caveBay(end, ROAD_W), len: 8, side: 2 }));
    }
    this.plan.sort((a, b) => a.at - b.at);
  }

  /** Ropeway crossing: towers + cables (Blender), with gondolas gliding both ways along the cables. */
  private ropeway() {
    const g = model('ropeway')!;
    const cabins: { o: THREE.Object3D; lane: number; off: number }[] = [];
    for (const [lane, off] of [[1, 0], [1, 60], [-1, 25], [-1, 85]] as const) {
      const c = model('gondola');
      if (!c) continue;
      g.add(c);
      cabins.push({ o: c, lane, off });
    }
    const H = 9.0, SPAN = 10.8, CAB = 3.8;
    const cableY = (x: number) => H - 0.4 - (Math.abs(x) < SPAN ? 0.7 * (1 - (x / SPAN) ** 2) : -0.4 * ((Math.abs(x) - SPAN) / 49.2));
    const animate = (t: number) => {
      for (const c of cabins) {
        const x = ((((t * 2.6 * c.lane + c.off) % 120) + 120) % 120) - 60;
        c.o.position.set(x, cableY(x) - CAB, c.lane * -1.2);
        c.o.rotation.z = Math.sin(t * 1.3 + c.off) * 0.04;
      }
    };
    animate(0);
    return { obj: g, animate, len: 6, side: 3 };
  }

  /** A tall decorated Christmas tree behind the pavement, its star twinkling with a soft glow. */
  private heroTree(side: number) {
    const g = new THREE.Group();
    const tree = model('xmas_tree_big');
    if (tree) g.add(tree);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.sparkMat.map, color: 0xffe08a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.y = 6.25;
    glow.scale.setScalar(2.2);
    g.add(glow);
    g.position.set(side * (ROAD_W / 2 + 7.2), 0, 0);
    const animate = (t: number) => {
      const k = 0.75 + Math.sin(t * 5 + side) * 0.25;
      glow.material.opacity = k;
      glow.scale.setScalar(2 + k * 0.8);
    };
    return { obj: g, animate, len: 6, side };
  }

  private bazaarStall(side: number): THREE.Group {
    const g = new THREE.Group();
    const table = new THREE.Mesh(new RoundedBoxGeometry(2.4, 0.9, 6, 2, 0.12), this.mats.wood);
    table.position.set(0, 0.75, 0);
    g.add(table);
    const stripes = canvasTexture(256, 32, (c) => {
      const cols = pick([['#e23c3c', '#fff4dc'], ['#14b8a6', '#fff4dc'], ['#2f6fd6', '#fff4dc'], ['#f28c28', '#fff4dc']]);
      for (let i = 0; i < 8; i++) {
        c.fillStyle = cols[i % 2];
        c.fillRect(i * 32, 0, 32, 32);
      }
    });
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 6.4), new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.8 }));
    canopy.position.set(-side * 0.5, 2.9, 0);
    canopy.rotation.z = side * 0.18;
    g.add(canopy);
    for (const z of [-2.9, 2.9]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), this.mats.dark);
      pole.position.set(-side * 1.1, 1.9, z);
      g.add(pole);
    }
    const fruits = [0xff5a3c, 0xffb627, 0x8bc34a, 0xff8f3d, 0xffe066, 0xf06292, 0xffffff];
    for (let i = 0; i < 6; i++) {
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.35, 12), this.mats.trunk);
      const z = -2.5 + i;
      basket.position.set(rand(-0.5, 0.5), 1.38, z);
      g.add(basket);
      const col = pick(fruits);
      for (let k = 0; k < 4; k++) {
        const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 1), this.colMat(col, 0.7));
        f.position.set(basket.position.x + rand(-0.2, 0.2), 1.62 + rand(0, 0.12), z + rand(-0.2, 0.2));
        g.add(f);
      }
    }
    g.position.x = side * (ROAD_W / 2 + 2.2);
    return bake(g) as THREE.Group;
  }

  /** Shared plain-colour materials, so props of the same colour can be merged and batched. */
  private colCache = new Map<string, THREE.MeshStandardMaterial>();
  private colMat(color: number | string, roughness: number) {
    const k = `${color}|${roughness}`;
    let m = this.colCache.get(k);
    if (!m) this.colCache.set(k, (m = new THREE.MeshStandardMaterial({ color, roughness })));
    return m;
  }

  /** A trail between two linked places: coins flowing along an arc (good) or purple mist (a trap). */
  private pairLink(x1: number, x2: number, good: boolean): { obj: THREE.Group; animate: (t: number) => void } {
    const g = new THREE.Group();
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x1, 6, PAIR_GAP / 2 - 2), new THREE.Vector3((x1 + x2) / 2, 12, 0), new THREE.Vector3(x2, 6, -PAIR_GAP / 2 + 2));
    const mat = new THREE.MeshStandardMaterial({ color: good ? 0xffd54a : 0x8b5cf6, emissive: good ? 0xb8860b : 0x6d28d9, emissiveIntensity: 0.8, transparent: true, opacity: good ? 1 : 0.75 });
    const dots: THREE.Mesh[] = [];
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(good ? new THREE.CylinderGeometry(0.35, 0.35, 0.1, 16) : new THREE.SphereGeometry(0.45, 12, 8), mat);
      if (good) m.rotation.x = Math.PI / 2;
      m.userData.noShadow = true;
      dots.push(m);
      g.add(m);
    }
    const animate = (t: number) =>
      dots.forEach((m, i) => {
        const f = (i / dots.length + t * 0.25) % 1;
        m.position.copy(curve.getPoint(f));
        if (!good) m.scale.setScalar(0.7 + Math.sin(t * 3 + i) * 0.3);
        else m.rotation.z = t * 4 + i;
      });
    animate(0);
    return { obj: g, animate };
  }

  /** Money-connection cues (a linked pair coming into view), read by main for the slow-mo lesson. */
  cues: { kind: string; obj: THREE.Object3D }[] = [];
  /** Slow-mo lesson camera: 0 = normal, 1 = turned toward `focusObj`. */
  focusK = 0;
  focusObj: THREE.Object3D | null = null;

  private tunnelTiles?: THREE.CanvasTexture;
  private hillMats?: { earth: THREE.MeshStandardMaterial; grass: THREE.MeshStandardMaterial; stone: THREE.MeshStandardMaterial };

  /**
   * One 8 m bay of the city subway: tiled walls and strip lights inside, buried under a grassy
   * hill outside, so from the street it reads as a road diving into a park hill, not a box.
   * `end` adds the entrance or exit portal face.
   */
  private tunnelBay(end: 'in' | 'out' | null): THREE.Group {
    const g = new THREE.Group();
    this.tunnelTiles ??= canvasTexture(256, 256, (c) => {
      c.fillStyle = '#e8efe9';
      c.fillRect(0, 0, 256, 256);
      c.strokeStyle = '#b9c7bf';
      c.lineWidth = 3;
      for (let i = 0; i <= 256; i += 32) {
        c.beginPath(); c.moveTo(0, i); c.lineTo(256, i); c.stroke();
        c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 256); c.stroke();
      }
      c.fillStyle = '#14b8a6';
      c.fillRect(0, 150, 256, 22);
      c.fillStyle = '#f6c94c';
      c.fillRect(0, 176, 256, 8);
    });
    const wallMat = new THREE.MeshStandardMaterial({ map: this.tunnelTiles, roughness: 0.6 });
    const halfW = ROAD_W / 2 + 1.3;
    for (const sx of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 6.2, 8.05), wallMat);
      wall.position.set(sx * halfW, 3.1, 0);
      g.add(wall);
      const walk = new THREE.Mesh(new RoundedBoxGeometry(1.0, 0.35, 8.05, 2, 0.1), this.mats.concrete);
      walk.position.set(sx * (halfW - 0.8), 0.18, 0);
      g.add(walk);
    }
    const roof = new THREE.Mesh(new RoundedBoxGeometry(halfW * 2 + 0.6, 0.8, 8.05, 2, 0.2), this.mats.concrete);
    roof.position.y = 6.5;
    g.add(roof);
    for (const x of [-2.4, 0, 2.4]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.08, 6.5), this.mats.bulb);
      strip.position.set(x, 6.06, 0);
      strip.userData.noShadow = true;
      g.add(strip);
    }
    // The hill: earth banks either side and a grass cap, wide enough to hide the street behind.
    this.hillMats ??= { earth: new THREE.MeshStandardMaterial({ color: 0x8fbf63, roughness: 1 }), grass: new THREE.MeshStandardMaterial({ color: 0x7cbf5a, roughness: 1 }), stone: new THREE.MeshStandardMaterial({ color: 0x2e8f9a, roughness: 0.85 }) };
    const hm = this.hillMats;
    const BANK = 26;
    for (const sx of [-1, 1]) {
      const bank = new THREE.Mesh(new THREE.BoxGeometry(BANK, 7.4, 8.05), hm.earth);
      bank.position.set(sx * (halfW + 0.3 + BANK / 2), 3.7, 0);
      g.add(bank);
    }
    const cap = new THREE.Mesh(new RoundedBoxGeometry(halfW * 2 + BANK * 2 + 0.6, 1.2, 8.05, 2, 0.4), hm.grass);
    cap.position.y = 7.4;
    g.add(cap);
    // A few round bushes on the hill.
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(rand(1, 1.8), 1), this.mats.leaf);
      b.position.set((Math.random() < 0.5 ? -1 : 1) * rand(halfW + 2, halfW + BANK - 2), 8.2, rand(-3, 3));
      b.scale.y = 0.75;
      g.add(b);
    }
    if (end) {
      // Portal face: a rounded teal frame set into the hillside, with the sign over the mouth.
      const z = end === 'in' ? 4.0 : -4.0;
      const frame = new THREE.Mesh(new RoundedBoxGeometry(halfW * 2 + 3.6, 2.4, 1.4, 3, 0.5), hm.stone);
      frame.position.set(0, 7.3, z);
      g.add(frame);
      for (const sx of [-1, 1]) {
        const post = new THREE.Mesh(new RoundedBoxGeometry(1.6, 7.6, 1.4, 3, 0.4), hm.stone);
        post.position.set(sx * (halfW + 0.9), 3.8, z);
        g.add(post);
        // Grassy slope down to the street either side of the portal, with a stone retaining base.
        const face = new THREE.Mesh(new THREE.BoxGeometry(BANK, 9.5, 0.6), hm.earth);
        face.position.set(sx * (halfW + 1.7 + BANK / 2), 3.6, z + (end === 'in' ? 2.4 : -2.4));
        face.rotation.x = end === 'in' ? -0.55 : 0.55;
        g.add(face);
        const base = new THREE.Mesh(new RoundedBoxGeometry(BANK, 1.2, 1.2, 2, 0.3), hm.stone);
        base.position.set(sx * (halfW + 1.7 + BANK / 2), 0.6, z + (end === 'in' ? 4.4 : -4.4));
        g.add(base);
      }
      if (end === 'in') {
        const s = sign('🚇 CITY SUBWAY', '#154b53', '#f6c94c', 7, 1.2);
        s.position.set(0, 7.3, z + 0.75);
        g.add(s);
      }
    }
    return g;
  }

  /** Spawns set pieces as they come into view, moves them, and drops them once passed. */
  /** Turns billboard props (trees, lamps, signals) to face the camera. */
  private faceCamera() {
    const cx = this.camera.position.x;
    const cz = this.camera.position.z;
    const turn = (o: THREE.Object3D) => {
      for (const c of o.children) if (c.userData.billboard) c.rotation.y = Math.atan2(cx - o.position.x, cz - o.position.z);
    };
    for (const p of this.props) turn(p);
    for (const p of this.placed) turn(p.obj);
  }

  private updateJourney(move: number, t: number) {
    this.travelled += move;
    if (this.plannedLevels * DISTRICT_LEN - this.travelled < 400) this.planLevel();
    // Build at most one set piece per frame (unless one is already close), so a cluster of
    // landmarks never lands in a single frame.
    let budget = 1;
    while (this.plan.length && this.plan[0].at - this.travelled < 175 && (budget-- > 0 || this.plan[0].at - this.travelled < 110)) {
      const p = this.plan.shift()!;
      const made = p.make();
      prepare(made.obj);
      made.obj.position.z = -(p.at - this.travelled);
      this.scene.add(made.obj);
      this.placed.push({ at: p.at, obj: made.obj, animate: made.animate, len: made.len, side: made.side });
      // Hide generic buildings that would overlap a big landmark or the underpass.
      if (made.len >= 6) {
        for (const b of this.props) {
          if (b.userData.side === undefined) continue;
          if ((made.side === 2 || b.userData.side === made.side) && Math.abs(b.position.z - made.obj.position.z) < made.len / 2 + 5) b.visible = false;
        }
      }
    }
    for (const p of this.placed) {
      p.obj.position.z += move;
      p.animate?.(t);
      const cue = p.obj.userData.cue as string | undefined;
      if (cue && p.obj.position.z > -38) {
        p.obj.userData.cue = undefined;
        this.cues.push({ kind: cue, obj: p.obj });
      }
    }
    // No overlaps: every placed thing (stall, landmark, kiosk, subway) clears the recycled kerb props
    // (trees, lamps, planters) on its side of the street; big ones also clear the buildings behind.
    // Inside the subway nothing from the street may show at all.
    for (const p of this.placed) {
      if (p.side === 0) continue;
      const z = p.obj.position.z;
      if (z < -190 || z > 20) continue;
      const reach = p.len / 2 + (p.side === 2 ? 4 : 3);
      for (const o of this.props) {
        const ahead = o.position.z - z;
        if (!o.visible || ahead < -reach || ahead > reach + ((p.obj.userData.front as number) ?? 0)) continue;
        const sameSide = p.side >= 2 || Math.sign(o.position.x) === p.side;
        if (!sameSide) continue;
        if (o.userData.side === undefined || p.len >= 6) o.visible = false;
      }
      if (p.side === 2) {
        for (const o of this.overhead) if (o.visible && Math.abs(o.position.z - z) < reach) o.visible = false;
        for (const q of this.placed) if (q.side !== 2 && q.obj.visible && Math.abs(q.obj.position.z - z) < reach) q.obj.visible = false;
      }
    }
    this.faceCamera();
    for (const p of this.placed.filter((x) => x.obj.position.z > 30)) this.scene.remove(p.obj);
    this.placed = this.placed.filter((x) => x.obj.position.z <= 30);
  }

  /**
   * Adaptive quality: watches the frame time and steps quality down on slow devices (resolution,
   * then bloom, then speed blur, then shadows), and back up a notch if there's lots of headroom.
   */
  // iPhones start a notch down, Android two, budget Android at the lightest; all climb if there's headroom.
  private quality = LOCK_Q !== null ? Number(LOCK_Q) : LOW_END ? 1 : ANDROID ? 2 : MOBILE ? 3 : 4;
  private ftAvg = 16;
  private qTimer = 0;
  private climbs = 0;
  private baseRatio = Math.min(window.devicePixelRatio, MOBILE ? 1.5 : 2);
  adapt(dt: number) {
    if (LOCK_Q !== null) return;
    this.ftAvg += (Math.min(dt * 1000, 100) - this.ftAvg) * 0.12;
    this.qTimer += dt;
    // React fast when it's clearly struggling (under ~40 fps), a bit slower for mild dips.
    if (this.qTimer < (this.ftAvg > 26 ? 0.5 : 1.2)) return;
    if (this.ftAvg > 21 && this.quality > 0) {
      this.quality--;
      this.qTimer = 0;
      this.applyQuality();
    } else if (this.ftAvg < 13 && this.quality < 4 && this.qTimer > 8 && this.climbs < 2) {
      // Climb at most twice per session: a tier that was dropped for a reason shouldn't keep
      // flip-flopping (each switch resizes render targets, a visible hitch mid-run).
      this.climbs++;
      this.quality++;
      this.qTimer = 0;
      this.applyQuality();
    }
  }
  private applyQuality() {
    const q = this.quality;
    const ratio = q >= 4 ? this.baseRatio : q === 3 ? Math.min(this.baseRatio, 1.25) : 1;
    this.renderer.setPixelRatio(ratio);
    this.composer.setPixelRatio(ratio);
    this.lens.ao = q >= 3;
    this.bloom.enabled = q >= 3;
    this.rays.enabled = q >= 4; // phones start at 3, so shafts only appear if there's headroom
    this.speedPass.enabled = q >= 2;
    // Never switch shadows off outright: that recompiles every shader mid-run (a visible hitch).
    // At the lowest tier they just stop re-rendering.
    this.renderer.shadowMap.autoUpdate = q >= 2 || (q === 1 && !LOW_END);
    this.grass.mesh.visible = q >= 1;
    this.grass.mesh.geometry.setDrawRange(0, Infinity);
    (this.grass.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.floor(this.grass.count * (q >= 4 ? 1 : q === 3 ? 0.6 : q === 2 ? 0.45 : 0.28));
    if (this.shafts) this.shafts.visible = q >= 2;
    this.bushes.mesh.visible = (CITY || !NATURE) && q >= (MOBILE ? 2 : 1);
    this.nature?.setDensity(q <= 0 ? 0.6 : q === 1 ? 0.8 : 1);
    // Lighter tiers: roadside props stop at a shorter distance, with the fog pulled in to match,
    // so far props fade out instead of popping (the city's biggest cost is its many props).
    this.drawDist = q <= 1 ? 120 : q === 2 ? 160 : Infinity;
    const fog = this.scene.fog as THREE.Fog;
    fog.near = Math.min(PAL.fogNear, this.drawDist * 0.35);
    fog.far = Math.min(PAL.fogFar, this.drawDist + 8);
    this.grade.uniforms.uRich.value = q >= 1 ? 1 : 0.5;
    // Lightest tiers: fewer particles, no clay surface detail.
    const pc = this.petals.geometry.attributes.position.count;
    this.petals.geometry.setDrawRange(0, q >= 2 ? pc : Math.floor(pc / 3));
    if (this.snow) {
      const sc = this.snow.geometry.attributes.position.count;
      this.snow.geometry.setDrawRange(0, q >= 3 ? sc : q === 2 ? Math.floor(sc / 2) : Math.floor(sc / 3));
    }
    CLAY_FX.value = q >= 2 ? 1 : 0;
    // River: a real mirror render from the higher tiers, the painted fake below.
    if (this.water) {
      this.water.real.visible = q >= 3;
      this.water.fake.visible = q < 3;
    }
    if (this.flies) {
      const fc = this.flies.points.geometry.attributes.position.count;
      this.flies.points.geometry.setDrawRange(0, q >= 2 ? fc : Math.floor(fc / 2));
    }
    this.renderer.shadowMap.needsUpdate = true;
    this.resize(window.innerWidth, window.innerHeight);
  }

  /**
   * Warm-up: build one of everything the run can show (landmarks, models, gates, pickups), and have
   * the GPU compile its shaders and upload its textures now, behind the menu. Without this the first
   * casino, bus or SIP tower to appear freezes the run for a moment while the GPU catches up.
   */
  async warmup() {
    const g = new THREE.Group();
    g.position.set(0, 0, -25);
    const add = (o: THREE.Object3D | null | undefined) => o && g.add(o);
    const kinds: LandmarkKind[] = ['casino', 'lottery', 'mall', 'bank', 'atm', 'loans', 'exchange', 'etf', 'gold', 'sipTower', 'crypto', 'busStop', 'cafe'];
    for (const k of CITY ? kinds : B.WILD_KINDS) {
      try {
        add(CITY ? buildLandmark(k, 1).group : B.wildLandmark(WORLD as 'forest' | 'desert', k as B.WildKind, 1).group);
      } catch {
        /* a landmark that can't build here just warms later */
      }
    }
    if (CITY) {
      const seen = new Set<string>();
      for (const h of HOODS) for (const k of h.sights) if (!seen.has(k.kind)) {
        seen.add(k.kind);
        add(buildSight(k, sightSide(k) || 1, ROAD_W).group);
      }
      for (const h of HOODS) for (const n of h.shops) add(new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), shopMat(n)));
    }
    for (const n of Object.keys(MODEL_HEIGHT) as ModelName[]) add(model(n));
    for (const k of ['coin', 'gate', 'sale', 'fee', 'scooter', 'magnet', 'shield', 'sip', 'chasm'] as Ent['kind'][]) {
      try {
        add(this.make(k, 0, 'WARM'));
      } catch {
        /* ditto */
      }
    }
    add(CITY ? districtGate(0, ROAD_W) : B.worldGate(WORLD as 'forest' | 'desert', ROAD_W, WORLD_DISTRICTS[WORLD]![0], 1, NATURE ? () => naturePost(WORLD as Wild, 8.4) : undefined));
    if (!CITY) {
      // Every themed lane-thing, crossing and tunnel bay, so none compiles mid-run.
      for (let v = 0; v < VEHICLES.length; v++) add(this.make('scooter', v));
      if (FOREST && NATURE) {
        add(this.make('break', 0));
        for (const a of Object.keys(ASSETS)) add(this.make('gate', 0, a));
      }
      add(FOREST ? this.passage('in') : B.caveBay('in', ROAD_W));
      add((natureCrossing(WORLD as Wild, ROAD_W) ?? (FOREST ? B.ropeBridge(ROAD_W) : B.ribArch(ROAD_W))).obj);
      add((FOREST ? B.logArch(ROAD_W) : B.rockArch(ROAD_W)).obj);
      add(FOREST ? B.forestCritter(1, ROAD_W) : B.desertCritter(1, ROAD_W));
    }
    // Both river shaders (the real mirror and the fake) compile now, whichever tier is on.
    const waterWas = this.water ? [this.water.real.visible, this.water.fake.visible] : null;
    if (this.water) this.water.real.visible = this.water.fake.visible = true;
    prepare(g);
    this.scene.add(g);
    g.traverse((o) => {
      const mats = (o as THREE.Mesh).material;
      if (!mats) return;
      for (const m of Array.isArray(mats) ? mats : [mats])
        for (const v of Object.values(m)) if (v instanceof THREE.Texture) this.renderer.initTexture(v);
    });
    try {
      await this.renderer.compileAsync(this.scene, this.camera);
    } catch {
      /* older drivers: the render below still compiles everything */
    }
    // Render once with every post effect on (bloom, sun shafts, speed blur), so none of them
    // compiles its shader mid-run when the quality governor switches it on later.
    const was = [this.bloom.enabled, this.rays.enabled, this.speedPass.enabled], ao = this.lens.ao;
    this.lens.ao = this.lens.enabled = this.bloom.enabled = this.rays.enabled = this.speedPass.enabled = true;
    this.composer.render();
    [this.bloom.enabled, this.rays.enabled, this.speedPass.enabled] = was;
    this.lens.ao = ao;
    if (this.water && waterWas) [this.water.real.visible, this.water.fake.visible] = waterWas;
    this.scene.remove(g);
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h);
    this.composer?.setPixelRatio(this.renderer.getPixelRatio());
    this.camera.aspect = w / h;
    if (this.flies) this.flies.uniforms.uPR.value = this.renderer.getPixelRatio() * (h / 900);
    // Portrait phones need a wider view to see all three lanes.
    this.camera.fov = w / h < 0.8 ? 74 : 60;
    this.camera.updateProjectionMatrix();
  }

  // ---- Builders ------------------------------------------------------------------------

  /** The big recycled scenery either side: shops (city), giant trees (forest), dunes and mesas (desert). */
  private coinMat?: THREE.MeshStandardMaterial;
  private coinGeometry?: THREE.BufferGeometry;
  private coinGeo() {
    if (this.coinGeometry) return this.coinGeometry;
    // Minted, not a flat disc: a raised rim, a sunk field and a domed centre catch the light as it spins.
    const prof: [number, number][] = [[0, 0.055], [0.12, 0.05], [0.2, 0.03], [0.3, 0.028], [0.325, 0.058], [0.39, 0.062], [0.42, 0.04]];
    const pts = [...prof.map(([x, y]) => new THREE.Vector2(x, y)).reverse(), ...prof.map(([x, y]) => new THREE.Vector2(x, -y))].reverse();
    const g = new THREE.LatheGeometry(pts, 28).toNonIndexed();
    const n = g.getAttribute('normal');
    const col = new Float32Array(n.count * 3);
    // Rim (sideways normals) a deeper gold than the faces, like the old edge material.
    for (let i = 0; i < n.count; i++) {
      const p = g.getAttribute('position'), rad = Math.hypot(p.getX(i), p.getZ(i));
      const rim = Math.abs(n.getY(i)) < 0.5, field = rad > 0.17 && rad < 0.318;
      col.set(rim ? [0.8, 0.55, 0.18] : field ? [0.72, 0.5, 0.2] : [1, 1, 1], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.clearGroups();
    return (this.coinGeometry = g);
  }

  private drawDist = Infinity;
  private kipH = 1.75;
  /** Kip's procedural motion layer (springs and gait), on top of the hand-drawn run cycle. */
  private km = {
    stride: 0, // run-cycle position, in frames
    lean: 0, leanV: 0, // roll spring (lane changes, hits)
    sq: 0, sqV: 0, // squash/stretch spring (jumps, landings, hits)
    lag: 0, lagV: 0, // overlap: the body trails the lane move, then catches up
    knock: 0, knockV: 0, // hit knock-back (z)
    wasAir: false, wasHurt: false, prevX: 0, airT: 0,
  };
  private kipMotion(s: State, kx: number, jy: number, dt: number) {
    const m = this.km;
    dt = Math.min(dt, 1 / 20);
    const spring = (x: number, v: number, target: number, k: number, c: number) => {
      v += (k * (target - x) - c * v) * dt;
      return [x + v * dt, v] as const;
    };
    const ts = s.timeScale ?? 1;
    const air = jy > 0.001;
    // Stride warping: the cycle runs faster AND each step reads longer as speed climbs, so the
    // feet keep pace with the ground (no ice-skating) from a jog at 16 to a sprint at 44.
    const sp = s.speed / 16;
    const cadence = 22 * Math.pow(sp, 0.55);
    if (!air) m.stride += dt * cadence * ts;
    this.kip.set(Math.floor(m.stride));
    const cyc = (m.stride / 18) * Math.PI * 2; // one cycle = two steps
    const step = Math.sin(cyc * 2); // one wave per footfall
    const stretch = 0.03 * Math.min(1.6, sp); // longer strides at speed
    // Gait: a bounce on every footfall, a little weight shift side to side and a hip roll that
    // alternates per step (the flat drawing's stand-in for shoulders twisting against hips).
    const bob = air ? 0 : Math.abs(step) * (0.05 + 0.03 * Math.min(1, sp - 1)) * ts;
    const sway = air ? 0 : Math.sin(cyc) * 0.035;
    const hipRoll = air ? 0 : Math.sin(cyc) * 0.035;
    // Lateral physics: a runner leans by sideways ACCELERATION (pushing off tips the body into
    // the move; braking tips it back), plus a little by speed. The body stays on its feet, with
    // no positional drag. Overlap shows as a small upper-body roll lag only.
    const vx = (kx - m.prevX) / Math.max(dt, 1e-4);
    const ax = (vx - m.lag) / Math.max(dt, 1e-4);
    m.prevX = kx;
    m.lag = vx; // previous lateral velocity
    const turn = -vx * 0.02 - Math.max(-60, Math.min(60, ax)) * 0.0022 - BEND.value.x * 120;
    [m.lean, m.leanV] = spring(m.lean, m.leanV, turn, 160, 25.3);
    const fwd = 0.04 * Math.min(1.5, sp - 1) + (s.burstT > 0 ? 0.04 : 0);
    // Anticipation, hang and landing recovery on the squash/stretch spring.
    if (air && !m.wasAir) {
      m.sq = -0.22; // crouch into the push-off...
      m.sqV = 3.2; // ...then spring up into a stretch
      m.airT = 0;
    }
    if (air) m.airT += dt;
    if (!air && m.wasAir) {
      m.sq = -0.26; // land: knees bend, body squashes, and recovers with a little rebound
      m.sqV = -0.6;
      this.dust(16, kx, s.speed, 2.6);
    }
    m.wasAir = air;
    const foot = Math.floor(m.stride / 9);
    if (!air && foot !== this.stepN && ts > 0.5 && !s.over) this.dust(DESERT ? 4 : 2, kx + (foot % 2 ? 0.16 : -0.16), s.speed, 0.5);
    this.stepN = foot;
    // Active ragdoll (lite): a hit knocks Kip back and off balance; springs pull him upright.
    const hurt = s.hurtT > 0.15;
    if (hurt && !m.wasHurt) {
      m.leanV += (Math.random() < 0.5 ? -1 : 1) * 15;
      m.sqV -= 3.4;
      m.knockV += 15;
    }
    m.wasHurt = hurt;
    [m.knock, m.knockV] = spring(m.knock, m.knockV, 0, 60, 9);
    [m.sq, m.sqV] = spring(m.sq, m.sqV, air ? 0.06 : 0, 150, 13);
    const sy = 1 + m.sq + (air ? 0 : step * stretch * 0.5) - fwd * 0.5;
    const sx = 1 / Math.sqrt(Math.max(0.5, sy)); // keep the volume: squash widens, stretch thins
    return {
      x: sway,
      // Bumped off his feet, then he stumbles back into his stride.
      y: bob + Math.min(0, m.sq) * 0.35 + (s.stunT > 0 ? 0.55 * Math.sin(Math.PI * Math.min(1, (STUN - s.stunT) / 0.36)) : 0),
      z: m.knock * 0.75,
      roll: m.lean + hipRoll,
      sx: sx * (1 + fwd * 0.3),
      sy,
    };
  }
  /** Props beyond the draw distance leave the camera's layer (not drawn, no shadow) until they come closer. */
  private cullFar() {
    const lim = -this.drawDist;
    const set = (o: THREE.Object3D, far: boolean) => {
      if (o.userData.far === far) return;
      o.userData.far = far;
      o.traverse((c) => (far ? c.layers.disable(0) : c.layers.enable(0)));
    };
    for (const p of this.props) set(p, p.position.z < lim);
    for (const o of this.overhead) set(o, o.position.z < lim);
    for (const p of this.placed) set(p.obj, p.obj.position.z - p.len / 2 < lim);
  }

  /** Forest/desert: photo-scanned trail and ground textures (with normal maps) instead of painted ones. */
  /** The city street: scanned tarmac under worn lane paint, tyre polish and repair patches. */
  private paintStreet() {
    const old = this.roadTex;
    const S = 1024, img = R.KIT.road!.map.image as CanvasImageSource;
    this.roadTex = canvasTexture(S, S, (g) => {
      for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) g.drawImage(img, (x * S) / 3, (y * S) / 3, S / 3 + 1, S / 3 + 1);
      const ln = S / (ROAD_W / LANE_W);
      for (let k = -1; k <= 1; k++) for (const o of [-0.22, 0.22]) {
        const cx = S / 2 + k * ln + o * ln, gr = g.createLinearGradient(cx - 34, 0, cx + 34, 0);
        gr.addColorStop(0, 'rgba(12,12,16,0)');
        gr.addColorStop(0.5, 'rgba(12,12,16,0.3)');
        gr.addColorStop(1, 'rgba(12,12,16,0)');
        g.fillStyle = gr;
        g.fillRect(cx - 34, 0, 68, S);
      }
      g.fillStyle = 'rgba(18,18,22,0.35)';
      g.fillRect(S * 0.12, S * 0.2, 130, 210);
      g.fillRect(S * 0.7, S * 0.64, 96, 150);
      // Lane paint, chipped: drawn on its own layer with specks rubbed out of it.
      const p = document.createElement('canvas');
      p.width = p.height = S;
      const q = p.getContext('2d')!;
      q.fillStyle = '#eee9dc';
      for (const x of [S / 2 - ln / 2, S / 2 + ln / 2]) for (let y = 0; y < S; y += S / 4) q.fillRect(x - 9, y + 40, 18, 140);
      for (const x of [16, S - 30]) q.fillRect(x, 0, 14, S);
      q.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 9000; i++) {
        q.globalAlpha = Math.random() * 0.8;
        q.fillRect(Math.random() * S, Math.random() * S, 1 + Math.random() * 3, 1 + Math.random() * 4);
      }
      g.globalAlpha = 0.9;
      g.drawImage(p, 0, 0);
      g.globalAlpha = 1;
    });
    old.dispose();
    this.roadTex.wrapT = THREE.RepeatWrapping;
    this.roadTex.repeat.set(1, 30);
  }

  private realGround(road: THREE.Mesh, verges: THREE.Mesh[]) {
    const g = NATURE!.ground;
    const tile = (t: THREE.Texture, w: number, len: number, m: number) => {
      const c = t.clone();
      c.repeat.set(w / m, len / m);
      return c;
    };
    // Trail: ~3.5 m tiles, the normal map sharing the colour map's offset so both scroll together.
    this.roadTile = FOREST ? 4.7 : 3.5;
    const map = tile(g.trail.map, ROAD_W, 300, this.roadTile);
    const nor = tile(g.trail.normal, ROAD_W, 300, this.roadTile);
    nor.offset = map.offset;
    const rm = road.material as THREE.MeshStandardMaterial;
    Object.assign(rm, { map, normalMap: nor, roughness: 1, color: new THREE.Color(DESERT ? 0xf0dcc4 : 0xd2cbc0) });
    rm.normalScale.set(1.2, 1.2);
    rm.needsUpdate = true;
    this.roadTex = map;
    // Verges and the wider ground: one soil texture, all scrolling with a shared offset.
    this.sideTile = 4;
    const off = new THREE.Vector2();
    for (const v of verges) {
      const box = v.geometry.type === 'BoxGeometry';
      const w = box ? 5 : 60;
      const m = v.material as THREE.MeshStandardMaterial;
      const sm = tile(g.soil.map, w, 300, this.sideTile);
      const sn = tile(g.soil.normal, w, 300, this.sideTile);
      sm.offset = off;
      sn.offset = off;
      Object.assign(m, { map: sm, normalMap: sn, roughness: 1, color: new THREE.Color(0xffffff) });
      m.needsUpdate = true;
    }
    this.sideTex = new THREE.Texture();
    this.sideTex.offset = off;
  }

  /** Where the realistic roadside must stand clear: jump gaps, landmarks, tunnels. */
  private natureBlocks(): Block[] {
    const out: Block[] = [];
    for (const e of this.ents.values()) if (e.userData.gap && e.visible) out.push(e.userData.gap > 5 ? { z0: e.position.z - 14, z1: e.position.z + 3, side: 0, reach: 1e3 } : { z0: e.position.z - e.userData.gap - 1, z1: e.position.z + 2.8, side: 0, reach: ROAD_W / 2 + 3.4 });
    for (const p of this.placed) {
      const z = p.obj.position.z;
      if (z < -230 || z > 30) continue;
      if (p.side === 2) out.push({ z0: z - p.len / 2 - 4, z1: z + p.len / 2 + 4, side: 0, reach: ROAD_W / 2 + 14 });
      else if (p.side !== 0 && p.len >= 4) out.push({ z0: z - p.len / 2 - 3, z1: z + p.len / 2 + 3, side: p.side, reach: ROAD_W / 2 + 16 });
    }
    return out;
  }

  private scenery(side: number): THREE.Group {
    if (FOREST) return B.giantTree(side, ROAD_W, side > 0); // right side: across the river
    if (DESERT) return B.desertScene(side, ROAD_W);
    return this.building(side);
  }

  /** The forest's covered stretch: the lost temple's passage (a hollow log if the scans never came). */
  private passage(end: 'in' | 'out' | null): THREE.Group {
    return NATURE ? T.templeBay(end, ROAD_W, (t) => B.plank(t, '#3d4a2c', '#ffd873', 6, 1.2)) : B.hollowLogBay(end, ROAD_W);
  }

  /** Small things along the edge of the run. */
  private kerbProp(side: number): THREE.Group {
    if (FOREST) return B.forestProp(side, ROAD_W, side > 0);
    if (DESERT) return B.desertProp(side, ROAD_W);
    return this.sideProp(side);
  }

  /** Water, fireflies and the sandworm: alive in the menu fly-by as well as in the run. */
  private ambient(move: number, t: number, dt: number) {
    R.CLOCK.time.value = t % 3600;
    R.CLOCK.travel.value += move;
    this.scene.fog!.color.setRGB(t % 3600, R.CLOCK.travel.value, 0, THREE.LinearSRGBColorSpace); // clocks for the drifting mist (see realism.ts)
    if (this.roadNor) this.roadNor.offset.y = (this.roadTex.offset.y * 3) % 1;
    const blocks = this.natureBlocks();
    this.fauna.update(dt, move, (x, z) => blocks.some((b) => z > b.z0 && z < b.z1 && (b.side === 0 || Math.sign(x) === b.side) && Math.abs(x) < b.reach), DESERT ? (x, z) => duneH(x, z - R.CLOCK.travel.value) : undefined);
    this.dunes?.update();
    if (this.water) {
      const u = this.water.uniforms;
      u.uTime.value = t % 1000;
      u.uScroll.value = (u.uScroll.value + move) % 2000;
    }
    if (this.flies) {
      const u = this.flies.uniforms;
      u.uTime.value = t % 1000;
      u.uScroll.value = (u.uScroll.value + move) % u.uLen.value;
    }
    if (this.worm) {
      this.worm.narrow = this.camera.aspect < 0.8;
      this.worm.update(dt, move);
    }
  }

  private building(side: number): THREE.Group {
    const g = new THREE.Group();
    const w = rand(6, 9);
    const h = rand(5, 13);
    const d = 7;
    const shell = new RoundedBoxGeometry(w, h, d, 2, 0.1);
    const uv = shell.getAttribute('uv') as THREE.BufferAttribute;
    const nx = Math.max(1, Math.round(w / 3)) / 3, ny = Math.max(1, Math.round(h / 3.1)) / 3;
    const shift = Math.floor(Math.random() * 3) / 3;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * nx + shift, uv.getY(i) * ny);
    const body = new THREE.Mesh(shell, R.facade());
    body.position.set(0, h / 2, 0);
    g.add(body);
    const face = -side * (w / 2);
    for (let y = 5; y < h - 1; y += 3) {
      if (Math.random() < 0.55) {
        const bw = rand(1.6, 3);
        const bz = rand(-2, 2);
        const slab = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, bw), this.mats.concrete);
        slab.position.set(face - side * 0.45, y, bz);
        g.add(slab);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.7, bw), this.mats.rail);
        rail.position.set(face - side * 0.88, y + 0.4, bz);
        g.add(rail);
        if (Math.random() < 0.5) {
          const clothes = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, 0.5), this.colMat(pick([0xe23c3c, 0x2f6fd6, 0xffc83d, 0xd946ef]), 1));
          clothes.position.set(face - side * 0.9, y + 0.55, bz + rand(-0.5, 0.5));
          g.add(clothes);
        }
      }
      if (Math.random() < 0.4) {
        const ac = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 0.8), this.mats.white);
        ac.position.set(face - side * 0.25, y + 1.3, rand(-2.8, 2.8));
        g.add(ac);
      }
    }
    const shutter = new THREE.Mesh(new THREE.PlaneGeometry(d * 0.75, 2.3), this.mats.shutter);
    shutter.position.set(face - side * 0.01, 1.2, 0);
    shutter.rotation.y = -side * Math.PI / 2;
    g.add(shutter);
    if (Math.random() < 0.45) {
      const table = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 2.6), this.mats.wood);
      table.position.set(face - side * 1.4, 0.65, rand(-1.5, 1.5));
      g.add(table);
      const fruit = [0xff5a3c, 0xffb627, 0x8bc34a, 0xff8f3d, 0xffe066];
      for (let i = 0; i < 9; i++) {
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), this.colMat(pick(fruit), 0.6));
        f.position.set(table.position.x + rand(-0.4, 0.4), 1.15, table.position.z + rand(-1.1, 1.1));
        g.add(f);
      }
    }
    // Shop front: awning and a sign.
    const awningColor = pick([0xe23c3c, 0x1f9a63, 0x2f6fd6, 0xf28c28, 0x8b5cf6]);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, d * 0.86), this.colMat(awningColor, 0.7));
    awning.position.set(-side * (w / 2 + 0.75), 2.75, 0);
    awning.rotation.z = side * 0.9;
    g.add(awning);
    // Its name comes from the neighbourhood it stands in: on the wall, and on a blade sign you can read running up.
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(d * 0.74, 1.5), this.mats.white);
    wall.position.set(-side * (w / 2 + 0.03), 3.9, 0);
    wall.rotation.y = -side * Math.PI / 2;
    const blade = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.94), this.mats.white);
    blade.position.set(-side * (w / 2 + 1.6), 4.5, d / 2 - 0.4);
    for (const m of [wall, blade]) m.userData.keep = m.userData.noShadow = true;
    g.add(wall, blade);
    // Water tank on the roof (very Indian).
    if (Math.random() < 0.7) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 1.3, 14), this.mats.tank);
      tank.position.set(rand(-w / 4, w / 4), h + 0.65, rand(-1.5, 1.5));
      g.add(tank);
    }
    bake(g);
    // In parkland the same plot is a stand of trees.
    const shop = new THREE.Group(), park = new THREE.Group();
    shop.add(...g.children);
    for (const [x, z] of [[-side * rand(1, 2.5), -2], [side * rand(1, 4), 2.4]]) {
      const t = R.streetTree(rand(8, 12));
      if (t) { t.position.set(x, 0, z); park.add(t); }
    }
    g.add(shop, park);
    g.userData.shop = { shop, park, signs: [wall, blade] };
    g.position.x = side * (ROAD_W / 2 + 5 + w / 2);
    g.userData.side = side;
    return g;
  }

  private shopNo = 0;
  /** Dresses a plot for the neighbourhood it now stands in. */
  private dressPlot(b: THREE.Object3D) {
    const u = b.userData.shop as { shop: THREE.Group; park: THREE.Group; signs: THREE.Mesh[] } | undefined;
    if (!u) return;
    const h = hoodAt(this.travelled - b.position.z), green = !!h.green && u.park.children.length > 0;
    u.shop.visible = !green;
    u.park.visible = green;
    const m = shopMat(h.shops[this.shopNo++ % h.shops.length]);
    for (const s of u.signs) s.material = m;
  }

  private lamp(side: number): THREE.Group {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 5, 8), this.mats.lamp);
    pole.position.y = 2.5;
    g.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.08), this.mats.lamp);
    arm.position.set(-side * 0.6, 5, 0);
    g.add(arm);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), this.mats.bulb);
    bulb.position.set(-side * 1.15, 4.85, 0);
    g.add(bulb);
    // Sagging overhead cables to the next pole (very Indian street).
    for (const dy of [0, 0.35, 0.7]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 12; i++) {
        const f = i / 12;
        pts.push(new THREE.Vector3(0, 5.6 - dy - Math.sin(f * Math.PI) * 0.9, -f * SEG * 2));
      }
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), this.mats.wire));
    }
    g.position.x = side * (ROAD_W / 2 + 1.2);
    return g;
  }

  private tree(side: number): THREE.Group {
    const g = new THREE.Group();
    const real = R.streetTree(rand(5.5, 7.5));
    if (real) {
      real.position.x = side * (ROAD_W / 2 + 2.6);
      return real;
    }
    const blossom = Math.random() < 0.6;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 3, 7), this.mats.trunk);
    trunk.position.y = 1.5;
    trunk.rotation.z = rand(-0.12, 0.12);
    g.add(trunk);
    const mat = blossom ? pick([this.mats.pink, this.mats.pink2]) : this.mats.leaf;
    for (let i = 0; i < 5; i++) {
      const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(rand(0.9, 1.5), 1), mat);
      leaf.position.set(rand(-1, 1) - side * 0.6, rand(3.1, 4.3), rand(-1, 1));
      leaf.scale.y = 0.8;
      g.add(leaf);
    }
    g.position.x = side * (ROAD_W / 2 + 1.7);
    return g;
  }

  /** Trees, lamps, signals and planters along the kerb (painted soft-clay renders). */
  private sideProp(side: number): THREE.Group {
    const r = Math.random();
    // A few real 3D lamps keep the overhead cables running along the street.
    if (r < 0.18) return this.lamp(side);
    const name = pick<ModelName>(['tree_flower', 'tree_flower', 'tree_street', 'tree_compact', 'tree_palm', 'lamp', 'signal', 'planter']);
    const g = (name === 'tree_street' || name === 'tree_compact' ? R.streetTree(rand(5.5, 7.5)) : null) ?? model(name, side < 0 ? 0.4 : -0.4) ?? new THREE.Group();
    if (!g.children.length) g.add(standee(({ tree_flower: 'treeFlower', tree_street: 'treeStreet', tree_compact: 'treeCompact', tree_palm: 'treePalm', lamp: 'lamp', signal: 'signal', planter: 'planter' } as Record<string, PropArt>)[name], side));
    g.position.set(side * (ROAD_W / 2 + (name.startsWith('tree') ? 2.6 : 1.4)), 0.25, 0);
    return g;
  }

  /** A parked auto-rickshaw or a cow, for the pavement. */
  private parked(side: number): THREE.Group {
    const r = Math.random();
    // No vehicles on the pavement: only the odd cow (vehicles belong on the road).
    if (r < 0.55 || R.KIT.fauna.cow) return new THREE.Group(); // the real cows wander by themselves
    const g = this.cow();
    g.rotation.y = side < 0 ? 0.25 : -0.25;
    g.position.set(side * (ROAD_W / 2 + 3.4), 0.25, 0);
    return g;
  }

  private auto(): THREE.Group {
    const g = new THREE.Group();
    const green = this.mats.autoGreen;
    const yellow = this.mats.autoYellow;
    const base = new THREE.Mesh(new RoundedBoxGeometry(1.3, 0.55, 2.0, 2, 0.18), green);
    base.position.y = 0.55;
    g.add(base);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.5), green);
    nose.position.set(0, 0.95, -1.05);
    g.add(nose);
    const roof = new THREE.Mesh(new RoundedBoxGeometry(1.4, 0.18, 2.0, 2, 0.08), yellow);
    roof.position.y = 2.0;
    g.add(roof);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.15, 0.12), yellow);
    back.position.set(0, 1.4, 0.95);
    g.add(back);
    for (const sx of [-0.62, 0.62]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.2, 0.07), this.mats.dark);
      post.position.set(sx, 1.4, -0.75);
      g.add(post);
    }
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.6, 0.04), this.mats.glass);
    glass.position.set(0, 1.6, -0.78);
    g.add(glass);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), this.mats.bulb);
    lamp.position.set(0, 1.0, -1.32);
    g.add(lamp);
    for (const [x, z] of [[0, -1.0], [-0.6, 0.65], [0.6, 0.65]]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 14), this.mats.dark);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.28, z);
      g.add(wheel);
    }
    return g;
  }

  private cow(): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new RoundedBoxGeometry(0.8, 0.8, 1.7, 2, 0.3), this.mats.cow);
    body.position.y = 1.0;
    g.add(body);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.6), this.mats.cow);
    head.position.set(0, 1.35, -1.05);
    g.add(head);
    for (const sx of [-0.15, 0.15]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.3, 6), this.mats.white);
      horn.position.set(sx, 1.7, -1.05);
      g.add(horn);
    }
    for (const [x, z] of [[-0.28, -0.6], [0.28, -0.6], [-0.28, 0.6], [0.28, 0.6]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.7, 0.16), this.mats.cow);
      leg.position.set(x, 0.35, z);
      g.add(leg);
    }
    return g;
  }

  private bunting(): THREE.Group {
    const g = new THREE.Group();
    const span = ROAD_W + 9;
    const n = 18;
    const colors = [0xe23c3c, 0xffc83d, 0x22b573, 0x2f6fd6, 0xf28c28, 0xd946ef];
    const tri = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.28, 0, 0), new THREE.Vector3(0.28, 0, 0), new THREE.Vector3(0, -0.5, 0)]);
    for (let i = 0; i < n; i++) {
      const x = -span / 2 + (i + 0.5) * (span / n);
      const sag = 1.1 * (1 - Math.pow((2 * x) / span, 2));
      const f = new THREE.Mesh(tri, new THREE.MeshBasicMaterial({ color: colors[i % colors.length], side: THREE.DoubleSide }));
      f.position.set(x, 7.2 - sag, 0);
      g.add(f);
    }
    return g;
  }

  private brakeGeo = new THREE.PlaneGeometry(0.44, 0.44);
  private brakeMat = new THREE.MeshBasicMaterial({
    map: canvasTexture(64, 64, (g) => {
      const r = g.createRadialGradient(32, 32, 2, 32, 32, 32);
      r.addColorStop(0, 'rgba(255,120,90,1)');
      r.addColorStop(0.25, 'rgba(255,40,30,0.95)');
      r.addColorStop(1, 'rgba(255,20,20,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 64);
    }),
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  private contactMat?: THREE.MeshBasicMaterial;
  /** The soft dark patch right under a thing that plants it on the ground (the sun's shadow falls to one side). */
  private contact(w: number, len: number, z: number): THREE.Mesh {
    this.contactMat ??= new THREE.MeshBasicMaterial({
      map: canvasTexture(64, 64, (g) => {
        const r = g.createRadialGradient(32, 32, 6, 32, 32, 32);
        r.addColorStop(0, 'rgba(22,14,26,0.72)');
        r.addColorStop(0.6, 'rgba(22,14,26,0.5)');
        r.addColorStop(1, 'rgba(22,14,26,0)');
        g.fillStyle = r;
        g.fillRect(0, 0, 64, 64);
      }),
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, len, 1, 8), this.contactMat); // rows, so it follows the hills
    m.rotation.x = -Math.PI / 2;
    m.position.set(0, 0.05, z);
    m.userData.noShadow = true;
    m.renderOrder = -1;
    return m;
  }

  /** Opens the ground over a gap (its near edge at z = 0): what lies below shows through. */
  private hole(w: number, d: number) {
    const hole = new THREE.Mesh(new THREE.PlaneGeometry(w, d, Math.ceil(w / 4), Math.ceil(d / 3)), HOLE_MAT);
    hole.rotation.x = -Math.PI / 2;
    hole.position.set(0, 0.02, -d / 2);
    hole.renderOrder = -1;
    hole.userData.noShadow = true;
    return hole;
  }
  private make(kind: Ent['kind'], variant: number, label = ''): THREE.Object3D {
    // Reuse like for like: building one mid-run (new shapes and textures to upload) is a visible hitch.
    const key = kind === 'scooter' ? `scooter${VEHICLES[variant % VEHICLES.length]}${variant % VEHICLES.length === 4 ? 'b' : ''}` : kind === 'gate' || kind === 'chasm' ? kind + label : kind;
    const pool = (this.pools[key] ??= []);
    const reused = pool.pop();
    if (reused) {
      reused.visible = true;
      reused.rotation.set(0, 0, 0);
      reused.userData.placed = false;
      return reused;
    }
    const g = new THREE.Group();
    g.userData.pool = key;
    switch (kind) {
      case 'coin': {
        if (XMAS && variant % 4 === 0 && hasModel('gifts')) {
          // Christmas: some coins are little spinning gift boxes (same value as a coin).
          const sp = new THREE.Group();
          sp.rotation.x = Math.PI / 2;
          sp.position.y = 0.85;
          sp.name = 'spin';
          const gm = model('gifts')!;
          gm.scale.setScalar(0.62);
          gm.rotation.x = -Math.PI / 2;
          gm.position.z = 0.3;
          sp.add(gm);
          g.add(sp);
          break;
        }
        // One geometry and one material for every coin (the darker rim is in vertex colours):
        // a single draw call per coin per pass instead of three, and no shadow (they float).
        const coin = new THREE.Mesh(this.coinGeo(), this.coinMat ??= Object.assign(this.mats.coin.clone(), { vertexColors: true }));
        coin.userData.noShadow = true;
        coin.rotation.x = Math.PI / 2;
        coin.position.y = 0.85;
        coin.name = 'spin';
        g.add(coin);
        break;
      }
      case 'break': {
        g.add(this.hole(ROAD_W + 4.8, BREAK_LEN), T.pathBreak(ROAD_W));
        g.userData.gap = BREAK_LEN;
        break;
      }
      case 'gate': {
        const w = LANE_W * 0.95;
        // Each investment kind has its own portico (blender/parts/gate_<kind>.json); F&O glows red.
        const bank = (FOREST && NATURE ? T.vaultDoor(label, ASSETS[label as Asset]?.label ?? 'BANK FD') : null) ?? (hasModel(('gate_' + label) as ModelName) ? model(('gate_' + label) as ModelName) : null) ?? model('gate_bank');
        if (bank) {
          // INVEST gate as a little bank portico (blender/parts/gate_bank.json); the green glow stays
          // so it still reads as "run through me" at a glance.
          g.add(bank);
          const glowMat = label === 'fno' ? (this.fnoGlow ??= Object.assign(this.mats.gateGlow.clone(), { color: new THREE.Color(0xff5a6e) })) : this.mats.gateGlow;
          const glow = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.1, 3.0), glowMat);
          glow.position.set(0, 1.62, -0.3);
          glow.name = 'glow';
          g.add(glow);
          break;
        }
        for (const sx of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.4, 0.3), this.mats.gate);
          post.position.set((sx * w) / 2, 1.7, 0);
          g.add(post);
        }
        const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.9, 0.25), [this.mats.gate, this.mats.gate, this.mats.gate, this.mats.gate, new THREE.MeshBasicMaterial({ map: this.signs.invest }), this.mats.gate]);
        top.position.y = 3.6;
        g.add(top);
        const glow = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.1, 3.2), this.mats.gateGlow);
        glow.position.y = 1.65;
        glow.name = 'glow';
        g.add(glow);
        break;
      }
      case 'sale': {
        if (FOREST && NATURE) {
          g.add(T.lootStall());
          break;
        }
        const cart = new THREE.Mesh(new RoundedBoxGeometry(1.9, 1.1, 1.3, 2, 0.15), this.mats.wood);
        cart.position.y = 0.95;
        g.add(cart);
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.15, 1.6), this.mats.red);
        canopy.position.y = 2.6;
        g.add(canopy);
        for (const sx of [-1, 1]) {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6), this.mats.dark);
          pole.position.set(sx * 0.95, 1.8, 0.5);
          g.add(pole);
        }
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.55), new THREE.MeshBasicMaterial({ map: this.signs.sale }));
        sign.position.set(0, 3.0, 0.8);
        g.add(sign);
        // Shiny "stuff" piled on the cart.
        for (let i = 0; i < 5; i++) {
          const box = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.3, 0.35), new THREE.MeshStandardMaterial({ color: pick([0xff6b9a, 0x6bd6ff, 0xffd166, 0xa78bfa]) }));
          box.position.set(-0.7 + i * 0.35, 1.65, rand(-0.3, 0.3));
          g.add(box);
        }
        break;
      }
      case 'fee': {
        if (FOREST && NATURE) {
          g.add(T.tollWall());
          break;
        }
        const rope = CITY ? model('fee_casino') : null; // the wild worlds use the plain toll barrier
        if (rope) {
          // FEE hurdle as a casino velvet-rope entry with a neon sign (blender/parts/fee_casino.json).
          g.add(rope);
          break;
        }
        for (const sx of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.0, 0.18), this.mats.dark);
          post.position.set(sx * 1.05, 0.5, 0);
          g.add(post);
        }
        const bar = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.28, 0.16), new THREE.MeshStandardMaterial({ map: this.bars }));
        bar.position.y = 0.78;
        g.add(bar);
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.34), new THREE.MeshBasicMaterial({ map: this.signs.fee }));
        sign.position.set(0, 1.15, 0.09);
        g.add(sign);
        break;
      }
      case 'chasm': {
        if (!CITY) {
          // Forest: the trail runs out along a snapped bough, the next bough waits across the gap.
          // Desert: a canyon crack with a sandworm's maw turning at the bottom.
          g.add(this.hole(34, 11));
          if (FOREST) g.add(B.forestChasm(ROAD_W));
          else {
            const c = B.desertChasm(ROAD_W);
            g.add(c.obj);
            g.userData.anim = (t: number) => c.animate(t);
          }
          if (FOREST && NATURE) for (const sx of [-1, 1]) {
            const post = T.templePost(7.4);
            post.position.set(sx * (ROAD_W / 2 + 1.5), 0, 7);
            g.add(post);
          }
          else for (const sx of [-1, 1]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7, 0.5), B.clay(FOREST ? 0x5c4030 : 0x8a3f22, 0.9));
            post.position.set(sx * (ROAD_W / 2 + 0.7), 3.5, 7);
            g.add(post);
          }
          const board = sign('EMERGENCY FUND JUMP', '#b8452c', '#fff4dc', ROAD_W + 1.2, 2, { sub: `SAVE ₹${label} THIS STAGE TO CLEAR IT` });
          board.position.set(0, 6.6, 7);
          g.add(board);
          g.userData.gap = 11;
          break;
        }
        if (hasModel('flyover_break')) {
          // The broken flyover (blender/scripts/build_flyover.py): torn deck ends, rebar, a snapped
          // pillar and a little city 22 m below. A "hole" drawn right after the ground clears the
          // depth over the gap, so the city shows through the road instead of being hidden by it.
          g.add(this.hole(34, 11));
          const piece = model('flyover_break');
          if (piece) g.add(piece);
          for (const sx of [-1, 1]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7, 0.5), this.mats.dark);
            post.position.set(sx * (ROAD_W / 2 + 0.7), 3.5, 7);
            g.add(post);
          }
          const board = sign('EMERGENCY FUND JUMP', '#b8452c', '#fff4dc', ROAD_W + 1.2, 2, { sub: `SAVE ₹${label} THIS STAGE TO CLEAR IT` });
          board.position.set(0, 6.6, 7);
          g.add(board);
          // The line traffic waits at.
          const line = new THREE.Mesh(new THREE.PlaneGeometry(LANE_W * 3, 0.38, 12, 1), new THREE.MeshStandardMaterial({ color: 0xf4efe2, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
          line.rotation.x = -Math.PI / 2;
          line.position.set(0, 0.04, STOP_LINE - 0.45);
          line.userData.noShadow = true;
          g.add(line);
          g.userData.gap = 11;
          break;
        }
        // Fallback (models not loaded): a ramp, a dark gap and the far side.
        const ramp = new THREE.Mesh(new THREE.BoxGeometry(ROAD_W, 0.5, 6), new THREE.MeshStandardMaterial({ color: 0xf2c230, roughness: 0.8 }));
        ramp.position.set(0, 0.25, 4.2);
        ramp.rotation.x = -0.12;
        g.add(ramp);
        const pit = new THREE.Mesh(new THREE.BoxGeometry(ROAD_W + 0.4, 0.2, 11), new THREE.MeshBasicMaterial({ color: 0x1a1026 }));
        pit.position.set(0, 0.03, -5.5);
        pit.userData.noShadow = true;
        g.add(pit);
        for (const z of [0.2, -11]) {
          const edge = new THREE.Mesh(new THREE.BoxGeometry(ROAD_W + 0.6, 0.6, 0.6), new THREE.MeshStandardMaterial({ color: 0x9a8f86, roughness: 1, flatShading: true }));
          edge.position.set(0, 0.15, z);
          g.add(edge);
        }
        for (const sx of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7, 0.5), this.mats.dark);
          post.position.set(sx * (ROAD_W / 2 + 0.7), 3.5, 7);
          g.add(post);
        }
        const board = sign('EMERGENCY FUND JUMP', '#b8452c', '#fff4dc', ROAD_W + 1.2, 2, { sub: `SAVE ₹${label} THIS STAGE TO CLEAR IT` });
        board.position.set(0, 6.6, 7);
        g.add(board);
        break;
      }
      case 'magnet':
      case 'shield':
      case 'sip': {
        const color = { magnet: 0xe23c3c, shield: 0x2f6fd6, sip: 0x14b8a6 }[kind];
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 16), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.9, transparent: true, opacity: 0.85 }));
        orb.position.y = 1.1;
        orb.name = 'spin';
        orb.userData.noShadow = true;
        g.add(orb);
        const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTexture({ magnet: '🧲', shield: '🛡️', sip: '🔁' }[kind], 'rgba(0,0,0,0)', '#ffffff', 128, 128, 'Apple Color Emoji'), transparent: true, depthWrite: false }));
        label.scale.setScalar(0.8);
        label.position.y = 1.1;
        g.add(label);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.06, 8, 32), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        ring.position.y = 1.1;
        ring.name = 'ring';
        g.add(ring);
        break;
      }
      case 'scooter': {
        if (!CITY) {
          // Boars, rolling logs, stags and ox-wagons; tumbleweeds, tortoises, giant beetles, caravans.
          const vn = VEHICLES[variant % VEHICLES.length];
          const th = natureObstacle(WORLD as Wild, vn) ?? B.laneThing(WORLD as 'forest' | 'desert', vn);
          const box = new THREE.Box3().setFromObject(th.obj);
          const wide = Math.max(box.max.x, -box.min.x) * 2;
          if (wide > 2.4) {
            th.obj.scale.multiplyScalar(2.4 / wide); // stays inside its own lane
            box.setFromObject(th.obj);
          }
          th.obj.position.z = 0.6 - box.max.z; // collision point at the back, like the vehicles
          g.add(th.obj);
          g.add(this.contact((box.max.x - box.min.x) * 1.15, (box.max.z - box.min.z) * 1.25 + 0.3, 0.6 - (box.max.z - box.min.z) / 2));
          if (th.anim) g.userData.anim = th.anim;
          break;
        }
        // Traffic: painted 3D vehicles driving the same way, slower than Kip.
        // Seen from behind as you catch them up (the paint is mirrored front-to-back, which reads fine at speed).
        let vn = (TEST_VEHICLE ?? VEHICLES[variant % VEHICLES.length]) as ModelName;
        if (variant % VEHICLES.length === 4 && hasModel('moto')) vn = 'moto'; // motorbikes among the scooters
        else if (XMAS && vn === 'rider' && hasModel('rider_xmas')) vn = 'rider_xmas'; // Santa hat + red scarf
        const v = vehicle(vn);
        if (v) {
          // The collision point is the back bumper: long vehicles extend ahead of it.
          const len = new THREE.Box3().setFromObject(v).getSize(new THREE.Vector3()).z;
          v.position.z = -len / 2 + 0.6;
          g.add(v);
          // Brake lights: a soft red glow at each back corner while it slows or waits.
          const wide = new THREE.Box3().setFromObject(v).getSize(new THREE.Vector3()).x;
          const lights = new THREE.Group();
          lights.name = 'brake';
          for (const sx of vn === 'rider' || vn === 'rider_xmas' || vn === 'moto' ? [0] : [-1, 1]) {
            const l = new THREE.Mesh(this.brakeGeo, this.brakeMat);
            l.position.set(sx * wide * 0.36, vn === 'bus' ? 0.95 : 0.78, 0.68);
            l.userData.noShadow = true;
            lights.add(l);
          }
          lights.visible = false;
          g.add(lights);
          g.add(this.contact(vn === 'bus' ? 2.7 : vn === 'taxi' || vn === 'car' ? 2.2 : vn === 'auto' ? 1.8 : 1, len * 1.12, v.position.z));
          break;
        }
        if (variant % 2 === 0) {
          g.add(standee('auto', 1));
          break;
        }
        const color = [0x2f6fd6, 0xe23c3c, 0xf5f5f5, 0x22b573][variant % 4];
        const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.2 });
        const body = new THREE.Mesh(new RoundedBoxGeometry(0.55, 0.55, 1.5, 2, 0.2), paint);
        body.position.y = 0.6;
        g.add(body);
        const front = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 0.25), paint);
        front.position.set(0, 0.95, -0.7);
        g.add(front);
        for (const z of [-0.65, 0.6]) {
          const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.1, 8, 16), this.mats.dark);
          wheel.rotation.y = Math.PI / 2;
          wheel.position.set(0, 0.3, z);
          g.add(wheel);
        }
        const rider = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.6, 4, 8), new THREE.MeshStandardMaterial({ color: pick([0xf2c14e, 0x5b8def, 0xe76f51, 0x2a9d8f]) }));
        rider.position.set(0, 1.45, 0.15);
        g.add(rider);
        const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), new THREE.MeshStandardMaterial({ color: 0x222831, roughness: 0.3 }));
        helmet.position.set(0, 2.0, 0.12);
        g.add(helmet);
        break;
      }
    }
    return g;
  }

  // ---- Per frame ------------------------------------------------------------------------

  burst(color: number, n = 8) {
    const c = new THREE.Color(color), k = this.kip.sprite.position;
    for (let i = 0; i < n * 1.5; i++) {
      const a = rand(0, Math.PI * 2), o = rand(0.45, 0.7); // a ring round him: from one point they add up to a glowing blob
      this.motes.emit({ x: k.x + Math.cos(a) * o, y: k.y + 0.95 + Math.sin(a) * o, z: k.z - 0.5 }, { x: Math.cos(a) * rand(1.5, 3.5), y: Math.sin(a) * 2 + rand(1.5, 3), z: rand(-2, 1) }, c, { size: rand(0.05, 0.13), life: rand(0.3, 0.55), fall: 9, alpha: 0.9 });
    }
  }
  /** A close shave: sparks streak off the side the danger passed on. */
  graze(side: number) {
    const c = new THREE.Color(0xbfe4ff), k = this.kip.sprite.position;
    for (let i = 0; i < 16; i++) this.motes.emit({ x: k.x + side * 0.6, y: k.y + rand(0.3, 1.4), z: k.z - 0.6 }, { x: side * rand(0.2, 1.6), y: rand(-0.2, 1.4), z: rand(6, 13) }, c, { size: rand(0.08, 0.2), life: rand(0.25, 0.5), fall: 3 });
  }
  /** What the ground gives up under Kip's feet: sand, leaf litter, or a little road dust. */
  private dust(n: number, x: number, speed: number, out: number) {
    if (this.quality < 1) return;
    for (let i = 0; i < n; i++) this.motes.emit({ x: x + rand(-0.22, 0.22), y: 0.08, z: rand(-0.05, 0.25) }, { x: rand(-out, out), y: rand(0.3, 1.1), z: speed * rand(0.35, 0.7) }, DUST, { size: rand(0.16, 0.4), life: rand(0.3, 0.55), fall: 1.5, dust: 1, alpha: DESERT ? 0.5 : FOREST ? 0.3 : 0.2 });
  }
  private stepN = 0;

  hurt() {
    this.shake = 0.5;
    this.burst(0xffd54a, 9); // coins knocked loose
    this.burst(0xffffff, 5);
    this.popT = 0.22;
  }
  private popT = 0;
  /** Things Kip has just crashed into, tumbling or swerving out of the way. */
  private flung: { o: THREE.Object3D; v: THREE.Vector3; spin: THREE.Vector3; g: number; life: number }[] = [];
  private fling(o: THREE.Object3D, e: Ent, s: State) {
    const side = Math.sign(e.lane - s.laneX) || Math.sign(e.lane) || (Math.random() < 0.5 ? -1 : 1);
    const light = e.kind !== 'scooter' || (!CITY && JUMPABLE.has(VEHICLES[e.variant % VEHICLES.length]));
    if (e.dropped) {
      this.flung.push({ o, v: new THREE.Vector3(0, 0, -3.2), spin: new THREE.Vector3(-3.5, 0, 0), g: 22, life: 1.1 });
      return;
    }
    this.flung.push(light
      ? { o, v: new THREE.Vector3(side * rand(5, 8), rand(6, 8), -rand(9, 13)), spin: new THREE.Vector3(-rand(5, 9), rand(-4, 4), -side * rand(3, 7)), g: 20, life: 1.1 }
      : { o, v: new THREE.Vector3(side * 8.5, 2.4, -17), spin: new THREE.Vector3(0, -side * 0.75, -side * 0.12), g: 16, life: 1.25 });
  }
  private flying(dt: number, move: number) {
    const pits: number[] = [];
    if (this.flung.length) for (const o of this.ents.values()) if (o.userData.kind === 'break') pits.push(o.position.z + move);
    let edge: number | null = null; // where the road ends, if a gap is in view
    if (this.flung.length) for (const o of this.ents.values()) if (o.userData.kind === 'chasm') edge = Math.max(edge ?? -Infinity, o.position.z + move);
    for (const f of this.flung) {
      f.life -= dt;
      f.v.y -= f.g * dt;
      f.o.position.addScaledVector(f.v, dt);
      f.o.position.z += move;
      // Near the gap: a vehicle skids to a halt at the edge; small things that fly over it drop in.
      const nose = f.o.position.z - (f.o.userData.half ?? 0.5) * 2 + 0.6;
      if (edge !== null && f.o.userData.kind === 'scooter' && f.g < 20 && f.o.position.z > edge && nose < edge + 0.6) {
        f.o.position.z += edge + 0.6 - nose;
        f.v.z = 0;
        f.v.x *= Math.exp(-6 * dt);
        f.spin.y *= Math.exp(-6 * dt);
      }
      const over = edge !== null && f.o.position.z < edge && f.o.position.z > edge - 11 || pits.some((z) => f.o.position.z < z + 0.6 && f.o.position.z > z - BREAK_LEN) || f.o.position.y < -0.6;
      if (f.o.position.y < 0 && !over) {
        f.o.position.y = 0;
        f.v.y = Math.abs(f.v.y) * 0.35;
      }
      f.o.rotation.x += f.spin.x * dt;
      f.o.rotation.y += f.spin.y * dt;
      f.o.rotation.z += f.spin.z * dt;
      if (f.life <= 0) this.retire(f.o);
    }
    this.flung = this.flung.filter((f) => f.life > 0);
  }
  /** Out of the scene and back in the pool. */
  private retire(o: THREE.Object3D) {
    o.visible = false;
    this.scene.remove(o);
    (this.pools[o.userData.pool as string] ??= []).push(o);
  }

  private lift = 0;
  private endK = 0;
  private landed = false;
  /** How a run ends: a cartoon hang over the gap and a long tumbling drop, or The Melt's gulp. */
  private endPose(s: State, dt: number): { y: number; roll: number; sx: number; sy: number } | null {
    if (!s.over || (s.outcome !== 'fell' && s.outcome !== 'caught')) {
      this.endK = 0;
      this.landed = false;
      return null;
    }
    this.endK += dt;
    const k = this.endK, sm = THREE.MathUtils.smoothstep;
    if (s.outcome === 'caught') {
      const g = sm(k, 0.45, 1.05);
      return { y: 0.35 * Math.sin(Math.PI * Math.min(1, k / 0.35)) - g * 0.5, roll: Math.sin(k * 26) * 0.22 * (1 - g), sx: 1 + g * 0.25, sy: Math.max(0.05, 1 - g * 0.9) };
    }
    // Off the edge with a hopeful little hop, legs going, nothing underneath... then gravity.
    const f = Math.max(0, k - 0.85);
    const y = 0.95 * Math.sin(Math.PI * 0.5 * Math.min(1, k / 0.45)) - 13 * f * f;
    if (y < -17 && !this.landed) {
      this.landed = true;
      this.shake = 0.3;
    }
    return { y: Math.max(-19, y), roll: Math.sin(k * 30) * 0.2 * (1 - sm(f, 0, 0.25)) + f * 6.5, sx: 1 + 0.1 * Math.sin(k * 34), sy: 1 + (f > 0 ? 0.12 : -0.1 * Math.sin(k * 34)) };
  }
  /** Fell: the camera swings out over the edge and looks down after Kip. Caught: it pushes in. */
  private endCamera(s: State, kx: number, sh: number) {
    const k = this.endK, sm = THREE.MathUtils.smoothstep;
    if (s.outcome === 'fell') {
      const a = sm(k, 0.35, 1.25);
      this.melt.sprite.position.y -= a * 6; // it stays behind, up on the road
      this.melt.sprite.position.z += a * 6;
      this.camera.position.set(kx * 0.55 + rand(-sh, sh), 2.75 + a * 3.4 + rand(-sh, sh), 6.5 - a * 3.6);
      this.camera.lookAt(kx * (0.4 + 0.6 * a), 1.2 - a * 9, -10 + a * 8.6);
      return;
    }
    // The Melt rears up from behind and swallows him.
    const a = sm(k, 0.1, 0.8), size = 2.6 + a * 3.2;
    this.melt.sprite.position.set(THREE.MathUtils.lerp(this.melt.sprite.position.x, kx, a), -1.4 + a * 0.9 + Math.sin(k * 9) * 0.1, 4.2 - a * 3.4);
    this.melt.sprite.scale.set(size * 1.595, size * (1 + 0.08 * Math.sin(k * 11)), 1);
    this.camera.position.set(kx * 0.7 + rand(-sh, sh), 2.75 + a * 0.5 + rand(-sh, sh), 6.5 + a * 1.2);
    this.camera.lookAt(kx * 0.8, 1.4, -4);
  }
  /** Seeing stars: a burst at the moment of impact, then three circling Kip's head while he recovers. */
  private dizzy: THREE.Sprite[] = [];
  private pop?: THREE.Sprite;
  private stars(s: State, kx: number, y: number, t: number, dt: number) {
    if (!this.pop) {
      const star = (pts: number, inner: number, fill: string, edge: string) => canvasTexture(128, 128, (g) => {
        g.beginPath();
        for (let i = 0; i < pts * 2; i++) {
          const r = i % 2 ? inner : 58, a = (i / (pts * 2)) * Math.PI * 2 - Math.PI / 2;
          g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
        }
        g.closePath();
        g.fillStyle = fill;
        g.fill();
        g.lineWidth = 6;
        g.lineJoin = 'round';
        g.strokeStyle = edge;
        g.stroke();
      });
      const sprite = (map: THREE.Texture) => {
        const p = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, depthTest: false }));
        p.renderOrder = 6;
        p.visible = false;
        this.scene.add(p);
        this.renderer.initTexture(map);
        return p;
      };
      this.pop = sprite(star(11, 34, '#fff6d8', '#ff9d3c'));
      const small = star(5, 26, '#ffd54a', '#e08a1e');
      for (let i = 0; i < 3; i++) this.dizzy.push(sprite(small));
    }
    this.popT = Math.max(0, this.popT - dt);
    const p = 1 - this.popT / 0.22;
    this.pop.visible = this.popT > 0;
    this.pop.position.set(kx, y + 1.0, -0.6);
    this.pop.scale.setScalar(0.7 + 1.5 * Math.sqrt(p));
    this.pop.material.opacity = 0.95 * (1 - p);
    this.pop.material.rotation = 0.3;
    this.dizzy.forEach((d, i) => {
      const a = t * 9 + (i / 3) * Math.PI * 2;
      d.visible = s.stunT > 0 && !s.over;
      d.position.set(kx + Math.cos(a) * 0.62, y + 2.05 + Math.sin(a) * 0.12, Math.sin(a) * 0.4);
      d.scale.setScalar(0.3 * Math.min(1, s.stunT / 0.2));
    });
  }

  /** A small camera nudge (near misses). */
  nudge(amount: number) {
    this.shake = Math.max(this.shake, amount);
  }

  private lastDt = 1 / 60;
  private wind = 1;

  update(s: State, move: number, t: number, dt: number) {
    this.lastDt = dt;
    // Scroll the ground and recycle the street.
    this.roadTex.offset.y += move / this.roadTile;
    this.sideTex.offset.y += move / this.sideTile;
    this.kerbTex.offset.y += move / 2.5;
    this.grass.uniforms.uScroll.value = (this.grass.uniforms.uScroll.value + move) % this.grass.uniforms.uLen.value;
    this.bushes.uniforms.uScroll.value = (this.bushes.uniforms.uScroll.value + move) % 230;
    for (const p of this.props) {
      p.position.z += move;
      if (p.position.z > 14) {
        p.position.z -= SIDE_COUNT * SEG;
        p.visible = true;
        this.dressPlot(p);
      }
    }
    this.updateJourney(move, t);
    this.cullFar();
    this.nature?.update(move, this.camera.position, this.natureBlocks());
    // Nothing from the street may stand over the broken flyover's gap (it's open air down there).
    for (const e of this.ents.values()) {
      if (!e.userData.gap || !e.visible) continue;
      const deep = e.userData.gap > 5, z0 = e.position.z - e.userData.gap - 1.5, z1 = e.position.z + (deep ? 1.5 : 3);
      for (const p of this.props) if (p.position.z > z0 - (deep ? 0 : 2) && p.position.z < z1 + (deep ? 0 : 2) && (deep || Math.abs(p.position.x) < 9)) p.visible = false;
      for (const p of this.placed) if ((deep || p.len < 7) && p.obj.position.z > z0 - p.len / 2 && p.obj.position.z < z1 + p.len / 2) p.obj.visible = false;
    }
    for (const o of this.overhead) {
      o.position.z += move;
      if (o.position.z > 14) {
        o.position.z -= SIDE_COUNT * SEG;
        o.visible = true;
      }
    }

    this.speedPass.uniforms.uAmount.value = Math.min(0.16, Math.max(0, (s.speed - 18) / 13) * 0.07 + (s.burstT > 0 ? 0.09 : 0));
    // The road turns: long gentle bends left and right.
    // Sharper S-bends that swing left and right, and rolling hills that crest and dip.
    // Twisting roads ramp up with the level: gentle at first, real S-bends and crests later.
    const twist = Math.min(1, (s.level - 1) / 3);
    // Each Bengaluru road bends like the real one: 100 Feet Road runs straight, Cubbon Park winds.
    this.wind += ((CITY ? hoodAt(s.distance).curve : 1) - this.wind) * Math.min(1, dt * 0.5);
    BEND.value.x = this.wind * Math.sin(s.distance / 95) * (0.0028 + twist * 0.0016) + this.wind * Math.sin(s.distance / 37) * (0.0009 + twist * 0.0008);
    BEND.value.y = 0.00045;
    HILL.value.set(1.3 + twist * 1.1 + Math.sin(s.distance / 300) * 0.7, s.distance, 110);

    // Petals drift down and back past you.
    const pp = this.petals.geometry.attributes.position as THREE.BufferAttribute;
    const pn = Math.min(pp.count, this.petals.geometry.drawRange.count);
    for (let i = 0; i < pn; i++) {
      // City petals and forest leaves drift down; desert sand streams sideways in the wind.
      let y = pp.getY(i) - (DESERT ? 0.15 : FOREST ? 0.55 : 0.9) * dt;
      let z = pp.getZ(i) + move;
      let x = pp.getX(i) + (DESERT ? (7 + (i % 5)) * dt : Math.sin(t * 2 + i) * (FOREST ? 0.02 : 0.01));
      if (y < 0.1) y = DESERT ? 2.5 : 9;
      if (z > 8) z -= 78;
      if (x > 18) x -= 36;
      pp.setXYZ(i, x, y, z);
    }
    pp.needsUpdate = true;
    if (this.snow) {
      const sp = this.snow.geometry.attributes.position as THREE.BufferAttribute;
      const sn = Math.min(sp.count, this.snow.geometry.drawRange.count); // only the flakes being drawn
      for (let i = 0; i < sn; i++) {
        let y = sp.getY(i) - (1.1 + (i % 7) * 0.12) * dt;
        let z = sp.getZ(i) + move;
        const x = sp.getX(i) + Math.sin(t * 0.9 + i * 1.7) * 0.012 + 0.004;
        if (y < 0) y = 12;
        if (z > 8) z -= 88;
        sp.setXYZ(i, x > 18 ? x - 36 : x, y, z);
      }
      sp.needsUpdate = true;
    }

    this.startLine.position.z += move;
    this.startLine.visible = this.startLine.position.z < 14;
    if (this.train) {
      this.train.position.z += move * 0.2 + dt * 26;
      if (this.train.position.z > 60) this.train.position.z = -260 - Math.random() * 120;
    }
    this.ambient(move, t, dt);

    // Things on the road.
    const live = new Set<number>();
    for (const e of s.ents) {
      if (e.done && e.kind !== 'gate' && e.kind !== 'chasm' && e.kind !== 'break') {
        const hitObj = e.kind === 'scooter' || e.kind === 'fee' || e.kind === 'sale' ? this.ents.get(e.id) : undefined;
        if (hitObj) {
          this.ents.delete(e.id);
          this.fling(hitObj, e, s);
        }
        continue;
      }
      live.add(e.id);
      let o = this.ents.get(e.id);
      if (!o) {
        o = this.make(e.kind, e.variant, e.kind === 'chasm' ? String(jumpNeed(s.level)) : e.kind === 'gate' ? (e.asset ?? 'fd') : '');
        o.userData.kind = e.kind;
        this.ents.set(e.id, o);
        prepare(o);
        this.scene.add(o);
      }
      if (e.kind === 'scooter') {
        // Traffic glides between lanes. It stays in view while it's beside and behind Kip, and only
        // hides once its *front* has passed the camera (long vehicles were vanishing mid-pass).
        o.position.set((e.x ?? e.lane) * LANE_W, 0, -e.z);
        // Solid for exactly as long as it looks.
        if (o.userData.half === undefined) o.userData.half = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).z / 2;
        e.len ??= Math.max(0.3, o.userData.half * 2 - 0.9);
        // In Kip's lane (or already crashed into) it would drive through Kip and the camera: hide it
        // just after Kip. In the next lane it stays visible right past him until its nose clears the camera.
        const sameLane = Math.abs((e.x ?? e.lane) - s.laneX) < 0.6;
        o.visible = sameLane ? e.z > -1.2 : e.z + o.userData.half > -6.6;
      } else o.position.set(e.lane * LANE_W, 0, -e.z);
      if (e.kind === 'scooter') {
        // Legs, wheels and rolling logs go only as fast as the thing itself: they stop when it stops.
        o.userData.clock = ((o.userData.clock as number) ?? t) + dt * (e.speed ? (e.v ?? e.speed) / e.speed : 1);
        const lights = o.getObjectByName('brake');
        if (lights) {
          lights.visible = (e.brake ?? 0) > 0.4;
          // The nose dips under braking and settles back level once stopped.
          o.rotation.x = -0.022 * (e.brake ?? 0) * Math.min(1, (e.v ?? 0) / 3);
        }
      }
      (o.userData.anim as ((t: number, o: THREE.Object3D) => void) | undefined)?.(e.kind === 'scooter' ? (o.userData.clock as number) : t, o);
      if (e.kind === 'coin') {
        const spin = o.getObjectByName('spin')!;
        spin.rotation.z = t * 4 + e.id;
        spin.position.y = 0.85 + Math.sin(t * 5 + e.id) * 0.08;
      }
      if (e.kind === 'magnet' || e.kind === 'shield' || e.kind === 'sip') {
        const ring = o.getObjectByName('ring')!;
        ring.rotation.y = t * 3;
        o.position.y = Math.sin(t * 4 + e.id) * 0.15;
      }
      o.scale.setScalar(s.spot?.id === e.id ? 1 + Math.sin(t * 8) * 0.06 : 1);
      if (e.kind === 'gate') {
        const glow = o.getObjectByName('glow') as THREE.Mesh;
        (glow.material as THREE.MeshBasicMaterial).opacity = e.done ? 0.6 : 0.22 + Math.sin(t * 6) * 0.08;
        // Gone once Kip is through, before the (lower) camera passes it: no full-screen green wash.
        glow.visible = e.z > -0.4;
      }
    }
    for (const [id, o] of this.ents) {
      if (live.has(id)) continue;
      this.retire(o);
      this.ents.delete(id);
    }

    // Kip.
    const kx = s.laneX * LANE_W;
    const jy0 = jumpHeight(s);
    // Clear whatever he's hopping over: the arc lifts to its roof, and settles again after.
    const over = jy0 > 0 && !s.leap && s.ents.some((e) => e.kind === 'scooter' && !e.done && JUMPABLE.has(VEHICLES[e.variant % VEHICLES.length]) && Math.abs((e.x ?? e.lane) - s.laneX) < 0.6 && e.z < 3.5 && e.z > -(e.len ?? 1) - 0.5);
    this.lift += ((over ? 0.75 : 0) - this.lift) * Math.min(1, dt * 11);
    let jy = jy0 + this.lift * Math.min(1, jy0);
    const km = this.kipMotion(s, kx, jy, dt);
    const end = this.endPose(s, dt);
    if (end) {
      jy = end.y;
      km.roll = end.roll;
      km.sx *= end.sx;
      km.sy *= end.sy;
      km.y = 0;
    }
    this.flying(dt, move);
    this.stars(s, kx, jy, t, dt);
    this.kip.sprite.position.set(kx + km.x, jy + 0.05 + km.y, km.z);
    this.kip.sprite.material.rotation = km.roll;
    this.kip.sprite.scale.set(this.kipBackW * km.sx, this.kipH * km.sy, 1);
    this.kip.sprite.material.color.setHex(s.hurtT > 0 && Math.floor(t * 20) % 2 ? 0xff8888 : 0xffffff);
    this.kipShadow.position.x = kx + km.x * 0.5;
    this.kipShadow.scale.set(Math.max(0.2, 1 - jy * 0.25) * km.sx, Math.max(0.2, 1 - jy * 0.25), 1);
    this.kipShadow.visible = !end && !s.ents.some((e) => e.kind === 'break' && e.z < 0.2 && e.z > -BREAK_LEN);
    if (this.kip3d) {
      const total = s.leap ? LEAP_TIME : JUMP_TIME;
      const hurt = s.hurtT > 0.15;
      this.kip3d.root.position.set(kx + km.x, jy + km.y * 0.5, km.z);
      this.kip3d.pose(km.roll, km.sx, km.sy);
      this.kip3d.update(dt, {
        speed: s.speed + (s.burstT > 0 ? 12 : 0),
        air: s.jumpT > 0 ? 1 - s.jumpT / total : -1,
        hit: hurt && !this.kip3dHurt,
        idle: this.intro < 1,
        hurt,
        flash: s.hurtT > 0 && Math.floor(t * 20) % 2 === 1,
      });
      this.kip3dHurt = hurt;
    }

    // The Melt: closer to Kip (and bigger on screen) as the gap closes.
    const closeness = 1 - s.gap;
    this.melt.tick(t);
    this.melt.sprite.position.set(kx * 0.55 - 1.3 * Math.sign(kx || 1) + Math.sin(t * 1.7) * 0.35, -1.9 + closeness * 1.0 + Math.sin(t * 3) * 0.08, 4.6 - closeness * 1.2);
    this.meltLight.position.copy(this.melt.sprite.position).add(new THREE.Vector3(0, 1.5, 0));
    this.meltLight.intensity = 1.5 + closeness * 7;

    // Sparks.
    this.motes.update(dt * (s.timeScale ?? 1), (this.renderer.domElement.height * 0.5) / Math.tan((this.camera.fov * Math.PI) / 360));

    // Camera: behind and above Kip, leaning into lane changes, with a little shake on hits.
    this.shake = Math.max(0, this.shake - dt);
    const sh = this.shake * 0.5;
    if (this.intro < 1) {
      // Swing from in front of Kip (looking back at him and The Melt) round to behind him.
      // Smootherstep: starts and settles with zero speed *and* zero acceleration (no jolt).
      const i = this.intro;
      const e = i * i * i * (i * (i * 6 - 15) + 10);
      const a = Math.PI * (1 - e);
      const r = 7.4 - Math.sin(a) * 1.5 - e * 0.9;
      this.camera.position.set(kx * (0.55 * e) + Math.sin(a) * r * 0.6, 2.1 + e * 0.65, Math.cos(a) * r);
      const look = new THREE.Vector3(kx * (0.4 * e), 1.1 + e * 0.1, -10 * e + (1 - e) * 1.5);
      this.camera.lookAt(look);
      // Kip turns like a card: he narrows as the camera passes his side, then the other face
      // widens in, with a short cross-fade instead of a one-frame swap.
      const c = Math.cos(a);
      const w = 1; // always full width: Kip never turns paper-thin
      const blend = THREE.MathUtils.smoothstep(c, -0.12, 0.12); // 0 = front showing, 1 = back
      // Whip pan: at the fastest point of the swing a burst of motion blur hides the swap.
      this.whip = Math.exp(-((c / 0.32) ** 2));
      this.speedPass.uniforms.uAmount.value = Math.max(this.speedPass.uniforms.uAmount.value, this.whip * 0.6);
      this.kipFront.visible = blend < 0.999;
      this.kip.sprite.visible = blend > 0.001;
      (this.kipFront.material as THREE.SpriteMaterial).opacity = 1 - blend;
      this.kip.sprite.material.opacity = blend;
      this.kipFront.position.copy(this.kip.sprite.position);
      this.kipFront.scale.set(1.75 * (242 / 354) * w, 1.75, 1);
      this.kip.sprite.scale.x = this.kipBackW * w;
      // The Melt drifts from looming behind Kip (facing shot) to its chase spot, no jumps.
      const mz = 3.6 + (4.6 - 3.6) * e, my = 0.1 + (-1.9 - 0.1) * e, ms = 3.6 + (2.6 - 3.6) * e;
      // During the countdown The Melt looms off to Kip's side (not right behind his head), so Kip stays clear.
      this.melt.sprite.position.set(kx + (2.1 + Math.sin(t * 1.5) * 0.3) * (1 - e) - 1.3 * e, my, mz);
      this.melt.sprite.scale.set(ms * 1.595, ms, 1);
    } else {
      this.kipFront.visible = false;
      this.kip.sprite.visible = true;
      this.kip.sprite.material.opacity = 1;
      this.melt.sprite.scale.set(2.6 * 1.595, 2.6, 1);
      this.camera.position.set(kx * 0.55 + rand(-sh, sh), 2.75 + rand(-sh, sh), 6.5);
      const look = new THREE.Vector3(kx * 0.4, 1.2, -10);
      if (this.focusK > 0 && this.focusObj) {
        // Slow-mo lesson: rise and turn toward the linked places.
        const k = this.focusK * this.focusK * (3 - 2 * this.focusK);
        const f = this.focusObj.position;
        this.camera.position.y += k * 2.5;
        this.camera.position.x += k * Math.sign(f.x || 1) * 1.5;
        look.lerp(new THREE.Vector3(f.x * 0.8, 7, f.z), k * 0.85);
      }
      this.camera.lookAt(look);
      // Bank into the bends and lane changes; drop lower and closer during a Boost.
      this.camera.rotation.z += BEND.value.x * 28 + THREE.MathUtils.clamp(s.lane - s.laneX, -2, 2) * 0.03;
      if (s.burstT > 0) this.camera.position.y -= 0.5;
    }
    if (end) this.endCamera(s, kx, sh);
    {
      const lesson = this.focusK > 0 && this.focusObj ? this.focusK : 0;
      const want = this.intro < 1 ? 1 - THREE.MathUtils.smoothstep(this.intro, 0.45, 0.95) : end && s.outcome === 'caught' ? 0.8 : lesson * 0.8;
      this.lens.dof += (want - this.lens.dof) * Math.min(1, dt * 8);
      const near = this.camera.position.distanceTo(this.kip.sprite.position);
      this.lens.focus = lesson ? near + (this.camera.position.distanceTo(this.focusObj!.position) - near) * lesson : near;
    }
    // Eased, so a crash or a boost swells the view instead of snapping it.
    const want = (this.camera.aspect < 0.8 ? 74 : 60) + (s.speed - 16) * 0.5;
    const fov = this.camera.fov + (want - this.camera.fov) * Math.min(1, dt * 7);
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    // Walkthrough: a soft spotlight ring under the thing being explained.
    const spotEnt = s.spot ? s.ents.find((e) => e.id === s.spot!.id) : undefined;
    this.halo.visible = !!spotEnt;
    if (spotEnt && s.spot) {
      this.halo.position.set(spotEnt.lane * LANE_W, 0.06, -spotEnt.z);
      (this.halo.material as THREE.MeshBasicMaterial).color.setHex(SPOTS[s.spot.spot].good ? 0x22c55e : 0xef4444);
      this.halo.scale.setScalar(1 + Math.sin(t * 7) * 0.12);
    }

    this.draw(t);
  }

  private draw(t: number) {
    this.adapt(this.lastDt);
    this.grade.uniforms.uTime.value = t % 10;
    // Sun shafts follow the sun's spot on screen; fade out when it's behind or far off-frame.
    this.sunV.copy(SUN_DIR).multiplyScalar(300).add(this.camera.position).project(this.camera);
    const ru = this.rays.uniforms;
    ru.uSun.value.set(this.sunV.x * 0.5 + 0.5, this.sunV.y * 0.5 + 0.5);
    ru.uAspect.value = this.camera.aspect;
    const off = Math.max(Math.abs(this.sunV.x), Math.abs(this.sunV.y));
    ru.uAmt.value = (this.camera.aspect < 0.8 ? 0.55 : 1) * (this.sunV.z < 1 ? 1 - THREE.MathUtils.smoothstep(off, 1.1, 1.8) : 0);
    this.grass.uniforms.uTime.value = t % 1000;
    this.bushes.uniforms.uTime.value = t % 1000;
    // Lightest tiers draw straight to the screen: no glow, grade or blur passes (the renderer
    // still applies the ACES tone mapping itself), which saves several full-screen passes.
    if (this.kip3d?.ready) {
      this.kip.sprite.visible = false;
      this.kipFront.visible = false;
    }
    // The lens racks focus for the story moments only (the opening portrait, a money lesson, the
    // ending). While Kip is running everything stays sharp: you have to read the road.
    this.lens.enabled = this.lens.busy;
    if (this.quality <= 1) this.renderer.render(this.scene, this.camera);
    else this.composer.render();
  }

  /** The idle-menu fly-by: the street drifting past with no one on it. */
  idle(t: number, dt: number) {
    const move = 8 * dt;
    this.roadTex.offset.y += move / this.roadTile;
    this.sideTex.offset.y += move / this.sideTile;
    this.kerbTex.offset.y += move / 2.5;
    this.grass.uniforms.uScroll.value = (this.grass.uniforms.uScroll.value + move) % this.grass.uniforms.uLen.value;
    this.bushes.uniforms.uScroll.value = (this.bushes.uniforms.uScroll.value + move) % 230;
    for (const p of [...this.props, ...this.overhead]) {
      p.position.z += move;
      if (p.position.z > 14) p.position.z -= SIDE_COUNT * SEG;
    }
    this.nature?.update(move, this.camera.position, []);
    this.ambient(move, t, dt);
    this.kip.tick(t * 0.6);
    this.kip.sprite.position.set(0, 0.05, 0);
    if (this.kip3d) {
      this.kip3d.root.position.set(0, 0, 0);
      this.kip3d.pose(0, 1, 1);
      this.kip3d.update(dt, { speed: 16, air: -1, hit: false, idle: false, hurt: false, flash: false });
    }
    this.melt.tick(t);
    this.melt.sprite.position.set(Math.sin(t) * 0.8, -1.6, 4.6);
    this.meltLight.intensity = 6;
    this.camera.position.set(Math.sin(t * 0.2) * 1.2, 3.6, 7.8);
    this.camera.lookAt(0, 1.4, -10);
    BEND.value.x = Math.sin(t * 0.25) * 0.0007;
    this.draw(t);
  }

  clear() {
    this.planJourney();
    for (const p of this.props) p.visible = true;
    this.startLine.position.z = -3;
    for (const [, o] of this.ents) this.retire(o);
    for (const f of this.flung) this.retire(f.o);
    this.flung = [];
    this.ents.clear();
  }
}
