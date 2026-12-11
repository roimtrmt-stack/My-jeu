import * as THREE from 'three';
import { fbm3, clamp, smoothstep } from '../core/Noise.js';

// Deterministic equirectangular surface map for the orbital view.
// CPU generated so the look is identical on every GPU and can be tested.
const cache = new Map();

export function createPlanetTexture(def, seed, width = 640) {
  // Small widths give cheap thumbnails for the galaxy chart.
  const key = `${def.id}:${seed}:${width}`;
  if (cache.has(key)) return cache.get(key);
  const W = Math.max(64, Math.round(width));
  const H = Math.max(32, Math.round(W / 2));
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const data = ctx.createImageData(W, H);
  const px = data.data;

  const water = def.id === 'ocean' ? 0.66 : def.id === 'desert' ? -0.45 : def.id === 'dead' ? -0.5 : def.id === 'volcanic' ? -0.35 : 0.12;
  const seedF = (seed % 997) * 0.731;

  const cSand = new THREE.Color(def.space.sand);
  const cLand = new THREE.Color(def.space.land);
  const cHigh = new THREE.Color(def.space.landHigh);
  const cRock = new THREE.Color(def.space.rock);
  const cOcean = new THREE.Color(def.space.water);
  const cIce = new THREE.Color(0xeef6ff);
  const tmp = new THREE.Color();

  for (let y = 0; y < H; y++) {
    const lat = (0.5 - y / H) * Math.PI;
    const cy = Math.cos(lat);
    const sy = Math.sin(lat);
    for (let x = 0; x < W; x++) {
      const lon = (x / W) * Math.PI * 2 - Math.PI;
      const dx = cy * Math.cos(lon);
      const dz = cy * Math.sin(lon);
      const nx = dx * 2.1 + seedF;
      const ny = sy * 2.1 + seedF * 0.5;
      const nz = dz * 2.1 - seedF;

      const warp = fbm3(nx * 1.4, ny * 1.4, nz * 1.4, seed + 11, 2) * 0.55;
      let h = fbm3(nx * 1.9 + warp, ny * 1.9 + warp, nz * 1.9, seed + 3, 5) * 0.5 + 0.5;
      const detail = fbm3(nx * 9.0, ny * 9.0, nz * 9.0, seed + 29, 3) * 0.5 + 0.5;
      h += (detail - 0.5) * 0.09;
      const shelf = h - water;
      const ice = smoothstep(0.74, 0.95, Math.abs(sy) + (h - 0.5) * 0.18);

      let r; let g; let b;
      let landMask = 0;
      if (shelf < 0) {
        // Ocean: deep to shallow.
        const t = clamp((shelf + 0.3) / 0.3, 0, 1);
        tmp.copy(cOcean).multiplyScalar(0.55 + 0.55 * t);
        r = tmp.r; g = tmp.g; b = tmp.b;
        // tiny island specks
        if (detail > 0.82 && shelf > -0.03) { landMask = 1; tmp.copy(cSand); r = tmp.r; g = tmp.g; b = tmp.b; }
      } else {
        landMask = 1;
        const t1 = smoothstep(0, 0.055, shelf);
        tmp.copy(cSand).lerp(cLand, t1);
        tmp.lerp(cHigh, smoothstep(0.16, 0.33, shelf));
        tmp.lerp(cRock, smoothstep(0.33, 0.52, shelf));
        tmp.offsetHSL(0, 0, (detail - 0.5) * 0.09);
        r = tmp.r; g = tmp.g; b = tmp.b;
        if (def.id === 'toxic' || def.id === 'crystal') {
          // Glowing mineral veins.
          const vein = smoothstep(0.78, 0.96, detail);
          tmp.copy(cHigh);
          r += tmp.r * vein * 0.9;
          g += tmp.g * vein * 0.9;
          b += tmp.b * vein * 0.9;
        }
      }
      if (ice > 0) {
        r = r * (1 - ice) + cIce.r * ice;
        g = g * (1 - ice) + cIce.g * ice;
        b = b * (1 - ice) + cIce.b * ice;
        landMask = Math.max(landMask, ice * 0.6);
      }

      const i = (y * W + x) * 4;
      // The colours above are linear. The texture is tagged sRGB, so convert once
      // here. Writing linear bytes made the dark palettes render as pure black.
      tmp.setRGB(clamp(r, 0, 1), clamp(g, 0, 1), clamp(b, 0, 1)).convertLinearToSRGB();
      px[i] = tmp.r * 255;
      px[i + 1] = tmp.g * 255;
      px[i + 2] = tmp.b * 255;
      // Opaque: the canvas premultiply crushed the colour of low-alpha pixels.
      px[i + 3] = 255;
    }
  }
  ctx.putImageData(data, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

export function disposePlanetTextures() {
  for (const t of cache.values()) t.dispose();
  cache.clear();
}
