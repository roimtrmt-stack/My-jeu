export const GAME = {
  name: 'Odyssée Stellaire',
  saveKey: 'odyssee-stellaire.save',
  saveVersion: 3,
  startSystemSeed: 20260421,
  ship: {
    length: 15,
    baseSpeed: 260,
    boostSpeed: 980,
    dashSpeed: 1800,
    accel: 110,
    damping: 1.6,
    pitchRate: 0.9,
    yawRate: 1.35,
    rollRate: 1.8,
    liftRate: 70,
    // Virtual stick: mouse feeds a stick that recentres with a decay.
    stickSensitivity: 0.0035,
    stickDecay: 1.6,
    // Air speed cap, so the terrain LOD can build before the hull arrives.
    atmoSpeedMin: 120,
    atmoSpeedMax: 900,
    atmoSpeedPerAltitude: 4.5,
    groundClearance: 10,
    cameraDistance: 26,
    cameraBoostDistance: 42,
    cameraHeight: 6.5
  },
  planet: {
    radius: 1800,
    patchHalf: 2200,
    atmosphereHeight: 300,
    terrainSegments: 32,
    chunkSize: 400,
    chunkRadius: 3,
    atmosphereRatio: 0.22,
    // Above landingNearAltitude the ship flies an automatic descent, so the
    // pilot can land from the whole atmosphere with one key press.
    landingNearAltitude: 60,
    landingMaxSpeed: 34,
    landingMaxSlope: 0.42,
    landingMaxAltitude: 2400,
    walkSpeed: 26,
    runSpeed: 52,
    jumpSpeed: 30,
    jetpackSpeed: 42,
    jetpackFuel: 4.2,
    // Wide enough that the pilot always sees the boarding prompt on landing.
    reboardDistance: 60,
    gravityFactor: 1
  },
  space: {
    // The star is the largest body of the system: its radius beats every planet
    // (2100 max), and the worlds orbit far enough to never overlap.
    starRadius: 8000,
    planetDistanceMin: 26000,
    planetSpacing: 16000,
    planetDistanceMax: 106000,
    stationDistance: 4200,
    warpMinCost: 1
  },
  costs: {
    warpCell: { carbon: 40, ferrite: 25, sodium: 15 },
    repair: { ferrite: 12 },
    refuel: { carbon: 10 },
    shipBlaster: { ferrite: 45, sodium: 25 },
    survivalRifle: { ferrite: 30, carbon: 20 }
  },
  resources: {
    carbon: { label: 'Carbone', color: '#ffb35c' },
    ferrite: { label: 'Fer', color: '#b9c6d6' },
    sodium: { label: 'Sodium', color: '#ffe27a' },
    units: { label: 'Unités', color: '#7fe9ff' },
    warpCell: { label: 'Cellule de distorsion', color: '#b58cff' },
    shipBlaster: { label: 'Canon de vaisseau', color: '#ffb35c' },
    survivalRifle: { label: 'Fusil de survie', color: '#ff7a5c' }
  },
  rare: {
    lush: { id: 'spore', label: 'Spore vive' },
    desert: { id: 'silica', label: 'Silice rouge' },
    cryo: { id: 'iceCrystal', label: 'Cristal froid' },
    toxic: { id: 'acidGland', label: 'Glande acide' },
    volcanic: { id: 'livingAsh', label: 'Cendre vivante' },
    ocean: { id: 'abyssPearl', label: 'Perle abyssale' },
    crystal: { id: 'prismShard', label: 'Éclat prismatique' },
    dead: { id: 'ancientDust', label: 'Poussière ancienne' },
    // Only on the hostile world: the rarest find of the game.
    anomaly: { id: 'voidShard', label: 'Éclat du vide' }
  }
};

export const KEYS = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  up: ['Space'],
  down: ['ControlLeft', 'KeyC'],
  boost: ['ShiftLeft', 'ShiftRight'],
  dash: ['KeyX'],
  scan: ['KeyF'],
  interact: ['KeyE'],
  camera: ['KeyV'],
  map: ['KeyM'],
  inventory: ['KeyI'],
  pause: ['Escape']
};
