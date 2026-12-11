export class LoadingScreen {
  constructor() {
    this.root = document.getElementById('loading');
    this.fill = document.getElementById('loading-fill');
    this.step = document.getElementById('loading-step');
    this.title = document.getElementById('loading-title');
  }

  show(title = 'CALIBRAGE DES SYSTÈMES') {
    this.title.textContent = title;
    this.fill.style.width = '0%';
    this.step.textContent = 'Initialisation…';
    this.root.classList.remove('hidden');
  }

  progress(ratio, label) {
    this.fill.style.width = `${Math.round(Math.min(1, Math.max(0, ratio)) * 100)}%`;
    if (label) this.step.textContent = label;
  }

  hide() {
    this.root.classList.add('hidden');
  }
}
