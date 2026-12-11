import { describe, expect, it } from 'vitest';
import type { WildsInput } from './types';
import {
  createWildsWorldState,
  getNextObjectiveHint,
  interactContext,
  performBowShot,
  performDodge,
  performPlayerAttack,
  stepWildsWorld,
  toggleLockOn,
} from './world';
import { SKY_ISLANDS, SKY_UPDRAFTS, getTerrainHeight } from '../world/terrain';

function idleInput(over: Partial<WildsInput> = {}): WildsInput {
  return {
    moveX: 0,
    moveZ: 0,
    cameraYaw: 0,
    cameraPitch: 0.25,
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
    lockOnTogglePressed: false,
    scrollDelta: 0,
    ...over,
  };
}

describe('3D World Simulation Mechanics', () => {
  it('supports jump, midair paraglider toggle, and thermal updraft soaring', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';

    const up = SKY_UPDRAFTS[0];
    state.player.x = up.x;
    state.player.z = up.z;
    state.player.y = getTerrainHeight(up.x, up.z);

    stepWildsWorld(state, idleInput({ jumpPressed: true }), 0.03);
    expect(state.player.mode).toBe('air');

    stepWildsWorld(state, idleInput({ gliderTogglePressed: true }), 0.03);
    expect(state.player.mode).toBe('gliding');

    const yBefore = state.player.y;
    for (let i = 0; i < 25; i++) {
      stepWildsWorld(state, idleInput(), 0.04);
    }
    expect(state.player.y).toBeGreaterThan(yBefore + 3);
  });

  it('activates Flurry Rush on dodge during enemy windup and defeats Sky Boss to trigger Victory', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    const boss = state.enemies.find((e) => e.kind === 'sky_boss')!;

    state.player.x = boss.x;
    state.player.y = boss.y;
    state.player.z = boss.z + 2.2;
    boss.state = 'windup';
    boss.windupTimer = 0.28;

    performDodge(state, 1, 0);
    expect(state.player.flurryRushTimer).toBeGreaterThan(1.0);
    expect(state.timeScale).toBeCloseTo(0.35, 2);

    // Strike boss until defeated
    boss.hp = 10;
    state.player.invulnTimer = 0;
    state.player.attackAnimTimer = 0;
    state.player.yaw = 0; // face -Z toward boss
    performPlayerAttack(state);
    expect(boss.state).toBe('dead');
    expect(state.stats.bossDefeated).toBe(true);
    expect(state.phase).toBe('victory');
  });

  it('expands Max Hearts when activating a Sky Shrine and fires arrows cleanly', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    const shrine = state.shrines[0];
    state.player.x = shrine.x;
    state.player.y = shrine.y;
    state.player.z = shrine.z + 1.2;

    const maxBefore = state.player.maxHpQuarters;
    expect(interactContext(state)).toBe(true);
    expect(shrine.completed).toBe(true);
    expect(state.player.maxHpQuarters).toBe(maxBefore + 4);

    const arrowsBefore = state.player.arrows;
    expect(performBowShot(state, 0, 0)).toBe(true);
    expect(state.player.arrows).toBe(arrowsBefore - 1);
    expect(state.arrows.length).toBe(1);
  });

  it('handles outpost chest lock vs unlock when clearing outpost enemies', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    const chest = state.chests[0];
    state.player.x = chest.x;
    state.player.y = chest.y;
    state.player.z = chest.z;

    expect(interactContext(state)).toBe(false);
    expect(chest.opened).toBe(false);

    // Defeat outpost enemies
    for (const e of state.enemies) {
      if (e.outpostId === chest.outpostId) {
        e.hp = 1;
        state.player.x = e.x;
        state.player.y = e.y;
        state.player.z = e.z + 1.1;
        state.player.yaw = 0;
        state.player.attackAnimTimer = 0;
        performPlayerAttack(state);
      }
    }
    expect(state.outposts.find((o) => o.id === chest.outpostId)?.cleared).toBe(true);

    state.player.x = chest.x;
    state.player.y = chest.y;
    state.player.z = chest.z;
    const wpCount = state.player.weapons.length;
    expect(interactContext(state)).toBe(true);
    expect(chest.opened).toBe(true);
    expect(state.player.weapons.length).toBe(wpCount + 1);
  });

  it('auto-collects nearby pickups and lights extinguished campfires with wood + flint', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    const darkFire = state.campfires.find((cf) => !cf.lit)!;
    state.player.x = darkFire.x;
    state.player.y = darkFire.y;
    state.player.z = darkFire.z + 1.0;
    const woodBefore = state.materials.wood;
    const flintBefore = state.materials.flint;
    expect(interactContext(state)).toBe(true);
    expect(darkFire.lit).toBe(true);
    expect(state.materials.wood).toBe(woodBefore - 1);
    expect(state.materials.flint).toBe(flintBefore - 1);
  });

  it('transitions cleanly onto Sky Citadel arena floor when flying at high altitude', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    const citadel = SKY_ISLANDS.find((i) => i.isBossArena)!;
    state.player.x = citadel.x;
    state.player.z = citadel.z;
    state.player.y = citadel.y + 0.2;
    for (let i = 0; i < 6; i++) stepWildsWorld(state, idleInput(), 0.04);
    expect(state.currentBiome).toBe('sky');
    expect(state.player.y).toBeCloseTo(citadel.y, 1);
  });

  it('supports Z-targeting toggleLockOn to acquire and release nearest enemy', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    const target = state.enemies.find((e) => e.kind !== 'sky_boss')!;
    state.player.x = target.x;
    state.player.y = target.y;
    state.player.z = target.z + 6;

    const locked = toggleLockOn(state, 0);
    expect(locked?.id).toBe(target.id);
    expect(state.player.lockOnEnemyId).toBe(target.id);

    // Calling again releases lock-on
    expect(toggleLockOn(state, 0)).toBeNull();
    expect(state.player.lockOnEnemyId).toBeNull();
  });

  it('grants coyote-time jump shortly after becoming airborne and buffers pre-landing jump input', () => {
    const state = createWildsWorldState();
    state.phase = 'playing';
    const floor = getTerrainHeight(0, 62);
    state.player.x = 0;
    state.player.z = 62;
    state.player.y = floor + 0.6;
    state.player.mode = 'air';
    state.player.coyoteTimer = 0.12;
    state.player.vy = -1;

    stepWildsWorld(state, idleInput({ jumpPressed: true }), 0.02);
    expect(state.player.vy).toBeGreaterThan(7.5);
    expect(state.player.coyoteTimer).toBe(0);

    // Jump input buffer: press jump slightly before landing, then hit ground next frame
    state.player.y = floor + 0.08;
    state.player.vy = -6;
    state.player.coyoteTimer = 0;
    state.player.jumpBufferTimer = 0.12;
    stepWildsWorld(state, idleInput(), 0.02); // lands
    expect(state.player.mode).toBe('ground');
    stepWildsWorld(state, idleInput(), 0.02); // buffered jump fires immediately!
    expect(state.player.mode).toBe('air');
    expect(state.player.vy).toBeGreaterThan(7.5);
  });

  it('progresses adventure objective hints from cooking to fuse, shrines, boss, and victory', () => {
    const state = createWildsWorldState();
    expect(getNextObjectiveHint(state)).toContain('料理');

    state.stats.dishesCooked = 1;
    expect(getNextObjectiveHint(state)).toContain('合体');

    state.player.weapons[0].fuseId = 'boulder';
    expect(getNextObjectiveHint(state)).toContain('祠');

    state.stats.shrinesCleared = state.shrines.length;
    expect(getNextObjectiveHint(state)).toContain('空島の機神');

    state.stats.bossDefeated = true;
    expect(getNextObjectiveHint(state)).toContain('全制覇');
  });
});
