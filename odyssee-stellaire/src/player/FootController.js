import * as THREE from 'three';
import { GAME } from '../config/game.config.js';
import { clamp, damp } from '../core/Noise.js';

// First/third person walking with gravity, jump and a limited jetpack.
export class FootController {
  constructor() {
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.grounded = false;
    this.jetpack = GAME.planet.jetpackFuel;
    this.jetpackActive = false;
    this.running = false;
    this.speed = 0;
    this.enabled = false;
    this.heightAt = null;
    this.solids = null;
    this.gravity = 9.8;
    this.bob = 0;
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
  }

  setGround(fn) {
    this.heightAt = fn;
  }

  // Trunks and boulders: {x, z, r, baseY, h}. Push the walker out of them.
  setSolids(fn) {
    this.solids = fn;
  }

  spawn(position, yaw = 0) {
    this.position.copy(position);
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = -0.05;
    this.grounded = false;
    this.jetpack = GAME.planet.jetpackFuel;
  }

  get eyeHeight() {
    return 4.2;
  }

  eye(out = new THREE.Vector3()) {
    return out.copy(this.position).add(new THREE.Vector3(0, this.eyeHeight, 0));
  }

  update(dt, input, ctx = {}) {
    if (!this.enabled) return;
    const cfg = GAME.planet;
    const mouse = input.consumeMouse();
    const sens = (ctx.sensitivity ?? 0.8) * 0.0022;
    if (input.lookActive && !ctx.uiOpen) {
      this.yaw -= mouse.dx * sens;
      this.pitch = clamp(this.pitch - mouse.dy * sens, -1.35, 1.15);
    }

    let fwdInput = (input.isDown('forward') ? 1 : 0) - (input.isDown('back') ? 1 : 0);
    let sideInput = (input.isDown('right') ? 1 : 0) - (input.isDown('left') ? 1 : 0);
    const stick = input.joystick;
    if (stick?.active) {
      fwdInput = clamp(fwdInput - stick.y * 1.6, -1, 1);
      sideInput = clamp(sideInput + stick.x * 1.4, -1, 1);
    }
    this.running = input.isDown('boost');
    const maxSpeed = this.running ? cfg.runSpeed : cfg.walkSpeed;

    this._forward.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(-1);
    this._right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const wish = new THREE.Vector3();
    wish.addScaledVector(this._forward, fwdInput);
    wish.addScaledVector(this._right, sideInput);
    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(maxSpeed);

    const accel = this.grounded ? 14 : 3.4;
    this.velocity.x = damp(this.velocity.x, wish.x, accel, dt);
    this.velocity.z = damp(this.velocity.z, wish.z, accel, dt);

    // Jump and jetpack.
    if (input.isDown('up')) {
      if (this.grounded) {
        this.velocity.y = cfg.jumpSpeed * (this.gravity < 9.8 ? 1.15 : 1);
        this.grounded = false;
      } else if (this.jetpack > 0) {
        this.velocity.y = damp(this.velocity.y, cfg.jetpackSpeed * (this.gravity / 9.8), 6, dt);
        this.jetpack = Math.max(0, this.jetpack - dt);
        this.jetpackActive = true;
      }
    } else {
      this.jetpackActive = false;
    }

    this.velocity.y -= this.gravity * dt;
    this.position.addScaledVector(this.velocity, dt);

    if (this.solids) {
      const list = this.solids();
      for (const c of list) {
        if (this.position.y > c.baseY + c.h) continue;
        const dx = this.position.x - c.x;
        const dz = this.position.z - c.z;
        const rr = c.r + 2.4;
        const d2 = dx * dx + dz * dz;
        if (d2 < rr * rr) {
          const d = Math.sqrt(d2) || 0.001;
          this.position.x = c.x + (dx / d) * rr;
          this.position.z = c.z + (dz / d) * rr;
        }
      }
    }

    const ground = this.heightAt ? this.heightAt(this.position.x, this.position.z) : 0;
    if (this.position.y <= ground) {
      this.position.y = ground;
      if (this.velocity.y < 0) this.velocity.y = 0;
      this.grounded = true;
      this.jetpack = Math.min(cfg.jetpackFuel, this.jetpack + dt * 0.9);
    } else if (this.position.y > ground + 0.15) {
      this.grounded = false;
    }

    this.speed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.grounded && this.speed > 0.4) this.bob += dt * this.speed * 0.55;
    else this.bob = damp(this.bob, 0, 6, dt);
  }

  get position3() {
    return this.position;
  }
}
