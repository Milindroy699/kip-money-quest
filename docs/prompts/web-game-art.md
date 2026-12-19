# Beat The Melt: art and video prompts (Google Flow, Nano Banana, image-to-3D)

Everything here uses one look, so the game, the intro and the trailer match:

> **STYLE:** premium soft-clay 3D diorama, like a handcrafted stop-motion world: rounded bevelled
> shapes, matte pastel materials with a gentle subsurface glow, chunky proportions, warm golden-hour
> light with long soft shadows, a slight tilt-shift depth of field, an Indian city street (Bengaluru
> or Mumbai flavour), cosy and playful, never scary. Palette: teal #2e8f9a, mustard #f6c94c, coral
> #f39a6b, cream #fff4dc, with The Melt's glowing purple #8b5cf6 as the only cold colour.

Use Kip's and The Melt's character sheets (`design/source-art/`) as **ingredients** in Flow (or
reference images in Nano Banana) in every shot, so they stay on-model.

---

## A. Intro film in Google Flow (about 24 s, 3 shots of 8 s, 16:9 and 9:16)

It plays once before the first run (skippable) and doubles as the launch trailer. No dialogue and
no on-screen text: the game adds the captions ("Inflation is melting everyone's money…").

**Shot 1: The town (8 s)**
```
[STYLE] Slow aerial push-in over a soft-clay Indian market street at golden hour: striped fruit-stall awnings, colourful bunting, yellow-and-green auto-rickshaws, a pink jacaranda tree shedding petals, an elevated metro line on pillars, a grand red heritage bank building with white columns. Tiny clay townsfolk buy chai and sweets with shiny gold coins. Warm, happy, bustling. No text, no dialogue; gentle festive music with a plucked sitar melody.
```

**Shot 2: The Melt rises (8 s)**
```
[STYLE] Same street, the light shifting to dusk. The Melt, the big soft glowing purple fog creature from the reference image, rises over the rooftops with a cheeky grin. Wherever its purple mist touches, gold coins in people's hands shrink and drip away, price tags on the stalls stretch taller, a casino's neon sign and a "SALE" banner flicker on to lure people in, and a stretch of flyover in the distance cracks and breaks apart. Ominous but playful. Slow camera drift. No text, no dialogue; the music turns tense with a low rumble.
```

**Shot 3: Kip's mission (8 s)**
```
[STYLE] Kip, the small green tortoise with round dark glasses and a little backpack from the reference image, stands on a rooftop at dusk looking out at the melting town, The Melt's purple glow in the distance. He tightens his backpack straps, a determined little smile, then turns and jumps down to the street and starts running toward the camera, gold coins sparkling on the road ahead. Camera low and heroic, slight dolly back. No text, no dialogue; the music builds to an energetic beat.
```

Save as `web-game/public/intro.mp4` (and `intro_916.mp4` for phones), 720p, under 6 MB each. I'll
add it before the first run, with captions and a Skip button.

---

## B. Landing poster (Nano Banana, no text)

Save as `web-game/public/poster.jpg`. The game draws the logo and buttons over it.

**16:9 (desktop), about 2400×1350:**
```
[STYLE] Key art for a mobile game: Kip (reference image) running toward the camera down a soft-clay Indian market street at golden hour, mid-stride, determined smile, gold coins flying around him. Behind him, filling the background, The Melt (reference image) towers over the rooftops, glowing purple, reaching for the coins, which drip as it touches them. Around the street: striped awnings, bunting, an auto-rickshaw, a red heritage bank with columns, a broken flyover in the distance with a gap in the middle. Keep the left third darker and calmer (sky and shadowed buildings) for a logo and buttons. Cinematic, high detail. No text, no letters, no logos, no watermark.
```
**9:16 (phones), about 1350×2400:** the same, but Kip in the upper half, The Melt looming above, and the
bottom 40% calmer (road) for the logo and buttons.

---

## C. 3D world assets (Nano Banana render → Hunyuan3D-2 or TRELLIS → `.glb`)

For each one, make a clean render on a plain light-grey background in three-quarter view, then
upload it to the **Hunyuan3D-2** or **TRELLIS** Hugging Face Space (free) and download the `.glb`.
Keep each under about 1.5 MB (10–25k faces). Put them in `web-game/public/models/` with these names.

1. **`kip.glb`: 3D Kip running** (the biggest upgrade: he's a flat image today)
```
[STYLE] Kip, the small green tortoise from the reference image (round dark glasses, little brown backpack, cream belly shell), mid-run pose, seen from three-quarter rear, full body, centred, plain light grey background, even studio light, no shadow on the ground.
```
2. **`flyover_straight.glb`: elevated flyover section**
```
[STYLE] One straight 12-metre section of an Indian city flyover as a standalone model: a raised concrete road deck with three lanes, white lane dashes, yellow-and-black kerbs, low concrete side barriers with painted stripes, held up by two chunky rounded concrete pillars. Three-quarter view from above, plain light grey background.
```
3. **`flyover_ramp.glb`: on-ramp** (the same deck sloping from street level up to flyover height, 20 m long).
4. **`flyover_broken.glb`: the Emergency Fund Jump**
```
[STYLE] The end of an Indian city flyover that has broken off: the deck ends in jagged cracked concrete with bent rebar poking out, a few chunks falling, a yellow-and-black striped warning barrier and a small orange warning lamp at the edge, one pillar below. Three-quarter view, plain light grey background.
```
5. **`subway_portal.glb`: city subway entrance**
```
[STYLE] The entrance to a road tunnel under a city: a chunky rounded teal concrete portal arch over three lanes, cream tiled walls inside with a teal stripe, strip lights on the ceiling glowing warm, a little plant box on top. Front three-quarter view, plain light grey background.
```
6. **Hero landmarks** (one model each, facing the road):
   `bank.glb` (red heritage court-style bank with white columns and dome),
   `casino.glb` (purple building with a pink neon marquee and giant dice),
   `exchange.glb` (glass tower with a ticker band and a big green rising arrow),
   `mall.glb` (glassy mall with a huge red SALE banner),
   `auto.glb` (yellow-and-green auto-rickshaw),
   `delivery_bike.glb` (scooter with a big delivery box, generic colours, no brand names).
   Prompt pattern: `[STYLE] A standalone <landmark>, front three-quarter view, plain light grey background, no text on signs.`
   I'll add the signs in the game, so they stay readable and can be translated.

**Note on brands:** keep everything generic (no real bank, app or company names or logos). The
game's signs are invented, such as "CITY SUBWAY" and "INDEX FUND MART".

---

## D. What's possible without these assets (already in the game)

Rolling hills and S-bends, a curved horizon, an enclosed subway section, a broken-flyover jump at
each level's end, district gateways, landmarks, traffic, a live attract mode behind the menu, and
a speed blur. The assets above replace the hand-built shapes with richer models: same layout, much
more polish.
