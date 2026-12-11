// Loads every pack asset once and hands out clones or instanced copies.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import manifest from './pack.manifest.json';

export class AssetManager {
  constructor() {
    this.gltfLoader = new GLTFLoader();
    this.objLoader = new OBJLoader();
    this.texLoader = new THREE.TextureLoader();
    this.cache = new Map();
    this.instancedCache = new Map();
    this.manifest = manifest;
    this.loaded = 0;
    this.total = 0;
  }

  async loadAll(onProgress = () => {}) {
    const jobs = [];
    const see = (path, kind) => jobs.push({ path, kind, key: path });

    see(manifest.ships.player.path, 'gltf');
    see(manifest.ships.alt.path, 'gltf');
    see(manifest.stations.orbital.path, 'obj');
    see(manifest.anomalies.shell.path, 'obj');
    for (const p of Object.values(manifest.skyboxes)) see(p, 'texture');

    const species = new Set();
    for (const b of Object.values(manifest.biomes)) {
      for (const list of [b.trees, b.plants, b.rocks]) for (const p of list) species.add(p);
    }
    for (const p of species) see(p, 'gltf');

    this.total = jobs.length;
    this.loaded = 0;
    let index = 0;
    const concurrency = 6;
    const workers = Array.from({ length: concurrency }, async () => {
      while (index < jobs.length) {
        const job = jobs[index++];
        try {
          await this._loadOne(job);
        } catch (e) {
          console.warn('[assets] échec du chargement', job.path, e.message);
        }
        this.loaded++;
        onProgress(this.loaded / this.total, job.path);
      }
    });
    await Promise.all(workers);
    return this;
  }

  async _loadOne({ path, kind }) {
    if (this.cache.has(path)) return this.cache.get(path);
    let value;
    const full = '/' + path;
    if (kind === 'texture') {
      value = await this.texLoader.loadAsync(full);
      value.colorSpace = THREE.SRGBColorSpace;
      value.mapping = THREE.EquirectangularReflectionMapping;
    } else if (kind === 'gltf') {
      const gltf = await this.gltfLoader.loadAsync(full);
      value = gltf.scene;
      normalizeMaterials(value);
    } else if (kind === 'obj') {
      const mtlPath = full.replace(/\.obj$/, '.mtl');
      try {
        const mtl = await new MTLLoader().loadAsync(mtlPath);
        mtl.preload();
        this.objLoader.setMaterials(mtl);
      } catch {
        // Some packs ship a .mtl without a texture path: fall back to a plain material.
      }
      value = await this.objLoader.loadAsync(full);
      normalizeMaterials(value);
    }
    this.cache.set(path, value);
    return value;
  }

  get(path) {
    return this.cache.get(path);
  }

  clone(path) {
    const src = this.cache.get(path);
    if (!src) {
      console.warn('[assets] absent', path);
      return null;
    }
    return src.clone(true);
  }

  // Clone and normalize a model: scale to a target size, sit on the ground, face forward.
  prepare(path, { length = 10, forward = '-z', recenter = true, shadow = true } = {}) {
    const model = this.clone(path);
    if (!model) return null;
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);
    const longestAxis = size.x > size.z ? 'x' : 'z';
    const longest = Math.max(size.x, size.y, size.z) || 1;
    const scale = length / longest;
    model.scale.setScalar(scale);
    if (longestAxis === 'x') model.rotation.y = Math.PI / 2;

    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = shadow;
        o.receiveShadow = shadow;
        o.frustumCulled = false;
        if (o.material) {
          o.material.side = THREE.DoubleSide;
        }
      }
    });

    if (recenter) {
      model.updateMatrixWorld(true);
      const b2 = new THREE.Box3().setFromObject(model);
      const c = new THREE.Vector3();
      b2.getCenter(c);
      const holder = new THREE.Group();
      model.position.sub(new THREE.Vector3(c.x, b2.min.y, c.z));
      if (forward === '+z') model.rotation.y += Math.PI;
      holder.add(model);
      holder.userData.size = new THREE.Vector3(size.x * scale, size.y * scale, size.z * scale);
      return holder;
    }
    return model;
  }

  // Build InstancedMesh copies (one per sub-mesh) so a species costs 1-2 draw calls.
  instanced(path, transforms, { scaleRange = [0.8, 1.4], shadow = true } = {}) {
    const src = this.cache.get(path);
    if (!src) return null;
    const group = new THREE.Group();
    const meshes = [];
    src.updateMatrixWorld(true);
    src.traverse((o) => { if (o.isMesh) meshes.push(o); });
    if (!meshes.length) return null;

    const count = transforms.length;
    const white = new THREE.Color(0xffffff);
    const useColor = transforms.some((t) => t.color);
    for (const mesh of meshes) {
      const geo = mesh.geometry.clone();
      const mat = mesh.material.clone ? mesh.material.clone() : mesh.material;
      const inst = new THREE.InstancedMesh(geo, mat, count);
      // Per-instance tint breaks the carbon-copy look without a new material.
      if (useColor) {
        inst.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
        transforms.forEach((t, i) => inst.setColorAt(i, t.color ?? white));
        inst.instanceColor.needsUpdate = true;
      }
      inst.castShadow = shadow;
      inst.receiveShadow = shadow;
      inst.frustumCulled = true;
      const m = new THREE.Matrix4();
      transforms.forEach((t, i) => {
        const s = t.scale ?? 1;
        m.compose(
          t.position,
          t.quaternion ?? new THREE.Quaternion().setFromEuler(new THREE.Euler(0, t.rotation ?? 0, 0)),
          new THREE.Vector3(s, s, s)
        );
        inst.setMatrixAt(i, m);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.userData.sourcePath = path;
      group.add(inst);
    }
    group.userData.isInstanced = true;
    return group;
  }

  skybox(key) {
    return this.cache.get(this.manifest.skyboxes[key]);
  }

  getShipModel(key = 'player') {
    const cfg = this.manifest.ships[key];
    return this.prepare(cfg.path, { length: cfg.length, forward: cfg.forward });
  }

  getStationModel() {
    return this.prepare(this.manifest.stations.orbital.path, { length: this.manifest.stations.orbital.length, shadow: true });
  }

  getAnomalyShell() {
    return this.prepare(this.manifest.anomalies.shell.path, { length: this.manifest.anomalies.shell.length, shadow: false });
  }

  biomeAssets(biomeId, kind) {
    const list = this.manifest.biomes[biomeId]?.[kind] || [];
    return list.filter((p) => this.cache.has(p));
  }

  dispose() {
    for (const value of this.cache.values()) {
      value.traverse?.((o) => {
        if (o.isMesh) {
          o.geometry?.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const mat of mats) {
            if (!mat) continue;
            for (const t of Object.values(mat)) if (t && t.isTexture) t.dispose();
            mat.dispose();
          }
        }
      });
      if (value.isTexture) value.dispose();
    }
    this.cache.clear();
  }
}

function normalizeMaterials(root) {
  const seen = new Set();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const mat of mats) {
      if (!mat || seen.has(mat)) continue;
      seen.add(mat);
      if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
      mat.side = THREE.DoubleSide;
      if (mat.transparent && mat.alphaTest === 0) mat.depthWrite = true;
      mat.envMapIntensity = 0.6;
    }
  });
}
