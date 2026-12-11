import * as THREE from 'three';
import { createCloudTexture } from './CloudTexture.js';

const GLSL_NOISE = `
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  float vnoise(vec2 p){
    vec2 i = floor(p); vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
`;

// Halo seen from space: a bright rim that fades to nothing.
export function createAtmosphereGlow(radius, colorA, colorB, height = 300) {
  // Shell at R * 1.16, exactly one atmosphere thickness above the ground.
  const geo = new THREE.SphereGeometry(radius * 1.16, 64, 48);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
      uPower: { value: 3.1 },
      uIntensity: { value: 0.6 },
      // Outer glow: fades to 0 as soon as the camera enters the air.
      uFade: { value: 1 },
      // World direction from the planet to its star.
      uSunDir: { value: new THREE.Vector3(0.6, 0.5, 0.3).normalize() }
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vWorldNormal;
      varying vec3 vView;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColorA; uniform vec3 uColorB; uniform float uPower; uniform float uIntensity;
      uniform float uFade; uniform vec3 uSunDir;
      varying vec3 vNormal; varying vec3 vWorldNormal; varying vec3 vView;
      void main() {
        float rim = 1.0 - abs(dot(vNormal, vView));
        // Only the day limb glows, as on a real atmosphere.
        float lit = clamp(dot(vWorldNormal, uSunDir) * 0.9 + 0.3, 0.0, 1.0);
        float glow = pow(clamp(rim, 0.0, 1.0), uPower) * uIntensity * uFade * lit;
        vec3 col = mix(uColorB, uColorA, pow(rim, 1.6));
        gl_FragColor = vec4(col, glow);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    depthWrite: false,
    depthTest: true
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}

// Sky dome seen from the ground: gradient, sun disc, horizon bands and haze.
export function createSkyDome(radius, def, sunDir = new THREE.Vector3(0.4, 0.8, 0.3)) {
  const geo = new THREE.SphereGeometry(radius, 48, 32);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: new THREE.Color(def.sky.top) },
      uHorizon: { value: new THREE.Color(def.sky.horizon) },
      uFog: { value: new THREE.Color(def.sky.fog) },
      uSunColor: { value: new THREE.Color(def.sky.sun) },
      uSunDir: { value: sunDir.clone().normalize() },
      uTime: { value: 0 },
      uNight: { value: 0 },
      uNebula: { value: def.id === 'dead' || def.id === 'volcanic' ? 0.0 : 0.35 },
      // 0 in space (stars show through), 1 on the ground.
      uHaze: { value: 1 },
      uSunset: { value: new THREE.Color(def.sky.horizon).lerp(new THREE.Color(0xff7a3c), 0.55) },
      // 1 at dawn and dusk, 0 at noon and at night.
      uSunsetK: { value: 0 },
      // A giant companion world hanging in the sky, as in the reference art.
      uMoonDir: { value: new THREE.Vector3(-0.55, 0.42, 0.72).normalize() },
      uMoonColor: { value: new THREE.Color(def.space.landHigh).lerp(new THREE.Color(def.sky.horizon), 0.12) },
      uMoonSize: { value: def.id === 'dead' ? 0.15 : 0.22 },
      uMoonStrength: { value: 0.92 },
      uMoon2Dir: { value: new THREE.Vector3(0.62, 0.3, -0.72).normalize() },
      uMoon2Color: { value: new THREE.Color(def.space.rock).lerp(new THREE.Color(0xd8e6ff), 0.35) },
      uMoon2Size: { value: 0.075 },
      uRings: { value: def.rings ? 1.0 : 0.0 }
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uFog; uniform vec3 uSunColor;
      uniform vec3 uSunDir; uniform float uTime; uniform float uNebula; uniform float uNight; uniform float uHaze;
      uniform vec3 uSunset; uniform float uSunsetK;
      uniform vec3 uMoonDir; uniform vec3 uMoonColor; uniform float uMoonSize; uniform float uMoonStrength;
      uniform vec3 uMoon2Dir; uniform vec3 uMoon2Color; uniform float uMoon2Size; uniform float uRings;
      varying vec3 vDir;
      ${GLSL_NOISE}

      // Soft disc with a lit limb, painted bands and an optional ring arc.
      vec3 drawWorld(vec3 d, vec3 dir, float size, vec3 tint, float rings) {
        float ang = acos(clamp(dot(d, dir), -1.0, 1.0));
        if (ang > size * 1.05) return vec3(0.0);
        vec3 up = abs(dir.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
        vec3 tx = normalize(cross(up, dir));
        vec3 ty = cross(dir, tx);
        vec2 q = vec2(dot(d, tx), dot(d, ty)) / size;
        float r = length(q);
        float disc = smoothstep(1.0, 0.965, r);
        vec3 n = normalize(vec3(q, sqrt(max(0.0, 1.0 - r * r))));
        float lit = clamp(dot(n, normalize(uSunDir)) * 0.85 + 0.35, 0.0, 1.0);
        vec3 col = tint * (0.08 + lit * 1.25);
        col *= 1.0 + 0.1 * sin(q.y * 13.0 + q.x * 4.0) + 0.06 * sin(q.y * 31.0 - q.x * 7.0);
        float halo = smoothstep(1.12, 1.0, r) * 0.35;
        col += tint * halo * 0.5;
        float ring = rings * smoothstep(0.02, 0.0, abs(r - 1.45)) * smoothstep(1.9, 1.45, r);
        col += tint * ring * 0.35;
        return col * disc + tint * ring * 0.3;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -1.0, 1.0);
        float t = pow(clamp(h, 0.0, 1.0), 0.45);
        vec3 col = mix(uHorizon, uTop, t);
        col = mix(uFog, col, smoothstep(-0.08, 0.22, h));
        // soft sun disc and bloom
        float sd = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sd, 900.0) * 2.4;
        col += uSunColor * pow(sd, 24.0) * 0.22;
        // painted cloud bands near the horizon
        float bands = vnoise(vec2(atan(d.z, d.x) * 2.2 + uTime * 0.01, h * 7.0));
        bands = smoothstep(0.62, 0.95, bands) * smoothstep(0.02, 0.28, h) * (1.0 - smoothstep(0.35, 0.75, h));
        col = mix(col, uHorizon * 1.12, bands * 0.35 * uNebula);
        // Dawn and dusk: warm band low on the sky, strongest toward the sun.
        float sunsetBand = pow(1.0 - clamp(abs(h), 0.0, 1.0), 3.0);
        col = mix(col, uSunset, uSunsetK * sunsetBand * (0.3 + 0.7 * max(sd, 0.0)) * 0.85);
        // Night: deep blue sky, dimmer horizon, warmer stars above.
        vec3 nightCol = col * vec3(0.10, 0.13, 0.26) + vec3(0.005, 0.01, 0.03);
        col = mix(col, nightCol, uNight);
        // Companion worlds, hidden below the horizon and faded by the haze.
        float above = smoothstep(0.02, 0.2, h);
        vec3 worlds = drawWorld(d, uMoonDir, uMoonSize, uMoonColor, uRings) * uMoonStrength;
        worlds += drawWorld(d, uMoon2Dir, uMoon2Size, uMoon2Color, 0.0) * 0.9;
        col = mix(col, col + worlds, above);
        gl_FragColor = vec4(col, uHaze);
      }
    `,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    fog: false
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -2;
  return mesh;
}

// Cloud shell built from a generated cloud texture. Lit by the same star light
// as the surface, so the terminator matches.
export function createCloudShell(radius, def, seed = 1) {
  const geo = new THREE.SphereGeometry(radius * 1.014, 64, 48);
  const mat = new THREE.MeshBasicMaterial({
    map: createCloudTexture(def, seed),
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    alphaTest: 0.02,
    color: new THREE.Color(def.clouds.color).lerp(new THREE.Color(0xffffff), 0.6),
    side: THREE.FrontSide
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
}

// Rings: a thin band with radial gaps, drawn double sided.
export function createRings(inner, outer, color, tilt) {
  const geo = new THREE.RingGeometry(inner, outer, 160, 6);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color).lerp(new THREE.Color(0xdfe9ff), 0.55) },
      uInner: { value: inner },
      uOuter: { value: outer }
    },
    vertexShader: `
      varying vec2 vUv;
      void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      uniform vec3 uColor; uniform float uInner; uniform float uOuter;
      varying vec2 vUv;
      float hash(float p){ return fract(sin(p * 127.1) * 43758.5); }
      void main(){
        float r = length(vUv - 0.5) * 2.0;
        float bands = 0.5 + 0.32 * sin(r * 74.0) * sin(r * 19.0 + 1.3);
        float gap = smoothstep(0.02, 0.07, abs(sin(r * 11.0)) * 0.5 + 0.03);
        float alpha = bands * gap * 0.14;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = Math.PI / 2 + tilt;
  mesh.renderOrder = 0;
  return mesh;
}

