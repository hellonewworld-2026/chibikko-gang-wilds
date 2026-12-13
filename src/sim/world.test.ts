import { describe, expect, it } from 'vitest';
import type { WildsInput } from './types';
import {
  craftRecipe,
  createWildsWorldState,
  eatQuickFood,
  getNextGoalHint,
  getTamedAnimals,
  interactNearby,
  performPlayerAction,
  placeBuilding,
  recruitCrewMember,
  setCrewJob,
  stepWildsWorld,
  toggleAnimalMode,
  tryTameNearbyAnimal,
  upgradeSettlementRank,
} from './world';
import { POND_CENTER_X, POND_CENTER_Y, POND_RY, SPAWN_X, SPAWN_Y } from './worldGen';

function idleInput(over: Partial<WildsInput> = {}): WildsInput {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    actionHeld: false,
    actionPressed: false,
    interactPressed: false,
    tamePressed: false,
    eatPressed: false,
    ...over,
  };
}

describe('2.5D ARK Survival x Cozy Life x Town-Building Simulation', () => {
  it('starts truly from nothing with empty bag and zero buildings, and gathers branches & berries cleanly', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    expect(state.buildings.length).toBe(0);
    expect(state.bag.wood).toBe(0);
    expect(state.bag.stone).toBe(0);
    expect(getNextGoalHint(state)).toContain('焚き火');

    const branch = state.nodes.find((n) => n.kind === 'branch' && !n.depleted)!;
    state.player.x = branch.x - 30;
    state.player.y = branch.y;
    for (let i = 0; i < 4; i++) {
      state.player.actionCooldown = 0;
      performPlayerAction(state);
    }
    expect(branch.depleted).toBe(true);
    expect(state.bag.wood).toBeGreaterThanOrEqual(2);
  });

  it('restores thirst by drinking at the spring pond and restores hunger/HP with cooked meals', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    state.player.thirst = 40;
    state.player.x = POND_CENTER_X;
    state.player.y = POND_CENTER_Y - POND_RY - 20;

    expect(interactNearby(state)).toBe(true);
    expect(state.player.thirst).toBe(100);

    state.player.hunger = 30;
    state.player.hp = 60;
    state.bag.meal = 1;
    expect(eatQuickFood(state)).toBe(true);
    expect(state.player.hunger).toBeGreaterThan(70);
    expect(state.player.hp).toBeGreaterThan(80);
    expect(state.bag.meal).toBe(0);
  });

  it('supports ARK-style wildlife taming with berries/kibble, mode switching, and ranch production', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    state.bag.berries = 10;
    state.bag.wood = 20;
    state.bag.stone = 10;
    placeBuilding(state, 'ranch_pen', SPAWN_X + 120, SPAWN_Y);

    const rabbit = state.animals.find((a) => a.species === 'rabbit')!;
    state.player.x = rabbit.x - 40;
    state.player.y = rabbit.y;

    expect(tryTameNearbyAnimal(state)).toBe(true);
    expect(rabbit.tameProgress).toBeGreaterThanOrEqual(50);
    expect(tryTameNearbyAnimal(state)).toBe(true);
    expect(rabbit.mode).toBe('ranch');
    expect(getTamedAnimals(state).length).toBe(1);

    // Toggle Ranch <-> Follow Companion mode
    expect(toggleAnimalMode(state, rabbit.id)).toBe(true);
    expect(rabbit.mode).toBe('follow');
    expect(toggleAnimalMode(state, rabbit.id)).toBe(true);
    expect(rabbit.mode).toBe('ranch');

    // Ranch animal produces resources over time
    const berriesBefore = state.bag.berries;
    rabbit.produceTimer = 0.02;
    stepWildsWorld(state, idleInput(), 0.04);
    expect(state.bag.berries).toBeGreaterThan(berriesBefore);
  });

  it('supports farming: place farm plot, water for 2x growth, and harvest wheat + veggies', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    state.bag.wood = 10;
    state.bag.berries = 5;

    const placed = placeBuilding(state, 'farm_plot', SPAWN_X - 80, SPAWN_Y + 40);
    expect(placed.ok).toBe(true);
    const farm = placed.building!;

    state.player.x = farm.x;
    state.player.y = farm.y + 30;
    expect(interactNearby(state)).toBe(true);
    expect(farm.wateredTimer).toBeGreaterThan(20);

    // Simulate growth to ripe
    farm.growth = 1;
    expect(interactNearby(state)).toBe(true);
    expect(state.bag.wheat).toBe(3);
    expect(state.bag.veggie).toBe(2);
    expect(state.stats.cropsHarvested).toBe(1);
    expect(farm.growth).toBeLessThan(0.2);
  });

  it('crafts tools & meals at campfire/workshop, recruits working crew, and upgrades Boss Hall Rank 1 -> 2', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    state.bag.wood = 60;
    state.bag.stone = 40;
    state.bag.raw_meat = 4;
    state.bag.berries = 10;

    // Build campfire, straw hut, and boss hall
    expect(placeBuilding(state, 'campfire', SPAWN_X, SPAWN_Y - 70).ok).toBe(true);
    expect(placeBuilding(state, 'straw_hut', SPAWN_X + 110, SPAWN_Y - 70).ok).toBe(true);
    expect(placeBuilding(state, 'boss_hall', SPAWN_X - 130, SPAWN_Y - 90).ok).toBe(true);

    // Craft stone tools & roast meals
    expect(craftRecipe(state, 'craft_stone_tools').ok).toBe(true);
    expect(state.player.toolTier).toBe('stone_tools');
    expect(craftRecipe(state, 'craft_roast_meal').ok).toBe(true);
    expect(craftRecipe(state, 'craft_roast_meal').ok).toBe(true);
    expect(state.bag.meal).toBe(4);

    // Recruit Pochi & assign to farmer
    expect(recruitCrewMember(state, 'pochi').ok).toBe(true);
    expect(state.crew.length).toBe(1);
    expect(setCrewJob(state, state.crew[0].id, 'farmer')).toBe(true);
    expect(state.crew[0].job).toBe('farmer');

    // Upgrade Settlement Rank 1 -> 2!
    const up = upgradeSettlementRank(state);
    expect(up.ok).toBe(true);
    expect(state.settlementRank).toBe(2);
  });

  it('prevents building on water or overlapping another structure', () => {
    const state = createWildsWorldState();
    state.bag.wood = 40;
    state.bag.stone = 20;

    expect(placeBuilding(state, 'campfire', POND_CENTER_X, POND_CENTER_Y).ok).toBe(false);
    expect(placeBuilding(state, 'campfire', SPAWN_X, SPAWN_Y).ok).toBe(true);
    expect(placeBuilding(state, 'straw_hut', SPAWN_X + 10, SPAWN_Y).ok).toBe(false);
  });

  it('watchtower fires arrows at nearby night raiders and awards gang coins on defeat', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    state.settlementRank = 2;
    state.bag.wood = 20;
    state.bag.stone = 20;

    const tw = placeBuilding(state, 'watch_tower', SPAWN_X, SPAWN_Y - 80).building!;
    tw.workTimer = 0;

    state.enemies.push({
      id: 'raider_test',
      kind: 'punk',
      nameJa: '夜襲チンピラ',
      spriteBase: 'enemy_punk_boy',
      x: SPAWN_X + 90,
      y: SPAWN_Y - 80,
      hp: 15,
      maxHp: 44,
      damage: 7,
      speed: 90,
      attackCooldown: 1,
      moveAngle: Math.PI,
      facingVisual: -1,
      walkPhase: 0,
      swingAnim: 0,
      hitFlash: 0,
      alive: true,
    });

    for (let i = 0; i < 15; i++) {
      stepWildsWorld(state, idleInput(), 0.04);
    }
    expect(state.stats.raidersDefeated).toBe(1);
    expect(state.bag.coins).toBeGreaterThanOrEqual(8);
  });
});
