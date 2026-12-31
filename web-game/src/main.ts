/** Beat The Melt: the loop, controls, HUD, sound, end screen and sharing. */
import { ASSETS, type Asset } from './game';
import { autopilot, beatBy, burst, jumpNeed, LEVEL_LEN, BOOSTER_TIME, COIN_VALUE, createGame, dailySeed, endWalkthrough, input, releaseSpot, score, SPOTS, step, type State } from './game';
import * as THREE from 'three';

import { boards, type BoardRow, type Boards, cleanContact, cleanName, joinWaitlist, leaderboardOn, preferAllTime, proofLine, sendReflection, submitScore } from './leaderboard';
import { initAnalytics, track } from './analytics';
import { loadModels } from './models';
import { loadNature } from './nature';
import { loadRealism } from './realism';
import { Music } from './music';
import { hoodOf } from './bengaluru';
import { switchWorld, WORLD, WORLD_DISTRICTS, WORLDS } from './theme';
import { World } from './world';

// Creator links (fill in the profile URLs).
const X_URL = 'https://x.com/mRoyisRoyal';
const LINKEDIN_URL = 'https://www.linkedin.com/in/milind-roy';
const IOS_URL = 'https://apps.apple.com/app/id6829607552';
const ANDROID_URL = 'https://play.google.com/store/apps/details?id=com.finlit.kipmoneyquest';
const SHARE_URL = location.origin + location.pathname;

const TIPS = [
  'Cash left idle loses value every year. That is inflation, The Melt.',
  'Investing early beats investing more later. Time does the heavy lifting.',
  'A SIP (a little every month) builds the habit and smooths out market ups and downs.',
  'Fees look tiny but compound too, against you. Always check them.',
  '"Hot tips" and "70% off" are designed to make you act fast. Slow down.',
  'Growth on growth is compounding: the longer it runs, the faster it snowballs.',
];

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
// Loader: real progress from every texture the scene loads.
THREE.DefaultLoadingManager.onProgress = (_url, done, total) => {
  const pct = Math.round((done / Math.max(total, 1)) * 100);
  const fill = document.getElementById('load-fill');
  if (fill) fill.style.width = `${pct}%`;
  const label = document.getElementById('load-text');
  if (label) label.textContent = `${pct < 50 ? "Packing Kip's backpack…" : pct < 90 ? 'Waking up The Melt…' : 'Ready, set…'} ${pct}%`;
};
const loaded = new Promise<void>((resolve) => {
  THREE.DefaultLoadingManager.onLoad = () => resolve();
  window.setTimeout(resolve, 6000);
});
initAnalytics();
// The 3D props load first (they count toward the loader bar), then the world is built with them.
// Wait at most ~2.5 s for the 3D props: anything not ready yet uses its painted cut-out, and
// later scenery picks the models up as they arrive.
const modelsLoad = loadModels(WORLD === 'city');
// Forest/desert: the realistic scenery pack (instanced photo-scanned assets) is the world itself,
// so wait for it (up to 15 s on a slow line; without it the clay roadside stands in).
const natureLoad = WORLD === 'city' ? Promise.resolve() : loadNature(WORLD).catch(() => undefined);
const realismLoad = loadRealism();
await Promise.all([
  Promise.race([realismLoad, new Promise((r) => window.setTimeout(r, 15000))]),
  Promise.race([modelsLoad, new Promise((r) => window.setTimeout(r, 2500))]),
  Promise.race([natureLoad, new Promise((r) => window.setTimeout(r, 15000))]),
]);
const world = new World(canvas);
// Desert: the sandworm's rumble, and a one-time nudge the first time a player sees it.
world.onWorm = (d) => {
  music.rumble(1 - d / 210);
  if (game && !game.over) nudge('worm', '🪱 Sandworm! Like inflation, it moves unseen under the surface.');
};
(window as unknown as { __world: World }).__world = world; // for perf checks in devtools
// Compile every shader and upload every texture up front (and again once late models arrive),
// so nothing new stalls the GPU mid-run.
await world.warmup();
void modelsLoad.then(() => world.warmup());

// ---- Track: today's, or a friend's challenge -------------------------------------------
const params = new URLSearchParams(location.search);
const challengeSeed = Number(params.get('seed')) || 0;
const challengeScore = Number(params.get('score')) || 0;
const challengeName = (params.get('from') ?? '').slice(0, 20);
const seed = challengeSeed || dailySeed();
const demo = params.has('demo');
const bestKey = `btm-best-${seed}`;
const readBest = () => {
  try {
    return Number(localStorage.getItem(bestKey)) || 0;
  } catch {
    return 0;
  }
};
const writeBest = (v: number) => {
  try {
    localStorage.setItem(bestKey, String(v));
  } catch {
    /* private mode: fine */
  }
};

// ---- Sound --------------------------------------------------------------------------------
let muted = false;
try {
  muted = localStorage.getItem('btm-sound') === 'off';
} catch {
  /* ignore */
}
const sfx: Record<string, HTMLAudioElement> = {};
for (const k of ['coin', 'bank', 'hit', 'melt', 'celebrate', 'wrong', 'correct']) sfx[k] = new Audio(`${k}.mp3`);
const music = new Music();
(window as unknown as { __music: Music }).__music = music; // for audio checks in devtools
Object.defineProperty(window, '__game', { get: () => game }); // for motion checks in devtools
const play = (k: string, vol = 1) => {
  if (muted) return;
  if (music.sfx(k, vol)) return;
  const a = sfx[k].cloneNode() as HTMLAudioElement;
  a.volume = vol;
  a.play().catch(() => {});
};
// iOS: wake the audio engine on any tap and when the tab comes back (it can be suspended/interrupted).
for (const ev of ['pointerdown', 'touchend', 'keydown'] as const)
  window.addEventListener(ev, () => (muted ? music.resume() : music.unlock(['coin', 'bank', 'hit', 'melt', 'celebrate', 'wrong', 'correct'])), { capture: true, passive: true });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) music.resume();
});
/** Near misses: traffic passing in the next lane gets a whoosh and a little shake. */
const lastZ = new Map<number, number>();
let lastClose = 0;
function nearMisses(g: State) {
  for (const e of g.ents) {
    if (e.kind !== 'scooter' || e.done) continue;
    const prev = lastZ.get(e.id);
    lastZ.set(e.id, e.z);
    if (prev === undefined || !(prev > 0.4 && e.z <= 0.4)) continue;
    const dl = Math.abs((e.x ?? e.lane) - g.laneX);
    if (dl > 0.55 && dl < 1.45) {
      music.whoosh(Math.sign(e.lane - g.laneX) * 0.7);
      world.nudge(0.12);
      world.graze(Math.sign(e.lane - g.laneX));
      if (performance.now() - lastClose > 2500) {
        lastClose = performance.now();
        toast('CLOSE CALL!', '#2f6fd6');
      }
    }
  }
  if (lastZ.size > 200) lastZ.clear();
}
const musicToggle = $('music-toggle');
const hudMute = $('hud-mute');
const paintMute = () => {
  musicToggle.textContent = muted ? '🔇 SOUND OFF' : '🔊 SOUND ON';
  hudMute.textContent = muted ? '🔇' : '🔊';
  hudMute.setAttribute('aria-label', muted ? 'Sound off: tap to turn on' : 'Sound on: tap to mute');
  hudMute.classList.toggle('off', muted);
};
paintMute();
const toggleMute = () => {
  muted = !muted;
  try {
    localStorage.setItem('btm-sound', muted ? 'off' : 'on');
  } catch {
    /* ignore */
  }
  paintMute();
  if (muted) music.stop();
  else if (game && !game.over && !pausedByUser) music.start();
};
musicToggle.addEventListener('click', toggleMute);
hudMute.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  toggleMute();
});

// ---- UI -----------------------------------------------------------------------------------
const hud = $('hud');
const startPanel = $('start');
const endPanel = $('end');
/** Phones get fewer, lighter popups: the road is the screen. */
const phone = () => matchMedia('(pointer: coarse) and (max-width: 600px)').matches;
const toastEl = $('toast');
const hintEl = $('hint');
let toastTimer = 0;
const toast = (text: string, color: string) => {
  toastEl.textContent = text;
  toastEl.style.color = color;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 750);
};

$('best-line').textContent = readBest() ? `Your best on this track: ₹${readBest()}` : '';
if (challengeSeed && challengeScore) {
  const line = $('challenge-line');
  line.textContent = `⚔️ ${challengeName || 'A friend'} banked ₹${challengeScore} on this track. Beat it!`;
  line.classList.remove('hidden');
}
const utm = (src: string) => `?utm_source=web_game&utm_medium=${src}&utm_campaign=beat_the_melt`;

// ---- Game ---------------------------------------------------------------------------------
let game: State | null = null;
let attract: State | null = null;
let lastRun = { level: 1, outcome: 'none' };
let runT = 0;
let hintStep = 0;
/** Returning players already know the controls: no coaching hints after the walkthrough's done. */
let hintsOff = false;

// ---- Story opening (first play, or "Watch the story") ---------------------------------------
const storyEl = $('story');
/** The intro film (Google Flow), with captions timed to its shots. */
const CAPTIONS: [number, string][] = [
  [0.4, 'Kip’s town ran on coins. Every coin went a long way.'],
  [4.2, 'Then <b>THE MELT</b> came: inflation. It quietly ate the value of everyone’s money.'],
  [9.6, 'Casinos, “easy loans” and 70% sales lured people in.'],
  [12.2, 'One small tortoise decided to fight back.'],
  [15.4, 'Your mission: save enough to cross every broken bridge.'],
];
/** Phones get the vertical cut of the film, with captions timed to its shots. */
const CAPTIONS_M: [number, string][] = [
  [0.4, 'Kip’s town ran on coins. Every coin went a long way.'],
  [4.6, 'Then <b>THE MELT</b> came: inflation. It quietly ate the value of everyone’s money.'],
  [9.9, 'Prices climbed. Savings melted away.'],
  [12.3, 'One small tortoise decided to fight back.'],
  [14.9, 'Your mission: save enough to cross every broken bridge.'],
];
const portrait = () => window.innerHeight > window.innerWidth;
/** Start downloading the film right away (during the loading screen), so it plays without stalls. */
function preloadStory() {
  const video = $<HTMLVideoElement>('story-video');
  const src = portrait() ? 'intro_m.mp4' : 'intro.mp4';
  if (video.src.endsWith(src)) return;
  video.preload = 'auto';
  video.src = src;
  video.load();
}
if (!new URLSearchParams(location.search).has('demo')) preloadStory();

function playStory(then: () => void, _autoplay = false) {
  const video = $<HTMLVideoElement>('story-video');
  const cap = $('story-cap');
  // The phone film is now a camera-moved cut of the same footage, so both use the same timings.
  const caps = CAPTIONS;
  const src = portrait() ? 'intro_m.mp4' : 'intro.mp4';
  if (!video.src.endsWith(src)) video.src = src;
  storyEl.classList.remove('hidden');
  startPanel.classList.add('hidden');
  let shown = -1;
  let finished = false;
  storyEl.classList.remove('out');
  video.classList.remove('in');
  storyEl.querySelector('.story-slides')?.remove();
  video.style.display = '';
  let slideTimer = 0;
  // Watchdog: if the film hasn't actually started moving 5 s after we asked, show the slideshow.
  window.setTimeout(() => {
    if (!finished && video.currentTime < 0.2) slideshow();
  }, 5000);
  video.volume = 1;
  const done = () => {
    if (finished) return;
    finished = true;
    clearTimeout(slideTimer);
    video.ontimeupdate = null;
    video.onended = null;
    cap.classList.remove('on');
    // Fade picture and sound out, then reveal the landing underneath.
    storyEl.classList.add('out');
    window.setTimeout(() => {
      video.pause();
      storyEl.classList.add('hidden');
      storyEl.classList.remove('out');
      then();
    }, 600);
  };
  video.onplaying = () => video.classList.add('in');
  video.ontimeupdate = () => {
    // Ease the sound out over the last 0.8 s.
    if (video.duration) video.volume = Math.max(0, Math.min(1, (video.duration - video.currentTime) / 0.8));
    let i = -1;
    for (let k = 0; k < caps.length; k++) if (video.currentTime >= caps[k][0]) i = k;
    if (i !== shown) {
      shown = i;
      cap.classList.remove('on');
      if (i >= 0)
        window.setTimeout(() => {
          cap.innerHTML = caps[i][1];
          cap.classList.add('on');
        }, 180);
    }
  };
  video.onended = done;
  video.onerror = done;
  video.currentTime = 0;
  // Sound is on by default. Browsers may block sound before the first tap: then play muted,
  // and turn the sound on at the very first tap, click or key press anywhere.
  const soundBtn = $('story-sound');
  const unmute = () => {
    if (muted) return;
    video.muted = false;
    soundBtn.classList.add('hidden');
    for (const ev of ['pointerdown', 'keydown', 'touchstart'] as const) window.removeEventListener(ev, unmute, true);
  };
  soundBtn.onclick = (e) => {
    e.stopPropagation();
    unmute();
  };
  video.muted = muted;
  soundBtn.classList.add('hidden');
  // Begin only when enough is buffered to play through (or after 3 s, whichever comes first).
  const begin = () => video.play().catch(() => {
    video.muted = true;
    if (!muted) {
      soundBtn.classList.remove('hidden');
      for (const ev of ['pointerdown', 'keydown', 'touchstart'] as const) window.addEventListener(ev, unmute, { capture: true });
    }
    video.play().catch(slideshow);
  });
  /** If the phone won't play the film (Low Power Mode, data saver, old browser): a cinematic
   *  slideshow of stills from it, slowly zooming, with the same captions. */
  function slideshow() {
    if (finished) return;
    video.pause();
    video.style.display = 'none';
    soundBtn.classList.add('hidden');
    const box = document.createElement('div');
    box.className = 'story-slides';
    storyEl.insertBefore(box, storyEl.firstChild);
    const pre = portrait() ? 'm' : 'd';
    const show = (i: number) => {
      if (finished) return;
      if (i >= caps.length) return done();
      const img = document.createElement('img');
      img.src = `story/${pre}${i + 1}.jpg`;
      img.alt = '';
      box.appendChild(img);
      requestAnimationFrame(() => img.classList.add('on'));
      const old = box.querySelectorAll('img');
      if (old.length > 2) old[0].remove();
      cap.classList.remove('on');
      window.setTimeout(() => {
        cap.innerHTML = caps[i][1];
        cap.classList.add('on');
      }, 250);
      slideTimer = window.setTimeout(() => show(i + 1), 3600);
    };
    show(0);
  }
  if (video.readyState >= 4) begin();
  else {
    let started = false;
    const go = () => {
      if (started) return;
      started = true;
      begin();
    };
    video.addEventListener('canplaythrough', go, { once: true });
    window.setTimeout(go, 3000);
  }
  $('story-skip').onclick = (e) => {
    e.stopPropagation();
    done();
  };
}
$('story-replay').addEventListener('click', () => playStory(() => startPanel.classList.remove('hidden')));

/** Run intro: the camera faces Kip (The Melt looming behind), counts down, then swings behind him. */
let countdown = 0;
const COUNTDOWN = 3.2;
let ranOnce = false;
const cdEl = $('countdown');
let cdShown = '';
function paintCountdown() {
  const n = countdown > 2.2 ? '3' : countdown > 1.2 ? '2' : countdown > 0.25 ? '1' : 'GO!';
  if (n !== cdShown) {
    cdShown = n;
    cdEl.textContent = n;
    cdEl.classList.remove('pop');
    void cdEl.offsetWidth;
    cdEl.classList.add('pop');
    play(n === 'GO!' ? 'bank' : 'coin', 0.6);
  }
}

function begin() {
  let seenStory = true;
  try {
    seenStory = localStorage.getItem('btm-story') === 'done';
    localStorage.setItem('btm-story', 'done');
  } catch {
    /* ignore */
  }
  start();
  void seenStory;
}

function start() {
  attract = null;
  endT = 0;
  track('run_start', { seed });
  world.clear();
  let firstTime = true;
  if (game && game.spotsSeen.length >= 4) walkthroughDone();
  try {
    // Marked done only once the player has seen the walkthrough through (or skipped it), so a
    // reload or an early crash doesn't lose the onboarding.
    firstTime = localStorage.getItem('btm-walkthrough') !== 'done';
  } catch {
    /* ignore */
  }
  // No pausing tip cards: concepts arrive as short nudges the first time you meet them (see nudge()).
  game = createGame(seed, !!params.has('walk'), WORLD === 'forest');
  runT = 0;
  hintStep = 0;
  try {
    hintsOff = localStorage.getItem('btm-walkthrough') === 'done';
  } catch {
    hintsOff = false;
  }
  startPanel.classList.add('hidden');
  endPanel.classList.add('hidden');
  hud.classList.remove('hidden');
  // The full 3-2-1 once; a retry is running again within a second and a half.
  countdown = demo ? 0 : ranOnce ? 1.5 : COUNTDOWN;
  ranOnce = true;
  cdShown = '';
  cdEl.classList.toggle('hidden', countdown <= 0);
  if (!muted) music.start();
}

// ---- End-of-run money report: what each investment is for, its risk, and where money leaked ----
const ASSET_INFO: Record<Asset, { name: string; good: string; risk: string }> = {
  fd: { name: 'Bank FD', good: 'Fixed interest and very safe. Bank deposits are insured up to ₹5 lakh per bank.', risk: 'Grows slowly: after tax it barely beats inflation. Breaking it early costs a penalty.' },
  mf: { name: 'Mutual fund (SIP)', good: 'A manager spreads your money over many companies. A monthly SIP builds the habit and averages out the ups and downs.', risk: 'Its value moves with the market and it charges a yearly fee. Best held for years, not months.' },
  bond: { name: 'Bonds', good: 'You lend to the government or a company and get fixed interest. Steadier than stocks.', risk: 'A company can fail to pay you back, and bond prices drop when interest rates rise.' },
  equity: { name: 'Stocks', good: 'You own a slice of a company. Over many years, shares have grown faster than almost anything else.', risk: 'Prices swing a lot and one company can crash. Spread your money out and stay in for the long run.' },
  reit: { name: 'REIT', good: 'Earn rent from offices and malls without buying a building. Pays out regular income.', risk: 'Moves with the property market and interest rates. Fewer choices than stocks.' },
  fno: { name: 'F&O bets', good: 'Futures and options let you bet big on price moves with little money down.', risk: 'That leverage cuts both ways. SEBI found about 9 in 10 people who trade F&O lose money. It’s closer to gambling than investing.' },
  aif: { name: 'AIF', good: 'Private funds (startups, private loans) that most people can’t get into. Can add variety to a big portfolio.', risk: 'In real life the minimum is ₹1 crore, your money is locked for years, and it’s hard to sell.' },
};
const LEAK_INFO = {
  melt: { name: 'The Melt (inflation)', info: 'Cash sitting idle buys less every year as prices rise (about 5–6% a year in India). Invest it so it grows faster than prices.' },
  sale: { name: 'Impulse buys', info: 'SALE signs make you spend on things you never planned to buy. Try waiting 24 hours before you buy.' },
  fee: { name: 'Fees and charges', info: 'Late fees, penalties and hidden charges add up. Pay on time and read the fine print.' },
  scooter: { name: 'Emergencies', info: 'Life throws surprise bills at you: repairs, hospital visits. An emergency fund and insurance soften the hit.' },
  fno: { name: 'F&O losses', info: 'Money lost on leveraged bets. Only risk what you could afford to lose completely.' },
} as const;
const rupees = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

function moneyReport(s: State) {
  const box = $('money-report');
  const held = (Object.keys(ASSET_INFO) as Asset[]).map((k) => ({ k, v: s.holdings[k] ?? 0, put: s.invested[k] ?? 0 })).filter((a) => a.v >= 0.5 || a.put >= 0.5);
  const total = held.reduce((a, h) => a + h.v, 0);
  const leaks = (Object.keys(LEAK_INFO) as (keyof typeof LEAK_INFO)[]).map((k) => ({ k, v: k === 'melt' ? s.melted : s.lost[k] })).filter((l) => l.v >= 0.5);
  const leaked = leaks.reduce((a, l) => a + l.v, 0);
  if (!held.length && !leaks.length) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  $('mr-net').textContent = `Saved ${rupees(total + s.pocket)} · leaked ${rupees(leaked)}`;
  const maxA = Math.max(1, ...held.map((h) => h.v));
  $('mr-assets').innerHTML = held.length
    ? held.sort((a, b) => b.v - a.v).map((h) => {
        const i = ASSET_INFO[h.k];
        const pct = total > 0 ? Math.round((h.v / total) * 100) : 0;
        const change = h.put > 0 ? Math.round(((h.v - h.put) / h.put) * 100) : 0;
        const share = pct < 1 ? '<1%' : `${pct}%`;
        const note = h.put > 0 ? `<small>${change >= 0 ? '+' : '−'}${Math.abs(change)}% · ${share} of savings</small>` : `<small>${share}</small>`;
        const risky = h.k === 'fno' || h.k === 'equity' || h.k === 'aif';
        return `<details class="mr-row${risky ? ' risky' : ''}"><summary><span class="n">${i.name}</span><span class="v">${rupees(h.v)}${note}</span><span class="mr-bar"><i style="width:${Math.max(3, (h.v / maxA) * 100)}%"></i></span></summary>` +
          `<p class="mr-info"><b>Why it’s good:</b> ${i.good}<br><b class="r">The risk:</b> ${i.risk}${h.put > 0 ? `<br>You put in ${rupees(h.put)}; it’s worth ${rupees(h.v)} now.` : ''}</p></details>`;
      }).join('')
    : `<p class="mr-empty">You didn’t invest anything this run. Run through a green INVEST gate to put your coins to work.</p>`;
  const maxL = Math.max(1, ...leaks.map((l) => l.v));
  $('mr-leaks').innerHTML = leaks.length
    ? leaks.sort((a, b) => b.v - a.v).map((l) => {
        const i = LEAK_INFO[l.k];
        return `<details class="mr-row leak"><summary><span class="n">${i.name}</span><span class="v">−${rupees(l.v)}</span><span class="mr-bar"><i style="width:${Math.max(3, (l.v / maxL) * 100)}%"></i></span></summary><p class="mr-info">${i.info}</p></details>`;
      }).join('')
    : `<p class="mr-empty">Nothing leaked. Spotless run!</p>`;
}

/** The run just ended: seconds of ending still to play out before the results (0 = none). */
let endT = 0;
let endLen = 0;
function ending(s: State, secs: number) {
  endT = endLen = secs;
  music.stop();
  lessonT = 0;
  lessonEl.classList.add('hidden');
  hintEl.classList.add('hidden');
  $('jump-warn').classList.add('hidden');
  $('danger').classList.add('hidden');
  if (s.outcome === 'fell') {
    play('wrong', 0.9);
    toast('NOT ENOUGH SAVED!', '#e23c3c');
    window.setTimeout(() => play('hit', 0.9), 1750);
  } else {
    ouch(0.9);
    play('hit', 0.9);
  }
  navigator.vibrate?.([60, 40, 120]);
}
/** A red pulse round the edge of the screen. */
const ouchEl = document.createElement('div');
ouchEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;opacity:0;z-index:4;background:radial-gradient(ellipse at center,transparent 52%,rgba(214,36,36,.62) 100%)';
document.body.append(ouchEl);
function ouch(k: number) {
  ouchEl.animate([{ opacity: k }, { opacity: 0 }], { duration: 520, easing: 'ease-out' });
}
function finish(s: State) {
  endT = 0;
  music.stop();
  lessonT = 0;
  lessonEl.classList.add('hidden');
  hintEl.classList.add('hidden');
  const sc = score(s);
  track('run_end', { level: s.level, score: sc, outcome: s.outcome ?? 'none', world: WORLD });
  const isBest = sc > readBest();
  const best = Math.max(readBest(), sc);
  $('new-best').classList.toggle('hidden', !isBest || sc <= 0);
  setupSocials(s);
  void liveBoard(sc);
  writeBest(best);
  const caught = s.outcome === 'caught' || s.outcome === 'fell';
  const fell = s.outcome === 'fell';
  play(caught ? 'melt' : 'celebrate', 0.8);
  $('end-kicker').textContent = fell ? `FELL AT THE LEVEL ${s.level} JUMP` : caught ? `CAUGHT BY THE MELT · LEVEL ${s.level}` : 'RUN COMPLETE';
  $('end-title').textContent = fell ? 'Not enough saved!' : caught ? 'The Melt got you!' : 'You outran The Melt!';
  $('end-score').textContent = sc.toLocaleString('en-IN');
  const by = beatBy(s);
  $('end-line').textContent = fell
    ? `You needed ₹${jumpNeed(s.level)} saved this stage but had ₹${Math.round(s.levelSaved)}. Impulse buys and fees ate the difference. An emergency fund is what gets you over life’s gaps.`
    : caught
    ? `You reached level ${s.level}. Bank coins sooner: idle cash is what The Melt feeds on.`
    : by > 0
      ? `Your banked coins grew ${by}% more than the coins you grabbed. That’s compounding beating inflation.`
      : `The Melt ate ₹${Math.round(s.melted)} of idle cash. Bank at the green INVEST gates to keep it growing.`;
  $('end-level').textContent = `LEVEL ${s.level}`;
  moneyReport(s);
  $('end-tip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
  // After the first run only: one reflection question (what stuck?), instead of the tip.
  let asked = true;
  try {
    asked = localStorage.getItem('btm-reflected') === '1';
  } catch {
    /* ignore */
  }
  $('reflect').classList.toggle('hidden', asked);
  $('end-tip-row').classList.toggle('hidden', !asked);
  lastRun = { level: s.level, outcome: s.outcome ?? 'none' };
  if (challengeScore) {
    $('end-kicker').textContent = sc > challengeScore ? `YOU BEAT ${(challengeName || 'YOUR FRIEND').toUpperCase()}! 🏆` : `${(challengeName || 'YOUR FRIEND').toUpperCase()} STILL LEADS (₹${challengeScore})`;
  }
  $('submit').classList.toggle('hidden', !leaderboardOn || sc <= 0);
  $('rank').classList.add('hidden');
  hud.classList.add('hidden');
  window.setTimeout(() => endPanel.classList.remove('hidden'), caught ? 900 : 400);
}

/** First-time nudges (once per player): explain a concept right after the runner meets it. */
let seenNudges = new Set<string>();
try {
  seenNudges = new Set(JSON.parse(localStorage.getItem('btm_nudges') ?? '[]'));
} catch {
  /* private mode */
}
let nudgeBusyUntil = 0;
function nudge(key: string, text: string) {
  if (seenNudges.has(key) || demo) return;
  const now = performance.now();
  // Wait for a big banner (LEVEL 2, 3X STREAK) or a lesson card to clear: never on top of each other.
  if (document.querySelector('.big-banner') || lessonT > 0) return void window.setTimeout(() => nudge(key, text), 700);
  if (now < nudgeBusyUntil) return void window.setTimeout(() => nudge(key, text), nudgeBusyUntil - now + 150);
  seenNudges.add(key);
  try {
    localStorage.setItem('btm_nudges', JSON.stringify([...seenNudges]));
  } catch {
    /* ignore */
  }
  nudgeBusyUntil = now + 2800;
  hintEl.textContent = text;
  hintEl.classList.remove('hidden');
  window.setTimeout(() => hintEl.classList.add('hidden'), 2600);
}

/** One line per investment kind, shown the first time a player puts money into it. */
const ASSET_NUDGE: Record<Asset, string> = {
  fd: '🏦 Bank FD: very safe, grows slowly and steadily.',
  mf: '📊 Mutual Fund: many investments in one. Steady growth, better than an FD.',
  bond: '📜 Bonds: you lend to a company or the government. Safe, a bit more than an FD.',
  equity: '📈 Stocks: a share of a company. Grows most over time, but the value wobbles.',
  reit: '🏢 REIT: own a slice of buildings and earn their rent.',
  fno: '⚠️ F&O is a bet, not an investment: about 9 in 10 traders lose money.',
  aif: '💎 AIF: big-money funds with the best returns, only for large savers.',
};

function handleEvents(s: State) {
  for (const e of s.events.splice(0)) {
    switch (e.kind) {
      case 'coin':
        play('coin', 0.5);
        world.burst(0xffd54a, 5);
        if (s.coins >= 3) nudge('coin', '🪙 Idle coins slowly melt. Bank them at a green INVEST gate!');
        break;
      case 'bank':
        play('bank', 0.9);
        world.burst(0x5df2a8, 14);
        toast(e.amount ? `+₹${e.amount} → ${ASSETS[e.asset ?? 'fd'].label}` : 'NOTHING TO BANK', '#148a55');
        if (e.amount && e.asset) nudge('asset_' + e.asset, ASSET_NUDGE[e.asset]);
        if (e.amount) lesson('gate');
        navigator.vibrate?.(30);
        break;
      case 'sale':
        play('hit', 0.8);
        world.hurt();
        ouch(0.8);
        toast(`IMPULSE BUY −₹${e.amount}`, '#e23c3c');
        lesson('sale');
        navigator.vibrate?.(80);
        break;
      case 'scooter':
        play('hit', 0.8);
        world.hurt();
        ouch(1);
        toast(`CRASH! −₹${e.amount}`, '#e23c3c');
        nudge('crash', WORLD === 'forest' ? '🐗 Bumps cost coins. Swerve, or swipe ↑ to hop over logs and boars.' : WORLD === 'desert' ? '🌵 Bumps cost coins and speed. Swerve, or swipe ↑ to hop tumbleweeds and small rocks.' : '🛵 Crashes cost coins. Swerve, or swipe ↑ to hop over bikes and cars.');
        navigator.vibrate?.(80);
        break;
      case 'fee':
        play('wrong', 0.8);
        world.hurt();
        ouch(0.6);
        toast(`FEE −₹${e.amount}`, '#e23c3c');
        lesson('fee');
        navigator.vibrate?.(50);
        break;
      case 'fno':
        if (e.win) {
          play('celebrate', 0.6);
          toast(`F&O BET WON +₹${e.amount}`, '#b8862a');
        } else {
          play('wrong', 0.8);
          world.hurt();
          toast(`F&O BET LOST −₹${Math.abs(e.amount ?? 0)}`, '#e23c3c');
          navigator.vibrate?.(60);
        }
        nudge('fno_result', e.win ? '🎲 Lucky this time. Most F&O bets lose: SEBI found ~9 in 10 traders lose money.' : '🎲 That’s F&O: most bets lose. Safer gates grow your money for sure.');
        break;
      case 'aifMin':
        play('wrong', 0.5);
        toast(`AIF NEEDS ₹${e.amount}+ TO ENTER`, '#b8862a');
        nudge('aif_min', '💎 AIFs only accept big investors. Save more before you aim for one.');
        break;
      case 'combo':
        play('correct', 0.9);
        if (e.amount === 3 || !phone()) banner(`${e.amount}X`, e.amount === 3 ? 'COIN STREAK!' : 'COMBO!');
        break;
      case 'leap':
        nudge('leap', '🌉 Your Jump Fund carried you over! Each level needs a bigger fund.');
        music.sting();
        play('celebrate', 0.7);
        world.burst(0x4ade80, 24);
        toast('JUMP CLEARED! 🏦', '#148a55');
        break;
      case 'levelUp': {
        const names = WORLD_DISTRICTS[WORLD];
        const d = names ? names[(e.amount! - 1) % names.length] : hoodOf(e.amount! - 1);
        window.setTimeout(() => banner(`LEVEL ${e.amount}`, `${d.emoji} ${d.name}`), 900);
        break;
      }
      case 'fell':
        ending(s, 2.3);
        break;
      case 'booster': {
        play('correct', 0.8);
        world.burst(0x9ad7ff, 12);
        const b = e.booster!;
        nudge('b_' + b, { magnet: '🧲 Magnet: pulls in coins from every lane for a few seconds.', shield: '🛡️ FD Shield: your savings are protected from the next hit.', sip: '🔁 SIP: banks your coins automatically, every second.' }[b]);
        toast({ magnet: '🧲 COIN MAGNET!', shield: '🛡️ FD SHIELD!', sip: '🔁 SIP AUTO-BANK!' }[b], b === 'magnet' ? '#e23c3c' : b === 'shield' ? '#2f6fd6' : '#0f766e');
        if (b === 'sip') lesson('sip');
        break;
      }
      case 'blocked':
        play('bank', 0.7);
        toast('🛡️ SHIELD SAVED YOU!', '#2f6fd6');
        nudge('blocked', '🛡️ Your FD Shield absorbed the hit. Savings protected!');
        break;
      case 'autoBank':
        play('bank', 0.4);
        if (e.amount) toast(`SIP +₹${e.amount}`, '#0f766e');
        break;
      case 'spot':
        showSpot(s);
        if (s.spotsSeen.length >= Object.keys(SPOTS).length) walkthroughDone();
        play('correct', 0.35);
        break;
      case 'caught':
        ending(s, 1.6);
        break;
      case 'finished':
        finish(s);
        break;
    }
  }
}

let bannerTimer = 0;
function banner(big: string, small: string) {
  // Never on top of a lesson card or a walkthrough tip: wait until they're gone.
  if (lessonT > 0 || !spotEl.classList.contains('hidden') || !hintEl.classList.contains('hidden')) {
    window.setTimeout(() => banner(big, small), 600);
    return;
  }
  hud.querySelectorAll('.big-banner').forEach((b) => b.remove()); // one at a time, never stacked
  const el = document.createElement('div');
  el.className = 'big-banner';
  el.innerHTML = `${big}<small></small>`;
  el.querySelector('small')!.textContent = small;
  hud.appendChild(el);
  clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => el.remove(), 1500);
  window.setTimeout(() => el.remove(), 1600);
}

const HINTS: [number, string][] = [[0.8, 'Swipe ← → to move · ↑ to jump']];
function hints(t: number) {
  if (game?.walkthrough || game?.spot || hintsOff) return;
  if (hintStep < HINTS.length && t >= HINTS[hintStep][0]) {
    hintEl.textContent = HINTS[hintStep][1];
    hintEl.classList.remove('hidden');
    hintStep++;
    window.setTimeout(() => hintEl.classList.add('hidden'), 2600);
  }
}

// ---- Slow-mo money lessons: the first time a connection shows up, time slows, the camera turns
// to it and a cause → effect chain builds step by step. Each one plays once per player.
const LESSONS: Record<string, { good: boolean; title: string; chain: string[]; line: string }> = {
  bank: { good: true, title: 'Bank → Investing', chain: ['🪙 Pocket money', '🏦 Bank account', '📈 Index fund'], line: 'Your bank account is the doorway: from it you invest, and invested money grows faster than The Melt.' },
  casino: { good: false, title: 'Hot tip → Casino', chain: ['📱 “100x hot tip!”', '🎰 Gamble it', '🫠 Money melts'], line: 'Hot tips pull you into gambling. The house always wins.' },
  mall: { good: false, title: 'SALE → Easy loan', chain: ['🛍️ 70% OFF', '💳 Buy on EMI', '💸 Pay back 3x'], line: 'Cheap today on credit means far more tomorrow.' },
  gate: { good: true, title: 'Investing protects you', chain: ['🪙 Idle coins', '🟩 INVEST gate', '📈 Grows, Melt-proof'], line: 'Idle money melts. Banked money grows every second.' },
  sale: { good: false, title: 'Impulse buy', chain: ['🛍️ SALE stall', '🪙 Coins spent', '🫠 Melt closer'], line: 'Things you didn’t plan to buy eat your savings.' },
  fee: { good: false, title: 'Fees add up', chain: ['🧾 Small fee', '🔁 Every year', '📉 Big bite'], line: 'A 2% fee looks tiny but takes a big share over a lifetime.' },
  sip: { good: true, title: 'SIP: invest on autopilot', chain: ['🔁 Monthly SIP', '🏦 Auto-banks', '📈 Compounds'], line: 'A little invested every month, without thinking, beats timing the market.' },
};
// ?tips=1 replays the walkthrough and the money lessons from scratch.
if (params.has('tips')) {
  try {
    localStorage.removeItem('btm-walkthrough');
    localStorage.removeItem('btm_lessons');
  } catch {
    /* private mode */
  }
}
const seenLessons = new Set<string>(JSON.parse(localStorage.getItem('btm_lessons') ?? '[]') as string[]);
let lessonT = 0;
const LESSON_LEN = 2.4;
const lessonEl = $('lesson');
function lesson(key: string, focus: THREE.Object3D | null = null) {
  if (seenLessons.has(key) || lessonT > 0 || ff || !LESSONS[key]) return;
  // A LEVEL banner is up: wait for it (keeping the camera focus only while the place is still ahead).
  if (document.querySelector('.big-banner')) {
    window.setTimeout(() => lesson(key, focus && focus.position.z < -8 ? focus : null), 400);
    return;
  }
  seenLessons.add(key);
  try {
    localStorage.setItem('btm_lessons', JSON.stringify([...seenLessons]));
  } catch {
    /* private mode */
  }
  const l = LESSONS[key];
  lessonEl.className = `lesson ${l.good ? 'good' : 'bad'}`;
  $('lesson-title').textContent = l.title;
  $('lesson-line').textContent = l.line;
  const chain = $('lesson-chain');
  chain.replaceChildren();
  l.chain.forEach((c, i) => {
    if (i) {
      const arrow = document.createElement('i');
      arrow.textContent = '→';
      arrow.style.animationDelay = `${i * 0.45 - 0.1}s`;
      chain.append(arrow);
    }
    const step = document.createElement('span');
    step.textContent = c;
    step.style.animationDelay = `${i * 0.45}s`;
    chain.append(step);
  });
  world.focusObj = focus;
  lessonT = LESSON_LEN;
  play(l.good ? 'correct' : 'wrong', 0.6);
}
/** Time scale and camera focus while a lesson plays (ease into slow motion, hold, ease out). */
function lessonTick(realDt: number): number {
  if (lessonT <= 0) return 1;
  lessonT -= realDt;
  const p = 1 - lessonT / LESSON_LEN;
  const k = Math.min(1, p / 0.12, (1 - p) / 0.18);
  world.focusK = world.focusObj ? Math.max(0, k) : 0;
  if (lessonT <= 0) {
    lessonEl.classList.add('hidden');
    world.focusK = 0;
    world.focusObj = null;
    return 1;
  }
  return 1 - 0.65 * Math.max(0, k);
}

function walkthroughDone() {
  try {
    localStorage.setItem('btm-walkthrough', 'done');
  } catch {
    /* private mode */
  }
}

// ---- Walkthrough card: what's good, what's bad -------------------------------------------
const spotEl = $('spot');
let spotTimer = 0;
function showSpot(s: State) {
  if (!s.spot) return;
  const info = SPOTS[s.spot.spot];
  spotEl.className = `spot ${info.good ? 'good' : 'bad'}`;
  $('spot-badge').textContent = info.good ? '✓ GOOD' : '✗ BAD';
  $('spot-title').textContent = info.title;
  $('spot-line').textContent = info.line;
  $('spot-move').textContent = `👉 ${info.move}`;
  clearTimeout(spotTimer);
  spotTimer = window.setTimeout(() => hideSpot(true), phone() ? 3000 : 3600);
}
function hideSpot(release: boolean) {
  clearTimeout(spotTimer);
  spotEl.classList.add('hidden');
  if (release && game) releaseSpot(game);
}
spotEl.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  hideSpot(true);
});
$('spot-skip').addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  hideSpot(false);
  if (game) endWalkthrough(game);
  walkthroughDone();
});

function boosterHud(s: State) {
  for (const b of ['magnet', 'shield', 'sip'] as const) {
    const el = $(`b-${b}`);
    const left = s.boost[b];
    el.classList.toggle('hidden', left <= 0);
    if (left > 0) (el.querySelector('i') as HTMLElement).style.width = `${(left / BOOSTER_TIME[b]) * 100}%`;
  }
}

// ---- Pause ---------------------------------------------------------------------------------
let pausedByUser = false;
const pausePanel = $('pause');
function setPaused(on: boolean) {
  if (!game || game.over) return;
  pausedByUser = on;
  pausePanel.classList.toggle('hidden', !on);
  if (on) music.stop();
  else if (!muted) music.start();
  last = performance.now();
}
$('pause-btn').addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  setPaused(true);
});
$('resume').addEventListener('click', () => setPaused(false));
$('restart').addEventListener('click', () => {
  pausedByUser = false;
  pausePanel.classList.add('hidden');
  start();
});
$('menu').addEventListener('click', () => {
  pausedByUser = false;
  pausePanel.classList.add('hidden');
  music.stop();
  game = null;
  world.clear();
  hud.classList.add('hidden');
  startPanel.classList.remove('hidden');
});

function doBurst() {
  if (game && burst(game)) {
    music.sting();
    document.body.classList.add('bursting');
    window.setTimeout(() => document.body.classList.remove('bursting'), 2200);
  }
}
$('boost-btn').addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  doBurst();
});

// ---- Controls -----------------------------------------------------------------------------
window.addEventListener('keydown', (e) => {
  if (!game || game.over) {
    if ((e.key === 'Enter' || e.key === ' ') && !startPanel.classList.contains('hidden')) start();
    return;
  }
  if (e.key === 'p' || e.key === 'Escape') {
    setPaused(!pausedByUser);
    return;
  }
  if (e.key === 'm') {
    toggleMute();
    return;
  }
  if (pausedByUser) return;
  if (game.spot) hideSpot(true);
  if (e.key === 'Shift' || e.key === 'b') {
    doBurst();
    return;
  }
  if (e.key === 'ArrowLeft' || e.key === 'a') input(game, 'left');
  else if (e.key === 'ArrowRight' || e.key === 'd') input(game, 'right');
  else if (e.key === ' ' && game.boostMeter >= 1) doBurst();
  else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === ' ') input(game, 'jump');
  else return;
  e.preventDefault();
});
let touch: { x: number; y: number; used: boolean } | null = null;
canvas.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary) return; // a second finger never steers
  touch = { x: e.clientX, y: e.clientY, used: false };
});
// iOS edge swipes and notifications cancel the touch; drop it so the next tap isn't misread.
window.addEventListener('pointercancel', () => (touch = null));
window.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('pointermove', (e) => {
  if (!touch || touch.used || !game || game.over) return;
  const dx = e.clientX - touch.x;
  const dy = e.clientY - touch.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
  touch.used = true;
  if (game.spot) hideSpot(true);
  if (Math.abs(dx) > Math.abs(dy)) input(game, dx > 0 ? 'right' : 'left');
  else if (dy < 0) input(game, 'jump');
});
window.addEventListener('pointerup', (e) => {
  if (!e.isPrimary) return;
  // A quick tap (no swipe): tap the left or right side to switch lanes.
  if (touch && !touch.used && game && game.spot) hideSpot(true);
  else if (touch && !touch.used && game && !game.over && e.target === canvas) input(game, e.clientX < innerWidth / 2 ? 'left' : 'right');
  touch = null;
});

$('play').addEventListener('click', begin);

// ---- Leaderboard ---------------------------------------------------------------------------
const boardPanel = $('board');
let myName = '';
try {
  myName = localStorage.getItem('btm-name') ?? '';
} catch {
  /* ignore */
}
const dayShort = (d: number) => new Date(Date.UTC(Math.floor(d / 10000), (Math.floor(d / 100) % 100) - 1, d % 100)).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
/** Which board each view shows: 'today' | 'all'; null = pick (all time when today is quiet). */
let boardTab: 'today' | 'all' | null = null;
let endTab: 'today' | 'all' | null = null;
const markTabs = (root: HTMLElement, tab: 'today' | 'all') =>
  root.querySelectorAll<HTMLButtonElement>('.lb-tabs button').forEach((btn) => {
    btn.classList.toggle('on', btn.dataset.board === tab);
    btn.setAttribute('aria-selected', String(btn.dataset.board === tab));
  });
async function showBoard(highlight?: string) {
  boardPanel.classList.remove('hidden');
  const list = $('board-list');
  list.innerHTML = '<li class="muted">Loading…</li>';
  if (!leaderboardOn) {
    list.innerHTML = '<li class="muted">The leaderboard isn’t set up yet.</li>';
    return;
  }
  try {
    const b = await boards(seed);
    const tab = boardTab ?? (preferAllTime(b) ? 'all' : 'today');
    markTabs(boardPanel, tab);
    $('board-proof').textContent = proofLine(b);
    const rows = (tab === 'all' ? b.allTime : b.today).slice(0, 25);
    list.innerHTML = rows.length ? '' : `<li class="muted">${tab === 'today' ? 'No scores yet today. Be the first!' : 'No scores yet. Be the first!'}</li>`;
    rows.forEach((r, i) => {
      const li = document.createElement('li');
      if (highlight && r.name === highlight) li.className = 'me';
      li.innerHTML = `<span class="pos">${i + 1}</span><span></span><span>₹${r.score.toLocaleString('en-IN')}</span>`;
      li.children[1].textContent = r.name;
      if (tab === 'all') li.children[1].insertAdjacentHTML('beforeend', `<small>${dayShort(r.day)}</small>`);
      list.appendChild(li);
    });
  } catch {
    list.innerHTML = '<li class="muted">Couldn’t load the leaderboard. Check your connection.</li>';
  }
}
boardPanel.querySelectorAll<HTMLButtonElement>('.lb-tabs button').forEach((btn) =>
  btn.addEventListener('click', () => {
    boardTab = btn.dataset.board as 'today' | 'all';
    void showBoard(myName);
  }),
);
$('board-open').addEventListener('click', () => showBoard(myName));
$('board-close').addEventListener('click', () => boardPanel.classList.add('hidden'));
$<HTMLInputElement>('name').value = myName;
$<HTMLFormElement>('submit').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (!game) return;
  const g = game;
  const name = cleanName($<HTMLInputElement>('name').value);
  if (!name) return;
  myName = name;
  try {
    localStorage.setItem('btm-name', name);
  } catch {
    /* ignore */
  }
  const form = $('submit');
  form.classList.add('hidden');
  const ok = await submitScore(seed, { name, score: score(g), coins: g.coins }).catch(() => false);
  if (ok) track('leaderboard_post', { score: score(g) });
  const rank = $('rank');
  rank.classList.remove('hidden');
  if (!ok) {
    rank.textContent = 'Couldn’t post your score. Try again later.';
    form.classList.remove('hidden');
    return;
  }
  const b = await boards(seed, true).catch(() => null);
  const find = (rows: BoardRow[]) => rows.findIndex((r) => r.name === name && r.score === score(g) && r.day === seed) + 1;
  const pos = b ? find(b.today) : 0;
  const ever = b ? find(b.allTime) : 0;
  rank.textContent = pos
    ? `You’re #${pos} today${ever ? ` and #${ever} of all time` : ''}! 🏆 Tap to see the board.`
    : 'Posted! Tap to see the leaderboard.';
  void liveBoard(score(g), name);
  rank.onclick = () => showBoard(name);
});
$('again').addEventListener('click', start);
$<HTMLFormElement>('reflect').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const answer = $<HTMLInputElement>('reflect-a').value.trim().slice(0, 200);
  if (answer.length < 2) return;
  const ok = await sendReflection(answer, lastRun.level, lastRun.outcome).catch(() => false);
  try {
    localStorage.setItem('btm-reflected', '1');
  } catch {
    /* ignore */
  }
  track('reflection', { level: lastRun.level });
  $('reflect-note').textContent = ok ? 'Thanks! Now go use it. 🐢' : 'Thanks! (Couldn’t send it right now.)';
  $<HTMLInputElement>('reflect-a').disabled = true;
});
// Creator credits: name (linked), profile links when set, and contact.
{
  const parts = [`MADE BY ${X_URL || LINKEDIN_URL ? `<a href="${X_URL || LINKEDIN_URL}" target="_blank" rel="noopener">MILIND</a>` : 'MILIND'}`];
  if (X_URL) parts.push(`<a href="${X_URL}" target="_blank" rel="noopener">𝕏</a>`);
  if (LINKEDIN_URL) parts.push(`<a href="${LINKEDIN_URL}" target="_blank" rel="noopener">LINKEDIN</a>`);
  parts.push('<a href="tel:+918777074677">+91 87770 74677</a>');
  $('credits').innerHTML = parts.join(' · ');
}
$('end-menu').addEventListener('click', () => {
  endPanel.classList.add('hidden');
  game = null;
  world.clear();
  startPanel.classList.remove('hidden');
});
$<HTMLFormElement>('waitlist').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const note = $('wl-note');
  const contact = cleanContact($<HTMLInputElement>('wl-contact').value);
  if (!contact) {
    note.textContent = 'Please enter a valid email or 10-digit mobile number.';
    return;
  }
  const ok = await joinWaitlist(contact, 'web_game').catch(() => false);
  if (ok) track('waitlist_join', { kind: contact.includes('@') ? 'email' : 'phone' });
  note.textContent = ok ? '🎉 You’re on the list! We’ll tell you when Kip launches.' : 'Couldn’t save that. Please try again later.';
  if (ok) $<HTMLInputElement>('wl-contact').value = '';
});

// ---- Live leaderboard on the end screen (projected rank before posting) ----------------------
async function liveBoard(sc: number, postedAs?: string) {
  const panel = $('live-board');
  if (!leaderboardOn) {
    $('lb-rows').innerHTML = '<li class="gap">The global board opens soon.</li>';
    return;
  }
  let b: Boards;
  try {
    b = await boards(seed, !!postedAs);
  } catch {
    $('lb-rows').innerHTML = '<li class="gap">The global board opens soon. Your best is saved on this device.</li>';
    return;
  }
  lastEnd = { sc, postedAs };
  const tab = endTab ?? (preferAllTime(b) ? 'all' : 'today');
  markTabs(panel, tab);
  panel.classList.remove('hidden');
  const rows: { name: string; score: number; day?: number }[] = tab === 'all' ? b.allTime : b.today;
  const all = postedAs ? rows : [...rows, { name: 'YOU', score: sc, day: seed }].sort((x, y) => y.score - x.score);
  const me = postedAs ? all.findIndex((r) => r.name === postedAs && r.score === sc) : all.findIndex((r) => r.name === 'YOU' && r.score === sc);
  const list = $('lb-rows');
  list.innerHTML = '';
  const add = (i: number) => {
    const li = document.createElement('li');
    if (i === me) li.className = 'you';
    li.innerHTML = `<span>${i + 1}</span><span></span><span>${all[i].score.toLocaleString('en-IN')}</span>`;
    li.children[1].textContent = i === me && !postedAs ? 'YOU · UNSAVED' : all[i].name;
    const d = all[i].day;
    if (tab === 'all' && d && i !== me) li.children[1].insertAdjacentHTML('beforeend', `<small>${dayShort(d)}</small>`);
    list.appendChild(li);
  };
  for (let i = 0; i < Math.min(3, all.length); i++) add(i);
  if (me > 3) {
    const gap = document.createElement('li');
    gap.className = 'gap';
    gap.textContent = '⋯';
    list.appendChild(gap);
  }
  for (let i = Math.max(3, me - 1); i <= Math.min(all.length - 1, me + 1); i++) add(i);
  const ahead = me > 0 ? all[me - 1] : null;
  const where = tab === 'all' ? ' ALL TIME' : ' TODAY';
  $('lb-proj').textContent = me < 0 ? '' : `${postedAs ? 'RANK' : 'PROJECTED'} #${me + 1}${where}${ahead ? ` · ${(ahead.score - sc).toLocaleString('en-IN')} PTS BEHIND #${me}` : ' · TOP OF THE BOARD! 👑'}`;
  const proof = proofLine(b);
  if (proof) $('lb-proj').insertAdjacentHTML('beforeend', `<small class="lb-proof-end">${proof}</small>`);
}
let lastEnd: { sc: number; postedAs?: string } | null = null;
$('live-board').querySelectorAll<HTMLButtonElement>('.lb-tabs button').forEach((btn) =>
  btn.addEventListener('click', () => {
    endTab = btn.dataset.board as 'today' | 'all';
    if (lastEnd) void liveBoard(lastEnd.sc, lastEnd.postedAs);
  }),
);
// Social proof on the start poster: how many savers are already on the board.
if (leaderboardOn && !demo)
  void boards(seed)
    .then((b) => ($('poster-proof').textContent = proofLine(b)))
    .catch(() => undefined);

// ---- Share everywhere ------------------------------------------------------------------------
function setupSocials(s: State) {
  const url = `${SHARE_URL}?utm_source=web_game&utm_medium=social&utm_campaign=beat_the_melt`;
  const text = `I reached level ${s.level} (${score(s).toLocaleString('en-IN')} pts) in Beat The Melt 🐢💸 How far can your savings take you?`;
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(text);
  $('sh-wa').onclick = () => track('share', { method: 'whatsapp' });
  $('sh-x').onclick = () => track('share', { method: 'x' });
  $<HTMLAnchorElement>('sh-wa').href = `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;
  $<HTMLAnchorElement>('sh-x').href = `https://x.com/intent/post?text=${t}&url=${u}`;
  $('sh-copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      track('share', { method: 'copy' });
      $('sh-copy').textContent = 'Copied ✓';
      window.setTimeout(() => ($('sh-copy').textContent = 'Copy link'), 1600);
    } catch {
      /* ignore */
    }
  };
}

// ---- Sharing ------------------------------------------------------------------------------
async function shareCard(s: State): Promise<File | null> {
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1350;
  const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, 1350);
  gr.addColorStop(0, '#5b3f8c');
  gr.addColorStop(0.55, '#f08a7e');
  gr.addColorStop(1, '#ffd39a');
  g.fillStyle = gr;
  g.fillRect(0, 0, 1080, 1350);
  // The current frame of the game, as the backdrop.
  g.globalAlpha = 0.55;
  g.drawImage(canvas, 0, 0, 1080, (1080 * canvas.height) / canvas.width);
  g.globalAlpha = 1;
  g.fillStyle = 'rgba(255,248,236,0.95)';
  g.beginPath();
  g.roundRect(80, 300, 920, 760, 48);
  g.fill();
  g.fillStyle = '#148a55';
  g.textAlign = 'center';
  g.font = '800 40px Inter, sans-serif';
  g.fillText('BEAT THE MELT · MY FINANCIAL JOURNEY', 540, 390);
  g.fillStyle = '#1e2a3a';
  g.font = '800 170px "Baloo 2", sans-serif';
  g.fillText(`LEVEL ${s.level}`, 540, 600);
  g.font = '700 48px Inter, sans-serif';
  g.fillText(`${score(s).toLocaleString('en-IN')} points · ₹${Math.round(s.banked)} saved`, 540, 690);
  g.fillStyle = '#6d28d9';
  g.font = '800 56px "Baloo 2", sans-serif';
  g.fillText('How far can your savings take you?', 540, 850);
  g.fillStyle = '#5b6676';
  g.font = '600 34px Inter, sans-serif';
  g.fillText(SHARE_URL.replace(/^https?:\/\//, ''), 540, 960);
  try {
    const kip = new Image();
    kip.src = 'kip_back.webp';
    await kip.decode();
    g.drawImage(kip, 840, 1080, 150, 200);
  } catch {
    /* fine without */
  }
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
  return blob ? new File([blob], 'beat-the-melt.png', { type: 'image/png' }) : null;
}

function toastOnPanel(text: string) {
  const b = $('challenge');
  const old = b.textContent;
  b.textContent = text;
  window.setTimeout(() => (b.textContent = old), 1800);
}

// ---- Loop ---------------------------------------------------------------------------------
function resize() {
  world.resize(innerWidth, innerHeight);
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
let t = 0;
let paused = false;
document.addEventListener('visibilitychange', () => {
  paused = document.hidden;
  if (paused) music.stop();
  else if (game && !game.over && !muted) music.start();
  last = performance.now();
});

let smoothDt = 1 / 60;
// HUD writes only when the value changes: rewriting ~20 DOM nodes every frame costs layout work.
const hudCache = new Map<string, string>();
function setText(id: string, v: string) {
  if (hudCache.get(id) === v) return;
  hudCache.set(id, v);
  $(id).textContent = v;
}
/** Money counters: hop when they go up, flinch red when they drop. */
function setMoney(id: string, v: number) {
  const was = Number(hudCache.get(id) ?? 0);
  if (was === v) return;
  setText(id, String(v));
  // Melting and interest move it a rupee at a time; only a real gain or loss should show.
  const kind = v - was >= 3 ? 'up' : was - v >= 3 ? 'down' : '';
  if (kind) $(id).animate(kind === 'up' ? [{ transform: 'scale(1.4)', color: '#e08a00' }, { transform: 'scale(1)' }] : [{ transform: 'translateX(-4px)', color: '#ff6b5e' }, { transform: 'translateX(4px)', color: '#ff6b5e' }, { transform: 'none' }], { duration: kind === 'up' ? 220 : 320, easing: 'ease-out' });
}
function setStyle(id: string, prop: 'width' | 'height' | 'bottom', v: string) {
  const k = id + ':' + prop;
  if (hudCache.get(k) === v) return;
  hudCache.set(k, v);
  $(id).style[prop] = v;
}
function frame(now: number) {
  requestAnimationFrame(frame);
  const raw = Math.min((now - last) / 1000, 0.05);
  last = now;
  // Smooth frame pacing: rAF timestamps jitter by a millisecond or two, which reads as
  // micro-stutter at speed. Follow a running average of the frame time and snap to it while the
  // jitter is small; a real slow frame still passes through so the game never drifts.
  smoothDt += (raw - smoothDt) * 0.1;
  let dt = Math.abs(raw - smoothDt) < smoothDt * 0.25 ? smoothDt : raw;
  if (paused || pausedByUser) return;
  // While the story film plays, give the phone's video decoder the whole GPU: no 3D frames.
  if (!storyEl.classList.contains('hidden')) return;
  t += dt;
  if (game && !game.over && countdown > 0) {
    if (countdown > 50) return void world.update(game, 0, t, dt);
    countdown -= dt;
    paintCountdown();
    if (countdown <= 0) window.setTimeout(() => cdEl.classList.add('hidden'), 450);
    world.intro = Math.max(0, Math.min(1, 1 - (countdown - 0.3) / (COUNTDOWN - 0.6)));
    world.update(game, 0, t, dt);
  } else if (game && !game.over) {
    world.intro = 1;
    const before = game.distance;
    if (demo) autopilot(game);
    const slow = lessonTick(dt);
    dt *= slow;
    // Lessons wait for the walkthrough card and any other lesson, and only fire while the
    // linked places are still ahead and in view.
    if (!game.spot && lessonT <= 0) {
      const c = world.cues.shift();
      if (c && c.obj.position.z < -8 && game.distance > 120) lesson(c.kind, c.obj); // calm opening: concepts after the first stretch
    }
    step(game, dt);
    nearMisses(game);
    runT += dt;
    hints(runT);
    handleEvents(game);
    world.update(game, game.distance - before, t, dt);
    setMoney('pocket', Math.round(game.pocket));
    setMoney('banked', Math.round(game.banked));
    $('danger').classList.toggle('hidden', !(game.gap < 0.3 && game.pocket > COIN_VALUE));
    boosterHud(game);
    setText('clock', `LEVEL ${game.level}`);
    const need = jumpNeed(game.level);
    const saved = Math.round(game.levelSaved);
    setStyle('fund-fill', 'width', `${Math.min(100, (saved / need) * 100).toFixed(1)}%`);
    setText('fund-txt', `₹${saved} / ₹${need}`);
    const fund = $('fund');
    fund.classList.toggle('ready', saved >= need);
    const toJump = LEVEL_LEN - (game.distance % LEVEL_LEN);
    const warn = $('jump-warn');
    warn.classList.toggle('hidden', toJump > 110);
    warn.classList.toggle('ok', saved >= need);
    setText('jump-warn', saved >= need ? `✓ JUMP FUND READY · ${Math.round(toJump)} m` : `⚠ JUMP IN ${Math.round(toJump)} m · BANK ₹${need - saved} MORE!`);
    const kmh = Math.round(game.speed * 3.6);
    setText('speed', String(kmh));
    {
      const off = (188 - Math.min(1, kmh / 160) * 188).toFixed(1);
      if (hudCache.get('arc') !== off) { hudCache.set('arc', off); $('speed-arc').setAttribute('stroke-dashoffset', off); }
    }
    setStyle('boost-fill', 'width', `${(game.burstT > 0 ? (game.burstT / 2.2) * 100 : game.boostMeter * 100).toFixed(1)}%`);
    $('boost-btn').classList.toggle('ready', game.boostMeter >= 1 && game.burstT <= 0);
    const prog = (game.distance % LEVEL_LEN) / LEVEL_LEN;
    setStyle('jm-fill', 'height', `${(prog * 100).toFixed(1)}%`);
    setStyle('jm-kip', 'bottom', `${(prog * 100).toFixed(1)}%`);
    setStyle('jm-melt', 'bottom', `${(Math.max(0, prog - (game.gap * 0.35 + 0.02)) * 100).toFixed(1)}%`);
    music.intensity = Math.min(1, (1 - game.gap) * 0.9 + prog * 0.35);
  } else if (game) {
    $('jump-warn').classList.add('hidden');
    $('danger').classList.add('hidden');
    let move = 0;
    if (endT > 0) {
      // Fell: momentum carries Kip out over the gap before he drops.
      const q = endLen - endT;
      if (game.outcome === 'fell' && q < 0.6) {
        move = 9 * (1 - q / 0.6) * 1.9 * dt;
        for (const e of game.ents) e.z -= move;
      }
      endT -= dt;
      if (endT <= 0) finish(game);
    }
    world.update(game, move, t, dt);
  } else {
    // Attract mode: behind the menus, Kip plays the real game on autopilot.
    if (!attract || attract.over) {
      world.clear();
      attract = createGame(seed + 7, false, WORLD === 'forest');
    }
    const before = attract.distance;
    autopilot(attract);
    step(attract, dt);
    attract.events.length = 0;
    world.intro = 1;
    world.update(attract, attract.distance - before, t, dt);
  }
}
requestAnimationFrame(frame);
if (demo) start();
// Testing aid: ?story=6 shows the intro film paused at 6 s.
if (params.has('story')) {
  playStory(() => startPanel.classList.remove('hidden'));
  const v = $<HTMLVideoElement>('story-video');
  v.muted = true;
  v.addEventListener('loadeddata', () => {
    v.currentTime = Number(params.get('story'));
    v.pause();
  }, { once: true });
}
// Testing aid: ?demo=1&ff=20 (&end) fast-forwards the self-playing run by 20 seconds before drawing.
const ff = Number(params.get('ff')) || 0;
// Testing aid: ?demo=1&cam=0.2 freezes the run-intro camera at that point of the swing.
const g0 = game as State | null;
if (demo && params.has('cam') && g0) {
  const g: State = g0;
  countdown = 99;
  world.intro = Number(params.get('cam'));
  world.update(g, 0, 1, 1 / 60);
  requestAnimationFrame(() => world.update(g, 0, 1.05, 1 / 60));
}
if (demo && ff && game) {
  const g: State = game;
  const before = g.distance;
  for (let i = 0; i < ff * 60 && !g.over; i++) {
    autopilot(g);
    step(g, 1 / 60);
    if (i < ff * 60 - 30) g.events.length = 0;
    else handleEvents(g);
  }
  // Testing aid: &end ends the run right after the fast-forward, to see the end screen.
  if (params.has('end') && !g.over) {
    g.gap = -1;
    step(g, 1 / 60);
  }
  if (g.over) finish(g);
  t = ff;
  world.update(g, g.distance - before, t, 1 / 60);
  $('pocket').textContent = String(Math.round(g.pocket));
  $('banked').textContent = String(Math.round(g.banked));
}
Promise.all([loaded, document.fonts?.ready]).then(() =>
  window.setTimeout(() => {
    $('loading').classList.add('hidden');
    // Every visit opens on the story film as soon as the game has loaded, then the landing banner.
    // Switching worlds reloads the page: straight back to the poster, no film.
    let skipStory = false;
    try {
      skipStory = sessionStorage.getItem('btm-skip-story') === '1';
      sessionStorage.removeItem('btm-skip-story');
    } catch {
      /* ignore */
    }
    if (!startPanel.classList.contains('hidden') && (demo || params.has('nostory') || skipStory)) startPosterVideo();
    if (!demo && !params.has('story') && !params.has('nostory') && !skipStory) {
      startPanel.classList.add('hidden');
      track('story_play');
      playStory(() => startPanel.classList.remove('hidden'), true);
    }
  }, 350),
);
// An illustrated poster (public/poster.jpg), if there is one, replaces the drawn intro.
const posterImg = new Image();
posterImg.onload = () => startPanel.classList.add('has-art');
posterImg.src = 'poster.jpg';
/** Once the landing shows, the trailer loops silently behind it (only then, so it doesn't slow the intro film). */
function startPosterVideo() {
  const v = $<HTMLVideoElement>('poster-video');
  if (v.dataset.on) return void v.play().catch(() => {});
  v.dataset.on = '1';
  v.src = portrait() ? 'trailer_bg_m.mp4' : 'trailer_bg.mp4';
  v.addEventListener('playing', () => startPanel.classList.add('playing'), { once: true });
  v.play().catch(() => {});
}
new MutationObserver(() => {
  const v = $<HTMLVideoElement>('poster-video');
  if (startPanel.classList.contains('hidden')) v.pause();
  else startPosterVideo();
}).observe(startPanel, { attributes: true, attributeFilter: ['class'] });

// ---- World picker (start poster) ---------------------------------------------------------------
{
  const box = $('world-pick');
  for (const w of WORLDS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(w.id === WORLD));
    b.className = w.id === WORLD ? 'on' : '';
    b.innerHTML = `<span>${w.emoji}</span>${w.label}`;
    b.onclick = () => {
      if (w.id === WORLD) return;
      track('world_pick', { world: w.id });
      switchWorld(w.id);
    };
    box.appendChild(b);
  }
}
