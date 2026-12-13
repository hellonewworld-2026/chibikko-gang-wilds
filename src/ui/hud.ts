import { BUILDING_DEFS, SETTLEMENT_RANKS } from '../data/catalog';
import type { WildsWorldState } from '../sim/types';
import { getNextGoalHint } from '../sim/world';
import { isNearWater, POND_CENTER_X, POND_CENTER_Y } from '../sim/worldGen';

export interface WildsHudElements {
  rankBadge: HTMLElement;
  clockBadge: HTMLElement;
  vHp: HTMLElement;
  vHunger: HTMLElement;
  vThirst: HTMLElement;
  vWarmth: HTMLElement;
  goalPill: HTMLElement;
  toastBanner: HTMLElement;
  placementBanner: HTMLElement;
  placementLabel: HTMLElement;
  resStrip: HTMLElement;
  promptPill: HTMLElement;
  minimapCanvas: HTMLCanvasElement;
}

export function queryWildsHud(): WildsHudElements {
  return {
    rankBadge: document.getElementById('hud-rank')!,
    clockBadge: document.getElementById('hud-clock')!,
    vHp: document.getElementById('v-hp')!,
    vHunger: document.getElementById('v-hunger')!,
    vThirst: document.getElementById('v-thirst')!,
    vWarmth: document.getElementById('v-warmth')!,
    goalPill: document.getElementById('hud-goal')!,
    toastBanner: document.getElementById('toast-banner')!,
    placementBanner: document.getElementById('placement-banner')!,
    placementLabel: document.getElementById('placement-label')!,
    resStrip: document.getElementById('hud-res-strip')!,
    promptPill: document.getElementById('context-prompt')!,
    minimapCanvas: document.getElementById('minimap-canvas') as HTMLCanvasElement,
  };
}

let lastResSig = '';
let lastGoal = '';

export function syncWildsHud(hud: WildsHudElements, state: Readonly<WildsWorldState>): void {
  const rankDef =
    SETTLEMENT_RANKS[Math.min(SETTLEMENT_RANKS.length - 1, state.settlementRank - 1)];
  hud.rankBadge.textContent = `👑 Rank${rankDef.rank} ${rankDef.titleJa}`;

  const h = Math.floor(state.timeOfDay);
  const m = Math.floor((state.timeOfDay - h) * 60);
  const isNight = state.timeOfDay >= 19.5 || state.timeOfDay < 5.5;
  const isDusk = (state.timeOfDay >= 17 && state.timeOfDay < 19.5) || (state.timeOfDay >= 5.5 && state.timeOfDay < 7);
  const skyIcon = isNight ? '🌙' : isDusk ? '🌅' : '☀️';
  hud.clockBadge.textContent = `Day ${state.dayNumber} ${skyIcon} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

  const p = state.player;
  hud.vHp.style.width = `${Math.round((p.hp / Math.max(1, p.maxHp)) * 100)}%`;
  hud.vHunger.style.width = `${Math.round(p.hunger)}%`;
  hud.vThirst.style.width = `${Math.round(p.thirst)}%`;
  hud.vWarmth.style.width = `${Math.round(p.warmth)}%`;

  const goal = getNextGoalHint(state);
  if (goal !== lastGoal) {
    lastGoal = goal;
    hud.goalPill.textContent = goal;
  }

  if (state.toastText && state.toastTimer > 0) {
    hud.toastBanner.textContent = state.toastText;
    hud.toastBanner.classList.remove('hidden');
  } else {
    hud.toastBanner.classList.add('hidden');
  }

  if (state.placingBuilding) {
    hud.placementLabel.textContent = `🔨 ${BUILDING_DEFS[state.placingBuilding].nameJa} 建設中`;
    hud.placementBanner.classList.remove('hidden');
  } else {
    hud.placementBanner.classList.add('hidden');
  }

  const b = state.bag;
  const resSig = `${b.wood}|${b.stone}|${b.berries}|${b.raw_meat}|${b.wheat}|${b.iron}|${b.meal}|${b.coins}`;
  if (resSig !== lastResSig) {
    lastResSig = resSig;
    const chips: string[] = [
      `🪵 ${b.wood}`,
      `🪨 ${b.stone}`,
      `🫐 ${b.berries}`,
      `🥩 ${b.raw_meat}`,
      `🌾 ${b.wheat}`,
      `🍖 ${b.meal}`,
    ];
    if (b.iron > 0) chips.push(`⛏️ ${b.iron}`);
    if (b.coins > 0) chips.push(`🪙 ${b.coins}`);
    hud.resStrip.innerHTML = chips.map((c) => `<span class="res-chip">${c}</span>`).join('');
  }

  const prompt = resolveContextPrompt(state);
  if (prompt) {
    hud.promptPill.textContent = prompt;
    hud.promptPill.classList.remove('hidden');
  } else {
    hud.promptPill.classList.add('hidden');
  }

  drawMinimap(hud.minimapCanvas, state);
}

function resolveContextPrompt(state: Readonly<WildsWorldState>): string | null {
  if (state.placingBuilding) {
    return 'マップをクリック（または上部ボタン）で建設 ／ 右クリックで中止';
  }
  const p = state.player;
  for (const b of state.buildings) {
    if (b.kind === 'farm_plot' && Math.hypot(b.x - p.x, b.y - p.y) < 88) {
      return b.growth >= 1 ? '[E] 🌾 畑の作物を収穫！' : '[E] 💧 畑に水やり（成長2倍）';
    }
  }
  for (const a of state.animals) {
    if (a.alive && a.mode === 'wild' && Math.hypot(a.x - p.x, a.y - p.y) < 105) {
      return `[T] 🐾 ${a.nameJa}を餌でテイム ／ [Space] 狩猟`;
    }
  }
  if (isNearWater(p.x, p.y, 72) && p.thirst < 95) {
    return '[E] 💧 澄んだ泉で水を飲む';
  }
  for (const b of state.buildings) {
    if ((b.kind === 'straw_hut' || b.kind === 'boss_hall') && Math.hypot(b.x - p.x, b.y - p.y) < 92) {
      return `[E] ⛺ ${BUILDING_DEFS[b.kind].nameJa}で休憩（体力・体温回復）`;
    }
  }
  return null;
}

function drawMinimap(canvas: HTMLCanvasElement, state: Readonly<WildsWorldState>): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const r = w * 0.5 - 2;

  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = '#3f7a44';
  ctx.fillRect(0, 0, w, h);

  // Highland & forest hints
  ctx.fillStyle = 'rgba(138, 144, 140, 0.55)';
  ctx.fillRect(0, 0, w, h * 0.3);
  ctx.fillStyle = 'rgba(26, 76, 38, 0.52)';
  ctx.fillRect(0, h * 0.25, w * 0.34, h * 0.55);

  const sx = w / state.worldWidth;
  const sy = h / state.worldHeight;

  // River & spring pond
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(0, 1345 * sy, w, 6);
  ctx.beginPath();
  ctx.ellipse(POND_CENTER_X * sx, POND_CENTER_Y * sy, 11, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Buildings (gold squares)
  for (const b of state.buildings) {
    ctx.fillStyle = b.kind === 'farm_plot' ? '#a3e635' : b.kind === 'boss_hall' ? '#f59e0b' : '#fde047';
    ctx.fillRect(b.x * sx - 2, b.y * sy - 2, 4, 4);
  }

  // Tamed animals (pink dots) & Crew (cyan dots)
  for (const a of state.animals) {
    if (!a.alive || a.mode === 'wild') continue;
    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.arc(a.x * sx, a.y * sy, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const c of state.crew) {
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(c.x * sx, c.y * sy, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Raiders (red dots)
  for (const e of state.enemies) {
    if (!e.alive) continue;
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(e.x * sx, e.y * sy, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Player Chibikko Boss
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(state.player.x * sx, state.player.y * sy, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.restore();

  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
}
