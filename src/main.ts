import './styles.css';
import { createSpriteAssetManager, ESSENTIAL_WILDS_SPRITE_IDS } from './core/assets';
import { WildsAudio } from './core/audio';
import { WildsInputController } from './core/input';
import { hydrateWildsState, readWildsSave, serializeWildsState, writeWildsSave } from './core/save';
import { WorldRenderer25D } from './render/worldRenderer';
import type { WildsSimCallbacks, WildsWorldState } from './sim/types';
import {
  createWildsWorldState,
  placeBuilding,
  stepWildsWorld,
} from './sim/world';
import { queryWildsHud, syncWildsHud } from './ui/hud';
import { WildsModals } from './ui/modals';

const canvas = document.getElementById('wilds-canvas') as HTMLCanvasElement;
const elTitleOverlay = document.getElementById('title-overlay')!;
const elHud = document.getElementById('wilds-hud')!;
const btnContinue = document.getElementById('btn-continue') as HTMLButtonElement;
const btnNewGame = document.getElementById('btn-new-game') as HTMLButtonElement;
const btnAudio = document.getElementById('btn-toggle-audio') as HTMLButtonElement;

let state = createWildsWorldState();
if (readWildsSave()) {
  btnContinue.classList.remove('hidden');
}

const assets = createSpriteAssetManager();
void assets.waitForSprites(ESSENTIAL_WILDS_SPRITE_IDS, 4500);

const audio = new WildsAudio();
const renderer = new WorldRenderer25D(canvas, assets);
const hud = queryWildsHud();

const simCallbacks: WildsSimCallbacks = {
  onSfx: (kind) => audio.playSfx(kind),
  onSave: (s) => writeWildsSave(serializeWildsState(s)),
};

const modals = new WildsModals(() => state, simCallbacks);

const input = new WildsInputController(
  canvas,
  () => state.phase !== 'playing' || modals.isOpen(),
  {
    onToggleBuild: () => modals.toggle('build'),
    onToggleCraft: () => modals.toggle('craft'),
    onToggleCrew: () => modals.toggle('crew'),
    onCancelPlacement: () => {
      if (modals.isOpen()) {
        modals.close();
      } else if (state.placingBuilding) {
        state.placingBuilding = null;
      }
    },
    onCanvasTapWorld: (sx, sy) => {
      audio.unlock();
      if (state.placingBuilding) {
        const wpt = renderer.screenToWorld(sx, sy);
        placeBuilding(state, state.placingBuilding, wpt.x, wpt.y, simCallbacks);
        return;
      }
      input.triggerAction();
    },
  }
);

// Dock & Utility Buttons
document.getElementById('btn-open-build')?.addEventListener('click', () => modals.toggle('build'));
document.getElementById('btn-open-craft')?.addEventListener('click', () => modals.toggle('craft'));
document.getElementById('btn-open-crew')?.addEventListener('click', () => modals.toggle('crew'));
document.getElementById('btn-quick-tame')?.addEventListener('click', () => input.triggerTame());
document.getElementById('btn-quick-eat')?.addEventListener('click', () => input.triggerEat());

document.getElementById('btn-place-here')?.addEventListener('click', () => {
  if (!state.placingBuilding) return;
  const px = state.player.x + Math.cos(state.player.moveAngle) * 86;
  const py = state.player.y + Math.sin(state.player.moveAngle) * 72;
  placeBuilding(state, state.placingBuilding, px, py, simCallbacks);
});
document.getElementById('btn-cancel-place')?.addEventListener('click', () => {
  state.placingBuilding = null;
});

btnAudio.addEventListener('click', () => {
  const next = !audio.isMuted();
  audio.setMuted(next);
  btnAudio.textContent = next ? '🔇' : '🔊';
});

document.getElementById('btn-to-title')?.addEventListener('click', () => {
  writeWildsSave(serializeWildsState(state));
  state.phase = 'title';
  state.placingBuilding = null;
  modals.close();
  elHud.classList.add('hidden');
  elTitleOverlay.classList.remove('hidden');
  btnContinue.classList.remove('hidden');
});

function enterWorld(loadSaved: boolean): void {
  state = createWildsWorldState();
  if (loadSaved) {
    const s = readWildsSave();
    if (s) hydrateWildsState(state, s);
  }
  state.phase = 'playing';
  audio.unlock();
  elTitleOverlay.classList.add('hidden');
  elHud.classList.remove('hidden');
}

btnContinue.addEventListener('click', () => enterWorld(true));
btnNewGame.addEventListener('click', () => enterWorld(false));

function handleResize(): void {
  renderer.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
}
window.addEventListener('resize', handleResize);
handleResize();

let lastTime = performance.now();
let saveAccum = 0;

function tick(now: number): void {
  const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  const frameInput = input.consumeFrameInput();
  if (modals.isOpen()) {
    frameInput.moveX = 0;
    frameInput.moveY = 0;
    frameInput.actionPressed = false;
    frameInput.actionHeld = false;
    frameInput.interactPressed = false;
    frameInput.tamePressed = false;
  }

  stepWildsWorld(state, frameInput, rawDt, simCallbacks);

  renderer.render(state, {
    x: input.pointerScreenX,
    y: input.pointerScreenY,
    hasPointer: input.hasPointer,
  });

  if (state.phase === 'playing') {
    syncWildsHud(hud, state);
  }

  saveAccum += rawDt;
  if (state.phase === 'playing' && saveAccum >= 12) {
    saveAccum = 0;
    writeWildsSave(serializeWildsState(state));
  }

  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);

// Expose clean QA hook on window only for automated visual scenarios (read/setup helpers)
declare global {
  interface Window {
    __wilds25d?: {
      getState: () => WildsWorldState;
      assetsLoaded: () => number;
    };
  }
}
window.__wilds25d = {
  getState: () => state,
  assetsLoaded: () => assets.getLoadedCount(),
};
