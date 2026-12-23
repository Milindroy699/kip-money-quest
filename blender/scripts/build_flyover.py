"""The Emergency Fund Jump set piece: a broken flyover with a long drop to a little clay city.

Game layout (metres): road 8.8 wide, pavements 5 each side (deck +-9.4). Near edge y = 0,
far edge y = 11 (Blender +Y = ahead in the game). Road surface at z = 0; the city is 22 m below.
Run: Blender -b --factory-startup --python scripts/build_flyover.py
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh  # noqa: E402
import bpy  # noqa: E402
import kit  # noqa: E402

random.seed(7)
kit.reset()
b = kit.Builder(os.path.join(kit.ROOT, "parts", "flyover_break.json"))
ROAD, DECK, GAP, SLAB, DROP = 4.4, 9.4, 11.0, 1.2, 9.0


def poly_prism(pid, colour, plan, z0, z1, bevel=2.0, soft=0):
    """A plan outline (list of (x, y) metres) extruded between heights z0 and z1."""
    bm = bmesh.new()
    lo = [bm.verts.new((x, y, z0)) for x, y in plan]
    hi = [bm.verts.new((x, y, z1)) for x, y in plan]
    bm.faces.new(list(reversed(lo)))
    bm.faces.new(hi)
    n = len(plan)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new([lo[i], lo[j], hi[j], hi[i]])
    o = b._mesh_obj(pid, bm)
    return b._finish({"id": pid, "colour": colour, "bevel": bevel, "soft": soft, "segments": 2}, o)


def box(pid, colour, x0, x1, y0, y1, z0, z1, bevel=2.0, soft=0):
    return poly_prism(pid, colour, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z0, z1, bevel, soft)


def jagged(y_edge, sign, x0, x1, depth=0.7, step=0.55):
    """Points along a broken edge from x0 to x1: teeth reach up to `depth` toward the gap."""
    pts = []
    x = x0
    while x < x1 - 1e-6:
        pts.append((x, y_edge + sign * random.uniform(0.0, depth)))
        x = min(x1, x + random.uniform(step * 0.5, step * 1.3))
    pts.append((x1, y_edge + sign * random.uniform(0.0, depth)))
    return pts


def lip(name, y_back, y_edge, sign):
    """One broken deck end: asphalt + pavement top layer over a concrete slab, edge torn."""
    for (x0, x1, top) in ((-DECK, -ROAD, "pave"), (-ROAD, ROAD, "asphalt"), (ROAD, DECK, "pave")):
        edge = jagged(y_edge, sign, x0, x1)
        if sign > 0:
            plan = [(x0, y_back), (x1, y_back)] + list(reversed(edge))
        else:
            plan = list(edge) + [(x1, y_back), (x0, y_back)]
        poly_prism(f"{name}_top_{top}_{x0:.0f}", top, plan, -0.12, 0.012, bevel=1.5)
        # The slab under it crumbles back a little more, so the layers read.
        crumble = [(x, y - sign * random.uniform(0.05, 0.25)) for x, y in edge]
        plan2 = ([(x0, y_back), (x1, y_back)] + list(reversed(crumble))) if sign > 0 else (list(crumble) + [(x1, y_back), (x0, y_back)])
        poly_prism(f"{name}_slab_{x0:.0f}", "concrete", plan2, -SLAB, -0.12, bevel=3)
        # Rebar poking out of the torn face, some bent down.
        for _ in range(int((x1 - x0) / 1.1)):
            x = random.uniform(x0 + 0.2, x1 - 0.2)
            z = random.uniform(-SLAB + 0.25, -0.3)
            ln = random.uniform(0.35, 0.8)
            ystart = y_edge - sign * 0.05
            bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.018, depth=ln,
                                                location=(x, ystart + sign * ln / 2, z), rotation=(math.pi / 2 + sign * random.uniform(0.15, 0.6), 0, 0))
            b._finish({"id": f"{name}_rebar", "colour": "rust"}, bpy.context.active_object, bevel_cm=0)


# ---- the two torn deck ends ----
lip("near", -1.0, 0.0, +1)
lip("far", GAP + 1.0, GAP, -1)

# ---- hazard stripes and cones before the edge ----
for i in range(10):
    y = -5.6 + i * 0.5
    box(f"stripe{i}", "yellow" if i % 2 == 0 else "dark", -ROAD, ROAD, y, y + 0.5, 0.0, 0.012, bevel=0)
for x in (-ROAD - 1.2, -ROAD - 2.6, ROAD + 1.2, ROAD + 2.6):
    bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=0.22, radius2=0.05, depth=0.7, location=(x, -1.6, 0.35))
    b._finish({"id": "cone", "colour": "orange", "segments": 2}, bpy.context.active_object, bevel_cm=1.5)
    box("cone_band", "white", x - 0.13, x + 0.13, -1.73, -1.47, 0.32, 0.42, bevel=0.5)
    box("cone_base", "dark", x - 0.27, x + 0.27, -1.87, -1.33, 0.0, 0.05, bevel=1)

# ---- parapet walls along the flyover, both sides, before and after the gap ----
for (y0, y1) in ((-40.0, -0.4), (GAP + 0.4, GAP + 40.0)):
    for sx in (-1, 1):
        xi = sx * (DECK - 0.3)
        box("parapet", "concrete", min(xi, sx * DECK), max(xi, sx * DECK), y0, y1, 0.0, 1.0, bevel=5)
        box("parapet_band", "teal", min(xi, sx * DECK) - 0.01, max(xi, sx * DECK) + 0.01, y0, y1, 0.72, 0.84, bevel=1)
        # The deck's own slab under the parapet line, so the flyover edge reads from the side.
        box("deck_edge", "concrete_dark", min(xi, sx * DECK), max(xi, sx * DECK), y0, y1, -SLAB, 0.0, bevel=2)

# ---- a snapped pillar standing in the gap ----
cap_z = -2.6
box("pillar", "concrete", -0.8, 0.8, 4.7, 6.3, -DROP, cap_z, bevel=6, soft=1)
top = [(-0.8, 4.7), (0.8, 4.7), (0.8, 6.3), (-0.8, 6.3)]
bm = bmesh.new()
lo = [bm.verts.new((x, y, cap_z - 0.05)) for x, y in top]
hi = [bm.verts.new((x, y, cap_z + random.uniform(0.2, 0.9))) for x, y in top]
bm.faces.new(list(reversed(lo)))
bm.faces.new(hi)
for i in range(4):
    j = (i + 1) % 4
    bm.faces.new([lo[i], lo[j], hi[j], hi[i]])
b._finish({"id": "pillar_break", "colour": "concrete_dark"}, b._mesh_obj("pillar_break", bm), bevel_cm=4)
for _ in range(7):
    x, y = random.uniform(-0.6, 0.6), random.uniform(4.9, 6.1)
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.02, depth=random.uniform(0.5, 1.1), location=(x, y, cap_z + 0.6),
                                        rotation=(random.uniform(-0.4, 0.4), random.uniform(-0.4, 0.4), 0))
    b._finish({"id": "pillar_rebar", "colour": "rust"}, bpy.context.active_object, bevel_cm=0)

# ---- the little clay city far below ----
Z = -DROP
box("ground", "lawn", -46, 46, -22, 72, Z - 0.3, Z, bevel=0)
box("street", "road_low", -46, 46, 3.0, 8.0, Z, Z + 0.03, bevel=0)
box("street2", "road_low", -4.0, -1.0, -22, 72, Z, Z + 0.03, bevel=0)
cols = ["b1", "b2", "b3", "b4", "b5"]
for gx in range(-40, 41, 7):
    for gy in (-12.0, -4.5, 12.0, 19.5, 27.0, 36.0, 45.0, 54.0, 63.0):
        if -6 < gx < 1:
            continue
        w, d, h = random.uniform(4, 6), random.uniform(4, 6), random.uniform(2.5, 6.0)
        x, y = gx + random.uniform(-0.6, 0.6), gy + random.uniform(-0.6, 0.6)
        box("bld", random.choice(cols), x - w / 2, x + w / 2, y - d / 2, y + d / 2, Z, Z + h, bevel=25)
        box("roof", "roof", x - w / 2 + 0.3, x + w / 2 - 0.3, y - d / 2 + 0.3, y + d / 2 - 0.3, Z + h, Z + h + 0.35, bevel=8)
for _ in range(40):
    x, y = random.uniform(-42, 42), random.choice([random.uniform(1.2, 2.6), random.uniform(8.4, 9.8), random.uniform(30, 32)])
    box("trunk", "trunk", x - 0.12, x + 0.12, y - 0.12, y + 0.12, Z, Z + 1.1, bevel=3)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=random.uniform(0.8, 1.3), location=(x, y, Z + 1.9))
    b._finish({"id": "leaf", "colour": "leaf", "segments": 1}, bpy.context.active_object, bevel_cm=0)
for _ in range(7):
    x = random.uniform(-26, 26)
    y = random.choice([4.2, 6.8])
    box("car", random.choice(cols), x - 1.0, x + 1.0, y - 0.45, y + 0.45, Z + 0.1, Z + 0.75, bevel=18)
    box("car_top", "glass", x - 0.55, x + 0.5, y - 0.4, y + 0.4, Z + 0.75, Z + 1.15, bevel=12)

obj = b.join("flyover_break")
# join() grounds the lowest point at z = 0; put the road surface back at z = 0.
low = min(v.co.z for v in obj.data.vertices)
lowest_wanted = Z - 0.3
for v in obj.data.vertices:
    v.co.z += lowest_wanted - low + 0.0
obj.data.update()
tris = b.report(obj)
b.bake_ao(obj, samples=48)
b.render(obj, os.path.join(kit.ROOT, "renders", "flyover_break"))
b.export(obj, os.path.join(kit.ROOT, "out", "flyover_break.glb"))
print(f"RESULT flyover_break: {tris} triangles")
