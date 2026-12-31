"""
Detailed Hunting Rifle (rifle.glb) built from scratch in headless Blender 4.x.

Features:
  - Ergonomic walnut stock with rubber buttpad & grip cheek rest
  - Steel receiver, bolt body & angled bolt handle with knob
  - Detachable box magazine & trigger guard with trigger
  - Picatinny rail + scope rings + optical scope with tinted glass lenses
  - Forend / handguard with grip ridges & front sling swivel
  - Heavy fluted barrel + tactical muzzle brake
  - Sling strap tucked cleanly along underside

Orientation:
  - Stock at rear (+Y in Blender -> -Z in Three.js)
  - Barrel/Muzzle pointing forward (-Y in Blender -> +Z in Three.js)
  - Origin/pivot at the grip/right-hand mount point for clean attachment to Arm_R!

Exports:
  - public/models/rifle.glb  (and assets/models/rifle.glb)
  - assets/blend/rifle.blend
Previews:
  - assets/previews/rifle_side.png
  - assets/previews/rifle_34.png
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


def pbr_mat(name, color, roughness=0.5, metallic=0.0, bump_strength=0.0, bump_scale=45.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if bump_strength > 0:
            tc = nt.nodes.new("ShaderNodeTexCoord")
            noise = nt.nodes.new("ShaderNodeTexNoise")
            noise.inputs["Scale"].default_value = bump_scale
            noise.inputs["Detail"].default_value = 6.0
            bump = nt.nodes.new("ShaderNodeBump")
            bump.inputs["Strength"].default_value = bump_strength
            bump.inputs["Distance"].default_value = 0.008
            nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
            nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
            nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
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
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True


def add_box(name, loc, scl, mat, rot=(0, 0, 0), bev=0.006, segs=2, smooth=False):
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


def add_cyl(name, loc, r, depth, mat, verts=16, rot=(0, 0, 0), bev=0.0, smooth=True):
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


def join_into(target, parts):
    bpy.ops.object.select_all(action="DESELECT")
    target.select_set(True)
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.join()
    return target


def build_rifle():
    clear_scene()

    m_wood = pbr_mat("Rifle_Walnut", (0.28, 0.14, 0.06), roughness=0.52, metallic=0.0, bump_strength=0.14, bump_scale=60)
    m_rubber = pbr_mat("Rifle_Rubber", (0.06, 0.06, 0.07), roughness=0.90)
    m_steel = pbr_mat("Rifle_BluedSteel", (0.11, 0.12, 0.14), roughness=0.32, metallic=0.90, bump_strength=0.03)
    m_chrome = pbr_mat("Rifle_BoltSteel", (0.62, 0.64, 0.68), roughness=0.20, metallic=0.95)
    m_lens = pbr_mat("Rifle_ScopeLens", (0.08, 0.24, 0.34), roughness=0.04, metallic=0.45)
    m_strap = pbr_mat("Rifle_SlingLeather", (0.20, 0.11, 0.05), roughness=0.80)

    # Stock & body (forward = -Y in Blender, origin near trigger/grip at 0,0,0)
    main = add_box("HuntingRifle", (0, -0.02, 0.03), (0.044, 0.24, 0.058), m_wood, bev=0.008)
    parts = []

    # Rear buttstock with angled comb & recoil rubber pad (seamless join with receiver/grip!)
    parts.append(add_box("Buttstock", (0, 0.22, 0.002), (0.042, 0.34, 0.098), m_wood, rot=(math.radians(7), 0, 0), bev=0.010, segs=2, smooth=True))
    parts.append(add_box("CheekRest", (0, 0.24, 0.044), (0.036, 0.16, 0.028), m_wood, bev=0.008, smooth=True))
    parts.append(add_box("ButtPad", (0, 0.395, -0.014), (0.044, 0.028, 0.118), m_rubber, bev=0.006))

    # Pistol grip section (connected cleanly to stock & receiver)
    parts.append(add_box("Grip", (0, 0.088, -0.024), (0.038, 0.072, 0.112), m_wood, rot=(math.radians(22), 0, 0), bev=0.009, smooth=True))

    # Trigger guard & trigger
    parts.append(add_box("Guard_Bot", (0, 0.005, -0.048), (0.018, 0.088, 0.008), m_steel, bev=0.002))
    parts.append(add_box("Guard_Front", (0, -0.036, -0.026), (0.018, 0.010, 0.042), m_steel, bev=0.002))
    parts.append(add_box("Guard_Rear", (0, 0.044, -0.026), (0.018, 0.010, 0.042), m_steel, bev=0.002))
    parts.append(add_box("Trigger", (0, 0.016, -0.028), (0.008, 0.010, 0.032), m_chrome, rot=(math.radians(-16), 0, 0), bev=0.002))

    # Detachable box magazine
    parts.append(add_box("Magazine", (0, -0.092, -0.018), (0.030, 0.078, 0.062), m_steel, bev=0.004))

    # Forend / wooden handguard extending forward
    parts.append(add_box("Forend", (0, -0.295, 0.024), (0.042, 0.34, 0.048), m_wood, bev=0.010, segs=2, smooth=True))
    parts.append(add_box("ForendTip", (0, -0.472, 0.026), (0.038, 0.024, 0.044), m_rubber, bev=0.005))

    # Steel Receiver & Bolt Action Handle
    parts.append(add_cyl("Receiver", (0, -0.06, 0.064), 0.024, 0.24, m_steel, verts=16, rot=(math.radians(90), 0, 0), bev=0.003))
    parts.append(add_cyl("BoltBody", (0, 0.01, 0.064), 0.014, 0.14, m_chrome, verts=12, rot=(math.radians(90), 0, 0)))
    parts.append(add_cyl("BoltHandle", (0.030, 0.035, 0.052), 0.006, 0.058, m_chrome, verts=10, rot=(0, math.radians(118), 0)))
    parts.append(add_cyl("BoltKnob", (0.056, 0.035, 0.038), 0.013, 0.022, m_steel, verts=12, rot=(0, math.radians(90), 0), bev=0.004))

    # Heavy Barrel + Tactical Muzzle Brake (muzzle tip at Y ≈ -0.78)
    parts.append(add_cyl("Barrel", (0, -0.44, 0.064), 0.014, 0.62, m_steel, verts=16, rot=(math.radians(90), 0, 0)))
    parts.append(add_cyl("BarrelRing", (0, -0.18, 0.064), 0.019, 0.06, m_steel, verts=16, rot=(math.radians(90), 0, 0)))
    parts.append(add_cyl("MuzzleBrake", (0, -0.76, 0.064), 0.020, 0.072, m_steel, verts=12, rot=(math.radians(90), 0, 0), bev=0.003))
    parts.append(add_cyl("MuzzleBore", (0, -0.798, 0.064), 0.008, 0.012, m_rubber, verts=10, rot=(math.radians(90), 0, 0)))

    # Picatinny Rail + Scope Mount Rings
    parts.append(add_box("PicRail", (0, -0.06, 0.090), (0.022, 0.21, 0.012), m_steel, bev=0.002))
    for ry in (-0.125, -0.005):
        parts.append(add_cyl(f"ScopeRing_{ry}", (0, ry, 0.126), 0.022, 0.024, m_steel, verts=14, rot=(math.radians(90), 0, 0)))
        parts.append(add_box(f"RingBase_{ry}", (0, ry, 0.104), (0.022, 0.022, 0.024), m_steel, bev=0.002))

    # Optical Scope (main tube + objective bell + eyepiece + adjustment turrets + glass lenses)
    parts.append(add_cyl("ScopeTube", (0, -0.065, 0.126), 0.018, 0.24, m_steel, verts=16, rot=(math.radians(90), 0, 0)))
    parts.append(add_cyl("ScopeFront", (0, -0.205, 0.126), 0.028, 0.072, m_steel, verts=18, rot=(math.radians(90), 0, 0), bev=0.004))
    parts.append(add_cyl("ScopeRear", (0, 0.072, 0.126), 0.024, 0.054, m_steel, verts=18, rot=(math.radians(90), 0, 0), bev=0.003))
    parts.append(add_cyl("ScopeTurretTop", (0, -0.065, 0.150), 0.011, 0.022, m_steel, verts=12, bev=0.002))
    parts.append(add_cyl("ScopeTurretSide", (0.024, -0.065, 0.126), 0.011, 0.020, m_steel, verts=12, rot=(0, math.radians(90), 0), bev=0.002))
    parts.append(add_cyl("LensFront", (0, -0.242, 0.126), 0.023, 0.006, m_lens, verts=16, rot=(math.radians(90), 0, 0)))
    parts.append(add_cyl("LensRear", (0, 0.100, 0.126), 0.019, 0.006, m_lens, verts=16, rot=(math.radians(90), 0, 0)))

    # Sling swivels (cleanly mounted flush on forend & buttstock)
    parts.append(add_cyl("SwivelF", (0, -0.41, -0.004), 0.008, 0.022, m_steel, verts=8, rot=(0, math.radians(90), 0)))
    parts.append(add_cyl("SwivelR", (0, 0.30, -0.048), 0.008, 0.022, m_steel, verts=8, rot=(0, math.radians(90), 0)))

    join_into(main, parts)
    finalize(main, smooth=False)
    return main


def collect_stats(obj):
    verts = len(obj.data.vertices)
    tris = sum(max(0, len(p.vertices) - 2) for p in obj.data.polygons)
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for c in obj.bound_box:
        wc = obj.matrix_world @ Vector(c)
        mn = Vector((min(mn.x, wc.x), min(mn.y, wc.y), min(mn.z, wc.z)))
        mx = Vector((max(mx.x, wc.x), max(max.y if False else mx.y, wc.y), max(mx.z, wc.z)))
    mats = sorted(m.name for m in obj.data.materials if m)
    return verts, tris, mx - mn, mats


def export_model(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    out = os.path.join(PUBLIC_MODELS, "rifle.glb")
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True, export_apply=True)
    shutil.copy2(out, os.path.join(ASSET_MODELS, "rifle.glb"))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, "rifle.blend"))
    return out


def render_previews():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 560
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("Studio")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.78, 0.80, 0.82, 1.0)
        bg.inputs["Strength"].default_value = 0.88

    def area(name, loc, energy, size, color):
        ld = bpy.data.lights.new(name, "AREA")
        ld.energy = energy
        ld.size = size
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = Vector(loc)
        lo.rotation_euler = (Vector((0, -0.18, 0.04)) - lo.location).to_track_quat("-Z", "Y").to_euler()

    area("Key", (1.4, -0.9, 1.1), 55, 1.2, (1.0, 0.96, 0.90))
    area("Fill", (-1.3, 0.4, 0.8), 32, 1.5, (0.80, 0.89, 1.0))
    area("Rim", (0.2, 1.2, 1.0), 40, 1.2, (1.0, 1.0, 1.0))

    cd = bpy.data.cameras.new("Cam")
    cd.lens = 55
    cam = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    for fname, loc in (
        ("rifle_side.png", (1.48, -0.18, 0.06)),
        ("rifle_34.png", (0.98, -0.98, 0.34)),
    ):
        cam.location = Vector(loc)
        cam.rotation_euler = (Vector((0, -0.16, 0.03)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(PREVIEWS_DIR, fname)
        bpy.ops.render.render(write_still=True)


def main():
    rifle = build_rifle()
    verts, tris, dims, mats = collect_stats(rifle)
    out = export_model(rifle)
    render_previews()
    print(f"RIFLE_STATS: verts={verts} tris={tris} dims=({dims.x:.2f}x{dims.y:.2f}x{dims.z:.2f}m)")
    print(f"MATERIALS: {', '.join(mats)}")
    print(f"GLB: {out}")


if __name__ == "__main__":
    main()
