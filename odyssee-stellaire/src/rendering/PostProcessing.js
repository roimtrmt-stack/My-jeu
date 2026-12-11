// Bloom + colour grade. The grade pass adds the filmic look the references have:
// slight saturation, gentle contrast, vignette and a touch of grain.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSaturation: { value: 1.18 },
    uContrast: { value: 1.06 },
    uVignette: { value: 0.62 },
    uGrain: { value: 0.016 },
    uTime: { value: 0 },
    uTint: { value: new THREE.Color(0xdfeaff) },
    uTintStrength: { value: 0.12 }
  },
  vertexShader: `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uTime;
    uniform vec3 uTint;
    uniform float uTintStrength;
    varying vec2 vUv;
    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 c = tex.rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSaturation);
      c = (c - 0.5) * uContrast + 0.5;
      c = mix(c, c * uTint, uTintStrength);
      vec2 q = vUv - 0.5;
      c *= 1.0 - uVignette * dot(q, q) * 1.35;
      float g = fract(sin(dot(vUv * vec2(12.9898, 78.233) + uTime, vec2(12.9898, 78.233))) * 43758.5453);
      c += (g - 0.5) * uGrain;
      gl_FragColor = vec4(max(c, 0.0), tex.a);
    }
  `
};

export class PostProcessing {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.enabled = true;
    this._time = 0;
    this.composer = new EffectComposer(renderer);
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);
    // Threshold 0.85 / strength 0.6 / radius 0.55: stars and crystals glow, the
    // lit surface does not bloom.
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1920, 1080), 0.6, 0.55, 0.85);
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
  }

  setSize(width, height, pixelRatio) {
    this.composer.setSize(width, height);
    this.composer.setPixelRatio(pixelRatio);
  }

  configure(quality) {
    this.enabled = quality.bloom;
    this.bloom.strength = quality.bloom ? Math.max(0.6, quality.bloomStrength) : 0;
    this.bloom.radius = 0.55;
    this.bloom.threshold = 0.85;
    this.grade.uniforms.uVignette.value = quality.bloom ? 0.62 : 0.3;
    this.grade.uniforms.uGrain.value = quality.bloom ? 0.016 : 0;
  }

  // Per-biome tint so space, day skies and lava worlds feel different.
  setTint(color, strength = 0.12) {
    this.grade.uniforms.uTint.value.set(color);
    this.grade.uniforms.uTintStrength.value = strength;
  }

  render(dt = 0.016) {
    this._time += dt;
    this.grade.uniforms.uTime.value = this._time;
    if (this.enabled) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.composer.dispose?.();
  }
}
