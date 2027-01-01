extends Node3D

var showcase_car: Node3D
var settings_panel: PanelContainer
var btn_tod: Button
var btn_rain: Button

func _ready() -> void:
	Engine.max_fps = 60
	_build_showcase_3d()
	_build_ui()

func _build_showcase_3d() -> void:
	var we := WorldEnvironment.new()
	var env := Environment.new()
	var psky := PanoramaSkyMaterial.new()
	var hdr: Texture2D = load("res://hdris/bambanani_sunset.hdr")
	if hdr:
		psky.panorama = hdr
	var sky := Sky.new()
	sky.sky_material = psky
	env.sky = sky
	env.background_mode = Environment.BG_SKY
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_energy = 0.62
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 0.80
	env.glow_enabled = true
	env.glow_intensity = 0.28
	env.glow_bloom = 0.10
	env.glow_hdr_threshold = 1.15
	env.adjustment_enabled = true
	env.adjustment_contrast = 1.09
	env.adjustment_saturation = 1.12
	we.environment = env
	add_child(we)

	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-16, -42, 0)
	sun.light_color = Color(1.0, 0.80, 0.52)
	sun.light_energy = 1.45
	sun.shadow_enabled = true
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	sun.directional_shadow_max_distance = 18.0
	add_child(sun)

	# Real PolyHaven scanned wet asphalt turntable floor
	var fl := MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = 30.0
	cyl.bottom_radius = 30.0
	cyl.height = 0.2
	fl.mesh = cyl
	var fm := StandardMaterial3D.new()
	fm.albedo_texture = load("res://textures/cc0/asphalt_02_albedo.jpg")
	fm.normal_enabled = true
	fm.normal_texture = load("res://textures/cc0/asphalt_02_normal.jpg")
	fm.roughness_texture = load("res://textures/cc0/asphalt_02_roughness.jpg")
	fm.roughness = 0.44
	fm.metallic = 0.22
	fm.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	fm.uv1_scale = Vector3(12, 12, 12)
	fl.material_override = fm
	fl.position = Vector3(0, -0.1, 0)
	add_child(fl)

	var car_scn: PackedScene = load("res://models/rally_car.glb")
	if car_scn:
		showcase_car = car_scn.instantiate()
		showcase_car.position = Vector3(0.85, 0.0, 0.0)
		var sh := showcase_car.find_child("Sombra", true, false) as Node3D
		if sh: sh.visible = false
		add_child(showcase_car)

	var rp := ReflectionProbe.new()
	rp.position = Vector3(0.85, 1.2, 0.0)
	rp.size = Vector3(18, 8, 18)
	rp.update_mode = ReflectionProbe.UPDATE_ONCE
	add_child(rp)

	var cam := Camera3D.new()
	cam.position = Vector3(-3.6, 1.55, 5.2)
	cam.fov = 50.0
	add_child(cam)
	cam.look_at(Vector3(0.6, 0.72, 0.0), Vector3.UP)

func _process(delta: float) -> void:
	if showcase_car:
		showcase_car.rotate_y(delta * 0.28)

func _style(bg: Color, r: int = 16, border: Color = Color(1, 1, 1, 0.22), bw: int = 1) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.set_corner_radius_all(r)
	sb.set_border_width_all(bw)
	sb.border_color = border
	sb.content_margin_left = 18
	sb.content_margin_right = 18
	sb.content_margin_top = 12
	sb.content_margin_bottom = 12
	return sb

func _build_ui() -> void:
	var ui := CanvasLayer.new()
	add_child(ui)

	var left := VBoxContainer.new()
	left.position = Vector2(36, 48)
	left.custom_minimum_size = Vector2(390, 0)
	left.add_theme_constant_override("separation", 14)
	ui.add_child(left)

	var title := Label.new()
	title.text = "APEX RALLY GP"
	title.add_theme_font_size_override("font_size", 46)
	title.add_theme_color_override("font_color", Color(1.0, 0.84, 0.36))
	left.add_child(title)

	var sub := Label.new()
	sub.text = "Godot 4.3 Vulkan · PBR · Golden Hour · Wet Asphalt"
	sub.add_theme_font_size_override("font_size", 15)
	sub.add_theme_color_override("font_color", Color(0.86, 0.90, 0.96, 0.88))
	left.add_child(sub)

	var b_npc := _menu_btn("🏁  1. Гонка с NPC (3 соперника)", Color(0.86, 0.22, 0.16, 0.92))
	b_npc.pressed.connect(func(): GameState.start_mode("npc_race"))
	var b_win := _menu_btn("❄  2. Зимняя одиночная игра", Color(0.16, 0.44, 0.72, 0.92))
	b_win.pressed.connect(func(): GameState.start_mode("winter_solo"))
	var b_sum := _menu_btn("☀  3. Летняя одиночная игра", Color(0.82, 0.48, 0.12, 0.92))
	b_sum.pressed.connect(func(): GameState.start_mode("summer_solo"))
	left.add_child(b_npc)
	left.add_child(b_win)
	left.add_child(b_sum)

	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	left.add_child(row)

	btn_tod = _small_btn("Свет: Закат")
	btn_tod.pressed.connect(func():
		var order := ["golden", "day", "night"]
		var idx := order.find(GameState.time_of_day)
		GameState.time_of_day = order[(idx + 1) % 3]
		btn_tod.text = "Свет: %s" % ({"golden": "Закат", "day": "День", "night": "Ночь"}[GameState.time_of_day])
	)
	btn_rain = _small_btn("Осадки: ВКЛ")
	btn_rain.pressed.connect(func():
		GameState.rain_enabled = not GameState.rain_enabled
		btn_rain.text = "Осадки: %s" % ("ВКЛ" if GameState.rain_enabled else "ВЫКЛ")
	)
	var btn_gfx := _small_btn("⚙ Графика")
	btn_gfx.pressed.connect(func(): settings_panel.visible = not settings_panel.visible)
	row.add_child(btn_tod)
	row.add_child(btn_rain)
	row.add_child(btn_gfx)

	# Full Graphics Settings Panel
	settings_panel = PanelContainer.new()
	settings_panel.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	settings_panel.position = Vector2(-410, 48)
	settings_panel.custom_minimum_size = Vector2(370, 0)
	settings_panel.add_theme_stylebox_override("panel", _style(Color(0.05, 0.08, 0.13, 0.88), 18, Color(1.0, 0.78, 0.28, 0.55), 2))
	settings_panel.visible = false
	ui.add_child(settings_panel)

	var svb := VBoxContainer.new()
	svb.add_theme_constant_override("separation", 6)
	settings_panel.add_child(svb)

	var stitle := Label.new()
	stitle.text = "НАСТРОЙКИ ГРАФИКИ"
	stitle.add_theme_font_size_override("font_size", 18)
	stitle.add_theme_color_override("font_color", Color(1.0, 0.82, 0.32))
	svb.add_child(stitle)

	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 10)
	grid.add_theme_constant_override("v_separation", 4)
	svb.add_child(grid)

	var labels := {
		"noise_detail": "Процед. шум",
		"normal_maps": "Карты нормалей",
		"roughness_maps": "Шероховатость",
		"ambient_occlusion": "Фоновое затенение",
		"hdri_sky": "HDRI небо",
		"soft_shadows": "Мягкие тени",
		"puddle_reflections": "Отражения / лужи",
		"subsurface_snow": "Подпов. рассеян.",
		"particles": "GPU-частицы",
		"volumetric_light": "Объёмный свет",
		"bloom": "Блум / свечение",
		"color_grading": "Цветокоррекция",
	}
	for k in labels.keys():
		var cb := CheckButton.new()
		cb.text = labels[k]
		cb.button_pressed = bool(GameState.gfx[k])
		cb.add_theme_font_size_override("font_size", 13)
		cb.toggled.connect(func(v: bool): GameState.gfx[k] = v)
		grid.add_child(cb)

func _menu_btn(txt: String, col: Color) -> Button:
	var b := Button.new()
	b.text = txt
	b.custom_minimum_size = Vector2(360, 58)
	b.alignment = HORIZONTAL_ALIGNMENT_LEFT
	b.add_theme_font_size_override("font_size", 18)
	b.add_theme_stylebox_override("normal", _style(col, 16, Color(1, 1, 1, 0.30), 2))
	b.add_theme_stylebox_override("hover", _style(col.lightened(0.14), 16, Color.WHITE, 2))
	b.add_theme_stylebox_override("pressed", _style(col.lightened(0.24), 16, Color.WHITE, 2))
	return b

func _small_btn(txt: String) -> Button:
	var b := Button.new()
	b.text = txt
	b.custom_minimum_size = Vector2(118, 42)
	b.add_theme_font_size_override("font_size", 13)
	b.add_theme_stylebox_override("normal", _style(Color(0.08, 0.12, 0.18, 0.86), 12))
	return b
