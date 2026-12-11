import * as THREE from 'three';
import { Rng } from '../core/Noise.js';

// Hostile walkers of the anomaly worlds. They hunt the pilot, bite at close
// range, and fall to the survival rifle.
export class SurfaceCritters {
  constructor(planet, scene) {
    this.planet = planet;
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'critters';
    this.list = [];
    this.time = 0;
    this.rng = new Rng((planet.params.seed || 7) >>> 0);
    scene.add(this.group);
  }

  spawn(count, around) {
    const baseX = around?.x ?? this.planet.group.position.x;
    const baseZ = around?.z ?? this.planet.group.position.z;
    for (let i = 0; i < count; i++) {
      const a = this.rng.float(0, Math.PI * 2);
      const d = this.rng.float(70, 180);
      const x = baseX + Math.cos(a) * d;
      const z = baseZ + Math.sin(a) * d;
      const critter = this._build(this.rng.float(4.5, 7.5));
      critter.group.position.set(x, this.planet.groundHeightAt(x, z), z);
      critter.cooldown = this.rng.float(0, 1.5);
      this.group.add(critter.group);
      this.list.push(critter);
    }
  }

  _build(size) {
    const group = new THREE.Group();
    const shellMat = new THREE.MeshStandardMaterial({
      color: 0x1b0a22, roughness: 0.6, metalness: 0.25, emissive: 0x3a0a55, emissiveIntensity: 0.35
    });
    const body = new THREE.Mesh(new THREE.SphereGeometry(size * 0.5, 18, 12), shellMat);
    body.scale.set(1.25, 0.75, 1);
    body.position.y = size * 0.45;
    group.add(body);

    const legMat = new THREE.MeshStandardMaterial({ color: 0x120616, roughness: 0.8 });
    const legs = [];
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.045, size * 0.03, size * 0.85, 6), legMat);
      leg.position.set(side * size * 0.3, size * 0.22, (i % 3 - 1) * size * 0.34);
      leg.rotation.z = side * 0.95;
      group.add(leg);
      legs.push(leg);
    }

    // Three burning eyes: easy to spot in the violet dark.
    const eyes = [];
    for (let i = 0; i < 3; i++) {
      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(size * 0.06, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xff3b6a })
      );
      eye.position.set((i - 1) * size * 0.13, size * 0.62, size * 0.44);
      group.add(eye);
      eyes.push(eye);
    }

    return { group, body, legs, eyes, size, cooldown: 0 };
  }

  // Returns the damage taken this frame (0 when nothing bites).
  update(dt, playerPos) {
    this.time += dt;
    let damage = 0;
    for (const c of this.list) {
      const p = c.group.position;
      const dx = playerPos.x - p.x;
      const dz = playerPos.z - p.z;
      const dist = Math.hypot(dx, dz);
      c.cooldown = Math.max(0, c.cooldown - dt);
      if (dist > 4.5) {
        // Hunt, but not across the whole world.
        if (dist < 160) {
          const step = Math.min(dist - 4.5, 11 * dt);
          p.x += (dx / dist) * step;
          p.z += (dz / dist) * step;
        }
        c.group.rotation.y = Math.atan2(dx, dz);
      } else if (c.cooldown <= 0) {
        damage += 6;
        c.cooldown = 1.6;
      }
      p.y = this.planet.groundHeightAt(p.x, p.z);
      // Scuttling gait and glowing eyes.
      const t = this.time * 9;
      c.legs.forEach((leg, i) => {
        leg.rotation.x = Math.sin(t + i * 1.7) * 0.35;
      });
      c.body.position.y = c.size * 0.45 + Math.sin(this.time * 5 + c.size) * 0.12;
      c.eyes.forEach((eye, i) => {
        eye.material.color.setHSL(0.96, 1, 0.5 + Math.sin(this.time * 6 + i) * 0.15);
      });
    }
    return damage;
  }

  // The rifle hits the closest creature in front of the pilot.
  shoot(origin, maxDist = 70) {
    let best = null;
    let bestD = maxDist;
    for (const c of this.list) {
      const d = Math.hypot(c.group.position.x - origin.x, c.group.position.z - origin.z);
      if (d < bestD) { bestD = d; best = c; }
    }
    if (!best) return false;
    this.group.remove(best.group);
    best.group.traverse((o) => {
      if (o.isMesh) {
        o.geometry?.dispose();
        o.material?.dispose?.();
      }
    });
    this.list.splice(this.list.indexOf(best), 1);
    return true;
  }

  dispose() {
    for (const c of this.list) {
      this.group.remove(c.group);
      c.group.traverse((o) => {
        if (o.isMesh) {
          o.geometry?.dispose();
          o.material?.dispose?.();
        }
      });
    }
    this.list.length = 0;
    this.scene.remove(this.group);
  }
}
