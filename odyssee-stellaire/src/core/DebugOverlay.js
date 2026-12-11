// Diagnostic panel: FPS, draw calls, triangles, state and positions.
export class DebugOverlay {
  constructor() {
    this.el = document.getElementById('debug');
    this.enabled = false;
  }

  toggle(v = !this.enabled) {
    this.enabled = v;
    this.el.classList.toggle('hidden', !v);
  }

  update(info) {
    if (!this.enabled) return;
    const lines = Object.entries(info).map(([k, v]) => `${k.padEnd(12)} ${v}`);
    this.el.textContent = lines.join('\n');
  }
}
