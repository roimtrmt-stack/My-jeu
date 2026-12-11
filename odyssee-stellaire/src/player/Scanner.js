import * as THREE from 'three';

// Raycast scanner for harvest nodes, flora and orbital targets.
export class Scanner {
  constructor() {
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 140;
    this.cooldown = 0;
    this.last = null;
    this.pulse = 0;
  }

  get ready() {
    return this.cooldown <= 0;
  }

  update(dt) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.pulse = Math.max(0, this.pulse - dt * 2);
  }

  scan(targets, camera, maxDistance = 140) {
    if (!this.ready) return null;
    this.cooldown = 0.45;
    this.pulse = 1;
    this.raycaster.far = maxDistance;
    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    const hits = this.raycaster.intersectObjects(targets, true);
    if (!hits.length) {
      this.last = null;
      return null;
    }
    let obj = hits[0].object;
    while (obj && !obj.userData.scan && obj.parent) obj = obj.parent;
    if (!obj || !obj.userData.scan) {
      this.last = null;
      return null;
    }
    this.last = { data: obj.userData.scan, object: obj, distance: hits[0].distance };
    return this.last;
  }

  // Angle + distance test instead of a physics raycast: cheap, and it never misses
  // a small node because of a stale bounding volume.
  pickHarvestable(nodes, camera, maxDistance = 46) {
    const origin = camera.getWorldPosition(new THREE.Vector3());
    const dir = camera.getWorldDirection(new THREE.Vector3());
    const to = new THREE.Vector3();
    let best = null;
    let bestScore = Infinity;
    for (const node of nodes) {
      if (!node.userData.harvest) continue;
      node.getWorldPosition(to);
      to.sub(origin);
      const distance = to.length();
      if (distance > maxDistance || distance < 0.001) continue;
      const cos = to.divideScalar(distance).dot(dir);
      if (cos < 0.7) continue;
      const score = distance * (1.7 - cos);
      if (score < bestScore) {
        bestScore = score;
        best = node;
      }
    }
    return best;
  }
}
