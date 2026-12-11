export class PauseMenu {
  constructor({ onResume, onSave, onOptions, onQuit }) {
    this.root = document.getElementById('pause');
    document.getElementById('btn-resume').addEventListener('click', onResume);
    document.getElementById('btn-save').addEventListener('click', onSave);
    document.getElementById('btn-options-pause').addEventListener('click', onOptions);
    document.getElementById('btn-quit').addEventListener('click', onQuit);
  }

  show() { this.root.classList.remove('hidden'); }
  hide() { this.root.classList.add('hidden'); }
  get visible() { return !this.root.classList.contains('hidden'); }
}
