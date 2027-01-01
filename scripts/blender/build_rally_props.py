"""
Detailed Rally Street Props — headless Blender 4.x.
Exports to godot/models/:
  - street_lamp.glb
  - guardrail.glb
  - rally_chevron.glb
  - tire_barrier.glb
  - alpine_pine.glb
  - alpine_pine_snow.glb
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


def mat(name, color, roughness=0.75, metallic=0.0, emission=None, em_str=0.0):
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


def cyl(name, loc, r, d, m, verts=10, rot=(0, 0, 0), smooth=True):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    finalize(o, smooth)
    o.data.materials.append(m)
    return o


def cone(name, loc, r1, r2, d, m, verts=8):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=d, location=loc)
    o = bpy.context.active_object
    o.name = name
    finalize(o, False)
    o.data.materials.append(m)
    return o


def export_merged(parts, filename):
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(GODOT_MODELS, filename),
        use_selection=True,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
    )
    print(f"EXPORTED {filename}")


def build_lamp():
    clear_scene()
    m_iron = mat("L_Iron", (0.14, 0.15, 0.17), 0.45, metallic=0.82)
    m_glow = mat("L_Glow", (1.0, 0.88, 0.56), 0.08, emission=(1.0, 0.82, 0.44), em_str=5.5)
    parts = [
        cyl("Base", (0, 0, 0.35), 0.18, 0.70, m_iron, 10),
        cyl("Pole", (0, 0, 3.0), 0.075, 5.2, m_iron, 8),
        box("Arm", (0, -0.72, 5.42), (0.08, 1.5, 0.08), m_iron, rot=(math.radians(8), 0, 0)),
        box("Hood", (0, -1.42, 5.56), (0.42, 0.54, 0.12), m_iron),
        box("Bulb", (0, -1.42, 5.46), (0.30, 0.40, 0.08), m_glow),
    ]
    export_merged(parts, "street_lamp.glb")


def build_guardrail():
    clear_scene()
    m_steel = mat("GR_Steel", (0.62, 0.64, 0.66), 0.38, metallic=0.80)
    m_post = mat("GR_Post", (0.30, 0.32, 0.34), 0.62, metallic=0.65)
    parts = [
        box("Beam", (0, 0, 0.68), (4.8, 0.10, 0.32), m_steel),
        box("P1", (-2.0, 0.08, 0.42), (0.12, 0.12, 0.84), m_post),
        box("P2", (0.0, 0.08, 0.42), (0.12, 0.12, 0.84), m_post),
        box("P3", (2.0, 0.08, 0.42), (0.12, 0.12, 0.84), m_post),
    ]
    export_merged(parts, "guardrail.glb")


def build_chevron():
    clear_scene()
    m_post = mat("CH_Post", (0.34, 0.36, 0.38), 0.55, metallic=0.7)
    m_yel = mat("CH_Yellow", (0.98, 0.80, 0.08), 0.42)
    m_blk = mat("CH_Black", (0.06, 0.06, 0.07), 0.50)
    parts = [
        cyl("Post", (0, 0, 0.9), 0.055, 1.8, m_post, 8),
        box("Board", (0, -0.05, 1.45), (1.35, 0.06, 0.68), m_yel),
        box("Stripe1", (-0.28, -0.09, 1.45), (0.20, 0.03, 0.56), m_blk, rot=(0, math.radians(22), 0)),
        box("Stripe2", (0.22, -0.09, 1.45), (0.20, 0.03, 0.56), m_blk, rot=(0, math.radians(22), 0)),
    ]
    export_merged(parts, "rally_chevron.glb")


def build_tire_barrier():
    clear_scene()
    m_red = mat("TB_Red", (0.82, 0.12, 0.10), 0.72)
    m_wht = mat("TB_White", (0.92, 0.92, 0.94), 0.72)
    parts = []
    for i, x in enumerate((-0.85, 0.0, 0.85)):
        m = m_red if i % 2 == 0 else m_wht
        parts.append(cyl(f"T1_{i}", (x, 0, 0.24), 0.38, 0.46, m, 12))
        parts.append(cyl(f"T2_{i}", (x, 0, 0.70), 0.38, 0.46, m_wht if i % 2 == 0 else m_red, 12))
    export_merged(parts, "tire_barrier.glb")


def build_pine(filename, snow=False):
    clear_scene()
    m_bark = mat("P_Bark", (0.26, 0.16, 0.09), 0.92)
    m_leaf = mat("P_Leaf", (0.14, 0.32, 0.16) if not snow else (0.18, 0.30, 0.24), 0.86)
    m_snow = mat("P_Snow", (0.88, 0.92, 0.97), 0.72)
    parts = [
        cyl("Trunk", (0, 0, 1.4), 0.26, 2.8, m_bark, 8),
        cone("Tier1", (0, 0, 3.0), 2.15, 0.35, 2.6, m_leaf, 8),
        cone("Tier2", (0, 0, 4.7), 1.65, 0.25, 2.4, m_leaf, 8),
        cone("Tier3", (0, 0, 6.2), 1.12, 0.08, 2.1, m_leaf, 8),
    ]
    if snow:
        parts.append(cone("Cap1", (0, 0, 3.45), 1.72, 0.25, 1.4, m_snow, 8))
        parts.append(cone("Cap2", (0, 0, 5.10), 1.28, 0.18, 1.3, m_snow, 8))
        parts.append(cone("Cap3", (0, 0, 6.55), 0.84, 0.05, 1.2, m_snow, 8))
    export_merged(parts, filename)


if __name__ == "__main__":
    build_lamp()
    build_guardrail()
    build_chevron()
    build_tire_barrier()
    build_pine("alpine_pine.glb", snow=False)
    build_pine("alpine_pine_snow.glb", snow=True)
    print("DONE: All Rally props exported!")
