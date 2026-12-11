// Galaxy model: visited systems, reachability and warp cost checks.
export class GalaxyMap {
  constructor(systems, currentSeed) {
    this.systems = systems;
    this.currentSeed = currentSeed;
    this.bySeed = new Map(systems.map((s) => [s.seed, s]));
    this.refreshCosts(currentSeed);
  }

  // expandGalaxy already pushed the new systems into the shared array; this only
  // adds them to the seed index, so nothing is listed twice.
  register(list) {
    for (const s of list) {
      if (!this.bySeed.has(s.seed)) this.bySeed.set(s.seed, s);
    }
  }

  // Cost and distance are always measured from the system the ship is in.
  refreshCosts(currentSeed = this.currentSeed) {
    this.currentSeed = currentSeed;
    const from = this.bySeed.get(currentSeed) || this.systems[0];
    if (!from) return;
    for (const s of this.systems) {
      s.distance = Math.hypot(s.x - from.x, s.y - from.y);
      s.warpCost = Math.max(1, Math.min(4, Math.ceil(s.distance / 140)));
    }
  }

  markVisited(seed) {
    const s = this.bySeed.get(seed);
    if (s) s.visited = true;
  }

  get current() {
    return this.bySeed.get(this.currentSeed) || this.systems[0];
  }

  select(seed) {
    return this.bySeed.get(seed) || null;
  }

  // Reason string when the jump is impossible, empty when it is possible.
  warpProblem(seed, warpCells) {
    const target = this.bySeed.get(seed);
    if (!target) return 'Système inconnu.';
    if (seed === this.currentSeed) return 'Vous êtes déjà dans ce système.';
    if (warpCells < target.warpCost) return 'Cellules de distorsion insuffisantes.';
    return '';
  }

  canWarp(seed, warpCells) {
    return this.warpProblem(seed, warpCells) === '';
  }

  costFor(seed) {
    return this.bySeed.get(seed)?.warpCost ?? 0;
  }

  distanceBetween(aSeed, bSeed) {
    const a = this.bySeed.get(aSeed);
    const b = this.bySeed.get(bSeed);
    if (!a || !b) return 0;
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
}
