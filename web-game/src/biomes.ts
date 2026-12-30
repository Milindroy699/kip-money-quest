/**
 * The forest and desert worlds, built from soft clay shapes in code (no downloads): giant trees,
 * ferns, deer and a river for the forest; dunes, mesas, bones, crate camps, desert creatures and a
 * giant sandworm for the desert. Static props are merged with bake() (a few draw calls each).
 * Every material is named clay_palette, so the world's clay shader (bumps, sheen, rim) applies.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { bake } from './bake';
import { piece } from './nature';
import { foliage, KIT, patch } from './realism';

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(a: readonly T[]): T => a[(Math.random() * a.length) | 0];
const TAU = Math.PI * 2;

// ---- Clay kit ---------------------------------------------------------------------------------

const matCache = new Map<string, THREE.MeshStandardMaterial>();
/** Shared clay materials (by colour), so props merge and batch well. */
export function clay(color: number, rough = 0.85, glow?: { emissive: number; intensity?: number }) {
  const k = `${color}|${rough}|${glow?.emissive ?? ''}|${glow?.intensity ?? ''}`;
  let m = matCache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough });
    m.name = 'clay_palette';
    if (glow) {
      m.emissive.setHex(glow.emissive);
      m.emissiveIntensity = glow.intensity ?? 1;
    }
    matCache.set(k, m);
  }
  return m;
}

/** Hand-pressed blobs: a few lumpy sphere variants, smooth-shaded, reused everywhere. */
const lumps: Record<number, THREE.BufferGeometry[]> = {};
function lumpGeo(detail: 1 | 2 | 3) {
  const list = (lumps[detail] ??= []);
  if (list.length < 4) {
    const seed = list.length * 1.7 + 0.3;
    const geo = mergeVertices(new THREE.IcosahedronGeometry(1, detail).deleteAttribute('normal').deleteAttribute('uv'));
    const p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const k = 1 + 0.09 * Math.sin(x * 4.1 + seed) * Math.cos(z * 3.3 - seed) + 0.06 * Math.sin(y * 5.7 + seed * 2);
      p.setXYZ(i, x * k, y * k, z * k);
    }
    geo.computeVertexNormals();
    list.push(geo);
    return geo;
  }
  return pick(list);
}
function lump(r: number, mat: THREE.Material, detail: 1 | 2 | 3 = 2, sy = 1): THREE.Mesh {
  const m = new THREE.Mesh(lumpGeo(detail), mat);
  m.scale.set(r, r * sy, r);
  m.rotation.y = rand(0, TAU);
  return m;
}
/** Real leaves where they are loaded, a soft lump where they are not. */
function leaves(r: number, mat: THREE.Material, detail: 1 | 2 | 3 = 2, sy = 1): THREE.Object3D {
  return foliage(r, Math.max(0.6, sy)) ?? lump(r, mat, detail, sy);
}
/** One scanned prop as a finished kerb piece, or null if the scans did not load. */
function scanned(names: string[], h: number, x: number, sink = 0.08): THREE.Group | null {
  const p = piece(pick(names), (Math.random() * 6) | 0, h);
  if (!p) return null;
  const g = new THREE.Group();
  p.rotation.y = rand(0, TAU);
  p.position.y = -h * sink;
  g.add(p);
  g.position.set(x, 0.05, 0);
  return g;
}
function rbox(w: number, h: number, d: number, mat: THREE.Material, r = 0.12) {
  return new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.2, h / 2.2, d / 2.2)), mat);
}
function cyl(rt: number, rb: number, h: number, mat: THREE.Material, seg = 10) {
  return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
}
/** A cylinder from a to b (branches, legs, bones). */
function limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, mat: THREE.Material, seg = 8) {
  const d = new THREE.Vector3().subVectors(b, a);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, d.length(), seg), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}
/** Bark: a tapered trunk with soft vertical ridges and a slight twist. */
function trunkGeo(r: number, h: number) {
  const g = new THREE.CylinderGeometry(r * 0.62, r, h, 14, 8);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(z, x) + y * 0.05;
    const k = 1 + 0.07 * Math.sin(a * 7) + 0.04 * Math.sin(a * 13 + y);
    p.setXYZ(i, x * k, y, z * k);
  }
  g.computeVertexNormals();
  return g;
}

/** A painted plank or cloth sign (canvas), facing the runner. */
export function plank(text: string, bg: string, fg: string, w: number, h: number, sub = '') {
  const pw = 1024, ph = Math.round((1024 * h) / w);
  const c = document.createElement('canvas');
  c.width = pw;
  c.height = ph;
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.beginPath();
  g.roundRect(4, 4, pw - 8, ph - 8, ph * 0.2);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.18)';
  g.lineWidth = 3;
  for (let y = ph * 0.33; y < ph; y += ph * 0.33) {
    g.beginPath();
    g.moveTo(12, y);
    g.lineTo(pw - 12, y);
    g.stroke();
  }
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `800 ${Math.round(ph * (sub ? 0.42 : 0.56))}px "Baloo 2", sans-serif`;
  g.fillText(text, pw / 2, ph * (sub ? 0.4 : 0.52), pw - 40);
  if (sub) {
    g.font = `400 ${Math.round(ph * 0.17)}px Bungee, sans-serif`;
    g.fillText(sub, pw / 2, ph * 0.78, pw - 40);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }));
  m.userData.keep = true;
  return m;
}

// ---- Shared palettes --------------------------------------------------------------------------

const BARK = [0x6b4a32, 0x5c4030, 0x7a5638, 0x4f3a2c];
const LEAF = [0x2f6b3a, 0x3d7f3f, 0x4f9346, 0x2a5e45, 0x3f8a52];
const AUTUMN = [0xd98a2b, 0xc4572e, 0xe0b23a];
const MOSS = [0x5f8f3a, 0x76a64a, 0x4e7f3a];
const SAND = [0xe8b679, 0xdca56a, 0xf0c48a, 0xe3ad70];
const ROCK = [0xc66b3d, 0xd98a52, 0xb85a33, 0xe0a06a];
const BONE = 0xefe2c8;

// ---- Ground textures --------------------------------------------------------------------------

/** Paints the run surface for a world: earth trail with leaf litter, or rippled sand. */
export function paintRoad(world: 'forest' | 'desert', g: CanvasRenderingContext2D, lanes: number) {
  const S = 512;
  if (world === 'forest') {
    g.fillStyle = '#8a6a4a';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 7000; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(60,40,25,0.14)' : 'rgba(190,160,120,0.12)';
      g.fillRect(Math.random() * S, Math.random() * S, 1 + Math.random() * 3, 1 + Math.random() * 3);
    }
    // Leaf litter and twigs.
    for (let i = 0; i < 160; i++) {
      g.fillStyle = pick(['#c98b3a', '#a35a2a', '#6f8f3a', '#d8a64a', '#7a4a2a']);
      g.save();
      g.translate(Math.random() * S, Math.random() * S);
      g.rotate(Math.random() * TAU);
      g.beginPath();
      g.ellipse(0, 0, 5 + Math.random() * 4, 2.5 + Math.random() * 2, 0, 0, TAU);
      g.fill();
      g.restore();
    }
    // Worn tracks in each lane, and pale pebble lines between the lanes.
    const ln = S / lanes;
    g.fillStyle = 'rgba(70,45,25,0.12)';
    for (let k = -1; k <= 1; k++) g.fillRect(S / 2 + k * ln - 26, 0, 52, S);
    g.fillStyle = 'rgba(235,225,200,0.85)';
    for (const x of [S / 2 - ln / 2, S / 2 + ln / 2])
      for (let y = 0; y < S; y += 128)
        for (let k = 0; k < 6; k++) {
          g.beginPath();
          g.ellipse(x + (Math.random() - 0.5) * 6, y + 24 + k * 12, 5, 4, 0, 0, TAU);
          g.fill();
        }
    return;
  }
  // Desert: wind ripples across warm sand, faint darker lane lines of scattered stones.
  g.fillStyle = '#e3b77f';
  g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 8) {
    g.strokeStyle = y % 16 ? 'rgba(255,236,200,0.35)' : 'rgba(170,110,60,0.16)';
    g.lineWidth = 3;
    g.beginPath();
    for (let x = 0; x <= S; x += 16) g.lineTo(x, y + Math.sin(x * 0.04 + y * 0.3) * 3);
    g.stroke();
  }
  for (let i = 0; i < 5000; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(160,100,55,0.12)' : 'rgba(255,240,210,0.14)';
    g.fillRect(Math.random() * S, Math.random() * S, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  const ln = S / lanes;
  g.fillStyle = 'rgba(120,70,40,0.55)';
  for (const x of [S / 2 - ln / 2, S / 2 + ln / 2])
    for (let y = 0; y < S; y += 128)
      for (let k = 0; k < 6; k++) {
        g.beginPath();
        g.ellipse(x + (Math.random() - 0.5) * 6, y + 24 + k * 12, 4.5, 3.5, Math.random(), 0, TAU);
        g.fill();
      }
}

/** The verges: mossy forest floor, or cracked dry earth. */
export function paintVerge(world: 'forest' | 'desert', g: CanvasRenderingContext2D) {
  const S = 128;
  if (world === 'forest') {
    g.fillStyle = '#5f7f3e';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = pick(['rgba(40,70,30,0.35)', 'rgba(140,170,80,0.3)', 'rgba(110,80,50,0.3)']);
      g.beginPath();
      g.arc(Math.random() * S, Math.random() * S, 2 + Math.random() * 7, 0, TAU);
      g.fill();
    }
    return;
  }
  g.fillStyle = '#d6a466';
  g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(130,80,40,0.45)';
  g.lineWidth = 1.5;
  for (let i = 0; i < 14; i++) {
    let x = Math.random() * S, y = Math.random() * S;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 4; k++) {
      x += (Math.random() - 0.5) * 40;
      y += (Math.random() - 0.5) * 40;
      g.lineTo(x, y);
    }
    g.stroke();
  }
}

/** The edge between the run and the verge: mossy stones, or sandstone blocks. */
export function paintEdge(world: 'forest' | 'desert', g: CanvasRenderingContext2D) {
  g.fillStyle = world === 'forest' ? '#8f9a86' : '#c98a55';
  g.fillRect(0, 0, 64, 128);
  g.fillStyle = world === 'forest' ? '#6f7d64' : '#a9693c';
  g.fillRect(0, 60, 64, 6);
  g.fillRect(0, 124, 64, 4);
  if (world === 'forest') {
    g.fillStyle = 'rgba(95,143,58,0.7)';
    for (let i = 0; i < 10; i++) {
      g.beginPath();
      g.arc(Math.random() * 64, Math.random() * 128, 3 + Math.random() * 6, 0, TAU);
      g.fill();
    }
  }
}

/** Far silhouettes against the sky: blue forested ridges, or dune lines and mesas. */
export function paintSkyline(world: 'forest' | 'desert', g: CanvasRenderingContext2D) {
  const W = 2048, H = 256;
  if (world === 'forest') {
    for (const [col, base, amp] of [['rgba(70,110,120,0.45)', 120, 70], ['rgba(40,80,70,0.6)', 170, 50]] as const) {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(0, H);
      for (let x = 0; x <= W; x += 8) {
        const ridge = base - Math.sin(x * 0.004) * amp * 0.5 - Math.sin(x * 0.011 + 1) * amp * 0.3;
        const tree = (x / 8) % 3 === 0 ? -rand(6, 22) : 0; // pine tips along the ridge
        g.lineTo(x, ridge + tree);
      }
      g.lineTo(W, H);
      g.fill();
    }
    return;
  }
  g.fillStyle = 'rgba(190,120,90,0.45)';
  let x = 0;
  while (x < W) {
    const w = rand(80, 220), h = rand(40, 110);
    if (Math.random() < 0.35) g.fillRect(x, H - h, w, h); // mesa
    x += w + rand(60, 260);
  }
  g.fillStyle = 'rgba(220,150,100,0.5)';
  g.beginPath();
  g.moveTo(0, H);
  for (let k = 0; k <= W; k += 8) g.lineTo(k, 200 - Math.sin(k * 0.006) * 26 - Math.sin(k * 0.017 + 2) * 12);
  g.lineTo(W, H);
  g.fill();
}

// ---- Forest -----------------------------------------------------------------------------------

/** A giant old tree: ridged trunk, buttress roots, a high clay canopy, and often a bough over the trail. */
export function giantTree(side: number, roadW: number, far = false): THREE.Group {
  const g = new THREE.Group();
  const h = far ? rand(14, 22) : rand(16, 25), r = far ? rand(0.8, 1.3) : rand(1.0, 1.7);
  const bark = clay(pick(BARK), 0.95);
  const trunk = new THREE.Mesh(trunkGeo(r, h), bark);
  trunk.position.y = h / 2;
  g.add(trunk);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU + rand(-0.3, 0.3);
    const root = lump(r * 0.85, bark, 2);
    root.scale.set(r * 1.5, r * 0.9, r * 0.55);
    root.rotation.set(0, -a, 0);
    root.position.set(Math.cos(a) * r * 0.95, 0.35, Math.sin(a) * r * 0.95);
    g.add(root);
  }
  const autumn = Math.random() < 0.12;
  const leaf = () => clay(autumn && Math.random() < 0.7 ? pick(AUTUMN) : pick(LEAF), 0.9);
  for (let i = 0; i < (far ? 5 : 7); i++) {
    const l = leaves(rand(3, 5.2), leaf(), far ? 1 : 2, 0.78);
    l.position.set(rand(-3, 3), h + rand(-2.5, 1.2), rand(-3, 3));
    g.add(l);
  }
  // Side branches with leaf clumps.
  for (let k = 0; k < 2; k++) {
    const a = rand(0, TAU), y = h * rand(0.55, 0.78), len = rand(4, 6.5);
    const end = new THREE.Vector3(Math.cos(a) * len, y + rand(1, 2.5), Math.sin(a) * len);
    g.add(limb(new THREE.Vector3(0, y, 0), end, r * 0.35, r * 0.18, bark));
    const l = leaves(rand(2.2, 3.2), leaf(), far ? 1 : 2, 0.75);
    l.position.copy(end).add(new THREE.Vector3(0, 0.8, 0));
    g.add(l);
  }
  // A long bough reaching over the trail, dripping vines: the canopy closes over your head.
  if (!far && Math.random() < 0.55) {
    const y = rand(8.5, 11), reach = rand(7, 11);
    const mid = new THREE.Vector3(-side * reach * 0.5, y + 1.2, rand(-1, 1));
    const tip = new THREE.Vector3(-side * reach, y + 0.4, rand(-1.5, 1.5));
    g.add(limb(new THREE.Vector3(0, y - 1.5, 0), mid, r * 0.42, r * 0.28, bark));
    g.add(limb(mid, tip, r * 0.28, r * 0.14, bark));
    for (const f of [0.5, 0.8, 1]) {
      const l = leaves(rand(1.8, 2.8), leaf(), 2, 0.6);
      l.position.lerpVectors(new THREE.Vector3(0, y, 0), tip, f).add(new THREE.Vector3(0, 0.9, 0));
      g.add(l);
    }
    const vine = clay(0x4a7a3a, 0.9);
    for (let v = 0; v < 4; v++) {
      const at = new THREE.Vector3().lerpVectors(mid, tip, rand(0, 1));
      const drop = rand(2, 4.5);
      g.add(limb(at, at.clone().add(new THREE.Vector3(rand(-0.2, 0.2), -drop, 0)), 0.06, 0.04, vine, 5));
      const bud = lump(0.22, clay(pick([0x6fae4a, 0xf3b6c8]), 0.9), 1);
      bud.position.copy(at).y -= drop;
      g.add(bud);
    }
  }
  // Moss at the foot.
  for (let k = 0; k < 3; k++) {
    const m = lump(rand(0.5, 0.9), clay(pick(MOSS), 0.95), 1, 0.5);
    m.position.set(rand(-r, r) * 1.6, 0.1, rand(-r, r) * 1.6);
    g.add(m);
  }
  g.position.x = far ? side * (roadW / 2 + 27.5 + r + rand(0, 8)) : side * (roadW / 2 + 5 + r + rand(0.5, 6)); // far: just past the river (5 m bank + 20 m water)
  g.userData.side = side;
  return bake(g) as THREE.Group;
}

/** Kerb-side forest props: ferns, mushrooms, stumps, mossy rocks, lanterns; reeds on the river bank. */
export function forestProp(side: number, roadW: number, riverSide: boolean): THREE.Group {
  const g = new THREE.Group();
  if (riverSide) {
    // Reeds and a mossy stone at the water's edge.
    for (let i = 0; i < 9; i++) {
      const h = rand(0.9, 1.8);
      const reed = cyl(0.015, 0.045, h, clay(pick([0x6f8f3a, 0x8a9a4a, 0x5a7a34]), 0.9), 5);
      reed.position.set(rand(-0.5, 0.5), h / 2, rand(-1, 1));
      reed.rotation.z = rand(-0.15, 0.15);
      g.add(reed);
      if (Math.random() < 0.4) {
        const tip = cyl(0.06, 0.06, 0.28, clay(0x6b4a32, 0.9), 6);
        tip.position.set(reed.position.x, h, reed.position.z);
        g.add(tip);
      }
    }
    const stone = lump(rand(0.5, 0.9), clay(pick([0x8f9a86, 0x7f8a76]), 0.9), 2, 0.55);
    stone.position.set(rand(-0.3, 0.3), 0, rand(-1, 1));
    g.add(stone);
    g.position.set(side * (roadW / 2 + 4.6), 0.25, 0);
    return bake(g) as THREE.Group;
  }
  const kind = pick(['fern', 'fern', 'mushrooms', 'stump', 'rock', 'lantern']);
  const at = side * (roadW / 2 + rand(1.3, 3.4));
  const real = kind === 'fern' ? scanned(['fern_02'], rand(0.8, 1.2), at) : kind === 'stump' ? scanned(['tree_stump_01', 'tree_stump_02'], rand(0.7, 1.1), at) : kind === 'rock' ? scanned(['rock_moss_set_01', 'rock_moss_set_02'], rand(0.7, 1.3), at) : null;
  if (real) return real;
  if (kind === 'fern') {
    const mat = clay(pick([0x3f8a45, 0x4f9a4a, 0x5aa652]), 0.9);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      const f = lump(0.5, mat, 1);
      f.scale.set(0.18, 0.08, 0.95);
      f.position.set(Math.cos(a) * 0.55, 0.35, Math.sin(a) * 0.55);
      f.rotation.set(0.5 * Math.sin(a), -a + Math.PI / 2, 0.5 * Math.cos(a));
      g.add(f);
    }
  } else if (kind === 'mushrooms') {
    for (let i = 0; i < 5; i++) {
      const h = rand(0.2, 0.55), s = rand(0.16, 0.34);
      const stem = cyl(s * 0.35, s * 0.45, h, clay(0xf4ead8, 0.8), 8);
      const x = rand(-0.6, 0.6), z = rand(-0.6, 0.6);
      stem.position.set(x, h / 2, z);
      g.add(stem);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(s, 14, 8, 0, TAU, 0, Math.PI / 2), clay(pick([0xd9443a, 0xe86a3a, 0xc9a05a]), 0.6));
      cap.position.set(x, h, z);
      g.add(cap);
      for (let d = 0; d < 3; d++) {
        const dot = lump(s * 0.18, clay(0xfff4dc, 0.7), 1, 0.5);
        const a = rand(0, TAU);
        dot.position.set(x + Math.cos(a) * s * 0.55, h + s * 0.75, z + Math.sin(a) * s * 0.55);
        g.add(dot);
      }
    }
  } else if (kind === 'stump') {
    const r = rand(0.45, 0.75);
    const stump = new THREE.Mesh(trunkGeo(r, 0.9), clay(pick(BARK), 0.95));
    stump.position.y = 0.45;
    g.add(stump);
    const top = cyl(r * 0.6, r * 0.6, 0.04, clay(0xd8b58a, 0.8), 14);
    top.position.y = 0.91;
    g.add(top);
    const m = lump(0.3, clay(pick(MOSS), 0.95), 1, 0.5);
    m.position.set(r * 0.4, 0.9, 0);
    g.add(m);
  } else if (kind === 'rock') {
    const r = lump(rand(0.6, 1.1), clay(pick([0x8f9a86, 0x9a9488, 0x7f8a76]), 0.9), 2, 0.6);
    g.add(r);
    const m = lump(0.45, clay(pick(MOSS), 0.95), 1, 0.4);
    m.position.y = 0.5;
    g.add(m);
  } else {
    // Wooden lantern post: a warm glow that bloom picks up at dusk.
    const post = cyl(0.07, 0.09, 2.4, clay(0x5c4030, 0.9), 7);
    post.position.y = 1.2;
    g.add(post);
    const arm = rbox(0.6, 0.08, 0.08, clay(0x5c4030, 0.9));
    arm.position.set(-side * 0.25, 2.35, 0);
    g.add(arm);
    const lamp = lump(0.18, clay(0xffd58a, 0.4, { emissive: 0xffb24a, intensity: 1.6 }), 2, 1.25);
    lamp.position.set(-side * 0.5, 2.1, 0);
    g.add(lamp);
  }
  g.position.set(side * (roadW / 2 + rand(1.3, 3.4)), 0.25, 0);
  return bake(g) as THREE.Group;
}

/** Forest animals by the trail: a grazing deer or a rabbit. */
export function forestCritter(side: number, roadW: number): THREE.Group {
  const g = new THREE.Group();
  if (Math.random() < 0.6) {
    const fur = clay(0xb07a4a, 0.85), pale = clay(0xf1e2c8, 0.85), dark = clay(0x3a2a20, 0.7);
    const body = lump(0.55, fur, 2);
    body.scale.set(0.42, 0.45, 0.8);
    body.position.y = 1.05;
    g.add(body);
    const grazing = Math.random() < 0.5;
    const neckEnd = grazing ? new THREE.Vector3(0, 0.55, -1.05) : new THREE.Vector3(0, 1.75, -0.75);
    g.add(limb(new THREE.Vector3(0, 1.2, -0.5), neckEnd, 0.14, 0.11, fur));
    const head = lump(0.2, fur, 2);
    head.scale.set(0.17, 0.18, 0.28);
    head.position.copy(neckEnd).add(new THREE.Vector3(0, 0.05, -0.15));
    g.add(head);
    const nose = lump(0.05, dark, 1);
    nose.position.copy(head.position).add(new THREE.Vector3(0, 0, -0.26));
    g.add(nose);
    for (const sx of [-1, 1]) {
      const ear = lump(0.12, fur, 1);
      ear.scale.set(0.05, 0.13, 0.08);
      ear.position.copy(head.position).add(new THREE.Vector3(sx * 0.15, 0.17, 0.05));
      g.add(ear);
      if (Math.random() < 0.5) {
        const base = head.position.clone().add(new THREE.Vector3(sx * 0.07, 0.15, 0.05));
        const top = base.clone().add(new THREE.Vector3(sx * 0.2, 0.42, 0.05));
        g.add(limb(base, top, 0.03, 0.02, pale, 5));
        g.add(limb(top.clone().lerp(base, 0.4), top.clone().add(new THREE.Vector3(sx * 0.1, 0.05, -0.12)), 0.02, 0.015, pale, 5));
      }
    }
    for (const [x, z] of [[-0.18, -0.5], [0.18, -0.5], [-0.18, 0.5], [0.18, 0.5]]) g.add(limb(new THREE.Vector3(x, 0.9, z), new THREE.Vector3(x, 0, z), 0.06, 0.04, fur, 6));
    const tail = lump(0.1, pale, 1);
    tail.position.set(0, 1.2, 0.8);
    g.add(tail);
    for (let i = 0; i < 4; i++) {
      const spot = lump(0.07, pale, 1, 0.4);
      spot.position.set(rand(-0.25, 0.25), 1.42, rand(-0.4, 0.5));
      g.add(spot);
    }
    g.rotation.y = side < 0 ? rand(0.3, 1.2) : rand(-1.2, -0.3);
  } else {
    const fur = clay(pick([0xc9b49a, 0x9a8a7a, 0xe8e0d4]), 0.9);
    const body = lump(0.3, fur, 2);
    body.scale.set(0.24, 0.24, 0.32);
    body.position.y = 0.25;
    g.add(body);
    const head = lump(0.15, fur, 2);
    head.position.set(0, 0.45, -0.22);
    g.add(head);
    for (const sx of [-1, 1]) {
      const ear = lump(0.1, fur, 1);
      ear.scale.set(0.04, 0.2, 0.06);
      ear.position.set(sx * 0.06, 0.68, -0.18);
      ear.rotation.z = sx * 0.2;
      g.add(ear);
    }
    const tail = lump(0.07, clay(0xffffff, 0.9), 1);
    tail.position.set(0, 0.3, 0.3);
    g.add(tail);
    g.rotation.y = rand(-1, 1);
  }
  g.position.set(side * (roadW / 2 + rand(2.4, 3.8)), 0.25, 0);
  return bake(g) as THREE.Group;
}

/** A leafy bough spanning the trail, vines and blossoms hanging down (recycled overhead). */
export function bough(roadW: number): THREE.Group {
  const g = new THREE.Group();
  const bark = clay(pick(BARK), 0.95);
  const a = new THREE.Vector3(-(roadW / 2 + 9), 7.4, 0), m = new THREE.Vector3(0, 9.4, rand(-1, 1)), b = new THREE.Vector3(roadW / 2 + 6, 8.2, 0);
  g.add(limb(a, m, 0.7, 0.45, bark));
  g.add(limb(m, b, 0.45, 0.22, bark));
  for (let i = 0; i < 6; i++) {
    const p = i < 3 ? new THREE.Vector3().lerpVectors(a, m, (i + 1) / 3) : new THREE.Vector3().lerpVectors(m, b, (i - 2) / 3);
    const l = leaves(rand(1.6, 2.6), clay(pick(LEAF), 0.9), 2, 0.6);
    l.position.copy(p).add(new THREE.Vector3(0, 0.9, 0));
    g.add(l);
  }
  const vine = clay(0x4a7a3a, 0.9);
  for (let v = 0; v < 7; v++) {
    const at = new THREE.Vector3().lerpVectors(a, b, rand(0.15, 0.95));
    at.y = 8.6;
    const drop = rand(1.4, 3.4);
    g.add(limb(at, at.clone().add(new THREE.Vector3(0, -drop, 0)), 0.05, 0.035, vine, 5));
    const bloom = lump(0.2, clay(pick([0xf3b6c8, 0xffe08a, 0xffffff]), 0.8), 1);
    bloom.position.copy(at).y -= drop;
    g.add(bloom);
  }
  return bake(g) as THREE.Group;
}

/** Rope bridge across the trail between two giant trunks (run under it). */
export function ropeBridge(roadW: number) {
  const g = new THREE.Group();
  const half = roadW / 2 + 6.5;
  const bark = clay(0x5c4030, 0.95);
  for (const sx of [-1, 1]) {
    const t = new THREE.Mesh(trunkGeo(1.3, 16), bark);
    t.position.set(sx * half, 8, 0);
    g.add(t);
    const deck = cyl(2.2, 2.2, 0.3, clay(0x8a6040, 0.9), 16);
    deck.position.set(sx * half, 7.6, 0);
    g.add(deck);
    for (let i = 0; i < 4; i++) {
      const l = leaves(rand(3, 4.5), clay(pick(LEAF), 0.9), 2, 0.75);
      l.position.set(sx * half + rand(-2, 2), 17 + rand(-1, 1.5), rand(-2, 2));
      g.add(l);
    }
  }
  const plankMat = clay(0xa87a4a, 0.9), rope = clay(0xc9b38a, 0.9);
  const n = 22;
  for (let i = 0; i <= n; i++) {
    const x = -half + 2 + ((half - 2) * 2 * i) / n;
    const sag = 1.1 * (1 - ((x / (half - 2)) ** 2));
    const p = rbox(0.34, 0.08, 1.6, plankMat, 0.03);
    p.position.set(x, 7.75 - sag, 0);
    g.add(p);
  }
  for (const z of [-0.8, 0.8])
    for (let i = 0; i < n; i++) {
      const x0 = -half + 2 + ((half - 2) * 2 * i) / n, x1 = -half + 2 + ((half - 2) * 2 * (i + 1)) / n;
      const y0 = 8.75 - 1.1 * (1 - (x0 / (half - 2)) ** 2), y1 = 8.75 - 1.1 * (1 - (x1 / (half - 2)) ** 2);
      g.add(limb(new THREE.Vector3(x0, y0, z), new THREE.Vector3(x1, y1, z), 0.04, 0.04, rope, 4));
    }
  return { obj: bake(g), len: 6, side: 3 };
}

/** A fallen giant log lying across the trail high up, resting on boulders either side. */
export function logArch(roadW: number) {
  const g = new THREE.Group();
  const half = roadW / 2 + 5;
  const stone = clay(0x8f9a86, 0.9);
  for (const sx of [-1, 1]) {
    const r = lump(3.2, stone, 2, 1.6);
    r.position.set(sx * half, 2.6, 0);
    g.add(r);
    const m = lump(1.4, clay(pick(MOSS), 0.95), 1, 0.5);
    m.position.set(sx * half, 7.4, 0);
    g.add(m);
  }
  const log = new THREE.Mesh(trunkGeo(1.25, half * 2 + 6), clay(0x6b4a32, 0.95));
  log.rotation.z = Math.PI / 2;
  log.rotation.y = 0.12;
  log.position.y = 8.6;
  g.add(log);
  for (let i = 0; i < 6; i++) {
    const m = lump(rand(0.5, 0.9), clay(pick(MOSS), 0.95), 1, 0.5);
    m.position.set(rand(-half, half), 9.7, rand(-0.6, 0.6));
    g.add(m);
    if (i % 2) {
      const shelf = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 6, 0, TAU, 0, Math.PI / 2), clay(0xe8c48a, 0.7));
      shelf.scale.y = 0.35;
      shelf.position.set(rand(-half, half), 8.0, 1.2);
      g.add(shelf);
    }
  }
  return { obj: bake(g), len: 6, side: 3 };
}

/** One 8 m bay of a hollow giant log the trail runs through, lit by glowing mushrooms. */
export function hollowLogBay(end: 'in' | 'out' | null, roadW: number): THREE.Group {
  const g = new THREE.Group();
  const r = roadW / 2 + 2.4;
  const geo = new THREE.CylinderGeometry(r, r, 8.05, 30, 1, true);
  geo.rotateX(Math.PI / 2);
  const outer = new THREE.Mesh(geo, clay(0x6b4a32, 0.95));
  const inner = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xb98a5a, roughness: 0.95, side: THREE.BackSide }));
  inner.userData.keep = true;
  for (const m of [outer, inner]) m.position.y = r * 0.55;
  g.add(outer, inner);
  const glow = clay(0x9ff2d0, 0.5, { emissive: 0x3fd8a8, intensity: 1.3 });
  for (const sx of [-1, 1])
    for (const z of [-2.5, 0.5, 3]) {
      const m = lump(0.22, glow, 1, 0.7);
      m.position.set(sx * (r - 0.4), rand(0.7, 2.2), z + rand(-0.5, 0.5));
      g.add(m);
    }
  for (let i = 0; i < 3; i++) {
    const m = lump(rand(0.8, 1.4), clay(pick(MOSS), 0.95), 1, 0.5);
    m.position.set(rand(-r * 0.6, r * 0.6), r * 1.5, rand(-3, 3));
    g.add(m);
  }
  if (end) {
    const z = end === 'in' ? 4.0 : -4.0;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.55, 10, 36), clay(0xc89b6a, 0.9));
    rim.position.set(0, r * 0.55, z);
    g.add(rim);
    if (end === 'in') {
      const s = plank('🌲 HOLLOW LOG', '#5c4030', '#ffe08a', 6, 1.2);
      s.position.set(0, r * 1.45, z + 0.7);
      g.add(s);
    }
  }
  return bake(g) as THREE.Group;
}

/** Branch-to-branch jump: two snapped boughs carry the trail, a river glints far below. */
export function forestChasm(roadW: number): THREE.Group {
  const g = new THREE.Group();
  const bark = clay(0x6b4a32, 0.95);
  // The trail sits on two huge boughs; their broken ends face each other across the gap.
  for (const [z0, z1] of [[0, 9], [-11, -20]] as const) {
    const b = new THREE.Mesh(trunkGeo(roadW / 2 + 0.6, Math.abs(z1 - z0)), bark);
    b.rotation.x = Math.PI / 2;
    b.position.set(0, -(roadW / 2 + 0.6) * 1.13, (z0 + z1) / 2);
    g.add(b);
    for (let i = 0; i < 7; i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(rand(0.3, 0.7), rand(1, 2.4), 5), clay(0xc89b6a, 0.9));
      const a = rand(0, Math.PI);
      sp.position.set(Math.cos(a) * (roadW / 2), -Math.sin(a) * rand(0.5, 3), z0 + (z0 === 0 ? -0.6 : 0.6));
      sp.rotation.x = z0 === 0 ? -Math.PI / 2 : Math.PI / 2;
      g.add(sp);
    }
  }
  // Giant trunks rising out of the deep, either side of the gap.
  for (const sx of [-1, 1]) {
    const t = new THREE.Mesh(trunkGeo(2.2, 46), bark);
    t.position.set(sx * (roadW / 2 + 5), -8, -5.5);
    g.add(t);
    for (let i = 0; i < 3; i++) {
      const l = leaves(rand(4, 6), clay(pick(LEAF), 0.9), 2, 0.7);
      l.position.set(sx * (roadW / 2 + 5 + rand(-2, 2)), 14 + rand(0, 3), -5.5 + rand(-3, 3));
      g.add(l);
    }
  }
  // Far below: a canopy of treetops and a river.
  for (let i = 0; i < 14; i++) {
    const l = leaves(rand(3, 5), clay(pick(LEAF), 0.9), 1, 0.7);
    l.position.set(rand(-17, 17), -20 + rand(-2, 1), rand(-13, 2));
    g.add(l);
  }
  const river = new THREE.Mesh(new THREE.PlaneGeometry(6, 40), new THREE.MeshBasicMaterial({ color: 0x8fe0e8 }));
  river.rotation.x = -Math.PI / 2;
  river.rotation.z = 0.5;
  river.position.set(2, -23, -5);
  river.userData.keep = true;
  river.userData.noShadow = true;
  g.add(river);
  return bake(g) as THREE.Group;
}

// ---- Desert -----------------------------------------------------------------------------------

/** Big desert scenery behind the verge: dunes, mesas, giant bones, crate camps. */
export function desertScene(side: number, roadW: number): THREE.Group {
  const r = Math.random();
  const g = new THREE.Group();
  if (r < 0.5) {
    // Dunes: overlapping soft mounds, a sharper crest on top.
    const R = rand(7, 14);
    for (let i = 0; i < 3; i++) {
      const d = lump(R * rand(0.6, 1), clay(pick(SAND), 0.95), 2, rand(0.28, 0.42));
      d.position.set(side * rand(0, R * 0.6), 0, rand(-4, 4));
      g.add(d);
    }
    const crest = lump(R * 0.5, clay(0xf3cf98, 0.95), 2, 0.55);
    crest.position.set(side * R * 0.3, R * 0.2, 0);
    g.add(crest);
    g.position.x = side * (roadW / 2 + 7 + R * 0.7 + rand(0, 6));
  } else if (r < 0.75 && KIT.fauna.saguaro) {
    // A sandstone outcrop from the scans.
    const c = piece(pick(['namaqualand_cliff_01', 'namaqualand_cliff_02']), 0, rand(14, 22), true);
    if (c) {
      c.rotation.y = rand(0, TAU);
      c.position.y = -0.5;
      g.add(c);
    }
    g.position.x = side * (roadW / 2 + 18 + rand(0, 10));
    g.userData.side = side;
    return g;
  } else if (r < 0.75) {
    // A mesa: stacked sandstone layers, rubble at the foot.
    let y = 0, w = rand(6, 10);
    const d = rand(5, 9);
    for (let i = 0; i < rand(3, 6); i++) {
      const h = rand(1.8, 3.6);
      const layer = rbox(w, h, d, clay(ROCK[i % ROCK.length], 0.95), 0.6);
      layer.position.set(rand(-0.4, 0.4), y + h / 2, rand(-0.4, 0.4));
      g.add(layer);
      y += h * 0.96;
      w *= rand(0.86, 0.98);
    }
    for (let i = 0; i < 5; i++) {
      const rb = lump(rand(0.6, 1.4), clay(pick(ROCK), 0.95), 1, 0.6);
      rb.position.set(rand(-w * 0.7, w * 0.7), 0.2, rand(-d * 0.7, d * 0.7));
      g.add(rb);
    }
    g.position.x = side * (roadW / 2 + 9 + w / 2 + rand(0, 10));
  } else if (r < 0.87) {
    // The half-buried ribcage of something enormous.
    const bone = clay(BONE, 0.8);
    for (let i = 0; i < 6; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(rand(3, 4.2) * (1 - i * 0.06), 0.28, 8, 20, Math.PI), bone);
      rib.rotation.y = Math.PI / 2;
      rib.position.set(0, 0, -6 + i * 2.2);
      g.add(rib);
    }
    for (let i = 0; i < 9; i++) {
      const v = lump(0.55, bone, 1);
      v.position.set(0, 3.9 - i * 0.05, -7 + i * 1.6);
      g.add(v);
    }
    const sand = lump(5, clay(pick(SAND), 0.95), 2, 0.25);
    sand.position.set(1, -0.3, 0);
    g.add(sand);
    g.rotation.y = rand(-0.3, 0.3);
    g.position.x = side * (roadW / 2 + 10 + rand(0, 8));
  } else {
    // A traders' camp: crates and barrels under a tarp, a lamp glowing.
    const wood = [clay(0xa8743f, 0.9), clay(0x8a5a32, 0.9), clay(0xc28a4f, 0.9)];
    for (let i = 0; i < 7; i++) {
      const s = rand(0.8, 1.3);
      const c = rbox(s, s, s, pick(wood), 0.08);
      c.position.set(rand(-2, 2), s / 2 + (i > 4 ? 1 : 0), rand(-2, 2));
      c.rotation.y = rand(-0.4, 0.4);
      g.add(c);
    }
    for (let i = 0; i < 3; i++) {
      const b = cyl(0.42, 0.42, 1.1, clay(pick([0x5a6f7a, 0x8a5a32]), 0.8), 12);
      b.position.set(rand(-2.5, 2.5), 0.55, rand(-2.5, 2.5));
      g.add(b);
    }
    const tarp = rbox(6, 0.1, 5, clay(pick([0xc94f3a, 0x2f7f8a, 0xe8d0a0]), 0.9), 0.04);
    tarp.position.set(0, 3.2, 0);
    tarp.rotation.z = side * 0.12;
    g.add(tarp);
    for (const [x, z] of [[-2.8, -2.3], [2.8, -2.3], [-2.8, 2.3], [2.8, 2.3]]) {
      const p = cyl(0.07, 0.07, 3.2, clay(0x5c4030, 0.9), 6);
      p.position.set(x, 1.6, z);
      g.add(p);
    }
    const lamp = lump(0.22, clay(0xffd58a, 0.4, { emissive: 0xffa040, intensity: 1.8 }), 2, 1.2);
    lamp.position.set(0, 2.7, 0);
    g.add(lamp);
    g.position.x = side * (roadW / 2 + 8 + rand(0, 5));
  }
  g.userData.side = side;
  return bake(g) as THREE.Group;
}

/** Kerb-side desert props: rocks, dry shrubs, cacti, a skull, a half-buried crate, a wind flag. */
export function desertProp(side: number, roadW: number): THREE.Group {
  const g = new THREE.Group();
  const kind = pick(['rocks', 'shrub', 'cactus', 'cactus', 'skull', 'crate', 'flag']);
  const at = side * (roadW / 2 + rand(1.4, 3.6));
  const tall = Math.random() < 0.5;
  const real = kind === 'rocks' ? scanned(['moon_rock_02', 'moon_rock_04'], rand(0.6, 1.2), at) : kind === 'shrub' ? scanned(['wild_rooibos_bush'], rand(0.7, 1.2), at) : kind === 'cactus' ? scanned([tall ? 'saguaro' : 'pear'], tall ? rand(2.6, 4.2) : rand(1, 1.6), at, 0.02) : kind === 'crate' ? scanned(['wooden_crate_01'], rand(0.7, 1), at) : null;
  if (real) return real;
  if (kind === 'rocks') {
    for (let i = 0; i < 4; i++) {
      const r = lump(rand(0.25, 0.7), clay(pick(ROCK), 0.95), 2, 0.6);
      r.position.set(rand(-0.8, 0.8), 0, rand(-0.8, 0.8));
      g.add(r);
    }
  } else if (kind === 'shrub') {
    const mat = clay(pick([0x9a8a5a, 0x8a7a4a, 0xa89a6a]), 0.95);
    for (let i = 0; i < 5; i++) {
      const s = lump(rand(0.25, 0.45), mat, 1, 0.8);
      s.position.set(rand(-0.4, 0.4), 0.3, rand(-0.4, 0.4));
      g.add(s);
    }
  } else if (kind === 'cactus') {
    const mat = clay(pick([0x5f8a4a, 0x6f9a52, 0x4f7a42]), 0.75);
    const h = rand(1.6, 2.8);
    const c = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, h, 6, 12), mat);
    c.position.y = h / 2 + 0.2;
    g.add(c);
    for (const sx of [-1, 1]) {
      if (Math.random() < 0.3) continue;
      const y = rand(h * 0.35, h * 0.65);
      g.add(limb(new THREE.Vector3(0, y, 0), new THREE.Vector3(sx * 0.6, y, 0), 0.17, 0.17, mat, 10));
      const up = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.7, 4, 10), mat);
      up.position.set(sx * 0.6, y + 0.4, 0);
      g.add(up);
    }
    if (Math.random() < 0.5) {
      const f = lump(0.14, clay(pick([0xf48fb1, 0xffd166]), 0.7), 1);
      f.position.y = h + 0.5;
      g.add(f);
    }
  } else if (kind === 'skull') {
    const bone = clay(BONE, 0.8);
    const s = lump(0.45, bone, 2, 0.8);
    s.scale.set(0.45, 0.36, 0.6);
    s.position.y = 0.3;
    g.add(s);
    for (const sx of [-1, 1]) {
      const eye = lump(0.1, clay(0x3a2a20, 0.9), 1);
      eye.position.set(sx * 0.16, 0.4, -0.45);
      g.add(eye);
      g.add(limb(new THREE.Vector3(sx * 0.3, 0.45, -0.1), new THREE.Vector3(sx * 0.9, 0.9, -0.3), 0.08, 0.03, bone, 6));
    }
  } else if (kind === 'crate') {
    const c = rbox(1.1, 1.1, 1.1, clay(0xa8743f, 0.9), 0.08);
    c.position.y = 0.35;
    c.rotation.set(0.2, rand(0, 1), 0.15);
    g.add(c);
    const sand = lump(0.9, clay(pick(SAND), 0.95), 1, 0.35);
    g.add(sand);
  } else {
    const p = cyl(0.05, 0.06, 3, clay(0x5c4030, 0.9), 6);
    p.position.y = 1.5;
    g.add(p);
    const cloth = rbox(0.9, 0.5, 0.04, clay(pick([0xc94f3a, 0x2f7f8a, 0xf6c94c]), 0.9), 0.02);
    cloth.position.set(-side * 0.48, 2.7, 0);
    g.add(cloth);
  }
  g.position.set(side * (roadW / 2 + rand(1.4, 3.6)), 0.25, 0);
  return bake(g) as THREE.Group;
}

/** Desert creatures by the trail: a big-eared fox, a scorpion, a beetle or a lizard. */
export function desertCritter(side: number, roadW: number): THREE.Group {
  const g = new THREE.Group();
  const kind = pick(['fox', 'fox', 'scorpion', 'beetle', 'lizard']);
  if (kind === 'fox') {
    const fur = clay(0xe8c08a, 0.85), pale = clay(0xfff1dc, 0.85), dark = clay(0x3a2a20, 0.7);
    const body = lump(0.4, fur, 2);
    body.scale.set(0.24, 0.24, 0.42);
    body.position.y = 0.45;
    g.add(body);
    const head = lump(0.2, fur, 2);
    head.position.set(0, 0.72, -0.4);
    g.add(head);
    const snout = lump(0.1, pale, 1);
    snout.scale.set(0.08, 0.07, 0.14);
    snout.position.set(0, 0.66, -0.6);
    g.add(snout);
    const nose = lump(0.04, dark, 1);
    nose.position.set(0, 0.68, -0.73);
    g.add(nose);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.5, 8), fur);
      ear.position.set(sx * 0.15, 1.05, -0.36);
      ear.rotation.z = -sx * 0.35;
      g.add(ear);
    }
    for (const [x, z] of [[-0.1, -0.25], [0.1, -0.25], [-0.1, 0.25], [0.1, 0.25]]) g.add(limb(new THREE.Vector3(x, 0.4, z), new THREE.Vector3(x, 0, z), 0.045, 0.035, fur, 6));
    const tail = lump(0.2, fur, 1);
    tail.scale.set(0.12, 0.12, 0.32);
    tail.position.set(0, 0.5, 0.6);
    tail.rotation.x = -0.5;
    g.add(tail);
    g.rotation.y = rand(-1.2, 1.2);
  } else if (kind === 'scorpion') {
    const shell = clay(0x7a4a2a, 0.5);
    for (let i = 0; i < 4; i++) {
      const s = lump(0.22 - i * 0.02, shell, 1, 0.55);
      s.position.set(0, 0.18, -0.15 + i * 0.22);
      g.add(s);
    }
    let prev = new THREE.Vector3(0, 0.2, 0.55);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 0.9;
      const p = new THREE.Vector3(0, 0.2 + Math.sin(a) * 0.7, 0.55 + Math.sin(a * 0.5) * 0.3 - (i > 3 ? 0.2 : 0));
      g.add(limb(prev, p, 0.07, 0.06, shell, 6));
      prev = p;
    }
    const sting = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.25, 6), clay(0x3a2a20, 0.4));
    sting.position.copy(prev).add(new THREE.Vector3(0, -0.1, -0.12));
    sting.rotation.x = Math.PI * 0.8;
    g.add(sting);
    for (const sx of [-1, 1]) {
      g.add(limb(new THREE.Vector3(sx * 0.15, 0.2, -0.2), new THREE.Vector3(sx * 0.35, 0.2, -0.55), 0.05, 0.04, shell, 6));
      const claw = lump(0.12, shell, 1, 0.6);
      claw.scale.set(0.1, 0.07, 0.16);
      claw.position.set(sx * 0.38, 0.2, -0.65);
      g.add(claw);
      for (let k = 0; k < 3; k++) g.add(limb(new THREE.Vector3(sx * 0.15, 0.18, -0.05 + k * 0.22), new THREE.Vector3(sx * 0.42, 0, 0.05 + k * 0.22), 0.025, 0.02, shell, 5));
    }
    g.rotation.y = rand(0, TAU);
  } else if (kind === 'beetle') {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.45, 18, 12, 0, TAU, 0, Math.PI / 2), clay(0x1f4f5a, 0.3));
    shell.scale.set(0.8, 0.7, 1);
    shell.position.y = 0.15;
    g.add(shell);
    const head = lump(0.16, clay(0x1a2a2e, 0.4), 1);
    head.position.set(0, 0.2, -0.45);
    g.add(head);
    for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) g.add(limb(new THREE.Vector3(sx * 0.25, 0.15, -0.2 + k * 0.2), new THREE.Vector3(sx * 0.55, 0, -0.25 + k * 0.25), 0.03, 0.02, clay(0x1a2a2e, 0.5), 5));
    g.rotation.y = rand(0, TAU);
  } else {
    const skin = clay(0xc9a05a, 0.7);
    const body = lump(0.3, skin, 2);
    body.scale.set(0.15, 0.1, 0.4);
    body.position.y = 0.12;
    g.add(body);
    const head = lump(0.12, skin, 1);
    head.scale.set(0.1, 0.07, 0.14);
    head.position.set(0, 0.16, -0.48);
    g.add(head);
    g.add(limb(new THREE.Vector3(0, 0.1, 0.35), new THREE.Vector3(0.15, 0.05, 1.0), 0.06, 0.015, skin, 6));
    for (const [x, z] of [[-1, -0.2], [1, -0.2], [-1, 0.2], [1, 0.2]]) g.add(limb(new THREE.Vector3(x * 0.1, 0.1, z), new THREE.Vector3(x * 0.25, 0, z - 0.05), 0.03, 0.02, skin, 5));
    g.rotation.y = rand(0, TAU);
  }
  g.position.set(side * (roadW / 2 + rand(1.6, 3.6)), 0.25, 0);
  return bake(g) as THREE.Group;
}

/** Cloth wind-flags on a rope across the trail (recycled overhead). */
export function windFlags(roadW: number): THREE.Group {
  const g = new THREE.Group();
  const span = roadW + 8;
  const pole = clay(0x5c4030, 0.9);
  for (const sx of [-1, 1]) {
    const p = cyl(0.09, 0.11, 7.4, pole, 7);
    p.position.set((sx * span) / 2, 3.7, 0);
    g.add(p);
  }
  const cols = [0xc94f3a, 0x2f7f8a, 0xf6c94c, 0xe8d0a0, 0x8a5a9a];
  const n = 14;
  for (let i = 0; i < n; i++) {
    const x = -span / 2 + (i + 0.5) * (span / n);
    const sag = 0.9 * (1 - ((2 * x) / span) ** 2);
    const f = rbox(0.5, 0.75, 0.03, clay(cols[i % cols.length], 0.9), 0.02);
    f.position.set(x, 6.8 - sag, 0);
    f.rotation.z = rand(-0.15, 0.15);
    g.add(f);
  }
  return bake(g) as THREE.Group;
}

/** A natural sandstone arch over the trail. */
export function rockArch(roadW: number) {
  const g = new THREE.Group();
  const half = roadW / 2 + 4.5;
  for (const sx of [-1, 1]) {
    let y = 0;
    for (let i = 0; i < 4; i++) {
      const h = rand(2, 3);
      const b = rbox(rand(4, 5.5), h, rand(4, 5.5), clay(ROCK[i % ROCK.length], 0.95), 0.6);
      b.position.set(sx * half + rand(-0.4, 0.4), y + h / 2, rand(-0.3, 0.3));
      g.add(b);
      y += h * 0.95;
    }
  }
  const arch = new THREE.Mesh(new THREE.TorusGeometry(half, 1.6, 10, 30, Math.PI), clay(0xd98a52, 0.95));
  arch.scale.set(1, 0.45, 1.4);
  arch.position.y = 9;
  g.add(arch);
  const cap = lump(2.4, clay(0xc66b3d, 0.95), 2, 0.5);
  cap.position.set(0, 9 + half * 0.45, 0);
  g.add(cap);
  return { obj: bake(g), len: 6, side: 3 };
}

/** Giant ribs arching over the trail: the bones of an ancient sand creature. */
export function ribArch(roadW: number) {
  const g = new THREE.Group();
  const bone = clay(BONE, 0.8);
  const R = roadW / 2 + 3.5;
  for (let i = 0; i < 5; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(R, 0.45, 10, 28, Math.PI), bone);
    rib.scale.y = 1.15;
    rib.position.set(0, 0, -4 + i * 2);
    rib.rotation.z = rand(-0.05, 0.05);
    g.add(rib);
  }
  for (let i = 0; i < 7; i++) {
    const v = lump(0.8, bone, 1);
    v.position.set(0, R * 1.15 + 0.3, -5 + i * 1.6);
    g.add(v);
  }
  for (const sx of [-1, 1]) {
    const drift = lump(3, clay(pick(SAND), 0.95), 2, 0.35);
    drift.position.set(sx * R, 0, 0);
    g.add(drift);
  }
  return { obj: bake(g), len: 6, side: 3 };
}

/** One 8 m bay of a sandstone cave, sunlight falling through cracks in the roof. */
export function caveBay(end: 'in' | 'out' | null, roadW: number): THREE.Group {
  const g = new THREE.Group();
  const halfW = roadW / 2 + 1.3;
  for (const sx of [-1, 1]) {
    let y = 0;
    for (let i = 0; i < 3; i++) {
      const h = 2.2;
      const w = rbox(2.4, h, 8.05, clay(ROCK[(i + (sx > 0 ? 1 : 0)) % ROCK.length], 0.95), 0.5);
      w.position.set(sx * (halfW + 1.1 + rand(-0.15, 0.15)), y + h / 2, 0);
      g.add(w);
      y += h;
    }
    const bank = lump(9, clay(pick(SAND), 0.95), 2, 0.6);
    bank.scale.z = 4.2;
    bank.position.set(sx * (halfW + 9), 1, 0);
    g.add(bank);
  }
  const roof = rbox(halfW * 2 + 5, 1.6, 8.05, clay(0xc66b3d, 0.95), 0.6);
  roof.position.y = 7.2;
  g.add(roof);
  const dune = lump(halfW + 4, clay(pick(SAND), 0.95), 2, 0.35);
  dune.scale.z = 4.2;
  dune.position.y = 8;
  g.add(dune);
  // A shaft of light through a crack in the roof.
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.6, 1.6, 6.6, 40, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  );
  beam.position.set(rand(-1.5, 1.5), 3.6, rand(-2, 2));
  beam.rotation.z = 0.25;
  // Dusty light, not a glass cone: thin at its edges, and gone before you run through it.
  patch(beam.material, 'beam', (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 bn = normalize(cross(dFdx(vFogP), dFdy(vFogP)));
        diffuseColor.a *= pow(abs(dot(bn, normalize(vFogP))), 2.0) * smoothstep(9.0, 26.0, vFogDepth); }`);
  });
  beam.userData.keep = true;
  beam.userData.noShadow = true;
  g.add(beam);
  const lamp = lump(0.2, clay(0xffd58a, 0.4, { emissive: 0xffa040, intensity: 1.6 }), 1, 1.2);
  lamp.position.set(-(halfW - 0.1), 2.6, 0);
  g.add(lamp);
  if (end) {
    const z = end === 'in' ? 4.0 : -4.0;
    const lintel = rbox(halfW * 2 + 6, 2, 1.6, clay(0xb85a33, 0.95), 0.6);
    lintel.position.set(0, 7.6, z);
    g.add(lintel);
    if (end === 'in') {
      const s = plank('🏜️ SANDSTONE CAVE', '#8a3f22', '#ffe08a', 7, 1.2);
      s.position.set(0, 7.6, z + 0.85);
      g.add(s);
    }
  }
  return bake(g) as THREE.Group;
}

/** The canyon jump: layered walls dropping away, and a sandworm's maw waiting at the bottom. */
export function desertChasm(roadW: number): { obj: THREE.Group; animate: (t: number) => void } {
  const g = new THREE.Group();
  for (const [z, face] of [[0, -1], [-11, 1]] as const) {
    for (let i = 0; i < 7; i++) {
      const h = 3.2;
      const w = rbox(34, h, 2, clay(ROCK[i % ROCK.length], 0.95), 0.5);
      w.position.set(rand(-0.3, 0.3), -h / 2 - i * h, z - face * 1 + face * rand(0, 0.5) * (i % 2));
      g.add(w);
    }
  }
  for (let i = 0; i < 10; i++) {
    const r = lump(rand(1.5, 3), clay(pick(ROCK), 0.95), 1, 0.7);
    r.position.set(rand(-16, 16), -22, rand(-10, -1));
    g.add(r);
  }
  const floor = lump(16, clay(0xd9a060, 0.95), 2, 0.15);
  floor.position.set(0, -23, -5.5);
  g.add(floor);
  bake(g);
  // The maw: a ring of teeth around a dark throat, slowly turning.
  const maw = new THREE.Group();
  maw.position.set(0, -19, -5.5);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(4.6, 1.3, 12, 36), clay(0xc98a5a, 0.8));
  lip.rotation.x = Math.PI / 2;
  maw.add(lip);
  const throat = new THREE.Mesh(new THREE.CircleGeometry(4.2, 32), new THREE.MeshBasicMaterial({ color: 0x2a0f0a }));
  throat.rotation.x = -Math.PI / 2;
  throat.position.y = -0.4;
  throat.userData.noShadow = true;
  maw.add(throat);
  const toothMat = clay(0xfff1d6, 0.5);
  for (let ring = 0; ring < 2; ring++)
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU + ring * 0.17;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.3 - ring * 0.3, 6), toothMat);
      const rr = 4 - ring * 1.1;
      tooth.position.set(Math.cos(a) * rr, 0.3, Math.sin(a) * rr);
      tooth.rotation.set(0, 0, 0);
      tooth.lookAt(0, -1, 0);
      tooth.rotateX(Math.PI / 2);
      maw.add(tooth);
    }
  // A hot glow deep in the throat (emissive, not a light: adding a light would recompile every shader).
  const ember = new THREE.Mesh(new THREE.CircleGeometry(2.2, 24), new THREE.MeshBasicMaterial({ color: 0xff7a3a, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
  ember.rotation.x = -Math.PI / 2;
  ember.position.y = -0.3;
  ember.userData.noShadow = true;
  maw.add(ember);
  g.add(maw);
  const animate = (t: number) => {
    maw.rotation.y = t * 0.35;
    maw.position.y = -19 + Math.sin(t * 1.3) * 0.4;
    (ember.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(t * 3) * 0.25;
  };
  return { obj: g, animate };
}

// ---- Things in the lanes (themed traffic) -------------------------------------------------------

/**
 * Themed stand-ins for the city traffic. Jumpable kinds (taxi, car, rider in the rules) become low
 * things you can hop; tall ones (auto, bus) become things you must swerve around.
 */
export function laneThing(world: 'forest' | 'desert', vehicleName: string): { obj: THREE.Group; anim?: (t: number, o: THREE.Object3D) => void } {
  const g = new THREE.Group();
  const kind =
    world === 'forest'
      ? ({ taxi: 'boar', car: 'log', rider: 'boar', auto: 'stag', bus: 'wagon' } as Record<string, string>)[vehicleName] ?? 'log'
      : ({ taxi: 'tumbleweed', car: 'tortoise', rider: 'tumbleweed', auto: 'beetle', bus: 'caravan' } as Record<string, string>)[vehicleName] ?? 'tumbleweed';
  if (kind === 'log') {
    const roll = new THREE.Group();
    roll.name = 'roll';
    const log = new THREE.Mesh(trunkGeo(0.45, 2.3), clay(0x7a5638, 0.95));
    log.rotation.z = Math.PI / 2;
    roll.add(log);
    for (const sx of [-1, 1]) {
      const end = cyl(0.36, 0.36, 0.02, clay(0xd8b58a, 0.8), 14);
      end.rotation.z = Math.PI / 2;
      end.position.x = sx * 1.16;
      roll.add(end);
    }
    roll.position.y = 0.45;
    g.add(roll);
    return { obj: g, anim: (t) => (roll.rotation.x = -t * 5) };
  }
  if (kind === 'boar') {
    const fur = clay(0x5a3f2e, 0.9);
    const body = lump(0.5, fur, 2);
    body.scale.set(0.42, 0.45, 0.75);
    body.position.y = 0.7;
    g.add(body);
    const head = lump(0.3, fur, 2);
    head.scale.set(0.26, 0.28, 0.36);
    head.position.set(0, 0.68, -0.75);
    g.add(head);
    const snout = cyl(0.11, 0.13, 0.15, clay(0xc98a7a, 0.8), 10);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0.6, -1.1);
    g.add(snout);
    for (const sx of [-1, 1]) {
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.22, 6), clay(0xfff4dc, 0.5));
      tusk.position.set(sx * 0.12, 0.58, -1.05);
      tusk.rotation.x = -0.6;
      g.add(tusk);
    }
    const mane = lump(0.3, clay(0x3a2a20, 0.9), 1);
    mane.scale.set(0.12, 0.2, 0.6);
    mane.position.set(0, 1.08, -0.1);
    g.add(mane);
    const legs: THREE.Mesh[] = [];
    for (const [x, z] of [[-0.2, -0.4], [0.2, -0.4], [-0.2, 0.4], [0.2, 0.4]]) {
      const l = limb(new THREE.Vector3(x, 0.5, z), new THREE.Vector3(x, 0, z), 0.07, 0.05, fur, 6);
      legs.push(l);
      g.add(l);
    }
    return { obj: g, anim: (t) => { g.position.y = Math.abs(Math.sin(t * 9)) * 0.08; legs.forEach((l, i) => (l.rotation.x = Math.sin(t * 12 + i * 1.6) * 0.35)); } };
  }
  if (kind === 'stag') {
    const fur = clay(0x9a6a40, 0.85), pale = clay(0xf1e2c8, 0.85);
    const body = lump(0.7, fur, 2);
    body.scale.set(0.5, 0.55, 0.95);
    body.position.y = 1.35;
    g.add(body);
    g.add(limb(new THREE.Vector3(0, 1.6, -0.7), new THREE.Vector3(0, 2.3, -1.0), 0.18, 0.14, fur));
    const head = lump(0.25, fur, 2);
    head.scale.set(0.2, 0.22, 0.34);
    head.position.set(0, 2.4, -1.2);
    g.add(head);
    for (const sx of [-1, 1]) {
      const base = new THREE.Vector3(sx * 0.1, 2.6, -1.1);
      const top = base.clone().add(new THREE.Vector3(sx * 0.45, 0.9, 0.15));
      g.add(limb(base, top, 0.05, 0.03, pale, 5));
      for (const f of [0.4, 0.7]) {
        const p = base.clone().lerp(top, f);
        g.add(limb(p, p.clone().add(new THREE.Vector3(sx * 0.05, 0.35, -0.2)), 0.03, 0.02, pale, 5));
      }
    }
    const legs: THREE.Mesh[] = [];
    for (const [x, z] of [[-0.22, -0.6], [0.22, -0.6], [-0.22, 0.6], [0.22, 0.6]]) {
      const l = limb(new THREE.Vector3(x, 1.1, z), new THREE.Vector3(x, 0, z), 0.08, 0.05, fur, 6);
      legs.push(l);
      g.add(l);
    }
    const tail = lump(0.12, pale, 1);
    tail.position.set(0, 1.55, 0.95);
    g.add(tail);
    return { obj: g, anim: (t) => { g.position.y = Math.abs(Math.sin(t * 7)) * 0.12; legs.forEach((l, i) => (l.rotation.x = Math.sin(t * 7 + i * 1.6) * 0.3)); } };
  }
  if (kind === 'wagon') {
    const wood = clay(0x8a5a32, 0.9);
    const bed = rbox(1.8, 0.5, 4.2, wood, 0.1);
    bed.position.y = 1.0;
    g.add(bed);
    // Canvas hood: half a cylinder lying along the wagon, arching over the bed.
    const hoodGeo = new THREE.CylinderGeometry(1.0, 1.0, 3.6, 18, 1, true, -Math.PI / 2, Math.PI);
    hoodGeo.rotateX(-Math.PI / 2);
    const hood = new THREE.Mesh(hoodGeo, new THREE.MeshStandardMaterial({ color: 0xf1e2c8, roughness: 0.9, side: THREE.DoubleSide }));
    hood.position.set(0, 1.25, 0);
    hood.userData.keep = true;
    g.add(hood);
    const wheels: THREE.Mesh[] = [];
    for (const [x, z] of [[-0.95, -1.4], [0.95, -1.4], [-0.95, 1.4], [0.95, 1.4]]) {
      const w = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.08, 6, 16), clay(0x5c4030, 0.9));
      w.rotation.y = Math.PI / 2;
      w.position.set(x, 0.55, z);
      wheels.push(w);
      g.add(w);
    }
    // An ox pulling it.
    const ox = lump(0.6, clay(0xe8dcc8, 0.85), 2);
    ox.scale.set(0.5, 0.55, 0.9);
    ox.position.set(0, 1.1, -3.1);
    g.add(ox);
    const oxHead = lump(0.3, clay(0xe8dcc8, 0.85), 2);
    oxHead.position.set(0, 1.25, -4.05);
    g.add(oxHead);
    for (const sx of [-1, 1]) g.add(limb(new THREE.Vector3(sx * 0.15, 1.45, -4.05), new THREE.Vector3(sx * 0.45, 1.7, -4.0), 0.05, 0.02, clay(0xfff4dc, 0.6), 5));
    for (const [x, z] of [[-0.25, -2.6], [0.25, -2.6], [-0.25, -3.6], [0.25, -3.6]]) g.add(limb(new THREE.Vector3(x, 0.8, z), new THREE.Vector3(x, 0, z), 0.08, 0.06, clay(0xe8dcc8, 0.85), 6));
    return { obj: g, anim: (t) => wheels.forEach((w) => (w.rotation.x = -t * 3)) };
  }
  if (kind === 'tumbleweed') {
    const roll = new THREE.Group();
    roll.name = 'roll';
    const core = lump(0.5, clay(0x8a6a40, 0.95), 1);
    roll.add(core);
    const twigs = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7, 1), new THREE.MeshBasicMaterial({ color: 0x6b4a2a, wireframe: true }));
    twigs.userData.keep = true;
    roll.add(twigs);
    const twigs2 = twigs.clone();
    twigs2.rotation.set(0.5, 0.7, 0.2);
    twigs2.scale.setScalar(0.85);
    roll.add(twigs2);
    g.add(roll);
    return { obj: g, anim: (t) => { roll.rotation.x = -t * 6; roll.position.y = 0.7 + Math.abs(Math.sin(t * 4)) * 0.45; } };
  }
  if (kind === 'tortoise') {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.75, 18, 10, 0, TAU, 0, Math.PI / 2), clay(0x8a7a4a, 0.7));
    shell.scale.set(1, 0.75, 1.2);
    shell.position.y = 0.2;
    g.add(shell);
    for (let i = 0; i < 6; i++) {
      const plate = lump(0.22, clay(0x6f5f3a, 0.7), 1, 0.35);
      const a = (i / 6) * TAU;
      plate.position.set(Math.cos(a) * 0.4, 0.62, Math.sin(a) * 0.5);
      g.add(plate);
    }
    const skin = clay(0xb8a070, 0.8);
    const head = lump(0.2, skin, 2);
    head.position.set(0, 0.35, -1.0);
    g.add(head);
    for (const [x, z] of [[-0.5, -0.6], [0.5, -0.6], [-0.5, 0.6], [0.5, 0.6]]) {
      const l = lump(0.16, skin, 1);
      l.position.set(x, 0.12, z);
      g.add(l);
    }
    return { obj: g, anim: (t) => (g.rotation.z = Math.sin(t * 5) * 0.04) };
  }
  if (kind === 'beetle') {
    const shellMat = clay(0x1f4f5a, 0.28);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1.2, 24, 14, 0, TAU, 0, Math.PI / 2), shellMat);
    shell.scale.set(0.95, 1.5, 1.35);
    shell.position.y = 0.5;
    g.add(shell);
    const seam = rbox(0.05, 0.05, 3.1, clay(0x0f2f36, 0.4));
    seam.position.y = 2.28;
    g.add(seam);
    const head = lump(0.5, clay(0x15323a, 0.4), 2);
    head.position.set(0, 0.8, -1.7);
    g.add(head);
    g.add(limb(new THREE.Vector3(0, 1.1, -1.9), new THREE.Vector3(0, 2.0, -2.5), 0.15, 0.05, clay(0x15323a, 0.4), 8));
    const legs: THREE.Mesh[] = [];
    for (const sx of [-1, 1])
      for (let k = 0; k < 3; k++) {
        const l = limb(new THREE.Vector3(sx * 0.9, 0.7, -0.8 + k * 0.8), new THREE.Vector3(sx * 1.5, 0, -0.9 + k * 0.9), 0.08, 0.05, clay(0x15323a, 0.4), 6);
        legs.push(l);
        g.add(l);
      }
    return { obj: g, anim: (t) => legs.forEach((l, i) => (l.rotation.x = Math.sin(t * 10 + i) * 0.18)) };
  }
  // Caravan: a canopied sled-wagon on big wheels.
  const wood = clay(0xa8743f, 0.9);
  const bed = rbox(2.0, 0.6, 5.2, wood, 0.1);
  bed.position.y = 1.1;
  g.add(bed);
  const cloth = clay(pick([0xc94f3a, 0x2f7f8a, 0xe8d0a0]), 0.9);
  const roof = rbox(2.3, 0.12, 5.4, cloth, 0.05);
  roof.position.y = 3.0;
  g.add(roof);
  for (const [x, z] of [[-0.95, -2.4], [0.95, -2.4], [-0.95, 2.4], [0.95, 2.4]]) {
    const p = cyl(0.06, 0.06, 1.7, clay(0x5c4030, 0.9), 6);
    p.position.set(x, 2.15, z);
    g.add(p);
  }
  for (let i = 0; i < 4; i++) {
    const c = rbox(0.8, 0.8, 0.8, pick([clay(0x8a5a32, 0.9), clay(0xc28a4f, 0.9)]), 0.06);
    c.position.set(rand(-0.4, 0.4), 1.8, -1.8 + i * 1.2);
    g.add(c);
  }
  const wheels: THREE.Mesh[] = [];
  for (const [x, z] of [[-1.1, -1.7], [1.1, -1.7], [-1.1, 1.7], [1.1, 1.7]]) {
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.1, 6, 16), clay(0x5c4030, 0.9));
    w.rotation.y = Math.PI / 2;
    w.position.set(x, 0.65, z);
    wheels.push(w);
    g.add(w);
  }
  return { obj: g, anim: (t) => wheels.forEach((w) => (w.rotation.x = -t * 3)) };
}

/** World-themed district gate over the trail: carved trunks (forest) or sandstone pillars (desert). */
export function worldGate(world: 'forest' | 'desert', roadW: number, d: { name: string; emoji: string; color: string }, level: number, post?: () => THREE.Object3D | null): THREE.Group {
  const g = new THREE.Group();
  for (const sx of [-1, 1]) {
    const x = (sx * (roadW + 1.4)) / 2;
    const real = post?.();
    if (real) {
      real.position.x = x;
      g.add(real);
    } else if (world === 'forest') {
      const t = new THREE.Mesh(trunkGeo(0.55, 9), clay(0x5c4030, 0.95));
      t.position.set(x, 4.5, 0);
      g.add(t);
      const l = leaves(1.6, clay(pick(LEAF), 0.9), 2, 0.8);
      l.position.set(x, 9.4, 0);
      g.add(l);
      const lamp = lump(0.22, clay(0xffd58a, 0.4, { emissive: 0xffb24a, intensity: 1.6 }), 2, 1.2);
      lamp.position.set(x - sx * 0.6, 6.3, 0.3);
      g.add(lamp);
    } else {
      const p = rbox(1.2, 8.4, 1.2, clay(0xd98a52, 0.95), 0.3);
      p.position.set(x, 4.2, 0);
      g.add(p);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.4, 4), clay(0xc66b3d, 0.95));
      cap.position.set(x, 9.1, 0);
      cap.rotation.y = Math.PI / 4;
      g.add(cap);
    }
  }
  if (!post) bake(g);
  const s = plank(`${d.emoji} ${d.name}`, world === 'forest' ? '#5c4030' : '#8a3f22', d.color, roadW + 1.6, 1.9, `LEVEL ${level} · YOUR FINANCIAL JOURNEY`);
  s.position.y = 7.4;
  g.add(s);
  return g;
}

// ---- Money landmarks ------------------------------------------------------------------------------

/** The linked places that carry the slow-mo money lessons (bank → index fund, casino → crypto,
 *  sale → easy loans), rebuilt in each wild world's own materials. Signs face the runner. */
export type WildKind = 'bank' | 'etf' | 'casino' | 'crypto' | 'mall' | 'loans';
export const WILD_KINDS: WildKind[] = ['bank', 'etf', 'casino', 'crypto', 'mall', 'loans'];

const WILD_SIGNS: Record<'forest' | 'desert', Record<WildKind, [string, string]>> = {
  forest: {
    bank: ['🏦 ACORN BANK', 'SAFE SAVINGS'],
    etf: ['📈 INDEX GROVE', 'A BIT OF EVERY TREE'],
    casino: ['🎰 LUCKY TOADSTOOL', 'WIN BIG!* (*YOU WON’T)'],
    crypto: ['🪙 MOON COIN', 'TO THE MOON?!'],
    mall: ['🛍️ 70% OFF', 'BUY NOW, PAY LATER'],
    loans: ['💳 EASY LOANS', '0% NOW · 36% LATER'],
  },
  desert: {
    bank: ['🏦 OASIS BANK', 'SAFE SAVINGS'],
    etf: ['📈 INDEX OASIS', 'A BIT OF EVERY PALM'],
    casino: ['🎰 MIRAGE CASINO', 'WIN BIG!* (*YOU WON’T)'],
    crypto: ['🪙 DUNE COIN', 'TO THE MOON?!'],
    mall: ['🛍️ 70% OFF', 'BUY NOW, PAY LATER'],
    loans: ['💳 EASY LOANS', '0% NOW · 36% LATER'],
  },
};

export function wildLandmark(world: 'forest' | 'desert', kind: WildKind, side: number): { group: THREE.Group; length: number; animate?: (t: number) => void } {
  const g = new THREE.Group();
  const F = world === 'forest';
  const put = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number) => {
    o.position.set(x, y, z);
    g.add(o);
    return o;
  };
  const wall = clay(F ? 0x7a5638 : 0xe0a06a, 0.9);
  const roof = clay(F ? 0x3d7f3f : 0xc66b3d, 0.9);
  const trim = clay(F ? 0x4f3a2c : 0x8a3f22, 0.9);
  const glowWin = clay(0xffd58a, 0.4, { emissive: 0xffb24a, intensity: 1.4 });
  let animate: ((t: number) => void) | undefined;
  let length = 12;
  const hut = (w: number, h: number, d: number) => {
    put(rbox(w, h, d, wall, 0.3), 0, h / 2, 0);
    if (F) {
      const r = put(new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, h * 0.7, 4), roof), 0, h + h * 0.35, 0);
      r.rotation.y = Math.PI / 4;
    } else {
      put(new THREE.Mesh(new THREE.SphereGeometry(Math.min(w, d) * 0.42, 18, 10, 0, TAU, 0, Math.PI / 2), roof), 0, h, 0);
    }
    put(rbox(1.3, 2.2, 0.2, trim, 0.1), 0, 1.1, d / 2 + 0.05);
    for (const sx of [-1, 1]) put(rbox(0.8, 0.8, 0.12, glowWin, 0.08), sx * w * 0.3, h * 0.62, d / 2 + 0.06);
  };
  const tree = (x: number, z: number, h: number) => {
    if (F) {
      put(cyl(0.18, 0.26, h, clay(0x5c4030, 0.95), 8), x, h / 2, z);
      put(leaves(h * 0.38, clay(pick(LEAF), 0.9), 2, 0.9) as THREE.Mesh, x, h + h * 0.15, z);
    } else {
      g.add(limb(new THREE.Vector3(x, 0, z), new THREE.Vector3(x + 0.3, h, z), 0.22, 0.14, clay(0x8a5a36, 0.95)));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        const f = put(new THREE.Mesh(new THREE.ConeGeometry(0.28, h * 0.5, 5), clay(0x4f9346, 0.85)), x + 0.3 + Math.cos(a) * h * 0.18, h - 0.1, z + Math.sin(a) * h * 0.18);
        f.rotation.set(Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2);
      }
    }
  };
  switch (kind) {
    case 'bank':
      if (F) {
        put(new THREE.Mesh(trunkGeo(2.6, 5.4), clay(0x6b4a32, 0.95)), 0, 2.7, 0);
        put(leaves(3.2, roof, 2, 0.75) as THREE.Mesh, 0, 6.4, 0);
        put(rbox(1.3, 2.2, 0.3, trim, 0.1), 0, 1.1, 2.45);
        put(new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), glowWin), 0, 3.6, 2.42);
      } else hut(6, 4.4, 5);
      length = 10;
      break;
    case 'etf':
      if (!F) {
        const pool = put(cyl(3.2, 3.4, 0.25, clay(0x3fa7b8, 0.2), 24), 0, 0.1, 0);
        pool.scale.z = 0.8;
      }
      [2.6, 3.4, 4.2, 5.0, 5.8].forEach((h, i) => tree(-3 + i * 1.5, (i % 2) * 1.2 - 0.6, F ? h : h + 0.8));
      for (let i = 0; i < 5; i++) put(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 14), clay(0xf6c94c, 0.35, { emissive: 0xb8860b, intensity: 0.6 })), -3 + i * 1.5, 0.5 + i * 0.1, 1.6).rotation.x = Math.PI / 2;
      length = 10;
      break;
    case 'casino': {
      const cap = clay(F ? 0x9b3dd6 : 0x8b5cf6, 0.5, { emissive: 0x6d28d9, intensity: 0.7 });
      if (F) {
        put(cyl(0.9, 1.3, 4.5, clay(0xf3e6cf, 0.8), 14), 0, 2.25, 0);
        put(lump(3.4, cap, 2, 0.5), 0, 5, 0);
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * TAU;
          put(lump(0.35, clay(0xfff1d6, 0.6), 1, 0.6), Math.cos(a) * 2.4, 5.6, Math.sin(a) * 2.4);
        }
      } else {
        put(new THREE.Mesh(new THREE.ConeGeometry(3.6, 5.2, 8), cap), 0, 2.6, 0);
        put(new THREE.Mesh(new THREE.ConeGeometry(3.7, 1.0, 8, 1, true), clay(0xff6ad5, 0.6)), 0, 0.5, 0).material.side = THREE.DoubleSide;
        put(rbox(1.4, 2, 0.2, clay(0x2a0f0a, 0.9)), 0, 1, 3.0);
      }
      length = 12;
      break;
    }
    case 'crypto': {
      put(F ? new THREE.Mesh(trunkGeo(0.9, 1.6), clay(0x6b4a32, 0.95)) : rbox(1.1, 3.4, 1.1, clay(0xd98a52, 0.95), 0.2), 0, F ? 0.8 : 1.7, 0);
      const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.18, 24), clay(0xffcf3a, 0.3, { emissive: 0xffa31a, intensity: 1.2 }));
      coin.rotation.x = Math.PI / 2;
      const spin = new THREE.Group();
      spin.add(coin);
      spin.userData.keep = true;
      coin.userData.keep = true;
      put(spin, 0, F ? 3.0 : 4.6, 0);
      const base = spin.position.y;
      animate = (t) => {
        spin.rotation.y = t * 3;
        spin.position.y = base + Math.sin(t * 2) * 0.25;
      };
      length = 5;
      break;
    }
    case 'mall':
    case 'loans': {
      const w = kind === 'mall' ? 6 : 4.2;
      hut(w, 3.6, 4);
      const awn = put(rbox(w + 0.6, 0.18, 1.6, clay(kind === 'mall' ? 0xe23c3c : 0x8b5cf6, 0.7), 0.06), 0, 3.0, 2.6);
      awn.rotation.x = 0.25;
      length = kind === 'mall' ? 11 : 7;
      break;
    }
  }
  bake(g);
  // The sign: on two posts at the trail edge, turned a little toward the runner so it reads early.
  const [title, sub] = WILD_SIGNS[world][kind];
  const bad = kind === 'casino' || kind === 'crypto' || kind === 'mall' || kind === 'loans';
  const sw = kind === 'crypto' ? 3.6 : 5.2;
  const sg = plank(title, bad ? '#3b1460' : F ? '#2f5a2e' : '#7a3a1c', bad ? '#ffd1f5' : '#fff3c4', sw, 1.5, sub);
  const holder = new THREE.Group();
  holder.add(sg);
  for (const sx of [-1, 1]) {
    const post = cyl(0.1, 0.12, 3.6, trim, 6);
    post.position.set(sx * (sw / 2 - 0.3), -1.6, -0.08);
    holder.add(post);
  }
  holder.position.set(-side * (kind === 'crypto' ? 0.4 : 2.2), kind === 'crypto' ? 3.0 : 3.6, kind === 'crypto' ? 1.4 : 3.6);
  holder.rotation.y = -side * 0.45;
  holder.userData.keep = true;
  g.add(holder);
  if (kind === 'casino') {
    const prev = animate;
    animate = (t) => {
      prev?.(t);
      sg.visible = Math.floor(t * 4) % 5 !== 0;
    };
  }
  return { group: g, length, animate };
}

// ---- The sandworm -----------------------------------------------------------------------------

/**
 * A giant sandworm that breaches the dunes beside the trail every so often: a mound of sand rushes
 * along, it bursts out in a plume, arcs high with its jaws open and dives back in. Purely scenery.
 */
export class Sandworm {
  group = new THREE.Group();
  /** One continuous ringed body (a tube rebuilt along the arc each frame), not a string of beads. */
  private body: THREE.Mesh;
  private bodyPos: THREE.BufferAttribute;
  private spine: THREE.Vector3[] = [];
  private head = new THREE.Group();
  private jaws: THREE.Object3D[] = [];
  private mound: THREE.Mesh;
  private puffs: { s: THREE.Sprite; v: number; life: number; max: number }[] = [];
  private puffMat: THREE.SpriteMaterial;
  private wait = 6;
  private u = -1;
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private h = 24;
  private dur = 7;
  private burst = [false, false];
  private pourT = 0;
  private spin = 0;
  /** Called when it breaks the surface (for a rumble and a camera nudge). */
  onBreach?: (distance: number) => void;
  static N = 30;
  static GAP = 0.027;
  /** Rings per body segment and sides per ring of the tube. */
  static RS = 4;
  static SIDES = 18;
  /** Portrait phones see a narrow slice of the side: breach nearer the trail and further ahead. */
  narrow = false;

  /** Body radius along the length (0 = head, 1 = tail): a thick neck, then a long taper. */
  private static radius(t: number) {
    return 4.4 * (1 - 0.55 * t * t) * (0.86 + 0.14 * Math.min(1, t * 8));
  }

  constructor(dot: THREE.Texture) {
    const R = Sandworm.N * Sandworm.RS + 1, S = Sandworm.SIDES;
    for (let i = 0; i < R; i++) this.spine.push(new THREE.Vector3());
    // Tube: R rings of S+1 vertices (a seam column so the UV-free colours wrap cleanly).
    const pos = new Float32Array(R * (S + 1) * 3);
    const col = new Float32Array(R * (S + 1) * 3);
    const idx: number[] = [];
    const back = new THREE.Color(0x5e3220), belly = new THREE.Color(0xc99060), groove = new THREE.Color(0x3a1d12), c = new THREE.Color();
    for (let i = 0; i < R; i++) {
      // Annular ridges: each segment swells and pinches like a real worm's rings.
      const ridge = Math.cos(((i % Sandworm.RS) / Sandworm.RS) * TAU);
      for (let j = 0; j <= S; j++) {
        const ang = (j / S) * TAU; // 0 = top of the back
        const up = Math.cos(ang) * 0.5 + 0.5;
        c.copy(belly).lerp(back, Math.pow(up, 0.8));
        // Mottled hide: a cheap hash so it isn't flat paint.
        const n = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453;
        c.multiplyScalar(0.9 + 0.18 * (n - Math.floor(n)));
        if (ridge < -0.6) c.lerp(groove, 0.55);
        c.toArray(col, (i * (S + 1) + j) * 3);
        if (i < R - 1 && j < S) {
          const p = i * (S + 1) + j, q = p + S + 1;
          idx.push(p, q, p + 1, p + 1, q, q + 1);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    this.bodyPos = new THREE.BufferAttribute(pos, 3);
    this.bodyPos.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.bodyPos);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(idx);
    const hide = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 });
    this.body = new THREE.Mesh(geo, hide);
    this.body.frustumCulled = false;
    this.group.add(this.body);
    // Head: a ringed collar opening into three fleshy petal jaws, a red throat and two rings of
    // inward-hooked teeth, like the deep-sea mouths it's modelled on.
    const plate = clay(0x6a3824, 0.6);
    const flesh = clay(0xb4483c, 0.45);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(3.0, 0.75, 12, 32), plate);
    this.head.add(collar);
    const throat = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 0.6, 3.5, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0x3a0c0a, roughness: 0.4, side: THREE.BackSide }));
    throat.rotation.x = Math.PI / 2;
    throat.position.z = -1.6;
    this.head.add(throat);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.35, 8, 32), flesh);
    lip.position.z = 0.15;
    this.head.add(lip);
    const tooth = clay(0xf3e6c8, 0.4);
    const toothGeo = new THREE.ConeGeometry(0.18, 1.0, 6);
    for (const [n, rad, z, tilt] of [[26, 2.35, 0, -0.9], [18, 1.5, -1.0, -1.1]] as const) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + (z ? 0.1 : 0);
        const t = new THREE.Mesh(toothGeo, tooth);
        t.position.set(Math.cos(a) * rad, Math.sin(a) * rad, z);
        t.rotation.z = a + Math.PI / 2;
        t.rotateX(tilt); // hooked inward, down the throat
        t.scale.setScalar(0.8 + ((i * 7) % 5) * 0.08);
        this.head.add(t);
      }
    }
    for (let k = 0; k < 3; k++) {
      const pivot = new THREE.Group();
      pivot.rotation.z = (k / 3) * TAU + Math.PI / 2;
      const jaw = new THREE.Mesh(new THREE.SphereGeometry(3.2, 18, 10, -Math.PI / 3, (TAU / 3) * 0.96, 0, Math.PI / 2), plate);
      const inner = new THREE.Mesh(jaw.geometry, flesh);
      inner.scale.setScalar(0.94);
      jaw.material = plate;
      (jaw as THREE.Mesh).material = plate;
      jaw.add(inner);
      jaw.rotation.x = -Math.PI / 2;
      const hinge = new THREE.Group();
      hinge.position.y = 2.7;
      jaw.position.y = -2.7;
      hinge.add(jaw);
      pivot.add(hinge);
      this.jaws.push(hinge);
      this.head.add(pivot);
    }
    flesh.side = THREE.DoubleSide;
    this.head.scale.setScalar(1.45);
    this.group.add(this.head);
    this.mound = new THREE.Mesh(lumpGeo(2), clay(0xe3ad70, 0.95));
    this.mound.scale.set(6, 2, 9);
    this.mound.visible = false;
    this.group.add(this.mound);
    this.puffMat = new THREE.SpriteMaterial({ map: dot, color: 0xe9c48e, transparent: true, depthWrite: false, opacity: 0.8 });
    this.group.visible = false;
  }

  private side = new THREE.Vector3();
  private tan = new THREE.Vector3();
  private nrm = new THREE.Vector3();
  /** Rebuild the tube along the spine. The arc lies in one vertical plane, so a fixed side
   * vector gives twist-free rings without parallel transport. */
  private buildBody() {
    const S = Sandworm.SIDES, R = this.spine.length, p = this.bodyPos.array as Float32Array;
    this.side.subVectors(this.b, this.a).setY(0).normalize().cross(THREE.Object3D.DEFAULT_UP).normalize();
    for (let i = 0; i < R; i++) {
      const c = this.spine[i];
      const nb = this.spine[Math.max(0, i - 1)], na = this.spine[Math.min(R - 1, i + 1)];
      this.tan.subVectors(nb, na).normalize();
      this.nrm.crossVectors(this.side, this.tan).normalize();
      if (this.nrm.y < 0) this.nrm.negate();
      const t = i / (R - 1);
      const ridge = Math.cos(((i % Sandworm.RS) / Sandworm.RS) * TAU);
      const r = Sandworm.radius(t) * (1 + 0.07 * ridge);
      for (let j = 0; j <= S; j++) {
        const ang = (j / S) * TAU;
        const cy = Math.cos(ang) * r, sx = Math.sin(ang) * r;
        const o = (i * (S + 1) + j) * 3;
        p[o] = c.x + this.nrm.x * cy + this.side.x * sx;
        p[o + 1] = c.y + this.nrm.y * cy + this.side.y * sx;
        p[o + 2] = c.z + this.nrm.z * cy + this.side.z * sx;
      }
    }
    this.bodyPos.needsUpdate = true;
    this.body.geometry.computeVertexNormals();
  }

  private at(u: number, out: THREE.Vector3) {
    out.lerpVectors(this.a, this.b, u);
    out.y += this.h * Math.sin(Math.PI * u);
    return out;
  }

  private puff(p: THREE.Vector3, n: number) {
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(this.puffMat.clone());
      s.position.set(p.x + rand(-4, 4), rand(0, 3), p.z + rand(-4, 4));
      s.scale.setScalar(rand(8, 14));
      s.userData.noShadow = true;
      this.group.add(s);
      this.puffs.push({ s, v: rand(2, 5), life: 0, max: rand(2.2, 3.6) });
    }
  }

  private v = new THREE.Vector3();
  private w = new THREE.Vector3();

  /** `move` keeps the whole show fixed to the landscape as the run scrolls past. */
  update(dt: number, move: number) {
    for (const p of this.puffs) {
      p.life += dt;
      p.s.position.y += p.v * dt;
      p.s.position.z += move;
      p.s.scale.multiplyScalar(1 + dt * 0.35);
      p.s.material.opacity = 0.75 * (1 - p.life / p.max);
    }
    for (const p of this.puffs.filter((q) => q.life >= q.max)) {
      this.group.remove(p.s);
      p.s.material.dispose();
    }
    this.puffs = this.puffs.filter((q) => q.life < q.max);
    this.a.z += move;
    this.b.z += move;
    if (this.u < 0 && this.wait > 0) {
      this.wait -= dt;
      if (this.wait <= 0) this.start();
      this.group.visible = this.puffs.length > 0;
      return;
    }
    this.group.visible = true;
    // A sand mound rushes toward the breach point first.
    if (this.u < 0) {
      this.u += dt / 1.6;
      this.mound.visible = true;
      this.mound.position.lerpVectors(this.v.copy(this.a).add(this.w.set(0, 0, 26)), this.a, Math.min(1, this.u + 1));
      this.mound.position.y = 0.2;
      this.body.visible = false;
      this.head.visible = false;
      return;
    }
    this.mound.visible = false;
    this.u += dt / this.dur;
    const end = 1 + Sandworm.N * Sandworm.GAP + 0.08;
    if (this.u > end) {
      this.u = -1;
      this.wait = this.quick ? 1 : rand(9, 15);
      this.group.visible = this.puffs.length > 0;
      this.body.visible = false;
      this.head.visible = false;
      return;
    }
    // The body trails the head along the arc with a slow side-to-side undulation; anything still
    // under the sand is hidden by the dunes.
    const R = this.spine.length;
    for (let i = 0; i < R; i++) {
      const k = i / Sandworm.RS;
      this.at(this.u - (k + 0.6) * Sandworm.GAP, this.spine[i]);
      this.spine[i].addScaledVector(this.side, Math.sin(k * 0.55 - this.u * 16) * Math.min(1, k / 5) * 0.9);
    }
    this.body.visible = true;
    this.buildBody();
    // Sand pours off the back while it's up: small falling streams from random spots on the arc.
    this.pourT -= dt;
    if (this.pourT <= 0 && this.puffs.length < 40) {
      this.pourT = 0.07;
      const p = this.spine[Math.floor(Math.random() * R * 0.7)];
      if (p.y > 2) {
        const s = new THREE.Sprite(this.puffMat.clone());
        s.position.set(p.x + rand(-1.5, 1.5), p.y + 2, p.z + rand(-1.5, 1.5));
        s.scale.setScalar(rand(2.5, 4.5));
        s.userData.noShadow = true;
        this.group.add(s);
        this.puffs.push({ s, v: -rand(6, 10), life: 0, max: rand(1.0, 1.6) });
      }
    }
    this.at(this.u, this.head.position);
    this.at(this.u + 0.01, this.v);
    this.head.lookAt(this.v);
    this.head.visible = this.head.position.y > -4;
    const open = THREE.MathUtils.smoothstep(this.u, 0.02, 0.2) * (1 - THREE.MathUtils.smoothstep(this.u, 0.55, 0.8));
    for (const j of this.jaws) j.rotation.x = -open * 1.05; // petals flare back as it opens
    this.spin += dt * 0.6 * open;
    this.head.rotateZ(this.spin); // the maw slowly turns, grinding
    if (!this.burst[0] && this.u > 0.01) {
      this.burst[0] = true;
      this.puff(this.a, 12);
      this.onBreach?.(Math.hypot(this.a.x, this.a.z));
    }
    if (!this.burst[1] && this.u > 0.98) {
      this.burst[1] = true;
      this.puff(this.b, 10);
    }
  }

  /** Test aid (?worm=1): breach in a moment, and again soon after. */
  testSoon() {
    this.wait = 0.5;
    this.quick = true;
  }
  private quick = false;

  private start() {
    const side = Math.random() < 0.5 ? -1 : 1;
    // Mesas line the trail, so the open view is straight down it: the worm leaps ACROSS the trail
    // far ahead, rising from one side of the dunes and diving into the other.
    const z = -(this.narrow ? rand(112, 128) : rand(105, 122)); // near enough that the haze doesn't swallow the hide
    const half = this.narrow ? rand(15, 18) : rand(24, 30);
    this.a.set(-side * half, -9, z);
    this.b.set(side * half, -9, z - rand(10, 20));
    this.h = this.narrow ? rand(25, 28) : rand(21, 24);
    this.dur = rand(3.1, 3.5); // gone under again before you reach the spot
    this.u = -1;
    this.burst = [false, false];
    this.u = -0.999;
  }
}
