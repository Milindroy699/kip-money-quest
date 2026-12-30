"""Leaf-cluster cards and undergrowth plants for the forest world, from Poly Haven scans (CC0).

blender -b --factory-startup --python scripts/build_foliage.py -- <scan dir> <out dir> [cards|plants]

cards:  puff_*.png, 512 px, straight alpha, colour x ambient shade (the game adds the sunlight).
plants: *.glb, one node per plant variant, pots and soil removed.
"""
import math
import random
import sys

import bpy
from mathutils import Euler, Matrix, Vector

SRC, OUT, WHAT = sys.argv[sys.argv.index("--") + 1:][:3]
random.seed(7)
R = random.uniform


def start():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 48
    sc.cycles.use_denoising = False
    sc.cycles.transparent_max_bounces = 32
    sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = 512
    sc.view_settings.view_transform = "Standard"
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 1.15
    return sc


def load(k):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f"{SRC}/{k}/{k}.gltf")
    new = [o for o in bpy.data.objects if o not in before]
    for m in bpy.data.materials:
        if m.use_nodes:
            for n in m.node_tree.nodes:
                if n.type == "BSDF_PRINCIPLED":
                    n.inputs["Roughness"].default_value = 1
                    for i in ("Specular IOR Level", "Metallic"):
                        for l in list(n.inputs[i].links):
                            m.node_tree.links.remove(l)
                        n.inputs[i].default_value = 0
    return {o.name: o for o in new if o.type == "MESH"}


def cam(size, z=0.0):
    sc = bpy.context.scene
    c = bpy.data.cameras.new("c")
    c.type = "ORTHO"
    c.ortho_scale = size
    c.clip_end = 200
    o = bpy.data.objects.new("c", c)
    o.location = (0, -50, z)
    o.rotation_euler = (math.pi / 2, 0, 0)
    sc.collection.objects.link(o)
    sc.camera = o


def dup(o, m):
    d = bpy.data.objects.new("d", o.data)
    d.matrix_world = m
    bpy.context.scene.collection.objects.link(d)
    return d


def pieces(o):
    """One object holding several plants in a row: split it by gaps along x."""
    import bmesh
    me = o.data
    xs = sorted((o.matrix_world @ v.co).x for v in me.vertices)
    cuts, last = [xs[0] - 1], xs[0]
    for x in xs:
        if x - last > 0.05:
            cuts.append((x + last) / 2)
        last = x
    cuts.append(xs[-1] + 1)
    out = []
    for a, b in zip(cuts, cuts[1:]):
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.transform(o.matrix_world)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not a < v.co.x < b], context="VERTS")
        if len(bm.verts) < 50:
            continue
        lo = min(v.co.z for v in bm.verts)
        cx = sum(v.co.x for v in bm.verts if v.co.z < lo + 0.03) / max(1, sum(v.co.z < lo + 0.03 for v in bm.verts))
        bm.transform(Matrix.Translation((-cx, 0, -lo)))
        m2 = bpy.data.meshes.new("p")
        bm.to_mesh(m2)
        for mt in me.materials:
            m2.materials.append(mt)
        out.append(bpy.data.objects.new("p", m2))
    return out


def outward(d):
    """Rotation taking a plant's up axis to d, with a random spin."""
    return d.to_track_quat("Z", "Y").to_matrix().to_4x4() @ Matrix.Rotation(R(0, 6.28), 4, "Z")


def ball(srcs, n, scale, r_in, squash=0.85):
    """Sprigs spread evenly over a ball (golden spiral), growing out and up: no holes, a soft outline."""
    for i in range(n):
        z = 1 - 1.75 * (i + 0.5) / n
        a = i * 2.39996
        q = math.sqrt(max(0, 1 - z * z))
        d = Vector((q * math.cos(a), q * math.sin(a), z))
        base = Vector((d.x, d.y, d.z * squash)) * r_in * R(0.45, 1.0)
        up = (d + Vector((0, 0, 0.45))).normalized()
        s = scale * R(0.8, 1.2)
        o = srcs[i % len(srcs)]
        dup(o, Matrix.Translation(base) @ outward(up) @ Matrix.Scale(s, 4))


def shot(name):
    bpy.context.scene.render.filepath = f"{OUT}/{name}.png"
    bpy.ops.render.render(write_still=True)


if WHAT == "cards":
    start()
    o = load("pachira_aquatica_01")
    src = [v for k, v in o.items() if "leaves" in k]
    for v in o.values():
        v.hide_render = True
    src = [bpy.data.objects.new("s", s.data) for s in src]  # drop their row offsets
    ball(src, 70, 0.72, 1.0)
    cam(4.0, 0.12)
    shot("puff_a")

    start()
    o = load("shrub_01")
    ps = [p for v in o.values() for p in pieces(v)]
    for v in o.values():
        v.hide_render = True
    ball(ps, 130, 1.75, 1.0)
    cam(3.35, 0.1)
    shot("puff_b")

    start()
    o = load("potted_plant_02")
    src = [bpy.data.objects.new("s", v.data) for k, v in o.items() if "leaves" in k]
    for v in o.values():
        v.hide_render = True
    ball(src, 34, 1.15, 0.95)
    cam(3.5, 0.1)
    shot("puff_c")

    # Hanging vines: strands of small sprigs, longest in the middle.
    start()
    o = load("shrub_01")
    ps = [p for v in o.values() for p in pieces(v)]
    for v in o.values():
        v.hide_render = True
    for k in range(11):
        x = -1.4 + k * 0.28 + R(-0.08, 0.08)
        L = R(1.3, 3.2)
        z = 1.6
        while z > 1.6 - L:
            f = (1.6 - z) / L
            e = Euler((math.pi + R(-0.6, 0.6), R(-0.7, 0.7), R(0, 6.28)))
            dup(ps[random.randrange(len(ps))], Matrix.Translation((x + 0.06 * math.sin(z * 3 + k), R(-0.1, 0.1), z)) @ e.to_matrix().to_4x4() @ Matrix.Scale(R(0.7, 1.15) * (1.15 - 0.5 * f), 4))
            z -= 0.085
    cam(3.4, 0)
    shot("puff_d")

if WHAT == "plants":
    def out(name, parts, budget):
        """parts: list of lists of objects; each becomes one variant."""
        bpy.ops.object.select_all(action="DESELECT")
        for i, objs in enumerate(parts):
            total = sum(len(x.data.polygons) for x in objs)
            for x in objs:
                me = x.data.copy()
                me.transform(x.matrix_world if x.users_collection else Matrix())
                n = bpy.data.objects.new(f"{name}_{i}", me)
                bpy.context.scene.collection.objects.link(n)
                n.location.x = i * 3
                md = n.modifiers.new("d", "DECIMATE")
                md.ratio = min(1, budget / total)
                n.select_set(True)
        bpy.ops.export_scene.gltf(filepath=f"{OUT}/{name}.glb", export_format="GLB", use_selection=True, export_apply=True, export_tangents=False)

    start()
    o = load("potted_plant_02")
    out("philodendron", [[v for k, v in o.items() if "leaves" in k]], 2600)
    start()
    o = load("pachira_aquatica_01")
    for v in o.values():
        v.location = (0, 0, 0)
    bpy.context.view_layer.update()
    # Leaves and bark of one plant share a node each; the game merges by material.
    root = []
    for l in "cd":
        root.append([v for k, v in o.items() if k.endswith(l)])
    out("pachira", root, 3200)
    start()
    o = load("shrub_01")
    out("broadleaf", [[p] for v in o.values() for p in pieces(v)][:3], 1800)
    start()
    o = load("periwinkle_plant")
    for v in o.values():
        v.location = (0, 0, 0)
    bpy.context.view_layer.update()
    out("periwinkle", [[v] for k, v in o.items() if "_01_" in k or "_02_" in k], 1700)
    start()
    o = load("weed_plant_02")
    for v in o.values():
        v.location = (0, 0, 0)
    bpy.context.view_layer.update()
    out("weed", [[v] for k, v in o.items() if "_a_" in k or "_b_" in k], 700)
