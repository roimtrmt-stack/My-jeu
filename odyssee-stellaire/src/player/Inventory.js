import { GAME } from '../config/game.config.js';

export class Inventory {
  constructor(data = null) {
    this.items = { carbon: 0, ferrite: 0, sodium: 0, units: 0, warpCell: 0 };
    if (data) this.load(data);
  }

  load(data) {
    for (const key of Object.keys(this.items)) {
      const v = Number(data[key]);
      this.items[key] = Number.isFinite(v) && v >= 0 ? v : 0;
    }
    for (const [k, v] of Object.entries(data)) {
      if (!(k in this.items) && Number.isFinite(Number(v))) this.items[k] = Number(v);
    }
  }

  add(id, amount = 1) {
    if (!Number.isFinite(amount) || amount === 0) return;
    this.items[id] = Math.max(0, (this.items[id] || 0) + amount);
  }

  remove(id, amount = 1) {
    if ((this.items[id] || 0) < amount) return false;
    this.items[id] -= amount;
    return true;
  }

  has(id, amount = 1) {
    return (this.items[id] || 0) >= amount;
  }

  hasAll(cost) {
    return Object.entries(cost).every(([k, v]) => this.has(k, v));
  }

  pay(cost) {
    if (!this.hasAll(cost)) return false;
    for (const [k, v] of Object.entries(cost)) this.remove(k, v);
    return true;
  }

  list() {
    return Object.entries(this.items)
      .filter(([, v]) => v > 0)
      .map(([k, v]) => ({ id: k, label: GAME.resources[k]?.label ?? GAME.rare[k]?.label ?? k, count: v }));
  }

  toJSON() {
    return { ...this.items };
  }
}
