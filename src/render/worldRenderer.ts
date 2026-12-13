import type { SpriteAssetManager } from '../core/assets';
import {
  ANIMAL_DEFS,
  BUILDING_DEFS,
  CREW_JOBS,
  SETTLEMENT_RANKS,
  type BuildingKind,
} from '../data/catalog';
import type { BuildingEntity, ResourceNode, WildsWorldState } from '../sim/types';
import { canPlaceBuildingAt } from '../sim/world';
import { POND_CENTER_X, POND_CENTER_Y, POND_RX, POND_RY } from '../sim/worldGen';
import { buildWildernessGroundCanvas } from './groundCache';
import {
  drawAnimatedCharacterSprite,
  drawContactShadow,
  drawManagedSprite,
} from './spriteRenderer';

interface RenderableItem {
  readonly sortY: number;
  readonly draw: (ctx: CanvasRenderingContext2D) => void;
}

export class WorldRenderer25D {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly assets: SpriteAssetManager;
  private readonly groundCanvas: HTMLCanvasElement;

  private viewW = 1280;
  private viewH = 720;
  private dpr = 1;
  private zoom = 1;
  private camX = 1200;
  private camY = 1020;

  public constructor(canvas: HTMLCanvasElement, assets: SpriteAssetManager) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.assets = assets;
    this.groundCanvas = buildWildernessGroundCanvas();
  }

  public resize(width: number, height: number, dpr = 1): void {
    this.viewW = Math.max(2, width);
    this.viewH = Math.max(2, height);
    this.dpr = Math.min(2, Math.max(1, dpr));
    this.canvas.width = Math.round(this.viewW * this.dpr);
    this.canvas.height = Math.round(this.viewH * this.dpr);
    // Keep world scale comfortable on both wide desktop and compact mobile portrait!
    this.zoom = this.viewW < 640 ? 0.88 : 1.06;
  }

  public screenToWorld(screenX: number, screenY: number): { x: number; y: number } {
    const wx = (screenX - this.viewW * 0.5) / this.zoom + this.camX;
    const wy = (screenY - this.viewH * 0.5) / this.zoom + this.camY;
    return { x: wx, y: wy };
  }

  public render(
    state: Readonly<WildsWorldState>,
    pointerScreen: { x: number; y: number; hasPointer: boolean }
  ): void {
    const ctx = this.ctx;

    // Smooth camera tracking Chibikko Boss
    const targetCamX =
      state.phase === 'title'
        ? state.player.x + Math.sin(state.simTime * 0.32) * 38
        : state.player.x;
    const targetCamY =
      state.phase === 'title'
        ? state.player.y + 42 + Math.cos(state.simTime * 0.25) * 18
        : state.player.y;

    const halfW = (this.viewW * 0.5) / this.zoom;
    const halfH = (this.viewH * 0.5) / this.zoom;
    const clampedX = Math.max(halfW, Math.min(state.worldWidth - halfW, targetCamX));
    const clampedY = Math.max(halfH, Math.min(state.worldHeight - halfH, targetCamY));

    this.camX += (clampedX - this.camX) * 0.14;
    this.camY += (clampedY - this.camY) * 0.14;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.fillStyle = '#3b6b3a';
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // Camera transform
    ctx.save();
    ctx.translate(this.viewW * 0.5, this.viewH * 0.5);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.camX, -this.camY);

    const minVisX = this.camX - halfW - 140;
    const maxVisX = this.camX + halfW + 140;
    const minVisY = this.camY - halfH - 140;
    const maxVisY = this.camY + halfH + 140;

    // 1. Blit pre-rendered painterly ground
    ctx.drawImage(this.groundCanvas, 0, 0);

    // 2. Animated water shimmer ripples on spring pond & river
    this.drawAnimatedWaterRipples(ctx, state.simTime, minVisX, maxVisX);

    // 3. Organic cleared dirt courtyard pads under player-built buildings
    for (const b of state.buildings) {
      if (b.x < minVisX || b.x > maxVisX || b.y < minVisY || b.y > maxVisY) continue;
      if (b.kind === 'farm_plot') continue;
      const r = BUILDING_DEFS[b.kind].radius * 1.25;
      const g = ctx.createRadialGradient(b.x, b.y + 4, r * 0.2, b.x, b.y + 4, r);
      g.addColorStop(0, 'rgba(186, 152, 102, 0.52)');
      g.addColorStop(1, 'rgba(186, 152, 102, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y + 4, r, r * 0.68, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Collect Y-sorted 2.5D entities
    const items: RenderableItem[] = [];

    // Resource Nodes
    for (const n of state.nodes) {
      if (n.depleted) continue;
      if (n.x < minVisX || n.x > maxVisX || n.y < minVisY || n.y > maxVisY) continue;
      items.push({
        sortY: n.y,
        draw: (c) => this.drawResourceNode(c, n),
      });
    }

    // Buildings & Farm Plots
    for (const b of state.buildings) {
      if (b.x < minVisX || b.x > maxVisX || b.y < minVisY || b.y > maxVisY) continue;
      items.push({
        sortY: b.y,
        draw: (c) => this.drawBuilding(c, state, b),
      });
    }

    // Wild & Tamed Animals
    for (const a of state.animals) {
      if (!a.alive) continue;
      if (a.x < minVisX || a.x > maxVisX || a.y < minVisY || a.y > maxVisY) continue;
      items.push({
        sortY: a.y,
        draw: (c) => {
          const def = ANIMAL_DEFS[a.species];
          drawContactShadow(c, a.x, a.y + 2, 18 * def.scale, 8 * def.scale, 0.28);
          const spd = Math.hypot(a.vx, a.vy);
          const drawn = drawAnimatedCharacterSprite(c, this.assets, def.spriteId, {
            x: a.x,
            y: a.y,
            facingVisual: a.facingVisual,
            moveAngle: a.moveAngle,
            walkPhase: a.walkPhase,
            moveRatio: Math.min(1, spd / Math.max(1, def.speed)),
            swingAnim: a.swingAnim,
            scale: def.scale,
            hitFlash: a.hitFlash > 0,
          });
          if (!drawn) {
            c.fillStyle = '#92400e';
            c.beginPath();
            c.arc(a.x, a.y - 12, 14, 0, Math.PI * 2);
            c.fill();
          }

          // ARK Taming Progress Bar OR Friendly Tamed Badge
          if (a.mode !== 'wild') {
            this.drawTagPill(
              c,
              a.x,
              a.y - 46 * def.scale,
              `${a.mode === 'follow' ? '❤️' : '🏡'} ${a.nameJa.split('（')[0]}`,
              a.mode === 'follow' ? 'rgba(190, 24, 93, 0.88)' : 'rgba(21, 128, 61, 0.88)'
            );
          } else if (a.tameProgress > 0) {
            this.drawMiniBar(c, a.x, a.y - 42 * def.scale, 46, a.tameProgress / 100, '#f43f5e', `❤️${a.tameProgress}%`);
          } else if (a.hp < a.maxHp) {
            this.drawMiniBar(c, a.x, a.y - 42 * def.scale, 40, a.hp / a.maxHp, '#ef4444');
          }
        },
      });
    }

    // Working Crew Members (8-dir animated Empire allies & townsfolk!)
    for (const m of state.crew) {
      if (m.x < minVisX || m.x > maxVisX || m.y < minVisY || m.y > maxVisY) continue;
      items.push({
        sortY: m.y,
        draw: (c) => {
          const spriteId =
            m.eraEvolving && state.settlementRank >= 2
              ? `${m.spriteBase}_era${state.settlementRank}`
              : m.spriteBase;
          drawContactShadow(c, m.x, m.y + 2, 17, 7.5, 0.3);
          const spd = Math.hypot(m.vx, m.vy);
          const drawn = drawAnimatedCharacterSprite(c, this.assets, spriteId, {
            x: m.x,
            y: m.y,
            facingVisual: m.facingVisual,
            moveAngle: m.moveAngle,
            walkPhase: m.walkPhase,
            moveRatio: Math.min(1, spd / 120),
            swingAnim: m.swingAnim,
            scale: 1.0,
          });
          if (!drawn) {
            drawAnimatedCharacterSprite(c, this.assets, m.spriteBase, {
              x: m.x,
              y: m.y,
              facingVisual: m.facingVisual,
              moveAngle: m.moveAngle,
              walkPhase: m.walkPhase,
              moveRatio: Math.min(1, spd / 120),
              swingAnim: m.swingAnim,
              scale: 1.0,
            });
          }
          const jobMeta = CREW_JOBS[m.job];
          this.drawTagPill(
            c,
            m.x,
            m.y - 54,
            `${jobMeta.icon} ${m.nameJa.split('（')[0]}`,
            'rgba(15, 23, 42, 0.82)'
          );
        },
      });
    }

    // Night Raider Enemies
    for (const e of state.enemies) {
      if (!e.alive) continue;
      if (e.x < minVisX || e.x > maxVisX || e.y < minVisY || e.y > maxVisY) continue;
      items.push({
        sortY: e.y,
        draw: (c) => {
          const spriteId =
            (e.spriteBase === 'enemy_punk_boy' || e.spriteBase === 'enemy_elite_thug') &&
            state.settlementRank >= 2
              ? `${e.spriteBase}_era${state.settlementRank}`
              : e.spriteBase;
          const sc = e.kind === 'boss' ? 1.25 : 1.04;
          drawContactShadow(c, e.x, e.y + 2, 18 * sc, 8 * sc, 0.32);
          const drawn = drawAnimatedCharacterSprite(c, this.assets, spriteId, {
            x: e.x,
            y: e.y,
            facingVisual: e.facingVisual,
            moveAngle: e.moveAngle,
            walkPhase: e.walkPhase,
            moveRatio: 0.9,
            swingAnim: e.swingAnim,
            scale: sc,
            hitFlash: e.hitFlash > 0,
          });
          if (!drawn) {
            drawAnimatedCharacterSprite(c, this.assets, e.spriteBase, {
              x: e.x,
              y: e.y,
              facingVisual: e.facingVisual,
              moveAngle: e.moveAngle,
              walkPhase: e.walkPhase,
              moveRatio: 0.9,
              swingAnim: e.swingAnim,
              scale: sc,
              hitFlash: e.hitFlash > 0,
            });
          }
          this.drawMiniBar(c, e.x, e.y - 58 * sc, e.kind === 'boss' ? 58 : 42, e.hp / e.maxHp, '#ef4444', e.nameJa);
        },
      });
    }

    // Player: Chibikko Gang Boss (evolves boss_lv1 -> boss_lv6 with Settlement Rank!)
    const p = state.player;
    items.push({
      sortY: p.y,
      draw: (c) => {
        const rankDef = SETTLEMENT_RANKS[Math.min(SETTLEMENT_RANKS.length - 1, state.settlementRank - 1)];
        drawContactShadow(c, p.x, p.y + 3, 21, 9, 0.34);

        // Crisp action swing arc VFX
        if (p.swingAnim > 0.15) {
          c.save();
          c.strokeStyle =
            p.toolTier === 'iron_gear'
              ? 'rgba(147, 197, 253, 0.85)'
              : p.toolTier === 'wood_spear'
              ? 'rgba(253, 224, 71, 0.85)'
              : 'rgba(255, 255, 255, 0.72)';
          c.lineWidth = 5;
          c.lineCap = 'round';
          const arcCenter = p.moveAngle;
          c.beginPath();
          c.arc(p.x, p.y - 18, 42, arcCenter - 0.85, arcCenter + 0.85);
          c.stroke();
          c.restore();
        }

        const moveRatio = Math.min(1, Math.hypot(p.vx, p.vy) / 170);
        const drawn = drawAnimatedCharacterSprite(c, this.assets, rankDef.bossSpriteId, {
          x: p.x,
          y: p.y,
          facingVisual: p.facingVisual,
          moveAngle: p.moveAngle,
          walkPhase: p.walkPhase,
          moveRatio,
          swingAnim: p.swingAnim,
          scale: 1.16,
          hitFlash: p.hitFlash > 0,
        });
        if (!drawn) {
          c.fillStyle = '#1e293b';
          c.beginPath();
          c.arc(p.x, p.y - 22, 16, 0, Math.PI * 2);
          c.fill();
        }
      },
    });

    items.sort((a, b) => a.sortY - b.sortY);
    for (const item of items) {
      item.draw(ctx);
    }

    // 5. Watchtower Arrows & Particles
    for (const pr of state.projectiles) {
      ctx.save();
      const ang = Math.atan2(pr.ty - pr.y, pr.tx - pr.x);
      ctx.translate(pr.x, pr.y);
      ctx.rotate(ang);
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(8, 0);
      ctx.stroke();
      ctx.restore();
    }

    for (const pt of state.particles) {
      const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 6. Live Building Placement Ghost Preview
    if (state.placingBuilding && state.phase === 'playing') {
      this.drawPlacementGhost(ctx, state, state.placingBuilding, pointerScreen);
    }

    // 7. Floating Damage / Pickup Popups
    ctx.textAlign = 'center';
    for (const pop of state.popups) {
      const alpha = Math.max(0, 1 - pop.life / pop.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '900 13px system-ui, sans-serif';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }

    // 8. Warm Campfire / Hearth Firelight Glow Pools in world space at dusk/night!
    const nightStrength = this.computeNightStrength(state.timeOfDay);
    if (nightStrength > 0.08) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const b of state.buildings) {
        const wr = BUILDING_DEFS[b.kind].warmthRadius ?? 0;
        if (wr <= 0) continue;
        const flicker = 0.94 + Math.sin(state.simTime * 9 + b.x) * 0.06;
        const g = ctx.createRadialGradient(b.x, b.y - 10, 10, b.x, b.y - 10, wr * 0.85 * flicker);
        g.addColorStop(0, `rgba(255, 178, 72, ${0.34 * nightStrength})`);
        g.addColorStop(0.55, `rgba(251, 146, 60, ${0.14 * nightStrength})`);
        g.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(b.x, b.y - 10, wr * 0.85 * flicker, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore(); // End camera world transform

    // 9. Atmospheric Day / Golden Hour / Cozy Night Tint Overlay (Zero ctx.filter!)
    this.drawAtmosphereOverlay(ctx, state.timeOfDay);

    ctx.restore();
  }

  private drawAnimatedWaterRipples(
    ctx: CanvasRenderingContext2D,
    t: number,
    minX: number,
    maxX: number
  ): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(224, 248, 255, 0.45)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    const startX = Math.max(40, Math.floor(minX / 90) * 90);
    const endX = Math.min(2360, maxX);
    for (let x = startX; x <= endX; x += 90) {
      const cy = 1375 + Math.sin(x * 0.0042) * 55;
      const offset = ((t * 24 + x * 0.4) % 70) - 35;
      ctx.beginPath();
      ctx.moveTo(x + offset - 12, cy + Math.sin(t * 2 + x) * 8);
      ctx.lineTo(x + offset + 12, cy + Math.sin(t * 2 + x) * 8);
      ctx.stroke();
    }
    // Gentle organic water shimmer arcs inside the spring pond
    const pulse = (Math.sin(t * 2.2) + 1) * 0.5;
    ctx.strokeStyle = `rgba(224, 248, 255, ${0.28 + pulse * 0.22})`;
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 4; i++) {
      const ang = i * 1.55 + Math.sin(t * 0.7 + i) * 0.15;
      ctx.beginPath();
      ctx.ellipse(
        POND_CENTER_X,
        POND_CENTER_Y,
        (POND_RX - 36) * (0.52 + i * 0.12),
        (POND_RY - 28) * (0.52 + i * 0.12),
        0,
        ang,
        ang + 0.75
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawResourceNode(ctx: CanvasRenderingContext2D, n: ResourceNode): void {
    // Lush hand-painted 2.5D green forest oaks in warm zones (snow pines reserved for northern highland!)
    if (n.kind === 'tree' && n.y >= 640) {
      this.drawLushGreenTree(ctx, n);
      if (n.hp < n.maxHp) {
        this.drawMiniBar(ctx, n.x, n.y - 82 * n.scale, 38, n.hp / n.maxHp, '#facc15');
      }
      return;
    }

    let spriteId = 'node_fallen_branch';
    let scale = n.scale;
    if (n.kind === 'tree') {
      spriteId = 'env_snow_pine';
      scale *= 1.16;
    } else if (n.kind === 'berry_bush') {
      spriteId = 'wilds_berry_bush';
      scale *= 0.96;
    } else if (n.kind === 'stone') {
      spriteId = 'node_stone_outcrop';
      scale *= 1.0;
    } else if (n.kind === 'iron') {
      spriteId = 'node_iron_container';
      scale *= 0.92;
    }

    drawContactShadow(ctx, n.x, n.y + 4, 24 * n.scale, 11 * n.scale, 0.24);
    const ok = drawManagedSprite(ctx, this.assets, spriteId, {
      x: n.x,
      y: n.y,
      scale,
      hitFlash: n.hitFlash > 0,
    });
    if (!ok) {
      ctx.fillStyle = n.kind === 'berry_bush' ? '#16a34a' : '#78350f';
      ctx.beginPath();
      ctx.arc(n.x, n.y - 16, 18, 0, Math.PI * 2);
      ctx.fill();
    }
    if (n.hp < n.maxHp) {
      this.drawMiniBar(ctx, n.x, n.y - 46 * n.scale, 38, n.hp / n.maxHp, '#facc15');
    }
  }

  private drawLushGreenTree(ctx: CanvasRenderingContext2D, n: ResourceNode): void {
    const s = n.scale;
    drawContactShadow(ctx, n.x, n.y + 5, 34 * s, 14 * s, 0.28);
    ctx.save();
    ctx.translate(n.x, n.y);
    ctx.scale(s, s);

    // Flared warm bark trunk + roots
    const trunkGrad = ctx.createLinearGradient(-10, -34, 10, 4);
    trunkGrad.addColorStop(0, '#8d5730');
    trunkGrad.addColorStop(0.55, '#6b3e1e');
    trunkGrad.addColorStop(1, '#4a2912');
    ctx.fillStyle = trunkGrad;
    ctx.beginPath();
    ctx.moveTo(-12, 4);
    ctx.quadraticCurveTo(-7, -14, -8, -36);
    ctx.lineTo(8, -36);
    ctx.quadraticCurveTo(7, -14, 12, 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#3b1f0d';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Multi-layered painterly sunlit emerald foliage canopy
    const puffs: ReadonlyArray<[number, number, number, string, string]> = [
      [-18, -46, 22, '#2d7a36', '#1e5726'],
      [19, -44, 21, '#266b2e', '#1a4c21'],
      [0, -58, 28, '#3d9942', '#266f2d'],
      [-12, -62, 19, '#57b84e', '#328238'],
      [12, -60, 18, '#4ba845', '#2a7531'],
      [0, -72, 17, '#72cf5a', '#3d9440'],
    ];
    for (const [px, py, r, lightCol, darkCol] of puffs) {
      const g = ctx.createRadialGradient(px - r * 0.28, py - r * 0.3, r * 0.15, px, py, r);
      g.addColorStop(0, lightCol);
      g.addColorStop(1, darkCol);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (n.hitFlash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.beginPath();
      ctx.arc(0, -56, 36, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawBuilding(
    ctx: CanvasRenderingContext2D,
    state: Readonly<WildsWorldState>,
    b: BuildingEntity
  ): void {
    const def = BUILDING_DEFS[b.kind];
    let spriteId = def.spriteId;
    if (b.kind === 'boss_hall') {
      const rDef = SETTLEMENT_RANKS[Math.min(SETTLEMENT_RANKS.length - 1, state.settlementRank - 1)];
      spriteId = rDef.hqSpriteId;
    } else if (b.kind === 'farm_plot') {
      spriteId = b.growth >= 0.95 ? 'wilds_farm_ripe' : 'wilds_farm_sprout';
    }

    drawContactShadow(ctx, b.x, b.y + 4, def.radius * 0.92, def.radius * 0.42, 0.25);
    const ok = drawManagedSprite(ctx, this.assets, spriteId, {
      x: b.x,
      y: b.y,
      scale: def.scale,
      hitFlash: b.hitFlash > 0,
    });
    if (!ok) {
      ctx.fillStyle = '#92400e';
      ctx.fillRect(b.x - 24, b.y - 34, 48, 36);
    }

    // Farm plot growth / watered / ripe harvest indicator!
    if (b.kind === 'farm_plot') {
      if (b.growth >= 1) {
        const bob = Math.sin(state.simTime * 5) * 3;
        this.drawTagPill(ctx, b.x, b.y - 42 + bob, '🌾 収穫OK [E]', 'rgba(202, 138, 4, 0.94)');
      } else {
        this.drawMiniBar(
          ctx,
          b.x,
          b.y - 36,
          48,
          b.growth,
          b.wateredTimer > 0 ? '#38bdf8' : '#4ade80',
          b.wateredTimer > 0 ? '💧成長中' : `${Math.round(b.growth * 100)}%`
        );
      }
    } else if (b.kind === 'boss_hall') {
      const rDef = SETTLEMENT_RANKS[Math.min(SETTLEMENT_RANKS.length - 1, state.settlementRank - 1)];
      this.drawTagPill(ctx, b.x, b.y - 84, `👑 Rank${rDef.rank} ${rDef.titleJa}`, 'rgba(15, 23, 42, 0.85)');
    }
  }

  private drawPlacementGhost(
    ctx: CanvasRenderingContext2D,
    state: Readonly<WildsWorldState>,
    kind: BuildingKind,
    pointer: { x: number; y: number; hasPointer: boolean }
  ): void {
    const def = BUILDING_DEFS[kind];
    const worldPt = pointer.hasPointer
      ? this.screenToWorld(pointer.x, pointer.y)
      : {
          x: state.player.x + Math.cos(state.player.moveAngle) * 86,
          y: state.player.y + Math.sin(state.player.moveAngle) * 72,
        };
    const check = canPlaceBuildingAt(state, kind, worldPt.x, worldPt.y);

    ctx.save();
    ctx.fillStyle = check.ok ? 'rgba(74, 222, 128, 0.25)' : 'rgba(248, 113, 113, 0.3)';
    ctx.strokeStyle = check.ok ? '#4ade80' : '#f87171';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(worldPt.x, worldPt.y, def.radius, def.radius * 0.66, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    drawManagedSprite(ctx, this.assets, def.spriteId, {
      x: worldPt.x,
      y: worldPt.y,
      scale: def.scale,
      alpha: 0.65,
    });
    this.drawTagPill(
      ctx,
      worldPt.x,
      worldPt.y - 56,
      check.ok ? `クリックで建設: ${def.nameJa}` : check.reason ?? '建設不可',
      check.ok ? 'rgba(22, 101, 52, 0.9)' : 'rgba(153, 27, 27, 0.92)'
    );
    ctx.restore();
  }

  private drawMiniBar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    ratio: number,
    color: string,
    label?: string
  ): void {
    const clamped = Math.max(0, Math.min(1, ratio));
    ctx.save();
    if (label) {
      ctx.font = '800 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeText(label, x, y - 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, x, y - 5);
    }
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fillRect(x - w * 0.5, y, w, 5);
    ctx.fillStyle = color;
    ctx.fillRect(x - w * 0.5 + 1, y + 1, (w - 2) * clamped, 3);
    ctx.restore();
  }

  private drawTagPill(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    text: string,
    bg: string
  ): void {
    ctx.save();
    ctx.font = '800 10.5px system-ui, sans-serif';
    const tw = ctx.measureText(text).width + 12;
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(x - tw * 0.5, y - 10, tw, 18, 9);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y - 0.5);
    ctx.restore();
  }

  private computeNightStrength(hour: number): number {
    if (hour >= 20 || hour < 5) return 1;
    if (hour >= 17.5 && hour < 20) return (hour - 17.5) / 2.5;
    if (hour >= 5 && hour < 7.5) return 1 - (hour - 5) / 2.5;
    return 0;
  }

  private drawAtmosphereOverlay(ctx: CanvasRenderingContext2D, hour: number): void {
    // Warm golden sunset / sunrise glow
    const dusk =
      Math.exp(-Math.pow((hour - 18.0) / 1.5, 2)) +
      Math.exp(-Math.pow((hour - 6.2) / 1.3, 2));
    if (dusk > 0.05) {
      ctx.fillStyle = `rgba(251, 146, 60, ${Math.min(0.22, dusk * 0.2)})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }
    const night = this.computeNightStrength(hour);
    if (night > 0.02) {
      ctx.fillStyle = `rgba(12, 24, 58, ${night * 0.36})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }
  }
}
