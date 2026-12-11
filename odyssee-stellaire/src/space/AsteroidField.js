import * as THREE from 'three';
import { Rng } from '../core/Noise.js';

// Belt of large rocks built from the pack models. Each instance is normalised so
// the drawn size matches its collision sphere exactly.
const ROCK_PATHS = [
  'packs/flora/Rock_Medium_1.gltf',
  'packs/flora/Rock_Medium_2.gltf',
  'packs/flora/Rock_Medium_3.gltf',
  'packs/alien/Rock_Large_1.gltf',
  'packs/alien/Rock_Large_2.gltf',
  'packs/alien/Rock_Large_3.gltf'
];

export class AsteroidField {
  constructor(assets, seed, { inner = 18000, outer = 95000, clusters = 5, perCluster = 26 } = {}) {
    this.group = new THREE.Group();
    this.group.name = 'asteroids';
    this.colliders = [];
    this.assets = assets;
    const rng = new Rng(seed ^ 0x2c1b3d);

    const available = ROCK_PATHS.filter((p) => assets.get(p));
    const byPath = new Map(available.map((p) => [p, []]));

    for (let c = 0; c < clusters; c++) {
      const angle = rng.float(0, Math.PI * 2);
      const dist = rng.float(inner, outer);
      const height = rng.float(-9000, 9000);
      const cx = Math.cos(angle) * dist;
      const cz = Math.sin(angle) * dist;
      const spread = rng.float(2400, 6200);

      for (let i = 0; i < perCluster; i++) {
        const a = rng.float(0, Math.PI * 2);
        const r = Math.sqrt(rng.next()) * spread;
        const position = new THREE.Vector3(
          cx + Math.cos(a) * r,
          height + rng.float(-spread, spread) * 0.45,
          cz + Math.sin(a) * r
        );
        const radius = rng.float(45, 190);
        const path = rng.pick(available.length ? available : ROCK_PATHS);
        const buckets = byPath.get(path);
        if (!buckets) continue;
        buckets.push({
          position,
          quaternion: new THREE.Quaternion().setFromEuler(
            new THREE.Euler(rng.float(0, 6.28), rng.float(0, 6.28), rng.float(0, 6.28))
          ),
          radius
        });
        this.colliders.push({ position, radius: radius * 0.9, kind: 'asteroid' });
      }
    }

    for (const [path, list] of byPath) {
      if (!list.length) continue;
      const built = this._buildInstances(path, list);
      if (built) this.group.add(built);
    }
  }

  // One draw call per source sub-mesh, with the source normalised to a 1 u sphere.
  _buildInstances(path, list) {
    const src = this.assets.get(path);
    if (!src) return null;
    src.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(src);
    if (box.isEmpty()) return null;
    const size = new THREE.Vector3();
    box.getSize(size);
    const center = new THREE.Vector3();
    box.getCenter(center);
    const unit = 2 / Math.max(size.x, size.y, size.z);

    const holder = new THREE.Group();
    const rootInverse = new THREE.Matrix4().copy(src.matrixWorld).invert();
    const tmp = new THREE.Matrix4();
    const instance = new THREE.Matrix4();
    const scaleVec = new THREE.Vector3();

    src.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const local = new THREE.Matrix4().multiplyMatrices(rootInverse, mesh.matrixWorld);
      // Recentre the whole model, then scale it to 1 u, then place it.
      const normalize = new THREE.Matrix4()
        .makeScale(unit, unit, unit)
        .multiply(new THREE.Matrix4().makeTranslation(-center.x, -center.y, -center.z))
        .multiply(local);
      const inst = new THREE.InstancedMesh(mesh.geometry, mesh.material, list.length);
      inst.castShadow = false;
      inst.receiveShadow = false;
      list.forEach((t, i) => {
        scaleVec.set(t.radius, t.radius, t.radius);
        instance.compose(t.position, t.quaternion, scaleVec);
        tmp.multiplyMatrices(instance, normalize);
        inst.setMatrixAt(i, tmp);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.frustumCulled = true;
      holder.add(inst);
    });
    holder.userData.isInstanced = true;
    return holder;
  }

  setVisible(v) {
    this.group.visible = v;
  }

  dispose() {
    this.group.traverse((o) => {
      if (o.isInstancedMesh) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
    this.group.clear();
    this.colliders.length = 0;
  }
}
