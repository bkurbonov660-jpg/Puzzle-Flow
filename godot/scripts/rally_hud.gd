class_name RallyHUD
extends CanvasLayer

signal menu_pressed
signal resume_pressed
signal restart_pressed
signal tod_pressed
signal rain_pressed
signal cam_pressed
signal mute_toggled

var holding_fwd: bool = false
var holding_back: bool = false
var holding_brake: bool = false
var holding_nitro: bool = false
var steer_value: float = 0.0
var use_joystick: bool = false

var _left_held: bool = false
var _right_held: bool = false
var _joy_touch_id: int = -1
var _joy_base_pos: Vector2 = Vector2(138.0, 588.0)
var _joy_knob_off: Vector2 = Vector2.ZERO
var _joy_canvas: Control
var _arrow_box: HBoxContainer

var btn_mode: Button
var btn_cam: Button
var btn_mute: Button
var btn_rain: Button
var btn_nitro: Button
var nitro_bar: ProgressBar

var speed_lbl: Label
var gear_lbl: Label
var rpm_bar: ProgressBar
var lap_lbl: Label
var pos_lbl: Label
var timer_lbl: Label
var fps_lbl: Label
var countdown_lbl: Label
var minimap: MinimapRadar
var finish_panel: PanelContainer
var finish_lbl: Label
var pause_overlay: ColorRect
var is_muted: bool = false

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_build()

func _style(bg: Color, r: int = 14, border: Color = Color(1, 1, 1, 0.24), bw: int = 1) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.set_corner_radius_all(r)
	sb.set_border_width_all(bw)
	sb.border_color = border
	sb.content_margin_left = 10
	sb.content_margin_right = 10
	sb.content_margin_top = 6
	sb.content_margin_bottom = 6
	return sb

func _build() -> void:
	# Top-Left: Stats cluster
	var tl := HBoxContainer.new()
	tl.anchor_left = 0.0; tl.anchor_top = 0.0
	tl.offset_left = 20; tl.offset_top = 12
	tl.add_theme_constant_override("separation", 8)
	add_child(tl)

	pos_lbl = _pill_lbl("1/4", Color(1.0, 0.84, 0.28))
	lap_lbl = _pill_lbl("КРУГ 1/3", Color.WHITE)
	timer_lbl = _pill_lbl("00:00.0", Color(0.75, 0.90, 1.0))
	fps_lbl = _pill_lbl("60 FPS", Color(0.48, 0.92, 0.56))
	tl.add_child(pos_lbl)
	tl.add_child(lap_lbl)
	tl.add_child(timer_lbl)
	tl.add_child(fps_lbl)

	# Mini-map Radar right below Top-Left stats
	minimap = MinimapRadar.new()
	minimap.anchor_left = 0.0; minimap.anchor_top = 0.0
	minimap.offset_left = 20; minimap.offset_top = 56
	add_child(minimap)

	# Top-Right: Controls / Camera / Mute / Pause
	var tr := HBoxContainer.new()
	tr.anchor_left = 1.0; tr.anchor_right = 1.0; tr.anchor_top = 0.0
	tr.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	tr.offset_right = -20; tr.offset_top = 12
	tr.add_theme_constant_override("separation", 8)
	add_child(tr)

	btn_mode = _pill_btn("⇄ Джойст.", 110)
	btn_mode.pressed.connect(_toggle_control_mode)
	btn_cam = _pill_btn("🎥 3P", 104)
	btn_cam.pressed.connect(func(): cam_pressed.emit())
	btn_mute = _pill_btn("🔊", 46)
	btn_mute.pressed.connect(_on_mute)
	var btn_pause := _pill_btn("⏸", 46)
	btn_pause.pressed.connect(func(): set_pause_visible(not pause_overlay.visible))
	tr.add_child(btn_mode)
	tr.add_child(btn_cam)
	tr.add_child(btn_mute)
	tr.add_child(btn_pause)

	# Bottom-Center: Digital Speedometer + RPM + Nitro bar
	var sp_panel := PanelContainer.new()
	sp_panel.anchor_left = 0.5; sp_panel.anchor_right = 0.5
	sp_panel.anchor_top = 1.0; sp_panel.anchor_bottom = 1.0
	sp_panel.offset_left = -112; sp_panel.offset_right = 112
	sp_panel.offset_top = -114; sp_panel.offset_bottom = -14
	sp_panel.add_theme_stylebox_override("panel", _style(Color(0.05, 0.08, 0.13, 0.80), 20, Color(1.0, 0.72, 0.22, 0.65), 2))
	add_child(sp_panel)

	var sp_vb := VBoxContainer.new()
	sp_vb.add_theme_constant_override("separation", 4)
	sp_panel.add_child(sp_vb)

	var sp_row := HBoxContainer.new()
	sp_row.alignment = BoxContainer.ALIGNMENT_CENTER
	sp_row.add_theme_constant_override("separation", 10)
	sp_vb.add_child(sp_row)

	speed_lbl = Label.new()
	speed_lbl.text = "0"
	speed_lbl.add_theme_font_size_override("font_size", 40)
	speed_lbl.add_theme_color_override("font_color", Color.WHITE)
	sp_row.add_child(speed_lbl)

	var unit_vb := VBoxContainer.new()
	var kmh := Label.new()
	kmh.text = "км/ч"
	kmh.add_theme_font_size_override("font_size", 12)
	kmh.add_theme_color_override("font_color", Color(0.75, 0.82, 0.92))
	gear_lbl = Label.new()
	gear_lbl.text = "G1"
	gear_lbl.add_theme_font_size_override("font_size", 16)
	gear_lbl.add_theme_color_override("font_color", Color(1.0, 0.78, 0.22))
	unit_vb.add_child(gear_lbl)
	unit_vb.add_child(kmh)
	sp_row.add_child(unit_vb)

	rpm_bar = ProgressBar.new()
	rpm_bar.custom_minimum_size = Vector2(198, 9)
	rpm_bar.min_value = 0.0; rpm_bar.max_value = 100.0; rpm_bar.show_percentage = false
	rpm_bar.add_theme_stylebox_override("background", _style(Color(0.12, 0.14, 0.18, 0.9), 5, Color(1, 1, 1, 0.1), 1))
	rpm_bar.add_theme_stylebox_override("fill", _style(Color(0.98, 0.34, 0.14), 5, Color(0, 0, 0, 0), 0))
	sp_vb.add_child(rpm_bar)

	nitro_bar = ProgressBar.new()
	nitro_bar.custom_minimum_size = Vector2(198, 6)
	nitro_bar.min_value = 0.0; nitro_bar.max_value = 100.0; nitro_bar.value = 100.0; nitro_bar.show_percentage = false
	nitro_bar.add_theme_stylebox_override("background", _style(Color(0.08, 0.12, 0.20, 0.9), 3, Color(1, 1, 1, 0.1), 0))
	nitro_bar.add_theme_stylebox_override("fill", _style(Color(0.16, 0.80, 1.0), 3, Color(0, 0, 0, 0), 0))
	sp_vb.add_child(nitro_bar)

	# Bottom-Left A: Steering Arrows (◀ ▶)
	_arrow_box = HBoxContainer.new()
	_arrow_box.anchor_left = 0.0; _arrow_box.anchor_top = 1.0; _arrow_box.anchor_bottom = 1.0
	_arrow_box.offset_left = 24; _arrow_box.offset_top = -124; _arrow_box.offset_bottom = -20
	_arrow_box.add_theme_constant_override("separation", 14)
	add_child(_arrow_box)

	var btn_l := _arrow_btn("◀", 102, 102, Color(0.12, 0.18, 0.26, 0.82))
	btn_l.button_down.connect(func(): _left_held = true; _sync_arrow_steer())
	btn_l.button_up.connect(func(): _left_held = false; _sync_arrow_steer())
	var btn_r := _arrow_btn("▶", 102, 102, Color(0.12, 0.18, 0.26, 0.82))
	btn_r.button_down.connect(func(): _right_held = true; _sync_arrow_steer())
	btn_r.button_up.connect(func(): _right_held = false; _sync_arrow_steer())
	_arrow_box.add_child(btn_l)
	_arrow_box.add_child(btn_r)

	# Bottom-Left B: Virtual Steering Joystick (toggleable!)
	_joy_canvas = Control.new()
	_joy_canvas.anchor_left = 0.0; _joy_canvas.anchor_top = 1.0; _joy_canvas.anchor_bottom = 1.0
	_joy_canvas.offset_left = 20; _joy_canvas.offset_right = 290
	_joy_canvas.offset_top = -220; _joy_canvas.offset_bottom = -16
	_joy_canvas.mouse_filter = Control.MOUSE_FILTER_STOP
	_joy_canvas.visible = false
	_joy_canvas.gui_input.connect(_on_joy_input)
	_joy_canvas.draw.connect(_draw_joy)
	add_child(_joy_canvas)

	# Bottom-Right: Ergonomic 2-row pedals (Gas, Brake, Handbrake, Nitro)
	var ped_grid := Control.new()
	ped_grid.anchor_left = 1.0; ped_grid.anchor_right = 1.0
	ped_grid.anchor_top = 1.0; ped_grid.anchor_bottom = 1.0
	ped_grid.offset_left = -256; ped_grid.offset_right = -20
	ped_grid.offset_top = -242; ped_grid.offset_bottom = -16
	add_child(ped_grid)

	var btn_hb := _arrow_btn("P", 104, 58, Color(0.60, 0.14, 0.16, 0.86))
	btn_hb.position = Vector2(0, 32)
	btn_hb.button_down.connect(func(): holding_brake = true)
	btn_hb.button_up.connect(func(): holding_brake = false)
	var btn_dn := _arrow_btn("▼", 104, 114, Color(0.74, 0.26, 0.12, 0.88))
	btn_dn.position = Vector2(0, 102)
	btn_dn.button_down.connect(func(): holding_back = true)
	btn_dn.button_up.connect(func(): holding_back = false)
	btn_nitro = _arrow_btn("⚡ НИТРО", 108, 56, Color(0.08, 0.48, 0.86, 0.88))
	btn_nitro.add_theme_font_size_override("font_size", 15)
	btn_nitro.position = Vector2(118, 0)
	btn_nitro.button_down.connect(func(): holding_nitro = true)
	btn_nitro.button_up.connect(func(): holding_nitro = false)
	var btn_up := _arrow_btn("▲", 108, 150, Color(0.14, 0.58, 0.28, 0.90))
	btn_up.position = Vector2(118, 66)
	btn_up.button_down.connect(func(): holding_fwd = true)
	btn_up.button_up.connect(func(): holding_fwd = false)
	ped_grid.add_child(btn_hb)
	ped_grid.add_child(btn_dn)
	ped_grid.add_child(btn_nitro)
	ped_grid.add_child(btn_up)

	# Race Countdown Label
	countdown_lbl = Label.new()
	countdown_lbl.anchor_left = 0.5; countdown_lbl.anchor_right = 0.5
	countdown_lbl.anchor_top = 0.36; countdown_lbl.anchor_bottom = 0.36
	countdown_lbl.offset_left = -160; countdown_lbl.offset_right = 160
	countdown_lbl.offset_top = -60; countdown_lbl.offset_bottom = 60
	countdown_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	countdown_lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	countdown_lbl.add_theme_font_size_override("font_size", 88)
	countdown_lbl.add_theme_color_override("font_outline_color", Color.BLACK)
	countdown_lbl.add_theme_constant_override("outline_size", 8)
	countdown_lbl.visible = false
	add_child(countdown_lbl)

	# Pause Modal Overlay (contains TOD/Rain/Resume/Restart/Menu!)
	pause_overlay = ColorRect.new()
	pause_overlay.set_anchors_preset(Control.PRESET_FULL_RECT)
	pause_overlay.color = Color(0.02, 0.04, 0.08, 0.62)
	pause_overlay.visible = false
	add_child(pause_overlay)

	var pp := PanelContainer.new()
	pp.anchor_left = 0.5; pp.anchor_right = 0.5
	pp.anchor_top = 0.5; pp.anchor_bottom = 0.5
	pp.offset_left = -165; pp.offset_right = 165
	pp.offset_top = -175; pp.offset_bottom = 175
	pp.add_theme_stylebox_override("panel", _style(Color(0.06, 0.10, 0.16, 0.96), 20, Color(1.0, 0.78, 0.28, 0.8), 2))
	pause_overlay.add_child(pp)

	var pvb := VBoxContainer.new()
	pvb.alignment = BoxContainer.ALIGNMENT_CENTER
	pvb.add_theme_constant_override("separation", 10)
	pp.add_child(pvb)

	var ptitle := Label.new()
	ptitle.text = "ПАУЗА"
	ptitle.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	ptitle.add_theme_font_size_override("font_size", 26)
	ptitle.add_theme_color_override("font_color", Color(1.0, 0.86, 0.34))
	pvb.add_child(ptitle)

	var b_res := _pill_btn("▶ Продолжить", 240)
	b_res.pressed.connect(func(): set_pause_visible(false); resume_pressed.emit())
	var b_rst := _pill_btn("↻ Заново", 240)
	b_rst.pressed.connect(func(): set_pause_visible(false); restart_pressed.emit())
	var b_tod := _pill_btn("☀ Сменить свет", 240)
	b_tod.pressed.connect(func(): tod_pressed.emit())
	btn_rain = _pill_btn("❄ Снег" if GameState.is_winter() else "🌧 Дождь", 240)
	btn_rain.pressed.connect(func(): rain_pressed.emit())
	var b_menu := _pill_btn("☰ В главное меню", 240)
	b_menu.pressed.connect(func(): set_pause_visible(false); menu_pressed.emit())
	for b in [b_res, b_rst, b_tod, btn_rain, b_menu]:
		pvb.add_child(b)

	# Finish overlay
	finish_panel = PanelContainer.new()
	finish_panel.anchor_left = 0.5; finish_panel.anchor_right = 0.5
	finish_panel.anchor_top = 0.5; finish_panel.anchor_bottom = 0.5
	finish_panel.offset_left = -215; finish_panel.offset_right = 215
	finish_panel.offset_top = -95; finish_panel.offset_bottom = 95
	finish_panel.add_theme_stylebox_override("panel", _style(Color(0.05, 0.08, 0.13, 0.94), 20, Color(1.0, 0.82, 0.24), 3))
	finish_panel.visible = false
	var fvb := VBoxContainer.new()
	fvb.alignment = BoxContainer.ALIGNMENT_CENTER
	fvb.add_theme_constant_override("separation", 14)
	finish_lbl = Label.new()
	finish_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	finish_lbl.add_theme_font_size_override("font_size", 24)
	finish_lbl.add_theme_color_override("font_color", Color(1.0, 0.86, 0.30))
	var frow := HBoxContainer.new()
	frow.alignment = BoxContainer.ALIGNMENT_CENTER
	frow.add_theme_constant_override("separation", 10)
	var frst := _pill_btn("↻ Заново", 140)
	frst.pressed.connect(func(): restart_pressed.emit())
	var fbtn := _pill_btn("В меню", 140)
	fbtn.pressed.connect(func(): menu_pressed.emit())
	frow.add_child(frst); frow.add_child(fbtn)
	fvb.add_child(finish_lbl); fvb.add_child(frow)
	finish_panel.add_child(fvb)
	add_child(finish_panel)

func _sync_arrow_steer() -> void:
	if use_joystick: return
	steer_value = (1.0 if _left_held else 0.0) - (1.0 if _right_held else 0.0)

func _toggle_control_mode() -> void:
	use_joystick = not use_joystick
	_arrow_box.visible = not use_joystick
	_joy_canvas.visible = use_joystick
	_left_held = false; _right_held = false; _joy_touch_id = -1
	_joy_knob_off = Vector2.ZERO; steer_value = 0.0
	btn_mode.text = "⇄ Стрелки" if use_joystick else "⇄ Джойст."
	_joy_canvas.queue_redraw()

func _on_joy_input(event: InputEvent) -> void:
	var center := Vector2(110.0, 114.0)
	var max_r: float = 62.0
	if event is InputEventScreenTouch:
		var st := event as InputEventScreenTouch
		if st.pressed and _joy_touch_id == -1:
			_joy_touch_id = st.index
			_joy_base_pos = Vector2(clampf(st.position.x, 78.0, 180.0), clampf(st.position.y, 78.0, 146.0))
			_joy_knob_off = Vector2.ZERO
		elif not st.pressed and st.index == _joy_touch_id:
			_joy_touch_id = -1
			_joy_knob_off = Vector2.ZERO
			steer_value = 0.0
		_joy_canvas.queue_redraw()
	elif event is InputEventScreenDrag:
		var sd := event as InputEventScreenDrag
		if sd.index == _joy_touch_id:
			var d := sd.position - _joy_base_pos
			_joy_knob_off = Vector2(clampf(d.x, -max_r, max_r), clampf(d.y * 0.28, -18.0, 18.0))
			var raw: float = clampf(-_joy_knob_off.x / max_r, -1.0, 1.0)
			if absf(raw) < 0.06: raw = 0.0
			steer_value = signf(raw) * pow(absf(raw), 1.25)
			_joy_canvas.queue_redraw()
	elif event is InputEventMouseButton:
		var mb := event as InputEventMouseButton
		if mb.pressed:
			_joy_touch_id = 99
			_joy_base_pos = center
		else:
			_joy_touch_id = -1
			_joy_knob_off = Vector2.ZERO
			steer_value = 0.0
		_joy_canvas.queue_redraw()
	elif event is InputEventMouseMotion and _joy_touch_id == 99:
		var mm := event as InputEventMouseMotion
		var d2 := mm.position - _joy_base_pos
		_joy_knob_off = Vector2(clampf(d2.x, -max_r, max_r), clampf(d2.y * 0.28, -18.0, 18.0))
		steer_value = clampf(-_joy_knob_off.x / max_r, -1.0, 1.0)
		_joy_canvas.queue_redraw()

func _draw_joy() -> void:
	var c: Vector2 = _joy_base_pos if _joy_touch_id != -1 else Vector2(110.0, 114.0)
	_joy_canvas.draw_circle(c, 74.0, Color(0.06, 0.10, 0.16, 0.56))
	_joy_canvas.draw_arc(c, 74.0, 0.0, TAU, 36, Color(1.0, 1.0, 1.0, 0.34), 2.5, true)
	# Subtle left/right ticks
	_joy_canvas.draw_line(c + Vector2(-62, 0), c + Vector2(-50, 0), Color(1, 1, 1, 0.45), 2.0)
	_joy_canvas.draw_line(c + Vector2(50, 0), c + Vector2(62, 0), Color(1, 1, 1, 0.45), 2.0)
	var k := c + _joy_knob_off
	var rim_col := Color(1.0, 0.78, 0.22, 0.92).lerp(Color.WHITE, 1.0 - minf(absf(steer_value), 1.0))
	_joy_canvas.draw_circle(k, 32.0, Color(0.16, 0.24, 0.36, 0.90))
	_joy_canvas.draw_arc(k, 32.0, 0.0, TAU, 28, rim_col, 3.0, true)

func _on_mute() -> void:
	is_muted = not is_muted
	btn_mute.text = "🔇" if is_muted else "🔊"
	mute_toggled.emit()

func set_camera_mode(idx: int) -> void:
	var names := ["🎥 3P", "🎥 Салон", "🎥 Капот"]
	btn_cam.text = names[idx % 3]

func set_pause_visible(v: bool) -> void:
	pause_overlay.visible = v
	get_tree().paused = v
	if v:
		holding_fwd = false; holding_back = false; holding_brake = false; holding_nitro = false
		_left_held = false; _right_held = false; steer_value = 0.0

func show_countdown(txt: String, col: Color, fade_after: float = 0.0) -> void:
	countdown_lbl.text = txt
	countdown_lbl.add_theme_color_override("font_color", col)
	countdown_lbl.modulate.a = 1.0
	countdown_lbl.scale = Vector2(1.3, 1.3)
	countdown_lbl.pivot_offset = countdown_lbl.size * 0.5
	countdown_lbl.visible = true
	var tw := create_tween()
	tw.tween_property(countdown_lbl, "scale", Vector2.ONE, 0.18)
	if fade_after > 0.0:
		tw.tween_interval(fade_after)
		tw.tween_property(countdown_lbl, "modulate:a", 0.0, 0.28)
		tw.tween_callback(func(): countdown_lbl.visible = false)

func update_nitro(pct: float, active: bool) -> void:
	nitro_bar.value = pct
	if btn_nitro:
		btn_nitro.modulate.a = 1.0 if pct >= 15.0 else 0.45
	var fcol := Color(0.70, 1.0, 1.0) if active else Color(0.16, 0.80, 1.0)
	nitro_bar.add_theme_stylebox_override("fill", _style(fcol, 3, Color(0, 0, 0, 0), 0))

func _pill_lbl(txt: String, col: Color) -> Label:
	var l := Label.new()
	l.text = txt
	l.add_theme_font_size_override("font_size", 14)
	l.add_theme_color_override("font_color", col)
	l.add_theme_stylebox_override("normal", _style(Color(0.06, 0.09, 0.14, 0.80), 12))
	return l

func _pill_btn(txt: String, w: int) -> Button:
	var b := Button.new()
	b.text = txt
	b.custom_minimum_size = Vector2(w, 40)
	b.add_theme_font_size_override("font_size", 14)
	b.add_theme_stylebox_override("normal", _style(Color(0.08, 0.12, 0.18, 0.86), 12))
	b.add_theme_stylebox_override("pressed", _style(Color(0.95, 0.45, 0.12, 0.94), 12))
	return b

func _arrow_btn(txt: String, w: int, h: int, bg: Color) -> Button:
	var b := Button.new()
	b.text = txt
	b.custom_minimum_size = Vector2(w, h)
	b.add_theme_font_size_override("font_size", 30)
	b.add_theme_stylebox_override("normal", _style(bg, 22, Color(1, 1, 1, 0.35), 2))
	b.add_theme_stylebox_override("pressed", _style(Color(1.0, 0.82, 0.28, 0.95), 22, Color.WHITE, 2))
	return b

func show_finish(text: String) -> void:
	finish_lbl.text = text
	finish_panel.visible = true
