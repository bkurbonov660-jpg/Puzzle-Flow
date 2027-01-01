class_name VillageNPC
extends Node3D

var role: String = "trader" # "commander" | "trader" | "hunter" | "patrol"
var display_name: String = "Житель"
var waypoints: Array[Vector3] = []
var wp_idx: int = 0
var walk_speed: float = 1.65
var phase: float = 0.0

var arm_l: Node3D
var arm_r: Node3D
var leg_l: Node3D
var leg_r: Node3D
var head_node: Node3D

func setup(npc_role: String, npc_name: String, model_path: String, pts: Array[Vector3]) -> void:
	role = npc_role
	display_name = npc_name
	waypoints = pts
	phase = randf() * TAU

	var scn: PackedScene = load(model_path)
	if scn:
		var m: Node3D = scn.instantiate()
		add_child(m)
		arm_l = m.find_child("Arm_L", true, false) as Node3D
		arm_r = m.find_child("Arm_R", true, false) as Node3D
		leg_l = m.find_child("Leg_L", true, false) as Node3D
		leg_r = m.find_child("Leg_R", true, false) as Node3D
		head_node = m.find_child("Head", true, false) as Node3D

	if not waypoints.is_empty():
		position = waypoints[0]

func _process(delta: float) -> void:
	phase += delta * 2.2
	var moving := false
	if waypoints.size() >= 2:
		var target := waypoints[wp_idx]
		var to_t := target - position
		to_t.y = 0.0
		var dist := to_t.length()
		if dist < 0.45:
			wp_idx = (wp_idx + 1) % waypoints.size()
		else:
			moving = true
			var dir := to_t / dist
			position.x += dir.x * walk_speed * delta
			position.z += dir.z * walk_speed * delta
			position.y = TerrainMath.get_height(position.x, position.z)
			rotation.y = lerp_angle(rotation.y, atan2(dir.x, dir.z), minf(1.0, 5.0 * delta))

	if moving:
		var swing := sin(phase * 2.6) * 0.46
		if leg_l: leg_l.rotation.x = swing
		if leg_r: leg_r.rotation.x = -swing
		if arm_l: arm_l.rotation.x = -swing * 0.65
		if arm_r: arm_r.rotation.x = swing * 0.65
	else:
		if leg_l: leg_l.rotation.x = lerpf(leg_l.rotation.x, 0.0, 6.0 * delta)
		if leg_r: leg_r.rotation.x = lerpf(leg_r.rotation.x, 0.0, 6.0 * delta)
		if arm_l: arm_l.rotation.x = sin(phase * 0.7) * 0.06
		if arm_r: arm_r.rotation.x = -sin(phase * 0.7) * 0.06
		if head_node: head_node.rotation.y = sin(phase * 0.45) * 0.22
