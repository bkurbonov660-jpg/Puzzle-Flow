"""
Pro-grade Tactical Off-Road 4x4 SUV — headless Blender 4.x.

Exports:
  - public/models/car_suv.glb  (and assets/models/car_suv.glb)
  - assets/blend/car_suv.blend
  - Separate articulated wheels: Wheel_FL, Wheel_FR, Wheel_RL, Wheel_RR
Previews:
  - assets/previews/car_suv_front34.png
  - assets/previews/car_suv_rear34.png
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


def pbr_mat(name, color, roughness=0.5, metallic=0.1, bump_strength=0.0, emission=None, emission_strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if emission and emission_strength > 0:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
        if bump_strength > 0:
            tc = nt.nodes.new("ShaderNodeTexCoord")
            noise = nt.nodes.new("ShaderNodeTexNoise")
            noise.inputs["Scale"].default_value = 32.0
            noise.inputs["Detail"].default_value = 5.0
            bump = nt.nodes.new("ShaderNodeBump")
            bump.inputs["Strength"].default_value = bump_strength
            bump.inputs["Distance"].default_value = 0.012
            nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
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


def add_box(name, loc, scl, mat, rot=(0, 0, 0), bev=0.025, segs=2, smooth=True):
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
        mod.angle_limit = math.radians(32)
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


def parent_keep(child, parent):
    bpy.context.view_layer.update()
    child.parent = parent
    child.matrix_parent_inverse = parent.matrix_world.inverted()


def join_into(target, parts):
    if not parts:
        return target
    bpy.ops.object.select_all(action="DESELECT")
    target.select_set(True)
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.join()
    return target


def build_wheel(name, loc, m_tire, m_rim, m_steel):
    """Build a crisp treaded off-road wheel pivoted at exact axle center."""
    w_root = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(w_root)
    w_root.location = loc

    tire = add_cyl(f"{name}_Tire", loc, 0.49, 0.36, m_tire, verts=24, rot=(0, math.radians(90), 0), bev=0.045)
    parts = []
    # Sidewall tread blocks (12 rugged lugs around circumference!)
    for i in range(12):
        ang = i * (math.pi * 2.0 / 12.0)
        ly = loc[1] + math.cos(ang) * 0.48
        lz = loc[2] + math.sin(ang) * 0.48
        parts.append(add_box(f"{name}_Lug_{i}", (loc[0], ly, lz), (0.37, 0.08, 0.05), m_tire, rot=(-ang, 0, 0), bev=0.008))

    # Recessed alloy rim + 5-spoke design + hub cap
    sign = -1 if loc[0] < 0 else 1
    parts.append(add_cyl(f"{name}_RimOuter", (loc[0] + sign * 0.02, loc[1], loc[2]), 0.30, 0.36, m_rim, verts=16, rot=(0, math.radians(90), 0), bev=0.02))
    parts.append(add_cyl(f"{name}_Hub", (loc[0] + sign * 0.16, loc[1], loc[2]), 0.09, 0.14, m_steel, verts=10, rot=(0, math.radians(90), 0), bev=0.01))
    for i in range(5):
        ang = i * (math.pi * 2.0 / 5.0)
        sy = loc[1] + math.cos(ang) * 0.16
        sz = loc[2] + math.sin(ang) * 0.16
        parts.append(add_box(f"{name}_Spoke_{i}", (loc[0] + sign * 0.17, sy, sz), (0.04, 0.22, 0.06), m_steel, rot=(-ang, 0, 0), bev=0.006))

    join_into(tire, parts)
    parent_keep(tire, w_root)
    return w_root


def build_suv():
    clear_scene()

    # Palette: rich rugged burnt-orange metallic body + matte armor black trim (matches icon & pro tactical style!)
    m_body = pbr_mat("SUV_BurntOrange", (0.88, 0.29, 0.05), roughness=0.30, metallic=0.32, bump_strength=0.02)
    m_armor = pbr_mat("SUV_ArmorBlack", (0.10, 0.11, 0.12), roughness=0.68, metallic=0.25, bump_strength=0.08)
    m_steel = pbr_mat("SUV_Steel", (0.28, 0.30, 0.32), roughness=0.34, metallic=0.84)
    m_rim = pbr_mat("SUV_RimAlloy", (0.48, 0.50, 0.53), roughness=0.28, metallic=0.88)
    m_tire = pbr_mat("SUV_TireRubber", (0.07, 0.07, 0.08), roughness=0.90, bump_strength=0.14)
    m_glass = pbr_mat("SUV_Glass", (0.08, 0.15, 0.22), roughness=0.07, metallic=0.36)
    m_headlight = pbr_mat("SUV_Headlight", (1.0, 0.96, 0.85), roughness=0.08, emission=(1.0, 0.94, 0.78), emission_strength=4.5)
    m_lightbar = pbr_mat("SUV_Lightbar", (0.95, 0.98, 1.0), roughness=0.08, emission=(0.95, 0.98, 1.0), emission_strength=5.0)
    m_taillight = pbr_mat("SUV_Taillight", (0.92, 0.10, 0.06), roughness=0.12, emission=(1.0, 0.12, 0.06), emission_strength=3.6)
    m_fuel = pbr_mat("SUV_FuelCan", (0.76, 0.16, 0.10), roughness=0.45, metallic=0.22)
    m_shackle = pbr_mat("SUV_ShackleRed", (0.85, 0.12, 0.08), roughness=0.35, metallic=0.72)

    root = bpy.data.objects.new("SUV_Root", None)
    bpy.context.collection.objects.link(root)

    # Forward faces -Y in Blender (= +Z in Three.js)
    chassis = add_box("SUV_Body", (0, 0.05, 0.88), (1.92, 4.35, 0.70), m_body, bev=0.08, segs=2)
    parts = []

    # Underbody skid plate & rock rails
    parts.append(add_box("UnderChassis", (0, 0.0, 0.48), (1.42, 3.65, 0.24), m_armor, bev=0.04))
    parts.append(add_box("FrontSkidPlate", (0, -2.02, 0.42), (1.12, 0.56, 0.10), m_steel, rot=(math.radians(28), 0, 0), bev=0.02))
    for sx in (-1.02, 1.02):
        parts.append(add_box(f"RockSlider_{sx}", (sx, 0.0, 0.46), (0.18, 2.05, 0.10), m_armor, bev=0.02))

    # Sculpted hood + hood power bulge + hood latches
    parts.append(add_box("Hood", (0, -1.26, 1.28), (1.82, 1.68, 0.16), m_body, bev=0.05, segs=2))
    parts.append(add_box("HoodBulge", (0, -1.26, 1.38), (1.06, 1.28, 0.08), m_body, bev=0.03))
    parts.append(add_box("HoodVent", (0, -1.48, 1.41), (0.68, 0.34, 0.04), m_armor, bev=0.01))
    for sx in (-0.84, 0.84):
        parts.append(add_box(f"HoodLatch_{sx}", (sx, -1.94, 1.22), (0.06, 0.09, 0.16), m_armor, bev=0.01))

    # Armored Cabin with crisp pillars
    parts.append(add_box("Cabin_Lower", (0, 0.62, 1.56), (1.82, 2.55, 0.68), m_body, bev=0.06))
    parts.append(add_box("Cabin_Roof", (0, 0.68, 2.04), (1.76, 2.46, 0.16), m_body, bev=0.05, segs=2))
    # Windshield angled cleanly backward (flush!)
    parts.append(add_box("WindshieldFrame", (0, -0.58, 1.66), (1.72, 0.12, 0.76), m_body, rot=(math.radians(-14), 0, 0), bev=0.03))
    parts.append(add_box("Windshield", (0, -0.66, 1.66), (1.58, 0.08, 0.66), m_glass, rot=(math.radians(-14), 0, 0), bev=0.01))
    # Side & rear windows
    for sx in (-0.91, 0.91):
        parts.append(add_box(f"WinFront_{sx}", (sx, -0.02, 1.68), (0.06, 0.78, 0.56), m_glass, bev=0.01))
        parts.append(add_box(f"WinMid_{sx}", (sx, 0.84, 1.68), (0.06, 0.74, 0.56), m_glass, bev=0.01))
        parts.append(add_box(f"WinRear_{sx}", (sx, 1.58, 1.68), (0.06, 0.56, 0.56), m_glass, bev=0.01))
        # Side door handles
        parts.append(add_box(f"HandleF_{sx}", (sx * 1.04, 0.14, 1.24), (0.05, 0.18, 0.05), m_armor, bev=0.01))
        parts.append(add_box(f"HandleR_{sx}", (sx * 1.04, 1.02, 1.24), (0.05, 0.18, 0.05), m_armor, bev=0.01))
        # Tactical side mirrors
        parts.append(add_box(f"MirrorArm_{sx}", (sx * 1.08, -0.52, 1.48), (0.24, 0.07, 0.06), m_armor, bev=0.01))
        parts.append(add_box(f"MirrorHousing_{sx}", (sx * 1.24, -0.52, 1.52), (0.14, 0.18, 0.24), m_armor, bev=0.03))
    parts.append(add_box("RearWindow", (0, 1.90, 1.68), (1.44, 0.08, 0.56), m_glass, bev=0.01))

    # Safari Snorkel on right A-pillar (+X)
    parts.append(add_cyl("Snorkel_Pipe", (0.98, -0.78, 1.72), 0.055, 0.92, m_armor, verts=10))
    parts.append(add_box("Snorkel_Base", (0.95, -0.96, 1.26), (0.10, 0.42, 0.10), m_armor, bev=0.02))
    parts.append(add_box("Snorkel_Head", (0.98, -0.82, 2.20), (0.12, 0.16, 0.12), m_armor, bev=0.02))

    # Heavy Off-Road Front Winch Bumper + Bull Bar + Red Tow Shackles
    parts.append(add_box("FrontBumper", (0, -2.26, 0.58), (2.14, 0.34, 0.28), m_armor, bev=0.03))
    parts.append(add_cyl("WinchDrum", (0, -2.30, 0.76), 0.10, 0.42, m_steel, verts=12, rot=(0, math.radians(90), 0)))
    parts.append(add_box("Bull_L", (-0.48, -2.40, 0.94), (0.09, 0.10, 0.56), m_armor, bev=0.015))
    parts.append(add_box("Bull_R", (0.48, -2.40, 0.94), (0.09, 0.10, 0.56), m_armor, bev=0.015))
    parts.append(add_box("Bull_Top", (0, -2.40, 1.18), (1.06, 0.09, 0.09), m_armor, bev=0.015))
    for sx in (-0.62, 0.62):
        parts.append(add_box(f"Shackle_{sx}", (sx, -2.45, 0.56), (0.08, 0.10, 0.14), m_shackle, bev=0.02))

    # Iconic 7-slot Tactical Grille & Glowing Round Headlights
    parts.append(add_box("GrilleBack", (0, -2.14, 0.98), (1.76, 0.10, 0.48), m_armor, bev=0.02))
    for i in range(7):
        gx = -0.45 + i * 0.15
        parts.append(add_box(f"GrilleSlat_{i}", (gx, -2.18, 0.98), (0.075, 0.08, 0.40), m_body, bev=0.01))
    for sx in (-0.70, 0.70):
        parts.append(add_cyl(f"HeadlightRing_{sx}", (sx, -2.18, 0.98), 0.16, 0.08, m_steel, verts=16, rot=(math.radians(90), 0, 0)))
        parts.append(add_cyl(f"HeadlightLens_{sx}", (sx, -2.21, 0.98), 0.125, 0.06, m_headlight, verts=16, rot=(math.radians(90), 0, 0)))
        # Fog light in bumper
        parts.append(add_cyl(f"Fog_{sx}", (sx * 1.18, -2.42, 0.58), 0.07, 0.06, m_headlight, verts=12, rot=(math.radians(90), 0, 0)))

    # Armored Fender Flares
    for sx in (-1.04, 1.04):
        for sy in (-1.38, 1.38):
            parts.append(add_box(f"FlareTop_{sx}_{sy}", (sx, sy, 1.06), (0.24, 1.14, 0.12), m_armor, bev=0.025))
            parts.append(add_box(f"FlareF_{sx}_{sy}", (sx, sy - 0.56, 0.80), (0.22, 0.12, 0.44), m_armor, rot=(math.radians(16), 0, 0), bev=0.02))
            parts.append(add_box(f"FlareR_{sx}_{sy}", (sx, sy + 0.56, 0.80), (0.22, 0.12, 0.44), m_armor, rot=(math.radians(-16), 0, 0), bev=0.02))

    # Expedition Roof Rack + LED Light Bar + Fuel Cans + Cargo Case
    for sx in (-0.82, 0.82):
        parts.append(add_box(f"RackRail_{sx}", (sx, 0.68, 2.22), (0.07, 2.28, 0.08), m_armor, bev=0.01))
        parts.append(add_box(f"RackLegF_{sx}", (sx, -0.35, 2.13), (0.08, 0.08, 0.14), m_armor))
        parts.append(add_box(f"RackLegR_{sx}", (sx, 1.65, 2.13), (0.08, 0.08, 0.14), m_armor))
    for ry in (-0.36, 0.18, 0.72, 1.26, 1.78):
        parts.append(add_box(f"RackCross_{ry}", (0, ry, 2.22), (1.70, 0.07, 0.05), m_armor, bev=0.01))
    # LED Light Bar on front of roof rack
    parts.append(add_box("LightbarHousing", (0, -0.46, 2.24), (1.42, 0.12, 0.11), m_armor, bev=0.02))
    parts.append(add_box("LightbarLED", (0, -0.52, 2.24), (1.32, 0.04, 0.07), m_lightbar))
    # Fuel jerry cans & tactical roof box
    parts.append(add_box("JerryCan1", (-0.52, 1.15, 2.34), (0.34, 0.44, 0.22), m_fuel, bev=0.03))
    parts.append(add_box("JerryCan2", (-0.12, 1.15, 2.34), (0.34, 0.44, 0.22), m_fuel, bev=0.03))
    parts.append(add_box("RoofCase", (0.42, 0.92, 2.34), (0.58, 0.96, 0.22), m_armor, bev=0.03))

    # Rear Bumper, Taillights, Exhaust, Ladder & Tow Hitch
    parts.append(add_box("RearBumper", (0, 2.26, 0.56), (2.10, 0.30, 0.26), m_armor, bev=0.03))
    parts.append(add_box("TowHitch", (0, 2.44, 0.46), (0.18, 0.18, 0.12), m_steel, bev=0.015))
    parts.append(add_cyl("Exhaust", (0.72, 2.36, 0.44), 0.065, 0.32, m_steel, verts=12, rot=(math.radians(90), 0, 0)))
    for sx in (-0.82, 0.82):
        parts.append(add_box(f"Taillight_{sx}", (sx, 2.22, 0.98), (0.20, 0.08, 0.34), m_taillight, bev=0.02))
    # Rear access ladder on left
    for lx in (-0.72, -0.44):
        parts.append(add_box(f"LadderRail_{lx}", (lx, 2.22, 1.54), (0.04, 0.05, 1.12), m_armor))
    for lz in (1.12, 1.40, 1.68, 1.96):
        parts.append(add_box(f"LadderRung_{lz}", (-0.58, 2.24, lz), (0.32, 0.04, 0.04), m_armor))

    # Rear Spare Tire with Alloy Rim
    parts.append(add_cyl("SpareTire", (0.18, 2.36, 1.24), 0.48, 0.32, m_tire, verts=20, rot=(math.radians(90), 0, 0), bev=0.04))
    parts.append(add_cyl("SpareRim", (0.18, 2.44, 1.24), 0.26, 0.20, m_rim, verts=12, rot=(math.radians(90), 0, 0), bev=0.02))

    join_into(chassis, parts)
    parent_keep(chassis, root)

    # 4 Articulated Off-Road Wheels resting cleanly at Z = 0
    for wname, wloc in (
        ("Wheel_FL", (-1.06, -1.38, 0.49)),
        ("Wheel_FR", (1.06, -1.38, 0.49)),
        ("Wheel_RL", (-1.06, 1.38, 0.49)),
        ("Wheel_RR", (1.06, 1.38, 0.49)),
    ):
        w = build_wheel(wname, wloc, m_tire, m_rim, m_steel)
        parent_keep(w, root)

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
    return verts, tris, mx - mn, sorted(mats)


def export_model(root):
    bpy.ops.object.select_all(action="DESELECT")

    def sel(o):
        o.select_set(True)
        for c in o.children:
            sel(c)

    sel(root)
    out = os.path.join(PUBLIC_MODELS, "car_suv.glb")
    bpy.ops.export_scene.gltf(
        filepath=out,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
    )
    shutil.copy2(out, os.path.join(ASSET_MODELS, "car_suv.glb"))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, "car_suv.blend"))
    return out


def render_previews():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 680
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("Studio")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.78, 0.80, 0.82, 1.0)
        bg.inputs["Strength"].default_value = 0.88

    bpy.ops.mesh.primitive_plane_add(size=35, location=(0, 0, 0))
    floor = bpy.context.active_object
    floor.data.materials.append(pbr_mat("Floor", (0.70, 0.72, 0.74), roughness=0.76))

    def area(name, loc, energy, size, color):
        ld = bpy.data.lights.new(name, "AREA")
        ld.energy = energy
        ld.size = size
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = Vector(loc)
        lo.rotation_euler = (Vector((0, 0.0, 1.1)) - lo.location).to_track_quat("-Z", "Y").to_euler()

    area("Key", (6.0, -6.5, 5.5), 420, 3.6, (1.0, 0.96, 0.90))
    area("Fill", (-6.2, -3.0, 3.6), 210, 4.0, (0.80, 0.88, 1.0))
    area("Rim", (-3.5, 7.5, 4.6), 290, 3.0, (1.0, 1.0, 1.0))

    cd = bpy.data.cameras.new("Cam")
    cd.lens = 42
    cam = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    for fname, loc in (
        ("car_suv_front34.png", (4.5, -5.6, 2.35)),
        ("car_suv_rear34.png", (-4.6, 5.8, 2.45)),
    ):
        cam.location = Vector(loc)
        cam.rotation_euler = (Vector((0, 0.1, 1.10)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(PREVIEWS_DIR, fname)
        bpy.ops.render.render(write_still=True)


def main():
    root = build_suv()
    verts, tris, dims, mats = collect_stats(root)
    out = export_model(root)
    render_previews()
    print(f"SUV_STATS: verts={verts} tris={tris} dims=({dims.x:.2f}x{dims.y:.2f}x{dims.z:.2f}m)")
    print(f"MATERIALS: {', '.join(mats)}")
    print(f"GLB: {out}")


if __name__ == "__main__":
    main()
