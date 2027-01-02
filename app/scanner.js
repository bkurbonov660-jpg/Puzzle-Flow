// Solin POS — USB/Bluetooth HID Barcode Scanner Detector
// Ultra-lightweight, zero external files, Web Audio API feedback

(function () {
  class SolinScanner {
    constructor(options) {
      this.onScan = options.onScan || function () {};
      this.onStatusChange = options.onStatusChange || function () {};
      this.soundEnabled = options.soundEnabled !== false;
      this.connected = false;
      this.lastScanAt = null;
      this.buffer = '';
      this.lastKeyTime = 0;
      this.thresholdMs = 55; // HID scanners type characters rapidly (<50ms apart)
      this.minLen = 4;
      this.audioCtx = null;

      this._boundKeyDown = this._handleKeyDown.bind(this);
      window.addEventListener('keydown', this._boundKeyDown, true);
    }

    setConnected(state, meta) {
      if (this.connected !== state || meta) {
        this.connected = state;
        this.onStatusChange(this.connected, this.lastScanAt, meta || null);
      }
    }

    setSound(enabled) {
      this.soundEnabled = !!enabled;
    }

    _handleKeyDown(e) {
      // Ignore modifier combos
      if (e.ctrlKey || e.altKey || e.metaKey) return;

      const now = Date.now();
      const target = e.target;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      const isBarcodeInput = target && target.id === 'pos-scan-input';

      const delta = this.lastKeyTime ? (now - this.lastKeyTime) : 9999;

      if (e.key === 'Enter') {
        if (this.buffer.length >= this.minLen && delta <= 120) {
          const code = this.buffer.trim();
          this.buffer = '';
          this.lastKeyTime = 0;
          this.lastScanAt = now;
          this.setConnected(true, { barcode: code, source: 'hid' });
          if (isBarcodeInput) {
            target.value = '';
          }
          e.preventDefault();
          e.stopPropagation();
          this.onScan(code);
          return;
        }
        this.buffer = '';
        this.lastKeyTime = 0;
        return;
      }

      if (e.key.length === 1) {
        if (delta > this.thresholdMs) {
          this.buffer = e.key;
        } else {
          this.buffer += e.key;
        }
        this.lastKeyTime = now;

        // If typing in a non-barcode input rapidly, let scanner complete
        if (!isInput && this.buffer.length > 2) {
          e.preventDefault();
        }
      }
    }

    simulateScan(code) {
      const barcode = code || '4870001000012';
      this.lastScanAt = Date.now();
      this.setConnected(true, { barcode: barcode, source: 'test' });
      this.onScan(barcode);
    }

    playBeep(ok) {
      if (!this.soundEnabled) return;
      try {
        if (!this.audioCtx) {
          const Ctx = window.AudioContext || window.webkitAudioContext;
          if (!Ctx) return;
          this.audioCtx = new Ctx();
        }
        const ctx = this.audioCtx;
        if (ctx.state === 'suspended') ctx.resume();

        const playTone = (freq, startOffset, duration) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = ok ? 'sine' : 'square';
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.08, ctx.currentTime + startOffset);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + duration);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(ctx.currentTime + startOffset);
          osc.stop(ctx.currentTime + startOffset + duration);
        };

        if (ok) {
          playTone(1040, 0, 0.085);
        } else {
          playTone(320, 0, 0.09);
          playTone(240, 0.11, 0.12);
        }
      } catch (_) {
        // Ignore audio errors on restricted devices
      }
    }

    destroy() {
      window.removeEventListener('keydown', this._boundKeyDown, true);
    }
  }

  window.SolinScanner = SolinScanner;
})();
