class_name WildAnimal
extends CharacterBody3D

var species: String = "deer" # "deer" | "boar"
var hp: int = 1
var base_speed: float = 2.8
var wander_timer: float = 2.0
var flee_timer: float = 0.0
var walk_phase: float = 0.0
var legs: Array[Node3D] = []
var respawn_callback: Callable

func setup(kind: String, on_killed: Callable) -> void:
	species = kind
	respawn_callback = on_killed
	hp = 1 if kind == "deer" else 2
	base_speed = 2.9 if kind == "deer" else 2.0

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
		var mdl: Node3D = scene.instantiate()
		add_child(mdl)
		for child in mdl.find_children("Leg_*", "Node3D", true, false):
			legs.append(child)

	rotation.y = randf() * TAU
	wander_timer = randf_range(2.0, 6.0)

func scare_from(origin: Vector3) -> void:
	if global_position.distance_to(origin) < 48.0:
		flee_timer = 5.5
		var away := global_position - origin
		rotation.y = atan2(away.x, away.z)

func apply_bullet_hit(impulse: Vector3) -> bool:
	hp -= 1
	velocity += Vector3(impulse.x, 4.0, impulse.z) * 0.45
	if hp <= 0:
		if respawn_callback.is_valid():
			respawn_callback.call(self)
		return true
	flee_timer = 7.0
	return false

func _physics_process(delta: float) -> void:
	if not is_on_floor():
		velocity.y -= 18.0 * delta

	if flee_timer > 0.0:
		flee_timer -= delta
	else:
		wander_timer -= delta
		if wander_timer <= 0.0:
			rotation.y += randf_range(-1.4, 1.4)
			wander_timer = randf_range(3.0, 6.5)

	# Keep away from outer mountain rim and lake center
	var pos2d := Vector2(global_position.x, global_position.z)
	if pos2d.length() > 155.0 or TerrainMath.is_on_lake(global_position.x, global_position.z):
		rotation.y += PI * 0.7

	var spd := base_speed * (2.8 if flee_timer > 0.0 else 1.0)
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
