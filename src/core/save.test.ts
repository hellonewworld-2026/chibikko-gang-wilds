import { describe, expect, it } from 'vitest';
import { hydrateWildsState, serializeWildsState } from './save';
import {
  createWildsWorldState,
  placeBuilding,
  recruitCrewMember,
  tryTameNearbyAnimal,
} from '../sim/world';
import { SPAWN_X, SPAWN_Y } from '../sim/worldGen';

describe('2.5D Wilds Save / Load Persistence', () => {
  it('round-trips player vitals, bag, placed buildings, crew, tamed animals, and rank cleanly', () => {
    const src = createWildsWorldState();
    src.dayNumber = 5;
    src.settlementRank = 3;
    src.bag.wood = 42;
    src.bag.coins = 88;
    src.bag.meal = 6;
    src.bag.berries = 12;
    src.bag.stone = 25;
    src.player.toolTier = 'wood_spear';
    src.player.hasFurCoat = true;

    placeBuilding(src, 'campfire', SPAWN_X, SPAWN_Y - 70);
    placeBuilding(src, 'farm_plot', SPAWN_X + 100, SPAWN_Y - 70);
    recruitCrewMember(src, 'pochi');

    const rabbit = src.animals.find((a) => a.species === 'rabbit')!;
    src.player.x = rabbit.x - 20;
    src.player.y = rabbit.y;
    tryTameNearbyAnimal(src);
    tryTameNearbyAnimal(src);

    const payload = serializeWildsState(src);
    const dst = createWildsWorldState();
    hydrateWildsState(dst, payload);

    expect(dst.dayNumber).toBe(5);
    expect(dst.settlementRank).toBe(3);
    expect(dst.bag.coins).toBe(88);
    expect(dst.player.toolTier).toBe('wood_spear');
    expect(dst.player.hasFurCoat).toBe(true);
    expect(dst.buildings.length).toBe(2);
    expect(dst.crew.length).toBe(1);
    expect(dst.crew[0].templateId).toBe('pochi');
    const restoredRabbit = dst.animals.find((a) => a.id === rabbit.id)!;
    expect(restoredRabbit.mode).not.toBe('wild');
    expect(restoredRabbit.tameProgress).toBe(100);
  });
});
