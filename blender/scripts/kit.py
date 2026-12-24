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
        if isinstance(spec_path, dict):
            self.spec = spec_path
        else:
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
        ao = nt.nodes.new("ShaderNodeVertexColor")
        ao.layer_name = "ao"
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        nt.links.new(tex.outputs["Color"], mix.inputs[6])
        nt.links.new(ao.outputs["Color"], mix.inputs[7])
        nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
        mat.name = "clay_palette"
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
        b = part.get("bevel", bevel_cm if bevel_cm is not None else max(0.5, min(7.0, size * 0.28)))
        if b > 0:
            mod = obj.modifiers.new("bevel", "BEVEL")
            mod.width = b / 100.0
            mod.segments = part.get("segments", 3)
            mod.profile = 0.5
            mod.limit_method = "ANGLE"
            mod.angle_limit = math.radians(35)
            mod.harden_normals = False
        soft = part.get("soft", 0)
        if soft:
            # Pillowy clay: subdivide the bevelled shell so its big faces bulge gently.
            sub = obj.modifiers.new("soft", "SUBSURF")
            sub.levels = soft
            sub.render_levels = soft
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        if soft:
            bpy.ops.object.shade_smooth()
        elif smooth:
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
            loc = (self.m(x), self.y(p["s"]), self.m(p["z"]))
            bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=self.m(p["r"]), depth=self.m(p["w"]), location=loc, rotation=(0, math.pi / 2, 0))
            self._finish(dict(p, segments=3), bpy.context.active_object, bevel_cm=min(p["w"] * 0.45, p["r"] * 0.3))
            bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=self.m(p["r"] * 0.58), depth=self.m(p["w"] + 0.8), location=loc, rotation=(0, math.pi / 2, 0))
            self._finish(dict(p, id=p["id"] + "_hub", colour="hub", segments=2), bpy.context.active_object, bevel_cm=1.5)
            bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=self.m(p["r"] * 0.22), depth=self.m(p["w"] + 3), location=loc, rotation=(0, math.pi / 2, 0))
            self._finish(dict(p, id=p["id"] + "_cap", colour="dark", segments=2), bpy.context.active_object, bevel_cm=1.0)

    def t_lamp(self, p):
        for x in p["x"]:
            bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=self.m(p["r"]), depth=0.035,
                                                location=(self.m(x), self.y(p["s"] - 1), self.m(p["z"])), rotation=(math.pi / 2, 0, 0))
            self._finish(p, bpy.context.active_object, bevel_cm=1.2)

    def t_sphere(self, p):
        sx, sy, sz = p.get("scale", [1, 1, 1])
        for x in p.get("x", [0]):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=p.get("seg", 18), ring_count=p.get("rings", 10), radius=self.m(p["r"]),
                                                 location=(self.m(x), self.y(p["s"]), self.m(p["z"])))
            o = bpy.context.active_object
            o.scale = (sx, sy, sz)
            bpy.ops.object.transform_apply(scale=True)
            self._finish(dict(p, segments=1), o, bevel_cm=0)

    def t_text(self, p):
        """Raised lettering (number plates, signs): real geometry in a palette colour.
        face: "back" (reads from behind the vehicle) or "front"."""
        bpy.ops.object.text_add(location=(self.m(p.get("x", 0)), self.y(p["s"]), self.m(p["z"])))
        o = bpy.context.active_object
        o.data.body = p["text"]
        o.data.size = self.m(p["size"])
        o.data.extrude = self.m(p.get("depth", 0.4)) / 2
        o.data.align_x = "CENTER"
        o.data.align_y = "CENTER"
        o.data.resolution_u = 2  # coarse curves: crisp letters at game distance, few triangles
        o.data.font = bpy.data.fonts.load(p["font"]) if p.get("font") else o.data.font
        if p.get("face", "back") == "back":
            o.rotation_euler = (math.radians(90), 0, math.radians(180))
        else:
            o.rotation_euler = (math.radians(90), 0, 0)
        bpy.ops.object.convert(target="MESH")
        o = bpy.context.active_object
        self._finish(p, o, bevel_cm=0, smooth=False)

    def t_flower(self, p):
        """A painted-style flower decal: 5 petals round a centre, flat on a back face."""
        petal_c, mid_c = p.get("colour", "white"), p.get("centre", "yellow")
        r = p["r"]
        for x in p.get("x", [0]):
            for k in range(5):
                a = k * math.tau / 5
                px, pz = x + math.cos(a) * r * 0.62, p["z"] + math.sin(a) * r * 0.62
                bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=4, radius=self.m(r * 0.48),
                                                     location=(self.m(px), self.y(p["s"]), self.m(pz)))
                o = bpy.context.active_object
                o.scale = (1, 0.25, 1)
                bpy.ops.object.transform_apply(scale=True)
                self._finish(dict(p, colour=petal_c), o, bevel_cm=0)
            bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=4, radius=self.m(r * 0.32),
                                                 location=(self.m(x), self.y(p["s"] + 0.4 * (1 if p.get("face", "back") == "back" else -1)), self.m(p["z"])))
            o = bpy.context.active_object
            o.scale = (1, 0.3, 1)
            bpy.ops.object.transform_apply(scale=True)
            self._finish(dict(p, colour=mid_c), o, bevel_cm=0)

    def t_facade(self, p):
        """A front-view outline (list of [x, z] cm) extruded from s0 to s1: gables, arches, signs."""
        s0, s1 = p["s"]
        bm = bmesh.new()
        a_ = [bm.verts.new((self.m(x), self.y(s0), self.m(z))) for x, z in p["points"]]
        b_ = [bm.verts.new((self.m(x), self.y(s1), self.m(z))) for x, z in p["points"]]
        bm.faces.new(a_)
        bm.faces.new(list(reversed(b_)))
        n = len(a_)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new([a_[i], a_[j], b_[j], b_[i]])
        self._finish(p, self._mesh_obj(p["id"], bm), bevel_cm=p.get("bevel", 2))

    def t_rope(self, p):
        """A rope hanging between two points (x, z cm) at depth s, sagging by `sag` cm."""
        (x0, z0), (x1, z1) = p["from"], p["to"]
        n = 10
        pts = []
        for i in range(n + 1):
            t = i / n
            pts.append(Vector((self.m(x0 + (x1 - x0) * t), self.y(p["s"]), self.m(z0 + (z1 - z0) * t - p["sag"] * 4 * t * (1 - t)))))
        for i in range(n):
            a_, b_ = pts[i], pts[i + 1]
            d = b_ - a_
            bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=self.m(p["r"]), depth=d.length + self.m(p["r"]),
                                                location=(a_ + b_) / 2)
            o = bpy.context.active_object
            o.rotation_mode = "QUATERNION"
            o.rotation_quaternion = d.to_track_quat("Z", "Y")
            self._finish(p, o, bevel_cm=0)

    def t_cone(self, p):
        """A cone (tree tiers, carrot nose, hat). axis: "z" (up) or "s" (pointing forward)."""
        for x in p.get("x", [0]):
            if p.get("axis", "z") == "z":
                z0, z1 = p["z"]
                bpy.ops.mesh.primitive_cone_add(vertices=p.get("seg", 20), radius1=self.m(p["r"]), radius2=self.m(p.get("r2", 0)),
                                                depth=self.m(z1 - z0), location=(self.m(x), self.y(p["s"]), self.m((z0 + z1) / 2)))
            else:
                bpy.ops.mesh.primitive_cone_add(vertices=p.get("seg", 12), radius1=self.m(p["r"]), radius2=0, depth=self.m(p["len"]),
                                                location=(self.m(x), self.y(p["s"] - p["len"] / 2), self.m(p["z"])), rotation=(math.radians(90), 0, 0))
            self._finish(p, bpy.context.active_object, bevel_cm=p.get("bevel", 2))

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
        u = Vector((-d.y, d.x)).normalized()  # forward-up, out of the cab face
        o = u * p.get("out", 0)
        n = u * 1.2
        pts = [(s0 + o.x, z0 + o.y), (s1 + o.x, z1 + o.y), (s1 + o.x + n.x, z1 + o.y + n.y), (s0 + o.x + n.x, z0 + o.y + n.y)]
        self._finish(p, self._prism(p["id"], pts, self.m(-p["w"] / 2), self.m(p["w"] / 2)), bevel_cm=0.5)

    def t_side_panel(self, p):
        parent = next(q for q in self.spec["parts"] if q["id"] == p["attach"])
        half = parent["w"] / 2 + p.get("out", 0)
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
        # Ground it: the lowest point (rounded tyres sit slightly above their centre-minus-radius) goes to z = 0.
        low = min(v.co.z for v in bm.verts)
        for v in bm.verts:
            v.co.z -= low
        bm.to_mesh(obj.data)
        bm.free()
        obj.data.update()
        bpy.context.view_layer.update()
        return obj

    def bake_ao(self, obj, samples=96):
        """Bake soft contact shadows into a vertex colour layer (travels with the GLB, free at run time)."""
        scene = bpy.context.scene
        scene.render.engine = "CYCLES"
        scene.cycles.device = "CPU"
        scene.cycles.samples = samples
        bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 0, 0))
        ground = bpy.context.active_object
        me = obj.data
        ca = me.color_attributes.new("ao", "BYTE_COLOR", "CORNER")
        me.color_attributes.active_color = ca
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        scene.render.bake.target = "VERTEX_COLORS"
        bpy.ops.object.bake(type="AO")
        bpy.data.objects.remove(ground)
        # Soften: AO 0..1 -> 0.5..1, with shadows leaning warm plum like the game's grade.
        for c in me.color_attributes["ao"].data:
            v = c.color[0]
            shade = 0.5 + 0.5 * v
            c.color = (min(1, shade * 1.0), min(1, shade * 0.95), min(1, shade * 0.98), 1.0)
        print("baked AO into vertex colours")

    def report(self, obj):
        obj.data.calc_loop_triangles()
        tris = len(obj.data.loop_triangles)
        lo, hi = self._aabb([obj])
        size = (hi - lo) * 100
        want = self.spec["size"]
        print("\n== size (cm): built vs parts.json ==")
        print(f"  length {size.y:6.1f} vs {want.get('length')}   width {size.x:6.1f} vs {want.get('width')}   height {size.z:6.1f} vs {want.get('height')}")
        print(f"  base z = {lo.z * 100:.2f} cm (must be 0)")
        print(f"== triangles: {tris} ==")
        return tris

    # ---- renders + export ----------------------------------------------------------------
    def render(self, obj, out_prefix, px=768):
        scene = bpy.context.scene
        scene.render.engine = "BLENDER_EEVEE"
        scene.view_settings.view_transform = "Standard"
        sun = bpy.data.lights.new("sun", "SUN")
        sun.energy = 3.2
        sun.color = (1.0, 0.9, 0.78)
        sun.angle = math.radians(12)
        sun_o = bpy.data.objects.new("sun", sun)
        sun_o.rotation_euler = (math.radians(52), 0, math.radians(35))
        scene.collection.objects.link(sun_o)
        bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, 0))
        floor = bpy.context.active_object
        fm = bpy.data.materials.new("floor")
        fm.use_nodes = True
        fm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.86, 0.84, 0.8, 1)
        floor.data.materials.append(fm)
        scene.render.resolution_x = px
        scene.render.resolution_y = px
        scene.render.film_transparent = False
        world = bpy.data.worlds.new("w")
        scene.world = world
        world.use_nodes = True
        world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.85, 0.83, 0.86, 1)
        world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.9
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
            cam.location = centre + off.normalized() * max(6.0, span * 2.4)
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
        bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                                  export_vertex_color="ACTIVE")
        print(f"exported {path} ({os.path.getsize(path) // 1024} KB)")


def args():
    return sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
