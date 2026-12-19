# Story videos: inflation and compounding (Google Veo / Flow)

Two short story clips for younger players. They replace the "explain it with a graph" moment: the
lesson plays the clip, then the player tries the same idea on the interactive widget (the shrinking
chai basket, and the two money jars).

These are full scenes, not cut-out characters, so there's **no key-colour background**. Make them in
**Flow** so each shot can reuse the same Kip and The Melt "ingredients" (the character sheet stills
from `veo-characters.md`). That keeps them on-model from shot to shot.

**Format:** 9:16 vertical, 1080×1920, 8 seconds per shot, 24 fps. **Audio:** gentle music and soft
foley only. No dialogue or on-screen text: the app adds the captions, so they can be translated later.
**Style:** start every shot with **Style A** from `veo-characters.md` (stylised 3D, soft clay, warm
light), plus: *warm Indian small-town street, golden-hour light, cosy and playful, never scary.*

---

## 1. "The Shrinking Samosa" (inflation): 3 shots, about 24 s

**Idea in one line:** the same ₹100 note buys fewer samosas every year, because The Melt keeps
licking the prices up.

**Shot 1: Today (8 s)**
```
[STYLE A] A cheerful Indian street-food stall at golden hour, a glass case of golden samosas, a small chalkboard price tag on the counter. Kip, a small green tortoise with round glasses and a backpack, walks up holding a crisp green ₹100 note in both hands and hands it over proudly. The vendor's hands slide five samosas onto a leaf plate in front of Kip one by one, and Kip's eyes go wide with joy. Medium shot, gentle push-in, warm and cosy. No text, no dialogue, soft market ambience and a happy plucked-string melody.
```

**Shot 2: The Melt arrives (8 s)**
```
[STYLE A] Same samosa stall and framing as before. A soft glowing purple fog creature with a cheeky grin (The Melt) drifts in from the side, playful, not scary. It gives the chalkboard price tag a long slow lick, and the price tag stretches taller and glows purple. A calendar on the wall flips its pages fast in a magical swirl to show years passing. Kip watches, puzzled, still holding the same ₹100 note. Static camera, whimsical. No text, no dialogue, a cartoon slurp sound and a soft whoosh.
```

**Shot 3: Years later (8 s)**
```
[STYLE A] Same samosa stall, the calendar now many years later and the price tag tall and purple. Kip hands over the same green ₹100 note. The vendor's hands slide only two samosas onto the leaf plate. The three empty spots on the plate shimmer and melt into purple wisps that drift to The Melt, which floats nearby looking pleased. Kip looks at the note, then at the camera, with a thoughtful "hmm" expression. Slow push-in on Kip's face. No text, no dialogue, a gentle deflating sound, then a soft curious musical sting.
```

**Captions the app shows over it:** "Today: ₹100 = 5 samosas" → "Every year, The Melt (inflation) nudges prices up…" → "Same ₹100, years later: only 2 samosas."

---

## 2. "Snowball Hill" (compounding): 3 shots, about 24 s

**Idea in one line:** money that's invested grows, and what it grows by grows too, so it snowballs.
Money kept in a jar stays the same size.

**Shot 1: Two starts (8 s)**
```
[STYLE A] A gentle snowy hill in soft pastel light, cosy and magical, with a winding path down to a valley. At the top, Kip, a small green tortoise with round glasses and a backpack, pats a small snowball dotted with shiny gold coins. Beside him on a little shelf sits a glass jar holding the same handful of gold coins. Kip gives the snowball a tiny push down the hill. Wide shot, soft daylight, playful. No text, no dialogue, crisp snow crunches and a light bouncy melody.
```

**Shot 2: Rolling (8 s)**
```
[STYLE A] Tracking shot alongside the coin snowball rolling down the snowy hill. As it rolls it picks up more snow and more gold coins, and the new coins sparkle and seem to sprout tiny coins of their own, so it grows faster and faster. Little year markers (simple wooden posts with notches, no numbers) flash past at the side of the path. Joyful, magical, smooth camera. No text, no dialogue, rolling snow sounds and a building, happy musical swell.
```

**Shot 3: The difference (8 s)**
```
[STYLE A] At the bottom of the snowy valley a giant glittering snowball packed with gold coins rolls to a stop, towering over Kip, who throws his arms up in delight. Cut to the little glass jar on its shelf at the top of the hill: still the same small handful of coins, unchanged. Back to Kip beside the huge snowball, beaming at the camera. Static wide shot, then a gentle push-in. No text, no dialogue, a triumphant chime and soft cheering-style music.
```

**Captions the app shows over it:** "Kip invests his coins; the same coins sit in a jar." → "Growth earns more growth: that's compounding." → "Same start. Time made the difference."

---

## Hand-off

Save them as `design/source-art/stories/inflation_samosa_1.mp4` … `_3.mp4` and
`compounding_snowball_1.mp4` … `_3.mp4` (or as one stitched file each). Tell Claude when they're in;
the plan is a skippable "story" step at the start of the World 1 chai lesson and the World 2
simple-vs-compound lesson, with the captions above, played with `expo-video`.

## Status (19 Dec 2026)

Both stories are in the app as `video` lesson steps (`src/lessons/VideoStory.tsx`, captions in the lesson JSON):
- `assets/videos/inflation_samosa.mp4` from `1Final` (watermark removed, ₹50 drawn on the blank board) — World 1, lesson 1.
- `assets/videos/compounding_snowball.mp4` from `2Final` plus the jar shot from the first take of shot 3 — World 2, lesson 1.
