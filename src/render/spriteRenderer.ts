import type { SpriteAssetManager } from '../core/assets';

export interface SpriteDrawOptions {
  readonly x: number;
  readonly y: number;
  readonly scale?: number;
  readonly facing?: 1 | -1;
  readonly alpha?: number;
  readonly hitFlash?: boolean;
}

export interface AnimatedCharDrawOptions {
  readonly x: number;
  readonly y: number;
  readonly facingVisual: number;
  readonly moveAngle: number;
  readonly walkPhase: number;
  readonly moveRatio: number;
  readonly swingAnim?: number;
  readonly scale?: number;
  readonly hitFlash?: boolean;
}

export function drawContactShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  alpha = 0.28
): void {
  ctx.save();
  ctx.fillStyle = `rgba(15, 23, 42, ${alpha})`;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawManagedSprite(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  spriteId: string,
  opts: SpriteDrawOptions
): boolean {
  const loaded = assets.getSprite(spriteId);
  if (!loaded) return false;

  const { image, entry } = loaded;
  const dw = entry.displayWidth;
  const dh = entry.displayHeight;
  const baseScale = opts.scale ?? 1;
  const facingDefault = entry.facingDefault ?? 1;
  const flipX = opts.facing && opts.facing !== facingDefault ? -1 : 1;

  ctx.save();
  ctx.translate(opts.x, opts.y);
  if (opts.alpha !== undefined && opts.alpha < 1) ctx.globalAlpha *= opts.alpha;
  ctx.scale(baseScale * flipX, baseScale);

  ctx.drawImage(image, -dw * entry.anchorX, -dh * entry.anchorY, dw, dh);
  if (opts.hitFlash) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.42;
    ctx.drawImage(image, -dw * entry.anchorX, -dh * entry.anchorY, dw, dh);
  }
  ctx.restore();
  return true;
}

export function drawAnimatedCharacterSprite(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  spriteId: string,
  opts: AnimatedCharDrawOptions
): boolean {
  const loaded = assets.getSprite(spriteId);
  if (!loaded) return false;

  const { image, entry } = loaded;
  const dw = entry.displayWidth;
  const dh = entry.displayHeight;
  const baseScale = opts.scale ?? 1;
  const move = Math.max(0, Math.min(1, opts.moveRatio));
  const swing = opts.swingAnim ?? 0;

  const strideWave = Math.sin(opts.walkPhase * 2);
  const idleBreath = Math.sin(opts.walkPhase * 0.5) * 0.015 * (1 - move);
  const hop = move > 0.05 ? Math.abs(Math.sin(opts.walkPhase)) * 3.4 * move : 0;

  const squashY = 1 + strideWave * 0.06 * move + idleBreath + swing * 0.08;
  const squashX = 1 - strideWave * 0.05 * move - idleBreath * 0.6 - swing * 0.04;

  const dirSign = opts.facingVisual >= 0 ? 1 : -1;
  const walkLean = Math.sin(opts.walkPhase) * 0.055 * move + dirSign * 0.035 * move;
  const swingTilt = swing > 0 ? dirSign * Math.sin(swing * Math.PI) * 0.24 : 0;

  ctx.save();
  ctx.translate(opts.x, opts.y - hop);
  ctx.rotate(walkLean + swingTilt);

  if (entry.sheet) {
    const dirs = Math.max(1, entry.sheet.directions);
    const frames = Math.max(1, entry.sheet.framesPerDir);
    const relAngle =
      (((Math.PI / 2 - opts.moveAngle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const dirIdx = Math.round((relAngle / (Math.PI * 2)) * dirs) % dirs;
    const frameIdx =
      move > 0.08
        ? Math.floor((((opts.walkPhase / (Math.PI * 2)) % 1) + 1) % 1 * frames) % frames
        : 0;

    const sxPx = frameIdx * entry.sheet.frameWidth;
    const syPx = dirIdx * entry.sheet.frameHeight;

    ctx.scale(baseScale * squashX, baseScale * squashY);
    ctx.drawImage(
      image,
      sxPx,
      syPx,
      entry.sheet.frameWidth,
      entry.sheet.frameHeight,
      -dw * entry.anchorX,
      -dh * entry.anchorY,
      dw,
      dh
    );
    if (opts.hitFlash) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.48;
      ctx.drawImage(
        image,
        sxPx,
        syPx,
        entry.sheet.frameWidth,
        entry.sheet.frameHeight,
        -dw * entry.anchorX,
        -dh * entry.anchorY,
        dw,
        dh
      );
    }
  } else {
    const facingDefault = entry.facingDefault ?? 1;
    const flipX = opts.facingVisual * facingDefault >= 0 ? 1 : -1;
    ctx.scale(baseScale * squashX * flipX, baseScale * squashY);
    ctx.drawImage(image, -dw * entry.anchorX, -dh * entry.anchorY, dw, dh);
    if (opts.hitFlash) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.48;
      ctx.drawImage(image, -dw * entry.anchorX, -dh * entry.anchorY, dw, dh);
    }
  }

  ctx.restore();
  return true;
}
