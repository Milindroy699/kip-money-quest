/**
 * Global daily leaderboard on the app's Firebase project, over Firestore's REST API (no SDK, so
 * the game stays small). One board per day's track: btmDays/{seed}/scores. Nickname only.
 */
const KEY = import.meta.env.VITE_FIREBASE_API_KEY as string | undefined;
const PROJECT = import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined;
const BASE = PROJECT ? `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents` : '';

export interface Row {
  name: string;
  score: number;
  coins: number;
}

export const leaderboardOn = !!(KEY && PROJECT);

export async function submitScore(seed: number, row: Row): Promise<boolean> {
  if (!leaderboardOn) return false;
  const res = await fetch(`${BASE}/btmDays/${seed}/scores?key=${KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { name: { stringValue: row.name }, score: { integerValue: String(row.score) }, coins: { integerValue: String(row.coins) } } }),
  });
  return res.ok;
}

export async function topScores(seed: number, n = 20): Promise<Row[]> {
  if (!leaderboardOn) return [];
  const res = await fetch(`${BASE}/btmDays/${seed}/scores?key=${KEY}&orderBy=${encodeURIComponent('score desc')}&pageSize=${n}`);
  if (!res.ok) throw new Error(`leaderboard ${res.status}`);
  const body = (await res.json()) as { documents?: { fields: Record<string, { stringValue?: string; integerValue?: string }> }[] };
  return (body.documents ?? []).map((d) => ({ name: d.fields.name?.stringValue ?? '?', score: Number(d.fields.score?.integerValue ?? 0), coins: Number(d.fields.coins?.integerValue ?? 0) }));
}

/** Keeps names short and friendly (letters, digits, spaces, a few symbols). */
export function cleanName(raw: string): string {
  return raw
    .replace(/[^\p{L}\p{N} ._-]/gu, '')
    .trim()
    .slice(0, 16);
}

/** Waitlist sign-up (email or mobile) for when the app launches. */
export async function joinWaitlist(contact: string, source: string): Promise<boolean> {
  if (!leaderboardOn) return false;
  const res = await fetch(`${BASE}/waitlist?key=${KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { contact: { stringValue: contact }, source: { stringValue: source } } }),
  });
  return res.ok;
}

/** An email address or an Indian/international mobile number, tidied; '' if neither. */
export function cleanContact(raw: string): string {
  const v = raw.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return v.toLowerCase().slice(0, 120);
  const digits = v.replace(/[^\d+]/g, '');
  if (/^\+?\d{10,13}$/.test(digits)) return digits;
  return '';
}

/** The one reflection question after a player's first run (anonymous, short). */
export async function sendReflection(answer: string, level: number, outcome: string): Promise<boolean> {
  if (!leaderboardOn) return false;
  const res = await fetch(`${BASE}/reflections?key=${KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { answer: { stringValue: answer }, level: { integerValue: String(level) }, outcome: { stringValue: outcome } } }),
  });
  return res.ok;
}

export interface BoardRow extends Row {
  /** The day's track (YYYYMMDD) the score was posted on. */
  day: number;
}
export interface Boards {
  today: BoardRow[];
  allTime: BoardRow[];
  /** Social proof: scores posted since launch, today, and distinct names. */
  total: number;
  todayCount: number;
  players: number;
}

const LAUNCH = Date.UTC(2026, 11, 20); // the global board went live on 20 Dec 2026
let cache: { at: number; seed: number; p: Promise<Boards> } | null = null;

async function dayRows(seed: number): Promise<BoardRow[]> {
  const out: BoardRow[] = [];
  let token = '';
  do {
    const res = await fetch(`${BASE}/btmDays/${seed}/scores?key=${KEY}&pageSize=300&mask.fieldPaths=name&mask.fieldPaths=score&mask.fieldPaths=coins${token ? `&pageToken=${token}` : ''}`);
    if (!res.ok) throw new Error(`leaderboard ${res.status}`);
    const body = (await res.json()) as { documents?: { fields: Record<string, { stringValue?: string; integerValue?: string }> }[]; nextPageToken?: string };
    for (const d of body.documents ?? []) out.push({ name: d.fields.name?.stringValue ?? '?', score: Number(d.fields.score?.integerValue ?? 0), coins: Number(d.fields.coins?.integerValue ?? 0), day: seed });
    token = body.nextPageToken ?? '';
  } while (token && out.length < 3000);
  return out;
}

/**
 * Today's board plus an all-time board, merged from every day's board since launch (the rules
 * only allow reading the daily boards). Cached for a minute; pass fresh after posting a score.
 */
export function boards(seed: number, fresh = false): Promise<Boards> {
  if (!leaderboardOn) return Promise.resolve({ today: [], allTime: [], total: 0, todayCount: 0, players: 0 });
  if (!fresh && cache && cache.seed === seed && Date.now() - cache.at < 60_000) return cache.p;
  const p = (async () => {
    const days: number[] = [];
    const end = Date.UTC(Math.floor(seed / 10000), (Math.floor(seed / 100) % 100) - 1, seed % 100);
    for (let t = LAUNCH; t <= end; t += 86_400_000) {
      const d = new Date(t);
      days.push(d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate());
    }
    if (!days.includes(seed)) days.push(seed);
    const per = await Promise.all(days.map((d) => dayRows(d).catch(() => [] as BoardRow[])));
    const all = per.flat();
    const byScore = (a: BoardRow, b: BoardRow) => b.score - a.score;
    const today = all.filter((r) => r.day === seed).sort(byScore);
    return {
      today,
      allTime: [...all].sort(byScore),
      total: all.length,
      todayCount: today.length,
      players: new Set(all.map((r) => r.name.trim().toLowerCase())).size,
    };
  })();
  cache = { at: Date.now(), seed, p };
  p.catch(() => (cache = null));
  return p;
}

/** Which board to open on: all time when today is quiet, so the board never looks empty. */
export const preferAllTime = (b: Boards) => b.todayCount < 3 && b.total > b.todayCount;

export function proofLine(b: Boards): string {
  if (!b.total) return '';
  return `🔥 ${b.players.toLocaleString('en-IN')} ${b.players === 1 ? 'saver' : 'savers'} on the board${b.todayCount ? ` · ${b.todayCount} today` : ''}`;
}
