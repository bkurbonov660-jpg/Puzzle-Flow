"""
Generate environmental storytelling props from scratch in Blender 4.x:
  - campfire.glb       (stone ring, crossed logs, glowing embers, 2 log benches)
  - supply_crates.glb  (military olive crates + red fuel barrels for helipad base)
"""

import math
import os
import shutil
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIRS = [
    os.path.join(REPO_ROOT, "godot", "models"),
    os.path.join(REPO_ROOT, "public", "models"),
    os.path.join(REPO_ROOT, "assets", "models"),
]
for d in OUT_DIRS:
    os.makedirs(d, exist_ok=True)


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name, color, roughness=0.8, metallic=0.0, emission=None, strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    if b:
        b.inputs["Base Color"].default_value = (*color, 1.0)
        b.inputs["Roughness"].default_value = roughness
        b.inputs["Metallic"].default_value = metallic
        if emission and strength > 0:
            b.inputs["Emission Color"].default_value = (*emission, 1.0)
            b.inputs["Emission Strength"].default_value = strength
    return m


def export_all(name, objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    out = os.path.join(OUT_DIRS[0], f"{name}.glb")
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True, export_apply=True)
    for d in OUT_DIRS[1:]:
        shutil.copy2(out, os.path.join(d, f"{name}.glb"))
    print(f"EXPORTED {name}.glb")


def build_campfire():
    clear()
    m_stone = mat("Stone", (0.40, 0.39, 0.37), 0.94)
    m_log = mat("Log", (0.30, 0.18, 0.09), 0.90)
    m_ember = mat("Ember", (1.0, 0.42, 0.06), 0.35, emission=(1.0, 0.42, 0.05), strength=3.6)
    objs = []
    for i in range(8):
        ang = i * (math.pi / 4.0)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.18, location=(math.cos(ang) * 0.65, math.sin(ang) * 0.65, 0.14))
        s = bpy.context.active_object
        s.scale = (1.1, 0.9, 0.72)
        s.data.materials.append(m_stone)
        objs.append(s)
    for rot_z in (0.4, 1.9, 3.2):
        bpy.ops.mesh.primitive_cylinder_add(vertices=7, radius=0.08, depth=0.95, location=(0, 0, 0.22), rotation=(math.radians(72), 0, rot_z))
        l = bpy.context.active_object
        l.data.materials.append(m_log)
        objs.append(l)
    bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=0.28, radius2=0.04, depth=0.42, location=(0, 0, 0.26))
    fl = bpy.context.active_object
    fl.data.materials.append(m_ember)
    objs.append(fl)
    for by in (-1.65, 1.65):
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.22, depth=1.85, location=(0, by, 0.22), rotation=(0, math.radians(90), 0))
        b = bpy.context.active_object
        b.data.materials.append(m_log)
        objs.append(b)
    export_all("campfire", objs)


def build_supply_crates():
    clear()
    m_olive = mat("CrateOlive", (0.25, 0.34, 0.18), 0.72, 0.15)
    m_wood = mat("CrateWood", (0.48, 0.34, 0.19), 0.85)
    m_red = mat("BarrelRed", (0.72, 0.16, 0.10), 0.45, 0.38)
    objs = []
    for loc, scl, m in (
        ((0, 0, 0.45), (1.1, 0.9, 0.9), m_wood),
        ((0.95, 0.1, 0.35), (0.8, 0.7, 0.7), m_olive),
        ((0.1, -0.1, 1.15), (0.7, 0.6, 0.5), m_olive),
    ):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
        c = bpy.context.active_object
        c.scale = scl
        c.data.materials.append(m)
        objs.append(c)
    for bx, by in ((-0.95, -0.25), (-0.95, 0.50)):
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.30, depth=0.92, location=(bx, by, 0.46))
        d = bpy.context.active_object
        d.data.materials.append(m_red)
        objs.append(d)
    export_all("supply_crates", objs)


if __name__ == "__main__":
    build_campfire()
    build_supply_crates()
