import * as THREE from 'three';

let cachedGradient: THREE.DataTexture | null = null;
let cachedFaceTex: THREE.CanvasTexture | null = null;
let cachedTieTex: THREE.CanvasTexture | null = null;

export function getToonGradientMap(): THREE.DataTexture {
  if (cachedGradient) return cachedGradient;
  // 4-band crisp anime/TotK cel-shading gradient in safe RGBAFormat for all WebGL2 drivers
  const data = new Uint8Array([
    86, 86, 86, 255,
    148, 148, 148, 255,
    210, 210, 210, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedGradient = tex;
  return tex;
}

export function makeToonMat(
  color: THREE.ColorRepresentation,
  opts: {
    emissive?: THREE.ColorRepresentation;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
    vertexColors?: boolean;
    map?: THREE.Texture;
  } = {}
): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: getToonGradientMap(),
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
    vertexColors: opts.vertexColors ?? false,
    map: opts.map ?? null,
  });
}

/** High-contrast stylized chibi boss face canvas texture inspired by gang.jpg. */
export function getChibikkoFaceTexture(): THREE.CanvasTexture {
  if (cachedFaceTex) return cachedFaceTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Base warm peach skin
  ctx.fillStyle = '#f3b794';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle forehead blush / top tint
  const grad = ctx.createRadialGradient(256, 240, 40, 256, 256, 220);
  grad.addColorStop(0, '#ffd0b3');
  grad.addColorStop(1, '#e89d76');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Rosy chibi cheek oval + slanted anime marks
  ctx.fillStyle = 'rgba(232, 92, 74, 0.32)';
  ctx.beginPath();
  ctx.ellipse(172, 294, 28, 16, 0, 0, Math.PI * 2);
  ctx.ellipse(340, 294, 28, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#c45a3d';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const [cx, cy] of [
    [164, 292],
    [176, 294],
    [336, 294],
    [348, 292],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(cx - 3, cy - 6);
    ctx.lineTo(cx + 3, cy + 5);
    ctx.stroke();
  }

  // Intense white sclera + determined dark iris (eyes centered around UV x=256)
  for (const dir of [-1, 1] as const) {
    const ex = 256 + dir * 56;
    const ey = 238;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 26, 22, dir * -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#291712';
    ctx.lineWidth = 4.5;
    ctx.stroke();

    // Pupil
    ctx.fillStyle = '#1b1414';
    ctx.beginPath();
    ctx.arc(ex - dir * 2, ey + 1, 12, 0, Math.PI * 2);
    ctx.fill();

    // Crisp vinyl specular highlight
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - dir * 5 - 3, ey - 4, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Signature HUGE angled thick black gang-boss eyebrows!
  ctx.fillStyle = '#1a1618';
  for (const dir of [-1, 1] as const) {
    ctx.save();
    ctx.translate(256 + dir * 56, 200);
    ctx.rotate(dir * -0.28);
    ctx.beginPath();
    ctx.roundRect(-34, -12, 68, 21, 9);
    ctx.fill();
    ctx.restore();
  }

  // Forehead determination crease
  ctx.strokeStyle = '#a86446';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(222, 168);
  ctx.quadraticCurveTo(256, 178, 290, 168);
  ctx.stroke();

  // Fierce shouting/smiling gang boss mouth with bold white teeth line
  ctx.fillStyle = '#6c181d';
  ctx.beginPath();
  ctx.roundRect(216, 306, 80, 44, 18);
  ctx.fill();
  ctx.strokeStyle = '#331412';
  ctx.lineWidth = 5;
  ctx.stroke();

  // Top teeth + red tongue
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(226, 310, 60, 12);
  ctx.fillStyle = '#e05555';
  ctx.beginPath();
  ctx.ellipse(256, 340, 22, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedFaceTex = tex;
  return tex;
}

export function getStripedTieTexture(): THREE.CanvasTexture {
  if (cachedTieTex) return cachedTieTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1e3a5f';
  ctx.fillRect(0, 0, 64, 128);
  ctx.fillStyle = '#94a3b8';
  for (let y = -32; y < 160; y += 26) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(64, y + 32);
    ctx.lineTo(64, y + 44);
    ctx.lineTo(0, y + 12);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedTieTex = tex;
  return tex;
}
