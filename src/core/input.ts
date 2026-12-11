import type { WildsInput } from '../sim/types';

export interface InputHandlerCallbacks {
  onCycleWeapon: () => void;
  onQuickFuse: () => void;
  onUltrahandToggle: () => void;
  onToggleBag: () => void;
}

export class WildsInputController {
  private readonly keys = new Set<string>();
  public cameraYaw = 0;
  public cameraPitch = 0.28;

  private joyVecX = 0;
  private joyVecZ = 0;
  private dragPointerId: number | null = null;
  private lastDragX = 0;
  private lastDragY = 0;

  private pendingJump = false;
  private pendingAttack = false;
  private pendingDodge = false;
  private pendingInteract = false;
  private pendingPower = false;
  private pendingRotate = false;
  private pendingGlider = false;
  private pendingBowRelease = false;
  private pendingLockOn = false;
  private pendingScroll = 0;
  private bowHeld = false;
  private touchSprint = false;
  private lastOrbitTime = -10;

  private readonly joyEl: HTMLElement | null;
  private readonly joyKnobEl: HTMLElement | null;
  private joyPointerId: number | null = null;
  private joyCenterX = 0;
  private joyCenterY = 0;

  private readonly isModalBlocking: () => boolean;
  private readonly cb: InputHandlerCallbacks;

  constructor(
    canvas: HTMLCanvasElement,
    isModalBlocking: () => boolean,
    cb: InputHandlerCallbacks
  ) {
    this.isModalBlocking = isModalBlocking;
    this.cb = cb;
    this.joyEl = document.getElementById('touch-joystick');
    this.joyKnobEl = document.getElementById('touch-joystick-knob');

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    canvas.addEventListener('pointerdown', this.handleCanvasPointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    canvas.addEventListener('wheel', this.handleWheel, { passive: true });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    if (this.joyEl) {
      this.joyEl.addEventListener('pointerdown', this.handleJoyDown);
    }

    this.bindTouchActionButtons();
  }

  private bindTouchActionButtons(): void {
    const bindPress = (id: string, fn: () => void) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        fn();
      });
    };
    bindPress('tbtn-jump', () => {
      this.pendingJump = true;
    });
    bindPress('tbtn-attack', () => {
      this.pendingAttack = true;
    });
    bindPress('tbtn-dodge', () => {
      this.pendingDodge = true;
    });
    bindPress('tbtn-interact', () => {
      this.pendingInteract = true;
    });
    bindPress('tbtn-ultrahand', () => {
      this.cb.onUltrahandToggle();
    });
    bindPress('tbtn-fuse', () => {
      this.cb.onQuickFuse();
    });
    bindPress('tbtn-power', () => {
      this.pendingPower = true;
    });
    bindPress('tbtn-lockon', () => {
      this.pendingLockOn = true;
    });
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (this.isModalBlocking()) {
      if (e.code === 'KeyB' || e.code === 'Escape') {
        this.cb.onToggleBag();
      }
      return;
    }

    this.keys.add(e.code);
    if (e.repeat) return;

    switch (e.code) {
      case 'Space':
        e.preventDefault();
        this.pendingJump = true;
        break;
      case 'KeyJ':
      case 'KeyX':
        this.pendingAttack = true;
        break;
      case 'KeyQ':
      case 'KeyC':
        this.pendingDodge = true;
        break;
      case 'KeyE':
        this.pendingInteract = true;
        break;
      case 'KeyG':
        this.cb.onUltrahandToggle();
        break;
      case 'KeyF':
        this.pendingPower = true;
        break;
      case 'KeyR':
        this.pendingRotate = true;
        break;
      case 'KeyV':
        this.cb.onQuickFuse();
        break;
      case 'Tab':
        e.preventDefault();
        this.cb.onCycleWeapon();
        break;
      case 'KeyB':
        this.cb.onToggleBag();
        break;
      case 'KeyL':
        this.pendingLockOn = true;
        break;
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleCanvasPointerDown = (e: PointerEvent): void => {
    if (this.isModalBlocking()) return;
    if (e.button === 1) {
      e.preventDefault();
      this.pendingLockOn = true;
      return;
    }
    if (e.button === 2) {
      this.bowHeld = true;
      return;
    }
    this.dragPointerId = e.pointerId;
    this.lastDragX = e.clientX;
    this.lastDragY = e.clientY;
  };

  private handleJoyDown = (e: PointerEvent): void => {
    e.preventDefault();
    e.stopPropagation();
    if (!this.joyEl) return;
    const rect = this.joyEl.getBoundingClientRect();
    this.joyCenterX = rect.left + rect.width * 0.5;
    this.joyCenterY = rect.top + rect.height * 0.5;
    this.joyPointerId = e.pointerId;
    this.updateJoy(e.clientX, e.clientY);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.joyPointerId === e.pointerId) {
      this.updateJoy(e.clientX, e.clientY);
      return;
    }
    if (this.dragPointerId === e.pointerId) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.cameraYaw -= dx * 0.0065;
      this.cameraPitch = Math.max(-0.18, Math.min(0.95, this.cameraPitch + dy * 0.005));
      if (Math.hypot(dx, dy) > 1.2) {
        this.lastOrbitTime = performance.now() * 0.001;
      }
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.bowHeld && e.button === 2) {
      this.bowHeld = false;
      this.pendingBowRelease = true;
    }
    if (this.joyPointerId === e.pointerId) {
      this.joyPointerId = null;
      this.joyVecX = 0;
      this.joyVecZ = 0;
      this.touchSprint = false;
      if (this.joyKnobEl) {
        this.joyKnobEl.style.transform = 'translate(-50%, -50%)';
      }
    }
    if (this.dragPointerId === e.pointerId) {
      this.dragPointerId = null;
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    this.pendingScroll += Math.sign(e.deltaY);
  };

  private updateJoy(clientX: number, clientY: number): void {
    const maxR = 42;
    const dx = clientX - this.joyCenterX;
    const dy = clientY - this.joyCenterY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const ang = Math.atan2(dy, dx);
    const rx = clamped * Math.cos(ang);
    const ry = clamped * Math.sin(ang);
    this.joyVecX = rx / maxR;
    this.joyVecZ = -ry / maxR; // Pushing up on stick = +1 forward!
    this.touchSprint = dist > maxR * 0.88;
    if (this.joyKnobEl) {
      this.joyKnobEl.style.transform = `translate(calc(-50% + ${rx}px), calc(-50% + ${ry}px))`;
    }
  }

  public consumeFrameInput(): WildsInput {
    let moveX = this.joyVecX;
    let moveZ = this.joyVecZ;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ -= 1;

    const mag = Math.hypot(moveX, moveZ);
    if (mag > 1) {
      moveX /= mag;
      moveZ /= mag;
    }

    const out: WildsInput = {
      moveX,
      moveZ,
      cameraYaw: this.cameraYaw,
      cameraPitch: this.cameraPitch,
      sprint: this.touchSprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      jumpPressed: this.pendingJump,
      attackPressed: this.pendingAttack,
      dodgePressed: this.pendingDodge,
      interactPressed: this.pendingInteract,
      ultrahandTogglePressed: false,
      powerTogglePressed: this.pendingPower,
      rotatePartPressed: this.pendingRotate,
      bowHeld: this.bowHeld,
      bowReleasePressed: this.pendingBowRelease,
      gliderTogglePressed: this.pendingGlider,
      lockOnTogglePressed: this.pendingLockOn,
      scrollDelta: this.pendingScroll,
    };

    this.pendingJump = false;
    this.pendingAttack = false;
    this.pendingDodge = false;
    this.pendingInteract = false;
    this.pendingPower = false;
    this.pendingRotate = false;
    this.pendingGlider = false;
    this.pendingBowRelease = false;
    this.pendingLockOn = false;
    this.pendingScroll = 0;

    return out;
  }

  public applyCameraAutoFollow(
    playerYaw: number,
    moveX: number,
    moveZ: number,
    lockedYaw: number | null,
    dt: number
  ): void {
    const nowSec = performance.now() * 0.001;
    const isManualOrbiting = this.dragPointerId !== null || nowSec - this.lastOrbitTime < 1.35;

    if (lockedYaw !== null && !this.bowHeld) {
      let diff = ((lockedYaw - this.cameraYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      this.cameraYaw += diff * Math.min(1, dt * 6.5);
      return;
    }

    // Gentle auto-follow behind Chibikko when strafing/turning without manual camera drag
    if (!isManualOrbiting && !this.bowHeld && Math.abs(moveX) > 0.25 && moveZ >= -0.2) {
      let diff = ((playerYaw - this.cameraYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      this.cameraYaw += diff * Math.min(1, dt * 1.45);
    }
  }

  public triggerAttack(): void {
    this.pendingAttack = true;
  }
}
