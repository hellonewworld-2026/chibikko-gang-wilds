import './styles.css';
import { WildsAudio } from './core/audio';
import { WildsInputController } from './core/input';
import { hydrateWildsState, readWildsSave, serializeWildsState, writeWildsSave } from './core/save';
import { WorldRenderer } from './render/worldRenderer';
import { quickFuseBestAvailable, cycleEquippedWeapon } from './sim/fuse';
import { toggleOrGrabUltrahand } from './sim/ultrahand';
import { createWildsWorldState, stepWildsWorld, toggleLockOn, type WildsSimCallbacks } from './sim/world';
import { queryWildsHud, syncWildsHud } from './ui/hud';
import { WildsModals } from './ui/modals';

const canvas = document.getElementById('wilds-canvas') as HTMLCanvasElement;
const elTitleOverlay = document.getElementById('title-overlay')!;
const elHud = document.getElementById('wilds-hud')!;
const btnContinue = document.getElementById('btn-continue') as HTMLButtonElement;
const btnNewGame = document.getElementById('btn-new-game') as HTMLButtonElement;
const btnAudio = document.getElementById('btn-toggle-audio') as HTMLButtonElement;

let state = createWildsWorldState();
const savedExisting = readWildsSave();
if (savedExisting) {
  btnContinue.classList.remove('hidden');
}

const audio = new WildsAudio();
const renderer = new WorldRenderer(canvas);
const hud = queryWildsHud();

const simCallbacks: WildsSimCallbacks = {
  onSfx: (id) => audio.playSfx(id),
  onOpenCookPot: () => modals.openBag('cook'),
  onSave: (s) => writeWildsSave(serializeWildsState(s)),
  onVictory: () => modals.showVictory(),
};

const modals = new WildsModals(() => state, simCallbacks);

const input = new WildsInputController(
  canvas,
  () => state.phase !== 'playing' || modals.isAnyOpen(),
  {
    onCycleWeapon: () => {
      cycleEquippedWeapon(state);
      audio.playSfx('pickup');
    },
    onQuickFuse: () => {
      const res = quickFuseBestAvailable(state);
      audio.playSfx(res.ok ? 'fuse' : 'hurt');
      if (!res.ok && res.reason) {
        state.toastText = res.reason;
        state.toastTimer = 2.0;
      }
    },
    onUltrahandToggle: () => {
      toggleOrGrabUltrahand(state, input.cameraYaw);
      audio.playSfx('glue');
    },
    onToggleBag: () => modals.toggleBag('cook'),
  }
);

// Canvas quick attack tap (distinct from camera drag)
let downX = 0;
let downY = 0;
canvas.addEventListener('pointerdown', (e) => {
  if (e.button === 0) {
    downX = e.clientX;
    downY = e.clientY;
  }
});
canvas.addEventListener('pointerup', (e) => {
  if (state.phase === 'playing' && !modals.isAnyOpen() && e.button === 0) {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) < 6) {
      input.triggerAttack();
    }
  }
});

// HUD & Quick Button Wiring
document.getElementById('btn-open-bag')?.addEventListener('click', () => modals.openBag('cook'));
document.getElementById('btn-open-bp')?.addEventListener('click', () => modals.openBag('blueprints'));
document.getElementById('qbtn-lockon')?.addEventListener('click', () => {
  toggleLockOn(state, input.cameraYaw);
  audio.playSfx('pickup');
});
document.getElementById('qbtn-ultrahand')?.addEventListener('click', () => {
  toggleOrGrabUltrahand(state, input.cameraYaw);
  audio.playSfx('glue');
});
document.getElementById('qbtn-fuse')?.addEventListener('click', () => {
  const res = quickFuseBestAvailable(state);
  audio.playSfx(res.ok ? 'fuse' : 'hurt');
});
document.getElementById('qbtn-power')?.addEventListener('click', () => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }));
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }));
});

btnAudio.addEventListener('click', () => {
  const next = !audio.isMuted();
  audio.setMuted(next);
  btnAudio.textContent = next ? '🔇' : '🔊';
});

document.getElementById('btn-to-title')?.addEventListener('click', () => {
  writeWildsSave(serializeWildsState(state));
  state.phase = 'title';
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
  input.cameraYaw = 0;
  input.cameraPitch = 0.24;
  audio.unlock();
  audio.startAmbient();
  elTitleOverlay.classList.add('hidden');
  elHud.classList.remove('hidden');
  state.biomeBannerText = '始まりの見晴らし台';
  state.biomeBannerTimer = 3.2;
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
  if (modals.isAnyOpen()) {
    frameInput.moveX = 0;
    frameInput.moveZ = 0;
    frameInput.attackPressed = false;
    frameInput.jumpPressed = false;
    frameInput.lockOnTogglePressed = false;
  }

  stepWildsWorld(state, frameInput, rawDt, simCallbacks);
  audio.setBiome(state.currentBiome);

  // Smooth Zelda Z-targeting & gentle movement camera auto-follow
  if (state.phase === 'playing' && !modals.isAnyOpen()) {
    let lockedYaw: number | null = null;
    if (state.player.lockOnEnemyId) {
      const target = state.enemies.find(
        (e) => e.id === state.player.lockOnEnemyId && e.state !== 'dead'
      );
      if (target) {
        lockedYaw = Math.atan2(-(target.x - state.player.x), -(target.z - state.player.z));
      }
    }
    input.applyCameraAutoFollow(
      state.player.yaw,
      frameInput.moveX,
      frameInput.moveZ,
      lockedYaw,
      rawDt
    );
    frameInput.cameraYaw = input.cameraYaw;
  }

  const projected = renderer.syncAndRender(
    state,
    frameInput,
    window.innerWidth,
    window.innerHeight
  );

  if (state.phase === 'playing' || state.phase === 'victory') {
    elHud.dataset.mode = state.player.mode;
    elHud.dataset.lockon = state.player.lockOnEnemyId ?? '';
    syncWildsHud(hud, state, projected, frameInput.cameraYaw);
  }

  saveAccum += rawDt;
  if (state.phase === 'playing' && saveAccum >= 12) {
    saveAccum = 0;
    writeWildsSave(serializeWildsState(state));
  }

  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);
