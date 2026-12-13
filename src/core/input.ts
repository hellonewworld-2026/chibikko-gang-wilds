import type { WildsInput } from '../sim/types';

export interface InputCallbacks {
  onToggleBuild: () => void;
  onToggleCraft: () => void;
  onToggleCrew: () => void;
  onCancelPlacement: () => void;
  onCanvasTapWorld: (screenX: number, screenY: number) => void;
}

export class WildsInputController {
  private readonly keys = new Set<string>();
  private joyVecX = 0;
  private joyVecY = 0;
  private joyPointerId: number | null = null;
  private joyCenterX = 0;
  private joyCenterY = 0;
  private touchSprint = false;

  private pendingAction = false;
  private actionHeld = false;
  private pendingInteract = false;
  private pendingTame = false;
  private pendingEat = false;

  public pointerScreenX = 0;
  public pointerScreenY = 0;
  public hasPointer = false;

  private readonly joyEl: HTMLElement | null;
  private readonly joyKnobEl: HTMLElement | null;
  private readonly isBlocked: () => boolean;
  private readonly cb: InputCallbacks;

  public constructor(
    canvas: HTMLCanvasElement,
    isBlocked: () => boolean,
    cb: InputCallbacks
  ) {
    this.isBlocked = isBlocked;
    this.cb = cb;
    this.joyEl = document.getElementById('touch-joystick');
    this.joyKnobEl = document.getElementById('touch-joystick-knob');

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    canvas.addEventListener('pointerdown', this.handleCanvasDown);
    canvas.addEventListener('pointermove', this.handleCanvasMove);
    window.addEventListener('pointermove', this.handleWindowMove);
    window.addEventListener('pointerup', this.handleWindowUp);
    window.addEventListener('pointercancel', this.handleWindowUp);
    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.cb.onCancelPlacement();
    });

    if (this.joyEl) {
      this.joyEl.addEventListener('pointerdown', this.handleJoyDown);
    }

    this.bindTouchButtons();
  }

  private bindTouchButtons(): void {
    const bind = (id: string, fn: () => void) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        fn();
      });
    };
    bind('tbtn-action', () => {
      this.pendingAction = true;
    });
    bind('tbtn-interact', () => {
      this.pendingInteract = true;
    });
    bind('tbtn-tame', () => {
      this.pendingTame = true;
    });
    bind('tbtn-eat', () => {
      this.pendingEat = true;
    });
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'Escape') {
      this.cb.onCancelPlacement();
      return;
    }
    if (this.isBlocked()) {
      if (e.code === 'KeyB') this.cb.onToggleBuild();
      if (e.code === 'KeyC') this.cb.onToggleCraft();
      if (e.code === 'KeyG') this.cb.onToggleCrew();
      return;
    }

    this.keys.add(e.code);
    if (e.repeat) return;

    switch (e.code) {
      case 'Space':
      case 'KeyJ':
        e.preventDefault();
        this.pendingAction = true;
        this.actionHeld = true;
        break;
      case 'KeyE':
        this.pendingInteract = true;
        break;
      case 'KeyT':
        this.pendingTame = true;
        break;
      case 'KeyQ':
        this.pendingEat = true;
        break;
      case 'KeyB':
        this.cb.onToggleBuild();
        break;
      case 'KeyC':
        this.cb.onToggleCraft();
        break;
      case 'KeyG':
        this.cb.onToggleCrew();
        break;
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === 'Space' || e.code === 'KeyJ') {
      this.actionHeld = false;
    }
  };

  private handleCanvasDown = (e: PointerEvent): void => {
    if (this.isBlocked()) return;
    if (e.button === 2) {
      this.cb.onCancelPlacement();
      return;
    }
    this.pointerScreenX = e.clientX;
    this.pointerScreenY = e.clientY;
    this.hasPointer = true;
    this.cb.onCanvasTapWorld(e.clientX, e.clientY);
  };

  private handleCanvasMove = (e: PointerEvent): void => {
    this.pointerScreenX = e.clientX;
    this.pointerScreenY = e.clientY;
    this.hasPointer = true;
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

  private handleWindowMove = (e: PointerEvent): void => {
    if (this.joyPointerId === e.pointerId) {
      this.updateJoy(e.clientX, e.clientY);
    }
  };

  private handleWindowUp = (e: PointerEvent): void => {
    if (this.joyPointerId === e.pointerId) {
      this.joyPointerId = null;
      this.joyVecX = 0;
      this.joyVecY = 0;
      this.touchSprint = false;
      if (this.joyKnobEl) {
        this.joyKnobEl.style.transform = 'translate(-50%, -50%)';
      }
    }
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
    this.joyVecY = ry / maxR;
    this.touchSprint = dist > maxR * 0.88;
    if (this.joyKnobEl) {
      this.joyKnobEl.style.transform = `translate(calc(-50% + ${rx}px), calc(-50% + ${ry}px))`;
    }
  }

  public triggerAction(): void {
    this.pendingAction = true;
  }

  public triggerInteract(): void {
    this.pendingInteract = true;
  }

  public triggerTame(): void {
    this.pendingTame = true;
  }

  public triggerEat(): void {
    this.pendingEat = true;
  }

  public consumeFrameInput(): WildsInput {
    let moveX = this.joyVecX;
    let moveY = this.joyVecY;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveY -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveY += 1;

    const mag = Math.hypot(moveX, moveY);
    if (mag > 1) {
      moveX /= mag;
      moveY /= mag;
    }

    const out: WildsInput = {
      moveX,
      moveY,
      sprint: this.touchSprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      actionHeld: this.actionHeld,
      actionPressed: this.pendingAction,
      interactPressed: this.pendingInteract,
      tamePressed: this.pendingTame,
      eatPressed: this.pendingEat,
    };

    this.pendingAction = false;
    this.pendingInteract = false;
    this.pendingTame = false;
    this.pendingEat = false;
    return out;
  }
}
