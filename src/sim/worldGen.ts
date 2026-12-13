import { ANIMAL_DEFS, type AnimalSpecies } from '../data/catalog';
import type { AnimalEntity, ResourceNode, ResourceNodeKind } from './types';

export const WORLD_WIDTH = 2400;
export const WORLD_HEIGHT = 2000;
export const SPAWN_X = 1200;
export const SPAWN_Y = 1020;

/** Center of the clear freshwater spring pond just south of the starter clearing */
export const POND_CENTER_X = 1200;
export const POND_CENTER_Y = 1365;
export const POND_RX = 250;
export const POND_RY = 115;

export function isPointInWater(x: number, y: number): boolean {
  // Natural meandering river stream flowing east-west across the southern valley + wider spring pond
  const riverCenterY = 1375 + Math.sin(x * 0.0042) * 55;
  const inRiver = Math.abs(y - riverCenterY) < 44;
  const dx = (x - POND_CENTER_X) / POND_RX;
  const dy = (y - POND_CENTER_Y) / POND_RY;
  const inPond = dx * dx + dy * dy < 0.88;
  return inRiver || inPond;
}

export function isNearWater(x: number, y: number, margin = 64): boolean {
  const riverCenterY = 1375 + Math.sin(x * 0.0042) * 55;
  if (Math.abs(y - riverCenterY) < 44 + margin) return true;
  const dx = (x - POND_CENTER_X) / (POND_RX + margin);
  const dy = (y - POND_CENTER_Y) / (POND_RY + margin);
  return dx * dx + dy * dy < 1.0;
}

export type WildZone = 'clearing' | 'forest' | 'highland' | 'riverbank' | 'wilds';

export function getZoneAt(x: number, y: number): WildZone {
  if (isNearWater(x, y, 50)) return 'riverbank';
  if (y < 640) return 'highland';
  if (x < 780) return 'forest';
  if (Math.hypot(x - SPAWN_X, y - SPAWN_Y) < 340) return 'clearing';
  return 'wilds';
}

export function getZoneLabelJa(zone: WildZone): string {
  switch (zone) {
    case 'clearing':
      return '始まりの開拓原野';
    case 'forest':
      return '西の大樹海';
    case 'highland':
      return '北の岩山・鉱脈';
    case 'riverbank':
      return '澄みわたる泉の岸辺';
    case 'wilds':
      return '東の荒野';
  }
}

export function generateInitialNodes(): ResourceNode[] {
  const nodes: ResourceNode[] = [];
  let seq = 1;
  let seed = 20261213;
  const rnd = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };

  const pushNode = (kind: ResourceNodeKind, x: number, y: number, scale = 1): void => {
    const hpMap: Record<ResourceNodeKind, number> = {
      branch: 20,
      berry_bush: 18,
      tree: 42,
      stone: 46,
      iron: 68,
    };
    nodes.push({
      id: `node_${seq++}`,
      kind,
      x,
      y,
      hp: hpMap[kind],
      maxHp: hpMap[kind],
      depleted: false,
      respawnTimer: 0,
      hitFlash: 0,
      scale,
      variant: seq % 3,
    });
  };

  // Curated starter resources right around the empty clearing so first 10 seconds feel magical!
  pushNode('branch', SPAWN_X - 115, SPAWN_Y - 55, 1.0);
  pushNode('branch', SPAWN_X + 125, SPAWN_Y - 40, 1.05);
  pushNode('berry_bush', SPAWN_X - 135, SPAWN_Y + 65, 1.0);
  pushNode('berry_bush', SPAWN_X + 140, SPAWN_Y + 70, 0.96);
  pushNode('stone', SPAWN_X + 165, SPAWN_Y - 125, 1.0);
  pushNode('stone', SPAWN_X - 165, SPAWN_Y - 130, 0.95);
  pushNode('tree', SPAWN_X - 245, SPAWN_Y - 80, 1.05);
  pushNode('tree', SPAWN_X + 255, SPAWN_Y - 60, 1.02);
  pushNode('branch', SPAWN_X + 75, SPAWN_Y + 135, 0.95);
  pushNode('berry_bush', SPAWN_X - 75, SPAWN_Y + 150, 1.0);

  // Scatter natural wilderness resources across biomes
  for (let i = 0; i < 165; i++) {
    const x = 110 + rnd() * (WORLD_WIDTH - 220);
    const y = 110 + rnd() * (WORLD_HEIGHT - 220);
    if (isPointInWater(x, y)) continue;
    // Keep immediate spawn circle open for player's first campfire & hut!
    if (Math.hypot(x - SPAWN_X, y - SPAWN_Y) < 165) continue;
    // Avoid overlapping existing nodes
    if (nodes.some((n) => Math.hypot(n.x - x, n.y - y) < 76)) continue;

    const zone = getZoneAt(x, y);
    let kind: ResourceNodeKind = 'tree';
    if (zone === 'highland') {
      kind = rnd() < 0.42 ? 'iron' : rnd() < 0.84 ? 'stone' : 'tree';
    } else if (zone === 'forest') {
      kind = rnd() < 0.58 ? 'tree' : rnd() < 0.8 ? 'branch' : 'berry_bush';
    } else if (zone === 'riverbank') {
      kind = rnd() < 0.5 ? 'berry_bush' : rnd() < 0.8 ? 'branch' : 'stone';
    } else if (zone === 'wilds') {
      kind = rnd() < 0.3 ? 'stone' : rnd() < 0.55 ? 'iron' : rnd() < 0.8 ? 'tree' : 'branch';
    } else {
      kind = rnd() < 0.35 ? 'branch' : rnd() < 0.65 ? 'berry_bush' : rnd() < 0.85 ? 'tree' : 'stone';
    }
    pushNode(kind, x, y, 0.9 + rnd() * 0.24);
  }

  return nodes;
}

export function generateInitialAnimals(): AnimalEntity[] {
  const animals: AnimalEntity[] = [];
  let seq = 1;

  const spawn = (species: AnimalSpecies, x: number, y: number): void => {
    const def = ANIMAL_DEFS[species];
    animals.push({
      id: `ani_${seq++}`,
      species,
      nameJa: def.nameJa,
      x,
      y,
      vx: 0,
      vy: 0,
      homeX: x,
      homeY: y,
      hp: def.maxHp,
      maxHp: def.maxHp,
      mode: 'wild',
      tameProgress: 0,
      tameCooldown: 0,
      produceTimer: def.ranchIntervalSec,
      attackCooldown: 0,
      wanderTimer: 1 + (seq % 4),
      wanderAngle: (seq * 1.3) % (Math.PI * 2),
      moveAngle: Math.PI * 0.5,
      facingVisual: 1,
      walkPhase: seq * 0.7,
      hitFlash: 0,
      swingAnim: 0,
      alive: true,
      respawnTimer: 0,
    });
  };

  // Gentle Rabbits right around the meadow clearing (first easy hunt or ARK berry tame!)
  spawn('rabbit', SPAWN_X - 210, SPAWN_Y + 95);
  spawn('rabbit', SPAWN_X + 215, SPAWN_Y + 90);
  spawn('rabbit', SPAWN_X - 300, SPAWN_Y - 170);
  spawn('rabbit', SPAWN_X + 320, SPAWN_Y - 190);
  spawn('rabbit', 760, 1180);
  spawn('rabbit', 1640, 1150);

  // Forest & Meadow Boars
  spawn('boar', 680, 960);
  spawn('boar', 580, 1180);
  spawn('boar', 1620, 860);
  spawn('boar', 1760, 1080);
  spawn('boar', 920, 740);

  // Fierce Silver Wolves in Northern Highland & Deep Forest
  spawn('wolf', 460, 720);
  spawn('wolf', 1020, 440);
  spawn('wolf', 1520, 480);
  spawn('wolf', 1940, 780);

  // Majestic Ancient Mammoths in Northern Highland!
  spawn('mammoth', 840, 340);
  spawn('mammoth', 1360, 320);
  spawn('mammoth', 1840, 420);

  return animals;
}
