class_name TrackMath
extends RefCounted

const SAMPLES: int = 128
const ROAD_HALF_WIDTH: float = 5.6
const TOTAL_LAPS: int = 3
const LAP_LENGTH: float = 780.0

static func get_point_at_t(t: float) -> Vector3:
	var a: float = t * TAU
	# Sweeping Alpine Rally circuit (~780m lap) with wide curves, village straight & elevation
	var r: float = 112.0 + sin(a * 2.0 + 0.35) * 34.0 + cos(a * 3.0 - 0.5) * 18.0
	var x: float = cos(a) * r
	var z: float = sin(a) * (r * 0.86)
	# Gentle scenic rally elevation (kept flat through village start/finish around a=0..0.45)
	var village_flat := clampf(1.0 - absf(sin(a * 0.5)) * 2.2, 0.0, 1.0)
	var y: float = (sin(a * 2.0 - 0.8) * 5.2 + cos(a * 3.0 + 0.2) * 2.8 + 3.2) * (1.0 - village_flat * 0.85)
	return Vector3(x, y, z)

static func advance_t_meters(t: float, meters: float) -> float:
	return fposmod(t + meters / LAP_LENGTH, 1.0)

static func get_tangent_at_t(t: float) -> Vector3:
	var p0 := get_point_at_t(fposmod(t - 0.002, 1.0))
	var p1 := get_point_at_t(fposmod(t + 0.002, 1.0))
	var d := p1 - p0
	return d.normalized() if d.length_squared() > 0.0001 else Vector3.FORWARD

static func get_lookahead_curvature(t: float, dist_m: float) -> float:
	var fwd_now := get_tangent_at_t(t)
	var fwd_ahead := get_tangent_at_t(advance_t_meters(t, dist_m))
	return clampf(fwd_now.dot(fwd_ahead), -1.0, 1.0)

static func get_right_at_t(t: float) -> Vector3:
	var fwd := get_tangent_at_t(t)
	return fwd.cross(Vector3.UP).normalized()

static func get_closest_t(world_pos: Vector3) -> float:
	var best_t := 0.0
	var best_d := 1e12
	for i in range(SAMPLES):
		var t := float(i) / float(SAMPLES)
		var p := get_point_at_t(t)
		var dx := world_pos.x - p.x
		var dz := world_pos.z - p.z
		var d := dx * dx + dz * dz
		if d < best_d:
			best_d = d
			best_t = t
	# Two local refinement passes eliminate ~6m staircase jitter
	var dt := 0.5 / float(SAMPLES)
	for _pass in range(2):
		for s in [-1.0, 1.0]:
			var ct := fposmod(best_t + s * dt, 1.0)
			var cp := get_point_at_t(ct)
			var cdx := world_pos.x - cp.x
			var cdz := world_pos.z - cp.z
			var cd := cdx * cdx + cdz * cdz
			if cd < best_d:
				best_d = cd
				best_t = ct
		dt *= 0.5
	return best_t

static func get_terrain_height(x: float, z: float) -> float:
	# Smooth alpine hills rising around the circuit + tall outer snow peaks
	var ang := atan2(z, x)
	var dist := sqrt(x * x + z * z)
	var h := sin(x * 0.018) * cos(z * 0.018) * 4.5 + sin(x * 0.042 + 1.0) * sin(z * 0.036) * 1.8
	# Outer mountain amphitheater
	var rim := clampf((dist - 148.0) / 105.0, 0.0, 1.0)
	var rim_s := rim * rim * (3.0 - 2.0 * rim)
	var peak := 1.0 + 0.35 * sin(ang * 5.0 + 0.6) + 0.22 * cos(ang * 9.0)
	h += rim_s * 68.0 * peak

	# Carve smooth shoulder & flat village lot matching nearest track point
	var t := get_closest_t(Vector3(x, 0, z))
	var tp := get_point_at_t(t)
	var rd := Vector2(x - tp.x, z - tp.z).length()
	if rd < 28.0:
		var blend := clampf((28.0 - rd) / 11.0, 0.0, 1.0)
		var bs := blend * blend * (3.0 - 2.0 * blend)
		h = lerpf(h, tp.y - 0.12, bs)
	return h
