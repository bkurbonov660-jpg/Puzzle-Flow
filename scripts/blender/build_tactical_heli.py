"""
HARD-SURFACE UH-60 Tactical Utility Helicopter (v2 — completely rebuilt with bmesh lofting).

Strictly matched to Reference Sheet 2:
  - NO bloated round sphere nose — angular, faceted, flat-chin UH-60 nose radome
  - Crisp angled 4-pane armored cockpit windshield with metal mullion frame pillars
  - Proper recessed side cockpit windows & sliding cargo doors with dual rectangular panes
  - Hard-surface bevels + flat normals so fuselage reads as riveted metal
  - Tapered octagonal tail boom, swept vertical tail fin, 4-blade tilted X-tail rotor
  - Twin roof turboshaft engine nacelles with intakes & dark exhaust shrouds
  - Chin FLIR turret, wire-strike cutters, roof beacon, landing skids

Exports:
  - public/models/helicopter.glb  (and assets/models/helicopter.glb)
  - assets/blend/helicopter.blend
Previews (3 angles):
  - assets/previews/helicopter_front.png
  - assets/previews/helicopter_side.png
  - assets/previews/helicopter_34.png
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


def pbr_mat(name, color, roughness=0.52, metallic=0.25, emission=None, emission_strength=0.0):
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


def add_box(name, loc, scl, mat, rot=(0, 0, 0), bev=0.015, segs=1, smooth=False):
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


def add_cyl(name, loc, r, depth, mat, verts=12, rot=(0, 0, 0), bev=0.0, smooth=False):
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


def build_lofted_airframe(name, mat):
    """
    Create a crisp, hard-surface angular UH-60 airframe lofted along Y (nose = -Y, tail = +Y).
    Each station: (y, half_w_low, half_w_mid, half_w_top, z_bot, z_low, z_mid, z_top)
    Produces an 8-point octagonal hard-surface cross section per station!
    """
    stations = [
        # y,     wLow, wMid, wTop, zBot, zLow, zMid, zTop
        (-3.25, 0.36, 0.48, 0.30, 0.90, 0.98, 1.24, 1.40),  # angular flat-front radome tip
        (-2.65, 0.72, 0.90, 0.68, 0.76, 0.94, 1.32, 1.54),  # nose radar hood
        (-2.05, 0.96, 1.08, 0.92, 0.68, 0.88, 1.44, 1.66),  # windshield lower sill (sharp break!)
        (-1.28, 1.06, 1.16, 0.98, 0.66, 0.88, 1.62, 2.30),  # cockpit upper header (sloped windshield!)
        (-0.55, 1.10, 1.20, 1.00, 0.66, 0.88, 1.66, 2.36),  # cockpit rear pillar
        (1.15,  1.10, 1.20, 1.00, 0.66, 0.88, 1.66, 2.36),  # main cabin rear
        (2.05,  0.86, 0.96, 0.78, 0.84, 1.06, 1.72, 2.26),  # rear cabin taper
        (2.95,  0.46, 0.56, 0.44, 1.36, 1.52, 1.88, 2.18),  # tail boom root transition
        (4.75,  0.30, 0.36, 0.28, 1.56, 1.70, 1.98, 2.22),  # tail boom mid
        (6.45,  0.22, 0.27, 0.20, 1.70, 1.82, 2.04, 2.24),  # tail boom end
    ]

    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()

    rings = []
    for y, wl, wm, wt, zb, zl, zm, zt in stations:
        pts = [
            Vector((-wl, y, zb)),
            Vector((wl, y, zb)),
            Vector((wm, y, zl)),
            Vector((wm, y, zm)),
            Vector((wt, y, zt)),
            Vector((-wt, y, zt)),
            Vector((-wm, y, zm)),
            Vector((-wm, y, zl)),
        ]
        rings.append([bm.verts.new(p) for p in pts])

    # Cap front nose & rear tail cleanly
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])

    # Bridge adjacent station rings
    n = 8
    for i in range(len(rings) - 1):
        r0 = rings[i]
        r1 = rings[i + 1]
        for j in range(n):
            k = (j + 1) % n
            bm.faces.new([r0[j], r0[k], r1[k], r1[j]])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    # Keep sharp hard-surface metal facets
    for p in obj.data.polygons:
        p.use_smooth = False
    obj.data.materials.append(mat)
    return obj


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


def build_helicopter():
    clear_scene()

    m_olive = pbr_mat("Heli_OliveDrab", (0.25, 0.28, 0.20), roughness=0.56, metallic=0.28)
    m_olive_dark = pbr_mat("Heli_OliveDark", (0.16, 0.18, 0.13), roughness=0.62, metallic=0.32)
    m_gunmetal = pbr_mat("Heli_Gunmetal", (0.14, 0.15, 0.16), roughness=0.38, metallic=0.78)
    m_glass = pbr_mat("Heli_Glass", (0.07, 0.14, 0.19), roughness=0.06, metallic=0.45)
    m_exhaust = pbr_mat("Heli_Exhaust", (0.08, 0.08, 0.07), roughness=0.44, metallic=0.86)
    m_blade = pbr_mat("Heli_Blade", (0.11, 0.12, 0.12), roughness=0.48, metallic=0.40)
    m_beacon = pbr_mat("Heli_Beacon", (0.95, 0.16, 0.08), roughness=0.14, emission=(1.0, 0.18, 0.08), emission_strength=4.5)

    root = bpy.data.objects.new("Heli_Root", None)
    bpy.context.collection.objects.link(root)

    # 1. Lofted Hard-Surface UH-60 Airframe
    hull = build_lofted_airframe("Heli_Fuselage", m_olive)
    parts = []

    # 2. Angled Armored Cockpit Windshield (large flush panes + crisp metal mullions!)
    # Windshield slope runs from (-2.05, Z=1.66) to (-1.28, Z=2.30) -> dy=0.77, dz=0.64 (~50 deg lean back!)
    w_rot = (math.radians(-50), 0, 0)
    # Recessed black frame backing behind glass
    parts.append(add_box("CockpitGlassBack", (0, -1.67, 1.97), (1.84, 0.08, 0.94), m_olive_dark, rot=w_rot, bev=0.01))
    # Two main front windshield panes
    for sx in (-0.45, 0.45):
        parts.append(add_box(f"Windshield_{sx}", (sx, -1.72, 2.00), (0.76, 0.05, 0.86), m_glass, rot=w_rot, bev=0.008))
    # Center & outer armored windshield frame pillars (mullions)
    parts.append(add_box("WS_CenterPillar", (0, -1.73, 2.01), (0.09, 0.08, 0.92), m_olive_dark, rot=w_rot, bev=0.01))
    for sx in (-0.90, 0.90):
        parts.append(add_box(f"WS_SidePillar_{sx}", (sx, -1.71, 1.99), (0.10, 0.08, 0.92), m_olive_dark, rot=w_rot, bev=0.01))
    # Eyebrow upper tint panes
    for sx in (-0.45, 0.45):
        parts.append(add_box(f"EyebrowGlass_{sx}", (sx, -1.16, 2.34), (0.70, 0.28, 0.05), m_glass, rot=(math.radians(-4), 0, 0), bev=0.005))

    # 3. Chin Nose Sensor Turret (FLIR ball + glass lens) & armored nose plates
    parts.append(add_box("NoseChinPlate", (0, -2.75, 0.80), (0.95, 0.65, 0.14), m_olive_dark, bev=0.02))
    parts.append(add_cyl("FLIR_Mount", (0, -2.98, 0.66), 0.15, 0.18, m_gunmetal, verts=12))
    parts.append(add_cyl("FLIR_Housing", (0, -3.02, 0.50), 0.21, 0.24, m_olive_dark, verts=12, rot=(math.radians(90), 0, 0), bev=0.03))
    parts.append(add_cyl("FLIR_Lens", (0, -3.15, 0.50), 0.12, 0.06, m_glass, verts=12, rot=(math.radians(90), 0, 0)))

    # Lower wire-strike cutter & pitot sensors
    parts.append(add_box("WireCutter_Top", (0, -1.38, 2.52), (0.05, 0.44, 0.34), m_gunmetal, rot=(math.radians(-30), 0, 0), bev=0.006))
    parts.append(add_box("WireCutter_Bot", (0, -2.35, 0.52), (0.05, 0.38, 0.28), m_gunmetal, rot=(math.radians(28), 0, 0), bev=0.006))

    # 4. Crisp Side Cockpit Windows & Sliding Cargo Doors (dual recessed panes each side!)
    for sx in (-1, 1):
        # Side cockpit triangular-feel armored window
        parts.append(add_box(f"CockpitSideFrame_{sx}", (sx * 1.15, -1.10, 1.72), (0.06, 0.88, 0.72), m_olive_dark, bev=0.01))
        parts.append(add_box(f"CockpitSideGlass_{sx}", (sx * 1.18, -1.10, 1.72), (0.04, 0.74, 0.58), m_glass, bev=0.006))
        # Crew front small door with tall window
        parts.append(add_box(f"CrewDoor_{sx}", (sx * 1.18, -0.42, 1.48), (0.06, 0.42, 1.18), m_olive_dark, bev=0.012))
        parts.append(add_box(f"CrewWin_{sx}", (sx * 1.21, -0.42, 1.72), (0.04, 0.28, 0.52), m_glass, bev=0.005))
        # Main sliding cargo door outline + dual rectangular panes
        parts.append(add_box(f"CargoDoorPanel_{sx}", (sx * 1.18, 0.46, 1.48), (0.06, 1.24, 1.16), m_olive_dark, bev=0.012))
        parts.append(add_box(f"CargoWin1_{sx}", (sx * 1.21, 0.16, 1.72), (0.04, 0.44, 0.56), m_glass, bev=0.006))
        parts.append(add_box(f"CargoWin2_{sx}", (sx * 1.21, 0.74, 1.72), (0.04, 0.44, 0.56), m_glass, bev=0.006))
        # Sliding door track rails (top & bottom)
        parts.append(add_box(f"DoorRailTop_{sx}", (sx * 1.20, 0.65, 2.09), (0.06, 1.85, 0.05), m_gunmetal, bev=0.006))
        parts.append(add_box(f"DoorRailBot_{sx}", (sx * 1.20, 0.65, 0.88), (0.06, 1.85, 0.05), m_gunmetal, bev=0.006))
        # Small upper side sensor fairing
        parts.append(add_box(f"SensorPod_{sx}", (sx * 1.26, -0.62, 2.24), (0.28, 0.62, 0.20), m_olive_dark, bev=0.02))

    # 5. Twin Turboshaft Engine Nacelles (angular UH-60 cowlings!)
    parts.append(add_box("UpperDeck", (0, 0.25, 2.50), (1.42, 2.65, 0.42), m_olive, bev=0.05))
    for sx in (-0.74, 0.74):
        parts.append(add_box(f"EngineCowling_{sx}", (sx, 0.22, 2.58), (0.64, 2.25, 0.56), m_olive, bev=0.08, segs=1))
        parts.append(add_cyl(f"EngineIntake_{sx}", (sx, -0.92, 2.58), 0.24, 0.16, m_exhaust, verts=12, rot=(math.radians(90), 0, 0)))
        parts.append(add_cyl(f"EngineExhaust_{sx}", (sx * 1.18, 1.38, 2.60), 0.24, 0.54, m_exhaust, verts=12, rot=(math.radians(82), 0, math.radians(-20 if sx > 0 else 20))))

    # Roof anti-collision beacon & antennas
    parts.append(add_cyl("BeaconBase", (0, 1.48, 2.78), 0.09, 0.14, m_gunmetal, verts=8))
    parts.append(add_cyl("RoofBeacon", (0, 1.48, 2.90), 0.075, 0.12, m_beacon, verts=10))
    parts.append(add_box("TailAntenna", (0, 3.85, 2.34), (0.04, 0.22, 0.26), m_gunmetal, rot=(math.radians(-22), 0, 0)))

    # 6. Swept Vertical Tail Fin, Horizontal Stabilizer & Guard Skid
    parts.append(add_box("TailFin", (0, 6.72, 3.16), (0.24, 1.24, 2.24), m_olive, rot=(math.radians(-28), 0, 0), bev=0.03))
    parts.append(add_box("TailFinTop", (0, 7.22, 4.18), (0.28, 0.58, 0.20), m_olive_dark, rot=(math.radians(-28), 0, 0), bev=0.02))
    parts.append(add_box("HorizStab", (0, 6.08, 2.08), (3.18, 0.68, 0.11), m_olive, bev=0.02))
    parts.append(add_box("TailSkid", (0, 6.32, 1.48), (0.08, 0.66, 0.42), m_gunmetal, rot=(math.radians(24), 0, 0), bev=0.015))

    # 7. Heavy Landing Skids resting cleanly at Z = 0
    for sx in (-1.32, 1.32):
        parts.append(add_cyl(f"SkidTube_{sx}", (sx, -0.25, 0.085), 0.082, 4.70, m_gunmetal, verts=10, rot=(math.radians(90), 0, 0)))
        parts.append(add_cyl(f"SkidTip_{sx}", (sx, -2.72, 0.23), 0.080, 0.66, m_gunmetal, verts=10, rot=(math.radians(52), 0, 0)))
        parts.append(add_cyl(f"StrutF_{sx}", (sx * 0.80, -1.30, 0.48), 0.058, 0.92, m_gunmetal, verts=8, rot=(0, math.radians(-28 if sx > 0 else 28), 0)))
        parts.append(add_cyl(f"StrutR_{sx}", (sx * 0.80, 0.78, 0.48), 0.058, 0.92, m_gunmetal, verts=8, rot=(0, math.radians(-28 if sx > 0 else 28), 0)))
        parts.append(add_box(f"StepBar_{sx}", (sx * 0.96, 0.25, 0.62), (0.18, 1.75, 0.045), m_olive_dark, bev=0.008))

    join_into(hull, parts)
    parent_keep(hull, root)

    # ===== MAIN ROTOR (separate group pivoted at mast center for spin) =====
    main_rotor = bpy.data.objects.new("MainRotor", None)
    bpy.context.collection.objects.link(main_rotor)
    main_rotor.location = (0, 0.02, 3.22)
    parent_keep(main_rotor, root)

    hub = add_cyl("RotorHub", (0, 0.02, 3.24), 0.34, 0.20, m_gunmetal, verts=12, bev=0.025)
    mr_parts = [
        add_cyl("RotorMast", (0, 0.02, 2.94), 0.14, 0.56, m_gunmetal, verts=10),
        add_cyl("RotorCap", (0, 0.02, 3.38), 0.20, 0.12, m_olive_dark, verts=10, bev=0.02),
    ]
    for i in range(4):
        ang = i * (math.pi / 2.0) + math.radians(45)
        bx = math.cos(ang) * 2.85
        by = 0.02 + math.sin(ang) * 2.85
        mr_parts.append(add_box(f"BladeGrip_{i}", (math.cos(ang) * 0.48, 0.02 + math.sin(ang) * 0.48, 3.24), (0.58, 0.22, 0.11), m_gunmetal, rot=(0, 0, ang), bev=0.012))
        mr_parts.append(add_box(f"MainBlade_{i}", (bx, by, 3.26), (4.85, 0.34, 0.05), m_blade, rot=(0, 0, ang), bev=0.01))
    join_into(hub, mr_parts)
    parent_keep(hub, main_rotor)

    # ===== TAIL ROTOR (4-blade tactical X-rotor) =====
    tail_rotor = bpy.data.objects.new("TailRotor", None)
    bpy.context.collection.objects.link(tail_rotor)
    tail_rotor.location = (0.32, 7.22, 3.92)
    parent_keep(tail_rotor, root)

    thub = add_cyl("TailRotorHub", (0.32, 7.22, 3.92), 0.15, 0.18, m_gunmetal, verts=10, rot=(0, math.radians(90), 0))
    tr_parts = []
    for i in range(4):
        ang = i * (math.pi / 2.0) + math.radians(32)
        dy = math.cos(ang) * 0.62
        dz = math.sin(ang) * 0.62
        tr_parts.append(add_box(f"TailBlade_{i}", (0.36, 7.22 + dy, 3.92 + dz), (0.04, 1.12, 0.14), m_blade, rot=(ang, 0, 0), bev=0.008))
    join_into(thub, tr_parts)
    parent_keep(thub, tail_rotor)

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
    out = os.path.join(PUBLIC_MODELS, "helicopter.glb")
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True, export_apply=True)
    shutil.copy2(out, os.path.join(ASSET_MODELS, "helicopter.glb"))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, "helicopter.blend"))
    return out


def render_previews():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 640
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("Studio")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.78, 0.80, 0.82, 1.0)
        bg.inputs["Strength"].default_value = 0.88

    bpy.ops.mesh.primitive_plane_add(size=45, location=(0, 0, 0))
    floor = bpy.context.active_object
    floor.data.materials.append(pbr_mat("Floor", (0.68, 0.70, 0.72), roughness=0.78, metallic=0.0))

    def area(name, loc, energy, size, color):
        ld = bpy.data.lights.new(name, "AREA")
        ld.energy = energy
        ld.size = size
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = Vector(loc)
        lo.rotation_euler = (Vector((0, 1.0, 2.0)) - lo.location).to_track_quat("-Z", "Y").to_euler()

    area("Key", (8.5, -8.5, 7.2), 660, 4.5, (1.0, 0.96, 0.90))
    area("Fill", (-8.0, -4.0, 4.8), 340, 5.0, (0.80, 0.89, 1.0))
    area("Rim", (-4.0, 10.5, 6.0), 420, 4.0, (1.0, 1.0, 1.0))

    cd = bpy.data.cameras.new("Cam")
    cd.lens = 40
    cam = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    for fname, loc, tgt in (
        ("helicopter_front.png", (0.0, -10.8, 2.4), (0, 0.0, 1.9)),
        ("helicopter_side.png", (14.2, 1.8, 2.4), (0, 1.8, 1.9)),
        ("helicopter_34.png", (7.6, -8.2, 4.1), (0, 1.0, 1.95)),
    ):
        cam.location = Vector(loc)
        cam.rotation_euler = (Vector(tgt) - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(PREVIEWS_DIR, fname)
        bpy.ops.render.render(write_still=True)


def main():
    root = build_helicopter()
    verts, tris, dims, mats = collect_stats(root)
    out = export_model(root)
    render_previews()
    print(f"HELI_V2_STATS: verts={verts} tris={tris} dims=({dims.x:.2f}x{dims.y:.2f}x{dims.z:.2f}m)")
    print(f"MATERIALS: {', '.join(mats)}")
    print(f"GLB: {out}")


if __name__ == "__main__":
    main()
