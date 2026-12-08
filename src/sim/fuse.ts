import { BASE_WEAPONS, FUSE_ORDER, FUSE_SPECS } from '../data/items';
import type {
  BaseWeaponId,
  EquippedWeapon,
  FuseMaterialId,
  WildsWorldState,
} from './types';

export interface EffectiveWeaponStats {
  displayName: string;
  attack: number;
  maxDurability: number;
  range: number;
  element: 'none' | 'fire' | 'ice' | 'shockwave' | 'gust';
  warmAura: boolean;
  color: string;
}

export function getEffectiveWeaponStats(weapon: Readonly<EquippedWeapon> | null): EffectiveWeaponStats {
  if (!weapon) {
    return {
      displayName: 'ちびっこパンチ（素手）',
      attack: 5,
      maxDurability: 99,
      range: 1.9,
      element: 'none',
      warmAura: false,
      color: '#fbbf24',
    };
  }

  const base = BASE_WEAPONS[weapon.baseId];
  if (!weapon.fuseId) {
    return {
      displayName: base.nameJa,
      attack: base.baseAttack,
      maxDurability: weapon.maxDurability,
      range: base.range,
      element: 'none',
      warmAura: false,
      color: base.color,
    };
  }

  const fuse = FUSE_SPECS[weapon.fuseId];
  return {
    displayName: `${fuse.prefixJa}・${base.nameJa}`,
    attack: base.baseAttack + fuse.bonusAttack,
    maxDurability: weapon.maxDurability,
    range: base.range + (weapon.fuseId === 'boulder' || weapon.fuseId === 'iron_spike' ? 0.35 : 0.15),
    element: fuse.element,
    warmAura: fuse.warmAura,
    color: fuse.color,
  };
}

export function getEquippedWeapon(state: Readonly<WildsWorldState>): EquippedWeapon | null {
  if (state.player.weapons.length === 0) return null;
  const idx = Math.max(0, Math.min(state.player.weapons.length - 1, state.player.equippedWeaponIndex));
  return state.player.weapons[idx] ?? null;
}

export function fuseMaterialOntoEquipped(
  state: WildsWorldState,
  materialId: FuseMaterialId
): { ok: boolean; reason?: string; displayName?: string } {
  const weapon = getEquippedWeapon(state);
  if (!weapon) {
    return { ok: false, reason: '合体できる武器を装備していません' };
  }
  if ((state.materials[materialId] ?? 0) <= 0) {
    return { ok: false, reason: '合体素材が不足しています' };
  }

  state.materials[materialId] -= 1;
  const base = BASE_WEAPONS[weapon.baseId];
  const fuse = FUSE_SPECS[materialId];
  weapon.fuseId = materialId;
  weapon.maxDurability = base.baseDurability + fuse.bonusDurability;
  weapon.durability = weapon.maxDurability;

  const stats = getEffectiveWeaponStats(weapon);
  state.vfx.push({
    id: state.nextId++,
    kind: 'glue',
    x: state.player.x,
    y: state.player.y + 1.1,
    z: state.player.z,
    color: fuse.color,
    radius: 1.9,
    life: 0,
    maxLife: 0.55,
  });
  state.toastText = `⚒️ スクラビルド！『${stats.displayName}』完成（攻撃+${fuse.bonusAttack}）`;
  state.toastTimer = 2.8;
  return { ok: true, displayName: stats.displayName };
}

export function quickFuseBestAvailable(state: WildsWorldState): { ok: boolean; reason?: string } {
  const candidates = FUSE_ORDER.filter((id) => (state.materials[id] ?? 0) > 0);
  if (candidates.length === 0) {
    return { ok: false, reason: '岩・トゲ・氷・炎・羽根のいずれかの素材を集めよう' };
  }
  const currentFuse = getEquippedWeapon(state)?.fuseId ?? null;
  const idx = currentFuse ? candidates.indexOf(currentFuse) : -1;
  const nextId = candidates[(idx + 1) % candidates.length];
  return fuseMaterialOntoEquipped(state, nextId);
}

export function unfuseEquippedWeapon(state: WildsWorldState): boolean {
  const weapon = getEquippedWeapon(state);
  if (!weapon || !weapon.fuseId) return false;
  weapon.fuseId = null;
  weapon.maxDurability = BASE_WEAPONS[weapon.baseId].baseDurability;
  weapon.durability = Math.min(weapon.durability, weapon.maxDurability);
  state.toastText = '素材を取り外しました';
  state.toastTimer = 1.8;
  return true;
}

export function grantWeapon(state: WildsWorldState, baseId: BaseWeaponId): EquippedWeapon {
  const def = BASE_WEAPONS[baseId];
  const created: EquippedWeapon = {
    uid: `wpn_${state.nextId++}`,
    baseId,
    fuseId: null,
    durability: def.baseDurability,
    maxDurability: def.baseDurability,
  };
  state.player.weapons.push(created);
  state.player.equippedWeaponIndex = state.player.weapons.length - 1;
  return created;
}

export function cycleEquippedWeapon(state: WildsWorldState): EquippedWeapon | null {
  if (state.player.weapons.length <= 1) return getEquippedWeapon(state);
  state.player.equippedWeaponIndex =
    (state.player.equippedWeaponIndex + 1) % state.player.weapons.length;
  const w = getEquippedWeapon(state);
  if (w) {
    const st = getEffectiveWeaponStats(w);
    state.toastText = `⚔️ 装備切替: ${st.displayName}`;
    state.toastTimer = 1.6;
  }
  return w;
}
