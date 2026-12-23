"""Build a vehicle from parts/<name>.json: check it, render it, export out/<name>.glb.

Run: Blender -b --factory-startup --python scripts/build_vehicle.py -- auto
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402

name = (kit.args() or ["auto"])[0]
kit.reset()
b = kit.Builder(os.path.join(kit.ROOT, "parts", f"{name}.json"))
b.build()
gaps_ok = b.check()
obj = b.join(name)
tris = b.report(obj)
b.bake_ao(obj)
b.render(obj, os.path.join(kit.ROOT, "renders", name))
b.export(obj, os.path.join(kit.ROOT, "out", f"{name}.glb"))
print(f"\nRESULT {name}: gaps {'OK' if gaps_ok else 'FAIL'}, {tris} triangles {'OK' if tris <= 12000 else 'OVER BUDGET'}")
