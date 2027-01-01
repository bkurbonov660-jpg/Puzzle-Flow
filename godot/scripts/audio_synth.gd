class_name ProceduralAudio
extends Node

var sample_rate: float = 22050.0
var muted: bool = false

var sfx_player: AudioStreamPlayer
var motor_player: AudioStreamPlayer
var motor_playback: AudioStreamGeneratorPlayback
var motor_phase: float = 0.0
var rotor_phase: float = 0.0

var wav_gunshot: AudioStreamWAV
var wav_hit: AudioStreamWAV
var wav_step: AudioStreamWAV
var wav_latch: AudioStreamWAV

func _ready() -> void:
	sfx_player = AudioStreamPlayer.new()
	add_child(sfx_player)

	motor_player = AudioStreamPlayer.new()
	var gen := AudioStreamGenerator.new()
	gen.mix_rate = sample_rate
	gen.buffer_length = 0.12
	motor_player.stream = gen
	motor_player.volume_db = -14.0
	add_child(motor_player)
	motor_player.play()
	motor_playback = motor_player.get_stream_playback() as AudioStreamGeneratorPlayback

	wav_gunshot = _bake_wav(_make_pcm(0.32, func(t: float, _d: float) -> float:
		var env := exp(-t * 14.0)
		var crack := (randf() * 2.0 - 1.0) * exp(-t * 24.0) * 0.9
		var thump := sin(t * TAU * (140.0 * exp(-t * 9.0))) * env * 0.65
		return crack + thump
	))
	wav_hit = _bake_wav(_make_pcm(0.16, func(t: float, _d: float) -> float:
		var freq := 1046.0 if t < 0.07 else 1568.0
		var env := exp(-fmod(t, 0.08) * 32.0)
		return sin(t * TAU * freq) * env * 0.5
	))
	wav_step = _bake_wav(_make_pcm(0.08, func(t: float, _d: float) -> float:
		return (randf() * 2.0 - 1.0) * exp(-t * 38.0) * 0.45
	))
	wav_latch = _bake_wav(_make_pcm(0.09, func(t: float, _d: float) -> float:
		return sin(t * TAU * 420.0) * exp(-t * 50.0) * 0.55 + (randf() * 2.0 - 1.0) * exp(-t * 80.0) * 0.3
	))

func toggle_mute() -> bool:
	muted = not muted
	AudioServer.set_bus_mute(0, muted)
	return muted

func update_motor(mode: String, speed_kmh: float, rotor_rpm: float) -> void:
	if muted or not motor_playback:
		return
	var frames := motor_playback.get_frames_available()
	if frames <= 0:
		return
	var is_car := (mode == "car")
	var is_heli := (mode == "heli" or rotor_rpm > 0.05)

	for i in range(frames):
		var s: float = 0.0
		if is_car:
			var freq: float = 48.0 + clampf(speed_kmh, 0.0, 120.0) * 1.15
			motor_phase += freq / sample_rate
			if motor_phase > 1.0: motor_phase -= 1.0
			s += (sin(motor_phase * TAU) * 0.55 + (motor_phase * 2.0 - 1.0) * 0.25) * 0.18
		elif is_heli:
			var chop_freq: float = 6.0 + rotor_rpm * 14.0
			rotor_phase += chop_freq / sample_rate
			if rotor_phase > 1.0: rotor_phase -= 1.0
			var env := pow(0.5 + 0.5 * sin(rotor_phase * TAU), 3.0)
			s += (randf() * 2.0 - 1.0) * env * 0.24 * rotor_rpm
			motor_phase += (95.0 + rotor_rpm * 65.0) / sample_rate
			if motor_phase > 1.0: motor_phase -= 1.0
			s += sin(motor_phase * TAU) * 0.06 * rotor_rpm
		motor_playback.push_frame(Vector2(s, s))

func _bake_wav(samples: PackedByteArray) -> AudioStreamWAV:
	var wav := AudioStreamWAV.new()
	wav.format = AudioStreamWAV.FORMAT_16_BITS
	wav.mix_rate = int(sample_rate)
	wav.stereo = false
	wav.data = samples
	return wav

func _play_wav(wav: AudioStreamWAV, vol_db: float = -6.0) -> void:
	if muted or not wav:
		return
	var p := AudioStreamPlayer.new()
	p.stream = wav
	p.volume_db = vol_db
	add_child(p)
	p.play()
	p.finished.connect(p.queue_free)

func _make_pcm(duration: float, fn: Callable) -> PackedByteArray:
	var n := int(sample_rate * duration)
	var data := PackedByteArray()
	data.resize(n * 2)
	for i in range(n):
		var t: float = float(i) / sample_rate
		var v: float = clampf(fn.call(t, duration), -1.0, 1.0)
		var sv: int = int(v * 32767.0)
		data.encode_s16(i * 2, sv)
	return data

func play_gunshot() -> void:
	_play_wav(wav_gunshot, -3.0)

func play_hit_confirm() -> void:
	_play_wav(wav_hit, -6.0)

func play_footstep(sprinting: bool) -> void:
	_play_wav(wav_step, -14.0 if sprinting else -19.0)

func play_latch() -> void:
	_play_wav(wav_latch, -8.0)
