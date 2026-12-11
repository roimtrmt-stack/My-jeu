import * as THREE from 'three';

// Orbital station built from the InternationalSpaceStation pack model.
export class SpaceStation {
  constructor(assets, position) {
    this.group = new THREE.Group();
    this.group.name = 'station';
    this.group.position.copy(position);
    this.docked = false;
    this.radius = 260;

    const model = assets.getStationModel();
    if (model) {
      model.rotation.z = Math.PI / 2;
      this.group.add(model);
      this.model = model;
      model.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = false;
          o.receiveShadow = false;
          if (o.material) {
            o.material.metalness = 0.65;
            o.material.roughness = 0.45;
            o.material.color.multiplyScalar(0.85);
          }
        }
      });
    }

    // Docking beacon: a rotating amber ring the player aims at.
    const dock = new THREE.Mesh(
      new THREE.TorusGeometry(70, 3.2, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0xffb35c, transparent: true, opacity: 0.9, fog: false })
    );
    dock.rotation.x = Math.PI / 2;
    dock.position.set(0, 40, 0);
    this.group.add(dock);
    this.dockRing = dock;

    const light = new THREE.PointLight(0xffc98a, 3, 2400, 2);
    light.position.set(0, 60, 0);
    this.group.add(light);

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(2.6, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xfff0d0, fog: false })
      );
      dot.position.set(Math.cos(a) * 190, Math.sin(a * 2) * 30, Math.sin(a) * 190);
      this.group.add(dot);
    }
  }

  get position() {
    return this.group.position;
  }

  update(dt) {
    this.group.rotation.y += dt * 0.035;
    this.dockRing.rotation.z += dt * 0.4;
    const p = 1 + Math.sin(performance.now() * 0.002) * 0.06;
    this.dockRing.scale.setScalar(p);
  }

  distanceTo(pos) {
    return pos.distanceTo(this.group.position);
  }

  dispose() {
    this.group.traverse((o) => {
      if (o.isMesh) {
        o.geometry?.dispose();
        o.material?.dispose();
      }
    });
    this.group.clear();
  }
}
