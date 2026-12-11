// Interactive galaxy chart drawn on a 2D canvas.
// A click always selects the closest system, the zoom follows the cursor, the
// pan keeps its speed, and the arrow keys move to the nearest neighbour. Never a
// pixel hunt: the search field and the keyboard do the same job.
import { clamp, damp } from '../core/Noise.js';
import { generatePlanet } from '../planets/PlanetGenerator.js';
import { planetPreview } from './PlanetPreview.js';

const MIN_ZOOM = 0.35;
const MAX_ZOOM = 6;

export class GalaxyUI {
  constructor({ onWarp, onClose, getContext }) {
    this.root = document.getElementById('galaxy');
    this.canvas = document.getElementById('galaxy-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.info = document.getElementById('galaxy-info');
    this.planetsEl = document.getElementById('galaxy-planets');
    this.searchEl = document.getElementById('galaxy-search');
    this.zoomLabel = document.getElementById('galaxy-zoom-label');
    this.warpBtn = document.getElementById('btn-warp');
    this.getContext = getContext;
    this.onWarp = onWarp;
    this.onClose = onClose;
    this.systems = [];
    this.current = null;
    this.selected = null;
    this.hover = null;
    this.zoom = 1;
    this.zoomTarget = 1;
    this.pan = { x: 0, y: 0 };
    this.vel = { x: 0, y: 0 };
    this.origin = { x: 0, y: 0 };
    this.scale = 1;
    this.width = 1;
    this.height = 1;
    this.time = 0;
    this._drag = null;
    this._anchor = null;
    this._cards = new Map();
    this._raf = 0;
    this._bound = false;
    this._last = performance.now();

    this.warpBtn.addEventListener('click', () => {
      if (!this.selected) return;
      this.onWarp?.(this.selected);
    });
    document.getElementById('btn-galaxy-close').addEventListener('click', () => this.hide());
    this.searchEl.addEventListener('input', () => this._search());
    this.searchEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const s = this.selected || this._bestMatch(this.searchEl.value);
        if (s) {
          this._select(s);
          this._centerOn(s);
        }
      }
      e.stopPropagation();
    });
  }

  open(systems, currentSeed) {
    this.systems = systems;
    this.current = systems.find((s) => s.seed === currentSeed) || systems[0];
    this.selected = null;
    this.hover = null;
    this.zoom = 1;
    this.zoomTarget = 1;
    this.pan = { x: 0, y: 0 };
    this.vel = { x: 0, y: 0 };
    this._anchor = null;
    this.searchEl.value = '';
    this.root.classList.remove('hidden');
    this._resize();
    this._bind();
    this._fit();
    this._centerOn(this.current);
    this._updateInfo();
    this._updatePlanets();
    this._last = performance.now();
    if (!this._raf) this._raf = requestAnimationFrame(this._tick);
  }

  hide() {
    this.root.classList.add('hidden');
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = 0;
    this._drag = null;
    this.onClose?.();
  }

  get visible() {
    return !this.root.classList.contains('hidden');
  }

  _bind() {
    if (this._bound) return;
    this._bound = true;

    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = this.canvas.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      // Keep the point under the cursor fixed while the zoom changes.
      this._anchor = { screen: { x: mx, y: my }, world: this._screenToWorld(mx, my) };
      const factor = e.deltaY < 0 ? 1.22 : 1 / 1.22;
      this.zoomTarget = clamp(this.zoomTarget * factor, MIN_ZOOM, MAX_ZOOM);
    }, { passive: false });

    this.canvas.addEventListener('pointerdown', (e) => {
      this.canvas.setPointerCapture?.(e.pointerId);
      this._anchor = null;
      this.vel = { x: 0, y: 0 };
      this._drag = { x: e.clientX, y: e.clientY, panX: this.pan.x, panY: this.pan.y, moved: 0, lx: e.clientX, ly: e.clientY, t: performance.now() };
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const r = this.canvas.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      const hovered = this._nearest(mx, my, 44);
      if (hovered !== this.hover) {
        this.hover = hovered;
        this.canvas.style.cursor = hovered ? 'pointer' : 'grab';
      }
      if (!this._drag) return;
      const dx = e.clientX - this._drag.x;
      const dy = e.clientY - this._drag.y;
      this._drag.moved = Math.max(this._drag.moved, Math.hypot(dx, dy));
      this.pan.x = this._drag.panX + dx;
      this.pan.y = this._drag.panY + dy;
      const now = performance.now();
      const dt = Math.max(0.008, (now - this._drag.t) / 1000);
      this.vel.x = (e.clientX - this._drag.lx) / dt;
      this.vel.y = (e.clientY - this._drag.ly) / dt;
      this._drag.lx = e.clientX;
      this._drag.ly = e.clientY;
      this._drag.t = now;
      this.canvas.style.cursor = 'grabbing';
    });

    const finish = (e) => {
      if (!this._drag) return;
      const wasClick = this._drag.moved < 6;
      this._drag = null;
      this.canvas.style.cursor = 'grab';
      if (wasClick) {
        const r = this.canvas.getBoundingClientRect();
        this._pick(e.clientX - r.left, e.clientY - r.top);
      } else {
        // Clamp the throw so a fast flick does not send the map away.
        this.vel.x = clamp(this.vel.x, -2400, 2400);
        this.vel.y = clamp(this.vel.y, -2400, 2400);
      }
    };
    this.canvas.addEventListener('pointerup', finish);
    this.canvas.addEventListener('pointercancel', () => { this._drag = null; });

    window.addEventListener('keydown', (e) => {
      if (!this.visible) return;
      if (e.target === this.searchEl) return;
      if (!this.selected) {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          this._select(this.current);
          e.preventDefault();
        }
        return;
      }
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (step) {
        const next = this._neighbour(this.selected, step[0], step[1]);
        if (next) {
          this._select(next);
          this._centerOn(next, true);
        }
        e.preventDefault();
      } else if (e.key === 'Enter') {
        this.onWarp?.(this.selected);
      }
    });

    window.addEventListener('resize', () => {
      if (!this.visible) return;
      this._resize();
      this._fit();
    });
  }

  _resize() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(1, Math.round(r.width * dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.width = r.width;
    this.height = r.height;
  }

  _fit() {
    if (!this.systems.length) return;
    // The galaxy is endless, so frame the neighbourhood of the ship, not everything
    // the player has ever seen.
    const cur = this.current || this.systems[0];
    const near = this.systems.filter((s) => Math.hypot(s.x - cur.x, s.y - cur.y) < 900);
    const list = near.length >= 4 ? near : this.systems;
    let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
    for (const s of list) {
      minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
      minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
    }
    const pad = 70;
    const sx = (this.width - pad * 2) / (maxX - minX || 1);
    const sy = (this.height - pad * 2) / (maxY - minY || 1);
    this.scale = Math.min(sx, sy) * 0.92;
    this.origin = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
  }

  _toScreen(s) {
    return {
      x: this.width / 2 + (s.x - this.origin.x) * this.scale * this.zoom + this.pan.x,
      y: this.height / 2 + (s.y - this.origin.y) * this.scale * this.zoom + this.pan.y
    };
  }

  _screenToWorld(mx, my) {
    return {
      x: this.origin.x + (mx - this.width / 2 - this.pan.x) / (this.scale * this.zoom),
      y: this.origin.y + (my - this.height / 2 - this.pan.y) / (this.scale * this.zoom)
    };
  }

  _keepAnchor() {
    if (!this._anchor) return;
    const { screen, world } = this._anchor;
    this.pan.x = screen.x - this.width / 2 - (world.x - this.origin.x) * this.scale * this.zoom;
    this.pan.y = screen.y - this.height / 2 - (world.y - this.origin.y) * this.scale * this.zoom;
  }

  _centerOn(s, smooth = false) {
    if (!s) return;
    this.zoomTarget = Math.max(this.zoomTarget, 1.35);
    const targetPan = {
      x: -(s.x - this.origin.x) * this.scale * this.zoomTarget,
      y: -(s.y - this.origin.y) * this.scale * this.zoomTarget
    };
    if (smooth) {
      this.pan.x = targetPan.x;
      this.pan.y = targetPan.y;
      this._anchor = null;
    } else {
      this.zoom = this.zoomTarget;
      this.pan = targetPan;
    }
  }

  _nearest(mx, my, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const s of this.systems) {
      const p = this._toScreen(s);
      const d = Math.hypot(p.x - mx, p.y - my);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  // A click always picks a system: the closest one under the pointer.
  _pick(mx, my) {
    const near = this._nearest(mx, my, Math.max(46, 18 * this.zoom));
    if (near) {
      this._select(near);
      return;
    }
    let best = null;
    let bestD = Infinity;
    for (const s of this.systems) {
      const p = this._toScreen(s);
      const d = Math.hypot(p.x - mx, p.y - my);
      if (d < bestD) { bestD = d; best = s; }
    }
    if (best) this._select(best);
  }

  _select(s) {
    if (!s) return;
    this.selected = s;
    const side = this.root.querySelector('.galaxy-side');
    if (side) side.scrollTop = 0;
    this._updateInfo();
    this._updatePlanets();
  }

  _neighbour(from, dx, dy) {
    let best = null;
    let bestScore = Infinity;
    for (const s of this.systems) {
      if (s === from) continue;
      const vx = s.x - from.x;
      const vy = s.y - from.y;
      const forward = vx * dx + vy * dy;
      if (forward <= 0) continue;
      const side = Math.abs(vx * dy - vy * dx);
      const score = side * 2.2 + forward * 0.6;
      if (score < bestScore) { bestScore = score; best = s; }
    }
    return best;
  }

  _bestMatch(text) {
    const q = text.trim().toLowerCase();
    if (!q) return null;
    return this.systems.find((s) => s.name.toLowerCase().startsWith(q))
      || this.systems.find((s) => s.name.toLowerCase().includes(q))
      || null;
  }

  _search() {
    const s = this._bestMatch(this.searchEl.value);
    if (!s) return;
    this._select(s);
    this._centerOn(s, false);
  }

  _tick = () => {
    if (!this.visible) { this._raf = 0; return; }
    this._raf = requestAnimationFrame(this._tick);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this._last) / 1000);
    this._last = now;
    this.time += dt;

    if (Math.abs(this.zoom - this.zoomTarget) > 0.0005) {
      this.zoom = damp(this.zoom, this.zoomTarget, 11, dt);
      this._keepAnchor();
    } else if (this.zoom !== this.zoomTarget) {
      this.zoom = this.zoomTarget;
      this._keepAnchor();
    }

    if (!this._drag) {
      if (Math.abs(this.vel.x) + Math.abs(this.vel.y) > 1) {
        this.pan.x += this.vel.x * dt;
        this.pan.y += this.vel.y * dt;
        const decay = Math.exp(-4.2 * dt);
        this.vel.x *= decay;
        this.vel.y *= decay;
      } else {
        this.vel.x = 0;
        this.vel.y = 0;
      }
    }

    this._render();
    if (this.zoomLabel) this.zoomLabel.textContent = `x${this.zoom.toFixed(1)}`;
  };

  _render() {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    if (w < 4 || h < 4) return;
    const t = this.time;

    ctx.clearRect(0, 0, w, h);

    // Deep space, two soft nebulas.
    const g = ctx.createRadialGradient(w * 0.32, h * 0.28, 20, w * 0.32, h * 0.28, Math.max(w, h) * 0.75);
    g.addColorStop(0, '#121c3a');
    g.addColorStop(0.45, '#080e1e');
    g.addColorStop(1, '#03050c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const neb = ctx.createRadialGradient(w * 0.78, h * 0.72, 10, w * 0.78, h * 0.72, Math.max(w, h) * 0.5);
    neb.addColorStop(0, 'rgba(90,40,140,0.20)');
    neb.addColorStop(1, 'rgba(90,40,140,0)');
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, w, h);
    const neb2 = ctx.createRadialGradient(w * 0.2, h * 0.85, 10, w * 0.2, h * 0.85, Math.max(w, h) * 0.45);
    neb2.addColorStop(0, 'rgba(20,120,150,0.16)');
    neb2.addColorStop(1, 'rgba(20,120,150,0)');
    ctx.fillStyle = neb2;
    ctx.fillRect(0, 0, w, h);

    // Drifting grid, tied to the pan so it reads as a surface.
    const step = 64;
    const ox = ((this.pan.x % step) + step) % step;
    const oy = ((this.pan.y % step) + step) % step;
    ctx.strokeStyle = 'rgba(127,233,255,0.045)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = ox; x < w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    for (let y = oy; y < h; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();

    // Faint star dust.
    ctx.fillStyle = 'rgba(180,210,255,0.16)';
    for (let i = 0; i < 120; i++) {
      const sx = ((i * 733 + 41 + this.pan.x * 0.3) % w + w) % w;
      const sy = ((i * 359 + 97 + this.pan.y * 0.3) % h + h) % h;
      const s = (i % 3) * 0.4 + 0.4;
      ctx.fillRect(sx, sy, s, s);
    }

    // Jump line from the current system to the selection.
    if (this.selected && this.current && this.selected !== this.current) {
      const a = this._toScreen(this.current);
      const b = this._toScreen(this.selected);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,179,92,0.6)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([7, 9]);
      ctx.lineDashOffset = -t * 26;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();
    }

    for (const s of this.systems) {
      const p = this._toScreen(s);
      if (p.x < -60 || p.x > w + 60 || p.y < -60 || p.y > h + 60) continue;
      const isCur = s.seed === this.current?.seed;
      const isSel = s.seed === this.selected?.seed;
      const isHover = s.seed === this.hover?.seed;
      const color = `#${s.star.color.toString(16).padStart(6, '0')}`;
      const base = s.visited ? color : 'rgba(130,150,180,0.7)';

      // Halo.
      const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, isSel ? 26 : 16);
      halo.addColorStop(0, s.visited ? `${color}66` : 'rgba(130,150,180,0.25)');
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(p.x, p.y, isSel ? 26 : 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.fillStyle = base;
      ctx.arc(p.x, p.y, isCur ? 6 : isHover ? 4.6 : 3.4, 0, Math.PI * 2);
      ctx.fill();

      if (isHover && !isSel) {
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (isCur) {
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(127,233,255,0.85)';
        ctx.lineWidth = 1.4;
        ctx.arc(p.x, p.y, 13 + Math.sin(t * 2) * 1.6, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (isSel) {
        ctx.save();
        ctx.strokeStyle = '#ffb35c';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 6]);
        ctx.lineDashOffset = t * 18;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 19, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(255,179,92,0.25)';
        ctx.lineWidth = 1;
        ctx.arc(p.x, p.y, 30, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (s.visited || isSel || isCur || isHover || this.zoom > 1.6) {
        ctx.font = '600 11px "Segoe UI", sans-serif';
        ctx.fillStyle = isCur ? '#7fe9ff' : isSel ? '#ffb35c' : isHover ? '#ffffff' : 'rgba(200,220,245,0.8)';
        ctx.shadowColor = 'rgba(0,0,0,0.9)';
        ctx.shadowBlur = 6;
        // Labels lean away from the nearest edge, so a star near the right
        // border keeps its name on screen.
        const rightSide = p.x > w - 150;
        ctx.textAlign = rightSide ? 'right' : 'left';
        ctx.fillText(s.name, rightSide ? p.x - 16 : p.x + 16, p.y + 4);
        ctx.textAlign = 'left';
        ctx.shadowBlur = 0;
      }
    }
  }

  _updateInfo() {
    const s = this.selected;
    if (!s) {
      this.info.innerHTML = '<p class="muted">Sélectionnez un système. Un clic prend toujours le plus proche.</p>';
      this.planetsEl.innerHTML = '';
      this.warpBtn.disabled = true;
      return;
    }
    const ctxData = this.getContext?.() ?? {};
    const cells = ctxData.warpCells ?? 0;
    const isCurrent = s.seed === this.current?.seed;
    const canAfford = !isCurrent && cells >= s.warpCost;
    const color = `#${s.star.color.toString(16).padStart(6, '0')}`;
    this.info.innerHTML = `
      <h3>${s.name}</h3>
      <div class="galaxy-star" style="--star:${color}"><i></i>${s.star.label}</div>
      <div class="kv"><span>Planètes</span><b>${s.planetCount}</b></div>
      <div class="kv"><span>Distance</span><b>${Math.round(s.distance)} al</b></div>
      <div class="kv"><span>Statut</span><b>${s.visited ? 'Visité' : 'Inconnu'}</b></div>
      <div class="kv"><span>Station</span><b>${s.hasStation ? 'Oui' : 'Aucune'}</b></div>
      <div class="kv"><span>Coût</span><b>${s.warpCost} cellule(s)</b></div>
      <div class="kv"><span>En réserve</span><b>${cells}</b></div>
      ${isCurrent ? '<span class="cost">Système actuel.</span>' : ''}
      ${!canAfford && !isCurrent ? '<span class="cost">Cellules insuffisantes.</span>' : ''}
    `;
    this.warpBtn.disabled = !canAfford;
  }

  _updatePlanets() {
    const s = this.selected;
    this.planetsEl.innerHTML = '';
    if (!s) return;
    if (this._cards.has(s.seed)) {
      this.planetsEl.innerHTML = this._cards.get(s.seed);
      return;
    }
    const rows = [];
    for (let i = 0; i < s.planetCount; i++) {
      const params = generatePlanet({ systemSeed: s.seed, index: i, type: i === 0 && s.hasStation ? 'lush' : null });
      const img = planetPreview(params.def, params.seed, 84);
      rows.push(`
        <div class="planet-card">
          <img src="${img}" alt="" />
          <div class="pc-text">
            <b>${params.name}</b>
            <span>${params.label}</span>
            <i>${Math.round(params.radius)} u</i>
          </div>
        </div>`);
    }
    const html = rows.join('');
    this._cards.set(s.seed, html);
    this.planetsEl.innerHTML = html;
  }
}
