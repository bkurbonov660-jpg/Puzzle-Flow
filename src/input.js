/**
 * Unified Desktop + Android/Mobile Touch Input Controller for Ridgefall.
 */
export class InputController {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchSprint = false;
    this.touchUp = false;
    this.touchDown = false;
    this.jumpQueued = false;
    this.interactQueued = false;
    this.shootQueued = false;
    this.dayNightQueued = false;
    this.muteQueued = false;

    this.camYaw = Math.PI;
    this.camPitch = 0.34;
    this.dragging = false;
    this.dragId = null;
    this.lastX = 0;
    this.lastY = 0;

    this._bindKeyboard();
    this._bindCameraDrag();
    this._bindTouchControls();
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (!this.keys.has(e.code)) {
        if (e.code === 'Space') this.jumpQueued = true;
        if (e.code === 'KeyE') this.interactQueued = true;
        if (e.code === 'KeyF') this.shootQueued = true;
        if (e.code === 'KeyN') this.dayNightQueued = true;
        if (e.code === 'KeyM') this.muteQueued = true;
      }
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
  }

  _bindCameraDrag() {
    const startDrag = (id, x, y) => {
      this.dragging = true;
      this.dragId = id;
      this.lastX = x;
      this.lastY = y;
    };
    const moveDrag = (id, x, y) => {
      if (!this.dragging || this.dragId !== id) return;
      const dx = x - this.lastX;
      const dy = y - this.lastY;
      this.lastX = x;
      this.lastY = y;
      this.camYaw -= dx * 0.0055;
      this.camPitch = Math.max(0.08, Math.min(1.18, this.camPitch + dy * 0.0042));
    };
    const endDrag = (id) => {
      if (this.dragId === id) {
        this.dragging = false;
        this.dragId = null;
      }
    };

    this.canvas.addEventListener('pointerdown', (e) => startDrag(e.pointerId, e.clientX, e.clientY));
    window.addEventListener('pointermove', (e) => moveDrag(e.pointerId, e.clientX, e.clientY));
    window.addEventListener('pointerup', (e) => endDrag(e.pointerId));
    window.addEventListener('pointercancel', (e) => endDrag(e.pointerId));
  }

  _bindTouchControls() {
    const zone = document.getElementById('joystick-zone');
    const thumb = document.getElementById('joystick-thumb');
    const maxR = 38;
    let joyId = null;
    let centerX = 0;
    let centerY = 0;

    if (zone && thumb) {
      const updateStick = (clientX, clientY) => {
        let dx = clientX - centerX;
        let dy = clientY - centerY;
        const len = Math.hypot(dx, dy);
        if (len > maxR) {
          dx = (dx / len) * maxR;
          dy = (dy / len) * maxR;
        }
        thumb.style.transform = `translate(${dx}px, ${dy}px)`;
        this.touchMoveX = dx / maxR;
        this.touchMoveY = -dy / maxR;
      };

      zone.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        joyId = e.pointerId;
        const rect = zone.getBoundingClientRect();
        centerX = rect.left + rect.width / 2;
        centerY = rect.top + rect.height / 2;
        updateStick(e.clientX, e.clientY);
      });
      window.addEventListener('pointermove', (e) => {
        if (e.pointerId !== joyId) return;
        updateStick(e.clientX, e.clientY);
      });
      const resetStick = (e) => {
        if (e.pointerId !== joyId) return;
        joyId = null;
        thumb.style.transform = 'translate(0px, 0px)';
        this.touchMoveX = 0;
        this.touchMoveY = 0;
      };
      window.addEventListener('pointerup', resetStick);
      window.addEventListener('pointercancel', resetStick);
    }

    const bindHold = (id, onChange, onTap) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        onChange?.(true);
        onTap?.();
      });
      btn.addEventListener('pointerup', () => onChange?.(false));
      btn.addEventListener('pointerleave', () => onChange?.(false));
      btn.addEventListener('pointercancel', () => onChange?.(false));
    };

    bindHold('btn-sprint', (v) => (this.touchSprint = v));
    bindHold('btn-up', (v) => (this.touchUp = v), () => (this.jumpQueued = true));
    bindHold('btn-down', (v) => (this.touchDown = v));
    bindHold('btn-vehicle', null, () => (this.interactQueued = true));
    bindHold('btn-shoot', null, () => (this.shootQueued = true));
  }

  getMove() {
    let x = this.touchMoveX;
    let y = this.touchMoveY;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  isSprint() {
    return this.touchSprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }

  isUp() {
    return this.touchUp || this.keys.has('Space');
  }

  isDown() {
    return this.touchDown || this.keys.has('ControlLeft') || this.keys.has('KeyC');
  }

  consumeJump() {
    const v = this.jumpQueued;
    this.jumpQueued = false;
    return v;
  }

  consumeInteract() {
    const v = this.interactQueued;
    this.interactQueued = false;
    return v;
  }

  consumeShoot() {
    const v = this.shootQueued;
    this.shootQueued = false;
    return v;
  }

  consumeDayNight() {
    const v = this.dayNightQueued;
    this.dayNightQueued = false;
    return v;
  }

  consumeMute() {
    const v = this.muteQueued;
    this.muteQueued = false;
    return v;
  }
}
