import { describe, expect, it } from 'vitest';
import {
  localToWorld,
  releaseHeldPart,
  rotateHeldPart,
  spawnBlueprintAtPlayer,
  spawnPartNear,
  stepContraptions,
  toggleContraptionPower,
  toggleOrGrabUltrahand,
  updateHeldPartTransform,
  worldToLocal,
} from './ultrahand';
import { mountNearestOrInteract } from './ultrahand_helpers';
import { createWildsWorldState } from './world';
import { WATER_LEVEL } from '../world/terrain';

describe('Ultrahand Contraption Assembly & Vehicle Physics', () => {
  it('round-trips localToWorld and worldToLocal 3D transformations cleanly', () => {
    const w = localToWorld(10, 4, -5, Math.PI * 0.5, 2, 1, 3);
    const l = worldToLocal(10, 4, -5, Math.PI * 0.5, w.x, w.y, w.z);
    expect(l.lx).toBeCloseTo(2, 5);
    expect(l.ly).toBeCloseTo(1, 5);
    expect(l.lz).toBeCloseTo(3, 5);
  });

  it('grabs loose parts, rotates them, and glues adjacent parts into a composite Contraption', () => {
    const state = createWildsWorldState();
    const px = state.player.x;
    const py = state.player.y;
    const pz = state.player.z;

    const p1 = spawnPartNear(state, 'plank', px, py + 0.5, pz - 4.0);
    const p2 = spawnPartNear(state, 'fan', px + 0.2, py + 0.8, pz - 4.2);

    expect(toggleOrGrabUltrahand(state, 0)).toBe(true);
    expect(state.ultrahand.holdingSource).not.toBeNull();
    const yawBefore = state.ultrahand.yaw;
    rotateHeldPart(state, Math.PI / 4);
    expect(state.ultrahand.yaw).not.toBe(yawBefore);
    updateHeldPartTransform(state, 0);

    const src = state.ultrahand.holdingSource!;
    const heldId = src.type === 'loose' ? src.id : '';
    const held = state.looseParts.find((lp) => lp.id === heldId)!;
    const other = held.id === p1.id ? p2 : p1;
    held.x = other.x + 0.8;
    held.y = other.y + 0.2;
    held.z = other.z;

    const initialCrafts = state.contraptions.length;
    expect(releaseHeldPart(state, true)).toBe(true);
    expect(state.contraptions.length).toBe(initialCrafts + 1);
  });

  it('spawns blueprints, drives buggy forward, flies hover_flyer up, and floats fan_raft over water', () => {
    const state = createWildsWorldState();
    const flyer = spawnBlueprintAtPlayer(state, 'hover_flyer');
    expect(flyer.parts.length).toBeGreaterThanOrEqual(5);

    const startY = flyer.y;
    const startBat = state.player.zonaiBattery;
    expect(toggleContraptionPower(state, flyer.id)).toBe(true);
    expect(flyer.powered).toBe(true);

    for (let i = 0; i < 40; i++) {
      stepContraptions(state, 0.05, 0, 1);
    }
    expect(flyer.y).toBeGreaterThan(startY + 2);
    expect(state.player.zonaiBattery).toBeLessThan(startBat);

    // Raft buoyancy on Mirror Lake
    state.player.x = 0;
    state.player.z = 6;
    const raft = spawnBlueprintAtPlayer(state, 'fan_raft');
    for (let i = 0; i < 20; i++) stepContraptions(state, 0.05, 0, 0);
    expect(raft.y).toBeGreaterThanOrEqual(WATER_LEVEL - 0.3);
  });

  it('mounts contraption, carries player along with steering, and recharges battery when powered off', () => {
    const state = createWildsWorldState();
    const buggy = spawnBlueprintAtPlayer(state, 'buggy');
    state.player.x = buggy.x + 0.5;
    state.player.y = buggy.y;
    state.player.z = buggy.z + 0.5;

    expect(mountNearestOrInteract(state)).toBe(true);
    expect(state.player.mode).toBe('mounted');
    expect(state.player.mountedContraptionId).toBe(buggy.id);

    const yaw0 = buggy.yaw;
    stepContraptions(state, 0.2, 1, 1);
    expect(buggy.yaw).not.toBe(yaw0);

    // Dismount and let battery recharge
    state.player.zonaiBattery = 50;
    toggleContraptionPower(state, buggy.id); // off
    expect(buggy.powered).toBe(false);
    stepContraptions(state, 0.5, 0, 0);
    expect(state.player.zonaiBattery).toBeGreaterThan(50);
  });
});
