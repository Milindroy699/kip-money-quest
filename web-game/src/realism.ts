/**
 * What makes the worlds look real, shared by all three:
 * - a photographed HDR sky (Poly Haven, CC0) that is both the backdrop and the light source, so
 *   every surface reflects the sky it stands under;
 * - air: fog that glows toward the sun and pools low to the ground;
 * - surfaces: a rain-wet street, moving dunes, wind in leaves, sunlit tree billboards;
 * - life: animals that graze, walk and bolt (animated in the vertex shader), and birds;
 * - forest light shafts and desert sand drifting over the trail.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { variants } from './nature';
import { WORLD, type WorldName } from './theme';

type V3 = [number, number, number];
interface Air { elev: number; tint: V3; low: V3; sun: V3; away: V3; mist: number; ground: V3; leafSun: V3; leafShade: V3; envI: number; glare: number; sat: number }
const AIR: Record<WorldName, Air> = {
  city: { elev: 0.07, tint: [0.84, 0.86, 1.06], low: [1.05, 0.8, 0.68], sun: [0.82, 0.42, 0.24], away: [0.31, 0.27, 0.33], mist: 0.06, ground: [0.2, 0.17, 0.17], leafSun: [1.7, 1.25, 0.85], leafShade: [0.42, 0.42, 0.52], envI: 1.2, glare: 0.95, sat: 1.3 },
  forest: { elev: 0.15, tint: [1.0, 1.28, 1.38], low: [1.0, 1.14, 0.8], sun: [0.34, 0.52, 0.15], away: [0.03, 0.13, 0.07], mist: 0.22, ground: [0.06, 0.15, 0.04], leafSun: [0.95, 1.9, 0.5], leafShade: [0.14, 0.4, 0.14], envI: 1.2, glare: 0.9, sat: 1.12 },
  desert: { elev: 0.36, tint: [0.82, 0.98, 1.16], low: [1.16, 1.0, 0.82], sun: [0.84, 0.63, 0.40], away: [0.42, 0.46, 0.52], mist: 0.08, ground: [0.42, 0.29, 0.18], leafSun: [1.8, 1.4, 0.95], leafShade: [0.5, 0.45, 0.45], envI: 1.0, glare: 0.95, sat: 1.35 },
};
export const A = AIR[WORLD];
/** Where the photographed sun sits: low and ahead; well to the left in the desert, so every dune has a dark side. */
export const SUN = (WORLD === 'desert' ? new THREE.Vector3(-0.8, A.elev, -0.76) : new THREE.Vector3(-0.32, A.elev, -1)).normalize();
const v3 = (a: V3 | THREE.Vector3) => (Array.isArray(a) ? `vec3(${a.map((x) => x.toFixed(4)).join(',')})` : `vec3(${a.x.toFixed(4)},${a.y.toFixed(4)},${a.z.toFixed(4)})`);

/** Seconds, and metres run: shared clocks for wind, water, puddles and dunes. */
export const CLOCK = { time: { value: 0 }, travel: { value: 0 } };

export const NOISE = `
float rHash(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float rNoise(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f); return mix(mix(rHash(i), rHash(i+vec2(1,0)), f.x), mix(rHash(i+vec2(0,1)), rHash(i+vec2(1,1)), f.x), f.y); }
float rFbm(vec2 p){ return rNoise(p)*0.55 + rNoise(p*2.1+7.3)*0.3 + rNoise(p*4.3+3.1)*0.15; }
`;

/** Light focused by ripples onto a shallow bed: a drifting net of bright lines. */
export const CAUSTIC = `
float caustic(vec2 p, float t){
  // Two rippled nets sliding over each other; bright only where both lines cross or run together.
  vec2 a = p + 0.6 * vec2(sin(p.y * 1.7 + t * 1.1), cos(p.x * 1.5 - t * 0.9));
  vec2 b = p * 1.37 + 0.6 * vec2(cos(p.y * 1.3 - t * 1.3), sin(p.x * 1.9 + t * 0.8)) + 3.1;
  float n1 = 1.0 - abs(sin(a.x * 2.1) * cos(a.y * 1.9)) , n2 = 1.0 - abs(cos(b.x * 1.8) * sin(b.y * 2.2));
  return pow(clamp(n1 * n2, 0.0, 1.0), 5.0) * 1.6; }
`;
// ---- Air -------------------------------------------------------------------------------------
// Swapped into three's own fog, so every material (scanned, clay, grass) gets it for free.
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogP;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z; vFogP = mvPosition.xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogP; uniform float fogNear; uniform float fogFar;\n float fogH(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }\n float fogN(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f); return mix(mix(fogH(i), fogH(i+vec2(1,0)), f.x), mix(fogH(i+vec2(0,1)), fogH(i+vec2(1,1)), f.x), f.y); }\n#endif';
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
{
  vec3 fw = (vec4(vFogP, 0.0) * viewMatrix).xyz;
  float fs = max(dot(normalize(fw), ${v3(SUN)}), 0.0);
  vec3 fc = mix(${v3(A.away)}, ${v3(A.sun)}, fs * fs * 0.55 + pow(fs, 10.0) * 0.45);
  float ff = smoothstep(fogNear, fogFar, vFogDepth);
  float low = exp(-max(cameraPosition.y + fw.y, 0.0) * 0.35);
  // Mist lies in drifting banks. (The fog colour above is ours, so fogColor carries time and travel instead.)
  vec2 mp = vec2(cameraPosition.x + fw.x, cameraPosition.z + fw.z - fogColor.g) * vec2(0.055, 0.032) + vec2(fogColor.r * 0.05, 0.0);
  float bank = fogN(mp) * 0.65 + fogN(mp * 2.6 + 5.0) * 0.35;
  ff = max(ff, ${(A.mist * 1.5).toFixed(2)} * smoothstep(0.28, 0.78, bank) * low * smoothstep(14.0, 90.0, vFogDepth));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fc, ff);
}
#endif`;

// ---- Sky -------------------------------------------------------------------------------------
/** skyCol(dir): the photographed sky, HDR (stored as pow(c/6, 1/2.4), elevations -4 to 90). */
export const SKY_GLSL = `uniform sampler2D uSky;
vec3 skyCol(vec3 d){
  d = normalize(d);
  float u = 0.5 + (atan(d.x, -d.z) - (${Math.atan2(SUN.x, -SUN.z).toFixed(4)})) / 6.28318;
  float e = degrees(asin(clamp(d.y, -1.0, 1.0)));
  vec3 c = pow(max(texture2D(uSky, vec2(fract(u), 1.0 - (90.0 - max(e, -1.0)) / 94.0)).rgb, 0.0), vec3(2.4)) * 6.0;
  c *= mix(${v3(A.low)}, ${v3(A.tint)}, smoothstep(0.0, 28.0, e));
  // Roll the glare off but keep its colour, then deepen it: phones show this through a bright screen.
  float m = max(c.r, max(c.g, c.b));
  c *= 1.0 / (1.0 + max(m - 0.35, 0.0) * ${A.glare.toFixed(2)});
  return max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, ${A.sat.toFixed(2)}), 0.0);
}`;
export const SKY = { value: null as THREE.Texture | null };

export interface Kit { trees?: THREE.Texture[]; road?: Tex2; pave?: Tex2; wall?: THREE.Texture; fauna: Record<string, { parts: { geo: THREE.BufferGeometry; mat: THREE.Material }[]; size: THREE.Vector3 }> }
interface Tex2 { map: THREE.Texture; normal: THREE.Texture }
export const KIT: Kit = { fauna: {} };
const FAUNA: Record<WorldName, string[]> = { city: ['cow'], forest: ['deer', 'roe', 'fox', 'rabbit', 'peacock', 'ruin'], desert: ['camel', 'fennec', 'saguaro', 'pear'] };

export async function loadRealism() {
  const v = `?v=${__BUILD__}`;
  const tl = new THREE.TextureLoader();
  const tex = async (f: string, color = true) => {
    const t = await tl.loadAsync(f + v);
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const jobs: Promise<unknown>[] = [
    tl.loadAsync(`sky/${WORLD}.webp${v}`).then((t) => {
      t.generateMipmaps = false;
      t.minFilter = THREE.LinearFilter;
      t.wrapS = THREE.RepeatWrapping;
      SKY.value = t;
    }),
    ...FAUNA[WORLD].map((n) => loader.loadAsync(`fauna/${n}.glb${v}`).then((g) => void (KIT.fauna[n] = variants(g.scene)[0]))),
  ];
  if (WORLD === 'city') {
    const pair = async (k: string): Promise<Tex2> => ({ map: await tex(`nature/city/${k}_diff.webp`), normal: await tex(`nature/city/${k}_nor.webp`, false) });
    jobs.push(pair('road').then((t) => void (KIT.road = t)), pair('pave').then((t) => void (KIT.pave = t)), tex('nature/city/wall_diff.webp').then((t) => void (KIT.wall = t)), Promise.all(['a', 'c'].map((k) => tex(`nature/forest/imp_tree_${k}.webp`))).then((t) => void (KIT.trees = t)));
  }
  if (WORLD === 'forest') jobs.push(Promise.all(['a', 'c'].map((k) => tex(`nature/forest/imp_tree_${k}.webp`))).then((t) => void (KIT.trees = t)));
  await Promise.allSettled(jobs);
}

/** The sky dome, and the light it casts on everything (an environment map rendered from it). */
export function buildSky(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const mk = (env: boolean) =>
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { uSky: SKY },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `${SKY_GLSL} varying vec3 vDir;
        void main(){
          vec3 d = normalize(vDir);
          vec3 c = skyCol(d);
          float s = max(dot(d, ${v3(SUN)}), 0.0);
          ${env
            ? `c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 0.55); // softer colour in the light than in the picture, or shadows turn purple
            c = mix(${v3(A.ground)}, c, smoothstep(-0.06, 0.02, d.y));`
            : `c += ${v3(A.sun)} * (pow(s, 1800.0) * 5.0 + pow(s, 60.0) * 0.35);
          // The horizon dissolves into the same air the ground fades into.
          vec3 air = mix(${v3(A.away)}, ${v3(A.sun)}, s * s * 0.55 + pow(s, 10.0) * 0.45);
          c = mix(air, c, smoothstep(-0.02, 0.09, d.y));`}
          gl_FragColor = vec4(c, 1.0);
          ${env ? '' : '#include <tonemapping_fragment>\n#include <colorspace_fragment>'}
        }`,
    });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(320, 48, 24), mk(false));
  sky.renderOrder = -3;
  sky.userData.noShadow = true;
  scene.add(sky);
  const es = new THREE.Scene();
  es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), mk(true)));
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(es, 0.01).texture;
  scene.environmentIntensity = A.envI;
  pm.dispose();
  return sky;
}

/** Far ridges behind everything, each layer paler with distance: towers, wooded hills or mesas. */
export function buildHorizon(): THREE.Group {
  const g = new THREE.Group();
  const mix = (k: number) => new THREE.Color(...A.away).lerp(new THREE.Color(...A.sun), 0.45).multiplyScalar(k);
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  [0, 1, 2].forEach((layer) => {
    const c = document.createElement('canvas');
    c.width = 2048;
    c.height = 256;
    const x = c.getContext('2d')!;
    x.fillStyle = '#fff';
    const amp = [120, 90, 60][layer], ph = layer * 40;
    if (WORLD === 'city') {
      for (let p = 0; p < 2048; ) {
        const w = rnd(26, 80) * (1 - layer * 0.12), h = rnd(40, 60 + amp);
        x.fillStyle = '#fff';
        x.fillRect(p, 256 - h, w, h);
        if (Math.random() < 0.4) x.fillRect(p + w * 0.25, 256 - h - rnd(6, 18), w * 0.4, 20); // stair heads and tanks
        if (Math.random() < 0.2) x.fillRect(p + w * 0.5, 256 - h - rnd(20, 46), 2, 48);
        // Lit windows, brighter than the haze around them.
        x.globalCompositeOperation = 'source-atop';
        for (let wy = 256 - h + 6; wy < 250; wy += 8) for (let wx = p + 4; wx < p + w - 5; wx += 7) if (Math.random() < 0.16) {
          x.fillStyle = Math.random() < 0.7 ? '#ffd890' : '#ffeecb';
          x.globalAlpha = 0.9;
          x.fillRect(wx, wy, 3, 4);
        }
        x.globalAlpha = 1;
        x.globalCompositeOperation = 'source-over';
        p += w + rnd(-4, 14);
      }
    } else {
      x.beginPath();
      x.moveTo(0, 256);
      for (let p = 0; p <= 2048; p += WORLD === 'forest' ? 3 : 4) {
        const s = Math.sin(p * 0.0035 + ph) * 0.5 + Math.sin(p * 0.009 + ph * 2) * 0.28 + Math.sin(p * 0.023 + ph) * 0.12;
        let y = 256 - (amp * (0.62 + s * 0.5));
        if (WORLD === 'forest') y -= (p % 9 === 0 ? rnd(4, 15) : 0) * (1.2 - layer * 0.3);
        else if (layer < 2) y = 256 - Math.max(18, Math.min(amp * 0.95, (amp * (0.35 + s)) * 1.5)); // flat-topped mesas
        x.lineTo(p, y);
      }
      x.lineTo(2048, 256);
      x.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    // Nearer layers are darker and richer; the farthest is almost the air itself.
    const m = new THREE.Mesh(new THREE.PlaneGeometry(460, 46), new THREE.MeshBasicMaterial({ map: t, transparent: true, fog: false, depthWrite: false, color: mix([0.8, 0.62, 0.46][layer]), opacity: [0.75, 0.85, 0.92][layer] }));
    m.position.set((layer - 1) * 30, [22, 16, 11][layer] - 4, -246 + layer * 6);
    m.renderOrder = -2.9 + layer * 0.1;
    m.userData.noShadow = true;
    g.add(m);
  });
  return g;
}

// ---- Surface patches (world.ts's curve() runs `userData.patch` on the compiled shader) ----------
type Shader = THREE.WebGLProgramParametersWithUniforms;
export function patch(m: THREE.Material, key: string, fn: (sh: Shader) => void) {
  m.userData.patch = fn;
  m.userData.patchKey = key;
  m.needsUpdate = true;
}
const WPOS = (sh: Shader) => {
  Object.assign(sh.uniforms, { uTravel: CLOCK.travel, uClock: CLOCK.time });
  sh.vertexShader = 'uniform float uTravel; uniform float uClock; varying vec2 vGround;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n { vec4 wp = modelMatrix * vec4(position, 1.0); vGround = vec2(wp.x, wp.z - uTravel); }');
  sh.fragmentShader = 'varying vec2 vGround; uniform float uClock;\n' + NOISE + sh.fragmentShader;
};

/** Just after the rain: damp tarmac with shallow puddles that mirror the sunset. */
export function wetRoad(m: THREE.MeshStandardMaterial, amount = 1) {
  patch(m, 'wet' + amount, (sh) => {
    WPOS(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        float wetN = rFbm(vGround * vec2(0.42, 0.16));
        float puddle = smoothstep(0.56, 0.64, wetN) * ${amount.toFixed(2)};
        float damp = smoothstep(0.38, 0.6, wetN) * ${amount.toFixed(2)};
        diffuseColor.rgb *= mix(1.0, 0.62, damp) * mix(1.0, 0.7, puddle);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(mix(roughnessFactor, 0.5, damp), 0.07, puddle);')
      .replace('#include <normal_fragment_maps>', `vec3 flatN = normal;
        #include <normal_fragment_maps>
        normal = normalize(mix(normal, flatN, puddle * 0.97));`);
  });
}

/** Ground that isn't one flat repeat: big soft patches of tone (and moss, in the forest). */
export function variedGround(m: THREE.MeshStandardMaterial, tintA: V3, tintB: V3, key: string, dunes = false) {
  patch(m, 'ground' + key + dunes, (sh) => {
    WPOS(sh);
    if (dunes) {
      // Real dunes: long crests with a gentle windward side and a steep lee side.
      sh.vertexShader = NOISE + `float dune(vec2 p){
          float far = smoothstep(17.0, 52.0, abs(p.x));
          float w = p.y * 0.055 + p.x * 0.035 + rNoise(p * 0.03) * 2.2;
          float s = fract(w); float crest = s < 0.7 ? smoothstep(0.0, 0.7, s) : 1.0 - smoothstep(0.7, 1.0, s);
          return far * (crest * 4.6 + rNoise(p * 0.04) * 5.0); }\n` + sh.vertexShader
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          { vec3 w0 = (modelMatrix * vec4(position, 1.0)).xyz; vec2 q = vec2(w0.x, w0.z - uTravel);
            float h0 = dune(q), hx = dune(q + vec2(1.2, 0.0)), hz = dune(q + vec2(0.0, 1.2));
            objectNormal = normalize(vec3(h0 - hx, -(h0 - hz), 1.2)); }`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n { vec3 w1 = (modelMatrix * vec4(position, 1.0)).xyz; transformed.z += dune(vec2(w1.x, w1.z - uTravel)); }');
    }
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { float n = rFbm(vGround * 0.13); float n2 = rNoise(vGround * 0.7);
        diffuseColor.rgb *= mix(${v3(tintA)}, ${v3(tintB)}, smoothstep(0.32, 0.66, n + (n2 - 0.5) * 0.25));
        ${dunes ? 'float rp = sin((vGround.y * 1.0 + vGround.x * 0.35 + rNoise(vGround * 0.35) * 3.2) * 7.0); diffuseColor.rgb *= 1.0 + rp * 0.07 * exp(-length(vViewPosition) * 0.03);' : ''} ${key === 'moss' ? DAPPLE : ''} }`);
  });
}

/** Sun through a moving canopy: warm flecks in cool green shade. */
const DAPPLE = `{ vec2 dq = vGround * vec2(0.62, 0.42) + vec2(sin(uClock * 0.5) * 0.12, 0.0);
  float dl = rNoise(dq) * 0.6 + rNoise(dq * 2.7 + 4.0) * 0.4;
  diffuseColor.rgb *= mix(vec3(0.44, 0.56, 0.46), vec3(1.5, 1.4, 1.02), smoothstep(0.47, 0.66, dl)); }`;

/** The temple causeway: old stone slabs, moss creeping in from both edges, worn clean where feet fall. */
export function causeway(m: THREE.MeshStandardMaterial, half: number) {
  patch(m, 'causeway', (sh) => {
    WPOS(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float mossK; { float n = rFbm(vGround * vec2(0.55, 0.3)), f = rNoise(vGround * 7.0);
        float edge = smoothstep(${(half * 0.35).toFixed(2)}, ${half.toFixed(2)}, abs(vGround.x));
        float lum = dot(diffuseColor.rgb, vec3(0.33));
        // Joints are dark in the scan: moss fills those first.
        mossK = smoothstep(0.5, 0.78, n * 0.75 + edge * 0.36 + (0.12 - min(lum, 0.24)) * 1.1 + f * 0.1);
        diffuseColor.rgb *= mix(vec3(0.72, 0.8, 0.66), vec3(1.12, 1.12, 0.98), smoothstep(0.35, 0.65, rFbm(vGround * 0.17 + 5.0)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.18, 0.028) * (0.55 + f), mossK * 0.86);
        ${DAPPLE} }`)
      // Worn stone after rain: the bare tops hold a sheen and catch the low sun; moss stays matt.
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        { float damp = smoothstep(0.42, 0.7, rFbm(vGround * vec2(0.5, 0.22) + 11.0));
          roughnessFactor = mix(mix(0.88, 0.5, damp), 1.0, clamp(mossK * 1.2, 0.0, 1.0)); diffuseColor.rgb *= mix(1.0, 0.8, damp * (1.0 - mossK)); }`);
  });
}

/** Wind for scanned plants: tips move, bases stay put. `h` is the model's own height. */
export function sway(m: THREE.Material, h: number, amt: number) {
  patch(m, `sway${h.toFixed(2)}`, (sh) => {
    sh.uniforms.uClock = CLOCK.time;
    sh.vertexShader = 'uniform float uClock;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { float k = clamp(position.y / ${h.toFixed(3)}, 0.0, 1.0); vec2 at = vec2(0.0);
        #ifdef USE_INSTANCING
          at = vec2(instanceMatrix[3].x, instanceMatrix[3].y + instanceMatrix[0].x * 9.0);
        #endif
        transformed.x += (sin(uClock * 1.5 + at.x + at.y) + 0.4 * sin(uClock * 3.7 + at.x * 2.0 + position.z * 3.0)) * ${(amt * h).toFixed(4)} * k * k; }`);
  });
}

/** Tree billboards lit like round crowns: sun through the leaves on the bright side, cool shade below. */
export function litTree(m: THREE.MeshBasicMaterial) {
  patch(m, 'tree', (sh) => {
    sh.uniforms.uClock = CLOCK.time;
    sh.vertexShader = 'uniform float uClock;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { float k = uv.y * uv.y; float ph = 0.0;
        #ifdef USE_INSTANCING
          ph = instanceMatrix[3].x * 0.7 + instanceMatrix[0].x;
        #endif
        transformed.x += (sin(uClock * 0.9 + ph) * 0.012 + sin(uClock * 2.3 + ph * 2.0 + uv.y * 4.0) * 0.004) * k; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { vec2 q = vec2((vMapUv.x - 0.5) * 2.0, (vMapUv.y - 0.5) * 2.0);
        float side = clamp(dot(q, normalize(vec2(-0.55, 0.8))) * 0.5 + 0.5, 0.0, 1.0);
        float rim = smoothstep(0.35, 1.0, length(q));
        float lum = dot(diffuseColor.rgb, vec3(0.33));
        vec3 lit = mix(${v3(A.leafShade)}, ${v3(A.leafSun)}, side * side * 0.85);
        lit += ${v3(A.leafSun)} * rim * side * 0.45 * smoothstep(0.02, 0.25, lum);
        diffuseColor.rgb *= lit; }`);
  });
}

// ---- Facades (city) ----------------------------------------------------------------------------
let facades: THREE.MeshStandardMaterial[] | null = null;
/** Eight weathered plaster fronts, 3 windows × 3 floors per 9 m tile: glass that reflects, some rooms lit. */
export function facade(): THREE.MeshStandardMaterial {
  if (!facades) {
    const paints = ['#d98f86', '#7fb5ab', '#dcb566', '#9b8bbd', '#d6a27c', '#93b48c', '#c9b8a2', '#7ea3bd'];
    const S = 768, cell = S / 3;
    const cv = () => {
      const c = document.createElement('canvas');
      c.width = c.height = S;
      return [c, c.getContext('2d')!] as const;
    };
    const R = (a: number, b: number) => a + Math.random() * (b - a);
    facades = paints.map((paint) => {
      const [c, g] = cv(), [cr, r] = cv(), [ce, e] = cv();
      g.fillStyle = paint;
      g.fillRect(0, 0, S, S);
      if (KIT.wall) {
        g.globalCompositeOperation = 'multiply';
        g.filter = 'contrast(1.6) brightness(1.35)';
        g.drawImage(KIT.wall.image as CanvasImageSource, 0, 0, S, S);
        g.filter = 'none';
        g.globalCompositeOperation = 'source-over';
      }
      // Roughness lives in green; walls are matt, glass is not.
      r.fillStyle = 'rgb(0,235,0)';
      r.fillRect(0, 0, S, S);
      e.fillStyle = '#000';
      e.fillRect(0, 0, S, S);
      for (let row = 0; row < 3; row++) {
        const y0 = row * cell;
        // Floor band with its shadow line.
        g.fillStyle = 'rgba(255,248,235,0.35)';
        g.fillRect(0, y0, S, 9);
        g.fillStyle = 'rgba(30,20,25,0.35)';
        g.fillRect(0, y0 + 9, S, 5);
        for (let col = 0; col < 3; col++) {
          const w = cell * 0.46, h = cell * 0.52, x = col * cell + (cell - w) / 2, y = y0 + cell * 0.24;
          // Rain streaks below the sill.
          for (let i = 0; i < 7; i++) {
            const sx = x + R(-6, w + 6), sl = R(20, 70);
            const gr = g.createLinearGradient(0, y + h, 0, y + h + sl);
            gr.addColorStop(0, 'rgba(45,32,32,0.28)');
            gr.addColorStop(1, 'rgba(45,32,32,0)');
            g.fillStyle = gr;
            g.fillRect(sx, y + h + 8, R(2, 7), sl);
          }
          g.fillStyle = 'rgba(25,16,22,0.45)'; // recess
          g.fillRect(x - 9, y - 9, w + 18, h + 18);
          g.fillStyle = '#e9dfd0'; // frame
          g.fillRect(x - 6, y - 5, w + 12, h + 10);
          const lit = Math.random() < 0.42;
          const gl = g.createLinearGradient(x, y, x + w * 0.4, y + h);
          if (lit) {
            gl.addColorStop(0, '#ffdf9c');
            gl.addColorStop(1, '#d98a3c');
          } else {
            gl.addColorStop(0, '#54617a');
            gl.addColorStop(0.5, '#252c3b');
            gl.addColorStop(1, '#161a24');
          }
          g.fillStyle = gl;
          g.fillRect(x, y, w, h);
          if (lit) {
            const el = e.createRadialGradient(x + w * 0.5, y + h * 0.25, 4, x + w * 0.5, y + h * 0.4, h * 0.9);
            el.addColorStop(0, '#ffd58a');
            el.addColorStop(1, '#8a4a18');
            e.fillStyle = el;
            e.fillRect(x, y, w, h);
          }
          if (Math.random() < 0.6) { // curtains
            const cw = w * R(0.18, 0.34);
            for (const k of [g, e]) {
              k.fillStyle = k === g ? 'rgba(190,120,90,0.75)' : 'rgba(60,20,8,0.75)';
              k.fillRect(x, y, cw, h);
              k.fillRect(x + w - cw * 0.8, y, cw * 0.8, h);
            }
          }
          r.fillStyle = 'rgb(0,30,0)';
          r.fillRect(x, y, w, h);
          for (const k of [g, e]) { // mullions
            k.fillStyle = k === g ? '#cfc3b2' : '#000';
            k.fillRect(x + w / 2 - 2.5, y, 5, h);
            k.fillRect(x, y + h * 0.32, w, 4);
          }
          const sh = g.createLinearGradient(0, y, 0, y + 22); // lintel shadow on the glass
          sh.addColorStop(0, 'rgba(0,0,0,0.5)');
          sh.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = sh;
          g.fillRect(x, y, w, 22);
          g.fillStyle = '#d9cdbb'; // sill
          g.fillRect(x - 13, y + h + 4, w + 26, 9);
          g.fillStyle = 'rgba(20,12,18,0.4)';
          g.fillRect(x - 11, y + h + 13, w + 22, 6);
        }
      }
      const T = (k: HTMLCanvasElement, srgb: boolean) => {
        const t = new THREE.CanvasTexture(k);
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 4;
        return t;
      };
      return new THREE.MeshStandardMaterial({ map: T(c, true), roughnessMap: T(cr, false), roughness: 1, emissiveMap: T(ce, true), emissive: 0xffffff, emissiveIntensity: 1.1 });
    });
  }
  return facades[(Math.random() * facades.length) | 0];
}

// ---- Fauna --------------------------------------------------------------------------------------
type Mood = 'graze' | 'walk' | 'run';
interface Beast { obj: THREE.Group; u: { uGait: { value: number }; uAmp: { value: number }; uGraze: { value: number } }; mood: Mood; shy: boolean; speed: number; dir: number; x0: number; x1: number; h: number; t: number; hop: boolean; lead?: Beast; gap: number }
interface Herd { kind: string; n: number; h: [number, number]; x0: number; x1: number; side: -1 | 0 | 1; shy?: boolean; mood: Mood; hop?: boolean; file?: boolean }
/** Which way each scan's nose points along z (or x for the peacock), found by looking at them. */
const NOSE: Record<string, number> = {};

const HERDS: Record<WorldName, Herd[]> = {
  city: [{ kind: 'cow', n: 2, h: [1.5, 1.6], x0: 1.4, x1: 3.2, side: 0, mood: 'walk' }],
  forest: [
    { kind: 'deer', n: 2, h: [1.9, 2.2], x0: 2.4, x1: 7, side: -1, shy: true, mood: 'graze' },
    { kind: 'roe', n: 3, h: [1.4, 1.7], x0: 1.8, x1: 8, side: -1, shy: true, mood: 'graze' },
    { kind: 'fox', n: 2, h: [0.75, 0.85], x0: 0.8, x1: 3.5, side: -1, mood: 'walk' },
    { kind: 'rabbit', n: 4, h: [0.38, 0.48], x0: 0.4, x1: 2, side: 0, shy: true, mood: 'graze', hop: true },
    { kind: 'peacock', n: 1, h: [1.3, 1.4], x0: 1, x1: 2.6, side: -1, mood: 'walk' },
  ],
  desert: [
    { kind: 'camel', n: 5, h: [2.7, 3.1], x0: 8, x1: 12, side: -1, mood: 'walk', file: true },
    { kind: 'fennec', n: 3, h: [0.6, 0.7], x0: 0.8, x1: 3, side: 0, shy: true, mood: 'graze' },
  ],
};

export class Fauna {
  group = new THREE.Group();
  private beasts: Beast[] = [];
  constructor(private roadHalf: number, density = 1) {
    for (const h of HERDS[WORLD]) {
      const src = KIT.fauna[h.kind];
      if (!src) continue;
      let lead: Beast | undefined;
      const n = Math.max(1, Math.round(h.n * density));
      for (let i = 0; i < n; i++) {
        const u = { uGait: { value: Math.random() * 6 }, uAmp: { value: 0 }, uGraze: { value: 0 } };
        const obj = new THREE.Group();
        const hgt = h.h[0] + Math.random() * (h.h[1] - h.h[0]);
        const len = src.size.z > src.size.x ? src.size.z : src.size.x;
        const inner = new THREE.Group();
        for (const p of src.parts) {
          const m = (p.mat as THREE.MeshStandardMaterial).clone();
          m.metalness = 0;
          m.roughness = 0.85;
          this.gait(m, src.size.y, len, u, src.size.x > src.size.z);
          const mesh = new THREE.Mesh(p.geo, m);
          mesh.frustumCulled = false;
          inner.add(mesh);
        }
        inner.scale.setScalar(hgt / src.size.y);
        // Everything is authored nose toward +z here; the outer group steers.
        inner.rotation.y = (src.size.x > src.size.z ? -Math.PI / 2 : 0) + ((NOSE[h.kind] ?? 1) < 0 ? Math.PI : 0);
        obj.add(inner);
        const b: Beast = { obj, u, mood: h.mood, shy: !!h.shy, speed: 0, dir: 0, x0: h.x0, x1: h.x1, h: hgt, t: Math.random() * 10, hop: !!h.hop, gap: h.file ? 4.6 : 0, lead: h.file ? lead : undefined };
        (b as Beast & { side: number }).side = h.side;
        this.group.add(obj);
        this.beasts.push(b);
        this.place(b, -20 - Math.random() * 150);
        if (h.file) lead = b;
      }
    }
  }

  private place(b: Beast, z: number) {
    const s = (b as Beast & { side: number }).side || (Math.random() < 0.5 ? -1 : 1);
    if (b.lead) {
      b.obj.position.set(b.lead.obj.position.x + (Math.random() - 0.5) * 0.6, 0, b.lead.obj.position.z + b.gap);
      b.dir = b.lead.dir;
    } else {
      b.obj.position.set(s * (this.roadHalf + b.x0 + Math.random() * (b.x1 - b.x0)), 0, z);
      b.dir = b.mood === 'walk' ? Math.PI + (Math.random() - 0.5) * 0.3 : Math.random() * 6.28;
    }
    b.obj.rotation.y = b.dir;
    b.speed = 0;
    b.t = Math.random() * 10;
    b.obj.userData.bolt = false;
  }

  /** Legs swing in diagonal pairs, the body bobs, and the neck lowers to graze. */
  private gait(m: THREE.Material, H: number, L: number, u: Beast['u'], alongX: boolean) {
    patch(m, `gait${H.toFixed(2)}${L.toFixed(2)}`, (sh) => {
      Object.assign(sh.uniforms, u);
      const f = (n: number) => n.toFixed(4);
      const lon = alongX ? 'x' : 'z', lat = alongX ? 'z' : 'x';
      sh.vertexShader = 'uniform float uGait; uniform float uAmp; uniform float uGraze;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        { float leg = 1.0 - smoothstep(0.08, 0.46, position.y / ${f(H)});
          float fore = position.${lon} > 0.0 ? 1.0 : -1.0, left = position.${lat} > 0.0 ? 1.0 : -1.0;
          float ph = uGait + (fore * left > 0.0 ? 0.0 : 3.14159);
          transformed.${lon} += sin(ph) * leg * uAmp * ${f(L * 0.16)};
          transformed.y += max(cos(ph), 0.0) * leg * uAmp * ${f(H * 0.07)} + abs(sin(uGait)) * uAmp * ${f(H * 0.02)};
          float hd = smoothstep(${f(L * 0.16)}, ${f(L * 0.4)}, position.${lon} * uNose) * smoothstep(0.4, 0.62, position.y / ${f(H)});
          float a = uGraze * hd * 1.15; float cy = ${f(H * 0.56)}, cz = ${f(L * 0.2)} * uNose;
          vec2 q = vec2(transformed.${lon} - cz, transformed.y - cy); float ca = cos(a), sa = sin(a);
          q = vec2(q.x * ca + q.y * sa * uNose, q.y * ca - q.x * sa * uNose);
          transformed.${lon} = q.x + cz; transformed.y = q.y + cy; }`);
      sh.vertexShader = 'uniform float uNose;\n' + sh.vertexShader;
      sh.uniforms.uNose = { value: 1 };
    });
  }

  update(dt: number, move: number, blocked: (x: number, z: number) => boolean, ground?: (x: number, z: number) => number) {
    for (const b of this.beasts) {
      const p = b.obj.position;
      p.z += move;
      b.t += dt;
      if (p.z > 10 || Math.abs(p.x) > 48) this.place(b, -165 - Math.random() * 60);
      const near = -p.z < 34 && p.z < 0;
      if (b.shy && near && !b.obj.userData.bolt) {
        b.obj.userData.bolt = true; // startled: turn away from the trail and bound off
        b.dir = Math.atan2(Math.sign(p.x), -0.9 - Math.random());
      }
      const bolt = b.obj.userData.bolt as boolean;
      // Grazers look up now and then, take a few steps, and settle again.
      const wander = !bolt && b.mood === 'graze' && Math.sin(b.t * 0.35) > 0.75;
      const want = bolt ? (b.hop ? 5 : 9.5) : b.mood === 'walk' ? b.h * 0.62 : wander ? 0.7 : 0;
      b.speed += (want - b.speed) * Math.min(1, dt * 3);
      let d = b.dir - b.obj.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      b.obj.rotation.y += d * Math.min(1, dt * 5);
      p.x += Math.sin(b.obj.rotation.y) * b.speed * dt;
      p.z += Math.cos(b.obj.rotation.y) * b.speed * dt;
      const run = Math.min(1, b.speed / 6);
      b.u.uGait.value += dt * (b.speed / b.h) * (4.4 - run * 1.6);
      b.u.uAmp.value = Math.min(1.5, b.speed * 1.1 / Math.max(0.5, b.h)) * (b.hop ? 0.5 : 1);
      p.y = bolt || b.hop ? Math.abs(Math.sin(b.u.uGait.value * 0.5)) * (b.hop ? 0.3 : 0.5) * run : 0;
      if (ground) p.y += ground(p.x, p.z);
      const g = bolt || b.mood !== 'graze' || wander ? 0 : 0.5 + 0.5 * Math.sin(b.t * 0.7) > 0.25 ? 1 : 0.1;
      b.u.uGraze.value += (g - b.u.uGraze.value) * Math.min(1, dt * 2.5);
      b.obj.visible = !blocked(p.x, p.z);
    }
  }
}

// ---- Birds --------------------------------------------------------------------------------------
/** Flapping birds in one draw: a flock over the city and forest, slow circling vultures in the desert,
 * and bright butterflies by the forest trail. */
export function birds(kind: 'flock' | 'soar' | 'butterfly', n: number, bend: { value: THREE.Vector2 }) {
  const g = new THREE.InstancedBufferGeometry();
  // Each wing is two triangles with a bent wrist; the body is a thin diamond.
  const P = [0, 0, -0.28, 0, 0, 0.22, 0.42, 0.02, -0.12, 0.42, 0.02, -0.12, 0, 0, 0.22, 0.42, 0.02, 0.12, 0.42, 0.02, -0.12, 0.42, 0.02, 0.12, 1, 0, 0.16];
  const pos: number[] = [];
  for (const s of [1, -1]) for (let i = 0; i < P.length; i += 3) pos.push(P[i] * s, P[i + 1], P[i + 2]);
  pos.push(0, 0.05, -0.5, -0.07, 0, 0, 0.07, 0, 0, -0.07, 0, 0, 0, 0, 0.55, 0.07, 0, 0);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const seed = new Float32Array(n * 4);
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  g.instanceCount = n;
  const size = kind === 'flock' ? 0.55 : kind === 'soar' ? 1.7 : 0.13;
  const path = kind === 'flock'
    ? 'float s = uTime * 0.045 + floor(aSeed.w * 2.0) * 0.5; float k = fract(s); vec3 c = vec3(mix(-70.0, 70.0, k), 17.0 + sin(k * 9.0) * 4.0, -85.0 - 25.0 * sin(k * 5.0)); c += (aSeed.xyz - 0.5) * vec3(17.0, 6.0, 15.0) + vec3(sin(uTime + aSeed.x * 6.0), sin(uTime * 0.8 + aSeed.y * 6.0), 0.0) * 0.5; float yaw = 1.57; float flap = sin(uTime * (11.0 + aSeed.x * 3.0) + aSeed.y * 6.3) * 0.75;'
    : kind === 'soar'
      ? 'float a = uTime * (0.16 + aSeed.x * 0.08) + aSeed.y * 6.283; float r = 9.0 + aSeed.z * 12.0; vec3 c = vec3(cos(a) * r - 6.0, 27.0 + aSeed.w * 9.0, sin(a) * r - 95.0); float yaw = -a + 3.1416; float flap = 0.16 + sin(uTime * 3.0 + aSeed.y * 9.0) * 0.45 * step(0.86, fract(uTime * 0.09 + aSeed.x));'
      : 'vec3 c = vec3((aSeed.x < 0.5 ? -1.0 : 1.0) * (2.6 + aSeed.y * 5.0), 0.7 + aSeed.w * 1.4, mod(aSeed.z * 70.0 + uScroll, 70.0) - 62.0); c += vec3(sin(uTime * 1.3 + aSeed.x * 20.0), sin(uTime * 2.6 + aSeed.y * 20.0) * 0.5, cos(uTime * 1.1 + aSeed.w * 20.0)) * 0.7; float yaw = uTime * 0.8 + aSeed.y * 6.0; float flap = sin(uTime * 15.0 + aSeed.x * 6.0) * 1.1;';
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uTime: CLOCK.time, uScroll: CLOCK.travel, uBend: bend },
    vertexShader: `uniform float uTime; uniform float uScroll; uniform vec2 uBend; attribute vec4 aSeed; varying float vA; varying vec3 vC; varying float vD;
      void main(){ ${path}
        vec3 p = position; float w = abs(p.x); float an = flap * (0.6 + 0.6 * w);
        p.y += sin(an) * w; p.x *= cos(an * 0.8);
        p *= ${size.toFixed(2)} * (0.8 + 0.4 * aSeed.z);
        float cs = cos(yaw), sn = sin(yaw); p.xz = vec2(p.x * cs + p.z * sn, -p.x * sn + p.z * cs);
        vec4 mv = viewMatrix * vec4(c + p, 1.0); float zz = min(max(-mv.z, 0.0), 220.0); mv.x += uBend.x * zz * zz; mv.y -= uBend.y * zz * zz; vD = -mv.z;
        vA = w; vC = aSeed.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; varying vec3 vC; varying float vD; void main(){
        vec3 c = ${kind === 'butterfly' ? 'mix(mix(vec3(1.0,0.45,0.06), vec3(0.95,0.85,0.25), step(0.4, vC.x)), vec3(0.2,0.5,1.0), step(0.75, vC.x)) * (0.45 + 0.75 * smoothstep(0.95, 0.4, vA))' : `mix(vec3(0.07,0.06,0.07), ${v3(A.sun)}, smoothstep(40.0, 260.0, vD) * 0.6)`};
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  m.userData.noShadow = true;
  return m;
}

// ---- Light shafts and drifting sand ----------------------------------------------------------------
/** Sunbeams slanting through the canopy, with dust turning in them. */
export function lightShafts(n: number, curveGlsl: string, uni: Record<string, { value: unknown }>, x0: number, x1: number) {
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1, 1, 4) as unknown as THREE.InstancedBufferGeometry);
  const seed = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) seed.set([Math.random(), (i + Math.random() * 0.7) / n, Math.random(), Math.random()], i * 4);
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  g.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: CLOCK.time, uTravel: CLOCK.travel, ...uni },
    vertexShader: `uniform float uTime; uniform float uTravel; uniform vec2 uBend; uniform vec3 uHill; attribute vec4 aSeed; varying vec2 vQ; varying float vF; varying float vS;
      void main(){ vQ = uv; vS = aSeed.w * 50.0; float L = 130.0;
        float z = mod(aSeed.y * L + uTravel, L) - (L - 2.0);
        vec3 p = vec3(mix(${x0.toFixed(1)}, ${x1.toFixed(1)}, aSeed.x), 0.0, z);
        float w = 0.9 + aSeed.z * 2.2, h = 13.0;
        p.x += position.x * w * (1.5 - uv.y * 0.7) - (uv.y) * h * 0.42; p.y += uv.y * h - 0.2; p.z -= uv.y * h * 0.5;
        vec4 mvPosition = viewMatrix * vec4(p, 1.0);
        vF = smoothstep(5.0, 18.0, -mvPosition.z) * (1.0 - smoothstep(70.0, 122.0, -mvPosition.z)) * (0.65 + 0.35 * sin(uTime * 0.35 + aSeed.w * 30.0));
        ${curveGlsl} }`,
    fragmentShader: `${NOISE} uniform float uTime; varying vec2 vQ; varying float vF; varying float vS;
      void main(){ float x = abs(vQ.x - 0.5) * 2.0; float a = pow(max(1.0 - x, 0.0), 1.6) * smoothstep(0.0, 0.16, vQ.y) * (1.0 - smoothstep(0.55, 1.0, vQ.y));
        a *= 0.55 + 0.6 * rNoise(vec2(vQ.x * 9.0 + vS, vQ.y * 1.2 - uTime * 0.05)) ;
        a += pow(max(rNoise(vec2(vQ.x * 40.0 + vS, vQ.y * 70.0 + uTime * 0.25)), 0.0), 14.0) * a * 4.0;
        gl_FragColor = vec4(vec3(0.86, 0.95, 0.5) * a * vF * 0.26, 1.0); }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  m.renderOrder = 3;
  m.userData.noShadow = true;
  return m;
}

/** Ribbons of sand snaking low across the trail in the wind. */
export function sandDrift(curveGlsl: string, uni: Record<string, { value: unknown }>, w: number) {
  const geo = new THREE.PlaneGeometry(w, 90, 1, 45);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: CLOCK.time, uTravel: CLOCK.travel, ...uni },
    vertexShader: `uniform float uTravel; uniform vec2 uBend; uniform vec3 uHill; varying vec2 vG; varying float vD;
      void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vG = vec2(wp.x, wp.z - uTravel); vec4 mvPosition = viewMatrix * wp; vD = -mvPosition.z; ${curveGlsl} }`,
    fragmentShader: `${NOISE} uniform float uTime; varying vec2 vG; varying float vD;
      void main(){ vec2 p = vG; p.y += sin(p.x * 0.35 + uTime * 0.7) * 1.3;
        float n = rNoise(vec2(p.x * 0.33 - uTime * 2.4, p.y * 1.5)) * 0.6 + rNoise(vec2(p.x * 0.8 - uTime * 4.2, p.y * 3.4 + 9.0)) * 0.4;
        float a = smoothstep(0.52, 0.86, n) * rNoise(vec2(p.x * 0.1 - uTime * 0.5, p.y * 0.12)) * 1.3;
        a *= smoothstep(4.0, 10.0, vD) * (1.0 - smoothstep(55.0, 85.0, vD));
        gl_FragColor = vec4(vec3(0.95, 0.72, 0.46), a * 0.6);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.position.set(0, 0.09, -42);
  m.frustumCulled = false;
  m.userData.noShadow = true;
  m.renderOrder = 2;
  return m;
}

/** A street tree from the photographed set: two crossed cut-outs, lit like a round crown. */
let streetMats: THREE.MeshBasicMaterial[] | null = null;
function leafMats() {
  return (streetMats ??= KIT.trees!.map((map) => {
    map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
    const m = new THREE.MeshBasicMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide });
    litTree(m);
    return m;
  }));
}

/** A mass of real leaves about r across the middle: crossed cards cut from a photographed crown. */
export function foliage(r: number, sy = 0.8): THREE.Group | null {
  if (!KIT.trees) return null;
  const g = new THREE.Group();
  const m = leafMats()[(Math.random() * KIT.trees.length) | 0];
  const yaw = Math.random() * 3.14;
  for (let k = 0; k < 3; k++) {
    const geo = new THREE.PlaneGeometry(r * 2.5, r * 2.5 * sy);
    const uv = geo.attributes.uv as THREE.BufferAttribute; // the crown only, no trunk
    for (let i = 0; i < uv.count; i++) uv.setY(i, 0.36 + uv.getY(i) * 0.64);
    const p = new THREE.Mesh(geo, m);
    p.rotation.set(k === 2 ? 1.2 : (Math.random() - 0.5) * 0.5, yaw + k * 1.57, 0, 'YXZ');
    g.add(p);
  }
  return g;
}

export function streetTree(h: number): THREE.Group | null {
  if (!KIT.trees) return null;
  leafMats();
  const g = new THREE.Group();
  const m = streetMats![(Math.random() * streetMats!.length) | 0];
  const img = m.map!.image as { width: number; height: number };
  const geo = new THREE.PlaneGeometry((img.width / img.height) * h, h);
  geo.translate(0, h / 2, 0);
  for (const a of [0.25, 0.25 + Math.PI / 2]) {
    const p = new THREE.Mesh(geo, m);
    p.rotation.y = a;
    p.userData.noShadow = a > 1;
    g.add(p);
  }
  return g;
}
