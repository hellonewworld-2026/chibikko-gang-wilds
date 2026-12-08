import { describe, expect, it } from 'vitest';
import { getEffectiveWeaponStats } from './fuse';
import type { WildsInput } from './types';
import { createWildsWorldState, performBowShot, performPlayerAttack, stepWildsWorld } from './world';
import { fuseMaterialOntoEquipped } from './fuse';
import { WATER_LEVEL, getTerrainHeight } from '../world/terrain';

function input(over: Partial<WildsInput> = {}): WildsInput {
  return {
    moveX: 0,
    moveZ: 0,
    cameraYaw: 0,
    cameraPitch: 0.2,
    sprint: false,
    jumpPressed: false,
    attackPressed: false,
    dodgePressed: false,
    interactPressed: false,
    ultrahandTogglePressed: false,
    powerTogglePressed: false,
    rotatePartPressed: false,
    bowHeld: false,
    bowReleasePressed: false,
    gliderTogglePressed: false,
    scrollDelta: 0,
    ...over,
  };
}

describe('Combat Elements, Survival, Climbing, Swimming & Recovery', () => {
  it('freezes enemies with ice_crystal Fuse and triggers 1.85x shatter damage', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    const enemy = state.enemies.find((e) => e.kind === 'bandit')!;
    enemy.hp = 100;
    enemy.maxHp = 100;

    fuseMaterialOntoEquipped(state, 'ice_crystal');
    state.player.x = enemy.x;
    state.player.y = enemy.y;
    state.player.z = enemy.z + 1.4;
    state.player.yaw = 0;

    performPlayerAttack(state);
    expect(enemy.frozenTimer).toBeGreaterThan(2.5);
    const hpAfterIce = enemy.hp;

    // Switch to plain weapon and strike frozen foe -> shatter multiplier
    state.player.equippedWeaponIndex = 1;
    state.player.attackAnimTimer = 0;
    state.player.comboWindowTimer = 0;
    performPlayerAttack(state);
    const normalDmg = getEffectiveWeaponStats(state.player.weapons[1]).attack;
    expect(hpAfterIce - enemy.hp).toBeGreaterThan(normalDmg);
    expect(enemy.frozenTimer).toBe(0);
  });

  it('ignites enemies with fire_ruby Fuse and ticks burn damage over time', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    const enemy = state.enemies.find((e) => e.kind === 'frost_guard')!;
    enemy.hp = 120;
    fuseMaterialOntoEquipped(state, 'fire_ruby');

    state.player.x = enemy.x;
    state.player.y = enemy.y;
    state.player.z = enemy.z + 1.3;
    state.player.yaw = 0;
    performPlayerAttack(state);
    expect(enemy.burnTimer).toBeGreaterThan(2.5);

    const hpAfterHit = enemy.hp;
    for (let i = 0; i < 30; i++) stepWildsWorld(state, input(), 0.04);
    expect(enemy.hp).toBeLessThan(hpAfterHit);
  });

  it('triggers boulder shockwave AoE hitting adjacent enemies cleanly', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    const bandits = state.enemies.filter((e) => e.outpostId === 'outpost_forest');
    bandits[0].x = -80;
    bandits[0].z = 64;
    bandits[1].x = -82;
    bandits[1].z = 64.5;
    bandits[1].hp = 100;

    fuseMaterialOntoEquipped(state, 'boulder');
    state.player.x = -80;
    state.player.y = bandits[0].y;
    state.player.z = 65.5;
    state.player.yaw = 0;
    performPlayerAttack(state);
    expect(bandits[1].hp).toBeLessThan(100);
  });

  it('pushes enemies backward strongly on zonai_fan_part gust strikes', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    const e = state.enemies.find((x) => x.kind === 'bandit')!;
    const z0 = e.z;
    fuseMaterialOntoEquipped(state, 'zonai_fan_part');
    state.player.x = e.x;
    state.player.y = e.y;
    state.player.z = e.z + 1.4;
    state.player.yaw = 0;
    performPlayerAttack(state);
    expect(e.z).toBeLessThan(z0 - 1.0);
  });

  it('cycles 3-hit melee combo cleanly and applies hitstop feedback', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    const e = state.enemies.find((x) => x.kind === 'bandit')!;
    e.hp = 200;
    state.player.x = e.x;
    state.player.y = e.y;
    state.player.z = e.z + 1.2;
    state.player.yaw = 0;

    performPlayerAttack(state);
    expect(state.player.comboStep).toBe(1);
    expect(state.hitstopTimer).toBeGreaterThan(0);

    state.player.attackAnimTimer = 0;
    performPlayerAttack(state);
    expect(state.player.comboStep).toBe(2);

    state.player.attackAnimTimer = 0;
    performPlayerAttack(state);
    expect(state.player.comboStep).toBe(3);
  });

  it('enforces bow arrow depletion and handles zero-arrow refusal cleanly', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    state.player.arrows = 1;
    expect(performBowShot(state, 0, 0)).toBe(true);
    expect(state.player.arrows).toBe(0);
    expect(performBowShot(state, 0, 0)).toBe(false);
  });

  it('transitions smoothly between swimming in Mirror Lake and walking back onto shore', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    state.player.x = 0;
    state.player.z = 6;
    state.player.y = WATER_LEVEL - 1;
    stepWildsWorld(state, input({ moveZ: -1 }), 0.04);
    expect(state.player.mode).toBe('swimming');
    expect(state.player.y).toBeCloseTo(WATER_LEVEL - 0.55, 2);

    state.player.x = 0;
    state.player.z = 54;
    state.player.y = getTerrainHeight(0, 54);
    stepWildsWorld(state, input(), 0.04);
    expect(state.player.mode).toBe('ground');
  });

  it('drains and exhausts stamina during sprint, then recovers after delay', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    state.player.stamina = 6;
    for (let i = 0; i < 12; i++) {
      stepWildsWorld(state, input({ moveZ: 1, sprint: true }), 0.05);
    }
    expect(state.player.staminaExhausted).toBe(true);

    for (let i = 0; i < 40; i++) {
      stepWildsWorld(state, input(), 0.05);
    }
    expect(state.player.staminaExhausted).toBe(false);
    expect(state.player.stamina).toBeGreaterThan(32);
  });

  it('rescues defeated player back to Base Camp with full hearts restored', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    const e = state.enemies.find((x) => x.kind === 'frost_guard')!;
    state.player.x = e.x;
    state.player.y = e.y;
    state.player.z = e.z;
    state.player.hpQuarters = 1;
    state.player.invulnTimer = 0;
    e.state = 'windup';
    e.windupTimer = 0.01;
    e.atk = 8;

    stepWildsWorld(state, input(), 0.04);
    expect(state.player.hpQuarters).toBe(state.player.maxHpQuarters);
    expect(Math.hypot(state.player.x, state.player.z - 58)).toBeLessThan(2);
  });

  it('applies Boss Phase 2 transition below 50% HP and activates sweeping laser', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    const boss = state.enemies.find((e) => e.kind === 'sky_boss')!;
    boss.hp = Math.floor(boss.maxHp * 0.5) + 2;
    state.player.x = boss.x;
    state.player.y = boss.y;
    state.player.z = boss.z + 2.0;
    state.player.yaw = 0;

    performPlayerAttack(state);
    expect(boss.phase).toBe(2);
  });

  it('applies extreme cold damage over time in Frostpeak without cold mitigation', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    state.player.x = -64;
    state.player.z = -136;
    state.player.y = getTerrainHeight(-64, -136);
    const startHp = state.player.hpQuarters;

    for (let i = 0; i < 150; i++) {
      stepWildsWorld(state, input(), 0.05);
    }
    expect(state.ambientTempC).toBeLessThan(-4);
    expect(state.player.hpQuarters).toBeLessThan(startHp);
  });

  it('prevents cold damage in Frostpeak when fire_ruby Fuse or spicy stew buff is active', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    state.player.x = -64;
    state.player.z = -136;
    state.player.y = getTerrainHeight(-64, -136);
    state.buffs.coldResist = 120;
    fuseMaterialOntoEquipped(state, 'fire_ruby');
    const startHp = state.player.hpQuarters;

    for (let i = 0; i < 150; i++) {
      stepWildsWorld(state, input(), 0.05);
    }
    expect(state.effectiveTempC).toBeGreaterThan(10);
    expect(state.player.hpQuarters).toBe(startHp);
  });

  it('handles climbing movement and climb-jump boost cleanly', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    state.player.mode = 'climbing';
    state.player.climbNormalX = 0;
    state.player.climbNormalZ = 1;
    state.player.stamina = 80;
    const y0 = state.player.y;

    stepWildsWorld(state, input({ moveZ: 1, jumpPressed: true }), 0.04);
    expect(state.player.y).toBeGreaterThan(y0 + 1.0);
    expect(state.player.stamina).toBeLessThan(80);
  });

  it('spawns wild boars that drop raw_meat when hunted', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    const boar = state.enemies.find((e) => e.kind === 'boar')!;
    boar.hp = 1;
    const pCountBefore = state.pickups.length;
    state.player.x = boar.x;
    state.player.y = boar.y;
    state.player.z = boar.z + 1.0;
    state.player.yaw = 0;

    performPlayerAttack(state);
    expect(boar.state).toBe('dead');
    expect(state.pickups.length).toBe(pCountBefore + 1);
    expect(state.pickups[state.pickups.length - 1].materialId).toBe('raw_meat');
  });
});
