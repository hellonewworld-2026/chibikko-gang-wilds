import { createEmptyBag, type BuildingKind, type CrewJob, type ResourceBag, type ToolTierId } from '../data/catalog';
import type { AnimalMode, WildsWorldState } from '../sim/types';

export const SAVE_KEY = 'chibikko_wilds_25d_save_v1';

export interface WildsSavePayload {
  version: 1;
  dayNumber: number;
  timeOfDay: number;
  settlementRank: number;
  player: {
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    hunger: number;
    thirst: number;
    warmth: number;
    toolTier: ToolTierId;
    hasFurCoat: boolean;
  };
  bag: ResourceBag;
  buildings: Array<{
    id: string;
    kind: BuildingKind;
    x: number;
    y: number;
    growth: number;
    wateredTimer: number;
  }>;
  crew: Array<{
    id: string;
    templateId: string;
    nameJa: string;
    spriteBase: string;
    eraEvolving: boolean;
    job: CrewJob;
    x: number;
    y: number;
  }>;
  tamedAnimals: Array<{
    id: string;
    species: WildsWorldState['animals'][number]['species'];
    nameJa: string;
    mode: AnimalMode;
    x: number;
    y: number;
  }>;
  stats: WildsWorldState['stats'];
}

export function serializeWildsState(state: Readonly<WildsWorldState>): WildsSavePayload {
  return {
    version: 1,
    dayNumber: state.dayNumber,
    timeOfDay: state.timeOfDay,
    settlementRank: state.settlementRank,
    player: {
      x: state.player.x,
      y: state.player.y,
      hp: state.player.hp,
      maxHp: state.player.maxHp,
      hunger: state.player.hunger,
      thirst: state.player.thirst,
      warmth: state.player.warmth,
      toolTier: state.player.toolTier,
      hasFurCoat: state.player.hasFurCoat,
    },
    bag: { ...state.bag },
    buildings: state.buildings.map((b) => ({
      id: b.id,
      kind: b.kind,
      x: b.x,
      y: b.y,
      growth: b.growth,
      wateredTimer: b.wateredTimer,
    })),
    crew: state.crew.map((c) => ({
      id: c.id,
      templateId: c.templateId,
      nameJa: c.nameJa,
      spriteBase: c.spriteBase,
      eraEvolving: c.eraEvolving,
      job: c.job,
      x: c.x,
      y: c.y,
    })),
    tamedAnimals: state.animals
      .filter((a) => a.alive && a.mode !== 'wild')
      .map((a) => ({
        id: a.id,
        species: a.species,
        nameJa: a.nameJa,
        mode: a.mode,
        x: a.x,
        y: a.y,
      })),
    stats: { ...state.stats },
  };
}

export function hydrateWildsState(state: WildsWorldState, save: WildsSavePayload): void {
  if (!save || save.version !== 1) return;
  state.dayNumber = Math.max(1, save.dayNumber || 1);
  state.timeOfDay = Number.isFinite(save.timeOfDay) ? save.timeOfDay % 24 : 8.5;
  state.settlementRank = Math.max(1, Math.min(6, save.settlementRank || 1));

  Object.assign(state.player, save.player);
  state.bag = { ...createEmptyBag(), ...save.bag };
  state.stats = { ...state.stats, ...save.stats };

  state.buildings = (save.buildings ?? []).map((b) => ({
    id: b.id,
    kind: b.kind,
    x: b.x,
    y: b.y,
    hp: 120,
    maxHp: 120,
    growth: b.growth ?? 0,
    wateredTimer: b.wateredTimer ?? 0,
    workTimer: 4,
    hitFlash: 0,
  }));

  state.crew = (save.crew ?? []).map((c) => ({
    id: c.id,
    templateId: c.templateId,
    nameJa: c.nameJa,
    spriteBase: c.spriteBase,
    eraEvolving: c.eraEvolving,
    job: c.job,
    x: c.x,
    y: c.y,
    vx: 0,
    vy: 0,
    moveAngle: Math.PI * 0.5,
    facingVisual: 1,
    walkPhase: 0,
    swingAnim: 0,
    workCooldown: 1,
    stateLabel: '稼働中',
    targetX: c.x,
    targetY: c.y,
  }));

  // Restore tamed animals cleanly into the animals array
  for (const ta of save.tamedAnimals ?? []) {
    const existing = state.animals.find((a) => a.id === ta.id);
    if (existing) {
      existing.nameJa = ta.nameJa;
      existing.mode = ta.mode;
      existing.tameProgress = 100;
      existing.x = ta.x;
      existing.y = ta.y;
    }
  }
}

export function writeWildsSave(payload: WildsSavePayload): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    }
  } catch {
    // ignore quota errors
  }
}

export function readWildsSave(): WildsSavePayload | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WildsSavePayload;
    if (parsed && parsed.version === 1) return parsed;
  } catch {
    // ignore corrupt save
  }
  return null;
}
