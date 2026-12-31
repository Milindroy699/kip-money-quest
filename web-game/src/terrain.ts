/**
 * Fractal terrain on the skyline: ridged multifractal noise with a warped domain (each octave is
 * finer, and only builds on ground the last one raised), so ranges branch into spurs and gullies
 * like eroded land. Built once; light, rock layers and distance haze are baked into its colours,
 * so it costs one plain draw.
 */
import * as THREE from 'three';
import { A, SUN } from './realism';
import { WORLD } from './theme';

const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}
/** 0 to about 1: sharp branching ridges. */
export function ridged(x: number, y: number, octaves = 7) {
  const wx = x + (noise(x * 0.7 + 3, y * 0.7) - 0.5) * 1.3, wy = y + (noise(x * 0.7, y * 0.7 + 9) - 0.5) * 1.3;
  let sum = 0, amp = 0.5, f = 1, prev = 1;
  for (let o = 0; o < octaves; o++) {
    const n = 1 - Math.abs(noise(wx * f + o * 17.3, wy * f + o * 5.1) * 2 - 1), r = n * n;
    sum += r * amp * prev;
    prev = Math.min(1, r * 1.6);
    amp *= 0.52;
    f *= 2.03;
  }
  return sum;
}

const LOOK = {
  // tall: metres · scale: noise per metre · rock/low colours (linear) · haze: how much air lies in front
  city: { tall: 30, scale: 0.017, rock: [0.2, 0.15, 0.17], low: [0.13, 0.13, 0.12], haze: 0.72, seed: 11 }, // the granite hills outside Bengaluru
  forest: { tall: 74, scale: 0.013, rock: [0.1, 0.13, 0.08], low: [0.035, 0.11, 0.035], haze: 0.52, seed: 4 },
  desert: { tall: 58, scale: 0.013, rock: [0.42, 0.17, 0.08], low: [0.6, 0.33, 0.15], haze: 0.44, seed: 23 },
}[WORLD];

export function mountains(lite: boolean): THREE.Mesh {
  const W = 520, D = 60, nx = lite ? 260 : 420, nz = lite ? 26 : 40, Z0 = -222;
  const H = (x: number, z: number) => {
    const back = Math.min(1, Math.max(0, (Z0 - z) / D)); // rises away from us, to a crest near the back
    const lift = Math.sin(Math.min(1, back * 1.25) * Math.PI * 0.5);
    return LOOK.tall * lift * (0.12 + 1.15 * ridged(x * LOOK.scale + LOOK.seed, z * LOOK.scale * 1.5)) - 5;
  };
  const pos: number[] = [], col: number[] = [], idx: number[] = [], n = new THREE.Vector3();
  const mix = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = (i / nx - 0.5) * W, z = Z0 - (j / nz) * D, h = H(x, z), e = 1.4;
    n.set(H(x - e, z) - H(x + e, z), 2 * e, H(x, z - e) - H(x, z + e)).normalize();
    // The sun is behind the range: ridges facing it glow along the crest, near faces sit in sky light.
    const sun = Math.max(0, n.x * SUN.x * 1.6 + n.y * 0.42 + n.z * SUN.z * 0.5), up = 0.5 + 0.5 * n.y;
    const steep = Math.min(1, Math.max(0, (0.86 - n.y) * 3.2)), band = 0.86 + 0.28 * noise(x * 0.03, h * 0.55);
    let c = mix(LOOK.low, LOOK.rock, WORLD === 'forest' ? steep * 0.6 : steep).map((v) => v * band);
    c = c.map((v, k) => v * (up * [0.75, 0.8, 0.95][k] + sun * [2.6, 2.0, 1.4][k]));
    // Aerial perspective: air thickest at the foot, thinner toward the tops, warmer toward the sun.
    const toSun = Math.pow(Math.max(0, new THREE.Vector3(x, 0, z).normalize().dot(new THREE.Vector3(SUN.x, 0, SUN.z).normalize())), 6);
    const air = mix(A.away, A.sun, toSun * 0.75), k = Math.min(0.97, LOOK.haze + 0.45 * Math.exp(-Math.max(0, h) / (LOOK.tall * 0.22)) + (1 - j / nz) * 0.04);
    c = mix(c, air, k);
    pos.push(x, h, z);
    col.push(...c);
    if (i && j) { const q = j * (nx + 1) + i, p = q - nx - 1; idx.push(p - 1, p, q - 1, p, q, q - 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
  m.renderOrder = -2.95;
  m.frustumCulled = false;
  m.userData.noShadow = true;
  return m;
}
