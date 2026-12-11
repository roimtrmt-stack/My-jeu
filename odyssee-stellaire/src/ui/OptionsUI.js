export class OptionsUI {
  constructor({ getOptions, onChange, onClose }) {
    this.root = document.getElementById('options');
    this.getOptions = getOptions;
    this.onChange = onChange;
    this.onClose = onClose;
    this.qualityButtons = [...document.querySelectorAll('#opt-quality button')];
    this.fov = document.getElementById('opt-fov');
    this.fovVal = document.getElementById('opt-fov-val');
    this.volume = document.getElementById('opt-volume');
    this.volumeVal = document.getElementById('opt-volume-val');
    this.sens = document.getElementById('opt-sens');
    this.sensVal = document.getElementById('opt-sens-val');
    this.debug = document.getElementById('opt-debug');

    this.qualityButtons.forEach((b) => b.addEventListener('click', () => {
      this._set({ quality: b.dataset.q });
    }));
    this.fov.addEventListener('input', () => {
      this.fovVal.textContent = this.fov.value;
      this._set({ fov: Number(this.fov.value) }, false);
    });
    this.volume.addEventListener('input', () => {
      this.volumeVal.textContent = this.volume.value;
      this._set({ volume: Number(this.volume.value) / 100 }, false);
    });
    this.sens.addEventListener('input', () => {
      this.sensVal.textContent = this.sens.value;
      this._set({ sensitivity: Number(this.sens.value) / 100 }, false);
    });
    this.debug.addEventListener('change', () => this._set({ debug: this.debug.checked }));
    document.getElementById('btn-options-back').addEventListener('click', () => this.hide());
  }

  _set(patch, render = true) {
    this.onChange(patch);
    if (render) this.render();
  }

  render() {
    const o = this.getOptions();
    for (const b of this.qualityButtons) b.classList.toggle('active', b.dataset.q === o.quality);
    this.fov.value = o.fov;
    this.fovVal.textContent = o.fov;
    this.volume.value = Math.round(o.volume * 100);
    this.volumeVal.textContent = Math.round(o.volume * 100);
    this.sens.value = Math.round(o.sensitivity * 100);
    this.sensVal.textContent = Math.round(o.sensitivity * 100);
    this.debug.checked = !!o.debug;
  }

  show() {
    this.render();
    this.root.classList.remove('hidden');
  }

  hide() {
    this.root.classList.add('hidden');
    this.onClose?.();
  }

  get visible() {
    return !this.root.classList.contains('hidden');
  }
}
