export class TimeManager {
  constructor() {
    this.clock = 0;
    this.delta = 0;
    this.elapsed = 0;
    this.frame = 0;
    this.scale = 1;
    this.fps = 60;
    this._acc = 0;
    this._frames = 0;
  }

  update(realDelta) {
    this.delta = Math.min(0.05, realDelta) * this.scale;
    this.clock = Math.min(0.05, realDelta);
    this.elapsed += this.delta;
    this.frame++;
    this._acc += realDelta;
    this._frames++;
    if (this._acc > 0.5) {
      this.fps = Math.round(this._frames / this._acc);
      this._acc = 0;
      this._frames = 0;
    }
  }
}
