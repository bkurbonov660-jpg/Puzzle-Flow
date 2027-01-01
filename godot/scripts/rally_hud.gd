class_name RallyHUD
extends CanvasLayer

signal menu_pressed
signal tod_pressed
signal rain_pressed
signal cam_pressed

var holding_fwd: bool = false
var holding_back: bool = false
var holding_left: bool = false
var holding_right: bool = false
var holding_brake: bool = false

var speed_lbl: Label
var gear_lbl: Label
var rpm_bar: ProgressBar
var lap_lbl: Label
var pos_lbl: Label
var timer_lbl: Label
var fps_lbl: Label
var finish_panel: PanelContainer
var finish_lbl: Label

func _ready() -> void:
	_build()

func _style(bg: Color, r: int = 14, border: Color = Color(1, 1, 1, 0.24), bw: int = 1) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.set_corner_radius_all(r)
	sb.set_border_width_all(bw)
	sb.border_color = border
	sb.content_margin_left = 12
	sb.content_margin_right = 12
	sb.content_margin_top = 6
	sb.content_margin_bottom = 6
	return sb

func _build() -> void:
	# Top-left race info bar
	var tl := HBoxContainer.new()
	tl.position = Vector2(16, 14)
	tl.add_theme_constant_override("separation", 8)
	add_child(tl)

	var btn_menu := _pill_btn("☰ Меню", 96)
	btn_menu.pressed.connect(func(): menu_pressed.emit())
	var btn_tod := _pill_btn("☀ Свет", 86)
	btn_tod.pressed.connect(func(): tod_pressed.emit())
	var btn_rain := _pill_btn("🌧 Дождь", 96)
	btn_rain.pressed.connect(func(): rain_pressed.emit())
	var btn_cam := _pill_btn("🎥 Вид", 82)
	btn_cam.pressed.connect(func(): cam_pressed.emit())
	tl.add_child(btn_menu)
	tl.add_child(btn_tod)
	tl.add_child(btn_rain)
	tl.add_child(btn_cam)

	# Top-right race stats
	var tr := HBoxContainer.new()
	tr.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	tr.position = Vector2(-390, 14)
	tr.add_theme_constant_override("separation", 8)
	add_child(tr)

	pos_lbl = _pill_lbl("1/4", Color(1.0, 0.84, 0.28))
	lap_lbl = _pill_lbl("КРУГ 1/3", Color.WHITE)
	timer_lbl = _pill_lbl("00:00.0", Color(0.75, 0.90, 1.0))
	fps_lbl = _pill_lbl("60 FPS", Color(0.48, 0.92, 0.56))
	tr.add_child(pos_lbl)
	tr.add_child(lap_lbl)
	tr.add_child(timer_lbl)
	tr.add_child(fps_lbl)

	# Bottom-center Digital Speedometer + RPM Bar + Gear
	var sp_panel := PanelContainer.new()
	sp_panel.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	sp_panel.position = Vector2(-115, -112)
	sp_panel.custom_minimum_size = Vector2(230, 96)
	sp_panel.add_theme_stylebox_override("panel", _style(Color(0.05, 0.08, 0.13, 0.84), 20, Color(1.0, 0.72, 0.22, 0.65), 2))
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
	speed_lbl.add_theme_font_size_override("font_size", 42)
	speed_lbl.add_theme_color_override("font_color", Color.WHITE)
	sp_row.add_child(speed_lbl)

	var unit_vb := VBoxContainer.new()
	var kmh := Label.new()
	kmh.text = "км/ч"
	kmh.add_theme_font_size_override("font_size", 13)
	kmh.add_theme_color_override("font_color", Color(0.75, 0.82, 0.92))
	gear_lbl = Label.new()
	gear_lbl.text = "G1"
	gear_lbl.add_theme_font_size_override("font_size", 16)
	gear_lbl.add_theme_color_override("font_color", Color(1.0, 0.78, 0.22))
	unit_vb.add_child(gear_lbl)
	unit_vb.add_child(kmh)
	sp_row.add_child(unit_vb)

	rpm_bar = ProgressBar.new()
	rpm_bar.custom_minimum_size = Vector2(200, 10)
	rpm_bar.min_value = 0.0
	rpm_bar.max_value = 100.0
	rpm_bar.show_percentage = false
	rpm_bar.add_theme_stylebox_override("background", _style(Color(0.12, 0.14, 0.18, 0.9), 5, Color(1, 1, 1, 0.1), 1))
	rpm_bar.add_theme_stylebox_override("fill", _style(Color(0.98, 0.34, 0.14), 5, Color(0, 0, 0, 0), 0))
	sp_vb.add_child(rpm_bar)

	# Bottom-left Steering Arrows: ◀  ▶
	var steer_row := HBoxContainer.new()
	steer_row.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	steer_row.position = Vector2(24, -124)
	steer_row.add_theme_constant_override("separation", 14)
	add_child(steer_row)

	var btn_l := _arrow_btn("◀", 92, 92, Color(0.12, 0.18, 0.26, 0.82))
	btn_l.button_down.connect(func(): holding_left = true)
	btn_l.button_up.connect(func(): holding_left = false)
	var btn_r := _arrow_btn("▶", 92, 92, Color(0.12, 0.18, 0.26, 0.82))
	btn_r.button_down.connect(func(): holding_right = true)
	btn_r.button_up.connect(func(): holding_right = false)
	steer_row.add_child(btn_l)
	steer_row.add_child(btn_r)

	# Bottom-right Pedals / Arrows: ▼ (brake/reverse), ▲ (gas), Drift
	var ped_row := HBoxContainer.new()
	ped_row.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	ped_row.position = Vector2(-316, -124)
	ped_row.add_theme_constant_override("separation", 12)
	add_child(ped_row)

	var btn_hb := _arrow_btn("P", 74, 92, Color(0.55, 0.16, 0.14, 0.82))
	btn_hb.button_down.connect(func(): holding_brake = true)
	btn_hb.button_up.connect(func(): holding_brake = false)
	var btn_dn := _arrow_btn("▼", 88, 92, Color(0.68, 0.28, 0.12, 0.84))
	btn_dn.button_down.connect(func(): holding_back = true)
	btn_dn.button_up.connect(func(): holding_back = false)
	var btn_up := _arrow_btn("▲", 98, 98, Color(0.16, 0.56, 0.26, 0.90))
	btn_up.button_down.connect(func(): holding_fwd = true)
	btn_up.button_up.connect(func(): holding_fwd = false)
	ped_row.add_child(btn_hb)
	ped_row.add_child(btn_dn)
	ped_row.add_child(btn_up)

	# Finish overlay
	finish_panel = PanelContainer.new()
	finish_panel.set_anchors_preset(Control.PRESET_CENTER)
	finish_panel.position = Vector2(-210, -90)
	finish_panel.custom_minimum_size = Vector2(420, 180)
	finish_panel.add_theme_stylebox_override("panel", _style(Color(0.05, 0.08, 0.13, 0.92), 20, Color(1.0, 0.82, 0.24), 3))
	finish_panel.visible = false
	var fvb := VBoxContainer.new()
	fvb.alignment = BoxContainer.ALIGNMENT_CENTER
	fvb.add_theme_constant_override("separation", 16)
	finish_lbl = Label.new()
	finish_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	finish_lbl.add_theme_font_size_override("font_size", 28)
	finish_lbl.add_theme_color_override("font_color", Color(1.0, 0.86, 0.30))
	var fbtn := _pill_btn("В главное меню", 180)
	fbtn.pressed.connect(func(): menu_pressed.emit())
	fvb.add_child(finish_lbl)
	fvb.add_child(fbtn)
	finish_panel.add_child(fvb)
	add_child(finish_panel)

func _pill_lbl(txt: String, col: Color) -> Label:
	var l := Label.new()
	l.text = txt
	l.add_theme_font_size_override("font_size", 15)
	l.add_theme_color_override("font_color", col)
	l.add_theme_stylebox_override("normal", _style(Color(0.06, 0.09, 0.14, 0.80), 12))
	return l

func _pill_btn(txt: String, w: int) -> Button:
	var b := Button.new()
	b.text = txt
	b.custom_minimum_size = Vector2(w, 38)
	b.add_theme_font_size_override("font_size", 14)
	b.add_theme_stylebox_override("normal", _style(Color(0.08, 0.12, 0.18, 0.84), 12))
	b.add_theme_stylebox_override("pressed", _style(Color(0.95, 0.45, 0.12, 0.92), 12))
	return b

func _arrow_btn(txt: String, w: int, h: int, bg: Color) -> Button:
	var b := Button.new()
	b.text = txt
	b.custom_minimum_size = Vector2(w, h)
	b.add_theme_font_size_override("font_size", 32)
	b.add_theme_stylebox_override("normal", _style(bg, 22, Color(1, 1, 1, 0.35), 2))
	b.add_theme_stylebox_override("pressed", _style(Color(1.0, 0.82, 0.28, 0.95), 22, Color.WHITE, 2))
	return b

func show_finish(text: String) -> void:
	finish_lbl.text = text
	finish_panel.visible = true
