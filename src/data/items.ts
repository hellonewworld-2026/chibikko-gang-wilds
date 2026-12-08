import type {
  BaseWeaponId,
  FuseMaterialId,
  MaterialId,
  UltrahandPartKind,
} from '../sim/types';

export interface MaterialDef {
  id: MaterialId;
  nameJa: string;
  icon: string;
  kind: 'food' | 'resource' | 'fuse';
  description: string;
}

export const MATERIALS: Record<MaterialId, MaterialDef> = {
  apple: {
    id: 'apple',
    nameJa: '森のリンゴ',
    icon: '🍎',
    kind: 'food',
    description: '焼いても生でも美味しい基本の回復食材。',
  },
  spicy_pepper: {
    id: 'spicy_pepper',
    nameJa: 'ポカポカ唐辛子',
    icon: '🌶️',
    kind: 'food',
    description: '料理すると極寒でも凍えない耐寒バフを付与。',
  },
  shroom: {
    id: 'shroom',
    nameJa: 'ガッツキノコ',
    icon: '🍄',
    kind: 'food',
    description: 'スタミナを回復し、料理で余剰スタミナを付与。',
  },
  stamina_herb: {
    id: 'stamina_herb',
    nameJa: '疾風ハーブ',
    icon: '🌿',
    kind: 'food',
    description: '料理に混ぜると移動速度アップ効果を得る。',
  },
  raw_meat: {
    id: 'raw_meat',
    nameJa: '極上イノシシ肉',
    icon: '🥩',
    kind: 'food',
    description: '野生イノシシから入手。ステーキにすると攻撃力アップ！',
  },
  wood: {
    id: 'wood',
    nameJa: '丸太の薪',
    icon: '🪵',
    kind: 'resource',
    description: '焚き火の点火やクラフトに使用する。',
  },
  flint: {
    id: 'flint',
    nameJa: '火打石',
    icon: '🪨',
    kind: 'resource',
    description: '消えた焚き火に火を灯せる。',
  },
  boulder: {
    id: 'boulder',
    nameJa: '重岩塊',
    icon: '🪨',
    kind: 'fuse',
    description: 'スクラビルドで攻撃力+12＆衝撃波を発生。',
  },
  iron_spike: {
    id: 'iron_spike',
    nameJa: '鉄トゲコア',
    icon: '⚙️',
    kind: 'fuse',
    description: 'スクラビルドで攻撃力+16＆敵を大きく怯ませる。',
  },
  ice_crystal: {
    id: 'ice_crystal',
    nameJa: '氷結クリスタル',
    icon: '❄️',
    kind: 'fuse',
    description: 'スクラビルドで攻撃力+10＆敵を3.5秒凍結（砕氷2倍）！',
  },
  fire_ruby: {
    id: 'fire_ruby',
    nameJa: '炎のルビー塊',
    icon: '🔥',
    kind: 'fuse',
    description: 'スクラビルドで攻撃力+11＆炎上ダメージ＆常に+14℃暖房！',
  },
  zonai_fan_part: {
    id: 'zonai_fan_part',
    nameJa: 'ゾナウミニ羽根',
    icon: '🌀',
    kind: 'fuse',
    description: 'スクラビルドで攻撃力+6＆強力な突風吹き飛ばし！',
  },
};

export interface BaseWeaponDef {
  id: BaseWeaponId;
  nameJa: string;
  baseAttack: number;
  baseDurability: number;
  range: number;
  color: string;
}

export const BASE_WEAPONS: Record<BaseWeaponId, BaseWeaponDef> = {
  branch: {
    id: 'branch',
    nameJa: '丈夫な木の枝',
    baseAttack: 8,
    baseDurability: 20,
    range: 2.35,
    color: '#92400e',
  },
  iron_pipe: {
    id: 'iron_pipe',
    nameJa: '鉄パイプ棒',
    baseAttack: 14,
    baseDurability: 30,
    range: 2.6,
    color: '#94a3b8',
  },
  zonai_blade: {
    id: 'zonai_blade',
    nameJa: '古代ゾナウ大剣',
    baseAttack: 22,
    baseDurability: 42,
    range: 2.9,
    color: '#2dd4bf',
  },
};

export interface FuseSpec {
  id: FuseMaterialId;
  prefixJa: string;
  bonusAttack: number;
  bonusDurability: number;
  element: 'none' | 'fire' | 'ice' | 'shockwave' | 'gust';
  warmAura: boolean;
  color: string;
}

export const FUSE_SPECS: Record<FuseMaterialId, FuseSpec> = {
  boulder: {
    id: 'boulder',
    prefixJa: '岩ハンマー',
    bonusAttack: 12,
    bonusDurability: 14,
    element: 'shockwave',
    warmAura: false,
    color: '#78716c',
  },
  iron_spike: {
    id: 'iron_spike',
    prefixJa: '鉄棘',
    bonusAttack: 16,
    bonusDurability: 16,
    element: 'none',
    warmAura: false,
    color: '#e2e8f0',
  },
  ice_crystal: {
    id: 'ice_crystal',
    prefixJa: '氷結',
    bonusAttack: 10,
    bonusDurability: 12,
    element: 'ice',
    warmAura: false,
    color: '#38bdf8',
  },
  fire_ruby: {
    id: 'fire_ruby',
    prefixJa: '炎剣',
    bonusAttack: 11,
    bonusDurability: 12,
    element: 'fire',
    warmAura: true,
    color: '#f97316',
  },
  zonai_fan_part: {
    id: 'zonai_fan_part',
    prefixJa: '突風',
    bonusAttack: 6,
    bonusDurability: 15,
    element: 'gust',
    warmAura: false,
    color: '#34d399',
  },
};

export const FUSE_ORDER: readonly FuseMaterialId[] = [
  'boulder',
  'iron_spike',
  'ice_crystal',
  'fire_ruby',
  'zonai_fan_part',
];

export interface UltrahandPartDef {
  kind: UltrahandPartKind;
  nameJa: string;
  mass: number;
  batteryDrainPerSec: number;
  thrustForward: number;
  thrustUp: number;
}

export const ULTRAHAND_PARTS: Record<UltrahandPartKind, UltrahandPartDef> = {
  plank: {
    kind: 'plank',
    nameJa: '木製ボード',
    mass: 1.2,
    batteryDrainPerSec: 0,
    thrustForward: 0,
    thrustUp: 0,
  },
  log: {
    kind: 'log',
    nameJa: '丸太',
    mass: 1.0,
    batteryDrainPerSec: 0,
    thrustForward: 0,
    thrustUp: 0,
  },
  wheel: {
    kind: 'wheel',
    nameJa: 'ゾナウ大車輪',
    mass: 0.9,
    batteryDrainPerSec: 2.2,
    thrustForward: 6.5,
    thrustUp: 0,
  },
  fan: {
    kind: 'fan',
    nameJa: 'ゾナウ扇風機',
    mass: 0.8,
    batteryDrainPerSec: 4.0,
    thrustForward: 8.5,
    thrustUp: 5.5,
  },
  rocket: {
    kind: 'rocket',
    nameJa: 'ゾナウロケット',
    mass: 0.7,
    batteryDrainPerSec: 0,
    thrustForward: 12,
    thrustUp: 24,
  },
  steer: {
    kind: 'steer',
    nameJa: '操縦桿',
    mass: 0.6,
    batteryDrainPerSec: 1.0,
    thrustForward: 0,
    thrustUp: 0,
  },
};
