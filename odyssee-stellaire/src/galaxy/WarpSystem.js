import * as THREE from 'three';

// Interstellar jump: a real loading state, an animated streak field, then the new
// system. The old system is disposed by the callback.
export class WarpSystem {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.active = false;
    this.progress = 0;
    this.duration = 3.2;
    this.onComplete = null;
    this.streaks = null;
    this._build();
  }

  _build() {
    const count = 2200;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 6 + Math.random() * 260;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = Math.sin(a) * r;
      positions[i * 3 + 2] = -Math.random() * 900;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.material = new THREE.PointsMaterial({
      color: 0xbfe6ff,
      size: 1.6,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false
    });
    this.streaks = new THREE.Points(geo, this.material);
    this.streaks.frustumCulled = false;
    this.streaks.visible = false;
    this.camera.add(this.streaks);
    this.scene.add(this.camera);
  }

  start(targetSeed, onComplete) {
    this.active = true;
    this.progress = 0;
    this.targetSeed = targetSeed;
    this.onComplete = onComplete;
    this.streaks.visible = true;
    this.material.opacity = 0;
  }

  update(dt) {
    if (!this.active) return;
    this.progress = Math.min(1, this.progress + dt / this.duration);
    const p = this.progress;
    this.material.opacity = Math.sin(Math.min(1, p) * Math.PI) * 0.95;

    const pos = this.streaks.geometry.attributes.position;
    const arr = pos.array;
    const speed = 60 + p * 900;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i + 2] += speed * dt;
      if (arr[i + 2] > 40) arr[i + 2] -= 940;
    }
    pos.needsUpdate = true;

    if (p >= 0.5 && !this._swapped) {
      this._swapped = true;
      this.onComplete?.(this.targetSeed);
    }
    if (p >= 1) {
      this.active = false;
      this._swapped = false;
      this.material.opacity = 0;
      this.streaks.visible = false;
    }
  }

  dispose() {
    this.streaks.geometry.dispose();
    this.material.dispose();
    this.camera.remove(this.streaks);
    this.active = false;
  }

  get magnitude() {
    if (!this.active) return 0;
    return Math.sin(this.progress * Math.PI);
  }
}
