import * as THREE from 'three';
import { Rng, hashString } from '../core/Noise.js';
import { generatePlanet } from '../planets/PlanetGenerator.js';
import { Planet } from '../planets/Planet.js';
import { SpaceStation } from './SpaceStation.js';
import { AnomalySystem } from './AnomalySystem.js';
import { Star } from './Star.js';
import { Starfield } from './Starfield.js';
import { AsteroidField } from './AsteroidField.js';
import { GAME } from '../config/game.config.js';

// One visitable star system: star, planets, station, anomaly.
export class StarSystem {
  constructor(systemData, assets, quality) {
    this.data = systemData;
    this.seed = systemData.seed;
    this.assets = assets;
    this.quality = quality;
    this.group = new THREE.Group();
    this.group.name = `system:${systemData.name}`;
    this.planets = [];
    this.station = null;
    this.anomaly = null;
    this.time = 0;
    this.frozen = false;
    this._disposables = [];

    this.starfield = new Starfield();
    this.group.add(this.starfield.points);
    this._disposables.push(this.starfield);

    this.star = new Star(systemData.star, GAME.space.starRadius);
    this.group.add(this.star.group);
    this._disposables.push(this.star);

    // Rock belts between the orbits: something to dodge, and something to look at.
    this.asteroids = new AsteroidField(this.assets, this.seed, {
      inner: GAME.space.planetDistanceMin * 0.75,
      outer: GAME.space.planetDistanceMax * 0.9
    });
    this.group.add(this.asteroids.group);
    this._disposables.push(this.asteroids);

    this._buildPlanets();
    this._buildStation();
    this._buildAnomaly();
  }

  // The star sits at the origin, so every planet gets its own sun direction.
  _updateSunDirections() {
    for (const p of this.planets) {
      const dir = p.position.clone().negate().normalize();
      p.setSunDirection(dir);
      p.setWorldSunDirection(dir);
    }
  }

  _buildPlanets() {
    const rng = new Rng(this.seed);
    const count = this.data.planetCount;
    const baseAngle = rng.float(0, Math.PI * 2);
    // A lush world always exists in the starting system.
    for (let i = 0; i < count; i++) {
      // The last world of a haunted system is the anomaly planet: hostile, rich,
      // and guarded by giant trees.
      const forcedType = i === 0 && this.data.hasStation
        ? 'lush'
        : i === count - 1 && this.data.hasAnomaly
          ? 'anomaly'
          : null;
      const params = generatePlanet({ systemSeed: this.seed, index: i, type: forcedType });
      const planet = new Planet(params, this.assets, this.quality);
      const dist = GAME.space.planetDistanceMin + i * GAME.space.planetSpacing + rng.float(-900, 900);
      const angle = baseAngle + i * 2.399 + rng.float(-0.22, 0.22);
      const y = rng.float(-700, 700);
      planet.setPosition(Math.cos(angle) * dist, y, Math.sin(angle) * dist);
      planet.orbit = { dist, angle, y, speed: 0.0025 / (1 + i * 0.45) };
      this.group.add(planet.group);
      this.planets.push(planet);
    }
  }

  _buildStation() {
    if (!this.data.hasStation) return;
    const p = this.planets[0];
    const pos = p.position.clone();
    const dir = new THREE.Vector3(-pos.x, 0, -pos.z).normalize();
    pos.addScaledVector(dir, 2600).add(new THREE.Vector3(0, 900, 0));
    this.station = new SpaceStation(this.assets, pos);
    this.group.add(this.station.group);
  }

  _buildAnomaly() {
    if (!this.data.hasAnomaly) return;
    const rng = new Rng((this.data.anomalySeed || 7) + 13);
    const biggest = this.planets.reduce((m, p) => Math.max(m, p.radius), 1800);
    const anomaly = new AnomalySystem(hashString(`${this.seed}:anomaly`), this.assets, biggest * 2);
    // Far away, and never on the direct route from the spawn point.
    const a = rng.float(0, Math.PI * 2);
    const d = rng.float(150000, 210000);
    const away = this.planets[0].position.clone().normalize().multiplyScalar(-1);
    const dir = new THREE.Vector3(Math.cos(a), rng.float(-0.15, 0.15), Math.sin(a)).normalize();
    if (dir.dot(away) < 0.2) dir.negate();
    anomaly.setPosition(dir.x * d, dir.y * d + 1200, dir.z * d);
    this.group.add(anomaly.group);
    this.anomaly = anomaly;
  }

  get spawnPoint() {
    const p = this.planets[0];
    // Stand off the lit limb so the first frame shows a readable, sunlit world.
    const toStar = p.position.clone().negate().normalize();
    const dir = toStar.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.5);
    dir.y = 0.28;
    dir.normalize();
    return p.position.clone().addScaledVector(dir, p.radius * 3.1);
  }

  nearestPlanet(pos, max = Infinity) {
    let best = null;
    let bestD = max;
    for (const p of this.planets) {
      const d = pos.distanceTo(p.position) - p.radius;
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  planetByIndex(i) {
    return this.planets[Math.max(0, Math.min(this.planets.length - 1, i))];
  }

  // World position of a landing site on the equator-facing pole of a planet.
  landingPoint(planet) {
    return planet.approachPoint;
  }

  update(dt, cameraPos, shipPos) {
    // Frozen while the player is on the ground: the planet must not orbit away
    // under the walker's feet.
    if (this.frozen) {
      // Still run the day / night clock so the landed sky keeps moving.
      for (const p of this.planets) p.updateDay(dt);
      this.anomaly?.update(dt, shipPos || cameraPos);
      return;
    }
    this.time += dt;
    this.star.update(dt);
    this._updateSunDirections();
    for (const p of this.planets) {
      const pos = p.position;
      const a = (p.orbit?.angle || 0) + this.time * (p.orbit?.speed || 0);
      if (p.orbit) {
        p.setPosition(Math.cos(a) * p.orbit.dist, p.orbit.y, Math.sin(a) * p.orbit.dist);
      }
      p.update(dt, cameraPos);
    }
    this.station?.update(dt);
    this.anomaly?.update(dt, shipPos || cameraPos);
  }

  dispose() {
    for (const p of this.planets) p.dispose();
    this.station?.dispose();
    this.anomaly?.dispose();
    for (const d of this._disposables) d.dispose();
    this.group.clear();
  }
}
