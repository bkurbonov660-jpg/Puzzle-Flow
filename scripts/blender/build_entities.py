"""
Generate hero character, off-road 4x4 SUV, and explorer helicopter for Ridgefall.

Exports GLBs to public/models/ (copied to assets/models/):
  - character.glb   (articulated parts: Head, Torso, Arm_L, Arm_R, Leg_L, Leg_R)
  - car_suv.glb     (separate wheels: Wheel_FL, Wheel_FR, Wheel_RL, Wheel_RR)
  - helicopter.glb  (separate rotors: MainRotor, TailRotor)

Renders individual studio previews:
  - assets/previews/character_preview.png
  - assets/previews/car_suv_preview.png
  - assets/previews/helicopter_preview.png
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


def mat(name, color, roughness=0.5, metallic=0.0, emission=None, emission_strength=0.0):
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


def bevel(obj, width=0.03, segments=1):
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(32)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def add_box(name, loc, scl, m, rot=(0, 0, 0), bev=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = scl
    apply_tf(o)
    if bev > 0:
        bevel(o, bev, 1)
    o.data.materials.append(m)
    return o


def set_origin_world(obj, point):
    bpy.context.scene.cursor.location = point
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")


def parent_keep(child, parent):
    """Parent child to parent while preserving child's exact world position."""
    bpy.context.view_layer.update()
    child.parent = parent
    child.matrix_parent_inverse = parent.matrix_world.inverted()


def export_model(name, root):
    bpy.ops.object.select_all(action="DESELECT")

    def select_tree(o):
        o.select_set(True)
        for c in o.children:
            select_tree(c)

    select_tree(root)
    out = os.path.join(PUBLIC_MODELS, f"{name}.glb")
    bpy.ops.export_scene.gltf(
        filepath=out,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
    )
    shutil.copy2(out, os.path.join(ASSET_MODELS, f"{name}.glb"))
    print(f"Exported {name}.glb")


def render_preview(filename, cam_loc, target, sky_color=(0.50, 0.72, 0.94), floor_color=(0.24, 0.28, 0.34)):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 40
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 960
    scene.render.resolution_y = 680
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("Studio")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (*sky_color, 1.0)
        bg.inputs["Strength"].default_value = 0.85

    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, 0))
    floor = bpy.context.active_object
    floor.data.materials.append(mat("Floor", floor_color, roughness=0.72))

    def area(name, loc, energy, size, color):
        ld = bpy.data.lights.new(name, "AREA")
        ld.energy = energy
        ld.size = size
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = Vector(loc)
        lo.rotation_euler = (Vector(target) - lo.location).to_track_quat("-Z", "Y").to_euler()

    area("Key", (5.5, -6.0, 6.2), 340, 3.2, (1.0, 0.95, 0.86))
    area("Fill", (-5.2, -3.0, 3.6), 140, 3.6, (0.72, 0.86, 1.0))
    area("Rim", (-2.0, 6.0, 4.5), 180, 2.8, (0.92, 0.96, 1.0))

    cd = bpy.data.cameras.new("Cam")
    cd.lens = 42
    cam = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector(cam_loc)
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()

    out = os.path.join(PREVIEWS_DIR, filename)
    scene.render.filepath = out
    bpy.ops.render.render(write_still=True)
    print(f"Rendered {out}")


def build_character():
    clear_scene()
    skin = mat("Skin", (0.92, 0.72, 0.56), roughness=0.68)
    jacket = mat("Jacket", (0.14, 0.56, 0.62), roughness=0.62)
    accent = mat("JacketAccent", (0.95, 0.45, 0.12), roughness=0.52)
    pants = mat("Pants", (0.20, 0.24, 0.30), roughness=0.78)
    boots = mat("Boots", (0.22, 0.14, 0.08), roughness=0.82)
    cap_mat = mat("Cap", (0.95, 0.42, 0.10), roughness=0.55)
    eye_mat = mat("Eyes", (0.08, 0.10, 0.14), roughness=0.25)

    root = bpy.data.objects.new("Character_Root", None)
    bpy.context.collection.objects.link(root)

    # Torso (front faces -Y in Blender -> +Z in Three.js)
    torso = add_box("Torso", (0, 0, 1.08), (0.50, 0.30, 0.58), jacket, bev=0.04)
    belt = add_box("Belt", (0, 0, 0.82), (0.52, 0.32, 0.09), boots, bev=0.01)
    pack = add_box("Backpack", (0, 0.24, 1.12), (0.38, 0.20, 0.44), accent, bev=0.04)
    stripe = add_box("ChestStripe", (0, -0.155, 1.15), (0.44, 0.03, 0.10), accent)
    for c in (belt, pack, stripe):
        parent_keep(c, torso)
    parent_keep(torso, root)

    # Head with cap & eyes facing -Y (becomes +Z in Three.js)
    head = add_box("Head", (0, 0, 1.56), (0.38, 0.36, 0.38), skin, bev=0.06)
    cap = add_box("CapTop", (0, 0.01, 1.76), (0.41, 0.39, 0.14), cap_mat, bev=0.03)
    visor = add_box("CapVisor", (0, -0.22, 1.71), (0.34, 0.18, 0.05), cap_mat, bev=0.01)
    eye_l = add_box("Eye_L", (-0.09, -0.185, 1.57), (0.06, 0.03, 0.07), eye_mat)
    eye_r = add_box("Eye_R", (0.09, -0.185, 1.57), (0.06, 0.03, 0.07), eye_mat)
    for c in (cap, visor, eye_l, eye_r):
        parent_keep(c, head)
    parent_keep(head, root)

    # Arms pivoted at shoulders
    for side, sx in (("L", -0.35), ("R", 0.35)):
        arm = add_box(f"Arm_{side}", (sx, 0, 1.07), (0.17, 0.18, 0.50), jacket, bev=0.03)
        hand = add_box(f"Hand_{side}", (sx, 0, 0.78), (0.14, 0.14, 0.14), skin, bev=0.025)
        parent_keep(hand, arm)
        set_origin_world(arm, (sx, 0, 1.29))
        parent_keep(arm, root)

    # Legs pivoted at hips
    for side, sx in (("L", -0.14), ("R", 0.14)):
        leg = add_box(f"Leg_{side}", (sx, 0, 0.46), (0.20, 0.22, 0.62), pants, bev=0.03)
        boot = add_box(f"Boot_{side}", (sx, -0.05, 0.10), (0.22, 0.32, 0.20), boots, bev=0.03)
        parent_keep(boot, leg)
        set_origin_world(leg, (sx, 0, 0.76))
        parent_keep(leg, root)

    export_model("character", root)
    render_preview("character_preview.png", (1.9, -2.6, 1.85), (0, 0, 0.98), sky_color=(0.45, 0.68, 0.88))


def build_car_suv():
    clear_scene()
    # Vibrant orange off-road 4x4 SUV matching Ridgefall icon!
    body_orange = mat("SUV_Orange", (0.95, 0.34, 0.06), roughness=0.34, metallic=0.18)
    trim_dark = mat("SUV_Trim", (0.14, 0.15, 0.18), roughness=0.72, metallic=0.22)
    tire_mat = mat("SUV_Tire", (0.09, 0.09, 0.10), roughness=0.92)
    rim_mat = mat("SUV_Rim", (0.58, 0.60, 0.64), roughness=0.32, metallic=0.82)
    glass = mat("SUV_Glass", (0.16, 0.26, 0.36), roughness=0.12, metallic=0.25)
    headlight = mat("SUV_Headlight", (1.0, 0.96, 0.80), roughness=0.1, emission=(1.0, 0.92, 0.70), emission_strength=4.0)
    taillight = mat("SUV_Taillight", (0.95, 0.12, 0.08), roughness=0.15, emission=(1.0, 0.14, 0.08), emission_strength=3.0)

    root = bpy.data.objects.new("SUV_Root", None)
    bpy.context.collection.objects.link(root)

    # Forward faces -Y in Blender (= +Z in Three.js)
    chassis = add_box("SUV_Chassis", (0, 0.0, 0.82), (1.96, 4.30, 0.72), body_orange, bev=0.06)
    hood = add_box("SUV_Hood", (0, -1.32, 1.21), (1.76, 1.50, 0.14), body_orange, bev=0.04)
    cabin = add_box("SUV_Cabin", (0, 0.56, 1.58), (1.80, 2.55, 0.90), body_orange, bev=0.06)
    for p in (chassis, hood, cabin):
        parent_keep(p, root)

    # Flush windshield & windows
    windshield = add_box("SUV_Windshield", (0, -0.71, 1.60), (1.60, 0.08, 0.64), glass)
    side_glass = add_box("SUV_SideGlass", (0, 0.58, 1.60), (1.84, 2.15, 0.56), glass)
    rear_glass = add_box("SUV_RearGlass", (0, 1.85, 1.60), (1.52, 0.08, 0.56), glass)
    for g in (windshield, side_glass, rear_glass):
        parent_keep(g, root)

    # Dark bumpers, bull bar, grille
    f_bumper = add_box("FrontBumper", (0, -2.24, 0.56), (2.06, 0.30, 0.28), trim_dark, bev=0.03)
    r_bumper = add_box("RearBumper", (0, 2.24, 0.56), (2.04, 0.26, 0.26), trim_dark, bev=0.03)
    grille = add_box("Grille", (0, -2.16, 0.92), (1.18, 0.08, 0.42), trim_dark, bev=0.02)
    bull_l = add_box("BullBar_L", (-0.52, -2.36, 0.90), (0.09, 0.12, 0.52), trim_dark)
    bull_r = add_box("BullBar_R", (0.52, -2.36, 0.90), (0.09, 0.12, 0.52), trim_dark)
    bull_t = add_box("BullBar_Top", (0, -2.36, 1.14), (1.14, 0.10, 0.09), trim_dark)
    for p in (f_bumper, r_bumper, grille, bull_l, bull_r, bull_t):
        parent_keep(p, root)

    # Clean fender flares positioned right above wheel arches
    for sx in (-1.01, 1.01):
        for sy in (-1.35, 1.35):
            flare = add_box(f"Flare_{sx}_{sy}", (sx, sy, 1.03), (0.20, 1.06, 0.14), trim_dark, bev=0.02)
            parent_keep(flare, root)

    # Roof rack
    rack_l = add_box("Rack_L", (-0.78, 0.62, 2.10), (0.08, 2.10, 0.10), trim_dark)
    rack_r = add_box("Rack_R", (0.78, 0.62, 2.10), (0.08, 2.10, 0.10), trim_dark)
    for ry in (-0.30, 0.30, 0.90, 1.50):
        cross = add_box(f"RackCross_{ry}", (0, ry, 2.10), (1.64, 0.08, 0.06), trim_dark)
        parent_keep(cross, root)
    parent_keep(rack_l, root)
    parent_keep(rack_r, root)

    # Headlights & taillights
    for sx in (-0.74, 0.74):
        hl = add_box(f"Headlight_{sx}", (sx, -2.16, 0.94), (0.28, 0.08, 0.22), headlight, bev=0.02)
        tl = add_box(f"Taillight_{sx}", (sx, 2.16, 0.94), (0.24, 0.08, 0.30), taillight, bev=0.02)
        parent_keep(hl, root)
        parent_keep(tl, root)

    # Spare wheel on rear gate
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.46, depth=0.30, location=(0, 2.30, 1.12), rotation=(math.radians(90), 0, 0))
    spare = bpy.context.active_object
    spare.name = "SpareTire"
    spare.data.materials.append(tire_mat)
    parent_keep(spare, root)

    # 4 separate wheels (pivoted at axle center for spinning & steering!)
    wheel_specs = [
        ("Wheel_FL", (-1.04, -1.35, 0.48)),
        ("Wheel_FR", (1.04, -1.35, 0.48)),
        ("Wheel_RL", (-1.04, 1.35, 0.48)),
        ("Wheel_RR", (1.04, 1.35, 0.48)),
    ]
    for wname, wloc in wheel_specs:
        w_empty = bpy.data.objects.new(wname, None)
        bpy.context.collection.objects.link(w_empty)
        w_empty.location = wloc
        parent_keep(w_empty, root)

        bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.48, depth=0.36, location=wloc, rotation=(0, math.radians(90), 0))
        tire = bpy.context.active_object
        tire.name = f"{wname}_Tire"
        bevel(tire, 0.03, 1)
        tire.data.materials.append(tire_mat)
        parent_keep(tire, w_empty)

        bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.26, depth=0.38, location=wloc, rotation=(0, math.radians(90), 0))
        rim = bpy.context.active_object
        rim.name = f"{wname}_Rim"
        rim.data.materials.append(rim_mat)
        parent_keep(rim, w_empty)

    export_model("car_suv", root)
    render_preview("car_suv_preview.png", (4.6, -5.4, 2.5), (0, 0.0, 0.98), sky_color=(0.56, 0.74, 0.90), floor_color=(0.30, 0.31, 0.30))


def build_helicopter():
    clear_scene()
    yellow = mat("Heli_Yellow", (0.98, 0.72, 0.10), roughness=0.30, metallic=0.18)
    slate = mat("Heli_Slate", (0.24, 0.28, 0.34), roughness=0.44, metallic=0.42)
    glass = mat("Heli_Glass", (0.14, 0.26, 0.38), roughness=0.10, metallic=0.32)
    metal = mat("Heli_Metal", (0.45, 0.48, 0.52), roughness=0.35, metallic=0.80)
    beacon = mat("Heli_Beacon", (1.0, 0.18, 0.08), roughness=0.1, emission=(1.0, 0.16, 0.06), emission_strength=4.5)

    root = bpy.data.objects.new("Heli_Root", None)
    bpy.context.collection.objects.link(root)

    # Main fuselage
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1.0, location=(0, -0.25, 1.55))
    body = bpy.context.active_object
    body.name = "Heli_Fuselage"
    body.scale = (1.12, 2.15, 0.98)
    apply_tf(body)
    body.data.materials.append(yellow)
    parent_keep(body, root)

    # Clean protruding cockpit glass canopy (zero z-fighting)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1.0, location=(0, -1.48, 1.72))
    cockpit = bpy.context.active_object
    cockpit.name = "Heli_Cockpit"
    cockpit.scale = (0.86, 1.02, 0.64)
    apply_tf(cockpit)
    cockpit.data.materials.append(glass)
    parent_keep(cockpit, root)

    # Engine cowling on roof
    cowling = add_box("Heli_Engine", (0, 0.20, 2.48), (0.96, 1.75, 0.52), slate, bev=0.08)
    parent_keep(cowling, root)

    # Tail boom
    boom = add_box("Heli_TailBoom", (0, 2.85, 1.75), (0.38, 3.60, 0.42), slate, rot=(math.radians(4), 0, 0), bev=0.05)
    parent_keep(boom, root)

    # Vertical tail fin
    fin = add_box("Heli_TailFin", (0, 4.48, 2.15), (0.14, 0.78, 1.38), yellow, rot=(math.radians(-22), 0, 0), bev=0.03)
    parent_keep(fin, root)

    # Horizontal stabilizer
    stab = add_box("Heli_Stab", (0, 3.92, 1.78), (1.75, 0.44, 0.10), yellow, bev=0.02)
    parent_keep(stab, root)

    # Beacon light on top of tail fin
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.11, location=(0, 4.65, 2.82))
    bcn = bpy.context.active_object
    bcn.name = "Heli_Beacon"
    bcn.data.materials.append(beacon)
    parent_keep(bcn, root)

    # Landing skids with seamlessly connected curved tips
    for sx in (-1.05, 1.05):
        skid = add_box(f"Skid_{sx}", (sx, -0.30, 0.14), (0.14, 3.85, 0.14), slate, bev=0.03)
        skid_tip = add_box(f"SkidTip_{sx}", (sx, -2.28, 0.28), (0.14, 0.46, 0.14), slate, rot=(math.radians(36), 0, 0), bev=0.02)
        strut_f = add_box(f"StrutF_{sx}", (sx * 0.80, -1.05, 0.56), (0.10, 0.12, 0.92), metal, rot=(0, math.radians(-22 if sx > 0 else 22), 0))
        strut_r = add_box(f"StrutR_{sx}", (sx * 0.80, 0.45, 0.56), (0.10, 0.12, 0.92), metal, rot=(0, math.radians(-22 if sx > 0 else 22), 0))
        for p in (skid, skid_tip, strut_f, strut_r):
            parent_keep(p, root)

    # Main Rotor (separate group pivoted at mast center for clean spin!)
    main_rotor = bpy.data.objects.new("MainRotor", None)
    bpy.context.collection.objects.link(main_rotor)
    main_rotor.location = (0, 0.05, 2.95)
    parent_keep(main_rotor, root)

    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.14, depth=0.45, location=(0, 0.05, 2.82))
    mast = bpy.context.active_object
    mast.name = "RotorMast"
    mast.data.materials.append(metal)
    parent_keep(mast, main_rotor)

    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.22, depth=0.16, location=(0, 0.05, 3.00))
    hub = bpy.context.active_object
    hub.name = "RotorHub"
    hub.data.materials.append(yellow)
    parent_keep(hub, main_rotor)

    for i in range(4):
        ang = i * (math.pi / 2.0) + math.radians(18)
        bx = math.cos(ang) * 2.15
        by = 0.05 + math.sin(ang) * 2.15
        blade = add_box(f"MainBlade_{i}", (bx, by, 3.00), (4.20, 0.24, 0.05), slate, rot=(0, 0, ang), bev=0.01)
        parent_keep(blade, main_rotor)

    # Tail Rotor (clean offset blades, zero z-fighting!)
    tail_rotor = bpy.data.objects.new("TailRotor", None)
    bpy.context.collection.objects.link(tail_rotor)
    tail_rotor.location = (0.28, 4.52, 2.24)
    parent_keep(tail_rotor, root)

    tb1 = add_box("TailBlade_0", (0.28, 4.52, 2.24), (0.04, 1.15, 0.14), yellow, bev=0.01)
    tb2 = add_box("TailBlade_1", (0.31, 4.52, 2.24), (0.04, 0.14, 1.15), yellow, bev=0.01)
    parent_keep(tb1, tail_rotor)
    parent_keep(tb2, tail_rotor)

    export_model("helicopter", root)
    render_preview("helicopter_preview.png", (6.8, -6.2, 3.2), (0, 0.85, 1.75), sky_color=(0.46, 0.70, 0.94), floor_color=(0.24, 0.26, 0.30))


def main():
    build_character()
    build_car_suv()
    build_helicopter()


if __name__ == "__main__":
    main()
