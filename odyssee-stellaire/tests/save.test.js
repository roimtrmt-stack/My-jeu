import test from 'node:test';
import assert from 'node:assert/strict';

class FakeStorage {
  constructor() { this.map = new Map(); }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
}

const fake = new FakeStorage();
globalThis.window = { localStorage: fake };

const { SaveManager, defaultSave, validateSave, migrateSave } = await import('../src/core/SaveManager.js');
const { GameState, STATE } = await import('../src/core/GameState.js');

test('save round trip', () => {
  const mgr = new SaveManager();
  const data = defaultSave(99);
  data.inventory.carbon = 77;
  assert.equal(mgr.save(data), true);
  const loaded = mgr.load();
  assert.equal(loaded.inventory.carbon, 77);
  assert.equal(loaded.systemSeed, 99);
});

test('corrupt save falls back to backup', () => {
  fake.map.clear();
  const mgr = new SaveManager();
  const good = defaultSave(7);
  mgr.save(good);
  mgr.save({ ...good, systemSeed: 8 });
  fake.setItem('odyssee-stellaire.save', '{not json');
  const loaded = mgr.load();
  assert.ok(loaded);
  assert.equal(loaded.systemSeed, 7);
});

test('validation rejects broken payloads', () => {
  assert.equal(validateSave(null), 'Format invalide.');
  assert.match(validateSave({ version: 1 }), /Système/);
  assert.equal(validateSave(defaultSave()), null);
  assert.match(validateSave({ ...defaultSave(), inventory: { carbon: -4 } }), /Inventaire/);
});

test('migration fills missing fields', () => {
  const old = { version: 1, systemSeed: 5, inventory: { carbon: 3, ferrite: 1, sodium: 1, units: 2 }, discoveries: [] };
  const migrated = migrateSave(old);
  assert.equal(migrated.version, 3);
  assert.deepEqual(migrated.ship, { integrity: 100, fuel: 100 });
  assert.deepEqual(migrated.visitedSystems, [5]);
});

test('state machine notifies transitions only on change', () => {
  const s = new GameState(STATE.SPACE);
  const seen = [];
  s.onChange((n, p) => seen.push([p, n]));
  s.set(STATE.SPACE);
  s.set(STATE.SURFACE);
  assert.deepEqual(seen, [[STATE.SPACE, STATE.SURFACE]]);
  assert.equal(s.is(STATE.SURFACE), true);
});
