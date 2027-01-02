/**
 * «Sello» — USB HID Barcode Scanner Module
 * Classic global script (zero dependencies). Exposes window.YK_SCANNER.
 *
 * Features:
 * - Global keyboard-wedge listener for rapid USB 1D/2D barcode scanners
 * - Smart delta timing distinction: scanner burst (delta <= 65ms, min length 4)
 *   vs. human typing
 * - Respects active form inputs in Products, Settings, and Modal dialogs
 *   (only captures input-field scans inside the dedicated POS scan input)
 * - Web Audio API beep synthesizer: playBeep('ok' | 'err' | 'cash')
 * - Status tracking ('ready' | 'scanning' | 'disabled') and 10-item scan history
 * - simulateScan(barcode) helper for laptop testing without physical hardware
 */
(function (global) {
  'use strict';

  var DEFAULT_CONFIG = {
    maxInterKeyMs: 65,
    minLength: 4,
    maxLength: 64,
    idleResetMs: 180,
    historyLimit: 10,
    terminators: ['Enter', 'Tab']
  };

  var config = {
    maxInterKeyMs: DEFAULT_CONFIG.maxInterKeyMs,
    minLength: DEFAULT_CONFIG.minLength,
    maxLength: DEFAULT_CONFIG.maxLength,
    idleResetMs: DEFAULT_CONFIG.idleResetMs,
    historyLimit: DEFAULT_CONFIG.historyLimit,
    terminators: DEFAULT_CONFIG.terminators.slice()
  };

  var state = {
    status: 'disabled', // 'ready' | 'scanning' | 'disabled'
    running: false,
    soundEnabled: null, // null => read from app settings, boolean => explicit override
    buffer: '',
    keyTimestamps: [],
    lastKeyTime: 0,
    burstTarget: null,
    idleTimer: null,
    simulateTimer: null,
    history: [], // newest first, max 10 entries
    lastScan: null,
    customScanInputMatcher: null
  };

  var scanListeners = [];
  var statusListeners = [];
  var externalOnScan = null;
  var audioCtx = null;

  function isEditableElement(el) {
    if (!el || el.nodeType !== 1) return false;
    var tag = el.tagName ? el.tagName.toUpperCase() : '';
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') {
      var type = (el.type || 'text').toLowerCase();
      if (type === 'button' || type === 'submit' || type === 'reset' || type === 'checkbox' || type === 'radio' || type === 'file' || type === 'range' || type === 'color') {
        return false;
      }
      return !el.readOnly && !el.disabled;
    }
    if (el.isContentEditable) return true;
    return false;
  }

  function isInsideModal(el) {
    if (!el || typeof el.closest !== 'function') return false;
    return Boolean(
      el.closest('.modal, .modal-backdrop, .dialog, [role="dialog"], [aria-modal="true"]')
    );
  }

  function isDedicatedScanInput(el) {
    if (!el || el.nodeType !== 1) return false;
    if (typeof state.customScanInputMatcher === 'function') {
      try {
        if (state.customScanInputMatcher(el)) return true;
      } catch (err) {
        // Ignore matcher errors and fall through to default checks
      }
    }
    if (typeof el.hasAttribute === 'function' && (el.hasAttribute('data-scanner-input') || el.hasAttribute('data-yk-scan-input'))) {
      return true;
    }
    if (el.dataset && (el.dataset.scannerInput === 'true' || el.dataset.role === 'scan-input')) {
      return true;
    }
    var id = el.id || '';
    if (id && /^(pos[-_]?)?(scan|barcode)([-_]?(input|field|box))?$/i.test(id)) {
      return true;
    }
    if (el.classList && (el.classList.contains('scan-input') || el.classList.contains('pos-scan-input') || el.classList.contains('yk-scan-input'))) {
      return true;
    }
    return false;
  }

  function shouldIgnoreTarget(el) {
    if (!el || el === document || el === document.body || el === document.documentElement) {
      return false;
    }
    if (isDedicatedScanInput(el)) {
      return false;
    }
    if (isEditableElement(el)) {
      return true;
    }
    if (isInsideModal(el) && isEditableElement(el)) {
      return true;
    }
    return false;
  }

  function setStatus(nextStatus) {
    if (state.status === nextStatus) return;
    state.status = nextStatus;
    var snapshot = getStatusSnapshot();
    for (var i = 0; i < statusListeners.length; i++) {
      try {
        statusListeners[i](nextStatus, snapshot);
      } catch (err) {
        if (global.console && console.error) {
          console.error('[YK_SCANNER] status listener error:', err);
        }
      }
    }
  }

  function getStatusSnapshot() {
    return {
      status: state.status,
      running: state.running,
      lastScan: state.lastScan ? Object.assign({}, state.lastScan) : null,
      historyCount: state.history.length
    };
  }

  function clearIdleTimer() {
    if (state.idleTimer !== null) {
      global.clearTimeout(state.idleTimer);
      state.idleTimer = null;
    }
  }

  function resetBuffer() {
    clearIdleTimer();
    state.buffer = '';
    state.keyTimestamps = [];
    state.lastKeyTime = 0;
    state.burstTarget = null;
    if (state.running && state.status === 'scanning') {
      setStatus('ready');
    }
  }

  function scheduleIdleReset() {
    clearIdleTimer();
    state.idleTimer = global.setTimeout(function () {
      resetBuffer();
    }, config.idleResetMs);
  }

  function isSoundEnabled() {
    if (typeof state.soundEnabled === 'boolean') {
      return state.soundEnabled;
    }
    try {
      if (global.YK_STORE && typeof global.YK_STORE.getSettings === 'function') {
        var s = global.YK_STORE.getSettings();
        if (s && typeof s.soundEnabled === 'boolean') return s.soundEnabled;
      }
      if (global.YK_STATE && global.YK_STATE.settings && typeof global.YK_STATE.settings.soundEnabled === 'boolean') {
        return global.YK_STATE.settings.soundEnabled;
      }
      if (global.settings && typeof global.settings.soundEnabled === 'boolean') {
        return global.settings.soundEnabled;
      }
    } catch (err) {
      // Default to enabled if settings are unavailable
    }
    return true;
  }

  function getAudioContext() {
    var AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtx) {
      audioCtx = new AudioCtx();
    }
    if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
      audioCtx.resume().catch(function () {});
    }
    return audioCtx;
  }

  function scheduleTone(ctx, opts) {
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    var start = ctx.currentTime + (opts.delay || 0);
    var duration = opts.duration || 0.08;
    var peak = opts.volume || 0.14;

    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.frequency, start);
    if (typeof opts.endFrequency === 'number') {
      osc.frequency.linearRampToValueAtTime(opts.endFrequency, start + duration);
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + duration + 0.01);
  }

  /**
   * Play a lightweight synthesized Web Audio API tone.
   * Respects settings.soundEnabled.
   * @param {'ok'|'err'|'cash'} [kind='ok']
   */
  function playBeep(kind) {
    if (!isSoundEnabled()) return false;
    var ctx;
    try {
      ctx = getAudioContext();
      if (!ctx) return false;

      if (kind === 'err') {
        scheduleTone(ctx, { type: 'triangle', frequency: 280, endFrequency: 210, duration: 0.11, volume: 0.16, delay: 0 });
        scheduleTone(ctx, { type: 'triangle', frequency: 220, endFrequency: 165, duration: 0.14, volume: 0.16, delay: 0.12 });
      } else if (kind === 'cash') {
        scheduleTone(ctx, { type: 'sine', frequency: 1046.5, duration: 0.08, volume: 0.13, delay: 0 });
        scheduleTone(ctx, { type: 'triangle', frequency: 1318.5, duration: 0.14, volume: 0.12, delay: 0.075 });
      } else {
        // Default: 'ok'
        scheduleTone(ctx, { type: 'sine', frequency: 1680, duration: 0.075, volume: 0.13, delay: 0 });
      }
      return true;
    } catch (err) {
      return false;
    }
  }

  function recordScan(barcode, meta) {
    var entry = {
      barcode: barcode,
      source: meta.source,
      timestamp: meta.timestamp,
      durationMs: meta.durationMs
    };
    state.lastScan = entry;
    state.history.unshift(entry);
    if (state.history.length > config.historyLimit) {
      state.history.length = config.historyLimit;
    }
    return entry;
  }

  function emitScan(barcode, source, durationMs) {
    var cleaned = String(barcode == null ? '' : barcode).trim();
    if (!cleaned) return null;

    var meta = {
      source: source || 'usb',
      timestamp: Date.now(),
      durationMs: typeof durationMs === 'number' && durationMs >= 0 ? Math.round(durationMs) : 0
    };

    var entry = recordScan(cleaned, meta);

    if (typeof externalOnScan === 'function') {
      try {
        externalOnScan(cleaned, meta);
      } catch (err) {
        if (global.console && console.error) {
          console.error('[YK_SCANNER] onScan callback error:', err);
        }
      }
    }

    var listeners = scanListeners.slice();
    for (var i = 0; i < listeners.length; i++) {
      try {
        listeners[i](cleaned, meta);
      } catch (err) {
        if (global.console && console.error) {
          console.error('[YK_SCANNER] listener error:', err);
        }
      }
    }

    return entry;
  }

  function isValidBurstTiming(timestamps) {
    if (!timestamps || timestamps.length < config.minLength) return false;
    for (var i = 1; i < timestamps.length; i++) {
      if (timestamps[i] - timestamps[i - 1] > config.maxInterKeyMs) {
        return false;
      }
    }
    return true;
  }

  function isPrintableKey(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return false;
    if (typeof event.key !== 'string' || event.key.length !== 1) return false;
    return true;
  }

  function isTerminatorKey(event) {
    return config.terminators.indexOf(event.key) !== -1;
  }

  function handleKeydown(event) {
    if (!state.running) return;

    var target = event.target;
    var inScanInput = isDedicatedScanInput(target);

    // Do not swallow typing in Products, Settings, or Modal inputs
    if (shouldIgnoreTarget(target)) {
      if (state.buffer.length > 0) {
        resetBuffer();
      }
      return;
    }

    var now = typeof event.timeStamp === 'number' && event.timeStamp > 0
      ? event.timeStamp
      : Date.now();

    if (isTerminatorKey(event)) {
      var hasRapidBurst =
        state.buffer.length >= config.minLength &&
        isValidBurstTiming(state.keyTimestamps) &&
        (now - state.lastKeyTime) <= (config.maxInterKeyMs * 2);

      if (hasRapidBurst) {
        var barcode = state.buffer;
        var durationMs = state.keyTimestamps.length > 1
          ? state.keyTimestamps[state.keyTimestamps.length - 1] - state.keyTimestamps[0]
          : 0;

        event.preventDefault();
        event.stopPropagation();

        if (inScanInput && target && 'value' in target) {
          target.value = '';
        }

        resetBuffer();
        emitScan(barcode, 'usb', durationMs);
        return;
      }

      // Manual Enter inside the dedicated POS scan input
      if (inScanInput && event.key === 'Enter' && target && typeof target.value === 'string') {
        var manualCode = target.value.trim();
        resetBuffer();
        if (manualCode.length > 0) {
          event.preventDefault();
          emitScan(manualCode, 'manual', 0);
        }
        return;
      }

      resetBuffer();
      return;
    }

    if (!isPrintableKey(event)) {
      return;
    }

    var delta = state.lastKeyTime > 0 ? now - state.lastKeyTime : 0;

    if (state.buffer.length === 0 || delta > config.maxInterKeyMs || (state.burstTarget && state.burstTarget !== target)) {
      // Start a potential new burst
      state.buffer = event.key;
      state.keyTimestamps = [now];
      state.lastKeyTime = now;
      state.burstTarget = target;
      scheduleIdleReset();
      return;
    }

    // Continuation of rapid sequence
    if (state.buffer.length < config.maxLength) {
      state.buffer += event.key;
      state.keyTimestamps.push(now);
    }
    state.lastKeyTime = now;

    if (state.buffer.length >= 2 && state.status !== 'scanning') {
      setStatus('scanning');
    }

    scheduleIdleReset();
  }

  /**
   * Start listening for USB HID barcode scanner input.
   */
  function start() {
    if (state.running) return api;
    state.running = true;
    document.addEventListener('keydown', handleKeydown, true);
    setStatus('ready');
    return api;
  }

  /**
   * Stop listening and mark scanner status as 'disabled'.
   */
  function stop() {
    if (!state.running && state.status === 'disabled') return api;
    state.running = false;
    document.removeEventListener('keydown', handleKeydown, true);
    resetBuffer();
    if (state.simulateTimer !== null) {
      global.clearTimeout(state.simulateTimer);
      state.simulateTimer = null;
    }
    setStatus('disabled');
    return api;
  }

  /**
   * Subscribe to scan events: listener(barcode, meta)
   * Returns an unsubscribe function.
   */
  function subscribe(listener) {
    if (typeof listener !== 'function') {
      return function () {};
    }
    if (scanListeners.indexOf(listener) === -1) {
      scanListeners.push(listener);
    }
    return function unsubscribe() {
      var idx = scanListeners.indexOf(listener);
      if (idx !== -1) {
        scanListeners.splice(idx, 1);
      }
    };
  }

  /**
   * Subscribe to scanner status changes: listener(status, snapshot)
   * Returns an unsubscribe function.
   */
  function subscribeStatus(listener) {
    if (typeof listener !== 'function') {
      return function () {};
    }
    if (statusListeners.indexOf(listener) === -1) {
      statusListeners.push(listener);
    }
    return function unsubscribe() {
      var idx = statusListeners.indexOf(listener);
      if (idx !== -1) {
        statusListeners.splice(idx, 1);
      }
    };
  }

  /**
   * Simulate a barcode scan for testing on laptops without a physical scanner.
   * @param {string} barcode
   * @param {'test'|'manual'|'usb'} [source='test']
   */
  function simulateScan(barcode, source) {
    var code = String(barcode == null ? '' : barcode).trim();
    if (!code) return null;

    var prevStatus = state.status;
    if (state.running) {
      setStatus('scanning');
      if (state.simulateTimer !== null) {
        global.clearTimeout(state.simulateTimer);
      }
      state.simulateTimer = global.setTimeout(function () {
        state.simulateTimer = null;
        if (state.running && state.buffer.length < 2) {
          setStatus('ready');
        }
      }, 120);
    }

    var simulatedDuration = Math.max(20, code.length * 14);
    var entry = emitScan(code, source || 'test', simulatedDuration);

    if (!state.running && state.status !== prevStatus) {
      setStatus(prevStatus);
    }
    return entry;
  }

  function getHistory() {
    return state.history.map(function (item) {
      return Object.assign({}, item);
    });
  }

  function clearHistory() {
    state.history = [];
    state.lastScan = null;
    if (state.running) {
      setStatus(state.status);
    }
  }

  function setSoundEnabled(enabled) {
    state.soundEnabled = typeof enabled === 'boolean' ? enabled : null;
  }

  function configure(options) {
    if (!options || typeof options !== 'object') return api;
    if (typeof options.maxInterKeyMs === 'number' && options.maxInterKeyMs > 0) {
      config.maxInterKeyMs = options.maxInterKeyMs;
    }
    if (typeof options.minLength === 'number' && options.minLength >= 1) {
      config.minLength = options.minLength;
    }
    if (typeof options.maxLength === 'number' && options.maxLength >= config.minLength) {
      config.maxLength = options.maxLength;
    }
    if (typeof options.idleResetMs === 'number' && options.idleResetMs > 0) {
      config.idleResetMs = options.idleResetMs;
    }
    if (typeof options.historyLimit === 'number' && options.historyLimit >= 1) {
      config.historyLimit = options.historyLimit;
      if (state.history.length > config.historyLimit) {
        state.history.length = config.historyLimit;
      }
    }
    if (Array.isArray(options.terminators) && options.terminators.length > 0) {
      config.terminators = options.terminators.slice();
    }
    if (typeof options.onScan === 'function' || options.onScan === null) {
      externalOnScan = options.onScan;
    }
    if (typeof options.isScanInput === 'function' || options.isScanInput === null) {
      state.customScanInputMatcher = options.isScanInput;
    }
    if (typeof options.soundEnabled === 'boolean' || options.soundEnabled === null) {
      state.soundEnabled = options.soundEnabled;
    }
    return api;
  }

  var api = {
    start: start,
    stop: stop,
    subscribe: subscribe,
    subscribeStatus: subscribeStatus,
    simulateScan: simulateScan,
    playBeep: playBeep,
    configure: configure,
    setSoundEnabled: setSoundEnabled,
    getStatus: function () {
      return state.status;
    },
    getHistory: getHistory,
    clearHistory: clearHistory,
    isDedicatedScanInput: isDedicatedScanInput,
    isSoundEnabled: isSoundEnabled,
    getConfig: function () {
      return Object.assign({}, config, { terminators: config.terminators.slice() });
    }
  };

  Object.defineProperty(api, 'status', {
    enumerable: true,
    get: function () {
      return state.status;
    }
  });

  Object.defineProperty(api, 'lastScan', {
    enumerable: true,
    get: function () {
      return state.lastScan ? Object.assign({}, state.lastScan) : null;
    }
  });

  Object.defineProperty(api, 'history', {
    enumerable: true,
    get: getHistory
  });

  Object.defineProperty(api, 'onScan', {
    enumerable: true,
    get: function () {
      return externalOnScan;
    },
    set: function (fn) {
      externalOnScan = typeof fn === 'function' ? fn : null;
    }
  });

  global.YK_SCANNER = api;

  // Start automatically so USB scanners work immediately once loaded
  start();
})(typeof window !== 'undefined' ? window : this);
