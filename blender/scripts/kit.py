"""Shared helpers for building Beat The Melt props from a parts list (see ../CLAUDE.md).

Coordinates: parts.json uses cm with s = distance from the nose, z = height, x = across.
Blender gets metres with the nose toward -Y and the origin at the base centre.
"""
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


class Builder:
    def __init__(self, spec_path):
        with open(spec_path) as f:
            self.spec = json.load(f)
        self.L = self.spec["size"]["length"]
        self.names = list(self.spec["palette"].keys())
        self.objs = {}  # part id -> list of objects
        self.mat = self._palette_material()

    # ---- coordinates -------------------------------------------------------------------
    def y(self, s):
        return (s - self.L / 2) / 100.0

    @staticmethod
    def m(v):
        return v / 100.0

    # ---- palette: one material, each part's UVs point at its colour cell ----------------
    def _palette_material(self):
        n = len(self.names)
        img = bpy.data.images.new("palette", width=n, height=1, alpha=False)
        px = []
        for name in self.names:
            h = self.spec["palette"][name].lstrip("#")
            r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
            px += [r, g, b, 1.0]
        img.pixels = px
        img.pack()
        mat = bpy.data.materials.new("palette")
        mat.use_nodes = True
        nt = mat.node_tree
        bsdf = nt.nodes["Principled BSDF"]
        bsdf.inputs["Roughness"].default_value = 0.75
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        tex.interpolation = "Closest"
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        return mat

    def _paint(self, obj, colour):
        u = (self.names.index(colour) + 0.5) / len(self.names)
        me = obj.data
        if not me.uv_layers:
            me.uv_layers.new(name="UVMap")
        for loop_uv in me.uv_layers.active.data:
            loop_uv.uv = (u, 0.5)
        me.materials.clear()
        me.materials.append(self.mat)

    def _finish(self, part, obj, bevel_cm=None, smooth=True):
        obj.name = part["id"]
        self._paint(obj, part["colour"])
        size = min(obj.dimensions) * 100
        b = bevel_cm if bevel_cm is not None else max(0.4, min(5.0, size * 0.18))
        if b > 0:
            mod = obj.modifiers.new("bevel", "BEVEL")
            mod.width = b / 100.0
            mod.segments = 2
            mod.limit_method = "ANGLE"
            mod.angle_limit = math.radians(35)
            mod.harden_normals = False
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        if smooth:
            try:
                bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
            except Exception:
                bpy.ops.object.shade_smooth()
        obj.select_set(False)
        self.objs.setdefault(part["id"], []).append(obj)
        return obj

    @staticmethod
    def _mesh_obj(name, bm):
        me = bpy.data.meshes.new(name)
        bm.normal_update()
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        obj = bpy.data.objects.new(name, me)
        bpy.context.collection.objects.link(obj)
        return obj

    def _prism(self, name, pts_sz, x0, x1):
        """A side outline (list of (s, z) in cm) extruded across from x0 to x1 (metres)."""
        bm = bmesh.new()
        a = [bm.verts.new((x0, self.y(s), self.m(z))) for s, z in pts_sz]
        b = [bm.verts.new((x1, self.y(s), self.m(z))) for s, z in pts_sz]
        bm.faces.new(a)
        bm.faces.new(list(reversed(b)))
        n = len(pts_sz)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new([a[i], a[j], b[j], b[i]])
        return self._mesh_obj(name, bm)

    # ---- part types ----------------------------------------------------------------------
    def build(self):
        for p in self.spec["parts"]:
            getattr(self, "t_" + p["type"])(p)

    def t_box(self, p):
        s0, s1 = p["s"]
        z0, z1 = p["z"]
        for x in p.get("x", [0]):
            pts = [(s0, z0), (s1, z0), (s1, z1), (s0, z1)]
            self._finish(p, self._prism(p["id"], pts, self.m(x - p["w"] / 2), self.m(x + p["w"] / 2)))

    def t_outline(self, p):
        self._finish(p, self._prism(p["id"], p["points"], self.m(-p["w"] / 2), self.m(p["w"] / 2)), bevel_cm=p.get("bevel", 4))

    def t_front_box(self, p):
        z0, z1 = p["z"]
        for x in p.get("x", [0]):
            pts = [(p["s"] - 2.5, z0), (p["s"] + 1, z0), (p["s"] + 1, z1), (p["s"] - 2.5, z1)]
            self._finish(p, self._prism(p["id"], pts, self.m(x - p["w"] / 2), self.m(x + p["w"] / 2)), bevel_cm=0.8)

    def t_back_box(self, p):
        z0, z1 = p["z"]
        for x in p.get("x", [0]):
            pts = [(p["s"] - 1, z0), (p["s"] + 1.5, z0), (p["s"] + 1.5, z1), (p["s"] - 1, z1)]
            self._finish(p, self._prism(p["id"], pts, self.m(x - p["w"] / 2), self.m(x + p["w"] / 2)), bevel_cm=0.6)

    def t_wheel(self, p):
        for x in p["x"]:
            bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=self.m(p["r"]), depth=self.m(p["w"]),
                                                location=(self.m(x), self.y(p["s"]), self.m(p["z"])), rotation=(0, math.pi / 2, 0))
            self._finish(p, bpy.context.active_object, bevel_cm=4)
            bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=self.m(p["r"] * 0.5), depth=self.m(p["w"] + 1.2),
                                                location=(self.m(x), self.y(p["s"]), self.m(p["z"])), rotation=(0, math.pi / 2, 0))
            self._finish(dict(p, id=p["id"] + "_hub", colour="hub"), bpy.context.active_object, bevel_cm=1.2)

    def t_lamp(self, p):
        for x in p["x"]:
            bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=self.m(p["r"]), depth=0.035,
                                                location=(self.m(x), self.y(p["s"] - 1), self.m(p["z"])), rotation=(math.pi / 2, 0, 0))
            self._finish(p, bpy.context.active_object, bevel_cm=1.2)

    def t_pole(self, p):
        z0, z1 = p["z"]
        for x in p["x"]:
            bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=self.m(p["r"]), depth=self.m(z1 - z0),
                                                location=(self.m(x), self.y(p["s"]), self.m((z0 + z1) / 2)))
            self._finish(p, bpy.context.active_object, bevel_cm=0)

    def t_bar(self, p):
        bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=self.m(p["r"]), depth=self.m(p["w"]),
                                            location=(0, self.y(p["s"]), self.m(p["z"])), rotation=(0, math.pi / 2, 0))
        self._finish(p, bpy.context.active_object, bevel_cm=0.5)

    def t_strut(self, p):
        (s0, z0), (s1, z1) = p["from"], p["to"]
        d = Vector((s1 - s0, z1 - z0))
        n = Vector((-d.y, d.x)).normalized() * (p["w"] / 2)
        pts = [(s0 + n.x, z0 + n.y), (s1 + n.x, z1 + n.y), (s1 - n.x, z1 - n.y), (s0 - n.x, z0 - n.y)]
        for x in p["x"]:
            self._finish(p, self._prism(p["id"], pts, self.m(x - p["w"] / 2), self.m(x + p["w"] / 2)), bevel_cm=0.6)

    def t_arc(self, p):
        a0, a1 = (math.radians(v) for v in p["deg"])
        steps = 12
        outer, inner = [], []
        for i in range(steps + 1):
            t = a0 + (a1 - a0) * i / steps
            outer.append((p["s"] - p["r_out"] * math.cos(t), p["z"] + p["r_out"] * math.sin(t)))
            inner.append((p["s"] - p["r_in"] * math.cos(t), p["z"] + p["r_in"] * math.sin(t)))
        pts = outer + list(reversed(inner))
        bm = bmesh.new()
        x0, x1 = self.m(-p["w"] / 2), self.m(p["w"] / 2)
        a = [bm.verts.new((x0, self.y(s), self.m(z))) for s, z in pts]
        b = [bm.verts.new((x1, self.y(s), self.m(z))) for s, z in pts]
        n = len(pts)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new([a[i], a[j], b[j], b[i]])
        # End caps as quads between matching outer/inner points.
        for i in range(steps):
            oi, oj = i, i + 1
            ii, ij = n - 1 - i, n - 2 - i
            bm.faces.new([a[oi], a[ii], a[ij], a[oj]])
            bm.faces.new([b[oj], b[ij], b[ii], b[oi]])
        self._finish(p, self._mesh_obj(p["id"], bm), bevel_cm=1.0)

    def t_slant_panel(self, p):
        (s0, z0), (s1, z1) = p["from"], p["to"]
        d = Vector((s1 - s0, z1 - z0))
        n = Vector((-d.y, d.x)).normalized() * 1.2  # forward-up, out of the cab face
        pts = [(s0, z0), (s1, z1), (s1 + n.x, z1 + n.y), (s0 + n.x, z0 + n.y)]
        self._finish(p, self._prism(p["id"], pts, self.m(-p["w"] / 2), self.m(p["w"] / 2)), bevel_cm=0.5)

    def t_side_panel(self, p):
        parent = next(q for q in self.spec["parts"] if q["id"] == p["attach"])
        half = parent["w"] / 2
        for side in (-1, 1):
            x0, x1 = (half, half + 1.0) if side > 0 else (-half - 1.0, -half)
            self._finish(p, self._prism(p["id"], p["points"], self.m(x0), self.m(x1)), bevel_cm=0.4)

    # ---- checks ------------------------------------------------------------------------
    @staticmethod
    def _aabb(objs):
        lo = Vector((1e9, 1e9, 1e9))
        hi = Vector((-1e9, -1e9, -1e9))
        for o in objs:
            for c in o.bound_box:
                w = o.matrix_world @ Vector(c)
                lo = Vector(map(min, lo, w))
                hi = Vector(map(max, hi, w))
        return lo, hi

    @staticmethod
    def _gap(a, b):
        (alo, ahi), (blo, bhi) = a, b
        d = [max(0.0, blo[i] - ahi[i], alo[i] - bhi[i]) for i in range(3)]
        return math.sqrt(sum(v * v for v in d))

    def check(self):
        ok = True
        print("\n== gaps (cm, must be 0) ==")
        for p in self.spec["parts"]:
            if not p.get("attach"):
                continue
            g = self._gap(self._aabb(self.objs[p["id"]]), self._aabb(self.objs[p["attach"]])) * 100
            flag = "OK" if g < 0.05 else "GAP"
            ok &= g < 0.05
            print(f"  {p['id']:<18} -> {p['attach']:<18} {g:6.2f}  {flag}")
        return ok

    def join(self, name):
        objs = [o for lst in self.objs.values() for o in lst]
        for o in objs:
            bpy.context.view_layer.objects.active = o
            for mod in list(o.modifiers):
                bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
        obj = bpy.context.active_object
        obj.name = name
        obj.data.name = name
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
        bm.to_mesh(obj.data)
        bm.free()
        return obj

    def report(self, obj):
        obj.data.calc_loop_triangles()
        tris = len(obj.data.loop_triangles)
        lo, hi = self._aabb([obj])
        size = (hi - lo) * 100
        want = self.spec["size"]
        print("\n== size (cm): built vs parts.json ==")
        print(f"  length {size.y:6.1f} vs {want['length']}   width {size.x:6.1f} vs {want['width']}   height {size.z:6.1f} vs {want['height']}")
        print(f"  base z = {lo.z * 100:.2f} cm (must be 0)")
        print(f"== triangles: {tris} ==")
        return tris

    # ---- renders + export ----------------------------------------------------------------
    def render(self, obj, out_prefix, px=768):
        scene = bpy.context.scene
        scene.render.engine = "BLENDER_WORKBENCH"
        scene.display.shading.light = "STUDIO"
        scene.display.shading.color_type = "TEXTURE"
        scene.display.shading.show_cavity = True
        scene.display.shading.show_shadows = True
        scene.render.resolution_x = px
        scene.render.resolution_y = px
        scene.render.film_transparent = False
        world = bpy.data.worlds.new("w")
        scene.world = world
        world.color = (0.93, 0.93, 0.93)
        lo, hi = self._aabb([obj])
        centre = (lo + hi) / 2
        span = max(hi - lo) * 1.15
        target = bpy.data.objects.new("target", None)
        target.location = centre
        scene.collection.objects.link(target)
        cam_data = bpy.data.cameras.new("cam")
        cam = bpy.data.objects.new("cam", cam_data)
        scene.collection.objects.link(cam)
        scene.camera = cam
        con = cam.constraints.new("TRACK_TO")
        con.target = target
        con.track_axis = "TRACK_NEGATIVE_Z"
        con.up_axis = "UP_Y"
        views = {
            "side": (Vector((6, 0, 0)), True),       # nose on the left, like the reference
            "front": (Vector((0, -6, 0)), True),
            "back": (Vector((0, 6, 0)), True),
            "top": (Vector((0, 0.001, 6)), True),
            "front34": (Vector((3.2, -4.0, 2.2)), False),
            "rear34": (Vector((-3.2, 4.0, 2.2)), False),
        }
        for name, (off, ortho) in views.items():
            cam.location = centre + off
            cam_data.type = "ORTHO" if ortho else "PERSP"
            cam_data.ortho_scale = span
            cam_data.lens = 50
            scene.render.filepath = f"{out_prefix}_{name}.png"
            bpy.ops.render.render(write_still=True)
        print(f"renders: {out_prefix}_*.png")

    def export(self, obj, path):
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True)
        print(f"exported {path} ({os.path.getsize(path) // 1024} KB)")


def args():
    return sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
