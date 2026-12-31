class_name TacticalHelicopter
extends RigidBody3D

const HELI_MASS: float = 2800.0
const GRAVITY_VAL: float = 18.0

var main_rotor: Node3D
var tail_rotor: Node3D
var rotor_rpm: float = 0.0 # 0..1 normalized
var is_piloted: bool = false

func _ready() -> void:
	mass = HELI_MASS
	linear_damp = 0.55
	angular_damp = 3.2
	center_of_mass_mode = RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM
	center_of_mass = Vector3(0, 1.35, 0)

	# Fuselage collider
	var col_body := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(2.4, 1.9, 6.2)
	col_body.shape = box
	col_body.position = Vector3(0, 1.65, 0.2)
	add_child(col_body)

	# Dual skid colliders for soft realistic landings
	for sx in [-1.32, 1.32]:
		var cs := CollisionShape3D.new()
		var sb := BoxShape3D.new()
		sb.size = Vector3(0.24, 0.22, 4.9)
		cs.shape = sb
		cs.position = Vector3(sx, 0.11, 0.25)
		add_child(cs)

	# Load hard-surface UH-60 helicopter.glb + apply riveted metal panel textures
	var scene: PackedScene = load("res://models/helicopter.glb")
	if scene:
		var mdl: Node3D = scene.instantiate()
		add_child(mdl)
		_apply_panel_texture(mdl)
		main_rotor = mdl.find_child("MainRotor", true, false)
		tail_rotor = mdl.find_child("TailRotor", true, false)

func _apply_panel_texture(root: Node) -> void:
	var rough_tex: Texture2D = load("res://textures/metal_panel_roughness.png")
	var norm_tex: Texture2D = load("res://textures/metal_panel_normal.png")
	for m in root.find_children("*", "MeshInstance3D", true, false):
		var mi := m as MeshInstance3D
		if not mi or not mi.mesh:
			continue
		for s in range(mi.mesh.get_surface_count()):
			var mat := mi.get_active_material(s)
			if mat is StandardMaterial3D and "Olive" in mat.resource_name:
				var dup := mat.duplicate() as StandardMaterial3D
				if rough_tex:
					dup.roughness_texture = rough_tex
				if norm_tex:
					dup.normal_enabled = true
					dup.normal_texture = norm_tex
					dup.normal_scale = 0.55
				dup.uv1_triplanar = true
				dup.uv1_scale = Vector3(0.42, 0.42, 0.42)
				mi.set_surface_override_material(s, dup)

func flight_step(delta: float, move_vec: Vector2, climb: float, boost: bool) -> void:
	# Spool rotor smoothly
	var target_rpm := 1.0 if is_piloted else 0.0
	rotor_rpm = lerpf(rotor_rpm, target_rpm, minf(1.0, (1.8 if is_piloted else 0.8) * delta))

	if main_rotor:
		main_rotor.rotate_y(rotor_rpm * 24.0 * delta)
	if tail_rotor:
		tail_rotor.rotate_x(rotor_rpm * 38.0 * delta)

	if not is_piloted:
		return

	# Hover lift + collective climb/descend force proportional to rotor RPM
	var hover_force := mass * GRAVITY_VAL
	var collective := climb * (mass * (18.0 if boost else 11.5))
	var lift_mag := (hover_force + collective) * clampf(rotor_rpm * 1.15, 0.0, 1.0)
	apply_central_force(Vector3.UP * lift_mag)

	# Forward thrust & banking along helicopter heading
	var fwd := global_transform.basis.z
	fwd.y = 0
	if fwd.length_squared() > 0.001:
		fwd = fwd.normalized()

	var thrust_mag := move_vec.y * mass * (28.0 if boost else 18.0) * rotor_rpm
	apply_central_force(fwd * thrust_mag)

	# Yaw torque (smooth responsive turning)
	var yaw_torque := -move_vec.x * mass * 22.0 * rotor_rpm
	apply_torque(Vector3.UP * yaw_torque)

	# Auto-stabilizing pitch/roll spring so UH-60 banks nicely & feels great on Android
	var desired_pitch := move_vec.y * 0.24
	var desired_roll := move_vec.x * 0.28
	var euler := basis.get_euler()
	var pitch_err := desired_pitch - euler.x
	var roll_err := desired_roll - euler.z

	var local_torque := Vector3(pitch_err * mass * 28.0, 0.0, roll_err * mass * 28.0)
	apply_torque(global_transform.basis * local_torque)

func get_speed_kmh() -> float:
	return linear_velocity.length() * 3.6
