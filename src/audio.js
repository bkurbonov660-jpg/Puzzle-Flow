/**
 * Zero-dependency procedural Web Audio API sound engine for Ridgefall.
 * All audio is synthesized on the fly with oscillators, filtered noise, and
 * lightweight envelopes. Safe when AudioContext is unavailable or suspended.
 */
export class GameAudio {
  constructor({ masterVolume = 0.7 } = {}) {
    this._ctx = null;
    this._masterGain = null;
    this._masterVolume = masterVolume;
    this._muted = false;
    this._initialized = false;

    // Shared procedural noise buffer
    this._noiseBuffer = null;

    // Continuous ambience & vehicle nodes
    this._windFilter = null;
    this._windGain = null;

    this._engineOsc1 = null;
    this._engineOsc2 = null;
    this._engineFilter = null;
    this._engineGain = null;

    this._rotorFilter = null;
    this._rotorAmGain = null;
    this._rotorLfo = null;
    this._rotorLfoGain = null;
    this._turbineOsc = null;
    this._turbineGain = null;
    this._heliGain = null;

    // Timers for procedural nature one-shots (advanced via update dt)
    this._cricketTimer = 1.4;
    this._birdTimer = 2.6;
    this._windPhase = 0;
  }

  get isMuted() {
    return this._muted;
  }

  /**
   * Initialize and/or resume AudioContext. Call on the first user gesture.
   */
  unlock() {
    try {
      if (!this._initialized) {
        const AudioCtx =
          typeof window !== 'undefined' &&
          (window.AudioContext || window.webkitAudioContext);
        if (!AudioCtx) return false;

        this._ctx = new AudioCtx();
        this._initGraph();
        this._initialized = true;
      }

      if (this._ctx && this._ctx.state === 'suspended') {
        const p = this._ctx.resume();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {});
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  setMuted(muted) {
    this._muted = Boolean(muted);
    try {
      if (this._ctx && this._masterGain) {
        const now = this._ctx.currentTime;
        this._masterGain.gain.cancelScheduledValues(now);
        this._masterGain.gain.setTargetAtTime(
          this._muted ? 0 : this._masterVolume,
          now,
          0.03
        );
      }
    } catch {
      // Ignore audio errors
    }
  }

  toggleMute() {
    this.setMuted(!this._muted);
    return this._muted;
  }

  /**
   * Smoothly modulate continuous ambience, vehicle engine, and rotor audio.
   */
  update({
    dt = 0.016,
    mode = 'foot',
    speed = 0,
    rotorSpeed = 0,
    isNight = false,
    grounded = true,
  } = {}) {
    if (!this._isReady()) return;

    try {
      const ctx = this._ctx;
      const now = ctx.currentTime;
      const safeDt = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.1) : 0.016;
      const absSpeed = Number.isFinite(speed) ? Math.abs(speed) : 0;
      const safeRotor = Number.isFinite(rotorSpeed) ? Math.max(rotorSpeed, 0) : 0;

      // --- Wind / nature noise ---
      this._windPhase += safeDt * 0.22;
      const gust = 0.5 + 0.5 * Math.sin(this._windPhase) * Math.sin(this._windPhase * 0.43);
      const speedWind = Math.min(absSpeed / 38, 1);
      const airBoost = grounded ? 0 : 0.28;
      const windLevel = 0.035 + gust * 0.025 + speedWind * 0.085 + airBoost * 0.07;
      const windCutoff = 260 + gust * 210 + speedWind * 620 + airBoost * 450;

      this._windGain.gain.setTargetAtTime(windLevel, now, 0.12);
      this._windFilter.frequency.setTargetAtTime(windCutoff, now, 0.14);

      // --- Ambient nature one-shots (night crickets / day birds) ---
      if (!this._muted) {
        if (isNight) {
          this._cricketTimer -= safeDt;
          if (this._cricketTimer <= 0) {
            this._playCricketChirp(now);
            this._cricketTimer = 1.6 + Math.random() * 2.8;
          }
        } else {
          this._birdTimer -= safeDt;
          if (this._birdTimer <= 0) {
            this._playBirdTone(now);
            this._birdTimer = 3.2 + Math.random() * 5.0;
          }
        }
      }

      // --- SUV engine rumble ---
      const inCar = mode === 'car';
      const carNorm = Math.min(absSpeed / 36, 1.2);
      const targetEngineGain = inCar ? 0.075 + Math.min(carNorm, 1) * 0.12 : 0;
      const engineBaseFreq = 38 + carNorm * 68;
      const engineCutoff = 140 + carNorm * 340;

      this._engineOsc1.frequency.setTargetAtTime(engineBaseFreq, now, 0.07);
      this._engineOsc2.frequency.setTargetAtTime(engineBaseFreq * 1.505, now, 0.07);
      this._engineFilter.frequency.setTargetAtTime(engineCutoff, now, 0.08);
      this._engineGain.gain.setTargetAtTime(targetEngineGain, now, inCar ? 0.08 : 0.18);

      // --- Helicopter rotor chop + turbine hum ---
      const heliActive = mode === 'heli' || safeRotor > 1;
      const rotorNorm = Math.min(safeRotor / 18, 1.3);
      const targetHeliGain = heliActive
        ? Math.min(0.24, 0.035 + rotorNorm * 0.18)
        : 0;
      const chopHz = 2.8 + Math.min(rotorNorm, 1.2) * 9.5;
      const rotorCutoff = 150 + Math.min(rotorNorm, 1.2) * 260;
      const turbineHz = 190 + Math.min(rotorNorm, 1.2) * 340;

      this._rotorLfo.frequency.setTargetAtTime(chopHz, now, 0.12);
      this._rotorFilter.frequency.setTargetAtTime(rotorCutoff, now, 0.12);
      this._turbineOsc.frequency.setTargetAtTime(turbineHz, now, 0.14);
      this._turbineGain.gain.setTargetAtTime(
        heliActive ? 0.05 + Math.min(rotorNorm, 1) * 0.09 : 0,
        now,
        0.14
      );
      this._heliGain.gain.setTargetAtTime(targetHeliGain, now, heliActive ? 0.1 : 0.25);
    } catch {
      // Ignore audio errors
    }
  }

  /**
   * Short soft grass crunch burst for walking/sprinting footsteps.
   */
  playFootstep(sprint = false) {
    if (!this._isAudible() || !this._noiseBuffer) return;

    try {
      const ctx = this._ctx;
      const now = ctx.currentTime;
      const vol = sprint ? 0.16 : 0.095;
      const dur = sprint ? 0.085 : 0.07;

      const src = ctx.createBufferSource();
      src.buffer = this._noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(
        (sprint ? 1250 : 980) + Math.random() * 480,
        now
      );
      filter.Q.setValueAtTime(1.1, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this._masterGain);

      const offset = Math.random() * Math.max(0.1, this._noiseBuffer.duration - 0.15);
      src.start(now, offset, dur + 0.02);
      src.stop(now + dur + 0.03);

      // Subtle low heel thump
      const thump = ctx.createOscillator();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(sprint ? 115 : 92, now);
      thump.frequency.exponentialRampToValueAtTime(42, now + 0.055);

      const thumpGain = ctx.createGain();
      thumpGain.gain.setValueAtTime(sprint ? 0.09 : 0.05, now);
      thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

      thump.connect(thumpGain);
      thumpGain.connect(this._masterGain);
      thump.start(now);
      thump.stop(now + 0.065);
    } catch {
      // Ignore audio errors
    }
  }

  /**
   * Punchy crisp hunting rifle crack: noise burst + low thump + brief echo tail.
   */
  playGunshot() {
    if (!this._isAudible() || !this._noiseBuffer) return;

    try {
      const ctx = this._ctx;
      const now = ctx.currentTime;

      // 1) Crisp supersonic crack burst
      const crack = ctx.createBufferSource();
      crack.buffer = this._noiseBuffer;

      const crackFilter = ctx.createBiquadFilter();
      crackFilter.type = 'bandpass';
      crackFilter.frequency.setValueAtTime(2200, now);
      crackFilter.frequency.exponentialRampToValueAtTime(520, now + 0.18);
      crackFilter.Q.setValueAtTime(0.65, now);

      const crackGain = ctx.createGain();
      crackGain.gain.setValueAtTime(0.001, now);
      crackGain.gain.linearRampToValueAtTime(0.75, now + 0.003);
      crackGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

      crack.connect(crackFilter);
      crackFilter.connect(crackGain);
      crackGain.connect(this._masterGain);
      crack.start(now, Math.random() * 0.5, 0.24);
      crack.stop(now + 0.25);

      // 2) Low muzzle thump
      const thump = ctx.createOscillator();
      thump.type = 'triangle';
      thump.frequency.setValueAtTime(165, now);
      thump.frequency.exponentialRampToValueAtTime(34, now + 0.18);

      const thumpGain = ctx.createGain();
      thumpGain.gain.setValueAtTime(0.6, now);
      thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);

      thump.connect(thumpGain);
      thumpGain.connect(this._masterGain);
      thump.start(now);
      thump.stop(now + 0.21);

      // 3) Brief outdoor echo tail (slapback reflections)
      const echoes = [
        { delay: 0.14, freq: 950, vol: 0.2, dur: 0.24 },
        { delay: 0.31, freq: 620, vol: 0.11, dur: 0.32 },
        { delay: 0.52, freq: 410, vol: 0.055, dur: 0.4 },
      ];
      for (const e of echoes) {
        const start = now + e.delay;
        const src = ctx.createBufferSource();
        src.buffer = this._noiseBuffer;

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(e.freq, start);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(e.vol, start + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, start + e.dur);

        src.connect(lp);
        lp.connect(g);
        g.connect(this._masterGain);
        src.start(start, Math.random() * 0.8, e.dur + 0.02);
        src.stop(start + e.dur + 0.03);
      }
    } catch {
      // Ignore audio errors
    }
  }

  /**
   * Satisfying double-tone hit confirmation ping.
   */
  playHitConfirm() {
    if (!this._isAudible()) return;

    try {
      const ctx = this._ctx;
      const now = ctx.currentTime;
      const tones = [
        { freq: 1046.5, delay: 0, dur: 0.085, vol: 0.2 },
        { freq: 1567.98, delay: 0.058, dur: 0.13, vol: 0.22 },
      ];

      for (const t of tones) {
        const start = now + t.delay;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(t.freq, start);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(t.vol, start + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + t.dur);

        osc.connect(gain);
        gain.connect(this._masterGain);
        osc.start(start);
        osc.stop(start + t.dur + 0.01);
      }
    } catch {
      // Ignore audio errors
    }
  }

  /**
   * Subtle synthesized animal call: elk/stag bugle or boar grunt.
   */
  playAnimalCall(type = 'elk') {
    if (!this._isAudible()) return;

    try {
      const ctx = this._ctx;
      const now = ctx.currentTime;
      const kind = String(type || 'elk').toLowerCase();

      if (kind === 'boar' || kind === 'pig') {
        // Low gravelly boar grunt
        const osc1 = ctx.createOscillator();
        osc1.type = 'sawtooth';
        osc1.frequency.setValueAtTime(118 + Math.random() * 14, now);
        osc1.frequency.exponentialRampToValueAtTime(64, now + 0.28);

        const osc2 = ctx.createOscillator();
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(59 + Math.random() * 7, now);
        osc2.frequency.exponentialRampToValueAtTime(36, now + 0.3);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(380, now);
        filter.frequency.exponentialRampToValueAtTime(160, now + 0.3);
        filter.Q.setValueAtTime(3.2, now);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.14, now + 0.03);
        gain.gain.setValueAtTime(0.11, now + 0.12);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(gain);
        gain.connect(this._masterGain);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.36);
        osc2.stop(now + 0.36);
      } else {
        // Subtle distant elk/stag bugle
        const osc1 = ctx.createOscillator();
        osc1.type = 'triangle';
        osc1.frequency.setValueAtTime(410, now);
        osc1.frequency.exponentialRampToValueAtTime(980 + Math.random() * 120, now + 0.28);
        osc1.frequency.exponentialRampToValueAtTime(760, now + 0.82);

        const osc2 = ctx.createOscillator();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(820, now);
        osc2.frequency.exponentialRampToValueAtTime(1960 + Math.random() * 240, now + 0.28);
        osc2.frequency.exponentialRampToValueAtTime(1520, now + 0.82);

        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1100, now);
        filter.Q.setValueAtTime(1.6, now);

        const gain1 = ctx.createGain();
        gain1.gain.setValueAtTime(0.7, now);

        const gain2 = ctx.createGain();
        gain2.gain.setValueAtTime(0.28, now);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.085, now + 0.12);
        env.gain.setValueAtTime(0.075, now + 0.48);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.92);

        osc1.connect(gain1);
        osc2.connect(gain2);
        gain1.connect(filter);
        gain2.connect(filter);
        filter.connect(env);
        env.connect(this._masterGain);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.95);
        osc2.stop(now + 0.95);
      }
    } catch {
      // Ignore audio errors
    }
  }

  /**
   * Metallic door latch click for entering or exiting a vehicle.
   */
  playVehicleToggle(entering = true) {
    if (!this._isAudible() || !this._noiseBuffer) return;

    try {
      const ctx = this._ctx;
      const now = ctx.currentTime;

      // Crisp metallic latch transient
      const latch = ctx.createBufferSource();
      latch.buffer = this._noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(entering ? 2400 : 1850, now);
      bp.Q.setValueAtTime(5.5, now);

      const lg = ctx.createGain();
      lg.gain.setValueAtTime(0.001, now);
      lg.gain.linearRampToValueAtTime(0.22, now + 0.004);
      lg.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

      latch.connect(bp);
      bp.connect(lg);
      lg.connect(this._masterGain);
      latch.start(now, Math.random() * 0.6, 0.06);
      latch.stop(now + 0.065);

      // Damped door clunk slightly delayed
      const clunkTime = now + (entering ? 0.065 : 0.045);
      const clunk = ctx.createOscillator();
      clunk.type = 'triangle';
      clunk.frequency.setValueAtTime(entering ? 145 : 118, clunkTime);
      clunk.frequency.exponentialRampToValueAtTime(48, clunkTime + 0.09);

      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.001, clunkTime);
      cg.gain.linearRampToValueAtTime(0.24, clunkTime + 0.006);
      cg.gain.exponentialRampToValueAtTime(0.0001, clunkTime + 0.11);

      clunk.connect(cg);
      cg.connect(this._masterGain);
      clunk.start(clunkTime);
      clunk.stop(clunkTime + 0.12);
    } catch {
      // Ignore audio errors
    }
  }

  // --- Internal helpers ---

  _isReady() {
    return Boolean(
      this._initialized &&
        this._ctx &&
        this._masterGain &&
        this._ctx.state === 'running'
    );
  }

  _isAudible() {
    return this._isReady() && !this._muted;
  }

  _initGraph() {
    const ctx = this._ctx;

    this._masterGain = ctx.createGain();
    this._masterGain.gain.setValueAtTime(this._muted ? 0 : this._masterVolume, ctx.currentTime);
    this._masterGain.connect(ctx.destination);

    // Create ~2.5s reusable white/pink-blended noise buffer
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * 2.5);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.35) * 0.5;
    }
    this._noiseBuffer = buffer;

    // 1) Continuous wind / nature ambience
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = buffer;
    windSrc.loop = true;

    this._windFilter = ctx.createBiquadFilter();
    this._windFilter.type = 'lowpass';
    this._windFilter.frequency.setValueAtTime(340, ctx.currentTime);
    this._windFilter.Q.setValueAtTime(0.7, ctx.currentTime);

    this._windGain = ctx.createGain();
    this._windGain.gain.setValueAtTime(0.035, ctx.currentTime);

    windSrc.connect(this._windFilter);
    this._windFilter.connect(this._windGain);
    this._windGain.connect(this._masterGain);
    windSrc.start();

    // 2) Continuous SUV engine loop (sawtooth + triangle -> lowpass)
    this._engineOsc1 = ctx.createOscillator();
    this._engineOsc1.type = 'sawtooth';
    this._engineOsc1.frequency.setValueAtTime(42, ctx.currentTime);

    this._engineOsc2 = ctx.createOscillator();
    this._engineOsc2.type = 'triangle';
    this._engineOsc2.frequency.setValueAtTime(63, ctx.currentTime);

    const engMix1 = ctx.createGain();
    engMix1.gain.setValueAtTime(0.55, ctx.currentTime);
    const engMix2 = ctx.createGain();
    engMix2.gain.setValueAtTime(0.45, ctx.currentTime);

    this._engineFilter = ctx.createBiquadFilter();
    this._engineFilter.type = 'lowpass';
    this._engineFilter.frequency.setValueAtTime(160, ctx.currentTime);
    this._engineFilter.Q.setValueAtTime(1.8, ctx.currentTime);

    this._engineGain = ctx.createGain();
    this._engineGain.gain.setValueAtTime(0, ctx.currentTime);

    this._engineOsc1.connect(engMix1);
    this._engineOsc2.connect(engMix2);
    engMix1.connect(this._engineFilter);
    engMix2.connect(this._engineFilter);
    this._engineFilter.connect(this._engineGain);
    this._engineGain.connect(this._masterGain);
    this._engineOsc1.start();
    this._engineOsc2.start();

    // 3) Continuous helicopter rotor chop (AM-modulated filtered noise + turbine hum)
    this._heliGain = ctx.createGain();
    this._heliGain.gain.setValueAtTime(0, ctx.currentTime);
    this._heliGain.connect(this._masterGain);

    const rotorNoise = ctx.createBufferSource();
    rotorNoise.buffer = buffer;
    rotorNoise.loop = true;

    this._rotorFilter = ctx.createBiquadFilter();
    this._rotorFilter.type = 'lowpass';
    this._rotorFilter.frequency.setValueAtTime(240, ctx.currentTime);
    this._rotorFilter.Q.setValueAtTime(1.2, ctx.currentTime);

    this._rotorAmGain = ctx.createGain();
    this._rotorAmGain.gain.setValueAtTime(0.55, ctx.currentTime);

    this._rotorLfo = ctx.createOscillator();
    this._rotorLfo.type = 'sine';
    this._rotorLfo.frequency.setValueAtTime(5.5, ctx.currentTime);

    this._rotorLfoGain = ctx.createGain();
    this._rotorLfoGain.gain.setValueAtTime(0.48, ctx.currentTime);

    this._rotorLfo.connect(this._rotorLfoGain);
    this._rotorLfoGain.connect(this._rotorAmGain.gain);

    rotorNoise.connect(this._rotorFilter);
    this._rotorFilter.connect(this._rotorAmGain);
    this._rotorAmGain.connect(this._heliGain);
    rotorNoise.start();
    this._rotorLfo.start();

    this._turbineOsc = ctx.createOscillator();
    this._turbineOsc.type = 'sine';
    this._turbineOsc.frequency.setValueAtTime(260, ctx.currentTime);

    this._turbineGain = ctx.createGain();
    this._turbineGain.gain.setValueAtTime(0, ctx.currentTime);

    this._turbineOsc.connect(this._turbineGain);
    this._turbineGain.connect(this._heliGain);
    this._turbineOsc.start();
  }

  _playCricketChirp(now) {
    const ctx = this._ctx;
    const baseFreq = 4100 + Math.random() * 650;
    const pulses = 2 + Math.floor(Math.random() * 2);

    for (let i = 0; i < pulses; i++) {
      const t = now + i * 0.068;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.014, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.048);

      osc.connect(gain);
      gain.connect(this._masterGain);
      osc.start(t);
      osc.stop(t + 0.055);
    }
  }

  _playBirdTone(now) {
    const ctx = this._ctx;
    const f1 = 2200 + Math.random() * 900;
    const f2 = f1 * (1.12 + Math.random() * 0.22);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f1, now);
    osc.frequency.exponentialRampToValueAtTime(f2, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(f1 * 0.94, now + 0.22);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.02, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

    osc.connect(gain);
    gain.connect(this._masterGain);
    osc.start(now);
    osc.stop(now + 0.28);
  }
}
