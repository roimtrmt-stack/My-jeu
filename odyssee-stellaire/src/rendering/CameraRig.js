import * as THREE from 'three';
import { damp } from '../core/Noise.js';

// Third-person flight camera with spring smoothing, boost pull-back and ground guard.
export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.mode = 'ship';
    this.cockpit = false;
    this.distance = 14;
    this.height = 7.5;
    this.position = new THREE.Vector3();
    this.lookAt = new THREE.Vector3();
    this._desired = new THREE.Vector3();
    this._tmp = new THREE.Vector3();
    this._quat = new THREE.Quaternion();
    this._targetQuat = new THREE.Quaternion();
    this._lookMatrix = new THREE.Matrix4();
    this._shake = 0;
    this._initialized = false;
    this.fovBase = 82;
    this.fovBoost = 18;
    this.heightAt = null;
    this._up = new THREE.Vector3(0, 1, 0);
  }

  setGroundProbe(fn) {
    this.heightAt = fn;
  }

  shake(amount) {
    this._shake = Math.min(1.2, this._shake + amount);
  }

  snapTo(target, quaternion) {
    this._computeDesired(target, quaternion, 0, false);
    this.position.copy(this._desired);
    this.lookAt.copy(target);
    this.camera.position.copy(this.position);
    this.camera.lookAt(this.lookAt);
    this._initialized = true;
  }

  _computeDesired(target, quaternion, speedRatio, cockpit) {
    this._quat.copy(quaternion);
    const back = new THREE.Vector3(0, 0, 1).applyQuaternion(this._quat);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this._quat);
    if (cockpit) {
      this._desired.copy(target).addScaledVector(back, -1.2).addScaledVector(up, 1.4);
      return this._desired;
    }
    // Pull back with speed: the faster the ship, the more room the view gets.
    const dist = this.distance + Math.min(speedRatio * 700, 780) * 0.026;
    this._desired.copy(target).addScaledVector(back, dist).addScaledVector(up, this.height + speedRatio * 1.6);
    return this._desired;
  }

  update(dt, target, quaternion, speedRatio = 0, opts = {}) {
    const cockpit = opts.cockpit ?? this.cockpit;
    const desired = this._computeDesired(target, quaternion, speedRatio, cockpit);
    if (!this._initialized) {
      this.position.copy(desired);
      this.lookAt.copy(target);
      this._initialized = true;
    }
    const lambda = cockpit ? 40 : 6.5;
    this.position.x = damp(this.position.x, desired.x, lambda, dt);
    this.position.y = damp(this.position.y, desired.y, lambda, dt);
    this.position.z = damp(this.position.z, desired.z, lambda, dt);

    // Keep the camera above the ground (and out of cliffs).
    if (this.heightAt) {
      const ground = this.heightAt(this.position.x, this.position.z);
      if (this.position.y < ground + (cockpit ? 1.2 : 2.5)) {
        this.position.y = ground + (cockpit ? 1.2 : 2.5);
      }
    }

    // Look slightly ahead of the ship for a better sense of direction.
    const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(quaternion).multiplyScalar(cockpit ? 40 : 22).add(target);
    const lookTarget = cockpit ? ahead : ahead.lerp(target, 0.35);
    this.lookAt.x = damp(this.lookAt.x, lookTarget.x, 9, dt);
    this.lookAt.y = damp(this.lookAt.y, lookTarget.y, 9, dt);
    this.lookAt.z = damp(this.lookAt.z, lookTarget.z, 9, dt);

    this.camera.position.copy(this.position);
    if (cockpit) {
      this.camera.quaternion.copy(quaternion);
      this.camera.rotateY(Math.PI);
    } else {
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion).lerp(new THREE.Vector3(0, 1, 0), 0.55).normalize();
      // Spherical interpolation: the view lags a little behind the hull, which
      // reads as mass instead of a camera glued to the ship.
      this._lookMatrix.lookAt(this.position, this.lookAt, up);
      this._targetQuat.setFromRotationMatrix(this._lookMatrix);
      const blend = 1 - Math.exp(-12 * dt);
      this.camera.quaternion.slerp(this._targetQuat, blend);
      this._up.copy(up);
    }

    if (this._shake > 0.001) {
      const s = this._shake * 0.35;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
      this.camera.position.z += (Math.random() - 0.5) * s;
      this._shake *= Math.exp(-6 * dt);
    }

    const targetFov = this.fovBase + speedRatio * this.fovBoost;
    this.camera.fov = damp(this.camera.fov, targetFov, 4, dt);
    this.camera.updateProjectionMatrix();
  }

  // Walking camera: orbit behind the player, mouse driven.
  updateFoot(dt, headPos, yaw, pitch, heightAt) {
    const dist = 9;
    const offset = new THREE.Vector3(0, 3.2, dist).applyEuler(new THREE.Euler(0, yaw, 0));
    const desired = headPos.clone().add(offset);
    if (heightAt) {
      const g = heightAt(desired.x, desired.z);
      if (desired.y < g + 1.6) desired.y = g + 1.6;
    }
    this.position.lerp(desired, 1 - Math.exp(-14 * dt));
    this.lookAt.copy(headPos);
    const look = headPos.clone().add(
      new THREE.Vector3(0, 0, -20).applyEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'))
    );
    this.lookAt.lerp(look, 0.5);
    this.camera.position.copy(this.position);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.lookAt);
    this.camera.fov = damp(this.camera.fov, this.fovBase, 5, dt);
    this.camera.updateProjectionMatrix();
  }
}
