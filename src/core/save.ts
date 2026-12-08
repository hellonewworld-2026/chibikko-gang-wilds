import { BASE_WEAPONS, FUSE_ORDER } from '../data/items';
import { BLUEPRINT_ORDER } from '../data/recipes';
import type {
  BaseWeaponId,
  BlueprintId,
  Contraption,
  DishItem,
  EquippedWeapon,
  FuseMaterialId,
  MaterialId,
  WildsStats,
  WildsWorldState,
} from '../sim/types';

export const WILDS_SAVE_KEY = 'chibikko_gang_wilds_save_v1';

export interface SaveDataV1 {
  version: 1;
  savedAt: string;
  timeOfDay: number;
  player: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    hpQuarters: number;
    maxHpQuarters: number;
    stamina: number;
    maxStamina: number;
    arrows: number;
    equippedWeaponIndex: number;
    weapons: EquippedWeapon[];
  };
  materials: Partial<Record<MaterialId, number>>;
  dishes: DishItem[];
  completedShrineIds: string[];
  clearedOutpostIds: string[];
  openedChestIds: string[];
  unlockedBlueprints: BlueprintId[];
  contraptions: Contraption[];
  stats: WildsStats;
}

export function serializeWildsState(state: Readonly<WildsWorldState>): SaveDataV1 {
  return {
    version: 1,
    savedAt: new Date().toISOString(),
    timeOfDay: state.timeOfDay,
    player: {
      x: state.player.x,
      y: state.player.y,
      z: state.player.z,
      yaw: state.player.yaw,
      hpQuarters: state.player.hpQuarters,
      maxHpQuarters: state.player.maxHpQuarters,
      stamina: state.player.stamina,
      maxStamina: state.player.maxStamina,
      arrows: state.player.arrows,
      equippedWeaponIndex: state.player.equippedWeaponIndex,
      weapons: state.player.weapons.map((w) => ({ ...w })),
    },
    materials: { ...state.materials },
    dishes: state.dishes.map((d) => ({ ...d })),
    completedShrineIds: state.shrines.filter((s) => s.completed).map((s) => s.id),
    clearedOutpostIds: state.outposts.filter((o) => o.cleared).map((o) => o.id),
    openedChestIds: state.chests.filter((c) => c.opened).map((c) => c.id),
    unlockedBlueprints: [...state.unlockedBlueprints],
    contraptions: state.contraptions.slice(0, 12).map((c) => ({
      ...c,
      powered: false,
      parts: c.parts.map((p) => ({ ...p })),
    })),
    stats: { ...state.stats },
  };
}

function finiteOr(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

export function sanitizeWildsSave(raw: unknown): SaveDataV1 | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.version !== 1) return null;
  const p = obj.player as Record<string, unknown> | undefined;
  if (!p || typeof p !== 'object') return null;

  const weaponsRaw = Array.isArray(p.weapons) ? p.weapons : [];
  const weapons: EquippedWeapon[] = [];
  for (const w of weaponsRaw) {
    if (!w || typeof w !== 'object') continue;
    const wo = w as Record<string, unknown>;
    const baseId = wo.baseId as BaseWeaponId;
    if (!(baseId in BASE_WEAPONS)) continue;
    const fuseRaw = wo.fuseId as FuseMaterialId | null | undefined;
    const fuseId = fuseRaw && FUSE_ORDER.includes(fuseRaw) ? fuseRaw : null;
    const maxD = Math.max(1, finiteOr(wo.maxDurability, BASE_WEAPONS[baseId].baseDurability));
    const dur = Math.max(1, Math.min(maxD, finiteOr(wo.durability, maxD)));
    weapons.push({
      uid: typeof wo.uid === 'string' ? wo.uid : `wpn_${weapons.length + 1}`,
      baseId,
      fuseId,
      durability: dur,
      maxDurability: maxD,
    });
  }
  if (weapons.length === 0) {
    weapons.push({
      uid: 'wpn_starter',
      baseId: 'branch',
      fuseId: null,
      durability: BASE_WEAPONS.branch.baseDurability,
      maxDurability: BASE_WEAPONS.branch.baseDurability,
    });
  }

  const maxHpQ = Math.max(12, Math.min(40, Math.round(finiteOr(p.maxHpQuarters, 20))));
  const hpQ = Math.max(4, Math.min(maxHpQ, Math.round(finiteOr(p.hpQuarters, maxHpQ))));
  const maxStam = Math.max(100, Math.min(240, finiteOr(p.maxStamina, 100)));
  const stam = Math.max(10, Math.min(maxStam, finiteOr(p.stamina, maxStam)));

  const matIn = (obj.materials && typeof obj.materials === 'object' ? obj.materials : {}) as Record<string, unknown>;
  const materials: Partial<Record<MaterialId, number>> = {};
  const validMats: MaterialId[] = [
    'apple',
    'spicy_pepper',
    'shroom',
    'stamina_herb',
    'raw_meat',
    'wood',
    'flint',
    'boulder',
    'iron_spike',
    'ice_crystal',
    'fire_ruby',
    'zonai_fan_part',
  ];
  for (const k of validMats) {
    materials[k] = Math.max(0, Math.min(999, Math.floor(finiteOr(matIn[k], 0))));
  }

  const dishesRaw = Array.isArray(obj.dishes) ? obj.dishes : [];
  const dishes: DishItem[] = [];
  for (const d of dishesRaw.slice(0, 24)) {
    if (!d || typeof d !== 'object') continue;
    const do_ = d as Record<string, unknown>;
    if (typeof do_.nameJa !== 'string' || typeof do_.dishId !== 'string') continue;
    dishes.push({
      id: typeof do_.id === 'string' ? do_.id : `dish_${dishes.length + 1}`,
      dishId: do_.dishId as DishItem['dishId'],
      nameJa: do_.nameJa,
      icon: typeof do_.icon === 'string' ? do_.icon : '🍲',
      healQuarters: Math.max(1, finiteOr(do_.healQuarters, 4)),
      staminaRestore: Math.max(0, finiteOr(do_.staminaRestore, 0)),
      bonusStamina: Math.max(0, finiteOr(do_.bonusStamina, 0)),
      buffKind:
        do_.buffKind === 'coldResist' || do_.buffKind === 'attackUp' || do_.buffKind === 'speedUp'
          ? do_.buffKind
          : null,
      buffSec: Math.max(0, finiteOr(do_.buffSec, 0)),
      count: Math.max(1, Math.min(99, Math.floor(finiteOr(do_.count, 1)))),
    });
  }

  const bpRaw = Array.isArray(obj.unlockedBlueprints) ? obj.unlockedBlueprints : [];
  const unlockedBlueprints = bpRaw.filter(
    (b): b is BlueprintId => typeof b === 'string' && BLUEPRINT_ORDER.includes(b as BlueprintId)
  );
  if (unlockedBlueprints.length === 0) unlockedBlueprints.push('buggy');

  const stIn = (obj.stats && typeof obj.stats === 'object' ? obj.stats : {}) as Record<string, unknown>;

  return {
    version: 1,
    savedAt: typeof obj.savedAt === 'string' ? obj.savedAt : new Date().toISOString(),
    timeOfDay: ((finiteOr(obj.timeOfDay, 10.5) % 24) + 24) % 24,
    player: {
      x: Math.max(-205, Math.min(205, finiteOr(p.x, 0))),
      y: Math.max(-5, Math.min(120, finiteOr(p.y, 8))),
      z: Math.max(-205, Math.min(205, finiteOr(p.z, 74))),
      yaw: finiteOr(p.yaw, 0),
      hpQuarters: hpQ,
      maxHpQuarters: maxHpQ,
      stamina: stam,
      maxStamina: maxStam,
      arrows: Math.max(0, Math.min(999, Math.floor(finiteOr(p.arrows, 18)))),
      equippedWeaponIndex: Math.max(
        0,
        Math.min(weapons.length - 1, Math.floor(finiteOr(p.equippedWeaponIndex, 0)))
      ),
      weapons,
    },
    materials,
    dishes,
    completedShrineIds: Array.isArray(obj.completedShrineIds)
      ? obj.completedShrineIds.filter((s): s is string => typeof s === 'string')
      : [],
    clearedOutpostIds: Array.isArray(obj.clearedOutpostIds)
      ? obj.clearedOutpostIds.filter((s): s is string => typeof s === 'string')
      : [],
    openedChestIds: Array.isArray(obj.openedChestIds)
      ? obj.openedChestIds.filter((s): s is string => typeof s === 'string')
      : [],
    unlockedBlueprints,
    contraptions: Array.isArray(obj.contraptions)
      ? (obj.contraptions as Contraption[]).filter(
          (c) => c && typeof c === 'object' && Array.isArray(c.parts) && c.parts.length > 0
        )
      : [],
    stats: {
      distanceTraveled: Math.max(0, finiteOr(stIn.distanceTraveled, 0)),
      shrinesCleared: Math.max(0, Math.floor(finiteOr(stIn.shrinesCleared, 0))),
      outpostsCleared: Math.max(0, Math.floor(finiteOr(stIn.outpostsCleared, 0))),
      dishesCooked: Math.max(0, Math.floor(finiteOr(stIn.dishesCooked, 0))),
      contraptionsBuilt: Math.max(0, Math.floor(finiteOr(stIn.contraptionsBuilt, 0))),
      flurryRushes: Math.max(0, Math.floor(finiteOr(stIn.flurryRushes, 0))),
      bossDefeated: Boolean(stIn.bossDefeated),
      elapsedSec: Math.max(0, finiteOr(stIn.elapsedSec, 0)),
    },
  };
}

export function hydrateWildsState(state: WildsWorldState, save: SaveDataV1): void {
  state.timeOfDay = save.timeOfDay;
  state.player.x = save.player.x;
  state.player.y = save.player.y;
  state.player.z = save.player.z;
  state.player.yaw = save.player.yaw;
  state.player.hpQuarters = save.player.hpQuarters;
  state.player.maxHpQuarters = save.player.maxHpQuarters;
  state.player.stamina = save.player.stamina;
  state.player.maxStamina = save.player.maxStamina;
  state.player.arrows = save.player.arrows;
  state.player.weapons = save.player.weapons.map((w) => ({ ...w }));
  state.player.equippedWeaponIndex = save.player.equippedWeaponIndex;

  for (const [k, v] of Object.entries(save.materials)) {
    if (typeof v === 'number') {
      state.materials[k as MaterialId] = v;
    }
  }
  state.dishes = save.dishes.map((d) => ({ ...d }));

  for (const s of state.shrines) {
    s.completed = save.completedShrineIds.includes(s.id);
  }
  for (const o of state.outposts) {
    o.cleared = save.clearedOutpostIds.includes(o.id);
  }
  for (const ch of state.chests) {
    ch.opened = save.openedChestIds.includes(ch.id);
  }
  state.unlockedBlueprints = [...save.unlockedBlueprints];
  if (save.contraptions.length > 0) {
    state.contraptions = save.contraptions.map((c) => ({
      ...c,
      parts: c.parts.map((p) => ({ ...p })),
    }));
  }
  state.stats = { ...save.stats };
}

export function writeWildsSave(save: SaveDataV1, storage: Storage = localStorage): boolean {
  try {
    storage.setItem(WILDS_SAVE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

export function readWildsSave(storage: Storage = localStorage): SaveDataV1 | null {
  try {
    const raw = storage.getItem(WILDS_SAVE_KEY);
    if (!raw) return null;
    return sanitizeWildsSave(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function clearWildsSave(storage: Storage = localStorage): void {
  try {
    storage.removeItem(WILDS_SAVE_KEY);
  } catch {
    // ignore storage errors
  }
}
