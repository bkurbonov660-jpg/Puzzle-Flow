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
var trunk_door: Node3D
var door_fl: Node3D
var door_fr: Node3D
var headlight_l: MeshInstance3D
var headlight_r: MeshInstance3D
var headlight_ground: MeshInstance3D
var dust_particles: CPUParticles3D

var is_driven: bool = false
var trunk_open: bool = false
var trunk_angle: float = 0.0
var door_open_timer: float = 0.0
var stored_trophies: Array[String] = []
var engine_boost_mult: float = 1.0

func _ready() -> void:
	mass = 1650.0
	center_of_mass_mode = RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM
	center_of_mass = Vector3(0, 0.55, 0)
	linear_damp = 0.12
	angular_damp = 0.55

	var col := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(2.1, 1.55, 4.5)
	col.shape = box
	col.position = Vector3(0, 1.32, 0)
	add_child(col)

	var scene: PackedScene = load("res://models/car_suv.glb")
	if scene:
		var body: Node3D = scene.instantiate()
		add_child(body)
		trunk_door = body.find_child("Trunk_Door", true, false) as Node3D
		door_fl = body.find_child("Door_FL", true, false) as Node3D
		door_fr = body.find_child("Door_FR", true, false) as Node3D
		wheel_fl = _create_wheel("Wheel_FL", body, Vector3(-1.06, 0.50, 1.38), true)
		wheel_fr = _create_wheel("Wheel_FR", body, Vector3(1.06, 0.50, 1.38), true)
		wheel_rl = _create_wheel("Wheel_RL", body, Vector3(-1.06, 0.50, -1.38), false)
		wheel_rr = _create_wheel("Wheel_RR", body, Vector3(1.06, 0.50, -1.38), false)

	headlight_l = _make_beam_cone(Vector3(-0.70, 0.96, 6.9))
	headlight_r = _make_beam_cone(Vector3(0.70, 0.96, 6.9))
	headlight_ground = _make_ground_glow(Vector3(0.0, 0.12, 7.6))
	_add_contact_shadow()
	_add_wheel_dust()

func _add_contact_shadow() -> void:
	var mi := MeshInstance3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(3.1, 5.4)
	mi.mesh = q
	mi.position = Vector3(0, 0.06, 0)
	mi.rotation_degrees = Vector3(-90, 0, 0)
	var grad := Gradient.new()
	grad.set_color(0, Color(0.0, 0.0, 0.0, 0.48))
	grad.set_color(1, Color(0.0, 0.0, 0.0, 0.0))
	var gt := GradientTexture2D.new()
	gt.gradient = grad
	gt.fill = GradientTexture2D.FILL_RADIAL
	gt.fill_from = Vector2(0.5, 0.5)
	gt.fill_to = Vector2(0.5, 0.0)
	gt.width = 48
	gt.height = 48
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.albedo_texture = gt
	m.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)

func _add_wheel_dust() -> void:
	dust_particles = CPUParticles3D.new()
	dust_particles.position = Vector3(0, 0.25, -2.1)
	dust_particles.amount = 14
	dust_particles.lifetime = 0.75
	dust_particles.emitting = false
	var sm := SphereMesh.new()
	sm.radius = 0.35
	sm.height = 0.55
	sm.radial_segments = 6
	sm.rings = 3
	var pm := StandardMaterial3D.new()
	pm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	pm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	pm.albedo_color = Color(0.68, 0.58, 0.42, 0.36)
	sm.material = pm
	dust_particles.mesh = sm
	dust_particles.direction = Vector3(0, 0.4, -1)
	dust_particles.spread = 38.0
	dust_particles.initial_velocity_min = 1.6
	dust_particles.initial_velocity_max = 3.4
	dust_particles.gravity = Vector3(0, 0.8, 0)
	dust_particles.scale_amount_min = 0.6
	dust_particles.scale_amount_max = 1.5
	add_child(dust_particles)

func _make_beam_cone(pos: Vector3) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = 0.14
	cyl.bottom_radius = 1.95
	cyl.height = 9.5
	cyl.radial_segments = 10
	mi.mesh = cyl
	mi.position = pos
	mi.rotation_degrees = Vector3(-96, 0, 0)
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.albedo_color = Color(1.0, 0.88, 0.54, 0.065)
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.visible = false
	add_child(mi)
	return mi

func _make_ground_glow(pos: Vector3) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(5.4, 11.0)
	mi.mesh = q
	mi.position = pos
	mi.rotation_degrees = Vector3(-90, 0, 0)
	var grad := Gradient.new()
	grad.set_color(0, Color(1.0, 0.88, 0.54, 0.24))
	grad.set_color(1, Color(1.0, 0.88, 0.54, 0.0))
	var gt := GradientTexture2D.new()
	gt.gradient = grad
	gt.fill = GradientTexture2D.FILL_RADIAL
	gt.fill_from = Vector2(0.5, 0.5)
	gt.fill_to = Vector2(0.5, 0.0)
	gt.width = 64
	gt.height = 64
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.albedo_texture = gt
	m.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.visible = false
	add_child(mi)
	return mi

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

func toggle_trunk() -> bool:
	trunk_open = not trunk_open
	return trunk_open

func flash_door_anim() -> void:
	door_open_timer = 0.95

func get_trunk_world_pos() -> Vector3:
	return global_position - global_transform.basis.z * 2.45

func set_headlights(intensity: float) -> void:
	var on := intensity > 0.1
	if headlight_l: headlight_l.visible = on
	if headlight_r: headlight_r.visible = on
	if headlight_ground: headlight_ground.visible = on

func drive_step(delta: float, move_vec: Vector2, boost: bool, handbrake: bool) -> void:
	# Animate hinged Trunk_Door opening upward (~80 deg)
	var target_trunk := deg_to_rad(82.0) if trunk_open else 0.0
	trunk_angle = lerpf(trunk_angle, target_trunk, minf(1.0, 6.5 * delta))
	if trunk_door:
		trunk_door.rotation.x = trunk_angle

	# Animate hinged front door on enter/exit
	if door_open_timer > 0.0:
		door_open_timer = maxf(0.0, door_open_timer - delta)
	var target_d := deg_to_rad(52.0) if door_open_timer > 0.0 else 0.0
	if door_fl:
		door_fl.rotation.y = lerpf(door_fl.rotation.y, target_d, minf(1.0, 8.0 * delta))
	if door_fr:
		door_fr.rotation.y = lerpf(door_fr.rotation.y, -target_d, minf(1.0, 8.0 * delta))

	if dust_particles:
		dust_particles.emitting = (is_driven and linear_velocity.length() > 1.5)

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
		var max_f := (BOOST_ENGINE_FORCE if boost else MAX_ENGINE_FORCE) * engine_boost_mult
		if absf(move_vec.y) > 0.04:
			engine_force = move_vec.y * max_f
			brake = 0.0
		else:
			engine_force = 0.0
			brake = 12.0

func get_speed_kmh() -> float:
	return linear_velocity.length() * 3.6
