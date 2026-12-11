// Touch and trackpad controls. A left stick steers, the right side of the screen
// looks around, and five big buttons cover the actions. Hidden on desktop until a
// touch is seen.
export class TouchControls {
  constructor(input) {
    this.input = input;
    this.root = document.createElement('div');
    this.root.id = 'touch-ui';
    this.root.className = 'hidden';
    this.root.innerHTML = `
      <div class="touch-stick" id="touch-stick"><div class="touch-knob" id="touch-knob"></div></div>
      <div class="touch-actions">
        <button data-action="back" class="ta">FREIN</button>
        <button data-action="scan" class="ta">SCAN</button>
        <button data-action="interact" class="ta">OK</button>
        <button data-action="boost" class="ta turbo">TURBO</button>
      </div>
    `;
    document.getElementById('app').appendChild(this.root);

    this.stick = this.root.querySelector('#touch-stick');
    this.knob = this.root.querySelector('#touch-knob');
    this.stickId = null;
    this.stickCenter = { x: 0, y: 0 };
    this.lookId = null;
    this.lastLook = { x: 0, y: 0 };
    this.enabled = false;

    this._bindStick();
    this._bindActions();
    this._bindLook();
    this._detect();
  }

  _detect() {
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    if (coarse) this.show();
    const wake = () => {
      this.show();
      window.removeEventListener('touchstart', wake);
    };
    window.addEventListener('touchstart', wake, { passive: true });
  }

  show() {
    if (this.enabled) return;
    this.enabled = true;
    this.root.classList.remove('hidden');
    this.input.touchEnabled = true;
    this._active = true;
  }

  // Only shown while flying or walking, never in menus.
  setActive(v) {
    if (!this.enabled || v === this._active) return;
    this._active = v;
    this.root.classList.toggle('hidden', !v);
  }

  _bindStick() {
    const start = (e) => {
      e.preventDefault();
      const r = this.stick.getBoundingClientRect();
      this.stickCenter = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      this.stickId = e.pointerId;
      this.stick.setPointerCapture?.(e.pointerId);
      this._moveStick(e.clientX, e.clientY);
    };
    const move = (e) => {
      if (e.pointerId !== this.stickId) return;
      e.preventDefault();
      this._moveStick(e.clientX, e.clientY);
    };
    const end = (e) => {
      if (e.pointerId !== this.stickId) return;
      this.stickId = null;
      this.input.joystick = { x: 0, y: 0, active: false };
      this.knob.style.transform = 'translate(-50%, -50%)';
    };
    this.stick.addEventListener('pointerdown', start);
    this.stick.addEventListener('pointermove', move);
    this.stick.addEventListener('pointerup', end);
    this.stick.addEventListener('pointercancel', end);
  }

  _moveStick(cx, cy) {
    const max = this.stick.clientWidth * 0.36;
    let dx = cx - this.stickCenter.x;
    let dy = cy - this.stickCenter.y;
    const d = Math.hypot(dx, dy);
    if (d > max) {
      dx = (dx / d) * max;
      dy = (dy / d) * max;
    }
    this.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    this.input.joystick = { x: dx / max, y: dy / max, active: true };
  }

  // Buttons feed the same key codes as the keyboard, so every game path works.
  _bindActions() {
    const map = {
      back: ['KeyS'],
      scan: ['KeyF'],
      interact: ['KeyE'],
      boost: ['KeyW', 'ShiftLeft']
    };
    for (const btn of this.root.querySelectorAll('.ta')) {
      const codes = map[btn.dataset.action] || [];
      const press = (e) => {
        e.preventDefault();
        btn.classList.add('active');
        for (const c of codes) {
          this.input.down.add(c);
          this.input.pressed.add(c);
        }
      };
      const release = () => {
        btn.classList.remove('active');
        for (const c of codes) this.input.down.delete(c);
      };
      btn.addEventListener('pointerdown', press);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
    }
  }

  // Drag anywhere on the right half of the screen to look around.
  _bindLook() {
    const canvas = document.getElementById('scene');
    const start = (e) => {
      if (e.clientX > window.innerWidth * 0.45 && e.clientX < window.innerWidth) {
        if (document.getElementById('touch-ui').classList.contains('hidden')) return;
        this.lookId = e.pointerId;
        this.lastLook = { x: e.clientX, y: e.clientY };
      }
    };
    const move = (e) => {
      if (e.pointerId !== this.lookId) return;
      const dx = e.clientX - this.lastLook.x;
      const dy = e.clientY - this.lastLook.y;
      this.lastLook = { x: e.clientX, y: e.clientY };
      this.input.mouse.dx += dx * 1.8;
      this.input.mouse.dy += dy * 1.8;
    };
    const end = (e) => {
      if (e.pointerId === this.lookId) this.lookId = null;
    };
    canvas.addEventListener('pointerdown', start);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }
}
