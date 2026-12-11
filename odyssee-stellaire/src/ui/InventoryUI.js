import { GAME } from '../config/game.config.js';

export class InventoryUI {
  constructor(inventory, crafting, { onChange } = {}) {
    this.root = document.getElementById('inventory');
    this.grid = document.getElementById('inv-grid');
    this.list = document.getElementById('craft-list');
    this.inventory = inventory;
    this.crafting = crafting;
    this.onChange = onChange;
    document.getElementById('btn-inv-close').addEventListener('click', () => this.hide());
  }

  show() {
    this.render();
    this.root.classList.remove('hidden');
  }

  hide() {
    this.root.classList.add('hidden');
  }

  get visible() {
    return !this.root.classList.contains('hidden');
  }

  render() {
    const items = this.inventory.list();
    this.grid.innerHTML = '';
    if (!items.length) {
      this.grid.innerHTML = '<div class="inv-cell"><span>Inventaire vide</span><b>—</b></div>';
    }
    for (const item of items) {
      const cell = document.createElement('div');
      cell.className = 'inv-cell';
      cell.innerHTML = `<span>${item.label}</span><b>${Math.round(item.count)}</b>`;
      this.grid.appendChild(cell);
    }

    this.list.innerHTML = '';
    for (const recipe of this.crafting.recipes) {
      const check = this.crafting.canCraft(recipe.id);
      const row = document.createElement('div');
      row.className = 'craft-item';
      row.innerHTML = `
        <div>
          <div class="ci-name">${recipe.label}</div>
          <div class="ci-cost">${this.crafting.costLabel(recipe.id)}</div>
        </div>
        <button ${check.ok ? '' : 'disabled'}>Fabriquer</button>`;
      row.querySelector('button').addEventListener('click', () => {
        const res = this.crafting.craft(recipe.id);
        if (res.ok) {
          this.onChange?.(recipe);
          this.render();
        }
      });
      this.list.appendChild(row);
    }
  }
}
