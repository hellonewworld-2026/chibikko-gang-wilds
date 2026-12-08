import { describe, expect, it } from 'vitest';
import { consumeDish, cookIngredients, eatRawAppleFallback, isCookableFood, resolveCookedDish } from './cooking';
import { createWildsWorldState } from './world';

describe('TotK Cooking & Survival Dishes', () => {
  it('identifies cookable food vs non-food materials', () => {
    expect(isCookableFood('apple')).toBe(true);
    expect(isCookableFood('spicy_pepper')).toBe(true);
    expect(isCookableFood('raw_meat')).toBe(true);
    expect(isCookableFood('boulder')).toBe(false);
    expect(isCookableFood('wood')).toBe(false);
  });

  it('resolves deterministic recipes for spicy stew, wild steak, stamina skewer, herb marinade, baked apple, and dubious food', () => {
    const stew = resolveCookedDish(['spicy_pepper', 'spicy_pepper']);
    expect(stew.dishId).toBe('spicy_stew');
    expect(stew.buffKind).toBe('coldResist');
    expect(stew.buffSec).toBeGreaterThanOrEqual(180);

    const steak = resolveCookedDish(['raw_meat', 'apple']);
    expect(steak.dishId).toBe('wild_steak');
    expect(steak.buffKind).toBe('attackUp');

    const skewer = resolveCookedDish(['shroom', 'shroom']);
    expect(skewer.dishId).toBe('stamina_skewer');
    expect(skewer.bonusStamina).toBe(40);

    const herb = resolveCookedDish(['stamina_herb', 'apple']);
    expect(herb.dishId).toBe('chill_sorbet');
    expect(herb.buffKind).toBe('speedUp');

    const apple = resolveCookedDish(['apple', 'apple']);
    expect(apple.dishId).toBe('baked_apple');
    expect(apple.healQuarters).toBeGreaterThanOrEqual(8);

    const dubious = resolveCookedDish(['wood', 'apple']);
    expect(dubious.dishId).toBe('dubious_food');

    const empty = resolveCookedDish([]);
    expect(empty.dishId).toBe('dubious_food');
  });

  it('rejects cooking with empty list or insufficient stock cleanly', () => {
    const state = createWildsWorldState();
    expect(cookIngredients(state, []).ok).toBe(false);
    state.materials.raw_meat = 0;
    expect(cookIngredients(state, ['raw_meat']).ok).toBe(false);
  });

  it('consumes ingredients on cook, stacks identical dishes, and applies buffs when eaten', () => {
    const state = createWildsWorldState();
    state.player.hpQuarters = 8;
    state.player.stamina = 40;
    const beforePeppers = state.materials.spicy_pepper;

    const cooked1 = cookIngredients(state, ['spicy_pepper', 'apple']);
    const cooked2 = cookIngredients(state, ['spicy_pepper', 'apple']);
    expect(cooked1.ok).toBe(true);
    expect(cooked2.ok).toBe(true);
    expect(cooked1.dish!.count).toBe(2);
    expect(state.materials.spicy_pepper).toBe(beforePeppers - 2);
    expect(state.stats.dishesCooked).toBe(2);

    const ate = consumeDish(state, cooked1.dish!.id);
    expect(ate.ok).toBe(true);
    expect(cooked1.dish!.count).toBe(1);
    expect(state.player.hpQuarters).toBeGreaterThan(8);
    expect(state.buffs.coldResist).toBeGreaterThan(100);
  });

  it('allows raw apple emergency healing only when hurt and apples remain', () => {
    const state = createWildsWorldState();
    expect(eatRawAppleFallback(state)).toBe(false); // full HP
    state.player.hpQuarters = 16;
    expect(eatRawAppleFallback(state)).toBe(true);
    expect(state.player.hpQuarters).toBe(18);
  });
});
