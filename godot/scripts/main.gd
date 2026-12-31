extends Node3D

var mode: String = "foot" # "foot" | "car" | "heli"
var near_vehicle: String = ""
var is_night: bool = false
var night_blend: float = 0.0
var trophies: int = 0
var quality_level: int = 1 # 0=LOW, 1=MED, 2=HIGH

var cam_yaw: float = 0.0
var cam_pitch: float = 0.30
var camera: Camera3D
var sun: DirectionalLight3D
var world_env: WorldEnvironment
var sky_mat: ProceduralSkyMaterial

var player: PlayerController
var suv: TacticalSUV
var heli: TacticalHelicopter
var animals: Array[WildAnimal] = []
var hud: GameHUD
var audio: ProceduralAudio

func _ready() -> void:
	_setup_environment()
	_build_terrain()
	_build_water()
	_place_landmarks_and_colliders()
	_scatter_forest_with_colliders()

	audio = ProceduralAudio.new()
	add_child(audio)

	# Player (CharacterBody3D with rifle.glb)
	player = PlayerController.new()
	player.position = Vector3(0, TerrainMath.get_height(0, 12) + 0.1, 12)
	player.shot_fired.connect(_on_shot_fired)
	player.footstep_triggered.connect(func(sp): audio.play_footstep(sp))
	add_child(player)

	# Jeep 4x4 (VehicleBody3D + 4 VehicleWheel3D)
	suv = TacticalSUV.new()
	suv.position = Vector3(-9.5, TerrainMath.get_height(-9.5, 3.5) + 0.35, 3.5)
	suv.rotation.y = 0.45
	add_child(suv)

	# UH-60 Helicopter (RigidBody3D with custom aerodynamics)
	heli = TacticalHelicopter.new()
	heli.position = Vector3(14.5, TerrainMath.get_height(14.5, -1.5) + 0.60, -1.5)
	heli.rotation.y = -0.6
	add_child(heli)

	# Wildlife (10 deer + 8 boar)
	for i in range(10):
		_spawn_animal("deer")
	for i in range(8):
		_spawn_animal("boar")

	# Chase Camera
	camera = Camera3D.new()
	camera.fov = 62.0
	camera.far = 360.0
	add_child(camera)

	# HUD
	hud = GameHUD.new()
	hud.shoot_pressed.connect(_do_shoot)
	hud.interact_pressed.connect(_do_interact)
	hud.daynight_pressed.connect(_toggle_daynight)
	hud.mute_pressed.connect(func():
		var m := audio.toggle_mute()
		hud.btn_mute.text = "🔇" if m else "🔊"
	)
	hud.quality_pressed.connect(_cycle_quality)
	add_child(hud)

	_apply_quality(1) # Default MED for smooth 60 FPS on Android!
	hud.show_toast("Ridgefall 2.0 (Godot 4) · Реальная физика!")

func _setup_environment() -> void:
	world_env = WorldEnvironment.new()
	var env := Environment.new()
	sky_mat = ProceduralSkyMaterial.new()
	sky_mat.sky_top_color = Color(0.18, 0.47, 0.78)
	sky_mat.sky_horizon_color = Color(0.95, 0.85, 0.70)
	sky_mat.ground_bottom_color = Color(0.28, 0.36, 0.24)
	sky_mat.ground_horizon_color = Color(0.88, 0.82, 0.72)

	var sky := Sky.new()
	sky.sky_material = sky_mat
	env.sky = sky
	env.background_mode = Environment.BG_SKY
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_energy = 0.72
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.fog_enabled = true
	env.fog_light_color = Color(0.84, 0.89, 0.94)
	env.fog_density = 0.0038
	world_env.environment = env
	add_child(world_env)

	sun = DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-48, -38, 0)
	sun.light_color = Color(1.0, 0.94, 0.82)
	sun.light_energy = 1.65
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 75.0
	add_child(sun)

func _build_terrain() -> void:
	var segs := 88
	var size := TerrainMath.WORLD_SIZE
	var half := TerrainMath.WORLD_HALF
	var step := size / float(segs)

	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)

	var c_grass_a := Color(0.32, 0.54, 0.22)
	var c_grass_b := Color(0.42, 0.62, 0.25)
	var c_dirt := Color(0.72, 0.54, 0.34)
	var c_sand := Color(0.78, 0.70, 0.50)
	var c_rock := Color(0.48, 0.46, 0.42)
	var c_snow := Color(0.92, 0.95, 0.98)

	var grid_pts: Array[Vector3] = []
	var grid_cols: Array[Color] = []
	var grid_uvs: Array[Vector2] = []
	var grid_norms: Array[Vector3] = []

	for gz in range(segs + 1):
		for gx in range(segs + 1):
			var x := -half + gx * step
			var z := -half + gz * step
			var y := TerrainMath.get_height(x, z)
			var n := TerrainMath.get_normal(x, z)
			var slope := 1.0 - n.y
			var rd := TerrainMath.get_road_distance(x, z)

			var col: Color
			if y < TerrainMath.WATER_LEVEL + 0.9:
				col = c_sand
			elif y < 14.0:
				col = c_grass_a.lerp(c_grass_b, (sin(x * 0.08) * cos(z * 0.08) + 1.0) * 0.5)
			elif y < 26.0:
				col = c_grass_a.lerp(c_rock, clampf((y - 14.0) / 12.0, 0.0, 1.0))
			else:
				col = c_rock.lerp(c_snow, clampf((y - 26.0) / 10.0, 0.0, 1.0))

			if slope > 0.24 and y > TerrainMath.WATER_LEVEL + 1.0:
				col = col.lerp(c_rock, clampf((slope - 0.24) / 0.28, 0.0, 1.0) * 0.85)
			if rd < 5.6 and y > TerrainMath.WATER_LEVEL + 0.6:
				col = col.lerp(c_dirt, clampf(1.0 - (rd - 3.6) / 2.0, 0.0, 1.0) * 0.92)

			grid_pts.append(Vector3(x, y, z))
			grid_cols.append(col)
			grid_uvs.append(Vector2(gx * 0.38, gz * 0.38))
			grid_norms.append(n)

	var stride := segs + 1
	for gz in range(segs):
		for gx in range(segs):
			var i0 := gz * stride + gx
			var i1 := i0 + 1
			var i2 := i0 + stride
			var i3 := i2 + 1
			for idx in [i0, i1, i3, i0, i3, i2]:
				st.set_color(grid_cols[idx])
				st.set_uv(grid_uvs[idx])
				st.set_normal(grid_norms[idx])
				st.add_vertex(grid_pts[idx])

	var mesh := st.commit()
	var mat := StandardMaterial3D.new()
	mat.vertex_color_use_as_albedo = true
	var g_alb: Texture2D = load("res://textures/ground_albedo.png")
	var g_rgh: Texture2D = load("res://textures/ground_roughness.png")
	var g_nrm: Texture2D = load("res://textures/ground_normal.png")
	if g_alb: mat.albedo_texture = g_alb
	if g_rgh: mat.roughness_texture = g_rgh
	if g_nrm:
		mat.normal_enabled = true
		mat.normal_texture = g_nrm
		mat.normal_scale = 0.85
	mat.roughness = 0.95
	mesh.surface_set_material(0, mat)

	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	add_child(mi)

	# Real physics terrain collider!
	var body := StaticBody3D.new()
	var col := CollisionShape3D.new()
	col.shape = mesh.create_trimesh_shape()
	body.add_child(col)
	add_child(body)

func _build_water() -> void:
	var w := MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = 43.0
	cyl.bottom_radius = 43.0
	cyl.height = 0.2
	cyl.radial_segments = 28
	w.mesh = cyl
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.16, 0.64, 0.78, 0.82)
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.roughness = 0.14
	mat.metallic = 0.25
	w.material_override = mat
	w.position = Vector3(-68, TerrainMath.WATER_LEVEL, 56)
	add_child(w)

func _spawn_static_glb(path: String, pos: Vector3, yaw: float, box_size: Vector3, box_offset: Vector3) -> void:
	var scene: PackedScene = load(path)
	if not scene:
		return
	var sb := StaticBody3D.new()
	sb.position = pos
	sb.rotation.y = yaw
	sb.add_child(scene.instantiate())

	var cs := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = box_size
	cs.shape = shape
	cs.position = box_offset
	sb.add_child(cs)
	add_child(sb)

func _place_landmarks_and_colliders() -> void:
	_spawn_static_glb("res://models/wooden_cabin.glb", Vector3(-2, TerrainMath.get_height(-2, -13), -13), 0.22, Vector3(4.6, 3.8, 4.4), Vector3(0, 1.9, 0))
	_spawn_static_glb("res://models/watchtower.glb", Vector3(42, TerrainMath.get_height(42, -38), -38), -0.75, Vector3(3.6, 8.2, 3.6), Vector3(0, 4.1, 0))
	_spawn_static_glb("res://models/helipad.glb", Vector3(14.5, TerrainMath.get_height(14.5, -1.5), -1.5), 0.0, Vector3(10.2, 0.45, 10.2), Vector3(0, 0.22, 0))

func _scatter_forest_with_colliders() -> void:
	var pine_scn: PackedScene = load("res://models/pine_tree.glb")
	var oak_scn: PackedScene = load("res://models/broadleaf_tree.glb")
	var rock_scn: PackedScene = load("res://models/rock_boulder.glb")
	var rng := RandomNumberGenerator.new()
	rng.seed = 421337

	for i in range(110):
		var ang := rng.randf() * TAU
		var r := 26.0 + sqrt(rng.randf()) * 145.0
		var x := cos(ang) * r
		var z := sin(ang) * r
		if TerrainMath.is_on_lake(x, z): continue
		if Vector2(x - 42, z + 38).length() < 12.0: continue
		if TerrainMath.get_road_distance(x, z) < 7.8: continue
		var y := TerrainMath.get_height(x, z)
		if y < TerrainMath.WATER_LEVEL + 0.8 or y > 31.0: continue

		var is_pine := (i % 3 != 0)
		var sc := rng.randf_range(0.95, 1.50)
		var sb := StaticBody3D.new()
		sb.position = Vector3(x, y - 0.12, z)
		sb.rotation.y = rng.randf() * TAU
		sb.scale = Vector3.ONE * sc
		sb.add_child((pine_scn if is_pine else oak_scn).instantiate())

		var cs := CollisionShape3D.new()
		var cyl := CylinderShape3D.new()
		cyl.radius = 0.42
		cyl.height = 4.6
		cs.shape = cyl
		cs.position = Vector3(0, 2.3, 0)
		sb.add_child(cs)
		add_child(sb)

	for i in range(42):
		var ang := rng.randf() * TAU
		var r := 22.0 + sqrt(rng.randf()) * 140.0
		var x := cos(ang) * r
		var z := sin(ang) * r
		if TerrainMath.is_on_lake(x, z) or TerrainMath.get_road_distance(x, z) < 7.5: continue
		var y := TerrainMath.get_height(x, z)
		if y < TerrainMath.WATER_LEVEL + 0.8 or y > 30.0: continue

		var sc := rng.randf_range(0.8, 1.7)
		var sb := StaticBody3D.new()
		sb.position = Vector3(x, y - 0.18, z)
		sb.rotation.y = rng.randf() * TAU
		sb.scale = Vector3.ONE * sc
		sb.add_child(rock_scn.instantiate())

		var cs := CollisionShape3D.new()
		var sp := SphereShape3D.new()
		sp.radius = 1.0
		cs.shape = sp
		cs.position = Vector3(0, 0.55, 0)
		sb.add_child(cs)
		add_child(sb)

func _random_animal_pos() -> Vector3:
	for i in range(40):
		var ang := randf() * TAU
		var r := 26.0 + randf() * 98.0
		var x := cos(ang) * r
		var z := sin(ang) * r
		if TerrainMath.is_on_lake(x, z): continue
		var y := TerrainMath.get_height(x, z)
		if y > TerrainMath.WATER_LEVEL + 0.8 and y < 22.0:
			return Vector3(x, y + 0.2, z)
	return Vector3(28, TerrainMath.get_height(28, 28) + 0.2, 28)

func _spawn_animal(kind: String) -> void:
	var a := WildAnimal.new()
	a.setup(kind, _on_animal_killed)
	a.position = _random_animal_pos()
	add_child(a)
	animals.append(a)

func _on_animal_killed(a: WildAnimal) -> void:
	trophies += 1
	hud.trophy_lbl.text = "🎯 %d" % trophies
	hud.show_toast("🏆 Добыт олень! +1" if a.species == "deer" else "🏆 Добыт кабан! +1")
	a.position = _random_animal_pos()
	a.hp = 1 if a.species == "deer" else 2
	a.flee_timer = 0.0

func _on_shot_fired(hit_animal: Node3D, _hit_pos: Vector3, _is_kill: bool) -> void:
	audio.play_gunshot()
	for a in animals:
		a.scare_from(player.global_position)
	if hit_animal:
		audio.play_hit_confirm()
		hud.flash_hit()

func _do_shoot() -> void:
	if mode == "foot":
		player.fire_rifle(camera, self)

func _do_interact() -> void:
	if mode == "foot":
		if near_vehicle == "car":
			mode = "car"
			player.set_active(false)
			suv.is_driven = true
			cam_yaw = suv.rotation.y + PI
			audio.play_latch()
		elif near_vehicle == "heli":
			mode = "heli"
			player.set_active(false)
			heli.is_piloted = true
			cam_yaw = heli.rotation.y + PI
			audio.play_latch()
	elif mode == "car":
		mode = "foot"
		suv.is_driven = false
		var side := suv.global_transform.basis.x
		player.global_position = suv.global_position + side * -2.6 + Vector3(0, 0.5, 0)
		player.set_active(true)
		audio.play_latch()
	elif mode == "heli":
		var ground_y := TerrainMath.get_height(heli.global_position.x, heli.global_position.z)
		if heli.global_position.y - ground_y < 4.5:
			mode = "foot"
			heli.is_piloted = false
			var side := heli.global_transform.basis.x
			player.global_position = heli.global_position + side * -3.4 + Vector3(0, 0.5, 0)
			player.set_active(true)
			audio.play_latch()

func _toggle_daynight() -> void:
	is_night = not is_night
	hud.btn_daynight.text = "🌙 Ночь" if is_night else "☀ День"
	hud.show_toast("🌙 Ночь — включены фары!" if is_night else "☀ День — светлая долина")

func _cycle_quality() -> void:
	quality_level = (quality_level + 1) % 3
	_apply_quality(quality_level)

func _apply_quality(level: int) -> void:
	quality_level = level
	if level == 0:
		sun.shadow_enabled = false
		get_viewport().scaling_3d_scale = 0.78
		hud.btn_quality.text = "НИЗК"
	elif level == 1:
		sun.shadow_enabled = true
		sun.directional_shadow_max_distance = 52.0
		get_viewport().scaling_3d_scale = 0.90
		hud.btn_quality.text = "СРЕД"
	else:
		sun.shadow_enabled = true
		sun.directional_shadow_max_distance = 90.0
		get_viewport().scaling_3d_scale = 1.0
		hud.btn_quality.text = "ВЫС"

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo:
		match event.keycode:
			KEY_E: _do_interact()
			KEY_F: _do_shoot()
			KEY_N: _toggle_daynight()
			KEY_M:
				var m := audio.toggle_mute()
				hud.btn_mute.text = "🔇" if m else "🔊"
	elif event is InputEventMouseMotion and Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT):
		cam_yaw -= event.relative.x * 0.005
		cam_pitch = clampf(cam_pitch + event.relative.y * 0.004, 0.08, 1.15)

func _get_move_input() -> Vector2:
	var v := hud.joy_vec
	if Input.is_key_pressed(KEY_A) or Input.is_key_pressed(KEY_LEFT): v.x -= 1.0
	if Input.is_key_pressed(KEY_D) or Input.is_key_pressed(KEY_RIGHT): v.x += 1.0
	if Input.is_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP): v.y += 1.0
	if Input.is_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN): v.y -= 1.0
	if v.length() > 1.0:
		v = v.normalized()
	return v

func _physics_process(delta: float) -> void:
	var look := hud.consume_look()
	cam_yaw -= look.x * 0.0055
	cam_pitch = clampf(cam_pitch + look.y * 0.0045, 0.08, 1.15)

	var mv := _get_move_input()
	var sprint := hud.holding_sprint or Input.is_key_pressed(KEY_SHIFT)
	var jump := hud.consume_jump() or Input.is_key_pressed(KEY_SPACE)
	var climb := 0.0
	if hud.holding_up or Input.is_key_pressed(KEY_SPACE): climb += 1.0
	if hud.holding_down or Input.is_key_pressed(KEY_CTRL) or Input.is_key_pressed(KEY_C): climb -= 1.0

	if mode == "foot":
		player.step_move(delta, mv, cam_yaw, sprint, jump)
	suv.drive_step(delta, mv, sprint, Input.is_key_pressed(KEY_SPACE) and mode == "car")
	heli.flight_step(delta, mv, climb, sprint)

	_update_daynight(delta)
	_update_proximity_and_hud(delta)
	_update_camera(delta)

	var spd: float = suv.get_speed_kmh() if mode == "car" else (heli.get_speed_kmh() if mode == "heli" else player.velocity.length() * 3.6)
	audio.update_motor(mode, spd, heli.rotor_rpm)

func _update_daynight(delta: float) -> void:
	night_blend = lerpf(night_blend, 1.0 if is_night else 0.0, minf(1.0, 2.2 * delta))
	sky_mat.sky_top_color = Color(0.18, 0.47, 0.78).lerp(Color(0.03, 0.05, 0.14), night_blend)
	sky_mat.sky_horizon_color = Color(0.95, 0.85, 0.70).lerp(Color(0.10, 0.16, 0.28), night_blend)
	world_env.environment.fog_light_color = Color(0.84, 0.89, 0.94).lerp(Color(0.06, 0.10, 0.18), night_blend)
	world_env.environment.ambient_light_energy = lerpf(0.72, 0.25, night_blend)
	sun.light_color = Color(1.0, 0.94, 0.82).lerp(Color(0.55, 0.72, 1.0), night_blend)
	sun.light_energy = lerpf(1.65, 0.42, night_blend)
	suv.set_headlights(maxf(0.0, (night_blend - 0.2) * 14.0))

func _update_proximity_and_hud(_delta: float) -> void:
	if mode == "foot":
		var dc := player.global_position.distance_to(suv.global_position)
		var dh := player.global_position.distance_to(heli.global_position)
		if dc < 6.0 and dc <= dh:
			near_vehicle = "car"
			hud.prompt_lbl.text = "[E] Джип 4×4"
			hud.prompt_panel.visible = true
			hud.btn_vehicle.visible = true
		elif dh < 7.8:
			near_vehicle = "heli"
			hud.prompt_lbl.text = "[E] Вертолёт UH-60"
			hud.prompt_panel.visible = true
			hud.btn_vehicle.visible = true
		else:
			near_vehicle = ""
			hud.prompt_panel.visible = false
			hud.btn_vehicle.visible = false
		hud.btn_down.visible = false
		hud.btn_shoot.visible = true
		hud.crosshair.visible = true
		hud.mode_lbl.text = "ПЕШКОМ"
	elif mode == "car":
		near_vehicle = ""
		hud.prompt_lbl.text = "[E] Выйти"
		hud.prompt_panel.visible = true
		hud.btn_vehicle.visible = true
		hud.btn_down.visible = false
		hud.btn_shoot.visible = false
		hud.crosshair.visible = false
		hud.mode_lbl.text = "ДЖИП 4×4"
	else:
		var gy := TerrainMath.get_height(heli.global_position.x, heli.global_position.z)
		var can_exit := (heli.global_position.y - gy) < 4.5
		hud.prompt_lbl.text = "[E] Выйти" if can_exit else "Снизьтесь"
		hud.prompt_panel.visible = true
		hud.btn_vehicle.visible = can_exit
		hud.btn_down.visible = true
		hud.btn_shoot.visible = false
		hud.crosshair.visible = false
		hud.mode_lbl.text = "UH-60"

	hud.fps_lbl.text = "%d FPS" % Engine.get_frames_per_second()
	var active_node: Node3D = suv if mode == "car" else (heli if mode == "heli" else player)
	var spd := suv.get_speed_kmh() if mode == "car" else (heli.get_speed_kmh() if mode == "heli" else player.velocity.length() * 3.6)
	var agl := maxf(0.0, active_node.global_position.y - TerrainMath.get_height(active_node.global_position.x, active_node.global_position.z))
	hud.speed_lbl.text = "%d км/ч" % int(round(spd))
	hud.alt_lbl.text = "ALT %d м" % int(round(agl))

func _update_camera(delta: float) -> void:
	var target: Node3D = suv if mode == "car" else (heli if mode == "heli" else player)
	var dist := 11.5 if mode == "car" else (17.5 if mode == "heli" else 7.8)
	var h_off := 2.0 if mode == "car" else (2.8 if mode == "heli" else 1.75)

	var look_at_pt := target.global_position + Vector3(0, h_off, 0)
	var desired := look_at_pt + Vector3(
		sin(cam_yaw) * cos(cam_pitch) * dist,
		sin(cam_pitch) * dist,
		cos(cam_yaw) * cos(cam_pitch) * dist
	)
	var min_y := TerrainMath.get_height(desired.x, desired.z) + 1.1
	if desired.y < min_y:
		desired.y = min_y

	camera.global_position = camera.global_position.lerp(desired, minf(1.0, 9.5 * delta))
	camera.look_at(look_at_pt, Vector3.UP)
