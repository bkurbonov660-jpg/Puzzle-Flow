class_name RallyCar
extends VehicleBody3D

@export var model_path: String = "res://models/rally_car.glb"
@export var is_ai: bool = false
@export var ai_offset_lat: float = 0.0
@export var ai_speed_mult: float = 1.0

const MAX_ENGINE: float = 3400.0
const MAX_BRAKE: float = 95.0
const MAX_STEER: float = 0.56

var wheels: Array[VehicleWheel3D] = []
var body_mesh: Node3D
var spray_l: GPUParticles3D
var spray_r: GPUParticles3D
var head_beam_l: MeshInstance3D
var head_beam_r: MeshInstance3D

var ai_t: float = 0.0
var laps: int = 0
var last_t: float = 0.0
var total_progress: float = 0.0
var current_gear: int = 1
var rpm_norm: float = 0.15

func _ready() -> void:
	mass = 1280.0
	center_of_mass_mode = RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM
	center_of_mass = Vector3(0, 0.36, 0.05) # Low responsive rally CG with lively weight transfer
	linear_damp = 0.08
	angular_damp = 0.45

	var col := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(1.88, 1.05, 4.2)
	col.shape = box
	col.position = Vector3(0, 0.72, 0)
	add_child(col)

	var scn: PackedScene = load(model_path)
	if scn:
		body_mesh = scn.instantiate()
		add_child(body_mesh)
		var baked_shadow := body_mesh.find_child("Sombra", true, false) as Node3D
		if baked_shadow:
			baked_shadow.visible = false
		# Subtle clearcoat polish so real HDRI sky & ReflectionProbe shine off the car curves!
		for mi in body_mesh.find_children("*", "MeshInstance3D", true, false):
			var m_node := mi as MeshInstance3D
			if m_node and m_node.mesh:
				for s_idx in range(m_node.mesh.get_surface_count()):
					var mat := m_node.get_active_material(s_idx) as StandardMaterial3D
					if mat and mat.resource_name.to_lower().find("roda") == -1:
						mat.clearcoat_enabled = true
						mat.clearcoat = 0.72
						mat.clearcoat_roughness = 0.14
		wheels.append(_attach_wheel("Roda_DE", Vector3(0.84, 0.34, 1.32), true))
		wheels.append(_attach_wheel("Roda_DD", Vector3(-0.84, 0.34, 1.32), true))
		wheels.append(_attach_wheel("Roda_TE", Vector3(0.84, 0.34, -1.32), false))
		wheels.append(_attach_wheel("Roda_TD", Vector3(-0.84, 0.34, -1.32), false))

	# Grounded contact shadow blob (0 extra shadow passes!)
	var cs := MeshInstance3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(2.6, 5.0)
	cs.mesh = q
	cs.position = Vector3(0, 0.05, 0)
	cs.rotation_degrees = Vector3(-90, 0, 0)
	var grad := Gradient.new()
	grad.set_color(0, Color(0, 0, 0, 0.56))
	grad.set_color(1, Color(0, 0, 0, 0.0))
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
	cs.material_override = smat
	cs.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(cs)

	# Night additive headlight cones
	head_beam_l = _make_beam(Vector3(-0.62, 0.44, 6.2))
	head_beam_r = _make_beam(Vector3(0.62, 0.44, 6.2))

	# Rear wheel GPU spray/snow/mud particles
	spray_l = _make_spray(Vector3(-0.92, 0.25, -1.6))
	spray_r = _make_spray(Vector3(0.92, 0.25, -1.6))

func _make_beam(pos: Vector3) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = 0.12
	cyl.bottom_radius = 1.65
	cyl.height = 9.0
	cyl.radial_segments = 10
	mi.mesh = cyl
	mi.position = pos
	mi.rotation_degrees = Vector3(-92, 0, 0)
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.albedo_color = Color(1.0, 0.90, 0.62, 0.045)
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.visible = false
	add_child(mi)
	return mi

func _make_spray(pos: Vector3) -> GPUParticles3D:
	var gp := GPUParticles3D.new()
	gp.position = pos
	gp.amount = 24
	gp.lifetime = 0.55
	gp.emitting = false
	var pm := ParticleProcessMaterial.new()
	pm.direction = Vector3(0, 0.45, -1.0)
	pm.spread = 32.0
	pm.initial_velocity_min = 2.5
	pm.initial_velocity_max = 6.0
	pm.gravity = Vector3(0, -6.5, 0)
	pm.scale_min = 0.4
	pm.scale_max = 1.2
	gp.process_material = pm
	var sm := SphereMesh.new()
	sm.radius = 0.18
	sm.height = 0.28
	sm.radial_segments = 6
	sm.rings = 3
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.albedo_color = Color(0.88, 0.92, 0.98, 0.42) if GameState.is_winter() else Color(0.76, 0.80, 0.86, 0.36)
	sm.material = mat
	gp.draw_pass_1 = sm
	add_child(gp)
	return gp

func _attach_wheel(wname: String, fallback: Vector3, is_front: bool) -> VehicleWheel3D:
	var w := VehicleWheel3D.new()
	w.use_as_traction = true # AWD rally!
	w.use_as_steering = is_front
	w.wheel_radius = 0.35
	w.wheel_rest_length = 0.22
	w.suspension_stiffness = 46.0 if GameState.is_winter() else 52.0
	w.suspension_travel = 0.26
	w.suspension_max_force = 9000.0
	w.damping_compression = 0.82
	w.damping_relaxation = 0.90
	w.wheel_friction_slip = 2.35 if GameState.is_winter() else 3.45 # Winter drift!
	w.wheel_roll_influence = 0.16 # Sensitive, lively rally weight transfer!

	var wn := body_mesh.find_child(wname, true, false) as Node3D
	if wn:
		w.position = wn.position
		wn.get_parent().remove_child(wn)
		w.add_child(wn)
		wn.position = Vector3.ZERO
	else:
		w.position = fallback
	add_child(w)
	return w

func set_headlights(on: bool) -> void:
	if head_beam_l: head_beam_l.visible = on
	if head_beam_r: head_beam_r.visible = on

func drive_input(delta: float, throttle: float, steer_in: float, handbrake: bool) -> void:
	var speed := linear_velocity.length()
	var kmh := speed * 3.6
	# Responsive speed-sensitive steering
	var spd_factor := clampf(1.0 - kmh / 240.0, 0.42, 1.0)
	steering = lerpf(steering, steer_in * MAX_STEER * spd_factor, minf(1.0, 9.5 * delta))

	if handbrake:
		engine_force = 0.0
		brake = MAX_BRAKE
	elif absf(throttle) > 0.02:
		engine_force = throttle * MAX_ENGINE * ai_speed_mult
		brake = 0.0
	else:
		engine_force = 0.0
		brake = 10.0

	# Simulated 6-speed gearbox & RPM for speedometer
	current_gear = clampi(int(kmh / 30.0) + 1, 1, 6)
	var gear_base := (current_gear - 1) * 30.0
	rpm_norm = clampf(0.18 + ((kmh - gear_base) / 34.0) * 0.78 + absf(throttle) * 0.12, 0.12, 1.0)

	# Wheel spray particles
	var emit: bool = bool(GameState.gfx["particles"]) and kmh > 14.0
	if spray_l: spray_l.emitting = emit
	if spray_r: spray_r.emitting = emit

	# Track progress & lap counting
	var cur_t := TrackMath.get_closest_t(global_position)
	if last_t > 0.85 and cur_t < 0.15:
		laps += 1
	elif last_t < 0.15 and cur_t > 0.85 and laps > 0:
		laps -= 1
	last_t = cur_t
	total_progress = float(laps) + cur_t

func update_ai(delta: float) -> void:
	var cur_t := TrackMath.get_closest_t(global_position)
	var target_t := fposmod(cur_t + 0.032, 1.0)
	var right := TrackMath.get_right_at_t(target_t)
	var target_pos := TrackMath.get_point_at_t(target_t) + right * ai_offset_lat
	var to_t := target_pos - global_position
	to_t.y = 0.0
	var local_dir := global_transform.basis.inverse() * to_t.normalized()
	var steer_cmd := clampf(-local_dir.x * 2.4, -1.0, 1.0)
	var throttle_cmd := 0.88 if absf(steer_cmd) < 0.55 else 0.52
	drive_input(delta, throttle_cmd, steer_cmd, false)

func get_speed_kmh() -> float:
	return linear_velocity.length() * 3.6
