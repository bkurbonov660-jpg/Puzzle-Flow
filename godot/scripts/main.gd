extends Node3D

var mode: String = "foot" # "foot" | "car" | "heli"
var first_person: bool = false
var near_action: String = "" # "" | "car" | "trunk" | "heli" | "cabin_door" | "trophy" | "npc"
var near_animal: WildAnimal = null
var near_npc: VillageNPC = null

var is_night: bool = false
var night_blend: float = 0.0
var last_applied_blend: float = -1.0
var cash: int = 0
var trophies: int = 0
var quality_level: int = 1 # 0=LOW, 1=MED, 2=HIGH

# Active dynamic hunting contract (zero per-frame overhead)
var contract_active: bool = false
var contract_target_kind: String = "boar"
var contract_needed: int = 2
var contract_progress: int = 0
var contract_reward: int = 250
var trader_upgrade_step: int = 0

var cam_yaw: float = 0.0
var cam_pitch: float = 0.24
var camera: Camera3D
var sun: DirectionalLight3D
var world_env: WorldEnvironment
var sky_mat: ProceduralSkyMaterial
var stars_mm: MultiMeshInstance3D
var clouds_mm: MultiMeshInstance3D
var cloud_mat: StandardMaterial3D
var campfire_halo: MeshInstance3D
var campfire_mat: StandardMaterial3D
var sun_shafts_root: Node3D
var foliage_mms: Array[MultiMeshInstance3D] = []
var hud_timer: float = 0.0

var cabin_root: Node3D
var cabin_door: Node3D
var cabin_door_open: bool = false
var cabin_door_angle: float = 0.0

var player: PlayerController
var suv: TacticalSUV
var heli: TacticalHelicopter
var animals: Array[WildAnimal] = []
var npcs: Array[VillageNPC] = []
var hud: GameHUD
var audio: ProceduralAudio

const VILLAGE_POS := Vector3(0.0, 0.0, -34.0)
const WATCHTOWER_POS := Vector3(42.0, 9.2, -38.0)

# Calibrated vibrant alpine day & cinematic indigo twilight night
const DAY_TOP := Color(0.16, 0.42, 0.78)
const DAY_HOR := Color(0.68, 0.82, 0.94)
const DAY_FOG := Color(0.68, 0.82, 0.94)
const DAY_SUN := Color(1.0, 0.94, 0.84)
const DAY_AMB := Color(0.46, 0.56, 0.70)

const NIGHT_TOP := Color(0.04, 0.07, 0.19)
const NIGHT_HOR := Color(0.11, 0.17, 0.30)
const NIGHT_FOG := Color(0.11, 0.17, 0.30)
const NIGHT_SUN := Color(0.56, 0.72, 1.0)
const NIGHT_AMB := Color(0.20, 0.26, 0.40)

func _ready() -> void:
	Engine.max_fps = 60
	_setup_environment()
	_build_terrain()
	_build_water()
	_build_puddles()
	_build_sun_shafts()
	_build_stars()
	_build_clouds()
	_place_landmarks_and_colliders()
	_build_village()
	_scatter_forest_multimesh()

	audio = ProceduralAudio.new()
	add_child(audio)

	player = PlayerController.new()
	player.position = Vector3(0.0, 0.08, 11.5)
	player.shot_fired.connect(_on_shot_fired)
	player.footstep_triggered.connect(func(sp): audio.play_footstep(sp))
	player.status_changed.connect(func(msg): hud.show_toast(msg) if hud else null)
	player.ads_changed.connect(func(active):
		if hud: hud.set_scope_ui(active)
	)
	add_child(player)

	suv = TacticalSUV.new()
	suv.position = Vector3(-9.5, 0.22, 2.5)
	suv.rotation.y = 0.38
	add_child(suv)

	# Strictly dead-level helipad H at (14.5, 0.0, -1.5), deck top ≈ 0.45m
	heli = TacticalHelicopter.new()
	heli.position = Vector3(TerrainMath.HELIPAD_POS.x, 0.47, TerrainMath.HELIPAD_POS.y)
	heli.rotation.y = -0.6
	add_child(heli)

	for i in range(10):
		_spawn_animal("deer")
	for i in range(8):
		_spawn_animal("boar")

	_spawn_npcs()

	camera = Camera3D.new()
	camera.fov = 62.0
	camera.far = 360.0
	add_child(camera)

	hud = GameHUD.new()
	hud.shoot_pressed.connect(_do_shoot)
	hud.reload_pressed.connect(func(): player.start_reload())
	hud.ads_toggled.connect(_toggle_ads)
	hud.switch_weapon_pressed.connect(func():
		player.cycle_weapon()
		_update_weapon_hud()
	)
	hud.interact_pressed.connect(_do_interact)
	hud.daynight_pressed.connect(_toggle_daynight)
	hud.mute_pressed.connect(func():
		var m := audio.toggle_mute()
		hud.set_mute_ui(m)
	)
	hud.quality_pressed.connect(_cycle_quality)
	hud.cam_mode_pressed.connect(_toggle_camera_mode)
	add_child(hud)

	_apply_quality(1)
	_apply_daynight_colors(0.0)
	_update_weapon_hud()
	hud.show_toast("Ridgefall 5.0 · Деревня, NPC, 3P/1P и 60 FPS!")

func _setup_environment() -> void:
	world_env = WorldEnvironment.new()
	var env := Environment.new()
	sky_mat = ProceduralSkyMaterial.new()
	sky_mat.sky_top_color = DAY_TOP
	sky_mat.sky_horizon_color = DAY_HOR
	sky_mat.ground_bottom_color = Color(0.20, 0.28, 0.18)
	sky_mat.ground_horizon_color = DAY_HOR

	var sky := Sky.new()
	sky.sky_material = sky_mat
	env.sky = sky
	env.background_mode = Environment.BG_SKY
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = DAY_AMB
	env.ambient_light_energy = 0.34
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 0.80
	env.fog_enabled = true
	env.fog_light_color = DAY_FOG
	env.fog_density = 0.0028
	env.glow_enabled = false
	env.adjustment_enabled = true
	env.adjustment_brightness = 0.98
	env.adjustment_contrast = 1.08
	env.adjustment_saturation = 1.14
	world_env.environment = env
	add_child(world_env)

	sun = DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-44, -38, 0)
	sun.light_color = DAY_SUN
	sun.light_energy = 1.05
	sun.shadow_enabled = true
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	sun.directional_shadow_max_distance = 38.0
	add_child(sun)

func _build_stars() -> void:
	var count := 280
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	var sp := SphereMesh.new()
	sp.radius = 0.75
	sp.height = 1.5
	sp.radial_segments = 4
	sp.rings = 2
	mm.mesh = sp
	mm.instance_count = count

	var rng := RandomNumberGenerator.new()
	rng.seed = 9001
	for i in range(count):
		var theta := rng.randf() * TAU
		var phi := rng.randf() * PI * 0.42
		var r := 290.0
		var pos := Vector3(sin(phi) * cos(theta) * r, cos(phi) * r, sin(phi) * sin(theta) * r)
		mm.set_instance_transform(i, Transform3D(Basis.IDENTITY, pos))

	stars_mm = MultiMeshInstance3D.new()
	stars_mm.multimesh = mm
	stars_mm.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var sm := StandardMaterial3D.new()
	sm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	sm.albedo_color = Color(0.95, 0.97, 1.0)
	stars_mm.material_override = sm
	stars_mm.visible = false
	add_child(stars_mm)

func _build_clouds() -> void:
	# Fluffy multi-puff cloud clusters (NOT flat rectangular boxes!) in 1 draw call
	var puff_offsets := [
		Vector3(0.0, 0.0, 0.0),
		Vector3(-9.5, -1.2, 2.0),
		Vector3(9.8, -0.8, -1.6),
		Vector3(3.2, 2.2, 1.8),
	]
	var cluster_count := 12
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	var sp := SphereMesh.new()
	sp.radius = 8.5
	sp.height = 7.6
	sp.radial_segments = 8
	sp.rings = 5
	mm.mesh = sp
	mm.instance_count = cluster_count * puff_offsets.size()

	var rng := RandomNumberGenerator.new()
	rng.seed = 7711
	var idx := 0
	for c in range(cluster_count):
		var base_pos := Vector3(rng.randf_range(-210.0, 210.0), rng.randf_range(64.0, 96.0), rng.randf_range(-210.0, 210.0))
		var base_yaw := rng.randf() * TAU
		var base_sc := rng.randf_range(0.75, 1.45)
		var rot_b := Basis(Vector3.UP, base_yaw)
		for p in puff_offsets:
			var pv: Vector3 = p
			var sc := Vector3(rng.randf_range(0.85, 1.25), rng.randf_range(0.55, 0.85), rng.randf_range(0.85, 1.2)) * base_sc
			var pos: Vector3 = base_pos + rot_b * (pv * base_sc)
			mm.set_instance_transform(idx, Transform3D(rot_b.scaled(sc), pos))
			idx += 1

	clouds_mm = MultiMeshInstance3D.new()
	clouds_mm.multimesh = mm
	clouds_mm.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	cloud_mat = StandardMaterial3D.new()
	cloud_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	cloud_mat.albedo_color = Color(0.96, 0.97, 0.99, 0.88)
	cloud_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	clouds_mm.material_override = cloud_mat
	add_child(clouds_mm)

func _build_terrain() -> void:
	var segs := 64
	var size := TerrainMath.WORLD_SIZE
	var half := TerrainMath.WORLD_HALF
	var step := size / float(segs)

	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)

	# Rich alpine meadow palette (3 grass tones + dry slopes + road + snow peaks)
	var c_grass_a := Color(0.24, 0.44, 0.18)
	var c_grass_b := Color(0.35, 0.54, 0.22)
	var c_grass_d := Color(0.46, 0.45, 0.26)
	var c_dirt := Color(0.58, 0.43, 0.25)
	var c_sand := Color(0.64, 0.58, 0.41)
	var c_rock := Color(0.40, 0.39, 0.37)
	var c_snow := Color(0.80, 0.84, 0.88)

	var grid_pts: Array[Vector3] = []
	var grid_cols: Array[Color] = []
	var grid_uvs: Array[Vector2] = []
	var grid_norms: Array[Vector3] = []

	for gz in range(segs + 1):
		for gx in range(segs + 1):
			var x := -half + gx * step
			var z := -half + gz * step
			var y := TerrainMath.get_height(x, z)
			var n := TerrainMath.get_normal(x, z)
			var slope := 1.0 - n.y
			var rd := TerrainMath.get_road_distance(x, z)

			var col: Color
			if y < TerrainMath.WATER_LEVEL + 0.9:
				col = c_sand
			elif y < 16.0:
				var patch := (sin(x * 0.08) * cos(z * 0.08) + 1.0) * 0.5
				col = c_grass_a.lerp(c_grass_b, patch)
				if slope > 0.10:
					col = col.lerp(c_grass_d, clampf((slope - 0.10) / 0.18, 0.0, 1.0) * 0.55)
			elif y < 30.0:
				col = c_grass_a.lerp(c_rock, clampf((y - 16.0) / 14.0, 0.0, 1.0))
			else:
				col = c_rock.lerp(c_snow, clampf((y - 30.0) / 12.0, 0.0, 1.0))

			if slope > 0.24 and y > TerrainMath.WATER_LEVEL + 1.0:
				col = col.lerp(c_rock, clampf((slope - 0.24) / 0.28, 0.0, 1.0) * 0.85)
			if rd < 5.6 and y > TerrainMath.WATER_LEVEL + 0.6:
				col = col.lerp(c_dirt, clampf(1.0 - (rd - 3.6) / 2.0, 0.0, 1.0) * 0.92)

			grid_pts.append(Vector3(x, y, z))
			grid_cols.append(col)
			grid_uvs.append(Vector2(gx * 0.45, gz * 0.45))
			grid_norms.append(n)

	var stride := segs + 1
	for gz in range(segs):
		for gx in range(segs):
			var i0 := gz * stride + gx
			var i1 := i0 + 1
			var i2 := i0 + stride
			var i3 := i2 + 1
			for idx in [i0, i1, i3, i0, i3, i2]:
				st.set_color(grid_cols[idx])
				st.set_uv(grid_uvs[idx])
				st.set_normal(grid_norms[idx])
				st.add_vertex(grid_pts[idx])

	var mesh := st.commit()
	var mat := StandardMaterial3D.new()
	mat.vertex_color_use_as_albedo = true
	var g_alb: Texture2D = load("res://textures/ground_albedo.png")
	if g_alb:
		mat.albedo_texture = g_alb
	mat.roughness = 0.94
	mat.metallic = 0.0
	mesh.surface_set_material(0, mat)

	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	add_child(mi)

	var body := StaticBody3D.new()
	var col := CollisionShape3D.new()
	col.shape = mesh.create_trimesh_shape()
	body.add_child(col)
	add_child(body)

func _build_water() -> void:
	var w := MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = 43.0
	cyl.bottom_radius = 43.0
	cyl.height = 0.2
	cyl.radial_segments = 24
	w.mesh = cyl
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.14, 0.50, 0.64, 0.86)
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.roughness = 0.16
	mat.metallic = 0.22
	w.material_override = mat
	w.position = Vector3(-68, TerrainMath.WATER_LEVEL, 56)
	add_child(w)

func _build_puddles() -> void:
	var p_mat := StandardMaterial3D.new()
	p_mat.albedo_color = Color(0.42, 0.60, 0.78, 0.68)
	p_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	p_mat.roughness = 0.05
	p_mat.metallic = 0.72
	p_mat.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED

	var spots := [
		Vector2(-2.0, -22.0),
		Vector2(0.5, -46.0),
		Vector2(28.0, 26.0),
		Vector2(-24.0, 12.0),
		Vector2(18.0, -18.0),
		Vector2(-42.0, -24.0),
	]
	for s in spots:
		var sp2: Vector2 = s
		var mi := MeshInstance3D.new()
		var dm := CylinderMesh.new()
		dm.top_radius = 2.6
		dm.bottom_radius = 2.6
		dm.height = 0.04
		dm.radial_segments = 12
		mi.mesh = dm
		mi.scale = Vector3(1.3, 1.0, 0.85)
		mi.position = Vector3(sp2.x, TerrainMath.get_height(sp2.x, sp2.y) + 0.04, sp2.y)
		mi.material_override = p_mat
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(mi)

func _build_sun_shafts() -> void:
	sun_shafts_root = Node3D.new()
	var smat := StandardMaterial3D.new()
	smat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	smat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	smat.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	smat.albedo_color = Color(1.0, 0.94, 0.76, 0.035)
	smat.cull_mode = BaseMaterial3D.CULL_DISABLED
	smat.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED

	for pos in [Vector3(-12, 22, -26), Vector3(8, 24, -18), Vector3(26, 26, -34)]:
		var beam := MeshInstance3D.new()
		var q := QuadMesh.new()
		q.size = Vector2(9.0, 48.0)
		beam.mesh = q
		beam.position = pos
		beam.rotation_degrees = Vector3(-12, -32, -28)
		beam.material_override = smat
		beam.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		sun_shafts_root.add_child(beam)
	add_child(sun_shafts_root)

func _place_static_prop(path: String, pos: Vector3, yaw: float, box_size: Vector3, box_offset: Vector3) -> void:
	var scn: PackedScene = load(path)
	if not scn:
		return
	var sb := StaticBody3D.new()
	sb.position = pos
	sb.rotation.y = yaw
	sb.add_child(scn.instantiate())
	if box_size.length_squared() > 0.01:
		var cs := CollisionShape3D.new()
		var bs := BoxShape3D.new()
		bs.size = box_size
		cs.shape = bs
		cs.position = box_offset
		sb.add_child(cs)
	add_child(sb)

func _place_landmarks_and_colliders() -> void:
	# Ranger cabin with interactive hinged Cabin_Door
	var cabin_scn: PackedScene = load("res://models/wooden_cabin.glb")
	if cabin_scn:
		cabin_root = Node3D.new()
		cabin_root.position = Vector3(-2.0, 0.0, -13.0)
		cabin_root.rotation.y = 0.22
		cabin_root.add_child(cabin_scn.instantiate())
		cabin_door = cabin_root.find_child("Cabin_Door", true, false) as Node3D
		add_child(cabin_root)
		for spec in [
			[Vector3(0, 1.5, -1.85), Vector3(4.5, 3.0, 0.35)],
			[Vector3(-2.0, 1.5, 0), Vector3(0.35, 3.0, 4.0)],
			[Vector3(2.0, 1.5, 0), Vector3(0.35, 3.0, 4.0)],
		]:
			var sb := StaticBody3D.new()
			var cs := CollisionShape3D.new()
			var bs := BoxShape3D.new()
			bs.size = spec[1]
			cs.shape = bs
			cs.position = spec[0]
			sb.add_child(cs)
			cabin_root.add_child(sb)

	# Watchtower on north-east plateau
	var tw_pos := Vector3(WATCHTOWER_POS.x, TerrainMath.get_height(WATCHTOWER_POS.x, WATCHTOWER_POS.z), WATCHTOWER_POS.z)
	_place_static_prop("res://models/watchtower.glb", tw_pos, -0.75, Vector3(3.6, 8.2, 3.6), Vector3(0, 4.1, 0))

	# Strictly dead-level Helipad H at (14.5, 0.0, -1.5)
	var pad_scn: PackedScene = load("res://models/helipad.glb")
	if pad_scn:
		var sb := StaticBody3D.new()
		sb.position = Vector3(TerrainMath.HELIPAD_POS.x, 0.0, TerrainMath.HELIPAD_POS.y)
		var pad_inst: Node3D = pad_scn.instantiate()
		if pad_inst.get_child_count() > 0:
			var first_child := pad_inst.get_child(0) as Node3D
			if first_child:
				first_child.position = Vector3(0.0, first_child.position.y, 0.0)
		sb.add_child(pad_inst)
		var cs := CollisionShape3D.new()
		var bs := BoxShape3D.new()
		bs.size = Vector3(10.6, 0.45, 10.6)
		cs.shape = bs
		cs.position = Vector3(0, 0.225, 0)
		sb.add_child(cs)
		add_child(sb)

	# Campfire with ZERO dynamic OmniLight3D — warm unshaded additive halo glow!
	var fire_scn: PackedScene = load("res://models/campfire.glb")
	if fire_scn:
		var fsb := StaticBody3D.new()
		fsb.position = Vector3(4.2, 0.0, -7.8)
		fsb.add_child(fire_scn.instantiate())
		var fcs := CollisionShape3D.new()
		var fcyl := CylinderShape3D.new()
		fcyl.radius = 0.85
		fcyl.height = 0.55
		fcs.shape = fcyl
		fcs.position = Vector3(0, 0.275, 0)
		fsb.add_child(fcs)
		campfire_halo = MeshInstance3D.new()
		var hm := SphereMesh.new()
		hm.radius = 2.6
		hm.height = 1.6
		hm.radial_segments = 8
		hm.rings = 4
		campfire_halo.mesh = hm
		campfire_halo.position = Vector3(0, 0.45, 0)
		campfire_mat = StandardMaterial3D.new()
		campfire_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		campfire_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		campfire_mat.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
		campfire_mat.albedo_color = Color(1.0, 0.52, 0.16, 0.18)
		campfire_mat.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
		campfire_halo.material_override = campfire_mat
		campfire_halo.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		fsb.add_child(campfire_halo)
		add_child(fsb)

	# Supply crates beside helipad H
	_place_static_prop(
		"res://models/supply_crates.glb",
		Vector3(TerrainMath.HELIPAD_POS.x - 6.8, 0.0, TerrainMath.HELIPAD_POS.y - 4.8),
		0.35,
		Vector3(2.4, 1.35, 1.8),
		Vector3(0, 0.675, 0)
	)

func _build_village() -> void:
	# Pinewood Village nestled along the north road spur — grounded with exact TerrainMath.get_height
	var v_items := [
		["res://models/village_hq.glb", Vector2(-10.0, -37.0), 0.18, Vector3(7.4, 4.8, 5.4), Vector3(0, 2.4, 0)],
		["res://models/village_house.glb", Vector2(11.5, -34.0), -0.35, Vector3(5.6, 4.2, 4.6), Vector3(0, 2.1, 0)],
		["res://models/village_house.glb", Vector2(15.5, -45.5), -0.95, Vector3(5.6, 4.2, 4.6), Vector3(0, 2.1, 0)],
		["res://models/village_shed.glb", Vector2(-14.5, -26.5), 1.25, Vector3(4.6, 2.8, 3.2), Vector3(0, 1.4, 0)],
		["res://models/village_well.glb", Vector2(2.0, -33.5), 0.0, Vector3(2.1, 2.8, 2.1), Vector3(0, 1.4, 0)],
		["res://models/village_lantern.glb", Vector2(-4.2, -30.5), 0.0, Vector3(0.4, 3.2, 0.4), Vector3(0, 1.6, 0)],
		["res://models/village_lantern.glb", Vector2(7.5, -31.0), 3.1, Vector3(0.4, 3.2, 0.4), Vector3(0, 1.6, 0)],
		["res://models/village_lantern.glb", Vector2(1.5, -41.0), 1.5, Vector3(0.4, 3.2, 0.4), Vector3(0, 1.6, 0)],
		["res://models/village_fence.glb", Vector2(-6.5, -23.5), 0.0, Vector3(3.3, 1.2, 0.3), Vector3(0, 0.6, 0)],
		["res://models/village_fence.glb", Vector2(7.0, -23.5), 0.0, Vector3(3.3, 1.2, 0.3), Vector3(0, 0.6, 0)],
		["res://models/village_fence.glb", Vector2(-19.5, -34.0), 1.57, Vector3(3.3, 1.2, 0.3), Vector3(0, 0.6, 0)],
		["res://models/village_fence.glb", Vector2(20.5, -39.0), 1.57, Vector3(3.3, 1.2, 0.3), Vector3(0, 0.6, 0)],
	]
	for it in v_items:
		var p2: Vector2 = it[1]
		var y := TerrainMath.get_height(p2.x, p2.y)
		_place_static_prop(it[0], Vector3(p2.x, y - 0.12, p2.y), float(it[2]), it[3], it[4])

func _spawn_npcs() -> void:
	var defs := [
		["commander", "Командир", "res://models/npc_commander.glb", [Vector3(-9.2, 0, -32.2)]],
		["trader", "Торговец", "res://models/npc_trader.glb", [Vector3(1.2, 0, -30.5)]],
		["hunter", "Охотник", "res://models/npc_hunter.glb", [Vector3(5.6, 0, -8.8)]],
		["patrol", "Патрульный", "res://models/npc_commander.glb", [
			Vector3(-4.0, 0, -28.0),
			Vector3(6.5, 0, -28.5),
			Vector3(6.5, 0, -39.5),
			Vector3(-4.5, 0, -39.5),
		]],
	]
	for d in defs:
		var pts: Array[Vector3] = []
		for p in d[3]:
			var v := p as Vector3
			pts.append(Vector3(v.x, TerrainMath.get_height(v.x, v.z), v.z))
		var npc := VillageNPC.new()
		npc.setup(str(d[0]), str(d[1]), str(d[2]), pts)
		add_child(npc)
		npcs.append(npc)

func _build_multimesh_batch(scene_path: String, xforms: Array[Transform3D]) -> void:
	if xforms.is_empty():
		return
	var scn: PackedScene = load(scene_path)
	if not scn:
		return
	var temp: Node3D = scn.instantiate()
	var sub_meshes: Array[MeshInstance3D] = []
	for child in temp.find_children("*", "MeshInstance3D", true, false):
		sub_meshes.append(child as MeshInstance3D)

	for src in sub_meshes:
		if not src.mesh:
			continue
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = src.mesh
		mm.instance_count = xforms.size()
		var local_tf := src.transform
		for i in range(xforms.size()):
			mm.set_instance_transform(i, xforms[i] * local_tf)
		var mmi := MultiMeshInstance3D.new()
		mmi.multimesh = mm
		mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(mmi)
		foliage_mms.append(mmi)
	temp.queue_free()

func _scatter_forest_multimesh() -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 421337
	var pine_xforms: Array[Transform3D] = []
	var oak_xforms: Array[Transform3D] = []
	var rock_xforms: Array[Transform3D] = []

	for i in range(110):
		var ang := rng.randf() * TAU
		var r := 31.0 + sqrt(rng.randf()) * 145.0
		var x := cos(ang) * r
		var z := sin(ang) * r
		if TerrainMath.is_on_lake(x, z): continue
		if Vector2(x - WATCHTOWER_POS.x, z - WATCHTOWER_POS.z).length() < 12.0: continue
		if Vector2(x - TerrainMath.HELIPAD_POS.x, z - TerrainMath.HELIPAD_POS.y).length() < 17.0: continue
		if Vector2(x - VILLAGE_POS.x, z - VILLAGE_POS.z).length() < 24.0: continue
		if TerrainMath.get_road_distance(x, z) < 7.8: continue
		var y := TerrainMath.get_height(x, z)
		var n := TerrainMath.get_normal(x, z)
		# Skip steep mountain cliffs so trees NEVER float in the distance!
		if y < TerrainMath.WATER_LEVEL + 0.8 or y > 26.0 or n.y < 0.88: continue

		var sc := rng.randf_range(0.95, 1.50)
		var b := Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3.ONE * sc)
		var tf := Transform3D(b, Vector3(x, y - 0.45, z))
		if i % 3 != 0:
			pine_xforms.append(tf)
		else:
			oak_xforms.append(tf)

		var sb := StaticBody3D.new()
		sb.position = Vector3(x, y + 2.0, z)
		var cs := CollisionShape3D.new()
		var cyl := CylinderShape3D.new()
		cyl.radius = 0.40 * sc
		cyl.height = 4.2
		cs.shape = cyl
		sb.add_child(cs)
		add_child(sb)

	for i in range(42):
		var ang := rng.randf() * TAU
		var r := 28.0 + sqrt(rng.randf()) * 140.0
		var x := cos(ang) * r
		var z := sin(ang) * r
		if TerrainMath.is_on_lake(x, z) or TerrainMath.get_road_distance(x, z) < 7.8: continue
		if Vector2(x - VILLAGE_POS.x, z - VILLAGE_POS.z).length() < 22.0: continue
		var y := TerrainMath.get_height(x, z)
		var n := TerrainMath.get_normal(x, z)
		if y < TerrainMath.WATER_LEVEL + 0.8 or y > 26.0 or n.y < 0.82: continue
		var sc := rng.randf_range(0.8, 1.6)
		var b := Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3.ONE * sc)
		rock_xforms.append(Transform3D(b, Vector3(x, y - 0.25, z)))

		var sb := StaticBody3D.new()
		sb.position = Vector3(x, y + 0.5, z)
		var cs := CollisionShape3D.new()
		var sp := SphereShape3D.new()
		sp.radius = 0.95 * sc
		cs.shape = sp
		sb.add_child(cs)
		add_child(sb)

	_build_multimesh_batch("res://models/pine_tree.glb", pine_xforms)
	_build_multimesh_batch("res://models/broadleaf_tree.glb", oak_xforms)
	_build_multimesh_batch("res://models/rock_boulder.glb", rock_xforms)

func _random_animal_pos() -> Vector3:
	for _i in range(40):
		var ang := randf() * TAU
		var r := 32.0 + randf() * 94.0
		var x := cos(ang) * r
		var z := sin(ang) * r
		if TerrainMath.is_on_lake(x, z): continue
		if Vector2(x - VILLAGE_POS.x, z - VILLAGE_POS.z).length() < 22.0: continue
		var y := TerrainMath.get_height(x, z)
		if y > TerrainMath.WATER_LEVEL + 0.8 and y < 22.0:
			return Vector3(x, y + 0.2, z)
	return Vector3(28, TerrainMath.get_height(28, 28) + 0.2, 28)

func _spawn_animal(kind: String) -> void:
	var a := WildAnimal.new()
	a.setup(kind, player)
	a.attacked_player.connect(func(dmg):
		player.take_damage(dmg)
		hud.show_toast("Кабан атакует! -%d HP" % int(dmg))
	)
	a.position = _random_animal_pos()
	add_child(a)
	animals.append(a)

func _on_shot_fired(hit_animal: Node3D, _hit_pos: Vector3, is_kill: bool, _w_idx: int) -> void:
	audio.play_gunshot()
	if not player.stealth_upgrade:
		for a in animals:
			a.scare_from(player.global_position)
	if hit_animal:
		audio.play_hit_confirm()
		hud.flash_hit()
		if is_kill:
			if contract_active and hit_animal is WildAnimal and (hit_animal as WildAnimal).species == contract_target_kind:
				contract_progress += 1
				if contract_progress >= contract_needed:
					contract_active = false
					cash += contract_reward
					hud.show_toast("Контракт выполнен! +$%d!" % contract_reward)
				else:
					hud.show_toast("Контракт: %d/%d (%s)" % [contract_progress, contract_needed, contract_target_kind])
			else:
				hud.show_toast("Добыча повержена! Подойди [E] подобрать")
	_update_weapon_hud()

func _do_shoot() -> void:
	if mode == "foot":
		player.fire_weapon(camera, self)
		_update_weapon_hud()

func _toggle_ads() -> void:
	if mode != "foot" or player.current_weapon != 0:
		player.ads_active = false
		hud.set_scope_ui(false)
		player.set_first_person_view(first_person)
		return
	player.ads_active = not player.ads_active
	hud.set_scope_ui(player.ads_active)
	player.set_first_person_view(first_person or player.ads_active)

func _toggle_camera_mode() -> void:
	first_person = not first_person
	hud.btn_cam_mode.text = "1P" if first_person else "3P"
	player.set_first_person_view(first_person or player.ads_active)
	hud.show_toast("Вид от 1-го лица" if first_person else "Вид от 3-го лица")

func _do_interact() -> void:
	if mode == "foot":
		match near_action:
			"npc":
				if near_npc:
					_interact_npc(near_npc)
			"trophy":
				if near_animal and near_animal.is_dead:
					player.carrying_trophy = near_animal.species
					near_animal.respawn_at(_random_animal_pos())
					hud.show_toast("Трофей на плече! Отнеси в багажник/хижину")
			"trunk":
				var open := suv.toggle_trunk()
				audio.play_latch()
				if open and player.carrying_trophy != "":
					suv.stored_trophies.append(player.carrying_trophy)
					player.carrying_trophy = ""
					hud.show_toast("Трофей в багажнике (%d)!" % suv.stored_trophies.size())
				elif open:
					player.refill_ammo_and_heal()
					hud.show_toast("Багажник открыт · Оружейная стойка")
				else:
					hud.show_toast("Багажник закрыт")
			"car":
				mode = "car"
				player.set_active(false)
				hud.set_scope_ui(false)
				suv.is_driven = true
				suv.flash_door_anim()
				cam_yaw = suv.rotation.y + PI
				cam_pitch = 0.28
				audio.play_latch()
			"heli":
				mode = "heli"
				player.set_active(false)
				hud.set_scope_ui(false)
				heli.is_piloted = true
				cam_yaw = heli.rotation.y + PI
				cam_pitch = 0.34
				audio.play_latch()
			"cabin_door":
				cabin_door_open = not cabin_door_open
				audio.play_latch()
				var earned := _sell_all_trophies()
				player.refill_ammo_and_heal()
				if earned > 0:
					hud.show_toast("Трофеи сданы: +$%d!" % earned)
				else:
					hud.show_toast("Хижина открыта · Патроны пополнены")
	elif mode == "car":
		mode = "foot"
		suv.is_driven = false
		suv.flash_door_anim()
		var side := suv.global_transform.basis.x
		player.global_position = suv.global_position + side * -2.6 + Vector3(0, 0.5, 0)
		player.set_active(true)
		player.set_first_person_view(first_person)
		audio.play_latch()
	elif mode == "heli":
		var gy := TerrainMath.get_height(heli.global_position.x, heli.global_position.z)
		if heli.global_position.y - gy < 4.5:
			mode = "foot"
			heli.is_piloted = false
			var side := heli.global_transform.basis.x
			player.global_position = heli.global_position + side * -3.4 + Vector3(0, 0.5, 0)
			player.set_active(true)
			player.set_first_person_view(first_person)
			audio.play_latch()

func _sell_all_trophies() -> int:
	var earned := 0
	var night_bonus := 50 if is_night else 0
	if player.carrying_trophy != "":
		earned += (150 if player.carrying_trophy == "deer" else 200) + night_bonus
		trophies += 1
		player.carrying_trophy = ""
	for t in suv.stored_trophies:
		earned += (150 if t == "deer" else 200) + night_bonus
		trophies += 1
	suv.stored_trophies.clear()
	cash += earned
	return earned

func _interact_npc(npc: VillageNPC) -> void:
	audio.play_latch()
	match npc.role:
		"commander":
			if contract_active:
				hud.show_toast("Контракт: %d/%d (%s) · Награда $%d" % [contract_progress, contract_needed, contract_target_kind, contract_reward])
			else:
				contract_active = true
				contract_progress = 0
				contract_target_kind = "boar" if randf() > 0.45 else "deer"
				contract_needed = 2
				contract_reward = 250 if contract_target_kind == "deer" else 320
				var label := "оленей" if contract_target_kind == "deer" else "кабанов"
				hud.show_toast("Командир: добудь 2 %s за $%d!" % [label, contract_reward])
		"trader":
			var sold := _sell_all_trophies()
			if sold > 0:
				hud.show_toast("Торговец купил трофеи за +$%d!" % sold)
			elif cash >= 200 and trader_upgrade_step == 0:
				cash -= 200
				player.ammo_reserve_mult = 1.5
				player.refill_ammo_and_heal()
				trader_upgrade_step = 1
				hud.show_toast("Куплен Патронташ ×1.5!")
			elif cash >= 250 and trader_upgrade_step == 1:
				cash -= 250
				suv.engine_boost_mult = 1.35
				trader_upgrade_step = 2
				hud.show_toast("Куплен Турбо-двигатель для джипа!")
			elif cash >= 200 and trader_upgrade_step == 2:
				cash -= 200
				player.stealth_upgrade = true
				trader_upgrade_step = 3
				hud.show_toast("Куплен Глушитель (животные не пугаются)!")
			else:
				player.refill_ammo_and_heal()
				hud.show_toast("Торговец: пополнил патроны! Принеси трофеи ($200+ апгрейд)")
		"hunter":
			var best_d := 9999.0
			var best_a: WildAnimal = null
			for a in animals:
				if not a.is_dead:
					var d := player.global_position.distance_to(a.global_position)
					if d < best_d:
						best_d = d
						best_a = a
			if best_a:
				var kind_ru := "Олень" if best_a.species == "deer" else "Кабан"
				hud.show_toast("Охотник: ближайший %s в %d м (%s)!" % [kind_ru, int(best_d), _dir_label(best_a.global_position - player.global_position)])
		_:
			hud.show_toast("Патрульный: в деревне спокойно. Ночью кабаны злее!")

func _dir_label(v: Vector3) -> String:
	var a := atan2(v.x, -v.z)
	var deg := fposmod(rad_to_deg(a), 360.0)
	if deg < 45.0 or deg >= 315.0: return "С"
	if deg < 135.0: return "В"
	if deg < 225.0: return "Ю"
	return "З"

func _toggle_daynight() -> void:
	is_night = not is_night
	hud.set_daynight_ui(is_night)
	hud.show_toast("Ночь — +$50 бонус за трофей!" if is_night else "День — светлая долина")

func _cycle_quality() -> void:
	quality_level = (quality_level + 1) % 3
	_apply_quality(quality_level)

func _apply_quality(level: int) -> void:
	quality_level = level
	var mmi_shadow := GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	if level == 0:
		sun.shadow_enabled = false
		get_viewport().scaling_3d_scale = 0.60
		world_env.environment.fog_density = 0.0062
		hud.btn_quality.text = "НИЗ"
	elif level == 1:
		sun.shadow_enabled = true
		sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
		sun.directional_shadow_max_distance = 32.0
		get_viewport().scaling_3d_scale = 0.72
		world_env.environment.fog_density = 0.0044
		hud.btn_quality.text = "СРЕД"
	else:
		sun.shadow_enabled = true
		sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
		sun.directional_shadow_max_distance = 52.0
		get_viewport().scaling_3d_scale = 0.90
		world_env.environment.fog_density = 0.0032
		mmi_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		hud.btn_quality.text = "ВЫС"
	for mmi in foliage_mms:
		mmi.cast_shadow = mmi_shadow

func _apply_daynight_colors(t: float) -> void:
	sky_mat.sky_top_color = DAY_TOP.lerp(NIGHT_TOP, t)
	sky_mat.sky_horizon_color = DAY_HOR.lerp(NIGHT_HOR, t)
	sky_mat.ground_horizon_color = DAY_HOR.lerp(NIGHT_HOR, t)
	world_env.environment.fog_light_color = DAY_FOG.lerp(NIGHT_FOG, t)
	world_env.environment.ambient_light_color = DAY_AMB.lerp(NIGHT_AMB, t)
	world_env.environment.ambient_light_energy = lerpf(0.28, 0.28, t)
	sun.light_color = DAY_SUN.lerp(NIGHT_SUN, t)
	sun.light_energy = lerpf(0.88, 0.42, t)
	if cloud_mat:
		cloud_mat.albedo_color = Color(0.96, 0.97, 0.99, 0.88).lerp(Color(0.14, 0.20, 0.34, 0.48), t)
	if stars_mm:
		stars_mm.visible = (t > 0.35)
	if campfire_halo:
		campfire_halo.visible = (t > 0.28)
	if sun_shafts_root:
		sun_shafts_root.visible = (t < 0.35)
	suv.set_headlights(maxf(0.0, (t - 0.25) * 14.0))
	last_applied_blend = t

func _update_weapon_hud() -> void:
	var w := player.weapons[player.current_weapon]
	hud.weapon_lbl.text = w["name"]
	hud.ammo_lbl.text = "%d / %d" % [w["mag"], w["reserve"]]
	hud.set_scope_ui(mode == "foot" and player.ads_active)

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo:
		match event.keycode:
			KEY_E: _do_interact()
			KEY_F: _do_shoot()
			KEY_R: player.start_reload()
			KEY_Q: _toggle_ads()
			KEY_V: _toggle_camera_mode()
			KEY_1:
				player.select_weapon(0)
				_update_weapon_hud()
			KEY_2:
				player.select_weapon(1)
				_update_weapon_hud()
			KEY_3:
				player.select_weapon(2)
				_update_weapon_hud()
			KEY_N: _toggle_daynight()
			KEY_M:
				var m := audio.toggle_mute()
				hud.set_mute_ui(m)
	elif event is InputEventMouseMotion and Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT):
		cam_yaw -= event.relative.x * 0.005
		cam_pitch = clampf(cam_pitch + event.relative.y * 0.004, -0.35 if first_person else 0.06, 1.15)

func _get_move_input() -> Vector2:
	var v := hud.joy_vec
	if Input.is_key_pressed(KEY_A) or Input.is_key_pressed(KEY_LEFT): v.x -= 1.0
	if Input.is_key_pressed(KEY_D) or Input.is_key_pressed(KEY_RIGHT): v.x += 1.0
	if Input.is_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP): v.y += 1.0
	if Input.is_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN): v.y -= 1.0
	if v.length() > 1.0:
		v = v.normalized()
	return v

func _physics_process(delta: float) -> void:
	var look := hud.consume_look()
	cam_yaw -= look.x * 0.0055
	cam_pitch = clampf(cam_pitch + look.y * 0.0045, -0.35 if first_person else 0.06, 1.15)

	var mv := _get_move_input()
	var sprint := hud.holding_sprint or Input.is_key_pressed(KEY_SHIFT)
	var jump := hud.consume_jump() or Input.is_key_pressed(KEY_SPACE)
	var climb := 0.0
	if hud.holding_up or Input.is_key_pressed(KEY_SPACE): climb += 1.0
	if hud.holding_down or Input.is_key_pressed(KEY_CTRL) or Input.is_key_pressed(KEY_C): climb -= 1.0

	if mode == "foot":
		player.step_move(delta, mv, cam_yaw, sprint, jump)
	suv.drive_step(delta, mv, sprint, Input.is_key_pressed(KEY_SPACE) and mode == "car")
	heli.flight_step(delta, mv, climb, sprint)

	var target_cd := deg_to_rad(-88.0) if cabin_door_open else 0.0
	cabin_door_angle = lerpf(cabin_door_angle, target_cd, minf(1.0, 6.0 * delta))
	if cabin_door:
		cabin_door.rotation.y = cabin_door_angle

	var target_nb := 1.0 if is_night else 0.0
	night_blend = lerpf(night_blend, target_nb, minf(1.0, 2.2 * delta))
	if absf(night_blend - last_applied_blend) > 0.002:
		_apply_daynight_colors(night_blend)

	if clouds_mm:
		clouds_mm.position.x = fmod(clouds_mm.position.x + delta * 1.4, 240.0)
	if campfire_mat:
		var pulse := 0.16 + sin(Time.get_ticks_msec() * 0.008) * 0.04
		campfire_mat.albedo_color.a = pulse + night_blend * 0.12

	hud_timer += delta
	if hud_timer >= 0.1:
		hud_timer = 0.0
		_update_proximity_and_hud()
	_update_camera(delta)

	var spd: float = suv.get_speed_kmh() if mode == "car" else (heli.get_speed_kmh() if mode == "heli" else player.velocity.length() * 3.6)
	audio.update_motor(mode, spd, heli.rotor_rpm)

func _update_proximity_and_hud() -> void:
	near_animal = null
	near_npc = null
	if mode == "foot":
		var best_d := 999.0
		for a in animals:
			if a.is_dead:
				var da := player.global_position.distance_to(a.global_position)
				if da < 3.6 and da < best_d:
					best_d = da
					near_animal = a

		var best_nd := 999.0
		for n in npcs:
			var dn := player.global_position.distance_to(n.global_position)
			if dn < 3.6 and dn < best_nd:
				best_nd = dn
				near_npc = n

		var d_trunk := player.global_position.distance_to(suv.get_trunk_world_pos())
		var d_car := player.global_position.distance_to(suv.global_position)
		var d_heli := player.global_position.distance_to(heli.global_position)
		var d_cabin := player.global_position.distance_to(Vector3(-2.0, 0.0, -10.0))

		if near_animal:
			near_action = "trophy"
			hud.prompt_lbl.text = "[E] Забрать трофей"
		elif near_npc:
			near_action = "npc"
			hud.prompt_lbl.text = "[E] %s" % near_npc.display_name
		elif d_trunk < 2.8:
			near_action = "trunk"
			hud.prompt_lbl.text = "[E] Багажник (%d)" % suv.stored_trophies.size()
		elif d_car < 5.0 and d_car <= d_heli:
			near_action = "car"
			hud.prompt_lbl.text = "[E] Джип 4×4"
		elif d_heli < 7.6:
			near_action = "heli"
			hud.prompt_lbl.text = "[E] Вертолёт UH-60"
		elif d_cabin < 3.6:
			near_action = "cabin_door"
			hud.prompt_lbl.text = "[E] Хижина / Сдать"
		else:
			near_action = ""

		hud.prompt_panel.visible = (near_action != "")
		hud.btn_vehicle.visible = (near_action != "")
		hud.btn_down.visible = false
		hud.btn_shoot.visible = true
		hud.btn_reload.visible = true
		hud.btn_scope.visible = (player.current_weapon == 0)
		hud.btn_weapon.visible = true
		hud.btn_cam_mode.visible = true
		hud.mode_lbl.text = "ПЕШКОМ"
	elif mode == "car":
		near_action = ""
		hud.prompt_lbl.text = "[E] Выйти"
		hud.prompt_panel.visible = true
		hud.btn_vehicle.visible = true
		hud.btn_down.visible = false
		hud.btn_shoot.visible = false
		hud.btn_reload.visible = false
		hud.btn_scope.visible = false
		hud.btn_weapon.visible = false
		hud.btn_cam_mode.visible = false
		hud.mode_lbl.text = "ДЖИП 4×4"
	else:
		var gy := TerrainMath.get_height(heli.global_position.x, heli.global_position.z)
		var can_exit := (heli.global_position.y - gy) < 4.5
		hud.prompt_lbl.text = "[E] Выйти" if can_exit else "Снизьтесь"
		hud.prompt_panel.visible = true
		hud.btn_vehicle.visible = can_exit
		hud.btn_down.visible = true
		hud.btn_shoot.visible = false
		hud.btn_reload.visible = false
		hud.btn_scope.visible = false
		hud.btn_weapon.visible = false
		hud.btn_cam_mode.visible = false
		hud.mode_lbl.text = "UH-60"

	hud.fps_lbl.text = "%d FPS" % Engine.get_frames_per_second()
	hud.score_lbl.text = "$%d · %d" % [cash, trophies]
	hud.hp_bar.value = player.hp
	hud.stam_bar.value = player.stamina
	_update_weapon_hud()

	var active_node: Node3D = suv if mode == "car" else (heli if mode == "heli" else player)
	var p := active_node.global_position
	var spd := suv.get_speed_kmh() if mode == "car" else (heli.get_speed_kmh() if mode == "heli" else player.velocity.length() * 3.6)
	var agl := maxf(0.0, p.y - TerrainMath.get_height(p.x, p.z))
	hud.speed_lbl.text = "%d км/ч" % int(round(spd))
	hud.alt_lbl.text = "ALT %d м" % int(round(agl))

	# Compact top compass bar (cardinal + landmarks)
	var heading := _dir_label(Vector3(-sin(cam_yaw), 0, -cos(cam_yaw)))
	var d_vil := int(Vector2(p.x - VILLAGE_POS.x, p.z - VILLAGE_POS.z).length())
	var d_h := int(Vector2(p.x - TerrainMath.HELIPAD_POS.x, p.z - TerrainMath.HELIPAD_POS.y).length())
	var d_tw := int(Vector2(p.x - WATCHTOWER_POS.x, p.z - WATCHTOWER_POS.z).length())
	hud.compass_lbl.text = "%s · Деревня %dм · H %dм · Вышка %dм" % [heading, d_vil, d_h, d_tw]

func _update_camera(delta: float) -> void:
	var veh_spd := suv.get_speed_kmh() if mode == "car" else (heli.get_speed_kmh() if mode == "heli" else 0.0)
	var speed_fov := clampf(veh_spd / 85.0, 0.0, 1.0) * 12.0
	var target_fov := 26.0 if (mode == "foot" and player.ads_active) else (70.0 if (mode == "foot" and first_person) else 62.0 + speed_fov)
	camera.fov = lerpf(camera.fov, target_fov, minf(1.0, 12.0 * delta))

	# TRUE 1st-Person / ADS Scope (at eye height looking forward — NEVER behind the head!)
	if mode == "foot" and (first_person or player.ads_active):
		var eye := player.global_position + Vector3(0, 1.56, 0)
		var fwd := Vector3(-sin(cam_yaw) * cos(cam_pitch), -sin(cam_pitch), -cos(cam_yaw) * cos(cam_pitch)).normalized()
		camera.global_position = eye
		camera.look_at(eye + fwd * 25.0, Vector3.UP)
		return

	var target: Node3D = suv if mode == "car" else (heli if mode == "heli" else player)
	var dist := 10.5 if mode == "car" else (14.5 if mode == "heli" else 4.6)
	var h_off := 2.1 if mode == "car" else (3.1 if mode == "heli" else 1.68)
	var shoulder_right := Vector3(cos(cam_yaw), 0.0, -sin(cam_yaw)) * (0.58 if mode == "foot" else 0.0)

	var look_at_pt := target.global_position + Vector3(0, h_off, 0) + shoulder_right
	var desired := look_at_pt + Vector3(
		sin(cam_yaw) * cos(cam_pitch) * dist,
		sin(cam_pitch) * dist,
		cos(cam_yaw) * cos(cam_pitch) * dist
	)

	# Spring-arm collision check so camera NEVER clips into cabin walls, hills, or helicopter!
	var space := get_world_3d().direct_space_state
	var q := PhysicsRayQueryParameters3D.create(look_at_pt, desired)
	q.exclude = [player, suv, heli]
	var hit := space.intersect_ray(q)
	if not hit.is_empty():
		var hit_p: Vector3 = hit.position
		var back_dir := (look_at_pt - desired).normalized()
		desired = hit_p + back_dir * 0.45

	var min_y := TerrainMath.get_height(desired.x, desired.z) + 1.25
	if desired.y < min_y:
		desired.y = min_y

	camera.global_position = camera.global_position.lerp(desired, minf(1.0, 10.0 * delta))
	camera.look_at(look_at_pt, Vector3.UP)
