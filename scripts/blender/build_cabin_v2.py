"""
Rebuild wooden_cabin.glb (v3) with:
  - CLOSED front & rear triangular gable walls (fixes hollow sky gap!)
  - Real open doorway with hinged Cabin_Door
  - Front porch railing, wooden steps & stacked firewood
  - Warm amber toned windows (no blown-out white squares!)
  - Interior table, green ammo crate, glowing lantern
"""

import math
import os
import shutil
import bmesh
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


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def pbr_mat(name, color, roughness=0.78, metallic=0.0, emission=None, emission_strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if emission and emission_strength > 0:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return m


def add_box(name, loc, scl, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = scl
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    o.data.materials.append(mat)
    return o


def add_gable_wedge(name, y_pos, mat):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    dy = 0.14
    v0 = bm.verts.new((-2.15, y_pos - dy, 2.86))
    v1 = bm.verts.new((2.15, y_pos - dy, 2.86))
    v2 = bm.verts.new((0.0, y_pos - dy, 4.18))
    v3 = bm.verts.new((-2.15, y_pos + dy, 2.86))
    v4 = bm.verts.new((2.15, y_pos + dy, 2.86))
    v5 = bm.verts.new((0.0, y_pos + dy, 4.18))
    bm.faces.new([v0, v1, v2])
    bm.faces.new([v5, v4, v3])
    bm.faces.new([v0, v3, v4, v1])
    bm.faces.new([v1, v4, v5, v2])
    bm.faces.new([v2, v5, v3, v0])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mat)
    return obj


def parent_keep(child, parent):
    bpy.context.view_layer.update()
    child.parent = parent
    child.matrix_parent_inverse = parent.matrix_world.inverted()


def main():
    clear_scene()
    m_wall = pbr_mat("CabinWall", (0.46, 0.29, 0.15), roughness=0.88)
    m_dark = pbr_mat("CabinDark", (0.22, 0.13, 0.06), roughness=0.90)
    m_roof = pbr_mat("CabinRoof", (0.52, 0.18, 0.12), roughness=0.78)
    m_stone = pbr_mat("CabinStone", (0.40, 0.39, 0.37), roughness=0.94)
    m_win = pbr_mat("CabinWindow", (0.95, 0.72, 0.32), roughness=0.18, emission=(0.95, 0.68, 0.26), emission_strength=0.95)
    m_ammo = pbr_mat("CabinAmmo", (0.22, 0.34, 0.18), roughness=0.58, metallic=0.25)
    m_metal = pbr_mat("CabinMetal", (0.38, 0.40, 0.42), roughness=0.35, metallic=0.82)

    root = bpy.data.objects.new("Cabin_Root", None)
    bpy.context.collection.objects.link(root)

    parts = [
        add_box("Foundation", (0, 0, 0.22), (4.8, 4.4, 0.44), m_stone),
        add_box("PorchDeck", (0, -2.75, 0.20), (4.8, 1.3, 0.32), m_dark),
        add_box("PorchStep", (0, -3.55, 0.10), (1.8, 0.46, 0.20), m_dark),
        # Porch railings (leave center steps open!)
        add_box("Rail_L", (-1.52, -3.26, 0.88), (1.28, 0.12, 0.12), m_dark),
        add_box("Rail_R", (1.52, -3.26, 0.88), (1.28, 0.12, 0.12), m_dark),
        # Hollow walls with REAL open doorway at front (-Y)
        add_box("Wall_Back", (0, 1.85, 1.65), (4.3, 0.28, 2.5), m_wall),
        add_box("Wall_Left", (-2.01, 0, 1.65), (0.28, 3.9, 2.5), m_wall),
        add_box("Wall_Right", (2.01, 0, 1.65), (0.28, 3.9, 2.5), m_wall),
        add_box("Wall_FrontL", (-1.38, -1.85, 1.65), (1.56, 0.28, 2.5), m_wall),
        add_box("Wall_FrontR", (1.38, -1.85, 1.65), (1.56, 0.28, 2.5), m_wall),
        add_box("Wall_Header", (0, -1.85, 2.62), (1.28, 0.28, 0.56), m_wall),
        # CLOSED front & rear gable triangles!
        add_gable_wedge("Gable_Front", -1.85, m_wall),
        add_gable_wedge("Gable_Back", 1.85, m_wall),
        # Gable roof slopes + ridge + chimney
        add_box("Roof_L", (-1.42, -0.35, 3.42), (3.34, 5.8, 0.22), m_roof, (0, math.radians(-30), 0)),
        add_box("Roof_R", (1.42, -0.35, 3.42), (3.34, 5.8, 0.22), m_roof, (0, math.radians(30), 0)),
        add_box("RoofRidge", (0, -0.35, 4.22), (0.36, 5.9, 0.22), m_dark),
        add_box("Chimney", (1.28, 0.95, 3.96), (0.68, 0.68, 2.1), m_stone),
        # Warm amber windows with wooden mullions
        add_box("Win_FL", (-1.38, -2.01, 1.65), (0.78, 0.08, 0.78), m_win),
        add_box("Win_FL_F", (-1.38, -2.06, 1.65), (0.86, 0.06, 0.07), m_dark),
        add_box("Win_FR", (1.38, -2.01, 1.65), (0.78, 0.08, 0.78), m_win),
        add_box("Win_FR_F", (1.38, -2.06, 1.65), (0.86, 0.06, 0.07), m_dark),
        add_box("Win_SL", (-2.17, 0, 1.65), (0.08, 0.98, 0.78), m_win),
        add_box("Win_SR", (2.17, 0, 1.65), (0.08, 0.98, 0.78), m_win),
        # Firewood stack beside porch
        add_box("Firewood1", (2.42, -1.2, 0.26), (0.48, 0.92, 0.44), m_dark),
        # Interior props
        add_box("TableTop", (-0.95, 0.95, 1.12), (1.45, 0.85, 0.10), m_dark),
        add_box("AmmoCrate", (-0.95, 0.95, 1.36), (0.58, 0.36, 0.36), m_ammo),
        add_box("Lantern", (-1.45, 0.95, 1.32), (0.16, 0.16, 0.26), m_win),
    ]
    for sx in (-2.08, 2.08):
        parts.append(add_box(f"PorchPost_{sx}", (sx, -3.22, 1.48), (0.22, 0.22, 2.38), m_dark))
    for lx in (-1.55, -0.35):
        parts.append(add_box(f"TableLeg_{lx}", (lx, 0.95, 0.76), (0.12, 0.72, 0.66), m_dark))

    for p in parts:
        parent_keep(p, root)

    door_pivot = bpy.data.objects.new("Cabin_Door", None)
    bpy.context.collection.objects.link(door_pivot)
    door_pivot.location = (-0.58, -1.85, 0.44)
    parent_keep(door_pivot, root)
    door_mesh = add_box("DoorPanel", (0.0, -1.85, 1.39), (1.16, 0.10, 1.90), m_dark)
    handle = add_box("DoorHandle", (0.44, -1.94, 1.32), (0.14, 0.10, 0.08), m_metal)
    parent_keep(door_mesh, door_pivot)
    parent_keep(handle, door_pivot)

    bpy.ops.object.select_all(action="DESELECT")

    def sel(o):
        o.select_set(True)
        for c in o.children:
            sel(c)

    sel(root)
    primary = os.path.join(OUT_DIRS[0], "wooden_cabin.glb")
    bpy.ops.export_scene.gltf(filepath=primary, export_format="GLB", use_selection=True, export_yup=True, export_apply=True)
    for d in OUT_DIRS[1:]:
        shutil.copy2(primary, os.path.join(d, "wooden_cabin.glb"))
    print("EXPORTED wooden_cabin.glb v3 (closed gables, railing, steps, firewood, warm glass)!")


if __name__ == "__main__":
    main()
