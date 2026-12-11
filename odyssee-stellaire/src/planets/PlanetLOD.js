// Decides what a planet shows at a given altitude. Used by Planet.
export const LOD = {
  ORBIT: 'orbit',
  HIGH: 'high',
  ENTRY: 'entry',
  SURFACE: 'surface'
};

export function lodForAltitude(altitude, atmosphereHeight = 300) {
  if (altitude > atmosphereHeight * 6) return LOD.ORBIT;
  if (altitude > atmosphereHeight * 2.2) return LOD.HIGH;
  if (altitude > 90) return LOD.ENTRY;
  return LOD.SURFACE;
}

export function needsSurface(lod) {
  return lod === LOD.ENTRY || lod === LOD.SURFACE;
}

export function fogForAltitude(lod, def) {
  const base = def.sky.fogDensity;
  if (lod === LOD.SURFACE) return base * 1.6;
  if (lod === LOD.ENTRY) return base * 0.6;
  return 0;
}
