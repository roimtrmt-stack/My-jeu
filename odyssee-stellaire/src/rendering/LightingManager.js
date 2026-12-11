import * as THREE from 'three';
import { damp } from '../core/Noise.js';

// One sun, one fill light and an ambient term. Every planet type retints them.
export class LightingManager {
  constructor(scene) {
    this.scene = scene;
    this.sun = new THREE.DirectionalLight(0xffffff, 2.4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 2400;
    this.sun.shadow.camera.left = -420;
    this.sun.shadow.camera.right = 420;
    this.sun.shadow.camera.top = 420;
    this.sun.shadow.camera.bottom = -420;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 1.4;
    scene.add(this.sun);
    scene.add(this.sun.target);

    this.ambient = new THREE.HemisphereLight(0x8899bb, 0x223344, 0.8);
    scene.add(this.ambient);

    this.rim = new THREE.DirectionalLight(0x99bbff, 0.5);
    scene.add(this.rim);

    this._target = {
      sunColor: new THREE.Color(0xffffff),
      sunIntensity: 2.4,
      ambientColor: new THREE.Color(0x8899bb),
      groundColor: new THREE.Color(0x223344),
      ambientIntensity: 0.8
    };
  }

  applySpace(starColor = 0xffffff, intensity = 2.4) {
    // Near-white key light: the planet keeps its own palette, the star only tints
    // the fill so a red star does not turn every world brown.
    const tint = new THREE.Color(starColor);
    // The star tints the key light; a blue or red star is visible in the scene.
    this.sun.color.setHex(0xfff6ec).lerp(tint, 0.45);
    this.sun.intensity = Math.min(2.4, intensity);
    this.ambient.color.copy(tint).lerp(new THREE.Color(0x9db4d6), 0.7);
    // Lift the night side so a planet is never a black hole on screen.
    this.ambient.groundColor.setHex(0x25324a);
    // Low enough to keep a real terminator, high enough to read the night side.
    this.ambient.intensity = 0.62;
    this.rim.color.copy(tint).lerp(new THREE.Color(0xa9c4ff), 0.5);
    this.rim.intensity = 0.42;
    this.sun.castShadow = false;
  }

  applyPlanet(def) {
    const s = def.sky;
    this._target.sunColor.setHex(s.sun);
    this._target.sunIntensity = s.sunIntensity;
    this._target.ambientColor.setHex(s.ambient);
    this._target.ambientIntensity = s.ambientIntensity;
    this._target.groundColor.setHex(def.terrain.colorMid);

    this.sun.color.setHex(s.sun);
    this.sun.intensity = s.sunIntensity;
    this.ambient.color.setHex(s.ambient);
    this.ambient.groundColor.setHex(def.terrain.colorMid);
    this.ambient.intensity = s.ambientIntensity;
    this.rim.color.setHex(s.horizon);
    this.rim.intensity = 0.45;
    this.sun.castShadow = true;
  }

  // Sun direction relative to the player, so the shadow map follows the action.
  update(focus, sunDir = null) {
    const dir = sunDir || new THREE.Vector3(0.45, 0.82, 0.35).normalize();
    this.sun.position.copy(focus).addScaledVector(dir, 900);
    this.sun.target.position.copy(focus);
    this.sun.target.updateMatrixWorld();
    // Fill light on the far side of the star: a cold rim on the night limb.
    this.rim.position.copy(focus).addScaledVector(dir, -700);
    this.rim.position.y += 250;
    this.rim.target.position.copy(focus);
    this.rim.target.updateMatrixWorld();
  }

  setShadowQuality(quality) {
    this.sun.castShadow = quality.shadows;
    this.sun.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    if (this.sun.shadow.map) {
      this.sun.shadow.map.dispose();
      this.sun.shadow.map = null;
    }
  }

  smoothToPlanet(dt) {
    this.sun.color.lerp(this._target.sunColor, Math.min(1, dt * 1.4));
    this.sun.intensity = damp(this.sun.intensity, this._target.sunIntensity, 1.4, dt);
    this.ambient.color.lerp(this._target.ambientColor, Math.min(1, dt * 1.4));
    this.ambient.groundColor.lerp(this._target.groundColor, Math.min(1, dt * 1.4));
    this.ambient.intensity = damp(this.ambient.intensity, this._target.ambientIntensity, 1.4, dt);
  }
}
