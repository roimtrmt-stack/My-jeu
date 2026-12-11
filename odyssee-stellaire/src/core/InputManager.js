// Central input: keyboard, mouse (pointer lock) and gamepad.
import { KEYS } from '../config/game.config.js';

export class InputManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.down = new Set();
    this.pressed = new Set();
    this.mouse = { dx: 0, dy: 0, wheel: 0, left: false, right: false, leftClick: false };
    this.sensitivity = 0.8;
    this.invertY = false;
    this.enabled = true;
    this.pointerLocked = false;
    // Touch / trackpad fallbacks.
    this.virtual = new Set();
    this.joystick = { x: 0, y: 0, active: false };
    this.dragging = false;
    this.touchEnabled = false;
    this._dragId = null;
    this._dragLast = { x: 0, y: 0 };
    this._onKeyDown = (e) => {
      if (e.repeat) return;
      this.down.add(e.code);
      this.pressed.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    };
    this._onKeyUp = (e) => this.down.delete(e.code);
    this._onMouseMove = (e) => {
      if (!this.pointerLocked) return;
      this.mouse.dx += e.movementX || 0;
      this.mouse.dy += e.movementY || 0;
    };
    this._onMouseDown = (e) => {
      if (e.button === 0) { this.mouse.left = true; this.mouse.leftClick = true; }
      if (e.button === 2) this.mouse.right = true;
    };
    this._onMouseUp = (e) => {
      if (e.button === 0) this.mouse.left = false;
      if (e.button === 2) this.mouse.right = false;
    };
    this._onWheel = (e) => { this.mouse.wheel += Math.sign(e.deltaY); };
    this._onLockChange = () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      if (this.onPointerLockChange) this.onPointerLockChange(this.pointerLocked);
    };
    this._onBlur = () => this.down.clear();

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('mousemove', (e) => {
      // Trackpad / touchpad: drag to look when pointer lock is unavailable.
      if (this._dragId !== null) {
        this.mouse.dx += e.movementX || e.clientX - this._dragLast.x;
        this.mouse.dy += e.movementY || e.clientY - this._dragLast.y;
        this._dragLast = { x: e.clientX, y: e.clientY };
        return;
      }
      this._onMouseMove(e);
    });
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      this._dragId = e.pointerId;
      this._dragLast = { x: e.clientX, y: e.clientY };
      this.dragging = true;
    });
    window.addEventListener('pointerup', (e) => {
      if (e.pointerId === this._dragId) {
        this._dragId = null;
        this.dragging = false;
      }
    });
    window.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('wheel', this._onWheel, { passive: true });
    window.addEventListener('blur', this._onBlur);
    document.addEventListener('pointerlockchange', this._onLockChange);
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  requestPointerLock() {
    if (document.pointerLockElement !== this.canvas && this.canvas.requestPointerLock) {
      const p = this.canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => {});
    }
  }

  releasePointerLock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  isDown(action) {
    if (this.virtual.has(action)) return true;
    const codes = KEYS[action];
    if (!codes) return false;
    for (const c of codes) if (this.down.has(c)) return true;
    return false;
  }

  // On-screen buttons act like a key press for one frame / for their hold time.
  consumeVirtual(code) {
    if (!this.virtual.has(code)) return false;
    this.virtual.delete(code);
    return true;
  }

  get lookActive() {
    return this.pointerLocked || this.dragging || this.touchEnabled;
  }

  // True once per press.
  wasPressed(code) {
    return this.pressed.has(code);
  }

  consumeMouse() {
    const out = { dx: this.mouse.dx, dy: this.mouse.dy, wheel: this.mouse.wheel, leftClick: this.mouse.leftClick };
    this.mouse.dx = 0;
    this.mouse.dy = 0;
    this.mouse.wheel = 0;
    this.mouse.leftClick = false;
    return out;
  }

  endFrame() {
    this.pressed.clear();
  }

  gamepad() {
    if (!navigator.getGamepads) return null;
    for (const p of navigator.getGamepads()) {
      if (!p) continue;
      return {
        x: p.axes[0] || 0,
        y: p.axes[1] || 0,
        z: p.axes[2] || 0,
        rx: p.axes[3] || 0,
        ry: p.axes[4] || 0,
        a: p.buttons[0]?.pressed,
        b: p.buttons[1]?.pressed,
        l: p.buttons[4]?.pressed,
        r: p.buttons[5]?.pressed
      };
    }
    return null;
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('mousemove', this._onMouseMove);
    window.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mouseup', this._onMouseUp);
    window.removeEventListener('wheel', this._onWheel);
    window.removeEventListener('blur', this._onBlur);
    document.removeEventListener('pointerlockchange', this._onLockChange);
  }
}
