import { localToWorld, toggleContraptionPower } from './ultrahand';
import type { WildsWorldState } from './types';

export function mountNearestOrInteract(state: WildsWorldState): boolean {
  const p = state.player;
  if (p.mountedContraptionId) {
    p.mountedContraptionId = null;
    p.mode = 'ground';
    return true;
  }

  let bestD = 5.2;
  let bestC: (typeof state.contraptions)[number] | null = null;
  for (const c of state.contraptions) {
    const d = Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z);
    if (d < bestD) {
      bestD = d;
      bestC = c;
    }
  }

  if (!bestC) return false;
  p.mountedContraptionId = bestC.id;
  p.mode = 'mounted';
  const steer = bestC.parts.find((pt) => pt.kind === 'steer') ?? bestC.parts[0];
  if (steer) {
    const pos = localToWorld(bestC.x, bestC.y, bestC.z, bestC.yaw, steer.lx, steer.ly + 0.55, steer.lz);
    p.x = pos.x;
    p.y = pos.y;
    p.z = pos.z;
  }
  if (!bestC.powered) {
    toggleContraptionPower(state, bestC.id);
  }
  state.toastText = `🕹️ 『${bestC.nameJa}』に搭乗！（Eで降りる / Fで動力切替）`;
  state.toastTimer = 2.6;
  return true;
}

export { stepContraptions, updateHeldPartTransform, toggleContraptionPower, spawnPartNear } from './ultrahand';
