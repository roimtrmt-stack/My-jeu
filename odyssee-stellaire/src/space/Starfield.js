import * as THREE from 'three';
import { Rng } from '../core/Noise.js';

// Deep space stars. Kept far away and rendered without fog.
export class Starfield {
  constructor(count = 4200) {
    const rng = new Rng(99821);
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      // Inside the 400 000 u far plane, well outside the 106 000 u orbit ring.
      const v = new THREE.Vector3(rng.float(-1, 1), rng.float(-1, 1), rng.float(-1, 1)).normalize().multiplyScalar(rng.float(150000, 260000));
      positions[i * 3] = v.x;
      positions[i * 3 + 1] = v.y;
      positions[i * 3 + 2] = v.z;
      const t = rng.next();
      c.setHSL(t < 0.72 ? 0.58 : t < 0.9 ? 0.09 : 0.02, 0.35, 0.7 + rng.next() * 0.3);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
      sizes[i] = rng.float(0.4, 1.6);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uOpacity: { value: 1 } },
      vertexShader: `
        attribute float size;
        varying vec3 vColor;
        uniform float uOpacity;
        void main(){
          vColor = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * (uOpacity > 0.01 ? 1.0 : 0.0) * 2.2;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        uniform float uOpacity;
        void main(){
          vec2 d = gl_PointCoord - 0.5;
          float a = smoothstep(0.5, 0.05, length(d));
          gl_FragColor = vec4(vColor * (1.4 + a), a * uOpacity);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      fog: false
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = -10;
  }

  setOpacity(v) {
    this.points.material.uniforms.uOpacity.value = v;
  }

  addTo(scene) {
    scene.add(this.points);
  }

  dispose() {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
