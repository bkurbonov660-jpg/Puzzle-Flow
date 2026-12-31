"""
Pro-grade Tactical Utility Helicopter (faithful to reference sheet 2) — headless Blender 4.x.

Exports:
  - public/models/helicopter.glb  (and assets/models/helicopter.glb)
  - assets/blend/helicopter.blend
  - Animated groups: MainRotor, TailRotor
Previews:
  - assets/previews/helicopter_front34.png
  - assets/previews/helicopter_rear34.png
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


def pbr_mat(name, color, roughness=0.55, metallic=0.15, bump_strength=0.0, emission=None, emission_strength=0.0):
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
            noise.inputs["Scale"].default_value = 28.0
            noise.inputs["Detail"].default_value = 5.0
            bump = nt.nodes.new("ShaderNodeBump")
            bump.inputs["Strength"].default_value = bump_strength
            bump.inputs["Distance"].default_value = 0.015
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


def add_sphere(name, loc, scl, mat, segs=20, rings=14, smooth=True):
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

    # Palette matched closely to Reference Sheet 2 (Tactical Utility Helicopter)
    m_olive = pbr_mat("Heli_OliveDrab", (0.24, 0.27, 0.20), roughness=0.58, metallic=0.22, bump_strength=0.06)
    m_olive_dark = pbr_mat("Heli_OliveDark", (0.16, 0.18, 0.14), roughness=0.62, metallic=0.28)
    m_gunmetal = pbr_mat("Heli_Gunmetal", (0.14, 0.15, 0.16), roughness=0.38, metallic=0.72)
    m_glass = pbr_mat("Heli_Glass", (0.09, 0.14, 0.18), roughness=0.08, metallic=0.35)
    m_exhaust = pbr_mat("Heli_Exhaust", (0.10, 0.09, 0.08), roughness=0.45, metallic=0.82)
    m_blade = pbr_mat("Heli_Blade", (0.13, 0.14, 0.14), roughness=0.48, metallic=0.38)
    m_beacon = pbr_mat("Heli_Beacon", (0.95, 0.15, 0.08), roughness=0.15, emission=(1.0, 0.16, 0.08), emission_strength=4.0)

    root = bpy.data.objects.new("Heli_Root", None)
    bpy.context.collection.objects.link(root)

    # Forward faces -Y in Blender (= +Z in Three.js)
    hull = add_box("Heli_Fuselage", (0, 0.10, 1.50), (2.25, 4.65, 1.72), m_olive, bev=0.34, segs=3)
    parts = []

    # Sculpted tapered nose
    parts.append(add_sphere("NoseCone", (0, -2.18, 1.32), (1.06, 1.25, 0.72), m_olive, segs=22, rings=14))
    # Nose chin FLIR turret sensor ball (signature detail from reference!)
    parts.append(add_cyl("FLIR_Mount", (0, -2.85, 0.78), 0.16, 0.24, m_gunmetal, verts=12))
    parts.append(add_sphere("FLIR_Ball", (0, -2.92, 0.62), (0.24, 0.24, 0.24), m_olive_dark, segs=16, rings=12))
    parts.append(add_cyl("FLIR_Lens", (0, -3.14, 0.62), 0.11, 0.08, m_glass, verts=14, rot=(math.radians(90), 0, 0)))

    # Angled armored cockpit canopy & glass windows
    parts.append(add_box("CockpitSlope", (0, -1.68, 1.88), (1.92, 1.48, 0.96), m_olive, rot=(math.radians(32), 0, 0), bev=0.14, segs=2))
    for sx in (-0.46, 0.46):
        parts.append(add_box(f"Windshield_{sx}", (sx, -2.26, 2.02), (0.76, 0.14, 0.78), m_glass, rot=(math.radians(34), 0, 0), bev=0.02))
    # Side cockpit & sliding door windows (dual panes each side like reference!)
    for sx in (-1.13, 1.13):
        parts.append(add_box(f"SideCockpitWin_{sx}", (sx * 0.94, -1.48, 1.72), (0.08, 0.92, 0.68), m_glass, bev=0.02))
        parts.append(add_box(f"DoorWinA_{sx}", (sx, -0.05, 1.66), (0.07, 0.68, 0.78), m_glass, bev=0.02))
        parts.append(add_box(f"DoorWinB_{sx}", (sx, 0.85, 1.66), (0.07, 0.68, 0.78), m_glass, bev=0.02))
        # Door rail frame detail
        parts.append(add_box(f"DoorFrame_{sx}", (sx * 1.01, 0.40, 1.18), (0.04, 1.95, 0.06), m_olive_dark, bev=0.008))
        # Side stub wing sensor pod
        parts.append(add_box(f"SidePod_{sx}", (sx * 1.12, -0.35, 2.28), (0.36, 0.75, 0.24), m_olive_dark, bev=0.04))

    # Twin Turboshaft Engine Nacelles on roof (signature UH-60/utility silhouette!)
    parts.append(add_box("UpperDeck", (0, 0.45, 2.50), (1.72, 3.15, 0.56), m_olive, bev=0.14, segs=2))
    for sx in (-0.72, 0.72):
        parts.append(add_cyl(f"EngineNacelle_{sx}", (sx, 0.15, 2.66), 0.38, 2.15, m_olive, verts=16, rot=(math.radians(90), 0, 0), bev=0.06))
        parts.append(add_cyl(f"EngineIntake_{sx}", (sx, -0.92, 2.66), 0.30, 0.22, m_exhaust, verts=16, rot=(math.radians(90), 0, 0)))
        parts.append(add_cyl(f"EngineExhaust_{sx}", (sx * 1.16, 1.32, 2.68), 0.26, 0.62, m_exhaust, verts=14, rot=(math.radians(82), 0, math.radians(-18 if sx > 0 else 18))))

    # Wire-strike cutter & roof antennas
    parts.append(add_box("WireCutter_Top", (0, -1.35, 2.62), (0.06, 0.48, 0.38), m_gunmetal, rot=(math.radians(-30), 0, 0), bev=0.008))
    parts.append(add_cyl("RoofBeaconBase", (0, 1.55, 2.86), 0.10, 0.16, m_gunmetal, verts=10))
    parts.append(add_sphere("RoofBeacon", (0, 1.55, 2.98), (0.09, 0.09, 0.10), m_beacon, segs=10, rings=8))

    # Tapered Tail Boom
    parts.append(add_box("TailBoom_Mid", (0, 3.45, 1.98), (0.92, 2.75, 0.88), m_olive, rot=(math.radians(5), 0, 0), bev=0.18, segs=2))
    parts.append(add_box("TailBoom_End", (0, 5.45, 2.16), (0.56, 2.35, 0.62), m_olive, rot=(math.radians(4), 0, 0), bev=0.12, segs=2))
    # Horizontal Stabilizer (wide flat rear wing)
    parts.append(add_box("HorizStab", (0, 5.98, 2.16), (3.10, 0.72, 0.12), m_olive, bev=0.03))
    # Tall swept vertical tail fin (like reference!)
    parts.append(add_box("TailFin", (0, 6.72, 3.12), (0.28, 1.38, 2.35), m_olive, rot=(math.radians(-26), 0, 0), bev=0.06, segs=2))
    parts.append(add_box("TailFinCap", (0, 7.22, 4.18), (0.34, 0.68, 0.24), m_olive_dark, rot=(math.radians(-26), 0, 0), bev=0.04))
    # Lower tail skid guard
    parts.append(add_box("TailGuard", (0, 6.38, 1.55), (0.10, 0.72, 0.42), m_gunmetal, rot=(math.radians(24), 0, 0), bev=0.02))

    # Heavy Landing Skids resting cleanly at Z = 0
    for sx in (-1.30, 1.30):
        parts.append(add_cyl(f"SkidTube_{sx}", (sx, -0.15, 0.09), 0.088, 4.65, m_gunmetal, verts=12, rot=(math.radians(90), 0, 0)))
        parts.append(add_cyl(f"SkidTip_{sx}", (sx, -2.62, 0.24), 0.085, 0.68, m_gunmetal, verts=12, rot=(math.radians(52), 0, 0)))
        # Cross struts into fuselage belly
        parts.append(add_cyl(f"StrutF_{sx}", (sx * 0.80, -1.25, 0.56), 0.065, 1.05, m_gunmetal, verts=10, rot=(0, math.radians(-28 if sx > 0 else 28), 0)))
        parts.append(add_cyl(f"StrutR_{sx}", (sx * 0.80, 0.78, 0.56), 0.065, 1.05, m_gunmetal, verts=10, rot=(0, math.radians(-28 if sx > 0 else 28), 0)))
        # Step bar
        parts.append(add_box(f"StepBar_{sx}", (sx * 0.96, 0.25, 0.72), (0.18, 1.75, 0.05), m_olive_dark, bev=0.01))

    join_into(hull, parts)
    parent_keep(hull, root)

    # ===== MAIN ROTOR (separate group pivoted at mast center for spin) =====
    main_rotor = bpy.data.objects.new("MainRotor", None)
    bpy.context.collection.objects.link(main_rotor)
    main_rotor.location = (0, 0.02, 3.25)
    parent_keep(main_rotor, root)

    hub = add_cyl("RotorHub", (0, 0.02, 3.28), 0.34, 0.22, m_gunmetal, verts=12, bev=0.03)
    mr_parts = [add_cyl("RotorMast", (0, 0.02, 2.98), 0.14, 0.58, m_gunmetal, verts=12)]
    mr_parts.append(add_cyl("RotorCap", (0, 0.02, 3.42), 0.20, 0.12, m_olive_dark, verts=12, bev=0.02))
    for i in range(4):
        ang = i * (math.pi / 2.0) + math.radians(45)
        bx = math.cos(ang) * 2.85
        by = 0.02 + math.sin(ang) * 2.85
        mr_parts.append(add_box(f"BladeGrip_{i}", (math.cos(ang) * 0.48, 0.02 + math.sin(ang) * 0.48, 3.28), (0.58, 0.22, 0.12), m_gunmetal, rot=(0, 0, ang), bev=0.015))
        mr_parts.append(add_box(f"MainBlade_{i}", (bx, by, 3.30), (4.85, 0.34, 0.055), m_blade, rot=(0, 0, ang), bev=0.012))
    join_into(hub, mr_parts)
    parent_keep(hub, main_rotor)

    # ===== TAIL ROTOR (4-blade tactical X-rotor on left side of tail fin) =====
    tail_rotor = bpy.data.objects.new("TailRotor", None)
    bpy.context.collection.objects.link(tail_rotor)
    tail_rotor.location = (0.34, 7.22, 3.92)
    parent_keep(tail_rotor, root)

    thub = add_cyl("TailRotorHub", (0.34, 7.22, 3.92), 0.16, 0.18, m_gunmetal, verts=10, rot=(0, math.radians(90), 0))
    tr_parts = []
    for i in range(4):
        ang = i * (math.pi / 2.0) + math.radians(32)
        dy = math.cos(ang) * 0.62
        dz = math.sin(ang) * 0.62
        tr_parts.append(add_box(f"TailBlade_{i}", (0.38, 7.22 + dy, 3.92 + dz), (0.045, 1.12, 0.14), m_blade, rot=(ang, 0, 0), bev=0.008))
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
    bpy.ops.export_scene.gltf(
        filepath=out,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
    )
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
    scene.render.resolution_y = 680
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
    floor.data.materials.append(pbr_mat("Floor", (0.70, 0.72, 0.74), roughness=0.78))

    def area(name, loc, energy, size, color):
        ld = bpy.data.lights.new(name, "AREA")
        ld.energy = energy
        ld.size = size
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = Vector(loc)
        lo.rotation_euler = (Vector((0, 1.2, 2.0)) - lo.location).to_track_quat("-Z", "Y").to_euler()

    area("Key", (8.5, -8.5, 7.2), 620, 4.5, (1.0, 0.96, 0.90))
    area("Fill", (-8.0, -4.0, 4.8), 320, 5.0, (0.80, 0.89, 1.0))
    area("Rim", (-4.0, 10.5, 6.0), 420, 4.0, (1.0, 1.0, 1.0))

    cd = bpy.data.cameras.new("Cam")
    cd.lens = 40
    cam = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    for fname, loc in (
        ("helicopter_front34.png", (7.8, -8.2, 4.2)),
        ("helicopter_rear34.png", (-7.6, 9.8, 4.6)),
    ):
        cam.location = Vector(loc)
        cam.rotation_euler = (Vector((0, 1.4, 2.0)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(PREVIEWS_DIR, fname)
        bpy.ops.render.render(write_still=True)


def main():
    root = build_helicopter()
    verts, tris, dims, mats = collect_stats(root)
    out = export_model(root)
    render_previews()
    print(f"HELI_STATS: verts={verts} tris={tris} dims=({dims.x:.2f}x{dims.y:.2f}x{dims.z:.2f}m)")
    print(f"MATERIALS: {', '.join(mats)}")
    print(f"GLB: {out}")


if __name__ == "__main__":
    main()
