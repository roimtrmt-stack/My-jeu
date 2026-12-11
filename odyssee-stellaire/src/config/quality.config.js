export const QUALITY = {
  low: {
    name: 'Bas',
    pixelRatio: 1.0,
    shadows: false,
    shadowMapSize: 512,
    vegetation: 0.4,
    particles: 0.4,
    bloom: false,
    bloomStrength: 0,
    clouds: 'simple',
    water: 'simple',
    drawDistance: 0.6,
    chunkRadius: 2,
    terrainSegments: 20,
    maxTrees: 90
  },
  medium: {
    name: 'Moyen',
    pixelRatio: 1.25,
    shadows: true,
    shadowMapSize: 1024,
    vegetation: 0.7,
    particles: 0.7,
    bloom: true,
    bloomStrength: 0.42,
    clouds: 'detailed',
    water: 'shader',
    drawDistance: 1,
    chunkRadius: 3,
    terrainSegments: 32,
    maxTrees: 170
  },
  high: {
    name: 'Haut',
    pixelRatio: 1.5,
    shadows: true,
    shadowMapSize: 2048,
    vegetation: 1,
    particles: 1,
    bloom: true,
    bloomStrength: 0.62,
    clouds: 'high',
    water: 'reflective',
    drawDistance: 1.3,
    chunkRadius: 3,
    terrainSegments: 40,
    maxTrees: 240
  }
};

export const DEFAULT_QUALITY = 'medium';
