import type {
  AnimalSpecies,
  BuildingKind,
  CrewJob,
  ResourceBag,
  ResourceId,
  ToolTierId,
} from '../data/catalog';

export type GamePhase = 'title' | 'playing';

export type ResourceNodeKind = 'branch' | 'tree' | 'berry_bush' | 'stone' | 'iron';

export interface ResourceNode {
  id: string;
  kind: ResourceNodeKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  depleted: boolean;
  respawnTimer: number;
  hitFlash: number;
  scale: number;
  variant: number;
}

export type AnimalMode = 'wild' | 'ranch' | 'follow';

export interface AnimalEntity {
  id: string;
  species: AnimalSpecies;
  nameJa: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  homeX: number;
  homeY: number;
  hp: number;
  maxHp: number;
  mode: AnimalMode;
  tameProgress: number; // 0..100
  tameCooldown: number;
  produceTimer: number;
  attackCooldown: number;
  wanderTimer: number;
  wanderAngle: number;
  moveAngle: number;
  facingVisual: number;
  walkPhase: number;
  hitFlash: number;
  swingAnim: number;
  alive: boolean;
  respawnTimer: number;
}

export interface BuildingEntity {
  id: string;
  kind: BuildingKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  /** For farm_plot: 0..1 growth progress */
  growth: number;
  /** For farm_plot: watered buff seconds remaining */
  wateredTimer: number;
  /** Passive production or watchtower attack cooldown */
  workTimer: number;
  hitFlash: number;
}

export interface CrewMember {
  id: string;
  templateId: string;
  nameJa: string;
  spriteBase: string;
  eraEvolving: boolean;
  job: CrewJob;
  x: number;
  y: number;
  vx: number;
  vy: number;
  moveAngle: number;
  facingVisual: number;
  walkPhase: number;
  swingAnim: number;
  workCooldown: number;
  stateLabel: string;
  targetX: number;
  targetY: number;
}

export interface EnemyEntity {
  id: string;
  kind: 'punk' | 'thug' | 'sukeban' | 'boss';
  nameJa: string;
  spriteBase: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  attackCooldown: number;
  moveAngle: number;
  facingVisual: number;
  walkPhase: number;
  swingAnim: number;
  hitFlash: number;
  alive: boolean;
}

export interface FloatingText {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface Projectile {
  id: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  damage: number;
  speed: number;
  targetEnemyId: string;
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  hunger: number; // 0..100
  thirst: number; // 0..100
  warmth: number; // 0..100
  stamina: number; // 0..100
  toolTier: ToolTierId;
  hasFurCoat: boolean;
  moveAngle: number;
  facingVisual: number;
  walkPhase: number;
  swingAnim: number;
  actionCooldown: number;
  hitFlash: number;
  invulnTimer: number;
}

export interface WorldStats {
  daysSurvived: number;
  treesChopped: number;
  stonesMined: number;
  animalsHunted: number;
  animalsTamed: number;
  cropsHarvested: number;
  mealsCooked: number;
  raidersDefeated: number;
}

export interface WildsInput {
  moveX: number;
  moveY: number;
  sprint: boolean;
  actionHeld: boolean;
  actionPressed: boolean;
  interactPressed: boolean;
  tamePressed: boolean;
  eatPressed: boolean;
}

export type SfxKind =
  | 'chop'
  | 'mine'
  | 'pickup'
  | 'hit'
  | 'hurt'
  | 'drink'
  | 'eat'
  | 'tame'
  | 'build'
  | 'harvest'
  | 'rankup'
  | 'recruit'
  | 'arrow';

export interface WildsSimCallbacks {
  onSfx?: (kind: SfxKind) => void;
  onSave?: (state: WildsWorldState) => void;
}

export interface WildsWorldState {
  phase: GamePhase;
  worldWidth: number;
  worldHeight: number;
  simTime: number;
  dayNumber: number;
  timeOfDay: number; // 0..24 (starts 8.5 morning)
  settlementRank: number; // 1..6
  player: PlayerState;
  bag: ResourceBag;
  nodes: ResourceNode[];
  animals: AnimalEntity[];
  buildings: BuildingEntity[];
  crew: CrewMember[];
  enemies: EnemyEntity[];
  projectiles: Projectile[];
  popups: FloatingText[];
  particles: Particle[];
  nextId: number;
  raidSpawnedNight: number;
  toastText: string | null;
  toastTimer: number;
  stats: WorldStats;
  /** Building currently selected for ghost placement in the world */
  placingBuilding: BuildingKind | null;
}

export interface ResourcePickupDelta {
  id: ResourceId;
  amount: number;
}
