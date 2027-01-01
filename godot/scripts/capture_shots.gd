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
		main_node.hud.toast_lbl.visible = false
		main_node.set_physics_process(false)
		_capture("v5_day_spawn.png")
	elif step == 6:
		# Pinewood Village overview (HQ, houses, well, lanterns, NPCs)
		main_node.camera.global_position = Vector3(2.0, 9.5, -18.5)
		main_node.camera.look_at(Vector3(0.0, 1.6, -36.0), Vector3.UP)
	elif step == 9:
		_capture("v5_village_npcs.png")
	elif step == 11:
		# Close-up 3P tactical rifle shoulder stance
		var p: Node3D = main_node.player
		main_node.camera.global_position = p.global_position + Vector3(-1.35, 1.62, 2.35)
		main_node.camera.look_at(p.global_position + Vector3(-0.10, 1.28, 0.15), Vector3.UP)
	elif step == 14:
		_capture("v5_weapon_3p.png")
	elif step == 16:
		# True 1P ADS scope view (eye level, NO head blocking!)
		main_node.player.ads_active = true
		main_node.player.set_first_person_view(true)
		main_node.hud.set_scope_ui(true)
		main_node.camera.fov = 26.0
		var eye: Vector3 = main_node.player.global_position + Vector3(0, 1.56, 0)
		main_node.camera.global_position = eye
		main_node.camera.look_at(eye + Vector3(0, 0, -35.0), Vector3.UP)
	elif step == 19:
		_capture("v5_ads_1p.png")
	elif step == 21:
		# Reset ADS & verify UH-60 chase view (NO terrain clipping!)
		main_node.player.ads_active = false
		main_node.player.set_first_person_view(false)
		main_node.hud.set_scope_ui(false)
		main_node.camera.fov = 62.0
		var h: Node3D = main_node.heli
		main_node.camera.global_position = h.global_position + Vector3(9.0, 4.6, -11.5)
		main_node.camera.look_at(h.global_position + Vector3(0.0, 1.6, 0.0), Vector3.UP)
	elif step == 24:
		_capture("v5_heli_chase.png")
	elif step == 26:
		# Night mode with additive volumetric SUV beams, campfire halo, village lanterns & stars
		main_node._apply_daynight_colors(1.0)
		main_node.is_night = true
		main_node.hud.set_daynight_ui(true)
		main_node.camera.global_position = Vector3(-16.5, 4.8, 17.5)
		main_node.camera.look_at(Vector3(-2.0, 1.5, -14.0), Vector3.UP)
	elif step == 29:
		_capture("v5_night_beams.png")
	elif step == 31:
		print("ALL 6 V5 SCREENSHOTS SAVED!")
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
