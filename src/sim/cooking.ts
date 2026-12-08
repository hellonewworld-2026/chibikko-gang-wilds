import type { BuffKind, CookedDishId, DishItem, MaterialId, WildsWorldState } from './types';

export interface DishPreview {
  dishId: CookedDishId;
  nameJa: string;
  icon: string;
  healQuarters: number;
  staminaRestore: number;
  bonusStamina: number;
  buffKind: BuffKind | null;
  buffSec: number;
}

export const COOKABLE_FOOD_IDS: readonly MaterialId[] = [
  'apple',
  'spicy_pepper',
  'shroom',
  'stamina_herb',
  'raw_meat',
];

export function isCookableFood(id: MaterialId): boolean {
  return COOKABLE_FOOD_IDS.includes(id);
}

/** TotK-inspired deterministic multi-ingredient recipe resolver. */
export function resolveCookedDish(ingredients: readonly MaterialId[]): DishPreview {
  const picks = ingredients.slice(0, 5);
  if (picks.length === 0) {
    return {
      dishId: 'dubious_food',
      nameJa: '微妙な料理',
      icon: '🍲',
      healQuarters: 2,
      staminaRestore: 0,
      bonusStamina: 0,
      buffKind: null,
      buffSec: 0,
    };
  }

  let nonFood = 0;
  let peppers = 0;
  let shrooms = 0;
  let herbs = 0;
  let meats = 0;
  let apples = 0;

  for (const id of picks) {
    if (id === 'spicy_pepper') peppers++;
    else if (id === 'shroom') shrooms++;
    else if (id === 'stamina_herb') herbs++;
    else if (id === 'raw_meat') meats++;
    else if (id === 'apple') apples++;
    else nonFood++;
  }

  if (nonFood > 0) {
    return {
      dishId: 'dubious_food',
      nameJa: '微妙な闇鍋',
      icon: '🫥',
      healQuarters: Math.max(2, picks.length),
      staminaRestore: 0,
      bonusStamina: 0,
      buffKind: null,
      buffSec: 0,
    };
  }

  const baseHeal = Math.min(28, picks.length * 4 + meats * 3 + apples);

  // Priority buff resolution matching TotK effect hierarchy
  if (peppers > 0 && meats === 0 && herbs === 0) {
    return {
      dishId: 'spicy_stew',
      nameJa: 'ポカポカ唐辛子シチュー',
      icon: '🌶️',
      healQuarters: baseHeal,
      staminaRestore: 25,
      bonusStamina: 0,
      buffKind: 'coldResist',
      buffSec: 90 + peppers * 60,
    };
  }

  if (meats > 0) {
    return {
      dishId: 'wild_steak',
      nameJa: 'ギャング特製ワイルドステーキ',
      icon: '🥩',
      healQuarters: baseHeal + 4,
      staminaRestore: 30,
      bonusStamina: peppers > 0 ? 15 : 0,
      buffKind: peppers > 0 ? 'coldResist' : 'attackUp',
      buffSec: 90 + meats * 30,
    };
  }

  if (herbs > 0) {
    return {
      dishId: 'chill_sorbet',
      nameJa: '疾風ハーブマリネ',
      icon: '🌿',
      healQuarters: baseHeal,
      staminaRestore: 35,
      bonusStamina: 0,
      buffKind: 'speedUp',
      buffSec: 90 + herbs * 45,
    };
  }

  if (shrooms > 0) {
    return {
      dishId: 'stamina_skewer',
      nameJa: 'ガッツキノコ串焼き',
      icon: '🍄',
      healQuarters: baseHeal,
      staminaRestore: 45 + shrooms * 25,
      bonusStamina: Math.min(60, shrooms * 20),
      buffKind: null,
      buffSec: 0,
    };
  }

  return {
    dishId: 'baked_apple',
    nameJa: 'とろける焼きリンゴ',
    icon: '🍎',
    healQuarters: Math.max(4, apples * 4),
    staminaRestore: 20,
    bonusStamina: 0,
    buffKind: null,
    buffSec: 0,
  };
}

export function cookIngredients(
  state: WildsWorldState,
  ingredients: readonly MaterialId[]
): { ok: boolean; dish?: DishItem; reason?: string } {
  const picks = ingredients.slice(0, 5);
  if (picks.length === 0) {
    return { ok: false, reason: '食材を1つ以上選んでください' };
  }

  const needed: Partial<Record<MaterialId, number>> = {};
  for (const id of picks) {
    needed[id] = (needed[id] ?? 0) + 1;
  }
  for (const [id, count] of Object.entries(needed)) {
    if ((state.materials[id as MaterialId] ?? 0) < (count ?? 0)) {
      return { ok: false, reason: '食材が不足しています' };
    }
  }

  for (const [id, count] of Object.entries(needed)) {
    state.materials[id as MaterialId] -= count ?? 0;
  }

  const preview = resolveCookedDish(picks);
  const existing = state.dishes.find(
    (d) =>
      d.dishId === preview.dishId &&
      d.healQuarters === preview.healQuarters &&
      d.buffKind === preview.buffKind &&
      d.buffSec === preview.buffSec
  );

  if (existing) {
    existing.count += 1;
    state.stats.dishesCooked += 1;
    return { ok: true, dish: existing };
  }

  const item: DishItem = {
    id: `dish_${state.nextId++}`,
    ...preview,
    count: 1,
  };
  state.dishes.push(item);
  state.stats.dishesCooked += 1;
  return { ok: true, dish: item };
}

export function consumeDish(
  state: WildsWorldState,
  dishEntryId: string
): { ok: boolean; message?: string } {
  const idx = state.dishes.findIndex((d) => d.id === dishEntryId && d.count > 0);
  if (idx < 0) return { ok: false };
  const dish = state.dishes[idx];

  state.player.hpQuarters = Math.min(state.player.maxHpQuarters, state.player.hpQuarters + dish.healQuarters);
  state.player.stamina = Math.min(state.player.maxStamina, state.player.stamina + dish.staminaRestore);
  state.player.bonusStamina = Math.max(state.player.bonusStamina, dish.bonusStamina);
  state.player.staminaExhausted = false;

  if (dish.buffKind) {
    state.buffs[dish.buffKind] = Math.max(state.buffs[dish.buffKind], dish.buffSec);
  }

  dish.count -= 1;
  if (dish.count <= 0) {
    state.dishes.splice(idx, 1);
  }

  state.vfx.push({
    id: state.nextId++,
    kind: 'heal',
    x: state.player.x,
    y: state.player.y + 1.0,
    z: state.player.z,
    color: '#4ade80',
    radius: 1.8,
    life: 0,
    maxLife: 0.7,
  });

  const msg = `${dish.icon} ${dish.nameJa} を食べた！`;
  state.toastText = msg;
  state.toastTimer = 2.6;
  return { ok: true, message: msg };
}

export function eatRawAppleFallback(state: WildsWorldState): boolean {
  if (state.materials.apple <= 0) return false;
  if (state.player.hpQuarters >= state.player.maxHpQuarters) return false;
  state.materials.apple -= 1;
  state.player.hpQuarters = Math.min(state.player.maxHpQuarters, state.player.hpQuarters + 2);
  state.toastText = '🍎 生リンゴでハート半個回復！';
  state.toastTimer = 2.0;
  return true;
}
