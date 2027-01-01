class_name TerrainMath
extends RefCounted

const WORLD_SIZE: float = 520.0
const WORLD_HALF: float = 260.0
const WATER_LEVEL: float = -1.2
const HELIPAD_POS := Vector2(14.5, -1.5)

static func get_road_distance(x: float, z: float) -> float:
	var angle: float = atan2(z, x)
	var target_r: float = 62.0 + sin(angle * 2.0 + 0.4) * 14.0 + cos(angle * 3.0) * 8.0
	var dist: float = sqrt(x * x + z * z)
	var loop_d: float = absf(dist - target_r)
	var spur_d: float = absf(x) if (z < 4.0 and z > -64.0) else 999.0
	return minf(loop_d, spur_d)

static func is_on_lake(x: float, z: float) -> bool:
	var lx: float = (x + 68.0) * 0.9
	var lz: float = (z - 56.0) * 1.12
	return sqrt(lx * lx + lz * lz) < 38.0

static func get_height(x: float, z: float) -> float:
	var d: float = sqrt(x * x + z * z)
	var h: float = (
		sin(x * 0.022) * cos(z * 0.020) * 5.0
		+ sin(x * 0.055 + 1.3) * sin(z * 0.048 - 0.7) * 1.9
		+ cos((x + z) * 0.032) * 1.2
	)

	# Tall distant mountain ring hides the edge of the world even at ALT 80m!
	var rim_t: float = clampf((d - 115.0) / 110.0, 0.0, 1.0)
	var rim_s: float = rim_t * rim_t * (3.0 - 2.0 * rim_t)
	var ang: float = atan2(z, x)
	var peak_noise: float = 1.0 + 0.36 * sin(ang * 5.0 + 0.8) + 0.24 * cos(ang * 9.0 - 0.4)
	h += rim_s * 54.0 * peak_noise

	# Scenic western ridge and south-east rocky outcrop for richer silhouette & horizon depth
	var wr_d: float = Vector2((x + 128.0) * 0.72, (z + 24.0) * 1.15).length()
	if wr_d < 52.0:
		var wt: float = clampf(1.0 - wr_d / 52.0, 0.0, 1.0)
		var ws: float = wt * wt * (3.0 - 2.0 * wt)
		h += ws * 18.0

	var se_d: float = Vector2((x - 98.0) * 0.85, (z - 86.0) * 0.95).length()
	if se_d < 44.0:
		var st_t: float = clampf(1.0 - se_d / 44.0, 0.0, 1.0)
		var ss: float = st_t * st_t * (3.0 - 2.0 * st_t)
		h += ss * 14.5

	# North-east plateau for watchtower
	var tower_d: float = sqrt((x - 42.0) * (x - 42.0) + (z + 38.0) * (z + 38.0))
	if tower_d < 22.0:
		var tt: float = clampf(1.0 - tower_d / 22.0, 0.0, 1.0)
		var ts: float = tt * tt * (3.0 - 2.0 * tt)
		h = lerpf(h, 9.2, ts)

	# Scenic valley lake basin
	var lx: float = (x + 68.0) * 0.9
	var lz: float = (z - 56.0) * 1.12
	var lr: float = sqrt(lx * lx + lz * lz)
	if lr < 46.0:
		var lt: float = clampf(1.0 - lr / 46.0, 0.0, 1.0)
		var ls: float = lt * lt * (3.0 - 2.0 * lt)
		h = lerpf(h, -4.6, ls)

	# Smoothly flatten terrain under the dirt road loop
	var rd: float = get_road_distance(x, z)
	if rd < 9.5 and lr > 42.0:
		var rt: float = clampf(1.0 - rd / 9.5, 0.0, 1.0)
		var rs: float = rt * rt * (3.0 - 2.0 * rt)
		var base_road_h: float = maxf(0.15, h * 0.55)
		h = lerpf(h, base_road_h, rs * 0.65)

	# Strictly dead-flat central plaza (r <= 26m = exact y=0.0!) covering cabin, SUV & helipad H!
	if d < 42.0:
		var pt: float = clampf((42.0 - d) / 16.0, 0.0, 1.0)
		var ps: float = pt * pt * (3.0 - 2.0 * pt)
		h = lerpf(h, 0.0, ps)

	# Extra guarantee for helipad H plateau at (14.5, -1.5)
	var hp_d: float = sqrt((x - HELIPAD_POS.x) * (x - HELIPAD_POS.x) + (z - HELIPAD_POS.y) * (z - HELIPAD_POS.y))
	if hp_d < 16.0:
		var ht: float = clampf((16.0 - hp_d) / 6.0, 0.0, 1.0)
		var hs: float = ht * ht * (3.0 - 2.0 * ht)
		h = lerpf(h, 0.0, hs)

	return h

static func get_normal(x: float, z: float) -> Vector3:
	var e: float = 0.6
	var hL: float = get_height(x - e, z)
	var hR: float = get_height(x + e, z)
	var hD: float = get_height(x, z - e)
	var hU: float = get_height(x, z + e)
	return Vector3(hL - hR, 2.0 * e, hD - hU).normalized()
