# Blender props for Beat The Melt

You build game props in Blender with Python, headless. Never edit a .blend by hand.

- Blender: `/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python scripts/<file>.py -- <args>`
- One script per model (`scripts/build_<name>.py`), shared helpers in `scripts/kit.py`. Rerun after any change.
- Numbers first: every model starts as `parts/<name>.json` (cm, measured from a flat side/front reference) before any geometry.

## Rules
- Units: metres. Origin at the base centre (wheels/feet on z = 0). Forward (the nose) is -Y.
- Style: the game's soft clay look. Rounded, bevelled edges (2-6 cm, 2 segments), smooth shading, flat colours. No image textures except the shared palette.
- One material per model: a small palette texture, each part's UVs point at its colour cell. One draw call per vehicle.
- Budget: vehicles 12,000 triangles max, street props 3,000.
- Clay quality: body shells get "soft": 1 (subdivision) and 4-7 cm bevels; soft contact shadows are baked into vertex colours (AO) at export.
- Parts must touch their parent: gap 0 cm (checked by script, not by eye).
- After every build: print bounding size vs parts.json, triangle count and every gap, then render front, side, top (orthographic) and 3/4, and look at them.
- Max 3 fix rounds per model, then stop and show the user.
- Export `out/<name>.glb` (+Y up, modifiers applied). The game's model loader scales by height and turns it with `fwd` in `web-game/public/models/manifest.json`. A nose at -Y in Blender is `fwd: 3.14159` in the game.

## Corrections (each one the user gives goes here, so it doesn't happen twice)
- 2026-12-24 (user): "expecting better quality of clay modelling". Boxes with small bevels read as toys. Body shells need subdivision ("soft"), 4-7 cm bevels, baked AO, and the game's sheen clay material. Judge previews in Eevee, not Workbench.
- 2026-12-24: glass on a soft (subdivided) shell must sit 1.5-2.5 cm proud ("out"), or the shell shows through it.
- 2026-12-24: people built in code look like toy robots unless they're chunky: big head and helmet, full torso, limbs bent at the joints.
- Set pieces that sit at their real place in the game (flyover_break) load raw: list them in RAW in web-game/src/models.ts.
- Compress every GLB for the web: npx @gltf-transform/cli@4 optimize in.glb out.glb --compress meshopt --texture-compress false --simplify false
