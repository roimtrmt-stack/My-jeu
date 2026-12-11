import * as THREE from 'three';
import { createPlanetTexture } from './PlanetTexture.js';

// Starlight fill for the night face. A planet in shadow still catches a little
// light from the sky, so it never reads as a black disc from orbit. Dark
// palettes (dead, volcanic) get a stronger lift than bright ones.
const NIGHT_GLOW = {
  lush: 0.16,
  desert: 0.16,
  cryo: 0.2,
  toxic: 0.2,
  volcanic: 0.5,
  ocean: 0.16,
  crystal: 0.24,
  dead: 0.45
};

// Lit surface material for the orbital view. The generated map keeps the same
// look on every GPU, and the sun direction comes from the real star.
export function createPlanetSurfaceMaterial(def, seed) {
  const map = createPlanetTexture(def, seed);
  const glow = NIGHT_GLOW[def.id] ?? 0.16;
  // Cool, neutral tint: the shadow side looks like faint starlight, not a lamp.
  const night = new THREE.Color(def.space.landHigh).lerp(new THREE.Color(0xa7c0de), 0.4);
  const mat = new THREE.MeshStandardMaterial({
    map,
    // Relief from the same map: coasts, ranges and basins catch the light.
    bumpMap: map,
    bumpScale: def.id === 'ocean' ? 0.35 : 0.75,
    roughness: def.id === 'ocean' ? 0.5 : 0.85,
    metalness: 0.06,
    emissive: night,
    emissiveMap: map,
    emissiveIntensity: glow
  });
  mat.userData.planetMap = map;
  mat.userData.nightGlow = glow;
  return mat;
}
