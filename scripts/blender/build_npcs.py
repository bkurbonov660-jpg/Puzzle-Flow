"""
Living NPC procedural low-draw-call models — headless Blender 4.x.
Exports articulated characters with Arm_L, Arm_R, Leg_L, Leg_R, Head nodes for Godot animation:
  - npc_commander.glb
  - npc_trader.glb
  - npc_hunter.glb
"""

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


def mat(name, color, roughness=0.78, metallic=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
    return m


def finalize(o, smooth=True):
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


def box(name, loc, scl, m, bev=0.02):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = scl
    finalize(o, smooth=False)
    if bev > 0:
        mod = o.modifiers.new("B", "BEVEL")
        mod.width = bev
        mod.segments = 1
        bpy.ops.object.modifier_apply(modifier=mod.name)
    finalize(o, smooth=True)
    o.data.materials.append(m)
    return o


def cyl(name, loc, r, d, m, verts=10):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d, location=loc)
    o = bpy.context.active_object
    o.name = name
    finalize(o, smooth=True)
    o.data.materials.append(m)
    return o


def set_pivot(obj, pt):
    bpy.context.scene.cursor.location = pt
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")


def parent_keep(child, parent):
    bpy.context.view_layer.update()
    child.parent = parent
    child.matrix_parent_inverse = parent.matrix_world.inverted()


def join_into(target, parts):
    bpy.ops.object.select_all(action="DESELECT")
    target.select_set(True)
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.join()
    return target


def build_npc(filename, jacket_col, pants_col, hat_col, pack_col, wide_hat=False):
    clear_scene()
    m_jacket = mat("NPC_Jacket", jacket_col, 0.85)
    m_pants = mat("NPC_Pants", pants_col, 0.88)
    m_hat = mat("NPC_Hat", hat_col, 0.80)
    m_pack = mat("NPC_Pack", pack_col, 0.84)
    m_skin = mat("NPC_Skin", (0.82, 0.62, 0.48), 0.62)

    root = bpy.data.objects.new(os.path.splitext(filename)[0], None)
    bpy.context.collection.objects.link(root)

    torso = box("Torso", (0, 0, 1.18), (0.42, 0.25, 0.52), m_jacket, bev=0.04)
    pack = box("Pack", (0, 0.20, 1.20), (0.30, 0.14, 0.38), m_pack, bev=0.03)
    belt = box("Belt", (0, 0, 0.92), (0.44, 0.27, 0.08), m_pack, bev=0.01)
    join_into(torso, [pack, belt])
    parent_keep(torso, root)

    head = box("Head", (0, 0, 1.59), (0.24, 0.24, 0.26), m_skin, bev=0.06)
    h_parts = []
    if wide_hat:
        h_parts.append(cyl("HatBrim", (0, 0, 1.72), 0.23, 0.04, m_hat, verts=12))
        h_parts.append(cyl("HatTop", (0, 0, 1.80), 0.13, 0.14, m_hat, verts=10))
    else:
        h_parts.append(cyl("Cap", (0, 0, 1.71), 0.14, 0.12, m_hat, verts=10))
        h_parts.append(box("Visor", (0, -0.14, 1.67), (0.18, 0.12, 0.03), m_hat, bev=0.005))
    join_into(head, h_parts)
    set_pivot(head, (0, 0, 1.46))
    parent_keep(head, root)

    for side, sx in (("Arm_L", 0.28), ("Arm_R", -0.28)):
        arm = box(side, (sx, 0, 1.16), (0.14, 0.14, 0.50), m_jacket, bev=0.03)
        hand = box(f"{side}_Hand", (sx, 0, 0.88), (0.11, 0.11, 0.12), m_skin, bev=0.025)
        join_into(arm, [hand])
        set_pivot(arm, (sx, 0, 1.38))
        parent_keep(arm, root)

    for side, sx in (("Leg_L", 0.11), ("Leg_R", -0.11)):
        leg = box(side, (sx, 0, 0.52), (0.16, 0.17, 0.72), m_pants, bev=0.03)
        boot = box(f"{side}_Boot", (sx, -0.04, 0.08), (0.17, 0.24, 0.16), m_pack, bev=0.02)
        join_into(leg, [boot])
        set_pivot(leg, (sx, 0, 0.88))
        parent_keep(leg, root)

    out = os.path.join(ASSET_MODELS, filename)
    bpy.ops.export_scene.gltf(
        filepath=out,
        export_format="GLB",
        export_apply=False,
        export_yup=True,
    )
    shutil.copy2(out, os.path.join(GODOT_MODELS, filename))
    print(f"EXPORTED {filename}")


if __name__ == "__main__":
    build_npc("npc_commander.glb", (0.24, 0.34, 0.22), (0.18, 0.20, 0.16), (0.16, 0.22, 0.14), (0.14, 0.14, 0.12), wide_hat=False)
    build_npc("npc_trader.glb", (0.64, 0.26, 0.16), (0.18, 0.24, 0.34), (0.34, 0.22, 0.12), (0.38, 0.26, 0.14), wide_hat=True)
    build_npc("npc_hunter.glb", (0.62, 0.42, 0.18), (0.24, 0.22, 0.18), (0.72, 0.30, 0.08), (0.26, 0.20, 0.14), wide_hat=False)
    print("DONE: All NPC models exported!")
