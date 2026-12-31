/**
 * Lens and air: contact shading (ambient occlusion) and camera focus from the depth buffer, one
 * GPU particle system for every spark and puff of dust, and light on Kip's flat drawing.
 */
import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { SUN } from './realism';
import { WORLD } from './theme';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DEPTH = `uniform sampler2D tDepth; uniform vec4 uProj; uniform vec2 uNF; varying vec2 vUv;
float viewZ(vec2 uv){ float d = texture2D(tDepth, uv).r; return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
vec3 viewP(vec2 uv, float z){ return vec3((uv * 2.0 - 1.0 + uProj.zw) * uProj.xy * z, -z); }`;

/** Runs right after the scene is drawn. Skipped entirely when neither effect is on. */
export class LensPass extends Pass {
  ao = true;
  /** Focus blur, 0 (none, as in normal play) to 1, and the distance that stays sharp (m). */
  dof = 0;
  focus = 6.5;
  private half = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
  private uni = { tDepth: { value: null as THREE.Texture | null }, uProj: { value: new THREE.Vector4() }, uNF: { value: new THREE.Vector2() } };
  private aoMat = new THREE.ShaderMaterial({
    uniforms: { ...this.uni, uTexel: { value: new THREE.Vector2() }, uFull: { value: new THREE.Vector2(1, 1) } },
    vertexShader: VS,
    fragmentShader: `${DEPTH} uniform vec2 uTexel; uniform vec2 uFull;
      // Always read depth at the middle of a full-size pixel and place the point there too: at half
      // size the coordinates fall between pixels, and flat ground shades itself in stripes.
      vec2 px(vec2 uv){ return (floor(uv * uFull) + 0.5) / uFull; }
      void main(){
        vec2 c0 = px(vUv + 0.25 / uFull);
        float z = viewZ(c0);
        if (z > 60.0) { gl_FragColor = vec4(1.0); return; }
        vec3 p = viewP(c0, z);
        // Surface direction from the nearer neighbour on each axis, so silhouettes don't smear.
        vec2 ex = vec2(2.0 / uFull.x, 0.0), ey = vec2(0.0, 2.0 / uFull.y);
        float l = viewZ(c0 - ex), r = viewZ(c0 + ex), b = viewZ(c0 - ey), t = viewZ(c0 + ey);
        vec3 dx = abs(l - z) < abs(r - z) ? p - viewP(c0 - ex, l) : viewP(c0 + ex, r) - p;
        vec3 dy = abs(b - z) < abs(t - z) ? p - viewP(c0 - ey, b) : viewP(c0 + ey, t) - p;
        vec3 n = cross(dx, dy); n /= max(length(n), 1e-9); // never a zero-length direction: one bad pixel would blacken the bloom
        float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831;
        vec2 rad = min(vec2(0.95 / z) / uProj.xy * 0.5, vec2(0.12));
        float occ = 0.0;
        for (int i = 0; i < 8; i++) {
          float k = (float(i) + 0.5) / 8.0, a = turn + float(i) * 2.39996;
          vec2 q = px(c0 + vec2(cos(a), sin(a)) * rad * sqrt(k));
          vec3 v = viewP(q, viewZ(q)) - p;
          float d2 = dot(v, v);
          occ += max(dot(v, n) - 0.015 - z * 0.0035, 0.0) / (d2 + 0.06) * smoothstep(1.7, 0.5, d2);
        }
        gl_FragColor = vec4(vec3(clamp(1.0 - occ * 0.2, 0.0, 1.0)), 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });
  private mixMat = new THREE.ShaderMaterial({
    uniforms: { ...this.uni, tDiffuse: { value: null as THREE.Texture | null }, tAO: { value: null as THREE.Texture | null }, uAO: { value: 1 }, uDof: { value: 0 }, uFocus: { value: 6.5 }, uTexel: { value: new THREE.Vector2() }, uAspect: { value: 1 } },
    vertexShader: VS,
    fragmentShader: `${DEPTH} uniform sampler2D tDiffuse; uniform sampler2D tAO; uniform float uAO; uniform float uDof; uniform float uFocus; uniform vec2 uTexel; uniform float uAspect;
      float coc(float z){ return clamp(abs(z - uFocus) / max(z, uFocus) * 1.25 - 0.14, 0.0, 1.0); }
      void main(){
        float z = viewZ(vUv);
        vec4 c = texture2D(tDiffuse, vUv);
        if (uDof > 0.01) {
          // Six-bladed iris: samples sit on hexagon rings; bright points open into soft hexagons.
          float R = 0.011 * uDof, me = coc(z); vec3 sum = c.rgb; float w = 1.0;
          for (int ring = 1; ring <= 3; ring++) for (int i = 0; i < 6; i++) {
            float fr = float(ring) / 3.0, a = (float(i) + (ring == 2 ? 0.5 : 0.0)) * 1.0472;
            vec2 q = vUv + vec2(cos(a), sin(a) * uAspect) * R * fr;
            float sz = viewZ(q), sc = coc(sz);
            float k = smoothstep(fr - 0.34, fr + 0.02, sz < z - 0.4 ? sc : min(sc, me)); // sharp things in front never bleed out
            sum += min(texture2D(tDiffuse, q).rgb, 4.0) * k; w += k;
          }
          c.rgb = sum / w;
        }
        if (uAO > 0.0 && z < 60.0) {
          float s = 0.0, w = 0.0001;
          for (int i = 0; i < 4; i++) {
            vec2 q = vUv + vec2(i < 2 ? -1.0 : 1.0, i == 0 || i == 2 ? -1.0 : 1.0) * uTexel;
            float k = 1.0 / (0.02 + abs(viewZ(q) - z)); s += texture2D(tAO, q).r * k; w += k;
          }
          float ao = mix(1.0, s / w, uAO * (1.0 - smoothstep(24.0, 58.0, z)));
          // Shade falls on lit surfaces, not on things that glow; and it keeps a little colour.
          ao = mix(ao, 1.0, smoothstep(0.9, 1.8, max(c.r, max(c.g, c.b))));
          c.rgb *= mix(vec3(ao), vec3(1.0), (1.0 - ao) * 0.35 * normalize(c.rgb + 0.05));
        }
        gl_FragColor = vec4(clamp(c.rgb, 0.0, 60.0), 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });
  private quad = new FullScreenQuad();
  constructor(private camera: THREE.PerspectiveCamera) { super(); }
  get busy() { return this.ao || this.dof > 0.01; }
  setSize(w: number, h: number) {
    this.aoMat.uniforms.uFull.value.set(w, h);
    this.half.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
    this.aoMat.uniforms.uTexel.value.set(1 / this.half.width, 1 / this.half.height);
    this.mixMat.uniforms.uTexel.value.set(1 / this.half.width, 1 / this.half.height);
  }
  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const e = this.camera.projectionMatrix.elements;
    this.uni.tDepth.value = readBuffer.depthTexture;
    this.uni.uProj.value.set(1 / e[0], 1 / e[5], e[8], e[9]);
    this.uni.uNF.value.set(this.camera.near, this.camera.far);
    if (this.ao) {
      this.quad.material = this.aoMat;
      renderer.setRenderTarget(this.half);
      this.quad.render(renderer);
    }
    const u = this.mixMat.uniforms;
    u.tDiffuse.value = readBuffer.texture;
    u.tAO.value = this.half.texture;
    u.uAO.value = this.ao ? 1 : 0;
    u.uDof.value = this.dof;
    u.uFocus.value = this.focus;
    u.uAspect.value = readBuffer.width / readBuffer.height;
    this.quad.material = this.mixMat;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
}

/**
 * Particles the GPU moves by itself: the page only writes where and when each one starts. One draw
 * for all of them, however many, and nothing to clean up (each sprite used to be its own object).
 */
export class Motes {
  private N = 600;
  private next = 0;
  private a = new Float32Array(this.N * 4);
  private v = new Float32Array(this.N * 4);
  private c = new Float32Array(this.N * 4);
  private k = new Float32Array(this.N * 3);
  private geo = new THREE.BufferGeometry();
  private uni = { uTime: { value: 0 }, uPx: { value: 600 } };
  readonly points: THREE.Points;
  private dirty = 0;
  constructor() {
    this.a.fill(-99);
    const attr = (n: string, d: Float32Array, s: number) => this.geo.setAttribute(n, new THREE.BufferAttribute(d, s).setUsage(THREE.DynamicDrawUsage));
    attr('position', new Float32Array(this.N * 3), 3); attr('aA', this.a, 4); attr('aV', this.v, 4); attr('aC', this.c, 4); attr('aK', this.k, 3);
    this.points = new THREE.Points(this.geo, new THREE.ShaderMaterial({
      uniforms: this.uni, transparent: true, depthWrite: false,
      // Premultiplied: alpha 0 adds light (sparks), alpha 1 covers (dust), in the same draw.
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `uniform float uTime; uniform float uPx; attribute vec4 aA; attribute vec4 aV; attribute vec4 aC; attribute vec3 aK; varying vec4 vC; varying float vDust;
        void main(){
          float t = uTime - aA.w, p = t / aV.w;
          if (p < 0.0 || p > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
          vec3 q = aA.xyz + aV.xyz * t; q.y = max(q.y - 0.5 * aK.x * t * t, 0.03);
          vec4 mv = viewMatrix * vec4(q, 1.0);
          gl_Position = projectionMatrix * mv;
          vDust = aK.y;
          gl_PointSize = min(aC.w * mix(1.0 - 0.6 * p, 0.5 + 1.8 * p, aK.y) * uPx / max(0.6, -mv.z), uPx * 0.16);
          vC = vec4(aC.rgb, aK.z * (1.0 - p) * smoothstep(0.0, 0.08, p) * smoothstep(1.2, 3.0, -mv.z));
        }`,
      fragmentShader: `varying vec4 vC; varying float vDust;
        void main(){
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = vC.a * mix(smoothstep(1.0, 0.1, d), pow(max(1.0 - d, 0.0), 1.4), vDust);
          gl_FragColor = vec4(vC.rgb, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor = vec4(gl_FragColor.rgb * a, a * vDust);
        }`,
    }));
    this.points.frustumCulled = false;
    this.points.userData.noShadow = true;
    this.points.renderOrder = 3;
  }
  emit(p: THREE.Vector3Like, v: THREE.Vector3Like, col: THREE.Color, o: { size: number; life: number; fall?: number; dust?: number; alpha?: number }) {
    const i = this.next;
    this.next = (i + 1) % this.N;
    this.a.set([p.x, p.y, p.z, this.uni.uTime.value], i * 4);
    this.v.set([v.x, v.y, v.z, o.life], i * 4);
    this.c.set([col.r, col.g, col.b, o.size], i * 4);
    this.k.set([o.fall ?? 0, o.dust ?? 0, o.alpha ?? 1], i * 3);
    this.dirty++;
  }
  update(dt: number, pxPerMetre: number) {
    this.uni.uTime.value += dt;
    this.uni.uPx.value = pxPerMetre;
    if (!this.dirty) return;
    this.dirty = 0;
    for (const n of ['aA', 'aV', 'aC', 'aK']) this.geo.attributes[n].needsUpdate = true;
  }
}

/** The light each world throws on Kip: overall tint, and the low sun catching his far edge. */
const KIP_LIGHT = {
  city: { tint: [1.03, 0.98, 0.96], rim: [1.5, 0.92, 0.55], foot: [0.8, 0.76, 0.84] },
  forest: { tint: [0.97, 1.02, 0.92], rim: [1.15, 1.35, 0.6], foot: [0.66, 0.78, 0.62] },
  desert: { tint: [1.03, 1.0, 0.94], rim: [1.6, 1.2, 0.72], foot: [0.92, 0.78, 0.64] },
}[WORLD];
const f3 = (a: number[]) => `vec3(${a.map((x) => x.toFixed(3)).join(',')})`;
/** Rim light and ground bounce for a flat drawing: the rim is where the drawing ends toward the sun. */
export function litSprite(m: THREE.SpriteMaterial, cols: number, rows: number) {
  const ex = (Math.sign(SUN.x) * 0.02) / cols, ey = 0.016 / rows;
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      #ifdef USE_MAP
      { float in0 = sampledDiffuseColor.a, y = fract(vMapUv.y * ${rows.toFixed(1)});
        float rim = in0 * (1.0 - 0.5 * (texture2D(map, vMapUv + vec2(${ex.toFixed(5)}, ${ey.toFixed(5)})).a + texture2D(map, vMapUv + vec2(${(ex * 0.4).toFixed(5)}, ${(ey * 1.6).toFixed(5)})).a));
        diffuseColor.rgb *= ${f3(KIP_LIGHT.tint)} * mix(${f3(KIP_LIGHT.foot)}, vec3(1.0), smoothstep(0.02, 0.5, y));
        diffuseColor.rgb += ${f3(KIP_LIGHT.rim)} * rim * ${WORLD === 'city' ? '0.36' : '0.5'} * smoothstep(0.1, 0.45, y); }
      #endif`);
  };
  m.customProgramCacheKey = () => `lit${cols}x${rows}`;
}
/** A drawing that rises out of the road melts into it, where the road would slice it in a ruled line. */
export function softFoot(m: THREE.SpriteMaterial, s: THREE.Sprite, rows: number) {
  const cut = { value: 0 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uCut = cut;
    sh.fragmentShader = 'uniform float uCut;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      #ifdef USE_MAP
      diffuseColor.a *= smoothstep(uCut, uCut + 0.2, fract(vMapUv.y * ${rows.toFixed(1)}));
      #endif`);
  };
  m.customProgramCacheKey = () => `foot${rows}`;
  // Share of the drawing that is under the road right now (well below zero once he stands clear of it).
  return () => void (cut.value = s.position.y > 0.15 ? -1 : Math.min(0.9, 0.03 - (s.position.y / s.scale.y) * 1.1));
}
/** Writes a sprite's shape into the depth buffer (it is drawn without), so focus and contact shading see it. */
export function depthTwin(s: THREE.Sprite) {
  const m = new THREE.SpriteMaterial({ map: s.material.map, alphaTest: 0.5, colorWrite: false, depthWrite: true });
  const t = new THREE.Sprite(m);
  t.center.copy(s.center);
  t.renderOrder = 9;
  t.onBeforeRender = () => void (m.rotation = s.material.rotation);
  s.add(t);
  return m;
}
