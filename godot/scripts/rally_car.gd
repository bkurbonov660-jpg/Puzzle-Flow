class_name RallyCar
extends VehicleBody3D

@export var model_path: String = "res://models/rally_car.glb"
@export var is_ai: bool = false
@export var ai_offset_lat: float = 0.0
@export var ai_speed_mult: float = 1.0

const MAX_ENGINE: float = 3800.0
const MAX_BRAKE: float = 110.0
const MAX_STEER: float = 0.58

const NITRO_MAX: float = 100.0
const NITRO_DRAIN: float = 30.0
const NITRO_REGEN: float = 7.5
const NITRO_DRIFT_REGEN: float = 22.0
const NITRO_FORCE: float = 2400.0
const GEAR_THRESHOLDS: Array[float] = [0.0, 38.0, 72.0, 108.0, 144.0, 178.0, 215.0]

var wheels: Array[VehicleWheel3D] = []
var body_mesh: Node3D
var steering_wheel: Node3D
var steering_wheel_base_rot: Vector3 = Vector3.ZERO
var brake_light_mats: Array[StandardMaterial3D] = []

var spray_l: GPUParticles3D
var spray_r: GPUParticles3D
var head_beam_l: MeshInstance3D
var head_beam_r: MeshInstance3D
var head_spot_l: SpotLight3D
var head_spot_r: SpotLight3D

var laps: int = 0
var last_t: float = 0.0
var checkpoint_passed: bool = false
var total_progress: float = 0.0
var current_gear: int = 1
var prev_gear: int = 1
var just_shifted: bool = false
var rpm_norm: float = 0.16

var nitro: float = 100.0
var is_drifting: bool = false
var is_boosting: bool = false
var drift_slip: float = 0.0

var ai_dynamic_lat: float = 0.0
var ai_stuck_timer: float = 0.0
var ai_recover_timer: float = 0.0
var ai_recover_dir: float = 1.0

func _ready() -> void:
	mass = 1260.0
	center_of_mass_mode = RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM
	center_of_mass = Vector3(0.0, 0.29, 0.12) # Low CG + slight front bias for crisp rally turn-in
	linear_damp = 0.06
	angular_damp = 0.34

	var col := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(1.88, 1.05, 4.22)
	col.shape = box
	col.position = Vector3(0.0, 0.72, 0.0)
	add_child(col)

	var scn: PackedScene = load(model_path)
	if scn:
		body_mesh = scn.instantiate() as Node3D
		add_child(body_mesh)
		steering_wheel = body_mesh.find_child("SteeringWheel", true, false) as Node3D
		if steering_wheel:
			steering_wheel_base_rot = steering_wheel.rotation

		# Duplicate paint/brake materials per car so brake lights & clearcoat don't clash across instances
		for mi in body_mesh.find_children("*", "MeshInstance3D", true, false):
			var m_node := mi as MeshInstance3D
			if not m_node or not m_node.mesh:
				continue
			var mn := m_node.name.to_lower()
			for s_idx in range(m_node.mesh.get_surface_count()):
				var mat := m_node.get_active_material(s_idx) as StandardMaterial3D
				if not mat:
					continue
				var rname := mat.resource_name.to_lower()
				if rname.find("taillight") != -1 or mn.find("brakelight") != -1:
					var bm := mat.duplicate() as StandardMaterial3D
					bm.emission_enabled = true
					bm.emission = Color(1.0, 0.08, 0.04)
					bm.emission_energy_multiplier = 0.8
					m_node.set_surface_override_material(s_idx, bm)
					brake_light_mats.append(bm)
				elif rname.find("paint") != -1 or rname.find("accent") != -1:
					var pm := mat.duplicate() as StandardMaterial3D
					pm.clearcoat_enabled = true
					pm.clearcoat = 0.85
					pm.clearcoat_roughness = 0.11
					m_node.set_surface_override_material(s_idx, pm)

		wheels.append(_attach_wheel(["Wheel_FL", "Roda_DE"], Vector3(0.93, 0.35, 1.32), true))
		wheels.append(_attach_wheel(["Wheel_FR", "Roda_DD"], Vector3(-0.93, 0.35, 1.32), true))
		wheels.append(_attach_wheel(["Wheel_RL", "Roda_TE"], Vector3(0.93, 0.35, -1.32), false))
		wheels.append(_attach_wheel(["Wheel_RR", "Roda_TD"], Vector3(-0.93, 0.35, -1.32), false))

	# Grounded contact shadow blob (0 extra shadow passes!)
	var cs := MeshInstance3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(2.6, 5.0)
	cs.mesh = q
	cs.position = Vector3(0.0, 0.05, 0.0)
	cs.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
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

	# Night additive headlight cones + warm SpotLights (zero shadows for high mobile FPS)
	head_beam_l = _make_beam(Vector3(0.64, 0.38, 6.2))
	head_beam_r = _make_beam(Vector3(-0.64, 0.38, 6.2))
	head_spot_l = _make_spot(Vector3(0.62, 0.68, 2.25))
	head_spot_r = _make_spot(Vector3(-0.62, 0.68, 2.25))

	# Soft billboard QuadMesh wheel spray (14x fewer vertices than SphereMesh!)
	spray_l = _make_spray(Vector3(0.92, 0.22, -1.6))
	spray_r = _make_spray(Vector3(-0.92, 0.22, -1.6))

	last_t = TrackMath.get_closest_t(global_position)
	total_progress = last_t

func _make_beam(pos: Vector3) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = 0.14
	cyl.bottom_radius = 1.65
	cyl.height = 9.0
	cyl.radial_segments = 16
	mi.mesh = cyl
	mi.position = pos
	mi.rotation_degrees = Vector3(-86.0, 0.0, 0.0)
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.albedo_color = Color(1.0, 0.88, 0.58, 0.032)
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.visible = false
	add_child(mi)
	return mi

func _make_spot(pos: Vector3) -> SpotLight3D:
	var sl := SpotLight3D.new()
	sl.position = pos
	sl.rotation_degrees = Vector3(-8.0, 180.0, 0.0) # aims forward along +Z
	sl.light_color = Color(1.0, 0.88, 0.62)
	sl.light_energy = 4.2
	sl.spot_range = 34.0
	sl.spot_angle = 32.0
	sl.shadow_enabled = false
	sl.visible = false
	add_child(sl)
	return sl

func _make_spray(pos: Vector3) -> GPUParticles3D:
	var gp := GPUParticles3D.new()
	gp.position = pos
	gp.amount = 20
	gp.lifetime = 0.50
	gp.emitting = false
	var pm := ParticleProcessMaterial.new()
	pm.direction = Vector3(0.0, 0.45, -1.0)
	pm.spread = 30.0
	pm.initial_velocity_min = 2.5
	pm.initial_velocity_max = 6.2
	pm.gravity = Vector3(0.0, -6.5, 0.0)
	pm.scale_min = 0.45
	pm.scale_max = 1.25
	gp.process_material = pm

	var grad := Gradient.new()
	var c_base: Color = Color(0.90, 0.94, 1.0, 0.52) if GameState.is_winter() else Color(0.76, 0.80, 0.86, 0.40)
	grad.set_color(0, c_base)
	grad.set_color(1, Color(c_base.r, c_base.g, c_base.b, 0.0))
	var gt := GradientTexture2D.new()
	gt.gradient = grad
	gt.fill = GradientTexture2D.FILL_RADIAL
	gt.fill_from = Vector2(0.5, 0.5)
	gt.fill_to = Vector2(0.5, 0.0)
	gt.width = 32
	gt.height = 32

	var qm := QuadMesh.new()
	qm.size = Vector2(0.42, 0.42)
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	mat.albedo_texture = gt
	mat.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	qm.material = mat
	gp.draw_pass_1 = qm
	add_child(gp)
	return gp

func _attach_wheel(names: Array[String], fallback: Vector3, is_front: bool) -> VehicleWheel3D:
	var winter: bool = GameState.is_winter()
	var w := VehicleWheel3D.new()
	w.use_as_traction = true # AWD rally!
	w.use_as_steering = is_front
	w.wheel_radius = 0.35
	w.wheel_rest_length = 0.22
	if is_front:
		w.suspension_stiffness = 48.0 if winter else 56.0
		w.wheel_friction_slip = 2.55 if winter else 3.65
		w.wheel_roll_influence = 0.13
	else:
		w.suspension_stiffness = 42.0 if winter else 48.0
		w.wheel_friction_slip = 2.15 if winter else 3.15
		w.wheel_roll_influence = 0.10
	w.suspension_travel = 0.28
	w.suspension_max_force = 13500.0
	w.damping_compression = 0.74
	w.damping_relaxation = 0.92

	var wn: Node3D = null
	if body_mesh:
		for n in names:
			wn = body_mesh.find_child(n, true, false) as Node3D
			if wn:
				break
	if wn:
		w.position = body_mesh.transform * wn.position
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
	if head_spot_l: head_spot_l.visible = on and not is_ai
	if head_spot_r: head_spot_r.visible = on and not is_ai

func drive_input(delta: float, throttle: float, steer_in: float, handbrake: bool, boost_in: bool = false) -> void:
	var speed: float = linear_velocity.length()
	var kmh: float = speed * 3.6
	var winter: bool = GameState.is_winter()

	# Speed-sensitive steering (faster turn-in & return)
	var spd_factor: float = clampf(1.0 - kmh / 220.0, 0.34, 1.0)
	var steer_rate: float = 11.0 if absf(steer_in) > 0.05 else 14.5
	steering = lerpf(steering, steer_in * MAX_STEER * spd_factor, minf(1.0, steer_rate * delta))

	# Anti-roll bar stabilization so rally flicks stay crisp without tipping
	var roll_err: float = global_transform.basis.x.dot(Vector3.UP)
	var roll_vel: float = angular_velocity.dot(global_transform.basis.z)
	apply_torque(global_transform.basis.z * (-roll_err * 9200.0 - roll_vel * 2200.0))

	# Drift detection & Nitro recharge loop
	var fwd: Vector3 = global_transform.basis.z
	var right: Vector3 = global_transform.basis.x
	var lat_spd: float = absf(linear_velocity.dot(right))
	is_drifting = (kmh > 24.0) and (lat_spd > 3.4 or (handbrake and absf(steer_in) > 0.15))
	drift_slip = clampf((lat_spd - 2.2) / 9.0, 0.0, 1.0) if kmh > 20.0 else 0.0

	var can_boost: bool = (is_boosting and nitro > 1.0) or (not is_boosting and nitro >= 12.0)
	is_boosting = boost_in and can_boost and throttle > 0.1 and not handbrake
	if is_boosting:
		nitro = maxf(0.0, nitro - NITRO_DRAIN * delta)
		apply_central_force(fwd * NITRO_FORCE)
	else:
		nitro = minf(NITRO_MAX, nitro + (NITRO_DRIFT_REGEN if is_drifting else NITRO_REGEN) * delta)

	# 40/60 rear-biased AWD + rear-only handbrake drift lock + yaw assist!
	var rear_slip_base: float = 2.15 if winter else 3.15
	var rear_slip_hb: float = 0.88 if winter else 1.28
	var total_eng: float = 0.0
	var srv_brake: float = 4.5
	if handbrake:
		total_eng = 0.0
		srv_brake = 0.0
		if wheels.size() >= 4:
			wheels[0].brake = 0.0
			wheels[1].brake = 0.0
			wheels[2].brake = 135.0
			wheels[3].brake = 135.0
			wheels[2].wheel_friction_slip = rear_slip_hb
			wheels[3].wheel_friction_slip = rear_slip_hb
		if kmh > 20.0 and absf(steer_in) > 0.08:
			var yaw_gain: float = clampf(kmh / 120.0, 0.35, 1.0)
			apply_torque(Vector3.UP * signf(steer_in) * 4200.0 * yaw_gain)
	else:
		var mult: float = 1.48 if is_boosting else 1.0
		if absf(throttle) > 0.02:
			total_eng = throttle * MAX_ENGINE * ai_speed_mult * mult
			srv_brake = 0.0
		if wheels.size() >= 4:
			wheels[0].brake = srv_brake * 0.65
			wheels[1].brake = srv_brake * 0.65
			wheels[2].brake = srv_brake * 0.35
			wheels[3].brake = srv_brake * 0.35
			wheels[2].wheel_friction_slip = lerpf(wheels[2].wheel_friction_slip, rear_slip_base, minf(1.0, 7.0 * delta))
			wheels[3].wheel_friction_slip = lerpf(wheels[3].wheel_friction_slip, rear_slip_base, minf(1.0, 7.0 * delta))

	if wheels.size() >= 4:
		wheels[0].engine_force = total_eng * 0.42
		wheels[1].engine_force = total_eng * 0.42
		wheels[2].engine_force = total_eng * 0.58
		wheels[3].engine_force = total_eng * 0.58
	else:
		engine_force = total_eng
		brake = srv_brake

	# 6-speed gearbox & RPM simulation
	prev_gear = current_gear
	var g: int = 1
	for i in range(1, 6):
		if kmh >= GEAR_THRESHOLDS[i]:
			g = i + 1
	current_gear = g
	just_shifted = (current_gear > prev_gear)
	var g_min: float = GEAR_THRESHOLDS[current_gear - 1]
	var g_max: float = GEAR_THRESHOLDS[current_gear]
	rpm_norm = clampf(0.18 + ((kmh - g_min) / maxf(g_max - g_min, 10.0)) * 0.78 + absf(throttle) * 0.12, 0.14, 1.0)

	# Animated SteeringWheel inside 1P cockpit!
	if steering_wheel:
		var steer_norm: float = clampf(steering / MAX_STEER, -1.0, 1.0)
		steering_wheel.rotation = steering_wheel_base_rot
		steering_wheel.rotate_object_local(Vector3.BACK, -steer_norm * 2.35)

	# Dynamic BrakeLights emission
	var braking_on: bool = (srv_brake > 12.0 or handbrake or throttle < -0.05)
	for bmat in brake_light_mats:
		bmat.emission_energy_multiplier = 4.6 if braking_on else 0.70

	# Drift/Winter wheel spray particles
	var emit: bool = bool(GameState.gfx["particles"]) and kmh > 14.0 and (is_drifting or winter or GameState.rain_enabled or kmh > 65.0)
	if spray_l: spray_l.emitting = emit
	if spray_r: spray_r.emitting = emit

	# Checkpoint-gated lap counter
	var cur_t: float = TrackMath.get_closest_t(global_position)
	if cur_t > 0.42 and cur_t < 0.62:
		checkpoint_passed = true
	if last_t > 0.85 and cur_t < 0.15 and checkpoint_passed:
		laps += 1
		checkpoint_passed = false
	last_t = cur_t
	total_progress = float(laps) + cur_t

func update_ai(delta: float, other_cars: Array[RallyCar] = [], player_progress: float = 0.0) -> void:
	var kmh: float = get_speed_kmh()
	var cur_t: float = TrackMath.get_closest_t(global_position)
	var track_pt: Vector3 = TrackMath.get_point_at_t(cur_t)
	var track_r: Vector3 = TrackMath.get_right_at_t(cur_t)
	var lat_err: float = (global_position - track_pt).dot(track_r)

	# Stuck recovery (reverse away from track edge)
	if ai_recover_timer > 0.0:
		ai_recover_timer -= delta
		drive_input(delta, -0.78, ai_recover_dir, false, false)
		return
	if kmh < 6.0:
		ai_stuck_timer += delta
		if ai_stuck_timer > 1.6:
			ai_stuck_timer = 0.0
			ai_recover_timer = 1.2
			ai_recover_dir = -signf(lat_err) if absf(lat_err) > 0.5 else 1.0
			return
	else:
		ai_stuck_timer = maxf(0.0, ai_stuck_timer - delta * 2.0)

	# Dynamic lateral overtaking & collision avoidance
	var desired_lat: float = ai_offset_lat
	var fwd: Vector3 = global_transform.basis.z
	var avoid_steer: float = 0.0
	for o in other_cars:
		if not is_instance_valid(o) or o == self:
			continue
		var diff: Vector3 = o.global_position - global_position
		diff.y = 0.0
		var d_fwd: float = diff.dot(fwd)
		var d_lat: float = diff.dot(global_transform.basis.x)
		if d_fwd > 2.0 and d_fwd < 18.0 and absf(d_lat) < 2.6:
			var pass_dir: float = -1.0 if lat_err > 0.0 else 1.0
			desired_lat = clampf(lat_err + pass_dir * 3.4, -3.9, 3.9)
		if diff.length() < 3.4 and absf(d_lat) < 2.2:
			avoid_steer += clampf(-signf(d_lat) * 0.42, -0.42, 0.42)
	ai_dynamic_lat = lerpf(ai_dynamic_lat, desired_lat, minf(1.0, 2.8 * delta))

	# Lookahead curvature braking (18m & 36m true meters)
	var dot_18: float = TrackMath.get_lookahead_curvature(cur_t, 18.0)
	var dot_36: float = TrackMath.get_lookahead_curvature(cur_t, 36.0)
	var worst_dot: float = minf(dot_18, dot_36)
	var target_kmh: float = 178.0
	if worst_dot < 0.80:
		target_kmh = 74.0
	elif worst_dot < 0.94:
		target_kmh = lerpf(82.0, 172.0, (worst_dot - 0.80) / 0.14)

	# Fair competitive rubber-banding
	var gap: float = player_progress - total_progress
	var rb: float = 1.0 + clampf(gap * 0.85, -0.09, 0.09)
	target_kmh *= rb

	var target_t: float = TrackMath.advance_t_meters(cur_t, clampf(16.0 + kmh * 0.12, 16.0, 32.0))
	var right_ahead: Vector3 = TrackMath.get_right_at_t(target_t)
	var target_pos: Vector3 = TrackMath.get_point_at_t(target_t) + right_ahead * ai_dynamic_lat
	var to_t: Vector3 = target_pos - global_position
	to_t.y = 0.0
	var local_dir: Vector3 = global_transform.basis.inverse() * to_t.normalized()
	# Positive steering turns +Z toward +X (left) in Godot VehicleBody3D!
	var steer_cmd: float = clampf(local_dir.x * 2.5 + avoid_steer, -1.0, 1.0)

	var throttle_cmd: float = 0.94
	var hb_cmd: bool = false
	if kmh > target_kmh + 10.0:
		throttle_cmd = -0.35
	elif kmh > target_kmh + 2.0:
		throttle_cmd = 0.15
	if dot_18 < 0.72 and kmh > 92.0:
		hb_cmd = true
	var use_boost: bool = (worst_dot > 0.95 and gap > 0.06 and nitro > 45.0)
	drive_input(delta, throttle_cmd, steer_cmd, hb_cmd, use_boost)

func get_speed_kmh() -> float:
	return linear_velocity.length() * 3.6
