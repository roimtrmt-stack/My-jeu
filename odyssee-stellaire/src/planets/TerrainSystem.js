import * as THREE from 'three';
import { createHeightField } from './HeightField.js';
import { noise2, clamp } from '../core/Noise.js';

// Fine grain detail so the ground does not read as flat painted polygons.
const texCache = new Map();
function terrainTexture(id) {
  if (texCache.has(id)) return texCache.get(id);
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const x = i % size;
    const y = (i / size) | 0;
    let v = noise2(x * 0.14, y * 0.14, 31) * 0.5 + 0.5;
    v = v * 0.6 + (noise2(x * 0.55, y * 0.55, 77) * 0.5 + 0.5) * 0.4;
    const shade = 132 + v * 118;
    img.data[i * 4] = shade;
    img.data[i * 4 + 1] = shade;
    img.data[i * 4 + 2] = shade;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  texCache.set(id, tex);
  return tex;
}

// Quadtree LOD over the landing patch.
//
// Level 0 is one square of ROOT_SIZE, centred on the landing point. A node splits
// into four children while the camera is closer than size * 2.3. Leaf meshes are
// closed with vertical skirts, so two neighbours of different resolution never
// show a crack. The build is budgeted per frame: the parent stays on screen until
// the child meshes exist.
const MAX_LEVEL = 6;
const MIN_SIZE = 640;
// The root covers the whole patch plane, so a landing anywhere on the planet
// always finds its quadtree.
const ROOT_SIZE = MIN_SIZE * Math.pow(2, MAX_LEVEL);
const SPLIT_FACTOR = 2.3;
const KEEP_FACTOR = SPLIT_FACTOR * 1.6;
const BUILD_BUDGET = 6; // chunks built per frame, never the whole view at once
const DETAIL_SPACING = 26; // world units between two vertices
// Normals are sampled from the height function, never from the chunk geometry,
// and with a fixed step in world units. Neighbouring chunks then get the same
// normal on their shared edge, so no dark seam appears between squares.
const NORMAL_EPS = 6;
// The quadtree is only re-evaluated after the camera has really moved.
const MOVE_THRESHOLD = 20;

// Surface response per biome: ice and crystal reflect, soil stays matte.
const SURFACE_LOOK = {
  lush: { roughness: 0.9, metalness: 0.02, bump: 0.9 },
  desert: { roughness: 0.92, metalness: 0.02, bump: 0.9 },
  cryo: { roughness: 0.35, metalness: 0.06, bump: 0.5 },
  toxic: { roughness: 0.6, metalness: 0.08, bump: 0.8 },
  volcanic: { roughness: 0.78, metalness: 0.05, bump: 1.1 },
  ocean: { roughness: 0.55, metalness: 0.05, bump: 0.35 },
  crystal: { roughness: 0.28, metalness: 0.25, bump: 0.7, emissive: 0.22 },
  dead: { roughness: 0.95, metalness: 0.02, bump: 0.95 },
  default: { roughness: 0.9, metalness: 0.02, bump: 0.9 }
};
// Radius the ground covers around the camera. The water plane and the fog use
// the same value, so nothing is drawn past the edge of the terrain.
export const TERRAIN_DRAW_DISTANCE = 2200;
const MAX_DRAW_DISTANCE = TERRAIN_DRAW_DISTANCE;
// Radius of the planet curve seen on the ground. 12 000 puts the horizon about
// 200 units lower at the edge of the drawn patch: round, but still walkable.
export const PLANET_CURVE_RADIUS = 12000;

export class TerrainSystem {
  constructor(planet, quality) {
    this.planet = planet;
    this.quality = quality;
    this.field = createHeightField({
      seed: planet.params.seed,
      radius: planet.params.radius,
      amplitude: planet.params.terrain.amplitude,
      frequency: planet.params.terrain.frequency,
      octaves: planet.params.terrain.octaves,
      ridged: planet.params.terrain.ridged,
      waterLevel: planet.params.terrain.waterLevel,
      // A wide curve: the ground bends away from the pilot like a real world,
      // and physics follows it because heightAt owns the same term.
      curvature: true,
      curveRadius: PLANET_CURVE_RADIUS
    });
    this.segments = quality.terrainSegments;
    this.group = new THREE.Group();
    this.group.name = 'terrain';
    this.group.visible = false;
    this.chunks = new Map();
    this.camera = new THREE.Vector3(1e9, 0, 1e9);
    this.built = 0;
    this.disposed = 0;
    this._colors = {
      low: new THREE.Color(planet.def.terrain.colorLow),
      mid: new THREE.Color(planet.def.terrain.colorMid),
      high: new THREE.Color(planet.def.terrain.colorHigh),
      rock: new THREE.Color(planet.def.terrain.colorRock),
      sand: new THREE.Color(planet.def.terrain.colorSand),
      // Peaks turn to frost, except on burning worlds.
      snow: planet.def.id === 'volcanic'
        ? new THREE.Color(planet.def.terrain.colorSand).lerp(new THREE.Color(0x2a1410), 0.5)
        : new THREE.Color(0xeef4ff)
    };
    this._tmpColor = new THREE.Color();
    this._buildMaterial();
  }

  heightAt(x, z) {
    return this.field.heightAt(x, z);
  }

  slopeAt(x, z) {
    return this.field.slopeAt(x, z);
  }

  _buildMaterial() {
    const def = this.planet.def;
    const map = terrainTexture(def.id);
    const look = SURFACE_LOOK[def.id] ?? SURFACE_LOOK.default;
    this.material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: look.roughness,
      metalness: look.metalness,
      flatShading: false,
      map,
      bumpMap: map,
      bumpScale: look.bump,
      // Crystal worlds glow from inside.
      emissive: look.emissive ? new THREE.Color(def.sky.sun) : new THREE.Color(0x000000),
      emissiveIntensity: look.emissive ? 0.22 : 0,
      // Skirt quads face either way, depending on the chunk border.
      side: THREE.DoubleSide
    });
  }

  setVisible(v) {
    this.group.visible = v;
  }

  // Quadtree pass: choose the leaves for this camera, build a few of them, and
  // free the chunks that are now far away.
  ensureAround(x, z, altitude = 0, force = false) {
    const y = Math.max(0, altitude);
    const moved = Math.abs(x - this.camera.x) + Math.abs(z - this.camera.z) + Math.abs(y - this.camera.y);
    // Same spot: keep the quadtree as it is, so the CPU stays idle.
    if (!force && moved < MOVE_THRESHOLD) return;
    this.camera.set(x, y, z);
    const desired = new Map();
    this._collect(0, 0, 0, desired);

    const queue = [];
    for (const [key, node] of desired) {
      if (!this.chunks.has(key)) queue.push(node);
    }
    queue.sort((a, b) => a.d - b.d);
    let built = 0;
    for (const node of queue) {
      if (!force && built >= BUILD_BUDGET) break;
      this._build(node);
      built++;
    }

    // VRAM recycling: drop chunks the camera has left behind. The margin keeps a
    // just-left leaf alive, so the view never opens a hole.
    for (const [key, chunk] of this.chunks) {
      const d = Math.hypot(chunk.x - x, chunk.z - z);
      if (d > chunk.size * KEEP_FACTOR * 1.5) {
        this.group.remove(chunk.mesh);
        chunk.mesh.geometry.dispose();
        this.chunks.delete(key);
        this.disposed++;
      }
    }
  }

  _collect(level, ix, iz, out) {
    const size = ROOT_SIZE / Math.pow(2, level);
    const half = ROOT_SIZE / 2;
    const x = -half + (ix + 0.5) * size;
    const z = -half + (iz + 0.5) * size;
    const d = Math.hypot(x - this.camera.x, z - this.camera.z, this.camera.y);

    if (level < MAX_LEVEL && d < size * SPLIT_FACTOR) {
      for (let j = 0; j < 2; j++) {
        for (let i = 0; i < 2; i++) this._collect(level + 1, ix * 2 + i, iz * 2 + j, out);
      }
      return;
    }
    if (d > Math.max(size * SPLIT_FACTOR, MAX_DRAW_DISTANCE)) return;
    out.set(`${level}:${ix}:${iz}`, { key: `${level}:${ix}:${iz}`, level, ix, iz, x, z, size, d });
  }

  // Colour from the shape alone: sand at the water line, grass on the plains,
  // darker vegetation under the ridge line, bare rock on the top, frost above,
  // and rock again on every steep face.
  _colorAt(x, z, h, normalY, out) {
    const t = this.planet.params.terrain;
    const water = t.waterLevel;
    const c = this._colors;
    // Noise on the threshold stops the colour bands from reading as rings.
    const jitter = (noise2(x * 0.02, z * 0.02, 5) * 0.5) * 0.07;
    const hn = clamp((h - water) / Math.max(1, t.amplitude * 1.9) + jitter, 0, 1);
    if (hn < 0.05) out.copy(c.sand).lerp(c.low, clamp(hn / 0.05, 0, 1));
    else if (hn < 0.42) out.copy(c.low).lerp(c.mid, clamp((hn - 0.05) / 0.37, 0, 1));
    else if (hn < 0.7) out.copy(c.mid).lerp(c.high, clamp((hn - 0.42) / 0.28, 0, 1));
    else out.copy(c.high).lerp(c.snow, clamp((hn - 0.7) / 0.13, 0, 1));

    // Slope rule: grass never grows on a cliff. normalY is 1 on flat ground and
    // falls towards 0 on a vertical face.
    const slopeFactor = clamp((0.85 - normalY) * 6, 0, 1);
    out.lerp(c.rock, slopeFactor * 0.92);

    const variation = noise2(x * 0.012, z * 0.012, 7) * 0.5 + 0.5;
    out.offsetHSL(0, 0, (variation - 0.5) * 0.14);
    return out;
  }

  _build(node) {
    if (this.chunks.has(node.key)) return;
    const size = node.size;
    const segs = clamp(Math.round(size / DETAIL_SPACING), 6, 26);
    const n = segs + 1;
    const step = size / segs;
    const ox = node.x - size / 2;
    const oz = node.z - size / 2;
    const skirtDepth = size * 0.05 + 1.0;

    const top = n * n;
    // Perimeter loop, used to extrude the skirt.
    const ring = [];
    for (let ix = 0; ix < segs; ix++) ring.push(ix);
    for (let iz = 1; iz <= segs; iz++) ring.push(iz * n + segs);
    for (let ix = segs - 1; ix >= 0; ix--) ring.push(segs * n + ix);
    for (let iz = segs - 1; iz >= 1; iz--) ring.push(iz * n);

    const count = top + ring.length;
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const uvs = new Float32Array(count * 2);
    const TILE = 9; // world units per texture tile
    const tmp = this._tmpColor;

    for (let iz = 0; iz < n; iz++) {
      for (let ix = 0; ix < n; ix++) {
        const i = iz * n + ix;
        const x = ox + ix * step;
        const z = oz + iz * step;
        const h = this.field.heightAt(x, z);
        positions[i * 3] = x;
        positions[i * 3 + 1] = h;
        positions[i * 3 + 2] = z;
        uvs[i * 2] = x / TILE;
        uvs[i * 2 + 1] = z / TILE;
        // Colour from the shape only, not from the planet curve.
        const raw = this.field.rawAt(x, z);
        // Normal by finite differences of the raw shape: the slope rule needs the
        // real face angle, not the planet curve.
        const colorNormal = this.field.normalAt(x, z, Math.max(2, step * 0.5), this.field.rawAt);
        this._colorAt(x, z, raw, colorNormal.y, tmp);
        // Lighting normal: fixed sampling step, so every chunk agrees on the
        // edge it shares with its neighbour.
        const ln = this.field.normalAt(x, z, NORMAL_EPS);
        normals[i * 3] = ln.x;
        normals[i * 3 + 1] = ln.y;
        normals[i * 3 + 2] = ln.z;
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
      }
    }

    // Skirt vertices: same border points, pushed down along the planet radius.
    for (let k = 0; k < ring.length; k++) {
      const src = ring[k];
      const dst = top + k;
      positions[dst * 3] = positions[src * 3];
      positions[dst * 3 + 1] = positions[src * 3 + 1] - skirtDepth;
      positions[dst * 3 + 2] = positions[src * 3 + 2];
      normals[dst * 3] = normals[src * 3];
      normals[dst * 3 + 1] = normals[src * 3 + 1];
      normals[dst * 3 + 2] = normals[src * 3 + 2];
      colors[dst * 3] = colors[src * 3];
      colors[dst * 3 + 1] = colors[src * 3 + 1];
      colors[dst * 3 + 2] = colors[src * 3 + 2];
      uvs[dst * 2] = uvs[src * 2];
      uvs[dst * 2 + 1] = uvs[src * 2 + 1];
    }

    const indices = new Uint32Array(segs * segs * 6 + ring.length * 6);
    let p = 0;
    for (let iz = 0; iz < segs; iz++) {
      for (let ix = 0; ix < segs; ix++) {
        const a = iz * n + ix;
        const b = a + 1;
        const c = a + n;
        const d = c + 1;
        indices[p++] = a; indices[p++] = c; indices[p++] = b;
        indices[p++] = b; indices[p++] = c; indices[p++] = d;
      }
    }
    for (let k = 0; k < ring.length; k++) {
      const next = (k + 1) % ring.length;
      const a = ring[k];
      const b = ring[next];
      const a2 = top + k;
      const b2 = top + next;
      indices[p++] = a; indices[p++] = a2; indices[p++] = b;
      indices[p++] = b; indices[p++] = a2; indices[p++] = b2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    geo.computeBoundingSphere();

    const mesh = new THREE.Mesh(geo, this.material);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.userData.ground = true;
    this.group.add(mesh);

    node.mesh = mesh;
    this.chunks.set(node.key, node);
    this.built++;
  }

  // Build the whole visible patch now (landing time), so nothing pops in.
  warm(x, z) {
    this.ensureAround(x, z, 0, true);
  }

  get stats() {
    return { chunks: this.chunks.size, built: this.built, disposed: this.disposed };
  }

  dispose() {
    for (const chunk of this.chunks.values()) chunk.mesh.geometry.dispose();
    this.chunks.clear();
    this.material.dispose();
    this.group.clear();
  }
}
