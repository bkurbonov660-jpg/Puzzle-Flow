class_name PlayerController
extends CharacterBody3D

const WALK_SPEED: float = 6.5
const SPRINT_SPEED: float = 11.8
const JUMP_VELOCITY: float = 8.2
const GRAVITY: float = 20.0

var model_root: Node3D
var weapon_mount: Node3D
var arm_l: Node3D
var arm_r: Node3D
var leg_l: Node3D
var leg_r: Node3D

# Arsenal: 0=Rifle, 1=Shotgun, 2=Pistol
var weapons: Array[Dictionary] = [
	{"name": "Винтовка", "path": "res://models/rifle.glb", "mag": 5, "max_mag": 5, "reserve": 20, "dmg": 2, "pellets": 1, "spread": 0.005, "range": 145.0, "cd": 0.55, "recoil": 1.0},
	{"name": "Дробовик", "path": "res://models/shotgun.glb", "mag": 6, "max_mag": 6, "reserve": 24, "dmg": 1, "pellets": 6, "spread": 0.048, "range": 42.0, "cd": 0.72, "recoil": 1.35},
	{"name": "Пистолет", "path": "res://models/pistol.glb", "mag": 12, "max_mag": 12, "reserve": 48, "dmg": 1, "pellets": 1, "spread": 0.015, "range": 72.0, "cd": 0.24, "recoil": 0.55},
]
var weapon_nodes: Array[Node3D] = []
var current_weapon: int = 0
var fire_cd: float = 0.0
var reload_timer: float = 0.0
var ads_active: bool = false

var muzzle_mesh: MeshInstance3D
var flash_timer: float = 0.0
var recoil: float = 0.0
var walk_phase: float = 0.0
var step_timer: float = 0.0
var active: bool = true

var hp: float = 100.0
var stamina: float = 100.0
var carrying_trophy: String = "" # "" | "deer" | "boar"

var ammo_reserve_mult: float = 1.0
var stealth_upgrade: bool = false

signal shot_fired(hit_animal: Node3D, hit_pos: Vector3, is_kill: bool, weapon_idx: int)
signal footstep_triggered(sprinting: bool)
signal status_changed(msg: String)
signal ads_changed(is_active: bool)

func _ready() -> void:
	floor_max_angle = deg_to_rad(48.0)
	floor_snap_length = 0.45

	var col := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.36
	cap.height = 1.76
	col.shape = cap
	col.position = Vector3(0, 0.88, 0)
	add_child(col)

	var scene: PackedScene = load("res://models/character.glb")
	if scene:
		model_root = scene.instantiate()
		add_child(model_root)
		arm_l = model_root.find_child("Arm_L", true, false)
		arm_r = model_root.find_child("Arm_R", true, false)
		leg_l = model_root.find_child("Leg_L", true, false)
		leg_r = model_root.find_child("Leg_R", true, false)

	# Raised shoulder-pocket WeaponMount aligned cleanly with hands & cheek
	weapon_mount = Node3D.new()
	weapon_mount.name = "WeaponMount"
	weapon_mount.position = Vector3(-0.18, 1.29, 0.36)
	add_child(weapon_mount)

	for i in range(weapons.size()):
		var w_scn: PackedScene = load(weapons[i]["path"])
		var wn: Node3D = w_scn.instantiate() if w_scn else Node3D.new()
		wn.visible = (i == 0)
		weapon_mount.add_child(wn)
		weapon_nodes.append(wn)

	# Lightweight unshaded muzzle flash sphere (no expensive persistent OmniLight3D!)
	muzzle_mesh = MeshInstance3D.new()
	var sp := SphereMesh.new()
	sp.radius = 0.12
	sp.height = 0.24
	muzzle_mesh.mesh = sp
	var fm := StandardMaterial3D.new()
	fm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	fm.albedo_color = Color(1.0, 0.86, 0.36)
	muzzle_mesh.material_override = fm
	muzzle_mesh.position = Vector3(0, 0.06, 0.78)
	muzzle_mesh.visible = false
	weapon_mount.add_child(muzzle_mesh)

	# Grounded contact shadow blob (stays crisp on LOW quality with zero shadow-pass cost!)
	var cs := MeshInstance3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(1.05, 1.05)
	cs.mesh = q
	cs.position = Vector3(0, 0.04, 0)
	cs.rotation_degrees = Vector3(-90, 0, 0)
	var grad := Gradient.new()
	grad.set_color(0, Color(0.0, 0.0, 0.0, 0.42))
	grad.set_color(1, Color(0.0, 0.0, 0.0, 0.0))
	var gt := GradientTexture2D.new()
	gt.gradient = grad
	gt.fill = GradientTexture2D.FILL_RADIAL
	gt.fill_from = Vector2(0.5, 0.5)
	gt.fill_to = Vector2(0.5, 0.0)
	gt.width = 32
	gt.height = 32
	var smat := StandardMaterial3D.new()
	smat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	smat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	smat.albedo_texture = gt
	smat.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	cs.material_override = smat
	cs.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(cs)

func set_active(is_on: bool) -> void:
	active = is_on
	visible = is_on
	if weapon_mount:
		weapon_mount.visible = is_on
	if not is_on and ads_active:
		ads_active = false
		ads_changed.emit(false)
	set_physics_process(is_on)

func set_first_person_view(is_fp: bool) -> void:
	if model_root:
		model_root.visible = not is_fp
	if weapon_mount:
		weapon_mount.visible = active

func select_weapon(idx: int) -> void:
	current_weapon = clampi(idx, 0, weapons.size() - 1)
	for i in range(weapon_nodes.size()):
		weapon_nodes[i].visible = (i == current_weapon)
	if current_weapon != 0 and ads_active:
		ads_active = false
		ads_changed.emit(false)
	reload_timer = 0.0
	muzzle_mesh.position = Vector3(0, 0.06, 0.80 if current_weapon < 2 else 0.24)
	status_changed.emit(weapons[current_weapon]["name"])

func cycle_weapon() -> void:
	select_weapon((current_weapon + 1) % weapons.size())

func start_reload() -> void:
	var w := weapons[current_weapon]
	if reload_timer > 0.0 or w["mag"] >= w["max_mag"] or w["reserve"] <= 0:
		return
	reload_timer = 1.15
	status_changed.emit("Перезарядка…")

func refill_ammo_and_heal() -> void:
	hp = 100.0
	stamina = 100.0
	weapons[0]["reserve"] = int(25 * ammo_reserve_mult)
	weapons[1]["reserve"] = int(30 * ammo_reserve_mult)
	weapons[2]["reserve"] = int(60 * ammo_reserve_mult)
	status_changed.emit("Патроны и аптечка пополнены!")

func take_damage(amount: float) -> void:
	hp = maxf(0.0, hp - amount)
	if hp <= 0.0:
		hp = 100.0
		global_position = Vector3(0, 1.0, 12)
		status_changed.emit("Вы ранены! Возврат на базу")

func step_move(delta: float, move_vec: Vector2, cam_yaw: float, sprint_want: bool, jump_pressed: bool) -> void:
	if not active:
		return

	if fire_cd > 0.0: fire_cd -= delta
	if reload_timer > 0.0:
		reload_timer -= delta
		if reload_timer <= 0.0:
			var w := weapons[current_weapon]
			var need: int = w["max_mag"] - w["mag"]
			var take: int = mini(need, w["reserve"])
			w["mag"] += take
			w["reserve"] -= take
			status_changed.emit("%s заряжен" % w["name"])

	var sprinting := sprint_want and stamina > 4.0 and move_vec.length_squared() > 0.05 and not ads_active
	if sprinting:
		stamina = maxf(0.0, stamina - 22.0 * delta)
	else:
		stamina = minf(100.0, stamina + 16.0 * delta)

	if not is_on_floor():
		velocity.y -= GRAVITY * delta
	elif jump_pressed:
		velocity.y = JUMP_VELOCITY

	var fwd := Vector3(-sin(cam_yaw), 0, -cos(cam_yaw))
	var right := Vector3(cos(cam_yaw), 0, -sin(cam_yaw))
	var dir := (fwd * move_vec.y + right * move_vec.x)
	var moving := dir.length_squared() > 0.002

	var target_spd := (SPRINT_SPEED if sprinting else (WALK_SPEED * 0.65 if ads_active else WALK_SPEED)) if moving else 0.0
	if moving:
		dir = dir.normalized()
		var target_yaw := atan2(dir.x, dir.z) if not ads_active else cam_yaw + PI
		rotation.y = lerp_angle(rotation.y, target_yaw, minf(1.0, 12.0 * delta))
		if is_on_floor():
			step_timer -= delta
			if step_timer <= 0.0:
				footstep_triggered.emit(sprinting)
				step_timer = 0.28 if sprinting else 0.44
	elif ads_active:
		rotation.y = lerp_angle(rotation.y, cam_yaw + PI, minf(1.0, 14.0 * delta))

	velocity.x = lerpf(velocity.x, dir.x * target_spd if moving else 0.0, minf(1.0, 12.0 * delta))
	velocity.z = lerpf(velocity.z, dir.z * target_spd if moving else 0.0, minf(1.0, 12.0 * delta))
	move_and_slide()

	# Anatomical 2-hand tactical rifle hold: right arm on pistol grip, left arm across chest under forend
	if moving and is_on_floor():
		walk_phase += delta * (13.0 if sprinting else 8.5)
		var swing := sin(walk_phase) * (0.72 if sprinting else 0.45)
		if leg_l: leg_l.rotation.x = swing
		if leg_r: leg_r.rotation.x = -swing
		if arm_l:
			arm_l.rotation.x = -1.16 - swing * 0.08
			arm_l.rotation.z = -0.46
		if arm_r:
			arm_r.rotation.x = -1.24 + recoil * 0.22
			arm_r.rotation.z = 0.08
	else:
		if leg_l: leg_l.rotation.x = lerpf(leg_l.rotation.x, 0.0, minf(1.0, 10.0 * delta))
		if leg_r: leg_r.rotation.x = lerpf(leg_r.rotation.x, 0.0, minf(1.0, 10.0 * delta))
		if arm_l:
			arm_l.rotation.x = lerpf(arm_l.rotation.x, -1.18, minf(1.0, 10.0 * delta))
			arm_l.rotation.z = lerpf(arm_l.rotation.z, -0.48, minf(1.0, 10.0 * delta))
		if arm_r:
			arm_r.rotation.x = lerpf(arm_r.rotation.x, -1.26 + recoil * 0.24, minf(1.0, 14.0 * delta))
			arm_r.rotation.z = lerpf(arm_r.rotation.z, 0.08, minf(1.0, 14.0 * delta))

	# Smooth recoil kick on shoulder-mounted WeaponMount
	recoil = maxf(0.0, recoil - delta * 6.5)
	weapon_mount.position = Vector3(-0.18, 1.29 + recoil * 0.02, 0.36 - recoil * 0.11)
	weapon_mount.rotation.x = -recoil * 0.16

	if flash_timer > 0.0:
		flash_timer -= delta
		if flash_timer <= 0.0:
			muzzle_mesh.visible = false

func fire_weapon(cam: Camera3D, world_root: Node3D) -> void:
	if not active or not cam or fire_cd > 0.0 or reload_timer > 0.0:
		return
	var w := weapons[current_weapon]
	if w["mag"] <= 0:
		start_reload()
		return

	w["mag"] -= 1
	fire_cd = w["cd"]
	recoil = w["recoil"]
	flash_timer = 0.06
	muzzle_mesh.visible = true

	var space := get_world_3d().direct_space_state
	var any_hit: Node3D = null
	var any_kill := false
	var last_impact := cam.global_position + (-cam.global_transform.basis.z * 50.0)

	for _p in range(int(w["pellets"])):
		var sp: float = float(w["spread"])
		var spread_v := Vector3(randf_range(-sp, sp), randf_range(-sp, sp), 0.0)
		var ray_dir: Vector3 = (-cam.global_transform.basis.z + cam.global_transform.basis * spread_v).normalized()
		var ray_end: Vector3 = cam.global_position + ray_dir * float(w["range"])
		var query := PhysicsRayQueryParameters3D.create(cam.global_position, ray_end)
		query.exclude = [self]
		var hit := space.intersect_ray(query)
		if not hit.is_empty():
			last_impact = hit.position
			var col: Object = hit.collider
			if col and col.has_method("apply_bullet_hit"):
				any_hit = col
				if col.apply_bullet_hit(ray_dir * 14.0, w["dmg"]):
					any_kill = true

	_spawn_tracer(world_root, muzzle_mesh.global_position, last_impact)
	shot_fired.emit(any_hit, last_impact, any_kill, current_weapon)
	if w["mag"] == 0:
		start_reload()

func _spawn_tracer(world_root: Node3D, from_pos: Vector3, to_pos: Vector3) -> void:
	var dist := from_pos.distance_to(to_pos)
	if dist < 0.8: return
	var beam := MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = 0.02
	cyl.bottom_radius = 0.02
	cyl.height = minf(dist, 55.0)
	cyl.radial_segments = 5
	beam.mesh = cyl
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.albedo_color = Color(1.0, 0.85, 0.36, 0.85)
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	beam.material_override = mat
	world_root.add_child(beam)
	beam.global_position = from_pos.lerp(to_pos, 0.5)
	beam.look_at(to_pos, Vector3.UP)
	beam.rotate_object_local(Vector3.RIGHT, PI * 0.5)
	var tw := world_root.create_tween()
	tw.tween_property(mat, "albedo_color:a", 0.0, 0.12)
	tw.tween_callback(beam.queue_free)
