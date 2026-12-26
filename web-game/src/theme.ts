/**
 * Worlds: the same run (rules, money, lessons) in three places. Picked on the start poster and
 * kept per player; `?world=forest|desert|city` overrides it (handy for tests and shared links).
 */
export type WorldName = 'city' | 'forest' | 'desert';

export const WORLDS: { id: WorldName; label: string; emoji: string }[] = [
  { id: 'city', label: 'City', emoji: '🏙️' },
  { id: 'forest', label: 'Forest', emoji: '🌲' },
  { id: 'desert', label: 'Desert', emoji: '🏜️' },
];

function readWorld(): WorldName {
  const ok = (v: string | null): v is WorldName => v === 'city' || v === 'forest' || v === 'desert';
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('world') : null;
  if (ok(q)) return q;
  try {
    const v = localStorage.getItem('btm-world');
    if (ok(v)) return v;
  } catch {
    /* private mode: default */
  }
  return 'city';
}

export const WORLD: WorldName = readWorld();

/** Saves the choice and reloads into it (the scene is built once, at load), skipping the film. */
export function switchWorld(w: WorldName) {
  try {
    localStorage.setItem('btm-world', w);
    sessionStorage.setItem('btm-skip-story', '1');
  } catch {
    /* ignore */
  }
  const u = new URL(location.href);
  u.searchParams.delete('world');
  location.href = u.toString();
}

/** Each world's colours: sky, haze, light, ground, and the grade's split tone. */
export interface Palette {
  skyTop: string;
  skyMid: string;
  skyLow: string;
  fog: number;
  fogNear: number;
  fogFar: number;
  hemiSky: number;
  hemiGround: number;
  hemi: number;
  sun: number;
  sunI: number;
  fill: number;
  ground: number;
  /** What you see down in the jump's gap, far below. */
  deep: [number, number, number];
  /** Grade: highlight and shadow tints, and how much heat shimmer. */
  warm: [number, number, number];
  cool: [number, number, number];
  haze: number;
  exposure: number;
  cloud: string;
}

export const PALETTES: Record<WorldName, Palette> = {
  city: {
    skyTop: '#5b3f8c', skyMid: '#f08a7e', skyLow: '#ffd39a', fog: 0xf6b48f, fogNear: 55, fogFar: 190,
    hemiSky: 0xfff0de, hemiGround: 0x8a6a72, hemi: 1.6, sun: 0xffc48a, sunI: 2.6, fill: 0xffd9c2, ground: 0xa9c47c,
    deep: [0.56, 0.47, 0.62], warm: [1.06, 1.0, 0.9], cool: [0.95, 0.9, 1.07], haze: 0, exposure: 1.08, cloud: 'rgba(255,236,222,0.95)',
  },
  // Late afternoon in an old forest: gold light through a green-blue haze, cool mossy shadows.
  forest: {
    skyTop: '#2f6f86', skyMid: '#9fd1b8', skyLow: '#ffe1a0', fog: 0x9cc7a9, fogNear: 30, fogFar: 150,
    hemiSky: 0xe9f7dc, hemiGround: 0x3e5a3a, hemi: 1.45, sun: 0xffd08a, sunI: 2.9, fill: 0xd6f0d0, ground: 0x5f8f4a,
    deep: [0.33, 0.5, 0.46], warm: [1.05, 1.02, 0.88], cool: [0.9, 1.0, 1.02], haze: 0, exposure: 1.04, cloud: 'rgba(240,250,235,0.9)',
  },
  // A vast sand sea at golden hour: deep blue zenith, a pale hot horizon, long warm shadows.
  desert: {
    skyTop: '#2c5e9e', skyMid: '#c9d9e0', skyLow: '#ffd9a6', fog: 0xeccb98, fogNear: 45, fogFar: 210,
    hemiSky: 0xfff3dc, hemiGround: 0xb47a4a, hemi: 1.55, sun: 0xffc98a, sunI: 3.1, fill: 0xffe0c0, ground: 0xe2b47a,
    deep: [0.62, 0.38, 0.26], warm: [1.07, 1.0, 0.88], cool: [0.97, 0.93, 1.02], haze: 0.6, exposure: 1.06, cloud: 'rgba(255,244,228,0.75)',
  },
};

export const PAL = PALETTES[WORLD];

/** Level banners and gates: each world names its stretches. */
export const WORLD_DISTRICTS: Record<WorldName, { name: string; emoji: string; color: string }[] | null> = {
  city: null, // the city keeps its own districts (landmarks.ts)
  forest: [
    { name: 'SEEDLING TRAIL', emoji: '🌱', color: '#a7f3d0' },
    { name: 'TALLWOOD GROVE', emoji: '🌲', color: '#f6c94c' },
    { name: 'CANOPY HEIGHTS', emoji: '🍃', color: '#9fe0ff' },
  ],
  desert: [
    { name: 'DRY DUNES', emoji: '🏜️', color: '#f6c94c' },
    { name: 'MIRAGE FLATS', emoji: '🌵', color: '#ffb48a' },
    { name: 'WORM SEA', emoji: '🪱', color: '#ffd9a6' },
  ],
};
