// Endless galaxy: a jittered lattice of cells, each cell maybe holding a system.
// Nothing is stored as a fixed list, so travel never reaches an edge.
import { Rng, hashString } from '../core/Noise.js';

const PREFIX = ['HYA', 'VEL', 'ORI', 'THE', 'ZAN', 'KEP', 'ALC', 'NYX', 'RHE', 'OST', 'EID', 'TAL'];
const SUFFIX = ['DES', 'ION', 'ARI', 'OS', 'UMA', 'EON', 'RUS', 'ATH', 'IS', 'ORB'];
const STAR_CLASSES = [
  { id: 'O', label: 'Bleue', color: 0x9dc6ff, temp: 26000, radius: 1.9 },
  { id: 'B', label: 'Bleu-blanc', color: 0xbcd8ff, temp: 15000, radius: 1.5 },
  { id: 'A', label: 'Blanche', color: 0xf2f6ff, temp: 9000, radius: 1.2 },
  { id: 'F', label: 'Jaune-blanc', color: 0xfff3d0, temp: 7000, radius: 1.1 },
  { id: 'G', label: 'Jaune', color: 0xffd98a, temp: 5800, radius: 1.0 },
  { id: 'K', label: 'Orange', color: 0xffae5e, temp: 4300, radius: 0.92 },
  { id: 'M', label: 'Rouge', color: 0xff7b52, temp: 3200, radius: 0.8 }
];

// Chart distance between two neighbouring cells. A jump costs one cell per 140.
const CELL = 260;
const STAR_DENSITY = 0.72;

export function systemSeedFrom(galaxySeed, index) {
  return hashString(`${galaxySeed}:system:${index}`) >>> 0;
}

export function cellSeed(galaxySeed, cx, cy) {
  return hashString(`${galaxySeed}:cell:${cx}:${cy}`) >>> 0;
}

function makeCell(galaxySeed, cx, cy, used) {
  const seed = cellSeed(galaxySeed, cx, cy);
  const rng = new Rng(seed);
  const isStart = cx === 0 && cy === 0;
  if (!isStart && !rng.chance(STAR_DENSITY)) return null;

  let name = '';
  for (let t = 0; t < 24; t++) {
    name = `${rng.pick(PREFIX)}-${rng.pick(SUFFIX)}${rng.int(100, 999)}`;
    if (!used.has(name)) break;
  }
  if (used.has(name)) {
    const a = Math.abs(cx * 71 + cy * 13) % PREFIX.length;
    const b = Math.abs(cx * 29 + cy * 47) % SUFFIX.length;
    name = `${PREFIX[a]}-${SUFFIX[b]}${(Math.abs(cx * 131 + cy * 17) % 900) + 100}`;
  }
  used.add(name);

  const star = STAR_CLASSES[rng.int(0, STAR_CLASSES.length - 1)];
  const jitter = 0.26;
  return {
    seed,
    name,
    star,
    planetCount: rng.int(3, 6),
    // Slight jitter so the lattice reads as scattered stars, not a grid.
    x: (cx + rng.float(-jitter, jitter)) * CELL,
    y: (cy + rng.float(-jitter, jitter)) * CELL,
    cx,
    cy,
    distance: 0,
    warpCost: 1,
    hasStation: rng.chance(0.72),
    hasAnomaly: rng.chance(0.42),
    anomalySeed: rng.float(0, 1000) | 0,
    resourceWealth: rng.float(0.6, 1.6),
    visited: false,
    discovered: false
  };
}

// Grows rings of cells out of one centre until it holds `count` systems.
export function generateGalaxyAround(galaxySeed, cx, cy, count = 48) {
  const used = new Set();
  const seen = new Set();
  const systems = [];
  for (let ring = 0; ring <= 40 && systems.length < count; ring++) {
    for (let dy = -ring; dy <= ring && systems.length < count; dy++) {
      for (let dx = -ring; dx <= ring && systems.length < count; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        const s = makeCell(galaxySeed, cx + dx, cy + dy, used);
        if (!s || seen.has(s.seed)) continue;
        seen.add(s.seed);
        systems.push(s);
      }
    }
  }
  return systems;
}

export function generateGalaxy(galaxySeed, count = 48) {
  return generateGalaxyAround(galaxySeed, 0, 0, count);
}

// Adds the cells around one system. Called after every jump, so the chart always
// offers new destinations and never runs out.
export function expandGalaxy(systems, galaxySeed, seed, rings = 2) {
  const bySeed = new Map(systems.map((s) => [s.seed, s]));
  const current = bySeed.get(seed);
  if (!current) return [];
  const used = new Set(systems.map((s) => s.name));
  const added = [];
  for (let dy = -rings; dy <= rings; dy++) {
    for (let dx = -rings; dx <= rings; dx++) {
      const s = makeCell(galaxySeed, current.cx + dx, current.cy + dy, used);
      if (!s || bySeed.has(s.seed)) continue;
      bySeed.set(s.seed, s);
      added.push(s);
    }
  }
  systems.push(...added);
  return added;
}

// The starting system must be safe, with a lush planet and a station.
export function createStartSystem(galaxySeed = 133742) {
  const systems = generateGalaxy(galaxySeed, 48);
  const start = systems[0];
  start.hasStation = true;
  start.hasAnomaly = false;
  start.planetCount = 4;
  return { systems, start };
}
