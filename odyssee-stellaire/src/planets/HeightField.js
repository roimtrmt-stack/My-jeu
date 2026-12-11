// Single source of truth for ground altitude. Mesh, collision, objects, ship and
// player all use this exact function.
import { fbm2, ridge2, noise2, clamp } from '../core/Noise.js';

export function createHeightField(params) {
  const {
    seed = 1,
    radius = 900,
    amplitude = 130,
    frequency = 0.0016,
    octaves = 5,
    ridged = 0.35,
    waterLevel = -20,
    curvature = true,
    // Radius of the visual curve. Much bigger than the planet radius, so the
    // ground bends like a world and not like a football.
    curveRadius = 12000
  } = params;

  const amp = amplitude;
  const freq = frequency;
  const curve = curvature ? curveRadius : 0;

  // Ground shape without the planet curve: colours, biome and water depth read
  // this one, so a distant hill is not painted as rock just because it is far.
  // Three layers, never one:
  //   1. continental FBM: plains and wide valleys,
  //   2. ridged noise: sharp crests, only on the high ground,
  //   3. micro relief: breaks the soft plastic look at walking distance.
  function rawAt(x, z) {
    const continent = fbm2(x * freq + 12.3, z * freq - 7.7, seed, octaves);
    let h = continent * amp;
    if (ridged > 0) {
      const r = ridge2(x * freq * 0.72, z * freq * 0.72, seed + 41, Math.max(3, octaves - 1));
      // 1 - |2r - 1| squared: thin crests instead of round bumps.
      const crest = Math.pow(1 - Math.abs(r * 2 - 1), 2);
      const high = Math.max(0, continent + 0.15);
      h += high * crest * amp * ridged * 2.1;
    }
    // Micro relief, wavelength about 40 units: no aliasing with the 26 unit mesh.
    const micro = fbm2(x * 0.025, z * 0.025, seed + 91, 3) * 0.5 + noise2(x * 0.06, z * 0.06, seed + 17) * 0.5;
    h += (micro - 0.5) * amp * 0.12;
    // Soft valleys near the water line, keeps shorelines readable.
    const shore = clamp((h - waterLevel) / (amp * 0.5), -1, 1);
    h += Math.sin(shore * Math.PI) * amp * 0.06;
    return h;
  }

  // How far the planet curve pulls the ground down at this distance.
  function curveAt(x, z) {
    if (curve <= 0) return 0;
    return (x * x + z * z) / (2 * curve);
  }

  // The real ground: shape minus the planet curve. Mesh, collision, ship and
  // player all read this, so the curve is felt, not only drawn.
  function heightAt(x, z) {
    return rawAt(x, z) - curveAt(x, z);
  }

  function normalAt(x, z, eps = 2.5, height = heightAt) {
    const hL = height(x - eps, z);
    const hR = height(x + eps, z);
    const hD = height(x, z - eps);
    const hU = height(x, z + eps);
    const nx = hL - hR;
    const nz = hD - hU;
    const ny = 2 * eps;
    const len = Math.hypot(nx, ny, nz) || 1;
    return { x: nx / len, y: ny / len, z: nz / len };
  }

  function slopeAt(x, z, eps = 3) {
    const n = normalAt(x, z, eps);
    return 1 - n.y;
  }

  // Slope of the shape alone, blind to the planet curve.
  function slopeRawAt(x, z, eps = 3) {
    const n = normalAt(x, z, eps, rawAt);
    return 1 - n.y;
  }

  return { heightAt, rawAt, curveAt, normalAt, slopeAt, slopeRawAt, params };
}

// Altitude above the ground at a ground-local position.
export function altitudeAbove(field, x, y, z) {
  return y - field.heightAt(x, z);
}
