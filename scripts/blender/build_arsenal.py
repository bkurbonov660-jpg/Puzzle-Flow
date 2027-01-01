"""
Generate additional hunting arsenal weapons from scratch in headless Blender 4.x:
  - shotgun.glb  (pump-action tactical/hunting shotgun)
  - pistol.glb   (compact tactical sidearm pistol)

Origin/pivot placed at the right-hand grip for clean attachment to character Arm_R.
Exports to godot/models/ and public/models/ (plus assets/models/).
"""

import math
import os
import shutil
import bmesh
import bpy
from mathutils import Vector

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


def pbr_mat(name, color, roughness=0.5, metallic=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
    return m


def finalize(obj, smooth=False):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    for p in obj.data.polygons:
        p.use_smooth = smooth


def add_box(name, loc, scl, mat, rot=(0, 0, 0), bev=0.004, smooth=False):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = scl
    finalize(o)
    if bev > 0:
        mod = o.modifiers.new("Bevel", "BEVEL")
        mod.width = bev
        mod.segments = 1
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(30)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    finalize(o, smooth=smooth)
    o.data.materials.append(mat)
    return o


def add_cyl(name, loc, r, depth, mat, verts=12, rot=(0, 0, 0), smooth=True):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    finalize(o, smooth=smooth)
    o.data.materials.append(mat)
    return o


def join_into(target, parts):
    bpy.ops.object.select_all(action="DESELECT")
    target.select_set(True)
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.join()
    return target


def export_glb(obj, name):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    primary = os.path.join(OUT_DIRS[0], f"{name}.glb")
    bpy.ops.export_scene.gltf(filepath=primary, export_format="GLB", use_selection=True, export_yup=True, export_apply=True)
    for d in OUT_DIRS[1:]:
        shutil.copy2(primary, os.path.join(d, f"{name}.glb"))
    verts = len(obj.data.vertices)
    tris = sum(max(0, len(p.vertices) - 2) for p in obj.data.polygons)
    print(f"EXPORTED {name}.glb: verts={verts} tris={tris}")


def build_shotgun():
    clear_scene()
    m_wood = pbr_mat("Shotgun_Walnut", (0.30, 0.14, 0.06), roughness=0.55)
    m_steel = pbr_mat("Shotgun_Steel", (0.12, 0.13, 0.14), roughness=0.34, metallic=0.88)
    m_shell = pbr_mat("Shotgun_ShellRed", (0.76, 0.12, 0.09), roughness=0.42)
    m_brass = pbr_mat("Shotgun_Brass", (0.85, 0.68, 0.24), roughness=0.28, metallic=0.90)
    m_rubber = pbr_mat("Shotgun_Rubber", (0.06, 0.06, 0.07), roughness=0.90)

    # Forward = -Y in Blender
    main = add_box("Shotgun", (0, -0.05, 0.045), (0.048, 0.24, 0.072), m_steel, bev=0.008)
    parts = [
        # Buttstock & rubber recoil pad
        add_box("Stock", (0, 0.23, -0.005), (0.044, 0.34, 0.096), m_wood, rot=(math.radians(8), 0, 0), bev=0.010),
        add_box("ButtPad", (0, 0.40, -0.025), (0.046, 0.028, 0.118), m_rubber, bev=0.006),
        add_box("Grip", (0, 0.08, -0.022), (0.038, 0.072, 0.112), m_wood, rot=(math.radians(24), 0, 0), bev=0.008),
        # Trigger guard
        add_box("Guard", (0, 0.01, -0.026), (0.018, 0.082, 0.042), m_steel, bev=0.003),
        # Barrel & lower magazine tube
        add_cyl("Barrel", (0, -0.44, 0.068), 0.018, 0.56, m_steel, verts=14, rot=(math.radians(90), 0, 0)),
        add_cyl("MagTube", (0, -0.40, 0.024), 0.016, 0.48, m_steel, verts=14, rot=(math.radians(90), 0, 0)),
        add_cyl("TubeClamp", (0, -0.60, 0.046), 0.022, 0.04, m_steel, verts=12, rot=(math.radians(90), 0, 0)),
        add_cyl("BeadSight", (0, -0.71, 0.092), 0.006, 0.014, m_brass, verts=8),
        # Ribbed pump forend
        add_box("Pump", (0, -0.36, 0.020), (0.056, 0.22, 0.064), m_wood, bev=0.010),
        # Side saddle with 4 red shotgun shells
        add_box("Saddle", (-0.028, -0.06, 0.042), (0.012, 0.14, 0.046), m_rubber, bev=0.003),
    ]
    for i in range(4):
        sy = -0.105 + i * 0.030
        parts.append(add_cyl(f"Shell_{i}", (-0.038, sy, 0.046), 0.010, 0.050, m_shell, verts=8))
        parts.append(add_cyl(f"ShellRim_{i}", (-0.038, sy, 0.020), 0.0105, 0.012, m_brass, verts=8))

    join_into(main, parts)
    finalize(main, smooth=False)
    export_glb(main, "shotgun")


def build_pistol():
    clear_scene()
    m_slide = pbr_mat("Pistol_Steel", (0.14, 0.15, 0.16), roughness=0.30, metallic=0.88)
    m_frame = pbr_mat("Pistol_Polymer", (0.10, 0.11, 0.11), roughness=0.68, metallic=0.10)
    m_tan = pbr_mat("Pistol_GripAccent", (0.34, 0.30, 0.22), roughness=0.72)
    m_sight = pbr_mat("Pistol_Sight", (0.95, 0.96, 0.90), roughness=0.20)

    # Forward = -Y in Blender, origin right in the palm grip
    main = add_box("Pistol", (0, -0.04, 0.078), (0.034, 0.21, 0.040), m_slide, bev=0.005)
    parts = [
        add_box("Frame", (0, -0.04, 0.048), (0.032, 0.19, 0.028), m_frame, bev=0.004),
        add_box("Grip", (0, 0.040, -0.024), (0.032, 0.056, 0.132), m_tan, rot=(math.radians(15), 0, 0), bev=0.006),
        add_box("MagBase", (0, 0.056, -0.092), (0.034, 0.060, 0.014), m_frame, rot=(math.radians(15), 0, 0), bev=0.003),
        add_box("TriggerGuard", (0, -0.020, 0.016), (0.014, 0.068, 0.036), m_frame, bev=0.003),
        add_cyl("BarrelTip", (0, -0.152, 0.078), 0.009, 0.022, m_frame, verts=10, rot=(math.radians(90), 0, 0)),
        add_box("FrontSight", (0, -0.132, 0.102), (0.008, 0.014, 0.012), m_sight, bev=0.001),
        add_box("RearSight", (0, 0.052, 0.102), (0.022, 0.014, 0.012), m_slide, bev=0.001),
    ]
    join_into(main, parts)
    finalize(main, smooth=False)
    export_glb(main, "pistol")


if __name__ == "__main__":
    build_shotgun()
    build_pistol()
