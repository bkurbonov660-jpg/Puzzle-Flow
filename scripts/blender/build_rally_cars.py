"""
Detailed WRC / Group-B Widebody Rally Coupe — headless Blender 4.x (built 100% from scratch).
Different PBR materials: metallic clearcoat car paint, glossy tinted glass, matte rubber tires,
brushed metal brake rotors/exhaust, emissive headlights/fog-pod/taillights.

Exports:
  - godot/models/rally_car.glb        (player crimson red)
  - godot/models/rally_car_blue.glb   (AI blue)
  - godot/models/rally_car_yellow.glb (AI yellow)
  - godot/models/rally_car_white.glb  (AI white/silver)
Previews:
  - assets/previews/rally_car_front34.png
  - assets/previews/rally_car_rear34.png
"""

import math
import os
import bmesh
import bpy
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
GODOT_MODELS = os.path.join(REPO_ROOT, "godot", "models")
PREVIEWS_DIR = os.path.join(REPO_ROOT, "assets", "previews")
for d in (GODOT_MODELS, PREVIEWS_DIR):
    os.makedirs(d, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def pbr_mat(name, color, roughness=0.4, metallic=0.0, coat=0.0, emission=None, em_str=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat
        if emission is not None and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = em_str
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


def box(name, loc, scl, mat, rot=(0, 0, 0), bev=0.03, segs=2, smooth=True):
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
        mod.angle_limit = math.radians(28)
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


def loft_body_hull(mat):
    """Sculpted coupe silhouette (front -Y, rear +Y, Z up)."""
    sections = [
        # (y, width_bottom, width_top, z_bottom, z_top)
        (-2.16, 1.56, 1.38, 0.24, 0.62),  # front nose tip
        (-1.82, 1.80, 1.62, 0.22, 0.78),  # front bumper & lamps
        (-1.15, 1.88, 1.68, 0.22, 0.88),  # hood crest
        (-0.78, 1.86, 1.66, 0.22, 0.90),  # cowl base of windshield
        (-0.18, 1.84, 1.44, 0.22, 1.34),  # windshield top / front roof
        (0.88,  1.84, 1.40, 0.22, 1.32),  # rear roof
        (1.60,  1.86, 1.58, 0.22, 0.96),  # rear hatch base
        (2.08,  1.76, 1.52, 0.26, 0.88),  # rear tail fascia
    ]
    bm = bmesh.new()
    rings = []
    for y, wb, wt, zb, zt in sections:
        hwb, hwt = wb * 0.5, wt * 0.5
        zm = zb + (zt - zb) * 0.56
        ring = [
            bm.verts.new((-hwb * 0.92, y, zb)),
            bm.verts.new((hwb * 0.92, y, zb)),
            bm.verts.new((hwb, y, zm)),
            bm.verts.new((hwt, y, zt)),
            bm.verts.new((-hwt, y, zt)),
            bm.verts.new((-hwb, y, zm)),
        ]
        rings.append(ring)

    n = len(rings[0])
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(n):
            nj = (j + 1) % n
            bm.faces.new((r0[j], r0[nj], r1[nj], r1[j]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new("Rally_Hull")
    bm.to_mesh(mesh)
    bm.free()
    o = bpy.data.objects.new("Rally_Hull", mesh)
    bpy.context.collection.objects.link(o)
    mod = o.modifiers.new("B", "BEVEL")
    mod.width = 0.035
    mod.segments = 2
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(32)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=mod.name)
    finalize(o, True)
    o.data.materials.append(mat)
    return o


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
    bpy.ops.object.select_all(action="DESELECT")
    target.select_set(True)
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.join()
    return target


def build_wheel(name, loc, m_tire, m_rim, m_steel, m_caliper):
    sign = -1 if loc[0] < 0 else 1
    tire = cyl(name, loc, 0.35, 0.25, m_tire, verts=20, rot=(0, math.radians(90), 0), bev=0.032)
    parts = [
        cyl(f"{name}_RimInner", (loc[0] + sign * 0.04, loc[1], loc[2]), 0.22, 0.21, m_rim, verts=16, rot=(0, math.radians(90), 0)),
        cyl(f"{name}_RimLip", (loc[0] + sign * 0.145, loc[1], loc[2]), 0.23, 0.035, m_steel, verts=16, rot=(0, math.radians(90), 0), bev=0.008),
        cyl(f"{name}_Hub", (loc[0] + sign * 0.16, loc[1], loc[2]), 0.062, 0.05, m_steel, verts=10, rot=(0, math.radians(90), 0)),
        cyl(f"{name}_Rotor", (loc[0] + sign * 0.09, loc[1], loc[2]), 0.17, 0.03, m_steel, verts=14, rot=(0, math.radians(90), 0)),
        box(f"{name}_Cal", (loc[0] + sign * 0.10, loc[1] - 0.10, loc[2] + 0.06), (0.05, 0.08, 0.10), m_caliper, bev=0.008),
    ]
    for i in range(5):
        ang = i * (math.pi * 2.0 / 5.0)
        sy = loc[1] + math.cos(ang) * 0.125
        sz = loc[2] + math.sin(ang) * 0.125
        parts.append(box(f"{name}_Spoke_{i}", (loc[0] + sign * 0.15, sy, sz), (0.035, 0.15, 0.046), m_rim, rot=(-ang, 0, 0), bev=0.005))
    join_into(tire, parts)
    set_origin(tire, loc)
    return tire


def build_car(filename, paint_col, accent_col, rim_col, render_previews=False):
    clear_scene()
    m_paint = pbr_mat("Car_Paint", paint_col, roughness=0.22, metallic=0.65, coat=1.0)
    m_accent = pbr_mat("Car_Accent", accent_col, roughness=0.30, metallic=0.30, coat=0.6)
    m_carbon = pbr_mat("Car_Carbon", (0.06, 0.06, 0.07), roughness=0.45, metallic=0.35)
    m_glass = pbr_mat("Car_Glass", (0.03, 0.06, 0.10), roughness=0.04, metallic=0.65, coat=1.0)
    m_tire = pbr_mat("Car_Tire", (0.05, 0.05, 0.06), roughness=0.90)
    m_rim = pbr_mat("Car_Rim", rim_col, roughness=0.26, metallic=0.88)
    m_steel = pbr_mat("Car_Steel", (0.55, 0.57, 0.60), roughness=0.24, metallic=0.92)
    m_caliper = pbr_mat("Car_Caliper", (0.85, 0.10, 0.08), roughness=0.30, metallic=0.45)
    m_head = pbr_mat("Car_Headlight", (1.0, 0.96, 0.84), roughness=0.05, emission=(1.0, 0.94, 0.78), em_str=5.5)
    m_tail = pbr_mat("Car_Taillight", (1.0, 0.08, 0.06), roughness=0.10, emission=(1.0, 0.06, 0.04), em_str=4.5)

    root = bpy.data.objects.new("RallyCar_Root", None)
    bpy.context.collection.objects.link(root)

    hull = loft_body_hull(m_paint)
    parts = [
        # Racing stripes & hood scoop
        box("Stripe_C", (0, -1.35, 0.855), (0.34, 1.32, 0.035), m_accent, rot=(math.radians(8.0), 0, 0), bev=0.008),
        box("HoodScoop", (0, -1.25, 0.90), (0.52, 0.54, 0.10), m_carbon, bev=0.02),
        box("RoofScoop", (0, 0.18, 1.37), (0.34, 0.42, 0.09), m_carbon, bev=0.02),
        # Glossy separate glass panes cleanly proud of angled greenhouse pillars
        box("Windshield", (0, -0.52, 1.11), (1.36, 0.56, 0.05), m_glass, rot=(math.radians(39.0), 0, 0), bev=0.008),
        box("RearGlass", (0, 1.27, 1.13), (1.32, 0.62, 0.05), m_glass, rot=(math.radians(-27.0), 0, 0), bev=0.008),
        box("SideGlass_L", (-0.81, 0.34, 1.10), (0.05, 1.22, 0.28), m_glass, rot=(0, math.radians(24.0), 0), bev=0.008),
        box("SideGlass_R", (0.81, 0.34, 1.10), (0.05, 1.22, 0.28), m_glass, rot=(0, math.radians(-24.0), 0), bev=0.008),
        # Side mirrors
        box("Mirror_L", (-0.98, -0.52, 0.96), (0.20, 0.12, 0.10), m_carbon, bev=0.015),
        box("Mirror_R", (0.98, -0.52, 0.96), (0.20, 0.12, 0.10), m_carbon, bev=0.015),
        # Front aero splitter & grille
        box("FrontSplitter", (0, -2.14, 0.22), (1.84, 0.36, 0.06), m_carbon, bev=0.01),
        box("FrontGrille", (0, -2.15, 0.45), (1.06, 0.08, 0.24), m_carbon, bev=0.01),
        # Rear diffuser & dual exhaust tips
        box("RearDiffuser", (0, 2.02, 0.28), (1.64, 0.28, 0.18), m_carbon, bev=0.015),
        cyl("Exhaust_L", (-0.42, 2.15, 0.30), 0.055, 0.22, m_steel, verts=12, rot=(math.radians(90), 0, 0)),
        cyl("Exhaust_R", (0.42, 2.15, 0.30), 0.055, 0.22, m_steel, verts=12, rot=(math.radians(90), 0, 0)),
        # Big WRC Rear Wing
        box("WingBlade", (0, 1.88, 1.36), (1.78, 0.36, 0.06), m_carbon, rot=(math.radians(10), 0, 0), bev=0.015),
        box("WingEnd_L", (-0.90, 1.88, 1.36), (0.04, 0.44, 0.26), m_accent, bev=0.008),
        box("WingEnd_R", (0.90, 1.88, 1.36), (0.04, 0.44, 0.26), m_accent, bev=0.008),
        box("WingPylon_L", (-0.46, 1.84, 1.12), (0.06, 0.24, 0.44), m_carbon, rot=(math.radians(-12), 0, 0), bev=0.01),
        box("WingPylon_R", (0.46, 1.84, 1.12), (0.06, 0.24, 0.44), m_carbon, rot=(math.radians(-12), 0, 0), bev=0.01),
        # Headlights & Rally Fog-Light Pod + Taillight bar
        box("Head_L", (-0.64, -2.08, 0.62), (0.34, 0.14, 0.13), m_head, bev=0.02),
        box("Head_R", (0.64, -2.08, 0.62), (0.34, 0.14, 0.13), m_head, bev=0.02),
        box("Tail_Bar", (0, 2.09, 0.74), (1.46, 0.08, 0.12), m_tail, bev=0.02),
        box("FogPod_Base", (0, -2.02, 0.74), (0.86, 0.16, 0.10), m_carbon, bev=0.015),
    ]
    for fx in (-0.30, -0.10, 0.10, 0.30):
        parts.append(cyl(f"Fog_{fx}", (fx, -2.10, 0.78), 0.072, 0.08, m_head, verts=12, rot=(math.radians(90), 0, 0)))
    # Flared widebody fender arches
    for sx, sy in ((-0.92, -1.32), (0.92, -1.32), (-0.92, 1.32), (0.92, 1.32)):
        parts.append(box(f"Arch_{sx}_{sy}", (sx, sy, 0.56), (0.20, 0.88, 0.36), m_paint, bev=0.04))
    # Side skirts
    for sx in (-0.95, 0.95):
        parts.append(box(f"Skirt_{sx}", (sx, 0.0, 0.25), (0.14, 1.88, 0.10), m_carbon, bev=0.015))

    join_into(hull, parts)
    parent_keep(hull, root)

    for wname, wloc in (
        ("Wheel_FL", (-0.92, -1.32, 0.35)),
        ("Wheel_FR", (0.92, -1.32, 0.35)),
        ("Wheel_RL", (-0.92, 1.32, 0.35)),
        ("Wheel_RR", (0.92, 1.32, 0.35)),
    ):
        w = build_wheel(wname, wloc, m_tire, m_rim, m_steel, m_caliper)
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
        bg.inputs["Strength"].default_value = 0.75

        bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, 0))
        fl = bpy.context.active_object
        fl.data.materials.append(pbr_mat("Floor", (0.24, 0.25, 0.28), roughness=0.35, metallic=0.15))

        for name, loc, e, col in (
            ("Key", (5.5, -6.5, 4.2), 520, (1.0, 0.82, 0.58)),
            ("Fill", (-6.0, -3.5, 3.2), 240, (0.68, 0.82, 1.0)),
            ("Rim", (-2.0, 7.0, 3.6), 340, (1.0, 0.90, 0.76)),
        ):
            ld = bpy.data.lights.new(name, "AREA")
            ld.energy = e
            ld.size = 3.2
            ld.color = col
            lo = bpy.data.objects.new(name, ld)
            lo.location = loc
            lo.rotation_euler = (Vector((0, 0, 0.7)) - lo.location).to_track_quat("-Z", "Y").to_euler()
            bpy.context.collection.objects.link(lo)

        cd = bpy.data.cameras.new("Cam")
        cd.lens = 40
        co = bpy.data.objects.new("Cam", cd)
        bpy.context.collection.objects.link(co)
        scene.camera = co
        for fn, loc in (
            ("rally_car_front34.png", (4.0, -4.6, 1.55)),
            ("rally_car_rear34.png", (-4.1, 4.7, 1.72)),
        ):
            co.location = loc
            co.rotation_euler = (Vector((0, 0, 0.65)) - co.location).to_track_quat("-Z", "Y").to_euler()
            scene.render.filepath = os.path.join(PREVIEWS_DIR, fn)
            bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    build_car("rally_car.glb", (0.82, 0.08, 0.08), (0.98, 0.96, 0.92), (0.82, 0.66, 0.24), render_previews=True)
    build_car("rally_car_blue.glb", (0.08, 0.26, 0.78), (0.98, 0.82, 0.14), (0.84, 0.68, 0.22), render_previews=False)
    build_car("rally_car_yellow.glb", (0.92, 0.70, 0.06), (0.10, 0.10, 0.12), (0.78, 0.80, 0.82), render_previews=False)
    build_car("rally_car_white.glb", (0.92, 0.93, 0.95), (0.84, 0.12, 0.12), (0.18, 0.19, 0.22), render_previews=False)
    print("DONE: All 4 Rally cars exported + 2 Cycles previews rendered!")
