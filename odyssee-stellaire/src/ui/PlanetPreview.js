// Small lit planet disc for the galaxy chart. The map is the same generator the
// real planet uses, so a card shows what the world really looks like.
import { createPlanetTexture } from '../planets/PlanetTexture.js';

const cache = new Map();

export function planetPreview(def, seed, size = 92) {
  const key = `${def.id}:${seed}:${size}`;
  if (cache.has(key)) return cache.get(key);

  const map = createPlanetTexture(def, seed, 128);
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext('2d');
  const r = size / 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(r, r, r - 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#050810';
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(map.image, 0, 0, size, size);
  // Simple sphere shading: lit from the upper left.
  const shade = ctx.createRadialGradient(r * 0.62, r * 0.55, r * 0.1, r, r, r * 1.25);
  shade.addColorStop(0, 'rgba(255,255,255,0.20)');
  shade.addColorStop(0.5, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,0,0.92)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();

  ctx.beginPath();
  ctx.arc(r, r, r - 1.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(190,225,255,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const url = cv.toDataURL('image/png');
  cache.set(key, url);
  return url;
}
