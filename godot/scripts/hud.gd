class_name GameHUD
extends CanvasLayer

signal shoot_pressed
signal reload_pressed
signal ads_toggled
signal switch_weapon_pressed
signal interact_pressed
signal daynight_pressed
signal mute_pressed
signal quality_pressed
signal cam_mode_pressed

var joy_vec: Vector2 = Vector2.ZERO
var look_delta: Vector2 = Vector2.ZERO
var holding_up: bool = false
var holding_down: bool = false
var holding_sprint: bool = false
var jump_queued: bool = false

var joy_finger: int = -1
var look_finger: int = -1
var joy_center := Vector2(105, 595)
var joy_thumb: Panel
var joy_base: Panel

var mode_lbl: Label
var fps_lbl: Label
var score_lbl: Label
var ammo_lbl: Label
var weapon_lbl: Label
var compass_lbl: Label
var hp_bar: ProgressBar
var stam_bar: ProgressBar
var speed_lbl: Label
var alt_lbl: Label
var prompt_panel: PanelContainer
var prompt_lbl: Label
var btn_vehicle: Button
var btn_shoot: Button
var btn_reload: Button
var btn_scope: Button
var btn_weapon: Button
var btn_down: Button
var btn_up: Button
var btn_sprint: Button
var btn_daynight: Button
var btn_mute: Button
var btn_quality: Button
var btn_cam_mode: Button
var toast_lbl: Label
var toast_timer: float = 0.0
var crosshair: Panel
var scope_overlay: ColorRect
var hit_timer: float = 0.0

var crosshair_style_normal: StyleBoxFlat
var crosshair_style_hit: StyleBoxFlat

var tex_sun: Texture2D
var tex_moon: Texture2D
var tex_snd_on: Texture2D
var tex_snd_off: Texture2D

func _ready() -> void:
	tex_sun = load("res://icons/sun.svg")
	tex_moon = load("res://icons/moon.svg")
	tex_snd_on = load("res://icons/sound_on.svg")
	tex_snd_off = load("res://icons/sound_off.svg")
	crosshair_style_normal = _make_style(Color(1, 0.9, 0.55, 0.12), 9, Color(1, 0.92, 0.62, 0.85), 2)
	crosshair_style_hit = _make_style(Color(1, 0.2, 0.2, 0.25), 9, Color(1, 0.22, 0.22, 1), 2)
	_build_ui()

func _make_style(bg: Color, radius: int = 12, border: Color = Color(1, 1, 1, 0.22), bw: int = 1) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.set_corner_radius_all(radius)
	sb.set_border_width_all(bw)
	sb.border_color = border
	sb.content_margin_left = 10
	sb.content_margin_right = 10
	sb.content_margin_top = 5
	sb.content_margin_bottom = 5
	return sb

func _build_ui() -> void:
	# ADS Scope Vignette Overlay (hidden unless aiming rifle)
	scope_overlay = ColorRect.new()
	scope_overlay.set_anchors_preset(Control.PRESET_FULL_RECT)
	scope_overlay.color = Color(0, 0, 0, 0.0)
	scope_overlay.mouse_filter = Control.MOUSE_FILTER_IGNORE
	scope_overlay.visible = false
	var scope_ring := Panel.new()
	scope_ring.set_anchors_preset(Control.PRESET_CENTER)
	scope_ring.size = Vector2(280, 280)
	scope_ring.position = Vector2(-140, -140)
	scope_ring.add_theme_stylebox_override("panel", _make_style(Color(0, 0, 0, 0), 140, Color(0.08, 0.10, 0.10, 0.92), 18))
	scope_ring.mouse_filter = Control.MOUSE_FILTER_IGNORE
	scope_overlay.add_child(scope_ring)
	var hline := ColorRect.new()
	hline.size = Vector2(240, 2)
	hline.position = Vector2(20, 139)
	hline.color = Color(0.1, 0.1, 0.1, 0.85)
	scope_ring.add_child(hline)
	var vline := ColorRect.new()
	vline.size = Vector2(2, 240)
	vline.position = Vector2(139, 20)
	vline.color = Color(0.1, 0.1, 0.1, 0.85)
	scope_ring.add_child(vline)
	add_child(scope_overlay)

	# Top-left status bar
	var tl := VBoxContainer.new()
	tl.position = Vector2(16, 12)
	tl.add_theme_constant_override("separation", 6)
	add_child(tl)

	var top_pills := HBoxContainer.new()
	top_pills.add_theme_constant_override("separation", 6)
	tl.add_child(top_pills)

	mode_lbl = _pill_label("ПЕШКОМ", Color(0.97, 0.78, 0.22))
	fps_lbl = _pill_label("60 FPS", Color(0.49, 0.91, 0.53))
	score_lbl = _pill_label("$0 · 0", Color(1.0, 0.88, 0.58))
	top_pills.add_child(mode_lbl)
	top_pills.add_child(fps_lbl)
	top_pills.add_child(score_lbl)

	# HP & Stamina bars
	var bars := HBoxContainer.new()
	bars.add_theme_constant_override("separation", 6)
	tl.add_child(bars)

	hp_bar = _make_bar(Color(0.86, 0.24, 0.20), 116)
	stam_bar = _make_bar(Color(0.24, 0.72, 0.88), 96)
	bars.add_child(hp_bar)
	bars.add_child(stam_bar)

	# Toggles row (fixed width so "Ночь" NEVER truncates!)
	var toggles := HBoxContainer.new()
	toggles.add_theme_constant_override("separation", 6)
	tl.add_child(toggles)

	btn_daynight = _small_btn("День", tex_sun, 98)
	btn_daynight.pressed.connect(func(): daynight_pressed.emit())
	btn_mute = _small_btn("Звук", tex_snd_on, 84)
	btn_mute.pressed.connect(func(): mute_pressed.emit())
	btn_quality = _small_btn("СРЕД", null, 72)
	btn_quality.pressed.connect(func(): quality_pressed.emit())
	btn_cam_mode = _small_btn("3P", null, 52)
	btn_cam_mode.pressed.connect(func(): cam_mode_pressed.emit())
	toggles.add_child(btn_daynight)
	toggles.add_child(btn_mute)
	toggles.add_child(btn_quality)
	toggles.add_child(btn_cam_mode)

	# Top-center compact compass & landmark bar
	compass_lbl = Label.new()
	compass_lbl.set_anchors_preset(Control.PRESET_CENTER_TOP)
	compass_lbl.position = Vector2(-190, 10)
	compass_lbl.custom_minimum_size = Vector2(380, 28)
	compass_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	compass_lbl.add_theme_font_size_override("font_size", 13)
	compass_lbl.add_theme_color_override("font_color", Color(0.92, 0.96, 1.0))
	compass_lbl.add_theme_stylebox_override("normal", _make_style(Color(0.05, 0.09, 0.14, 0.68), 14, Color(1, 1, 1, 0.16), 1))
	compass_lbl.text = "С · Деревня 32м · H 18м · Вышка 56м"
	add_child(compass_lbl)

	# Top-right telemetry & weapon ammo
	var tr := VBoxContainer.new()
	tr.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	tr.position = Vector2(-190, 12)
	tr.add_theme_constant_override("separation", 6)
	add_child(tr)

	speed_lbl = _pill_label("0 км/ч", Color.WHITE)
	alt_lbl = _pill_label("ALT 0 м", Color(0.75, 0.88, 1.0))
	weapon_lbl = _pill_label("Винтовка", Color(1.0, 0.86, 0.56))
	ammo_lbl = _pill_label("5 / 20", Color(0.95, 0.98, 1.0))
	tr.add_child(speed_lbl)
	tr.add_child(alt_lbl)
	tr.add_child(weapon_lbl)
	tr.add_child(ammo_lbl)

	# Crisp circular center crosshair
	crosshair = Panel.new()
	crosshair.set_anchors_preset(Control.PRESET_CENTER)
	crosshair.size = Vector2(18, 18)
	crosshair.position = Vector2(-9, -9)
	crosshair.add_theme_stylebox_override("panel", crosshair_style_normal)
	crosshair.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(crosshair)

	# Toast message (below compass bar)
	toast_lbl = Label.new()
	toast_lbl.set_anchors_preset(Control.PRESET_CENTER_TOP)
	toast_lbl.position = Vector2(-215, 48)
	toast_lbl.custom_minimum_size = Vector2(430, 32)
	toast_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	toast_lbl.add_theme_font_size_override("font_size", 14)
	toast_lbl.add_theme_color_override("font_color", Color(1.0, 0.90, 0.54))
	toast_lbl.add_theme_stylebox_override("normal", _make_style(Color(0.06, 0.09, 0.14, 0.84), 16))
	toast_lbl.visible = false
	add_child(toast_lbl)

	# Interact prompt neatly ABOVE the right-bottom buttons (zero center overlap!)
	prompt_panel = PanelContainer.new()
	prompt_panel.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	prompt_panel.position = Vector2(-255, -264)
	prompt_panel.add_theme_stylebox_override("panel", _make_style(Color(0.06, 0.10, 0.15, 0.88), 14, Color(0.97, 0.76, 0.16, 0.90), 2))
	prompt_panel.visible = false
	prompt_lbl = Label.new()
	prompt_lbl.text = "[E] Джип 4×4"
	prompt_lbl.add_theme_font_size_override("font_size", 14)
	prompt_lbl.add_theme_color_override("font_color", Color(1.0, 0.92, 0.62))
	prompt_panel.add_child(prompt_lbl)
	add_child(prompt_panel)

	# Smooth ROUND Virtual Joystick (bottom-left — Panel with corner_radius!)
	joy_base = Panel.new()
	joy_base.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	joy_base.size = Vector2(126, 126)
	joy_base.position = Vector2(26, -152)
	joy_base.add_theme_stylebox_override("panel", _make_style(Color(0.06, 0.10, 0.16, 0.44), 63, Color(1, 1, 1, 0.34), 2))
	joy_base.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(joy_base)

	joy_thumb = Panel.new()
	joy_thumb.size = Vector2(48, 48)
	joy_thumb.position = Vector2(39, 39)
	joy_thumb.add_theme_stylebox_override("panel", _make_style(Color(0.95, 0.46, 0.12, 0.92), 24, Color(1, 0.92, 0.75, 0.85), 2))
	joy_thumb.mouse_filter = Control.MOUSE_FILTER_IGNORE
	joy_base.add_child(joy_thumb)

	# Action buttons (bottom-right grid with crisp SVG icons!)
	var grid := GridContainer.new()
	grid.columns = 3
	grid.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	grid.position = Vector2(-232, -162)
	grid.add_theme_constant_override("h_separation", 10)
	grid.add_theme_constant_override("v_separation", 10)
	add_child(grid)

	btn_weapon = _icon_btn(load("res://icons/gun.svg"), Color(0.14, 0.20, 0.28, 0.82), "1-3")
	btn_weapon.pressed.connect(func(): switch_weapon_pressed.emit())

	btn_scope = _icon_btn(load("res://icons/scope.svg"), Color(0.14, 0.20, 0.28, 0.82), "")
	btn_scope.pressed.connect(func(): ads_toggled.emit())

	btn_shoot = _icon_btn(load("res://icons/aim.svg"), Color(0.76, 0.18, 0.15, 0.90), "")
	btn_shoot.pressed.connect(func(): shoot_pressed.emit())

	btn_reload = _icon_btn(load("res://icons/reload.svg"), Color(0.16, 0.24, 0.34, 0.82), "")
	btn_reload.pressed.connect(func(): reload_pressed.emit())

	btn_sprint = _icon_btn(load("res://icons/bolt.svg"), Color(0.12, 0.20, 0.28, 0.82), "")
	btn_sprint.button_down.connect(func(): holding_sprint = true)
	btn_sprint.button_up.connect(func(): holding_sprint = false)

	btn_up = _icon_btn(load("res://icons/up.svg"), Color(0.12, 0.20, 0.28, 0.82), "")
	btn_up.button_down.connect(func():
		holding_up = true
		jump_queued = true
	)
	btn_up.button_up.connect(func(): holding_up = false)

	btn_down = _icon_btn(load("res://icons/down.svg"), Color(0.12, 0.20, 0.28, 0.82), "")
	btn_down.button_down.connect(func(): holding_down = true)
	btn_down.button_up.connect(func(): holding_down = false)
	btn_down.visible = false

	btn_vehicle = _icon_btn(load("res://icons/door.svg"), Color(0.95, 0.56, 0.10, 0.95), "E")
	btn_vehicle.pressed.connect(func(): interact_pressed.emit())
	btn_vehicle.visible = false

	grid.add_child(btn_weapon)
	grid.add_child(btn_scope)
	grid.add_child(btn_shoot)
	grid.add_child(btn_reload)
	grid.add_child(btn_sprint)
	grid.add_child(btn_up)
	grid.add_child(btn_down)
	grid.add_child(btn_vehicle)

func _make_bar(fill_col: Color, width: int) -> ProgressBar:
	var bar := ProgressBar.new()
	bar.custom_minimum_size = Vector2(width, 12)
	bar.min_value = 0.0
	bar.max_value = 100.0
	bar.value = 100.0
	bar.show_percentage = false
	bar.add_theme_stylebox_override("background", _make_style(Color(0.06, 0.09, 0.13, 0.72), 6, Color(1, 1, 1, 0.18), 1))
	bar.add_theme_stylebox_override("fill", _make_style(fill_col, 6, fill_col, 0))
	return bar

func _pill_label(txt: String, col: Color) -> Label:
	var l := Label.new()
	l.text = txt
	l.add_theme_font_size_override("font_size", 14)
	l.add_theme_color_override("font_color", col)
	l.add_theme_stylebox_override("normal", _make_style(Color(0.06, 0.10, 0.15, 0.78), 10))
	return l

func _small_btn(txt: String, ic: Texture2D, min_w: int) -> Button:
	var b := Button.new()
	b.text = txt
	if ic:
		b.icon = ic
		b.expand_icon = true
	b.custom_minimum_size = Vector2(min_w, 36)
	b.add_theme_font_size_override("font_size", 13)
	b.add_theme_stylebox_override("normal", _make_style(Color(0.08, 0.12, 0.18, 0.84), 10))
	b.add_theme_stylebox_override("pressed", _make_style(Color(0.95, 0.45, 0.10, 0.90), 10))
	return b

func _icon_btn(ic: Texture2D, bg: Color, fallback_txt: String) -> Button:
	var b := Button.new()
	b.text = fallback_txt
	if ic:
		b.icon = ic
		b.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
		b.expand_icon = true
	b.custom_minimum_size = Vector2(62, 62)
	b.add_theme_font_size_override("font_size", 16)
	b.add_theme_stylebox_override("normal", _make_style(bg, 31, Color(1, 1, 1, 0.40), 2))
	b.add_theme_stylebox_override("pressed", _make_style(Color(1.0, 0.78, 0.28, 0.95), 31, Color.WHITE, 2))
	return b

func set_daynight_ui(is_night: bool) -> void:
	btn_daynight.text = "Ночь" if is_night else "День"
	btn_daynight.icon = tex_moon if is_night else tex_sun

func set_mute_ui(is_muted: bool) -> void:
	btn_mute.text = "Тихо" if is_muted else "Звук"
	btn_mute.icon = tex_snd_off if is_muted else tex_snd_on

func set_scope_ui(active: bool) -> void:
	scope_overlay.visible = active
	crosshair.visible = not active

func _input(event: InputEvent) -> void:
	var vp := get_viewport().get_visible_rect().size
	if event is InputEventScreenTouch:
		var t := event as InputEventScreenTouch
		if t.pressed:
			if t.position.x < vp.x * 0.36 and t.position.y > vp.y * 0.45 and joy_finger == -1:
				joy_finger = t.index
				joy_center = t.position
			elif look_finger == -1:
				look_finger = t.index
		else:
			if t.index == joy_finger:
				joy_finger = -1
				joy_vec = Vector2.ZERO
				joy_thumb.position = Vector2(39, 39)
			elif t.index == look_finger:
				look_finger = -1
	elif event is InputEventScreenDrag:
		var d := event as InputEventScreenDrag
		if d.index == joy_finger:
			var off := d.position - joy_center
			var max_r := 42.0
			if off.length() > max_r:
				off = off.normalized() * max_r
			joy_vec = Vector2(off.x / max_r, -off.y / max_r)
			joy_thumb.position = Vector2(39 + off.x, 39 + off.y)
		elif d.index == look_finger:
			look_delta += d.relative

func _process(delta: float) -> void:
	if toast_timer > 0.0:
		toast_timer -= delta
		if toast_timer <= 0.0:
			toast_lbl.visible = false
	if hit_timer > 0.0:
		hit_timer -= delta
		if hit_timer <= 0.0:
			crosshair.add_theme_stylebox_override("panel", crosshair_style_normal)

func show_toast(msg: String) -> void:
	toast_lbl.text = msg
	toast_lbl.visible = true
	toast_timer = 2.4

func flash_hit() -> void:
	crosshair.add_theme_stylebox_override("panel", crosshair_style_hit)
	hit_timer = 0.18

func consume_look() -> Vector2:
	var v := look_delta
	look_delta = Vector2.ZERO
	return v

func consume_jump() -> bool:
	var v := jump_queued
	jump_queued = false
	return v
