import * as THREE from 'three';

let cachedGradient: THREE.DataTexture | null = null;
let cachedSkinTex: THREE.CanvasTexture | null = null;
let cachedTieTex: THREE.CanvasTexture | null = null;
let cachedTerrainDetailTex: THREE.CanvasTexture | null = null;
let cachedStoneTex: THREE.CanvasTexture | null = null;
let cachedBarkTex: THREE.CanvasTexture | null = null;
let cachedContactShadowTex: THREE.CanvasTexture | null = null;

export function getToonGradientMap(): THREE.DataTexture {
  if (cachedGradient) return cachedGradient;
  // Soft 5-step Nintendo/Ghibli stylized shading ramp in WebGL2-safe RGBAFormat
  const data = new Uint8Array([
    102, 102, 108, 255,
    146, 146, 152, 255,
    188, 188, 192, 255,
    228, 228, 230, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 5, 1, THREE.RGBAFormat);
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

/** Smooth PVC vinyl / stylized Nintendo figurine PBR material matching gang.jpg shading. */
export function makeVinylMat(
  color: THREE.ColorRepresentation,
  opts: {
    roughness?: number;
    metalness?: number;
    emissive?: THREE.ColorRepresentation;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
    vertexColors?: boolean;
    map?: THREE.Texture;
    bumpMap?: THREE.Texture;
    bumpScale?: number;
  } = {}
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.52,
    metalness: opts.metalness ?? 0.04,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
    vertexColors: opts.vertexColors ?? false,
    map: opts.map ?? null,
    bumpMap: opts.bumpMap ?? null,
    bumpScale: opts.bumpScale ?? 0.08,
  });
}

/**
 * Subtle warm skin canvas texture for Chibikko Boss's head sphere:
 * All major features (thick V-brows, glossy eyes, nose, open shouting mouth, hair) are true 3D meshes!
 * This texture adds soft subsurface peach-blush gradient, rosy cheek strokes, and forehead creases.
 */
export function getChibikkoSkinTexture(): THREE.CanvasTexture {
  if (cachedSkinTex) return cachedSkinTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Warm vinyl-peach base
  ctx.fillStyle = '#f2b895';
  ctx.fillRect(0, 0, 512, 512);

  // Studio soft-box face highlight centered at front (u=0.5 -> x=256, y=245)
  const faceGlow = ctx.createRadialGradient(256, 232, 24, 256, 252, 195);
  faceGlow.addColorStop(0, '#ffd4b8');
  faceGlow.addColorStop(0.65, '#f2b895');
  faceGlow.addColorStop(1, '#dd9873');
  ctx.fillStyle = faceGlow;
  ctx.fillRect(0, 0, 512, 512);

  // Soft warm forehead furrow creases matching gang.jpg
  ctx.strokeStyle = 'rgba(154, 88, 60, 0.58)';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(222, 146);
  ctx.quadraticCurveTo(256, 156, 290, 146);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(154, 88, 60, 0.34)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(234, 134);
  ctx.quadraticCurveTo(256, 140, 278, 134);
  ctx.stroke();

  // Subtle rosy cheeks + gang.jpg signature dual slanted cheek blush marks
  for (const dir of [-1, 1] as const) {
    const cx = 256 + dir * 74;
    const cy = 286;
    const blush = ctx.createRadialGradient(cx, cy, 4, cx, cy, 34);
    blush.addColorStop(0, 'rgba(229, 98, 78, 0.36)');
    blush.addColorStop(1, 'rgba(229, 98, 78, 0)');
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.fill();

    // Two crisp diagonal blush ticks on outer cheek
    ctx.strokeStyle = 'rgba(194, 92, 66, 0.72)';
    ctx.lineWidth = 4.5;
    for (const off of [-8, 6] as const) {
      ctx.beginPath();
      ctx.moveTo(cx + off - 4, cy + 5);
      ctx.lineTo(cx + off + 4, cy - 6);
      ctx.stroke();
    }
  }

  // Soft nasolabial smile/shout crease lines framing mouth
  ctx.strokeStyle = 'rgba(164, 96, 68, 0.42)';
  ctx.lineWidth = 4;
  for (const dir of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(256 + dir * 32, 266);
    ctx.quadraticCurveTo(256 + dir * 56, 292, 256 + dir * 48, 332);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedSkinTex = tex;
  return tex;
}

export function getStripedTieTexture(): THREE.CanvasTexture {
  if (cachedTieTex) return cachedTieTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#25354f';
  ctx.fillRect(0, 0, 128, 256);

  // Crisp silver-grey & pale-blue diagonal stripes matching gang.jpg
  for (let y = -64; y < 320; y += 44) {
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(128, y - 54);
    ctx.lineTo(128, y - 34);
    ctx.lineTo(0, y + 20);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.moveTo(0, y + 20);
    ctx.lineTo(128, y - 34);
    ctx.lineTo(128, y - 28);
    ctx.lineTo(0, y + 26);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedTieTex = tex;
  return tex;
}

/** Painterly Zelda/Ghibli tileable grass-and-soil brushstroke detail texture for terrain. */
export function getPainterlyTerrainTexture(): THREE.CanvasTexture {
  if (cachedTerrainDetailTex) return cachedTerrainDetailTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Neutral bright base so vertex colors carry exact biome hues cleanly
  ctx.fillStyle = '#efefef';
  ctx.fillRect(0, 0, 512, 512);

  let s = 42071;
  const rnd = () => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  };

  // Soft organic seamless painterly shading (radial gradients, zero hard circles!)
  for (let i = 0; i < 64; i++) {
    const x = rnd() * 512;
    const y = rnd() * 512;
    const r = 34 + rnd() * 56;
    const bright = rnd() > 0.48;
    for (const ox of [-512, 0, 512]) {
      for (const oy of [-512, 0, 512]) {
        const cx = x + ox;
        const cy = y + oy;
        if (cx < -r || cx > 512 + r || cy < -r || cy > 512 + r) continue;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, bright ? 'rgba(255,255,255,0.09)' : 'rgba(155,162,145,0.08)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Delicate painterly grass/earth brushstrokes
  ctx.lineCap = 'round';
  for (let i = 0; i < 950; i++) {
    const x = rnd() * 512;
    const y = rnd() * 512;
    const len = 7 + rnd() * 14;
    const ang = -Math.PI * 0.5 + (rnd() - 0.5) * 0.65;
    ctx.strokeStyle = rnd() > 0.46 ? 'rgba(255,255,255,0.14)' : 'rgba(130,138,122,0.11)';
    ctx.lineWidth = 1.2 + rnd() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedTerrainDetailTex = tex;
  return tex;
}

/** Carved weathered stone masonry texture with moss for ancient ruins, arches, and sky islands. */
export function getStoneMasonryTexture(): THREE.CanvasTexture {
  if (cachedStoneTex) return cachedStoneTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#b9b4a8';
  ctx.fillRect(0, 0, 512, 512);

  let s = 91827;
  const rnd = () => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  };

  // Running-bond stone courses
  const rows = 8;
  const rowH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const cols = 4;
    const colW = 512 / cols;
    const shift = (r % 2) * (colW * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * colW + shift;
      const shade = 165 + Math.floor(rnd() * 34);
      ctx.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 12})`;
      ctx.fillRect(x + 3, y + 3, colW - 6, rowH - 6);
      // Subtle top stone highlight bevel
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(x + 3, y + 3, colW - 6, 4);
      // Mortar shadow
      ctx.strokeStyle = 'rgba(65, 62, 54, 0.55)';
      ctx.lineWidth = 4;
      ctx.strokeRect(x + 2, y + 2, colW - 4, rowH - 4);
    }
  }

  // Subtle carved Zonai swirl band + mossy patches
  for (let i = 0; i < 42; i++) {
    const mx = rnd() * 512;
    const my = rnd() * 512;
    ctx.fillStyle = 'rgba(74, 128, 72, 0.24)';
    ctx.beginPath();
    ctx.ellipse(mx, my, 10 + rnd() * 24, 6 + rnd() * 14, rnd() * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedStoneTex = tex;
  return tex;
}

/** Stylized vertical wood bark texture for tree trunks, signposts, and wooden planks. */
export function getWoodBarkTexture(): THREE.CanvasTexture {
  if (cachedBarkTex) return cachedBarkTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#7c4a26';
  ctx.fillRect(0, 0, 256, 256);

  let s = 51337;
  const rnd = () => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  };
  for (let i = 0; i < 110; i++) {
    const x = rnd() * 256;
    const w = 2 + rnd() * 7;
    ctx.fillStyle = rnd() > 0.45 ? 'rgba(52, 27, 11, 0.35)' : 'rgba(168, 114, 68, 0.28)';
    ctx.fillRect(x, 0, w, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedBarkTex = tex;
  return tex;
}

/** Soft radial contact shadow decal texture for grounding characters cleanly. */
export function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedContactShadowTex) return cachedContactShadowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.52)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.22)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  cachedContactShadowTex = tex;
  return tex;
}
