import test from 'node:test';
import assert from 'node:assert/strict';
import { generatePlanet, planetName } from '../src/planets/PlanetGenerator.js';
import { generateGalaxy } from '../src/galaxy/GalaxyGenerator.js';
import { GalaxyMap } from '../src/galaxy/GalaxyMap.js';
import { createHeightField, altitudeAbove } from '../src/planets/HeightField.js';
import { Inventory } from '../src/player/Inventory.js';
import { Crafting } from '../src/player/Crafting.js';
import { lodForAltitude, LOD } from '../src/planets/PlanetLOD.js';

test('planet generation is deterministic', () => {
  const a = generatePlanet({ systemSeed: 42, index: 1 });
  const b = generatePlanet({ systemSeed: 42, index: 1 });
  assert.equal(a.name, b.name);
  assert.equal(a.type, b.type);
  assert.equal(a.radius, b.radius);
  assert.equal(a.seed, b.seed);
  assert.equal(planetName(a.seed), planetName(b.seed));
});

test('different seeds give different planets', () => {
  const a = generatePlanet({ systemSeed: 42, index: 1 });
  const b = generatePlanet({ systemSeed: 43, index: 1 });
  assert.notEqual(a.name, b.name);
  assert.notEqual(a.seed, b.seed);
});

test('eight planet families exist', () => {
  const types = new Set();
  for (let i = 0; i < 40; i++) types.add(generatePlanet({ systemSeed: i, index: 0 }).type);
  for (const t of ['lush', 'desert', 'cryo', 'toxic', 'volcanic', 'ocean', 'crystal', 'dead']) {
    assert.ok(types.has(t), `missing ${t}`);
  }
});

test('height field is stable and finite', () => {
  const field = createHeightField({ seed: 9, radius: 1800, amplitude: 120, frequency: 0.0016, waterLevel: -20 });
  for (const [x, z] of [[0, 0], [50, -120], [999, 333], [-1800, 1800]]) {
    const h = field.heightAt(x, z);
    assert.ok(Number.isFinite(h));
    assert.equal(h, field.heightAt(x, z));
  }
});

test('altitude uses the same height function as the ground', () => {
  const field = createHeightField({ seed: 3, radius: 1800, amplitude: 90, frequency: 0.002, waterLevel: -10 });
  const x = 123;
  const z = -456;
  const h = field.heightAt(x, z);
  assert.equal(altitudeAbove(field, x, h + 40, z), 40);
});

test('galaxy is deterministic with 30+ systems', () => {
  const a = generateGalaxy(777, 48);
  const b = generateGalaxy(777, 48);
  assert.equal(a.length, 48);
  assert.deepEqual(a.map((s) => s.name), b.map((s) => s.name));
  assert.ok(a.every((s) => s.planetCount >= 3 && s.planetCount <= 6));
  assert.ok(a.every((s) => s.warpCost >= 1));
});

test('galaxy selection and warp costs', () => {
  const systems = generateGalaxy(5, 40);
  const map = new GalaxyMap(systems, systems[0].seed);
  const other = systems[1];
  assert.equal(map.warpProblem(systems[0].seed, 10), 'Vous êtes déjà dans ce système.');
  assert.match(map.warpProblem(other.seed, 0), /insuffisantes/);
  assert.ok(map.canWarp(other.seed, other.warpCost));
  map.markVisited(other.seed);
  assert.equal(map.current.seed, systems[0].seed);
  assert.equal(map.select(other.seed).visited, true);
});

test('inventory add, remove and pay', () => {
  const inv = new Inventory({ carbon: 5, ferrite: 2 });
  assert.equal(inv.has('carbon', 5), true);
  assert.equal(inv.remove('carbon', 9), false);
  inv.add('carbon', 40);
  assert.equal(inv.items.carbon, 45);
  assert.equal(inv.pay({ carbon: 40, ferrite: 2 }), true);
  assert.equal(inv.items.carbon, 5);
  assert.equal(inv.items.ferrite, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(inv.toJSON())).carbon, 5);
});

test('crafting costs and results', () => {
  const inv = new Inventory({ carbon: 40, ferrite: 25, sodium: 15 });
  const crafting = new Crafting(inv);
  assert.equal(crafting.canCraft('warpCell').ok, true);
  const res = crafting.craft('warpCell');
  assert.equal(res.ok, true);
  assert.equal(inv.items.warpCell, 1);
  assert.equal(inv.items.carbon, 0);
  assert.equal(crafting.canCraft('warpCell').ok, false);
  assert.equal(crafting.craft('warpCell').ok, false);
});

test('LOD thresholds are ordered', () => {
  assert.equal(lodForAltitude(5000), LOD.ORBIT);
  assert.equal(lodForAltitude(700), LOD.HIGH);
  assert.equal(lodForAltitude(200), LOD.ENTRY);
  assert.equal(lodForAltitude(20), LOD.SURFACE);
});
