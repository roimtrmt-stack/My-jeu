import * as THREE from 'three';
import { mulberry32, noise2 } from '../core/Noise.js';

// Deterministic cell size. Every cell derives its own seed from its grid index,
// so the same place always grows the same trees, rocks and plants.
const CELL = 480;
const CELL_RADIUS = 1;
const UP_AXIS = new THREE.Vector3(0, 1, 0);

// Scatters instanced pack flora and rocks on the heightfield.
export class BiomeSpawner {
  constructor(planet, assets, quality) {
    this.planet = planet;
    this.assets = assets;
    this.quality = quality;
    this.group = new THREE.Group();
    this.group.name = 'biome';
    this.group.visible = false;
    this.center = { x: 1e9, z: 1e9 };
    this.built = [];
    this.colliders = [];
    this.cell = { x: 1e9, z: 1e9 };
  }

  setVisible(v) {
    this.group.visible = v;
  }

  clear() {
    for (const g of this.built) {
      this.group.remove(g);
      g.traverse((o) => {
        if (o.isInstancedMesh) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
    }
    this.built.length = 0;
  }

  refresh(x, z, force = false) {
    // Rebuild only when the player crosses into another cell.
    const cix = Math.round(x / CELL);
    const ciz = Math.round(z / CELL);
    if (!force && cix === this.cell.x && ciz === this.cell.z) return;
    this.cell = { x: cix, z: ciz };
    this.center = { x, z };
    this.build(x, z, cix, ciz);
  }

  // Stable seed for one cell of one planet.
  _cellSeed(cix, ciz) {
    return (this.planet.params.seed ^ Math.imul(cix, 73856093) ^ Math.imul(ciz, 19349663)) >>> 0;
  }

  build(cx, cz, cix = Math.round(cx / CELL), ciz = Math.round(cz / CELL)) {
    this.clear();
    this.colliders.length = 0;
    const field = this.planet.terrain.field;
    const def = this.planet.def;
    const biome = def.flora;
    const density = def.vegetation * this.quality.vegetation;

    const treePaths = this.assets.biomeAssets(biome, 'trees');
    const plantPaths = this.assets.biomeAssets(biome, 'plants');
    const rockPaths = this.assets.biomeAssets(biome, 'rocks');

    const cells = (CELL_RADIUS * 2 + 1) ** 2;
    // The anomaly world grows trees ten times taller than the pilot.
    const giant = def.id === 'anomaly' ? 4.2 : 1;
    const lists = [
      { kind: 'tree', paths: treePaths, count: Math.round(26 * density * (giant > 1 ? 0.55 : 1)), scale: [2.2 * giant, 4.6 * giant], minDist: 15 * giant, slopeMax: 0.35 },
      { kind: 'plant', paths: plantPaths, count: Math.round(36 * density), scale: [1.0, 2.8], minDist: 5, slopeMax: 0.5 },
      { kind: 'rock', paths: rockPaths, count: Math.round(8 * (0.5 + density)), scale: [0.9, 3.2], minDist: 14, slopeMax: 0.7 }
    ];

    const placed = [];
    const water = def.terrain.waterLevel;
    const maxObjects = Math.round(780 * this.quality.vegetation);
    const landing = this.planet.landing;

    for (const spec of lists) {
      if (!spec.paths.length) continue;
      const buckets = new Map(spec.paths.map((p) => [p, []]));
      const perCell = Math.max(1, Math.round(spec.count));

      for (let dz = -CELL_RADIUS; dz <= CELL_RADIUS; dz++) {
        for (let dx = -CELL_RADIUS; dx <= CELL_RADIUS; dx++) {
          const gx = cix + dx;
          const gz = ciz + dz;
          // Fixed order and a fixed seed: the cell always gives the same plants.
          const rnd = mulberry32(this._cellSeed(gx, gz));
          const ox = gx * CELL;
          const oz = gz * CELL;
          let made = 0;
          let attempts = 0;
          while (made < perCell && attempts < perCell * 14 && placed.length < maxObjects) {
            attempts++;
            const x = ox + rnd() * CELL;
            const z = oz + rnd() * CELL;
            const h = field.heightAt(x, z);
            if (h < water + 2.5) continue;
            if (field.slopeAt(x, z) > spec.slopeMax) continue;
            // Clearlings and thickets instead of a uniform carpet.
            const patch = noise2(x * 0.0011, z * 0.0011, 23 + spec.count) * 0.5 + 0.5;
            if (rnd() > patch * 1.5) continue;
            if (Math.hypot(x - landing.x, z - landing.z) < 26) continue;
            let tooClose = false;
            for (const p of placed) {
              if ((p.x - x) ** 2 + (p.z - z) ** 2 < spec.minDist ** 2) {
                tooClose = true;
                break;
              }
            }
            if (tooClose) continue;
            placed.push({ x, z });
            made++;
            const path = spec.paths[Math.floor(rnd() * spec.paths.length)];
            const s = spec.scale[0] + rnd() * (spec.scale[1] - spec.scale[0]);
            const hue = (rnd() - 0.5) * 0.06;
            const color = new THREE.Color(1, 1, 1).offsetHSL(hue, (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.12);
            // Align the trunk on the local surface normal, then turn at random
            // around it. Half lean, so the plants do not look glued flat.
            const nrm = field.normalAt(x, z);
            const up = UP_AXIS;
            const lean = new THREE.Vector3(nrm.x, nrm.y, nrm.z).lerp(up, 0.55).normalize();
            const quaternion = new THREE.Quaternion()
              .setFromUnitVectors(up, lean)
              .multiply(new THREE.Quaternion().setFromAxisAngle(up, rnd() * Math.PI * 2));
            buckets.get(path).push({
              position: new THREE.Vector3(x, h - 0.3, z),
              quaternion,
              scale: s,
              color
            });
            // Trunks and boulders stop the walker; plants do not.
            if (spec.kind === 'tree') {
              this.colliders.push({ x, z, r: 1.1 + s * 0.5, baseY: h, h: 16 * s });
            } else if (spec.kind === 'rock') {
              this.colliders.push({ x, z, r: 1.6 + s * 0.9, baseY: h, h: 6 * s });
            }
          }
        }
      }

      for (const [path, transforms] of buckets) {
        if (!transforms.length) continue;
        const inst = this.assets.instanced(path, transforms, { shadow: true });
        if (!inst) continue;
        if (def.id === 'crystal') {
          inst.traverse((o) => {
            if (o.isInstancedMesh) {
              o.material = o.material.clone();
              o.material.emissive = new THREE.Color(def.sky.sun);
              o.material.emissiveIntensity = 0.55;
            }
          });
        }
        this.group.add(inst);
        this.built.push(inst);
      }
    }
  }

  dispose() {
    this.clear();
  }
}
