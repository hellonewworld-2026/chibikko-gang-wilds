import { ULTRAHAND_PARTS } from '../data/items';
import { BLUEPRINTS } from '../data/recipes';
import { getBiomeAt3D, sampleWalkableSurface, WATER_LEVEL, WORLD_HALF_EXTENT } from '../world/terrain';
import type {
  BlueprintId,
  Contraption,
  ContraptionPart,
  LoosePart,
  UltrahandPartKind,
  WildsWorldState,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export function localToWorld(
  cx: number,
  cy: number,
  cz: number,
  cyaw: number,
  lx: number,
  ly: number,
  lz: number
): { x: number; y: number; z: number } {
  const cos = Math.cos(cyaw);
  const sin = Math.sin(cyaw);
  return {
    x: cx + lx * cos + lz * sin,
    y: cy + ly,
    z: cz - lx * sin + lz * cos,
  };
}

export function worldToLocal(
  cx: number,
  cy: number,
  cz: number,
  cyaw: number,
  wx: number,
  wy: number,
  wz: number
): { lx: number; ly: number; lz: number } {
  const dx = wx - cx;
  const dy = wy - cy;
  const dz = wz - cz;
  const cos = Math.cos(-cyaw);
  const sin = Math.sin(-cyaw);
  return {
    lx: dx * cos + dz * sin,
    ly: dy,
    lz: -dx * sin + dz * cos,
  };
}

export function getContraptionWorldPartPos(
  c: Readonly<Contraption>,
  p: Readonly<ContraptionPart>
): { x: number; y: number; z: number } {
  return localToWorld(c.x, c.y, c.z, c.yaw, p.lx, p.ly, p.lz);
}

/** Pick nearest loose part OR nearest detachable part from a contraption within 9m. */
export function toggleOrGrabUltrahand(state: WildsWorldState, cameraYaw: number): boolean {
  const uh = state.ultrahand;
  if (uh.active) {
    if (uh.holdingSource) {
      releaseHeldPart(state, true);
    }
    uh.active = false;
    uh.snapTarget = null;
    return false;
  }

  uh.active = true;
  const px = state.player.x;
  const py = state.player.y;
  const pz = state.player.z;

  let bestDist = 9.5;
  let bestSource:
    | { type: 'loose'; id: string; x: number; y: number; z: number; yaw: number }
    | { type: 'part'; contraptionId: string; partId: string; x: number; y: number; z: number; yaw: number }
    | null = null;

  for (const lp of state.looseParts) {
    const d = Math.hypot(lp.x - px, lp.y - py, lp.z - pz);
    if (d < bestDist) {
      bestDist = d;
      bestSource = { type: 'loose', id: lp.id, x: lp.x, y: lp.y, z: lp.z, yaw: lp.yaw };
    }
  }

  for (const c of state.contraptions) {
    if (c.id === state.player.mountedContraptionId) continue;
    for (const part of c.parts) {
      const wp = getContraptionWorldPartPos(c, part);
      const d = Math.hypot(wp.x - px, wp.y - py, wp.z - pz);
      if (d < bestDist) {
        bestDist = d;
        bestSource = {
          type: 'part',
          contraptionId: c.id,
          partId: part.id,
          x: wp.x,
          y: wp.y,
          z: wp.z,
          yaw: wrapAngle(c.yaw + part.yaw),
        };
      }
    }
  }

  if (!bestSource) {
    uh.holdingSource = null;
    uh.snapTarget = null;
    state.toastText = '🖐️ ウルトラハンド起動（近くにパーツがありません — Bで設計図も召喚可能）';
    state.toastTimer = 2.4;
    return true;
  }

  if (bestSource.type === 'loose') {
    uh.holdingSource = { type: 'loose', id: bestSource.id };
  } else {
    // Detach part back into loose world so player can smoothly reposition/re-glue it
    const c = state.contraptions.find((item) => item.id === bestSource.contraptionId);
    if (c) {
      const idx = c.parts.findIndex((item) => item.id === bestSource.partId);
      if (idx >= 0) {
        const [removed] = c.parts.splice(idx, 1);
        const loose: LoosePart = {
          id: removed.id,
          kind: removed.kind,
          x: bestSource.x,
          y: bestSource.y,
          z: bestSource.z,
          vx: 0,
          vy: 0,
          vz: 0,
          yaw: bestSource.yaw,
        };
        state.looseParts.push(loose);
        if (c.parts.length === 0) {
          state.contraptions = state.contraptions.filter((item) => item.id !== c.id);
        }
        uh.holdingSource = { type: 'loose', id: loose.id };
      }
    }
  }

  uh.distance = clamp(Math.hypot(bestSource.x - px, bestSource.z - pz), 3.0, 7.5);
  uh.heightOffset = clamp(bestSource.y - py, 0.5, 5.0);
  uh.yaw = bestSource.yaw;
  updateHeldPartTransform(state, cameraYaw);
  return true;
}

export function rotateHeldPart(state: WildsWorldState, stepRad = Math.PI / 4): void {
  if (!state.ultrahand.active || !state.ultrahand.holdingSource) return;
  state.ultrahand.yaw = wrapAngle(state.ultrahand.yaw + stepRad);
}

export function updateHeldPartTransform(state: WildsWorldState, cameraYaw: number): void {
  const uh = state.ultrahand;
  const src = uh.holdingSource;
  if (!uh.active || !src || src.type !== 'loose') {
    uh.snapTarget = null;
    return;
  }
  const lp = state.looseParts.find((item) => item.id === src.id);
  if (!lp) {
    uh.holdingSource = null;
    uh.snapTarget = null;
    return;
  }

  const fwdX = -Math.sin(cameraYaw);
  const fwdZ = -Math.cos(cameraYaw);
  const targetX = clamp(state.player.x + fwdX * uh.distance, -WORLD_HALF_EXTENT + 3, WORLD_HALF_EXTENT - 3);
  const targetZ = clamp(state.player.z + fwdZ * uh.distance, -WORLD_HALF_EXTENT + 3, WORLD_HALF_EXTENT - 3);
  const surf = sampleWalkableSurface(targetX, state.player.y + 4, targetZ);
  const targetY = Math.max(surf.floorY + 0.55, state.player.y + uh.heightOffset);

  lp.x = targetX;
  lp.y = targetY;
  lp.z = targetZ;
  lp.vx = 0;
  lp.vy = 0;
  lp.vz = 0;
  lp.yaw = uh.yaw;

  uh.worldX = targetX;
  uh.worldY = targetY;
  uh.worldZ = targetZ;
  uh.snapTarget = findBestSnapTarget(state, lp);
}

export function findBestSnapTarget(
  state: Readonly<WildsWorldState>,
  held: Readonly<LoosePart>
): WildsWorldState['ultrahand']['snapTarget'] {
  let bestDist = 2.65;
  let best: WildsWorldState['ultrahand']['snapTarget'] = null;

  // Snap to an existing contraption
  for (const c of state.contraptions) {
    for (const p of c.parts) {
      const wp = getContraptionWorldPartPos(c, p);
      const d = Math.hypot(held.x - wp.x, held.y - wp.y, held.z - wp.z);
      if (d < bestDist) {
        bestDist = d;
        const local = worldToLocal(c.x, c.y, c.z, c.yaw, held.x, held.y, held.z);
        // Quantize local snap slightly for neat totk-like crisp assembly while preserving free positioning
        const lx = clamp(Math.round(local.lx * 4) / 4, -3.5, 3.5);
        const ly = clamp(Math.round(local.ly * 4) / 4, -1.5, 3.5);
        const lz = clamp(Math.round(local.lz * 4) / 4, -3.5, 3.5);
        const snappedW = localToWorld(c.x, c.y, c.z, c.yaw, lx, ly, lz);
        best = {
          contraptionId: c.id,
          lx,
          ly,
          lz,
          worldX: snappedW.x,
          worldY: snappedW.y,
          worldZ: snappedW.z,
          yaw: wrapAngle(held.yaw - c.yaw),
        };
      }
    }
  }

  return best;
}

/** Drop held part, or fuse it into nearest Contraption or another nearby LoosePart. */
export function releaseHeldPart(state: WildsWorldState, attemptGlue = true): boolean {
  const uh = state.ultrahand;
  if (!uh.holdingSource || uh.holdingSource.type !== 'loose') return false;
  const heldId = uh.holdingSource.id;
  const heldIdx = state.looseParts.findIndex((item) => item.id === heldId);
  if (heldIdx < 0) {
    uh.holdingSource = null;
    uh.snapTarget = null;
    return false;
  }
  const held = state.looseParts[heldIdx];

  if (attemptGlue) {
    const snap = findBestSnapTarget(state, held);
    if (snap) {
      const targetC = state.contraptions.find((c) => c.id === snap.contraptionId);
      if (targetC) {
        state.looseParts.splice(heldIdx, 1);
        targetC.parts.push({
          id: held.id,
          kind: held.kind,
          lx: snap.lx,
          ly: snap.ly,
          lz: snap.lz,
          yaw: snap.yaw,
        });
        emitGlueVfx(state, snap.worldX, snap.worldY, snap.worldZ);
        state.toastText = `🟢 ${ULTRAHAND_PARTS[held.kind].nameJa} を接着しました！`;
        state.toastTimer = 2.0;
        uh.holdingSource = null;
        uh.snapTarget = null;
        return true;
      }
    }

    // Check proximity to another loose part to create a brand-new composite Contraption
    let nearestOther: LoosePart | null = null;
    let bestD = 2.65;
    for (const other of state.looseParts) {
      if (other.id === held.id) continue;
      const d = Math.hypot(held.x - other.x, held.y - other.y, held.z - other.z);
      if (d < bestD) {
        bestD = d;
        nearestOther = other;
      }
    }
    if (nearestOther) {
      state.looseParts = state.looseParts.filter((item) => item.id !== held.id && item.id !== nearestOther!.id);
      const localHeld = worldToLocal(
        nearestOther.x,
        nearestOther.y,
        nearestOther.z,
        nearestOther.yaw,
        held.x,
        held.y,
        held.z
      );
      const surf = sampleWalkableSurface(nearestOther.x, nearestOther.y + 2, nearestOther.z);
      const newC: Contraption = {
        id: `craft_${state.nextId++}`,
        nameJa: 'オリジナル連結クラフト',
        x: nearestOther.x,
        y: Math.max(surf.floorY, nearestOther.y - 0.35),
        z: nearestOther.z,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: nearestOther.yaw,
        powered: false,
        rocketTimer: 0,
        parts: [
          { id: nearestOther.id, kind: nearestOther.kind, lx: 0, ly: 0.35, lz: 0, yaw: 0 },
          {
            id: held.id,
            kind: held.kind,
            lx: clamp(Math.round(localHeld.lx * 4) / 4, -3.5, 3.5),
            ly: clamp(0.35 + Math.round(localHeld.ly * 4) / 4, -0.5, 3.5),
            lz: clamp(Math.round(localHeld.lz * 4) / 4, -3.5, 3.5),
            yaw: wrapAngle(held.yaw - nearestOther.yaw),
          },
        ],
      };
      state.contraptions.push(newC);
      state.stats.contraptionsBuilt += 1;
      emitGlueVfx(state, held.x, held.y, held.z);
      state.toastText = '🟢 新しいゾナウクラフトが完成！';
      state.toastTimer = 2.2;
      uh.holdingSource = null;
      uh.snapTarget = null;
      return true;
    }
  }

  uh.holdingSource = null;
  uh.snapTarget = null;
  return false;
}

function emitGlueVfx(state: WildsWorldState, x: number, y: number, z: number): void {
  state.vfx.push({
    id: state.nextId++,
    kind: 'glue',
    x,
    y,
    z,
    color: '#22c55e',
    radius: 1.8,
    life: 0,
    maxLife: 0.45,
  });
}

export function spawnBlueprintAtPlayer(state: WildsWorldState, blueprintId: BlueprintId): Contraption {
  const bp = BLUEPRINTS[blueprintId];
  const angle = state.player.yaw;
  const sx = clamp(state.player.x - Math.sin(angle) * 4.5, -WORLD_HALF_EXTENT + 6, WORLD_HALF_EXTENT - 6);
  const sz = clamp(state.player.z - Math.cos(angle) * 4.5, -WORLD_HALF_EXTENT + 6, WORLD_HALF_EXTENT - 6);
  const surf = sampleWalkableSurface(sx, state.player.y + 4, sz);
  const sy = Math.max(surf.floorY + 0.15, blueprintId === 'fan_raft' ? WATER_LEVEL : surf.floorY + 0.15);

  const c: Contraption = {
    id: `craft_${state.nextId++}`,
    nameJa: bp.nameJa,
    x: sx,
    y: sy,
    z: sz,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: angle,
    powered: false,
    rocketTimer: 0,
    blueprintId,
    parts: bp.parts.map((p) => ({
      id: `part_${state.nextId++}`,
      kind: p.kind,
      lx: p.lx,
      ly: p.ly,
      lz: p.lz,
      yaw: p.yaw,
    })),
  };
  state.contraptions.push(c);
  state.stats.contraptionsBuilt += 1;
  emitGlueVfx(state, sx, sy + 0.8, sz);
  state.toastText = `📐 ブループリント発動！『${bp.nameJa}』を召喚（Eで操縦 / Fで起動）`;
  state.toastTimer = 3.2;
  return c;
}

export function toggleContraptionPower(state: WildsWorldState, targetId?: string): boolean {
  let target: Contraption | undefined;
  if (targetId) {
    target = state.contraptions.find((c) => c.id === targetId);
  } else if (state.player.mountedContraptionId) {
    target = state.contraptions.find((c) => c.id === state.player.mountedContraptionId);
  } else {
    let bestD = 7.5;
    for (const c of state.contraptions) {
      const d = Math.hypot(c.x - state.player.x, c.y - state.player.y, c.z - state.player.z);
      if (d < bestD) {
        bestD = d;
        target = c;
      }
    }
  }
  if (!target) return false;
  if (!target.powered && state.player.zonaiBattery < 4) {
    state.toastText = '🔋 ゾナウバッテリー回復待ち...';
    state.toastTimer = 1.8;
    return false;
  }
  target.powered = !target.powered;
  if (target.powered && target.parts.some((p) => p.kind === 'rocket') && target.rocketTimer <= 0) {
    target.rocketTimer = 3.2;
  }
  state.toastText = target.powered
    ? `⚡ 『${target.nameJa}』動力ON！`
    : `🔌 『${target.nameJa}』動力OFF`;
  state.toastTimer = 1.8;
  return true;
}

export function stepContraptions(
  state: WildsWorldState,
  dt: number,
  mountSteerInput: number,
  mountThrottleInput: number
): void {
  // Loose parts settle onto terrain / water
  for (const lp of state.looseParts) {
    if (state.ultrahand.active && state.ultrahand.holdingSource?.type === 'loose' && state.ultrahand.holdingSource.id === lp.id) {
      continue;
    }
    const surf = sampleWalkableSurface(lp.x, lp.y + 1.5, lp.z);
    const inWater = surf.floorY < WATER_LEVEL && lp.y <= WATER_LEVEL + 0.4;
    const targetFloor = inWater ? WATER_LEVEL - 0.1 : surf.floorY + 0.35;
    if (lp.y > targetFloor) {
      lp.vy -= 18 * dt;
      lp.y = Math.max(targetFloor, lp.y + lp.vy * dt);
      if (lp.y <= targetFloor + 0.01) lp.vy = 0;
    } else {
      lp.y = targetFloor;
      lp.vy = 0;
    }
  }

  let anyActiveBatteryUse = false;

  for (const c of state.contraptions) {
    let fanCount = 0;
    let wheelCount = 0;
    let rocketCount = 0;
    let woodBuoyancy = 0;
    let totalDrain = 0;

    for (const p of c.parts) {
      const def = ULTRAHAND_PARTS[p.kind];
      totalDrain += def.batteryDrainPerSec;
      if (p.kind === 'fan') fanCount++;
      else if (p.kind === 'wheel') wheelCount++;
      else if (p.kind === 'rocket') rocketCount++;
      else if (p.kind === 'plank' || p.kind === 'log') woodBuoyancy++;
    }

    const isMounted = state.player.mountedContraptionId === c.id;
    if (c.powered) {
      if (state.player.zonaiBattery <= 0.1) {
        c.powered = false;
      } else {
        anyActiveBatteryUse = true;
        state.player.zonaiBattery = Math.max(0, state.player.zonaiBattery - totalDrain * dt);
      }
    }

    if (isMounted && Math.abs(mountSteerInput) > 0.05) {
      const turnRate = c.powered ? 2.1 : 1.05;
      c.yaw = wrapAngle(c.yaw - mountSteerInput * turnRate * dt);
    }

    const surf = sampleWalkableSurface(c.x, c.y + 2.5, c.z);
    const waterSurface = WATER_LEVEL - 0.12;
    const floatsHere = woodBuoyancy > 0 && surf.floorY < WATER_LEVEL;
    const groundFloor = floatsHere ? waterSurface : surf.floorY + 0.18;

    const fwdX = -Math.sin(c.yaw);
    const fwdZ = -Math.cos(c.yaw);

    if (c.powered) {
      const throttle = isMounted ? (mountThrottleInput !== 0 ? mountThrottleInput : 0.75) : 0.6;
      const wheelThrust = c.y <= groundFloor + 0.9 ? wheelCount * 4.5 * throttle : 0;
      const fanFwd = fanCount * 4.2 * (isMounted ? Math.max(0.25, throttle) : 0.75);
      const accelFwd = wheelThrust + fanFwd;

      c.vx += fwdX * accelFwd * dt;
      c.vz += fwdZ * accelFwd * dt;

      // Vertical hover/flight capability (2+ fans or active rocket)
      if (rocketCount > 0 && c.rocketTimer > 0) {
        c.rocketTimer = Math.max(0, c.rocketTimer - dt);
        c.vy += (20 + rocketCount * 8) * dt;
      } else if (fanCount >= 2) {
        const pitchLift = isMounted && mountThrottleInput > 0.2 ? 12.2 : 10.6;
        c.vy += (fanCount * 4.2 + (pitchLift - 9.8)) * dt;
      }
    }

    // Gravity + air drag
    c.vy -= 14.5 * dt;
    const drag = Math.exp(-(c.y <= groundFloor + 0.4 ? 2.8 : 1.15) * dt);
    c.vx *= drag;
    c.vz *= drag;
    c.vy = clamp(c.vy, -18, 20);

    c.x = clamp(c.x + c.vx * dt, -WORLD_HALF_EXTENT + 5, WORLD_HALF_EXTENT - 5);
    c.z = clamp(c.z + c.vz * dt, -WORLD_HALF_EXTENT + 5, WORLD_HALF_EXTENT - 5);
    c.y += c.vy * dt;

    const nextSurf = sampleWalkableSurface(c.x, c.y + 2.0, c.z);
    const nextFloor =
      woodBuoyancy > 0 && nextSurf.floorY < WATER_LEVEL ? WATER_LEVEL - 0.12 : nextSurf.floorY + 0.18;

    if (c.y <= nextFloor) {
      c.y = nextFloor;
      if (c.vy < 0) c.vy = 0;
    }

    // Keep player locked at steering seat when mounted
    if (isMounted) {
      const steerPart = c.parts.find((p) => p.kind === 'steer') ?? c.parts[0];
      if (steerPart) {
        const seat = localToWorld(c.x, c.y, c.z, c.yaw, steerPart.lx, steerPart.ly + 0.55, steerPart.lz);
        state.player.x = seat.x;
        state.player.y = seat.y;
        state.player.z = seat.z;
        state.player.yaw = c.yaw;
        state.player.vx = c.vx;
        state.player.vy = c.vy;
        state.player.vz = c.vz;
        state.currentBiome = getBiomeAt3D(state.player.x, state.player.y, state.player.z);
      }
    }
  }

  if (!anyActiveBatteryUse) {
    state.player.zonaiBattery = Math.min(state.player.maxZonaiBattery, state.player.zonaiBattery + 14 * dt);
  }
}

export function spawnPartNear(
  state: WildsWorldState,
  kind: UltrahandPartKind,
  x: number,
  y: number,
  z: number,
  yaw = 0
): LoosePart {
  const part: LoosePart = {
    id: `part_${state.nextId++}`,
    kind,
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
  };
  state.looseParts.push(part);
  return part;
}
