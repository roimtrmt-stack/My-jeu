import * as THREE from 'three';
import { Rng } from '../core/Noise.js';

// Three living things, drawn from geometry. Each one is bigger than a planet and
// kills the hull in thirteen touches: 8 points per touch on 100 integrity.
export const CREATURE_KINDS = [
  { id: 'jelly', label: 'Méduse cosmique' },
  { id: 'crab', label: 'Crabe cosmique' },
  { id: 'monster', label: 'Chose violette' }
];

export class CosmicCreature {
  constructor(kind, seed, radius) {
    this.kind = kind;
    this.radius = radius;
    this.hitDamage = 8;
    this.time = 0;
    this.rng = new Rng((seed || 1) >>> 0);
    this.group = new THREE.Group();
    this.group.name = `creature:${kind}`;
    this.group.rotation.y = this.rng.float(0, Math.PI * 2);
    this.sway = [];
    this._build(radius);
  }

  _build(R) {
    if (this.kind === 'jelly') this._buildJelly(R);
    else if (this.kind === 'crab') this._buildCrab(R);
    else this._buildMonster(R);
  }

  // --- Giant jellyfish: lit dome, bright core, hanging arms -------------------
  _buildJelly(R) {
    const domeMat = new THREE.MeshStandardMaterial({
      color: 0x6a3fb0,
      emissive: 0x9b5cff,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.62,
      roughness: 0.35,
      metalness: 0.1,
      side: THREE.DoubleSide,
      flatShading: false
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(R * 0.62, 48, 32, 0, Math.PI * 2, 0, Math.PI * 0.55), domeMat);
    dome.position.y = R * 0.1;
    this.group.add(dome);
    this.dome = dome;

    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(R * 0.26, 2),
      new THREE.MeshBasicMaterial({ color: 0xe9c6ff, fog: false })
    );
    core.position.y = -R * 0.05;
    this.group.add(core);
    this.core = core;

    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      color: 0xb98cff, map: radial(), transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    glow.scale.setScalar(R * 2.4);
    this.group.add(glow);
    this.glow = glow;

    const armMat = new THREE.MeshStandardMaterial({
      color: 0x512f8f, emissive: 0x7a4ad0, emissiveIntensity: 0.4, roughness: 0.6
    });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const reach = R * this.rng.float(0.5, 0.95);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * R * 0.2, -R * 0.1, Math.sin(a) * R * 0.2),
        new THREE.Vector3(Math.cos(a) * R * 0.45, -R * 0.45, Math.sin(a) * R * 0.45),
        new THREE.Vector3(Math.cos(a + 0.3) * R * 0.55, -reach, Math.sin(a + 0.3) * R * 0.55)
      ]);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, R * 0.028, 6, false), armMat);
      this.group.add(tube);
      this.sway.push({ mesh: tube, phase: this.rng.float(0, 6.28), amp: this.rng.float(0.05, 0.16) });
    }
  }

  // --- Cosmic crab: shell, eight legs, two claws, glowing eyes ---------------
  _buildCrab(R) {
    const shellMat = new THREE.MeshStandardMaterial({ color: 0x2a1d33, roughness: 0.55, metalness: 0.35 });
    const shell = new THREE.Mesh(new THREE.SphereGeometry(R * 0.6, 40, 26), shellMat);
    shell.scale.set(1.35, 0.52, 1);
    this.group.add(shell);
    this.shell = shell;

    const plateMat = new THREE.MeshStandardMaterial({
      color: 0x3d2a4d, emissive: 0x6a2fa0, emissiveIntensity: 0.25, roughness: 0.4, metalness: 0.4
    });
    for (let i = 0; i < 7; i++) {
      const plate = new THREE.Mesh(new THREE.SphereGeometry(R * this.rng.float(0.07, 0.16), 12, 10), plateMat);
      const a = this.rng.float(0, Math.PI * 2);
      const rr = this.rng.float(0.1, 0.45);
      plate.position.set(Math.cos(a) * R * rr * 1.2, R * this.rng.float(0.18, 0.3), Math.sin(a) * R * rr);
      plate.scale.y = 0.5;
      this.group.add(plate);
    }

    const legMat = new THREE.MeshStandardMaterial({ color: 0x1d1526, roughness: 0.7, metalness: 0.25 });
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const leg = new THREE.Group();
        const upper = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.035, R * 0.05, R * 0.62, 8), legMat);
        upper.position.set(side * R * 0.3, -R * 0.1, 0);
        upper.rotation.z = side * 0.85;
        leg.add(upper);
        const lower = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.02, R * 0.035, R * 0.55, 8), legMat);
        lower.position.set(side * R * 0.62, -R * 0.38, 0);
        lower.rotation.z = side * 0.35;
        leg.add(lower);
        leg.position.z = (i - 1.5) * R * 0.26;
        leg.position.y = -R * 0.1;
        this.group.add(leg);
        this.sway.push({ mesh: leg, phase: this.rng.float(0, 6.28) + i, amp: 0.12 });
      }
    }

    const clawMat = new THREE.MeshStandardMaterial({ color: 0x4a2f66, roughness: 0.35, metalness: 0.5, emissive: 0x2a0f4a, emissiveIntensity: 0.4 });
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.05, R * 0.07, R * 0.7, 8), legMat);
      arm.position.set(side * R * 0.45, 0, R * 0.6);
      arm.rotation.set(Math.PI / 2.2, 0, side * 0.4);
      this.group.add(arm);
      const claw = new THREE.Mesh(new THREE.ConeGeometry(R * 0.2, R * 0.55, 10), clawMat);
      claw.position.set(side * R * 0.62, 0, R * 0.95);
      claw.rotation.set(Math.PI / 2, 0, side * 0.5);
      this.group.add(claw);
    }

    for (const side of [-1, 1]) {
      const eye = new THREE.Sprite(new THREE.SpriteMaterial({
        color: 0xffd166, map: radial(), transparent: true, opacity: 0.95,
        blending: THREE.AdditiveBlending, depthWrite: false
      }));
      eye.scale.setScalar(R * 0.22);
      eye.position.set(side * R * 0.16, R * 0.24, R * 0.5);
      this.group.add(eye);
    }
  }

  // --- Purple horror: lumpy body, many eyes, a ring mouth, tentacles ---------
  _buildMonster(R) {
    const geo = new THREE.IcosahedronGeometry(R * 0.7, 4);
    const pos = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n = Math.sin(v.x * 0.006 + 1.7) * Math.cos(v.y * 0.007 - 0.4) * Math.sin(v.z * 0.005 + 2.1);
      v.multiplyScalar(1 + n * 0.16);
      pos.setXYZ(i, v.x, v.y * 1.15, v.z);
    }
    geo.computeVertexNormals();
    this.body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color: 0x3a0f4f, emissive: 0x8a1bd0, emissiveIntensity: 0.35, roughness: 0.75, metalness: 0.1, flatShading: true
    }));
    this.group.add(this.body);

    const eyeMat = new THREE.SpriteMaterial({
      color: 0xff5ad0, map: radial(), transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    this.eyes = [];
    for (let i = 0; i < 11; i++) {
      const eye = new THREE.Sprite(eyeMat.clone());
      const a = this.rng.float(0, Math.PI * 2);
      const b = this.rng.float(-0.6, 1.2);
      const rr = R * 0.68;
      eye.position.set(Math.cos(a) * Math.cos(b) * rr, Math.sin(b) * rr * 1.1, Math.sin(a) * Math.cos(b) * rr);
      const s = R * this.rng.float(0.06, 0.14);
      eye.scale.setScalar(s);
      this.group.add(eye);
      this.eyes.push({ sprite: eye, base: s, phase: this.rng.float(0, 6.28) });
    }

    const mouth = new THREE.Mesh(
      new THREE.TorusGeometry(R * 0.22, R * 0.06, 10, 40),
      new THREE.MeshBasicMaterial({ color: 0x2b0010, fog: false })
    );
    mouth.position.set(0, -R * 0.3, R * 0.6);
    mouth.rotation.x = Math.PI / 2;
    this.group.add(mouth);
    this.mouth = mouth;

    const tentMat = new THREE.MeshStandardMaterial({ color: 0x2a0a3a, roughness: 0.8, emissive: 0x5a0f8a, emissiveIntensity: 0.3 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * R * 0.3, -R * 0.5, Math.sin(a) * R * 0.3),
        new THREE.Vector3(Math.cos(a) * R * 0.5, -R * 0.85, Math.sin(a) * R * 0.5),
        new THREE.Vector3(Math.cos(a + 0.4) * R * 0.7, -R * 1.25, Math.sin(a + 0.4) * R * 0.7)
      ]);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, R * 0.05, 6, false), tentMat);
      this.group.add(tube);
      this.sway.push({ mesh: tube, phase: this.rng.float(0, 6.28), amp: 0.09 });
    }
  }

  get position() {
    return this.group.position;
  }

  setPosition(x, y, z) {
    this.group.position.set(x, y, z);
  }

  update(dt) {
    this.time += dt;
    const t = this.time;
    // Very slow turn: it is alive, not a spinning prop.
    this.group.rotation.y += dt * 0.012;
    if (this.kind === 'jelly') {
      this.dome.scale.y = 1 + Math.sin(t * 0.6) * 0.05;
      this.core.scale.setScalar(1 + Math.sin(t * 1.2) * 0.06);
      this.glow.material.opacity = 0.45 + Math.sin(t * 0.9) * 0.12;
    } else if (this.kind === 'crab') {
      this.shell.position.y = Math.sin(t * 0.5) * this.radius * 0.01;
    } else if (this.kind === 'monster') {
      this.body.scale.setScalar(1 + Math.sin(t * 0.5) * 0.03);
      for (const e of this.eyes) e.sprite.scale.setScalar(e.base * (1 + Math.sin(t * 1.6 + e.phase) * 0.18));
      this.mouth.scale.setScalar(1 + Math.sin(t * 0.8) * 0.12);
    }
    for (const s of this.sway) {
      s.mesh.rotation.y = Math.sin(t * 0.5 + s.phase) * s.amp;
    }
  }

  dispose() {
    this.group.traverse((o) => {
      if (o.isMesh || o.isPoints || o.isSprite) {
        o.geometry?.dispose();
        o.material?.dispose?.();
      }
    });
    this.group.clear();
  }
}

let glowTex = null;
function radial() {
  if (glowTex) return glowTex;
  const size = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  glowTex = new THREE.CanvasTexture(cv);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}
