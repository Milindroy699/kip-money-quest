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

---

## E. Hype trailer (Google Flow, 30 s, 16:9 and 9:16)

A launch trailer for social media and the landing page: fast, flashy, game-like. Five shots of
about 6 s each. Add **Kip, The Melt, the auto-rickshaw and the red bank** as ingredients. Music:
an energetic Indian-electronic beat with dhol and a sitar hook, building to a drop at shot 4.

**1. Cold open (6 s)**
```
[STYLE] Extreme close-up of a shiny gold coin spinning on a cobbled Indian street at golden hour, slow motion. A drop of glowing purple mist falls onto it and the coin starts to melt and drip. Hard cut feel, cinematic macro lens, shallow depth of field. No text.
```
**2. The chase begins (6 s)**
```
[STYLE] Low tracking shot racing just behind Kip (reference image) as he sprints down a soft-clay Indian market street, coins flying up as he grabs them, striped awnings and bunting whipping past, motion blur at the edges. Behind him The Melt (reference image) surges after him, huge and glowing purple, swallowing coins. High energy, fast camera, speed lines. No text.
```
**3. Dodge and swerve (6 s)**
```
[STYLE] Fast-cut action: Kip leaps over a red-and-white striped barrier with a "FEE" look to it, swerves past a flashing neon casino, ducks under a giant "SALE" banner, and weaves between auto-rickshaws and delivery scooters on a winding road that banks left and right. Dynamic camera swinging around him, slow-motion at the peak of the jump, then snapping back to full speed. No readable text.
```
**4. The broken bridge (6 s)**
```
[STYLE] Kip races up a flyover ramp toward a broken gap in the road, the far side across a long drop, The Melt right behind him. He hits a glowing green "INVEST" gate, gold coins swirl into a vault, and he launches into a huge heroic leap across the gap in slow motion, the city glowing below in the sunset, camera orbiting around him mid-air. Epic, triumphant. No text.
```
**5. Title beat (6 s)**
```
[STYLE] Kip lands safely on the far side and skids to a stop, turning to the camera with a confident grin and pushing his round glasses up. Behind him The Melt stops at the edge of the gap, frustrated and shrinking. Golden coins rain gently around Kip. The camera pulls back and up to reveal the whole soft-clay city at sunset. Leave the upper third clear for a title. No text.
```

Hand-off: save as `trailer_16x9.mp4` / `trailer_9x16.mp4`. I'll add the logo and "How far can
your savings take you? · Play free" end card, trim it to the beat, and use it on the landing page
and for social.

## F. Fixing the 3D models (they're shape-only right now)

The `.glb` files you made have **geometry but no colour or texture**, so they'd render grey.
In **Hunyuan3D-2** run the full pipeline ("Generate Shape" **and** "Generate Texture"; on the
Space, use the textured / "Gen Textured Shape" button), or use **TRELLIS**, which always outputs
textured GLBs. Also set the face count to about **20,000** (the Kip, Melt, bike, bus, bus stop, car,
newspaper and tree files are 1.5 million faces each, too heavy for phones). Re-export and drop them
in Downloads with the same names.
