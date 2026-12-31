class_name PlayerController
extends CharacterBody3D

const WALK_SPEED: float = 6.5
const SPRINT_SPEED: float = 11.8
const JUMP_VELOCITY: float = 8.2
const GRAVITY: float = 20.0

var model_root: Node3D
var rifle_node: Node3D
var muzzle_node: Node3D
var muzzle_light: OmniLight3D
var muzzle_mesh: MeshInstance3D
var arm_l: Node3D
var arm_r: Node3D
var leg_l: Node3D
var leg_r: Node3D

var walk_phase: float = 0.0
var recoil: float = 0.0
var flash_timer: float = 0.0
var step_timer: float = 0.0
var active: bool = true

signal shot_fired(hit_animal: Node3D, hit_pos: Vector3, is_kill: bool)
signal footstep_triggered(sprinting: bool)

func _ready() -> void:
	floor_max_angle = deg_to_rad(48.0)
	floor_snap_length = 0.45

	# Capsule collider (real 1.76m explorer height)
	var col := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.36
	cap.height = 1.76
	col.shape = cap
	col.position = Vector3(0, 0.88, 0)
	add_child(col)

	# Load tactical military explorer GLB
	var scene: PackedScene = load("res://models/character.glb")
	if scene:
		model_root = scene.instantiate()
		add_child(model_root)
		arm_l = model_root.find_child("Arm_L", true, false)
		arm_r = model_root.find_child("Arm_R", true, false)
		leg_l = model_root.find_child("Leg_L", true, false)
		leg_r = model_root.find_child("Leg_R", true, false)

	# Attach detailed hunting rifle (rifle.glb) to right arm!
	var rifle_scene: PackedScene = load("res://models/rifle.glb")
	if rifle_scene:
		rifle_node = rifle_scene.instantiate()
		rifle_node.name = "EquippedRifle"
		if arm_r:
			arm_r.add_child(rifle_node)
			rifle_node.position = Vector3(0.02, -0.34, 0.24)
			rifle_node.rotation_degrees = Vector3(88, 0, 0)
		else:
			add_child(rifle_node)
			rifle_node.position = Vector3(0.32, 1.18, 0.35)

		# Muzzle reference point for flash & tracer
		muzzle_node = Node3D.new()
		muzzle_node.position = Vector3(0, 0.064, 0.82)
		rifle_node.add_child(muzzle_node)

		muzzle_light = OmniLight3D.new()
		muzzle_light.light_color = Color(1.0, 0.78, 0.35)
		muzzle_light.light_energy = 6.0
		muzzle_light.omni_range = 10.0
		muzzle_light.visible = false
		muzzle_node.add_child(muzzle_light)

		muzzle_mesh = MeshInstance3D.new()
		var sp := SphereMesh.new()
		sp.radius = 0.14
		sp.height = 0.28
		muzzle_mesh.mesh = sp
		var fm := StandardMaterial3D.new()
		fm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		fm.albedo_color = Color(1.0, 0.88, 0.42)
		muzzle_mesh.material_override = fm
		muzzle_mesh.visible = false
		muzzle_node.add_child(muzzle_mesh)

func set_active(is_on: bool) -> void:
	active = is_on
	visible = is_on
	if rifle_node:
		rifle_node.visible = is_on
	set_physics_process(is_on)

func step_move(delta: float, move_vec: Vector2, cam_yaw: float, sprint: bool, jump_pressed: bool) -> void:
	if not active:
		return

	# Gravity & jump
	if not is_on_floor():
		velocity.y -= GRAVITY * delta
	elif jump_pressed:
		velocity.y = JUMP_VELOCITY

	# Camera-relative horizontal movement
	var fwd := Vector3(-sin(cam_yaw), 0, -cos(cam_yaw))
	var right := Vector3(cos(cam_yaw), 0, -sin(cam_yaw))
	var dir := (fwd * move_vec.y + right * move_vec.x)
	var moving := dir.length_squared() > 0.002

	var target_spd := (SPRINT_SPEED if sprint else WALK_SPEED) if moving else 0.0
	if moving:
		dir = dir.normalized()
		var target_yaw := atan2(dir.x, dir.z)
		rotation.y = lerp_angle(rotation.y, target_yaw, minf(1.0, 12.0 * delta))
		if is_on_floor():
			step_timer -= delta
			if step_timer <= 0.0:
				footstep_triggered.emit(sprint)
				step_timer = 0.28 if sprint else 0.44

	velocity.x = lerpf(velocity.x, dir.x * target_spd if moving else 0.0, minf(1.0, 12.0 * delta))
	velocity.z = lerpf(velocity.z, dir.z * target_spd if moving else 0.0, minf(1.0, 12.0 * delta))

	move_and_slide()

	# Articulated limb swing & rifle aiming pose
	if moving and is_on_floor():
		walk_phase += delta * (13.0 if sprint else 8.5)
		var swing := sin(walk_phase) * (0.78 if sprint else 0.50)
		if leg_l: leg_l.rotation.x = swing
		if leg_r: leg_r.rotation.x = -swing
		if arm_l: arm_l.rotation.x = -swing * 0.72
		if arm_r: arm_r.rotation.x = lerpf(arm_r.rotation.x, -1.42 + recoil * 0.28, minf(1.0, 14.0 * delta))
	else:
		if leg_l: leg_l.rotation.x = lerpf(leg_l.rotation.x, 0.0, minf(1.0, 10.0 * delta))
		if leg_r: leg_r.rotation.x = lerpf(leg_r.rotation.x, 0.0, minf(1.0, 10.0 * delta))
		if arm_l: arm_l.rotation.x = lerpf(arm_l.rotation.x, 0.0, minf(1.0, 10.0 * delta))
		if arm_r: arm_r.rotation.x = lerpf(arm_r.rotation.x, -1.52 + recoil * 0.30, minf(1.0, 14.0 * delta))

	# Decay recoil & muzzle flash
	recoil = maxf(0.0, recoil - delta * 6.0)
	if flash_timer > 0.0:
		flash_timer -= delta
		if flash_timer <= 0.0:
			if muzzle_light: muzzle_light.visible = false
			if muzzle_mesh: muzzle_mesh.visible = false

func fire_rifle(cam: Camera3D, world_root: Node3D) -> void:
	if not active or not cam:
		return

	recoil = 1.0
	flash_timer = 0.075
	if muzzle_light: muzzle_light.visible = true
	if muzzle_mesh: muzzle_mesh.visible = true

	# Slight ballistic spread
	var spread := Vector3(randf_range(-0.008, 0.008), randf_range(-0.008, 0.008), 0.0)
	var ray_origin := cam.global_position
	var ray_dir := (-cam.global_transform.basis.z + cam.global_transform.basis * spread).normalized()
	var ray_end := ray_origin + ray_dir * 130.0

	var space := get_world_3d().direct_space_state
	var query := PhysicsRayQueryParameters3D.create(ray_origin, ray_end)
	query.exclude = [self]
	var hit := space.intersect_ray(query)

	var impact_pos := ray_end
	var hit_animal: Node3D = null
	var is_kill := false

	if not hit.is_empty():
		impact_pos = hit.position
		var collider: Object = hit.collider
		if collider and collider.has_method("apply_bullet_hit"):
			hit_animal = collider
			is_kill = collider.apply_bullet_hit(ray_dir * 16.0)

	# Spawn brief visible tracer beam from rifle muzzle to impact point
	var start_pos := muzzle_node.global_position if muzzle_node else (global_position + Vector3(0, 1.35, 0))
	_spawn_tracer(world_root, start_pos, impact_pos)
	shot_fired.emit(hit_animal, impact_pos, is_kill)

func _spawn_tracer(world_root: Node3D, from_pos: Vector3, to_pos: Vector3) -> void:
	var dist := from_pos.distance_to(to_pos)
	if dist < 0.5:
		return
	var beam := MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = 0.025
	cyl.bottom_radius = 0.025
	cyl.height = minf(dist, 65.0)
	cyl.radial_segments = 6
	beam.mesh = cyl

	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.albedo_color = Color(1.0, 0.85, 0.35, 0.9)
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	beam.material_override = mat

	world_root.add_child(beam)
	var mid := from_pos.lerp(to_pos, 0.5)
	beam.global_position = mid
	beam.look_at(to_pos, Vector3.UP)
	beam.rotate_object_local(Vector3.RIGHT, PI * 0.5)

	var tw := world_root.create_tween()
	tw.tween_property(mat, "albedo_color:a", 0.0, 0.14)
	tw.tween_callback(beam.queue_free)
