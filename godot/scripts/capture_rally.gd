extends SceneTree

var out_dir: String = "/home/antigravity/bkurbonov660-jpg/Puzzle-Flow/assets/previews"
var step: int = 0
var frames: int = 0

func _init() -> void:
	var gs := root.get_node_or_null("GameState")
	if gs:
		gs.call("set_mode", "npc_race")
	call_deferred("_start")

func _start() -> void:
	DirAccess.make_dir_recursive_absolute(out_dir)
	change_scene_to_file("res://scenes/main_menu.tscn")

func _process(_delta: float) -> bool:
	frames += 1
	if step == 0 and frames == 22:
		_snap("v3_menu.png")
		var gs := root.get_node_or_null("GameState")
		gs.set("mode", "npc_race")
		gs.set("time_of_day", "golden")
		gs.set("rain_enabled", false)
		change_scene_to_file("res://scenes/race.tscn")
		step = 1; frames = 0
	elif step == 1 and frames == 30:
		_snap("v3_golden_3p.png")
		# Switch to 1P Cockpit camera!
		if current_scene:
			current_scene.call("_cycle_cam")
		step = 2; frames = 0
	elif step == 2 and frames == 16:
		_snap("v3_cockpit_1p.png")
		var gs := root.get_node_or_null("GameState")
		gs.set("mode", "winter_solo")
		gs.set("time_of_day", "day")
		gs.set("rain_enabled", true)
		change_scene_to_file("res://scenes/race.tscn")
		step = 3; frames = 0
	elif step == 3 and frames == 30:
		_snap("v3_winter_solo.png")
		var gs := root.get_node_or_null("GameState")
		gs.set("mode", "summer_solo")
		gs.set("time_of_day", "night")
		gs.set("rain_enabled", true)
		change_scene_to_file("res://scenes/race.tscn")
		step = 4; frames = 0
	elif step == 4 and frames == 30:
		_snap("v3_night_rain.png")
		quit(0)
	return false

func _snap(fname: String) -> void:
	var img := root.get_texture().get_image()
	if img:
		img.save_png(out_dir + "/" + fname)
		print("SAVED ", out_dir + "/" + fname)
