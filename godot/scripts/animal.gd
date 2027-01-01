class_name WildAnimal
extends CharacterBody3D

var species: String = "deer" # "deer" | "boar"
var hp: int = 1
var base_speed: float = 2.8
var wander_timer: float = 2.0
var flee_timer: float = 0.0
var aggressive: bool = false
var is_dead: bool = false
var attack_cd: float = 0.0
var walk_phase: float = 0.0
var legs: Array[Node3D] = []
var mdl: Node3D
var target_player: Node3D

signal attacked_player(dmg: float)

func setup(kind: String, player_ref: Node3D) -> void:
	species = kind
	target_player = player_ref
	hp = 1 if kind == "deer" else 2
	base_speed = 2.9 if kind == "deer" else 2.1

	var col := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.55 if kind == "deer" else 0.45
	cap.height = 1.65 if kind == "deer" else 1.0
	col.shape = cap
	col.position = Vector3(0, cap.height * 0.55, 0)
	add_child(col)

	var path := "res://models/deer.glb" if kind == "deer" else "res://models/boar.glb"
	var scene: PackedScene = load(path)
	if scene:
		mdl = scene.instantiate()
		add_child(mdl)
		for child in mdl.find_children("Leg_*", "Node3D", true, false):
			legs.append(child)

	rotation.y = randf() * TAU
	wander_timer = randf_range(2.0, 6.0)

func scare_from(origin: Vector3) -> void:
	if is_dead: return
	if global_position.distance_to(origin) < 48.0:
		if species == "boar" and global_position.distance_to(origin) < 18.0:
			aggressive = true
		else:
			flee_timer = 5.5
			var away := global_position - origin
			rotation.y = atan2(away.x, away.z)

func apply_bullet_hit(impulse: Vector3, dmg: int = 1) -> bool:
	if is_dead:
		return false
	hp -= dmg
	velocity += Vector3(impulse.x, 3.5, impulse.z) * 0.42
	if hp <= 0:
		is_dead = true
		aggressive = false
		if mdl:
			mdl.rotation.z = deg_to_rad(86.0)
			mdl.position.y = 0.25
		return true
	if species == "boar":
		aggressive = true
	else:
		flee_timer = 7.0
	return false

func respawn_at(pos: Vector3) -> void:
	global_position = pos
	hp = 1 if species == "deer" else 2
	is_dead = false
	aggressive = false
	flee_timer = 0.0
	if mdl:
		mdl.rotation.z = 0.0
		mdl.position.y = 0.0

func _physics_process(delta: float) -> void:
	if is_dead:
		return
	if not is_on_floor():
		velocity.y -= 18.0 * delta
	if attack_cd > 0.0:
		attack_cd -= delta

	var spd := base_speed
	if aggressive and target_player and target_player.visible:
		var to_p := target_player.global_position - global_position
		var dist := to_p.length()
		if dist < 24.0:
			rotation.y = atan2(to_p.x, to_p.z)
			spd = base_speed * 3.1
			if dist < 2.2 and attack_cd <= 0.0:
				attacked_player.emit(18.0)
				attack_cd = 1.2
		else:
			aggressive = false
	elif flee_timer > 0.0:
		flee_timer -= delta
		spd = base_speed * 2.8
	else:
		wander_timer -= delta
		if wander_timer <= 0.0:
			rotation.y += randf_range(-1.4, 1.4)
			wander_timer = randf_range(3.0, 6.5)

	# Keep wild boar defensive when player walks too close
	if species == "boar" and not aggressive and target_player and target_player.visible:
		if global_position.distance_to(target_player.global_position) < 10.5:
			aggressive = true

	var pos2d := Vector2(global_position.x, global_position.z)
	if pos2d.length() > 165.0 or TerrainMath.is_on_lake(global_position.x, global_position.z):
		rotation.y += PI * 0.7

	var fwd := Vector3(sin(rotation.y), 0, cos(rotation.y))
	velocity.x = lerpf(velocity.x, fwd.x * spd, minf(1.0, 6.0 * delta))
	velocity.z = lerpf(velocity.z, fwd.z * spd, minf(1.0, 6.0 * delta))
	move_and_slide()

	walk_phase += delta * spd * 2.6
	var swing := sin(walk_phase) * 0.45
	if legs.size() >= 4:
		legs[0].rotation.x = swing
		legs[1].rotation.x = -swing
		legs[2].rotation.x = -swing
		legs[3].rotation.x = swing
