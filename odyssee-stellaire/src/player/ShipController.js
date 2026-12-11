import * as THREE from 'three';
import { GAME } from '../config/game.config.js';
import { clamp, damp, lerp } from '../core/Noise.js';

// Arcade flight with a virtual stick: the mouse feeds a 2D stick that recentres
// with an exponential decay. That removes the twitch of raw mouse input and gives
// the nose a light physical inertia.
export class ShipController {
  constructor(model) {
    this.model = model;
    this.container = new THREE.Group();
    this.container.add(model);
    this.position = new THREE.Vector3();
    this.quaternion = new THREE.Quaternion();
    this.velocity = new THREE.Vector3();
    this.speed = 0;
    this.throttle = 0.35;
    this.boosting = false;
    this.dashTime = 0;
    this.dashCooldown = 0;
    this.landed = false;
    this.landingLock = false;
    this.roll = 0;
    this.stick = new THREE.Vector2();
    this.pitchInput = 0;
    this.yawInput = 0;
    this.rollInput = 0;
    this._xAxis = new THREE.Vector3(1, 0, 0);
    this._yAxis = new THREE.Vector3(0, 1, 0);
    this._zAxis = new THREE.Vector3(0, 0, 1);
    this._forward = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._tmpQ = new THREE.Quaternion();
    this._trails = [];
    this._buildTrails();
    this.velocity.set(0, 0, 0);
  }

  // Engine exhaust: a soft glow core plus a tapered flame with a gradient. Both
  // scale with thrust, so it reads as heat, not as a floating icon.
  _buildTrails() {
    const flameTex = makeFlameTexture();
    const geo = new THREE.ConeGeometry(0.85, 8, 20, 1, true);
    geo.rotateX(Math.PI / 2);
    geo.translate(0, 0, 4.4);
    for (const side of [-1, 1]) {
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: makeGlowTexture(),
        color: 0x9fdcff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: true
      }));
      glow.position.set(side * 1.5, 0.05, 5.3);
      glow.scale.setScalar(4.2);
      this.container.add(glow);

      const flame = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        map: flameTex,
        color: 0x8fd0ff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      }));
      flame.position.set(side * 1.5, 0.05, 5.3);
      flame.renderOrder = 3;
      this.container.add(flame);

      this._trails.push({ glow, flame });
    }
  }

  setPose(position, quaternion) {
    this.position.copy(position);
    this.quaternion.copy(quaternion);
    this.container.position.copy(position);
    this.container.quaternion.copy(quaternion);
    this.speed = 0;
    this.velocity.set(0, 0, 0);
    this.stick.set(0, 0);
  }

  get forward() {
    return this._forward.set(0, 0, -1).applyQuaternion(this.quaternion);
  }

  get up() {
    return this._up.set(0, 1, 0).applyQuaternion(this.quaternion);
  }

  get right() {
    return this._right.set(1, 0, 0).applyQuaternion(this.quaternion);
  }

  update(dt, input, ctx = {}) {
    const cfg = GAME.ship;
    const mouse = input.consumeMouse();
    const sens = (ctx.sensitivity ?? 0.8) * 1.0;
    const atmosphere = !!ctx.atmosphere;

    if (this.landingLock) {
      this.container.position.copy(this.position);
      this.container.quaternion.copy(this.quaternion);
      this.speed = 0;
      return;
    }

    // 1. The mouse moves a virtual stick; it recentres with a decay.
    if (input.lookActive && !ctx.uiOpen) {
      this.stick.x += mouse.dx * cfg.stickSensitivity * sens;
      this.stick.y += mouse.dy * cfg.stickSensitivity * sens;
      if (this.stick.length() > 1) this.stick.normalize();
    }
    // Touch stick and gamepad feed the same virtual stick.
    const stick = input.joystick;
    if (stick?.active && !ctx.uiOpen) {
      this.stick.x = clamp(this.stick.x + stick.x * dt * 3.2, -1, 1);
      this.stick.y = clamp(this.stick.y + stick.y * dt * 3.2, -1, 1);
    }
    const gp = input.gamepad?.();
    if (gp) {
      this.stick.x = clamp(this.stick.x + gp.x * dt * 3.2, -1, 1);
      this.stick.y = clamp(this.stick.y + gp.y * dt * 3.2, -1, 1);
    }
    this.stick.multiplyScalar(Math.exp(-cfg.stickDecay * dt));

    // 2. Angular speeds come from the stick, not from raw deltas.
    this.pitchInput = this.stick.y;
    this.yawInput = this.stick.x;
    if (Math.abs(this.stick.x) > 0.001) {
      this._tmpQ.setFromAxisAngle(this._yAxis, -this.stick.x * cfg.yawRate * dt);
      this.quaternion.multiply(this._tmpQ);
    }
    if (Math.abs(this.stick.y) > 0.001) {
      this._tmpQ.setFromAxisAngle(this._xAxis, -this.stick.y * cfg.pitchRate * dt);
      this.quaternion.multiply(this._tmpQ);
    }

    // 3. Roll on A/D, with a light assisted turn for keyboard players.
    const rollAxis = (input.isDown('left') ? 1 : 0) - (input.isDown('right') ? 1 : 0);
    this.roll = damp(this.roll, rollAxis * 0.9, 4, dt);
    this.rollInput = rollAxis;
    if (rollAxis !== 0) {
      this._tmpQ.setFromAxisAngle(this._zAxis, rollAxis * cfg.rollRate * dt);
      this.quaternion.multiply(this._tmpQ);
      if (ctx.assist !== false) {
        this._tmpQ.setFromAxisAngle(this._yAxis, rollAxis * 0.55 * dt);
        this.quaternion.multiply(this._tmpQ);
      }
    }

    this.quaternion.normalize();
    this._autoLevel(dt, atmosphere, ctx.up);

    // 4. Throttle, then an altitude-dependent speed cap in the air.
    if (input.isDown('forward')) this.throttle += dt * 1.15;
    if (input.isDown('back')) this.throttle -= dt * 1.9;
    this.throttle = clamp(this.throttle, 0, 1);
    this.boosting = input.isDown('boost') && input.isDown('forward');

    let target = this.throttle * (this.boosting ? cfg.boostSpeed : cfg.baseSpeed);
    if (this.throttle < 0.02) target = 0;

    const altitude = ctx.altitude ?? Infinity;
    if (atmosphere && Number.isFinite(altitude)) {
      // Cap in the air: the terrain generator always has time to build the mesh.
      const cap = clamp(altitude * cfg.atmoSpeedPerAltitude, cfg.atmoSpeedMin, cfg.atmoSpeedMax);
      target = Math.min(target, cap);
    } else if (altitude < 260) {
      const cap = lerp(60, 260, clamp((altitude - 20) / 240, 0, 1));
      target = Math.min(target, cap);
    }

    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.dashTime = Math.max(0, this.dashTime - dt);
    if (input.wasPressed('KeyX') && this.dashCooldown <= 0 && !ctx.uiOpen) {
      this.dashTime = 0.55;
      this.dashCooldown = 2.4;
      ctx.onDash?.();
    }
    if (this.dashTime > 0) target = Math.max(target, cfg.dashSpeed);

    this.speed = damp(this.speed, target, target > this.speed ? 1.8 : 2.6, dt);

    const lift = (input.isDown('up') ? 1 : 0) - (input.isDown('down') ? 1 : 0);
    const forward = this.forward;
    const shipUp = this.up;
    this.velocity.copy(forward).multiplyScalar(this.speed);
    this.velocity.addScaledVector(shipUp, lift * cfg.liftRate * clamp(this.speed / 120, 0.3, 1));
    if (ctx.repulsion) this.velocity.add(ctx.repulsion);

    this.position.addScaledVector(this.velocity, dt);

    // 5. Ground glide instead of a hard crash: lift the hull, bleed speed and
    //    raise the nose along the local surface normal.
    if (Number.isFinite(altitude) && ctx.up) {
      const clearance = atmosphere ? cfg.groundClearance : cfg.groundClearance * 0.6;
      if (altitude < clearance) {
        const up = ctx.up.clone().normalize();
        this.position.addScaledVector(up, clearance - altitude);
        this.speed *= Math.exp(-3.0 * dt);
        const right = this.right;
        this._tmpQ.setFromAxisAngle(right, 1.2 * dt);
        this.quaternion.premultiply(this._tmpQ);
        if (ctx.onGlide) ctx.onGlide();
      }
    }

    // Visual banking.
    const bank = this.roll * 0.28;
    this.container.position.copy(this.position);
    this.container.quaternion.copy(this.quaternion);
    this._tmpQ.setFromAxisAngle(this._zAxis, bank);
    this.container.quaternion.multiply(this._tmpQ);

    const thrust = clamp(this.throttle * 0.9 + this.speed / 1100, 0, 1);
    const hot = this.boosting ? 1 : 0.7;
    const stretch = 0.55 + thrust * 1.8 + (this.boosting ? 0.8 : 0);
    const flicker = 0.92 + Math.sin(performance.now() * 0.021) * 0.05 + Math.random() * 0.03;
    for (const { glow, flame } of this._trails) {
      glow.material.opacity = damp(glow.material.opacity, thrust * 0.85 * flicker, 10, dt);
      const s = 3.2 + thrust * 3.6;
      glow.scale.setScalar(s * flicker);
      glow.material.color.setHex(this.boosting ? 0xbfe6ff : 0x8fd0ff);
      flame.material.opacity = damp(flame.material.opacity, thrust * 0.5 * hot, 10, dt);
      flame.scale.set(1 + thrust * 0.25, 1 + thrust * 0.25, stretch * flicker);
      flame.material.color.setHex(this.boosting ? 0xd8f0ff : 0x86c8ff);
    }
  }

  // Wings back to the local horizon when the pilot does not ask for roll.
  _autoLevel(dt, atmosphere, upVector) {
    if (!atmosphere || this.rollInput !== 0 || !upVector) return;
    const right = this.right;
    const error = Math.asin(clamp(right.dot(upVector), -1, 1));
    if (Math.abs(error) < 0.002) return;
    const angle = -error * Math.min(1, 1.8 * dt);
    this._tmpQ.setFromAxisAngle(this._zAxis, angle);
    this.quaternion.premultiply(this._tmpQ);
    this.quaternion.normalize();
  }

  setVisible(v) {
    this.container.visible = v;
  }
}

let glowTex = null;
function makeGlowTexture() {
  if (glowTex) return glowTex;
  const size = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(200,235,255,0.65)');
  g.addColorStop(0.6, 'rgba(120,190,255,0.18)');
  g.addColorStop(1, 'rgba(80,160,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  glowTex = new THREE.CanvasTexture(cv);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

let flameTex = null;
function makeFlameTexture() {
  if (flameTex) return flameTex;
  const w = 64;
  const h = 256;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.18, 'rgba(200,235,255,0.75)');
  g.addColorStop(0.55, 'rgba(110,180,255,0.28)');
  g.addColorStop(1, 'rgba(70,140,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Taper the sides so the cone edges disappear.
  ctx.globalCompositeOperation = 'destination-in';
  const side = ctx.createLinearGradient(0, 0, w, 0);
  side.addColorStop(0, 'rgba(0,0,0,0)');
  side.addColorStop(0.5, 'rgba(0,0,0,1)');
  side.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, w, h);
  flameTex = new THREE.CanvasTexture(cv);
  flameTex.colorSpace = THREE.SRGBColorSpace;
  return flameTex;
}
