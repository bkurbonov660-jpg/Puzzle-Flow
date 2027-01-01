extends Node

# Game modes: "npc_race" | "winter_solo" | "summer_solo"
var mode: String = "summer_solo"
# Time of day: "golden" | "day" | "night"
var time_of_day: String = "golden"
var rain_enabled: bool = true

# Graphics settings exposed cleanly in Main Menu & Pause panel
var gfx: Dictionary = {
	"noise_detail": true,
	"normal_maps": true,
	"roughness_maps": true,
	"ambient_occlusion": true,
	"hdri_sky": true,
	"soft_shadows": true,
	"puddle_reflections": true,
	"subsurface_snow": true,
	"particles": true,
	"volumetric_light": true,
	"bloom": true,
	"color_grading": true,
}

func is_winter() -> bool:
	return mode == "winter_solo"

func is_race() -> bool:
	return mode == "npc_race"

func start_mode(new_mode: String) -> void:
	mode = new_mode
	if new_mode == "winter_solo":
		rain_enabled = true # snow particles
	get_tree().change_scene_to_file("res://scenes/race.tscn")

func back_to_menu() -> void:
	get_tree().change_scene_to_file("res://scenes/main_menu.tscn")
