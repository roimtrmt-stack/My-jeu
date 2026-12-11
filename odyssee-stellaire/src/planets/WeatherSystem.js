import * as THREE from 'three';

// Biome specific weather particles that follow the camera.
const WEATHER = {
  rain: { count: 1800, color: 0xaaddff, size: 0.6, speed: 70, spread: 130, streak: true },
  sand: { count: 1400, color: 0xe8b47a, size: 0.8, speed: 26, spread: 120, streak: false },
  snow: { count: 1600, color: 0xffffff, size: 0.9, speed: 9, spread: 120, streak: false },
  acid: { count: 1200, color: 0xc0ff5c, size: 0.7, speed: 48, spread: 110, streak: true },
  ash: { count: 1500, color: 0xff7a44, size: 0.8, speed: 14, spread: 130, streak: false },
  storm: { count: 2000, color: 0xd9fbff, size: 0.6, speed: 90, spread: 140, streak: true },
  dust: { count: 700, color: 0x8c8c94, size: 0.7, speed: 5, spread: 110, streak: false },
  magnetic: { count: 500, color: 0xd9a8ff, size: 1.1, speed: -4, spread: 90, streak: false }
};

export class WeatherSystem {
  constructor(planet, quality) {
    this.planet = planet;
    this.quality = quality;
    this.group = new THREE.Group();
    this.group.visible = false;
    const kind = planet.def.weather;
    const cfg = WEATHER[kind] || WEATHER.dust;
    this.cfg = cfg;
    this.count = Math.round(cfg.count * quality.particles * planet.params.weather.intensity);

    const positions = new Float32Array(this.count * 3);
    const speeds = new Float32Array(this.count);
    for (let i = 0; i < this.count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * cfg.spread * 2;
      positions[i * 3 + 1] = Math.random() * 110;
      positions[i * 3 + 2] = (Math.random() - 0.5) * cfg.spread * 2;
      speeds[i] = 0.6 + Math.random() * 0.8;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: cfg.color,
      size: cfg.size,
      transparent: true,
      opacity: kind === 'dust' ? 0.4 : 0.72,
      depthWrite: false,
      sizeAttenuation: true,
      blending: THREE.AdditiveBlending
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.speeds = speeds;
    this.group.add(this.points);
    this.wind = new THREE.Vector2(planet.def.weather === 'storm' ? 32 : 7, 3);
  }

  setVisible(v) {
    this.group.visible = v;
  }

  update(dt, cameraPos) {
    if (!this.group.visible) return;
    const pos = this.points.geometry.attributes.position;
    const arr = pos.array;
    const cfg = this.cfg;
    const spread = cfg.spread;
    const windX = this.wind.x * dt * this.planet.params.weather.intensity;
    const windZ = this.wind.y * dt;
    for (let i = 0; i < this.count; i++) {
      const iy = i * 3 + 1;
      arr[iy] -= cfg.speed * this.speeds[i] * dt;
      arr[i * 3] += windX;
      arr[i * 3 + 2] += windZ;
      if (arr[iy] < -8) {
        arr[iy] = 105 + Math.random() * 12;
        arr[i * 3] = cameraPos.x + (Math.random() - 0.5) * spread * 2;
        arr[i * 3 + 2] = cameraPos.z + (Math.random() - 0.5) * spread * 2;
      }
      if (Math.abs(arr[i * 3] - cameraPos.x) > spread * 1.5) arr[i * 3] = cameraPos.x + (Math.random() - 0.5) * spread;
      if (Math.abs(arr[i * 3 + 2] - cameraPos.z) > spread * 1.5) arr[i * 3 + 2] = cameraPos.z + (Math.random() - 0.5) * spread;
    }
    pos.needsUpdate = true;
    this.points.position.set(0, cameraPos.y - 50, 0);
  }

  dispose() {
    this.points.geometry.dispose();
    this.points.material.dispose();
    this.group.clear();
  }
}
