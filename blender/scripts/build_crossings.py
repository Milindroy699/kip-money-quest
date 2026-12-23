"""Overhead crossings you run under: a flyover (overpass) and a ropeway (towers + cables).
Built to the game's layout (metres, road centre at x = 0, road surface z = 0); loaded raw in the game.
Run: Blender -b --factory-startup --python scripts/build_crossings.py -- overpass|ropeway
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh  # noqa: E402
import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402
import kit  # noqa: E402

which = (kit.args() or ["overpass"])[0]
random.seed(11)
kit.reset()
b = kit.Builder(os.path.join(kit.ROOT, "parts", "crossings.json"))


def box(pid, colour, x0, x1, y0, y1, z0, z1, bevel=2.0, soft=0):
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]]
    for f in [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]:
        bm.faces.new([vs[i] for i in f])
    return b._finish({"id": pid, "colour": colour, "bevel": bevel, "soft": soft, "segments": 2}, b._mesh_obj(pid, bm))


def beam(pid, colour, p0, p1, r):
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=r, depth=d.length, location=(p0 + p1) / 2)
    o = bpy.context.active_object
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = d.to_track_quat("Z", "Y")
    return b._finish({"id": pid, "colour": colour}, o, bevel_cm=0)


def text(pid, colour, s, size, x, y, z):
    bpy.ops.object.text_add(location=(x, y, z))
    o = bpy.context.active_object
    o.data.body = s
    o.data.size = size
    o.data.extrude = 0.01
    o.data.align_x = "CENTER"
    o.data.align_y = "CENTER"
    o.data.resolution_u = 2
    o.rotation_euler = (math.radians(90), 0, 0)  # faces -Y: toward the player
    bpy.ops.object.convert(target="MESH")
    return b._finish({"id": pid, "colour": colour}, bpy.context.active_object, bevel_cm=0, smooth=False)


if which == "overpass":
    CL, DK, HALF = 6.5, 1.2, 4.0  # clearance, deck depth, half deck width (along the road)
    box("deck", "concrete", -46, 46, -HALF, HALF, CL, CL + DK, bevel=6)
    box("deck_lip", "concrete_dark", -46, 46, -HALF - 0.05, HALF + 0.05, CL - 0.05, CL + 0.25, bevel=3)
    for sy in (-1, 1):
        y0, y1 = (sy * HALF - 0.35, sy * HALF) if sy > 0 else (sy * HALF, sy * HALF + 0.35)
        box("parapet", "concrete", -46, 46, y0, y1, CL + DK, CL + DK + 0.95, bevel=5)
        box("band", "teal", -46, 46, y0 - 0.01, y1 + 0.01, CL + DK + 0.6, CL + DK + 0.75, bevel=1)
    for x in (-8.9, 8.9, -26, 26, -42, 42):
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.75, depth=CL, location=(x, 0, CL / 2))
        b._finish({"id": "pillar", "colour": "concrete", "soft": 0}, bpy.context.active_object, bevel_cm=4)
        box("pier_cap", "concrete_dark", x - 1.1, x + 1.1, -1.6, 1.6, CL - 0.55, CL, bevel=8)
        box("pier_foot", "concrete_dark", x - 1.0, x + 1.0, -1.0, 1.0, 0, 0.3, bevel=5)
    # Highway-green name board on the face toward the player.
    box("board", "green_sign", -3.2, 3.2, -HALF - 0.28, -HALF - 0.08, CL + 0.15, CL + 1.05, bevel=6)
    box("board_rim", "ink", -3.3, 3.3, -HALF - 0.1, -HALF - 0.06, CL + 0.08, CL + 1.12, bevel=2)
    text("board_text", "ink", "MG ROAD FLYOVER", 0.5, 0, -HALF - 0.3, CL + 0.6)
    # Little clay cars crossing on top.
    for x, y, c in ((-20, -1.8, "b1"), (-6, 1.8, "b3"), (12, -1.8, "b2"), (30, 1.8, "b4")):
        z = CL + DK
        box("car", c, x - 2.0, x + 2.0, y - 0.85, y + 0.85, z + 0.25, z + 1.05, bevel=22, soft=1)
        box("car_top", "glass", x - 1.1, x + 0.9, y - 0.75, y + 0.75, z + 1.05, z + 1.6, bevel=15)
        for wx in (x - 1.3, x + 1.3):
            for wy in (y - 0.8, y + 0.8):
                bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.32, depth=0.22, location=(wx, wy, z + 0.32), rotation=(math.pi / 2, 0, 0))
                b._finish({"id": "wheel", "colour": "tyre"}, bpy.context.active_object, bevel_cm=4)
else:
    H = 9.0
    for sx in (-1, 1):
        cx = sx * 10.8
        legs = [(cx + dx, dy) for dx in (-1.0, 1.0) for dy in (-1.0, 1.0)]
        tops = [(cx + dx * 0.45, dy * 0.45) for dx in (-1.0, 1.0) for dy in (-1.0, 1.0)]
        for (bx, by), (tx, ty) in zip(legs, tops):
            beam("leg", "steel", (bx, by, 0), (tx, ty, H), 0.13)
        # Cross-bracing on each face, every 2.5 m.
        for k in range(4):
            z0, z1 = k * 2.25, (k + 1) * 2.25
            f0, f1 = 1 - 0.55 * z0 / H, 1 - 0.55 * z1 / H
            for (ax, ay), (bx2, by2) in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
                beam("brace", "steel_dark", (cx + ax * f0, ay * f0, z0), (cx + bx2 * f1, by2 * f1, z1), 0.06)
        box("tower_foot", "concrete", cx - 1.5, cx + 1.5, -1.5, 1.5, 0, 0.5, bevel=8)
        box("crossarm", "yellow", cx - 0.7, cx + 0.7, -1.7, 1.7, H, H + 0.5, bevel=6)
        for sy in (-1.2, 1.2):
            bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.45, depth=0.18, location=(cx, sy, H + 0.15), rotation=(math.pi / 2, 0, 0))
            b._finish({"id": "sheave", "colour": "steel_dark"}, bpy.context.active_object, bevel_cm=3)
    # Two cables (one each way), sagging gently between and running off beyond the towers.
    for sy in (-1.2, 1.2):
        pts = []
        for i in range(41):
            x = -60 + i * 3
            sag = 0.7 * (1 - (x / 10.8) ** 2) if abs(x) < 10.8 else -0.4 * ((abs(x) - 10.8) / 49.2)
            pts.append((x, sy, H - 0.4 - max(0, sag)))
        for p0, p1 in zip(pts, pts[1:]):
            beam("cable", "cable", p0, p1, 0.035)

obj = b.join(which)
tris = b.report(obj)
b.bake_ao(obj, samples=48)
b.render(obj, os.path.join(kit.ROOT, "renders", which))
b.export(obj, os.path.join(kit.ROOT, "out", f"{which}.glb"))
print(f"RESULT {which}: {tris} triangles")
