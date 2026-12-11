// All in-game overlay updates. No physics or game logic lives here.
export class HUD {
  constructor() {
    this.root = document.getElementById('hud');
    this.place = document.getElementById('hud-place');
    this.sub = document.getElementById('hud-sub');
    this.speed = document.getElementById('hud-speed');
    this.alt = document.getElementById('hud-alt');
    this.shield = document.getElementById('hud-shield');
    this.objective = document.getElementById('hud-objective');
    this.prompt = document.getElementById('hud-prompt');
    this.promptText = document.getElementById('prompt-text');
    this.promptKey = this.prompt.querySelector('.key');
    this.invalid = document.getElementById('hud-invalid');
    this.target = document.getElementById('hud-target');
    this.targetName = document.getElementById('target-name');
    this.targetDist = document.getElementById('target-dist');
    this.compass = document.getElementById('hud-compass');
    this.compassArrow = document.getElementById('compass-arrow');
    this.compassDist = document.getElementById('compass-dist');
    this.notifs = document.getElementById('hud-notifications');
    this.inv = document.getElementById('hud-inventory');
    this.scanPanel = document.getElementById('scan-panel');
    this.interference = document.getElementById('hud-interference');
    this.entry = document.getElementById('entry-overlay');
    this.frost = document.getElementById('frost-overlay');
    this.damage = document.getElementById('damage-overlay');
    this.reticle = document.getElementById('hud-reticle');
    this.stickDot = document.getElementById('hud-stick-dot');
    this._notifTimers = new Set();
    this._invalidTimer = 0;
  }

  show(v = true) {
    this.root.classList.toggle('hidden', !v);
  }

  setPlace(name, sub) {
    this.place.textContent = name;
    this.sub.textContent = sub;
  }

  setObjective(text) {
    this.objective.textContent = text || '';
  }

  setStats({ speed, altitude, integrity }) {
    if (speed !== undefined) this.speed.textContent = Math.round(speed);
    if (altitude !== undefined) this.alt.textContent = altitude > 9999 ? `${Math.round(altitude / 1000)}k` : Math.round(altitude);
    if (integrity !== undefined) this.shield.textContent = Math.round(integrity);
  }

  setPrompt(text, key = 'F') {
    if (!text) {
      this.prompt.classList.add('hidden');
      return;
    }
    this.promptKey.textContent = key;
    this.promptText.textContent = text;
    this.prompt.classList.remove('hidden');
  }

  showInvalid(text) {
    this.invalid.textContent = text;
    this.invalid.classList.remove('hidden');
    clearTimeout(this._invalidTimer);
    this._invalidTimer = setTimeout(() => this.invalid.classList.add('hidden'), 2200);
  }

  hideInvalid() {
    this.invalid.classList.add('hidden');
  }

  setTarget(name, distance, visible) {
    this.target.classList.toggle('hidden', !visible);
    if (name) this.targetName.textContent = name;
    if (distance !== undefined) {
      this.targetDist.textContent = distance > 1000 ? `${(distance / 1000).toFixed(1)} km` : `${Math.round(distance)} u`;
    }
  }

  setCompass(visible, angle = 0, distance = 0) {
    this.compass.classList.toggle('hidden', !visible);
    if (!visible) return;
    this.compassArrow.style.transform = `rotate(${angle}rad)`;
    this.compassDist.textContent = `${Math.round(distance)} u`;
  }

  setInterference(v) {
    this.interference.style.opacity = String(Math.min(0.85, v));
    this.interference.style.transform = v > 0.2 ? `translateY(${(Math.random() - 0.5) * v * 6}px)` : '';
  }

  setEntryHeat(v) {
    this.entry.style.opacity = String(Math.max(0, Math.min(1, v)));
  }

  setFrost(v) {
    this.frost.style.opacity = String(Math.max(0, Math.min(0.9, v)));
  }

  setDamage(v) {
    this.damage.style.opacity = String(Math.max(0, Math.min(0.85, v)));
  }

  setReticle(active) {
    this.reticle.style.opacity = active ? '1' : '0.25';
  }

  // Shows where the virtual stick is pulled: the dot follows the mouse.
  setStick(x = 0, y = 0) {
    if (!this.stickDot) return;
    const px = Math.max(-1, Math.min(1, x)) * 9;
    const py = Math.max(-1, Math.min(1, y)) * 9;
    this.stickDot.style.transform = `translate(${px.toFixed(2)}px, ${py.toFixed(2)}px)`;
  }

  setInventory(items) {
    this.inv.innerHTML = '';
    for (const item of items.slice(0, 7)) {
      const el = document.createElement('div');
      el.className = 'inv-item';
      el.innerHTML = `<b>${Math.round(item.count)}</b>${item.label}`;
      this.inv.appendChild(el);
    }
  }

  notify(text, type = 'info') {
    const el = document.createElement('div');
    el.className = `notif ${type}`;
    el.textContent = text;
    this.notifs.appendChild(el);
    const t = setTimeout(() => {
      el.remove();
      this._notifTimers.delete(t);
    }, 4200);
    this._notifTimers.add(t);
    while (this.notifs.children.length > 5) this.notifs.firstChild.remove();
  }

  showScan(data) {
    if (!data) {
      this.scanPanel.classList.add('hidden');
      return;
    }
    this.scanPanel.classList.remove('hidden');
    const rows = Object.entries(data)
      .map(([k, v]) => `<div class="row"><span>${k}</span><b>${v}</b></div>`)
      .join('');
    this.scanPanel.innerHTML = `<h4>Analyse</h4>${rows}`;
    clearTimeout(this._scanTimer);
    this._scanTimer = setTimeout(() => this.scanPanel.classList.add('hidden'), 6000);
  }

  dispose() {
    for (const t of this._notifTimers) clearTimeout(t);
  }
}
