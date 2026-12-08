import { describe, expect, it } from 'vitest';
import {
  cycleEquippedWeapon,
  fuseMaterialOntoEquipped,
  getEffectiveWeaponStats,
  getEquippedWeapon,
  grantWeapon,
  quickFuseBestAvailable,
  unfuseEquippedWeapon,
} from './fuse';
import { createWildsWorldState } from './world';

describe('Scrabuild Weapon Fuse System', () => {
  it('fuses boulder, iron_spike, ice_crystal, fire_ruby, and zonai_fan_part with distinct properties', () => {
    const state = createWildsWorldState();
    state.materials.iron_spike = 1;

    expect(fuseMaterialOntoEquipped(state, 'fire_ruby').ok).toBe(true);
    expect(getEffectiveWeaponStats(getEquippedWeapon(state)).warmAura).toBe(true);

    expect(fuseMaterialOntoEquipped(state, 'ice_crystal').ok).toBe(true);
    expect(getEffectiveWeaponStats(getEquippedWeapon(state)).element).toBe('ice');

    expect(fuseMaterialOntoEquipped(state, 'boulder').ok).toBe(true);
    expect(getEffectiveWeaponStats(getEquippedWeapon(state)).element).toBe('shockwave');

    expect(fuseMaterialOntoEquipped(state, 'zonai_fan_part').ok).toBe(true);
    expect(getEffectiveWeaponStats(getEquippedWeapon(state)).element).toBe('gust');

    expect(fuseMaterialOntoEquipped(state, 'iron_spike').ok).toBe(true);
    expect(getEffectiveWeaponStats(getEquippedWeapon(state)).attack).toBeGreaterThanOrEqual(24);
  });

  it('cycles available fuse materials, handles missing materials, and cycles equipped weapons', () => {
    const state = createWildsWorldState();
    expect(quickFuseBestAvailable(state).ok).toBe(true);
    expect(getEquippedWeapon(state)?.fuseId).toBeTruthy();

    expect(unfuseEquippedWeapon(state)).toBe(true);
    expect(getEquippedWeapon(state)?.fuseId).toBeNull();

    state.materials.iron_spike = 0;
    expect(fuseMaterialOntoEquipped(state, 'iron_spike').ok).toBe(false);

    const w0 = getEquippedWeapon(state);
    grantWeapon(state, 'zonai_blade');
    const wNew = getEquippedWeapon(state);
    expect(wNew?.baseId).toBe('zonai_blade');
    expect(wNew?.uid).not.toBe(w0?.uid);
    cycleEquippedWeapon(state);
    expect(getEquippedWeapon(state)?.uid).not.toBe(wNew?.uid);
  });

  it('provides bare-hand fallback stats when no weapon is equipped', () => {
    const unarmed = getEffectiveWeaponStats(null);
    expect(unarmed.attack).toBeGreaterThan(0);
    expect(unarmed.element).toBe('none');
  });
});
