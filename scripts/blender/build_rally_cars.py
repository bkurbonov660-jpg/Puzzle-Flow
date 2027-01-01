"""
Apex Rally GP v3 — Sculpted WRC Widebody Rally Coupe with HOLLOW Cabin & Full Cockpit Interior
Built 100% from scratch in headless Blender 4.x (bpy). ZERO downloaded car models.

Coordinate convention (Blender -> glTF Y-up -> Godot):
  Blender (x, y, z) -> Godot (x, z, -y)
  Front of car:  Blender -Y  ->  Godot +Z
  Rear of car:   Blender +Y  ->  Godot -Z
  Up:            Blender +Z  ->  Godot +Y
  Driver (LHD):  Blender +X (0.36) -> Godot +X (0.36)

Separate animated / gameplay child nodes under RallyCar_Root:
  - Wheel_FL, Wheel_FR, Wheel_RL, Wheel_RR  (origin at wheel center)
  - SteeringWheel                           (origin at hub center, local Y points toward dash/front)
  - BrakeLights                             (separate emissive mesh toggled on braking)

Exports:
  - godot/models/rally_car.glb        (Player crimson red)
  - godot/models/rally_car_blue.glb   (AI WRC blue)
  - godot/models/rally_car_yellow.glb (AI amber yellow)
  - godot/models/rally_car_white.glb  (AI motorsport white)
Previews (Cycles CPU, no OIDN):
  - assets/previews/rally_v2_front34.png
  - assets/previews/rally_v2_rear34.png
  - assets/previews/rally_v2_cockpit.png
"""

import math
import os
import bmesh
import bpy
from mathutils import Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
GODOT_MODELS = os.path.join(REPO_ROOT, "godot", "models")
PREVIEWS_DIR = os.path.join(REPO_ROOT, "assets", "previews")
for d in (GODOT_MODELS, PREVIEWS_DIR):
    os.makedirs(d, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def pbr_mat(name, color, roughness=0.4, metallic=0.0, coat=0.0,
            emission=None, em_str=0.0, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat
        if "Coat Roughness" in bsdf.inputs:
            bsdf.inputs["Coat Roughness"].default_value = 0.08
        if emission is not None and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = em_str
        if alpha < 1.0 and "Alpha" in bsdf.inputs:
            bsdf.inputs["Alpha"].default_value = alpha
            m.blend_method = "BLEND"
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


def set_origin(obj, loc):
    bpy.context.scene.cursor.location = loc
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")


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


def box(name, loc, scl, mat, rot=(0, 0, 0), bev=0.02, segs=2, smooth=True):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = scl
    finalize(o, False)
    if bev > 0:
        mod = o.modifiers.new("B", "BEVEL")
        mod.width = bev
        mod.segments = segs
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(26)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    finalize(o, smooth)
    o.data.materials.append(mat)
    return o


def cyl(name, loc, r, depth, mat, verts=16, rot=(0, 0, 0), bev=0.0, smooth=True):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    finalize(o, False)
    if bev > 0:
        mod = o.modifiers.new("B", "BEVEL")
        mod.width = bev
        mod.segments = 1
        bpy.ops.object.modifier_apply(modifier=mod.name)
    finalize(o, smooth)
    o.data.materials.append(mat)
    return o


def tube(name, p0, p1, r, mat, verts=10):
    """Creates a smooth cylinder tube directly connecting 3D points p0 and p1."""
    v0, v1 = Vector(p0), Vector(p1)
    diff = v1 - v0
    length = diff.length
    if length < 1e-4:
        return None
    mid = (v0 + v1) * 0.5
    rot = diff.normalized().to_track_quat("Z", "Y").to_euler()
    return cyl(name, mid, r, length, mat, verts=verts, rot=rot, smooth=True)


def loft_mesh(name, rings_pts, mat, cap_start=True, cap_end=True, bevel_w=0.025, subsurf=0):
    """Lofts a list of equal-length 3D vertex rings into a clean beveled mesh."""
    bm = bmesh.new()
    rings = [[bm.verts.new(p) for p in r] for r in rings_pts]
    n = len(rings[0])
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(n):
            nj = (j + 1) % n
            bm.faces.new((r0[j], r0[nj], r1[nj], r1[j]))
    if cap_start:
        bm.faces.new(rings[0][::-1])
    if cap_end:
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    if bevel_w > 0:
        mod = o.modifiers.new("B", "BEVEL")
        mod.width = bevel_w
        mod.segments = 2
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(30)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    if subsurf > 0:
        sm = o.modifiers.new("S", "SUBSURF")
        sm.levels = subsurf
        sm.render_levels = subsurf
        bpy.ops.object.modifier_apply(modifier=sm.name)
    finalize(o, True)
    o.data.materials.append(mat)
    return o


def build_lower_body(mat):
    """Sculpted LOWER body shell ONLY (beltline z <= 0.89), leaving cabin open/hollow above!"""
    # Cross-section ring: 10 pts for sleek rounded shoulders & tapered chin
    sections = [
        # (y, half_wb, half_wm, half_wt, zb, zm, zt)
        (-2.18, 0.72, 0.79, 0.70, 0.24, 0.44, 0.60),  # nose tip
        (-1.92, 0.86, 0.92, 0.83, 0.22, 0.50, 0.74),  # front bumper & lamps
        (-1.42, 0.90, 0.96, 0.87, 0.22, 0.55, 0.84),  # front fenders
        (-0.82, 0.88, 0.94, 0.85, 0.22, 0.56, 0.87),  # windshield cowl
    ]
    rings = []
    for y, hwb, hwm, hwt, zb, zm, zt in sections:
        rings.append([
            (-hwb * 0.85, y, zb),
            (hwb * 0.85, y, zb),
            (hwm, y, zm),
            (hwt, y, zt),
            (hwt * 0.42, y, zt + 0.03),
            (-hwt * 0.42, y, zt + 0.03),
            (-hwt, y, zt),
            (-hwm, y, zm),
        ])
    hood = loft_mesh("Front_Hood_Body", rings, mat, cap_start=True, cap_end=True, bevel_w=0.022, subsurf=1)

    # Rear deck / trunk section behind the cabin (y = 1.15 .. 2.10)
    rear_secs = [
        (1.16, 0.87, 0.93, 0.82, 0.24, 0.56, 0.90),
        (1.62, 0.88, 0.94, 0.81, 0.24, 0.58, 0.92),
        (2.06, 0.82, 0.88, 0.76, 0.27, 0.56, 0.86),
    ]
    rr = []
    for y, hwb, hwm, hwt, zb, zm, zt in rear_secs:
        rr.append([
            (-hwb * 0.85, y, zb),
            (hwb * 0.85, y, zb),
            (hwm, y, zm),
            (hwt, y, zt),
            (hwt * 0.42, y, zt + 0.02),
            (-hwt * 0.42, y, zt + 0.02),
            (-hwt, y, zt),
            (-hwm, y, zm),
        ])
    rear = loft_mesh("Rear_Deck_Body", rr, mat, cap_start=True, cap_end=True, bevel_w=0.022, subsurf=1)

    # Sculpted Left & Right door/sill outer panels (leaving cabin center completely hollow!)
    doors = []
    for side in (-1, 1):
        d = box(f"Door_{side}", (side * 0.86, 0.20, 0.56), (0.14, 2.08, 0.62), mat, bev=0.032, segs=2)
        doors.append(d)
    # Subtle rear widebody fenders & front fenders
    arches = []
    for sx, sy in ((-0.92, -1.32), (0.92, -1.32), (-0.93, 1.32), (0.93, 1.32)):
        arch = build_arch(f"Arch_{sx}_{sy}", (sx, sy, 0.35), mat)
        arches.append(arch)

    return join_into(hood, [rear] + doors + arches)


def build_arch(name, wheel_center, mat):
    """Smooth curved half-torus wheel arch flare over each wheel."""
    cx, cy, cz = wheel_center
    sign = -1 if cx < 0 else 1
    bm = bmesh.new()
    segs = 12
    rings = []
    r_in = 0.40
    r_out = 0.47
    for i in range(segs + 1):
        ang = math.radians(-12 + i * (204.0 / segs))
        dy = math.cos(ang)
        dz = math.sin(ang)
        rings.append([
            bm.verts.new((cx - sign * 0.08, cy + dy * r_in, cz + dz * r_in)),
            bm.verts.new((cx + sign * 0.09, cy + dy * r_in, cz + dz * r_in)),
            bm.verts.new((cx + sign * 0.09, cy + dy * r_out, cz + dz * r_out)),
            bm.verts.new((cx - sign * 0.08, cy + dy * r_out, cz + dz * r_out)),
        ])
    for i in range(segs):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(4):
            nj = (j + 1) % 4
            bm.faces.new((r0[j], r0[nj], r1[nj], r1[j]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    finalize(o, True)
    o.data.materials.append(mat)
    return o


def build_roof_and_pillars(m_paint, m_carbon):
    """Hollow greenhouse frame: curved roof + A/B/C pillars."""
    r_secs = [
        (-0.22, 0.72, 1.33),
        (0.28,  0.74, 1.365),
        (0.84,  0.72, 1.345),
    ]
    rings = []
    for y, hw, ztop in r_secs:
        rings.append([
            (-hw, y, ztop - 0.055),
            (hw,  y, ztop - 0.055),
            (hw * 0.94, y, ztop),
            (0.0, y, ztop + 0.032),
            (-hw * 0.94, y, ztop),
        ])
    roof = loft_mesh("Roof_Panel", rings, m_paint, cap_start=True, cap_end=True, bevel_w=0.015, subsurf=1)
    parts = [
        box("RoofScoop", (0, 0.16, 1.40), (0.34, 0.44, 0.085), m_carbon, bev=0.02),
    ]
    # A-pillars, B-pillars, C-pillars
    for s in (-1, 1):
        parts.append(tube(f"APillar_{s}", (s * 0.80, -0.78, 0.86), (s * 0.67, -0.22, 1.31), 0.042, m_paint, verts=10))
        parts.append(tube(f"BPillar_{s}", (s * 0.80, 0.34, 0.86), (s * 0.69, 0.34, 1.32), 0.038, m_carbon, verts=8))
        parts.append(tube(f"CPillar_{s}", (s * 0.80, 1.48, 0.88), (s * 0.67, 0.84, 1.32), 0.058, m_paint, verts=10))
        parts.append(tube(f"RoofRail_{s}", (s * 0.67, -0.22, 1.31), (s * 0.67, 0.84, 1.32), 0.036, m_paint, verts=8))
    return join_into(roof, parts)


def build_interior(m_dash, m_carbon, m_seat, m_harness, m_cage, m_screen, m_steel, m_accent):
    """Complete rally cockpit interior visible from outside glass AND from 1P camera."""
    parts = [
        # Floor pan
        box("FloorPan", (0, 0.20, 0.26), (1.56, 2.02, 0.06), m_dash, bev=0.005, smooth=False),
        # Rear bulkhead firewall
        box("Firewall_Rear", (0, 1.18, 0.60), (1.54, 0.08, 0.68), m_carbon, bev=0.01),
        # Sculpted dashboard spanning width (driver sits at +X = 0.36)
        box("Dash_Main", (0, -0.60, 0.78), (1.52, 0.44, 0.26), m_dash, bev=0.032, segs=2),
        box("Dash_TopLip", (0, -0.58, 0.90), (1.50, 0.38, 0.05), m_dash, bev=0.02),
        # Raised instrument binnacle over driver steering wheel (+X = 0.36)
        box("Dash_Binnacle", (0.36, -0.58, 0.94), (0.44, 0.26, 0.14), m_carbon, bev=0.022),
        # Glowing digital WRC tachometer / speed cluster screen
        box("Dash_Screen", (0.36, -0.455, 0.925), (0.31, 0.02, 0.105), m_screen, bev=0.004, smooth=False),
        # Shift LED bar across top of screen
        box("Dash_LEDs", (0.36, -0.452, 0.985), (0.24, 0.015, 0.016), m_harness, bev=0.002, smooth=False),
        # Center console tunnel
        box("Console_Tunnel", (0, -0.10, 0.44), (0.30, 1.05, 0.32), m_carbon, bev=0.02),
        box("Console_SwitchPanel", (0, -0.48, 0.68), (0.26, 0.16, 0.22), m_dash, rot=(math.radians(24), 0, 0), bev=0.012),
        # Sequential rally gear shifter + hydraulic handbrake
        cyl("Shifter_Shaft", (0.04, -0.20, 0.72), 0.014, 0.28, m_steel, verts=10, rot=(math.radians(-6), 0, 0)),
        cyl("Shifter_Knob", (0.04, -0.22, 0.86), 0.028, 0.07, m_accent, verts=12),
        cyl("Handbrake_Lever", (-0.06, -0.02, 0.70), 0.014, 0.30, m_steel, verts=10, rot=(math.radians(-18), 0, 0)),
        cyl("Handbrake_Grip", (-0.06, -0.07, 0.84), 0.022, 0.09, m_harness, verts=10, rot=(math.radians(-18), 0, 0)),
        # Rearview mirror hanging from windshield top
        cyl("RVM_Stem", (0, -0.22, 1.27), 0.012, 0.09, m_carbon, verts=8),
        box("RVM_Mirror", (0, -0.24, 1.22), (0.20, 0.03, 0.06), m_carbon, bev=0.008),
        # Pedals (driver side +X = 0.36)
        box("Pedal_Gas", (0.24, -0.74, 0.40), (0.06, 0.02, 0.14), m_steel, rot=(math.radians(-22), 0, 0), bev=0.004),
        box("Pedal_Brake", (0.37, -0.74, 0.42), (0.08, 0.02, 0.11), m_steel, rot=(math.radians(-22), 0, 0), bev=0.004),
        box("Pedal_Clutch", (0.49, -0.74, 0.42), (0.07, 0.02, 0.11), m_steel, rot=(math.radians(-22), 0, 0), bev=0.004),
        # Steering column housing
        cyl("Steering_Column", (0.36, -0.45, 0.84), 0.042, 0.34, m_carbon, verts=12, rot=(math.radians(70), 0, 0)),
    ]

    # Pair of sculpted racing bucket seats + red 4-point harnesses
    for sx, tag in ((0.36, "Drv"), (-0.36, "Codrv")):
        parts.extend([
            box(f"SeatPan_{tag}", (sx, 0.24, 0.40), (0.44, 0.48, 0.10), m_seat, rot=(math.radians(-6), 0, 0), bev=0.025),
            box(f"SeatBack_{tag}", (sx, 0.49, 0.72), (0.42, 0.10, 0.64), m_seat, rot=(math.radians(14), 0, 0), bev=0.025),
            box(f"SeatHead_{tag}", (sx, 0.56, 1.07), (0.24, 0.09, 0.18), m_seat, rot=(math.radians(10), 0, 0), bev=0.02),
            box(f"BolsterL_{tag}", (sx - 0.21, 0.28, 0.52), (0.08, 0.44, 0.18), m_seat, bev=0.02),
            box(f"BolsterR_{tag}", (sx + 0.21, 0.28, 0.52), (0.08, 0.44, 0.18), m_seat, bev=0.02),
            # Bright red 4-point shoulder harness straps
            box(f"HarnessL_{tag}", (sx - 0.09, 0.44, 0.76), (0.055, 0.025, 0.44), m_harness, rot=(math.radians(14), 0, 0), bev=0.004),
            box(f"HarnessR_{tag}", (sx + 0.09, 0.44, 0.76), (0.055, 0.025, 0.44), m_harness, rot=(math.radians(14), 0, 0), bev=0.004),
        ])

    # Tubular Roll Cage (bright satin alloy for unmistakable rally silhouette)
    for s in (-1, 1):
        parts.append(tube(f"Cage_A_{s}", (s * 0.68, -0.68, 0.80), (s * 0.61, -0.18, 1.26), 0.024, m_cage))
        parts.append(tube(f"Cage_Roof_{s}", (s * 0.61, -0.18, 1.26), (s * 0.61, 0.78, 1.26), 0.024, m_cage))
        parts.append(tube(f"Cage_B_{s}", (s * 0.68, 0.76, 0.30), (s * 0.61, 0.78, 1.26), 0.025, m_cage))
        parts.append(tube(f"Cage_Rear_{s}", (s * 0.61, 0.78, 1.26), (s * 0.58, 1.48, 0.68), 0.022, m_cage))
        parts.append(tube(f"Cage_Door_{s}", (s * 0.70, -0.58, 0.62), (s * 0.68, 0.76, 0.44), 0.020, m_cage))
    parts.append(tube("Cage_Cross_Top", (-0.61, 0.78, 1.26), (0.61, 0.78, 1.26), 0.024, m_cage))
    parts.append(tube("Cage_Cross_Mid", (-0.66, 0.77, 0.86), (0.66, 0.77, 0.86), 0.022, m_cage))
    parts.append(tube("Cage_Diag", (-0.61, 0.78, 1.24), (0.65, 0.76, 0.38), 0.020, m_cage))

    first = parts[0]
    return join_into(first, parts[1:])


def build_steering_wheel(m_grip, m_spoke, m_marker):
    """Separate SteeringWheel object with EXACT pivot centered on steering column axis."""
    pivot = Vector((0.36, -0.29, 0.895))
    tilt = math.radians(-20.0)  # faces slightly upward toward driver's eyes

    # Build rim in local origin (facing +Y toward driver), then rotate & translate to pivot
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.165, minor_radius=0.020,
        major_segments=26, minor_segments=10,
        location=(0, 0, 0), rotation=(math.radians(90), 0, 0)
    )
    rim = bpy.context.active_object
    rim.name = "SteeringWheel"
    finalize(rim, True)
    rim.data.materials.append(m_grip)

    parts = [
        # Center hub pad
        cyl("SW_Hub", (0, -0.015, 0), 0.052, 0.05, m_spoke, verts=14, rot=(math.radians(90), 0, 0)),
        # Top 12-o'clock motorsport center marker stripe!
        cyl("SW_TopMark", (0, 0, 0.165), 0.023, 0.030, m_marker, verts=10, rot=(0, math.radians(90), 0)),
        # 3 brushed alloy spokes (left, right, bottom)
        box("SW_SpokeL", (-0.088, 0, 0), (0.12, 0.014, 0.032), m_spoke, bev=0.004),
        box("SW_SpokeR", (0.088, 0, 0), (0.12, 0.014, 0.032), m_spoke, bev=0.004),
        box("SW_SpokeB", (0, 0, -0.088), (0.034, 0.014, 0.12), m_spoke, bev=0.004),
        # Paddle shifters behind spokes
        box("SW_PadL", (-0.11, -0.038, 0.02), (0.028, 0.010, 0.095), m_spoke, bev=0.003),
        box("SW_PadR", (0.11, -0.038, 0.02), (0.028, 0.010, 0.095), m_spoke, bev=0.003),
    ]
    join_into(rim, parts)
    rim.location = pivot
    rim.rotation_euler = (tilt, 0, 0)
    # Keep object rotation clean so steering around local Y is exact in Godot!
    return rim


def build_glass(m_glass):
    """Thin translucent tinted windshield, rear hatch glass & side windows."""
    parts = [
        box("Windshield", (0, -0.50, 1.105), (1.38, 0.68, 0.018), m_glass, rot=(math.radians(38.5), 0, 0), bev=0.004),
        box("RearGlass", (0, 1.16, 1.115), (1.34, 0.72, 0.018), m_glass, rot=(math.radians(-34.0), 0, 0), bev=0.004),
        box("SideGlass_L", (-0.75, 0.34, 1.10), (0.016, 1.24, 0.34), m_glass, rot=(0, math.radians(17.5), 0), bev=0.004),
        box("SideGlass_R", (0.75, 0.34, 1.10), (0.016, 1.24, 0.34), m_glass, rot=(0, math.radians(-17.5), 0), bev=0.004),
    ]
    g = parts[0]
    g.name = "Car_Glass_Mesh"
    return join_into(g, parts[1:])


def build_wheel(name, loc, m_tire, m_rim, m_steel, m_caliper, m_carbon):
    sign = -1 if loc[0] < 0 else 1
    tire = cyl(name, loc, 0.35, 0.25, m_tire, verts=24, rot=(0, math.radians(90), 0), bev=0.036)
    parts = [
        # Dark recessed inner barrel (behind the spokes!)
        cyl(f"{name}_Barrel", (loc[0] + sign * 0.02, loc[1], loc[2]), 0.23, 0.22, m_carbon, verts=20, rot=(0, math.radians(90), 0)),
        # Inner brake rotor behind spokes
        cyl(f"{name}_Rotor", (loc[0] + sign * 0.11, loc[1], loc[2]), 0.175, 0.024, m_steel, verts=16, rot=(0, math.radians(90), 0)),
        # Center hub nut protruding proudly
        cyl(f"{name}_Hub", (loc[0] + sign * 0.165, loc[1], loc[2]), 0.055, 0.052, m_steel, verts=12, rot=(0, math.radians(90), 0)),
    ]
    # Outer rim ring (hollow torus, so spokes & rotor are clearly visible!)
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.225, minor_radius=0.022,
        major_segments=24, minor_segments=8,
        location=(loc[0] + sign * 0.135, loc[1], loc[2]),
        rotation=(0, math.radians(90), 0),
    )
    lip = bpy.context.active_object
    lip.name = f"{name}_LipRing"
    finalize(lip, True)
    lip.data.materials.append(m_steel)
    parts.append(lip)
    # 6 crisp protruding WRC rally spokes
    for i in range(6):
        ang = i * (math.pi * 2.0 / 6.0)
        sy = loc[1] + math.cos(ang) * 0.125
        sz = loc[2] + math.sin(ang) * 0.125
        parts.append(box(f"{name}_Spoke_{i}", (loc[0] + sign * 0.145, sy, sz), (0.036, 0.185, 0.038), m_rim, rot=(-ang, 0, 0), bev=0.006))
    join_into(tire, parts)
    set_origin(tire, loc)
    return tire


def build_car(filename, paint_col, accent_col, rim_col, render_previews=False):
    clear_scene()
    m_paint = pbr_mat("Car_Paint", paint_col, roughness=0.20, metallic=0.68, coat=1.0)
    m_accent = pbr_mat("Car_Accent", accent_col, roughness=0.28, metallic=0.28, coat=0.7)
    m_carbon = pbr_mat("Car_Carbon", (0.055, 0.058, 0.065), roughness=0.40, metallic=0.35, coat=0.35)
    m_glass = pbr_mat("Car_Glass", (0.08, 0.15, 0.22), roughness=0.04, metallic=0.10, coat=1.0, alpha=0.26)
    m_tire = pbr_mat("Car_Tire", (0.045, 0.045, 0.052), roughness=0.88)
    m_rim = pbr_mat("Car_Rim", rim_col, roughness=0.24, metallic=0.90)
    m_steel = pbr_mat("Car_Steel", (0.62, 0.64, 0.68), roughness=0.22, metallic=0.94)
    m_caliper = pbr_mat("Car_Caliper", (0.88, 0.09, 0.07), roughness=0.28, metallic=0.40)
    m_head = pbr_mat("Car_Headlight", (1.0, 0.96, 0.85), roughness=0.05, emission=(1.0, 0.95, 0.80), em_str=5.5)
    m_tail = pbr_mat("Car_Taillight", (1.0, 0.08, 0.05), roughness=0.10, emission=(1.0, 0.06, 0.04), em_str=4.2)

    # Interior materials
    m_dash = pbr_mat("Int_Dash", (0.075, 0.080, 0.090), roughness=0.72)
    m_seat = pbr_mat("Int_Seat", (0.10, 0.10, 0.115), roughness=0.86)
    m_harness = pbr_mat("Int_Harness", (0.88, 0.10, 0.08), roughness=0.55)
    m_cage = pbr_mat("Int_RollCage", (0.76, 0.78, 0.82), roughness=0.30, metallic=0.82)
    m_screen = pbr_mat("Int_Screen", (0.06, 0.45, 0.95), roughness=0.12, emission=(0.18, 0.72, 1.0), em_str=3.8)
    m_marker = pbr_mat("SW_Marker", (1.0, 0.78, 0.08), roughness=0.45, emission=(1.0, 0.70, 0.06), em_str=0.6)

    root = bpy.data.objects.new("RallyCar_Root", None)
    bpy.context.collection.objects.link(root)

    body = build_lower_body(m_paint)
    greenhouse = build_roof_and_pillars(m_paint, m_carbon)
    interior = build_interior(m_dash, m_carbon, m_seat, m_harness, m_cage, m_screen, m_steel, m_accent)

    # Exterior rally aero, lamps, fog pod, exhausts, mirrors
    aero = [
        box("Stripe_Hood", (0, -1.36, 0.86), (0.30, 1.24, 0.03), m_accent, rot=(math.radians(8.5), 0, 0), bev=0.006),
        box("HoodScoop", (0, -1.24, 0.90), (0.50, 0.50, 0.09), m_carbon, bev=0.02),
        box("Mirror_L", (-0.98, -0.52, 0.93), (0.19, 0.11, 0.095), m_carbon, bev=0.015),
        box("Mirror_R", (0.98, -0.52, 0.93), (0.19, 0.11, 0.095), m_carbon, bev=0.015),
        box("FrontSplitter", (0, -2.14, 0.22), (1.86, 0.36, 0.055), m_carbon, bev=0.012),
        box("FrontGrille", (0, -2.14, 0.42), (1.08, 0.08, 0.22), m_carbon, bev=0.01),
        box("RearDiffuser", (0, 2.04, 0.28), (1.66, 0.28, 0.18), m_carbon, bev=0.015),
        cyl("Exhaust_L", (-0.42, 2.16, 0.30), 0.055, 0.22, m_steel, verts=14, rot=(math.radians(90), 0, 0)),
        cyl("Exhaust_R", (0.42, 2.16, 0.30), 0.055, 0.22, m_steel, verts=14, rot=(math.radians(90), 0, 0)),
        # Big WRC GT Rear Wing
        box("WingBlade", (0, 1.88, 1.36), (1.80, 0.36, 0.055), m_carbon, rot=(math.radians(10), 0, 0), bev=0.015),
        box("WingEnd_L", (-0.91, 1.88, 1.36), (0.04, 0.44, 0.26), m_accent, bev=0.008),
        box("WingEnd_R", (0.91, 1.88, 1.36), (0.04, 0.44, 0.26), m_accent, bev=0.008),
        box("WingPylon_L", (-0.46, 1.84, 1.12), (0.055, 0.24, 0.44), m_carbon, rot=(math.radians(-12), 0, 0), bev=0.01),
        box("WingPylon_R", (0.46, 1.84, 1.12), (0.055, 0.24, 0.44), m_carbon, rot=(math.radians(-12), 0, 0), bev=0.01),
        # Flush headlights + dark-bezel 4-lamp rally fog pod
        box("Head_L", (-0.60, -2.15, 0.56), (0.30, 0.08, 0.10), m_head, bev=0.015),
        box("Head_R", (0.60, -2.15, 0.56), (0.30, 0.08, 0.10), m_head, bev=0.015),
        box("FogPod_Base", (0, -2.02, 0.67), (0.86, 0.18, 0.11), m_carbon, bev=0.02),
    ]
    for fx in (-0.30, -0.10, 0.10, 0.30):
        aero.append(cyl(f"FogBezel_{fx}", (fx, -2.08, 0.68), 0.070, 0.05, m_carbon, verts=14, rot=(math.radians(90), 0, 0)))
        aero.append(cyl(f"Fog_{fx}", (fx, -2.10, 0.68), 0.054, 0.03, m_head, verts=12, rot=(math.radians(90), 0, 0)))
    for sx in (-0.95, 0.95):
        aero.append(box(f"Skirt_{sx}", (sx, 0.0, 0.24), (0.14, 1.92, 0.09), m_carbon, bev=0.015))
    # Static red brake calipers mounted to body hubs (never spin with tires!)
    for cx, cy in ((0.84, -1.32), (-0.84, -1.32), (0.84, 1.32), (-0.84, 1.32)):
        aero.append(box(f"Cal_{cx}_{cy}", (cx, cy - 0.11, 0.42), (0.06, 0.09, 0.11), m_caliper, bev=0.01))

    join_into(body, [greenhouse, interior] + aero)
    parent_keep(body, root)

    # Separate BrakeLights node so Godot boosts emission when braking!
    brake_l = box("BrakeLights", (0, 2.08, 0.73), (1.46, 0.07, 0.11), m_tail, bev=0.018)
    parent_keep(brake_l, root)

    # Separate translucent glass node
    glass = build_glass(m_glass)
    parent_keep(glass, root)

    # Separate animated SteeringWheel node
    sw = build_steering_wheel(m_dash, m_steel, m_marker)
    parent_keep(sw, root)

    # 4 Separate Wheels
    for wname, wloc in (
        ("Wheel_FL", (0.93, -1.32, 0.35)),
        ("Wheel_FR", (-0.93, -1.32, 0.35)),
        ("Wheel_RL", (0.93, 1.32, 0.35)),
        ("Wheel_RR", (-0.93, 1.32, 0.35)),
    ):
        w = build_wheel(wname, wloc, m_tire, m_rim, m_steel, m_caliper, m_carbon)
        parent_keep(w, root)

    out = os.path.join(GODOT_MODELS, filename)
    bpy.ops.export_scene.gltf(
        filepath=out,
        export_format="GLB",
        export_apply=False,
        export_yup=True,
    )
    print(f"EXPORTED {filename}")

    if render_previews:
        scene = bpy.context.scene
        scene.render.engine = "CYCLES"
        scene.cycles.device = "CPU"
        scene.cycles.samples = 36
        scene.cycles.use_denoising = False
        scene.render.resolution_x = 960
        scene.render.resolution_y = 540
        scene.world = bpy.data.worlds.new("W")
        scene.world.use_nodes = True
        bg = scene.world.node_tree.nodes.get("Background")
        bg.inputs["Color"].default_value = (0.85, 0.72, 0.58, 1.0)
        bg.inputs["Strength"].default_value = 0.80

        bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, 0))
        fl = bpy.context.active_object
        fl.data.materials.append(pbr_mat("Floor", (0.20, 0.22, 0.25), roughness=0.35, metallic=0.15))

        for name, loc, e, col in (
            ("Key", (5.5, -6.5, 4.2), 540, (1.0, 0.84, 0.62)),
            ("Fill", (-6.0, -3.5, 3.2), 260, (0.68, 0.82, 1.0)),
            ("Rim", (-2.0, 7.0, 3.6), 360, (1.0, 0.90, 0.76)),
            ("CockpitFill", (0.0, 0.55, 1.22), 16, (0.85, 0.92, 1.0)),
        ):
            ld = bpy.data.lights.new(name, "AREA")
            ld.energy = e
            ld.size = 2.8 if name != "CockpitFill" else 0.75
            ld.color = col
            lo = bpy.data.objects.new(name, ld)
            lo.location = loc
            target = Vector((0, 0, 0.7)) if name != "CockpitFill" else Vector((0.36, -0.45, 0.90))
            lo.rotation_euler = (target - lo.location).to_track_quat("-Z", "Y").to_euler()
            bpy.context.collection.objects.link(lo)

        cd = bpy.data.cameras.new("Cam")
        co = bpy.data.objects.new("Cam", cd)
        bpy.context.collection.objects.link(co)
        scene.camera = co

        shots = [
            ("rally_v2_front34.png", (4.0, -4.6, 1.55), (0, 0, 0.68), 40),
            ("rally_v2_rear34.png", (-4.1, 4.7, 1.72), (0, 0, 0.68), 40),
            # 1P Cockpit view inside driver's eyes looking over animated SteeringWheel & dash!
            ("rally_v2_cockpit.png", (0.36, 0.24, 1.13), (0.36, -1.65, 0.86), 22),
        ]
        for fn, loc, tgt, lens in shots:
            cd.lens = lens
            co.location = loc
            co.rotation_euler = (Vector(tgt) - co.location).to_track_quat("-Z", "Y").to_euler()
            scene.render.filepath = os.path.join(PREVIEWS_DIR, fn)
            bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    build_car("rally_car.glb", (0.82, 0.08, 0.08), (0.98, 0.96, 0.92), (0.82, 0.66, 0.24), render_previews=True)
    build_car("rally_car_blue.glb", (0.08, 0.26, 0.78), (0.98, 0.82, 0.14), (0.84, 0.68, 0.22), render_previews=False)
    build_car("rally_car_yellow.glb", (0.92, 0.70, 0.06), (0.10, 0.10, 0.12), (0.78, 0.80, 0.82), render_previews=False)
    build_car("rally_car_white.glb", (0.92, 0.93, 0.95), (0.84, 0.12, 0.12), (0.18, 0.19, 0.22), render_previews=False)
    print("DONE: All 4 v2 Rally cars exported with full cockpit interior + 3 Cycles previews!")
