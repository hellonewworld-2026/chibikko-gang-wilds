import { BASE_WEAPONS, FUSE_SPECS } from '../data/items';
import { BLUEPRINTS } from '../data/recipes';
import {
  getAmbientTempC,
  getBiomeAt,
  getBiomeAt3D,
  getBiomeLabelJa,
  getTerrainHeight,
  isInUpdraft,
  OUTPOST_DEFS,
  sampleWalkableSurface,
  SHRINE_DEFS,
  SKY_ISLANDS,
  SUPPLY_DEPOTS,
  WATER_LEVEL,
  WORLD_HALF_EXTENT,
} from '../world/terrain';
import { getEffectiveWeaponStats, getEquippedWeapon, grantWeapon } from './fuse';
import type {
  ArrowElement,
  CampfireSpot,
  Contraption,
  EnemyEntity,
  GatherPickup,
  MaterialId,
  OutpostState,
  ShrineState,
  TreasureChest,
  WildsInput,
  WildsWorldState,
} from './types';
import {
  mountNearestOrInteract,
  toggleContraptionPower,
  updateHeldPartTransform,
  stepContraptions,
} from './ultrahand_helpers';

export type WildsSfxId =
  | 'jump'
  | 'glideOpen'
  | 'slash'
  | 'hit'
  | 'flurry'
  | 'bowShot'
  | 'pickup'
  | 'glue'
  | 'fuse'
  | 'cook'
  | 'shrine'
  | 'hurt'
  | 'bossLaser'
  | 'victory';

export interface WildsSimCallbacks {
  onSfx?: (id: WildsSfxId) => void;
  onOpenCookPot?: () => void;
  onSave?: (state: WildsWorldState) => void;
  onVictory?: (state: WildsWorldState) => void;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function lerpAngle(current: number, target: number, alpha: number): number {
  const diff = wrapAngle(target - current);
  return wrapAngle(current + diff * Math.min(1, Math.max(0, alpha)));
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createWildsWorldState(): WildsWorldState {
  let nextId = 1;
  const startY = getTerrainHeight(0, 74);

  const shrines: ShrineState[] = SHRINE_DEFS.map((s) => ({
    id: s.id,
    nameJa: s.nameJa,
    biome: s.biome,
    x: s.x,
    y: getTerrainHeight(s.x, s.z),
    z: s.z,
    completed: false,
  }));

  const outposts: OutpostState[] = OUTPOST_DEFS.map((o) => ({
    id: o.id,
    nameJa: o.nameJa,
    biome: o.biome,
    x: o.x,
    y: getTerrainHeight(o.x, o.z),
    z: o.z,
    cleared: false,
  }));

  const campfires: CampfireSpot[] = [
    { id: 'camp_base', nameJa: '始まりの焚き火＆料理鍋', x: 0, y: getTerrainHeight(0, 54), z: 54, lit: true },
    { id: 'camp_forest', nameJa: '深森の野営焚き火', x: -72, y: getTerrainHeight(-72, 22), z: 22, lit: false },
    { id: 'camp_snow', nameJa: '雪山登り口の焚き火', x: -24, y: getTerrainHeight(-24, -46), z: -46, lit: true },
    { id: 'camp_ruins', nameJa: '古代遺跡の焚き火', x: 66, y: getTerrainHeight(66, -12), z: -12, lit: true },
  ];

  // Scattered natural resources + Fuse crystals + collectibles across biomes
  const pickups: GatherPickup[] = [];
  const rand = seededRand(20261208);

  const addPickup = (materialId: MaterialId, x: number, z: number, count = 1, skyY?: number) => {
    const y = skyY ?? getTerrainHeight(x, z);
    if (y < WATER_LEVEL + 0.15) return;
    pickups.push({
      id: `pck_${nextId++}`,
      materialId,
      count,
      x,
      y,
      z,
      collected: false,
      respawnTimer: 0,
    });
  };

  // Guaranteed starter pickups right along path from spawn (0,74) -> Base Camp (0,54) -> Mirror Lake
  addPickup('apple', -3.5, 62, 2);
  addPickup('spicy_pepper', 4.5, 58, 2);
  addPickup('boulder', -4.5, 50, 1);
  addPickup('fire_ruby', 6.5, 48, 1);
  addPickup('zonai_fan_part', 14, 42, 1);

  for (let i = 0; i < 65; i++) {
    const rx = (rand() - 0.5) * 340;
    const rz = (rand() - 0.5) * 340;
    const biome = getBiomeAt(rx, rz);
    if (biome === 'meadow') {
      const pool: MaterialId[] = ['apple', 'stamina_herb', 'wood', 'boulder', 'flint'];
      addPickup(pool[i % pool.length], rx, rz, i % 3 === 0 ? 2 : 1);
    } else if (biome === 'forest') {
      const pool: MaterialId[] = ['apple', 'shroom', 'wood', 'stamina_herb', 'boulder'];
      addPickup(pool[i % pool.length], rx, rz, i % 2 === 0 ? 2 : 1);
    } else if (biome === 'snow') {
      const pool: MaterialId[] = ['spicy_pepper', 'ice_crystal', 'flint', 'shroom'];
      addPickup(pool[i % pool.length], rx, rz, 1);
    } else {
      const pool: MaterialId[] = ['fire_ruby', 'iron_spike', 'zonai_fan_part', 'spicy_pepper'];
      addPickup(pool[i % pool.length], rx, rz, 1);
    }
  }

  // Sky Island treasure pickups
  for (const isl of SKY_ISLANDS) {
    if (!isl.isBossArena) {
      addPickup('zonai_fan_part', isl.x + 2, isl.z - 2, 1, isl.y);
      addPickup('fire_ruby', isl.x - 3, isl.z + 1, 1, isl.y);
    }
  }

  // Supply depot loose building parts
  const looseParts: WildsWorldState['looseParts'] = [];
  for (const depot of SUPPLY_DEPOTS) {
    depot.parts.forEach((kind, idx) => {
      const ang = (idx / depot.parts.length) * Math.PI * 2;
      const px = depot.x + Math.cos(ang) * (2.6 + (idx % 2) * 1.4);
      const pz = depot.z + Math.sin(ang) * (2.6 + (idx % 2) * 1.4);
      looseParts.push({
        id: `part_${nextId++}`,
        kind,
        x: px,
        y: getTerrainHeight(px, pz) + 0.35,
        z: pz,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: ang,
      });
    });
  }

  // Starter assembled demo Off-Road Buggy near Base Camp so vehicle action is immediately discoverable
  const buggyDef = BLUEPRINTS.buggy;
  const demoBuggyX = 9;
  const demoBuggyZ = 52;
  const starterContraption: Contraption = {
    id: `craft_${nextId++}`,
    nameJa: buggyDef.nameJa,
    x: demoBuggyX,
    y: getTerrainHeight(demoBuggyX, demoBuggyZ) + 0.18,
    z: demoBuggyZ,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    powered: false,
    rocketTimer: 0,
    blueprintId: 'buggy',
    parts: buggyDef.parts.map((p) => ({
      id: `part_${nextId++}`,
      kind: p.kind,
      lx: p.lx,
      ly: p.ly,
      lz: p.lz,
      yaw: p.yaw,
    })),
  };

  // Treasure Chests at each enemy outpost
  const chests: TreasureChest[] = [
    {
      id: 'chest_forest',
      outpostId: 'outpost_forest',
      nameJa: '深森砦の宝箱',
      x: -82,
      y: getTerrainHeight(-82, 68),
      z: 68,
      opened: false,
      rewardWeapon: 'iron_pipe',
      rewardMaterials: { iron_spike: 2, spicy_pepper: 3 },
    },
    {
      id: 'chest_ruins',
      outpostId: 'outpost_ruins',
      nameJa: '遺跡陣地のゾナウ宝箱',
      x: 94,
      y: getTerrainHeight(94, -42),
      z: -42,
      opened: false,
      rewardWeapon: 'zonai_blade',
      rewardMaterials: { zonai_fan_part: 2, fire_ruby: 2 },
    },
    {
      id: 'chest_snow',
      outpostId: 'outpost_snow',
      nameJa: '白銀砦の凍宝',
      x: -94,
      y: getTerrainHeight(-94, -98),
      z: -98,
      opened: false,
      rewardWeapon: 'zonai_blade',
      rewardMaterials: { ice_crystal: 3, raw_meat: 3 },
    },
  ];

  // Enemies & Wildlife + Final Sky Citadel Boss
  const enemies: EnemyEntity[] = [];
  const pushEnemy = (
    kind: EnemyEntity['kind'],
    nameJa: string,
    x: number,
    z: number,
    hp: number,
    atk: number,
    outpostId?: string,
    skyY?: number
  ) => {
    const y = skyY ?? getTerrainHeight(x, z);
    enemies.push({
      id: `enemy_${nextId++}`,
      kind,
      nameJa,
      outpostId,
      x,
      y,
      z,
      homeX: x,
      homeY: y,
      homeZ: z,
      vx: 0,
      vz: 0,
      yaw: 0,
      hp,
      maxHp: hp,
      atk,
      radius: kind === 'sky_boss' ? 3.2 : kind === 'boar' ? 0.95 : 1.05,
      aggroRadius: kind === 'sky_boss' ? 24 : kind === 'boar' ? 10 : 15,
      attackRange: kind === 'sky_boss' ? 4.4 : 2.35,
      state: 'idle',
      windupTimer: 0,
      windupMax: kind === 'sky_boss' ? 1.1 : 0.72,
      cooldownTimer: 0,
      frozenTimer: 0,
      burnTimer: 0,
      burnTickAccum: 0,
      hitFlashTimer: 0,
      respawnTimer: 0,
      phase: 1,
      laserAngle: 0,
      laserSweepActive: false,
    });
  };

  // Wild Boars (hunt for meat!)
  for (const [bx, bz] of [
    [-22, 46],
    [-48, 36],
    [22, 24],
    [-58, -10],
    [32, -24],
  ] as const) {
    pushEnemy('boar', '雪原イノシシ', bx, bz, 30, 3);
  }

  // Outpost enemies
  pushEnemy('bandit', '深森のヤカラ隊長', -80, 64, 58, 4, 'outpost_forest');
  pushEnemy('bandit', '深森のヤカラ手下', -86, 71, 42, 3, 'outpost_forest');

  pushEnemy('ruin_construct', '遺跡のゴーレム兵', 91, -40, 72, 5, 'outpost_ruins');
  pushEnemy('ruin_construct', '遺跡の衛兵ゴーレム', 97, -45, 62, 4, 'outpost_ruins');

  pushEnemy('frost_guard', '白銀の氷楯番長', -91, -96, 86, 6, 'outpost_snow');
  pushEnemy('frost_guard', '極寒のヤカラ銃兵', -97, -101, 64, 4, 'outpost_snow');

  // Final Sky Boss at sky_citadel (10, 62, -74)
  const citadel = SKY_ISLANDS.find((i) => i.isBossArena)!;
  pushEnemy(
    'sky_boss',
    '天空の古代機神「ゾナウ・ゴリアテ」',
    citadel.x,
    citadel.z,
    340,
    7,
    undefined,
    citadel.y
  );

  return {
    phase: 'title',
    timeOfDay: 10.2,
    simTime: 0,
    timeScale: 1,
    hitstopTimer: 0,
    screenShake: 0,
    ambientTempC: 18,
    effectiveTempC: 18,
    currentBiome: 'meadow',
    biomeBannerText: null,
    biomeBannerTimer: 0,
    toastText: null,
    toastTimer: 0,
    player: {
      x: 0,
      y: startY,
      z: 74,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      mode: 'ground',
      hpQuarters: 20, // 5 hearts
      maxHpQuarters: 20,
      stamina: 100,
      maxStamina: 100,
      bonusStamina: 0,
      staminaExhausted: false,
      staminaRegenDelay: 0,
      zonaiBattery: 100,
      maxZonaiBattery: 100,
      walkPhase: 0,
      comboStep: 0,
      comboWindowTimer: 0,
      attackAnimTimer: 0,
      dodgeTimer: 0,
      dodgeCooldown: 0,
      invulnTimer: 0,
      flurryRushTimer: 0,
      climbNormalX: 0,
      climbNormalZ: 0,
      bowAiming: false,
      arrowElement: 'normal',
      arrows: 18,
      equippedWeaponIndex: 0,
      weapons: [
        {
          uid: 'wpn_1',
          baseId: 'branch',
          fuseId: null,
          durability: BASE_WEAPONS.branch.baseDurability,
          maxDurability: BASE_WEAPONS.branch.baseDurability,
        },
        {
          uid: 'wpn_2',
          baseId: 'iron_pipe',
          fuseId: null,
          durability: BASE_WEAPONS.iron_pipe.baseDurability,
          maxDurability: BASE_WEAPONS.iron_pipe.baseDurability,
        },
      ],
      mountedContraptionId: null,
      coldDamageAccum: 0,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      landingSquash: 0,
      lockOnEnemyId: null,
      dustAccum: 0,
    },
    materials: {
      apple: 4,
      spicy_pepper: 3,
      shroom: 2,
      stamina_herb: 2,
      raw_meat: 1,
      wood: 4,
      flint: 2,
      boulder: 1,
      iron_spike: 0,
      ice_crystal: 1,
      fire_ruby: 1,
      zonai_fan_part: 1,
    },
    dishes: [],
    buffs: {
      coldResist: 0,
      attackUp: 0,
      speedUp: 0,
    },
    unlockedBlueprints: ['buggy', 'hover_flyer', 'fan_raft'],
    shrines,
    outposts,
    campfires,
    pickups,
    chests,
    enemies,
    arrows: [],
    looseParts,
    contraptions: [starterContraption],
    ultrahand: {
      active: false,
      holdingSource: null,
      distance: 4.5,
      yaw: 0,
      heightOffset: 1.5,
      worldX: 0,
      worldY: startY + 1.5,
      worldZ: 70,
      snapTarget: null,
    },
    popups: [],
    vfx: [],
    stats: {
      distanceTraveled: 0,
      shrinesCleared: 0,
      outpostsCleared: 0,
      dishesCooked: 0,
      contraptionsBuilt: 0,
      flurryRushes: 0,
      bossDefeated: false,
      elapsedSec: 0,
    },
    nextId,
  };
}

function addPopup(
  state: WildsWorldState,
  x: number,
  y: number,
  z: number,
  text: string,
  color: string
): void {
  if (state.popups.length > 24) state.popups.shift();
  state.popups.push({
    id: state.nextId++,
    x,
    y,
    z,
    text,
    color,
    life: 0,
    maxLife: 1.15,
  });
}

function addVfx(
  state: WildsWorldState,
  kind: WildsWorldState['vfx'][number]['kind'],
  x: number,
  y: number,
  z: number,
  color: string,
  radius = 1.6,
  maxLife = 0.48
): void {
  if (state.vfx.length > 36) state.vfx.shift();
  state.vfx.push({
    id: state.nextId++,
    kind,
    x,
    y,
    z,
    color,
    radius,
    life: 0,
    maxLife,
  });
}

function damageEnemy(
  state: WildsWorldState,
  e: EnemyEntity,
  amount: number,
  element: 'none' | 'fire' | 'ice' | 'shockwave' | 'gust',
  knockX: number,
  knockZ: number,
  cb?: WildsSimCallbacks
): void {
  if (e.state === 'dead') return;
  let dmg = Math.max(1, Math.round(amount));
  let shatter = false;

  if (e.frozenTimer > 0 && element !== 'ice') {
    dmg = Math.round(dmg * 1.85);
    e.frozenTimer = 0;
    shatter = true;
  }

  e.hp = Math.max(0, e.hp - dmg);
  e.hitFlashTimer = 0.16;

  if (element === 'ice') {
    e.frozenTimer = 3.5;
    addVfx(state, 'ice', e.x, e.y + 1.1, e.z, '#38bdf8', e.radius + 0.9, 0.65);
  } else if (element === 'fire') {
    e.burnTimer = 4.0;
    addVfx(state, 'fire', e.x, e.y + 1.1, e.z, '#f97316', e.radius + 0.8, 0.55);
  } else if (element === 'shockwave') {
    addVfx(state, 'shock', e.x, e.y + 0.3, e.z, '#f59e0b', 4.0, 0.5);
  } else if (element === 'gust') {
    addVfx(state, 'wind', e.x, e.y + 1.0, e.z, '#34d399', 3.4, 0.45);
  }

  if (e.kind !== 'sky_boss') {
    const pushMul = element === 'gust' ? 6.5 : element === 'shockwave' ? 4.0 : 2.2;
    e.x = clamp(e.x + knockX * pushMul * 0.25, -WORLD_HALF_EXTENT + 6, WORLD_HALF_EXTENT - 6);
    e.z = clamp(e.z + knockZ * pushMul * 0.25, -WORLD_HALF_EXTENT + 6, WORLD_HALF_EXTENT - 6);
  }

  const label = shatter ? `💥 砕氷 ${dmg}!` : `${dmg}`;
  const col = shatter ? '#7dd3fc' : element === 'fire' ? '#fb923c' : '#fef08a';
  addPopup(state, e.x, e.y + 2.2, e.z, label, col);
  cb?.onSfx?.('hit');

  // Boss Phase 2 transition at 50% HP
  if (e.kind === 'sky_boss' && e.phase === 1 && e.hp > 0 && e.hp <= e.maxHp * 0.5) {
    e.phase = 2;
    e.windupMax = 0.88;
    state.toastText = '⚠️ ゾナウ・ゴリアテ 第2形態！レーザー旋回開始！';
    state.toastTimer = 3.2;
    addVfx(state, 'shock', e.x, e.y + 1.5, e.z, '#2dd4bf', 8.0, 0.8);
  }

  if (e.hp <= 0) {
    e.state = 'dead';
    e.laserSweepActive = false;
    e.respawnTimer = e.kind === 'boar' ? 45 : 99999;

    if (e.kind === 'boar') {
      state.pickups.push({
        id: `pck_${state.nextId++}`,
        materialId: 'raw_meat',
        count: 2,
        x: e.x,
        y: getTerrainHeight(e.x, e.z),
        z: e.z,
        collected: false,
        respawnTimer: 0,
      });
    } else if (e.outpostId) {
      const remaining = state.enemies.filter((other) => other.outpostId === e.outpostId && other.state !== 'dead');
      if (remaining.length === 0) {
        const op = state.outposts.find((o) => o.id === e.outpostId);
        if (op && !op.cleared) {
          op.cleared = true;
          state.stats.outpostsCleared += 1;
          state.toastText = `🏴 ${op.nameJa} を制圧！宝箱が解放されました！`;
          state.toastTimer = 3.2;
          cb?.onSfx?.('shrine');
          cb?.onSave?.(state);
        }
      }
    } else if (e.kind === 'sky_boss') {
      state.stats.bossDefeated = true;
      state.phase = 'victory';
      state.toastText = '👑 天空の古代機神「ゾナウ・ゴリアテ」撃破！完全制覇！';
      state.toastTimer = 5.0;
      addVfx(state, 'shrine', e.x, e.y + 1.5, e.z, '#fde047', 10, 1.4);
      cb?.onSfx?.('victory');
      cb?.onSave?.(state);
      cb?.onVictory?.(state);
    }
  }
}

export function performPlayerAttack(state: WildsWorldState, cb?: WildsSimCallbacks): void {
  const p = state.player;
  if (p.mode === 'climbing' || p.mode === 'swimming' || p.mode === 'mounted') return;
  if (p.attackAnimTimer > 0.14) return;

  p.comboStep = p.comboWindowTimer > 0 ? (((p.comboStep % 3) + 1) as 1 | 2 | 3) : 1;
  p.comboWindowTimer = 0.85;
  p.attackAnimTimer = 0.3;
  cb?.onSfx?.('slash');

  const weapon = getEquippedWeapon(state);
  const wStats = getEffectiveWeaponStats(weapon);
  const fwdX = -Math.sin(p.yaw);
  const fwdZ = -Math.cos(p.yaw);

  addVfx(
    state,
    'slash',
    p.x + fwdX * 1.35,
    p.y + 0.95,
    p.z + fwdZ * 1.35,
    wStats.color,
    wStats.range,
    0.26
  );

  const buffMul = state.buffs.attackUp > 0 ? 1.45 : 1.0;
  const comboMul = p.comboStep === 3 ? 1.45 : p.comboStep === 2 ? 1.15 : 1.0;
  const flurryMul = p.flurryRushTimer > 0 ? 1.7 : 1.0;
  const totalDmg = Math.round(wStats.attack * buffMul * comboMul * flurryMul);

  let hitAny = false;
  for (const e of state.enemies) {
    if (e.state === 'dead') continue;
    const dx = e.x - p.x;
    const dz = e.z - p.z;
    const dy = Math.abs(e.y - p.y);
    const dist = Math.hypot(dx, dz);
    if (dist > wStats.range + e.radius || dy > 4.2) continue;

    // Wide generous cone in front or within close melee bubble
    const dot = dist > 0.1 ? (dx / dist) * fwdX + (dz / dist) * fwdZ : 1;
    if (dot > -0.15 || dist < 1.8) {
      hitAny = true;
      const kx = dist > 0.01 ? dx / dist : fwdX;
      const kz = dist > 0.01 ? dz / dist : fwdZ;
      damageEnemy(state, e, totalDmg, wStats.element, kx, kz, cb);
      // Shockwave splash onto nearby foes
      if (wStats.element === 'shockwave') {
        for (const other of state.enemies) {
          if (other === e || other.state === 'dead') continue;
          if (Math.hypot(other.x - e.x, other.z - e.z) <= 4.0 && Math.abs(other.y - e.y) <= 3.0) {
            damageEnemy(state, other, Math.round(totalDmg * 0.55), 'none', kx, kz, cb);
          }
        }
      }
    }
  }

  if (hitAny && weapon) {
    state.hitstopTimer = p.flurryRushTimer > 0 ? 0.03 : 0.05;
    state.screenShake = Math.max(state.screenShake, 0.25);
    weapon.durability -= 1;
    if (weapon.durability <= 0) {
      const brokenName = wStats.displayName;
      state.player.weapons.splice(state.player.equippedWeaponIndex, 1);
      state.player.equippedWeaponIndex = Math.max(0, state.player.equippedWeaponIndex - 1);
      if (state.player.weapons.length === 0) {
        grantWeapon(state, 'branch');
      }
      state.toastText = `💥 ${brokenName} が壊れた！`;
      state.toastTimer = 2.0;
    }
  }
}

export function performBowShot(
  state: WildsWorldState,
  cameraYaw: number,
  cameraPitch: number,
  cb?: WildsSimCallbacks
): boolean {
  const p = state.player;
  if (p.arrows <= 0) {
    state.toastText = '🏹 矢がありません';
    state.toastTimer = 1.6;
    return false;
  }
  p.arrows -= 1;
  cb?.onSfx?.('bowShot');

  const cosPitch = Math.cos(clamp(-cameraPitch, -0.75, 0.85));
  const dirX = -Math.sin(cameraYaw) * cosPitch;
  const dirY = Math.sin(clamp(-cameraPitch, -0.75, 0.85)) + 0.08;
  const dirZ = -Math.cos(cameraYaw) * cosPitch;
  const speed = 36;

  const baseDmg = state.buffs.attackUp > 0 ? 22 : 15;
  state.arrows.push({
    id: `arr_${state.nextId++}`,
    fromPlayer: true,
    element: p.arrowElement,
    x: p.x + dirX * 0.9,
    y: p.y + 1.15,
    z: p.z + dirZ * 0.9,
    vx: dirX * speed,
    vy: dirY * speed,
    vz: dirZ * speed,
    damage: baseDmg,
    life: 2.6,
  });
  return true;
}

export function performDodge(
  state: WildsWorldState,
  moveDirX: number,
  moveDirZ: number,
  cb?: WildsSimCallbacks
): void {
  const p = state.player;
  if (p.dodgeCooldown > 0 || p.mode === 'climbing' || p.mode === 'mounted') return;
  if (p.stamina < 12) return;

  p.stamina = Math.max(0, p.stamina - 12);
  p.staminaRegenDelay = 0.6;
  p.dodgeTimer = 0.34;
  p.dodgeCooldown = 0.65;
  p.invulnTimer = 0.36;

  const dLen = Math.hypot(moveDirX, moveDirZ);
  const dx = dLen > 0.1 ? moveDirX / dLen : Math.sin(p.yaw);
  const dz = dLen > 0.1 ? moveDirZ / dLen : Math.cos(p.yaw);
  p.vx = dx * 12.5;
  p.vz = dz * 12.5;

  // Check if dodging right as a nearby enemy is winding up -> FLURRY RUSH!!
  const threatening = state.enemies.some(
    (e) =>
      e.state === 'windup' &&
      e.windupTimer <= 0.42 &&
      Math.hypot(e.x - p.x, e.z - p.z) <= e.attackRange + 3.2 &&
      Math.abs(e.y - p.y) < 3.5
  );
  if (threatening) {
    p.flurryRushTimer = 1.85;
    state.timeScale = 0.35;
    state.stats.flurryRushes += 1;
    state.toastText = '⚡ ジャスト回避！ラッシュ発動（攻撃1.7倍）！';
    state.toastTimer = 2.0;
    addVfx(state, 'wind', p.x, p.y + 1.0, p.z, '#38bdf8', 3.0, 0.55);
    cb?.onSfx?.('flurry');
  } else {
    cb?.onSfx?.('jump');
  }
}

export function interactContext(state: WildsWorldState, cb?: WildsSimCallbacks): boolean {
  const p = state.player;

  // 0. Dismount if already riding
  if (p.mode === 'mounted' && p.mountedContraptionId) {
    p.mountedContraptionId = null;
    p.mode = 'ground';
    p.x += 1.6;
    state.toastText = '操縦席から降りました';
    state.toastTimer = 1.5;
    return true;
  }

  // 1. Activate Shrine within 3.5m
  for (const s of state.shrines) {
    if (!s.completed && Math.hypot(s.x - p.x, s.z - p.z) < 3.6 && Math.abs(s.y - p.y) < 3.0) {
      s.completed = true;
      state.stats.shrinesCleared += 1;
      p.maxHpQuarters = Math.min(40, p.maxHpQuarters + 4);
      p.hpQuarters = p.maxHpQuarters;
      p.stamina = p.maxStamina;
      addVfx(state, 'shrine', s.x, s.y + 1.5, s.z, '#2dd4bf', 5.0, 1.1);
      addPopup(state, s.x, s.y + 2.6, s.z, '❤️ 器のハート +1！', '#f43f5e');
      state.toastText = `⛩️ 『${s.nameJa}』踏破！ハートの器が増えた！`;
      state.toastTimer = 3.2;
      cb?.onSfx?.('shrine');
      cb?.onSave?.(state);
      return true;
    }
  }

  // 2. Open Treasure Chest within 3.2m (if outpost cleared)
  for (const ch of state.chests) {
    if (!ch.opened && Math.hypot(ch.x - p.x, ch.z - p.z) < 3.2 && Math.abs(ch.y - p.y) < 3.0) {
      const outpost = state.outposts.find((o) => o.id === ch.outpostId);
      if (outpost && !outpost.cleared) {
        state.toastText = '🔒 周囲の敵をすべて倒すと宝箱が開きます！';
        state.toastTimer = 2.0;
        return false;
      }
      ch.opened = true;
      if (ch.rewardWeapon) grantWeapon(state, ch.rewardWeapon);
      for (const [mat, amt] of Object.entries(ch.rewardMaterials)) {
        if (typeof amt === 'number') state.materials[mat as MaterialId] += amt;
      }
      addVfx(state, 'shrine', ch.x, ch.y + 1.0, ch.z, '#facc15', 3.5, 0.8);
      state.toastText = `💎 『${ch.nameJa}』を開封！装備とレア素材を獲得！`;
      state.toastTimer = 3.0;
      cb?.onSfx?.('shrine');
      cb?.onSave?.(state);
      return true;
    }
  }

  // 3. Campfire Cooking / Lighting within 3.4m
  for (const cf of state.campfires) {
    if (Math.hypot(cf.x - p.x, cf.z - p.z) < 3.5 && Math.abs(cf.y - p.y) < 2.8) {
      if (!cf.lit) {
        if (state.materials.wood > 0 && state.materials.flint > 0) {
          state.materials.wood -= 1;
          state.materials.flint -= 1;
          cf.lit = true;
          addVfx(state, 'fire', cf.x, cf.y + 0.6, cf.z, '#f97316', 2.4, 0.7);
          state.toastText = `🔥 ${cf.nameJa} に火を灯した！（上昇気流＆料理解禁）`;
          state.toastTimer = 2.5;
          cb?.onSfx?.('cook');
          return true;
        }
        state.toastText = '🔥 点火には🪵薪×1・🪨火打石×1が必要です';
        state.toastTimer = 2.0;
        return false;
      }
      cb?.onOpenCookPot?.();
      return true;
    }
  }

  // 4. Collect nearby pickup explicitly if just outside auto-radius
  for (const pck of state.pickups) {
    if (!pck.collected && Math.hypot(pck.x - p.x, pck.z - p.z) < 3.2 && Math.abs(pck.y - p.y) < 2.5) {
      pck.collected = true;
      pck.respawnTimer = 60;
      state.materials[pck.materialId] += pck.count;
      addVfx(state, 'heal', pck.x, pck.y + 0.5, pck.z, '#fde047', 1.2, 0.4);
      cb?.onSfx?.('pickup');
      return true;
    }
  }

  // 5. Mount nearest contraption
  return mountNearestOrInteract(state);
}

export function stepWildsWorld(
  state: WildsWorldState,
  input: WildsInput,
  rawDt: number,
  cb?: WildsSimCallbacks
): void {
  const realDt = Math.min(0.05, Math.max(0.0001, rawDt));
  state.simTime += realDt;

  if (state.screenShake > 0) {
    state.screenShake = Math.max(0, state.screenShake - realDt * 1.8);
  }
  if (state.toastTimer > 0) {
    state.toastTimer = Math.max(0, state.toastTimer - realDt);
    if (state.toastTimer <= 0) state.toastText = null;
  }
  if (state.biomeBannerTimer > 0) {
    state.biomeBannerTimer = Math.max(0, state.biomeBannerTimer - realDt);
    if (state.biomeBannerTimer <= 0) state.biomeBannerText = null;
  }

  // Decay popups and VFX smoothly
  for (let i = state.popups.length - 1; i >= 0; i--) {
    state.popups[i].life += realDt;
    state.popups[i].y += realDt * 0.9;
    if (state.popups[i].life >= state.popups[i].maxLife) state.popups.splice(i, 1);
  }
  for (let i = state.vfx.length - 1; i >= 0; i--) {
    state.vfx[i].life += realDt;
    if (state.vfx[i].life >= state.vfx[i].maxLife) state.vfx.splice(i, 1);
  }

  if (state.phase !== 'playing') return;

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - realDt);
    return;
  }

  const p = state.player;
  state.stats.elapsedSec += realDt;
  state.timeOfDay = (state.timeOfDay + realDt * 0.04) % 24;

  // Flurry Rush slow-mo timer
  if (p.flurryRushTimer > 0) {
    p.flurryRushTimer = Math.max(0, p.flurryRushTimer - realDt);
    state.timeScale = p.flurryRushTimer > 0 ? 0.35 : 1.0;
  } else {
    state.timeScale = 1.0;
  }

  const dt = realDt * state.timeScale;

  // Timers
  p.comboWindowTimer = Math.max(0, p.comboWindowTimer - realDt);
  p.attackAnimTimer = Math.max(0, p.attackAnimTimer - realDt);
  p.dodgeTimer = Math.max(0, p.dodgeTimer - realDt);
  p.dodgeCooldown = Math.max(0, p.dodgeCooldown - realDt);
  p.invulnTimer = Math.max(0, p.invulnTimer - realDt);
  p.staminaRegenDelay = Math.max(0, p.staminaRegenDelay - realDt);
  p.bowAiming = input.bowHeld && p.mode !== 'climbing' && p.mode !== 'mounted';

  for (const key of ['coldResist', 'attackUp', 'speedUp'] as const) {
    if (state.buffs[key] > 0) {
      state.buffs[key] = Math.max(0, state.buffs[key] - realDt);
    }
  }

  // Compute world move direction from camera yaw
  const fwdX = -Math.sin(input.cameraYaw);
  const fwdZ = -Math.cos(input.cameraYaw);
  const rightX = Math.cos(input.cameraYaw);
  const rightZ = -Math.sin(input.cameraYaw);
  let moveX = rightX * input.moveX + fwdX * input.moveZ;
  let moveZ = rightZ * input.moveX + fwdZ * input.moveZ;
  const moveMag = Math.hypot(moveX, moveZ);
  if (moveMag > 1) {
    moveX /= moveMag;
    moveZ /= moveMag;
  }

  // Handle Ultrahand input actions
  if (input.rotatePartPressed && state.ultrahand.active) {
    state.ultrahand.yaw = wrapAngle(state.ultrahand.yaw + Math.PI / 4);
  }
  if (input.scrollDelta !== 0 && state.ultrahand.active) {
    state.ultrahand.distance = clamp(state.ultrahand.distance - input.scrollDelta * 0.4, 2.8, 8.5);
  }
  if (state.ultrahand.active) {
    updateHeldPartTransform(state, input.cameraYaw);
  }

  if (input.powerTogglePressed) {
    toggleContraptionPower(state);
  }
  if (input.interactPressed) {
    interactContext(state, cb);
  }
  if (input.dodgePressed) {
    performDodge(state, moveX, moveZ, cb);
  }
  if (input.attackPressed) {
    performPlayerAttack(state, cb);
  }
  if (input.bowReleasePressed) {
    performBowShot(state, input.cameraYaw, input.cameraPitch, cb);
  }

  // Step mounted/autonomous contraptions first
  stepContraptions(state, dt, p.mode === 'mounted' ? input.moveX : 0, p.mode === 'mounted' ? input.moveZ : 0);

  if (p.mode !== 'mounted') {
    const prevX = p.x;
    const prevZ = p.z;

    const speedBuff = state.buffs.speedUp > 0 ? 1.3 : 1.0;
    const sprinting = input.sprint && !p.staminaExhausted && moveMag > 0.15 && p.mode === 'ground';
    const baseSpeed = (p.bowAiming ? 3.8 : sprinting ? 10.6 : 7.0) * speedBuff;

    if (p.mode === 'climbing') {
      // Climb laterally along cliff + vertical up/down
      const climbVert = input.moveZ * 3.9;
      const sideX = -p.climbNormalZ;
      const sideZ = p.climbNormalX;
      const lateral = input.moveX * 3.1;

      p.x = clamp(p.x + sideX * lateral * dt, -WORLD_HALF_EXTENT + 4, WORLD_HALF_EXTENT - 4);
      p.z = clamp(p.z + sideZ * lateral * dt, -WORLD_HALF_EXTENT + 4, WORLD_HALF_EXTENT - 4);
      p.y += climbVert * dt;
      p.vx = 0;
      p.vy = 0;
      p.vz = 0;

      if (Math.abs(climbVert) > 0.1 || Math.abs(lateral) > 0.1) {
        p.walkPhase += dt * 9;
        consumeStamina(p, 11 * dt);
      }

      if (input.jumpPressed && p.stamina > 8) {
        // Climb leap up!
        consumeStamina(p, 14);
        p.y += 1.4;
        cb?.onSfx?.('jump');
      }

      const surf = sampleWalkableSurface(p.x, p.y + 0.4, p.z);
      const aheadX = p.x - p.climbNormalX * 1.1;
      const aheadZ = p.z - p.climbNormalZ * 1.1;
      const aheadH = sampleWalkableSurface(aheadX, p.y + 1.5, aheadZ).floorY;

      if (p.staminaExhausted || p.stamina <= 0.1) {
        p.mode = 'air';
        p.vy = -1.5;
      } else if (aheadH >= p.y - 0.2 && aheadH <= p.y + 0.35 && input.moveZ > 0.2 && !input.jumpPressed) {
        // Mantle cleanly onto ledge!
        p.x = aheadX;
        p.z = aheadZ;
        p.y = aheadH + 0.05;
        p.mode = 'ground';
      } else if (p.y <= surf.floorY + 0.05 && input.moveZ < -0.2) {
        p.y = surf.floorY;
        p.mode = 'ground';
      }
    } else if (p.mode === 'gliding') {
      // TotK Paraglider flight
      if (input.gliderTogglePressed || input.jumpPressed) {
        p.mode = 'air';
      } else {
        const up = isInUpdraft(p.x, p.y, p.z, state.campfires);
        const glideSpeed = 9.6 * speedBuff;
        if (moveMag > 0.1) {
          p.vx = moveX * glideSpeed;
          p.vz = moveZ * glideSpeed;
          p.yaw = Math.atan2(-moveX, -moveZ);
        } else {
          p.vx *= Math.exp(-1.5 * dt);
          p.vz *= Math.exp(-1.5 * dt);
        }

        if (up) {
          p.vy += (up.liftSpeed - p.vy) * Math.min(1, 6 * dt);
        } else {
          p.vy = -2.4;
          consumeStamina(p, 6.5 * dt);
        }

        p.x = clamp(p.x + p.vx * dt, -WORLD_HALF_EXTENT + 4, WORLD_HALF_EXTENT - 4);
        p.z = clamp(p.z + p.vz * dt, -WORLD_HALF_EXTENT + 4, WORLD_HALF_EXTENT - 4);
        p.y += p.vy * dt;

        const surf = sampleWalkableSurface(p.x, p.y + 0.35, p.z);
        if (surf.floorY < WATER_LEVEL - 0.45 && p.y <= WATER_LEVEL - 0.45) {
          p.y = WATER_LEVEL - 0.55;
          p.vy = 0;
          p.mode = 'swimming';
        } else if (p.y <= surf.floorY) {
          p.y = surf.floorY;
          p.vy = 0;
          p.mode = surf.floorY < WATER_LEVEL - 0.55 ? 'swimming' : 'ground';
        } else if (p.staminaExhausted || p.stamina <= 0.1) {
          p.mode = 'air';
        }
      }
    } else if (p.mode === 'swimming') {
      const swimSpeed = 4.6 * speedBuff;
      p.vx = moveX * swimSpeed;
      p.vz = moveZ * swimSpeed;
      if (moveMag > 0.1) {
        p.yaw = Math.atan2(-moveX, -moveZ);
        p.walkPhase += dt * 7;
        consumeStamina(p, 6.0 * dt);
      }
      p.x = clamp(p.x + p.vx * dt, -WORLD_HALF_EXTENT + 4, WORLD_HALF_EXTENT - 4);
      p.z = clamp(p.z + p.vz * dt, -WORLD_HALF_EXTENT + 4, WORLD_HALF_EXTENT - 4);
      const surf = sampleWalkableSurface(p.x, p.y + 1.0, p.z);
      if (surf.floorY >= WATER_LEVEL - 0.35) {
        p.y = surf.floorY;
        p.mode = 'ground';
      } else {
        p.y = WATER_LEVEL - 0.55;
      }
    } else {
      // 'ground' or 'air'
      p.landingSquash = Math.max(0, p.landingSquash - realDt * 4.2);
      p.coyoteTimer = p.mode === 'ground' ? 0.14 : Math.max(0, p.coyoteTimer - dt);
      if (input.jumpPressed) {
        p.jumpBufferTimer = 0.14;
      } else {
        p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
      }

      if (input.lockOnTogglePressed) {
        toggleLockOn(state, input.cameraYaw);
      }

      // Validate active Z-targeting lock-on enemy
      let lockedEnemy: EnemyEntity | null = null;
      if (p.lockOnEnemyId) {
        const cand = state.enemies.find((e) => e.id === p.lockOnEnemyId && e.state !== 'dead') ?? null;
        if (cand && Math.hypot(cand.x - p.x, cand.z - p.z) <= 28) {
          lockedEnemy = cand;
        } else {
          p.lockOnEnemyId = null;
        }
      }

      if (p.dodgeTimer <= 0) {
        const accel = p.mode === 'ground' ? 22 : 10;
        const targetVx = moveX * baseSpeed;
        const targetVz = moveZ * baseSpeed;
        p.vx += (targetVx - p.vx) * Math.min(1, accel * dt);
        p.vz += (targetVz - p.vz) * Math.min(1, accel * dt);
        if (lockedEnemy && !p.bowAiming) {
          const targetYaw = Math.atan2(-(lockedEnemy.x - p.x), -(lockedEnemy.z - p.z));
          p.yaw = lerpAngle(p.yaw, targetYaw, 16 * dt);
        } else if (moveMag > 0.12 && !p.bowAiming) {
          const targetYaw = Math.atan2(-moveX, -moveZ);
          p.yaw = lerpAngle(p.yaw, targetYaw, 14 * dt);
        }
      }
      if (p.bowAiming) {
        p.yaw = lerpAngle(p.yaw, input.cameraYaw, 20 * dt);
      }

      if (sprinting) {
        consumeStamina(p, 15 * dt);
      }

      // Jump (with Coyote Time + Jump Buffer) / Paraglider activation
      const canGroundJump = p.mode === 'ground' || p.coyoteTimer > 0;
      if (p.jumpBufferTimer > 0 && canGroundJump) {
        p.vy = 9.1;
        p.mode = 'air';
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
        p.landingSquash = 0.35;
        addVfx(state, 'dust', p.x, p.y + 0.15, p.z, '#e2e8f0', 0.85, 0.32);
        cb?.onSfx?.('jump');
      } else if ((input.jumpPressed || input.gliderTogglePressed) && p.mode === 'air' && p.stamina > 8 && !p.staminaExhausted) {
        p.mode = 'gliding';
        p.jumpBufferTimer = 0;
        p.vy = Math.max(-1.0, p.vy);
        cb?.onSfx?.('glideOpen');
      }

      // Gravity + Air updraft lift check
      const up = p.mode === 'air' ? isInUpdraft(p.x, p.y, p.z, state.campfires) : null;
      if (up && !p.staminaExhausted && p.vy < 0) {
        p.vy -= 14 * dt;
      } else {
        p.vy -= 22.5 * dt;
      }

      const nextX = clamp(p.x + p.vx * dt, -WORLD_HALF_EXTENT + 4, WORLD_HALF_EXTENT - 4);
      const nextZ = clamp(p.z + p.vz * dt, -WORLD_HALF_EXTENT + 4, WORLD_HALF_EXTENT - 4);
      const nextSurf = sampleWalkableSurface(nextX, p.y + 0.7, nextZ);

      // Check cliff climb engagement when pushing forward into steep wall
      if (
        nextSurf.floorY > p.y + 0.65 &&
        nextSurf.normal.y < 0.72 &&
        moveMag > 0.3 &&
        p.stamina > 10 &&
        !p.staminaExhausted
      ) {
        p.mode = 'climbing';
        p.climbNormalX = nextSurf.normal.x;
        p.climbNormalZ = nextSurf.normal.z;
        p.vx = 0;
        p.vy = 0;
        p.vz = 0;
      } else {
        const wasAir = p.mode === 'air';
        const prevVy = p.vy;
        p.x = nextX;
        p.z = nextZ;
        p.y += p.vy * dt;

        const landedSurf = sampleWalkableSurface(p.x, p.y + 0.65, p.z);
        if (landedSurf.floorY < WATER_LEVEL - 0.45 && p.y <= WATER_LEVEL - 0.45) {
          p.y = WATER_LEVEL - 0.55;
          p.vy = 0;
          p.mode = 'swimming';
          addVfx(state, 'splash', p.x, WATER_LEVEL + 0.08, p.z, '#bae6fd', 1.4, 0.45);
        } else if (p.y <= landedSurf.floorY) {
          if (wasAir && prevVy < -18) {
            applyPlayerDamage(state, Math.min(8, Math.floor((-prevVy - 16) * 0.8)), cb);
          }
          if (wasAir && prevVy < -4.5) {
            p.landingSquash = Math.min(1, Math.abs(prevVy) / 14);
            addVfx(state, 'dust', p.x, landedSurf.floorY + 0.12, p.z, '#e2e8f0', 1.0, 0.36);
          }
          p.y = landedSurf.floorY;
          p.vy = 0;
          p.mode = landedSurf.floorY < WATER_LEVEL - 0.55 ? 'swimming' : 'ground';
        } else if (p.mode === 'ground' && p.y > landedSurf.floorY + 0.28) {
          p.mode = 'air';
        }
      }

      const horizSpd = Math.hypot(p.vx, p.vz);
      if (p.mode === 'ground' && horizSpd > 0.8) {
        p.walkPhase += horizSpd * dt * 1.45;
        if (sprinting || p.dodgeTimer > 0) {
          p.dustAccum += dt;
          if (p.dustAccum >= 0.16) {
            p.dustAccum = 0;
            addVfx(state, 'dust', p.x, p.y + 0.1, p.z, '#f1f5f9', 0.62, 0.3);
          }
        }
      }
    }

    state.stats.distanceTraveled += Math.hypot(p.x - prevX, p.z - prevZ);
  }

  // Regenerate stamina when idle / grounded
  if ((p.mode === 'ground' || p.mode === 'mounted') && p.staminaRegenDelay <= 0 && !input.sprint) {
    p.stamina = Math.min(p.maxStamina, p.stamina + 34 * dt);
    if (p.stamina >= 32) {
      p.staminaExhausted = false;
    }
  }

  // Biome tracking & banner notification
  const newBiome = getBiomeAt3D(p.x, p.y, p.z);
  if (newBiome !== state.currentBiome) {
    state.currentBiome = newBiome;
    state.biomeBannerText = getBiomeLabelJa(newBiome);
    state.biomeBannerTimer = 3.0;
  }

  // Temperature & Cold Survival Tick
  const nearCampfire = state.campfires.some(
    (cf) => cf.lit && Math.hypot(cf.x - p.x, cf.z - p.z) < 7.0 && Math.abs(cf.y - p.y) < 3.5
  );
  const wStats = getEffectiveWeaponStats(getEquippedWeapon(state));
  const { ambientC, effectiveC } = getAmbientTempC(
    p.x,
    p.y,
    p.z,
    state.timeOfDay,
    nearCampfire,
    wStats.warmAura,
    state.buffs
  );
  state.ambientTempC = ambientC;
  state.effectiveTempC = effectiveC;

  if (effectiveC <= -4) {
    p.coldDamageAccum += realDt;
    if (p.coldDamageAccum >= 6.5) {
      p.coldDamageAccum = 0;
      applyPlayerDamage(state, 1, cb);
      state.toastText = '❄️ 極寒ダメージ！唐辛子料理・焚き火・炎武器で温まろう！';
      state.toastTimer = 2.6;
    }
  } else {
    p.coldDamageAccum = 0;
  }

  // Auto-collect nearby pickups within 1.8m
  for (const pck of state.pickups) {
    if (pck.collected) {
      pck.respawnTimer -= realDt;
      if (pck.respawnTimer <= 0) {
        pck.collected = false;
      }
      continue;
    }
    if (Math.hypot(pck.x - p.x, pck.z - p.z) < 1.85 && Math.abs(pck.y - p.y) < 2.2) {
      pck.collected = true;
      pck.respawnTimer = 65;
      state.materials[pck.materialId] += pck.count;
      addVfx(state, 'heal', pck.x, pck.y + 0.5, pck.z, '#fde047', 1.1, 0.36);
      cb?.onSfx?.('pickup');
    }
  }

  // Step arrows
  stepArrows(state, dt, cb);

  // Step enemies & Sky Citadel Boss AI
  stepEnemies(state, dt, cb);
}

function consumeStamina(p: WildsWorldState['player'], amount: number): void {
  if (p.bonusStamina > 0) {
    const usedBonus = Math.min(p.bonusStamina, amount);
    p.bonusStamina -= usedBonus;
    amount -= usedBonus;
  }
  p.stamina = Math.max(0, p.stamina - amount);
  p.staminaRegenDelay = 0.7;
  if (p.stamina <= 0.05) {
    p.staminaExhausted = true;
  }
}

function applyPlayerDamage(
  state: WildsWorldState,
  quarters: number,
  cb?: WildsSimCallbacks
): void {
  const p = state.player;
  if (p.invulnTimer > 0) return;
  p.hpQuarters = Math.max(0, p.hpQuarters - Math.max(1, quarters));
  p.invulnTimer = 0.85;
  state.screenShake = Math.max(state.screenShake, 0.5);
  cb?.onSfx?.('hurt');

  if (p.hpQuarters <= 0) {
    // Graceful rescue back to Base Camp with full hearts so adventure momentum continues cleanly!
    p.x = 0;
    p.z = 58;
    p.y = getTerrainHeight(0, 58);
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.mode = 'ground';
    p.mountedContraptionId = null;
    p.hpQuarters = p.maxHpQuarters;
    p.stamina = p.maxStamina;
    p.staminaExhausted = false;
    state.toastText = '⛺ ちびっこ根性で始まりの焚き火へ生還！体力全快！';
    state.toastTimer = 3.2;
  }
}

function stepArrows(state: WildsWorldState, dt: number, cb?: WildsSimCallbacks): void {
  for (let i = state.arrows.length - 1; i >= 0; i--) {
    const a = state.arrows[i];
    a.life -= dt;
    a.vy -= 11.5 * dt;
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.z += a.vz * dt;

    if (a.life <= 0) {
      state.arrows.splice(i, 1);
      continue;
    }

    if (a.fromPlayer) {
      let hit = false;
      for (const e of state.enemies) {
        if (e.state === 'dead') continue;
        const dHoriz = Math.hypot(e.x - a.x, e.z - a.z);
        const dy = Math.abs(e.y + 1.2 - a.y);
        if (dHoriz <= e.radius + 0.6 && dy <= (e.kind === 'sky_boss' ? 3.2 : 1.9)) {
          const weakCrit = e.kind === 'sky_boss' && a.y >= e.y + 1.6;
          const elem: ArrowElement = a.element;
          const fuseElem = elem === 'fire' ? 'fire' : elem === 'ice' ? 'ice' : 'none';
          damageEnemy(
            state,
            e,
            weakCrit ? a.damage * 1.8 : a.damage,
            fuseElem,
            a.vx > 0 ? 1 : -1,
            a.vz > 0 ? 1 : -1,
            cb
          );
          if (weakCrit) {
            addPopup(state, e.x, e.y + 3.2, e.z, '🎯 急所クリティカル!', '#38bdf8');
          }
          hit = true;
          break;
        }
      }
      if (hit) {
        state.arrows.splice(i, 1);
        continue;
      }
    }

    const surf = sampleWalkableSurface(a.x, a.y + 0.5, a.z);
    if (a.y <= surf.floorY) {
      state.arrows.splice(i, 1);
    }
  }
}

function stepEnemies(state: WildsWorldState, dt: number, cb?: WildsSimCallbacks): void {
  const p = state.player;
  for (const e of state.enemies) {
    if (e.hitFlashTimer > 0) e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);

    if (e.state === 'dead') {
      if (e.kind === 'boar') {
        e.respawnTimer -= dt;
        if (e.respawnTimer <= 0) {
          e.state = 'idle';
          e.hp = e.maxHp;
          e.x = e.homeX;
          e.z = e.homeZ;
          e.y = e.homeY;
        }
      }
      continue;
    }

    if (e.burnTimer > 0) {
      e.burnTimer -= dt;
      e.burnTickAccum += dt;
      if (e.burnTickAccum >= 0.8) {
        e.burnTickAccum = 0;
        damageEnemy(state, e, 4, 'none', 0, 0, cb);
        if (e.hp <= 0) continue;
      }
    }

    if (e.frozenTimer > 0) {
      e.frozenTimer -= dt;
      continue;
    }

    const dx = p.x - e.x;
    const dz = p.z - e.z;
    const dy = Math.abs(p.y - e.y);
    const dist = Math.hypot(dx, dz);

    if (dist > e.aggroRadius || dy > (e.kind === 'sky_boss' ? 14 : 6.5)) {
      e.state = 'idle';
      e.laserSweepActive = false;
      continue;
    }

    const targetYaw = Math.atan2(-dx, -dz);
    e.yaw = targetYaw;

    if (e.state === 'idle' || e.state === 'chase') {
      e.state = 'chase';
      if (dist <= e.attackRange) {
        e.state = 'windup';
        e.windupTimer = e.windupMax;
        e.vx = 0;
        e.vz = 0;
        if (e.kind === 'sky_boss' && e.phase === 2) {
          e.laserSweepActive = true;
          e.laserAngle = Math.atan2(dz, dx);
        }
      } else {
        const moveSpd = e.kind === 'sky_boss' ? 3.5 : e.kind === 'boar' ? 5.0 : 4.2;
        const nx = dx / (dist || 1);
        const nz = dz / (dist || 1);
        e.x = clamp(e.x + nx * moveSpd * dt, -WORLD_HALF_EXTENT + 5, WORLD_HALF_EXTENT - 5);
        e.z = clamp(e.z + nz * moveSpd * dt, -WORLD_HALF_EXTENT + 5, WORLD_HALF_EXTENT - 5);
        const surf = sampleWalkableSurface(e.x, e.y + 3.0, e.z);
        e.y = surf.floorY;
      }
    } else if (e.state === 'windup') {
      e.windupTimer -= dt;
      if (e.laserSweepActive) {
        e.laserAngle += dt * 1.4;
      }
      if (e.windupTimer <= 0) {
        e.state = 'cooldown';
        e.cooldownTimer = e.kind === 'sky_boss' ? 1.55 : 1.25;
        e.laserSweepActive = false;
        const hitRadius = e.kind === 'sky_boss' ? 5.6 : e.attackRange + 0.8;
        if (dist <= hitRadius && dy < 3.5) {
          applyPlayerDamage(state, e.atk, cb);
        }
        if (e.kind === 'sky_boss') {
          cb?.onSfx?.('bossLaser');
          addVfx(state, 'boss_laser', e.x, e.y + 0.4, e.z, '#ef4444', 5.6, 0.45);
        }
      }
    } else if (e.state === 'cooldown') {
      e.cooldownTimer -= dt;
      if (e.cooldownTimer <= 0) {
        e.state = 'chase';
      }
    }
  }
}

export function toggleLockOn(state: WildsWorldState, cameraYaw: number): EnemyEntity | null {
  const p = state.player;
  if (p.lockOnEnemyId) {
    p.lockOnEnemyId = null;
    return null;
  }
  const fwdX = -Math.sin(cameraYaw);
  const fwdZ = -Math.cos(cameraYaw);
  let best: EnemyEntity | null = null;
  let bestScore = Infinity;

  for (const e of state.enemies) {
    if (e.state === 'dead') continue;
    const dx = e.x - p.x;
    const dz = e.z - p.z;
    const dy = Math.abs(e.y - p.y);
    const dist = Math.hypot(dx, dz);
    if (dist > 24 || dy > 10) continue;
    const dot = dist > 0.1 ? (dx / dist) * fwdX + (dz / dist) * fwdZ : 1;
    // Prefer enemies in front of camera and closer
    const score = dist * (1.35 - Math.max(-0.4, dot) * 0.65);
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }

  if (best) {
    p.lockOnEnemyId = best.id;
    state.toastText = `🎯 ロックオン: ${best.nameJa}`;
    state.toastTimer = 1.6;
  }
  return best;
}

export function getNextObjectiveHint(state: Readonly<WildsWorldState>): string {
  if (state.stats.bossDefeated) {
    return '👑 全制覇達成！自由探索・クラフトを楽しもう';
  }
  if (state.stats.dishesCooked === 0) {
    return '① 街道を下り焚き火（E）で料理を作ろう';
  }
  const hasFused = state.player.weapons.some((w) => w.fuseId !== null);
  if (!hasFused) {
    return '② Vキーで武器をスクラビルド合体しよう';
  }
  if (state.stats.shrinesCleared < state.shrines.length) {
    return `③ 試練の祠を巡りハートを増やそう (${state.stats.shrinesCleared}/${state.shrines.length})`;
  }
  return '④ 上昇気流/エアバイクで空島の機神を討伐！';
}

export { FUSE_SPECS };
