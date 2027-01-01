extends Node3D

var world_env: WorldEnvironment
var sun: DirectionalLight3D
var sky_mat: PanoramaSkyMaterial
var sun_shafts: Node3D
var weather_fx: GPUParticles3D
var hud: RallyHUD
var refl_probe: ReflectionProbe
var audio: RallyAudio

var player_car: RallyCar
var racers: Array[RallyCar] = []
var camera: Camera3D
var cam_mode: int = 0 # 0=3P chase, 1=1P cockpit, 2=hood

var race_time: float = 0.0
var countdown_time: float = 3.2
var _last_cd_stage: int = 4
var finished: bool = false
var hud_timer: float = 0.0
var _last_probe_pos: Vector3 = Vector3(9999, 0, 9999)

var _hdri_golden: Texture2D
var _hdri_day: Texture2D
var _hdri_night: Texture2D

func _ready() -> void:
	Engine.max_fps = 60
	_hdri_golden = load("res://hdris/bambanani_sunset.hdr")
	_hdri_day = load("res://hdris/noon_grass.hdr")
	_hdri_night = load("res://hdris/farm_sunset.hdr")

	_setup_env_and_lighting()
	_build_terrain()
	_build_road_mesh()
	_populate_village_and_track_props()
	_build_sun_shafts()
	_build_weather_particles()
	_spawn_cars()

	refl_probe = ReflectionProbe.new()
	refl_probe.size = Vector3(36.0, 14.0, 36.0)
	refl_probe.update_mode = ReflectionProbe.UPDATE_ONCE
	add_child(refl_probe)
	if is_instance_valid(player_car):
		refl_probe.global_position = player_car.global_position + Vector3(0.0, 2.5, 0.0)
		_last_probe_pos = player_car.global_position

	camera = Camera3D.new()
	camera.fov = 60.0
	camera.near = 0.12
	camera.far = 420.0
	add_child(camera)

	audio = RallyAudio.new()
	add_child(audio)

	hud = RallyHUD.new()
	hud.menu_pressed.connect(_exit_to_menu)
	hud.restart_pressed.connect(_restart_race)
	hud.tod_pressed.connect(_cycle_tod)
	hud.rain_pressed.connect(_toggle_rain)
	hud.cam_pressed.connect(_cycle_cam)
	hud.mute_toggled.connect(func(): audio.set_muted(hud.is_muted))
	add_child(hud)

	_apply_tod(GameState.time_of_day)

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo:
		if event.keycode == KEY_C:
			_cycle_cam()
		elif event.keycode == KEY_ESCAPE or event.keycode == KEY_P:
			if not finished and is_instance_valid(hud):
				hud.set_pause_visible(not hud.pause_overlay.visible)

func _cycle_cam() -> void:
	cam_mode = (cam_mode + 1) % 3
	if is_instance_valid(hud):
		hud.set_camera_mode(cam_mode)

func _restart_race() -> void:
	get_tree().paused = false
	get_tree().reload_current_scene()

func _exit_to_menu() -> void:
	get_tree().paused = false
	GameState.back_to_menu()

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
	env.fog_sky_affect = 0.62
	env.glow_enabled = GameState.gfx["bloom"]
	env.glow_intensity = 0.30
	env.glow_bloom = 0.12
	env.glow_hdr_threshold = 1.25
	env.adjustment_enabled = GameState.gfx["color_grading"]
	env.adjustment_brightness = 0.98
	env.adjustment_contrast = 1.10
	env.adjustment_saturation = 1.12
	world_env.environment = env
	add_child(world_env)

	sun = DirectionalLight3D.new()
	sun.shadow_enabled = GameState.gfx["soft_shadows"]
	sun.shadow_blur = 1.4
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	sun.directional_shadow_max_distance = 58.0
	add_child(sun)

func _apply_tod(tod: String) -> void:
	GameState.time_of_day = tod
	var env := world_env.environment
	if tod == "golden":
		if _hdri_golden: sky_mat.panorama = _hdri_golden
		sky_mat.energy_multiplier = 1.04
		env.fog_light_color = Color(0.86, 0.58, 0.36)
		env.fog_density = 0.0021
		env.ambient_light_energy = 0.58
		env.tonemap_exposure = 0.78
		env.glow_hdr_threshold = 1.22
		sun.rotation_degrees = Vector3(-16, -42, 0)
		sun.light_color = Color(1.0, 0.80, 0.52)
		sun.light_energy = 1.25
	elif tod == "day":
		if _hdri_day: sky_mat.panorama = _hdri_day
		sky_mat.energy_multiplier = 0.88
		env.fog_light_color = Color(0.66, 0.80, 0.94)
		env.fog_density = 0.0018
		env.ambient_light_energy = 0.46
		env.tonemap_exposure = 0.76
		env.glow_hdr_threshold = 1.28
		sun.rotation_degrees = Vector3(-48, -32, 0)
		sun.light_color = Color(1.0, 0.95, 0.86)
		sun.light_energy = 1.15
	else:
		if _hdri_night: sky_mat.panorama = _hdri_night
		sky_mat.energy_multiplier = 0.26
		env.fog_light_color = Color(0.08, 0.12, 0.22)
		env.fog_density = 0.0036 if GameState.rain_enabled else 0.0026
		env.ambient_light_energy = 0.36
		env.tonemap_exposure = 0.86
		env.glow_hdr_threshold = 0.90
		sun.rotation_degrees = Vector3(-36, 48, 0)
		sun.light_color = Color(0.56, 0.72, 1.0)
		sun.light_energy = 0.48

	var night: bool = (tod == "night")
	if GameState.is_winter() and not night:
		env.tonemap_exposure *= 0.88
		sun.light_energy *= 0.84
		env.glow_hdr_threshold = 1.45
		env.adjustment_contrast = 1.12

	if sun_shafts:
		sun_shafts.visible = (GameState.gfx["volumetric_light"] and not night)
	for c in racers:
		if is_instance_valid(c):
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
	mat.roughness = 0.84 if winter else 0.90
	mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	mat.uv1_scale = Vector3(1.0, 1.0, 1.0)

	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)

	var sb := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	cs.shape = mesh.create_trimesh_shape()
	sb.add_child(cs)
	add_child(sb)

func _build_road_mesh() -> void:
	var N := TrackMath.SAMPLES
	var hw := TrackMath.ROAD_HALF_WIDTH
	var winter := GameState.is_winter()
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)

	for i in range(N):
		var t0 := float(i) / float(N)
		var t1 := float(i + 1) / float(N)
		var p0 := TrackMath.get_point_at_t(t0)
		var p1 := TrackMath.get_point_at_t(t1)
		var r0 := TrackMath.get_right_at_t(t0) * hw
		var r1 := TrackMath.get_right_at_t(t1) * hw
		var yoff := Vector3(0, 0.08, 0)
		var v_l0 := p0 - r0 + yoff
		var v_r0 := p0 + r0 + yoff
		var v_l1 := p1 - r1 + yoff
		var v_r1 := p1 + r1 + yoff
		var v0 := float(i) * 0.65
		var v1 := float(i + 1) * 0.65
		st.set_uv(Vector2(0, v0)); st.add_vertex(v_l0)
		st.set_uv(Vector2(1, v1)); st.add_vertex(v_r1)
		st.set_uv(Vector2(1, v0)); st.add_vertex(v_r0)
		st.set_uv(Vector2(0, v0)); st.add_vertex(v_l0)
		st.set_uv(Vector2(0, v1)); st.add_vertex(v_l1)
		st.set_uv(Vector2(1, v1)); st.add_vertex(v_r1)

	st.generate_normals()
	var mesh := st.commit()

	var mat := StandardMaterial3D.new()
	mat.albedo_texture = load("res://textures/snow_road_albedo.png" if winter else "res://textures/asphalt_albedo.png")
	if GameState.gfx["normal_maps"]:
		mat.normal_enabled = true
		mat.normal_texture = load("res://textures/snow_road_normal.png" if winter else "res://textures/cc0/asphalt_02_normal.jpg")
	if GameState.gfx["roughness_maps"]:
		mat.roughness_texture = load("res://textures/snow_road_roughness.png" if winter else "res://textures/cc0/asphalt_02_roughness.jpg")
	mat.roughness = (0.26 if GameState.rain_enabled else 0.34) if (GameState.gfx["puddle_reflections"] and not winter) else 0.66
	mat.metallic = 0.10 if (GameState.gfx["puddle_reflections"] and not winter) else 0.04
	mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED

	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)

	var sb := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	cs.shape = mesh.create_trimesh_shape()
	sb.add_child(cs)
	add_child(sb)

func _place_prop(path: String, pos: Vector3, yaw_rad: float, sc: float = 1.0, wood_alb: Texture2D = null, wood_nrm: Texture2D = null, stone_alb: Texture2D = null, stone_nrm: Texture2D = null) -> void:
	var scn: PackedScene = load(path)
	if not scn: return
	var inst: Node3D = scn.instantiate() as Node3D
	inst.position = pos
	inst.rotation.y = yaw_rad
	inst.scale = Vector3.ONE * sc
	if wood_alb != null:
		for mi in inst.find_children("*", "MeshInstance3D", true, false):
			var m_node := mi as MeshInstance3D
			if not m_node or not m_node.mesh: continue
			for s_idx in range(m_node.mesh.get_surface_count()):
				var mat := m_node.get_active_material(s_idx) as StandardMaterial3D
				if not mat: continue
				var n := mat.resource_name.to_lower()
				if n.find("wood") != -1:
					var dup := mat.duplicate() as StandardMaterial3D
					dup.albedo_texture = wood_alb
					dup.normal_enabled = true
					dup.normal_texture = wood_nrm
					dup.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
					m_node.set_surface_override_material(s_idx, dup)
				elif n.find("stone") != -1 or n.find("plaster") != -1 or n.find("wall") != -1:
					var dup2 := mat.duplicate() as StandardMaterial3D
					dup2.albedo_texture = stone_alb
					dup2.normal_enabled = true
					dup2.normal_texture = stone_nrm
					dup2.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
					m_node.set_surface_override_material(s_idx, dup2)
	add_child(inst)

func _batch_multimesh(glb_path: String, xforms: Array[Transform3D], cast_shadow: bool = false) -> void:
	if xforms.is_empty(): return
	var scn: PackedScene = load(glb_path)
	if not scn: return
	var temp: Node3D = scn.instantiate() as Node3D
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
		mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if cast_shadow else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(mmi)
	temp.queue_free()

func _populate_village_and_track_props() -> void:
	var wood_alb: Texture2D = load("res://textures/cc0/wood_planks_albedo.jpg")
	var wood_nrm: Texture2D = load("res://textures/cc0/wood_planks_normal.jpg")
	var stone_alb: Texture2D = load("res://textures/cc0/stone_wall_albedo.jpg")
	var stone_nrm: Texture2D = load("res://textures/cc0/stone_wall_normal.jpg")

	# Village buildings around start/finish (cached textures, no triplanar!)
	for i in range(11):
		var t := fposmod(0.01 + float(i) * 0.022, 1.0)
		var p := TrackMath.get_point_at_t(t)
		var fwd := TrackMath.get_tangent_at_t(t)
		var right := TrackMath.get_right_at_t(t)
		var side: float = -1.0 if (i % 2 == 0) else 1.0
		var bpos := p + right * (side * 14.8)
		bpos.y = TrackMath.get_terrain_height(bpos.x, bpos.z) - 0.45
		var yaw := atan2(fwd.x, fwd.z) + (PI * 0.5 if side < 0 else -PI * 0.5)
		var bpath := "res://models/town_chalet.glb" if (i % 3 == 0) else ("res://models/town_house.glb" if (i % 3 == 1) else "res://models/rally_garage.glb")
		_place_prop(bpath, bpos, yaw, 1.08, wood_alb, wood_nrm, stone_alb, stone_nrm)

	# Batched MultiMesh roadside props (cuts ~37+ draw calls!)
	var lamp_xf: Array[Transform3D] = []
	for i in range(16):
		var t := float(i) / 16.0
		var p := TrackMath.get_point_at_t(t)
		var fwd := TrackMath.get_tangent_at_t(t)
		var right := TrackMath.get_right_at_t(t)
		var side: float = 1.0 if (i % 2 == 0) else -1.0
		var lpos := p + right * (side * 7.4)
		lpos.y = p.y - 0.1
		var lyaw := atan2(fwd.x, fwd.z) + (PI if side > 0 else 0.0)
		lamp_xf.append(Transform3D(Basis(Vector3.UP, lyaw), lpos))
	_batch_multimesh("res://models/street_lamp.glb", lamp_xf, false)

	var rail_xf: Array[Transform3D] = []
	var chev_xf: Array[Transform3D] = []
	var tire_xf: Array[Transform3D] = []
	for i in range(22):
		if i % 2 != 0: continue
		var t := float(i) / 22.0
		var p := TrackMath.get_point_at_t(t)
		var fwd := TrackMath.get_tangent_at_t(t)
		var right := TrackMath.get_right_at_t(t)
		var ryaw := atan2(fwd.x, fwd.z)
		rail_xf.append(Transform3D(Basis(Vector3.UP, ryaw), p + right * 6.5 - Vector3(0, 0.08, 0)))
		chev_xf.append(Transform3D(Basis(Vector3.UP, ryaw), p - right * 6.8 - Vector3(0, 0.08, 0)))
		if i % 6 == 0:
			tire_xf.append(Transform3D(Basis(Vector3.UP, ryaw), p - right * 6.6 + fwd * 3.0))
	_batch_multimesh("res://models/guardrail.glb", rail_xf, false)
	_batch_multimesh("res://models/rally_chevron.glb", chev_xf, false)
	_batch_multimesh("res://models/tire_barrier.glb", tire_xf, false)

	# Start/Finish Rally Gantry
	var sp := TrackMath.get_point_at_t(0.04)
	var sfwd := TrackMath.get_tangent_at_t(0.04)
	var gantry := Node3D.new()
	gantry.position = sp
	gantry.rotation.y = atan2(sfwd.x, sfwd.z)
	for sx in [-6.5, 6.5]:
		var post := MeshInstance3D.new()
		var pm := BoxMesh.new(); pm.size = Vector3(0.45, 7.2, 0.45)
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

	# MultiMesh Alpine Pine Forest
	var pine_path := "res://models/alpine_pine_snow.glb" if GameState.is_winter() else "res://models/alpine_pine.glb"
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
	_batch_multimesh(pine_path, xforms, false)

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
	weather_fx.amount = 130
	weather_fx.lifetime = 1.35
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
	var qm := QuadMesh.new()
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	if winter:
		qm.size = Vector2(0.14, 0.14)
		mat.albedo_color = Color(0.95, 0.98, 1.0, 0.80)
	else:
		qm.size = Vector2(0.03, 0.65)
		mat.albedo_color = Color(0.76, 0.86, 1.0, 0.48)
	qm.material = mat
	weather_fx.draw_pass_1 = qm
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
			["res://models/rally_car_yellow.glb", -2.0, 12.5, 0.91],
			["res://models/rally_car_white.glb", 2.0, 18.5, 0.87],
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
	if not is_instance_valid(player_car) or not is_instance_valid(hud):
		return

	var th: float = 0.0
	if hud.holding_fwd or Input.is_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP): th += 1.0
	if hud.holding_back or Input.is_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN): th -= 1.0
	var st: float = hud.steer_value
	if Input.is_key_pressed(KEY_A) or Input.is_key_pressed(KEY_LEFT): st += 1.0
	if Input.is_key_pressed(KEY_D) or Input.is_key_pressed(KEY_RIGHT): st -= 1.0
	st = clampf(st, -1.0, 1.0)
	var hb: bool = hud.holding_brake or Input.is_key_pressed(KEY_SPACE)
	var nitro_in: bool = hud.holding_nitro or Input.is_key_pressed(KEY_SHIFT) or Input.is_key_pressed(KEY_N)

	if countdown_time > 0.0:
		countdown_time -= delta
		var stage: int = 3 if countdown_time > 2.2 else (2 if countdown_time > 1.2 else (1 if countdown_time > 0.2 else 0))
		if stage != _last_cd_stage:
			_last_cd_stage = stage
			if stage > 0:
				var cols := [Color(1.0, 0.30, 0.28), Color(1.0, 0.72, 0.19), Color(1.0, 0.88, 0.25)]
				hud.show_countdown(str(stage), cols[stage - 1])
				if is_instance_valid(audio): audio.play_countdown_beep(false)
			else:
				hud.show_countdown("GO!", Color(0.28, 0.92, 0.44), 0.65)
				if is_instance_valid(audio): audio.play_countdown_beep(true)
		# Pin cars on grid with live engine rev!
		player_car.drive_input(delta, 0.0, st, true, false)
		player_car.rpm_norm = lerpf(player_car.rpm_norm, clampf(0.18 + maxf(0.0, th) * 0.76, 0.18, 0.98), minf(1.0, 10.0 * delta))
		for c in racers:
			if c.is_ai: c.drive_input(delta, 0.0, 0.0, true, false)
	elif not finished:
		race_time += delta
		var was_boost := player_car.is_boosting
		player_car.drive_input(delta, th, st, hb, nitro_in)
		if player_car.is_boosting and not was_boost and is_instance_valid(audio):
			audio.play_turbo_whoosh()
		if player_car.just_shifted and is_instance_valid(audio):
			audio.play_shift_pop()
		for c in racers:
			if c.is_ai:
				c.update_ai(delta, racers, player_car.total_progress)

		if player_car.laps >= TrackMath.TOTAL_LAPS:
			finished = true
			for c in racers:
				c.drive_input(delta, 0.0, 0.0, true, false)
			if GameState.is_race():
				var place := _get_player_position()
				hud.show_finish("ФИНИШ! Место %d/%d · %s" % [place, racers.size(), _fmt_time(race_time)])
			else:
				hud.show_finish("ФИНИШ! Время %s" % _fmt_time(race_time))
	else:
		# Smoothly hold brake after finish
		for c in racers:
			c.drive_input(delta, 0.0, 0.0, true, false)

	if is_instance_valid(audio):
		var turbo_v: float = 1.0 if player_car.is_boosting else clampf(player_car.rpm_norm - 0.55, 0.0, 0.65)
		audio.set_engine(player_car.rpm_norm, maxf(0.0, th), player_car.get_speed_kmh(), turbo_v, player_car.drift_slip)

func _process(delta: float) -> void:
	if not is_instance_valid(player_car) or not is_instance_valid(hud) or not is_instance_valid(camera):
		return
	_update_camera(delta)
	if weather_fx:
		weather_fx.global_position = camera.global_position + Vector3(0, 12, 0)

	# Reposition ReflectionProbe occasionally when car moves > 45m (low cost)
	if refl_probe and player_car.global_position.distance_squared_to(_last_probe_pos) > 2025.0:
		_last_probe_pos = player_car.global_position
		refl_probe.global_position = player_car.global_position + Vector3(0, 2.5, 0)

	hud_timer += delta
	if hud_timer >= 0.08:
		hud_timer = 0.0
		var spd := player_car.get_speed_kmh()
		hud.speed_lbl.text = "%d" % int(round(spd))
		hud.gear_lbl.text = "G%d" % player_car.current_gear
		hud.rpm_bar.value = player_car.rpm_norm * 100.0
		hud.update_nitro(player_car.nitro, player_car.is_boosting)
		hud.lap_lbl.text = "КРУГ %d/%d" % [mini(player_car.laps + 1, TrackMath.TOTAL_LAPS), TrackMath.TOTAL_LAPS]
		hud.pos_lbl.text = ("%d/%d" % [_get_player_position(), racers.size()]) if GameState.is_race() else "SOLO"
		hud.timer_lbl.text = _fmt_time(race_time)
		hud.fps_lbl.text = "%d FPS" % Engine.get_frames_per_second()
		if hud.minimap:
			hud.minimap.update_racers(racers, player_car)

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
	var base_fov := 74.0 if cam_mode == 1 else (66.0 if cam_mode == 2 else 60.0)
	var boost_fov := 8.0 if player_car.is_boosting else 0.0
	var target_fov := base_fov + clampf(spd / 145.0, 0.0, 1.0) * 14.0 + boost_fov
	camera.fov = lerpf(camera.fov, target_fov, minf(1.0, 8.0 * delta))

	var t := player_car.global_transform
	if cam_mode == 0:
		# 3P Chase camera
		var fwd := t.basis.z
		var desired := player_car.global_position - fwd * 7.2 + Vector3(0, 3.0, 0)
		var min_y := TrackMath.get_terrain_height(desired.x, desired.z) + 1.1
		if desired.y < min_y: desired.y = min_y
		camera.global_position = camera.global_position.lerp(desired, minf(1.0, 8.5 * delta))
		camera.look_at(player_car.global_position + fwd * 4.5 + Vector3(0, 1.1, 0), Vector3.UP)
	elif cam_mode == 1:
		# TRUE 1P Cockpit Driver Camera looking over animated SteeringWheel & glowing dash!
		camera.global_position = t * Vector3(0.36, 1.13, -0.22)
		camera.look_at(t * Vector3(0.36, 0.90, 2.2), t.basis.y)
	else:
		# Hood Camera
		camera.global_position = t * Vector3(0.0, 1.06, 0.85)
		camera.look_at(t * Vector3(0.0, 0.82, 16.0), t.basis.y)
