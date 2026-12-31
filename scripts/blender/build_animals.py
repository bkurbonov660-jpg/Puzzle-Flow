"""
Generate huntable 3D wildlife animals from scratch in headless Blender 4.x:
  - deer.glb (majestic stag with antlers, articulated Leg_FL/FR/RL/RR, Head)
  - boar.glb (wild forest boar with tusks, bristles, articulated Leg_FL/FR/RL/RR)

Exports to public/models/ (and assets/models/), previews in assets/previews/.
"""

import math
import os
import shutil
import bmesh
import bpy
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
PUBLIC_MODELS = os.path.join(REPO_ROOT, "public", "models")
ASSET_MODELS = os.path.join(REPO_ROOT, "assets", "models")
PREVIEWS_DIR = os.path.join(REPO_ROOT, "assets", "previews")

for d in (PUBLIC_MODELS, ASSET_MODELS, PREVIEWS_DIR):
    os.makedirs(d, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def pbr_mat(name, color, roughness=0.82, metallic=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
    return m


def finalize(obj, smooth=True):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True


def add_sphere(name, loc, scl, mat, segs=12, rings=8):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=1.0, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = scl
    finalize(o, True)
    o.data.materials.append(mat)
    return o


def add_cyl(name, loc, r, depth, mat, rot=(0, 0, 0), verts=10):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    finalize(o, True)
    o.data.materials.append(mat)
    return o


def parent_keep(child, parent):
    bpy.context.view_layer.update()
    child.parent = parent
    child.matrix_parent_inverse = parent.matrix_world.inverted()


def set_origin_world(obj, pt):
    bpy.context.scene.cursor.location = pt
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")


def join_into(target, parts):
    bpy.ops.object.select_all(action="DESELECT")
    target.select_set(True)
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.join()
    return target


def export_model(name, root):
    bpy.ops.object.select_all(action="DESELECT")

    def sel(o):
        o.select_set(True)
        for c in o.children:
            sel(c)

    sel(root)
    out = os.path.join(PUBLIC_MODELS, f"{name}.glb")
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True, export_apply=True)
    shutil.copy2(out, os.path.join(ASSET_MODELS, f"{name}.glb"))
    print(f"Exported {name}.glb")


def build_deer(offset=(0, 0, 0), do_export=True):
    m_fur = pbr_mat("Deer_Fur", (0.48, 0.31, 0.16), roughness=0.88)
    m_belly = pbr_mat("Deer_Belly", (0.76, 0.68, 0.54), roughness=0.88)
    m_antler = pbr_mat("Deer_Antler", (0.74, 0.68, 0.56), roughness=0.72)
    m_hoof = pbr_mat("Deer_Hoof", (0.10, 0.09, 0.08), roughness=0.65)
    m_nose = pbr_mat("Deer_Nose", (0.08, 0.07, 0.07), roughness=0.45)

    root = bpy.data.objects.new("Deer_Root", None)
    bpy.context.collection.objects.link(root)

    # Forward faces -Y in Blender (= +Z in Three.js)
    body = add_sphere("Deer_Body", (0, 0.0, 1.05), (0.34, 0.80, 0.34), m_fur)
    b_parts = [
        add_sphere("Deer_Chest", (0, -0.45, 1.08), (0.32, 0.38, 0.36), m_fur),
        add_sphere("Deer_Belly", (0, 0.05, 0.84), (0.26, 0.62, 0.16), m_belly),
        add_sphere("Deer_Tail", (0, 0.82, 1.12), (0.09, 0.12, 0.14), m_belly),
    ]
    join_into(body, b_parts)
    parent_keep(body, root)

    # Neck + Head + Snout + Ears + Antlers
    head = add_sphere("Head", (0, -0.96, 1.66), (0.16, 0.24, 0.16), m_fur)
    h_parts = [
        add_cyl("Neck", (0, -0.74, 1.38), 0.145, 0.64, m_fur, rot=(math.radians(32), 0, 0)),
        add_sphere("Snout", (0, -1.20, 1.60), (0.085, 0.16, 0.085), m_belly),
        add_sphere("Nose", (0, -1.35, 1.60), (0.048, 0.042, 0.042), m_nose),
    ]
    for sx in (-1, 1):
        h_parts.append(add_sphere(f"Eye_{sx}", (sx * 0.13, -1.04, 1.71), (0.024, 0.024, 0.024), m_nose))
        h_parts.append(add_sphere(f"Ear_{sx}", (sx * 0.19, -0.82, 1.78), (0.055, 0.09, 0.14), m_fur))
        # Majestic branched antlers (connected seamlessly!)
        h_parts.append(add_cyl(f"AntlerMain_{sx}", (sx * 0.16, -0.88, 1.96), 0.028, 0.44, m_antler, rot=(math.radians(-16), math.radians(sx * -26), 0)))
        h_parts.append(add_cyl(f"AntlerTine1_{sx}", (sx * 0.25, -0.96, 2.02), 0.020, 0.22, m_antler, rot=(math.radians(38), math.radians(sx * -18), 0)))
        h_parts.append(add_cyl(f"AntlerTine2_{sx}", (sx * 0.27, -0.81, 2.13), 0.018, 0.22, m_antler, rot=(math.radians(-12), math.radians(sx * -34), 0)))
    join_into(head, h_parts)
    set_origin_world(head, (0, -0.62, 1.22))
    parent_keep(head, root)

    # 4 Articulated Legs
    for lname, lx, ly in (
        ("Leg_FL", -0.19, -0.52),
        ("Leg_FR", 0.19, -0.52),
        ("Leg_RL", -0.20, 0.50),
        ("Leg_RR", 0.20, 0.50),
    ):
        leg = add_cyl(lname, (lx, ly, 0.46), 0.068, 0.86, m_fur)
        hoof = add_cyl(f"{lname}_Hoof", (lx, ly, 0.05), 0.072, 0.10, m_hoof)
        join_into(leg, [hoof])
        set_origin_world(leg, (lx, ly, 0.88))
        parent_keep(leg, root)

    if do_export:
        export_model("deer", root)
    root.location = offset
    return root


def build_boar(offset=(0, 0, 0), do_export=True):
    m_hide = pbr_mat("Boar_Hide", (0.20, 0.16, 0.13), roughness=0.92)
    m_mane = pbr_mat("Boar_Mane", (0.11, 0.09, 0.07), roughness=0.96)
    m_snout = pbr_mat("Boar_Snout", (0.48, 0.34, 0.30), roughness=0.78)
    m_tusk = pbr_mat("Boar_Tusk", (0.90, 0.86, 0.72), roughness=0.45)

    root = bpy.data.objects.new("Boar_Root", None)
    bpy.context.collection.objects.link(root)

    body = add_sphere("Boar_Body", (0, 0.0, 0.56), (0.36, 0.68, 0.34), m_hide)
    b_parts = [
        add_sphere("Boar_Head", (0, -0.68, 0.54), (0.26, 0.34, 0.24), m_hide),
        add_cyl("Boar_Snout", (0, -0.96, 0.48), 0.12, 0.22, m_snout, rot=(math.radians(82), 0, 0)),
        add_sphere("Boar_Mane", (0, -0.18, 0.86), (0.12, 0.48, 0.12), m_mane),
        add_cyl("Boar_Tail", (0, 0.70, 0.60), 0.032, 0.22, m_mane, rot=(math.radians(-42), 0, 0)),
    ]
    for sx in (-1, 1):
        b_parts.append(add_sphere(f"Boar_Ear_{sx}", (sx * 0.19, -0.58, 0.76), (0.055, 0.07, 0.10), m_mane))
        b_parts.append(add_sphere(f"Boar_Eye_{sx}", (sx * 0.19, -0.78, 0.62), (0.022, 0.022, 0.022), m_mane))
        b_parts.append(add_cyl(f"Boar_Tusk_{sx}", (sx * 0.14, -0.98, 0.44), 0.026, 0.22, m_tusk, rot=(math.radians(-30), math.radians(sx * -28), 0)))
    join_into(body, b_parts)
    parent_keep(body, root)

    for lname, lx, ly in (
        ("Leg_FL", -0.20, -0.36),
        ("Leg_FR", 0.20, -0.36),
        ("Leg_RL", -0.20, 0.36),
        ("Leg_RR", 0.20, 0.36),
    ):
        leg = add_cyl(lname, (lx, ly, 0.20), 0.075, 0.38, m_hide)
        hoof = add_cyl(f"{lname}_Hoof", (lx, ly, 0.04), 0.078, 0.08, m_mane)
        join_into(leg, [hoof])
        set_origin_world(leg, (lx, ly, 0.38))
        parent_keep(leg, root)

    if do_export:
        export_model("boar", root)
    root.location = offset
    return root


def render_preview():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 40
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 640
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("Studio")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.76, 0.80, 0.84, 1.0)
        bg.inputs["Strength"].default_value = 0.88

    bpy.ops.mesh.primitive_plane_add(size=24, location=(0, 0, 0))
    floor = bpy.context.active_object
    floor.data.materials.append(pbr_mat("Floor", (0.64, 0.68, 0.60), roughness=0.82))

    ld = bpy.data.lights.new("Key", "AREA")
    ld.energy = 260
    ld.size = 3.2
    lo = bpy.data.objects.new("Key", ld)
    bpy.context.collection.objects.link(lo)
    lo.location = Vector((3.8, -4.5, 3.8))
    lo.rotation_euler = (Vector((0, 0, 0.9)) - lo.location).to_track_quat("-Z", "Y").to_euler()

    ld2 = bpy.data.lights.new("Fill", "AREA")
    ld2.energy = 120
    ld2.size = 3.5
    lo2 = bpy.data.objects.new("Fill", ld2)
    bpy.context.collection.objects.link(lo2)
    lo2.location = Vector((-4.2, -1.5, 2.5))
    lo2.rotation_euler = (Vector((0, 0, 0.8)) - lo2.location).to_track_quat("-Z", "Y").to_euler()

    cd = bpy.data.cameras.new("Cam")
    cd.lens = 45
    cam = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector((3.2, -4.6, 1.85))
    cam.rotation_euler = (Vector((0.0, 0.0, 0.85)) - cam.location).to_track_quat("-Z", "Y").to_euler()

    out = os.path.join(PREVIEWS_DIR, "animals_preview.png")
    scene.render.filepath = out
    bpy.ops.render.render(write_still=True)
    print(f"Rendered {out}")


def main():
    clear_scene()
    build_deer(offset=(0, 0, 0), do_export=True)
    clear_scene()
    build_boar(offset=(0, 0, 0), do_export=True)
    clear_scene()
    build_deer(offset=(-1.05, 0, 0), do_export=False)
    build_boar(offset=(1.15, -0.15, 0), do_export=False)
    render_preview()


if __name__ == "__main__":
    main()
