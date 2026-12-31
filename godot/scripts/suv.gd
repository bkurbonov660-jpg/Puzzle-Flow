class_name TacticalSUV
extends VehicleBody3D

const MAX_ENGINE_FORCE: float = 4200.0
const BOOST_ENGINE_FORCE: float = 6400.0
const MAX_BRAKE_FORCE: float = 120.0
const MAX_STEER: float = 0.52

var wheel_fl: VehicleWheel3D
var wheel_fr: VehicleWheel3D
var wheel_rl: VehicleWheel3D
var wheel_rr: VehicleWheel3D
var headlight_l: SpotLight3D
var headlight_r: SpotLight3D
var is_driven: bool = false

func _ready() -> void:
	mass = 1650.0
	center_of_mass_mode = RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM
	center_of_mass = Vector3(0, 0.55, 0)
	linear_damp = 0.12
	angular_damp = 0.55

	# Main chassis collision box
	var col := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(2.1, 1.55, 4.5)
	col.shape = box
	col.position = Vector3(0, 1.32, 0)
	add_child(col)

	# Load pro tactical 4x4 SUV model with riveted metal roughness accent
	var scene: PackedScene = load("res://models/car_suv.glb")
	if scene:
		var body: Node3D = scene.instantiate()
		add_child(body)
		_apply_panel_texture(body)

		# Create 4 real VehicleWheel3D nodes wrapping the Blender wheel meshes!
		wheel_fl = _create_wheel("Wheel_FL", body, Vector3(-1.06, 0.50, 1.38), true)
		wheel_fr = _create_wheel("Wheel_FR", body, Vector3(1.06, 0.50, 1.38), true)
		wheel_rl = _create_wheel("Wheel_RL", body, Vector3(-1.06, 0.50, -1.38), false)
		wheel_rr = _create_wheel("Wheel_RR", body, Vector3(1.06, 0.50, -1.38), false)

	# Dual night headlight beams
	headlight_l = _make_headlight(Vector3(-0.70, 1.05, 2.25))
	headlight_r = _make_headlight(Vector3(0.70, 1.05, 2.25))

func _make_headlight(pos: Vector3) -> SpotLight3D:
	var s := SpotLight3D.new()
	s.position = pos
	s.rotation_degrees = Vector3(-8, 180, 0)
	s.light_color = Color(1.0, 0.94, 0.78)
	s.light_energy = 0.0
	s.spot_range = 42.0
	s.spot_angle = 32.0
	add_child(s)
	return s

func _apply_panel_texture(root: Node) -> void:
	var rough_tex: Texture2D = load("res://textures/metal_panel_roughness.png")
	var norm_tex: Texture2D = load("res://textures/metal_panel_normal.png")
	for m in root.find_children("*", "MeshInstance3D", true, false):
		var mi := m as MeshInstance3D
		if not mi or not mi.mesh:
			continue
		for s in range(mi.mesh.get_surface_count()):
			var mat := mi.get_active_material(s)
			if mat is StandardMaterial3D and ("Orange" in mat.resource_name or "Armor" in mat.resource_name):
				var dup := mat.duplicate() as StandardMaterial3D
				if rough_tex:
					dup.roughness_texture = rough_tex
				if norm_tex:
					dup.normal_enabled = true
					dup.normal_texture = norm_tex
					dup.normal_scale = 0.45
				dup.uv1_triplanar = true
				dup.uv1_scale = Vector3(0.55, 0.55, 0.55)
				mi.set_surface_override_material(s, dup)

func _create_wheel(wheel_name: String, body_root: Node3D, fallback_pos: Vector3, is_front: bool) -> VehicleWheel3D:
	var w := VehicleWheel3D.new()
	w.name = "Phys_" + wheel_name
	w.use_as_traction = true
	w.use_as_steering = is_front
	w.wheel_radius = 0.49
	w.wheel_rest_length = 0.24
	w.suspension_stiffness = 38.0
	w.suspension_travel = 0.34
	w.suspension_max_force = 9500.0
	w.damping_compression = 0.85
	w.damping_relaxation = 0.92
	w.wheel_friction_slip = 3.2
	w.wheel_roll_influence = 0.14

	var mesh_node := body_root.find_child(wheel_name, true, false) as Node3D
	if mesh_node:
		var local_pos := mesh_node.position
		w.position = Vector3(local_pos.x, local_pos.y + 0.04, local_pos.z)
		mesh_node.get_parent().remove_child(mesh_node)
		w.add_child(mesh_node)
		mesh_node.position = Vector3.ZERO
	else:
		w.position = fallback_pos

	add_child(w)
	return w

func set_headlights(intensity: float) -> void:
	if headlight_l: headlight_l.light_energy = intensity
	if headlight_r: headlight_r.light_energy = intensity

func drive_step(delta: float, move_vec: Vector2, boost: bool, handbrake: bool) -> void:
	if not is_driven:
		engine_force = 0.0
		brake = 18.0
		steering = lerpf(steering, 0.0, minf(1.0, 5.0 * delta))
		return

	var target_steer := -move_vec.x * MAX_STEER
	steering = lerpf(steering, target_steer, minf(1.0, 7.5 * delta))

	if handbrake:
		engine_force = 0.0
		brake = MAX_BRAKE_FORCE
	else:
		var max_f := BOOST_ENGINE_FORCE if boost else MAX_ENGINE_FORCE
		if absf(move_vec.y) > 0.04:
			engine_force = move_vec.y * max_f
			brake = 0.0
		else:
			engine_force = 0.0
			brake = 12.0

func get_speed_kmh() -> float:
	return linear_velocity.length() * 3.6
