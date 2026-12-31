/**
 * The financial journey's set pieces, in three districts. Each landmark is built from simple
 * soft shapes plus a painted sign, and says something about money: places that drain it
 * (casino, lottery, sale mall, loan sharks, crypto hype) and places that grow it (bank, stock
 * exchange, index-fund mart, gold, SIP tower).
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { model } from './models';

export type LandmarkKind = 'casino' | 'lottery' | 'mall' | 'bank' | 'atm' | 'loans' | 'exchange' | 'etf' | 'gold' | 'sipTower' | 'crypto' | 'busStop' | 'cafe';

export const DISTRICTS = [
  { name: 'POCKET MONEY BAZAAR', emoji: '🪙', color: '#f6c94c', landmarks: ['bank', 'etf', 'cafe', 'casino', 'crypto', 'busStop'] as LandmarkKind[] },
  { name: 'FIRST JOB CITY', emoji: '💼', color: '#5fb8c2', landmarks: ['mall', 'loans', 'atm', 'busStop', 'cafe', 'lottery'] as LandmarkKind[] },
  { name: 'INVESTING DISTRICT', emoji: '📈', color: '#22b573', landmarks: ['exchange', 'gold', 'bank', 'etf', 'sipTower', 'casino', 'crypto'] as LandmarkKind[] },
];
/**
 * Money connections: places that lead to each other stand side by side, joined by a trail
 * (gold coins for a good path, purple Melt mist for a trap), so the city itself shows cause and effect.
 */
export const PAIRS: Partial<Record<LandmarkKind, { to: LandmarkKind; good: boolean }>> = {
  bank: { to: 'etf', good: true },
  casino: { to: 'crypto', good: false },
  mall: { to: 'loans', good: false },
};
/** Metres of road per district (a 60 s run covers roughly 1,350 m). */
export const DISTRICT_LEN = 440;

const rand = (a: number, b: number) => a + Math.random() * (b - a);

export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A painted sign: rounded plate, chunky text, optional glow (neon) colour. */
export function sign(text: string, bg: string, fg: string, w: number, h: number, opts: { glow?: string; font?: string; sub?: string } = {}) {
  const pw = 1024;
  const ph = Math.round((pw * h) / w);
  const tex = canvasTex(pw, ph, (g) => {
    g.fillStyle = bg;
    const r = ph * 0.18;
    g.beginPath();
    g.roundRect(4, 4, pw - 8, ph - 8, r);
    g.fill();
    g.lineWidth = ph * 0.05;
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.stroke();
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (opts.glow) {
      g.shadowColor = opts.glow;
      g.shadowBlur = ph * 0.18;
    }
    const size = Math.min(ph * (opts.sub ? 0.5 : 0.66), (pw * 1.6) / Math.max(text.length, 4));
    g.font = `400 ${size}px ${opts.font ?? 'Bungee, "Baloo 2", sans-serif'}`;
    g.fillText(text, pw / 2, opts.sub ? ph * 0.4 : ph / 2 + size * 0.04);
    if (opts.sub) {
      g.shadowBlur = 0;
      g.font = `700 ${ph * 0.2}px Inter, sans-serif`;
      g.fillText(opts.sub, pw / 2, ph * 0.78);
    }
  });
  const mat = opts.glow ? new THREE.MeshBasicMaterial({ map: tex, transparent: true }) : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, transparent: true });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
}

const clay = (color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0, ...extra });
const rbox = (w: number, h: number, d: number, m: THREE.Material, r = 0.25) => new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.2, h / 2.2, d / 2.2)), m);
const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T => {
  o.position.set(x, y, z);
  return o;
};

/** Painted 3D renders (cut out), shown as standees angled toward the oncoming road. */
export const PROP_ART = {
  bank: { url: 'props/redbank.webp', aspect: 973 / 856, height: 17 },
  casino: { url: 'props/casino.webp', aspect: 912 / 755, height: 14 },
  exchange: { url: 'props/exchange.webp', aspect: 1024 / 921, height: 28 },
  mall: { url: 'props/mall.webp', aspect: 1009 / 740, height: 17 },
  auto: { url: 'props/auto.webp', aspect: 801 / 697, height: 2.6 },
  // Street dressing (soft-clay renders, subject-lifted).
  bus: { url: 'props/bus.webp', aspect: 1305 / 760, height: 3.8 },
  bike2: { url: 'props/bike2.webp', aspect: 990 / 798, height: 1.4 },
  busStop: { url: 'props/bus_stop.webp', aspect: 1101 / 738, height: 3.2 },
  car: { url: 'props/car.webp', aspect: 987 / 668, height: 1.7 },
  rider: { url: 'props/rider.webp', aspect: 792 / 930, height: 2.1 },
  treeFlower: { url: 'props/tree_flower.webp', aspect: 999 / 894, height: 6.5 },
  planters: { url: 'props/planters.webp', aspect: 1474 / 532, height: 1.1 },
  kiosk: { url: 'props/kiosk.webp', aspect: 969 / 886, height: 3.4 },
  treePalm: { url: 'props/tree_palm.webp', aspect: 840 / 936, height: 8.5 },
  planter: { url: 'props/planter.webp', aspect: 948 / 798, height: 1.4 },
  postbox: { url: 'props/postbox_set.webp', aspect: 1893 / 459, height: 1.5 },
  lamp: { url: 'props/lamp.webp', aspect: 630 / 898, height: 5.6 },
  treeStreet: { url: 'props/tree_street.webp', aspect: 1038 / 942, height: 7.5 },
  taxi: { url: 'props/taxi.webp', aspect: 1161 / 692, height: 1.8 },
  signal: { url: 'props/signal.webp', aspect: 252 / 954, height: 4.6 },
  chaiCart: { url: 'props/chai_cart.webp', aspect: 1095 / 842, height: 2.7 },
  treeCompact: { url: 'props/tree_compact.webp', aspect: 852 / 904, height: 5.8 },
  dog: { url: 'props/dog.webp', aspect: 699 / 662, height: 1.0 },
} as const;
export type PropArt = keyof typeof PROP_ART;
/** Upright, round things look right from any angle, so they always turn to face the camera. */
export const BILLBOARD: PropArt[] = ['treeFlower', 'treePalm', 'treeStreet', 'treeCompact', 'lamp', 'signal'];
const texCache = new Map<string, THREE.Texture>();
export function standee(kind: PropArt, side: number): THREE.Mesh {
  const a = PROP_ART[kind];
  let tex = texCache.get(a.url);
  if (!tex) {
    tex = new THREE.TextureLoader().load(`${a.url}?v=${__BUILD__}`);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    texCache.set(a.url, tex);
  }
  const w = a.height * a.aspect;
  const geo = new THREE.PlaneGeometry(w, a.height, 1, 8);
  geo.translate(0, a.height / 2, 0);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide }));
  // Turned to face the player coming up the road (the renders are front three-quarter views).
  m.rotation.y = side < 0 ? 0.55 : -0.55;
  m.userData.noShadow = true;
  if (BILLBOARD.includes(kind)) m.userData.billboard = true;
  return m;
}

/** Builds a landmark facing the road. `side` is -1 (left) or 1 (right). Returns its footprint length along the road. */
export function buildLandmark(kind: LandmarkKind, side: number): { group: THREE.Group; length: number; animate?: (t: number) => void } {
  const g = new THREE.Group();
  const face = -side; // +x toward the road for the left side, etc.
  const faceX = (w: number) => face * (w / 2 + 0.03);
  const rot = face * Math.PI / 2;
  const put = (o: THREE.Object3D, x: number, y: number, z: number) => {
    o.position.set(x, y, z);
    g.add(o);
    return o;
  };
  const facing = (o: THREE.Object3D) => {
    o.rotation.y = rot;
    return o;
  };
  /** A big sign standing on two clay posts at the pavement, so it's always held up by something. */
  const posted = (s: THREE.Object3D, w: number, y: number) => {
    for (const z of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, y, 10), clay(0x4a4350));
      put(p, face * 4 - face * 0.14, y / 2, z * (w / 2 - 0.7));
    }
    return put(facing(s), face * 4, y, 0);
  };
  let animate: ((t: number) => void) | undefined;
  let length = 12;

  switch (kind) {
    case 'casino': {
      put(model('casino', side < 0 ? 0.5 : -0.5) ?? standee('casino', side), -face * 3, 0, 0);
      const s = posted(sign('CASINO', '#1a0b33', '#ff6ad5', 7, 1.8, { glow: '#ff2bd6', sub: 'WIN BIG!* (*you won’t)' }), 7, 8.2);
      animate = (t) => (s.visible = Math.floor(t * 4) % 5 !== 0);
      length = 18;
      break;
    }
    case 'lottery': {
      put(rbox(2.6, 2.6, 3, clay(0xe23c3c)), 0, 1.3, 0);
      put(rbox(3.2, 0.3, 3.6, clay(0xf6c94c)), 0, 2.75, 0);
      put(facing(sign('LOTTERY', '#f6c94c', '#b8152c', 3.2, 1.1, { sub: '₹1 CRORE TODAY!!' })), faceX(2.6) * 1.15, 3.6, 0);
      length = 5;
      break;
    }
    case 'mall': {
      put(standee('mall', side), -face * 3, 0, 0);
      posted(sign('MEGA SALE MALL', '#e23c3c', '#ffffff', 9, 1.5, { glow: '#ffffff', sub: 'BUY NOW, PAY LATER' }), 9, 7.6);
      length = 22;
      break;
    }
    case 'bank': {
      put(model('bank', side < 0 ? 0.5 : -0.5) ?? standee('bank', side), -face * 3, 0, 0);
      posted(sign('BANK', '#154b53', '#fff4dc', 6, 1.5, { sub: 'SAFE · INSURED · INTEREST' }), 6, 7);
      length = 20;
      break;
    }
    case 'atm': {
      put(rbox(2.2, 3, 2.4, clay(0x2f6fd6)), 0, 1.5, 0);
      put(facing(sign('ATM', '#ffffff', '#2f6fd6', 2, 0.8)), faceX(2.2) * 1.05, 2.5, 0);
      length = 4;
      break;
    }
    case 'loans': {
      const w = 6, h = 6, d = 8;
      put(rbox(w, h, d, clay(0x6b5b4f)), 0, h / 2, 0);
      put(facing(sign('EASY LOANS 0%*', '#ffe600', '#b8152c', 6.5, 1.8, { sub: '*T&C: you pay 3x' })), faceX(w) * 1.03, 4.4, 0);
      put(facing(sign('🦈', 'rgba(0,0,0,0)', '#fff', 1.8, 1.8)), faceX(w) * 1.04, 1.8, 2.2);
      length = d;
      break;
    }
    case 'exchange': {
      put(standee('exchange', side), -face * 3, 0, 0);
      posted(sign('STOCK EXCHANGE', '#0f2740', '#ffffff', 9, 1.6, { sub: 'OWN A SLICE OF REAL COMPANIES' }), 9, 6);
      length = 18;
      break;
    }
    case 'etf': {
      const w = 8, h = 7, d = 12;
      put(rbox(w, h, d, clay(0x22b573)), 0, h / 2, 0);
      put(rbox(w + 1.4, 0.35, d, clay(0xffffff)), face * 0.6, 3.2, 0);
      put(facing(sign('INDEX FUND MART', '#ffffff', '#148a55', 7.5, 1.6, { sub: 'THE WHOLE MARKET IN ONE BASKET 🧺' })), faceX(w) * 1.03, 5.4, 0);
      length = d;
      break;
    }
    case 'gold': {
      const w = 7, h = 6, d = 9;
      put(rbox(w, h, d, clay(0x7a1f3d)), 0, h / 2, 0);
      put(facing(sign('GOLD & JEWELLERS', '#f6c94c', '#7a1f3d', 7, 1.4, { glow: '#fff3b0' })), faceX(w) * 1.03, 4.6, 0);
      for (let i = 0; i < 3; i++) put(rbox(1.2, 0.5, 0.7, clay(0xffc83d, { metalness: 0.3, roughness: 0.3, emissive: 0x6b4a00 }), 0.08), faceX(w) * 1.15, 0.35 + i * 0.5, -1 + i * 0.3);
      length = d;
      break;
    }
    case 'sipTower': {
      const w = 9, h = 30, d = 10;
      // Floors of windows on every side, a few of them lit, between solid corners.
      const floors = (lit: boolean) => canvasTex(256, 1024, (c) => {
        c.fillStyle = lit ? '#000' : '#f3e6d0';
        c.fillRect(0, 0, 256, 1024);
        for (let y = 0; y < 14; y++) for (let x = 0; x < 6; x++) {
          const on = (x * 7 + y * 5) % 9 < 2;
          c.fillStyle = lit ? (on ? '#a8752e' : '#000') : on ? '#ffdf9e' : y % 2 ? '#6f97a6' : '#7ea6b3';
          c.fillRect(24 + x * 35, 40 + y * 69, 29, 42);
          if (!lit) { c.fillStyle = '#d8c6a8'; c.fillRect(14, 88 + y * 69, 228, 6); }
        }
      });
      const wall = new THREE.MeshStandardMaterial({ map: floors(false), emissiveMap: floors(true), emissive: 0xffffff, emissiveIntensity: 0.8, roughness: 0.6 }), cap = clay(0xe4d3b6);
      put(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [wall, wall, cap, cap, wall, wall]), 0, h / 2, 0);
      put(rbox(w + 0.8, 0.7, d + 0.8, cap), 0, h, 0);
      put(rbox(w * 0.5, 2.4, d * 0.5, cap), 0, h + 1.4, 0);
      put(rbox(w + 0.8, 0.5, d + 0.8, clay(0x14b8a6)), 0, 4.2, 0);
      // A growing bar chart painted up the face.
      for (let i = 0; i < 6; i++) put(facing(new THREE.Mesh(new THREE.PlaneGeometry(1.1, 3 + i * i * 0.7), new THREE.MeshBasicMaterial({ color: [0x22b573, 0x2dd4bf, 0x22b573, 0x14b8a6, 0x22b573, 0x16a34a][i] }))), faceX(w) * 1.02, 2 + (3 + i * i * 0.7) / 2, -3.5 + i * 1.4);
      put(facing(sign('SIP TOWER', '#14b8a6', '#ffffff', 7, 1.6, { sub: 'A LITTLE EVERY MONTH' })), faceX(w) * 1.02, 24, 0);
      length = d;
      break;
    }
    case 'crypto': {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 9, 10), clay(0x444a55));
      put(pole, 0, 4.5, 0);
      const s = facing(sign('CRYPTO 100X 🚀', '#111827', '#22d3ee', 9, 3.2, { glow: '#22d3ee', sub: 'GUARANTEED*  *not guaranteed' }));
      put(s, face * 0.4, 9.8, 0);
      animate = (t) => (s.visible = Math.floor(t * 3) % 4 !== 0);
      length = 6;
      break;
    }
    case 'busStop': {
      put(rbox(1.2, 2.6, 5, clay(0x2f6fd6, { transparent: true, opacity: 0.85 })), side * 0.3, 1.3, 0);
      put(rbox(2.2, 0.15, 5.6, clay(0xf6c94c)), 0, 2.7, 0);
      length = 16;
      break;
    }
    case 'cafe': {
      const w = 7, h = 5, d = 10;
      put(rbox(w, h, d, clay(0xf7c59f)), 0, h / 2, 0);
      put(facing(sign('DARSHINI CAFÉ', '#0f5f4a', '#fff4dc', 7, 1.3, { sub: 'FILTER COFFEE ₹20' })), faceX(w) * 1.03, 4, 0);
      for (let i = 0; i < 3; i++) {
        const tz = -3 + i * 3;
        put(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 14), clay(0x9b6a3f)), face * (w / 2 + 1.6), 1.0, tz);
        put(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 6), clay(0x2b2b33)), face * (w / 2 + 1.6), 0.5, tz);
        for (const dz of [-0.8, 0.8]) put(rbox(0.5, 0.5, 0.5, clay(0x1f2328), 0.08), face * (w / 2 + 1.6), 0.3, tz + dz);
        put(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.2, 8), clay(0xffffff)), face * (w / 2 + 1.6), 1.13, tz);
      }
      length = d;
      break;
    }
  }
  return { group: g, length, animate };
}

/** A stray dog snoozing on the pavement (soft clay). */
export function dog(): THREE.Group {
  const g = new THREE.Group();
  const fur = clay(0xd9a066);
  const body = rbox(0.5, 0.45, 1.0, fur, 0.2);
  body.position.y = 0.3;
  g.add(body);
  const head = rbox(0.42, 0.4, 0.42, fur, 0.18);
  head.position.set(0, 0.55, -0.6);
  g.add(head);
  for (const sx of [-0.14, 0.14]) {
    const ear = rbox(0.12, 0.2, 0.08, clay(0x8a5a33), 0.04);
    ear.position.set(sx, 0.8, -0.6);
    g.add(ear);
  }
  const tail = rbox(0.1, 0.1, 0.45, fur, 0.04);
  tail.position.set(0, 0.5, 0.6);
  tail.rotation.x = -0.6;
  g.add(tail);
  g.rotation.y = rand(-1, 1);
  return g;
}

/** Overhead district gantry: "ENTERING · FIRST JOB CITY". */
export function districtGate(i: number, roadW: number, level = i + 1, hood?: { name: string; emoji: string; color: string }): THREE.Group {
  const d = DISTRICTS[i];
  const g = new THREE.Group();
  for (const sx of [-1, 1]) {
    const p = rbox(0.7, 8, 0.7, clay(0x154b53), 0.15);
    p.position.set((sx * (roadW + 1)) / 2, 4, 0);
    g.add(p);
  }
  const h = hood ?? d;
  const s = sign(`${h.emoji} ${h.name}`, '#154b53', h.color, roadW + 1.6, 1.9, { sub: `LEVEL ${level} · ${hood ? 'NAMMA BENGALURU' : 'YOUR FINANCIAL JOURNEY'}` });
  s.position.y = 7.6;
  g.add(s);
  return g;
}

/** Yellow-and-black chevron board at a bend. */
export function chevrons(): THREE.Mesh {
  return sign('›››', '#1f2328', '#f2c230', 2.6, 0.9);
}
