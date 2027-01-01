class_name MinimapRadar
extends Control

const PAD: float = 12.0
const CAR_COLORS: Array[Color] = [
	Color(1.0, 0.28, 0.22), # Player (red)
	Color(0.28, 0.62, 1.0), # AI 1 (blue)
	Color(1.0, 0.84, 0.22), # AI 2 (yellow)
	Color(0.92, 0.95, 1.0), # AI 3 (white)
]

var _track_pts: PackedVector2Array = PackedVector2Array()
var _sf_a: Vector2
var _sf_b: Vector2
var _world_center: Vector2
var _scale_f: float = 1.0
var _racers: Array[RallyCar] = []
var _player: RallyCar
var _bg: StyleBoxFlat

func _ready() -> void:
	custom_minimum_size = Vector2(146, 124)
	size = custom_minimum_size
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_bg = StyleBoxFlat.new()
	_bg.bg_color = Color(0.05, 0.08, 0.13, 0.76)
	_bg.set_corner_radius_all(14)
	_bg.set_border_width_all(1)
	_bg.border_color = Color(1.0, 1.0, 1.0, 0.22)
	_bake_track()

func _bake_track() -> void:
	var min_v := Vector2(INF, INF)
	var max_v := Vector2(-INF, -INF)
	var raw: Array[Vector2] = []
	for i in range(TrackMath.SAMPLES):
		var p: Vector3 = TrackMath.get_point_at_t(float(i) / float(TrackMath.SAMPLES))
		var v := Vector2(p.x, p.z)
		raw.append(v)
		min_v.x = minf(min_v.x, v.x)
		min_v.y = minf(min_v.y, v.y)
		max_v.x = maxf(max_v.x, v.x)
		max_v.y = maxf(max_v.y, v.y)
	_world_center = (min_v + max_v) * 0.5
	var span := max_v - min_v
	var avail := custom_minimum_size - Vector2(PAD * 2.0, PAD * 2.0)
	_scale_f = minf(avail.x / maxf(span.x, 1.0), avail.y / maxf(span.y, 1.0))

	_track_pts.clear()
	for v in raw:
		_track_pts.append(_world_to_radar(v))
	if _track_pts.size() > 0:
		_track_pts.append(_track_pts[0])

	var sp: Vector3 = TrackMath.get_point_at_t(0.04)
	var sr: Vector3 = TrackMath.get_right_at_t(0.04) * 14.0
	_sf_a = _world_to_radar(Vector2(sp.x - sr.x, sp.z - sr.z))
	_sf_b = _world_to_radar(Vector2(sp.x + sr.x, sp.z + sr.z))

func _world_to_radar(xz: Vector2) -> Vector2:
	return (xz - _world_center) * _scale_f + custom_minimum_size * 0.5

func update_racers(all_racers: Array[RallyCar], player: RallyCar) -> void:
	_racers = all_racers
	_player = player
	queue_redraw()

func _draw() -> void:
	if _bg:
		draw_style_box(_bg, Rect2(Vector2.ZERO, size))
	if _track_pts.size() < 2:
		return
	draw_polyline(_track_pts, Color(0.02, 0.04, 0.06, 0.90), 7.5, true)
	draw_polyline(_track_pts, Color(0.76, 0.84, 0.92, 0.88), 3.8, true)
	draw_line(_sf_a, _sf_b, Color(1.0, 0.84, 0.24), 3.0, true)

	for i in range(_racers.size()):
		var c := _racers[i]
		if not is_instance_valid(c) or c == _player:
			continue
		var pos := _world_to_radar(Vector2(c.global_position.x, c.global_position.z))
		var col: Color = CAR_COLORS[mini(i, CAR_COLORS.size() - 1)]
		draw_circle(pos, 4.4, Color(0, 0, 0, 0.72))
		draw_circle(pos, 3.3, col)

	if is_instance_valid(_player):
		var pp := _world_to_radar(Vector2(_player.global_position.x, _player.global_position.z))
		var fwd: Vector3 = _player.global_transform.basis.z
		var dir := Vector2(fwd.x, fwd.z).normalized()
		var side := Vector2(-dir.y, dir.x)
		var tri := PackedVector2Array([
			pp + dir * 7.8,
			pp - dir * 5.0 + side * 4.6,
			pp - dir * 5.0 - side * 4.6,
		])
		draw_colored_polygon(tri, Color(1.0, 0.28, 0.22))
		draw_polyline(PackedVector2Array([tri[0], tri[1], tri[2], tri[0]]), Color.WHITE, 1.4, true)
