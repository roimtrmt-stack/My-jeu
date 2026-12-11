export class MainMenu {
  constructor({ onNew, onContinue, onOptions }) {
    this.root = document.getElementById('menu');
    this.btnNew = document.getElementById('btn-new');
    this.btnContinue = document.getElementById('btn-continue');
    this.btnOptions = document.getElementById('btn-options');
    this.btnNew.addEventListener('click', onNew);
    this.btnContinue.addEventListener('click', onContinue);
    this.btnOptions.addEventListener('click', onOptions);
  }

  show(hasSave) {
    this.btnContinue.disabled = !hasSave;
    this.root.classList.remove('hidden');
  }

  hide() {
    this.root.classList.add('hidden');
  }
}
