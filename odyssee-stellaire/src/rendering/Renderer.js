import * as THREE from 'three';
import { QUALITY, DEFAULT_QUALITY } from '../config/quality.config.js';
import { PostProcessing } from './PostProcessing.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      logarithmicDepthBuffer: true
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.pixelRatio = 1.25;
    this.quality = QUALITY[DEFAULT_QUALITY];
    this.scene = null;
    this.camera = null;
    this.post = null;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  attach(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.post = new PostProcessing(this.renderer, scene, camera);
    this.post.setSize(this.width, this.height, this.pixelRatio);
    this.post.configure(this.quality);
  }

  setQuality(key) {
    const q = QUALITY[key] || QUALITY.medium;
    this.quality = q;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, q.pixelRatio);
    this.renderer.shadowMap.enabled = q.shadows;
    this.renderer.toneMappingExposure = key === 'low' ? 1.12 : 1.02;
    this.resize();
    if (this.post) {
      this.post.setSize(this.width, this.height, this.pixelRatio);
      this.post.configure(q);
    }
  }

  resize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.width, this.height, false);
    if (this.camera) {
      this.camera.aspect = this.width / this.height;
      this.camera.updateProjectionMatrix();
    }
    if (this.post) this.post.setSize(this.width, this.height, this.pixelRatio);
  }

  render(dt = 0.016) {
    if (this.post) this.post.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }

  get info() {
    return this.renderer.info.render;
  }

  dispose() {
    this.post?.dispose();
    this.renderer.dispose();
  }
}
