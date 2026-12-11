import * as THREE from 'three';

// Cloud layer texture: soft white bands on a transparent background.
// Generated on the CPU so every GPU shows the same clouds.
const cache = new Map();

function hash2(x, y) {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

function noise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = smooth(x - xi);
  const yf = smooth(y - yi);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  const top = a + (b - a) * xf;
  const bottom = c + (d - c) * xf;
  return top + (bottom - top) * yf;
}

function fbm(x, y, octaves = 4) {
  let amp = 0.5;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise(x * freq, y * freq);
    norm += amp;
    amp *= 0.5;
    freq *= 2.1;
  }
  return sum / norm;
}

export function createCloudTexture(def, seed) {
  const key = `${def.id}:${seed}`;
  if (cache.has(key)) return cache.get(key);
  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const data = ctx.createImageData(W, H);
  const px = data.data;
  // Same colour-space rule as the surface map: write sRGB bytes.
  const color = new THREE.Color(def.clouds.color).convertLinearToSRGB();
  const coverage = def.clouds.coverage;
  const offset = (seed % 311) * 0.73;

  for (let y = 0; y < H; y++) {
    const v = y / H;
    const lat = (0.5 - v) * Math.PI;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const nx = u * 7.2 + offset;
      const ny = v * 3.6 + offset * 0.5;
      let n = fbm(nx, ny, 5);
      n = n * 0.72 + fbm(nx * 3.1, ny * 3.1, 3) * 0.28;
      // Banded structure and clear polar caps.
      const bands = 0.86 + Math.sin(lat * 5.4) * 0.14;
      const poles = 1 - Math.max(0, (Math.abs(lat) - 1.05) / 0.4);
      // Higher threshold: soft bands and clear gaps, not a white blanket.
      const cover = Math.max(0, (n * bands * poles - (0.88 - coverage * 0.42)) * 3.6);
      const i = (y * W + x) * 4;
      px[i] = color.r * 255;
      px[i + 1] = color.g * 255;
      px[i + 2] = color.b * 255;

      px[i + 3] = Math.min(1, cover) * 225;
    }
  }
  ctx.putImageData(data, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cache.set(key, tex);
  return tex;
}
