extends Node3D

var world_env: WorldEnvironment
var sun: DirectionalLight3D
var sky_mat: PanoramaSkyMaterial
var sun_shafts: Node3D
var weather_fx: GPUParticles3D
var hud: RallyHUD
var refl_probe: ReflectionProbe

var player_car: RallyCar
var racers: Array[RallyCar] = []
var camera: Camera3D
var cam_mode: int = 0 # 0=chase, 1=close/hood

var race_time: float = 0.0
var finished: bool = false
var hud_timer: float = 0.0

func _ready() -> void:
	Engine.max_fps = 60
	_setup_env_and_lighting()
	_build_terrain()
	_build_road_mesh()
	_populate_village_and_track_props()
	_build_sun_shafts()
	_build_weather_particles()
	_spawn_cars()

	refl_probe = ReflectionProbe.new()
	refl_probe.size = Vector3(32, 12, 32)
	refl_probe.update_mode = ReflectionProbe.UPDATE_ONCE
	add_child(refl_probe)

	camera = Camera3D.new()
	camera.fov = 60.0
	camera.far = 420.0
	add_child(camera)

	hud = RallyHUD.new()
	hud.menu_pressed.connect(func(): GameState.back_to_menu())
	hud.tod_pressed.connect(_cycle_tod)
	hud.rain_pressed.connect(_toggle_rain)
	hud.cam_pressed.connect(func(): cam_mode = (cam_mode + 1) % 2)
	add_child(hud)

	_apply_tod(GameState.time_of_day)

func _setup_env_and_lighting() -> void:
	world_env = WorldEnvironment.new()
	var env := Environment.new()
	sky_mat = PanoramaSkyMaterial.new()
	var sky := Sky.new()
	sky.sky_material = sky_mat
	env.sky = sky
	env.background_mode = Environment.BG_SKY if GameState.gfx["hdri_sky"] else Environment.BG_COLOR
	env.background_color = Color(0.28, 0.36, 0.48)
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY if GameState.gfx["hdri_sky"] else Environment.AMBIENT_SOURCE_COLOR
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 0.78
	env.fog_enabled = true
	env.fog_density = 0.0020
	env.glow_enabled = GameState.gfx["bloom"]
	env.glow_intensity = 0.34
	env.glow_bloom = 0.14
	env.adjustment_enabled = GameState.gfx["color_grading"]
	env.adjustment_brightness = 0.98
	env.adjustment_contrast = 1.09
	env.adjustment_saturation = 1.12
	world_env.environment = env
	add_child(world_env)

	sun = DirectionalLight3D.new()
	sun.shadow_enabled = GameState.gfx["soft_shadows"]
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	sun.directional_shadow_max_distance = 58.0
	add_child(sun)

func _apply_tod(tod: String) -> void:
	GameState.time_of_day = tod
	var env := world_env.environment
	if tod == "golden":
		sky_mat.panorama = load("res://hdris/bambanani_sunset.hdr")
		sky_mat.energy_multiplier = 1.15
		env.fog_light_color = Color(0.86, 0.58, 0.36)
		env.ambient_light_energy = 0.65
		sun.rotation_degrees = Vector3(-16, -42, 0)
		sun.light_color = Color(1.0, 0.80, 0.52)
		sun.light_energy = 1.35
	elif tod == "day":
		sky_mat.panorama = load("res://hdris/noon_grass.hdr")
		sky_mat.energy_multiplier = 0.92
		env.fog_light_color = Color(0.66, 0.80, 0.94)
		env.ambient_light_energy = 0.52
		sun.rotation_degrees = Vector3(-48, -32, 0)
		sun.light_color = Color(1.0, 0.95, 0.86)
		sun.light_energy = 0.82
	else:
		sky_mat.panorama = load("res://hdris/farm_sunset.hdr")
		sky_mat.energy_multiplier = 0.22
		env.fog_light_color = Color(0.11, 0.16, 0.28)
		env.ambient_light_energy = 0.40
		sun.rotation_degrees = Vector3(-36, 48, 0)
		sun.light_color = Color(0.56, 0.72, 1.0)
		sun.light_energy = 0.58

	var night := (tod == "night")
	if sun_shafts:
		sun_shafts.visible = (GameState.gfx["volumetric_light"] and not night)
	for c in racers:
		c.set_headlights(night)

func _cycle_tod() -> void:
	var order := ["golden", "day", "night"]
	_apply_tod(order[(order.find(GameState.time_of_day) + 1) % 3])

func _toggle_rain() -> void:
	GameState.rain_enabled = not GameState.rain_enabled
	if weather_fx:
		weather_fx.emitting = (GameState.rain_enabled and GameState.gfx["particles"])

func _build_terrain() -> void:
	var segs := 68
	var size := 560.0
	var half := size * 0.5
	var step := size / float(segs)
	var winter := GameState.is_winter()

	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)

	var pts: Array[Vector3] = []
	var cols: Array[Color] = []
	var uvs: Array[Vector2] = []

	for gz in range(segs + 1):
		for gx in range(segs + 1):
			var x := -half + gx * step
			var z := -half + gz * step
			var y := TrackMath.get_terrain_height(x, z)
			var col: Color
			if winter:
				col = Color(0.68, 0.75, 0.84) if y < 22.0 else Color(0.76, 0.82, 0.90)
				if GameState.gfx["subsurface_snow"] and y > 18.0:
					col = col.lerp(Color(0.64, 0.78, 0.94), 0.35)
			else:
				if y > 26.0:
					col = Color(0.82, 0.86, 0.92)
				elif y > 13.0:
					col = Color(0.42, 0.40, 0.38)
				else:
					var n := (sin(x * 0.06) * cos(z * 0.06) + 1.0) * 0.5
					col = Color(0.24, 0.42, 0.16).lerp(Color(0.36, 0.52, 0.20), n)
			pts.append(Vector3(x, y, z))
			cols.append(col)
			uvs.append(Vector2(gx * 0.5, gz * 0.5))

	var stride := segs + 1
	for gz in range(segs):
		for gx in range(segs):
			var i0 := gz * stride + gx
			var i1 := i0 + 1
			var i2 := i0 + stride
			var i3 := i2 + 1
			for idx in [i0, i1, i3, i0, i3, i2]:
				st.set_color(cols[idx])
				st.set_uv(uvs[idx])
				st.add_vertex(pts[idx])
	st.generate_normals()
	var mesh := st.commit()

	var mat := StandardMaterial3D.new()
	mat.vertex_color_use_as_albedo = true
	if GameState.gfx["noise_detail"]:
		mat.albedo_texture = load("res://textures/cc0/snow_02_albedo.jpg" if winter else "res://textures/cc0/aerial_grass_rock_albedo.jpg")
	if GameState.gfx["normal_maps"]:
		mat.normal_enabled = true
		mat.normal_texture = load("res://textures/cc0/snow_02_normal.jpg" if winter else "res://textures/cc0/aerial_grass_rock_normal.jpg")
	if GameState.gfx["roughness_maps"]:
		mat.roughness_texture = load("res://textures/cc0/snow_02_roughness.jpg" if winter else "res://textures/cc0/aerial_grass_rock_roughness.jpg")
	mat.roughness = 0.72 if winter else 0.90
	mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	mesh.surface_set_material(0, mat)

	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	add_child(mi)

	var sb := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	cs.shape = mesh.create_trimesh_shape()
	sb.add_child(cs)
	add_child(sb)

func _build_road_mesh() -> void:
	var n := TrackMath.SAMPLES
	var hw := TrackMath.ROAD_HALF_WIDTH
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)

	for i in range(n):
		var t0 := float(i) / float(n)
		var t1 := float(i + 1) / float(n)
		var p0 := TrackMath.get_point_at_t(t0)
		var p1 := TrackMath.get_point_at_t(t1)
		var r0 := TrackMath.get_right_at_t(t0) * hw
		var r1 := TrackMath.get_right_at_t(t1) * hw
		var v_l0 := p0 - r0 + Vector3(0, 0.08, 0)
		var v_r0 := p0 + r0 + Vector3(0, 0.08, 0)
		var v_l1 := p1 - r1 + Vector3(0, 0.08, 0)
		var v_r1 := p1 + r1 + Vector3(0, 0.08, 0)
		var u0 := float(i) * 0.55
		var u1 := float(i + 1) * 0.55

		st.set_uv(Vector2(0, u0)); st.add_vertex(v_l0)
		st.set_uv(Vector2(1, u1)); st.add_vertex(v_r1)
		st.set_uv(Vector2(1, u0)); st.add_vertex(v_r0)

		st.set_uv(Vector2(0, u0)); st.add_vertex(v_l0)
		st.set_uv(Vector2(0, u1)); st.add_vertex(v_l1)
		st.set_uv(Vector2(1, u1)); st.add_vertex(v_r1)

	st.generate_normals()
	var mesh := st.commit()
	var winter := GameState.is_winter()

	var mat := StandardMaterial3D.new()
	mat.albedo_texture = load("res://textures/snow_road_albedo.png" if winter else "res://textures/asphalt_albedo.png")
	if GameState.gfx["normal_maps"]:
		mat.normal_enabled = true
		mat.normal_texture = load("res://textures/cc0/snow_02_normal.jpg" if winter else "res://textures/cc0/asphalt_02_normal.jpg")
	if GameState.gfx["roughness_maps"]:
		mat.roughness_texture = load("res://textures/cc0/snow_02_roughness.jpg" if winter else "res://textures/cc0/asphalt_02_roughness.jpg")
	# Glossy wet puddle reflection sheen!
	mat.metallic = 0.28 if (GameState.gfx["puddle_reflections"] and not winter) else 0.05
	mat.roughness = 0.36 if (GameState.gfx["puddle_reflections"] and not winter) else 0.62
	mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	mesh.surface_set_material(0, mat)

	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	add_child(mi)

	var sb := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	cs.shape = mesh.create_trimesh_shape()
	sb.add_child(cs)
	add_child(sb)

func _place_prop(path: String, pos: Vector3, yaw: float) -> void:
	var scn: PackedScene = load(path)
	if not scn: return
	var inst: Node3D = scn.instantiate()
	inst.position = pos
	inst.rotation.y = yaw
	if path.find("town_") != -1 or path.find("garage") != -1:
		var wood_alb: Texture2D = load("res://textures/cc0/wood_planks_albedo.jpg")
		var wood_nrm: Texture2D = load("res://textures/cc0/wood_planks_normal.jpg")
		var stone_alb: Texture2D = load("res://textures/cc0/stone_wall_albedo.jpg")
		var stone_nrm: Texture2D = load("res://textures/cc0/stone_wall_normal.jpg")
		for mi in inst.find_children("*", "MeshInstance3D", true, false):
			var mn := mi as MeshInstance3D
			if not mn or not mn.mesh: continue
			for si in range(mn.mesh.get_surface_count()):
				var sm := mn.get_active_material(si) as StandardMaterial3D
				if not sm: continue
				var mname := sm.resource_name.to_lower()
				if mname.find("wood") != -1:
					sm.albedo_texture = wood_alb
					sm.normal_enabled = true; sm.normal_texture = wood_nrm
					sm.uv1_triplanar = true; sm.uv1_scale = Vector3(0.45, 0.45, 0.45)
					sm.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
				elif mname.find("stone") != -1 or mname.find("base") != -1 or mname.find("plaster") != -1 or mname.find("wall") != -1:
					sm.albedo_texture = stone_alb
					sm.normal_enabled = true; sm.normal_texture = stone_nrm
					sm.uv1_triplanar = true; sm.uv1_scale = Vector3(0.40, 0.40, 0.40)
					sm.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	add_child(inst)

func _populate_village_and_track_props() -> void:
	var buildings := ["res://models/town_chalet.glb", "res://models/town_house.glb", "res://models/rally_garage.glb"]
	for i in range(0, TrackMath.SAMPLES, 4):
		var t := float(i) / float(TrackMath.SAMPLES)
		var p := TrackMath.get_point_at_t(t)
		var r := TrackMath.get_right_at_t(t)
		var fwd := TrackMath.get_tangent_at_t(t)
		var yaw := atan2(fwd.x, fwd.z)

		# Street lamps along road shoulders (glowing at night!)
		if i % 8 == 0:
			var lp := p + r * 6.8
			_place_prop("res://models/street_lamp.glb", lp, yaw + PI * 0.5)
		# Guardrails & chevrons on outer curves
		if i % 12 == 0:
			_place_prop("res://models/guardrail.glb", p - r * 6.6, yaw)
		elif i % 12 == 4:
			_place_prop("res://models/rally_chevron.glb", p + r * 7.2, yaw + PI)
		elif i % 16 == 8:
			_place_prop("res://models/tire_barrier.glb", p - r * 6.8, yaw)

		# Detailed European/Alpine Village Street around start/finish (i = 0..40)
		if i >= 0 and i <= 40 and i % 4 == 0:
			var b_path: String = buildings[(i / 4) % buildings.size()]
			var side := 1.0 if (i % 8 == 0) else -1.0
			var bp := p + r * (14.2 * side)
			bp.y = TrackMath.get_terrain_height(bp.x, bp.z) - 0.45
			_place_prop(b_path, bp, yaw + (PI * 0.5 if side < 0 else -PI * 0.5))

	# Start/Finish Rally Gantry Banner (high enough so chase cam never hits it)
	var sp := TrackMath.get_point_at_t(0.0)
	var sfwd := TrackMath.get_tangent_at_t(0.0)
	var syaw := atan2(sfwd.x, sfwd.z)
	var gantry := Node3D.new()
	gantry.position = sp
	gantry.rotation.y = syaw
	for sx in [-6.4, 6.4]:
		var post := MeshInstance3D.new()
		var pm := BoxMesh.new(); pm.size = Vector3(0.5, 7.2, 0.5)
		post.mesh = pm; post.position = Vector3(sx, 3.6, 0)
		gantry.add_child(post)
	var bar := MeshInstance3D.new()
	var bm := BoxMesh.new(); bm.size = Vector3(13.4, 1.0, 0.5)
	bar.mesh = bm; bar.position = Vector3(0, 6.8, 0)
	var bmat := StandardMaterial3D.new()
	bmat.albedo_color = Color(0.88, 0.16, 0.12)
	bmat.emission_enabled = true; bmat.emission = Color(0.95, 0.22, 0.14); bmat.emission_energy_multiplier = 0.8
	bar.material_override = bmat
	gantry.add_child(bar)
	add_child(gantry)

	# MultiMesh Alpine Pine Forest (1 batch = super high FPS!)
	var pine_path := "res://models/alpine_pine_snow.glb" if GameState.is_winter() else "res://models/alpine_pine.glb"
	var p_scn: PackedScene = load(pine_path)
	if not p_scn: return
	var temp: Node3D = p_scn.instantiate()
	var rng := RandomNumberGenerator.new(); rng.seed = 2027
	var xforms: Array[Transform3D] = []
	for _k in range(140):
		var x := rng.randf_range(-210.0, 210.0)
		var z := rng.randf_range(-210.0, 210.0)
		var ct := TrackMath.get_closest_t(Vector3(x, 0, z))
		var cp := TrackMath.get_point_at_t(ct)
		if Vector2(x - cp.x, z - cp.z).length() < 16.0: continue
		var y := TrackMath.get_terrain_height(x, z)
		if y > 34.0: continue
		var sc := rng.randf_range(0.9, 1.55)
		xforms.append(Transform3D(Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3.ONE * sc), Vector3(x, y - 0.3, z)))
	for src in temp.find_children("*", "MeshInstance3D", true, false):
		var mi_src := src as MeshInstance3D
		if not mi_src or not mi_src.mesh: continue
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = mi_src.mesh
		mm.instance_count = xforms.size()
		for idx in range(xforms.size()):
			mm.set_instance_transform(idx, xforms[idx] * mi_src.transform)
		var mmi := MultiMeshInstance3D.new()
		mmi.multimesh = mm
		mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(mmi)
	temp.queue_free()

func _build_sun_shafts() -> void:
	sun_shafts = Node3D.new()
	var smat := StandardMaterial3D.new()
	smat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	smat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	smat.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	smat.albedo_color = Color(1.0, 0.84, 0.54, 0.04)
	smat.cull_mode = BaseMaterial3D.CULL_DISABLED
	smat.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	for p in [Vector3(96, 18, 0), Vector3(60, 22, 65), Vector3(-68, 22, 48)]:
		var beam := MeshInstance3D.new()
		var q := QuadMesh.new(); q.size = Vector2(12, 54)
		beam.mesh = q; beam.position = p; beam.rotation_degrees = Vector3(-16, -42, -32)
		beam.material_override = smat; beam.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		sun_shafts.add_child(beam)
	add_child(sun_shafts)

func _build_weather_particles() -> void:
	weather_fx = GPUParticles3D.new()
	weather_fx.amount = 140
	weather_fx.lifetime = 1.4
	weather_fx.emitting = (GameState.rain_enabled and GameState.gfx["particles"])
	var pm := ParticleProcessMaterial.new()
	pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	pm.emission_box_extents = Vector3(26, 2, 26)
	var winter := GameState.is_winter()
	pm.direction = Vector3(0.08 if winter else 0.0, -1.0, 0.0)
	pm.spread = 8.0
	pm.initial_velocity_min = 3.0 if winter else 18.0
	pm.initial_velocity_max = 5.5 if winter else 26.0
	weather_fx.process_material = pm
	var mesh: Mesh
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	if winter:
		var sp := SphereMesh.new(); sp.radius = 0.07; sp.height = 0.14; sp.radial_segments = 4; sp.rings = 2
		mat.albedo_color = Color(0.95, 0.98, 1.0, 0.85)
		sp.material = mat; mesh = sp
	else:
		var bm := BoxMesh.new(); bm.size = Vector3(0.025, 0.55, 0.025)
		mat.albedo_color = Color(0.76, 0.86, 1.0, 0.52)
		bm.material = mat; mesh = bm
	weather_fx.draw_pass_1 = mesh
	add_child(weather_fx)

func _spawn_cars() -> void:
	var start_t := 0.04
	var p0 := TrackMath.get_point_at_t(start_t)
	var fwd := TrackMath.get_tangent_at_t(start_t)
	var right := TrackMath.get_right_at_t(start_t)
	var yaw := atan2(fwd.x, fwd.z)

	player_car = RallyCar.new()
	player_car.model_path = "res://models/rally_car.glb"
	player_car.position = p0 + Vector3(0, 0.55, 0) - right * 1.8
	player_car.rotation.y = yaw
	add_child(player_car)
	racers.append(player_car)

	if GameState.is_race():
		var ai_specs := [
			["res://models/rally_car_blue.glb", 2.0, 6.5, 0.96],
			["res://models/rally_car_yellow.glb", -2.0, 12.5, 0.90],
			["res://models/rally_car_white.glb", 2.0, 18.5, 0.86],
		]
		for spec in ai_specs:
			var ai := RallyCar.new()
			ai.model_path = str(spec[0])
			ai.is_ai = true
			ai.ai_offset_lat = float(spec[1])
			ai.ai_speed_mult = float(spec[3])
			ai.position = p0 + fwd * float(spec[2]) + right * float(spec[1]) + Vector3(0, 0.65, 0)
			ai.rotation.y = yaw
			add_child(ai)
			racers.append(ai)

func _physics_process(delta: float) -> void:
	if not finished:
		race_time += delta
		var th := 0.0
		if hud.holding_fwd or Input.is_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP): th += 1.0
		if hud.holding_back or Input.is_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN): th -= 1.0
		var st := 0.0
		if hud.holding_left or Input.is_key_pressed(KEY_A) or Input.is_key_pressed(KEY_LEFT): st += 1.0
		if hud.holding_right or Input.is_key_pressed(KEY_D) or Input.is_key_pressed(KEY_RIGHT): st -= 1.0
		var hb := hud.holding_brake or Input.is_key_pressed(KEY_SPACE)
		player_car.drive_input(delta, th, st, hb)

		for c in racers:
			if c.is_ai:
				c.update_ai(delta)

		if player_car.laps >= TrackMath.TOTAL_LAPS:
			finished = true
			var place := _get_player_position()
			hud.show_finish("ФИНИШ! Место %d/%d · %s" % [place, racers.size(), _fmt_time(race_time)])

	_update_camera(delta)
	if weather_fx:
		weather_fx.global_position = camera.global_position + Vector3(0, 12, 0)

	hud_timer += delta
	if hud_timer >= 0.08:
		hud_timer = 0.0
		var spd := player_car.get_speed_kmh()
		hud.speed_lbl.text = "%d" % int(round(spd))
		hud.gear_lbl.text = "G%d" % player_car.current_gear
		hud.rpm_bar.value = player_car.rpm_norm * 100.0
		hud.lap_lbl.text = "КРУГ %d/%d" % [mini(player_car.laps + 1, TrackMath.TOTAL_LAPS), TrackMath.TOTAL_LAPS]
		hud.pos_lbl.text = "%d/%d" % [_get_player_position(), racers.size()]
		hud.timer_lbl.text = _fmt_time(race_time)
		hud.fps_lbl.text = "%d FPS" % Engine.get_frames_per_second()

func _get_player_position() -> int:
	var place := 1
	for c in racers:
		if c != player_car and c.total_progress > player_car.total_progress:
			place += 1
	return place

func _fmt_time(sec: float) -> String:
	var m := int(sec) / 60
	var s := fmod(sec, 60.0)
	return "%02d:%04.1f" % [m, s]

func _update_camera(delta: float) -> void:
	var spd := player_car.get_speed_kmh()
	var target_fov := 60.0 + clampf(spd / 140.0, 0.0, 1.0) * 18.0
	camera.fov = lerpf(camera.fov, target_fov, minf(1.0, 8.0 * delta))

	var fwd := player_car.global_transform.basis.z
	if cam_mode == 0:
		var desired := player_car.global_position - fwd * 7.2 + Vector3(0, 3.0, 0)
		var min_y := TrackMath.get_terrain_height(desired.x, desired.z) + 1.1
		if desired.y < min_y: desired.y = min_y
		camera.global_position = camera.global_position.lerp(desired, minf(1.0, 8.5 * delta))
		camera.look_at(player_car.global_position + fwd * 4.5 + Vector3(0, 1.1, 0), Vector3.UP)
	else:
		camera.global_position = player_car.global_position + fwd * 0.4 + Vector3(0, 1.55, 0)
		camera.look_at(player_car.global_position + fwd * 22.0 + Vector3(0, 1.0, 0), Vector3.UP)
