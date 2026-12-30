"""Sculpted clay traffic: car, taxi, auto, bus, rider, rider_xmas, moto.

Unlike build_vehicle.py (extruded outlines), bodies here are lofted shells: superellipse sections that
swell, taper and close with rounded ends, so no panel is ever flat. Windows and trims are clay inlays
pressed onto the shell (projected on it, slightly proud, with a rounded lip).

Run: Blender -b --factory-startup --python scripts/build_clay_vehicles.py -- car [more names]
Units in this file: cm. s = distance from the nose, x = across, z = up. All designs are generic.
"""
import math
import os
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402

BASE = {"dark": "#34343c", "glass": "#7fb4cc", "hub": "#f3e6cf", "lamp": "#fff0b0", "red": "#e2453a", "tyre": "#2a2a30", "orange": "#ff962e",
        "ink": "#1d1e22", "plate": "#fffaf0", "plate_y": "#f6c94c", "chrome": "#d9d4c8", "skin": "#b97a4e"}


def at(keys, s):
    """Smooth value along the length from [(s, value), ...] (a plain number is constant)."""
    if not isinstance(keys, (list, tuple)):
        return keys
    if s <= keys[0][0]:
        return keys[0][1]
    for i in range(1, len(keys)):
        (a, va), (b, vb) = keys[i - 1], keys[i]
        if s <= b:
            def slope(j):
                if j <= 0 or j >= len(keys) - 1:
                    return 0.0
                d0 = (keys[j][1] - keys[j - 1][1]) / (keys[j][0] - keys[j - 1][0])
                d1 = (keys[j + 1][1] - keys[j][1]) / (keys[j + 1][0] - keys[j][0])
                return 0.0 if d0 * d1 <= 0 else 2 * d0 * d1 / (d0 + d1)
            h, t = b - a, (s - a) / (b - a)
            m0, m1 = slope(i - 1) * h, slope(i) * h
            return (2 * t**3 - 3 * t**2 + 1) * va + (t**3 - 2 * t**2 + t) * m0 + (-2 * t**3 + 3 * t**2) * vb + (t**3 - t**2) * m1
    return keys[-1][1]


class Clay:
    def __init__(self, name, length, palette):
        self.name, self.L = name, length
        self.b = kit.Builder({"size": {"length": length}, "palette": {**BASE, **palette}, "parts": []})
        self.n = 0

    def P(self, x, s, z):
        return Vector((x / 100, (s - self.L / 2) / 100, z / 100))

    def mesh(self, verts, faces, colour):
        self.n += 1
        me = bpy.data.meshes.new(f"p{self.n}")
        me.from_pydata([self.P(*v) for v in verts], [], faces)
        me.validate()
        o = bpy.data.objects.new(me.name, me)
        bpy.context.collection.objects.link(o)
        for p in me.polygons:
            p.use_smooth = True
        self.b._paint(o, colour)
        self.b.objs[me.name] = [o]
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.normals_make_consistent(inside=False)
        bpy.ops.object.mode_set(mode="OBJECT")
        o.select_set(False)
        return o

    def shell(self, s0, s1, w, zb, zt, colour, n=3.6, end=18, taper=0.0, x=0, mid=14, around=36, lean=0.0):
        """A pillowy hull. end = how far the nose/tail round over; taper = narrower toward the top."""
        end = min(end, (s1 - s0) / 2 - 0.01)
        st = [s0 + end * (1 - math.cos(a * math.pi / 2 / 5)) for a in range(6)]
        st += [s0 + end + (s1 - s0 - 2 * end) * i / mid for i in range(1, mid)]
        st += [s1 - end * (1 - math.cos(a * math.pi / 2 / 5)) for a in reversed(range(6))]
        verts, faces = [], []
        for s in st:
            d = min(s - s0, s1 - s)
            k = 1 - math.sqrt(max(0, 1 - ((end - d) / end) ** 2)) if d < end else 0
            hw, b, t = at(w, s), at(zb, s), at(zt, s)
            h, zc = (t - b) / 2, (t + b) / 2
            cut = k * end
            hw2, h2 = max(0.3, hw - cut), max(0.3, h - min(cut, h - 0.3))
            for j in range(around):
                a = j / around * math.tau
                c, sn = math.cos(a), math.sin(a)
                px = math.copysign(abs(c) ** (2 / n), c) * hw2
                pz = math.copysign(abs(sn) ** (2 / n), sn) * h2
                px *= 1 - taper * (pz + h) / (2 * h)
                verts.append((x + px, s + lean * (pz + h), zc + pz))
        for i in range(len(st) - 1):
            for j in range(around):
                q = (j + 1) % around
                faces.append((i * around + j, i * around + q, (i + 1) * around + q, (i + 1) * around + j))
        faces.append(tuple(range(around)))
        faces.append(tuple(reversed(range((len(st) - 1) * around, len(st) * around))))
        return self.mesh(verts, faces, colour)

    def blob(self, x, s, z, rx, rs, rz, colour, seg=20, rings=12):
        v, f = [(x, s, z + rz)], []
        for i in range(1, rings):
            p = math.pi * i / rings
            for j in range(seg):
                a = math.tau * j / seg
                v.append((x + rx * math.sin(p) * math.cos(a), s + rs * math.sin(p) * math.sin(a), z + rz * math.cos(p)))
        v.append((x, s, z - rz))
        for j in range(seg):
            f.append((0, 1 + j, 1 + (j + 1) % seg))
            f.append((len(v) - 1, 1 + (rings - 2) * seg + (j + 1) % seg, 1 + (rings - 2) * seg + j))
        for i in range(rings - 2):
            for j in range(seg):
                a, b2 = 1 + i * seg + j, 1 + i * seg + (j + 1) % seg
                f.append((a, a + seg, b2 + seg, b2))
        return self.mesh(v, f, colour)

    def tube(self, pts, r, colour, seg=12, flat=1.0):
        """A clay sausage through points, with round ends. r = one radius or one per point."""
        pts = [Vector(p) for p in pts]
        rs = list(r) if isinstance(r, (list, tuple)) else [r] * len(pts)
        rows = []
        d0, d1 = (pts[1] - pts[0]).normalized(), (pts[-1] - pts[-2]).normalized()
        for k in range(1, 5):
            a = k / 4 * math.pi / 2
            rows.append((pts[0] - d0 * rs[0] * math.cos(a), rs[0] * math.sin(a), d0))
        for i in range(1, len(pts) - 1):
            rows.append((pts[i], rs[i], (pts[i + 1] - pts[i - 1]).normalized()))
        for k in reversed(range(1, 5)):
            a = k / 4 * math.pi / 2
            rows.append((pts[-1] + d1 * rs[-1] * math.cos(a), rs[-1] * math.sin(a), d1))
        v, f = [], []
        ref = Vector((0, 0, 1)) if abs(d0.z) < 0.9 else Vector((1, 0, 0))
        for c, rad, d in rows:
            u = d.cross(ref).normalized()
            w = u.cross(d).normalized()
            for j in range(seg):
                a = math.tau * j / seg
                v.append(tuple(c + u * math.cos(a) * rad + w * math.sin(a) * rad * flat))
        for i in range(len(rows) - 1):
            for j in range(seg):
                q = (j + 1) % seg
                f.append((i * seg + j, i * seg + q, (i + 1) * seg + q, (i + 1) * seg + j))
        f.append(tuple(range(seg)))
        f.append(tuple(reversed(range((len(rows) - 1) * seg, len(rows) * seg))))
        return self.mesh(v, f, colour)

    def ring(self, x, s, z, R, r, colour, a0=0, a1=360, seg=28, tube=10, wide=1.0):
        """A torus (or part of one) standing in the s-z plane: tyres, wheel arches."""
        v, f = [], []
        full = a1 - a0 >= 360
        n = seg if full else seg + 1
        for i in range(n):
            a = math.radians(a0 + (a1 - a0) * i / seg)
            for j in range(tube):
                b2 = math.tau * j / tube
                rr = R + r * math.cos(b2)
                v.append((x + r * wide * math.sin(b2), s - rr * math.cos(a), z + rr * math.sin(a)))
        for i in range(seg if full else seg):
            for j in range(tube):
                q, k = (j + 1) % tube, (i + 1) % n
                f.append((i * tube + j, i * tube + q, k * tube + q, k * tube + j))
        if not full:
            f.append(tuple(range(tube)))
            f.append(tuple(reversed(range((n - 1) * tube, n * tube))))
        return self.mesh(v, f, colour)

    def wheel(self, x, s, r, wide=1.15, spokes=0):
        m = r * 0.36
        self.ring(x, s, r, r - m, m, "tyre", wide=wide)
        side = 1 if x >= 0 else -1
        for sd in ([side] if x else [-1, 1]):
            self.blob(x + sd * m * wide * 0.45, s, r, m * 0.62, r * 0.55, r * 0.55, "hub", seg=22, rings=10)
            self.blob(x + sd * (m * wide * 0.45 + m * 0.5), s, r, m * 0.32, r * 0.18, r * 0.18, "chrome", seg=12, rings=8)
            for k in range(spokes):
                a = math.tau * k / spokes
                self.blob(x + sd * (m * wide * 0.45 + m * 0.42), s + math.cos(a) * r * 0.34, r + math.sin(a) * r * 0.34, m * 0.2, r * 0.07, r * 0.07, "dark", seg=8, rings=6)

    def inlay(self, shell, outline, axis, colour, proud=1.8, round_=6.0):
        """Press a rounded patch onto a shell. axis "x+"/"x-": outline is (s, z); "s-" (front) / "s+" (back): (x, z)."""
        me = shell.data
        tree = BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
        pts = [Vector(p) for p in outline]
        rim = []
        for i, p in enumerate(pts):
            a, c = pts[i - 1], pts[(i + 1) % len(pts)]
            r = min(round_, (a - p).length * 0.45, (c - p).length * 0.45)
            p0, p1 = p + (a - p).normalized() * r, p + (c - p).normalized() * r
            for k in range(6):
                t = k / 5
                rim.append(p0 * (1 - t) ** 2 + p * 2 * t * (1 - t) + p1 * t * t)
        # Straight edges need points too, so the patch follows the curve of the shell.
        dense = []
        for i, p in enumerate(rim):
            q = rim[(i + 1) % len(rim)]
            k = max(1, int((q - p).length / 12))
            dense += [p + (q - p) * j / k for j in range(k)]
        mid = sum(dense, Vector((0, 0))) / len(dense)
        d = {"x+": Vector((-1, 0, 0)), "x-": Vector((1, 0, 0)), "s-": Vector((0, 1, 0)), "s+": Vector((0, -1, 0)), "z+": Vector((0, 0, -1))}[axis]
        rings = [(1.0, -1.0), (0.985, proud * 0.6), (0.95, proud), (0.75, proud * 1.1), (0.5, proud * 1.15), (0.25, proud * 1.15)]
        verts, faces, m = [], [], len(dense)
        last = None

        def hit(u, off):
            nonlocal last
            p = self.P(0, u.x, u.y) if axis[0] == "x" else self.P(u.x, 0, u.y) if axis[0] == "s" else self.P(u.x, u.y, 0)
            h = tree.ray_cast(p - d * 20, d)
            if h[0] is None:
                h = tree.find_nearest(p if last is None else last)
            last = h[0]
            nrm = h[1] if h[1].dot(d) < 0 else -h[1]
            w = h[0] + nrm * off / 100
            return (w.x * 100, w.y * 100 + self.L / 2, w.z * 100)

        for k, off in rings:
            verts += [hit(mid + (p - mid) * k, off) for p in dense]
        verts.append(hit(mid, proud * 1.15))
        for i in range(len(rings) - 1):
            for j in range(m):
                q = (j + 1) % m
                faces.append((i * m + j, i * m + q, (i + 1) * m + q, (i + 1) * m + j))
        for j in range(m):
            faces.append(((len(rings) - 1) * m + j, (len(rings) - 1) * m + (j + 1) % m, len(verts) - 1))
        return self.mesh(verts, faces, colour)

    def lamp(self, x, s, z, r, colour="lamp", back=False, rim="chrome"):
        self.blob(x, s, z, r * 1.22, r * 0.5, r * 1.22, rim, seg=20, rings=8)
        self.blob(x, s + (r * 0.32 if back else -r * 0.32), z, r, r * 0.5, r, colour, seg=18, rings=8)

    def plate(self, s, z, text, back, colour="plate_y", size=8.5):
        w = 46 if len(text) > 6 else 30
        self.shell(s - 2, s + 2, w / 2, z - 7, z + 7, colour, n=7, end=1.2, mid=2, around=28)
        self.b.t_text({"id": f"text{self.n}{s}", "type": "text", "text": text, "s": s + (2.6 if back else -2.6), "z": z, "size": size, "depth": 1.2, "face": "back" if back else "front", "colour": "ink"})

    def person(self, s, z, shirt, trousers, hands, feet, helmet=None, hat=False, scarf=False, lean=0.0, bag=None):
        """A chunky clay person sitting at (s, z). hands/feet are (x, s, z) for the right side."""
        ts = s - 26 * lean
        self.blob(0, s, z + 4, 20, 19, 15, trousers)
        self.blob(0, (s + ts) / 2, z + 27, 21, 16, 27, shirt)
        self.blob(0, ts, z + 40, 23, 14, 13, shirt)
        for sd in (-1, 1):
            hx, hs, hz = hands[0] * sd, hands[1], hands[2]
            fx, fs, fz = feet[0] * sd, feet[1], feet[2]
            self.tube([(sd * 21, ts, z + 41), (sd * 29, (ts + hs) / 2 + 6, (z + 41 + hz) / 2 - 5), (hx, hs + 3, hz + 1)], [8.5, 7.5, 6], shirt)
            self.blob(hx, hs, hz + 1, 7, 7, 6.5, "skin", seg=14, rings=9)
            self.tube([(sd * 11, s - 2, z + 2), (sd * 17, fs + 6, z + 5), (fx, fs, fz + 9)], [11, 10, 7.5], trousers)
            self.blob(fx, fs - 5, fz + 4, 7.5, 13, 6, "dark", seg=14, rings=9)
        hz = z + 70
        self.tube([(0, ts, z + 48), (0, ts - 1, z + 58)], 8, "skin")
        self.blob(0, ts - 3, hz, 18, 18, 19, "skin")
        if helmet:
            h = self.blob(0, ts - 1, hz + 5, 22.5, 24, 22, helmet, seg=28, rings=18)
            self.inlay(h, [(-17, hz - 5), (17, hz - 5), (16, hz + 11), (-16, hz + 11)], "s-", "ink", proud=2.0, round_=8)
            self.inlay(h, [(-4.5, hz - 8), (4.5, hz - 8), (4.5, hz + 24), (-4.5, hz + 24)], "s+", "hub", proud=1.2, round_=3)
            self.ring_flat(ts - 1, hz - 8, 20.5, 3.2, "dark")
        if hat:
            self.ring_flat(ts - 1, hz + 20, 18, 6, "hub")
            self.tube([(0, ts - 1, hz + 22), (0, ts + 5, hz + 36), (4, ts + 17, hz + 42)], [15, 10, 4.5], "red", seg=16)
            self.blob(6, ts + 23, hz + 41, 7, 7, 7, "hub", seg=14, rings=9)
        if scarf:
            self.ring_flat(ts - 1, z + 52, 14, 6, "red")
            self.tube([(6, ts + 12, z + 50), (10, ts + 32, z + 48), (7, ts + 50, z + 54)], [5.5, 6.5, 6], "red", flat=0.5)
        if bag:
            bs = ts + 27
            b = self.shell(bs - 15, bs + 15, 20, z + 14, z + 52, bag, n=4, end=9, mid=4, around=32)
            self.inlay(b, [(-13, z + 18), (13, z + 18), (13, z + 33), (-13, z + 33)], "s+", "hub", proud=1.6, round_=5)
            self.tube([(-6, bs, z + 53), (0, bs, z + 59), (6, bs, z + 53)], 2.4, "dark", seg=8)

    def ring_flat(self, s, z, R, r, colour):
        o = self.ring(0, 0, 0, R, r, colour, seg=24, tube=9)
        for v in o.data.vertices:
            x, y, zz = v.co.x, v.co.y + self.L / 200, v.co.z
            v.co = self.P(zz * 100, s + y * 100, z + x * 100)
        o.data.update()
        return o


def saloon(name, body, roof, taxi=False):
    """A chubby little city car: big cabin, short bonnet, fat arches."""
    L, W = 330, 84
    c = Clay(name, L, {"body": body, "roof": roof, "trim": "#5b5a60"})
    hull = c.shell(4, 326, [(4, 74), (70, 82), (240, 84), (326, 76)], [(4, 32), (60, 27), (270, 27), (326, 33)], [(4, 70), (50, 82), (110, 93), (240, 96), (326, 88)], "body", n=3.6, end=26, taper=0.05, mid=18, around=44)
    cab = c.shell(88, 312, [(88, 64), (170, 74), (312, 68)], 78, [(88, 96), (140, 146), (185, 163), (245, 162), (290, 142), (312, 108)], "roof", n=3.4, end=16, taper=0.2, mid=22, around=44)
    c.inlay(cab, [(-52, 101), (52, 101), (45, 145), (-45, 145)], "s-", "glass", proud=2, round_=11)
    c.inlay(cab, [(-49, 104), (49, 104), (42, 143), (-42, 143)], "s+", "glass", proud=2, round_=11)
    for ax in ("x+", "x-"):
        c.inlay(cab, [(128, 101), (192, 101), (192, 147), (158, 145)], ax, "glass", proud=2, round_=10)
        c.inlay(cab, [(202, 101), (277, 101), (262, 143), (202, 147)], ax, "glass", proud=2, round_=10)
        c.inlay(hull, [(196, 40), (198.4, 40), (198.4, 92), (196, 92)], ax, "trim", proud=0.7, round_=1)
    for sd in (-1, 1):
        for s in (66, 262):
            c.blob(sd * (W - 16), s, 32, 19, 39, 37, "dark", seg=22, rings=12)
            c.ring(sd * (W - 5), s, 32, 38, 7, "body", -6, 186, seg=20, tube=10, wide=1.25)
            c.wheel(sd * (W - 7), s, 31, spokes=5)
        c.tube([(sd * (W - 1), 176, 79), (sd * (W - 1), 190, 79)], 3.2, "chrome", seg=10)
        c.tube([(sd * (W - 1), 252, 79), (sd * (W - 1), 266, 79)], 3.2, "chrome", seg=10)
        c.tube([(sd * 70, 118, 100), (sd * 84, 116, 104)], 3, "dark", seg=8)
        c.blob(sd * 92, 118, 107, 10, 6.5, 8, "body", seg=16, rings=10)
        c.lamp(sd * 53, 9, 66, 13)
        c.blob(sd * 56, 7, 45, 8, 5, 5, "orange", seg=14, rings=8)
        c.shell(317, 329, 9, 58, 86, "red", n=2.8, end=5, mid=3, around=20, x=sd * 60)
        c.blob(sd * 60, 329, 65, 6, 3, 5, "orange", seg=12, rings=8)
    c.tube([(-34, 5, 57), (0, 1, 55), (34, 5, 57)], 6, "dark", flat=0.9)
    c.tube([(-74, 22, 37), (-50, 4, 36), (0, -1, 36), (50, 4, 36), (74, 22, 37)], 8.5, "chrome" if taxi else "trim", seg=12)
    c.tube([(-74, 308, 40), (-50, 326, 39), (0, 330, 39), (50, 326, 39), (74, 308, 40)], 8.5, "chrome" if taxi else "trim", seg=12)
    c.plate(331, 60, "KA 03 K" if not taxi else "KA 01 T", True, "plate_y" if taxi else "plate")
    c.plate(-2, 46, "KA 03 K" if not taxi else "KA 01 T", False, "plate_y" if taxi else "plate", 8)
    if taxi:
        c.shell(178, 214, 27, 160, 184, "lamp", n=3.2, end=9, mid=4, around=28)
        c.b.t_text({"id": "taxi", "type": "text", "text": "TAXI", "s": 215, "z": 172, "size": 15, "depth": 1.6, "face": "back", "colour": "ink"})
        for ax in ("x+", "x-"):
            c.inlay(hull, [(108, 66), (228, 66), (228, 74), (108, 74)], ax, "roof", proud=1.0, round_=3)
    else:
        c.tube([(-40, 232, 171), (0, 232, 173), (40, 232, 171)], 3.5, "chrome", seg=8)
        c.tube([(-40, 176, 170), (0, 176, 172), (40, 176, 170)], 3.5, "chrome", seg=8)
    return c


def bus():
    L = 640
    c = Clay("bus", L, {"low": "#2f9aa0", "up": "#fff0d2", "band": "#f2683c", "sign": "#ffb03a"})
    up = c.shell(8, 632, [(8, 100), (60, 106), (580, 106), (632, 101)], 96, [(8, 262), (70, 292), (560, 294), (632, 276)], "up", n=5, end=34, taper=0.07, mid=26, around=52)
    low = c.shell(2, 638, [(2, 104), (60, 111), (580, 111), (638, 105)], 36, 136, "low", n=4.2, end=34, mid=26, around=44)
    for ax in ("x+", "x-"):
        for i in range(5):
            s = 150 + i * 90
            c.inlay(up, [(s, 160), (s + 76, 160), (s + 76, 236), (s, 236)], ax, "glass", proud=2.4, round_=14)
        c.inlay(up, [(44, 160), (124, 160), (124, 236), (60, 236)], ax, "glass", proud=2.4, round_=14)
        c.inlay(low, [(40, 104), (602, 104), (602, 117), (40, 117)], ax, "band", proud=1.8, round_=5)
    c.inlay(up, [(-84, 154), (84, 154), (80, 226), (-80, 226)], "s-", "glass", proud=2.6, round_=20)
    c.inlay(up, [(-74, 166), (74, 166), (70, 232), (-70, 232)], "s+", "glass", proud=2.6, round_=20)
    c.inlay(up, [(-60, 240), (60, 240), (58, 264), (-58, 264)], "s-", "sign", proud=3, round_=9)
    c.inlay(low, [(-60, 84), (60, 84), (60, 108), (-60, 108)], "s+", "band", proud=2, round_=9)
    c.shell(230, 420, 58, 284, 316, "up", n=3, end=22, mid=6, around=32)
    for i in range(3):
        c.tube([(-34, 280 + i * 45, 317), (34, 280 + i * 45, 317)], 3.4, "low", seg=8)
    for sd in (-1, 1):
        for s in (128, 502):
            c.blob(sd * 92, s, 46, 20, 56, 54, "dark", seg=24, rings=12)
            c.ring(sd * 106, s, 46, 54, 8.5, "low", -4, 184, seg=22, tube=10, wide=1.1)
            c.wheel(sd * 101, s, 44, wide=1.0, spokes=6)
        c.lamp(sd * 72, 8, 88, 15)
        c.blob(sd * 74, 8, 62, 10, 7, 7, "orange", seg=14, rings=8)
        c.shell(628, 643, 10, 70, 108, "red", n=2.8, end=6, mid=3, around=20, x=sd * 82)
        c.blob(sd * 82, 640, 62, 9, 6, 7, "orange", seg=14, rings=8)
        c.tube([(sd * 98, 26, 214), (sd * 124, 6, 216), (sd * 126, 4, 200)], 3.4, "dark", seg=8)
        c.blob(sd * 126, 5, 190, 9, 6, 18, "dark", seg=16, rings=10)
    c.tube([(-98, 26, 48), (-60, 4, 46), (0, -1, 46), (60, 4, 46), (98, 26, 48)], 11, "dark", seg=12)
    c.tube([(-98, 614, 48), (-60, 636, 46), (0, 641, 46), (60, 636, 46), (98, 614, 48)], 11, "dark", seg=12)
    c.plate(643, 70, "KA 57 F", True, size=9)
    c.b.t_text({"id": "route", "type": "text", "text": "335 E", "s": 2, "z": 251, "size": 19, "depth": 8, "face": "front", "colour": "ink"})
    return c


def auto():
    L = 262
    c = Clay("auto", L, {"green": "#2aa35c", "yellow": "#ffcb35", "brown": "#a8623a", "khaki": "#c9a56a", "jeans": "#4d5f86", "white": "#fff8ee", "rose": "#ee6a83"})
    tub = c.shell(44, 258, [(44, 46), (90, 58), (190, 64), (258, 60)], [(44, 34), (90, 28), (258, 32)], [(44, 66), (90, 54), (165, 56), (195, 96), (258, 100)], "green", n=3.6, end=18, mid=18, around=40)
    nose = c.shell(14, 84, [(14, 30), (40, 45), (84, 52)], [(14, 42), (84, 34)], [(14, 90), (45, 116), (84, 118)], "green", n=2.9, end=22, taper=0.05, mid=8, around=36)
    top = c.shell(26, 260, [(26, 50), (80, 62), (200, 67), (260, 62)], [(26, 158), (80, 164), (190, 162), (260, 156)], [(26, 176), (90, 199), (200, 200), (260, 184)], "yellow", n=3.0, end=22, taper=0.1, mid=16, around=40)
    back = c.shell(196, 258, [(196, 63), (258, 61)], 90, 172, "yellow", n=4.6, end=13, mid=6, around=36)
    c.inlay(back, [(-32, 120), (32, 120), (30, 156), (-30, 156)], "s+", "glass", proud=2.2, round_=10)
    c.inlay(tub, [(-50, 88), (50, 88), (50, 95), (-50, 95)], "s+", "white", proud=1.6, round_=3)
    # Windscreen in a fat clay frame.
    c.shell(40, 50, 46, 114, 164, "glass", n=5, end=4, mid=2, around=32, lean=0.12)
    for sd in (-1, 1):
        c.tube([(sd * 47, 45, 110), (sd * 47, 52, 168)], 4.2, "yellow", seg=10)
        c.tube([(sd * 60, 106, 52), (sd * 60, 108, 168)], 3.4, "dark", seg=10)
        c.lamp(sd * 21, 19, 88, 9.5)
        c.blob(sd * 34, 31, 72, 5, 5, 5, "orange", seg=12, rings=8)
        c.shell(252, 263, 6.5, 62, 84, "red", n=2.8, end=4, mid=3, around=18, x=sd * 47)
        c.blob(sd * 47, 259, 54, 5.5, 5, 5, "orange", seg=12, rings=8)
        c.tube([(sd * 49, 40, 134), (sd * 66, 32, 138)], 2.4, "dark", seg=8)
        c.blob(sd * 69, 31, 140, 6, 4, 9, "dark", seg=14, rings=9)
        c.blob(sd * 50, 208, 28, 17, 34, 31, "dark", seg=20, rings=12)
        c.ring(sd * 60, 208, 27, 32, 6, "green", 0, 180, seg=18, tube=10, wide=1.2)
        c.wheel(sd * 57, 208, 26, spokes=0)
        for k in range(5):  # a painted flower either side of the plate
            a = math.tau * k / 5
            c.blob(sd * 26 + math.cos(a) * 5.2, 259, 76 + math.sin(a) * 5.2, 4, 2.4, 4, "rose", seg=10, rings=6)
        c.blob(sd * 26, 260.5, 76, 3, 2.4, 3, "white", seg=10, rings=6)
    c.wheel(0, 34, 26, spokes=0)
    c.ring(0, 34, 27, 30, 6, "yellow", 20, 160, seg=16, tube=10, wide=2.0)
    c.tube([(0, 34, 28), (0, 46, 62)], 6, "dark", seg=10)
    c.shell(170, 200, 52, 54, 78, "brown", n=3.2, end=8, mid=4, around=28)
    c.shell(196, 210, 52, 74, 118, "brown", n=3.2, end=6, mid=3, around=28)
    c.shell(104, 134, 30, 54, 76, "brown", n=3.2, end=8, mid=4, around=28)
    c.tube([(-24, 74, 110), (0, 78, 108), (24, 74, 110)], 3, "dark", seg=8)
    c.person(118, 74, "khaki", "jeans", (22, 78, 110), (14, 84, 50))
    c.blob(0, 116, 160, 19, 19, 7, "ink", seg=20, rings=10)  # hair
    c.plate(262, 46, "KA 05 A", True, size=8)
    return c


def scooter(name, body, xmas=False):
    L = 178
    c = Clay(name, L, {"body": body, "seat": "#6a4634", "jeans": "#4668a6", "shirt": "#ffc83d" if not xmas else "#3f9a5f", "helmet": "#ef5a4c", "bag": "#ff8f3a"})
    c.wheel(0, 26, 25, wide=1.2, spokes=5)
    c.wheel(0, 148, 25, wide=1.2, spokes=5)
    c.ring(0, 26, 25, 28, 8.5, "body", 18, 170, seg=18, tube=12, wide=1.35)
    tail = c.shell(84, 172, [(84, 15), (120, 27), (172, 19)], [(84, 30), (130, 34), (172, 48)], [(84, 66), (120, 76), (172, 78)], "body", n=2.7, end=24, mid=12, around=36)
    apron = c.shell(34, 54, [(34, 20), (54, 27)], 34, 104, "body", n=2.7, end=8, mid=4, around=36, lean=0.12)
    c.shell(46, 98, 23, 27, 39, "dark", n=3.4, end=8, mid=5, around=28)
    c.shell(82, 164, [(82, 13), (120, 19), (164, 15)], 72, [(82, 82), (130, 87), (164, 90)], "seat", n=2.8, end=12, mid=8, around=28)
    c.tube([(0, 27, 26), (0, 46, 62), (0, 56, 106)], 5, "chrome", seg=10)
    c.blob(0, 52, 111, 17, 13, 12, "body", seg=20, rings=12)
    c.lamp(0, 40, 112, 9.5)
    c.tube([(-34, 62, 116), (-14, 56, 114), (14, 56, 114), (34, 62, 116)], 3.6, "dark", seg=10)
    for sd in (-1, 1):
        c.tube([(sd * 24, 58, 118), (sd * 34, 54, 136)], 1.8, "chrome", seg=8)
        c.blob(sd * 36, 53, 141, 9, 3.5, 7, "chrome", seg=14, rings=8)
        c.inlay(tail, [(112, 46), (156, 52), (152, 60), (112, 58)], "x+" if sd > 0 else "x-", "hub", proud=1.2, round_=3)
        c.blob(sd * 14, 171, 64, 4.5, 4, 4.5, "orange", seg=12, rings=8)
    c.blob(0, 173, 66, 9, 5, 6, "red", seg=16, rings=9)
    c.tube([(17, 118, 26), (18, 160, 32)], [5, 6.5], "chrome", seg=12)
    c.plate(174, 49, "KA 05", True, "plate", 8)
    c.person(116, 84, "shirt", "jeans", (32, 66, 117), (17, 70, 38), helmet=None if xmas else "helmet", hat=xmas, scarf=xmas, lean=0.1, bag=None if xmas else "bag")
    if xmas:
        c.blob(0, 114, 161, 19.5, 19.5, 14, "ink", seg=20, rings=12)
        g = c.shell(142, 172, 18, 92, 124, "bag", n=5, end=5, mid=4, around=28)
        c.inlay(g, [(-3.5, 94), (3.5, 94), (3.5, 122), (-3.5, 122)], "s+", "hub", proud=1.6, round_=1.5)
        for sd in (-1, 1):
            c.blob(sd * 7, 157, 129, 7, 5, 5, "hub", seg=12, rings=8)
    return c


def moto():
    L = 206
    c = Clay("moto", L, {"body": "#7a5bd0", "seat": "#3b3038", "jeans": "#39424f", "shirt": "#f07f9a", "helmet": "#3fb6a8", "engine": "#8c8a90"})
    c.wheel(0, 34, 33, wide=1.0, spokes=6)
    c.wheel(0, 168, 33, wide=1.1, spokes=6)
    c.ring(0, 34, 33, 36, 7, "body", 40, 160, seg=16, tube=10, wide=1.5)
    c.ring(0, 168, 33, 37, 7.5, "body", 20, 128, seg=16, tube=10, wide=1.5)
    c.shell(72, 126, [(72, 13), (100, 19), (126, 14)], [(72, 74), (126, 72)], [(72, 96), (92, 106), (126, 88)], "body", n=2.3, end=16, mid=8, around=32)
    c.shell(112, 190, [(112, 13), (140, 17), (190, 11)], [(112, 74), (190, 84)], [(112, 86), (150, 90), (190, 98)], "seat", n=2.8, end=11, mid=8, around=28)
    c.blob(0, 98, 48, 19, 23, 20, "engine", seg=20, rings=12)
    for k in range(3):
        c.tube([(-19, 90 + k * 1.5, 52 + k * 8), (19, 90 + k * 1.5, 52 + k * 8)], 3, "chrome", seg=8)
    c.tube([(0, 66, 90), (0, 84, 50), (0, 120, 34), (0, 168, 33)], 5, "dark", seg=10)
    for sd in (-1, 1):
        c.tube([(sd * 10, 34, 33), (sd * 10, 50, 68), (sd * 10, 63, 102)], [4.5, 4.5, 4.5], "chrome", seg=10)
        c.tube([(sd * 21, 100, 28), (sd * 22, 140, 32), (sd * 23, 190, 42)], [4.5, 6, 7.5], "chrome", seg=12)
        c.blob(sd * 14, 191, 80, 5, 4.5, 4.5, "orange", seg=12, rings=8)
        c.tube([(sd * 25, 70, 112), (sd * 36, 64, 128)], 1.8, "chrome", seg=8)
        c.blob(sd * 38, 63, 132, 8, 3.5, 6, "dark", seg=14, rings=8)
    c.blob(0, 60, 100, 15, 12, 13, "body", seg=20, rings=12)
    c.lamp(0, 49, 100, 10.5)
    c.tube([(-36, 76, 110), (-14, 66, 111), (14, 66, 111), (36, 76, 110)], 3.6, "dark", seg=10)
    c.blob(0, 192, 90, 9, 5, 6, "red", seg=16, rings=9)
    c.plate(198, 70, "KA 51", True, "plate", 8)
    c.person(136, 86, "shirt", "jeans", (34, 80, 111), (22, 104, 28), helmet="helmet", lean=0.55)
    return c


MAKE = {
    "car": lambda: saloon("car", "#f2795c", "#f2795c"),
    "taxi": lambda: saloon("taxi", "#3a3b46", "#ffcb35", True),
    "bus": bus,
    "auto": auto,
    "rider": lambda: scooter("rider", "#4fb0ea"),
    "rider_xmas": lambda: scooter("rider_xmas", "#4fb0ea", True),
    "moto": moto,
}


def look(obj, out):
    """Two review views in warm evening light, close to the game's."""
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"
    sc.view_settings.view_transform = "AgX"
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.62, 0.66, 0.8, 1)
    w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.7
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.color, sun.data.angle = 4.0, (1, 0.83, 0.62), math.radians(9)
    sun.rotation_euler = (math.radians(50), 0, math.radians(118))
    sc.collection.objects.link(sun)
    bpy.ops.mesh.primitive_plane_add(size=80)
    fm = bpy.data.materials.new("floor")
    fm.use_nodes = True
    fm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.3, 0.27, 0.3, 1)
    bpy.context.active_object.data.materials.append(fm)
    lo, hi = kit.Builder._aabb([obj])
    mid, span = (lo + hi) / 2, (hi - lo).length
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.lens = 60
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.resolution_x = sc.render.resolution_y = 560
    for n, d in (("rear34", Vector((-0.62, 1, 0.5))), ("front34", Vector((0.7, -1, 0.42)))):
        cam.location = mid + d.normalized() * span * 1.95
        cam.rotation_euler = (mid - cam.location).to_track_quat("-Z", "Y").to_euler()
        sc.render.filepath = f"{out}_{n}.png"
        bpy.ops.render.render(write_still=True)


for name in [a for a in kit.args() if not a.startswith("--")]:
    kit.reset()
    c = MAKE[name]()
    obj = c.b.join(name)
    obj.data.calc_loop_triangles()
    lo, hi = kit.Builder._aabb([obj])
    d = hi - lo
    print(f"RESULT {name}: {len(obj.data.loop_triangles)} triangles, {d.y:.2f} long, {d.x:.2f} wide, {d.z:.2f} high")
    if "--fast" not in sys.argv:
        c.b.bake_ao(obj, 32)
    look(obj, os.path.join(kit.ROOT, "renders", name))
    c.b.export(obj, os.path.join(kit.ROOT, "out", f"{name}.glb"))
