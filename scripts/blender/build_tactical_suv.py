"""
Pro-grade Tactical Off-Road 4x4 SUV (v2) with interactive Trunk_Door, interior cargo rack,
and hinged front doors Door_FL / Door_FR — headless Blender 4.x.

Exports to godot/models/, public/models/, assets/models/ (+ assets/blend/car_suv.blend).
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
BLEND_DIR = os.path.join(REPO_ROOT, "assets", "blend")
PREVIEWS_DIR = os.path.join(REPO_ROOT, "assets", "previews")
for d in (*OUT_DIRS, BLEND_DIR, PREVIEWS_DIR):
    os.makedirs(d, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def pbr_mat(name, color, roughness=0.5, metallic=0.1, emission=None, emission_strength=0.0):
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
    for p in obj.data.polygons:
        p.use_smooth = smooth


def add_box(name, loc, scl, mat, rot=(0, 0, 0), bev=0.02, segs=1, smooth=False):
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
    w_root = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(w_root)
    w_root.location = loc

    tire = add_cyl(f"{name}_Tire", loc, 0.49, 0.36, m_tire, verts=20, rot=(0, math.radians(90), 0), bev=0.04)
    parts = []
    for i in range(10):
        ang = i * (math.pi * 2.0 / 10.0)
        ly = loc[1] + math.cos(ang) * 0.48
        lz = loc[2] + math.sin(ang) * 0.48
        parts.append(add_box(f"{name}_Lug_{i}", (loc[0], ly, lz), (0.37, 0.08, 0.05), m_tire, rot=(-ang, 0, 0), bev=0.006))

    sign = -1 if loc[0] < 0 else 1
    parts.append(add_cyl(f"{name}_RimOuter", (loc[0] + sign * 0.02, loc[1], loc[2]), 0.30, 0.36, m_rim, verts=14, rot=(0, math.radians(90), 0), bev=0.015))
    parts.append(add_cyl(f"{name}_Hub", (loc[0] + sign * 0.16, loc[1], loc[2]), 0.09, 0.14, m_steel, verts=10, rot=(0, math.radians(90), 0), bev=0.01))
    join_into(tire, parts)
    parent_keep(tire, w_root)
    return w_root


def build_suv():
    clear_scene()

    m_body = pbr_mat("SUV_BurntOrange", (0.86, 0.30, 0.06), roughness=0.36, metallic=0.28)
    m_armor = pbr_mat("SUV_ArmorBlack", (0.10, 0.11, 0.12), roughness=0.72, metallic=0.24)
    m_interior = pbr_mat("SUV_InteriorDark", (0.13, 0.13, 0.14), roughness=0.88)
    m_steel = pbr_mat("SUV_Steel", (0.28, 0.30, 0.32), roughness=0.34, metallic=0.84)
    m_rim = pbr_mat("SUV_RimAlloy", (0.48, 0.50, 0.53), roughness=0.28, metallic=0.88)
    m_tire = pbr_mat("SUV_TireRubber", (0.07, 0.07, 0.08), roughness=0.92)
    m_glass = pbr_mat("SUV_Glass", (0.08, 0.15, 0.22), roughness=0.07, metallic=0.36)
    m_headlight = pbr_mat("SUV_Headlight", (1.0, 0.96, 0.85), roughness=0.08, emission=(1.0, 0.94, 0.78), emission_strength=3.8)
    m_lightbar = pbr_mat("SUV_Lightbar", (0.95, 0.98, 1.0), roughness=0.08, emission=(0.95, 0.98, 1.0), emission_strength=4.0)
    m_taillight = pbr_mat("SUV_Taillight", (0.92, 0.10, 0.06), roughness=0.12, emission=(1.0, 0.12, 0.06), emission_strength=3.2)
    m_fuel = pbr_mat("SUV_FuelCan", (0.76, 0.16, 0.10), roughness=0.45, metallic=0.22)
    m_ammo = pbr_mat("SUV_AmmoCrate", (0.22, 0.34, 0.18), roughness=0.62, metallic=0.20)
    m_med = pbr_mat("SUV_Medkit", (0.90, 0.92, 0.94), roughness=0.42)
    m_shackle = pbr_mat("SUV_ShackleRed", (0.85, 0.12, 0.08), roughness=0.35, metallic=0.72)

    root = bpy.data.objects.new("SUV_Root", None)
    bpy.context.collection.objects.link(root)

    # Lower body with recessed rear cargo opening
    chassis = add_box("SUV_Body", (0, -0.15, 0.86), (1.92, 3.85, 0.68), m_body, bev=0.07)
    parts = [
        # Rear floor & side walls leaving hollow cargo bay for Trunk_Door!
        add_box("CargoFloor", (0, 1.65, 0.66), (1.84, 1.15, 0.22), m_interior, bev=0.02),
        add_box("CargoSide_L", (-0.86, 1.65, 1.15), (0.20, 1.15, 0.84), m_body, bev=0.03),
        add_box("CargoSide_R", (0.86, 1.65, 1.15), (0.20, 1.15, 0.84), m_body, bev=0.03),
        # Cargo Bay Props visible when Trunk_Door opens!
        add_box("WeaponRack", (0.0, 1.32, 1.12), (1.36, 0.22, 0.56), m_armor, bev=0.02),
        add_box("AmmoCrate", (-0.42, 1.62, 0.92), (0.50, 0.36, 0.32), m_ammo, bev=0.02),
        add_box("Medkit", (0.42, 1.64, 0.88), (0.42, 0.30, 0.24), m_med, bev=0.02),
        add_box("MedCross", (0.42, 1.64, 1.01), (0.16, 0.06, 0.02), m_shackle, bev=0.0),
        add_box("MedCross2", (0.42, 1.64, 1.01), (0.06, 0.16, 0.02), m_shackle, bev=0.0),

        # Underbody skid plate & rock sliders
        add_box("UnderChassis", (0, 0.0, 0.48), (1.42, 3.65, 0.24), m_armor, bev=0.03),
        add_box("FrontSkidPlate", (0, -2.02, 0.42), (1.12, 0.56, 0.10), m_steel, rot=(math.radians(28), 0, 0), bev=0.02),
        # Sculpted hood
        add_box("Hood", (0, -1.26, 1.28), (1.82, 1.68, 0.16), m_body, bev=0.05),
        add_box("HoodBulge", (0, -1.26, 1.38), (1.06, 1.28, 0.08), m_body, bev=0.03),
        add_box("HoodVent", (0, -1.48, 1.41), (0.68, 0.34, 0.04), m_armor, bev=0.01),
        # Upper cabin (open rear face for Trunk_Door!)
        add_box("Cabin_Roof", (0, 0.68, 2.04), (1.76, 2.52, 0.16), m_body, bev=0.05),
        add_box("Cabin_PillarBL", (-0.82, 1.82, 1.62), (0.18, 0.22, 0.80), m_body, bev=0.02),
        add_box("Cabin_PillarBR", (0.82, 1.82, 1.62), (0.18, 0.22, 0.80), m_body, bev=0.02),
        add_box("Cabin_Mid", (0, 1.04, 1.56), (1.78, 1.22, 0.72), m_body, bev=0.04),
        # Flush windshield
        add_box("WindshieldFrame", (0, -0.58, 1.66), (1.72, 0.12, 0.76), m_body, rot=(math.radians(-14), 0, 0), bev=0.03),
        add_box("Windshield", (0, -0.66, 1.66), (1.58, 0.08, 0.66), m_glass, rot=(math.radians(-14), 0, 0), bev=0.01),
        # Safari Snorkel
        add_cyl("Snorkel_Pipe", (0.98, -0.78, 1.72), 0.055, 0.92, m_armor, verts=10),
        add_box("Snorkel_Head", (0.98, -0.82, 2.20), (0.12, 0.16, 0.12), m_armor, bev=0.02),
        # Front winch bumper + bull bar + shackles
        add_box("FrontBumper", (0, -2.26, 0.58), (2.14, 0.34, 0.28), m_armor, bev=0.03),
        add_cyl("WinchDrum", (0, -2.30, 0.76), 0.10, 0.42, m_steel, verts=10, rot=(0, math.radians(90), 0)),
        add_box("Bull_L", (-0.48, -2.40, 0.94), (0.09, 0.10, 0.56), m_armor, bev=0.015),
        add_box("Bull_R", (0.48, -2.40, 0.94), (0.09, 0.10, 0.56), m_armor, bev=0.015),
        add_box("Bull_Top", (0, -2.40, 1.18), (1.06, 0.09, 0.09), m_armor, bev=0.015),
        add_box("GrilleBack", (0, -2.14, 0.98), (1.76, 0.10, 0.48), m_armor, bev=0.02),
        # Rear bumper, hitch & exhaust
        add_box("RearBumper", (0, 2.26, 0.56), (2.10, 0.30, 0.26), m_armor, bev=0.03),
        add_box("TowHitch", (0, 2.44, 0.46), (0.18, 0.18, 0.12), m_steel, bev=0.015),
        add_cyl("Exhaust", (0.72, 2.36, 0.44), 0.065, 0.32, m_steel, verts=10, rot=(math.radians(90), 0, 0)),
        # LED Light bar & roof rack
        add_box("LightbarHousing", (0, -0.46, 2.24), (1.42, 0.12, 0.11), m_armor, bev=0.02),
        add_box("LightbarLED", (0, -0.52, 2.24), (1.32, 0.04, 0.07), m_lightbar, bev=0.0),
        add_box("JerryCan1", (-0.52, 1.15, 2.34), (0.34, 0.44, 0.22), m_fuel, bev=0.03),
        add_box("JerryCan2", (-0.12, 1.15, 2.34), (0.34, 0.44, 0.22), m_fuel, bev=0.03),
        add_box("RoofCase", (0.42, 0.92, 2.34), (0.58, 0.96, 0.22), m_armor, bev=0.03),
    ]
    for sx in (-1.02, 1.02):
        parts.append(add_box(f"RockSlider_{sx}", (sx, 0.0, 0.46), (0.18, 2.05, 0.10), m_armor, bev=0.02))
        parts.append(add_box(f"RackRail_{sx * 0.80}", (sx * 0.80, 0.68, 2.22), (0.07, 2.28, 0.08), m_armor, bev=0.01))
        parts.append(add_box(f"WinMid_{sx}", (sx * 0.90, 0.84, 1.68), (0.06, 0.74, 0.56), m_glass, bev=0.01))
        parts.append(add_box(f"WinRear_{sx}", (sx * 0.90, 1.54, 1.68), (0.06, 0.46, 0.56), m_glass, bev=0.01))
    for i in range(7):
        parts.append(add_box(f"GrilleSlat_{i}", (-0.45 + i * 0.15, -2.18, 0.98), (0.075, 0.08, 0.40), m_body, bev=0.01))
    for sx in (-0.62, 0.62):
        parts.append(add_box(f"Shackle_{sx}", (sx, -2.45, 0.56), (0.08, 0.10, 0.14), m_shackle, bev=0.02))
    for sx in (-0.70, 0.70):
        parts.append(add_cyl(f"HeadlightRing_{sx}", (sx, -2.18, 0.98), 0.16, 0.08, m_steel, verts=14, rot=(math.radians(90), 0, 0)))
        parts.append(add_cyl(f"HeadlightLens_{sx}", (sx, -2.21, 0.98), 0.125, 0.06, m_headlight, verts=14, rot=(math.radians(90), 0, 0)))
        parts.append(add_cyl(f"Fog_{sx}", (sx * 1.18, -2.42, 0.58), 0.07, 0.06, m_headlight, verts=10, rot=(math.radians(90), 0, 0)))
    for sx in (-0.82, 0.82):
        parts.append(add_box(f"Taillight_{sx}", (sx, 2.22, 0.98), (0.20, 0.08, 0.34), m_taillight, bev=0.02))
    for sx in (-1.04, 1.04):
        for sy in (-1.38, 1.38):
            parts.append(add_box(f"FlareTop_{sx}_{sy}", (sx, sy, 1.06), (0.24, 1.14, 0.12), m_armor, bev=0.02))
            parts.append(add_box(f"FlareF_{sx}_{sy}", (sx, sy - 0.56, 0.80), (0.22, 0.12, 0.44), m_armor, rot=(math.radians(16), 0, 0), bev=0.02))
            parts.append(add_box(f"FlareR_{sx}_{sy}", (sx, sy + 0.56, 0.80), (0.22, 0.12, 0.44), m_armor, rot=(math.radians(-16), 0, 0), bev=0.02))

    join_into(chassis, parts)
    parent_keep(chassis, root)

    # ===== ARTICULATED TRUNK_DOOR (pivoted at top rear roof hinge!) =====
    trunk = bpy.data.objects.new("Trunk_Door", None)
    bpy.context.collection.objects.link(trunk)
    trunk.location = (0.0, 1.98, 2.00)
    parent_keep(trunk, root)

    t_panel = add_box("TrunkPanel", (0.0, 2.06, 1.38), (1.58, 0.14, 1.24), m_body, bev=0.03)
    t_parts = [
        add_box("TrunkGlass", (0.0, 2.13, 1.66), (1.38, 0.06, 0.52), m_glass, bev=0.01),
        add_cyl("SpareTire", (0.18, 2.34, 1.22), 0.46, 0.30, m_tire, verts=18, rot=(math.radians(90), 0, 0), bev=0.03),
        add_cyl("SpareRim", (0.18, 2.42, 1.22), 0.25, 0.18, m_rim, verts=12, rot=(math.radians(90), 0, 0), bev=0.02),
        add_box("TrunkHandle", (-0.54, 2.16, 1.04), (0.22, 0.06, 0.07), m_armor, bev=0.01),
    ]
    join_into(t_panel, t_parts)
    parent_keep(t_panel, trunk)

    # ===== ARTICULATED FRONT DOORS (Door_FL, Door_FR pivoted at A-pillar!) =====
    for side, sx in (("L", -0.94), ("R", 0.94)):
        door = bpy.data.objects.new(f"Door_F{side}", None)
        bpy.context.collection.objects.link(door)
        door.location = (sx, -0.52, 1.20)
        parent_keep(door, root)

        dp = add_box(f"DoorPanel_{side}", (sx, -0.02, 1.22), (0.12, 0.94, 0.68), m_body, bev=0.02)
        dparts = [
            add_box(f"DoorWin_{side}", (sx * 0.99, -0.02, 1.68), (0.06, 0.80, 0.52), m_glass, bev=0.01),
            add_box(f"DoorHandle_{side}", (sx * 1.08, 0.22, 1.26), (0.05, 0.18, 0.05), m_armor, bev=0.01),
            add_box(f"Mirror_{side}", (sx * 1.22, -0.36, 1.50), (0.14, 0.16, 0.22), m_armor, bev=0.02),
        ]
        join_into(dp, dparts)
        parent_keep(dp, door)

    # ===== 4 ARTICULATED OFF-ROAD WHEELS =====
    for wname, wloc in (
        ("Wheel_FL", (-1.06, -1.38, 0.49)),
        ("Wheel_FR", (1.06, -1.38, 0.49)),
        ("Wheel_RL", (-1.06, 1.38, 0.49)),
        ("Wheel_RR", (1.06, 1.38, 0.49)),
    ):
        w = build_wheel(wname, wloc, m_tire, m_rim, m_steel)
        parent_keep(w, root)

    # Export GLB
    bpy.ops.object.select_all(action="DESELECT")

    def sel(o):
        o.select_set(True)
        for c in o.children:
            sel(c)

    sel(root)
    primary = os.path.join(OUT_DIRS[0], "car_suv.glb")
    bpy.ops.export_scene.gltf(filepath=primary, export_format="GLB", use_selection=True, export_yup=True, export_apply=True)
    for d in OUT_DIRS[1:]:
        shutil.copy2(primary, os.path.join(d, "car_suv.glb"))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, "car_suv.blend"))
    print("EXPORTED car_suv.glb v2 with Trunk_Door, interior cargo bay, Door_FL/FR!")


if __name__ == "__main__":
    build_suv()
