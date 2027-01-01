class_name TacticalHelicopter
extends RigidBody3D

const HELI_MASS: float = 2800.0
const GRAVITY_VAL: float = 18.0

var main_rotor: Node3D
var tail_rotor: Node3D
var rotor_dust: CPUParticles3D
var rotor_rpm: float = 0.0
var is_piloted: bool = false

func _ready() -> void:
	mass = HELI_MASS
	linear_damp = 0.55
	angular_damp = 3.2
	center_of_mass_mode = RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM
	center_of_mass = Vector3(0, 1.35, 0)

	var col_body := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(2.4, 1.9, 6.2)
	col_body.shape = box
	col_body.position = Vector3(0, 1.65, 0.2)
	add_child(col_body)

	for sx in [-1.32, 1.32]:
		var cs := CollisionShape3D.new()
		var sb := BoxShape3D.new()
		sb.size = Vector3(0.24, 0.22, 4.9)
		cs.shape = sb
		cs.position = Vector3(sx, 0.11, 0.25)
		add_child(cs)

	var scene: PackedScene = load("res://models/helicopter.glb")
	if scene:
		var mdl: Node3D = scene.instantiate()
		add_child(mdl)
		main_rotor = mdl.find_child("MainRotor", true, false)
		tail_rotor = mdl.find_child("TailRotor", true, false)

	# Lightweight grounded contact shadow blob
	var mi := MeshInstance3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(5.2, 8.6)
	mi.mesh = q
	mi.position = Vector3(0, 0.05, 0.2)
	mi.rotation_degrees = Vector3(-90, 0, 0)
	var grad := Gradient.new()
	grad.set_color(0, Color(0.0, 0.0, 0.0, 0.44))
	grad.set_color(1, Color(0.0, 0.0, 0.0, 0.0))
	var gt := GradientTexture2D.new()
	gt.gradient = grad
	gt.fill = GradientTexture2D.FILL_RADIAL
	gt.fill_from = Vector2(0.5, 0.5)
	gt.fill_to = Vector2(0.5, 0.0)
	gt.width = 48
	gt.height = 48
	var smat := StandardMaterial3D.new()
	smat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	smat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	smat.albedo_texture = gt
	smat.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	mi.material_override = smat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)

	# Lightweight CPUParticles3D rotor wash dust
	rotor_dust = CPUParticles3D.new()
	rotor_dust.position = Vector3(0, 0.2, 0.2)
	rotor_dust.amount = 16
	rotor_dust.lifetime = 0.85
	rotor_dust.emitting = false
	var sp := SphereMesh.new()
	sp.radius = 0.55
	sp.height = 0.65
	sp.radial_segments = 6
	sp.rings = 3
	var pm := StandardMaterial3D.new()
	pm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	pm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	pm.albedo_color = Color(0.72, 0.66, 0.54, 0.26)
	sp.material = pm
	rotor_dust.mesh = sp
	rotor_dust.emission_shape = CPUParticles3D.EMISSION_SHAPE_RING
	rotor_dust.emission_ring_radius = 3.2
	rotor_dust.emission_ring_inner_radius = 1.6
	rotor_dust.direction = Vector3(0, 0.3, 0)
	rotor_dust.spread = 180.0
	rotor_dust.initial_velocity_min = 2.0
	rotor_dust.initial_velocity_max = 4.2
	rotor_dust.gravity = Vector3(0, 0.4, 0)
	add_child(rotor_dust)

func flight_step(delta: float, move_vec: Vector2, climb: float, boost: bool) -> void:
	var target_rpm := 1.0 if is_piloted else 0.0
	rotor_rpm = lerpf(rotor_rpm, target_rpm, minf(1.0, (1.8 if is_piloted else 0.8) * delta))

	if main_rotor:
		main_rotor.rotate_y(rotor_rpm * 24.0 * delta)
	if tail_rotor:
		tail_rotor.rotate_x(rotor_rpm * 38.0 * delta)
	if rotor_dust:
		var agl := global_position.y - TerrainMath.get_height(global_position.x, global_position.z)
		rotor_dust.emitting = (rotor_rpm > 0.35 and agl < 12.0)

	if not is_piloted:
		return

	var hover_force := mass * GRAVITY_VAL
	var collective := climb * (mass * (18.0 if boost else 11.5))
	var lift_mag := (hover_force + collective) * clampf(rotor_rpm * 1.15, 0.0, 1.0)
	apply_central_force(Vector3.UP * lift_mag)

	var fwd := global_transform.basis.z
	fwd.y = 0
	if fwd.length_squared() > 0.001:
		fwd = fwd.normalized()

	var thrust_mag := move_vec.y * mass * (28.0 if boost else 18.0) * rotor_rpm
	apply_central_force(fwd * thrust_mag)

	var yaw_torque := -move_vec.x * mass * 22.0 * rotor_rpm
	apply_torque(Vector3.UP * yaw_torque)

	var desired_pitch := move_vec.y * 0.24
	var desired_roll := move_vec.x * 0.28
	var euler := basis.get_euler()
	var local_torque := Vector3((desired_pitch - euler.x) * mass * 28.0, 0.0, (desired_roll - euler.z) * mass * 28.0)
	apply_torque(global_transform.basis * local_torque)

func get_speed_kmh() -> float:
	return linear_velocity.length() * 3.6
