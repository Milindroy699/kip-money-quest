/**
 * Beat The Melt: the rules, with no rendering. A 60-second run down a three-lane market road.
 * Coins go in your pocket (idle money). Idle money slowly melts (inflation). INVEST gates bank
 * the pocket, where it compounds. SALE stalls and scooters cost you coins and let The Melt
 * catch up; FEE bars can be jumped. The Melt catches you if the gap closes.
 */
export type Lane = -1 | 0 | 1;
export type Kind = 'chasm' | 'break' | 'coin' | 'gate' | 'sale' | 'fee' | 'scooter' | 'magnet' | 'shield' | 'sip';
export type Booster = 'magnet' | 'shield' | 'sip';

export interface Ent {
  id: number;
  kind: Kind;
  lane: Lane;
  /** Distance ahead of Kip along the road (metres); negative once passed. */
  z: number;
  done: boolean;
  /** Traffic drives the same way as you, a little slower, so you catch it up. */
  speed?: number;
  /** Traffic: how fast it is going right now (m/s); it brakes and pulls away, never jumps or reverses. */
  v?: number;
  /** Traffic: slowing down or held (0 to 1), for the brake lights and the nose dip. */
  brake?: number;
  /** Where it is across the road right now, in lanes (traffic glides between lanes; hits use this, not `lane`). */
  x?: number;
  /** How far it reaches ahead of its back end (metres), measured from its model. */
  len?: number;
  /** Kip is already jumping over it. */
  hopped?: boolean;
  /** Traffic that rolled into a break in the path. */
  dropped?: boolean;
  /** A visual variant (colour etc.). */
  variant: number;
  /** INVEST gates: which investment this gate is. */
  asset?: Asset;
}

export type EvKind = 'aifMin' | 'fno' | 'leap' | 'fell' | 'levelUp' | 'combo' | 'burst' | 'coin' | 'bank' | 'sale' | 'fee' | 'scooter' | 'jump' | 'lane' | 'caught' | 'finished' | 'booster' | 'blocked' | 'autoBank' | 'spot';
export interface Ev {
  kind: EvKind;
  amount?: number;
  booster?: Booster;
  /** Which investment a bank went into. */
  asset?: Asset;
  /** F&O: did the bet win? */
  win?: boolean;
}

/**
 * INVEST gates come in kinds, each behaving like the real thing (rates exaggerated for a 60 s
 * game). New kinds unlock level by level, so the ideas arrive one at a time.
 *   rate: growth per second · vol: how much the value wobbles (stocks) · min: pocket needed to enter.
 */
export type Asset = 'fd' | 'mf' | 'bond' | 'equity' | 'reit' | 'fno' | 'aif';
export const ASSETS: Record<Asset, { label: string; rate: number; vol: number; min: number }> = {
  fd: { label: 'BANK FD', rate: 0.003, vol: 0, min: 0 },
  mf: { label: 'MUTUAL FUND', rate: 0.0055, vol: 0, min: 0 },
  bond: { label: 'BONDS', rate: 0.0038, vol: 0, min: 0 },
  equity: { label: 'STOCKS', rate: 0.0075, vol: 0.025, min: 0 },
  reit: { label: 'REIT', rate: 0.005, vol: 0.004, min: 0 },
  fno: { label: 'F&O', rate: 0, vol: 0, min: 0 },
  aif: { label: 'AIF', rate: 0.01, vol: 0.01, min: 100 },
};
export const assetsFor = (level: number): Asset[] =>
  level <= 1 ? ['fd', 'mf'] : level === 2 ? ['fd', 'mf', 'bond', 'equity'] : level === 3 ? ['fd', 'mf', 'bond', 'equity', 'reit', 'fno'] : ['fd', 'mf', 'bond', 'equity', 'reit', 'fno', 'aif'];
/** F&O: roughly 3 in 10 bets win (SEBI found ~9 in 10 individual F&O traders lose money over a year). */
export const FNO_WIN = 0.3;

/** How long each booster lasts (seconds); the shield lasts until it blocks a hit. */
export const BOOSTER_TIME: Record<Booster, number> = { magnet: 7, shield: 12, sip: 8 };

/**
 * First-run walkthrough: the first time each kind of thing comes up, the run eases to a stop and
 * says what it is, good or bad, and the move for it.
 */
export type Spot = 'coin' | 'gate' | 'sale' | 'fee' | 'scooter' | 'booster';
export const SPOTS: Record<Spot, { good: boolean; title: string; line: string; move: string }> = {
  coin: { good: true, title: 'Coins', line: 'Your money. Grab as many as you can.', move: 'Swipe ← → to grab' },
  gate: { good: true, title: 'INVEST gate', line: 'Bank your coins here. Banked money grows and The Melt can’t touch it.', move: 'Run through it' },
  sale: { good: false, title: 'SALE stall', line: 'Impulse buys. They grab your idle coins.', move: 'Swerve to another lane' },
  fee: { good: false, title: 'FEE bar', line: 'Fees quietly nibble your money.', move: 'Swipe ↑ to jump it' },
  scooter: { good: false, title: 'Traffic', line: 'Crash and you drop coins, and The Melt catches up.', move: 'Swerve, or swipe ↑ to jump bikes and cars' },
  booster: { good: true, title: 'Boosters', line: '🧲 pulls in coins · 🛡️ FD Shield blocks one hit · 🔁 SIP banks for you.', move: 'Grab them!' },
};
/** How close (metres) a new kind of thing gets before the walkthrough stops on it. */
export const SPOT_Z = 13;

export const LANE_W = 2.4;
/** Traffic models by variant; the small ones can be jumped, buses and autos can't. */
export const VEHICLES = ['taxi', 'car', 'auto', 'rider', 'rider', 'car', 'taxi', 'bus'] as const;
export const JUMPABLE = new Set<string>(['taxi', 'car', 'rider', 'bike']);
export const DURATION = 60;
/** Metres of road per level; each level ends at a broken flyover (the Emergency Fund Jump). */
export const LEVEL_LEN = 440;
/** Banked savings needed to clear the jump at the end of level n. */
/** Savings needed this stage (banked since the last jump) to clear its jump. */
export const jumpNeed = (level: number) => Math.round((220 * Math.pow(1 + 0.3 * (level - 1), 1.3)) / 10) * 10;
export const COIN_VALUE = 5;
/** Share of idle (pocket) money The Melt eats per second. */
export const MELT_RATE = 0.045;
/** Banked money's growth per second (compounding, exaggerated for a 60 s game). */
export const GROWTH_RATE = 0.004;
export const JUMP_TIME = 0.62;
export const LEAP_TIME = 1.5;
export const JUMP_HEIGHT = 1.5;
/** The temple path (forest) has breaks right across it: a normal jump clears one, missing it costs a hidden fee. */
export const BREAK_LEN = 3.8;
/** Where breaks fall in each level (metres in). Level 1 waits until FEE bars have taught the jump; the covered stretch stays whole. */
const breakSpots = (li: number) => (li === 0 ? [225, 315] : li % 3 === 1 ? [70, 285] : [80, 180, 300]);
const nextBreak = (from: number) => {
  for (let li = Math.floor(from / LEVEL_LEN); ; li++) for (const d of breakSpots(li)) if (li * LEVEL_LEN + d > from) return li * LEVEL_LEN + d;
};
const VIEW = 130;

export interface State {
  time: number;
  speed: number;
  distance: number;
  lane: Lane;
  laneX: number;
  /** Sideways speed (lanes/s): Kip pushes off, accelerates, then brakes into the new lane. */
  laneV: number;
  jumpT: number;
  pocket: number;
  banked: number;
  /** The banked money, split by investment kind (banked is their sum). */
  holdings: Partial<Record<Asset, number>>;
  /** A second random stream for market moves, so the road layout stays the same. */
  rng2: () => number;
  /** What went into each investment (before growth), for the end-of-run report. */
  invested: Partial<Record<Asset, number>>;
  /** Money lost to each leak this run, for the end-of-run report. */
  lost: { fee: number; sale: number; scooter: number; fno: number };
  /** 0 = caught, 1 = far ahead. */
  gap: number;
  coins: number;
  melted: number;
  hits: number;
  banks: number;
  over: boolean;
  outcome: 'finished' | 'caught' | 'fell' | null;
  level: number;
  /** Banked since the last jump (what the next jump checks). */
  levelSaved: number;
  /** Coins in a row without a hit: drives the 2X/3X multiplier. */
  streak: number;
  ents: Ent[];
  nextRowAt: number;
  nextGateAt: number;
  /** The next break in the path (Infinity where the world has none). */
  nextBreakAt: number;
  nextId: number;
  events: Ev[];
  rng: () => number;
  /** Seconds of hurt flash left (for the renderer). */
  hurtT: number;
  /** Seconds of stumble left after a hit: Kip loses his speed, then finds his feet. */
  stunT: number;
  /** The current jump is the big Emergency Fund leap. */
  leap: boolean;
  /** The next gap in the road (distance from the start), and the lane traffic keeps clear for Kip's run-up. */
  openAt: number;
  openLane: Lane;
  /** Booster time left, in seconds (shield: > 0 while held). */
  boost: Record<Booster, number>;
  autoBankT: number;
  /** Boost meter 0–1 (fills as you bank) and burst time left. */
  boostMeter: number;
  burstT: number;
  /** Walkthrough: on, what it's paused on, and what's been explained. */
  walkthrough: boolean;
  spot: { id: number; spot: Spot } | null;
  spotsSeen: Spot[];
  /** Eases to 0 during a walkthrough pause. */
  timeScale: number;
}

/** mulberry32: small, fast, seedable. */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Today's track number (India time), so everyone plays the same road each day. */
export function dailySeed(now = new Date()): number {
  const ist = new Date(now.getTime() + 5.5 * 3600 * 1000);
  return ist.getUTCFullYear() * 10000 + (ist.getUTCMonth() + 1) * 100 + ist.getUTCDate();
}

export function createGame(seed: number, walkthrough = false, breaks = false): State {
  const s: State = {
    time: 0,
    speed: 16,
    distance: 0,
    lane: 0,
    laneX: 0,
    laneV: 0,
    jumpT: 0,
    pocket: 0,
    banked: 0,
    gap: 0.62,
    coins: 0,
    melted: 0,
    hits: 0,
    banks: 0,
    over: false,
    outcome: null,
    level: 1,
    levelSaved: 0,
    streak: 0,
    ents: [],
    nextRowAt: 14,
    nextGateAt: 52,
    nextBreakAt: breaks ? nextBreak(0) : Infinity,
    nextId: 1,
    events: [],
    rng: createRng(seed),
    rng2: createRng(seed ^ 0x5bd1e995),
    holdings: {},
    invested: {},
    lost: { fee: 0, sale: 0, scooter: 0, fno: 0 },
    hurtT: 0,
    stunT: 0,
    leap: false,
    openAt: 0,
    openLane: 0,
    boost: { magnet: 0, shield: 0, sip: 0 },
    autoBankT: 0,
    boostMeter: 0.35,
    burstT: 0,
    walkthrough: false,
    spot: null,
    spotsSeen: [],
    timeScale: 1,
  };
  s.walkthrough = walkthrough;
  while (s.nextRowAt < VIEW) spawnRow(s);
  return s;
}

export function input(s: State, dir: 'left' | 'right' | 'jump') {
  if (s.over) return;
  if (dir === 'jump') {
    if (s.jumpT <= 0) {
      s.jumpT = JUMP_TIME;
      s.events.push({ kind: 'jump' });
    }
    return;
  }
  const next = Math.max(-1, Math.min(1, s.lane + (dir === 'left' ? -1 : 1))) as Lane;
  if (next !== s.lane) {
    s.lane = next;
    s.events.push({ kind: 'lane' });
  }
}

export function jumpHeight(s: State): number {
  if (s.jumpT <= 0) {
    s.leap = false;
    return 0;
  }
  const total = s.leap ? LEAP_TIME : JUMP_TIME;
  const p = 1 - s.jumpT / total;
  // Hang time: a flatter top than a parabola (1 - |2p-1|^3), so Kip floats at the peak, then
  // drops quicker into the landing. Same take-off and landing beats as before.
  return (s.leap ? 4.2 : JUMP_HEIGHT) * (1 - Math.abs(2 * p - 1) ** 3);
}

const add = (s: State, kind: Kind, lane: Lane, z: number, extra: Partial<Ent> = {}) => {
  const variant = Math.floor(s.rng() * 8);
  // A gate's kind comes from its variant (no extra random draw, so the daily road stays the same).
  const asset = kind === 'gate' ? (() => { const a = assetsFor(s.level); return a[variant % a.length]; })() : undefined;
  s.ents.push({ id: s.nextId++, kind, lane, z, done: false, variant, ...(asset ? { asset } : {}), ...extra });
};
const holdingsTotal = (s: State) => Object.values(s.holdings).reduce((a, v) => a + (v ?? 0), 0);

/** Lays out the next row of the road at s.nextRowAt (distance ahead of the start). */
function spawnRow(s: State) {
  const at = s.nextRowAt - s.distance;
  const r = s.rng;
  const lane = (Math.floor(r() * 3) - 1) as Lane;
  const progress = difficulty(s);
  // The Emergency Fund Jump at the end of each level: a clear run-up, then the broken flyover.
  const levelEnd = Math.ceil(s.nextRowAt / LEVEL_LEN) * LEVEL_LEN;
  if (levelEnd - s.nextRowAt < 34) {
    if (!s.ents.some((e) => e.kind === 'chasm' && Math.abs(e.z + s.distance - levelEnd) < 1)) add(s, 'chasm', 0, levelEnd - s.distance);
    // Coins and a last INVEST gate just before the run-up, to top up savings.
    s.nextRowAt = levelEnd + 18;
    return;
  }
  if (levelEnd - s.nextRowAt < 70 && levelEnd - s.nextRowAt >= 34 && !s.ents.some((e) => e.kind === 'gate' && Math.abs(e.z + s.distance - (levelEnd - 40)) < 3)) {
    add(s, 'gate', lane, levelEnd - 40 - s.distance);
    s.openAt = levelEnd;
    s.openLane = lane; // through the last gate and straight on to the jump
    for (let i = 1; i <= 4; i++) add(s, 'coin', lane, levelEnd - 40 - s.distance - i * 2.6);
  }

  // Keep the level's last INVEST gate clear: nothing bad within 10 m of it.
  if (Math.abs(s.nextRowAt - (levelEnd - 40)) < 10) {
    s.nextRowAt = levelEnd - 40 + 10;
    return;
  }
  if (s.nextRowAt >= s.nextBreakAt) {
    // A break right across the path. Kip can't jump again in mid-air, so it stands a full jump clear
    // of whatever came before and after it, with coins leading up to it.
    const hop = (17 + 16 * progress) * JUMP_TIME, pos = s.nextRowAt + hop + 6;
    s.nextBreakAt = nextBreak(pos + 40);
    if (levelEnd - pos > 85) {
      for (let i = 0; i < 4; i++) add(s, 'coin', lane, pos - 5 - i * 2.4 - s.distance);
      add(s, 'break', 0, pos - s.distance);
      s.nextRowAt = pos + BREAK_LEN + Math.max(9, hop);
      return;
    }
  }
  if (s.nextRowAt >= s.nextGateAt) {
    // An INVEST gate, with a short trail of coins leading into it.
    add(s, 'gate', lane, at);
    for (let i = 1; i <= 3; i++) add(s, 'coin', lane, at - i * 2.6);
    s.nextGateAt += 62 + r() * 26;
    s.nextRowAt += 16;
    return;
  }

  // A gentle first stretch: level 1 starts with only coins and INVEST gates, then brings in one
  // thing at a time (FEE bars, then SALE traps, then traffic, then two-lane blocks).
  const intro = s.level === 1 ? s.nextRowAt : Infinity;
  if (intro < 110) {
    const n = 4 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) add(s, 'coin', lane, at + i * 2.4);
    s.nextRowAt += n * 2.4 + 7;
    return;
  }
  if (r() < 0.5 - progress * 0.1) {
    // A line of coins in one lane (sometimes arcing over a FEE bar).
    const n = 4 + Math.floor(r() * 3);
    const withFee = r() < 0.3 && s.nextRowAt + n * 2.4 + 14 < s.nextGateAt; // no fee right before a gate
    for (let i = 0; i < n; i++) add(s, 'coin', lane, at + i * 2.4);
    if (withFee) add(s, 'fee', lane, at + n * 2.4 + 2);
    else if (intro > 150 && s.nextRowAt + n * 2.4 + 14 < s.nextGateAt && r() < 0.22) add(s, (['magnet', 'shield', 'sip'] as Kind[])[Math.floor(r() * 3)], lane, at + n * 2.4 + 2.4);
    s.nextRowAt += n * 2.4 + (withFee ? 8 : 6);
    return;
  }

  // Right before a gate, only coins (good and bad things keep their distance).
  if (s.nextGateAt - s.nextRowAt < 14) {
    for (let i = 0; i < 3; i++) add(s, 'coin', lane, at + i * 2.4);
    s.nextRowAt = s.nextGateAt;
    return;
  }
  // Obstacles: one or two lanes blocked, never all three.
  // Half of all obstacles are traffic: the road should feel busy, like a real Bengaluru street.
  const kinds: Kind[] = intro < 190 ? ['fee'] : intro < 270 ? ['fee', 'sale'] : ['sale', 'fee', 'scooter', 'scooter'];
  const k1 = kinds[Math.floor(r() * kinds.length)];
  add(s, k1, lane, at, k1 === 'scooter' ? { speed: 5 + r() * 3 } : {});
  if (intro > 300 && r() < 0.35 + progress * 0.35) {
    const other = ([-1, 0, 1] as Lane[]).filter((l) => l !== lane);
    const l2 = other[Math.floor(r() * 2)];
    const k2 = kinds[Math.floor(r() * kinds.length)];
    add(s, k2, l2, at + (r() < 0.5 ? 0 : 5), k2 === 'scooter' ? { speed: 5 + r() * 3 } : {});
    // A coin or two in the free lane as a reward for reading the road.
    const free = ([-1, 0, 1] as Lane[]).find((l) => l !== lane && l !== l2)!;
    add(s, 'coin', free, at);
    add(s, 'coin', free, at + 2.4);
  }
  s.nextRowAt += 12 + r() * 6 - progress * 4;
}

/** How long a stumble lasts (s). */
export const STUN = 0.75;

function hit(s: State, kind: 'sale' | 'scooter' | 'fee') {
  if (s.boost.shield > 0) {
    s.boost.shield = 0;
    s.hurtT = 0.2;
    s.events.push({ kind: 'blocked' });
    return;
  }
  const share = kind === 'sale' ? 0.35 : kind === 'scooter' ? 0.3 : 0.2;
  const lost = Math.max(s.pocket * share, kind === 'fee' ? 3 : 4);
  const taken = Math.min(lost, s.pocket);
  s.pocket -= taken;
  s.lost[kind] += taken;
  s.gap -= kind === 'fee' ? 0.1 : 0.17;
  s.hits++;
  s.streak = 0;
  s.hurtT = 0.6;
  s.stunT = kind === 'fee' ? STUN * 0.6 : STUN;
  s.burstT = 0; // a crash ends a boost
  s.events.push({ kind, amount: Math.round(taken) });
}

/** Traffic stops with its nose this far short of the gap (m), under the warning board. */
export const STOP_LINE = 7.6;
const reach = (e: Ent) => (e.speed ? (e.len ?? 2.5) + 0.3 : 0.5);

/**
 * Traffic drives like traffic: it keeps its distance, changes lane when something is in the way, and
 * brakes to a stop at the line before a gap in the road (only Kip can jump). Stopped vehicles queue
 * in two lanes; the lane with the last INVEST gate stays open, so there is always a clear run-up.
 */
function drive(s: State, dt: number) {
  for (const e of s.ents) {
    if (!e.speed || e.done) continue;
    e.x ??= e.lane;
    e.v ??= e.speed;
    const nose = e.z + reach(e);
    const edge = Math.ceil((s.distance + e.z + 0.01) / LEVEL_LEN) * LEVEL_LEN - s.distance;
    const open = Math.abs(edge + s.distance - s.openAt) < 1 ? s.openLane : null;
    const inLane = (o: Ent, lane: number) => o !== e && !o.done && o.kind !== 'coin' && o.kind !== 'chasm' && o.kind !== 'break' && (o.lane === lane || Math.abs((o.x ?? o.lane) - lane) < 0.6);
    const next = (lane: number) => s.ents.reduce<Ent | null>((a, o) => (inLane(o, lane) && o.z > e.z && (!a || o.z < a.z) ? o : a), null);
    /** How fast it may go and still stop (or match speed) behind o. */
    const behind = (o: Ent | null) => {
      if (!o) return Infinity;
      const d = Math.max(0, o.speed ? o.z - nose - 1 : Math.min(o.z - nose - 1.5, o.z - 7 - e.z));
      const ov = o.v ?? 0;
      return Math.min(Math.sqrt(9 * d + ov * ov), ov + d / 0.6);
    };
    // Change lane: out of the open lane before a gap, or round whatever is in the way.
    const beside = ([e.lane - 1, e.lane + 1] as Lane[]).filter((l) => l >= -1 && l <= 1 && l !== open);
    const settled = Math.abs(e.lane - e.x) < 0.05;
    const ahead = next(e.lane);
    if (settled && e.v > 1.5 && e.z > 8 && (e.lane === open || (ahead && ahead.z < e.z + 9))) {
      const busy = (l: number, back: number, front: number) => s.ents.some((o) => inLane(o, l) && o.kind !== 'gate' && o.z + reach(o) > e.z - back && o.z < nose + front);
      // Never box Kip in: pulling out beside something must leave the third lane clear.
      const free = beside.find((l) => !s.ents.some((o) => inLane(o, l) && o.z + reach(o) > e.z - 2 && o.z < nose + (o.speed ? 2 : 8))
        && (e.lane === open || !([-1, 0, 1] as Lane[]).some((k) => k !== l && k !== e.lane && busy(k, 6, 9))));
      if (free !== undefined) e.lane = free;
    }
    let want = Math.min(e.speed, behind(next(e.lane)));
    // Still in the open lane: fall in behind the shorter queue next door.
    if (e.lane === open && beside.length) want = Math.min(want, Math.max(...beside.map((l) => behind(next(l)))));
    const d = Math.max(0, edge - STOP_LINE - nose);
    want = Math.min(want, Math.sqrt(9 * d), d / 0.6);
    const dv = Math.max(-14 * dt, Math.min(4 * dt, want - e.v));
    e.v = Math.max(0, e.v + dv);
    if (e.v < 0.05 && want < 0.05) e.v = 0;
    const slowing = dv < -1.5 * dt || e.v < 0.4 ? 1 : 0;
    e.brake = (e.brake ?? 0) + (slowing - (e.brake ?? 0)) * Math.min(1, dt * 10);
    // Hits follow the vehicle you can see: it takes a moment to change lanes, and it can't slide sideways when stopped.
    const off = e.lane - e.x;
    e.x += Math.sign(off) * Math.min(Math.abs(off), Math.min(2.2, e.v * 0.5) * dt);
  }
}

export function step(s: State, dtRaw: number) {
  if (s.over) return;
  const real = Math.min(dtRaw, 0.05);
  updateSpot(s);
  const target = s.spot ? 0 : 1;
  s.timeScale += (target - s.timeScale) * Math.min(1, real * 7);
  if (Math.abs(target - s.timeScale) < 0.02) s.timeScale = target;
  const dt = real * s.timeScale;
  if (dt <= 0) return;
  s.time += dt;
  const progress = difficulty(s);
  s.burstT = Math.max(0, s.burstT - dt);
  s.speed = 16 + 16 * progress + (s.burstT > 0 ? 12 : 0);
  if (s.stunT > 0) {
    // Stopped dead by the bump, then back up to speed.
    const k = 1 - s.stunT / STUN;
    s.speed *= 0.1 + 0.9 * k * k;
    s.stunT = Math.max(0, s.stunT - dt);
  }
  if (s.burstT > 0) s.gap += 0.05 * dt;
  const move = s.speed * dt;
  s.distance += move;
  s.jumpT = Math.max(0, s.jumpT - dt);
  s.hurtT = Math.max(0, s.hurtT - dt);
  // Critically damped lane change: a push-off, a peak sideways speed mid-way and a brake into
  // the lane, no instant start or dead stop and no overshoot. Settles in ~0.2 s (was 0.11 s linear).
  {
    // Solved exactly (not stepped), so it is stable and identical at any frame rate.
    const w = 30, e = s.laneX - s.lane, c = s.laneV + w * e, k = Math.exp(-w * dt);
    s.laneX = s.lane + (e + c * dt) * k;
    s.laneV = (s.laneV - w * c * dt) * k;
    if (Math.abs(s.lane - s.laneX) < 0.002 && Math.abs(s.laneV) < 0.05) { s.laneX = s.lane; s.laneV = 0; }
  }

  // Inflation: idle money melts; banked money compounds.
  const melt = s.pocket * MELT_RATE * dt;
  s.pocket -= melt;
  s.melted += melt;
  // Each investment grows at its own pace; stocks (and a little REIT/AIF) wobble up and down.
  for (const k of Object.keys(s.holdings) as Asset[]) {
    const a = ASSETS[k], v = s.holdings[k] ?? 0;
    if (!v) continue;
    const shock = a.vol ? (s.rng2() * 2 - 1) * a.vol * Math.sqrt(dt) * 3 : 0;
    s.holdings[k] = Math.max(0, v * (1 + a.rate * dt + shock));
  }
  s.banked = holdingsTotal(s);

  // Boosters.
  s.boost.magnet = Math.max(0, s.boost.magnet - dt);
  s.boost.sip = Math.max(0, s.boost.sip - dt);
  s.boost.shield = Math.max(0, s.boost.shield - dt);
  if (s.boost.sip > 0) {
    s.autoBankT += dt;
    if (s.autoBankT >= 1 && s.pocket >= 1) {
      s.autoBankT = 0;
      const amount = s.pocket;
      s.holdings.mf = (s.holdings.mf ?? 0) + amount;
      s.invested.mf = (s.invested.mf ?? 0) + amount; // a SIP invests in a mutual fund
      s.banked = holdingsTotal(s);
      s.levelSaved += amount;
      s.pocket = 0;
      s.gap += 0.015;
      s.events.push({ kind: 'autoBank', amount: Math.round(amount) });
    }
  }

  // The Melt creeps up, faster later on and faster when you're carrying a lot of idle cash.
  s.gap -= (0.018 + 0.03 * progress + Math.min(s.pocket, 150) * 0.00012) * dt;

  drive(s, dt);
  // Only Kip can jump: logs and boulders roll into a break in the path.
  for (const b of s.ents) if (b.kind === 'break') for (const e of s.ents) if (e.speed && !e.done && e.z < b.z && e.z + (e.len ?? 1) * 0.6 > b.z) e.done = e.dropped = true;
  const airborne = jumpHeight(s) > 0.55;
  for (const e of s.ents) {
    if (e.done) {
      e.z -= move;
      continue;
    }
    e.z -= move - (e.v ?? 0) * dt;
    if (e.kind === 'break') {
      if (e.z < 0.3 - BREAK_LEN) e.done = true;
      else if (e.z < 0 && jumpHeight(s) < 0.2) {
        // Missed it: the stones go, the fee bites, and Kip scrambles out the far side.
        e.done = true;
        hit(s, 'fee');
        s.stunT = 0;
        s.jumpT = JUMP_TIME;
      }
      continue;
    }
    // Long things stay solid all the way past Kip, so swerving into a bus's side is a crash too.
    const tail = e.kind === 'scooter' ? 0.3 + (e.len ?? 1.2) : 0.7;
    if (e.z > 0.7 || e.z < -tail) continue;
    if (e.kind === 'chasm') {
      e.done = true;
      const need = jumpNeed(s.level);
      if (s.levelSaved >= need) {
        s.levelSaved = 0;
        s.jumpT = LEAP_TIME;
        s.leap = true;
        s.level++;
        s.gap = Math.min(1, s.gap + 0.25);
        s.events.push({ kind: 'leap', amount: need });
        s.events.push({ kind: 'levelUp', amount: s.level });
      } else {
        s.over = true;
        s.outcome = 'fell';
        s.events.push({ kind: 'fell', amount: need });
        return;
      }
      continue;
    }
    // The magnet pulls in coins from every lane.
    const bad = e.kind === 'scooter' || e.kind === 'fee' || e.kind === 'sale';
    const near = e.kind === 'coin' && s.boost.magnet > 0 ? 2.5 : bad ? 0.55 : 0.45;
    if (Math.abs((e.x ?? e.lane) - s.laneX) > near) continue;
    if (bad && s.leap) continue; // sailing over the gap
    switch (e.kind) {
      case 'coin':
        e.done = true;
        s.streak++;
        const mult = s.streak >= 24 ? 3 : s.streak >= 10 ? 2 : 1;
        if (s.streak === 10 || s.streak === 24) s.events.push({ kind: 'combo', amount: mult });
        s.pocket += COIN_VALUE * mult;
        s.coins++;
        s.gap += 0.0015;
        s.events.push({ kind: 'coin', amount: COIN_VALUE });
        break;
      case 'gate': {
        e.done = true;
        const asset: Asset = e.asset ?? 'fd';
        let amount = s.pocket;
        if (asset === 'aif' && amount < ASSETS.aif.min) {
          // AIFs only take big investors: not enough in the pocket, so nothing is banked.
          s.events.push({ kind: 'aifMin', amount: ASSETS.aif.min, asset });
          break;
        }
        if (asset === 'fno' && amount > 0) {
          // F&O: a leveraged bet. Usually you lose most of it; sometimes it doubles.
          const win = s.rng2() < FNO_WIN;
          const result = win ? amount * 2 : amount * 0.35;
          s.events.push({ kind: 'fno', amount: Math.round(result - amount), win, asset });
          if (!win) s.lost.fno += amount - result;
          s.invested.fno = (s.invested.fno ?? 0) + amount;
          amount = result;
        }
        if (asset !== 'fno') s.invested[asset] = (s.invested[asset] ?? 0) + amount;
        s.holdings[asset] = (s.holdings[asset] ?? 0) + amount;
        s.banked = holdingsTotal(s);
        s.levelSaved += amount;
        s.pocket = 0;
        s.banks++;
        s.boostMeter = Math.min(1, s.boostMeter + 0.12 + Math.min(amount, 80) * 0.004);
        s.gap += amount > 0 ? 0.05 + Math.min(amount, 120) * 0.0011 : 0.01;
        s.events.push({ kind: 'bank', amount: Math.round(amount), asset });
        break;
      }
      case 'magnet':
      case 'shield':
      case 'sip':
        e.done = true;
        s.boost[e.kind] = BOOSTER_TIME[e.kind];
        s.gap += 0.02;
        s.events.push({ kind: 'booster', booster: e.kind });
        break;
      case 'fee':
        if (airborne) break;
        e.done = true;
        hit(s, 'fee');
        break;
      case 'scooter':
        // Small vehicles can be jumped; buses and autos have to be dodged.
        if (airborne && JUMPABLE.has(VEHICLES[e.variant % VEHICLES.length])) e.hopped = true;
        if (e.hopped) break;
        e.done = true;
        hit(s, 'scooter');
        break;
      case 'sale':
        e.done = true;
        hit(s, e.kind);
        break;
    }
  }
  s.gap = Math.min(1, s.gap);
  s.ents = s.ents.filter((e) => e.z > -12);
  while (s.nextRowAt - s.distance < VIEW) spawnRow(s);

  if (s.gap <= 0) {
    s.gap = 0;
    s.over = true;
    s.outcome = 'caught';
    s.events.push({ kind: 'caught' });
  } else if (false) {
    s.over = true;
    s.outcome = 'finished';
    // Anything still in your pocket at the end is banked (it's yours), after The Melt's share.
    s.invested.fd = (s.invested.fd ?? 0) + s.pocket;
    s.holdings.fd = (s.holdings.fd ?? 0) + s.pocket;
    s.banked = holdingsTotal(s);
    s.pocket = 0;
    s.events.push({ kind: 'finished' });
  }
}

/** The run's score: what you banked, in rupees. */
/** The run's score: savings banked plus distance travelled (endless mode). */
export const score = (s: State) => Math.round(s.banked + s.distance / 4);

/** How much better than "cash in a drawer" you did: banked vs every coin grabbed, as a %. */
export function beatBy(s: State): number {
  const grabbed = s.coins * COIN_VALUE;
  if (grabbed <= 0) return 0;
  return Math.round((s.banked / grabbed - 1) * 100);
}

/** Demo/attract mode: steer toward coins and gates, away from obstacles, jump FEE bars. */
export function autopilot(s: State) {
  if (s.over) return;
  const ahead = s.ents.filter((e) => !e.done && e.z > 0 && e.z < 22);
  const lanes: Lane[] = [-1, 0, 1];
  const value = (l: Lane) => {
    let v = l === s.lane ? 0.5 : 0;
    for (const e of ahead) {
      if (e.lane !== l || e.kind === 'break') continue;
      const near = 1 / (1 + e.z * 0.15);
      if (e.kind === 'coin') v += 1 * near;
      else if (e.kind === 'gate') v += (s.pocket > 0 ? 6 : 1) * near;
      else if (e.kind === 'fee') v -= 0.5 * near;
      else v -= 12 * near;
    }
    return v;
  };
  const best = lanes.reduce((a, b) => (value(b) > value(a) ? b : a), s.lane);
  if (best < s.lane && Math.abs(s.laneX - s.lane) < 0.2) input(s, 'left');
  else if (best > s.lane && Math.abs(s.laneX - s.lane) < 0.2) input(s, 'right');
  if (ahead.some((e) => e.kind === 'break' && e.z < 3 && e.z > 0)) input(s, 'jump');
  if (ahead.some((e) => (e.kind === 'fee' || (e.kind === 'scooter' && JUMPABLE.has(VEHICLES[e.variant % VEHICLES.length]))) && e.lane === s.lane && e.z < 4.5 && e.z > 1.5)) input(s, 'jump');
}

const SPOT_OF: Partial<Record<Kind, Spot>> = { coin: 'coin', gate: 'gate', sale: 'sale', fee: 'fee', scooter: 'scooter', magnet: 'booster', shield: 'booster', sip: 'booster' };

function updateSpot(s: State) {
  if (!s.walkthrough || s.spot) return;
  let best: Ent | null = null;
  for (const e of s.ents) {
    if (e.done || e.z > SPOT_Z || e.z < 4) continue;
    const spot = SPOT_OF[e.kind];
    if (!spot || s.spotsSeen.includes(spot)) continue;
    if (!best || e.z < best.z) best = e;
  }
  if (!best) return;
  const spot = SPOT_OF[best.kind]!;
  s.spotsSeen.push(spot);
  s.spot = { id: best.id, spot };
  s.events.push({ kind: 'spot' });
}

/** Walkthrough: carry on (a tap, a swipe, or after a moment). */
export function releaseSpot(s: State) {
  s.spot = null;
}

/** Walkthrough: Skip, no more stops. */
export function endWalkthrough(s: State) {
  s.spot = null;
  s.walkthrough = false;
}

export const BURST_TIME = 2.2;

/** Boost: spend a full meter for a burst of speed that pulls you away from The Melt. */
export function burst(s: State): boolean {
  if (s.over || s.boostMeter < 1 || s.burstT > 0) return false;
  s.boostMeter = 0;
  s.burstT = BURST_TIME;
  s.events.push({ kind: 'burst' });
  return true;
}

/** 0 → 1 over the first several levels, with a little ramp inside each level. */
export function difficulty(s: State): number {
  const inLevel = (s.distance % LEVEL_LEN) / LEVEL_LEN;
  return Math.min(1, (s.level - 1) * 0.16 + inLevel * 0.12);
}
