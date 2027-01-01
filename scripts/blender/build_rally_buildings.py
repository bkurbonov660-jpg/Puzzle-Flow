"""
Detailed European/Alpine village street buildings & rally garage — headless Blender 4.x.
Includes carved balconies, overhanging roofs, stone bases, chimneys, and glowing night windows.
Exports to godot/models/:
  - town_chalet.glb
  - town_house.glb
  - rally_garage.glb
"""

import math
import os
import bmesh
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
GODOT_MODELS = os.path.join(REPO_ROOT, "godot", "models")
os.makedirs(GODOT_MODELS, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name, color, roughness=0.80, metallic=0.0, emission=None, em_str=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if emission is not None and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = em_str
    return m


def finalize(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()


def box(name, loc, scl, m, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = scl
    finalize(o)
    o.data.materials.append(m)
    return o


def gable(name, w, d, h, zb, m):
    bm = bmesh.new()
    hw, hd = w * 0.5, d * 0.5
    v = [
        bm.verts.new((-hw, -hd, zb)), bm.verts.new((hw, -hd, zb)), bm.verts.new((0, -hd, zb + h)),
        bm.verts.new((-hw, hd, zb)), bm.verts.new((hw, hd, zb)), bm.verts.new((0, hd, zb + h)),
    ]
    bm.faces.new((v[0], v[1], v[2]))
    bm.faces.new((v[5], v[4], v[3]))
    bm.faces.new((v[0], v[3], v[4], v[1]))
    bm.faces.new((v[1], v[4], v[5], v[2]))
    bm.faces.new((v[2], v[5], v[3], v[0]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(m)
    return o


def export_merged(parts, filename):
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    obj = bpy.context.active_object
    finalize(obj)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(GODOT_MODELS, filename),
        use_selection=True,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
    )
    print(f"EXPORTED {filename}")


def build_chalet():
    clear_scene()
    m_stone = mat("C_Stone", (0.46, 0.44, 0.41), 0.90)
    m_wood = mat("C_Wood", (0.42, 0.25, 0.14), 0.82)
    m_trim = mat("C_Trim", (0.20, 0.12, 0.07), 0.86)
    m_roof = mat("C_Roof", (0.24, 0.20, 0.18), 0.72)
    m_win = mat("C_WinGlow", (1.0, 0.78, 0.36), 0.10, emission=(1.0, 0.72, 0.28), em_str=3.5)

    parts = [
        box("StoneFloor", (0, 0, 1.5), (8.6, 6.8, 3.0), m_stone),
        box("WoodFloor", (0, 0, 4.4), (9.0, 7.2, 2.8), m_wood),
        gable("Gable", 9.0, 7.2, 2.6, 5.8, m_wood),
        box("RoofL", (-2.6, 0, 6.95), (6.0, 8.8, 0.26), m_roof, rot=(0, math.radians(-28), 0)),
        box("RoofR", (2.6, 0, 6.95), (6.0, 8.8, 0.26), m_roof, rot=(0, math.radians(28), 0)),
        box("BalconyDeck", (0, -4.15, 3.12), (8.2, 1.25, 0.18), m_trim),
        box("BalconyRail", (0, -4.70, 3.76), (8.2, 0.14, 0.14), m_trim),
        box("Chimney", (2.8, 1.5, 6.9), (0.9, 0.9, 3.2), m_stone),
        box("Door", (0, -3.46, 1.2), (1.35, 0.16, 2.3), m_trim),
    ]
    for bx in (-3.8, -2.5, -1.2, 0.0, 1.2, 2.5, 3.8):
        parts.append(box(f"BalPost_{bx}", (bx, -4.70, 3.45), (0.12, 0.12, 0.65), m_trim))
    for wx in (-2.5, 2.5):
        parts.append(box(f"Win1_{wx}", (wx, -3.44, 1.75), (1.5, 0.10, 1.15), m_win))
        parts.append(box(f"Win1F_{wx}", (wx, -3.48, 1.75), (1.62, 0.08, 0.10), m_trim))
        parts.append(box(f"Win2_{wx}", (wx, -3.64, 4.45), (1.6, 0.10, 1.25), m_win))
        parts.append(box(f"Win2B_{wx}", (wx, 3.64, 4.45), (1.6, 0.10, 1.25), m_win))
    parts.append(box("Win2_C", (0, -3.64, 4.45), (1.3, 0.10, 1.25), m_win))
    export_merged(parts, "town_chalet.glb")


def build_townhouse():
    clear_scene()
    m_wall = mat("T_Plaster", (0.80, 0.72, 0.58), 0.88)
    m_base = mat("T_Base", (0.38, 0.36, 0.34), 0.90)
    m_roof = mat("T_Roof", (0.58, 0.22, 0.16), 0.72)
    m_trim = mat("T_Trim", (0.20, 0.26, 0.22), 0.76)
    m_win = mat("T_WinGlow", (1.0, 0.82, 0.42), 0.12, emission=(1.0, 0.76, 0.32), em_str=3.2)

    parts = [
        box("Base", (0, 0, 1.6), (6.8, 6.4, 3.2), m_base),
        box("Mid", (0, 0, 5.2), (6.9, 6.5, 4.2), m_wall),
        box("Cornice", (0, 0, 7.4), (7.3, 6.9, 0.32), m_trim),
        gable("Gable", 6.9, 6.5, 2.2, 7.4, m_wall),
        box("RoofL", (-2.0, 0, 8.35), (4.6, 7.6, 0.24), m_roof, rot=(0, math.radians(-30), 0)),
        box("RoofR", (2.0, 0, 8.35), (4.6, 7.6, 0.24), m_roof, rot=(0, math.radians(30), 0)),
        box("Awning", (0, -3.72, 2.75), (4.6, 1.15, 0.14), m_trim, rot=(math.radians(16), 0, 0)),
        box("Door", (0, -3.26, 1.15), (1.3, 0.16, 2.2), m_trim),
    ]
    for wy in (4.35, 6.25):
        for wx in (-1.8, 1.8):
            parts.append(box(f"Win_{wx}_{wy}", (wx, -3.29, wy), (1.15, 0.10, 1.15), m_win))
            parts.append(box(f"ShutL_{wx}_{wy}", (wx - 0.72, -3.30, wy), (0.30, 0.08, 1.20), m_trim))
            parts.append(box(f"ShutR_{wx}_{wy}", (wx + 0.72, -3.30, wy), (0.30, 0.08, 1.20), m_trim))
    export_merged(parts, "town_house.glb")


def build_garage():
    clear_scene()
    m_wall = mat("G_Wall", (0.72, 0.74, 0.76), 0.76)
    m_dark = mat("G_Dark", (0.16, 0.18, 0.20), 0.52, metallic=0.45)
    m_accent = mat("G_Red", (0.78, 0.14, 0.12), 0.42, metallic=0.25)
    m_win = mat("G_Glow", (1.0, 0.92, 0.72), 0.10, emission=(1.0, 0.90, 0.65), em_str=3.5)

    parts = [
        box("Main", (0, 0, 2.4), (11.2, 6.8, 4.8), m_wall),
        box("Roof", (0, -0.3, 4.95), (11.8, 7.8, 0.34), m_dark),
        box("Fascia", (0, -4.16, 4.65), (11.8, 0.18, 0.82), m_accent),
        box("SignGlow", (0, -4.26, 4.65), (5.8, 0.08, 0.46), m_win),
        box("Bay1", (-2.6, -3.45, 1.8), (3.8, 0.16, 3.4), m_dark),
        box("Bay2", (2.6, -3.45, 1.8), (3.8, 0.16, 3.4), m_dark),
    ]
    export_merged(parts, "rally_garage.glb")


if __name__ == "__main__":
    build_chalet()
    build_townhouse()
    build_garage()
    print("DONE: All Rally buildings exported!")
