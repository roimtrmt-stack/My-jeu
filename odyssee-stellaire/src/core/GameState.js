// Finite state machine for the game loop and for the player mode.
export const STATE = {
  MENU: 'menu',
  LOADING: 'loading',
  SPACE: 'space',
  ATMOSPHERE: 'atmosphere',
  LANDING: 'landing',
  SURFACE: 'surface',
  DOCKED: 'docked',
  GALAXY: 'galaxy',
  WARP: 'warp',
  PAUSED: 'paused'
};

export class GameState {
  constructor(initial = STATE.MENU) {
    this.current = initial;
    this.previous = null;
    this._listeners = new Set();
  }

  set(next, payload = null) {
    if (next === this.current) return;
    this.previous = this.current;
    this.current = next;
    for (const fn of this._listeners) fn(next, this.previous, payload);
  }

  is(...names) {
    return names.includes(this.current);
  }

  onChange(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }
}
