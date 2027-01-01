extends SceneTree

var main_node: Node3D
var step: int = 0
var out_dir: String = "../assets/screenshots"

func _init() -> void:
	DirAccess.make_dir_recursive_absolute(out_dir)

func _process(_delta: float) -> bool:
	if not main_node:
		var scn: PackedScene = load("res://scenes/main.tscn")
		main_node = scn.instantiate()
		root.add_child(main_node)
		return false

	step += 1
	if step == 4:
		_capture("shot_day.png")
		main_node.set_physics_process(false)
		main_node.hud.toast_lbl.visible = false
	elif step == 7:
		# Close-up of Character holding Rifle cleanly
		var p: Node3D = main_node.player
		main_node.camera.global_position = p.global_position + Vector3(-1.85, 1.55, 2.55)
		main_node.camera.look_at(p.global_position + Vector3(-0.1, 1.25, 0.15), Vector3.UP)
		_capture("shot_character_rifle.png")
	elif step == 10:
		# UH-60 Helicopter dead-center on flat dead-level Helipad H
		var h: Node3D = main_node.heli
		main_node.camera.global_position = h.global_position + Vector3(8.5, 4.2, -9.2)
		main_node.camera.look_at(h.global_position + Vector3(0.0, 1.4, 0.0), Vector3.UP)
		_capture("shot_helipad_uh60.png")
	elif step == 13:
		# Open SUV Trunk showing interior weapon rack, ammo & medkit
		if main_node.suv.trunk_door:
			main_node.suv.trunk_door.rotation.x = deg_to_rad(82.0)
		var behind: Vector3 = main_node.suv.global_position - main_node.suv.global_transform.basis.z * 5.0
		main_node.camera.global_position = behind + Vector3(1.5, 2.3, 0.0)
		main_node.camera.look_at(main_node.suv.global_position + Vector3(0.0, 1.25, 0.0), Vector3.UP)
		_capture("shot_suv_trunk.png")
	elif step == 16:
		# In-flight elevated view at ALT 78m verifying fog hides world edge
		main_node.camera.global_position = Vector3(14.5, 78.0, 38.0)
		main_node.camera.look_at(Vector3(0.0, 12.0, -40.0), Vector3.UP)
		_capture("shot_flight.png")
	elif step == 19:
		# Night mode with stars, seamless indigo horizon fog, and SUV headlights
		main_node._apply_daynight_colors(1.0)
		main_node.is_night = true
		main_node.hud.set_daynight_ui(true)
		main_node.camera.global_position = Vector3(-16.0, 5.2, 16.0)
		main_node.camera.look_at(Vector3(-4.0, 1.6, -2.0), Vector3.UP)
		_capture("shot_night.png")
	elif step == 22:
		print("ALL 6 SCREENSHOTS SAVED!")
		quit()
		return true
	return false

func _capture(filename: String) -> void:
	RenderingServer.force_draw(false)
	var img := root.get_texture().get_image()
	if img:
		var path := out_dir.path_join(filename)
		img.save_png(path)
		print("SAVED: ", path, " (", img.get_width(), "x", img.get_height(), ")")
