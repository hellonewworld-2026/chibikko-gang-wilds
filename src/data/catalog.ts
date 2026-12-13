export type ResourceId =
  | 'wood'
  | 'stone'
  | 'berries'
  | 'raw_meat'
  | 'fur'
  | 'wheat'
  | 'veggie'
  | 'iron'
  | 'coins'
  | 'meal'
  | 'kibble';

export type ResourceBag = Record<ResourceId, number>;

export interface ResourceMeta {
  readonly id: ResourceId;
  readonly nameJa: string;
  readonly icon: string;
  readonly spriteId?: string;
}

export const RESOURCE_META: Record<ResourceId, ResourceMeta> = {
  wood: { id: 'wood', nameJa: '木材', icon: '🪵', spriteId: 'item_wood' },
  stone: { id: 'stone', nameJa: '石材', icon: '🪨', spriteId: 'item_stone' },
  berries: { id: 'berries', nameJa: '森ベリー', icon: '🫐' },
  raw_meat: { id: 'raw_meat', nameJa: '生肉', icon: '🥩', spriteId: 'item_meat' },
  fur: { id: 'fur', nameJa: '毛皮', icon: '🧶', spriteId: 'item_fur' },
  wheat: { id: 'wheat', nameJa: '小麦', icon: '🌾' },
  veggie: { id: 'veggie', nameJa: '新鮮野菜', icon: '🥕' },
  iron: { id: 'iron', nameJa: '鉄鉱石', icon: '⛏️', spriteId: 'item_scrap' },
  coins: { id: 'coins', nameJa: 'ギャング金貨', icon: '🪙', spriteId: 'item_coin' },
  meal: { id: 'meal', nameJa: '手料理', icon: '🍖' },
  kibble: { id: 'kibble', nameJa: 'テイム餌', icon: '🥣' },
};

export function createEmptyBag(): ResourceBag {
  return {
    wood: 0,
    stone: 0,
    berries: 0,
    raw_meat: 0,
    fur: 0,
    wheat: 0,
    veggie: 0,
    iron: 0,
    coins: 0,
    meal: 0,
    kibble: 0,
  };
}

export type ToolTierId = 'hands' | 'stone_tools' | 'wood_spear' | 'iron_gear';

export interface CraftItemDef {
  readonly id: string;
  readonly nameJa: string;
  readonly icon: string;
  readonly category: 'tool' | 'gear' | 'food';
  readonly descriptionJa: string;
  readonly cost: Partial<ResourceBag>;
  readonly requiresBuilding?: BuildingKind;
  readonly toolTier?: ToolTierId;
  readonly givesFurCoat?: boolean;
  readonly output?: Partial<ResourceBag>;
}

export const CRAFT_RECIPES: readonly CraftItemDef[] = [
  {
    id: 'craft_roast_meal',
    nameJa: '焚き火の焼き肉＆ベリー盛り',
    icon: '🍖',
    category: 'food',
    descriptionJa: '満腹+45・体力+25・体温+30を回復する携帯料理×2を作る',
    cost: { raw_meat: 1, berries: 2 },
    requiresBuilding: 'campfire',
    output: { meal: 2 },
  },
  {
    id: 'craft_veggie_stew',
    nameJa: 'ポカポカ農園シチュー',
    icon: '🍲',
    category: 'food',
    descriptionJa: '畑の恵みで作る極上料理×3！仲間勧誘にも使える',
    cost: { wheat: 2, veggie: 2 },
    requiresBuilding: 'campfire',
    output: { meal: 3 },
  },
  {
    id: 'craft_kibble',
    nameJa: '特製テイム餌（ARKキブル）',
    icon: '🥣',
    category: 'food',
    descriptionJa: '野生動物を素早く手懐ける極上エサ×3（狼・マンモスにも有効！）',
    cost: { berries: 3, raw_meat: 1 },
    output: { kibble: 3 },
  },
  {
    id: 'craft_stone_tools',
    nameJa: '石の斧・ツルハシ',
    icon: '🪓',
    category: 'tool',
    descriptionJa: '木・石の採取量が2倍、攻撃力もアップ！',
    cost: { wood: 4, stone: 3 },
    toolTier: 'stone_tools',
  },
  {
    id: 'craft_wood_spear',
    nameJa: '狩人の長槍',
    icon: '🔱',
    category: 'tool',
    descriptionJa: 'リーチと攻撃力が大幅UP！イノシシ・狼・ならず者に対抗できる',
    cost: { wood: 8, stone: 5, fur: 2 },
    requiresBuilding: 'workshop',
    toolTier: 'wood_spear',
  },
  {
    id: 'craft_iron_gear',
    nameJa: '鉄の開拓セット',
    icon: '⚒️',
    category: 'tool',
    descriptionJa: '採取量3倍＆高威力！北の岩山の鉄・マンモスも余裕で攻略',
    cost: { wood: 10, iron: 6, fur: 3 },
    requiresBuilding: 'workshop',
    toolTier: 'iron_gear',
  },
  {
    id: 'craft_fur_coat',
    nameJa: 'モコモコ毛皮コート',
    icon: '🧥',
    category: 'gear',
    descriptionJa: '夜の冷え込みを大幅カット！真夜中の探索・狩りが快適に',
    cost: { fur: 5, wood: 3 },
    givesFurCoat: true,
  },
];

export type AnimalSpecies = 'rabbit' | 'boar' | 'wolf' | 'mammoth';

export interface AnimalSpeciesDef {
  readonly species: AnimalSpecies;
  readonly nameJa: string;
  readonly spriteId: string;
  readonly maxHp: number;
  readonly speed: number;
  readonly scale: number;
  readonly aggressive: boolean;
  readonly attackDamage: number;
  readonly meatDrop: number;
  readonly furDrop: number;
  readonly tameFeedsNeeded: number;
  readonly preferredFood: 'berries' | 'kibble';
  readonly ranchProduct: ResourceId;
  readonly ranchYield: number;
  readonly ranchIntervalSec: number;
  readonly companionBonusJa: string;
  readonly nickPool: readonly string[];
}

export const ANIMAL_DEFS: Record<AnimalSpecies, AnimalSpeciesDef> = {
  rabbit: {
    species: 'rabbit',
    nameJa: '野ウサギ',
    spriteId: 'animal_rabbit',
    maxHp: 22,
    speed: 96,
    scale: 0.92,
    aggressive: false,
    attackDamage: 0,
    meatDrop: 2,
    furDrop: 1,
    tameFeedsNeeded: 2,
    preferredFood: 'berries',
    ranchProduct: 'berries',
    ranchYield: 3,
    ranchIntervalSec: 18,
    companionBonusJa: '採取スピード+15%',
    nickPool: ['モフ丸', 'ピョン吉', 'ユキミ', 'ミミ太'],
  },
  boar: {
    species: 'boar',
    nameJa: '森イノシシ',
    spriteId: 'animal_boar',
    maxHp: 58,
    speed: 105,
    scale: 1.05,
    aggressive: false,
    attackDamage: 9,
    meatDrop: 4,
    furDrop: 2,
    tameFeedsNeeded: 3,
    preferredFood: 'berries',
    ranchProduct: 'raw_meat',
    ranchYield: 2,
    ranchIntervalSec: 22,
    companionBonusJa: '畑と採掘を助ける突進相棒',
    nickPool: ['ブタ吉', 'トン助', 'イノ蔵', 'ゴロゴロ'],
  },
  wolf: {
    species: 'wolf',
    nameJa: '銀狼',
    spriteId: 'animal_wolf',
    maxHp: 85,
    speed: 132,
    scale: 1.08,
    aggressive: true,
    attackDamage: 14,
    meatDrop: 4,
    furDrop: 4,
    tameFeedsNeeded: 3,
    preferredFood: 'kibble',
    ranchProduct: 'fur',
    ranchYield: 2,
    ranchIntervalSec: 24,
    companionBonusJa: '敵や襲撃者を自動攻撃する最強護衛！',
    nickPool: ['クロ', 'ギンガ', 'ファング', 'シロ丸'],
  },
  mammoth: {
    species: 'mammoth',
    nameJa: '古マンモス',
    spriteId: 'animal_mammoth',
    maxHp: 175,
    speed: 78,
    scale: 1.28,
    aggressive: false,
    attackDamage: 22,
    meatDrop: 8,
    furDrop: 6,
    tameFeedsNeeded: 4,
    preferredFood: 'kibble',
    ranchProduct: 'wood',
    ranchYield: 5,
    ranchIntervalSec: 20,
    companionBonusJa: '木材・石材運搬＆敵を吹き飛ばす主戦力！',
    nickPool: ['ドンモス', 'パオ親分', 'モサ公', 'ビッグ牙'],
  },
};

export type BuildingKind =
  | 'campfire'
  | 'straw_hut'
  | 'farm_plot'
  | 'ranch_pen'
  | 'wood_camp'
  | 'stone_quarry'
  | 'workshop'
  | 'cooking_hearth'
  | 'watch_tower'
  | 'boss_hall'
  | 'bakery'
  | 'market'
  | 'tavern';

export interface BuildingDef {
  readonly kind: BuildingKind;
  readonly nameJa: string;
  readonly icon: string;
  readonly spriteId: string;
  readonly descriptionJa: string;
  readonly cost: Partial<ResourceBag>;
  readonly minRank: number;
  readonly radius: number;
  readonly scale: number;
  readonly maxCount: number;
  readonly crewCapBonus?: number;
  readonly ranchCapBonus?: number;
  readonly warmthRadius?: number;
  readonly passiveCoinsPerMin?: number;
}

export const BUILDING_DEFS: Record<BuildingKind, BuildingDef> = {
  campfire: {
    kind: 'campfire',
    nameJa: '焚き火',
    icon: '🔥',
    spriteId: 'env_campfire_prop',
    descriptionJa: '周囲を暖め料理が可能に！夜の寒さを防ぐ第一歩',
    cost: { wood: 4, stone: 2 },
    minRank: 1,
    radius: 30,
    scale: 1.0,
    maxCount: 6,
    warmthRadius: 210,
  },
  straw_hut: {
    kind: 'straw_hut',
    nameJa: 'ワラ小屋',
    icon: '⛺',
    spriteId: 'facility_straw_tent',
    descriptionJa: '仲間の上限+2！近くに立つと体力がゆっくり回復',
    cost: { wood: 8, stone: 3 },
    minRank: 1,
    radius: 44,
    scale: 1.05,
    maxCount: 6,
    crewCapBonus: 2,
    warmthRadius: 120,
  },
  farm_plot: {
    kind: 'farm_plot',
    nameJa: '農園の畑',
    icon: '🌾',
    spriteId: 'wilds_farm_sprout',
    descriptionJa: '小麦と野菜が自動で育つ！水やり＆農家仲間で収穫量UP',
    cost: { wood: 5, berries: 2 },
    minRank: 1,
    radius: 44,
    scale: 1.0,
    maxCount: 10,
  },
  ranch_pen: {
    kind: 'ranch_pen',
    nameJa: '動物牧場',
    icon: '🐄',
    spriteId: 'wilds_ranch_pen',
    descriptionJa: 'テイムした動物を飼育(+3頭)！肉・毛皮・木を定期生産',
    cost: { wood: 10, stone: 4 },
    minRank: 1,
    radius: 58,
    scale: 1.0,
    maxCount: 4,
    ranchCapBonus: 3,
  },
  wood_camp: {
    kind: 'wood_camp',
    nameJa: '木こり小屋',
    icon: '🪓',
    spriteId: 'facility_branch_camp',
    descriptionJa: 'きこり仲間の作業効率UP＆自動で木材を生産',
    cost: { wood: 10, stone: 5 },
    minRank: 1,
    radius: 48,
    scale: 1.02,
    maxCount: 3,
  },
  stone_quarry: {
    kind: 'stone_quarry',
    nameJa: '採石場',
    icon: '⛏️',
    spriteId: 'facility_stone_quarry',
    descriptionJa: '石材と鉄鉱石を安定供給する採掘拠点',
    cost: { wood: 12, stone: 8 },
    minRank: 1,
    radius: 50,
    scale: 1.02,
    maxCount: 3,
  },
  workshop: {
    kind: 'workshop',
    nameJa: '石の作業台',
    icon: '⚒️',
    spriteId: 'facility_stone_workshop',
    descriptionJa: '長槍・鉄ツールなど上位クラフトを解放！',
    cost: { wood: 12, stone: 10 },
    minRank: 1,
    radius: 48,
    scale: 1.02,
    maxCount: 2,
  },
  cooking_hearth: {
    kind: 'cooking_hearth',
    nameJa: '料理かまど',
    icon: '🍲',
    spriteId: 'facility_cooking_hearth',
    descriptionJa: '周囲を暖めつつ、定期的に手料理を自動補充！',
    cost: { wood: 10, stone: 10, raw_meat: 2 },
    minRank: 2,
    radius: 46,
    scale: 1.04,
    maxCount: 3,
    warmthRadius: 240,
  },
  watch_tower: {
    kind: 'watch_tower',
    nameJa: '見張りやぐら',
    icon: '🏹',
    spriteId: 'facility_watch_tower',
    descriptionJa: '夜のならず者や危険な獣を自動で迎撃する防衛塔',
    cost: { wood: 14, stone: 10 },
    minRank: 2,
    radius: 40,
    scale: 1.05,
    maxCount: 6,
  },
  boss_hall: {
    kind: 'boss_hall',
    nameJa: '親分の本拠地',
    icon: '🏯',
    spriteId: 'hq_era1',
    descriptionJa: '街の象徴！アップグレードすると街ランク＆親分の見た目が進化！',
    cost: { wood: 16, stone: 12 },
    minRank: 1,
    radius: 62,
    scale: 1.08,
    maxCount: 1,
    crewCapBonus: 2,
    warmthRadius: 190,
  },
  bakery: {
    kind: 'bakery',
    nameJa: '石窯パン屋',
    icon: '🥖',
    spriteId: 'facility_stone_bakery',
    descriptionJa: '小麦から手料理とギャング金貨を自動で生み出す！',
    cost: { wood: 16, stone: 16, wheat: 6 },
    minRank: 2,
    radius: 50,
    scale: 1.04,
    maxCount: 3,
    passiveCoinsPerMin: 24,
  },
  market: {
    kind: 'market',
    nameJa: '青空市場',
    icon: '🏪',
    spriteId: 'facility_agora_market',
    descriptionJa: '街の交易でギャング金貨をたっぷり稼ぐ繁華街の要',
    cost: { wood: 20, stone: 18, iron: 4 },
    minRank: 3,
    radius: 56,
    scale: 1.06,
    maxCount: 3,
    passiveCoinsPerMin: 48,
  },
  tavern: {
    kind: 'tavern',
    nameJa: 'ギャング酒場',
    icon: '🍻',
    spriteId: 'facility_medieval_tavern',
    descriptionJa: '仲間上限+3＆全仲間の作業速度+25%！街が一気に賑わう',
    cost: { wood: 24, stone: 20, iron: 6, coins: 30 },
    minRank: 3,
    radius: 58,
    scale: 1.08,
    maxCount: 2,
    crewCapBonus: 3,
    warmthRadius: 180,
    passiveCoinsPerMin: 36,
  },
};

export const BUILDING_ORDER: readonly BuildingKind[] = [
  'campfire',
  'straw_hut',
  'farm_plot',
  'ranch_pen',
  'wood_camp',
  'stone_quarry',
  'workshop',
  'boss_hall',
  'cooking_hearth',
  'watch_tower',
  'bakery',
  'market',
  'tavern',
];

export type CrewJob = 'lumberjack' | 'miner' | 'farmer' | 'rancher' | 'guard';

export interface CrewJobMeta {
  readonly job: CrewJob;
  readonly labelJa: string;
  readonly icon: string;
  readonly descJa: string;
}

export const CREW_JOBS: Record<CrewJob, CrewJobMeta> = {
  lumberjack: { job: 'lumberjack', labelJa: 'きこり', icon: '🪓', descJa: '周囲の木を伐採して木材を運ぶ' },
  miner: { job: 'miner', labelJa: '採掘', icon: '⛏️', descJa: '岩場から石材・鉄鉱石を採掘' },
  farmer: { job: 'farmer', labelJa: '農家', icon: '🌾', descJa: '畑の水やり＆小麦・野菜を自動収穫' },
  rancher: { job: 'rancher', labelJa: '牧場係', icon: '🐄', descJa: 'テイム動物を世話して牧場生産+50%' },
  guard: { job: 'guard', labelJa: '護衛', icon: '⚔️', descJa: '街を巡回しならず者や猛獣を撃退' },
};

export interface CrewRecruitTemplate {
  readonly id: string;
  readonly nameJa: string;
  readonly spriteBase: string;
  readonly eraEvolving: boolean;
  readonly defaultJob: CrewJob;
  readonly mealCost: number;
  readonly coinCost: number;
}

export const CREW_ROSTER: readonly CrewRecruitTemplate[] = [
  { id: 'pochi', nameJa: 'ポチ（相棒）', spriteBase: 'ally_pochi', eraEvolving: true, defaultJob: 'lumberjack', mealCost: 2, coinCost: 0 },
  { id: 'tama', nameJa: 'タマ（参謀）', spriteBase: 'ally_tama', eraEvolving: true, defaultJob: 'farmer', mealCost: 2, coinCost: 0 },
  { id: 'gori', nameJa: 'ゴリ（怪力）', spriteBase: 'ally_gori', eraEvolving: false, defaultJob: 'miner', mealCost: 3, coinCost: 0 },
  { id: 'kuro', nameJa: 'クロ（用心棒）', spriteBase: 'ally_kuro', eraEvolving: false, defaultJob: 'guard', mealCost: 3, coinCost: 10 },
  { id: 'boy', nameJa: 'ケンタ（開拓少年）', spriteBase: 'mob_kid_boy', eraEvolving: false, defaultJob: 'rancher', mealCost: 2, coinCost: 10 },
  { id: 'girl', nameJa: 'ハナ（農園娘）', spriteBase: 'mob_kid_girl', eraEvolving: false, defaultJob: 'farmer', mealCost: 2, coinCost: 15 },
  { id: 'woman', nameJa: 'ミサキ（職人姉貴）', spriteBase: 'mob_young_woman', eraEvolving: false, defaultJob: 'lumberjack', mealCost: 3, coinCost: 20 },
  { id: 'auntie', nameJa: 'トメさん（肝っ玉母ちゃん）', spriteBase: 'mob_auntie', eraEvolving: false, defaultJob: 'rancher', mealCost: 3, coinCost: 25 },
  { id: 'grandpa', nameJa: 'ゲン爺（ベテラン鉱夫）', spriteBase: 'mob_grandpa', eraEvolving: false, defaultJob: 'miner', mealCost: 3, coinCost: 30 },
  { id: 'grandma', nameJa: 'ウメ婆（知恵袋）', spriteBase: 'mob_grandma', eraEvolving: false, defaultJob: 'farmer', mealCost: 3, coinCost: 35 },
];

export interface SettlementRankDef {
  readonly rank: number;
  readonly titleJa: string;
  readonly bossSpriteId: string;
  readonly hqSpriteId: string;
  readonly upgradeCost: Partial<ResourceBag>;
}

export const SETTLEMENT_RANKS: readonly SettlementRankDef[] = [
  { rank: 1, titleJa: '放浪のサバイバー', bossSpriteId: 'boss_lv1', hqSpriteId: 'hq_era1', upgradeCost: {} },
  {
    rank: 2,
    titleJa: '開拓キャンプの頭',
    bossSpriteId: 'boss_lv2',
    hqSpriteId: 'hq_era2',
    upgradeCost: { wood: 18, stone: 12, meal: 2 },
  },
  {
    rank: 3,
    titleJa: '開拓村の村長',
    bossSpriteId: 'boss_lv3',
    hqSpriteId: 'hq_era3',
    upgradeCost: { wood: 28, stone: 22, wheat: 6, coins: 20 },
  },
  {
    rank: 4,
    titleJa: '賑わう町の親分',
    bossSpriteId: 'boss_lv4',
    hqSpriteId: 'hq_era4',
    upgradeCost: { wood: 40, stone: 32, iron: 10, coins: 60 },
  },
  {
    rank: 5,
    titleJa: '黒スーツの地方ドン',
    bossSpriteId: 'boss_lv5',
    hqSpriteId: 'hq_era5',
    upgradeCost: { wood: 55, stone: 45, iron: 18, coins: 130 },
  },
  {
    rank: 6,
    titleJa: '伝説のギャング王',
    bossSpriteId: 'boss_lv6',
    hqSpriteId: 'hq_era6',
    upgradeCost: { wood: 75, stone: 60, iron: 28, coins: 240 },
  },
];

export function hasResources(bag: Readonly<ResourceBag>, cost: Partial<ResourceBag>): boolean {
  for (const [k, v] of Object.entries(cost)) {
    if (typeof v === 'number' && v > 0 && bag[k as ResourceId] < v) {
      return false;
    }
  }
  return true;
}

export function spendResources(bag: ResourceBag, cost: Partial<ResourceBag>): boolean {
  if (!hasResources(bag, cost)) return false;
  for (const [k, v] of Object.entries(cost)) {
    if (typeof v === 'number' && v > 0) {
      bag[k as ResourceId] -= v;
    }
  }
  return true;
}

export function formatCostJa(cost: Partial<ResourceBag>): string {
  return Object.entries(cost)
    .filter(([, v]) => typeof v === 'number' && v > 0)
    .map(([k, v]) => `${RESOURCE_META[k as ResourceId].icon}${v}`)
    .join(' ');
}
