extends SceneTree

var stage: int = 0
var step: int = 0
var cur: Node = null
var out_dir: String = "../assets/screenshots"

func _init() -> void:
	DirAccess.make_dir_recursive_absolute(out_dir)

func _process(_delta: float) -> bool:
	step += 1
	if stage == 0:
		if not cur:
			cur = load("res://scenes/main_menu.tscn").instantiate()
			root.add_child(cur)
		elif step == 5:
			_save("rally_menu.png")
			cur.queue_free(); cur = null; stage = 1; step = 0
	elif stage == 1:
		if not cur:
			var gs := root.get_node("GameState")
			gs.mode = "npc_race"
			gs.time_of_day = "golden"
			gs.rain_enabled = true
			cur = load("res://scenes/race.tscn").instantiate()
			root.add_child(cur)
		elif step == 7:
			_save("rally_golden_race.png")
			cur.queue_free(); cur = null; stage = 2; step = 0
	elif stage == 2:
		if not cur:
			var gs := root.get_node("GameState")
			gs.mode = "winter_solo"
			gs.time_of_day = "day"
			gs.rain_enabled = true
			cur = load("res://scenes/race.tscn").instantiate()
			root.add_child(cur)
		elif step == 7:
			_save("rally_winter_solo.png")
			cur.queue_free(); cur = null; stage = 3; step = 0
	elif stage == 3:
		if not cur:
			var gs := root.get_node("GameState")
			gs.mode = "summer_solo"
			gs.time_of_day = "night"
			gs.rain_enabled = true
			cur = load("res://scenes/race.tscn").instantiate()
			root.add_child(cur)
		elif step == 7:
			_save("rally_night_rain.png")
			print("ALL RALLY SCREENSHOTS SAVED!")
			quit()
			return true
	return false

func _save(fn: String) -> void:
	RenderingServer.force_draw(false)
	var img := root.get_texture().get_image()
	if img:
		img.save_png(out_dir.path_join(fn))
		print("SAVED: ", fn)
