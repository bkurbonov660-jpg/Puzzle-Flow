"""
Generate a stylized game-ready Puzzle-Flow node/tile prop in headless Blender.

Exports:
  - assets/models/flow_node.blend
  - assets/models/flow_node.glb
  - assets/previews/flow_node_hero.png
  - assets/previews/flow_node_iso.png

Usage:
  blender --background --python scripts/blender/create_flow_node.py
"""

import math
import os
import bpy
from mathutils import Vector

# Resolve repository root from script location (scripts/blender/create_flow_node.py)
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
MODELS_DIR = os.path.join(REPO_ROOT, "assets", "models")
PREVIEWS_DIR = os.path.join(REPO_ROOT, "assets", "previews")

os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(PREVIEWS_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_bsdf_input(bsdf, names, value):
    for name in names:
        if name in bsdf.inputs:
            bsdf.inputs[name].default_value = value
            return


def make_material(name, base_color, roughness=0.4, metallic=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        set_bsdf_input(bsdf, ["Base Color"], (*base_color, 1.0))
        set_bsdf_input(bsdf, ["Roughness"], roughness)
        set_bsdf_input(bsdf, ["Metallic"], metallic)
        if emission is not None and emission_strength > 0.0:
            set_bsdf_input(bsdf, ["Emission Color", "Emission"], (*emission, 1.0))
            set_bsdf_input(bsdf, ["Emission Strength"], emission_strength)
    return mat


def apply_transforms(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)


def bevel_object(obj, width=0.04, segments=2):
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(30)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def build_flow_node():
    # Materials
    mat_base = make_material("TileBase", (0.14, 0.17, 0.24), roughness=0.45, metallic=0.25)
    mat_trim = make_material("TileTrim", (0.28, 0.34, 0.45), roughness=0.32, metallic=0.65)
    mat_glow_cyan = make_material(
        "FlowCyan",
        (0.08, 0.85, 1.0),
        roughness=0.18,
        metallic=0.1,
        emission=(0.08, 0.9, 1.0),
        emission_strength=3.2,
    )
    mat_core = make_material(
        "EnergyCore",
        (0.2, 0.95, 1.0),
        roughness=0.1,
        metallic=0.05,
        emission=(0.15, 0.92, 1.0),
        emission_strength=5.0,
    )
    mat_accent = make_material(
        "AccentRing",
        (0.95, 0.65, 0.18),
        roughness=0.28,
        metallic=0.82,
    )

    parts = []

    # 1. Beveled octagonal-ish / chamfered base tile resting on Z = 0
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 0.14))
    base = bpy.context.active_object
    base.name = "FlowTile_Base"
    base.scale = (1.9, 1.9, 0.28)
    apply_transforms(base)
    bevel_object(base, width=0.12, segments=2)
    base.data.materials.append(mat_base)
    parts.append(base)

    # 2. Inner raised deck
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 0.30))
    deck = bpy.context.active_object
    deck.name = "FlowTile_Deck"
    deck.scale = (1.42, 1.42, 0.10)
    apply_transforms(deck)
    bevel_object(deck, width=0.06, segments=2)
    deck.data.materials.append(mat_trim)
    parts.append(deck)

    # 3. Four glowing flow conduit bars pointing along +X, -X, +Y, -Y
    conduit_specs = [
        ("Conduit_PX", (0.58, 0.0, 0.33), (0.64, 0.20, 0.07)),
        ("Conduit_NX", (-0.58, 0.0, 0.33), (0.64, 0.20, 0.07)),
        ("Conduit_PY", (0.0, 0.58, 0.33), (0.20, 0.64, 0.07)),
        ("Conduit_NY", (0.0, -0.58, 0.33), (0.20, 0.64, 0.07)),
    ]
    for name, loc, scl in conduit_specs:
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
        bar = bpy.context.active_object
        bar.name = name
        bar.scale = scl
        apply_transforms(bar)
        bevel_object(bar, width=0.02, segments=1)
        bar.data.materials.append(mat_glow_cyan)
        parts.append(bar)

    # 4. Central socket ring (metallic pedestal)
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.46, depth=0.16, location=(0.0, 0.0, 0.40))
    socket = bpy.context.active_object
    socket.name = "Node_Socket"
    bevel_object(socket, width=0.03, segments=1)
    socket.data.materials.append(mat_accent)
    parts.append(socket)

    # 5. Four corner pins for tactile puzzle-tile silhouette
    pin_offsets = [(-0.74, -0.74), (0.74, -0.74), (-0.74, 0.74), (0.74, 0.74)]
    for i, (px, py) in enumerate(pin_offsets):
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.10, depth=0.09, location=(px, py, 0.30))
        pin = bpy.context.active_object
        pin.name = f"Corner_Pin_{i + 1}"
        bevel_object(pin, width=0.015, segments=1)
        pin.data.materials.append(mat_accent)
        parts.append(pin)

    # 6. Stylized floating crystal/energy core
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.34, location=(0.0, 0.0, 0.92))
    core = bpy.context.active_object
    core.name = "Node_EnergyCore"
    core.scale = (0.92, 0.92, 1.18)
    apply_transforms(core)
    core.data.materials.append(mat_core)
    parts.append(core)

    # 7. Orbiting angled energy halo ring
    bpy.ops.mesh.primitive_torus_add(
        major_segments=24,
        minor_segments=8,
        major_radius=0.52,
        minor_radius=0.035,
        location=(0.0, 0.0, 0.92),
        rotation=(math.radians(62), math.radians(18), 0.0),
    )
    halo = bpy.context.active_object
    halo.name = "Node_HaloRing"
    apply_transforms(halo)
    halo.data.materials.append(mat_glow_cyan)
    parts.append(halo)

    # Keep meshes parented cleanly under an empty root at world origin (0, 0, 0)
    root = bpy.data.objects.new("FlowNode_Root", None)
    bpy.context.collection.objects.link(root)
    for obj in parts:
        obj.parent = root

    return root, parts


def setup_studio_for_render():
    scene = bpy.context.scene

    # Use Cycles CPU for reliable headless rendering without a GPU/display
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = False

    scene.render.resolution_x = 960
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"

    # Subtle dark slate background so glowing conduits stand out clearly
    world = bpy.data.worlds.new("PreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.045, 0.055, 0.085, 1.0)
        bg.inputs["Strength"].default_value = 1.0

    # Ground plane (excluded from .glb export)
    bpy.ops.mesh.primitive_plane_add(size=14.0, location=(0.0, 0.0, 0.0))
    floor = bpy.context.active_object
    floor.name = "_PreviewFloor"
    floor.data.materials.append(make_material("FloorMat", (0.06, 0.075, 0.11), roughness=0.65, metallic=0.05))

    # Three-point lighting
    def add_area_light(name, location, energy, size, color):
        light_data = bpy.data.lights.new(name=name, type="AREA")
        light_data.energy = energy
        light_data.size = size
        light_data.color = color
        light_obj = bpy.data.objects.new(name=name, object_data=light_data)
        bpy.context.collection.objects.link(light_obj)
        light_obj.location = location
        direction = Vector((0.0, 0.0, 0.55)) - light_obj.location
        light_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        return light_obj

    key = add_area_light("_KeyLight", (3.2, -3.0, 3.8), 180.0, 2.2, (1.0, 0.96, 0.90))
    fill = add_area_light("_FillLight", (-3.5, -1.8, 2.2), 70.0, 2.6, (0.68, 0.85, 1.0))
    rim = add_area_light("_RimLight", (-1.5, 3.4, 2.8), 110.0, 1.8, (0.55, 0.92, 1.0))

    # Camera helper
    cam_data = bpy.data.cameras.new("_PreviewCam")
    cam_data.lens = 45
    cam_obj = bpy.data.objects.new("_PreviewCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    return cam_obj, [floor, key, fill, rim, cam_obj]


def aim_camera(cam_obj, location, target=(0.0, 0.0, 0.55)):
    cam_obj.location = Vector(location)
    direction = Vector(target) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def main():
    clear_scene()
    root, asset_parts = build_flow_node()

    # Export clean game-ready GLB before adding preview-only floor/lights/camera
    glb_path = os.path.join(MODELS_DIR, "flow_node.glb")
    bpy.ops.object.select_all(action="DESELECT")
    root.select_set(True)
    for obj in asset_parts:
        obj.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
    )

    # Save source .blend (with preview studio included for convenient reopening)
    cam_obj, _ = setup_studio_for_render()
    blend_path = os.path.join(MODELS_DIR, "flow_node.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    # Render Hero 3/4 view
    hero_path = os.path.join(PREVIEWS_DIR, "flow_node_hero.png")
    aim_camera(cam_obj, (3.1, -3.1, 2.15), target=(0.0, 0.0, 0.58))
    bpy.context.scene.render.filepath = hero_path
    bpy.ops.render.render(write_still=True)

    # Render elevated Isometric/Top-3/4 view
    iso_path = os.path.join(PREVIEWS_DIR, "flow_node_iso.png")
    aim_camera(cam_obj, (2.6, 2.6, 3.2), target=(0.0, 0.0, 0.45))
    bpy.context.scene.render.filepath = iso_path
    bpy.ops.render.render(write_still=True)

    # Print quick mesh summary
    total_verts = sum(len(obj.data.vertices) for obj in asset_parts if obj.type == "MESH")
    total_faces = sum(len(obj.data.polygons) for obj in asset_parts if obj.type == "MESH")
    print(f"DONE: verts={total_verts}, faces={total_faces}")
    print(f"GLB: {glb_path}")
    print(f"BLEND: {blend_path}")
    print(f"HERO: {hero_path}")
    print(f"ISO: {iso_path}")


if __name__ == "__main__":
    main()
