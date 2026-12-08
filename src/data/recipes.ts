import type { BlueprintId, UltrahandPartKind } from '../sim/types';

export interface BlueprintPartLayout {
  kind: UltrahandPartKind;
  lx: number;
  ly: number;
  lz: number;
  yaw: number;
}

export interface BlueprintDef {
  id: BlueprintId;
  nameJa: string;
  icon: string;
  description: string;
  parts: readonly BlueprintPartLayout[];
}

export const BLUEPRINTS: Record<BlueprintId, BlueprintDef> = {
  buggy: {
    id: 'buggy',
    nameJa: 'ちびっこオフロードバギー',
    icon: '🚙',
    description: '4輪＋操縦桿＋推進ファンで草原も雪山裾野も爽快に駆け抜ける！',
    parts: [
      { kind: 'plank', lx: 0, ly: 0.45, lz: 0, yaw: 0 },
      { kind: 'steer', lx: 0, ly: 0.85, lz: 0.35, yaw: 0 },
      { kind: 'wheel', lx: -1.15, ly: 0.4, lz: 1.1, yaw: 0 },
      { kind: 'wheel', lx: 1.15, ly: 0.4, lz: 1.1, yaw: 0 },
      { kind: 'wheel', lx: -1.15, ly: 0.4, lz: -1.1, yaw: 0 },
      { kind: 'wheel', lx: 1.15, ly: 0.4, lz: -1.1, yaw: 0 },
      { kind: 'fan', lx: 0, ly: 0.85, lz: -1.45, yaw: 0 },
    ],
  },
  hover_flyer: {
    id: 'hover_flyer',
    nameJa: 'エアバイク・スカイクライマー',
    icon: '🛸',
    description: 'ボード＋前後ツインファン＋ロケットで空島へ一気に飛び立つ飛行マシン！',
    parts: [
      { kind: 'plank', lx: 0, ly: 0.55, lz: 0, yaw: 0 },
      { kind: 'steer', lx: 0, ly: 0.95, lz: 0, yaw: 0 },
      { kind: 'fan', lx: -0.95, ly: 0.55, lz: 0.9, yaw: 0 },
      { kind: 'fan', lx: 0.95, ly: 0.55, lz: 0.9, yaw: 0 },
      { kind: 'fan', lx: 0, ly: 0.55, lz: -1.35, yaw: 0 },
      { kind: 'rocket', lx: 0, ly: 0.75, lz: -1.8, yaw: 0 },
    ],
  },
  fan_raft: {
    id: 'fan_raft',
    nameJa: '丸太ファンいかだ',
    icon: '⛵',
    description: '鏡の湖を軽快に渡れる水上ジェットいかだ。',
    parts: [
      { kind: 'log', lx: -0.65, ly: 0.3, lz: 0, yaw: 0 },
      { kind: 'log', lx: 0.65, ly: 0.3, lz: 0, yaw: 0 },
      { kind: 'plank', lx: 0, ly: 0.55, lz: 0, yaw: 0 },
      { kind: 'steer', lx: 0, ly: 0.95, lz: 0.3, yaw: 0 },
      { kind: 'fan', lx: 0, ly: 0.9, lz: -1.4, yaw: 0 },
    ],
  },
};

export const BLUEPRINT_ORDER: readonly BlueprintId[] = ['buggy', 'hover_flyer', 'fan_raft'];
