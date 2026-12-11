export type BiomeId = 'meadow' | 'forest' | 'snow' | 'ruins' | 'sky';

export type MaterialId =
  | 'apple'
  | 'spicy_pepper'
  | 'shroom'
  | 'stamina_herb'
  | 'raw_meat'
  | 'wood'
  | 'flint'
  | 'boulder'
  | 'iron_spike'
  | 'ice_crystal'
  | 'fire_ruby'
  | 'zonai_fan_part';

export type FuseMaterialId =
  | 'boulder'
  | 'iron_spike'
  | 'ice_crystal'
  | 'fire_ruby'
  | 'zonai_fan_part';

export type BaseWeaponId = 'branch' | 'iron_pipe' | 'zonai_blade';

export type BuffKind = 'coldResist' | 'attackUp' | 'speedUp';

export type ArrowElement = 'normal' | 'fire' | 'ice';

export type CookedDishId =
  | 'baked_apple'
  | 'spicy_stew'
  | 'stamina_skewer'
  | 'wild_steak'
  | 'chill_sorbet'
  | 'dubious_food';

export interface DishItem {
  id: string;
  dishId: CookedDishId;
  nameJa: string;
  icon: string;
  healQuarters: number;
  staminaRestore: number;
  bonusStamina: number;
  buffKind: BuffKind | null;
  buffSec: number;
  count: number;
}

export interface EquippedWeapon {
  uid: string;
  baseId: BaseWeaponId;
  fuseId: FuseMaterialId | null;
  durability: number;
  maxDurability: number;
}

export type PlayerMode = 'ground' | 'air' | 'gliding' | 'climbing' | 'swimming' | 'mounted';

export type UltrahandPartKind = 'plank' | 'log' | 'wheel' | 'fan' | 'rocket' | 'steer';

export interface ContraptionPart {
  id: string;
  kind: UltrahandPartKind;
  lx: number;
  ly: number;
  lz: number;
  yaw: number;
}

export interface Contraption {
  id: string;
  nameJa: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  powered: boolean;
  rocketTimer: number;
  parts: ContraptionPart[];
  blueprintId?: BlueprintId;
}

export interface LoosePart {
  id: string;
  kind: UltrahandPartKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
}

export type BlueprintId = 'buggy' | 'hover_flyer' | 'fan_raft';

export interface EnemyEntity {
  id: string;
  kind: 'boar' | 'bandit' | 'frost_guard' | 'ruin_construct' | 'sky_boss';
  nameJa: string;
  outpostId?: string;
  x: number;
  y: number;
  z: number;
  homeX: number;
  homeY: number;
  homeZ: number;
  vx: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  atk: number;
  radius: number;
  aggroRadius: number;
  attackRange: number;
  state: 'idle' | 'chase' | 'windup' | 'cooldown' | 'dead';
  windupTimer: number;
  windupMax: number;
  cooldownTimer: number;
  frozenTimer: number;
  burnTimer: number;
  burnTickAccum: number;
  hitFlashTimer: number;
  respawnTimer: number;
  phase: 1 | 2;
  laserAngle: number;
  laserSweepActive: boolean;
}

export interface ArrowProjectile {
  id: string;
  fromPlayer: boolean;
  element: ArrowElement;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  life: number;
}

export interface GatherPickup {
  id: string;
  materialId: MaterialId;
  count: number;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  respawnTimer: number;
}

export interface TreasureChest {
  id: string;
  outpostId: string;
  nameJa: string;
  x: number;
  y: number;
  z: number;
  opened: boolean;
  rewardWeapon?: BaseWeaponId;
  rewardMaterials: Partial<Record<MaterialId, number>>;
}

export interface ShrineState {
  id: string;
  nameJa: string;
  biome: BiomeId;
  x: number;
  y: number;
  z: number;
  completed: boolean;
}

export interface OutpostState {
  id: string;
  nameJa: string;
  biome: BiomeId;
  x: number;
  y: number;
  z: number;
  cleared: boolean;
}

export interface CampfireSpot {
  id: string;
  nameJa: string;
  x: number;
  y: number;
  z: number;
  lit: boolean;
}

export interface DamagePopupEvent {
  id: number;
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface BurstVfxEvent {
  id: number;
  kind:
    | 'slash'
    | 'fire'
    | 'ice'
    | 'shock'
    | 'wind'
    | 'glue'
    | 'heal'
    | 'shrine'
    | 'boss_laser'
    | 'dust'
    | 'splash';
  x: number;
  y: number;
  z: number;
  color: string;
  radius: number;
  life: number;
  maxLife: number;
}

export interface UltrahandSession {
  active: boolean;
  holdingSource: { type: 'loose'; id: string } | { type: 'part'; contraptionId: string; partId: string } | null;
  distance: number;
  yaw: number;
  heightOffset: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  snapTarget: {
    contraptionId: string;
    lx: number;
    ly: number;
    lz: number;
    worldX: number;
    worldY: number;
    worldZ: number;
    yaw: number;
  } | null;
}

export interface PlayerState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  mode: PlayerMode;
  hpQuarters: number;
  maxHpQuarters: number;
  stamina: number;
  maxStamina: number;
  bonusStamina: number;
  staminaExhausted: boolean;
  staminaRegenDelay: number;
  zonaiBattery: number;
  maxZonaiBattery: number;
  walkPhase: number;
  comboStep: 0 | 1 | 2 | 3;
  comboWindowTimer: number;
  attackAnimTimer: number;
  dodgeTimer: number;
  dodgeCooldown: number;
  invulnTimer: number;
  flurryRushTimer: number;
  climbNormalX: number;
  climbNormalZ: number;
  bowAiming: boolean;
  arrowElement: ArrowElement;
  arrows: number;
  equippedWeaponIndex: number;
  weapons: EquippedWeapon[];
  mountedContraptionId: string | null;
  coldDamageAccum: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  landingSquash: number;
  lockOnEnemyId: string | null;
  dustAccum: number;
}

export interface WildsInput {
  moveX: number; // -1..1 (strafe relative to camera)
  moveZ: number; // -1..1 (+1 = forward relative to camera)
  cameraYaw: number;
  cameraPitch: number;
  sprint: boolean;
  jumpPressed: boolean;
  attackPressed: boolean;
  dodgePressed: boolean;
  interactPressed: boolean;
  ultrahandTogglePressed: boolean;
  powerTogglePressed: boolean;
  rotatePartPressed: boolean;
  bowHeld: boolean;
  bowReleasePressed: boolean;
  gliderTogglePressed: boolean;
  scrollDelta: number;
  lockOnTogglePressed?: boolean;
}

export type GamePhase = 'title' | 'playing' | 'paused' | 'victory';

export interface WildsStats {
  distanceTraveled: number;
  shrinesCleared: number;
  outpostsCleared: number;
  dishesCooked: number;
  contraptionsBuilt: number;
  flurryRushes: number;
  bossDefeated: boolean;
  elapsedSec: number;
}

export interface WildsWorldState {
  phase: GamePhase;
  timeOfDay: number; // 0..24 hours
  simTime: number;
  timeScale: number;
  hitstopTimer: number;
  screenShake: number;
  ambientTempC: number;
  effectiveTempC: number;
  currentBiome: BiomeId;
  biomeBannerText: string | null;
  biomeBannerTimer: number;
  toastText: string | null;
  toastTimer: number;
  player: PlayerState;
  materials: Record<MaterialId, number>;
  dishes: DishItem[];
  buffs: Record<BuffKind, number>;
  unlockedBlueprints: BlueprintId[];
  shrines: ShrineState[];
  outposts: OutpostState[];
  campfires: CampfireSpot[];
  pickups: GatherPickup[];
  chests: TreasureChest[];
  enemies: EnemyEntity[];
  arrows: ArrowProjectile[];
  looseParts: LoosePart[];
  contraptions: Contraption[];
  ultrahand: UltrahandSession;
  popups: DamagePopupEvent[];
  vfx: BurstVfxEvent[];
  stats: WildsStats;
  nextId: number;
}
