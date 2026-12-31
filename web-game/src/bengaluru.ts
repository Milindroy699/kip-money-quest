/**
 * Bengaluru: the city world's map. Eight neighbourhoods in the order you'd really meet them on a
 * loop of the city, two to a level, each with its own main road (straight or winding like the real
 * one), shop names and landmarks. Everything is modelled here from plain shapes; business names are
 * plain lettering, never logos.
 */
import * as THREE from 'three';
import { bake } from './bake';
import { bevelBox } from './bevel';
import { canvasTex, DISTRICT_LEN } from './landmarks';
import { CAUSTIC, CLOCK, NOISE, patch, streetTree } from './realism';

type SightKind = 'lake' | 'office' | 'mall' | 'pub' | 'eatery' | 'metro' | 'tower' | 'vidhana' | 'library' | 'park' | 'stadium' | 'glasshouse' | 'temple';
export interface Sight { kind: SightKind; name: string; sub: string; color?: string }
export interface Hood {
  name: string;
  kn: string; // Kannada
  road: string;
  emoji: string;
  color: string;
  /** How much the road winds: 1 = the game's normal bends. */
  curve: number;
  /** Parkland: trees line the road instead of shops. */
  green?: boolean;
  shops: string[];
  sights: Sight[];
}

export const HOODS: Hood[] = [
  {
    name: 'BTM LAYOUT', kn: 'ಬಿಟಿಎಂ ಲೇಔಟ್', road: 'OUTER RING ROAD', emoji: '🚣', color: '#8fe3c0', curve: 1,
    shops: ['UDUPI GARDEN', 'MOMO CORNER', 'PG FOR ALL', 'BIRYANI HOUSE', 'MOBILE REPAIR', 'JUICE CENTRE', 'ANDHRA MEALS', 'XEROX', 'BAKERY'],
    sights: [{ kind: 'lake', name: 'MADIWALA LAKE', sub: 'BOATING · BIRDS' }, { kind: 'eatery', name: 'UDUPI GARDEN', sub: 'DOSA · FILTER COFFEE', color: '#1c6b3c' }],
  },
  {
    name: 'HSR LAYOUT', kn: 'ಎಚ್‌ಎಸ್‌ಆರ್ ಲೇಔಟ್', road: '27TH MAIN', emoji: '💻', color: '#9fd8ff', curve: 0.5,
    shops: ['STARTUP CAFÉ', 'CO-WORK', 'THIRD WAVE COFFEE', 'CYCLE SHOP', 'ORGANIC STORE', 'GYM', 'BEANLORE', 'PET CARE', 'CHAI'],
    sights: [{ kind: 'office', name: 'HSR STARTUP HUB', sub: 'SECTOR 1' }, { kind: 'eatery', name: '27TH MAIN CAFÉS', sub: 'COFFEE · WI-FI', color: '#6b3f22' }, { kind: 'lake', name: 'AGARA LAKE', sub: 'WALKING TRACK' }],
  },
  {
    name: 'KORAMANGALA', kn: 'ಕೋರಮಂಗಲ', road: '80 FEET ROAD', emoji: '🍔', color: '#ffcf8a', curve: 0.75,
    shops: ['TRUFFLES', 'SONY WORLD', 'ICE CREAM', 'BOUTIQUE', 'BOOKS', 'KATHI ROLLS', 'SALON', 'BURGERS', 'SNEAKERS'],
    sights: [{ kind: 'mall', name: 'NEXUS KORAMANGALA', sub: 'THE OLD FORUM MALL' }, { kind: 'eatery', name: 'TRUFFLES', sub: 'BURGERS · SHAKES', color: '#7a1f2b' }, { kind: 'office', name: 'KORAMANGALA', sub: 'STARTUP VALLEY' }],
  },
  {
    name: 'INDIRANAGAR', kn: 'ಇಂದಿರಾನಗರ', road: '100 FEET ROAD', emoji: '🎸', color: '#ffb0c8', curve: 0.3,
    shops: ['CORNER HOUSE', 'BLUE TOKAI', 'RAMESHWARAM CAFE', 'PECOS', 'DESIGNER WEAR', 'VINYL', 'BAKEHOUSE', 'TACOS', 'BOUTIQUE'],
    sights: [{ kind: 'metro', name: 'INDIRANAGAR', sub: 'NAMMA METRO · PURPLE LINE' }, { kind: 'pub', name: 'TOIT', sub: 'BREWPUB' }, { kind: 'eatery', name: 'CORNER HOUSE', sub: 'ICE CREAMS', color: '#b3263a' }],
  },
  {
    name: 'MG ROAD', kn: 'ಎಂ.ಜಿ. ರಸ್ತೆ', road: 'CHURCH STREET · BRIGADE ROAD', emoji: '🛍️', color: '#e6c8ff', curve: 0.4,
    shops: ["KOSHY'S", 'BLOSSOM BOOKS', 'INDIAN COFFEE HOUSE', 'BOOKWORM', 'SILKS', 'WATCHES', 'RECORDS', 'SHOES', 'CAFÉ'],
    sights: [{ kind: 'metro', name: 'MG ROAD', sub: 'NAMMA METRO · PURPLE LINE' }, { kind: 'tower', name: 'UB CITY', sub: 'VITTAL MALLYA ROAD' }, { kind: 'eatery', name: 'BLOSSOM BOOK HOUSE', sub: 'CHURCH STREET', color: '#23406b' }, { kind: 'lake', name: 'ULSOOR LAKE', sub: 'BOATING CLUB' }],
  },
  {
    name: 'CUBBON PARK', kn: 'ಕಬ್ಬನ್ ಪಾರ್ಕ್', road: 'KASTURBA ROAD', emoji: '🌳', color: '#a9e58a', curve: 1.5, green: true,
    shops: ['TENDER COCONUT'],
    sights: [{ kind: 'vidhana', name: 'VIDHANA SOUDHA', sub: 'ವಿಧಾನ ಸೌಧ' }, { kind: 'library', name: 'STATE CENTRAL LIBRARY', sub: 'CUBBON PARK' }, { kind: 'stadium', name: 'CHINNASWAMY STADIUM', sub: 'CRICKET TODAY' }],
  },
  {
    name: 'MALLESHWARAM', kn: 'ಮಲ್ಲೇಶ್ವರಂ', road: 'SAMPIGE ROAD', emoji: '🌼', color: '#ffe27a', curve: 0.9,
    shops: ['VEENA STORES', 'FLOWERS', 'SILK SAREES', 'NEW KRISHNA BHAVAN', 'CONDIMENTS', 'JEWELLERS', 'JANATHA HOTEL', 'SWEETS', 'BOOKS'],
    sights: [{ kind: 'eatery', name: 'CTR', sub: 'BENNE MASALA DOSA', color: '#a3541b' }, { kind: 'lake', name: 'SANKEY TANK', sub: 'SINCE 1882' }, { kind: 'temple', name: 'KADU MALLESHWARA', sub: 'TEMPLE' }],
  },
  {
    name: 'BASAVANAGUDI', kn: 'ಬಸವನಗುಡಿ', road: 'LALBAGH ROAD', emoji: '🌺', color: '#ffb48a', curve: 1.2,
    shops: ['VIDYARTHI BHAVAN', 'MTR', 'FLOWERS', 'GROUNDNUTS', 'BRASS WARE', 'SAREES', 'COFFEE POWDER', 'BOOKS', 'BAKERY'],
    sights: [{ kind: 'glasshouse', name: 'LALBAGH', sub: 'GLASS HOUSE' }, { kind: 'eatery', name: 'VIDYARTHI BHAVAN', sub: 'SINCE 1943', color: '#7a4a1e' }, { kind: 'temple', name: 'BULL TEMPLE', sub: 'DODDA BASAVANA GUDI' }],
  },
];
/** The neighbourhood a level starts in (level counts from 0), and its second one. */
export const hoodOf = (level: number, half = 0) => HOODS[(level * 2 + half) % HOODS.length];
/** The neighbourhood at a distance along the run. */
export const hoodAt = (d: number) => hoodOf(Math.max(0, Math.floor(d / DISTRICT_LEN)), d >= 0 && d % DISTRICT_LEN >= DISTRICT_LEN / 2 ? 1 : 0);

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

// ---- Lettering -----------------------------------------------------------------------------------
function board(w: number, h: number, bg: string, lines: { t: string; y: number; s: number; c?: string; f?: string }[], frame = 'rgba(255,255,255,0.7)') {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = frame;
    g.lineWidth = h * 0.035;
    g.strokeRect(h * 0.04, h * 0.04, w - h * 0.08, h - h * 0.08);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const l of lines) {
      let px = l.s * h;
      const font = () => (g.font = `800 ${px}px ${l.f ?? '"Baloo 2", Inter'}, "Noto Sans Kannada", sans-serif`);
      font();
      const fit = (w * 0.9) / g.measureText(l.t).width;
      if (fit < 1) { px *= fit; font(); }
      g.fillStyle = l.c ?? '#fff';
      g.fillText(l.t, w / 2, l.y * h);
    }
  });
}
const signMat = (map: THREE.Texture) => new THREE.MeshStandardMaterial({ map, roughness: 0.55, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.22 });

const shopMats = new Map<string, THREE.MeshStandardMaterial>();
const SHOP_BG = ['#1e2a3a', '#7a1f3d', '#0f5f4a', '#5a3d9a', '#8a4a12', '#14506b', '#a12b24'];
/** A shop's painted sign; one per name, shared by every building that carries it. */
export function shopMat(name: string): THREE.MeshStandardMaterial {
  let m = shopMats.get(name);
  if (!m) {
    const k = [...name].reduce((a, c) => a + c.charCodeAt(0), 0);
    shopMats.set(name, (m = signMat(board(512, 160, SHOP_BG[k % SHOP_BG.length], [{ t: name, y: 0.54, s: 0.56, c: k % 3 ? '#ffe9a8' : '#ffffff' }]))));
  }
  return m;
}

/** The green overhead road sign, as on the real roads: where you are, in both scripts, and what's next. */
export function hoodGantry(h: Hood, next: Hood, roadW: number): THREE.Group {
  const g = new THREE.Group();
  const steel = mat('steel', () => new THREE.MeshStandardMaterial({ color: 0x8c949c, roughness: 0.45, metalness: 0.5 }));
  for (const s of [-1, 1]) add(g, new THREE.CylinderGeometry(0.16, 0.2, 9, 10), steel, s * (roadW / 2 + 0.7), 4.5, 0);
  for (const y of [8.6, 7]) add(g, new THREE.BoxGeometry(roadW + 1.6, 0.14, 0.14), steel, 0, y, -0.12);
  bake(g);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(roadW - 0.2, 2.9), signMat(board(1024, 344, '#0c6b3f', [
    { t: h.name, y: 0.29, s: 0.36 }, { t: `${h.kn}  ·  ${h.road}`, y: 0.59, s: 0.15, c: '#e8fff0' }, { t: `↑  ${next.name}`, y: 0.82, s: 0.17, c: '#ffe27a' },
  ])));
  m.position.set(0, 7.8, 0.05);
  g.add(m);
  return g;
}

// ---- Materials and shapes ------------------------------------------------------------------------
const mats = new Map<string, THREE.MeshStandardMaterial>();
function mat(key: string, make: () => THREE.MeshStandardMaterial) {
  let m = mats.get(key);
  if (!m) mats.set(key, (m = make()));
  return m;
}
const paint = (c: number, rough = 0.85) => mat(`p${c}|${rough}`, () => new THREE.MeshStandardMaterial({ color: c, roughness: rough }));
const glow = (c: number) => mat(`g${c}`, () => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.9, roughness: 0.6 }));
const repeat = (t: THREE.Texture) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
/** Curtain wall: blue-green panes that mirror the sky, a few lit offices, thin mullions. 4 m a tile. */
const glass = () => mat('glass', () => {
  const N = 8, P = 32;
  const draw = (lit: boolean) => repeat(canvasTex(256, 256, (g) => {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const h = Math.abs(Math.sin(x * 12.9 + y * 78.2) * 43758) % 1, on = h > 0.86, v = h * 22;
      const sky = g.createLinearGradient(0, y * P, 0, y * P + P);
      sky.addColorStop(0, `rgb(${150 + v},${178 + v},${190 + v})`);
      sky.addColorStop(1, `rgb(${104 + v},${138 + v},${154 + v})`);
      g.fillStyle = lit ? (on ? '#8a6430' : '#000') : on ? '#dcc7a0' : sky;
      g.fillRect(x * P, y * P, P, P);
      if (!lit) { g.fillStyle = '#e4e4de'; g.fillRect(x * P, y * P, P, 5); g.fillStyle = 'rgba(60,75,84,0.7)'; g.fillRect(x * P, y * P, 1.5, P); }
    }
  }));
  return new THREE.MeshStandardMaterial({ map: draw(false), emissiveMap: draw(true), emissive: 0xffffff, emissiveIntensity: 0.8, roughness: 0.18, metalness: 0.25, envMapIntensity: 1.2 });
});
/** Speckled dressed stone, in blocks. */
const stone = (key: string, base: [number, number, number], joint = 0.12) => mat(key, () => new THREE.MeshStandardMaterial({
  roughness: 0.82, map: repeat(canvasTex(256, 256, (g) => {
    for (let r = 0; r < 4; r++) for (let c = -1; c < 3; c++) {
      const v = 1 + (Math.random() - 0.5) * 0.14;
      g.fillStyle = `rgb(${base.map((b) => Math.min(255, b * v) | 0).join(',')})`;
      g.fillRect(c * 128 + (r % 2) * 64, r * 64, 128, 64);
    }
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},0.09)`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
    g.fillStyle = `rgba(40,25,20,${joint})`;
    for (let r = 0; r < 4; r++) { g.fillRect(0, r * 64, 256, 3); for (let c = 0; c < 3; c++) g.fillRect(c * 128 + (r % 2) * 64, r * 64, 3, 64); }
  })),
}));
const brick = () => mat('brick', () => new THREE.MeshStandardMaterial({
  roughness: 0.9, map: repeat(canvasTex(256, 256, (g) => {
    g.fillStyle = '#b9a593';
    g.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 16; r++) for (let c = -1; c < 8; c++) {
      const v = Math.random() * 38;
      g.fillStyle = `rgb(${132 + v},${62 + v * 0.7},${46 + v * 0.5})`;
      g.fillRect(c * 32 + (r % 2) * 16 + 1, r * 16 + 1, 30, 13);
    }
  })),
}));
const granite = () => stone('granite', [205, 193, 176]);
const redwall = () => stone('redwall', [158, 52, 42], 0.05);
const white = () => paint(0xf3eee2, 0.7);

function add(g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  g.add(o);
  return o;
}
/** A box standing on `y`, its texture laid in metres so bricks and panes keep their size. */
function block(g: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0, tile = 4) {
  const thin = Math.min(w, h, d);
  if (thin > 0.28) return add(g, bevelBox(w, h, d, Math.min(0.06, thin * 0.14), tile), m, x, y + h / 2, z);
  const geo = new THREE.BoxGeometry(w, h, d), uv = geo.attributes.uv as THREE.BufferAttribute;
  const face = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let i = 0; i < 24; i++) { const [a, b] = face[(i / 4) | 0]; uv.setXY(i, (uv.getX(i) * a) / tile, (uv.getY(i) * b) / tile); }
  return add(g, geo, m, x, y + h / 2, z);
}
const column = (g: THREE.Object3D, r: number, h: number, m: THREE.Material, x: number, y: number, z: number) => {
  add(g, new THREE.CylinderGeometry(r * 0.88, r, h, 12), m, x, y + h / 2, z);
  add(g, new THREE.BoxGeometry(r * 2.7, r * 0.6, r * 2.7), m, x, y + h, z);
};
/** An arched window or door, standing on `y`. */
function archWin(g: THREE.Object3D, w: number, h: number, m: THREE.Material, x: number, y: number, z: number, trim?: THREE.Material) {
  const shape = (k: number) => { const r = (w / 2) * k, s = new THREE.Shape(); s.moveTo(-r, 0); s.lineTo(-r, h - w / 2); s.absarc(0, h - w / 2, r, Math.PI, 0, true); s.lineTo(r, 0); return new THREE.ShapeGeometry(s, 8); };
  if (trim) add(g, shape(1.28), trim, x, y, z);
  add(g, shape(1), m, x, y, z + 0.03);
}
function nameBoard(g: THREE.Object3D, s: Sight, w: number, x: number, y: number, z: number, bg = '#154b53', posts = false) {
  const h = w * 0.3, m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), signMat(board(768, 230, bg, [{ t: s.name, y: 0.4, s: 0.44 }, { t: s.sub, y: 0.77, s: 0.19, c: '#ffe9a8' }])));
  m.position.set(x, y, z);
  m.userData.keep = true;
  g.add(m);
  block(g, w + 0.16, h + 0.16, 0.12, paint(0x3a3f46), x, y - h / 2 - 0.08, z - 0.08);
  if (posts) for (const k of [-1, 1]) add(g, new THREE.CylinderGeometry(0.09, 0.11, y, 8), paint(0x3a3f46), x + k * w * 0.4, y / 2, z - 0.12);
}
function tree(g: THREE.Object3D, h: number, x: number, z: number) {
  const t = streetTree(h);
  if (t) { t.position.set(x, 0, z); g.add(t); }
}

// ---- The sights ----------------------------------------------------------------------------------
/** Built facing +z; `sightAt` then turns them toward the oncoming runner. w = width, d = depth. */
type Built = { w: number; d: number };
const BUILD: Partial<Record<SightKind, (g: THREE.Group, s: Sight) => Built>> = {
  /** The state legislature: a long granite front of tall columns, a broad stair, the great dome. */
  vidhana(g, s) {
    const st = granite(), dark = paint(0x3b3530, 0.4), W = 32;
    for (let i = 0; i < 5; i++) block(g, 14 - i * 0.4, 0.32, 6 - i, st, 0, i * 0.32, 5.4 - i * 0.5);
    block(g, W, 1.6, 10, st);
    block(g, W - 1, 7.4, 8, st, 0, 1.6, -0.6);
    for (const y of [2.2, 5.4]) for (let i = 0; i < 14; i++) if (Math.abs(i - 6.5) > 2) archWin(g, 1, 2.2, dark, -14.3 + i * 2.2, y, 3.42);
    for (let i = 0; i < 12; i++) { const x = (i < 6 ? -15 : 5) + (i % 6) * 2; column(g, 0.34, 6.6, st, x, 1.6, 4.4); }
    block(g, W + 0.8, 0.7, 10.6, st, 0, 8.7, 0);
    block(g, W - 2, 1.4, 7.5, st, 0, 9.4, -0.6);
    block(g, 11, 8.8, 3, st, 0, 1.6, 3.4);
    for (let i = 0; i < 6; i++) column(g, 0.44, 8.2, st, -5 + i * 2, 1.6, 6);
    block(g, 12.4, 1, 5.4, st, 0, 10, 4.2);
    block(g, 9, 2.6, 7, st, 0, 11, 0);
    for (let i = 0; i < 5; i++) archWin(g, 0.9, 1.9, dark, -3.2 + i * 1.6, 11.3, 3.52);
    const dome = (x: number, y: number, z: number, r: number) => {
      add(g, new THREE.CylinderGeometry(r * 0.96, r * 1.05, r * 0.7, 24), st, x, y + r * 0.35, z);
      for (let i = 0; i < 12; i++) add(g, new THREE.CylinderGeometry(r * 0.06, r * 0.06, r * 0.62, 6), st, x + Math.cos((i / 12) * TAU) * r * 1.06, y + r * 0.35, z + Math.sin((i / 12) * TAU) * r * 1.06);
      add(g, new THREE.SphereGeometry(r, 28, 14, 0, TAU, 0, Math.PI / 2).scale(1, 1.05, 1), st, x, y + r * 0.7, z);
      add(g, new THREE.CylinderGeometry(r * 0.1, r * 0.2, r * 0.45, 10), st, x, y + r * 1.9, z);
      add(g, new THREE.SphereGeometry(r * 0.13, 10, 8), mat('gold', () => new THREE.MeshStandardMaterial({ color: 0xf0b840, metalness: 0.7, roughness: 0.3 })), x, y + r * 2.2, z);
    };
    dome(0, 13.6, 0, 3.3);
    for (const x of [-14, 14]) dome(x, 10.8, -0.6, 1.5);
    for (const x of [-4.6, 4.6]) dome(x, 13.2, 2.2, 0.8);
    nameBoard(g, s, 9, 0, 2.6, 9.2, '#5a3a1e', true);
    return { w: W, d: 12 };
  },
  /** Cubbon Park's red hall: crimson walls, white Tuscan columns, gables and arched windows. */
  library(g, s) {
    const r = redwall(), w = white(), dark = paint(0x2e2a2c, 0.35), W = 22;
    block(g, W, 0.8, 8, w);
    block(g, W - 1, 5.6, 6.6, r, 0, 0.8, 0);
    for (let i = 0; i < 9; i++) { archWin(g, 1.1, 3.2, dark, -9.2 + i * 2.3, 1.6, 3.34, w); column(g, 0.2, 5.2, w, -10.35 + i * 2.3, 0.8, 3.7); }
    block(g, W, 0.5, 8, w, 0, 6.3, 0);
    const gable = (x: number, gw: number, y: number, h: number, z: number, d: number) => {
      const sh = (k: number) => new THREE.Shape([new THREE.Vector2(-gw * 0.5 * k, 0), new THREE.Vector2(gw * 0.5 * k, 0), new THREE.Vector2(0, h * k)]);
      add(g, new THREE.ExtrudeGeometry(sh(1.12), { depth: d, bevelEnabled: false }), w, x, y, z - d);
      add(g, new THREE.ShapeGeometry(sh(0.86)), r, x, y + 0.2, z + 0.03);
      add(g, new THREE.CircleGeometry(h * 0.16, 18), dark, x, y + h * 0.36, z + 0.05);
    };
    const roof = new THREE.CylinderGeometry(0.1, 4.6, 2.6, 4, 1).rotateY(Math.PI / 4).scale(3.2, 1, 1);
    add(g, roof, paint(0x7c3a2e), 0, 8, 0);
    block(g, 7, 7.6, 3, r, 0, 0.8, 3);
    archWin(g, 2.6, 5, dark, 0, 1, 4.55, w);
    for (const x of [-3, 3]) column(g, 0.28, 6.8, w, x, 0.8, 4.9);
    gable(0, 7.6, 8.4, 3, 4.6, 3.4);
    for (const x of [-9, 9]) gable(x, 4.4, 6.8, 2.2, 3.7, 2);
    nameBoard(g, s, 8, -7, 2.2, 7.4, '#7a1f22', true);
    return { w: W, d: 10 };
  },
  /** Lalbagh's Glass House: two crossing barrel vaults of glass on white iron ribs. */
  glasshouse(g, s) {
    const pane = mat('pane', () => new THREE.MeshStandardMaterial({ color: 0xbfe0d6, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.5, side: THREE.DoubleSide, envMapIntensity: 1.6 })), iron = white();
    const vault = (r: number, len: number, y: number, alongX: boolean) => {
      const v = new THREE.Group();
      add(v, new THREE.CylinderGeometry(r, r, len, 20, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), pane, 0, y, 0);
      for (const sx of [-1, 1]) add(v, new THREE.PlaneGeometry(len, y).rotateY(Math.PI / 2), pane, sx * r, y / 2, 0);
      for (let i = 0, n = Math.round(len / 2); i <= n; i++) {
        const z = -len / 2 + (i / n) * len;
        add(v, new THREE.TorusGeometry(r, 0.09, 6, 22, Math.PI), iron, 0, y, z);
        for (const sx of [-1, 1]) add(v, new THREE.CylinderGeometry(0.09, 0.09, y, 6), iron, sx * r, y / 2, z);
      }
      for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI; add(v, new THREE.BoxGeometry(0.1, 0.1, len), iron, Math.cos(a) * r, y + Math.sin(a) * r, 0); }
      for (const z of [-len / 2, len / 2]) for (let i = 1; i < 6; i++) { const a = (i / 6) * Math.PI; const l = Math.sin(a) * r; add(v, new THREE.BoxGeometry(0.07, l, 0.07), iron, Math.cos(a) * r, y + l / 2, z); }
      if (alongX) v.rotation.y = Math.PI / 2;
      g.add(v);
    };
    block(g, 25, 0.5, 13, granite());
    vault(3.6, 24, 4, true);
    vault(4.6, 13, 5, false);
    add(g, new THREE.CylinderGeometry(1.5, 1.7, 1.4, 12), pane, 0, 10, 0);
    add(g, new THREE.ConeGeometry(1.8, 1.3, 12), iron, 0, 11.3, 0);
    for (let i = 0; i < 30; i++) add(g, new THREE.IcosahedronGeometry(rand(0.35, 0.6), 1), paint([0xe0456b, 0xf2b632, 0xff7a3d, 0xd65db1][i % 4]), -12 + (i % 15) * 1.7, 0.4, 7.2 + (i > 14 ? 1 : 0));
    nameBoard(g, s, 6.5, 8.5, 2.2, 9.6, '#1c6b3c', true);
    return { w: 25, d: 15 };
  },
  /** UB City: a tall stepped tower and its lower twin, glass between pale stone fins. */
  tower(g, s) {
    const f = granite(), gl = glass();
    const shaft = (x: number, z: number, w: number, h: number) => {
      block(g, w, h, w, gl, x, 0, z, 8);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) block(g, w * 0.22, h + 0.8, w * 0.22, f, x + sx * w * 0.44, 0, z + sz * w * 0.44);
      for (let i = 1; i <= 3; i++) block(g, w * (1 - i * 0.2), 1.8, w * (1 - i * 0.2), i === 2 ? gl : f, x, h + (i - 1) * 1.8, z);
      add(g, new THREE.ConeGeometry(w * 0.2, 3.4, 4).rotateY(Math.PI / 4), f, x, h + 7, z);
    };
    shaft(-3, -2, 9, 30);
    shaft(6.4, -1, 6.6, 19);
    block(g, 20, 5, 11, f, 0, 0, 1);
    for (let i = 0; i < 6; i++) archWin(g, 2, 3.8, glow(0xffd28a), -8 + i * 3.2, 0.3, 6.52, white());
    nameBoard(g, s, 7, 0, 6.2, 6.6, '#1b1b22');
    return { w: 20, d: 13 };
  },
  office(g, s) {
    const gl = glass(), w = white();
    block(g, 13, 17, 9, gl, 0, 0, 0, 8);
    for (let y = 4.2; y < 17; y += 4.2) block(g, 13.5, 0.35, 9.5, w, 0, y, 0);
    block(g, 5, 20, 5, paint(0x2c6f8e, 0.5), -5.6, 0, -1);
    block(g, 7, 7.5, 7, gl, 9.2, 0, 1, 8);
    block(g, 7.4, 0.5, 7.4, w, 9.2, 7.5, 1);
    for (let i = 0; i < 5; i++) add(g, new THREE.SphereGeometry(0.6, 10, 8), paint(0x4f8f3f), 6.6 + i * 1.3, 8.3, 4);
    block(g, 6, 0.3, 3, w, 0, 3.4, 5.6);
    for (const x of [-2.6, 2.6]) add(g, new THREE.CylinderGeometry(0.12, 0.12, 3.4, 8), w, x, 1.7, 6.8);
    nameBoard(g, s, 8, 0.8, 13.6, 4.75, '#123a5a');
    return { w: 20, d: 11 };
  },
  mall(g, s) {
    const gl = glass(), w = white(), W = 24;
    block(g, W, 11, 11, paint(0xe9dfd0));
    const drum = add(g, new THREE.CylinderGeometry(5, 5, 12.5, 32), gl, 0, 6.25, 4);
    const uv = drum.geometry.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 2);
    add(g, new THREE.CylinderGeometry(5.4, 5.4, 0.6, 32), w, 0, 12.6, 4);
    add(g, new THREE.CylinderGeometry(6, 6, 0.35, 32), w, 0, 3.6, 4.2);
    [[-8.6, 0xe0456b], [8.6, 0x2f8fd6]].forEach(([x, c]) => {
      block(g, 5, 4.6, 0.2, paint(c, 0.6), x, 5, 5.6);
      add(g, new THREE.CircleGeometry(1.5, 28), paint(0xffe27a, 0.6), x - 0.6, 7.4, 5.74);
      add(g, new THREE.CircleGeometry(0.9, 28), paint(0xffffff, 0.6), x + 1, 6.4, 5.76);
    });
    for (let i = 0; i < 6; i++) if (i !== 2 && i !== 3) block(g, 3, 3, 0.15, glow(0xffdca0), -10 + i * 4, 0.3, 5.55);
    nameBoard(g, s, 11, 0, 14.6, 4, '#a3123f');
    return { w: W, d: 14 };
  },
  /** A brewpub: brick, tall warm windows with copper tanks behind them, a rooftop deck in fairy lights. */
  pub(g, s) {
    const b = brick(), wood = paint(0x5a3a22), copper = mat('copper', () => new THREE.MeshStandardMaterial({ color: 0xd07a3c, metalness: 0.85, roughness: 0.28 }));
    block(g, 9, 5.4, 6, b, 0, 0, 0, 2.2);
    for (const x of [-2.8, 0, 2.8]) archWin(g, 1.9, 3.7, x ? glow(0xffb75a) : wood, x, 0.35, 3.03, paint(0x2b2422));
    for (const x of [-2.8, 2.8]) { add(g, new THREE.CylinderGeometry(0.5, 0.5, 1.9, 16), copper, x, 1.4, 3.15); add(g, new THREE.SphereGeometry(0.5, 16, 8, 0, TAU, 0, Math.PI / 2), copper, x, 2.35, 3.15); }
    block(g, 9.4, 0.3, 6.4, wood, 0, 5.4, 0);
    for (let i = 0; i <= 8; i++) block(g, 0.08, 0.9, 0.08, wood, -4.5 + i * 1.125, 5.7, 3.1);
    block(g, 9.2, 0.1, 0.12, wood, 0, 6.6, 3.1);
    for (let i = 0; i < 15; i++) { const t = i / 14; add(g, new THREE.SphereGeometry(0.1, 8, 6), glow(0xffd98a), -4.4 + t * 8.8, 7.3 - Math.sin(((t * 2) % 1) * Math.PI) * 0.45, 3.1); }
    for (const x of [-3.4, 3.4]) { add(g, new THREE.CylinderGeometry(0.45, 0.4, 1, 14), wood, x, 0.5, 5); add(g, new THREE.CylinderGeometry(0.7, 0.7, 0.1, 16), wood, x, 1.05, 5); }
    nameBoard(g, s, 4.6, 0, 4.75, 3.5, '#20302a');
    return { w: 9.4, d: 6.6 };
  },
  /** A busy corner eatery: open counter, steel tables on the pavement, a big painted board. */
  eatery(g, s) {
    const c = new THREE.Color(s.color), w = white(), steel = mat('steel', () => new THREE.MeshStandardMaterial({ color: 0x8c949c, roughness: 0.45, metalness: 0.5 }));
    block(g, 9, 6.6, 6, paint(0xefe0c4), 0, 0, 0);
    block(g, 9.2, 0.35, 6.4, paint(c.getHex()), 0, 3.5, 0);
    block(g, 9.2, 0.4, 6.3, w, 0, 6.6, 0);
    block(g, 8, 2.7, 0.1, glow(0xffd9a0), 0, 0.5, 3.0);
    for (const x of [-4, -1.35, 1.35, 4]) block(g, 0.28, 3.4, 0.4, paint(c.getHex()), x, 0, 3.05);
    block(g, 5, 1.05, 0.7, steel, -1.4, 0, 3.4);
    for (let i = 0; i < 5; i++) add(g, new THREE.CylinderGeometry(0.16, 0.13, 0.26, 10), i % 2 ? w : steel, -3.4 + i, 1.2, 3.5);
    const awn = block(g, 9, 0.1, 1.9, paint(c.clone().lerp(new THREE.Color(0xffffff), 0.2).getHex()), 0, 3.05, 3.9);
    awn.rotation.x = 0.28;
    for (const x of [-3, 0.2, 3.2]) { add(g, new THREE.CylinderGeometry(0.55, 0.55, 0.07, 18), steel, x, 1.12, 5.5); add(g, new THREE.CylinderGeometry(0.06, 0.2, 1.1, 8), steel, x, 0.55, 5.5); add(g, new THREE.CylinderGeometry(0.09, 0.07, 0.2, 8), w, x + 0.2, 1.25, 5.5); }
    nameBoard(g, s, 7.4, 0, 5, 3.3, s.color);
    return { w: 9.4, d: 6.8 };
  },
  /** A gopuram: tier on tier of painted niches, brass pots along the ridge. */
  temple(g, s) {
    const st = granite(), gold = mat('gold', () => new THREE.MeshStandardMaterial({ color: 0xf0b840, metalness: 0.7, roughness: 0.3 })), tints = [0xe8c98c, 0x7fc0c4, 0xe89a7c, 0xe8d79a, 0x9cc28a, 0xe0a0b0];
    block(g, 9, 4.6, 5.6, st);
    archWin(g, 2.4, 3.8, paint(0x2a1d18), 0, 0, 2.83, gold);
    for (const x of [-3.2, 3.2]) column(g, 0.32, 4, st, x, 0, 3.1);
    let y = 4.6;
    for (let t = 0; t < 6; t++) {
      const w = 8.6 - t * 1.05, d = 5.2 - t * 0.55, h = 1.75 - t * 0.1, m = paint(tints[t]);
      block(g, w, h, d, m, 0, y, 0);
      block(g, w + 0.35, 0.2, d + 0.35, white(), 0, y + h - 0.1, 0);
      const n = 7 - t;
      for (let i = 0; i < n; i++) {
        const x = n > 1 ? -w * 0.42 + (i / (n - 1)) * w * 0.84 : 0;
        add(g, new THREE.CapsuleGeometry(0.2, 0.55, 3, 8), paint(tints[(t + i + 2) % 6]), x, y + h * 0.45, d / 2 + 0.12);
        add(g, new THREE.SphereGeometry(0.17, 8, 6), gold, x, y + h * 0.45 + 0.62, d / 2 + 0.12);
      }
      y += h;
    }
    add(g, new THREE.CylinderGeometry(1, 1, 3, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), paint(0xe89a7c), 0, y, 0);
    for (let i = 0; i < 5; i++) { add(g, new THREE.SphereGeometry(0.2, 8, 6), gold, -1.2 + i * 0.6, y + 1.1, 0); add(g, new THREE.ConeGeometry(0.1, 0.5, 8), gold, -1.2 + i * 0.6, y + 1.45, 0); }
    for (const k of [-1, 1]) block(g, 5, 2.8, 0.7, paint(0xd8b48c), k * 7, 0, 0.6);
    nameBoard(g, s, 5.4, -6.6, 2.3, 4.6, '#8a2f1c', true);
    return { w: 19, d: 8 };
  },
  /** The cricket ground: a raked bowl of seats under a white canopy, floodlights over the top. */
  stadium(g, s) {
    const w = white(), seat = [0x2f6fd6, 0xe0b53a, 0xd6423a], N = 13;
    for (let i = 0; i < N; i++) {
      const a = -0.95 + (i / (N - 1)) * 1.9, R = 17, x = Math.sin(a) * R, z = Math.cos(a) * R - 17;
      const bay = new THREE.Group();
      block(bay, 3, 8.4, 0.6, paint(0xd9cdb8));
      for (let k = 0; k < 3; k++) archWin(bay, 1.7, 2, k ? paint(0x4a4a52) : glow(0xffd08a), 0, 0.5 + k * 2.6, 0.32, w);
      for (let k = 0; k < 4; k++) block(bay, 2.9, 0.7, 1, paint(seat[(i + k) % 3], 0.6), 0, 8.2 - k * 0.7, -1 - k);
      const roof = block(bay, 3.1, 0.18, 6, w, 0, 10.6, -2.2);
      roof.rotation.x = 0.14;
      add(bay, new THREE.CylinderGeometry(0.1, 0.1, 3, 6), w, 0, 9.6, 0);
      bay.position.set(x, 0, z);
      bay.rotation.y = a;
      g.add(bay);
    }
    for (const x of [-13, 13]) {
      add(g, new THREE.CylinderGeometry(0.22, 0.5, 21, 8), paint(0x9aa2aa, 0.5), x, 10.5, -9);
      block(g, 5, 3, 0.4, paint(0x5a6068), x, 20, -9);
      for (let i = 0; i < 12; i++) add(g, new THREE.CircleGeometry(0.42, 12), glow(0xfff6dc), x - 1.8 + (i % 4) * 1.2, 20.6 + ((i / 4) | 0) * 0.95, -8.77);
    }
    nameBoard(g, s, 11, 0, 7, 0.75, '#16357a');
    return { w: 30, d: 10 };
  },
};

const lakeMat = () => mat('water', () => {
  const m = new THREE.MeshStandardMaterial({ color: 0x2f6f7a, roughness: 0.09, metalness: 0.45, envMapIntensity: 1.7 });
  patch(m, 'lake', (sh) => {
    sh.uniforms.uClock = CLOCK.time;
    sh.vertexShader = 'varying vec2 vLk;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLk = position.xz;');
    sh.fragmentShader = 'varying vec2 vLk; uniform float uClock;\n' + NOISE + CAUSTIC + sh.fragmentShader
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float t = uClock; vec2 p = vLk * vec2(1.6, 1.1); float e = 0.1;
          #define LK(q) (rNoise(q + vec2(t * 0.5, t * 0.3)) * 0.65 + rNoise(q * 2.7 - vec2(t * 0.7, -t * 0.4)) * 0.35)
          float h = LK(p); vec2 g = vec2(LK(p + vec2(e, 0.0)) - h, LK(p + vec2(0.0, e)) - h) / e * 0.13 / (1.0 + length(vViewPosition) * 0.03);
          normal = normalize(normal + (viewMatrix * vec4(-g.x, 0.0, -g.y, 0.0)).xyz); }`)
      .replace('#include <opaque_fragment>', `outgoingLight += vec3(0.32, 0.5, 0.42) * caustic(vLk * 1.1, uClock) * smoothstep(8.0, 0.0, 17.0 - vLk.x) * 0.35;
        #include <opaque_fragment>`);
  });
  return m;
});
/** Water with the sky in it, a stone bund and railing, rain trees behind, and boats going round. */
function lake(g: THREE.Group, s: Sight): { animate: (t: number) => void } {
  const L = 38, D = 34, st = granite();
  const water = add(g, new THREE.PlaneGeometry(D, L).rotateX(-Math.PI / 2), lakeMat(), -D / 2, 0.42, 0);
  water.userData.keep = water.userData.noShadow = true;
  block(g, 0.7, 0.55, L + 1, st, 0, 0, 0);
  for (const z of [-L / 2, L / 2]) block(g, D, 0.55, 0.7, st, -D / 2, 0, z);
  const rail = paint(0x2d5a4a, 0.5);
  for (let i = 0; i <= 19; i++) add(g, new THREE.CylinderGeometry(0.05, 0.05, 0.9, 6), rail, 0.1, 1.0, -L / 2 + i * 2);
  for (const y of [1.1, 1.42]) block(g, 0.07, 0.07, L, rail, 0.1, y, 0);
  for (let i = 0; i < 9; i++) tree(g, rand(8, 12), -D - rand(0, 4), -L / 2 + i * 4.8);
  for (let i = 0; i < 4; i++) tree(g, rand(7, 10), -9 - i * 6.5, -L / 2 - 2.5);
  // Lotus pads near the bund.
  for (let i = 0; i < 26; i++) add(g, new THREE.CircleGeometry(rand(0.3, 0.6), 10).rotateX(-Math.PI / 2), paint(0x3f7f3a), -rand(1.2, 5), 0.46, rand(-17, 4));
  for (let i = 0; i < 7; i++) add(g, new THREE.ConeGeometry(0.2, 0.4, 7), paint(0xf4a0c0), -rand(1.4, 4.6), 0.6, rand(-16, 3));
  const front = new THREE.Group();
  nameBoard(front, s, 7, 0, 3.3, 0, '#14506b', true);
  front.position.set(-3.4, 0.4, L / 2 + 0.8);
  front.rotation.y = 0.3;
  g.add(front);
  bake(g);
  const boats = [0xe8483a, 0xf2c02e, 0x3a8fd6].map((c, i) => {
    const b = new THREE.Group();
    const hull = new THREE.SphereGeometry(1, 14, 8, 0, TAU, Math.PI / 2, Math.PI / 2).scale(0.75, 0.55, 1.5);
    add(b, hull, paint(c, 0.4), 0, 0.5, 0);
    add(b, new THREE.CylinderGeometry(0.98, 0.98, 0.08, 16).scale(0.77, 1, 1.53), white(), 0, 0.5, 0);
    for (const x of [-0.5, 0.5]) for (const z of [-0.6, 0.6]) add(b, new THREE.CylinderGeometry(0.03, 0.03, 1.1, 5), white(), x, 1.05, z);
    block(b, 1.3, 0.08, 1.7, paint(c, 0.4), 0, 1.6, 0);
    g.add(bake(b));
    return { b, i };
  });
  return {
    animate: (t) => {
      for (const { b, i } of boats) {
        const a = t * (0.1 + i * 0.03) + i * 2.1;
        b.position.set(-7.5 - i * 3.5 + Math.cos(a) * 4, 0.4 + Math.sin(t * 1.4 + i) * 0.04, Math.sin(a) * (9 + i * 2));
        b.rotation.y = -a;
      }
    },
  };
}

/** A station on the Metro viaduct beside the road (x = the line's middle, measured from the road). */
function metro(g: THREE.Group, s: Sight, line: number) {
  const con = paint(0xcfc8bc), purple = paint(0x7b3fa0, 0.5), w = white(), L = 26;
  for (const k of [-1, 1]) {
    block(g, 2.2, 0.5, L, con, line + k * 3.6, 9.6, 0);
    block(g, 0.15, 1.1, L, glassPanel(), line + k * 4.6, 10.1, 0);
    for (let i = 0; i < 6; i++) block(g, 0.25, 5, 0.25, w, line + k * 4.5, 10, -L / 2 + 1 + i * 4.8);
  }
  add(g, new THREE.CylinderGeometry(5.4, 5.4, L, 20, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).scale(1, 0.42, 1), mat('roof', () => new THREE.MeshStandardMaterial({ color: 0xe9ecee, roughness: 0.4, metalness: 0.4, side: THREE.DoubleSide })), line, 14.9, 0);
  block(g, 0.2, 0.9, L, purple, line - 4.8, 9.2, 0);
  for (const z of [-9, 0, 9]) block(g, 7, 0.9, 1.4, con, line, 8.4, z);
  // Stairs down to the pavement.
  for (let i = 0; i < 14; i++) block(g, 2, 0.3, 0.75, con, line - 5.8, i * 0.68, 10 - i * 0.75);
  const end = new THREE.Group();
  nameBoard(end, s, 8, 0, 0, 0, '#6a2f92');
  end.position.set(line - 0.6, 14.4, L / 2 + 0.2);
  g.add(end);
  const sideSign = new THREE.Group();
  nameBoard(sideSign, s, 7, 0, 0, 0, '#6a2f92');
  sideSign.position.set(line - 5.1, 12.2, 4);
  sideSign.rotation.y = -0.9;
  g.add(sideSign);
}
const glassPanel = () => mat('panel', () => new THREE.MeshStandardMaterial({ color: 0x9fc4cc, roughness: 0.1, metalness: 0.4 }));

/** Deep or tall things stand on the left: the Metro viaduct runs along the right. */
export const sightSide = (s: Sight): -1 | 1 | 0 => (s.kind === 'metro' ? 1 : s.kind === 'pub' || s.kind === 'eatery' ? 0 : -1);
export const sightLen = (s: Sight) => ({ lake: 42, metro: 28, vidhana: 30, stadium: 28, glasshouse: 24, library: 22, mall: 22, tower: 20, office: 20, temple: 18, park: 24, pub: 12, eatery: 12 })[s.kind];

/** Open ground kept clear in front, so the big ones are seen from down the road. */
export const sightFront = (s: Sight) => (s.kind === 'pub' || s.kind === 'eatery' || s.kind === 'metro' ? 0 : s.kind === 'lake' ? 12 : 26);

/** Builds a sight standing beside the road, front corner clear of the pavement. */
export function buildSight(s: Sight, side: -1 | 1, roadW: number): { group: THREE.Group; animate?: (t: number) => void } {
  const out = new THREE.Group();
  if (s.kind === 'lake') {
    const { animate } = lake(out, s);
    out.position.x = -(roadW / 2 + 3);
    return { group: out, animate };
  }
  if (s.kind === 'metro') {
    metro(out, s, roadW / 2 + 13);
    bake(out);
    return { group: out };
  }
  const g = new THREE.Group(), { w, d } = BUILD[s.kind]!(g, s), big = w > 12, turn = big ? 0.8 : 0.5, k = w > 21 ? 0.82 : 1;
  g.scale.setScalar(k);
  g.rotation.y = -side * turn;
  g.position.x = side * (roadW / 2 + (big ? 2.4 : 2.6) + ((w / 2) * Math.cos(turn) + (d / 2) * Math.sin(turn)) * k);
  if (big) for (const [x, z] of [[-w / 2 - 2, 3], [w / 2 + 2, -3], [-w / 2 - 3, -5]]) tree(g, rand(6, 9), x, z);
  out.add(g);
  bake(out);
  return { group: out };
}
