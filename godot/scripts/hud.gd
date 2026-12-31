class_name GameHUD
extends CanvasLayer

signal shoot_pressed
signal interact_pressed
signal daynight_pressed
signal mute_pressed
signal quality_pressed

var joy_vec: Vector2 = Vector2.ZERO
var look_delta: Vector2 = Vector2.ZERO
var holding_up: bool = false
var holding_down: bool = false
var holding_sprint: bool = false
var jump_queued: bool = false

var joy_finger: int = -1
var look_finger: int = -1
var joy_center := Vector2(105, 595)
var joy_thumb: ColorRect
var joy_base: Panel

var mode_lbl: Label
var fps_lbl: Label
var trophy_lbl: Label
var speed_lbl: Label
var alt_lbl: Label
var prompt_panel: PanelContainer
var prompt_lbl: Label
var btn_vehicle: Button
var btn_shoot: Button
var btn_down: Button
var btn_daynight: Button
var btn_mute: Button
var btn_quality: Button
var toast_lbl: Label
var toast_timer: float = 0.0
var crosshair: ColorRect
var hit_timer: float = 0.0

func _ready() -> void:
	_build_ui()

func _make_style(bg: Color, radius: int = 12, border: Color = Color(1, 1, 1, 0.22)) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.set_corner_radius_all(radius)
	sb.set_border_width_all(1)
	sb.border_color = border
	sb.content_margin_left = 10
	sb.content_margin_right = 10
	sb.content_margin_top = 6
	sb.content_margin_bottom = 6
	return sb

func _build_ui() -> void:
	# Top-left status bar
	var tl := VBoxContainer.new()
	tl.position = Vector2(16, 14)
	tl.add_theme_constant_override("separation", 6)
	add_child(tl)

	var top_pills := HBoxContainer.new()
	top_pills.add_theme_constant_override("separation", 6)
	tl.add_child(top_pills)

	mode_lbl = _pill_label("ПЕШКОМ", Color(0.97, 0.75, 0.14))
	fps_lbl = _pill_label("60 FPS", Color(0.49, 0.91, 0.53))
	trophy_lbl = _pill_label("🎯 0", Color(1.0, 0.85, 0.55))
	top_pills.add_child(mode_lbl)
	top_pills.add_child(fps_lbl)
	top_pills.add_child(trophy_lbl)

	var toggles := HBoxContainer.new()
	toggles.add_theme_constant_override("separation", 6)
	tl.add_child(toggles)

	btn_daynight = _small_btn("☀ День")
	btn_daynight.pressed.connect(func(): daynight_pressed.emit())
	btn_mute = _small_btn("🔊")
	btn_mute.pressed.connect(func(): mute_pressed.emit())
	btn_quality = _small_btn("СРЕД")
	btn_quality.pressed.connect(func(): quality_pressed.emit())
	toggles.add_child(btn_daynight)
	toggles.add_child(btn_mute)
	toggles.add_child(btn_quality)

	# Top-right telemetry
	var tr := VBoxContainer.new()
	tr.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	tr.position = Vector2(-180, 14)
	tr.add_theme_constant_override("separation", 6)
	add_child(tr)

	speed_lbl = _pill_label("0 км/ч", Color.WHITE)
	alt_lbl = _pill_label("ALT 0 м", Color(0.75, 0.88, 1.0))
	tr.add_child(speed_lbl)
	tr.add_child(alt_lbl)

	# Crosshair dot (center)
	crosshair = ColorRect.new()
	crosshair.set_anchors_preset(Control.PRESET_CENTER)
	crosshair.size = Vector2(6, 6)
	crosshair.position = Vector2(-3, -3)
	crosshair.color = Color(1.0, 0.90, 0.55, 0.85)
	crosshair.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(crosshair)

	# Toast message (top center, never blocks character)
	toast_lbl = Label.new()
	toast_lbl.set_anchors_preset(Control.PRESET_CENTER_TOP)
	toast_lbl.position = Vector2(-160, 18)
	toast_lbl.custom_minimum_size = Vector2(320, 32)
	toast_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	toast_lbl.add_theme_font_size_override("font_size", 16)
	toast_lbl.add_theme_color_override("font_color", Color(1.0, 0.88, 0.50))
	toast_lbl.add_theme_stylebox_override("normal", _make_style(Color(0.06, 0.09, 0.14, 0.82), 18))
	toast_lbl.visible = false
	add_child(toast_lbl)

	# INTERACT PROMPT — placed at BOTTOM-RIGHT ABOVE the E button (NEVER overlaps center character!)
	prompt_panel = PanelContainer.new()
	prompt_panel.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	prompt_panel.position = Vector2(-245, -248)
	prompt_panel.add_theme_stylebox_override("panel", _make_style(Color(0.06, 0.10, 0.15, 0.86), 16, Color(0.97, 0.75, 0.14, 0.85)))
	prompt_panel.visible = false
	prompt_lbl = Label.new()
	prompt_lbl.text = "[E] Сесть в джип"
	prompt_lbl.add_theme_font_size_override("font_size", 15)
	prompt_lbl.add_theme_color_override("font_color", Color(1.0, 0.92, 0.65))
	prompt_panel.add_child(prompt_lbl)
	add_child(prompt_panel)

	# Virtual Joystick visual (bottom-left)
	joy_base = Panel.new()
	joy_base.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	joy_base.size = Vector2(124, 124)
	joy_base.position = Vector2(28, -152)
	joy_base.add_theme_stylebox_override("panel", _make_style(Color(0.06, 0.10, 0.16, 0.42), 62, Color(1, 1, 1, 0.3)))
	joy_base.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(joy_base)

	joy_thumb = ColorRect.new()
	joy_thumb.size = Vector2(44, 44)
	joy_thumb.position = Vector2(40, 40)
	joy_thumb.color = Color(0.96, 0.48, 0.12, 0.85)
	joy_thumb.mouse_filter = Control.MOUSE_FILTER_IGNORE
	joy_base.add_child(joy_thumb)

	# Action buttons (bottom-right grid)
	var grid := GridContainer.new()
	grid.columns = 2
	grid.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	grid.position = Vector2(-172, -168)
	grid.add_theme_constant_override("h_separation", 12)
	grid.add_theme_constant_override("v_separation", 12)
	add_child(grid)

	btn_shoot = _action_btn("🎯", Color(0.78, 0.19, 0.15, 0.85))
	btn_shoot.pressed.connect(func(): shoot_pressed.emit())

	btn_down = _action_btn("▼", Color(0.10, 0.16, 0.24, 0.72))
	btn_down.button_down.connect(func(): holding_down = true)
	btn_down.button_up.connect(func(): holding_down = false)
	btn_down.visible = false

	var btn_up := _action_btn("▲", Color(0.10, 0.16, 0.24, 0.72))
	btn_up.button_down.connect(func():
		holding_up = true
		jump_queued = true
	)
	btn_up.button_up.connect(func(): holding_up = false)

	var btn_sprint := _action_btn("⚡", Color(0.12, 0.20, 0.28, 0.72))
	btn_sprint.button_down.connect(func(): holding_sprint = true)
	btn_sprint.button_up.connect(func(): holding_sprint = false)

	btn_vehicle = _action_btn("E", Color(0.95, 0.45, 0.08, 0.92))
	btn_vehicle.pressed.connect(func(): interact_pressed.emit())
	btn_vehicle.visible = false

	grid.add_child(btn_shoot)
	grid.add_child(btn_up)
	grid.add_child(btn_down)
	grid.add_child(btn_sprint)
	grid.add_child(btn_vehicle)

func _pill_label(txt: String, col: Color) -> Label:
	var l := Label.new()
	l.text = txt
	l.add_theme_font_size_override("font_size", 14)
	l.add_theme_color_override("font_color", col)
	l.add_theme_stylebox_override("normal", _make_style(Color(0.06, 0.10, 0.15, 0.74), 10))
	return l

func _small_btn(txt: String) -> Button:
	var b := Button.new()
	b.text = txt
	b.custom_minimum_size = Vector2(54, 34)
	b.add_theme_font_size_override("font_size", 13)
	b.add_theme_stylebox_override("normal", _make_style(Color(0.08, 0.12, 0.18, 0.78), 10))
	b.add_theme_stylebox_override("pressed", _make_style(Color(0.95, 0.45, 0.10, 0.85), 10))
	return b

func _action_btn(txt: String, bg: Color) -> Button:
	var b := Button.new()
	b.text = txt
	b.custom_minimum_size = Vector2(68, 68)
	b.add_theme_font_size_override("font_size", 22)
	b.add_theme_stylebox_override("normal", _make_style(bg, 34, Color(1, 1, 1, 0.42)))
	b.add_theme_stylebox_override("pressed", _make_style(Color(1.0, 0.75, 0.25, 0.92), 34, Color.WHITE))
	return b

func _input(event: InputEvent) -> void:
	var vp := get_viewport().get_visible_rect().size
	if event is InputEventScreenTouch:
		var t := event as InputEventScreenTouch
		if t.pressed:
			# Left-bottom quadrant = virtual joystick
			if t.position.x < vp.x * 0.40 and t.position.y > vp.y * 0.42 and joy_finger == -1:
				joy_finger = t.index
				joy_center = t.position
			elif look_finger == -1:
				look_finger = t.index
		else:
			if t.index == joy_finger:
				joy_finger = -1
				joy_vec = Vector2.ZERO
				joy_thumb.position = Vector2(40, 40)
			elif t.index == look_finger:
				look_finger = -1
	elif event is InputEventScreenDrag:
		var d := event as InputEventScreenDrag
		if d.index == joy_finger:
			var off := d.position - joy_center
			var max_r := 44.0
			if off.length() > max_r:
				off = off.normalized() * max_r
			joy_vec = Vector2(off.x / max_r, -off.y / max_r)
			joy_thumb.position = Vector2(40 + off.x, 40 + off.y)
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
			crosshair.color = Color(1.0, 0.90, 0.55, 0.85)
			crosshair.size = Vector2(6, 6)

func show_toast(msg: String) -> void:
	toast_lbl.text = msg
	toast_lbl.visible = true
	toast_timer = 2.4

func flash_hit() -> void:
	crosshair.color = Color(1.0, 0.25, 0.22, 1.0)
	crosshair.size = Vector2(12, 12)
	hit_timer = 0.16

func consume_look() -> Vector2:
	var v := look_delta
	look_delta = Vector2.ZERO
	return v

func consume_jump() -> bool:
	var v := jump_queued
	jump_queued = false
	return v
