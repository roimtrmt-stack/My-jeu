import * as THREE from 'three';
import { GAME } from '../config/game.config.js';
import { clamp } from '../core/Noise.js';

// Owns every ship <-> ground transition. No teleport: altitude, speed, slope and
// water are checked, then a short controlled descent animation plays.
export class LandingSystem {
  constructor() {
    this.state = 'flying';
    this.progress = 0;
    this.duration = 2.4;
    this.from = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() };
    this.to = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() };
    this.lastReason = '';
    this.onLanded = null;
    this.onTakeoff = null;
    this.onPrompt = null;
  }

  check({ altitude, speed, slope, waterLevel, groundY, landing }) {
    const cfg = GAME.planet;
    if (altitude > cfg.landingMaxAltitude) return { ok: false, reason: 'Trop haut pour atterrir.' };
    if (altitude < -1) return { ok: false, reason: 'Trajectoire sous le sol.' };
    // Far from the ground the ship flies itself down, so speed and slope do not
    // matter yet. Close to the ground the landing must be gentle and dry.
    if (altitude > cfg.landingNearAltitude) return { ok: true, reason: '' };
    if (speed > cfg.landingMaxSpeed) return { ok: false, reason: 'Trop rapide — freinez.' };
    if (slope > cfg.landingMaxSlope) return { ok: false, reason: 'Pente trop forte.' };
    if (landing && groundY < landing.waterLevel) return { ok: false, reason: 'Pas d’atterrissage sur l’eau.' };
    return { ok: true, reason: '' };
  }

  // spot is surface-local {x, z}: a dry, gentle patch chosen by the caller.
  startLanding(ship, planet, spot) {
    const localX = spot ? spot.x : ship.position.x - planet.group.position.x;
    const localZ = spot ? spot.z : ship.position.z - planet.group.position.z;
    const worldX = planet.group.position.x + localX;
    const worldZ = planet.group.position.z + localZ;
    const ground = planet.groundHeightAt(worldX, worldZ);
    this.state = 'landing';
    this.progress = 0;
    this.from.position.copy(ship.position);
    this.from.quaternion.copy(ship.quaternion);
    // Pose the ship flat on the ground, nose toward the horizon.
    const euler = new THREE.Euler(0, new THREE.Euler().setFromQuaternion(ship.quaternion, 'YXZ').y, 0, 'YXZ');
    this.to.quaternion.setFromEuler(euler);
    this.to.position.set(worldX, ground + 1.6, worldZ);
    // A long fall from the atmosphere is a slow descent, not a 2 second drop.
    const distance = this.from.position.distanceTo(this.to.position);
    this.duration = clamp(1.6 + distance / 320, 1.8, 9.5);
    ship.landingLock = true;
    return true;
  }

  startTakeoff(ship) {
    this.state = 'takeoff';
    this.progress = 0;
    this.from.position.copy(ship.position);
    this.from.quaternion.copy(ship.quaternion);
    this.to.position.copy(ship.position).add(new THREE.Vector3(0, 55, 0));
    this.to.quaternion.copy(ship.quaternion);
    ship.landingLock = true;
  }

  update(dt, ship) {
    if (this.state === 'flying' || this.state === 'parked') return;
    this.progress = clamp(this.progress + dt / this.duration, 0, 1);
    const t = this.progress < 0.5 ? 2 * this.progress * this.progress : 1 - Math.pow(-2 * this.progress + 2, 2) / 2;
    ship.position.lerpVectors(this.from.position, this.to.position, t);
    ship.quaternion.slerpQuaternions(this.from.quaternion, this.to.quaternion, t);
    ship.container.position.copy(ship.position);
    ship.container.quaternion.copy(ship.quaternion);

    if (this.progress >= 1) {
      if (this.state === 'landing') {
        this.state = 'parked';
        ship.landingLock = true;
        ship.landed = true;
        this.onLanded?.();
      } else {
        this.state = 'flying';
        ship.landingLock = false;
        ship.landed = false;
        this.onTakeoff?.();
      }
    }
  }

  reset() {
    this.state = 'flying';
    this.progress = 0;
  }
}
