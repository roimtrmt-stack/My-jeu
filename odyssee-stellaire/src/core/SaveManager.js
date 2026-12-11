// Versioned local save with validation, backup and migration.
import { GAME } from '../config/game.config.js';

const KEY = GAME.saveKey;
const BACKUP = KEY + '.backup';
const VERSION = GAME.saveVersion;

function storage() {
  try {
    const s = window.localStorage;
    const probe = '__os_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

export function defaultSave(seed = GAME.startSystemSeed) {
  return {
    version: VERSION,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    systemSeed: seed,
    galaxySeed: 133742,
    planetIndex: 0,
    planetSeed: seed + 17,
    surfaceEntry: null,
    inventory: { carbon: 55, ferrite: 40, sodium: 30, units: 1200, warpCell: 1 },
    discoveries: [],
    anomaliesScanned: [],
    visitedSystems: [seed],
    ship: { integrity: 100, fuel: 100 },
    options: { quality: 'medium', fov: 82, volume: 0.6, sensitivity: 0.8, debug: false },
    stats: { warps: 0, landings: 0, scans: 0 },
    playtime: 0
  };
}

export function validateSave(data) {
  if (!data || typeof data !== 'object') return 'Format invalide.';
  if (typeof data.version !== 'number') return 'Version absente.';
  if (!Number.isFinite(data.systemSeed)) return 'Système absent.';
  if (!data.inventory || typeof data.inventory !== 'object') return 'Inventaire absent.';
  for (const k of ['carbon', 'ferrite', 'sodium', 'units']) {
    if (!Number.isFinite(data.inventory[k]) || data.inventory[k] < 0) return 'Inventaire corrompu.';
  }
  if (!Array.isArray(data.discoveries)) return 'Journal corrompu.';
  return null;
}

// Fills missing fields from a fresh save, then bumps the version.
export function migrateSave(data) {
  const base = defaultSave();
  const merged = {
    ...base,
    ...data,
    inventory: { ...base.inventory, ...(data.inventory || {}) },
    ship: { ...base.ship, ...(data.ship || {}) },
    options: { ...base.options, ...(data.options || {}) },
    stats: { ...base.stats, ...(data.stats || {}) },
    version: VERSION
  };
  if (!Array.isArray(data.visitedSystems) || data.visitedSystems.length === 0) {
    merged.visitedSystems = [merged.systemSeed];
  }
  return merged;
}

export class SaveManager {
  constructor() {
    this.storage = storage();
    this.lastError = null;
  }

  available() {
    return !!this.storage;
  }

  load() {
    if (!this.storage) return null;
    const raw = this.storage.getItem(KEY);
    if (!raw) return null;
    try {
      let data = JSON.parse(raw);
      let err = validateSave(data);
      if (err) throw new Error(err);
      if (data.version !== VERSION) data = migrateSave(data);
      return data;
    } catch (e) {
      this.lastError = e.message;
      // Try the backup before giving up.
      const backup = this.storage.getItem(BACKUP);
      if (backup) {
        try {
          const data = migrateSave(JSON.parse(backup));
          if (!validateSave(data)) {
            this.storage.setItem(KEY, JSON.stringify(data));
            return data;
          }
        } catch {}
      }
      return null;
    }
  }

  hasSave() {
    if (!this.storage) return false;
    const raw = this.storage.getItem(KEY);
    if (!raw) return false;
    try {
      return validateSave(JSON.parse(raw)) === null;
    } catch {
      return false;
    }
  }

  save(data) {
    if (!this.storage) return false;
    try {
      const payload = { ...data, version: VERSION, updatedAt: Date.now() };
      const err = validateSave(payload);
      if (err) throw new Error(err);
      const previous = this.storage.getItem(KEY);
      if (previous) this.storage.setItem(BACKUP, previous);
      this.storage.setItem(KEY, JSON.stringify(payload));
      return true;
    } catch (e) {
      this.lastError = e.message;
      return false;
    }
  }

  clear() {
    if (!this.storage) return;
    this.storage.removeItem(KEY);
    this.storage.removeItem(BACKUP);
  }
}
