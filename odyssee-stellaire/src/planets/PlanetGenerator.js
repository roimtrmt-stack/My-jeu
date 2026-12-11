// Deterministic planet parameters from a seed.
import { Rng, hashString, clamp } from '../core/Noise.js';
import { PLANET_TYPES } from './PlanetTypes.js';
import { GAME } from '../config/game.config.js';

const SYL_A = ['Ae', 'Or', 'Ka', 'Vel', 'Tha', 'Ni', 'Os', 'Lu', 'Zar', 'Ith', 'Mar', 'Ely', 'Xan', 'Ur', 'Sol'];
const SYL_B = ['dra', 'thon', 'mir', 'lune', 'rix', 'sha', 'nor', 'tia', 'vos', 'gan', 'reth', 'lys', 'dor', 'quin'];
const SYL_C = ['', '', ' Prime', ' II', ' Minor', ' IV', ' Epsilon', ' Alpha', ' IX', ' VII'];

export function planetName(seed) {
  const rng = new Rng(seed >>> 0);
  return `${rng.pick(SYL_A)}${rng.pick(SYL_B)}${rng.pick(SYL_C)}`;
}

const TYPE_FOR_BIAS = {
  0: 'lush',
  1: 'desert',
  2: 'cryo',
  3: 'toxic',
  4: 'volcanic',
  5: 'ocean',
  6: 'crystal',
  7: 'dead'
};

export function generatePlanet({ systemSeed, index, type = null, nameOverride = null }) {
  const seed = (hashString(`${systemSeed}:planet:${index}`) >>> 0) || 1;
  const rng = new Rng(seed);
  const typeId = type || TYPE_FOR_BIAS[rng.int(0, 7)];
  const def = PLANET_TYPES[typeId];

  const radius = rng.float(1500, 2100);
  const gravityMul = def.gravity || rng.float(0.75, 1.35);
  const amplitude = def.terrain.amplitude * rng.float(0.82, 1.28);
  const waterLevel = def.terrain.waterLevel - rng.float(0, 22);
  const moons = rng.int(0, 2);
  const hasRings = rng.chance(def.id === 'crystal' ? 0.6 : 0.22);
  const tilt = rng.float(-0.28, 0.28);

  const continents = def.id === 'ocean'
    ? rng.float(0.12, 0.2)
    : def.id === 'desert' || def.id === 'volcanic' || def.id === 'dead'
      ? rng.float(0.85, 0.96)
      : rng.float(0.38, 0.62);

  return {
    seed,
    index,
    name: nameOverride || planetName(seed ^ 0x9e3779b9),
    type: typeId,
    label: def.label,
    def,
    radius,
    gravity: gravityMul * 9.8,
    gravityMul,
    terrain: {
      ...def.terrain,
      amplitude,
      frequency: def.terrain.frequency * rng.float(0.85, 1.2),
      octaves: def.terrain.octaves,
      waterLevel
    },
    vegetation: clamp(def.vegetation * rng.float(0.75, 1.3), 0, 1.4),
    weather: {
      kind: def.weather,
      intensity: rng.float(0.5, 1.2)
    },
    clouds: def.clouds,
    atmosphere: { height: GAME.planet.atmosphereHeight * rng.float(0.9, 1.25) },
    moons: Array.from({ length: moons }, (_, i) => ({
      seed: seed + i * 71,
      radius: radius * rng.float(0.12, 0.26),
      distance: radius * rng.float(3.2, 5.4),
      speed: rng.float(0.02, 0.06),
      phase: rng.float(0, Math.PI * 2)
    })),
    rings: hasRings
      ? { inner: radius * 1.35, outer: radius * 2.15, tilt: rng.float(-0.5, 0.5), color: def.space.landHigh }
      : null,
    rotationPeriod: rng.float(40, 140),
    tilt,
    continents,
    resource: GAME.rare[typeId],
    poiCount: rng.int(4, 9),
    landingBeacon: { x: 0, z: 0 }
  };
}

export function generateSystemPlanets(systemSeed, count) {
  const planets = [];
  for (let i = 0; i < count; i++) {
    planets.push(generatePlanet({ systemSeed, index: i }));
  }
  return planets;
}
