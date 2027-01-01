"""
Pinewood Village low-draw-call procedural assets — headless Blender 4.x.
All built from scratch with bpy. Optimized for mobile GL Compatibility (4-5 materials per asset).

Exports to assets/models/ and godot/models/:
  - village_hq.glb
  - village_house.glb
  - village_shed.glb
  - village_well.glb
  - village_lantern.glb
  - village_fence.glb
"""

import math
import os
import shutil
import bmesh
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
ASSET_MODELS = os.path.join(REPO_ROOT, "assets", "models")
GODOT_MODELS = os.path.join(REPO_ROOT, "godot", "models")
for d in (ASSET_MODELS, GODOT_MODELS):
    os.makedirs(d, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name, color, roughness=0.82, metallic=0.0, emission=None, emission_strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if emission is not None and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return m


def finalize(o, smooth=False):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    for p in o.data.polygons:
        p.use_smooth = smooth


def box(name, loc, scl, m, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = scl
    finalize(o)
    o.data.materials.append(m)
    return o


def cyl(name, loc, r, depth, m, verts=10, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    finalize(o)
    o.data.materials.append(m)
    return o


def prism_gable(name, width, depth, height, z_base, m):
    bm = bmesh.new()
    hw, hd = width * 0.5, depth * 0.5
    v = [
        bm.verts.new((-hw, -hd, z_base)),
        bm.verts.new((hw, -hd, z_base)),
        bm.verts.new((0, -hd, z_base + height)),
        bm.verts.new((-hw, hd, z_base)),
        bm.verts.new((hw, hd, z_base)),
        bm.verts.new((0, hd, z_base + height)),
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


def merge_and_export(parts, filename):
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = os.path.splitext(filename)[0]
    finalize(obj)
    out = os.path.join(ASSET_MODELS, filename)
    bpy.ops.export_scene.gltf(
        filepath=out,
        use_selection=True,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
    )
    shutil.copy2(out, os.path.join(GODOT_MODELS, filename))
    print(f"EXPORTED {filename} ({len(obj.data.polygons)} polys)")


def build_hq():
    clear_scene()
    m_wood = mat("HQ_Wood", (0.44, 0.29, 0.16), 0.88)
    m_trim = mat("HQ_Trim", (0.24, 0.15, 0.09), 0.86)
    m_roof = mat("HQ_Roof", (0.20, 0.26, 0.22), 0.70, metallic=0.35)
    m_stone = mat("HQ_Stone", (0.42, 0.41, 0.39), 0.92)
    m_win = mat("HQ_WinGlow", (1.0, 0.78, 0.38), 0.15, emission=(1.0, 0.72, 0.30), emission_strength=2.2)

    parts = [
        # Foundation & porch deck
        box("Base", (0, 0, 0.22), (7.6, 6.2, 0.44), m_stone),
        box("Porch", (0, -2.55, 0.44), (7.6, 1.8, 0.16), m_trim),
        box("Step1", (0, -3.55, 0.26), (2.4, 0.52, 0.22), m_trim),
        box("Step2", (0, -3.95, 0.11), (2.4, 0.48, 0.20), m_trim),
        # Main hall body + closed gable
        box("Walls", (0, 0.45, 1.95), (7.2, 4.4, 3.05), m_wood),
        prism_gable("Gable", 7.2, 4.4, 1.85, 3.45, m_wood),
        # Pitched roof + porch overhang
        box("RoofL", (-2.05, 0.15, 4.35), (4.6, 6.6, 0.22), m_roof, rot=(0, math.radians(-26), 0)),
        box("RoofR", (2.05, 0.15, 4.35), (4.6, 6.6, 0.22), m_roof, rot=(0, math.radians(26), 0)),
        box("RoofCap", (0, 0.15, 5.38), (0.36, 6.65, 0.18), m_trim),
        # Front porch roof & posts
        box("PorchRoof", (0, -2.75, 2.95), (7.65, 2.15, 0.16), m_roof, rot=(math.radians(10), 0, 0)),
        box("SignBoard", (0, -3.60, 3.25), (3.4, 0.12, 0.56), m_trim),
        box("SignInner", (0, -3.67, 3.25), (3.1, 0.06, 0.40), m_win),
        # Door + warm windows + mullions
        box("Door", (0, -1.78, 1.48), (1.18, 0.14, 2.1), m_trim),
        box("Chimney", (2.6, 1.4, 4.35), (0.72, 0.72, 2.7), m_stone),
        box("Crate1", (-2.7, -2.55, 0.85), (0.85, 0.75, 0.75), m_trim),
        box("Crate2", (2.65, -2.50, 0.82), (0.80, 0.70, 0.70), m_trim),
    ]
    for px in (-3.45, -1.5, 1.5, 3.45):
        parts.append(box(f"Post_{px}", (px, -3.30, 1.65), (0.20, 0.20, 2.55), m_trim))
    for wx in (-2.2, 2.2):
        parts.append(box(f"Win_{wx}", (wx, -1.77, 2.02), (1.28, 0.10, 0.96), m_win))
        parts.append(box(f"WinF_{wx}", (wx, -1.80, 2.02), (1.36, 0.06, 0.08), m_trim))
        parts.append(box(f"WinV_{wx}", (wx, -1.80, 2.02), (0.08, 0.06, 1.04), m_trim))
        parts.append(box(f"WinB_{wx}", (wx, 2.66, 2.02), (1.28, 0.10, 0.96), m_win))
    for sx in (-3.61, 3.61):
        parts.append(box(f"WinS_{sx}", (sx, 0.45, 2.02), (0.10, 1.25, 0.96), m_win))
    merge_and_export(parts, "village_hq.glb")


def build_house():
    clear_scene()
    m_wood = mat("VH_Wood", (0.52, 0.36, 0.21), 0.88)
    m_trim = mat("VH_Trim", (0.26, 0.16, 0.10), 0.86)
    m_roof = mat("VH_Roof", (0.56, 0.24, 0.18), 0.76)
    m_stone = mat("VH_Stone", (0.44, 0.43, 0.40), 0.92)
    m_win = mat("VH_WinGlow", (1.0, 0.80, 0.42), 0.18, emission=(1.0, 0.74, 0.32), emission_strength=1.9)

    parts = [
        box("Base", (0, 0, 0.20), (5.8, 5.2, 0.40), m_stone),
        box("Walls", (0, 0.3, 1.72), (5.4, 4.1, 2.7), m_wood),
        prism_gable("Gable", 5.4, 4.1, 1.65, 3.05, m_wood),
        box("RoofL", (-1.58, 0.15, 3.85), (3.65, 5.65, 0.20), m_roof, rot=(0, math.radians(-29), 0)),
        box("RoofR", (1.58, 0.15, 3.85), (3.65, 5.65, 0.20), m_roof, rot=(0, math.radians(29), 0)),
        box("Porch", (0, -2.15, 0.38), (5.4, 1.15, 0.14), m_trim),
        box("Step", (0, -2.90, 0.18), (1.8, 0.45, 0.20), m_trim),
        box("Door", (0, -1.78, 1.38), (1.02, 0.14, 1.92), m_trim),
        box("Chimney", (-1.85, 0.9, 3.95), (0.62, 0.62, 2.3), m_stone),
    ]
    for px in (-2.5, 2.5):
        parts.append(box(f"Post_{px}", (px, -2.55, 1.55), (0.18, 0.18, 2.35), m_trim))
    for wx in (-1.6, 1.6):
        parts.append(box(f"Win_{wx}", (wx, -1.77, 1.85), (0.96, 0.08, 0.80), m_win))
        parts.append(box(f"WinH_{wx}", (wx, -1.80, 1.85), (1.02, 0.06, 0.07), m_trim))
    for sx in (-2.71, 2.71):
        parts.append(box(f"WinS_{sx}", (sx, 0.35, 1.85), (0.08, 1.05, 0.80), m_win))
    merge_and_export(parts, "village_house.glb")


def build_shed():
    clear_scene()
    m_wood = mat("VS_Wood", (0.42, 0.29, 0.17), 0.90)
    m_roof = mat("VS_Roof", (0.28, 0.32, 0.34), 0.62, metallic=0.45)
    m_crate = mat("VS_Crate", (0.34, 0.42, 0.26), 0.80)
    m_red = mat("VS_Barrel", (0.68, 0.18, 0.14), 0.56, metallic=0.25)

    parts = [
        box("Deck", (0, 0, 0.12), (4.6, 3.2, 0.24), m_wood),
        box("BackWall", (0, 1.48, 1.42), (4.4, 0.18, 2.45), m_wood),
        box("LeftWall", (-2.12, 0, 1.42), (0.18, 3.0, 2.45), m_wood),
        box("RightWall", (2.12, 0, 1.42), (0.18, 3.0, 2.45), m_wood),
        box("PostFL", (-2.05, -1.42, 1.32), (0.18, 0.18, 2.25), m_wood),
        box("PostFR", (2.05, -1.42, 1.32), (0.18, 0.18, 2.25), m_wood),
        box("Roof", (0, 0, 2.66), (5.0, 3.8, 0.16), m_roof, rot=(math.radians(8), 0, 0)),
        box("Bench", (0, 0.92, 0.82), (3.4, 0.85, 0.12), m_wood),
        box("Crate1", (-1.1, 0.85, 1.24), (0.72, 0.62, 0.62), m_crate),
        box("Crate2", (-0.3, 0.85, 1.18), (0.58, 0.54, 0.52), m_crate),
        cyl("Barrel1", (1.25, 0.65, 0.72), 0.34, 0.96, m_red, verts=12),
        cyl("Barrel2", (1.35, -0.15, 0.72), 0.34, 0.96, m_red, verts=12),
    ]
    merge_and_export(parts, "village_shed.glb")


def build_well():
    clear_scene()
    m_stone = mat("VW_Stone", (0.44, 0.44, 0.42), 0.90)
    m_wood = mat("VW_Wood", (0.34, 0.22, 0.12), 0.86)
    m_roof = mat("VW_Roof", (0.46, 0.24, 0.16), 0.78)
    m_water = mat("VW_Water", (0.14, 0.46, 0.62), 0.16)

    parts = [
        cyl("Ring", (0, 0, 0.48), 1.05, 0.96, m_stone, verts=12),
        cyl("Water", (0, 0, 0.84), 0.82, 0.08, m_water, verts=12),
        box("PostL", (-0.95, 0, 1.48), (0.18, 0.18, 2.0), m_wood),
        box("PostR", (0.95, 0, 1.48), (0.18, 0.18, 2.0), m_wood),
        cyl("Reel", (0, 0, 1.68), 0.10, 1.95, m_wood, verts=8, rot=(0, math.radians(90), 0)),
        box("RoofL", (-0.64, 0, 2.55), (1.55, 2.25, 0.14), m_roof, rot=(0, math.radians(-30), 0)),
        box("RoofR", (0.64, 0, 2.55), (1.55, 2.25, 0.14), m_roof, rot=(0, math.radians(30), 0)),
        cyl("Bucket", (0.15, 0, 1.18), 0.20, 0.30, m_wood, verts=8),
    ]
    merge_and_export(parts, "village_well.glb")


def build_lantern():
    clear_scene()
    m_wood = mat("VL_Wood", (0.28, 0.18, 0.11), 0.88)
    m_iron = mat("VL_Iron", (0.16, 0.17, 0.18), 0.50, metallic=0.72)
    m_glow = mat("VL_Glow", (1.0, 0.84, 0.44), 0.12, emission=(1.0, 0.78, 0.34), emission_strength=4.0)

    parts = [
        box("Post", (0, 0, 1.65), (0.18, 0.18, 3.3), m_wood),
        box("Base", (0, 0, 0.22), (0.42, 0.42, 0.44), m_wood),
        box("Arm", (0, -0.34, 3.10), (0.10, 0.72, 0.10), m_iron),
        box("Cap", (0, -0.62, 2.94), (0.34, 0.34, 0.08), m_iron),
        box("Glass", (0, -0.62, 2.74), (0.22, 0.22, 0.32), m_glow),
    ]
    merge_and_export(parts, "village_lantern.glb")


def build_fence():
    clear_scene()
    m_wood = mat("VF_Wood", (0.40, 0.26, 0.15), 0.90)
    parts = [
        box("PostL", (-1.55, 0, 0.58), (0.14, 0.14, 1.16), m_wood),
        box("PostR", (1.55, 0, 0.58), (0.14, 0.14, 1.16), m_wood),
        box("RailTop", (0, 0, 0.92), (3.30, 0.07, 0.11), m_wood),
        box("RailMid", (0, 0, 0.52), (3.30, 0.07, 0.11), m_wood),
    ]
    merge_and_export(parts, "village_fence.glb")


if __name__ == "__main__":
    build_hq()
    build_house()
    build_shed()
    build_well()
    build_lantern()
    build_fence()
    print("DONE: All Pinewood Village assets exported!")
