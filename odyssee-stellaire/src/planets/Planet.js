import * as THREE from 'three';
import { createAtmosphereGlow, createCloudShell, createSkyDome, createRings } from './Atmosphere.js';
import { createPlanetSurfaceMaterial } from './PlanetMaterial.js';
import { TerrainSystem, TERRAIN_DRAW_DISTANCE } from './TerrainSystem.js';
import { BiomeSpawner } from './BiomeSpawner.js';
import { WaterSystem } from './WaterSystem.js';
import { CloudSystem } from './CloudSystem.js';
import { WeatherSystem } from './WeatherSystem.js';
import { lodForAltitude, needsSurface, LOD } from './PlanetLOD.js';
import { clamp } from '../core/Noise.js';

// A planet owns its far view and its ground patch. Both share one height function.
export class Planet {
  constructor(params, assets, quality) {
    this.params = params;
    this.def = params.def;
    this.assets = assets;
    this.quality = quality;
    this.radius = params.radius;
    // One atmosphere thickness is 22 % of the planet radius.
    this.atmosphereHeight = this.radius * 0.22;
    this.worldSunDir = new THREE.Vector3(0.6, 0.5, 0.3).normalize();
    this.group = new THREE.Group();
    this.group.name = `planet:${params.name}`;
    this.surfaceGroup = new THREE.Group();
    this.surfaceGroup.position.y = -this.radius;
    this.group.add(this.surfaceGroup);

    this.landing = { x: 0, z: 0 };
    this.dayTime = 0.3;
    this.daylight = 1;
    this.lod = LOD.ORBIT;
    this.surfaceActive = false;
    this.time = 0;

    this._buildOrbitView();
    this._buildSurface();
  }

  _buildOrbitView() {
    const def = this.def;
    const p = this.params;

    this.sphereMaterial = createPlanetSurfaceMaterial(def, p.seed);
    const geo = new THREE.SphereGeometry(this.radius, 96, 64);
    this.sphere = new THREE.Mesh(geo, this.sphereMaterial);
    this.sphere.name = 'surface-sphere';
    this.sphere.receiveShadow = false;
    this.group.add(this.sphere);

    this.glow = createAtmosphereGlow(this.radius, def.sky.horizon, def.sky.top, this.atmosphereHeight);
    this.group.add(this.glow);

    this.cloudShell = createCloudShell(this.radius, def, p.seed);
    this.group.add(this.cloudShell);

    if (p.rings) {
      this.rings = createRings(p.rings.inner, p.rings.outer, p.rings.color, p.rings.tilt);
      this.group.add(this.rings);
    }

    this.moons = [];
    for (const moon of p.moons) {
      const mgeo = new THREE.SphereGeometry(moon.radius, 24, 16);
      const mmat = new THREE.MeshStandardMaterial({
        color: def.space.rock,
        roughness: 0.95,
        metalness: 0.02,
        flatShading: true
      });
      const mesh = new THREE.Mesh(mgeo, mmat);
      mesh.userData = moon;
      this.group.add(mesh);
      this.moons.push(mesh);
    }

    // A faint beacon so the player can pick a landing side from orbit.
    const beacon = new THREE.Mesh(
      new THREE.RingGeometry(this.radius * 0.035, this.radius * 0.05, 48),
      new THREE.MeshBasicMaterial({
        color: def.sky.sun,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    beacon.rotation.x = -Math.PI / 2;
    beacon.position.y = -this.radius * 0.995;
    this.group.add(beacon);
    this.beacon = beacon;
  }

  _buildSurface() {
    this.terrain = new TerrainSystem(this, this.quality);
    this.surfaceGroup.add(this.terrain.group);

    this.water = new WaterSystem(this, this.quality);
    this.water.addTo(this.surfaceGroup);

    this.biome = new BiomeSpawner(this, this.assets, this.quality);
    this.surfaceGroup.add(this.biome.group);

    this.groundClouds = new CloudSystem(this, this.quality);
    this.surfaceGroup.add(this.groundClouds.group);

    this.weather = new WeatherSystem(this, this.quality);
    this.surfaceGroup.add(this.weather.group);

    this.skyDome = createSkyDome(this.radius * 4.2, this.def);
    this.skyDome.visible = false;
    this.surfaceGroup.add(this.skyDome);

    // Landing marker ring on the ground.
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(16, 19, 48),
      new THREE.MeshBasicMaterial({ color: this.def.sky.sun, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = this.terrain.heightAt(0, 0) + 0.6;
    this.surfaceGroup.add(ring);
    this.landingRing = ring;
  }

  setSunDirection(dir) {
    this.sunDir = dir.clone();
    this.skyDome.material.uniforms.uSunDir.value.copy(dir);
    this.water.material?.uniforms?.uSunDir?.value.copy(dir);
  }

  // Real world direction to the star, used by the orbital atmosphere rim.
  setWorldSunDirection(dir) {
    this.worldSunDir.copy(dir).normalize();
  }

  setPosition(x, y, z) {
    this.group.position.set(x, y, z);
    this.group.updateMatrixWorld(true);
  }

  get position() {
    return this.group.position;
  }

  get approachPoint() {
    return new THREE.Vector3(this.group.position.x, this.group.position.y - this.radius, this.group.position.z);
  }

  altitudeOf(worldPos) {
    return worldPos.distanceTo(this.group.position) - this.radius;
  }

  groundHeightAt(worldX, worldZ) {
    return this.group.position.y - this.radius + this.terrain.heightAt(worldX - this.group.position.x, worldZ - this.group.position.z);
  }

  altitudeAboveGround(worldPos) {
    return worldPos.y - this.groundHeightAt(worldPos.x, worldPos.z);
  }

  // Altitude above the ground patch. Every system (atmosphere, fog, lights, LOD)
  // measures from the terrain the player can actually reach. Measuring from the
  // sphere put the ship 1800 u above the ground with a full fog wall, so the
  // ground was invisible on entry.
  altitudeRadial(worldPos) {
    return this.altitudeAboveGround(worldPos);
  }

  // 0 in space, 1 in the air. Hermitic smoothing hides the LOD switch.
  atmosphereFactor(worldPos) {
    const height = Math.max(1, this.atmosphereHeight);
    const a = clamp(1 - this.altitudeAboveGround(worldPos) / height, 0, 1);
    return a * a * (3 - 2 * a);
  }

  // Fog thick enough to hide the far edge of the ground and of the water, both
  // of which stop at TERRAIN_DRAW_DISTANCE.
  surfaceFogDensity() {
    return Math.max(this.def.sky.fogDensity * 1.8, 1.9 / TERRAIN_DRAW_DISTANCE);
  }

  fogDensityAt(worldPos) {
    return this.surfaceFogDensity() * (0.12 + 0.88 * this.atmosphereFactor(worldPos));
  }

  localGround(worldPos) {
    return new THREE.Vector2(worldPos.x - this.group.position.x, worldPos.z - this.group.position.z);
  }

  isInsideAtmosphere(worldPos) {
    return this.altitudeAboveGround(worldPos) < this.atmosphereHeight;
  }

  // Day / night only: safe to call while the system is frozen for a landing.
  updateDay(dt) {
    this.dayTime = (this.dayTime + dt / 480) % 1;
    const sunAngle = this.dayTime * Math.PI * 2;
    this.localSun = this.localSun || new THREE.Vector3(0.4, 0.8, 0.3);
    this.localSun.set(Math.cos(sunAngle) * 0.62, Math.sin(sunAngle), Math.cos(sunAngle * 0.5 + 1.1) * 0.3).normalize();
    this.daylight = Math.max(0, Math.min(1, (this.localSun.y + 0.18) / 0.72));
    // Dawn / dusk weight: peaks when the sun sits low above the horizon.
    this.sunsetK = Math.max(0, 1 - Math.abs(this.localSun.y - 0.12) / 0.42);
    if (this.skyDome) {
      const u = this.skyDome.material.uniforms;
      u.uSunDir.value.copy(this.localSun);
      u.uNight.value = 1 - this.daylight;
      if (u.uSunsetK) u.uSunsetK.value = this.sunsetK;
    }
    if (this.water && this.water.material) {
      const wu = this.water.material.uniforms;
      if (wu.uSunDir) wu.uSunDir.value.copy(this.localSun);
    }
    this.setSunDirection(this.localSun);
  }

  update(dt, cameraPos) {
    this.time += dt;
    this.updateDay(dt);
    const alt = this.altitudeAboveGround(cameraPos);
    this.lod = lodForAltitude(alt, this.atmosphereHeight);
    const wantSurface = alt < this.atmosphereHeight * 3.2;
    const factor = this.atmosphereFactor(cameraPos);

    this.sphere.rotation.y += dt * 0.004;
    this.cloudShell.rotation.y += dt * 0.010;


    for (const moon of this.moons) {
      const m = moon.userData;
      const a = m.phase + this.time * m.speed;
      moon.position.set(Math.cos(a) * m.distance, Math.sin(a * 0.4) * m.distance * 0.22, Math.sin(a) * m.distance);
    }

    if (this.glow.material.uniforms?.uSunDir) this.glow.material.uniforms.uSunDir.value.copy(this.worldSunDir);

    // Hide the low-detail sphere once the ground mesh can cover the view, and the
    // reverse on takeoff. Entry VFX mask the switch.
    this.sphere.visible = alt > 380;
    // Crossfade with the inner sky dome instead of a hard pop.
    if (this.glow.material.uniforms?.uFade) this.glow.material.uniforms.uFade.value = 1 - factor;
    if (this.skyDome.material.uniforms?.uHaze) this.skyDome.material.uniforms.uHaze.value = factor;
    this.glow.visible = alt > 60 && factor < 0.995;
    this.cloudShell.visible = alt > 700;
    this.surfaceGroup.visible = wantSurface || alt < 900;
    this.skyDome.visible = this.surfaceGroup.visible && alt < this.atmosphereHeight * 2.2;
    this.landingRing.visible = alt < 2200 && this.surfaceGroup.visible;

    if (this.surfaceGroup.visible) {
      const g = this.localGround(cameraPos);
      if (alt < this.atmosphereHeight * 3) {
        this.terrain.ensureAround(g.x, g.y, Math.max(0, alt));
        this.biome.refresh(g.x, g.y);
      }
      this.terrain.setVisible(alt < 900);
      this.biome.setVisible(alt < 620);
      this.water.follow(g.x, g.y);
      this.water.update(dt);
      this.groundClouds.setVisible(alt < 1400);
      this.groundClouds.update(dt, cameraPos);
      this.weather.setVisible(alt < 500);
      this.weather.update(dt, cameraPos);
      this.skyDome.position.set(cameraPos.x - this.group.position.x, 0, cameraPos.z - this.group.position.z);
      this.skyDome.material.uniforms.uTime.value = this.time;
      this.landingRing.material.opacity = 0.18 + 0.12 * Math.sin(this.time * 1.6);
    }

  }

  dispose() {
    this.terrain.dispose();
    this.biome.dispose();
    this.water.dispose();
    this.groundClouds.dispose();
    this.weather.dispose();
    this.sphere.geometry.dispose();
    this.sphereMaterial.dispose();
    this.glow.geometry.dispose();
    this.glow.material.dispose();
    this.cloudShell.geometry.dispose();
    this.cloudShell.material.dispose();
    this.skyDome.geometry.dispose();
    this.skyDome.material.dispose();
    this.rings?.geometry.dispose();
    this.rings?.material.dispose();
    for (const m of this.moons) {
      m.geometry.dispose();
      m.material.dispose();
    }
    this.beacon.geometry.dispose();
    this.beacon.material.dispose();
    this.landingRing.geometry.dispose();
    this.landingRing.material.dispose();
    this.group.clear();
  }
}
