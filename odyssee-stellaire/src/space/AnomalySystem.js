import * as THREE from 'three';
import { Rng } from '../core/Noise.js';
import { CosmicCreature, CREATURE_KINDS } from './CosmicCreature.js';

// Strange bodies and living things. All are enormous, slow and mostly in shadow.
export const ANOMALY_TYPES = [
  { id: 'sleeper', label: 'Le Dormeur' },
  { id: 'monolith', label: 'Le Monolithe' },
  { id: 'swarm', label: "L'Essaim" },
  { id: 'ruin', label: 'La Ruine' },
  { id: 'rift', label: 'La Déchirure' },
  { id: 'blackhole', label: 'Trou noir' },
  { id: 'jelly', label: 'Méduse cosmique', creature: true },
  { id: 'crab', label: 'Crabe cosmique', creature: true },
  { id: 'monster', label: 'Chose violette', creature: true }
];

export class AnomalySystem {
  constructor(seed, assets, planetDiameter = 3800) {
    const rng = new Rng((seed || 1) >>> 0);
    this.type = ANOMALY_TYPES[rng.int(0, ANOMALY_TYPES.length - 1)];
    this.radius = planetDiameter * rng.float(1.35, 2.0); // 2.7 to 4 diameters across
    this.assets = assets;
    this.group = new THREE.Group();
    this.group.name = `anomaly:${this.type.id}`;
    this.time = 0;
    this.active = true;
    // Damage per contact: the hull dies in thirteen touches on a creature.
    this.hitDamage = this.type.creature ? 8 : 30;
    this._build(rng);
  }

  _build(rng) {
    const R = this.radius;
    if (this.type.creature) {
      this.creature = new CosmicCreature(this.type.id, (rng.int(1, 1e9)) >>> 0, R * 0.85);
      this.group.add(this.creature.group);
      return;
    }
    switch (this.type.id) {
      case 'sleeper': this._buildSleeper(R, rng); break;
      case 'monolith': this._buildMonolith(R, rng); break;
      case 'swarm': this._buildSwarm(R, rng); break;
      case 'ruin': this._buildRuin(R, rng); break;
      case 'blackhole': this._buildBlackHole(R); break;
      default: this._buildRift(R, rng); break;
    }
  }

  // A black hole: the pack shell, a black core, and a spinning accretion disk.
  _buildBlackHole(R) {
    const shell = this.assets.getAnomalyShell();
    if (shell) {
      shell.scale.setScalar((R * 1.4) / 5200);
      shell.traverse((o) => {
        if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ color: 0x05030a, fog: false });
      });
      this.group.add(shell);
      this.shell = shell;
    }

    // Event horizon: pure black, no light comes back.
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(R * 0.46, 48, 32),
      new THREE.MeshBasicMaterial({ color: 0x000000, fog: false })
    );
    this.group.add(core);
    this.core = core;

    // Accretion disk: hot inner ring, cold outer ring, turning with time.
    this.diskUniforms = {
      uTime: { value: 0 },
      uInner: { value: new THREE.Color(0xffe6b0) },
      uOuter: { value: new THREE.Color(0xff5a1e) },
      uOuterR: { value: R * 1.55 }
    };
    const diskMat = new THREE.ShaderMaterial({
      uniforms: this.diskUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec2 vUv; varying vec3 vPos;
        void main() {
          vUv = uv; vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime; uniform vec3 uInner; uniform vec3 uOuter; uniform float uOuterR;
        varying vec2 vUv; varying vec3 vPos;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
        float noise(vec2 p){
          vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1,0)), u.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), u.x), u.y);
        }
        void main(){
          float rn = clamp(length(vPos.xy) / uOuterR, 0.0, 1.0);
          float band = noise(vec2(rn * 28.0 - uTime * 0.5, uTime * 0.12));
          band = band * 0.6 + noise(vec2(rn * 96.0 + uTime * 0.9, 3.1)) * 0.4;
          vec3 col = mix(uInner, uOuter, smoothstep(0.1, 1.0, rn));
          float alpha = smoothstep(0.0, 0.22, rn) * (1.0 - smoothstep(0.7, 1.0, rn));
          col *= 0.45 + band * 1.5;
          gl_FragColor = vec4(col, alpha * (0.35 + band * 0.65));
        }
      `
    });
    const disk = new THREE.Mesh(new THREE.RingGeometry(R * 0.55, R * 1.55, 96, 6), diskMat);
    disk.rotation.x = Math.PI / 2 - 0.42;
    this.group.add(disk);
    this.disk = disk;

    // Photon ring: the thin bright circle that wraps the shadow.
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(R * 0.5, R * 0.012, 8, 96),
      new THREE.MeshBasicMaterial({ color: 0xffd9a0, fog: false, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.85 })
    );
    this.group.add(ring);
    this.photonRing = ring;
  }

  _buildSleeper(R, rng) {
    const geo = new THREE.IcosahedronGeometry(1, 32);
    this.uniforms = {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0x0a0809) },
      uRim: { value: new THREE.Color(0x5a3a16) }
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: `
        uniform float uTime;
        varying vec3 vN; varying vec3 vP;
        void main(){
          vec3 p = position;
          float breath = sin(uTime * 6.2831 / 18.0) * 0.5 + 0.5;
          float n = sin(p.x * 3.1 + uTime * 0.21) * cos(p.y * 2.7 - uTime * 0.13) * sin(p.z * 3.4);
          p += normal * (n * 0.08 + breath * 0.045);
          vN = normalize(normalMatrix * normal);
          vP = p;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor; uniform vec3 uRim; uniform float uTime;
        varying vec3 vN; varying vec3 vP;
        void main(){
          float rim = pow(1.0 - abs(vN.z), 2.4);
          vec3 col = uColor + uRim * rim * 0.32;
          float veins = smoothstep(0.72, 1.0, sin(vP.x * 6.0 + uTime * 0.2) * sin(vP.y * 5.0 - uTime * 0.11));
          col += uRim * veins * 0.18;
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    const body = new THREE.Mesh(geo, mat);
    body.scale.set(R * 0.92, R * 1.08, R * 0.8);
    this.group.add(body);
    this.body = body;

    // The golden slit: an eye that opens near the player.
    const eye = new THREE.Mesh(
      new THREE.TorusGeometry(R * 0.42, R * 0.035, 8, 96),
      new THREE.MeshBasicMaterial({ color: 0xd9a24a, fog: false })
    );
    eye.scale.y = 0.06;
    eye.position.set(0, R * 0.12, R * 0.62);
    this.group.add(eye);
    this.eye = eye;

    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      color: 0xd9a24a, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, map: radialTexture()
    }));
    glow.scale.setScalar(R * 2.2);
    glow.position.copy(eye.position);
    this.group.add(glow);
    this.eyeGlow = glow;
  }

  _buildMonolith(R) {
    const geo = new THREE.BoxGeometry(R * 0.62, R * 1.55, R * 0.5);
    const mat = new THREE.MeshBasicMaterial({ color: 0x000000, fog: false });
    const monolith = new THREE.Mesh(geo, mat);
    this.group.add(monolith);
    this.monolith = monolith;

    // A void halo: it eats light instead of emitting it.
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      color: 0x000000, transparent: true, opacity: 0.92, depthWrite: false, map: radialTexture()
    }));
    halo.scale.setScalar(R * 3.6);
    halo.position.z = -R * 0.2;
    this.group.add(halo);

    const edge = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ color: 0x1a1a1c, transparent: true, opacity: 0.5, fog: false })
    );
    this.group.add(edge);
  }

  _buildSwarm(R) {
    const count = 26000;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = Math.cbrt(Math.random()) * R * 0.9;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0x3a2f28,
      size: R * 0.006,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      fog: false
    });
    this.swarm = new THREE.Points(geo, mat);
    this.group.add(this.swarm);
    this.swarmBase = positions.slice();
  }

  _buildRuin(R) {
    const mat = new THREE.MeshStandardMaterial({ color: 0x141314, roughness: 0.92, metalness: 0.15 });
    const archGeo = new THREE.TorusGeometry(1, 0.08, 8, 40, Math.PI);
    for (let i = 0; i < 9; i++) {
      const arch = new THREE.Mesh(archGeo, mat);
      const s = R * (0.5 + Math.random() * 0.7);
      arch.scale.setScalar(s);
      arch.position.set((Math.random() - 0.5) * R * 1.4, (Math.random() - 0.3) * R * 0.9, (Math.random() - 0.5) * R * 1.4);
      arch.rotation.set(Math.random() * 0.6, Math.random() * Math.PI, Math.random() * 0.5);
      arch.userData.spin = (Math.random() - 0.5) * 0.02;
      arch.userData.baseY = arch.position.y;
      this.group.add(arch);
    }
    const light = new THREE.PointLight(0xffd8a0, 0.35, R * 3, 2);
    this.group.add(light);
    this.ruinLight = light;
    this.ruinLights = [];
    for (let i = 0; i < 14; i++) {
      const g = new THREE.SphereGeometry(R * 0.006, 6, 6);
      const m = new THREE.MeshBasicMaterial({ color: 0xffd8a0, transparent: true, opacity: 0.0, fog: false });
      const dot = new THREE.Mesh(g, m);
      dot.position.set((Math.random() - 0.5) * R * 2, (Math.random() - 0.4) * R * 1.2, (Math.random() - 0.5) * R * 2);
      this.group.add(dot);
      this.ruinLights.push(dot);
    }
  }

  _buildRift(R) {
    const shell = this.assets.getAnomalyShell();
    if (shell) {
      shell.scale.setScalar((R * 1.1) / 5200);
      shell.traverse((o) => {
        if (o.isMesh) {
          o.material = new THREE.MeshBasicMaterial({ color: 0x030003, fog: false });
        }
      });
      this.group.add(shell);
      this.shell = shell;
    }

    const count = 3400;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const a = t * Math.PI * 18;
      const r = R * 0.25 + t * R * 1.1;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = Math.sin(a) * r * 0.35;
      positions[i * 3 + 2] = (Math.random() - 0.5) * R * 0.25 * (1 - t);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.riftPoints = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0x9a7fd0, size: R * 0.004, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false
    }));
    this.group.add(this.riftPoints);

    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(R * 0.42, 64),
      new THREE.MeshBasicMaterial({ color: 0x000000, fog: false })
    );
    this.group.add(disc);
    this.disc = disc;
  }

  get position() {
    return this.group.position;
  }

  setPosition(x, y, z) {
    this.group.position.set(x, y, z);
  }

  // 0 far away, 1 at the core. Drives HUD glitches, audio and repulsion.
  intensity(distance, shipPos) {
    const d = distance ?? (shipPos ? shipPos.distanceTo(this.group.position) : Infinity);
    if (d > 8000) return 0;
    return Math.min(1, Math.pow(1 - (d - 150) / 7850, 1.6));
  }

  // Push the ship away when it gets too close.
  repulsion(shipPos, out) {
    const d = shipPos.distanceTo(this.group.position);
    if (d > 700) return out.set(0, 0, 0);
    const dir = shipPos.clone().sub(this.group.position).normalize();
    const force = (1 - d / 700) * 260;
    return out.copy(dir).multiplyScalar(force);
  }

  update(dt, shipPos) {
    this.time += dt;
    const d = shipPos.distanceTo(this.group.position);
    const near = d < 12000;
    if (this.type.id === 'sleeper' && this.uniforms) {
      this.uniforms.uTime.value = this.time;
      const openness = THREE.MathUtils.clamp(1 - (d - 200) / 3000, 0, 1);
      this.eye.scale.y = 0.05 + openness * 0.5;
      this.eyeGlow.material.opacity = 0.15 + openness * 0.75;
      this.eyeGlow.scale.setScalar(this.radius * (2.2 + openness * 1.2));
    } else if (this.type.id === 'monolith') {
      // Always turns to face the player, very slowly.
      const dir = shipPos.clone().sub(this.group.position);
      const yaw = Math.atan2(dir.x, dir.z);
      this.monolith.rotation.y += (yaw - this.monolith.rotation.y) * Math.min(0.25, dt * 0.06);
    } else if (this.type.id === 'swarm') {
      const breath = 1 + Math.sin(this.time * 0.35) * 0.08;
      this.swarm.scale.setScalar(breath);
      if (near) this.swarm.rotation.y += dt * 0.012;
    } else if (this.type.id === 'ruin') {
      this.group.children.forEach((c) => {
        if (c.userData.spin) c.rotation.z += c.userData.spin * dt;
      });
      const t = this.time * 0.35;
      this.ruinLights.forEach((l, i) => {
        l.material.opacity = Math.max(0, Math.sin(t + i * 0.7)) * 0.9;
      });
      this.ruinLight.intensity = 0.2 + Math.max(0, Math.sin(t)) * 0.5;
    } else if (this.type.id === 'rift') {
      if (this.riftPoints) this.riftPoints.rotation.z += dt * 0.09;
      if (this.disc) this.disc.lookAt(shipPos);
    } else if (this.type.id === 'blackhole') {
      if (this.diskUniforms) this.diskUniforms.uTime.value = this.time;
      if (this.disk) this.disk.rotation.z += dt * 0.06;
      if (this.photonRing) this.photonRing.rotation.z -= dt * 0.03;
    } else if (this.creature) {
      this.creature.update(dt);
      // It turns to face the ship, very slowly.
      const dir = shipPos.clone().sub(this.group.position);
      const yaw = Math.atan2(dir.x, dir.z);
      const delta = Math.atan2(Math.sin(yaw - this.group.rotation.y), Math.cos(yaw - this.group.rotation.y));
      this.group.rotation.y += delta * Math.min(0.2, dt * 0.08);
    }
  }

  dispose() {
    this.creature?.dispose();
    this.group.traverse((o) => {
      if (o.isMesh || o.isPoints || o.isSprite) {
        o.geometry?.dispose();
        o.material?.map?.dispose();
        o.material?.dispose();
      }
    });
    this.group.clear();
  }
}

let radial = null;
function radialTexture() {
  if (radial) return radial;
  const size = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  radial = new THREE.CanvasTexture(cv);
  return radial;
}
