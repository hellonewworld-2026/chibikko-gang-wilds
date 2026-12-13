import {
  POND_CENTER_X,
  POND_CENTER_Y,
  POND_RX,
  POND_RY,
  SPAWN_X,
  SPAWN_Y,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  isPointInWater,
} from '../sim/worldGen';

/**
 * Pre-renders a rich, painterly 2.5D wilderness map into an offscreen Canvas
 * (zero ctx.filter, blazing fast 60fps blit per frame!).
 */
export function buildWildernessGroundCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD_WIDTH;
  canvas.height = WORLD_HEIGHT;
  const ctx = canvas.getContext('2d')!;

  // 1. Rich Lush Meadow Base Gradient
  const baseGrad = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
  baseGrad.addColorStop(0, '#72826c'); // Northern rocky highland meadow
  baseGrad.addColorStop(0.28, '#5f9e4d'); // Upper slope grass
  baseGrad.addColorStop(0.55, '#6cb653'); // Sunlit starter clearing green
  baseGrad.addColorStop(0.85, '#59a349'); // Southern valley lush grass
  baseGrad.addColorStop(1, '#4b8f42');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  // 2. Biome Ground Patches (Soft radial watercolor blends — zero hard grid tiles!)
  let seed = 20261213;
  const rnd = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };

  // Western Deep Forest floor tint (full circle — zero straight seam!)
  const forestGrad = ctx.createRadialGradient(340, 1020, 80, 380, 1020, 620);
  forestGrad.addColorStop(0, 'rgba(38, 92, 52, 0.72)');
  forestGrad.addColorStop(0.65, 'rgba(46, 112, 58, 0.36)');
  forestGrad.addColorStop(1, 'rgba(46, 112, 58, 0)');
  ctx.fillStyle = forestGrad;
  ctx.beginPath();
  ctx.arc(380, 1020, 620, 0, Math.PI * 2);
  ctx.fill();

  // Northern Rocky Highland stone plateau (full circle — zero straight seam!)
  const highGrad = ctx.createRadialGradient(1220, 200, 90, 1220, 220, 680);
  highGrad.addColorStop(0, 'rgba(130, 134, 128, 0.85)');
  highGrad.addColorStop(0.55, 'rgba(138, 136, 120, 0.42)');
  highGrad.addColorStop(1, 'rgba(138, 136, 120, 0)');
  ctx.fillStyle = highGrad;
  ctx.beginPath();
  ctx.arc(1220, 220, 680, 0, Math.PI * 2);
  ctx.fill();

  // Eastern Warm Autumnal Wilds tint (full circle — zero straight seam!)
  const eastGrad = ctx.createRadialGradient(2040, 940, 90, 2000, 960, 560);
  eastGrad.addColorStop(0, 'rgba(176, 148, 86, 0.62)');
  eastGrad.addColorStop(0.65, 'rgba(154, 144, 80, 0.25)');
  eastGrad.addColorStop(1, 'rgba(154, 144, 80, 0)');
  ctx.fillStyle = eastGrad;
  ctx.beginPath();
  ctx.arc(2000, 960, 560, 0, Math.PI * 2);
  ctx.fill();

  // Soft sunlit starter meadow clearing glow
  const clearGrad = ctx.createRadialGradient(SPAWN_X, SPAWN_Y, 40, SPAWN_X, SPAWN_Y, 340);
  clearGrad.addColorStop(0, 'rgba(152, 214, 102, 0.45)');
  clearGrad.addColorStop(0.7, 'rgba(134, 198, 90, 0.16)');
  clearGrad.addColorStop(1, 'rgba(134, 198, 90, 0)');
  ctx.fillStyle = clearGrad;
  ctx.beginPath();
  ctx.arc(SPAWN_X, SPAWN_Y, 340, 0, Math.PI * 2);
  ctx.fill();

  // Organic grass mottling blobs
  for (let i = 0; i < 240; i++) {
    const x = rnd() * WORLD_WIDTH;
    const y = rnd() * WORLD_HEIGHT;
    const r = 45 + rnd() * 95;
    const bright = rnd() > 0.48;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, bright ? 'rgba(186, 230, 128, 0.16)' : 'rgba(34, 78, 42, 0.14)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle dirt path leading south from starter clearing to the freshwater spring pond!
  ctx.save();
  ctx.strokeStyle = 'rgba(189, 155, 104, 0.46)';
  ctx.lineWidth = 44;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(SPAWN_X, SPAWN_Y);
  ctx.quadraticCurveTo(SPAWN_X - 24, SPAWN_Y + 135, SPAWN_X + 6, POND_CENTER_Y - POND_RY + 8);
  ctx.stroke();
  ctx.restore();

  // 3. Sandy Riverbanks + Sparkling Freshwater River & Spring Pond
  const drawRiverPath = (extraWidth: number) => {
    ctx.beginPath();
    ctx.moveTo(0, 1375 + Math.sin(0) * 55);
    for (let x = 0; x <= WORLD_WIDTH; x += 40) {
      ctx.lineTo(x, 1375 + Math.sin(x * 0.0042) * 55);
    }
    ctx.lineWidth = 88 + extraWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  };

  // Warm golden sand shore
  ctx.save();
  ctx.strokeStyle = '#d9c08c';
  drawRiverPath(36);
  ctx.fillStyle = '#d9c08c';
  ctx.beginPath();
  ctx.ellipse(POND_CENTER_X, POND_CENTER_Y, POND_RX + 22, POND_RY + 18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Shallow turquoise rim
  ctx.strokeStyle = '#38c7dc';
  drawRiverPath(8);
  ctx.fillStyle = '#38c7dc';
  ctx.beginPath();
  ctx.ellipse(POND_CENTER_X, POND_CENTER_Y, POND_RX + 4, POND_RY + 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Deep crystal cerulean water
  ctx.strokeStyle = '#1588b8';
  drawRiverPath(-14);
  const pondGrad = ctx.createRadialGradient(
    POND_CENTER_X - 30,
    POND_CENTER_Y - 18,
    25,
    POND_CENTER_X,
    POND_CENTER_Y,
    POND_RX
  );
  pondGrad.addColorStop(0, '#2ab4d8');
  pondGrad.addColorStop(0.65, '#1588b8');
  pondGrad.addColorStop(1, '#0e6994');
  ctx.fillStyle = pondGrad;
  ctx.beginPath();
  ctx.ellipse(POND_CENTER_X, POND_CENTER_Y, POND_RX - 8, POND_RY - 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 4. Painterly Grass Blades, Pebbles & Meadow Wildflowers
  ctx.lineCap = 'round';
  for (let i = 0; i < 1600; i++) {
    const x = 30 + rnd() * (WORLD_WIDTH - 60);
    const y = 30 + rnd() * (WORLD_HEIGHT - 60);
    if (isPointInWater(x, y)) continue;

    if (y < 600 && rnd() < 0.45) {
      // Highland pebbles
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(100, 108, 114, 0.55)' : 'rgba(176, 178, 172, 0.45)';
      ctx.beginPath();
      ctx.ellipse(x, y, 4 + rnd() * 6, 2.5 + rnd() * 3, rnd() * 3, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    // Crisp 3-blade stylized grass tuft
    ctx.strokeStyle = rnd() > 0.45 ? 'rgba(42, 104, 38, 0.48)' : 'rgba(148, 214, 96, 0.46)';
    ctx.lineWidth = 1.6;
    for (let b = -1; b <= 1; b++) {
      ctx.beginPath();
      ctx.moveTo(x + b * 2.5, y);
      ctx.lineTo(x + b * 4.5, y - (5 + rnd() * 5));
      ctx.stroke();
    }

    // Occasional charming meadow wildflowers
    if (rnd() < 0.14 && y > 620) {
      const palette = ['#fef9c3', '#fde047', '#fbcfe8', '#bae6fd'];
      ctx.fillStyle = palette[Math.floor(rnd() * palette.length)];
      ctx.beginPath();
      ctx.arc(x + 2, y - 4, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return canvas;
}
