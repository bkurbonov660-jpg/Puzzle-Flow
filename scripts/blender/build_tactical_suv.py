"""
BRAND-NEW Pro-Grade Tactical Expedition 4x4 SUV (v3) — built 100% from scratch in Blender 4.x (bpy).

Inspired by armored Defender / Land Cruiser / Wrangler expedition rigs:
  - Sloped muscular hood with power vents & rubber hood latches
  - Recessed 7-slot radiator grille, halo round headlights, bumper fogs, turn signals
  - Heavy steel winch bumper with bull bar, twin rally lights, winch drum & red shackles
  - Angled windshield (-18 deg) with twin wipers, A-pillar grab bars, safari snorkel
  - Armored bolted fender flares, rock sliders, hinged Door_FL / Door_FR with handles & mirrors
  - Bright interior cargo bay (weapon rack + mounted rifle, ammo crate, red-cross medkit, recovery board)
  - Hinged rear Trunk_Door (swings up 84 deg!) with spare wheel carrier, rear wiper & access ladder
  - Full roof rack: LED light bar, 2 jerry cans, cargo case, rolled awning, CB whip antenna
  - 4 articulated mud-terrain wheels (14 lugs, beadlock ring, 6-spoke gunmetal rims, brake disc)

Exports:
  - godot/models/car_suv.glb, public/models/car_suv.glb, assets/models/car_suv.glb
  - assets/blend/car_suv.blend
Previews (3 Cycles renders):
  - assets/previews/car_suv_v3_front34.png
  - assets/previews/car_suv_v3_rear34.png
  - assets/previews/car_suv_v3_trunk_open.png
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


def pbr_mat(name, color, roughness=0.45, metallic=0.15, emission=None, emission_strength=0.0):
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


def box(name, loc, scl, mat, rot=(0, 0, 0), bev=0.018, segs=1, smooth=False):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = scl
    finalize(o)
    if bev > 0:
        mod = o.modifiers.new("Bevel", "BEVEL")
        mod.width = bev
        mod.segments = segs
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(30)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    finalize(o, smooth=smooth)
    o.data.materials.append(mat)
    return o


def cyl(name, loc, r, depth, mat, verts=16, rot=(0, 0, 0), bev=0.0, smooth=True):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    finalize(o)
    if bev > 0:
        mod = o.modifiers.new("Bevel", "BEVEL")
        mod.width = bev
        mod.segments = 1
        bpy.ops.object.modifier_apply(modifier=mod.name)
    finalize(o, smooth=smooth)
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


def build_mud_wheel(name, loc, m_tire, m_rim, m_bronze, m_steel, m_caliper):
    w_root = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(w_root)
    w_root.location = loc

    sign = -1 if loc[0] < 0 else 1
    tire = cyl(f"{name}_Tire", loc, 0.51, 0.39, m_tire, verts=24, rot=(0, math.radians(90), 0), bev=0.05)
    parts = []
    # 14 aggressive mud-terrain tread lugs
    for i in range(14):
        ang = i * (math.pi * 2.0 / 14.0)
        ly = loc[1] + math.cos(ang) * 0.495
        lz = loc[2] + math.sin(ang) * 0.495
        parts.append(box(f"{name}_Lug_{i}", (loc[0], ly, lz), (0.40, 0.085, 0.055), m_tire, rot=(-ang, 0, 0), bev=0.008))

    # Deep-dish beadlock ring + 6-spoke gunmetal/bronze rim
    parts.append(cyl(f"{name}_Rim", (loc[0] - sign * 0.01, loc[1], loc[2]), 0.31, 0.30, m_rim, verts=18, rot=(0, math.radians(90), 0), bev=0.02))
    parts.append(cyl(f"{name}_Beadlock", (loc[0] + sign * 0.19, loc[1], loc[2]), 0.32, 0.045, m_bronze, verts=18, rot=(0, math.radians(90), 0), bev=0.008))
    parts.append(cyl(f"{name}_Hub", (loc[0] + sign * 0.205, loc[1], loc[2]), 0.095, 0.09, m_bronze, verts=12, rot=(0, math.radians(90), 0), bev=0.01))
    for i in range(6):
        ang = i * (math.pi * 2.0 / 6.0)
        sy = loc[1] + math.cos(ang) * 0.18
        sz = loc[2] + math.sin(ang) * 0.18
        parts.append(box(f"{name}_Spoke_{i}", (loc[0] + sign * 0.175, sy, sz), (0.06, 0.21, 0.06), m_steel, rot=(-ang, 0, 0), bev=0.006))
    # Visible brake rotor & red caliper behind spokes
    parts.append(cyl(f"{name}_Rotor", (loc[0] + sign * 0.08, loc[1], loc[2]), 0.22, 0.05, m_steel, verts=16, rot=(0, math.radians(90), 0)))
    parts.append(box(f"{name}_Caliper", (loc[0] + sign * 0.10, loc[1] - 0.14, loc[2] + 0.08), (0.09, 0.10, 0.14), m_caliper, bev=0.01))

    join_into(tire, parts)
    parent_keep(tire, w_root)
    return w_root


def build_suv():
    clear_scene()

    # Palette: rich expedition burnt-orange + matte armor gunmetal + warm bronze beadlocks
    m_body = pbr_mat("SUV_BurntOrange", (0.88, 0.30, 0.05), roughness=0.34, metallic=0.30)
    m_armor = pbr_mat("SUV_ArmorBlack", (0.10, 0.11, 0.12), roughness=0.68, metallic=0.28)
    m_interior = pbr_mat("SUV_InteriorLight", (0.28, 0.29, 0.30), roughness=0.84)
    m_steel = pbr_mat("SUV_Steel", (0.34, 0.36, 0.38), roughness=0.30, metallic=0.86)
    m_rim = pbr_mat("SUV_RimGunmetal", (0.19, 0.20, 0.22), roughness=0.28, metallic=0.88)
    m_bronze = pbr_mat("SUV_Bronze", (0.64, 0.46, 0.20), roughness=0.30, metallic=0.85)
    m_tire = pbr_mat("SUV_TireRubber", (0.06, 0.06, 0.07), roughness=0.92)
    m_glass = pbr_mat("SUV_Glass", (0.08, 0.16, 0.24), roughness=0.06, metallic=0.42)
    m_headlight = pbr_mat("SUV_Headlight", (1.0, 0.96, 0.85), roughness=0.06, emission=(1.0, 0.94, 0.78), emission_strength=4.5)
    m_amber = pbr_mat("SUV_Amber", (1.0, 0.48, 0.05), roughness=0.14, emission=(1.0, 0.45, 0.05), emission_strength=3.0)
    m_lightbar = pbr_mat("SUV_Lightbar", (0.95, 0.98, 1.0), roughness=0.06, emission=(0.95, 0.98, 1.0), emission_strength=4.8)
    m_taillight = pbr_mat("SUV_Taillight", (0.94, 0.10, 0.06), roughness=0.12, emission=(1.0, 0.12, 0.06), emission_strength=3.4)
    m_fuel = pbr_mat("SUV_FuelRed", (0.78, 0.14, 0.09), roughness=0.44, metallic=0.22)
    m_ammo = pbr_mat("SUV_AmmoOlive", (0.28, 0.44, 0.20), roughness=0.58, metallic=0.22)
    m_med = pbr_mat("SUV_MedWhite", (0.92, 0.94, 0.96), roughness=0.38)
    m_awning = pbr_mat("SUV_AwningTan", (0.64, 0.56, 0.42), roughness=0.86)
    m_shackle = pbr_mat("SUV_ShackleRed", (0.86, 0.10, 0.07), roughness=0.32, metallic=0.72)

    root = bpy.data.objects.new("SUV_Root", None)
    bpy.context.collection.objects.link(root)

    # ===== 1. MAIN CHASSIS & HOLLOW CARGO BAY =====
    chassis = box("SUV_Body", (0, -0.22, 0.88), (1.94, 3.82, 0.68), m_body, bev=0.06, segs=2)
    parts = [
        # Heavy lower frame rails & aluminum skid plate
        box("FrameUnder", (0, 0.0, 0.48), (1.46, 3.92, 0.22), m_armor, bev=0.03),
        box("SkidPlate", (0, -2.08, 0.42), (1.16, 0.62, 0.09), m_steel, rot=(math.radians(30), 0, 0), bev=0.015),
        # Lower front/rear axle tubes for realistic ground silhouette
        cyl("AxleFront", (0, -1.42, 0.50), 0.075, 1.98, m_armor, verts=10, rot=(0, math.radians(90), 0)),
        cyl("AxleRear", (0, 1.42, 0.50), 0.075, 1.98, m_armor, verts=10, rot=(0, math.radians(90), 0)),
        # Bright readable hollow rear cargo bay!
        box("CargoFloor", (0, 1.72, 0.66), (1.82, 1.24, 0.22), m_interior, bev=0.02),
        box("CargoSide_L", (-0.86, 1.72, 1.18), (0.18, 1.24, 0.86), m_body, bev=0.025),
        box("CargoSide_R", (0.86, 1.72, 1.18), (0.18, 1.24, 0.86), m_body, bev=0.025),
        box("CargoInner_L", (-0.75, 1.72, 1.22), (0.04, 1.12, 0.78), m_interior),
        box("CargoInner_R", (0.75, 1.72, 1.22), (0.04, 1.12, 0.78), m_interior),
        # Interior Cargo Props (crystal clear when Trunk_Door opens!)
        box("WeaponRack", (0.0, 1.26, 1.16), (1.38, 0.16, 0.62), m_steel, bev=0.015),
        box("RackRifle", (0.0, 1.36, 1.22), (0.96, 0.07, 0.10), m_armor, bev=0.01),
        box("AmmoCrate", (-0.42, 1.66, 0.96), (0.52, 0.40, 0.36), m_ammo, bev=0.02),
        box("AmmoLatch", (-0.42, 1.87, 1.02), (0.14, 0.04, 0.08), m_bronze),
        box("Medkit", (0.42, 1.68, 0.92), (0.44, 0.34, 0.26), m_med, bev=0.02),
        box("MedCrossH", (0.42, 1.68, 1.06), (0.18, 0.06, 0.02), m_shackle, bev=0.0),
        box("MedCrossV", (0.42, 1.68, 1.06), (0.06, 0.18, 0.02), m_shackle, bev=0.0),
        box("RecoveryBoard", (0.0, 1.92, 0.80), (0.92, 0.24, 0.05), m_body, bev=0.01),

        # ===== 2. SCULPTED HOOD & FRONT FASCIA =====
        box("Hood", (0, -1.28, 1.30), (1.84, 1.72, 0.16), m_body, bev=0.05, segs=2),
        box("HoodBulge", (0, -1.24, 1.40), (1.08, 1.34, 0.09), m_body, bev=0.03),
        box("HoodVentL", (-0.34, -1.48, 1.44), (0.28, 0.36, 0.035), m_armor, bev=0.008),
        box("HoodVentR", (0.34, -1.48, 1.44), (0.28, 0.36, 0.035), m_armor, bev=0.008),
        # Recessed 7-slot grille
        box("GrilleBack", (0, -2.18, 0.98), (1.80, 0.10, 0.50), m_armor, bev=0.02),
        # Heavy steel winch bumper + bull bar hoop + rally lights + red shackles
        box("FrontBumper", (0, -2.30, 0.58), (2.18, 0.36, 0.28), m_armor, bev=0.03),
        cyl("WinchDrum", (0, -2.34, 0.78), 0.11, 0.46, m_steel, verts=12, rot=(0, math.radians(90), 0)),
        box("Fairlead", (0, -2.49, 0.74), (0.32, 0.05, 0.10), m_bronze, bev=0.008),
        box("Bull_L", (-0.50, -2.46, 0.98), (0.08, 0.09, 0.62), m_armor, bev=0.012),
        box("Bull_R", (0.50, -2.46, 0.98), (0.08, 0.09, 0.62), m_armor, bev=0.012),
        box("Bull_Top", (0, -2.46, 1.26), (1.10, 0.09, 0.085), m_armor, bev=0.012),

        # ===== 3. CABIN, SLOPED WINDSHIELD, WIPERS & SNORKEL =====
        box("CabinRoof", (0, 0.68, 2.08), (1.78, 2.58, 0.16), m_body, bev=0.05, segs=2),
        box("CabinMid", (0, 1.06, 1.58), (1.80, 1.24, 0.78), m_body, bev=0.04),
        box("PillarBL", (-0.82, 1.90, 1.64), (0.18, 0.22, 0.86), m_body, bev=0.02),
        box("PillarBR", (0.82, 1.90, 1.64), (0.18, 0.22, 0.86), m_body, bev=0.02),
        box("WindshieldFrame", (0, -0.58, 1.68), (1.76, 0.12, 0.80), m_body, rot=(math.radians(-18), 0, 0), bev=0.03),
        box("Windshield", (0, -0.66, 1.68), (1.60, 0.08, 0.68), m_glass, rot=(math.radians(-18), 0, 0), bev=0.01),
        # Twin windshield wipers
        box("WiperL", (-0.36, -0.78, 1.44), (0.56, 0.04, 0.04), m_armor, rot=(0, math.radians(-14), 0)),
        box("WiperR", (0.34, -0.78, 1.44), (0.56, 0.04, 0.04), m_armor, rot=(0, math.radians(-14), 0)),
        # Safari Snorkel
        cyl("SnorkelPipe", (1.00, -0.76, 1.76), 0.058, 0.96, m_armor, verts=10),
        box("SnorkelBase", (0.96, -1.04, 1.28), (0.11, 0.52, 0.11), m_armor, bev=0.02),
        box("SnorkelHead", (1.00, -0.80, 2.26), (0.13, 0.18, 0.13), m_armor, bev=0.02),

        # ===== 4. EXPEDITION ROOF RACK, LED BAR, AWNING & GEAR =====
        box("LightbarHousing", (0, -0.48, 2.28), (1.46, 0.12, 0.11), m_armor, bev=0.02),
        box("LightbarLED", (0, -0.54, 2.28), (1.36, 0.04, 0.07), m_lightbar, bev=0.0),
        box("JerryCan1", (-0.54, 1.18, 2.38), (0.34, 0.44, 0.22), m_fuel, bev=0.03),
        box("JerryCan2", (-0.14, 1.18, 2.38), (0.34, 0.44, 0.22), m_fuel, bev=0.03),
        box("RoofCase", (0.42, 0.92, 2.38), (0.58, 0.98, 0.22), m_armor, bev=0.03),
        cyl("SideAwning", (-0.98, 0.72, 2.18), 0.09, 2.20, m_awning, verts=10, rot=(math.radians(90), 0, 0)),
        cyl("CB_Antenna", (-0.82, -2.10, 1.88), 0.012, 1.48, m_steel, verts=6),

        # ===== 5. REAR BUMPER, HITCH, EXHAUST =====
        box("RearBumper", (0, 2.30, 0.56), (2.14, 0.30, 0.26), m_armor, bev=0.03),
        box("TowHitch", (0, 2.48, 0.46), (0.18, 0.18, 0.12), m_steel, bev=0.015),
        cyl("Exhaust", (0.76, 2.40, 0.44), 0.068, 0.32, m_steel, verts=12, rot=(math.radians(90), 0, 0)),
        box("HighBrakeLight", (0, 2.00, 2.12), (0.46, 0.08, 0.08), m_taillight, bev=0.01),
    ]

    for i in range(7):
        parts.append(box(f"GrilleSlat_{i}", (-0.45 + i * 0.15, -2.22, 0.98), (0.075, 0.08, 0.40), m_body, bev=0.01))
    for sx in (-0.86, 0.86):
        parts.append(box(f"HoodLatch_{sx}", (sx, -1.96, 1.24), (0.06, 0.09, 0.15), m_armor, bev=0.01))
        parts.append(box(f"TurnSig_{sx}", (sx * 0.96, -2.22, 0.78), (0.14, 0.06, 0.09), m_amber, bev=0.01))
        parts.append(box(f"RockSlider_{sx * 1.18}", (sx * 1.18, 0.0, 0.46), (0.18, 2.08, 0.10), m_armor, bev=0.02))
        parts.append(box(f"RackRail_{sx * 0.96}", (sx * 0.96, 0.68, 2.26), (0.07, 2.34, 0.08), m_armor, bev=0.01))
        parts.append(box(f"WinMid_{sx}", (sx * 1.04, 0.88, 1.70), (0.06, 0.74, 0.56), m_glass, bev=0.01))
        parts.append(box(f"WinRear_{sx}", (sx * 1.04, 1.60, 1.70), (0.06, 0.48, 0.56), m_glass, bev=0.01))
        parts.append(box(f"Taillight_{sx}", (sx * 0.96, 2.24, 0.98), (0.20, 0.08, 0.34), m_taillight, bev=0.02))
    for ry in (-0.36, 0.22, 0.80, 1.38, 1.82):
        parts.append(box(f"RackCross_{ry}", (0, ry, 2.26), (1.72, 0.07, 0.05), m_armor, bev=0.01))
    for sx in (-0.64, 0.64):
        parts.append(box(f"Shackle_{sx}", (sx, -2.49, 0.56), (0.08, 0.10, 0.14), m_shackle, bev=0.02))
    for sx in (-0.70, 0.70):
        parts.append(cyl(f"HeadlightRing_{sx}", (sx, -2.22, 0.98), 0.165, 0.08, m_steel, verts=16, rot=(math.radians(90), 0, 0)))
        parts.append(cyl(f"HeadlightLens_{sx}", (sx, -2.25, 0.98), 0.130, 0.06, m_headlight, verts=16, rot=(math.radians(90), 0, 0)))
        parts.append(cyl(f"RallyLight_{sx * 0.36}", (sx * 0.36, -2.46, 1.36), 0.095, 0.08, m_headlight, verts=14, rot=(math.radians(90), 0, 0)))
        parts.append(cyl(f"Fog_{sx * 1.18}", (sx * 1.18, -2.48, 0.58), 0.075, 0.06, m_headlight, verts=12, rot=(math.radians(90), 0, 0)))
    # Bolted armored fender flares
    for sx in (-1.05, 1.05):
        for sy in (-1.42, 1.42):
            parts.append(box(f"FlareTop_{sx}_{sy}", (sx, sy, 1.08), (0.24, 1.18, 0.12), m_armor, bev=0.02))
            parts.append(box(f"FlareF_{sx}_{sy}", (sx, sy - 0.58, 0.80), (0.22, 0.12, 0.48), m_armor, rot=(math.radians(16), 0, 0), bev=0.02))
            parts.append(box(f"FlareR_{sx}_{sy}", (sx, sy + 0.58, 0.80), (0.22, 0.12, 0.48), m_armor, rot=(math.radians(-16), 0, 0), bev=0.02))

    join_into(chassis, parts)
    parent_keep(chassis, root)

    # ===== 6. ARTICULATED TRUNK_DOOR (pivoted at rear roof hinge) =====
    trunk = bpy.data.objects.new("Trunk_Door", None)
    bpy.context.collection.objects.link(trunk)
    trunk.location = (0.0, 1.98, 2.02)
    parent_keep(trunk, root)

    t_panel = box("TrunkPanel", (0.0, 2.12, 1.38), (1.58, 0.14, 1.24), m_body, bev=0.03)
    t_parts = [
        box("TrunkGlass", (0.0, 2.19, 1.68), (1.38, 0.06, 0.50), m_glass, bev=0.01),
        box("RearWiper", (-0.22, 2.23, 1.56), (0.42, 0.03, 0.035), m_armor, rot=(0, math.radians(18), 0)),
        cyl("SpareTire", (0.20, 2.40, 1.22), 0.47, 0.32, m_tire, verts=20, rot=(math.radians(90), 0, 0), bev=0.03),
        cyl("SpareRim", (0.20, 2.50, 1.22), 0.27, 0.16, m_rim, verts=14, rot=(math.radians(90), 0, 0), bev=0.02),
        cyl("SpareHub", (0.20, 2.58, 1.22), 0.10, 0.06, m_bronze, verts=10, rot=(math.radians(90), 0, 0)),
        box("TrunkHandle", (-0.54, 2.22, 1.04), (0.22, 0.06, 0.07), m_armor, bev=0.01),
        box("LadderRailL", (-0.68, 2.26, 1.52), (0.04, 0.05, 1.06), m_armor),
        box("LadderRailR", (-0.42, 2.26, 1.52), (0.04, 0.05, 1.06), m_armor),
        box("LadderR1", (-0.55, 2.28, 1.18), (0.28, 0.04, 0.04), m_armor),
        box("LadderR2", (-0.55, 2.28, 1.48), (0.28, 0.04, 0.04), m_armor),
        box("LadderR3", (-0.55, 2.28, 1.78), (0.28, 0.04, 0.04), m_armor),
    ]
    join_into(t_panel, t_parts)
    parent_keep(t_panel, trunk)

    # ===== 7. ARTICULATED FRONT DOORS (Door_FL, Door_FR) =====
    for side, sx in (("L", -0.95), ("R", 0.95)):
        door = bpy.data.objects.new(f"Door_F{side}", None)
        bpy.context.collection.objects.link(door)
        door.location = (sx, -0.52, 1.22)
        parent_keep(door, root)
        dp = box(f"DoorPanel_{side}", (sx, -0.02, 1.22), (0.12, 0.96, 0.68), m_body, bev=0.02)
        dparts = [
            box(f"DoorWin_{side}", (sx * 0.99, -0.02, 1.70), (0.06, 0.80, 0.52), m_glass, bev=0.01),
            box(f"DoorHandle_{side}", (sx * 1.08, 0.24, 1.28), (0.05, 0.18, 0.05), m_armor, bev=0.01),
            box(f"Mirror_{side}", (sx * 1.24, -0.36, 1.52), (0.14, 0.18, 0.24), m_armor, bev=0.02),
        ]
        join_into(dp, dparts)
        parent_keep(dp, door)

    # ===== 8. 4 ARTICULATED MUD-TERRAIN WHEELS =====
    for wname, wloc in (
        ("Wheel_FL", (-1.08, -1.42, 0.51)),
        ("Wheel_FR", (1.08, -1.42, 0.51)),
        ("Wheel_RL", (-1.08, 1.42, 0.51)),
        ("Wheel_RR", (1.08, 1.42, 0.51)),
    ):
        w = build_mud_wheel(wname, wloc, m_tire, m_rim, m_bronze, m_steel, m_shackle)
        parent_keep(w, root)

    return root, trunk


def export_model(root):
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


def render_previews(trunk):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 40
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 660
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("Studio")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.76, 0.78, 0.82, 1.0)
        bg.inputs["Strength"].default_value = 0.88

    bpy.ops.mesh.primitive_plane_add(size=35, location=(0, 0, 0))
    floor = bpy.context.active_object
    floor.data.materials.append(pbr_mat("Floor", (0.68, 0.70, 0.72), roughness=0.78, metallic=0.0))

    for name, loc, e, col in (
        ("Key", (6.0, -6.5, 5.5), 460, (1.0, 0.96, 0.90)),
        ("Fill", (-6.2, -3.0, 3.6), 240, (0.80, 0.89, 1.0)),
        ("Rim", (-3.5, 7.8, 4.4), 320, (1.0, 1.0, 1.0)),
    ):
        ld = bpy.data.lights.new(name, "AREA")
        ld.energy = e
        ld.size = 3.6
        ld.color = col
        lo = bpy.data.objects.new(name, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = Vector(loc)
        lo.rotation_euler = (Vector((0, 0.2, 1.15)) - lo.location).to_track_quat("-Z", "Y").to_euler()

    cd = bpy.data.cameras.new("Cam")
    cd.lens = 42
    cam = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    for fname, loc, tgt, open_trunk in (
        ("car_suv_v3_front34.png", (4.7, -5.8, 2.35), (0, -0.1, 1.10), False),
        ("car_suv_v3_rear34.png", (-4.8, 6.0, 2.40), (0, 0.3, 1.15), False),
        ("car_suv_v3_trunk_open.png", (2.4, 5.6, 1.75), (0, 1.5, 1.18), True),
    ):
        trunk.rotation_euler.x = math.radians(84) if open_trunk else 0.0
        cam.location = Vector(loc)
        cam.rotation_euler = (Vector(tgt) - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(PREVIEWS_DIR, fname)
        bpy.ops.render.render(write_still=True)


def main():
    root, trunk = build_suv()
    export_model(root)
    render_previews(trunk)
    print("DONE: car_suv.glb v3 rebuilt from scratch + 3 Cycles previews rendered!")


if __name__ == "__main__":
    main()
