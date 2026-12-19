# Beat The Melt (web)

**Live:** https://milindroy699.github.io/kip-money-quest-site/play/

**Deploy:** `npm run build`, then copy `dist/` into `play/` of the `Milindroy699/kip-money-quest-site` repo and push (GitHub Pages).
Firebase project `finlit-finquest` (leaderboard `btmDays/{day}/scores`, `waitlist`), settings in `web-game/.env.local` (git-ignored):
`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_PROJECT_ID`, `VITE_GA_MEASUREMENT_ID`.

A 60-second 3D browser game for acquisition: Kip runs through a golden-hour Indian market,
grabbing coins, banking them at INVEST gates and dodging SALE stalls, FEE bars and scooters,
while The Melt (inflation) chases him. Every day has its own track (India date), friends can
challenge each other on the same track, and the end screen points to the app.

Three.js + Vite + TypeScript, no backend yet. About 1.5 MB built.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/
```

**Test aids:** `?demo=1` (Kip plays himself), `&ff=20` (fast-forward 20 s before drawing).
**Challenge links:** `?seed=20261219&score=900&from=Riya`.

`src/game.ts` holds the rules (no rendering, runs in Node), `src/world.ts` the 3D scene,
`src/main.ts` the loop, controls, HUD, sound and sharing. Art and sounds in `public/` come
from the app (`assets/characters`, `assets/sounds`).

**Deploy:** any static host. `dist/` can go to GitHub Pages (for example a `play/` folder of the
public site repo) or Vercel/Netlify. Store links and UTM tags are in `src/main.ts`.

**Next:** online leaderboard (Firebase, nickname only), analytics (GA4 or PostHog), city
skins (Mumbai, Delhi), and a QR code on the end screen for desktop players.
