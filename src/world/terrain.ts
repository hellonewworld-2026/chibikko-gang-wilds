import type { BiomeId, BuffKind } from '../sim/types';

export const WORLD_HALF_EXTENT = 210;
export const WATER_LEVEL = -1.2;

export interface SkyIslandDef {
  id: string;
  nameJa: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  thickness: number;
  isBossArena?: boolean;
}

export interface UpdraftDef {
  id: string;
  x: number;
  yBottom: number;
  yTop: number;
  z: number;
  radius: number;
  liftSpeed: number;
}

export interface ShrineDef {
  id: string;
  nameJa: string;
  biome: BiomeId;
  x: number;
  z: number;
}

export interface OutpostDef {
  id: string;
  nameJa: string;
  biome: BiomeId;
  x: number;
  z: number;
}

export interface DepotDef {
  id: string;
  nameJa: string;
  x: number;
  z: number;
  parts: readonly ('plank' | 'log' | 'wheel' | 'fan' | 'rocket' | 'steer')[];
}

export const SKY_ISLANDS: readonly SkyIslandDef[] = [
  {
    id: 'sky_step_south',
    nameJa: '始まりの空島・南展望台',
    x: 24,
    y: 26,
    z: 22,
    radius: 14,
    thickness: 8,
  },
  {
    id: 'sky_step_east',
    nameJa: 'ゾナウ風車の浮島',
    x: 68,
    y: 38,
    z: -18,
    radius: 13,
    thickness: 8,
  },
  {
    id: 'sky_frost_bridge',
    nameJa: '白銀の天空渡り島',
    x: -38,
    y: 44,
    z: -74,
    radius: 14,
    thickness: 9,
  },
  {
    id: 'sky_pre_arena',
    nameJa: '神殿前の上昇門島',
    x: 14,
    y: 52,
    z: -38,
    radius: 12,
    thickness: 8,
  },
  {
    id: 'sky_citadel',
    nameJa: '天空の古代機神殿（ボスアリーナ）',
    x: 10,
    y: 62,
    z: -74,
    radius: 23,
    thickness: 12,
    isBossArena: true,
  },
];

export const SKY_UPDRAFTS: readonly UpdraftDef[] = [
  {
    id: 'updraft_meadow_launch',
    x: 24,
    yBottom: -2,
    yTop: 31,
    z: 36,
    radius: 6.5,
    liftSpeed: 13.5,
  },
  {
    id: 'updraft_ruins_launch',
    x: 52,
    yBottom: 0,
    yTop: 43,
    z: -6,
    radius: 6.5,
    liftSpeed: 14.5,
  },
  {
    id: 'updraft_east_to_gate',
    x: 34,
    yBottom: 24,
    yTop: 57,
    z: -28,
    radius: 6.5,
    liftSpeed: 14.5,
  },
  {
    id: 'updraft_frost_launch',
    x: -36,
    yBottom: 14,
    yTop: 50,
    z: -58,
    radius: 6.8,
    liftSpeed: 14.5,
  },
  {
    id: 'updraft_gate_to_citadel',
    x: 12,
    yBottom: 46,
    yTop: 69,
    z: -54,
    radius: 7.2,
    liftSpeed: 15.5,
  },
];

export const SHRINE_DEFS: readonly ShrineDef[] = [
  { id: 'shrine_forest', nameJa: 'ささやきの祠', biome: 'forest', x: -108, z: 38 },
  { id: 'shrine_ruins', nameJa: '古代風車の祠', biome: 'ruins', x: 112, z: 18 },
  { id: 'shrine_snow', nameJa: '白銀山頂の祠', biome: 'snow', x: -64, z: -136 },
];

export const OUTPOST_DEFS: readonly OutpostDef[] = [
  { id: 'outpost_forest', nameJa: '深森のヤカラ砦', biome: 'forest', x: -82, z: 68 },
  { id: 'outpost_ruins', nameJa: '遺跡ガーディアン陣地', biome: 'ruins', x: 94, z: -42 },
  { id: 'outpost_snow', nameJa: '白銀の氷楯キャンプ', biome: 'snow', x: -94, z: -98 },
];

export const SUPPLY_DEPOTS: readonly DepotDef[] = [
  {
    id: 'depot_lake_south',
    nameJa: '湖畔のクラフト資材場',
    x: -14,
    z: 30,
    parts: ['plank', 'log', 'fan', 'fan', 'steer', 'wheel', 'wheel'],
  },
  {
    id: 'depot_meadow_east',
    nameJa: '見晴らし台ゾナウ補給庫',
    x: 34,
    z: 62,
    parts: ['plank', 'wheel', 'wheel', 'wheel', 'wheel', 'fan', 'steer', 'rocket'],
  },
  {
    id: 'depot_ruins_launch',
    nameJa: '遺跡昇降プラットフォーム',
    x: 68,
    z: 14,
    parts: ['plank', 'fan', 'fan', 'fan', 'rocket', 'rocket', 'steer'],
  },
];

export interface TrailSegment {
  readonly ax: number;
  readonly az: number;
  readonly bx: number;
  readonly bz: number;
  readonly width: number;
}

export const WORLD_TRAILS: readonly TrailSegment[] = [
  // Lookout Cliff -> Base Camp -> Mirror Lake South Shore
  { ax: 0, az: 76, bx: 0, bz: 54, width: 3.4 },
  { ax: 0, az: 54, bx: 0, bz: 29, width: 3.2 },
  // Base Camp -> East Sky Updraft & Ruins Mesa
  { ax: 0, az: 54, bx: 24, bz: 36, width: 2.9 },
  { ax: 24, az: 36, bx: 68, bz: 14, width: 2.8 },
  { ax: 68, az: 14, bx: 112, bz: 18, width: 2.6 },
  // Base Camp -> West Whispering Forest & Shrine
  { ax: 0, az: 54, bx: -42, bz: 48, width: 2.9 },
  { ax: -42, az: 48, bx: -72, bz: 22, width: 2.6 },
  { ax: -72, az: 22, bx: -108, bz: 38, width: 2.5 },
  // Mirror Lake West Shore -> Frostpeak Foothill Camp
  { ax: -26, az: 14, bx: -24, bz: -46, width: 2.8 },
];

export interface ArchwayLandmark {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly scale: number;
}

export const RUIN_ARCHWAYS: readonly ArchwayLandmark[] = [
  { x: 0, z: 65, yaw: 0, scale: 1.15 },
  { x: 46, z: 24, yaw: -1.1, scale: 1.05 },
  { x: -38, z: 48, yaw: 1.45, scale: 0.95 },
  { x: 84, z: -4, yaw: 0.35, scale: 1.25 },
];

/** Returns 0..1 weight indicating whether (x, z) lies on a scenic beaten-earth road. */
export function getTrailFactor(x: number, z: number): number {
  let best = 0;
  for (const seg of WORLD_TRAILS) {
    const abx = seg.bx - seg.ax;
    const abz = seg.bz - seg.az;
    const lenSq = abx * abx + abz * abz || 1;
    const t = Math.max(0, Math.min(1, ((x - seg.ax) * abx + (z - seg.az) * abz) / lenSq));
    const px = seg.ax + abx * t;
    const pz = seg.az + abz * t;
    const d = Math.hypot(x - px, z - pz);
    // Gentle organic edge meander
    const wiggle = Math.sin(x * 0.22 + z * 0.18) * 0.45;
    const w = 1 - smoothstep(seg.width * 0.55, seg.width + 1.2, d + wiggle);
    if (w > best) best = w;
  }
  return best;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function gaussianHill(x: number, z: number, cx: number, cz: number, rx: number, rz: number, h: number): number {
  const dx = (x - cx) / rx;
  const dz = (z - cz) / rz;
  const d2 = dx * dx + dz * dz;
  if (d2 > 9) return 0;
  return h * Math.exp(-d2);
}

export function getBiomeAt(x: number, z: number): BiomeId {
  if (z < -42 && x < 42) return 'snow';
  if (x > 46 && z > -105) return 'ruins';
  if (x < -44 && z >= -42) return 'forest';
  return 'meadow';
}

export function getBiomeLabelJa(biome: BiomeId): string {
  switch (biome) {
    case 'meadow':
      return '始まりの草原';
    case 'forest':
      return 'ささやきの深森';
    case 'snow':
      return '極寒の白銀連峰';
    case 'ruins':
      return '古代遺跡台地';
    case 'sky':
      return '天空の浮島';
  }
}

/** Deterministic continuous terrain height in meters. */
export function getTerrainHeight(x: number, z: number): number {
  // Base gentle undulating meadow waves
  let h =
    1.8 +
    Math.sin(x * 0.032) * Math.cos(z * 0.028) * 1.4 +
    Math.sin(x * 0.075 + z * 0.055) * 0.48 +
    Math.cos(x * 0.015 - z * 0.019) * 0.9;

  // Starting lookout plateau at South-Center (x=0, z=74) + Base Camp bowl (x=0, z=54)
  h += gaussianHill(x, z, 0, 78, 22, 16, 4.8);
  h += gaussianHill(x, z, 0, 54, 18, 14, 1.4);

  // Mirror Lake central depression (x=0, z=6)
  h -= gaussianHill(x, z, 0, 6, 26, 22, 6.2);

  // Forest rolling ridges (west)
  const forestWeight = smoothstep(-24, -68, x) * smoothstep(-58, -10, z);
  h +=
    forestWeight *
    (5.2 + Math.sin(x * 0.065) * 2.1 + Math.cos(z * 0.07) * 1.9);

  // Ancient Ruins tiered stone mesa (east)
  const ruinsWeight = smoothstep(32, 74, x) * smoothstep(-105, -70, z);
  const ruinsPlateau = Math.floor((6 + Math.sin(x * 0.04) * 2.5 + Math.cos(z * 0.04) * 2.5) * 0.7) * 1.45;
  h += ruinsWeight * (4.5 + ruinsPlateau);
  h += gaussianHill(x, z, 112, 18, 20, 20, 7.5);

  // Frostpeak dramatic climbable mountains (north/northwest)
  const snowWeight = smoothstep(-28, -82, z) * (1 - smoothstep(35, 90, x));
  h +=
    snowWeight *
    (16.0 +
      Math.sin(x * 0.045) * 3.8 +
      Math.cos(z * 0.048) * 3.2);
  // Twin dramatic climbable peaks in Snow
  h += gaussianHill(x, z, -64, -136, 28, 24, 15.5);
  h += gaussianHill(x, z, -12, -118, 24, 22, 11.0);
  h += gaussianHill(x, z, -110, -96, 24, 24, 8.5);

  // Outer world boundary natural rim ridge keeping player framed in scenic valley
  const edgeDist = Math.max(Math.abs(x), Math.abs(z));
  if (edgeDist > 178) {
    const rim = smoothstep(178, 212, edgeDist);
    h += rim * 24;
  }

  return Math.round(h * 1000) / 1000;
}

export function getTerrainNormal(x: number, z: number): { x: number; y: number; z: number } {
  const eps = 0.6;
  const hL = getTerrainHeight(x - eps, z);
  const hR = getTerrainHeight(x + eps, z);
  const hD = getTerrainHeight(x, z - eps);
  const hU = getTerrainHeight(x, z + eps);
  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { x: nx / len, y: ny / len, z: nz / len };
}

export function findSkyIslandUnder(x: number, y: number, z: number): SkyIslandDef | null {
  let best: SkyIslandDef | null = null;
  for (const isl of SKY_ISLANDS) {
    const d = Math.hypot(x - isl.x, z - isl.z);
    if (d <= isl.radius && y >= isl.y - 3.0) {
      if (!best || isl.y > best.y) {
        best = isl;
      }
    }
  }
  return best;
}

/** Resolves walkable Y floor (Sky Island deck when above/on island, else ground terrain). */
export function sampleWalkableSurface(
  x: number,
  y: number,
  z: number
): { floorY: number; onSkyIsland: SkyIslandDef | null; normal: { x: number; y: number; z: number } } {
  const groundY = getTerrainHeight(x, z);
  const sky = findSkyIslandUnder(x, y, z);
  if (sky && sky.y > groundY) {
    return { floorY: sky.y, onSkyIsland: sky, normal: { x: 0, y: 1, z: 0 } };
  }
  return { floorY: groundY, onSkyIsland: null, normal: getTerrainNormal(x, z) };
}

export function isInUpdraft(
  x: number,
  y: number,
  z: number,
  litCampfires: ReadonlyArray<{ x: number; y: number; z: number; lit: boolean }> = []
): UpdraftDef | null {
  for (const up of SKY_UPDRAFTS) {
    if (y >= up.yBottom && y <= up.yTop && Math.hypot(x - up.x, z - up.z) <= up.radius) {
      return up;
    }
  }
  for (const cf of litCampfires) {
    if (!cf.lit) continue;
    if (y >= cf.y - 0.5 && y <= cf.y + 14 && Math.hypot(x - cf.x, z - cf.z) <= 3.6) {
      return {
        id: 'campfire_thermal',
        x: cf.x,
        yBottom: cf.y - 0.5,
        yTop: cf.y + 14,
        z: cf.z,
        radius: 3.6,
        liftSpeed: 10.5,
      };
    }
  }
  return null;
}

export function getBiomeAt3D(x: number, y: number, z: number): BiomeId {
  if (findSkyIslandUnder(x, y + 1, z) || y > getTerrainHeight(x, z) + 12) return 'sky';
  return getBiomeAt(x, z);
}

/** Ambient & effective temperature in Celsius driving survival warmth rules. */
export function getAmbientTempC(
  x: number,
  y: number,
  z: number,
  timeOfDay: number,
  nearCampfire: boolean,
  hasFireEquip: boolean,
  buffs: Readonly<Record<BuffKind, number>>
): { ambientC: number; effectiveC: number } {
  const biome = getBiomeAt3D(x, y, z);
  let base = 18;
  if (biome === 'forest') base = 15;
  else if (biome === 'ruins') base = 22;
  else if (biome === 'snow') base = -9;
  else if (biome === 'sky') base = 6;

  // Altitude drop + night drop
  base -= Math.max(0, y - 10) * 0.14;
  const nightFactor = timeOfDay < 6 || timeOfDay >= 20 ? 1 : timeOfDay < 8 || timeOfDay >= 18 ? 0.45 : 0;
  base -= nightFactor * 7;

  let bonus = 0;
  if (nearCampfire) bonus += 18;
  if (hasFireEquip) bonus += 14;
  if (buffs.coldResist > 0) bonus += 20;

  return {
    ambientC: Math.round(base),
    effectiveC: Math.round(base + bonus),
  };
}
