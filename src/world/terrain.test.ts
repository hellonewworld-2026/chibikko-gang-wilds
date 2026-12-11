import { describe, expect, it } from 'vitest';
import {
  getAmbientTempC,
  getBiomeAt,
  getBiomeAt3D,
  getBiomeLabelJa,
  getTerrainHeight,
  getTerrainNormal,
  getTrailFactor,
  isInUpdraft,
  OUTPOST_DEFS,
  RUIN_ARCHWAYS,
  sampleWalkableSurface,
  SHRINE_DEFS,
  SKY_ISLANDS,
  SKY_UPDRAFTS,
  SUPPLY_DEPOTS,
  WATER_LEVEL,
} from './terrain';

describe('3D Terrain & Sky Islands', () => {
  it('returns deterministic heights and normalized terrain normals across biomes', () => {
    const h1 = getTerrainHeight(0, 74);
    const h2 = getTerrainHeight(0, 74);
    expect(h1).toBe(h2);
    expect(h1).toBeGreaterThan(2);

    expect(getTerrainHeight(0, 6)).toBeLessThan(WATER_LEVEL);

    const n = getTerrainNormal(0, 74);
    expect(Math.hypot(n.x, n.y, n.z)).toBeCloseTo(1, 3);
  });

  it('classifies all 4 ground biomes plus sky biome cleanly', () => {
    expect(getBiomeAt(0, 54)).toBe('meadow');
    expect(getBiomeAt(-80, 30)).toBe('forest');
    expect(getBiomeAt(-64, -120)).toBe('snow');
    expect(getBiomeAt(95, -20)).toBe('ruins');
    expect(getBiomeAt3D(SKY_ISLANDS[0].x, SKY_ISLANDS[0].y, SKY_ISLANDS[0].z)).toBe('sky');
    expect(getBiomeAt3D(-64, 24, -120)).toBe('snow');
  });

  it('provides Japanese biome labels for every biome', () => {
    expect(getBiomeLabelJa('meadow')).toContain('草原');
    expect(getBiomeLabelJa('forest')).toContain('森');
    expect(getBiomeLabelJa('snow')).toContain('白銀');
    expect(getBiomeLabelJa('ruins')).toContain('遺跡');
    expect(getBiomeLabelJa('sky')).toContain('空');
  });

  it('resolves floating Sky Island walkable surface separately from terrain underneath', () => {
    const isl = SKY_ISLANDS[0];
    const above = sampleWalkableSurface(isl.x, isl.y + 1, isl.z);
    expect(above.onSkyIsland?.id).toBe(isl.id);
    expect(above.floorY).toBe(isl.y);

    const below = sampleWalkableSurface(isl.x, 2, isl.z);
    expect(below.onSkyIsland).toBeNull();
    expect(below.floorY).toBeCloseTo(getTerrainHeight(isl.x, isl.z), 4);
  });

  it('defines 5 progressive sky islands ending at boss citadel and connected updrafts', () => {
    expect(SKY_ISLANDS.length).toBe(5);
    expect(SKY_ISLANDS[4].isBossArena).toBe(true);
    expect(SKY_UPDRAFTS.length).toBeGreaterThanOrEqual(5);
    expect(SHRINE_DEFS.length).toBe(3);
    expect(OUTPOST_DEFS.length).toBe(3);
    expect(SUPPLY_DEPOTS.length).toBe(3);
  });

  it('detects Sky Island launch updrafts and lit campfire thermals', () => {
    const up = SKY_UPDRAFTS[0];
    expect(isInUpdraft(up.x, up.yBottom + 4, up.z)?.id).toBe(up.id);
    expect(isInUpdraft(up.x + 50, up.yBottom + 4, up.z)).toBeNull();

    const campfireLift = isInUpdraft(0, 5, 54, [{ x: 0, y: 2, z: 54, lit: true }]);
    expect(campfireLift?.liftSpeed).toBeGreaterThan(8);

    const unlitLift = isInUpdraft(0, 5, 54, [{ x: 0, y: 2, z: 54, lit: false }]);
    expect(unlitLift).toBeNull();
  });

  it('models freezing Frostpeak temperatures and warmth mitigation from campfires, fire Fuse, and spicy stew', () => {
    const noBuff = { coldResist: 0, attackUp: 0, speedUp: 0 };
    const cold = getAmbientTempC(-64, 24, -120, 12, false, false, noBuff);
    expect(cold.effectiveC).toBeLessThan(-4);

    const nightCold = getAmbientTempC(-64, 24, -120, 2, false, false, noBuff);
    expect(nightCold.ambientC).toBeLessThan(cold.ambientC);

    const warmed = getAmbientTempC(-64, 24, -120, 12, true, true, { ...noBuff, coldResist: 60 });
    expect(warmed.effectiveC).toBeGreaterThan(20);
  });

  it('computes beaten-earth trail weights along main adventure roads and defines scenic ruin archways', () => {
    // Directly on the Lookout -> Base Camp road at (0, 65)
    expect(getTrailFactor(0, 65)).toBeGreaterThan(0.7);
    // Far off-road in the wilderness
    expect(getTrailFactor(-160, 145)).toBe(0);
    // At least 4 scenic mossy ruin archways framing the trails
    expect(RUIN_ARCHWAYS.length).toBeGreaterThanOrEqual(4);
  });
});
