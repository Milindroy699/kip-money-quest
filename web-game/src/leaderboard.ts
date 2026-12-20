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
