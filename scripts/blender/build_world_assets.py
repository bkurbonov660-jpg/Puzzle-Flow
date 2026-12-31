"""
Generate stylized low-poly world props for Ridgefall (headless Blender 4.x).

Exports GLBs to public/models/ (copied to assets/models/):
  - pine_tree.glb
  - broadleaf_tree.glb
  - rock_boulder.glb
  - wooden_cabin.glb
  - helipad.glb
  - watchtower.glb

And renders a showcase preview:
  - assets/previews/world_props_preview.png
"""

import math
import os
import shutil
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


def set_bsdf(bsdf, names, value):
    for n in names:
        if n in bsdf.inputs:
            bsdf.inputs[n].default_value = value
            return


def mat(name, color, roughness=0.72, metallic=0.0, emission=None, emission_strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        set_bsdf(bsdf, ["Base Color"], (*color, 1.0))
        set_bsdf(bsdf, ["Roughness"], roughness)
        set_bsdf(bsdf, ["Metallic"], metallic)
        if emission and emission_strength > 0:
            set_bsdf(bsdf, ["Emission Color", "Emission"], (*emission, 1.0))
            set_bsdf(bsdf, ["Emission Strength"], emission_strength)
    return m


def apply_tf(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)


def export_group(name, parts, root_loc=(0, 0, 0)):
    root = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(root)
    root.location = root_loc
    for p in parts:
        p.parent = root
    bpy.ops.object.select_all(action="DESELECT")
    root.select_set(True)
    for p in parts:
        p.select_set(True)
    out = os.path.join(PUBLIC_MODELS, f"{name}.glb")
    bpy.ops.export_scene.gltf(
        filepath=out,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
    )
    shutil.copy2(out, os.path.join(ASSET_MODELS, f"{name}.glb"))
    print(f"Exported {name}.glb ({len(parts)} parts)")
    return root


def build_pine_tree(offset=(0, 0, 0)):
    bark = mat("PineBark", (0.28, 0.17, 0.09), roughness=0.92)
    leaf_dark = mat("PineDark", (0.11, 0.31, 0.14), roughness=0.82)
    leaf_mid = mat("PineMid", (0.16, 0.42, 0.18), roughness=0.78)
    parts = []

    bpy.ops.mesh.primitive_cylinder_add(vertices=7, radius=0.22, depth=1.8, location=(0, 0, 0.9))
    trunk = bpy.context.active_object
    trunk.name = "PineTrunk"
    trunk.data.materials.append(bark)
    parts.append(trunk)

    tiers = [
        (1.65, 1.45, 2.0, leaf_dark, 0.0),
        (2.80, 1.16, 1.8, leaf_mid, 0.35),
        (3.85, 0.86, 1.6, leaf_dark, 0.70),
        (4.78, 0.56, 1.35, leaf_mid, 1.0),
    ]
    for i, (z, r, h, m, rot_z) in enumerate(tiers):
        bpy.ops.mesh.primitive_cone_add(
            vertices=7, radius1=r, radius2=0.06, depth=h, location=(0, 0, z), rotation=(0, 0, rot_z)
        )
        cone = bpy.context.active_object
        cone.name = f"PineTier_{i}"
        cone.data.materials.append(m)
        parts.append(cone)

    return export_group("pine_tree", parts, offset)


def build_broadleaf_tree(offset=(0, 0, 0)):
    bark = mat("OakBark", (0.33, 0.21, 0.11), roughness=0.9)
    foliage1 = mat("OakLeaf1", (0.28, 0.52, 0.15), roughness=0.78)
    foliage2 = mat("OakLeaf2", (0.40, 0.62, 0.18), roughness=0.75)
    parts = []

    bpy.ops.mesh.primitive_cylinder_add(vertices=7, radius=0.24, depth=2.3, location=(0, 0, 1.15))
    trunk = bpy.context.active_object
    trunk.name = "OakTrunk"
    trunk.data.materials.append(bark)
    parts.append(trunk)

    blobs = [
        ((0.0, 0.0, 3.05), (1.35, 1.25, 1.05), foliage1),
        ((0.85, 0.35, 2.75), (0.85, 0.80, 0.72), foliage2),
        ((-0.78, -0.30, 2.85), (0.90, 0.82, 0.75), foliage2),
        ((0.18, -0.75, 2.90), (0.76, 0.72, 0.65), foliage1),
        ((-0.2, 0.65, 3.45), (0.72, 0.68, 0.62), foliage2),
    ]
    for i, (loc, scl, m) in enumerate(blobs):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1.0, location=loc)
        b = bpy.context.active_object
        b.name = f"OakCrown_{i}"
        b.scale = scl
        apply_tf(b)
        b.data.materials.append(m)
        parts.append(b)

    return export_group("broadleaf_tree", parts, offset)


def build_rock_boulder(offset=(0, 0, 0)):
    rock1 = mat("RockMain", (0.44, 0.43, 0.40), roughness=0.92)
    rock2 = mat("RockDark", (0.34, 0.33, 0.31), roughness=0.95)
    moss = mat("RockMoss", (0.28, 0.45, 0.18), roughness=0.88)
    parts = []

    specs = [
        ((0.0, 0.0, 0.55), (1.15, 0.92, 0.68), (0.15, 0.25, 0.4), rock1),
        ((0.85, -0.38, 0.32), (0.62, 0.55, 0.42), (-0.1, 0.3, 1.1), rock2),
        ((-0.75, 0.35, 0.26), (0.50, 0.44, 0.34), (0.2, -0.15, 0.7), rock2),
        ((0.05, 0.02, 1.02), (0.62, 0.48, 0.14), (0.05, 0.1, 0.3), moss),
    ]
    for i, (loc, scl, rot, m) in enumerate(specs):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1.0, location=loc, rotation=rot)
        r = bpy.context.active_object
        r.name = f"Rock_{i}"
        r.scale = scl
        apply_tf(r)
        r.data.materials.append(m)
        parts.append(r)

    return export_group("rock_boulder", parts, offset)


def build_wooden_cabin(offset=(0, 0, 0)):
    wood_wall = mat("CabinWall", (0.56, 0.36, 0.20), roughness=0.86)
    wood_dark = mat("CabinDark", (0.28, 0.17, 0.09), roughness=0.90)
    roof_mat = mat("CabinRoof", (0.68, 0.24, 0.16), roughness=0.72)
    stone = mat("CabinStone", (0.45, 0.44, 0.42), roughness=0.95)
    win = mat("CabinWindow", (1.0, 0.85, 0.45), roughness=0.2, emission=(1.0, 0.78, 0.32), emission_strength=2.2)
    parts = []

    def cube(name, loc, scl, m, rot=(0, 0, 0)):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
        o = bpy.context.active_object
        o.name = name
        o.scale = scl
        apply_tf(o)
        o.data.materials.append(m)
        parts.append(o)
        return o

    # Stone foundation & porch
    cube("Foundation", (0, 0, 0.22), (4.6, 4.2, 0.44), stone)
    cube("PorchDeck", (0, -2.55, 0.20), (4.6, 1.3, 0.32), wood_dark)

    # Main log walls
    cube("CabinBody", (0, 0, 1.65), (4.1, 3.6, 2.5), wood_wall)

    # Porch posts
    for sx in (-1.95, 1.95):
        cube(f"PorchPost_{sx}", (sx, -3.02, 1.45), (0.22, 0.22, 2.35), wood_dark)

    # Gable roof slopes
    cube("Roof_L", (-1.35, -0.30, 3.35), (3.15, 5.4, 0.24), roof_mat, (0, math.radians(-30), 0))
    cube("Roof_R", (1.35, -0.30, 3.35), (3.15, 5.4, 0.24), roof_mat, (0, math.radians(30), 0))
    cube("RoofRidge", (0, -0.30, 4.12), (0.36, 5.5, 0.24), wood_dark)

    # Gable triangles (filled cleanly with rotated wedges/blocks)
    bpy.ops.mesh.primitive_cylinder_add(vertices=3, radius=1.95, depth=3.95, location=(0, 0, 3.15), rotation=(math.radians(90), 0, 0))
    gable = bpy.context.active_object
    gable.name = "CabinGable"
    gable.scale = (1.08, 0.56, 1.0)
    apply_tf(gable)
    gable.data.materials.append(wood_wall)
    parts.append(gable)

    # Door & warm glowing windows
    cube("Door", (0, -1.83, 1.25), (0.95, 0.12, 1.75), wood_dark)
    cube("Win_FrontL", (-1.22, -1.82, 1.65), (0.78, 0.10, 0.78), win)
    cube("Win_FrontR", (1.22, -1.82, 1.65), (0.78, 0.10, 0.78), win)
    cube("Win_SideL", (-2.07, 0.0, 1.65), (0.10, 0.95, 0.78), win)
    cube("Win_SideR", (2.07, 0.0, 1.65), (0.10, 0.95, 0.78), win)

    # Chimney
    cube("Chimney", (1.25, 0.95, 3.85), (0.68, 0.68, 2.1), stone)

    return export_group("wooden_cabin", parts, offset)


def build_helipad(offset=(0, 0, 0)):
    concrete = mat("PadConcrete", (0.30, 0.33, 0.36), roughness=0.88)
    edge = mat("PadEdge", (0.18, 0.20, 0.23), roughness=0.82)
    yellow = mat("PadYellow", (0.96, 0.78, 0.14), roughness=0.55)
    beacon = mat("PadBeacon", (1.0, 0.55, 0.1), roughness=0.2, emission=(1.0, 0.52, 0.08), emission_strength=4.5)
    parts = []

    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=5.6, depth=0.35, location=(0, 0, 0.175))
    base = bpy.context.active_object
    base.name = "HelipadBase"
    base.data.materials.append(edge)
    parts.append(base)

    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=4.9, depth=0.14, location=(0, 0, 0.38))
    top = bpy.context.active_object
    top.name = "HelipadDeck"
    top.data.materials.append(concrete)
    parts.append(top)

    # Painted yellow H
    def bar(name, loc, scl):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
        o = bpy.context.active_object
        o.name = name
        o.scale = scl
        apply_tf(o)
        o.data.materials.append(yellow)
        parts.append(o)

    bar("H_Left", (-1.15, 0, 0.46), (0.48, 3.6, 0.04))
    bar("H_Right", (1.15, 0, 0.46), (0.48, 3.6, 0.04))
    bar("H_Mid", (0, 0, 0.468), (1.84, 0.48, 0.04))

    # Yellow ring segments
    bpy.ops.mesh.primitive_torus_add(
        major_segments=24, minor_segments=6, major_radius=3.6, minor_radius=0.12, location=(0, 0, 0.46)
    )
    ring = bpy.context.active_object
    ring.name = "HelipadRing"
    ring.scale = (1, 1, 0.25)
    apply_tf(ring)
    ring.data.materials.append(yellow)
    parts.append(ring)

    # 8 perimeter beacon lights
    for i in range(8):
        ang = i * (math.pi / 4.0) + math.pi / 8.0
        bx = math.cos(ang) * 5.05
        by = math.sin(ang) * 5.05
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.18, location=(bx, by, 0.48))
        b = bpy.context.active_object
        b.name = f"Beacon_{i}"
        b.data.materials.append(beacon)
        parts.append(b)

    return export_group("helipad", parts, offset)


def build_watchtower(offset=(0, 0, 0)):
    wood = mat("TowerWood", (0.48, 0.30, 0.16), roughness=0.88)
    wood_dark = mat("TowerDark", (0.26, 0.16, 0.09), roughness=0.92)
    roof = mat("TowerRoof", (0.72, 0.36, 0.14), roughness=0.72)
    glass = mat("TowerGlass", (0.55, 0.80, 0.92), roughness=0.18, metallic=0.1)
    parts = []

    def cube(name, loc, scl, m):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
        o = bpy.context.active_object
        o.name = name
        o.scale = scl
        apply_tf(o)
        o.data.materials.append(m)
        parts.append(o)

    # 4 tall stilt legs
    for sx in (-1.35, 1.35):
        for sy in (-1.35, 1.35):
            cube(f"Leg_{sx}_{sy}", (sx, sy, 3.6), (0.28, 0.28, 7.2), wood_dark)

    # Platform
    cube("Platform", (0, 0, 6.2), (3.8, 3.8, 0.28), wood)
    cube("Rail_F", (0, -1.78, 6.95), (3.7, 0.16, 0.16), wood_dark)
    cube("Rail_B", (0, 1.78, 6.95), (3.7, 0.16, 0.16), wood_dark)
    cube("Rail_L", (-1.78, 0, 6.95), (0.16, 3.7, 0.16), wood_dark)
    cube("Rail_R", (1.78, 0, 6.95), (0.16, 3.7, 0.16), wood_dark)

    # Glass lookout cab
    cube("CabWalls", (0, 0, 7.45), (2.7, 2.7, 2.2), wood)
    cube("CabGlass", (0, 0, 7.75), (2.82, 2.82, 1.05), glass)

    # Pyramid roof
    bpy.ops.mesh.primitive_cone_add(
        vertices=4, radius1=2.95, radius2=0.12, depth=1.65, location=(0, 0, 9.38), rotation=(0, 0, math.radians(45))
    )
    rf = bpy.context.active_object
    rf.name = "TowerRoof"
    rf.data.materials.append(roof)
    parts.append(rf)

    # Cross braces
    cube("Brace1", (0, -1.35, 3.2), (2.6, 0.14, 0.18), wood)
    cube("Brace2", (0, 1.35, 3.2), (2.6, 0.14, 0.18), wood)

    return export_group("watchtower", parts, offset)


def render_showcase():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 40
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 1120
    scene.render.resolution_y = 700
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("WorldDay")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.48, 0.72, 0.94, 1.0)
        bg.inputs["Strength"].default_value = 0.95

    bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, 0))
    floor = bpy.context.active_object
    floor.data.materials.append(mat("GrassFloor", (0.34, 0.56, 0.24), roughness=0.9))

    sun_data = bpy.data.lights.new("Sun", type="SUN")
    sun_data.energy = 3.2
    sun_data.color = (1.0, 0.94, 0.82)
    sun = bpy.data.objects.new("Sun", sun_data)
    bpy.context.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(48), math.radians(15), math.radians(38))

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 38
    cam = bpy.data.objects.new("Cam", cam_data)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector((14.0, -21.0, 10.5))
    direction = Vector((0.5, 0.0, 2.5)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    out = os.path.join(PREVIEWS_DIR, "world_props_preview.png")
    scene.render.filepath = out
    bpy.ops.render.render(write_still=True)
    print(f"Rendered {out}")


def main():
    clear_scene()
    build_pine_tree(offset=(-7.5, -2.0, 0))
    build_broadleaf_tree(offset=(-4.0, 2.5, 0))
    build_rock_boulder(offset=(-5.5, -5.0, 0))
    build_wooden_cabin(offset=(0.5, 0.0, 0))
    build_watchtower(offset=(7.2, 2.2, 0))
    build_helipad(offset=(1.5, -8.5, 0))
    render_showcase()


if __name__ == "__main__":
    main()
