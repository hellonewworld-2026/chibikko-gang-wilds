import {
  ANIMAL_DEFS,
  BUILDING_DEFS,
  CRAFT_RECIPES,
  CREW_ROSTER,
  SETTLEMENT_RANKS,
  createEmptyBag,
  hasResources,
  spendResources,
  type BuildingKind,
  type CrewJob,
  type ResourceId,
} from '../data/catalog';
import type {
  AnimalEntity,
  BuildingEntity,
  CrewMember,
  EnemyEntity,
  ResourceNode,
  WildsInput,
  WildsSimCallbacks,
  WildsWorldState,
} from './types';
import {
  SPAWN_X,
  SPAWN_Y,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  generateInitialAnimals,
  generateInitialNodes,
  isNearWater,
  isPointInWater,
} from './worldGen';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function createWildsWorldState(): WildsWorldState {
  return {
    phase: 'title',
    worldWidth: WORLD_WIDTH,
    worldHeight: WORLD_HEIGHT,
    simTime: 0,
    dayNumber: 1,
    timeOfDay: 8.5, // Fresh bright morning
    settlementRank: 1,
    player: {
      x: SPAWN_X,
      y: SPAWN_Y,
      vx: 0,
      vy: 0,
      hp: 100,
      maxHp: 100,
      hunger: 92,
      thirst: 92,
      warmth: 85,
      stamina: 100,
      toolTier: 'hands',
      hasFurCoat: false,
      moveAngle: Math.PI * 0.5,
      facingVisual: 1,
      walkPhase: 0,
      swingAnim: 0,
      actionCooldown: 0,
      hitFlash: 0,
      invulnTimer: 0,
    },
    bag: createEmptyBag(),
    nodes: generateInitialNodes(),
    animals: generateInitialAnimals(),
    buildings: [], // Truly starts from NOTHING in the wilderness!
    crew: [],
    enemies: [],
    projectiles: [],
    popups: [],
    particles: [],
    nextId: 1,
    raidSpawnedNight: 0,
    toastText: null,
    toastTimer: 0,
    stats: {
      daysSurvived: 1,
      treesChopped: 0,
      stonesMined: 0,
      animalsHunted: 0,
      animalsTamed: 0,
      cropsHarvested: 0,
      mealsCooked: 0,
      raidersDefeated: 0,
    },
    placingBuilding: null,
  };
}

export function addPopup(
  state: WildsWorldState,
  x: number,
  y: number,
  text: string,
  color = '#fef08a'
): void {
  state.popups.push({
    id: state.nextId++,
    x,
    y,
    text,
    color,
    life: 0,
    maxLife: 1.35,
  });
}

export function addParticles(
  state: WildsWorldState,
  x: number,
  y: number,
  color: string,
  count = 6
): void {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (state.nextId % 7) * 0.2;
    const spd = 28 + ((i * 29) % 45);
    state.particles.push({
      x,
      y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd - 16,
      size: 2.5 + (i % 3),
      color,
      life: 0,
      maxLife: 0.45 + (i % 3) * 0.1,
    });
  }
}

export function showToast(state: WildsWorldState, text: string, duration = 2.8): void {
  state.toastText = text;
  state.toastTimer = duration;
}

export function getCrewCap(state: Readonly<WildsWorldState>): number {
  let cap = 1; // Can always recruit 1 starter buddy even before huts!
  for (const b of state.buildings) {
    cap += BUILDING_DEFS[b.kind].crewCapBonus ?? 0;
  }
  return Math.min(CREW_ROSTER.length, cap);
}

export function getRanchCap(state: Readonly<WildsWorldState>): number {
  let cap = 2; // Can keep up to 2 companion pets even before building a Ranch Pen
  for (const b of state.buildings) {
    cap += BUILDING_DEFS[b.kind].ranchCapBonus ?? 0;
  }
  return cap;
}

export function getTamedAnimals(state: Readonly<WildsWorldState>): AnimalEntity[] {
  return state.animals.filter((a) => a.alive && a.mode !== 'wild');
}

export function getPlayerHarvestPower(state: Readonly<WildsWorldState>): number {
  switch (state.player.toolTier) {
    case 'iron_gear':
      return 3;
    case 'wood_spear':
      return 2;
    case 'stone_tools':
      return 2;
    default:
      return 1;
  }
}

export function getPlayerAttackDamage(state: Readonly<WildsWorldState>): number {
  switch (state.player.toolTier) {
    case 'iron_gear':
      return 34;
    case 'wood_spear':
      return 25;
    case 'stone_tools':
      return 15;
    default:
      return 9;
  }
}

export function canPlaceBuildingAt(
  state: Readonly<WildsWorldState>,
  kind: BuildingKind,
  x: number,
  y: number
): { ok: boolean; reason?: string } {
  const def = BUILDING_DEFS[kind];
  if (state.settlementRank < def.minRank) {
    return { ok: false, reason: `街ランク${def.minRank}で解放されます` };
  }
  const existingCount = state.buildings.filter((b) => b.kind === kind).length;
  if (existingCount >= def.maxCount) {
    return { ok: false, reason: `${def.nameJa}は最大${def.maxCount}軒までです` };
  }
  if (!hasResources(state.bag, def.cost)) {
    return { ok: false, reason: '素材が足りません' };
  }
  if (x < 90 || x > state.worldWidth - 90 || y < 90 || y > state.worldHeight - 90) {
    return { ok: false, reason: 'マップ端には建てられません' };
  }
  if (isPointInWater(x, y)) {
    return { ok: false, reason: '水の上には建てられません' };
  }
  for (const b of state.buildings) {
    const minDist = def.radius + BUILDING_DEFS[b.kind].radius - 8;
    if (Math.hypot(b.x - x, b.y - y) < minDist) {
      return { ok: false, reason: '他の建物と近すぎます' };
    }
  }
  return { ok: true };
}

export function placeBuilding(
  state: WildsWorldState,
  kind: BuildingKind,
  x: number,
  y: number,
  cb?: WildsSimCallbacks
): { ok: boolean; reason?: string; building?: BuildingEntity } {
  const check = canPlaceBuildingAt(state, kind, x, y);
  if (!check.ok) {
    if (check.reason) showToast(state, `⚠️ ${check.reason}`, 2.0);
    return check;
  }
  const def = BUILDING_DEFS[kind];
  spendResources(state.bag, def.cost);

  // Clear overlapping wild resource nodes gently so building sits cleanly on cleared ground
  for (const n of state.nodes) {
    if (!n.depleted && Math.hypot(n.x - x, n.y - y) < def.radius + 26) {
      n.depleted = true;
      n.respawnTimer = 180;
    }
  }

  const building: BuildingEntity = {
    id: `bld_${state.nextId++}`,
    kind,
    x,
    y,
    hp: 120,
    maxHp: 120,
    growth: kind === 'farm_plot' ? 0.1 : 0,
    wateredTimer: 0,
    workTimer: 4,
    hitFlash: 0,
  };
  state.buildings.push(building);
  state.placingBuilding = null;

  addParticles(state, x, y, '#fde047', 10);
  addPopup(state, x, y - 28, `${def.icon} ${def.nameJa} 完成！`, '#4ade80');
  showToast(state, `${def.icon} 『${def.nameJa}』を建設しました！`, 2.6);
  cb?.onSfx?.('build');
  cb?.onSave?.(state);
  return { ok: true, building };
}

export function craftRecipe(
  state: WildsWorldState,
  recipeId: string,
  cb?: WildsSimCallbacks
): { ok: boolean; reason?: string } {
  const rec = CRAFT_RECIPES.find((r) => r.id === recipeId);
  if (!rec) return { ok: false, reason: 'レシピが見つかりません' };

  if (rec.requiresBuilding) {
    const hasBld =
      state.buildings.some((b) => b.kind === rec.requiresBuilding) ||
      (rec.requiresBuilding === 'campfire' &&
        state.buildings.some((b) => b.kind === 'cooking_hearth'));
    if (!hasBld) {
      const bName = BUILDING_DEFS[rec.requiresBuilding].nameJa;
      const reason = `先に『${bName}』を建てよう！`;
      showToast(state, `🔨 ${reason}`, 2.2);
      return { ok: false, reason };
    }
  }

  if (rec.givesFurCoat && state.player.hasFurCoat) {
    return { ok: false, reason: 'すでに毛皮コートを装備中！' };
  }

  if (!spendResources(state.bag, rec.cost)) {
    showToast(state, '⚠️ 素材が足りません', 1.8);
    return { ok: false, reason: '素材が足りません' };
  }

  if (rec.toolTier) {
    state.player.toolTier = rec.toolTier;
  }
  if (rec.givesFurCoat) {
    state.player.hasFurCoat = true;
    state.player.warmth = 100;
  }
  if (rec.output) {
    for (const [k, v] of Object.entries(rec.output)) {
      if (typeof v === 'number') {
        state.bag[k as ResourceId] += v;
        if (k === 'meal') state.stats.mealsCooked += v;
      }
    }
  }

  addParticles(state, state.player.x, state.player.y - 16, '#fbbf24', 8);
  addPopup(state, state.player.x, state.player.y - 42, `${rec.icon} ${rec.nameJa}！`, '#fef08a');
  showToast(state, `${rec.icon} 『${rec.nameJa}』を作成！`, 2.2);
  cb?.onSfx?.('build');
  cb?.onSave?.(state);
  return { ok: true };
}

export function eatQuickFood(state: WildsWorldState, cb?: WildsSimCallbacks): boolean {
  const p = state.player;
  if (state.bag.meal > 0) {
    state.bag.meal -= 1;
    p.hunger = clamp(p.hunger + 48, 0, 100);
    p.hp = clamp(p.hp + 28, 0, p.maxHp);
    p.warmth = clamp(p.warmth + 30, 0, 100);
    p.stamina = clamp(p.stamina + 35, 0, 100);
    addPopup(state, p.x, p.y - 42, '🍖 手料理！満腹＆体力回復', '#4ade80');
    cb?.onSfx?.('eat');
    return true;
  }
  if (state.bag.berries > 0) {
    state.bag.berries -= 1;
    p.hunger = clamp(p.hunger + 16, 0, 100);
    p.thirst = clamp(p.thirst + 10, 0, 100);
    p.hp = clamp(p.hp + 6, 0, p.maxHp);
    addPopup(state, p.x, p.y - 42, '🫐 ベリー補給！', '#f472b6');
    cb?.onSfx?.('eat');
    return true;
  }
  showToast(state, '🫐 食べるものがありません（ベリー採取・料理しよう）', 2.0);
  return false;
}

export function tryTameNearbyAnimal(state: WildsWorldState, cb?: WildsSimCallbacks): boolean {
  const p = state.player;
  if (getTamedAnimals(state).length >= getRanchCap(state)) {
    showToast(state, '🐄 飼育上限です！『動物牧場』を建てて枠を増やそう', 2.5);
    return false;
  }

  let best: AnimalEntity | null = null;
  let bestDist = 115;
  for (const a of state.animals) {
    if (!a.alive || a.mode !== 'wild') continue;
    const d = Math.hypot(a.x - p.x, a.y - p.y);
    if (d < bestDist) {
      bestDist = d;
      best = a;
    }
  }
  if (!best) {
    showToast(state, '🐾 テイムしたい野生動物の近くで押そう！', 2.0);
    return false;
  }

  const def = ANIMAL_DEFS[best.species];
  const useKibble = state.bag.kibble > 0;
  const canUseBerries = def.preferredFood === 'berries' && state.bag.berries >= 2;
  const canUseRawMeat = def.preferredFood === 'kibble' && state.bag.raw_meat >= 2;

  if (!useKibble && !canUseBerries && !canUseRawMeat) {
    const needLabel = def.preferredFood === 'kibble' ? '🥣テイム餌(または🥩生肉×2)' : '🫐ベリー×2(または🥣テイム餌)';
    showToast(state, `🐾 ${def.nameJa}のテイムには ${needLabel} が必要！`, 2.5);
    return false;
  }

  let gainPct = Math.ceil(100 / def.tameFeedsNeeded);
  if (useKibble) {
    state.bag.kibble -= 1;
    gainPct = Math.ceil(gainPct * 1.45);
  } else if (canUseBerries) {
    state.bag.berries -= 2;
  } else {
    state.bag.raw_meat -= 2;
    gainPct = Math.max(25, Math.floor(gainPct * 0.75));
  }

  // ARK bonus: weakened wild beast tames faster!
  if (best.hp < best.maxHp * 0.65) {
    gainPct = Math.ceil(gainPct * 1.35);
  }

  best.tameProgress = Math.min(100, best.tameProgress + gainPct);
  best.tameCooldown = 2.0;
  addParticles(state, best.x, best.y - 20, '#f472b6', 8);
  cb?.onSfx?.('tame');

  if (best.tameProgress >= 100) {
    const hasRanch = state.buildings.some((b) => b.kind === 'ranch_pen');
    best.mode = best.species === 'wolf' || !hasRanch ? 'follow' : 'ranch';
    best.hp = best.maxHp;
    const nick = def.nickPool[state.stats.animalsTamed % def.nickPool.length];
    best.nameJa = `${nick}（${def.nameJa}）`;
    state.stats.animalsTamed += 1;
    addPopup(state, best.x, best.y - 44, `❤️ ${nick} テイム成功！`, '#f43f5e');
    showToast(
      state,
      `🐾 ${best.nameJa} が仲間になった！（${best.mode === 'follow' ? '同行・護衛モード' : '牧場飼育モード'}）`,
      3.4
    );
    cb?.onSave?.(state);
  } else {
    addPopup(state, best.x, best.y - 38, `❤️ テイム ${best.tameProgress}%`, '#fb7185');
  }
  return true;
}

export function toggleAnimalMode(state: WildsWorldState, animalId: string): boolean {
  const a = state.animals.find((x) => x.id === animalId && x.alive && x.mode !== 'wild');
  if (!a) return false;
  a.mode = a.mode === 'follow' ? 'ranch' : 'follow';
  showToast(
    state,
    `🐾 ${a.nameJa} を「${a.mode === 'follow' ? '同行・護衛' : '牧場飼育'}」に切替`,
    2.0
  );
  return true;
}

export function recruitCrewMember(
  state: WildsWorldState,
  templateId: string,
  cb?: WildsSimCallbacks
): { ok: boolean; reason?: string } {
  const tpl = CREW_ROSTER.find((c) => c.id === templateId);
  if (!tpl) return { ok: false, reason: '仲間候補が見つかりません' };
  if (state.crew.some((c) => c.templateId === templateId)) {
    return { ok: false, reason: 'すでに仲間になっています' };
  }
  if (state.crew.length >= getCrewCap(state)) {
    const reason = '仲間上限です！『ワラ小屋』や『酒場』を建てよう';
    showToast(state, `⛺ ${reason}`, 2.4);
    return { ok: false, reason };
  }

  const cost: Partial<Record<ResourceId, number>> = {
    meal: tpl.mealCost,
    coins: tpl.coinCost,
  };
  if (!spendResources(state.bag, cost)) {
    const reason = `勧誘には 🍖手料理×${tpl.mealCost}${tpl.coinCost > 0 ? ` 🪙${tpl.coinCost}` : ''} が必要！`;
    showToast(state, `⚠️ ${reason}`, 2.4);
    return { ok: false, reason };
  }

  const anchor = state.buildings.find((b) => b.kind === 'boss_hall') ?? state.player;
  const ang = state.crew.length * 1.1;
  const member: CrewMember = {
    id: `crew_${state.nextId++}`,
    templateId: tpl.id,
    nameJa: tpl.nameJa,
    spriteBase: tpl.spriteBase,
    eraEvolving: tpl.eraEvolving,
    job: tpl.defaultJob,
    x: clamp(anchor.x + Math.cos(ang) * 72, 100, state.worldWidth - 100),
    y: clamp(anchor.y + Math.sin(ang) * 58, 100, state.worldHeight - 100),
    vx: 0,
    vy: 0,
    moveAngle: Math.PI * 0.5,
    facingVisual: 1,
    walkPhase: 0,
    swingAnim: 0,
    workCooldown: 0.8,
    stateLabel: '準備中',
    targetX: anchor.x,
    targetY: anchor.y,
  };
  state.crew.push(member);
  addParticles(state, member.x, member.y - 16, '#38bdf8', 10);
  addPopup(state, member.x, member.y - 42, `🤝 ${tpl.nameJa} 加入！`, '#38bdf8');
  showToast(state, `👥 ${tpl.nameJa} が開拓仲間になった！`, 2.8);
  cb?.onSfx?.('recruit');
  cb?.onSave?.(state);
  return { ok: true };
}

export function setCrewJob(state: WildsWorldState, crewId: string, job: CrewJob): boolean {
  const m = state.crew.find((c) => c.id === crewId);
  if (!m) return false;
  m.job = job;
  m.workCooldown = 0.2;
  return true;
}

export function upgradeSettlementRank(
  state: WildsWorldState,
  cb?: WildsSimCallbacks
): { ok: boolean; reason?: string } {
  if (state.settlementRank >= SETTLEMENT_RANKS.length) {
    return { ok: false, reason: 'すでに最高ランク『伝説のギャング王』です！' };
  }
  const hall = state.buildings.find((b) => b.kind === 'boss_hall');
  if (!hall) {
    const reason = '先に『親分の本拠地』を建てよう！';
    showToast(state, `🏯 ${reason}`, 2.4);
    return { ok: false, reason };
  }
  const nextDef = SETTLEMENT_RANKS[state.settlementRank];
  if (!spendResources(state.bag, nextDef.upgradeCost)) {
    showToast(state, '⚠️ ランクアップ素材が足りません', 2.0);
    return { ok: false, reason: '素材が足りません' };
  }
  state.settlementRank = nextDef.rank;
  state.player.maxHp += 15;
  state.player.hp = state.player.maxHp;
  addParticles(state, hall.x, hall.y - 30, '#fde047', 16);
  addPopup(state, hall.x, hall.y - 68, `👑 街ランク${nextDef.rank}『${nextDef.titleJa}』！`, '#fde047');
  showToast(
    state,
    `👑 成り上がり達成！『${nextDef.titleJa}』に昇格！親分＆本拠地が進化！`,
    4.0
  );
  cb?.onSfx?.('rankup');
  cb?.onSave?.(state);
  return { ok: true };
}

export function interactNearby(state: WildsWorldState, cb?: WildsSimCallbacks): boolean {
  const p = state.player;

  // 1. Harvest or water nearest Farm Plot within 86px
  for (const b of state.buildings) {
    if (b.kind !== 'farm_plot') continue;
    if (Math.hypot(b.x - p.x, b.y - p.y) > 88) continue;
    if (b.growth >= 1) {
      b.growth = 0.08;
      b.wateredTimer = 0;
      state.bag.wheat += 3;
      state.bag.veggie += 2;
      state.stats.cropsHarvested += 1;
      addParticles(state, b.x, b.y - 14, '#facc15', 8);
      addPopup(state, b.x, b.y - 34, '🌾+3 🥕+2 収穫！', '#facc15');
      cb?.onSfx?.('harvest');
      return true;
    }
    if (b.wateredTimer < 25) {
      b.wateredTimer = 40;
      addParticles(state, b.x, b.y - 10, '#38bdf8', 7);
      addPopup(state, b.x, b.y - 30, '💧 水やり！（成長2倍）', '#38bdf8');
      cb?.onSfx?.('drink');
      return true;
    }
  }

  // 2. Drink fresh water near the river / spring pond
  if (isNearWater(p.x, p.y, 72) && p.thirst < 96) {
    p.thirst = 100;
    addParticles(state, p.x, p.y - 10, '#38bdf8', 8);
    addPopup(state, p.x, p.y - 40, '💧 水分100%！', '#38bdf8');
    cb?.onSfx?.('drink');
    return true;
  }

  // 3. Rest / warm up at Hut or Boss Hall
  for (const b of state.buildings) {
    if ((b.kind === 'straw_hut' || b.kind === 'boss_hall') && Math.hypot(b.x - p.x, b.y - p.y) < 92) {
      p.hp = clamp(p.hp + 35, 0, p.maxHp);
      p.stamina = 100;
      p.warmth = 100;
      addPopup(state, p.x, p.y - 42, '⛺ 小屋で休憩！体力・体温回復', '#4ade80');
      cb?.onSfx?.('eat');
      return true;
    }
  }

  // 4. Fallback: trigger harvest/attack so E always feels responsive
  return performPlayerAction(state, cb);
}

export function performPlayerAction(state: WildsWorldState, cb?: WildsSimCallbacks): boolean {
  const p = state.player;
  if (p.actionCooldown > 0) return false;

  p.actionCooldown = 0.34;
  p.swingAnim = 1.0;
  p.stamina = Math.max(0, p.stamina - 4);

  const reach = p.toolTier === 'wood_spear' || p.toolTier === 'iron_gear' ? 96 : 78;
  const dmg = getPlayerAttackDamage(state);

  // 1. Prioritize nearest Raider enemy in range
  let hitEnemy: EnemyEntity | null = null;
  let bestEDist = reach;
  for (const e of state.enemies) {
    if (!e.alive) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < bestEDist) {
      bestEDist = d;
      hitEnemy = e;
    }
  }
  if (hitEnemy) {
    hitEnemy.hp -= dmg;
    hitEnemy.hitFlash = 0.18;
    p.facingVisual = hitEnemy.x >= p.x ? 1 : -1;
    addParticles(state, hitEnemy.x, hitEnemy.y - 20, '#f87171', 7);
    addPopup(state, hitEnemy.x, hitEnemy.y - 40, `-${dmg}`, '#fb923c');
    cb?.onSfx?.('hit');
    if (hitEnemy.hp <= 0) {
      killEnemy(state, hitEnemy);
    }
    return true;
  }

  // 2. Check nearest Resource Node in range
  let hitNode: ResourceNode | null = null;
  let bestNDist = reach;
  for (const n of state.nodes) {
    if (n.depleted) continue;
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d < bestNDist) {
      bestNDist = d;
      hitNode = n;
    }
  }
  if (hitNode) {
    const harvestMult = getPlayerHarvestPower(state);
    const nodeDmg = 11 * harvestMult;
    hitNode.hp -= nodeDmg;
    hitNode.hitFlash = 0.16;
    p.facingVisual = hitNode.x >= p.x ? 1 : -1;

    const isStone = hitNode.kind === 'stone' || hitNode.kind === 'iron';
    cb?.onSfx?.(isStone ? 'mine' : 'chop');
    addParticles(
      state,
      hitNode.x,
      hitNode.y - 18,
      hitNode.kind === 'berry_bush' ? '#f43f5e' : isStone ? '#cbd5e1' : '#d97706',
      5
    );

    if (hitNode.hp <= 0) {
      harvestNodeComplete(state, hitNode, harvestMult);
    }
    return true;
  }

  // 3. Hunt nearest Wild Animal in range (never hits tamed pets!)
  let hitAnimal: AnimalEntity | null = null;
  let bestADist = reach;
  for (const a of state.animals) {
    if (!a.alive || a.mode !== 'wild') continue;
    const d = Math.hypot(a.x - p.x, a.y - p.y);
    if (d < bestADist) {
      bestADist = d;
      hitAnimal = a;
    }
  }
  if (hitAnimal) {
    hitAnimal.hp -= dmg;
    hitAnimal.hitFlash = 0.2;
    p.facingVisual = hitAnimal.x >= p.x ? 1 : -1;
    addParticles(state, hitAnimal.x, hitAnimal.y - 18, '#fb7185', 6);
    addPopup(state, hitAnimal.x, hitAnimal.y - 38, `-${dmg}`, '#fda4af');
    cb?.onSfx?.('hit');
    if (hitAnimal.hp <= 0) {
      const def = ANIMAL_DEFS[hitAnimal.species];
      hitAnimal.alive = false;
      hitAnimal.respawnTimer = 65;
      state.bag.raw_meat += def.meatDrop;
      state.bag.fur += def.furDrop;
      state.stats.animalsHunted += 1;
      addPopup(
        state,
        hitAnimal.x,
        hitAnimal.y - 46,
        `🥩+${def.meatDrop} 🧶+${def.furDrop}`,
        '#fef08a'
      );
      cb?.onSfx?.('pickup');
    }
    return true;
  }

  return false;
}

function harvestNodeComplete(
  state: WildsWorldState,
  node: ResourceNode,
  mult: number
): void {
  node.depleted = true;
  node.respawnTimer = node.kind === 'branch' || node.kind === 'berry_bush' ? 42 : 70;
  const rabbitCompanion = state.animals.some(
    (a) => a.alive && a.mode === 'follow' && a.species === 'rabbit'
  );
  const bonus = rabbitCompanion ? 1 : 0;

  if (node.kind === 'branch') {
    const amt = 2 * mult + bonus;
    state.bag.wood += amt;
    state.stats.treesChopped += 1;
    addPopup(state, node.x, node.y - 30, `🪵+${amt}`, '#fde68a');
  } else if (node.kind === 'tree') {
    const amt = 4 * mult + bonus;
    state.bag.wood += amt;
    state.stats.treesChopped += 1;
    addPopup(state, node.x, node.y - 38, `🪵+${amt}`, '#fde68a');
  } else if (node.kind === 'berry_bush') {
    const amt = 3 + mult + bonus;
    state.bag.berries += amt;
    addPopup(state, node.x, node.y - 30, `🫐+${amt}`, '#f472b6');
  } else if (node.kind === 'stone') {
    const amt = 3 * mult + bonus;
    state.bag.stone += amt;
    state.stats.stonesMined += 1;
    addPopup(state, node.x, node.y - 34, `🪨+${amt}`, '#e2e8f0');
  } else if (node.kind === 'iron') {
    const ironAmt = 2 * mult;
    const stoneAmt = 2;
    state.bag.iron += ironAmt;
    state.bag.stone += stoneAmt;
    state.stats.stonesMined += 1;
    addPopup(state, node.x, node.y - 34, `⛏️鉄+${ironAmt} 🪨+${stoneAmt}`, '#93c5fd');
  }
}

function killEnemy(state: WildsWorldState, e: EnemyEntity): void {
  e.alive = false;
  state.stats.raidersDefeated += 1;
  const coinDrop = e.kind === 'boss' ? 45 : e.kind === 'thug' ? 14 : 8;
  state.bag.coins += coinDrop;
  if (e.kind === 'boss') {
    state.bag.iron += 4;
  }
  addParticles(state, e.x, e.y - 20, '#fde047', 12);
  addPopup(state, e.x, e.y - 44, `🪙+${coinDrop} 撃退！`, '#fde047');
}

export function stepWildsWorld(
  state: WildsWorldState,
  input: Readonly<WildsInput>,
  rawDt: number,
  cb?: WildsSimCallbacks
): void {
  const dt = Math.min(0.05, Math.max(0.001, rawDt));
  state.simTime += dt;

  // Decay toast, popups, particles even on title screen so live backdrop breathes!
  if (state.toastTimer > 0) {
    state.toastTimer = Math.max(0, state.toastTimer - dt);
    if (state.toastTimer <= 0) state.toastText = null;
  }
  for (let i = state.popups.length - 1; i >= 0; i--) {
    const pop = state.popups[i];
    pop.life += dt;
    pop.y -= 26 * dt;
    if (pop.life >= pop.maxLife) state.popups.splice(i, 1);
  }
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.life += dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 80 * dt;
    if (pt.life >= pt.maxLife) state.particles.splice(i, 1);
  }

  // Gentle animal wander on title screen for living diorama backdrop
  if (state.phase !== 'playing') {
    stepAnimals(state, dt, false, cb);
    return;
  }

  // Advance day/night clock (~3.5 real minutes per full 24h day)
  const prevHour = state.timeOfDay;
  state.timeOfDay = (state.timeOfDay + dt * (24 / 210)) % 24;
  if (state.timeOfDay < prevHour) {
    state.dayNumber += 1;
    state.stats.daysSurvived = state.dayNumber;
    showToast(state, `☀️ ${state.dayNumber}日目の朝が来た！開拓を進めよう`, 3.0);
    cb?.onSave?.(state);
  }

  const p = state.player;
  p.actionCooldown = Math.max(0, p.actionCooldown - dt);
  p.swingAnim = Math.max(0, p.swingAnim - dt * 3.4);
  p.hitFlash = Math.max(0, p.hitFlash - dt);
  p.invulnTimer = Math.max(0, p.invulnTimer - dt);

  // Player Movement
  const mag = Math.hypot(input.moveX, input.moveY);
  const sprinting = input.sprint && p.stamina > 8 && mag > 0.1;
  const moveSpd = (sprinting ? 235 : 168) * (p.hunger < 15 ? 0.78 : 1);
  if (mag > 0.05) {
    const nx = input.moveX / Math.max(1, mag);
    const ny = input.moveY / Math.max(1, mag);
    p.vx = nx * moveSpd;
    p.vy = ny * moveSpd;
    const nextX = clamp(p.x + p.vx * dt, 55, state.worldWidth - 55);
    const nextY = clamp(p.y + p.vy * dt, 55, state.worldHeight - 55);
    if (!isPointInWater(nextX, p.y)) p.x = nextX;
    if (!isPointInWater(p.x, nextY)) p.y = nextY;

    p.moveAngle = Math.atan2(ny, nx);
    if (Math.abs(nx) > 0.08) {
      p.facingVisual += ((nx > 0 ? 1 : -1) - p.facingVisual) * Math.min(1, dt * 14);
    }
    p.walkPhase += dt * (sprinting ? 13 : 9.5);
    if (sprinting) p.stamina = Math.max(0, p.stamina - 18 * dt);
  } else {
    p.vx = 0;
    p.vy = 0;
    p.stamina = Math.min(100, p.stamina + 26 * dt);
  }

  // Trigger Actions
  if (input.eatPressed) eatQuickFood(state, cb);
  if (input.tamePressed) tryTameNearbyAnimal(state, cb);
  if (input.interactPressed) interactNearby(state, cb);
  if (input.actionPressed || (input.actionHeld && p.actionCooldown <= 0)) {
    performPlayerAction(state, cb);
  }

  // ARK Survival Vitals Tick (Fair & cozy-balanced!)
  p.hunger = Math.max(0, p.hunger - 0.36 * dt);
  p.thirst = Math.max(0, p.thirst - 0.45 * dt);

  const isNight = state.timeOfDay >= 19.5 || state.timeOfDay < 5.5;
  const nearHeat = state.buildings.some((b) => {
    const wr = BUILDING_DEFS[b.kind].warmthRadius ?? 0;
    return wr > 0 && Math.hypot(b.x - p.x, b.y - p.y) <= wr;
  });
  if (nearHeat) {
    p.warmth = Math.min(100, p.warmth + 22 * dt);
    if (p.hunger > 30 && p.thirst > 30) {
      p.hp = Math.min(p.maxHp, p.hp + 2.8 * dt);
    }
  } else if (isNight) {
    const coldRate = p.hasFurCoat ? 0.35 : 2.1;
    p.warmth = Math.max(0, p.warmth - coldRate * dt);
  } else {
    p.warmth = Math.min(100, p.warmth + 5 * dt);
  }

  // Gentle vital drain only if severely neglected
  if (p.hunger <= 0 || p.thirst <= 0 || p.warmth <= 0) {
    p.hp = Math.max(0, p.hp - 3.2 * dt);
  }
  if (p.hp <= 0) {
    rescuePlayer(state);
  }

  // Respawn depleted resource nodes & decay flashes
  for (const n of state.nodes) {
    if (n.hitFlash > 0) n.hitFlash = Math.max(0, n.hitFlash - dt);
    if (n.depleted) {
      n.respawnTimer -= dt;
      if (n.respawnTimer <= 0) {
        n.depleted = false;
        n.hp = n.maxHp;
      }
    }
  }

  // Step Buildings (Farm Growth, Passive Producers, Watchtower Defense!)
  stepBuildings(state, dt, cb);

  // Step Wildlife & Tamed Animals (Ranch Production + Companion Follow/Combat!)
  stepAnimals(state, dt, true, cb);

  // Step Working Crew AI (Lumberjack / Miner / Farmer / Rancher / Guard!)
  stepCrew(state, dt, cb);

  // Night Raider Spawner (starts Night 2 once player has >= 2 buildings!)
  if (
    isNight &&
    state.dayNumber >= 2 &&
    state.buildings.length >= 2 &&
    state.raidSpawnedNight < state.dayNumber
  ) {
    state.raidSpawnedNight = state.dayNumber;
    spawnNightRaiders(state);
  }

  // Step Projectiles & Enemies
  stepProjectiles(state, dt);
  stepEnemies(state, dt, cb);
}

function rescuePlayer(state: WildsWorldState): void {
  const p = state.player;
  const home =
    state.buildings.find((b) => b.kind === 'boss_hall') ??
    state.buildings.find((b) => b.kind === 'straw_hut') ??
    state.buildings.find((b) => b.kind === 'campfire');
  p.x = home ? home.x : SPAWN_X;
  p.y = home ? home.y + 42 : SPAWN_Y;
  p.hp = p.maxHp;
  p.hunger = Math.max(55, p.hunger);
  p.thirst = Math.max(55, p.thirst);
  p.warmth = 90;
  p.stamina = 100;
  p.invulnTimer = 2.0;
  showToast(state, '⛺ 拠点で目を覚ました！体力・体温が回復（無理は禁物！）', 3.4);
}

function stepBuildings(
  state: WildsWorldState,
  dt: number,
  cb?: WildsSimCallbacks
): void {
  const tavernCount = state.buildings.filter((b) => b.kind === 'tavern').length;
  const moraleMult = 1 + tavernCount * 0.25;

  for (const b of state.buildings) {
    if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);

    if (b.kind === 'farm_plot') {
      if (b.wateredTimer > 0) b.wateredTimer = Math.max(0, b.wateredTimer - dt);
      if (b.growth < 1) {
        const rate = (b.wateredTimer > 0 ? 1 / 18 : 1 / 36) * moraleMult;
        b.growth = Math.min(1, b.growth + rate * dt);
      }
      continue;
    }

    b.workTimer -= dt * moraleMult;
    if (b.workTimer > 0) continue;

    if (b.kind === 'watch_tower') {
      const target = findNearestHostile(state, b.x, b.y, 280);
      if (target) {
        b.workTimer = 1.15;
        state.projectiles.push({
          id: state.nextId++,
          x: b.x,
          y: b.y - 36,
          tx: target.x,
          ty: target.y - 16,
          damage: 18 + state.settlementRank * 4,
          speed: 440,
          targetEnemyId: target.id,
        });
        cb?.onSfx?.('arrow');
      } else {
        b.workTimer = 0.4;
      }
    } else if (b.kind === 'wood_camp') {
      b.workTimer = 16;
      state.bag.wood += 2;
      addPopup(state, b.x, b.y - 36, '🪵+2', '#fde68a');
    } else if (b.kind === 'stone_quarry') {
      b.workTimer = 18;
      state.bag.stone += 2;
      if (state.settlementRank >= 2) state.bag.iron += 1;
      addPopup(state, b.x, b.y - 36, state.settlementRank >= 2 ? '🪨+2 ⛏️+1' : '🪨+2', '#cbd5e1');
    } else if (b.kind === 'cooking_hearth') {
      b.workTimer = 26;
      state.bag.meal += 1;
      state.stats.mealsCooked += 1;
      addPopup(state, b.x, b.y - 36, '🍲+1', '#fb923c');
    } else if (b.kind === 'bakery') {
      b.workTimer = 20;
      if (state.bag.wheat >= 1) {
        state.bag.wheat -= 1;
        state.bag.meal += 1;
        state.bag.coins += 10;
        addPopup(state, b.x, b.y - 38, '🥖+1 🪙+10', '#fde047');
      } else {
        state.bag.coins += 5;
        addPopup(state, b.x, b.y - 38, '🪙+5', '#fde047');
      }
    } else if (b.kind === 'market') {
      b.workTimer = 15;
      const gain = 12 + state.crew.length * 2;
      state.bag.coins += gain;
      addPopup(state, b.x, b.y - 40, `🪙+${gain}`, '#fde047');
    } else if (b.kind === 'tavern') {
      b.workTimer = 18;
      const gain = 10 + state.crew.length * 2;
      state.bag.coins += gain;
      addPopup(state, b.x, b.y - 40, `🍻🪙+${gain}`, '#fde047');
    } else {
      b.workTimer = 10;
    }
  }
}

function stepAnimals(
  state: WildsWorldState,
  dt: number,
  allowCombat: boolean,
  cb?: WildsSimCallbacks
): void {
  const ranches = state.buildings.filter((b) => b.kind === 'ranch_pen');
  const rancherBoost = state.crew.some((c) => c.job === 'rancher') ? 1.5 : 1.0;

  for (const a of state.animals) {
    if (a.hitFlash > 0) a.hitFlash = Math.max(0, a.hitFlash - dt);
    if (a.swingAnim > 0) a.swingAnim = Math.max(0, a.swingAnim - dt * 3.5);
    if (a.attackCooldown > 0) a.attackCooldown = Math.max(0, a.attackCooldown - dt);
    if (a.tameCooldown > 0) a.tameCooldown = Math.max(0, a.tameCooldown - dt);

    if (!a.alive) {
      a.respawnTimer -= dt;
      if (a.respawnTimer <= 0 && a.mode === 'wild') {
        a.alive = true;
        a.hp = a.maxHp;
        a.x = a.homeX;
        a.y = a.homeY;
        a.tameProgress = 0;
      }
      continue;
    }

    const def = ANIMAL_DEFS[a.species];

    if (a.mode === 'follow') {
      // Companion follows Chibikko AND automatically fights nearby raiders!
      const hostile = allowCombat ? findNearestHostile(state, a.x, a.y, 240) : null;
      if (hostile && def.attackDamage > 0) {
        moveEntityToward(a, hostile.x, hostile.y, def.speed * 1.15, dt, state);
        if (Math.hypot(hostile.x - a.x, hostile.y - a.y) < 52 && a.attackCooldown <= 0) {
          a.attackCooldown = 0.95;
          a.swingAnim = 1;
          const dmg = Math.round(def.attackDamage * 1.2);
          hostile.hp -= dmg;
          hostile.hitFlash = 0.16;
          addPopup(state, hostile.x, hostile.y - 34, `🐾-${dmg}`, '#38bdf8');
          cb?.onSfx?.('hit');
          if (hostile.hp <= 0) killEnemy(state, hostile);
        }
      } else {
        const dp = Math.hypot(state.player.x - a.x, state.player.y - a.y);
        if (dp > 72) {
          moveEntityToward(a, state.player.x, state.player.y, Math.max(def.speed, 162), dt, state);
        } else {
          a.vx = 0;
          a.vy = 0;
        }
      }
    } else if (a.mode === 'ranch') {
      // Live happily around Ranch Pen (or Campfire/Boss Hall) & periodically produce ranch goods!
      const homeRanch =
        ranches.length > 0
          ? ranches[Math.abs(a.id.charCodeAt(a.id.length - 1)) % ranches.length]
          : state.buildings[0];
      const cx = homeRanch ? homeRanch.x : SPAWN_X;
      const cy = homeRanch ? homeRanch.y : SPAWN_Y;
      const distHome = Math.hypot(cx - a.x, cy - a.y);
      if (distHome > 110) {
        moveEntityToward(a, cx, cy, def.speed * 0.9, dt, state);
      } else {
        stepWander(a, def.speed * 0.4, dt, state);
      }
      if (allowCombat) {
        a.produceTimer -= dt * rancherBoost;
        if (a.produceTimer <= 0) {
          a.produceTimer = def.ranchIntervalSec;
          state.bag[def.ranchProduct] += def.ranchYield;
          const icon =
            def.ranchProduct === 'berries'
              ? '🫐'
              : def.ranchProduct === 'raw_meat'
              ? '🥩'
              : def.ranchProduct === 'fur'
              ? '🧶'
              : '🪵';
          addPopup(state, a.x, a.y - 36, `${icon}+${def.ranchYield}`, '#86efac');
        }
      }
    } else {
      // Wild animal AI
      const dp = Math.hypot(state.player.x - a.x, state.player.y - a.y);
      if (allowCombat && def.aggressive && dp < 200 && a.tameCooldown <= 0) {
        moveEntityToward(a, state.player.x, state.player.y, def.speed * 0.95, dt, state);
        if (dp < 44 && a.attackCooldown <= 0) {
          a.attackCooldown = 1.25;
          a.swingAnim = 1;
          damagePlayer(state, def.attackDamage, cb);
        }
      } else if (allowCombat && a.species === 'rabbit' && dp < 110 && a.tameProgress === 0 && a.hitFlash > 0) {
        const ang = Math.atan2(a.y - state.player.y, a.x - state.player.x);
        moveEntityToward(a, a.x + Math.cos(ang) * 90, a.y + Math.sin(ang) * 90, def.speed * 1.1, dt, state);
      } else {
        if (Math.hypot(a.homeX - a.x, a.homeY - a.y) > 220) {
          moveEntityToward(a, a.homeX, a.homeY, def.speed * 0.65, dt, state);
        } else {
          stepWander(a, def.speed * 0.45, dt, state);
        }
      }
    }
  }
}

function stepWander(
  a: AnimalEntity,
  speed: number,
  dt: number,
  state: Readonly<WildsWorldState>
): void {
  a.wanderTimer -= dt;
  if (a.wanderTimer <= 0) {
    a.wanderTimer = 1.8 + ((Math.floor(state.simTime * 10) + a.id.length * 3) % 3);
    a.wanderAngle = (a.wanderAngle + 1.35 + (state.simTime % 1.4)) % (Math.PI * 2);
  }
  const nx = clamp(a.x + Math.cos(a.wanderAngle) * speed * dt, 70, state.worldWidth - 70);
  const ny = clamp(a.y + Math.sin(a.wanderAngle) * speed * dt, 70, state.worldHeight - 70);
  if (!isPointInWater(nx, ny)) {
    a.x = nx;
    a.y = ny;
    a.moveAngle = a.wanderAngle;
    a.facingVisual = Math.cos(a.wanderAngle) >= 0 ? 1 : -1;
    a.walkPhase += dt * 6;
  } else {
    a.wanderAngle += Math.PI * 0.75;
  }
}

function moveEntityToward(
  ent: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    moveAngle: number;
    facingVisual: number;
    walkPhase: number;
  },
  tx: number,
  ty: number,
  speed: number,
  dt: number,
  state: Readonly<WildsWorldState>
): void {
  const dx = tx - ent.x;
  const dy = ty - ent.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) {
    ent.vx = 0;
    ent.vy = 0;
    return;
  }
  const nx = dx / d;
  const ny = dy / d;
  ent.vx = nx * speed;
  ent.vy = ny * speed;
  const nextX = clamp(ent.x + ent.vx * dt, 60, state.worldWidth - 60);
  const nextY = clamp(ent.y + ent.vy * dt, 60, state.worldHeight - 60);
  if (!isPointInWater(nextX, ent.y)) ent.x = nextX;
  if (!isPointInWater(ent.x, nextY)) ent.y = nextY;
  ent.moveAngle = Math.atan2(ny, nx);
  if (Math.abs(nx) > 0.08) ent.facingVisual = nx >= 0 ? 1 : -1;
  ent.walkPhase += dt * 8.5;
}

function stepCrew(
  state: WildsWorldState,
  dt: number,
  cb?: WildsSimCallbacks
): void {
  const tavernBoost = 1 + state.buildings.filter((b) => b.kind === 'tavern').length * 0.25;
  const woodCampBoost = state.buildings.some((b) => b.kind === 'wood_camp') ? 1.35 : 1.0;

  for (const m of state.crew) {
    if (m.swingAnim > 0) m.swingAnim = Math.max(0, m.swingAnim - dt * 3.5);
    if (m.workCooldown > 0) m.workCooldown = Math.max(0, m.workCooldown - dt * tavernBoost);

    if (m.job === 'guard') {
      const hostile = findNearestHostile(state, m.x, m.y, 440);
      if (hostile) {
        m.stateLabel = '迎撃中！';
        moveEntityToward(m, hostile.x, hostile.y, 142, dt, state);
        if (Math.hypot(hostile.x - m.x, hostile.y - m.y) < 54 && m.workCooldown <= 0) {
          m.workCooldown = 0.85;
          m.swingAnim = 1;
          const dmg = 16 + state.settlementRank * 3;
          hostile.hp -= dmg;
          hostile.hitFlash = 0.16;
          addPopup(state, hostile.x, hostile.y - 34, `⚔️-${dmg}`, '#60a5fa');
          cb?.onSfx?.('hit');
          if (hostile.hp <= 0) killEnemy(state, hostile);
        }
        continue;
      }
      // Patrol gently near Boss Hall or player
      const home = state.buildings.find((b) => b.kind === 'boss_hall') ?? state.player;
      const patrolAng = state.simTime * 0.45 + m.id.length;
      const px = home.x + Math.cos(patrolAng) * 115;
      const py = home.y + Math.sin(patrolAng) * 85;
      m.stateLabel = '巡回中';
      moveEntityToward(m, px, py, 82, dt, state);
    } else if (m.job === 'farmer') {
      const farms = state.buildings.filter((b) => b.kind === 'farm_plot');
      const ripe = farms.find((f) => f.growth >= 1);
      const dry = farms.find((f) => f.wateredTimer < 8);
      const target = ripe ?? dry ?? farms[0];
      if (target) {
        m.stateLabel = ripe ? '収穫中' : '水やり中';
        const d = Math.hypot(target.x - m.x, target.y - m.y);
        if (d > 54) {
          moveEntityToward(m, target.x, target.y, 118, dt, state);
        } else if (m.workCooldown <= 0) {
          m.workCooldown = 2.4;
          m.swingAnim = 1;
          if (target.growth >= 1) {
            target.growth = 0.08;
            target.wateredTimer = 35;
            state.bag.wheat += 3;
            state.bag.veggie += 2;
            state.stats.cropsHarvested += 1;
            addPopup(state, target.x, target.y - 34, '🌾+3 🥕+2', '#facc15');
          } else {
            target.wateredTimer = 42;
            addParticles(state, target.x, target.y - 10, '#38bdf8', 5);
          }
        }
      } else {
        m.stateLabel = '畑待ち';
        moveEntityToward(m, state.player.x - 65, state.player.y + 40, 88, dt, state);
      }
    } else if (m.job === 'rancher') {
      const ranch = state.buildings.find((b) => b.kind === 'ranch_pen') ?? state.buildings[0];
      if (ranch) {
        m.stateLabel = '動物世話中';
        const d = Math.hypot(ranch.x - m.x, ranch.y - m.y);
        if (d > 70) {
          moveEntityToward(m, ranch.x, ranch.y, 108, dt, state);
        } else if (m.workCooldown <= 0) {
          m.workCooldown = 14;
          m.swingAnim = 1;
          state.bag.raw_meat += 1;
          state.bag.fur += 1;
          addPopup(state, ranch.x, ranch.y - 38, '🥩+1 🧶+1', '#f472b6');
        }
      } else {
        m.stateLabel = '牧場待ち';
        moveEntityToward(m, state.player.x + 65, state.player.y + 40, 88, dt, state);
      }
    } else if (m.job === 'lumberjack' || m.job === 'miner') {
      const wantKinds = m.job === 'lumberjack' ? ['tree', 'branch'] : ['stone', 'iron'];
      let nearest: ResourceNode | null = null;
      let bestD = Infinity;
      for (const n of state.nodes) {
        if (n.depleted || !wantKinds.includes(n.kind)) continue;
        const d = Math.hypot(n.x - m.x, n.y - m.y);
        if (d < bestD) {
          bestD = d;
          nearest = n;
        }
      }
      if (nearest) {
        m.stateLabel = m.job === 'lumberjack' ? '伐採中' : '採掘中';
        if (bestD > 52) {
          moveEntityToward(m, nearest.x, nearest.y, 118, dt, state);
        } else if (m.workCooldown <= 0) {
          m.workCooldown = m.job === 'lumberjack' ? 4.8 / woodCampBoost : 5.4;
          m.swingAnim = 1;
          if (m.job === 'lumberjack') {
            state.bag.wood += 2;
            addPopup(state, nearest.x, nearest.y - 30, '🪵+2', '#fde68a');
          } else {
            state.bag.stone += 2;
            if (nearest.kind === 'iron') state.bag.iron += 1;
            addPopup(
              state,
              nearest.x,
              nearest.y - 30,
              nearest.kind === 'iron' ? '🪨+2 ⛏️+1' : '🪨+2',
              '#cbd5e1'
            );
          }
        }
      }
    }
  }
}

function spawnNightRaiders(state: WildsWorldState): void {
  const count = Math.min(5, 1 + Math.floor(state.settlementRank * 0.8));
  const anchor = state.buildings.find((b) => b.kind === 'boss_hall') ?? state.player;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + 0.5;
    const rx = clamp(anchor.x + Math.cos(ang) * 460, 80, state.worldWidth - 80);
    const ry = clamp(anchor.y + Math.sin(ang) * 380, 80, state.worldHeight - 80);
    const isBoss = i === 0 && state.dayNumber >= 4 && state.dayNumber % 2 === 0;
    const isThug = !isBoss && i % 2 === 1;
    state.enemies.push({
      id: `raider_${state.nextId++}`,
      kind: isBoss ? 'boss' : isThug ? 'thug' : 'punk',
      nameJa: isBoss ? 'ライバル親分' : isThug ? '荒くれならず者' : '夜襲チンピラ',
      spriteBase: isBoss ? 'enemy_rival_boss' : isThug ? 'enemy_elite_thug' : 'enemy_punk_boy',
      x: rx,
      y: ry,
      hp: isBoss ? 140 : isThug ? 72 : 44,
      maxHp: isBoss ? 140 : isThug ? 72 : 44,
      damage: isBoss ? 16 : isThug ? 11 : 7,
      speed: isBoss ? 86 : 102,
      attackCooldown: 0.6,
      moveAngle: Math.PI * 0.5,
      facingVisual: 1,
      walkPhase: 0,
      swingAnim: 0,
      hitFlash: 0,
      alive: true,
    });
  }
  showToast(state, '🌙 夜のならず者が街を狙って接近中！見張り台と仲間で迎撃せよ！', 3.4);
}

function findNearestHostile(
  state: Readonly<WildsWorldState>,
  x: number,
  y: number,
  maxRange: number
): EnemyEntity | null {
  let best: EnemyEntity | null = null;
  let bestD = maxRange;
  for (const e of state.enemies) {
    if (!e.alive) continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

function stepProjectiles(state: WildsWorldState, dt: number): void {
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const pr = state.projectiles[i];
    const target = state.enemies.find((e) => e.id === pr.targetEnemyId && e.alive);
    if (target) {
      pr.tx = target.x;
      pr.ty = target.y - 16;
    }
    const dx = pr.tx - pr.x;
    const dy = pr.ty - pr.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= pr.speed * dt + 10) {
      if (target) {
        target.hp -= pr.damage;
        target.hitFlash = 0.16;
        addPopup(state, target.x, target.y - 34, `🏹-${pr.damage}`, '#fde047');
        if (target.hp <= 0) killEnemy(state, target);
      }
      state.projectiles.splice(i, 1);
    } else {
      pr.x += (dx / dist) * pr.speed * dt;
      pr.y += (dy / dist) * pr.speed * dt;
    }
  }
}

function stepEnemies(
  state: WildsWorldState,
  dt: number,
  cb?: WildsSimCallbacks
): void {
  const p = state.player;
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    if (!e.alive) {
      state.enemies.splice(i, 1);
      continue;
    }
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (e.swingAnim > 0) e.swingAnim = Math.max(0, e.swingAnim - dt * 3.5);
    if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - dt);

    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy);
    if (d > 48) {
      const nx = dx / d;
      const ny = dy / d;
      e.x = clamp(e.x + nx * e.speed * dt, 50, state.worldWidth - 50);
      e.y = clamp(e.y + ny * e.speed * dt, 50, state.worldHeight - 50);
      e.moveAngle = Math.atan2(ny, nx);
      e.facingVisual = nx >= 0 ? 1 : -1;
      e.walkPhase += dt * 8.5;
    } else if (e.attackCooldown <= 0) {
      e.attackCooldown = 1.25;
      e.swingAnim = 1;
      damagePlayer(state, e.damage, cb);
    }
  }
}

function damagePlayer(
  state: WildsWorldState,
  amount: number,
  cb?: WildsSimCallbacks
): void {
  const p = state.player;
  if (p.invulnTimer > 0) return;
  p.hp = Math.max(0, p.hp - amount);
  p.hitFlash = 0.25;
  p.invulnTimer = 0.55;
  addPopup(state, p.x, p.y - 42, `-${amount}`, '#ef4444');
  cb?.onSfx?.('hurt');
}

export function getNextGoalHint(state: Readonly<WildsWorldState>): string {
  if (!state.buildings.some((b) => b.kind === 'campfire')) {
    return '① 木(🪵4)と石(🪨2)を集めて『🔥焚き火』を建てよう [B]';
  }
  if (!state.buildings.some((b) => b.kind === 'straw_hut')) {
    return '② 『⛺ワラ小屋』を建てて拠点＆仲間の住居を作ろう';
  }
  if (!state.buildings.some((b) => b.kind === 'farm_plot')) {
    return '③ 『🌾農園の畑』を作って農業を始めよう！';
  }
  if (state.stats.animalsTamed === 0) {
    return '④ 野生動物に近づき [T] / 🐾 でテイムしよう（牧場も建設！）';
  }
  if (state.crew.length === 0) {
    return '⑤ 焚き火で手料理を作り [G] で開拓仲間を勧誘しよう！';
  }
  if (!state.buildings.some((b) => b.kind === 'boss_hall')) {
    return '⑥ 『🏯親分の本拠地』を建てて街づくり本格始動！';
  }
  if (state.settlementRank < 6) {
    const nextRank = SETTLEMENT_RANKS[state.settlementRank];
    return `⑦ 本拠地を昇格させて『${nextRank.titleJa}』(Rank ${nextRank.rank})を目指そう！`;
  }
  return '👑 伝説のギャング王達成！自由な開拓ライフ＆大都市づくりを楽しもう';
}
