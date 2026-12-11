import * as THREE from 'three';
import { TERRAIN_DRAW_DISTANCE, PLANET_CURVE_RADIUS } from './TerrainSystem.js';

// Animated water plane. Lava, toxic sludge and ice water reuse the same shader with
// different uniforms, so every biome reads differently.
export class WaterSystem {
  constructor(planet, quality) {
    this.planet = planet;
    const def = planet.def;
    const water = def.water;
    this.enabled = def.id !== 'dead' && def.id !== 'desert';
    if (!this.enabled) return;

    // Same square as the ground: the water never runs past the terrain.
    const size = TERRAIN_DRAW_DISTANCE * 2;
    const geo = new THREE.PlaneGeometry(size, size, 120, 120);
    geo.rotateX(-Math.PI / 2);
    this.time = { value: 0 };
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.time,
        uColorShallow: { value: new THREE.Color(water.color ?? def.space.water) },
        uColorDeep: { value: new THREE.Color(water.color ?? def.space.water).multiplyScalar(0.45) },
        uSky: { value: new THREE.Color(def.sky.horizon) },
        uSunDir: { value: new THREE.Vector3(0.4, 0.75, 0.5).normalize() },
        uSunColor: { value: new THREE.Color(def.sky.sun) },
        uWave: { value: water.lava ? 2.2 : 1.0 },
        uLava: { value: water.lava ? 1 : 0 },
        uToxic: { value: water.emissive && !water.lava ? 1 : 0 },
        uFogColor: { value: new THREE.Color(def.sky.fog) },
        // Same density as the scene fog, so the far water blends into the haze.
        uFogDensity: { value: planet.surfaceFogDensity() },
        // Same planet curve as the ground, so the sea does not rise at the horizon.
        uCurveCenter: { value: new THREE.Vector2(planet.group.position.x, planet.group.position.z) },
        uCurveRadius: { value: PLANET_CURVE_RADIUS }
      },
      vertexShader: `
        uniform float uTime; uniform float uWave;
        uniform vec2 uCurveCenter; uniform float uCurveRadius;
        varying vec3 vWorld; varying vec2 vUv;
        void main() {
          vec3 p = position;
          float w = sin(p.x * 0.05 + uTime * 1.6) * 0.9 + sin(p.z * 0.07 - uTime * 1.1) * 0.7;
          w += sin((p.x + p.z) * 0.13 + uTime * 2.4) * 0.35;
          p.y += w * uWave;
          vec4 world = modelMatrix * vec4(p, 1.0);
          float dx = world.x - uCurveCenter.x;
          float dz = world.z - uCurveCenter.y;
          world.y -= (dx * dx + dz * dz) / (2.0 * uCurveRadius);
          vWorld = world.xyz;
          vUv = world.xz * 0.01;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: `
        uniform float uTime; uniform vec3 uColorShallow; uniform vec3 uColorDeep; uniform vec3 uSky;
        uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uLava; uniform float uToxic;
        uniform vec3 uFogColor; uniform float uFogDensity;
        varying vec3 vWorld; varying vec2 vUv;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
        float vnoise(vec2 p){
          vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1,0)), u.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), u.x), u.y);
        }
        void main() {
          vec2 uv = vWorld.xz * 0.08;
          float n = vnoise(uv + vec2(uTime * 0.35, uTime * 0.2)) * 0.5 + vnoise(uv * 2.7 - uTime * 0.15) * 0.3;
          vec3 viewDir = normalize(cameraPosition - vWorld);
          vec3 normal = normalize(vec3((n - 0.4) * 0.7, 1.0, (n - 0.5) * 0.7));
          float fres = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.4);
          vec3 col = mix(uColorDeep, uColorShallow, clamp(n * 1.4, 0.0, 1.0));
          col = mix(col, uSky, fres * 0.55);
          vec3 h = normalize(normalize(uSunDir) + viewDir);
          float spec = pow(max(dot(normal, h), 0.0), 220.0);
          col += uSunColor * spec * 1.6;
          float foam = smoothstep(0.72, 0.95, n) * (1.0 - uLava);
          col = mix(col, vec3(1.0), foam * 0.25);
          if (uLava > 0.5) {
            float cracks = smoothstep(0.55, 0.95, vnoise(uv * 4.0 + uTime * 0.22));
            col = mix(vec3(0.06, 0.015, 0.01), vec3(1.0, 0.32, 0.05), cracks);
            col += vec3(1.0, 0.4, 0.05) * cracks * 1.6;
          }
          if (uToxic > 0.5) {
            col += vec3(0.35, 0.9, 0.1) * smoothstep(0.6, 0.9, n) * 1.3;
          }
          float depth = length(cameraPosition - vWorld);
          float fog = 1.0 - exp(-pow(uFogDensity * depth, 2.0));
          col = mix(col, uFogColor, clamp(fog, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      transparent: false,
      fog: false
    });
    this.baseLevel = def.terrain.waterLevel;
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.position.y = this.baseLevel;
    this.mesh.receiveShadow = false;
    this.mesh.frustumCulled = false;
    if (quality.water === 'simple') {
      this.material.dispose();
      this.mesh.material = new THREE.MeshStandardMaterial({
        color: new THREE.Color(water.color ?? def.space.water),
        roughness: 0.35,
        metalness: 0.1,
        transparent: true,
        opacity: 0.92
      });
    }
  }

  addTo(group) {
    if (this.mesh) group.add(this.mesh);
  }

  update(dt) {
    if (this.time) this.time.value += dt;
  }

  // The ground follows the camera, so the water plane follows it too.
  follow(x, z) {
    if (!this.mesh) return;
    this.mesh.position.x = x;
    this.mesh.position.z = z;
    const center = this.planet.group.position;
    const uniforms = this.material.uniforms;
    if (uniforms?.uCurveCenter) {
      uniforms.uCurveCenter.value.set(center.x, center.z);
      return;
    }
    // Simple material: no shader curve, so drop the whole plane by the curve at
    // its centre. The sea keeps the right height under the camera. x and z are
    // already surface-local, like the origin of heightAt.
    this.mesh.position.y = this.baseLevel - (x * x + z * z) / (2 * PLANET_CURVE_RADIUS);
  }

  dispose() {
    if (!this.mesh) return;
    this.mesh.geometry.dispose();
    this.mesh.material.dispose?.();
    this.mesh.parent?.remove(this.mesh);
  }
}
