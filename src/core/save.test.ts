import { describe, expect, it } from 'vitest';
import { cookIngredients } from '../sim/cooking';
import { fuseMaterialOntoEquipped } from '../sim/fuse';
import { spawnBlueprintAtPlayer } from '../sim/ultrahand';
import { createWildsWorldState } from '../sim/world';
import { clearWildsSave, hydrateWildsState, readWildsSave, sanitizeWildsSave, serializeWildsState, writeWildsSave } from './save';

describe('Wilds Save Serialization & Sanitization', () => {
  it('round-trips player transforms, fused weapons, cooked dishes, blueprints, and contraptions cleanly', () => {
    const state = createWildsWorldState();
    state.player.x = 42.5;
    state.player.y = 26;
    state.player.z = -18;
    state.shrines[0].completed = true;
    state.outposts[0].cleared = true;
    fuseMaterialOntoEquipped(state, 'ice_crystal');
    cookIngredients(state, ['spicy_pepper', 'apple']);
    spawnBlueprintAtPlayer(state, 'hover_flyer');

    const saved = serializeWildsState(state);
    const parsed = sanitizeWildsSave(JSON.parse(JSON.stringify(saved)));
    expect(parsed).not.toBeNull();

    const restored = createWildsWorldState();
    hydrateWildsState(restored, parsed!);
    expect(restored.player.x).toBeCloseTo(42.5, 2);
    expect(restored.player.y).toBeCloseTo(26, 2);
    expect(restored.shrines[0].completed).toBe(true);
    expect(restored.outposts[0].cleared).toBe(true);
    expect(restored.player.weapons[0].fuseId).toBe('ice_crystal');
    expect(restored.dishes.length).toBe(1);
    expect(restored.contraptions.length).toBe(2);
  });

  it('rejects invalid payloads and clamps out-of-range coordinates safely', () => {
    expect(sanitizeWildsSave(null)).toBeNull();
    expect(sanitizeWildsSave('bad')).toBeNull();
    expect(sanitizeWildsSave({ version: 99 })).toBeNull();
    expect(sanitizeWildsSave({ version: 1 })).toBeNull();

    const clamped = sanitizeWildsSave({
      version: 1,
      player: { x: 99999, y: -999, z: -99999, hpQuarters: 999, weapons: [] },
      materials: { apple: -5, fire_ruby: 5000 },
    });
    expect(clamped).not.toBeNull();
    expect(clamped!.player.x).toBeLessThanOrEqual(205);
    expect(clamped!.player.y).toBeGreaterThanOrEqual(-5);
    expect(clamped!.player.hpQuarters).toBeLessThanOrEqual(20);
    expect(clamped!.materials.apple).toBe(0);
    expect(clamped!.materials.fire_ruby).toBe(999);
    expect(clamped!.player.weapons.length).toBe(1);
  });

  it('reads, writes, and clears storage cleanly using a mock Storage', () => {
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
      clear: () => store.clear(),
      key: () => null,
      length: 0,
    } as unknown as Storage;

    const state = createWildsWorldState();
    expect(writeWildsSave(serializeWildsState(state), mockStorage)).toBe(true);
    expect(readWildsSave(mockStorage)).not.toBeNull();
    clearWildsSave(mockStorage);
    expect(readWildsSave(mockStorage)).toBeNull();
  });
});
