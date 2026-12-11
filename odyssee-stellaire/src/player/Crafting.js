import { GAME } from '../config/game.config.js';

export const RECIPES = [
  {
    id: 'warpCell',
    label: 'Cellule de distorsion',
    cost: GAME.costs.warpCell,
    output: { warpCell: 1 },
    hint: 'Carburant de saut interstellaire.'
  },
  {
    id: 'repair',
    label: 'Kit de réparation',
    cost: GAME.costs.repair,
    output: { repairKit: 1 },
    hint: 'Répare l’intégrité du vaisseau au sol.'
  },
  {
    id: 'fuel',
    label: 'Recharge de propulsion',
    cost: GAME.costs.refuel,
    output: { fuel: 25 },
    hint: 'Rend du carburant de propulsion.'
  },
  {
    id: 'survivalRifle',
    label: 'Fusil de survie',
    cost: GAME.costs.survivalRifle,
    output: { survivalRifle: 1 },
    hint: 'Arme du pilote. Clic gauche pour tirer sur les créatures.'
  },
  {
    id: 'shipBlaster',
    label: 'Canon de vaisseau',
    cost: GAME.costs.shipBlaster,
    output: { shipBlaster: 1 },
    hint: 'Arme du vaisseau. Obligatoire pour quitter une planète anomalie.'
  }
];

export class Crafting {
  constructor(inventory) {
    this.inventory = inventory;
    this.recipes = RECIPES;
  }

  canCraft(id) {
    const r = this.recipes.find((x) => x.id === id);
    if (!r) return { ok: false, reason: 'Recette inconnue.' };
    if (!this.inventory.hasAll(r.cost)) return { ok: false, reason: 'Ressources insuffisantes.' };
    return { ok: true, reason: '' };
  }

  craft(id) {
    const check = this.canCraft(id);
    if (!check.ok) return check;
    const recipe = this.recipes.find((x) => x.id === id);
    this.inventory.pay(recipe.cost);
    for (const [k, v] of Object.entries(recipe.output)) {
      this.inventory.add(k, v);
    }
    return { ok: true, reason: '', recipe };
  }

  costLabel(id) {
    const r = this.recipes.find((x) => x.id === id);
    if (!r) return '';
    return Object.entries(r.cost)
      .map(([k, v]) => `${GAME.resources[k]?.label ?? k} ${v}`)
      .join(' · ');
  }
}
