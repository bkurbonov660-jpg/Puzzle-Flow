"""
Pro-grade Military Explorer Character (faithful to reference sheet) — headless Blender 4.x.

Exports:
  - public/models/character.glb  (and assets/models/character.glb)
  - assets/blend/character.blend
Previews:
  - assets/previews/character_front34.png
  - assets/previews/character_rear34.png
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
BLEND_DIR = os.path.join(REPO_ROOT, "assets", "blend")
PREVIEWS_DIR = os.path.join(REPO_ROOT, "assets", "previews")

for d in (PUBLIC_MODELS, ASSET_MODELS, BLEND_DIR, PREVIEWS_DIR):
    os.makedirs(d, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def pbr_mat(name, color, roughness=0.7, metallic=0.0, bump_strength=0.0, bump_scale=35.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if bump_strength > 0:
            tex_coord = nt.nodes.new("ShaderNodeTexCoord")
            noise = nt.nodes.new("ShaderNodeTexNoise")
            noise.inputs["Scale"].default_value = bump_scale
            noise.inputs["Detail"].default_value = 6.0
            bump = nt.nodes.new("ShaderNodeBump")
            bump.inputs["Strength"].default_value = bump_strength
            bump.inputs["Distance"].default_value = 0.01
            nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])
            nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
            nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return m


def finalize_mesh(obj, smooth=False):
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


def add_bevel_box(name, loc, scl, mat, rot=(0, 0, 0), bev=0.018, segs=2, smooth=True):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = scl
    finalize_mesh(o)
    if bev > 0:
        mod = o.modifiers.new("Bevel", "BEVEL")
        mod.width = bev
        mod.segments = segs
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(30)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    finalize_mesh(o, smooth=smooth)
    o.data.materials.append(mat)
    return o


def add_cyl(name, loc, r, depth, mat, verts=16, rot=(0, 0, 0), bev=0.0, smooth=True):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    finalize_mesh(o)
    if bev > 0:
        mod = o.modifiers.new("Bevel", "BEVEL")
        mod.width = bev
        mod.segments = 1
        bpy.ops.object.modifier_apply(modifier=mod.name)
    finalize_mesh(o, smooth=smooth)
    o.data.materials.append(mat)
    return o


def add_sphere(name, loc, scl, mat, segs=18, rings=12, smooth=True):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=1.0, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = scl
    finalize_mesh(o, smooth=smooth)
    o.data.materials.append(mat)
    return o


def parent_keep(child, parent):
    bpy.context.view_layer.update()
    child.parent = parent
    child.matrix_parent_inverse = parent.matrix_world.inverted()


def set_origin_world(obj, point):
    bpy.context.scene.cursor.location = point
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")


def join_children(target, extras):
    """Join static detail meshes into target so articulated hierarchy stays lean."""
    if not extras:
        return target
    bpy.ops.object.select_all(action="DESELECT")
    target.select_set(True)
    for e in extras:
        e.select_set(True)
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.join()
    return target


def build_character():
    clear_scene()

    # Materials matched tightly to Reference Sheet 1 (Military Explorer)
    m_khaki = pbr_mat("Tactical_Khaki", (0.50, 0.45, 0.34), roughness=0.88, bump_strength=0.10, bump_scale=55)
    m_olive = pbr_mat("Tactical_Olive", (0.28, 0.30, 0.21), roughness=0.84, bump_strength=0.12, bump_scale=60)
    m_webbing = pbr_mat("Webbing_Dark", (0.18, 0.19, 0.15), roughness=0.78)
    m_skin = pbr_mat("Skin", (0.80, 0.60, 0.47), roughness=0.62)
    m_hair = pbr_mat("Hair_Brown", (0.16, 0.10, 0.06), roughness=0.82)
    m_eye = pbr_mat("Eyes_Dark", (0.06, 0.07, 0.09), roughness=0.18)
    m_boot = pbr_mat("Boots_Leather", (0.24, 0.18, 0.12), roughness=0.72)
    m_pad = pbr_mat("Armor_Pad", (0.16, 0.17, 0.16), roughness=0.48, metallic=0.22)
    m_headset = pbr_mat("Headset_Matte", (0.12, 0.13, 0.12), roughness=0.42, metallic=0.35)
    m_metal = pbr_mat("Metal_Clip", (0.35, 0.37, 0.38), roughness=0.35, metallic=0.85)

    root = bpy.data.objects.new("Character_Root", None)
    bpy.context.collection.objects.link(root)

    # ===== TORSO (real height ~1.80m, chest center at Z=1.18) =====
    torso = add_bevel_box("Torso", (0, 0, 1.18), (0.40, 0.24, 0.48), m_khaki, bev=0.045, segs=2)
    t_extras = []
    # Tactical collar
    t_extras.append(add_cyl("Collar", (0, 0, 1.44), 0.115, 0.09, m_khaki, verts=14, bev=0.015))
    # Chest rig / plate carrier vest
    t_extras.append(add_bevel_box("Vest_Front", (0, -0.09, 1.18), (0.35, 0.12, 0.36), m_olive, bev=0.025))
    t_extras.append(add_bevel_box("Vest_Back", (0, 0.09, 1.18), (0.34, 0.11, 0.35), m_olive, bev=0.025))
    # Shoulder harness straps
    for sx in (-0.11, 0.11):
        t_extras.append(add_bevel_box(f"Strap_{sx}", (sx, 0.0, 1.40), (0.055, 0.27, 0.05), m_webbing, bev=0.01))
    # 3 front magazine pouches on chest rig
    for px in (-0.105, 0.0, 0.105):
        t_extras.append(add_bevel_box(f"MagPouch_{px}", (px, -0.165, 1.10), (0.085, 0.065, 0.13), m_khaki, bev=0.012))
        t_extras.append(add_bevel_box(f"MagFlap_{px}", (px, -0.172, 1.155), (0.088, 0.058, 0.04), m_olive, bev=0.008))
    # Chest strap & buckle
    t_extras.append(add_bevel_box("ChestStrap", (0, -0.155, 1.29), (0.36, 0.03, 0.035), m_webbing, bev=0.005))
    t_extras.append(add_bevel_box("ChestBuckle", (0, -0.172, 1.29), (0.055, 0.02, 0.045), m_metal, bev=0.004))
    # Radio + antenna on left shoulder
    t_extras.append(add_bevel_box("Radio", (0.145, -0.145, 1.28), (0.055, 0.045, 0.10), m_headset, bev=0.008))
    t_extras.append(add_cyl("RadioAntenna", (0.16, -0.145, 1.42), 0.008, 0.20, m_headset, verts=8))
    # Utility waist belt + side pouches
    t_extras.append(add_bevel_box("Belt", (0, 0, 0.94), (0.42, 0.265, 0.075), m_webbing, bev=0.015))
    t_extras.append(add_bevel_box("BeltBuckle", (0, -0.138, 0.94), (0.075, 0.025, 0.062), m_metal, bev=0.005))
    for sx in (-0.21, 0.21):
        t_extras.append(add_bevel_box(f"HipPouch_{sx}", (sx, -0.02, 0.93), (0.075, 0.12, 0.11), m_olive, bev=0.015))
    # Pelvis block connecting torso to legs cleanly
    t_extras.append(add_bevel_box("Pelvis", (0, 0, 0.87), (0.36, 0.22, 0.14), m_khaki, bev=0.03))
    # Detailed tactical backpack on back (+Y in Blender -> -Z in Three.js)
    t_extras.append(add_bevel_box("Pack_Main", (0, 0.225, 1.20), (0.32, 0.17, 0.42), m_olive, bev=0.04, segs=2))
    t_extras.append(add_bevel_box("Pack_Lower", (0, 0.305, 1.10), (0.26, 0.08, 0.20), m_khaki, bev=0.025))
    t_extras.append(add_bevel_box("Pack_Top", (0, 0.295, 1.32), (0.24, 0.07, 0.12), m_khaki, bev=0.02))
    for pz in (1.08, 1.18, 1.28):
        t_extras.append(add_bevel_box(f"PackMolle_{pz}", (0, 0.348, pz), (0.21, 0.018, 0.022), m_webbing, bev=0.003))
    join_children(torso, t_extras)
    parent_keep(torso, root)

    # ===== HEAD (tactical headset, mic boom, short hair, crisp face) =====
    head = add_sphere("Head", (0, -0.01, 1.59), (0.115, 0.122, 0.135), m_skin, segs=18, rings=14)
    h_extras = []
    # Neck
    h_extras.append(add_cyl("Neck", (0, 0, 1.47), 0.068, 0.10, m_skin, verts=12))
    # Hair cap
    h_extras.append(add_sphere("HairTop", (0, 0.01, 1.655), (0.118, 0.124, 0.095), m_hair, segs=16, rings=10))
    h_extras.append(add_bevel_box("HairBack", (0, 0.075, 1.59), (0.19, 0.09, 0.13), m_hair, bev=0.03))
    # Brow, nose, eyes (front faces -Y in Blender -> +Z in Three.js)
    h_extras.append(add_bevel_box("Nose", (0, -0.132, 1.585), (0.030, 0.035, 0.045), m_skin, bev=0.01))
    for sx in (-0.045, 0.045):
        h_extras.append(add_sphere(f"Eye_{sx}", (sx, -0.112, 1.615), (0.015, 0.012, 0.015), m_eye, segs=8, rings=6))
        h_extras.append(add_bevel_box(f"Brow_{sx}", (sx, -0.118, 1.640), (0.042, 0.016, 0.012), m_hair, bev=0.004))
    # Tactical headset (earcups + headband + mic boom)
    for sx in (-0.122, 0.122):
        h_extras.append(add_cyl(f"EarCup_{sx}", (sx, 0.0, 1.595), 0.048, 0.045, m_headset, verts=14, rot=(0, math.radians(90), 0), bev=0.008))
    h_extras.append(add_bevel_box("Headband_Top", (0, 0.0, 1.745), (0.24, 0.048, 0.028), m_headset, bev=0.008))
    for sx in (-0.122, 0.122):
        h_extras.append(add_bevel_box(f"Headband_Side_{sx}", (sx, 0.0, 1.675), (0.024, 0.038, 0.14), m_headset, bev=0.006))
    h_extras.append(add_cyl("MicBoom", (-0.085, -0.095, 1.545), 0.007, 0.14, m_headset, verts=8, rot=(math.radians(78), 0, math.radians(-38))))
    h_extras.append(add_sphere("MicTip", (-0.045, -0.155, 1.535), (0.014, 0.018, 0.014), m_headset, segs=8, rings=6))
    join_children(head, h_extras)
    parent_keep(head, root)

    # ===== ARMS (shoulder-pivoted, tactical sleeves, elbow pads, gloved hands) =====
    for side, sx in (("L", -0.255), ("R", 0.255)):
        arm = add_cyl(f"Arm_{side}", (sx, 0, 1.19), 0.068, 0.44, m_khaki, verts=12, bev=0.012)
        a_extras = []
        a_extras.append(add_sphere(f"Shoulder_{side}", (sx * 0.94, 0, 1.38), (0.078, 0.078, 0.078), m_khaki, segs=12, rings=8))
        # Upper sleeve patch
        a_extras.append(add_bevel_box(f"Patch_{side}", (sx + (-0.068 if sx < 0 else 0.068), 0, 1.29), (0.016, 0.065, 0.075), m_olive, bev=0.004))
        # Elbow pad
        a_extras.append(add_bevel_box(f"ElbowPad_{side}", (sx, 0.055, 1.14), (0.085, 0.045, 0.095), m_pad, bev=0.012))
        # Tactical glove/hand
        a_extras.append(add_bevel_box(f"Glove_{side}", (sx, -0.01, 0.92), (0.078, 0.085, 0.115), m_pad, bev=0.02))
        join_children(arm, a_extras)
        set_origin_world(arm, (sx, 0, 1.38))
        parent_keep(arm, root)

    # ===== LEGS (hip-pivoted, cargo pockets, holster on right thigh, knee pads, combat boots) =====
    for side, sx in (("L", -0.105), ("R", 0.105)):
        leg = add_cyl(f"Leg_{side}", (sx, 0, 0.48), 0.084, 0.72, m_khaki, verts=12, bev=0.012)
        l_extras = []
        # Cargo pocket on outer thigh
        outer_x = sx + (-0.078 if sx < 0 else 0.078)
        l_extras.append(add_bevel_box(f"CargoPocket_{side}", (outer_x, 0, 0.64), (0.036, 0.115, 0.155), m_olive, bev=0.01))
        # Tactical holster on character's right thigh (screen left in front view = -X)
        if side == "L":
            l_extras.append(add_bevel_box("Holster", (outer_x - 0.015, 0, 0.63), (0.055, 0.10, 0.18), m_pad, bev=0.012))
            l_extras.append(add_bevel_box("HolsterStrap1", (sx, 0, 0.69), (0.185, 0.185, 0.028), m_webbing, bev=0.005))
            l_extras.append(add_bevel_box("HolsterStrap2", (sx, 0, 0.57), (0.185, 0.185, 0.028), m_webbing, bev=0.005))
        # Knee pad
        l_extras.append(add_bevel_box(f"KneePad_{side}", (sx, -0.082, 0.45), (0.105, 0.055, 0.118), m_pad, bev=0.02))
        # Lace-up combat boot resting exactly on Z = 0
        l_extras.append(add_cyl(f"BootShaft_{side}", (sx, 0.0, 0.16), 0.086, 0.18, m_boot, verts=12, bev=0.01))
        l_extras.append(add_bevel_box(f"BootFoot_{side}", (sx, -0.055, 0.065), (0.132, 0.255, 0.11), m_boot, bev=0.024))
        l_extras.append(add_bevel_box(f"BootSole_{side}", (sx, -0.055, 0.016), (0.140, 0.265, 0.032), m_pad, bev=0.008))
        join_children(leg, l_extras)
        set_origin_world(leg, (sx, 0, 0.84))
        parent_keep(leg, root)

    return root


def collect_stats(root):
    verts = 0
    tris = 0
    mats = set()
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    bpy.context.view_layer.update()

    def walk(o):
        nonlocal verts, tris, mn, mx
        if o.type == "MESH":
            verts += len(o.data.vertices)
            tris += sum(max(0, len(p.vertices) - 2) for p in o.data.polygons)
            for m in o.data.materials:
                if m:
                    mats.add(m.name)
            for corner in o.bound_box:
                wc = o.matrix_world @ Vector(corner)
                mn = Vector((min(mn.x, wc.x), min(mn.y, wc.y), min(mn.z, wc.z)))
                mx = Vector((max(mx.x, wc.x), max(mx.y, wc.y), max(mx.z, wc.z)))
        for c in o.children:
            walk(c)

    walk(root)
    dims = mx - mn
    return verts, tris, dims, sorted(mats)


def export_model(root):
    bpy.ops.object.select_all(action="DESELECT")

    def sel(o):
        o.select_set(True)
        for c in o.children:
            sel(c)

    sel(root)
    out = os.path.join(PUBLIC_MODELS, "character.glb")
    bpy.ops.export_scene.gltf(
        filepath=out,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
    )
    shutil.copy2(out, os.path.join(ASSET_MODELS, "character.glb"))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, "character.blend"))
    return out


def render_previews():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 960
    scene.render.resolution_y = 720
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("StudioNeutral")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.76, 0.78, 0.80, 1.0)
        bg.inputs["Strength"].default_value = 0.85

    bpy.ops.mesh.primitive_plane_add(size=18, location=(0, 0, 0))
    floor = bpy.context.active_object
    floor.data.materials.append(pbr_mat("FloorNeutral", (0.68, 0.70, 0.72), roughness=0.78))

    def area(name, loc, energy, size, color):
        ld = bpy.data.lights.new(name, "AREA")
        ld.energy = energy
        ld.size = size
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = Vector(loc)
        lo.rotation_euler = (Vector((0, 0, 0.92)) - lo.location).to_track_quat("-Z", "Y").to_euler()

    area("Key", (2.8, -3.2, 3.2), 180, 2.4, (1.0, 0.96, 0.90))
    area("Fill", (-3.0, -1.8, 2.2), 95, 2.8, (0.82, 0.90, 1.0))
    area("Rim", (-1.5, 3.4, 2.6), 130, 2.0, (1.0, 1.0, 1.0))

    cd = bpy.data.cameras.new("Cam")
    cd.lens = 50
    cam = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    for fname, loc in (
        ("character_front34.png", (1.65, -2.55, 1.50)),
        ("character_rear34.png", (-1.75, 2.55, 1.55)),
    ):
        cam.location = Vector(loc)
        cam.rotation_euler = (Vector((0, 0, 0.94)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(PREVIEWS_DIR, fname)
        bpy.ops.render.render(write_still=True)


def main():
    root = build_character()
    verts, tris, dims, mats = collect_stats(root)
    out = export_model(root)
    render_previews()
    print(f"CHARACTER_STATS: verts={verts} tris={tris} dims=({dims.x:.2f}x{dims.y:.2f}x{dims.z:.2f}m)")
    print(f"MATERIALS: {', '.join(mats)}")
    print(f"GLB: {out}")


if __name__ == "__main__":
    main()
