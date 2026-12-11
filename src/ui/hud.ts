import type { ProjectedOverlay } from '../render/worldRenderer';
import { getEffectiveWeaponStats, getEquippedWeapon } from '../sim/fuse';
import type { WildsWorldState } from '../sim/types';
import { getNextObjectiveHint } from '../sim/world';
import { SKY_ISLANDS, WORLD_HALF_EXTENT } from '../world/terrain';

export interface WildsHudElements {
  heartsRow: HTMLElement;
  tempPill: HTMLElement;
  objectivePill: HTMLElement;
  buffsRow: HTMLElement;
  biomeBanner: HTMLElement;
  toastBanner: HTMLElement;
  promptPill: HTMLElement;
  weaponTitle: HTMLElement;
  weaponSub: HTMLElement;
  weaponDurBar: HTMLElement;
  batteryFill: HTMLElement;
  batteryText: HTMLElement;
  arrowsCount: HTMLElement;
  minimapCanvas: HTMLCanvasElement;
  staminaOverlay: HTMLElement;
  staminaCircle: SVGCircleElement;
  staminaBonusCircle: SVGCircleElement;
  lockOnReticle: HTMLElement;
  lockOnLabel: HTMLElement;
  popupLayer: HTMLElement;
  enemyBarsLayer: HTMLElement;
  btnLockOn: HTMLButtonElement;
  btnUltrahand: HTMLButtonElement;
  btnPower: HTMLButtonElement;
}

export function queryWildsHud(): WildsHudElements {
  return {
    heartsRow: document.getElementById('hud-hearts')!,
    tempPill: document.getElementById('hud-temp')!,
    objectivePill: document.getElementById('hud-objective')!,
    buffsRow: document.getElementById('hud-buffs')!,
    biomeBanner: document.getElementById('biome-banner')!,
    toastBanner: document.getElementById('toast-banner')!,
    promptPill: document.getElementById('context-prompt')!,
    weaponTitle: document.getElementById('hud-weapon-name')!,
    weaponSub: document.getElementById('hud-weapon-sub')!,
    weaponDurBar: document.getElementById('hud-weapon-dur')!,
    batteryFill: document.getElementById('hud-battery-fill')!,
    batteryText: document.getElementById('hud-battery-text')!,
    arrowsCount: document.getElementById('hud-arrows')!,
    minimapCanvas: document.getElementById('minimap-canvas') as HTMLCanvasElement,
    staminaOverlay: document.getElementById('stamina-wheel-wrap')!,
    staminaCircle: document.getElementById('stamina-fg-circle') as unknown as SVGCircleElement,
    staminaBonusCircle: document.getElementById('stamina-bonus-circle') as unknown as SVGCircleElement,
    lockOnReticle: document.getElementById('lockon-reticle')!,
    lockOnLabel: document.getElementById('lockon-label')!,
    popupLayer: document.getElementById('world-popup-layer')!,
    enemyBarsLayer: document.getElementById('enemy-bar-layer')!,
    btnLockOn: document.getElementById('qbtn-lockon') as HTMLButtonElement,
    btnUltrahand: document.getElementById('qbtn-ultrahand') as HTMLButtonElement,
    btnPower: document.getElementById('qbtn-power') as HTMLButtonElement,
  };
}

let lastHeartsSig = '';
let lastBuffsSig = '';
let lastObjectiveText = '';

export function syncWildsHud(
  hud: WildsHudElements,
  state: Readonly<WildsWorldState>,
  projected: ProjectedOverlay,
  cameraYaw: number
): void {
  const p = state.player;

  // 1. Hearts (each full heart = 4 quarters)
  const hSig = `${p.hpQuarters}/${p.maxHpQuarters}`;
  if (hSig !== lastHeartsSig) {
    lastHeartsSig = hSig;
    const totalHearts = Math.ceil(p.maxHpQuarters / 4);
    let html = '';
    for (let i = 0; i < totalHearts; i++) {
      const rem = Math.max(0, Math.min(4, p.hpQuarters - i * 4));
      if (rem === 4) html += '<span class="heart-icon h-full">❤️</span>';
      else if (rem >= 2) html += '<span class="heart-icon h-half">💔</span>';
      else if (rem === 1) html += '<span class="heart-icon h-low">🩹</span>';
      else html += '<span class="heart-icon h-empty">🖤</span>';
    }
    hud.heartsRow.innerHTML = html;
  }

  // 2. Temperature Gauge & Progressive Objective Hint
  const coldDanger = state.effectiveTempC <= -4;
  hud.tempPill.textContent = `${coldDanger ? '🥶' : state.effectiveTempC >= 20 ? '☀️' : '🌡️'} ${state.effectiveTempC}°C`;
  hud.tempPill.className = `hud-temp-pill${coldDanger ? ' temp-cold-danger' : ''}`;

  const objHint = getNextObjectiveHint(state);
  if (objHint !== lastObjectiveText) {
    lastObjectiveText = objHint;
    hud.objectivePill.textContent = objHint;
  }

  // 3. Buffs
  const bSig = `${Math.ceil(state.buffs.coldResist / 5)}|${Math.ceil(state.buffs.attackUp / 5)}|${Math.ceil(state.buffs.speedUp / 5)}`;
  if (bSig !== lastBuffsSig) {
    lastBuffsSig = bSig;
    const tags: string[] = [];
    if (state.buffs.coldResist > 0) tags.push(`<span class="buff-pill">🔥 耐寒 ${Math.ceil(state.buffs.coldResist)}s</span>`);
    if (state.buffs.attackUp > 0) tags.push(`<span class="buff-pill">⚔️ 攻撃UP ${Math.ceil(state.buffs.attackUp)}s</span>`);
    if (state.buffs.speedUp > 0) tags.push(`<span class="buff-pill">🍃 速度UP ${Math.ceil(state.buffs.speedUp)}s</span>`);
    hud.buffsRow.innerHTML = tags.join('');
  }

  // 4. Biome & Toast banners
  if (state.biomeBannerText && state.biomeBannerTimer > 0) {
    hud.biomeBanner.textContent = `― ${state.biomeBannerText} ―`;
    hud.biomeBanner.classList.remove('hidden');
  } else {
    hud.biomeBanner.classList.add('hidden');
  }

  if (state.toastText && state.toastTimer > 0) {
    hud.toastBanner.textContent = state.toastText;
    hud.toastBanner.classList.remove('hidden');
  } else {
    hud.toastBanner.classList.add('hidden');
  }

  // 5. Equipped Weapon & Battery
  const eq = getEquippedWeapon(state);
  const st = getEffectiveWeaponStats(eq);
  hud.weaponTitle.textContent = st.displayName;
  hud.weaponSub.textContent = `威力 ${st.attack}${eq?.fuseId ? ' ✨合体済' : ''}`;
  const durPct = eq ? Math.round((eq.durability / Math.max(1, eq.maxDurability)) * 100) : 100;
  hud.weaponDurBar.style.width = `${durPct}%`;
  hud.arrowsCount.textContent = `🏹 ${p.arrows}`;

  const batPct = Math.round((p.zonaiBattery / Math.max(1, p.maxZonaiBattery)) * 100);
  hud.batteryFill.style.width = `${batPct}%`;
  hud.batteryText.textContent = `🔋 ${batPct}%`;

  hud.btnLockOn.classList.toggle('btn-active-glow', p.lockOnEnemyId !== null);
  hud.btnUltrahand.classList.toggle('btn-active-glow', state.ultrahand.active);
  const nearCraft = state.contraptions.some(
    (c) => Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) < 7.5
  );
  hud.btnPower.classList.toggle('hidden', !nearCraft && !p.mountedContraptionId);

  // 6. Dynamic Context Prompt
  const prompt = resolveContextPrompt(state);
  if (prompt) {
    hud.promptPill.textContent = prompt;
    hud.promptPill.classList.remove('hidden');
  } else {
    hud.promptPill.classList.add('hidden');
  }

  // 7. Projected Stamina Wheel & Z-Targeting Lock-On Reticle
  if (projected.staminaScreen) {
    hud.staminaOverlay.classList.remove('hidden');
    hud.staminaOverlay.style.left = `${Math.round(projected.staminaScreen.x)}px`;
    hud.staminaOverlay.style.top = `${Math.round(projected.staminaScreen.y)}px`;
    const circum = 2 * Math.PI * 16;
    const frac = Math.max(0, Math.min(1, p.stamina / Math.max(1, p.maxStamina)));
    hud.staminaCircle.style.strokeDasharray = `${circum}`;
    hud.staminaCircle.style.strokeDashoffset = `${circum * (1 - frac)}`;
    hud.staminaCircle.style.stroke = p.staminaExhausted ? '#ef4444' : '#4ade80';

    const bonusFrac = Math.max(0, Math.min(1, p.bonusStamina / 60));
    hud.staminaBonusCircle.style.strokeDasharray = `${circum}`;
    hud.staminaBonusCircle.style.strokeDashoffset = `${circum * (1 - bonusFrac)}`;
    hud.staminaBonusCircle.style.opacity = p.bonusStamina > 0 ? '1' : '0';
  } else {
    hud.staminaOverlay.classList.add('hidden');
  }

  if (projected.lockOnScreen) {
    hud.lockOnReticle.classList.remove('hidden');
    hud.lockOnReticle.style.left = `${Math.round(projected.lockOnScreen.x)}px`;
    hud.lockOnReticle.style.top = `${Math.round(projected.lockOnScreen.y)}px`;
    hud.lockOnLabel.textContent = `🎯 ${projected.lockOnScreen.nameJa}`;
  } else {
    hud.lockOnReticle.classList.add('hidden');
  }

  // 8. Projected Popups & Enemy HP Bars
  hud.popupLayer.innerHTML = projected.popups
    .map(
      (pop) =>
        `<div class="world-popup" style="left:${pop.x.toFixed(0)}px;top:${pop.y.toFixed(0)}px;color:${pop.color};opacity:${pop.alpha.toFixed(2)}">${pop.text}</div>`
    )
    .join('');

  hud.enemyBarsLayer.innerHTML = projected.enemyBars
    .map(
      (eb) =>
        `<div class="enemy-hp-float${eb.isBoss ? ' enemy-boss-float' : ''}" style="left:${eb.x.toFixed(0)}px;top:${eb.y.toFixed(0)}px"><div class="ehp-name">${eb.nameJa}</div><div class="ehp-track"><div class="ehp-fill" style="width:${(eb.ratio * 100).toFixed(0)}%"></div></div></div>`
    )
    .join('');

  // 9. Circular Minimap (Zero ctx.filter)
  drawMinimap(hud.minimapCanvas, state, cameraYaw);
}

function resolveContextPrompt(state: Readonly<WildsWorldState>): string | null {
  const p = state.player;
  if (state.ultrahand.active) {
    if (state.ultrahand.snapTarget) return '[G] 🟢 ここへ連結接着！ / [R] 回転';
    if (state.ultrahand.holdingSource) return '[G] 離す・連結 / [R] 回転 / ホイール 距離';
    return '[G] パーツをつかむ / 終了';
  }
  if (p.mode === 'mounted') return '[E] 降りる / [F] 動力ON/OFF';
  if (p.mode === 'air') return '[Space] パラセールを開く！';
  if (p.mode === 'gliding') return '🪂 滑空中（上昇気流で急上昇 / [Space]で解除）';
  if (p.mode === 'climbing') return '🧗 崖登り中（[Space] ジャンプ登り）';

  for (const s of state.shrines) {
    if (!s.completed && Math.hypot(s.x - p.x, s.z - p.z) < 3.6 && Math.abs(s.y - p.y) < 3.0) {
      return `[E] ⛩️ ${s.nameJa} に祈る（ハート+1）`;
    }
  }
  for (const ch of state.chests) {
    if (!ch.opened && Math.hypot(ch.x - p.x, ch.z - p.z) < 3.2 && Math.abs(ch.y - p.y) < 3.0) {
      return `[E] 💎 ${ch.nameJa} を開ける`;
    }
  }
  for (const cf of state.campfires) {
    if (Math.hypot(cf.x - p.x, cf.z - p.z) < 3.5 && Math.abs(cf.y - p.y) < 2.8) {
      return cf.lit ? '[E] 🍳 料理する（焚き火鍋）' : '[E] 🔥 焚き火に点火（薪+火打石）';
    }
  }
  for (const c of state.contraptions) {
    if (Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) < 5.0) {
      return `[E] 🚙 ${c.nameJa} を操縦 / [F] 動力`;
    }
  }
  return null;
}

function drawMinimap(
  canvas: HTMLCanvasElement,
  state: Readonly<WildsWorldState>,
  cameraYaw: number
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const r = w * 0.5 - 3;

  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  // Quadrant background biomes
  ctx.fillStyle = '#0f2438';
  ctx.fillRect(0, 0, w, h);

  const mapScale = w / (WORLD_HALF_EXTENT * 2);
  const toMapX = (wx: number) => cx + wx * mapScale;
  const toMapY = (wz: number) => cy + wz * mapScale;

  // Biome tints
  ctx.fillStyle = 'rgba(74, 222, 128, 0.28)';
  ctx.fillRect(0, h * 0.4, w, h * 0.6);
  ctx.fillStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.fillRect(0, 0, w * 0.65, h * 0.4);
  ctx.fillStyle = 'rgba(217, 119, 6, 0.28)';
  ctx.fillRect(w * 0.6, h * 0.25, w * 0.4, h * 0.5);

  // Mirror Lake
  ctx.fillStyle = 'rgba(56, 189, 248, 0.65)';
  ctx.beginPath();
  ctx.arc(toMapX(0), toMapY(6), 6, 0, Math.PI * 2);
  ctx.fill();

  // Sky Islands rings
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.8)';
  ctx.lineWidth = 1.2;
  for (const isl of SKY_ISLANDS) {
    ctx.beginPath();
    ctx.arc(toMapX(isl.x), toMapY(isl.z), Math.max(2, isl.radius * mapScale), 0, Math.PI * 2);
    ctx.stroke();
  }

  // Shrines (cyan)
  for (const s of state.shrines) {
    ctx.fillStyle = s.completed ? '#38bdf8' : '#2dd4bf';
    ctx.beginPath();
    ctx.arc(toMapX(s.x), toMapY(s.z), 3.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Outposts (orange/red)
  for (const o of state.outposts) {
    ctx.fillStyle = o.cleared ? '#94a3b8' : '#f97316';
    ctx.fillRect(toMapX(o.x) - 2.5, toMapY(o.z) - 2.5, 5, 5);
  }

  // Sky Boss skull marker
  const boss = state.enemies.find((e) => e.kind === 'sky_boss' && e.state !== 'dead');
  if (boss) {
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(toMapX(boss.x), toMapY(boss.z), 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Player directional arrow
  const px = toMapX(state.player.x);
  const py = toMapY(state.player.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(-state.player.yaw);
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.moveTo(0, -5.5);
  ctx.lineTo(4, 4);
  ctx.lineTo(0, 2);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Subtle camera cone arc
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(-cameraYaw);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 14, -Math.PI * 0.75, -Math.PI * 0.25);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.restore();

  // Gold compass ring border
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#fef08a';
  ctx.font = '800 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', cx, 11);
}
