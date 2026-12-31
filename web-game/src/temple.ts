/**
 * The forest's lost temple: a mossy causeway through the jungle with broken walls, torch pillars,
 * vine-hung arches, stone tortoise guardians and a torch-lit passage. Original design: the emblem
 * is a gold tortoise shell. Everything is cut from one scanned stone, so each piece bakes down to
 * two or three draw calls.
 */
import * as THREE from 'three';
import { bake } from './bake';
import { bevelBox } from './bevel';
import { gorge } from './dunes';
import { BREAK_LEN } from './game';
import { canvasTex } from './landmarks';
import { NATURE } from './nature';
import { CLOCK, foliage, NOISE, patch } from './realism';

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

// ---- Materials ----------------------------------------------------------------------------------
let stoneMat: THREE.MeshStandardMaterial | null = null;
/** Carved sandstone; moss settles on ledges, in the damp near the ground and in blotches. */
function stoneMaterial() {
  if (stoneMat) return stoneMat;
  const b = NATURE!.ground.block!;
  const m = new THREE.MeshStandardMaterial({ map: b.map, normalMap: b.normal, roughness: 0.95, color: new THREE.Color(2.1, 2.1, 1.85) });
  m.normalScale.set(1.3, 1.3);
  mossy(m);
  return (stoneMat = m);
}
export function mossy(m: THREE.Material) {
  patch(m, 'temple', (sh) => {
    sh.vertexShader = 'varying vec3 vTp; varying float vTu;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTp = position; vTu = normal.y;');
    sh.fragmentShader = 'varying vec3 vTp; varying float vTu; float gRough;\n' + NOISE + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { vec2 q = vTp.xz * 0.8 + vec2(vTp.y * 0.6, vTp.y * 0.35);
        float n = rFbm(q), fine = rNoise(q * 9.0);
        float moss = smoothstep(0.54, 0.8, n * 0.72 + max(vTu, 0.0) * 0.42 + (1.0 - smoothstep(0.0, 2.2, vTp.y)) * 0.16 + fine * 0.12);
        diffuseColor.rgb *= 0.78 + 0.4 * rNoise(vec2(vTp.x + vTp.z, vTp.y * 0.12) * 2.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.17, 0.035) * (0.6 + fine * 0.9), moss * 0.8);
        // Bare stone is worn smoother than moss, and damp near the ground.
        gRough = mix(0.62 + 0.3 * fine, 1.0, moss) - 0.16 * (1.0 - smoothstep(0.0, 1.4, vTp.y)) * (1.0 - moss); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(gRough, 0.4, 1.0);');
  });
}

const gold = new THREE.MeshStandardMaterial({ color: 0xe0a02c, roughness: 0.36, metalness: 0.85 });
const wood = new THREE.MeshStandardMaterial({ color: 0x3a2818, roughness: 0.95 });
const vineMat = new THREE.MeshStandardMaterial({ color: 0x35591f, roughness: 0.9 });

/** Living fire on two crossed cards, animated in the shader (no lights, no textures). */
const fire = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
patch(fire, 'fire', (sh) => {
  sh.uniforms.uClock = CLOCK.time;
  sh.vertexShader = 'varying vec2 vFl; varying float vFs;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFl = uv; vFs = floor(position.x) * 3.7;');
  sh.fragmentShader = 'varying vec2 vFl; varying float vFs; uniform float uClock;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    { float t = uClock * 2.4; float y = vFl.y;
      float wob = (rNoise(vec2(y * 3.0 - t, vFs)) - 0.5) * 0.7 * y;
      float x = abs(vFl.x - 0.5 + wob) * 2.0;
      float body = (1.0 - y) * (0.55 + 0.45 * smoothstep(0.0, 0.22, y));
      float a = smoothstep(body, body * 0.25, x + (rNoise(vec2(vFl.x * 6.0, y * 5.0 - t * 1.7) + vFs) - 0.4) * 0.45) * smoothstep(0.0, 0.06, y);
      diffuseColor = vec4(mix(vec3(1.5, 0.28, 0.03), vec3(2.6, 1.5, 0.45), a * a * (1.0 - y * 0.6)), a); }`);
});

// ---- Pieces -------------------------------------------------------------------------------------
/** A block of temple stone with the scan at real-world size on every face. */
function stone(w: number, h: number, d: number, x = 0, y = 0, z = 0, wonk = 0): THREE.Mesh {
  const g = bevelBox(w, h, d, Math.min(0.055, Math.min(w, h, d) * 0.16), 2.6, Math.random(), Math.random());
  const m = new THREE.Mesh(g, stoneMaterial());
  m.position.set(x, y + h / 2, z);
  if (wonk) m.rotation.set(rand(-wonk, wonk), rand(-wonk, wonk) * 2, rand(-wonk, wonk));
  return m;
}
function flame(s: number, x: number, y: number, z: number) {
  const g = new THREE.Group();
  for (const a of [0, Math.PI / 2]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(s * 0.8, s * 1.5), fire);
    p.position.set(x, y + s * 0.7, z);
    p.rotation.y = a;
    p.userData.noShadow = true;
    g.add(p);
  }
  return g;
}
/** The temple's mark: a gold tortoise shell, one hexagon ringed by six, on a stone disc. */
function emblem(r: number, x: number, y: number, z: number) {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.2, r * 1.28, 0.35, 24), stoneMaterial());
  g.add(disc);
  for (let i = 0; i < 7; i++) {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.27, r * 0.35, 0.3, 6), gold);
    const a = (i / 6) * TAU;
    if (i < 6) h.position.set(Math.cos(a) * r * 0.68, 0.18, Math.sin(a) * r * 0.68);
    else h.position.y = 0.22;
    h.rotation.y = Math.PI / 6;
    g.add(h);
  }
  g.rotation.x = Math.PI / 2;
  g.position.set(x, y, z);
  return g;
}
function vine(x: number, y: number, z: number, len: number) {
  const g = new THREE.Group();
  const v = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, len, 5), vineMat);
  v.position.set(x, y - len / 2, z);
  g.add(v);
  const l = foliage(rand(0.45, 0.8), 1.2);
  if (l) {
    l.position.set(x, y - len + 0.2, z);
    g.add(l);
  }
  return g;
}
function crown(r: number, x: number, y: number, z: number) {
  const l = foliage(r, 0.7) ?? new THREE.Group();
  l.position.set(x, y, z);
  return l;
}

/** A square pillar on a stepped foot with a brazier burning on top. */
function torchPillar(h: number, x = 0, z = 0) {
  const g = new THREE.Group();
  g.add(stone(1.0, 0.4, 1.0), stone(0.62, h, 0.62, 0, 0.3), stone(0.92, 0.26, 0.92, 0, h + 0.2));
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.24, 0.3, 10), wood);
  bowl.position.y = h + 0.6;
  g.add(bowl, flame(1.0, 0, h + 0.62, 0));
  g.position.set(x, 0, z);
  return g;
}

/** A stone tortoise on a plinth, watching the trail. */
function guardian() {
  const g = new THREE.Group(), m = stoneMaterial();
  g.add(stone(2.6, 0.5, 2.9), stone(2.1, 0.9, 2.4, 0, 0.5));
  const ball = (r: number, sx: number, sy: number, sz: number, x: number, y: number, z: number, half = false) => {
    const s = new THREE.Mesh(new THREE.SphereGeometry(r, 16, half ? 8 : 12, 0, TAU, 0, half ? Math.PI / 2 : Math.PI), m);
    s.scale.set(sx, sy, sz);
    s.position.set(x, y, z);
    g.add(s);
  };
  ball(1, 0.95, 0.95, 1.1, 0, 1.6, -0.1, true);
  ball(0.42, 1, 0.95, 1.1, 0, 2.25, 1.15);
  ball(0.26, 1, 1.4, 1, 0, 1.85, 0.95);
  for (const sx of [-1, 1]) {
    ball(0.3, 1, 0.8, 1.3, sx * 0.8, 1.55, 0.75);
    ball(0.3, 1, 0.8, 1.3, sx * 0.8, 1.55, -0.8);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), gold);
    eye.position.set(sx * 0.24, 2.36, 1.5);
    g.add(eye);
  }
  const e = emblem(0.42, 0, 2.6, -0.1);
  e.rotation.x = 0;
  g.add(e);
  return g;
}

/** Roadside ruins. The right bank is narrow (the river), so only torches and stubs stand there. */
export function templeProp(side: number, roadW: number, i: number): THREE.Group {
  const g = new THREE.Group();
  const edge = roadW / 2;
  if (side > 0) {
    if (i % 2) g.add(torchPillar(rand(1.7, 2.1)));
    else g.add(stone(0.9, rand(0.7, 1.7), 0.9, 0, 0, 0, 0.05), stone(0.8, 0.5, 0.7, 0.1, 0, 1.3, 0.2));
    g.position.x = edge + 1.35;
  } else {
    const kind = i % 4;
    if (kind === 0) {
      // Broken wall: courses of block, each shorter than the last.
      let x0 = -4, x1 = 4;
      for (let c = 0; c < 4; c++) {
        for (let z = x0; z < x1 - 0.6; z += 1.6) g.add(stone(0.95, 0.78, 1.56, rand(-0.05, 0.05), c * 0.78, z + 0.8, 0.012));
        x0 += rand(0, 1.9);
        x1 -= rand(0.4, 2);
      }
      g.add(stone(0.9, 0.7, 1.2, 1.2, 0, rand(-3, 3), 0.25), crown(1.1, 0, 2.6, rand(-2, 1)));
      g.position.x = -(edge + 2.7);
    } else if (kind === 1) {
      g.add(torchPillar(2.4));
      g.position.x = -(edge + 1.5);
    } else if (kind === 2) {
      const t = guardian();
      t.rotation.y = 0.75;
      g.add(t, torchPillar(1.3, 1.1, 2.2));
      g.position.x = -(edge + 3.4);
    } else {
      // Two columns of a fallen gallery, one snapped, roots over the top.
      for (const [z, h] of [[-2.4, 6.2], [2.2, rand(2.4, 3.6)]] as const) {
        g.add(stone(1.9, 0.5, 1.9, 0, 0, z), stone(1.5, 0.4, 1.5, 0, 0.5, z));
        for (let y = 0.9; y < h; y += 1.3) g.add(stone(1.08, 1.27, 1.08, 0, y, z, 0.015));
      }
      g.add(stone(1.8, 0.6, 1.8, 0, 7.4 - 0.05, -2.4), crown(1.6, 0, 8.4, -2.4), vine(0.75, 7.3, -1.7, 3.6), vine(0.7, 7.3, -3, 2.4));
      g.position.x = -(edge + 3.6);
    }
  }
  g.userData.side = side;
  return bake(g) as THREE.Group;
}

/** A great arch over the trail: stepped piers, a cracked lintel, the gold shell, hanging vines. */
export function templeArch(roadW: number): { obj: THREE.Group; len: number; side: number } {
  const g = new THREE.Group();
  const px = roadW / 2 + 1.9, top = 8.1;
  for (const sx of [-1, 1]) {
    g.add(stone(3.4, 0.8, 3.6, sx * px, 0, 0), stone(2.9, 0.7, 3.0, sx * px, 0.8, 0));
    for (let y = 1.5; y < top - 0.7; y += 1.65) g.add(stone(2.3, 1.63, 2.3, sx * px, y, 0, 0.012));
    g.add(stone(3.0, 0.7, 2.9, sx * (px - 0.2), top - 0.7, 0));
    // Fire at eye level on both piers.
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.18, 0.4, 10), wood);
    bowl.position.set(sx * (px - 0.3), 3.6, 1.55);
    g.add(bowl, flame(1.15, sx * (px - 0.3), 3.75, 1.55));
    g.add(crown(rand(1.6, 2.2), sx * (px + 0.6), top + 2.4, rand(-0.6, 0.6)));
  }
  const n = 5, w = (px * 2 + 2.6) / n;
  for (let i = 0; i < n; i++) g.add(stone(w - 0.04, 1.5, 2.3, (i - (n - 1) / 2) * w, top + (i === 3 ? -0.1 : 0), 0, 0.012));
  g.add(stone(px * 1.7, 0.8, 2.0, 0, top + 1.5, 0), stone(px * 1.05, 0.8, 1.7, -0.3, top + 2.3, 0), stone(2, 0.7, 1.5, 0.2, top + 3.1, 0));
  g.add(emblem(0.95, 0, top + 1.1, 1.3));
  // Vines at the edges only: the middle of the arch stays clear to see through.
  for (const x of [-0.92, -0.7, -0.5, 0.55, 0.8, 0.95]) g.add(vine(x * (px - 1.2), top, rand(0.6, 1.2), Math.abs(x) > 0.75 ? rand(2, 3.4) : rand(0.8, 1.5)));
  return { obj: bake(g) as THREE.Group, len: 6, side: 3 };
}

/** One 8 m bay of the temple passage: block walls, ribs, open slots of sky, a torch on each side. */
export function templeBay(end: 'in' | 'out' | null, roadW: number, sign: (t: string) => THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const x = roadW / 2 + 1.5, H = 8.2;
  for (const sx of [-1, 1]) {
    g.add(stone(1.6, H, 8.05, sx * (x + 0.8), 0, 0), stone(0.5, 0.7, 8.05, sx * (x - 0.2), 0, 0));
    for (const z of [-2.7, 2.7]) g.add(stone(0.7, H, 1.0, sx * (x - 0.15), 0, z));
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.14, 0.36, 9), wood);
    bowl.position.set(sx * (x - 0.35), 3.2, 0);
    g.add(bowl, flame(1.05, sx * (x - 0.35), 3.35, 0));
  }
  // Roof slabs with gaps, so daylight falls in stripes.
  for (const z of [-2.7, 2.7]) g.add(stone(x * 2 + 3.2, 1.1, 3.1, 0, H, z));
  if (Math.random() < 0.7) g.add(vine(rand(-x, x) * 0.8, H, 0.6, rand(0.8, 1.8)));
  if (end) {
    const z = end === 'in' ? 4 : -4;
    for (const sx of [-1, 1]) g.add(stone(2.8, H + 1.2, 1.8, sx * (x + 1.0), 0, z), crown(2, sx * (x + 1.4), H + 2.3, z));
    g.add(stone(x * 2 + 5, 1.7, 1.9, 0, H, z), stone(x * 1.5, 1.0, 1.6, 0, H + 1.7, z), stone(x * 0.8, 0.9, 1.4, 0, H + 2.7, z));
    if (end === 'in') {
      const s = sign('LOST TEMPLE');
      s.position.set(0, H + 0.85, z + 1.02);
      g.add(s, emblem(0.7, 0, H + 2.5, z + 0.95));
    }
  }
  return bake(g) as THREE.Group;
}

/** Gate posts for the level banners: stacked temple stone with a fire on top. */
export function templePost(h: number): THREE.Group {
  const g = new THREE.Group();
  g.add(stone(1.7, 0.7, 1.7), stone(1.4, 0.5, 1.4, 0, 0.7));
  for (let y = 1.2; y < h - 0.4; y += 1.45) g.add(stone(0.98, 1.43, 0.98, 0, y, 0, 0.012));
  g.add(stone(1.4, 0.4, 1.4, 0, h, 0), flame(1.3, 0, h + 0.35, 0));
  return bake(g) as THREE.Group;
}

// ---- Money, carved into the temple ----------------------------------------------------------------
/** A carved panel: gilded capitals sunk in dark stone (or painted cloth), an optional small line below. */
function carved(w: number, h: number, text: string, opts: { sub?: string; bg?: string; fg?: string; icon?: string } = {}) {
  const pw = 768, ph = Math.round((pw * h) / w);
  const map = canvasTex(pw, ph, (g) => {
    g.fillStyle = opts.bg ?? '#2c2a20';
    g.fillRect(0, 0, pw, ph);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${i % 2 ? '255,240,200' : '0,0,0'},0.06)`; g.fillRect(Math.random() * pw, Math.random() * ph, 5, 4); }
    g.strokeStyle = opts.fg ?? '#e8b440';
    g.lineWidth = ph * 0.045;
    g.strokeRect(ph * 0.07, ph * 0.07, pw - ph * 0.14, ph * 0.86);
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    const left = opts.icon ? ph * 0.95 : ph * 0.2, room = pw - left - ph * 0.2, y = ph * (opts.sub ? 0.4 : 0.54);
    if (opts.icon) { g.font = `${ph * 0.56}px "Apple Color Emoji", "Noto Color Emoji", sans-serif`; g.fillStyle = '#fff'; g.fillText(opts.icon, ph * 0.56, ph * 0.54); }
    const line = (t: string, size: number, at: number, font: string, c: string) => {
      g.font = `${size}px ${font}`;
      const k = Math.min(1, room / g.measureText(t).width);
      g.font = `${size * k}px ${font}`;
      g.fillStyle = 'rgba(0,0,0,0.75)';
      g.fillText(t, left + room / 2 + 3, at + 4);
      g.fillStyle = c;
      g.fillText(t, left + room / 2, at);
    };
    line(text, ph * (opts.sub ? 0.5 : 0.62), y, 'Bungee, "Baloo 2", sans-serif', opts.fg ?? '#ffd566');
    if (opts.sub) line(opts.sub, ph * 0.22, ph * 0.76, '"Baloo 2", Inter, sans-serif', '#fff4dc');
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: 0.7, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.45 }));
  m.userData.keep = m.userData.noShadow = true;
  return m;
}
const put = <O extends THREE.Object3D>(o: O, x: number, y: number, z: number) => { o.position.set(x, y, z); return o; };

const DOORS: Record<string, { icon: string; band: string }> = {
  fd: { icon: '🔒', band: '#17553f' }, mf: { icon: '🧺', band: '#1f3f86' }, bond: { icon: '📜', band: '#5b3a86' }, equity: { icon: '📈', band: '#0f5f66' },
  reit: { icon: '🏢', band: '#7a4a1a' }, fno: { icon: '🎲', band: '#8f1d1d' }, aif: { icon: '💎', band: '#6b4a10' },
};
/** An INVEST gate as a treasury doorway: stacked jambs, a heavy stepped lintel with the fund carved in gold. */
export function vaultDoor(asset: string, label: string): THREE.Group {
  const g = new THREE.Group(), d = DOORS[asset] ?? DOORS.fd, x = 1.06;
  for (const sx of [-1, 1]) {
    g.add(stone(0.5, 0.35, 0.8, sx * x, 0, 0));
    for (let i = 0; i < 4; i++) g.add(stone(0.36, 0.69, 0.56, sx * x, 0.35 + i * 0.7, 0, 0.012));
    // A gold band set into each jamb.
    g.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.9, 0.05), gold), sx * x, 1.75, 0.3));
    g.add(flame(0.6, sx * 1.12, 4.0, 0));
  }
  g.add(stone(2.75, 0.95, 0.74, 0, 3.12, 0), stone(1.9, 0.34, 0.62, 0, 4.07, 0), stone(1.1, 0.3, 0.52, 0, 4.41, 0));
  const e = emblem(0.3, 0, 4.42, 0.32);
  g.add(e);
  bake(g);
  g.add(put(carved(2.5, 0.78, label, { icon: d.icon, bg: d.band }), 0, 3.6, 0.385));
  return g;
}

/** A FEE as a toll wall: a low course of fallen blocks with the charge painted on it in red. */
export function tollWall(): THREE.Group {
  const g = new THREE.Group();
  g.add(stone(0.8, 0.42, 0.5, -0.74, 0, 0, 0.02), stone(0.7, 0.42, 0.5, 0.03, 0, 0, 0.02), stone(0.74, 0.42, 0.5, 0.77, 0, 0, 0.02));
  g.add(stone(1.06, 0.4, 0.46, -0.55, 0.42, 0, 0.02), stone(1.06, 0.36, 0.46, 0.55, 0.42, 0, 0.02));
  for (const sx of [-1, 1]) g.add(put(new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.42, 6), wood), sx * 0.98, 1.0, 0));
  bake(g);
  g.add(put(carved(1.7, 0.62, 'FEE ₹', { bg: '#a3211c', fg: '#ffe9b0' }), 0, 0.46, 0.29));
  return g;
}

/** A SALE as a temptation: an altar heaped with shiny loot under a red cloth, idols holding the banner. */
export function lootStall(): THREE.Group {
  const g = new THREE.Group(), cloth = new THREE.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.85 });
  g.add(stone(2.1, 0.3, 1.3), stone(1.8, 0.75, 1.0, 0, 0.3, 0));
  g.add(put(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.62, 1.04), cloth), 0, 0.78, 0));
  for (const sx of [-1, 1]) g.add(stone(0.26, 2.5, 0.26, sx * 0.94, 0.3, -0.2), flame(0.5, sx * 0.94, 2.8, -0.2));
  g.add(put(new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 1.2), cloth), 0, 2.72, 0));
  // The loot: a heap of coins, a pot, and parcels.
  g.add(put(new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 6, 0, TAU, 0, Math.PI / 2).scale(1.2, 0.62, 0.7), gold), 0, 1.1, 0));
  for (let i = 0; i < 12; i++) { const c = put(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 12), gold), rand(-0.75, 0.75), rand(1.12, 1.42), rand(0.1, 0.42)); c.rotation.set(rand(-1, 1), 0, rand(-1, 1)); g.add(c); }
  [0xff6b9a, 0x35b8e0, 0x8f6be8].forEach((c, i) => g.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), new THREE.MeshStandardMaterial({ color: c, roughness: 0.4 })), -0.5 + i * 0.5, 1.5, -0.15)));
  bake(g);
  g.add(put(carved(2.15, 0.6, 'SALE 70% OFF', { bg: '#b3261e', fg: '#ffe9b0' }), 0, 2.5, 0.64));
  return g;
}

/** Slabs hanging over a lip of the path, no two alike (`dir` points into the drop). */
function lip(g: THREE.Group, half: number, z: number, dir: number) {
  for (let x = -half; x < half - 0.2;) {
    const w = rand(0.7, 1.25), out = rand(0, 0.38);
    const s = stone(w - 0.05, 0.34, 1 + out, x + w / 2, -0.3, z + (dir * (out - 1)) / 2);
    s.rotation.x = -dir * rand(0, 0.05);
    g.add(s);
    x += w;
  }
}
const dark = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
/** Darkness gathering down the far wall of a shaft, so it reads as deep from Kip's low camera. */
function shade(half: number, gap: number) {
  dark.map ??= canvasTex(4, 128, (g) => {
    const f = g.createLinearGradient(0, 0, 0, 128);
    f.addColorStop(0, 'rgba(3,10,8,0.5)');
    f.addColorStop(0.16, 'rgba(3,10,8,0.93)');
    f.addColorStop(0.35, 'rgba(3,10,8,1)');
    g.fillStyle = f;
    g.fillRect(0, 0, 4, 128);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, 5, 6, 1), dark);
  m.position.set(0, -2.8, -gap + 0.42);
  m.userData.keep = m.userData.noShadow = true;
  return m;
}
/** A break right across the path: torn edges, a deep shaft, and a warning over it. */
export function pathBreak(roadW: number): THREE.Group {
  const g = new THREE.Group(), half = roadW / 2;
  lip(g, half + 0.3, 0, -1);
  lip(g, half + 0.3, -BREAK_LEN, 1);
  for (const sx of [-1, 1]) {
    g.add(stone(1.1, 0.5, 1.1, sx * (half + 0.95), 0, 1.6));
    for (let y = 0.5; y < 5; y += 1.14) g.add(stone(0.66, 1.12, 0.66, sx * (half + 0.95), y, 1.6, 0.014));
  }
  g.add(stone(roadW + 3, 0.7, 0.7, 0, 5.06, 1.6));
  bake(g);
  g.add(gorge(NATURE!.ground.block!, true, half + 2.4, BREAK_LEN, 16), shade(half + 2.3, BREAK_LEN));
  g.add(put(carved(5.4, 1.35, 'HIDDEN FEE', { sub: 'THE PATH IS BROKEN · JUMP ↑', bg: '#a3211c', fg: '#ffe9b0' }), 0, 5.4, 1.98));
  return g;
}
// ---- Jungle plants (built in code, instanced by the scatter) --------------------------------------
type Variant = { parts: { geo: THREE.BufferGeometry; mat: THREE.Material }[]; size: THREE.Vector3 };
/** Arching leaf blades folded along the midrib. `rise` = how high the base points before drooping. */
function blades(n: number, len: number, wide: number, y0: number, rise: number, droop: number, seg: number) {
  const pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [];
  const dark = new THREE.Color(0x1d5a1c), light = new THREE.Color(0x79b83a), c = new THREE.Color();
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU * 2.4 + rand(-0.25, 0.25), L = len * rand(0.75, 1.1), up = rise * rand(0.7, 1.25);
    const dx = Math.cos(a), dz = Math.sin(a), base = pos.length / 3;
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, out = L * t * (1 - 0.22 * t), y = y0 + up * L * t - droop * L * t * t;
      const w = wide * L * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.05)), 0.7) * 0.5;
      for (const s of [-1, 0, 1]) {
        pos.push(dx * out - dz * w * s, y + (s ? w * 0.28 : 0), dz * out + dx * w * s);
        c.copy(dark).lerp(light, t * 0.6 + (s ? 0.08 : 0.35));
        col.push(c.r, c.g, c.b);
        uv.push(s * 0.5 + 0.5, t);
      }
      if (i) for (const o of [0, 1]) {
        const p = base + (i - 1) * 3 + o, q = p + 3;
        idx.push(p, p + 1, q, p + 1, q + 1, q);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** A palm frond's outline: a rib with slanted leaflets, as a cut-out. */
function frondTex() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 512;
  const x = c.getContext('2d')!;
  x.fillStyle = '#5f8f3a';
  x.fillRect(0, 0, 128, 512);
  x.globalCompositeOperation = 'destination-in';
  x.strokeStyle = '#fff';
  x.lineCap = 'round';
  x.beginPath();
  for (let y = 500; y > 14; y -= 13) for (const s of [-1, 1]) {
    x.moveTo(64, y);
    x.quadraticCurveTo(64 + s * 34, y - 12, 64 + s * 62, y - 44 + rand(-5, 5));
  }
  x.moveTo(64, 512);
  x.lineTo(64, 0);
  x.lineWidth = 7.5;
  x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export function junglePlants(): Record<string, Variant[]> {
  const leaf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: THREE.DoubleSide, emissive: 0x16330a, emissiveIntensity: 0.5 });
  const frond = new THREE.MeshStandardMaterial({ vertexColors: true, map: frondTex(), alphaTest: 0.4, roughness: 0.55, side: THREE.DoubleSide, color: 0xd8ffb0, emissive: 0x16330a, emissiveIntensity: 0.6 });
  const bark = new THREE.MeshStandardMaterial({ color: 0x6d5a40, roughness: 0.95 });
  const size = (parts: Variant['parts']) => {
    const b = new THREE.Box3();
    for (const p of parts) {
      p.geo.computeBoundingBox();
      b.union(p.geo.boundingBox!);
    }
    return b.getSize(new THREE.Vector3());
  };
  const mk = (parts: Variant['parts']): Variant => ({ parts, size: size(parts) });
  const palm = () => {
    const H = 9, lean = rand(0.6, 1.8);
    const trunk = new THREE.CylinderGeometry(0.17, 0.3, H, 7, 6);
    trunk.translate(0, H / 2, 0);
    const p = trunk.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + lean * Math.pow(p.getY(i) / H, 2));
    trunk.computeVertexNormals();
    const top = blades(13, 4.4, 0.36, H, 0.55, 1.0, 6);
    top.translate(lean, 0, 0);
    return mk([{ geo: trunk, mat: bark }, { geo: top, mat: frond }]);
  };
  return {
    banana: [0, 1, 2].map(() => mk([{ geo: blades(9, 2.6, 0.27, 0, 1.25, 0.95, 6), mat: leaf }])),
    palm: [palm(), palm()],
  };
}
