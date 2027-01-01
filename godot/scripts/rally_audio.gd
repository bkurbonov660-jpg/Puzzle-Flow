extends Node
class_name RallyAudio

## Zero-dependency, low-CPU procedural rally audio synthesizer for Godot 4.3.
## Uses AudioStreamGenerator at 22050 Hz for smooth Android mobile performance.

const MIX_RATE: float = 22050.0
const INV_MIX_RATE: float = 1.0 / MIX_RATE
const BUFFER_LENGTH: float = 0.08
const TWO_PI: float = 6.283185307179586
const MASTER_GAIN: float = 0.55

# Audio nodes
var _player: AudioStreamPlayer = null
var _generator: AudioStreamGenerator = null
var _playback: AudioStreamGeneratorPlayback = null

# State & targets
var _muted: bool = false
var _target_rpm: float = 0.0
var _target_throttle: float = 0.0
var _target_speed_kmh: float = 0.0
var _target_turbo: float = 0.0
var _target_drift_slip: float = 0.0

# Smoothed continuous parameters
var _rpm: float = 0.0
var _throttle: float = 0.0
var _speed_kmh: float = 0.0
var _turbo: float = 0.0
var _drift_slip: float = 0.0

# Engine oscillator & filter state
var _eng_phase: float = 0.0
var _eng_sub_phase: float = 0.0
var _eng_harm_phase: float = 0.0
var _eng_lp: float = 0.0
var _eng_lp2: float = 0.0

# Turbo whine state
var _turbo_phase: float = 0.0
var _turbo_gain: float = 0.0

# Tire screech state
var _screech_lp: float = 0.0
var _screech_hp: float = 0.0

# Countdown beep one-shot state
var _beep_time: float = 0.0
var _beep_duration: float = 0.0
var _beep_freq: float = 440.0
var _beep_amp: float = 0.0
var _beep_phase: float = 0.0

# Turbo whoosh / flutter one-shot state
var _whoosh_time: float = 0.0
var _whoosh_duration: float = 0.0
var _whoosh_lp: float = 0.0
var _whoosh_flutter_phase: float = 0.0

# Gear shift backfire pop one-shot state
var _pop_time: float = 0.0
var _pop_duration: float = 0.0
var _pop_phase: float = 0.0
var _pop_lp: float = 0.0

# Fast 32-bit LCG noise state (avoids per-sample randf() overhead)
var _noise_state: int = 123456789


func _ready() -> void:
	_generator = AudioStreamGenerator.new()
	_generator.mix_rate = MIX_RATE
	_generator.buffer_length = BUFFER_LENGTH

	_player = AudioStreamPlayer.new()
	_player.name = "RallyAudioPlayer"
	_player.bus = "Master"
	_player.stream = _generator
	add_child(_player)

	if not _muted:
		_player.play()
		_playback = _player.get_stream_playback() as AudioStreamGeneratorPlayback


func _process(_delta: float) -> void:
	if _muted or _player == null:
		return

	if not _player.playing:
		_player.play()
		_playback = _player.get_stream_playback() as AudioStreamGeneratorPlayback
		if _playback == null:
			return
	elif _playback == null:
		_playback = _player.get_stream_playback() as AudioStreamGeneratorPlayback
		if _playback == null:
			return

	_fill_buffer()


## Updates continuous vehicle synthesis parameters.
## All normalized inputs are clamped internally for safety.
func set_engine(
	rpm_norm: float,
	throttle: float,
	speed_kmh: float,
	turbo: float,
	drift_slip: float
) -> void:
	_target_rpm = clampf(rpm_norm, 0.0, 1.0)
	_target_throttle = clampf(throttle, 0.0, 1.0)
	_target_speed_kmh = maxf(speed_kmh, 0.0)
	_target_turbo = clampf(turbo, 0.0, 1.0)
	_target_drift_slip = clampf(drift_slip, 0.0, 1.0)


## Plays a short countdown tone: 440 Hz for 3..2..1, or 880 Hz for GO!
func play_countdown_beep(is_go: bool) -> void:
	if _muted:
		return
	_beep_phase = 0.0
	_beep_time = 0.0
	if is_go:
		_beep_freq = 880.0
		_beep_duration = 0.38
		_beep_amp = 0.42
	else:
		_beep_freq = 440.0
		_beep_duration = 0.16
		_beep_amp = 0.34


## Triggers a nitro / turbo activation whoosh with subtle rally flutter.
func play_turbo_whoosh() -> void:
	if _muted:
		return
	_whoosh_time = 0.0
	_whoosh_duration = 0.45
	_whoosh_lp = 0.0
	_whoosh_flutter_phase = 0.0


## Triggers a short gear-shift exhaust backfire pop.
func play_shift_pop() -> void:
	if _muted:
		return
	_pop_time = 0.0
	_pop_duration = 0.14
	_pop_phase = 0.0
	_pop_lp = 0.0


## Enables or disables audio output completely.
func set_muted(muted: bool) -> void:
	_muted = muted
	if _player == null:
		return
	if _muted:
		_player.stop()
		_playback = null
	else:
		_player.play()
		_playback = _player.get_stream_playback() as AudioStreamGeneratorPlayback


## Returns whether the synthesizer is currently muted.
func is_muted() -> bool:
	return _muted


func _fill_buffer() -> void:
	var frames_available: int = _playback.get_frames_available()
	if frames_available <= 0:
		return

	# Block-level linear interpolation steps to avoid zipper noise with minimal CPU.
	var inv_frames: float = 1.0 / float(frames_available)
	var smooth_factor: float = 0.35
	var rpm_step: float = (_target_rpm - _rpm) * smooth_factor * inv_frames
	var thr_step: float = (_target_throttle - _throttle) * smooth_factor * inv_frames
	var spd_step: float = (_target_speed_kmh - _speed_kmh) * smooth_factor * inv_frames
	var trb_step: float = (_target_turbo - _turbo) * smooth_factor * inv_frames
	var slp_step: float = (_target_drift_slip - _drift_slip) * smooth_factor * inv_frames

	var beep_active: bool = _beep_time < _beep_duration and _beep_duration > 0.0
	var whoosh_active: bool = _whoosh_time < _whoosh_duration and _whoosh_duration > 0.0
	var pop_active: bool = _pop_time < _pop_duration and _pop_duration > 0.0

	var i: int = 0
	while i < frames_available:
		_rpm += rpm_step
		_throttle += thr_step
		_speed_kmh += spd_step
		_turbo += trb_step
		_drift_slip += slp_step

		var sample: float = 0.0

		# 1. Boxer / rally 4-cylinder engine rumble (sawtooth + triangle + sub-octave)
		var base_freq: float = 28.0 + _rpm * 138.0 + _speed_kmh * 0.04
		var eng_inc: float = base_freq * INV_MIX_RATE
		_eng_phase += eng_inc
		if _eng_phase >= 1.0:
			_eng_phase -= 1.0

		_eng_sub_phase += eng_inc * 0.5
		if _eng_sub_phase >= 1.0:
			_eng_sub_phase -= 1.0

		_eng_harm_phase += eng_inc * 1.98
		if _eng_harm_phase >= 1.0:
			_eng_harm_phase -= 1.0

		var fund_saw: float = 2.0 * _eng_phase - 1.0
		var sub_tri: float = 1.0 - 4.0 * absf(_eng_sub_phase - 0.5)
		var harm_tri: float = 1.0 - 4.0 * absf(_eng_harm_phase - 0.5)
		# Slight unequal-length boxer pulse modulation from sub-octave wave
		var pulse_mod: float = 0.78 + 0.22 * sub_tri
		var raw_eng: float = (fund_saw * 0.44 + sub_tri * 0.34 + harm_tri * 0.22) * pulse_mod

		# Two-stage one-pole low-pass filter controlled by RPM and throttle
		var lp_alpha: float = clampf(0.055 + _throttle * 0.14 + _rpm * 0.10, 0.04, 0.38)
		_eng_lp += lp_alpha * (raw_eng - _eng_lp)
		_eng_lp2 += (lp_alpha * 1.25) * (_eng_lp - _eng_lp2)

		var eng_amp: float = 0.18 + _throttle * 0.26 + _rpm * 0.12
		# Soft polynomial saturation for warm exhaust grit
		var eng_driven: float = _eng_lp2 * (1.2 + _throttle * 0.7)
		var eng_sat: float = eng_driven / (1.0 + absf(eng_driven) * 0.5)
		sample += eng_sat * eng_amp

		# 2. Turbo spool high-frequency whine (active when turbo > 0.2 or RPM > 0.65)
		var turbo_target_gain: float = 0.0
		if _turbo > 0.2:
			turbo_target_gain = maxf(turbo_target_gain, (_turbo - 0.2) * 0.13)
		if _rpm > 0.65:
			turbo_target_gain = maxf(turbo_target_gain, (_rpm - 0.65) * 0.18)

		_turbo_gain += 0.004 * (turbo_target_gain - _turbo_gain)
		if _turbo_gain > 0.001:
			var spool_level: float = maxf(_turbo, _rpm)
			var turbo_freq: float = 1550.0 + spool_level * 2650.0
			_turbo_phase += turbo_freq * INV_MIX_RATE
			if _turbo_phase >= 1.0:
				_turbo_phase -= 1.0
			sample += sin(_turbo_phase * TWO_PI) * _turbo_gain

		# 3. Tire screech (band-pass filtered white noise proportional to drift_slip)
		var need_noise: bool = _drift_slip > 0.03 or whoosh_active or pop_active
		var noise: float = 0.0
		if need_noise:
			_noise_state = (_noise_state * 1664525 + 1013904223) & 0x7FFFFFFF
			noise = (float(_noise_state) * 0.0000000009313225746) - 1.0

		if _drift_slip > 0.03:
			var screech_cutoff: float = clampf(0.26 + _drift_slip * 0.18, 0.20, 0.52)
			_screech_lp += screech_cutoff * (noise - _screech_lp)
			_screech_hp += 0.12 * (_screech_lp - _screech_hp)
			var screech_band: float = _screech_lp - _screech_hp
			var speed_factor: float = clampf(_speed_kmh * 0.015, 0.25, 1.0)
			var screech_amp: float = (_drift_slip - 0.03) * 0.38 * speed_factor
			sample += screech_band * screech_amp

		# 4. One-shot: countdown beep (440 Hz / 880 Hz)
		if beep_active:
			var beep_progress: float = _beep_time / _beep_duration
			var attack: float = minf(_beep_time * 120.0, 1.0)
			var decay: float = 1.0 - beep_progress
			var beep_env: float = attack * decay * decay
			_beep_phase += _beep_freq * INV_MIX_RATE
			if _beep_phase >= 1.0:
				_beep_phase -= 1.0
			sample += sin(_beep_phase * TWO_PI) * _beep_amp * beep_env
			_beep_time += INV_MIX_RATE
			if _beep_time >= _beep_duration:
				beep_active = false

		# 5. One-shot: turbo / nitro activation whoosh with subtle flutter
		if whoosh_active:
			var w_t: float = _whoosh_time / _whoosh_duration
			var w_env: float = sin(w_t * 3.141592653589793)
			var w_cutoff: float = 0.08 + w_env * 0.42
			_whoosh_lp += w_cutoff * (noise - _whoosh_lp)
			_whoosh_flutter_phase += 19.0 * INV_MIX_RATE
			if _whoosh_flutter_phase >= 1.0:
				_whoosh_flutter_phase -= 1.0
			var flutter: float = 0.72 + 0.28 * (1.0 - 4.0 * absf(_whoosh_flutter_phase - 0.5))
			sample += _whoosh_lp * w_env * flutter * 0.42
			_whoosh_time += INV_MIX_RATE
			if _whoosh_time >= _whoosh_duration:
				whoosh_active = false

		# 6. One-shot: gear-shift exhaust backfire pop
		if pop_active:
			var p_t: float = _pop_time / _pop_duration
			var p_env: float = (1.0 - p_t)
			p_env = p_env * p_env * p_env
			var pop_freq: float = 115.0 - p_t * 72.0
			_pop_phase += pop_freq * INV_MIX_RATE
			if _pop_phase >= 1.0:
				_pop_phase -= 1.0
			_pop_lp += 0.30 * (noise - _pop_lp)
			var pop_thump: float = (1.0 - 4.0 * absf(_pop_phase - 0.5)) * 0.55
			var pop_crack: float = _pop_lp * 0.75
			sample += (pop_thump + pop_crack) * p_env * 0.50
			_pop_time += INV_MIX_RATE
			if _pop_time >= _pop_duration:
				pop_active = false

		var out_sample: float = clampf(sample * MASTER_GAIN, -0.98, 0.98)
		_playback.push_frame(Vector2(out_sample, out_sample))
		i += 1
