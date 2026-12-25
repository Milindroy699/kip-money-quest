/** Live stats page: reads every daily leaderboard (btmDays/{YYYYMMDD}/scores) since launch. */
const KEY = import.meta.env.VITE_FIREBASE_API_KEY as string | undefined;
const PROJECT = import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined;
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const LAUNCH = new Date(Date.UTC(2026, 11, 20)); // the leaderboard went live on 20 Dec 2026

interface Score { name: string; score: number; day: number; at: Date }

const $ = (id: string) => document.getElementById(id)!;
const fmt = (n: number) => n.toLocaleString('en-IN');
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const seedOf = (d: Date) => d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
const dayLabel = (seed: number) => new Date(Date.UTC(Math.floor(seed / 10000), (Math.floor(seed / 100) % 100) - 1, seed % 100)).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Every day's track number from launch to today, in India time (the game's day). */
function days(): number[] {
  const todayIst = new Date(Date.now() + 5.5 * 3600 * 1000);
  const out: number[] = [];
  for (const d = new Date(LAUNCH); d <= todayIst; d.setUTCDate(d.getUTCDate() + 1)) out.push(seedOf(d));
  return out;
}

async function dayScores(seed: number): Promise<Score[]> {
  const out: Score[] = [];
  let token = '';
  do {
    const res = await fetch(`${BASE}/btmDays/${seed}/scores?key=${KEY}&pageSize=300${token ? `&pageToken=${token}` : ''}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`Firestore said ${res.status} for ${seed}`);
    const body = (await res.json()) as { documents?: { createTime: string; fields: Record<string, { stringValue?: string; integerValue?: string }> }[]; nextPageToken?: string };
    for (const d of body.documents ?? []) out.push({ name: d.fields.name?.stringValue ?? '?', score: Number(d.fields.score?.integerValue ?? 0), day: seed, at: new Date(d.createTime) });
    token = body.nextPageToken ?? '';
  } while (token);
  return out;
}

async function load() {
  const btn = $('refresh') as HTMLButtonElement;
  btn.disabled = true;
  $('updated').textContent = 'Loading…';
  $('error').hidden = true;
  try {
    if (!KEY || !PROJECT) throw new Error('The leaderboard isn’t set up in this build.');
    const ds = days();
    const per = await Promise.all(ds.map(dayScores));
    const all = per.flat();
    const today = ds[ds.length - 1];
    const sorted = [...all].sort((a, b) => b.score - a.score);
    const scores = all.map((s) => s.score).sort((a, b) => a - b);
    const median = scores.length ? (scores.length % 2 ? scores[(scores.length - 1) / 2] : Math.round((scores[scores.length / 2 - 1] + scores[scores.length / 2]) / 2)) : 0;

    $('k-total').textContent = fmt(all.length);
    $('k-today').textContent = `${fmt(per[per.length - 1].length)} today`;
    $('k-players').textContent = fmt(new Set(all.map((s) => s.name.trim().toLowerCase())).size);
    $('k-best').textContent = sorted.length ? fmt(sorted[0].score) : '–';
    $('k-best-who').textContent = sorted.length ? `${sorted[0].name} · ${dayLabel(sorted[0].day)}` : '';
    $('k-median').textContent = scores.length ? fmt(median) : '–';

    const max = Math.max(1, ...per.map((p) => p.length));
    $('days').innerHTML = ds
      .map((d, i) => `<div class="day" title="${dayLabel(d)}: ${per[i].length} scores"><em>${per[i].length || ''}</em><i style="height:${(per[i].length / max) * 100}%"></i><small>${d === today ? 'Today' : dayLabel(d)}</small></div>`)
      .join('');
    $('top').innerHTML = sorted.slice(0, 10).map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s.name)}</td><td>${dayLabel(s.day)}</td><td class="n">${fmt(s.score)}</td></tr>`).join('') || '<tr><td colspan="4">No scores yet.</td></tr>';
    $('latest').innerHTML = [...all].sort((a, b) => +b.at - +a.at).slice(0, 10)
      .map((s) => `<tr><td>${s.at.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</td><td>${esc(s.name)}</td><td class="n">${fmt(s.score)}</td></tr>`).join('') || '<tr><td colspan="3">No scores yet.</td></tr>';
    $('updated').textContent = `Updated ${new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`;
  } catch (e) {
    $('error').hidden = false;
    $('error').textContent = `Couldn’t load the scores: ${(e as Error).message}`;
    $('updated').textContent = 'Not loaded';
  } finally {
    btn.disabled = false;
  }
}

$('refresh').addEventListener('click', load);
// Refresh by itself when the tab comes back into view, and every 2 minutes while it's open.
document.addEventListener('visibilitychange', () => { if (!document.hidden) void load(); });
setInterval(() => { if (!document.hidden) void load(); }, 120_000);
void load();
