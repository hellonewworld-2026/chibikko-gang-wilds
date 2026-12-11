import * as THREE from 'three';
import type { CampfireSpot, EnemyEntity, GatherPickup } from '../sim/types';
import {
  getBiomeAt,
  getTerrainHeight,
  getTerrainNormal,
  getTrailFactor,
  RUIN_ARCHWAYS,
  SKY_ISLANDS,
  SKY_UPDRAFTS,
  WATER_LEVEL,
} from '../world/terrain';
import {
  getStoneMasonryTexture,
  getWoodBarkTexture,
  makeToonMat,
  makeVinylMat,
} from './toonMaterials';

/** Build rich multi-layered trees, mossy ruins arches, signposts, and rocks with instanced batching. */
export function buildDetailedWorldScenery(scene: THREE.Scene): {
  updraftRibbons: THREE.Mesh[];
  waterfalls: THREE.Mesh[];
} {
  const barkTex = getWoodBarkTexture();
  const stoneTex = getStoneMasonryTexture();

  const oakTrunks: Array<{ x: number; y: number; z: number; s: number; rot: number }> = [];
  const oakFoliage: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; color: string }> = [];
  const pineTrunks: Array<{ x: number; y: number; z: number; s: number; rot: number; snowy: boolean }> = [];
  const birchTrunks: Array<{ x: number; y: number; z: number; s: number }> = [];
  const birchLeaves: Array<{ x: number; y: number; z: number; s: number; color: string }> = [];
  const rocks: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; rot: number; col: string }> = [];

  let seed = 20261211;
  const rnd = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };

  for (let i = 0; i < 290; i++) {
    const x = (rnd() - 0.5) * 370;
    const z = (rnd() - 0.5) * 370;
    // Keep Starting Lookout & Base Camp sightline scenic & unobstructed
    if (Math.hypot(x, z - 66) < 15) continue;
    if (getTrailFactor(x, z) > 0.12) continue;

    const y = getTerrainHeight(x, z);
    if (y < WATER_LEVEL + 0.65) continue;
    const n = getTerrainNormal(x, z);
    if (n.y < 0.76) continue;

    const biome = getBiomeAt(x, z);
    if (i % 5 === 0) {
      const s = 0.75 + rnd() * 1.25;
      rocks.push({
        x,
        y: y + 0.32 * s,
        z,
        sx: s * (1.15 + rnd() * 0.4),
        sy: s * (0.68 + rnd() * 0.32),
        sz: s * (0.95 + rnd() * 0.35),
        rot: rnd() * Math.PI * 2,
        col: biome === 'snow' ? '#94a3b8' : biome === 'ruins' ? '#a89f8d' : '#6b7280',
      });
    } else if (biome === 'snow' || biome === 'forest') {
      pineTrunks.push({ x, y, z, s: 0.9 + rnd() * 0.75, rot: rnd() * Math.PI * 2, snowy: biome === 'snow' });
    } else {
      // Multi-cluster stylized broadleaf oak!
      const s = 0.85 + rnd() * 0.72;
      oakTrunks.push({ x, y, z, s, rot: rnd() * Math.PI * 2 });
      const basePalette =
        biome === 'ruins'
          ? ['#ca8a04', '#d97706', '#a16207']
          : ['#2e9e45', '#3cb84d', '#23823a', '#52c856'];
      // 5 overlapping foliage puffs per oak tree for lush Ghibli/Zelda silhouette!
      const offsets = [
        [0, 3.6, 0, 1.65],
        [-0.95, 2.9, 0.55, 1.2],
        [0.95, 3.05, 0.4, 1.25],
        [0.1, 2.95, -0.95, 1.22],
        [-0.35, 4.15, -0.15, 1.15],
      ];
      for (const [ox, oy, oz, r] of offsets) {
        oakFoliage.push({
          x: x + ox * s,
          y: y + oy * s,
          z: z + oz * s,
          sx: r * s * 1.08,
          sy: r * s * 0.88,
          sz: r * s * 1.05,
          color: basePalette[Math.floor(rnd() * basePalette.length)],
        });
      }
    }
  }

  // Golden Sky Island Birches
  for (const isl of SKY_ISLANDS) {
    if (isl.isBossArena) continue;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.35;
      const bx = isl.x + Math.cos(a) * (isl.radius * 0.6);
      const bz = isl.z + Math.sin(a) * (isl.radius * 0.6);
      const s = 0.88 + (k % 3) * 0.14;
      birchTrunks.push({ x: bx, y: isl.y, z: bz, s });
      for (const [ox, oy, oz, r] of [
        [0, 3.3, 0, 1.35],
        [-0.75, 2.75, 0.45, 0.98],
        [0.75, 2.85, -0.35, 1.0],
        [0.1, 3.85, 0.1, 0.92],
      ]) {
        birchLeaves.push({
          x: bx + ox * s,
          y: isl.y + oy * s,
          z: bz + oz * s,
          s: r * s,
          color: k % 2 === 0 ? '#facc15' : '#f59e0b',
        });
      }
    }
  }

  const dummy = new THREE.Object3D();
  const c = new THREE.Color();

  // Instanced Oak Trunks & Layered Foliage Clusters
  if (oakTrunks.length > 0) {
    const trunkMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.24, 0.44, 2.8, 8),
      makeVinylMat('#784421', { map: barkTex, roughness: 0.86 }),
      oakTrunks.length
    );
    trunkMesh.castShadow = true;
    trunkMesh.receiveShadow = true;
    oakTrunks.forEach((t, i) => {
      dummy.position.set(t.x, t.y + 1.3 * t.s, t.z);
      dummy.rotation.set(0.05, t.rot, 0.04);
      dummy.scale.setScalar(t.s);
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(i, dummy.matrix);
    });
    scene.add(trunkMesh);

    const leafMesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1.0, 0),
      makeToonMat('#ffffff'),
      oakFoliage.length
    );
    leafMesh.castShadow = true;
    leafMesh.receiveShadow = false;
    oakFoliage.forEach((f, i) => {
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(i * 0.4, i * 0.7, 0);
      dummy.scale.set(f.sx, f.sy, f.sz);
      dummy.updateMatrix();
      leafMesh.setMatrixAt(i, dummy.matrix);
      leafMesh.setColorAt(i, c.set(f.color));
    });
    scene.add(leafMesh);
  }

  // Instanced Multi-Tiered Pine / Snow Pine Trees
  if (pineTrunks.length > 0) {
    const pTrunk = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.18, 0.34, 2.4, 7),
      makeToonMat('#5c3317', { map: barkTex }),
      pineTrunks.length
    );
    pTrunk.castShadow = true;

    const pTier1 = new THREE.InstancedMesh(
      new THREE.ConeGeometry(1.85, 2.7, 7),
      makeToonMat('#ffffff'),
      pineTrunks.length
    );
    const pTier2 = new THREE.InstancedMesh(
      new THREE.ConeGeometry(1.42, 2.4, 7),
      makeToonMat('#ffffff'),
      pineTrunks.length
    );
    const pTier3 = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.95, 2.0, 7),
      makeToonMat('#ffffff'),
      pineTrunks.length
    );
    pTier1.castShadow = true;

    pineTrunks.forEach((pt, i) => {
      dummy.position.set(pt.x, pt.y + 1.1 * pt.s, pt.z);
      dummy.rotation.set(0, pt.rot, 0);
      dummy.scale.setScalar(pt.s);
      dummy.updateMatrix();
      pTrunk.setMatrixAt(i, dummy.matrix);

      const colBase = pt.snowy ? '#2b5848' : '#1b5e2e';
      const colMid = pt.snowy ? '#6c9c8e' : '#257039';
      const colTop = pt.snowy ? '#f1f5f9' : '#2f8545';

      dummy.position.set(pt.x, pt.y + 2.45 * pt.s, pt.z);
      dummy.updateMatrix();
      pTier1.setMatrixAt(i, dummy.matrix);
      pTier1.setColorAt(i, c.set(colBase));

      dummy.position.set(pt.x, pt.y + 3.95 * pt.s, pt.z);
      dummy.updateMatrix();
      pTier2.setMatrixAt(i, dummy.matrix);
      pTier2.setColorAt(i, c.set(colMid));

      dummy.position.set(pt.x, pt.y + 5.25 * pt.s, pt.z);
      dummy.updateMatrix();
      pTier3.setMatrixAt(i, dummy.matrix);
      pTier3.setColorAt(i, c.set(colTop));
    });
    scene.add(pTrunk, pTier1, pTier2, pTier3);
  }

  // Golden Sky Birches
  if (birchTrunks.length > 0) {
    const bTrunk = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.16, 0.28, 2.7, 7),
      makeToonMat('#e7e5e4'),
      birchTrunks.length
    );
    birchTrunks.forEach((b, i) => {
      dummy.position.set(b.x, b.y + 1.3 * b.s, b.z);
      dummy.rotation.set(0, i, 0);
      dummy.scale.setScalar(b.s);
      dummy.updateMatrix();
      bTrunk.setMatrixAt(i, dummy.matrix);
    });
    const bLeaves = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1.0, 0),
      makeToonMat('#ffffff', { emissive: '#ca8a04', emissiveIntensity: 0.14 }),
      birchLeaves.length
    );
    birchLeaves.forEach((bl, i) => {
      dummy.position.set(bl.x, bl.y, bl.z);
      dummy.scale.set(bl.s * 1.1, bl.s * 0.85, bl.s * 1.1);
      dummy.updateMatrix();
      bLeaves.setMatrixAt(i, dummy.matrix);
      bLeaves.setColorAt(i, c.set(bl.color));
    });
    scene.add(bTrunk, bLeaves);
  }

  // Sculpted Boulders
  if (rocks.length > 0) {
    const rockMesh = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(1.15, 0),
      makeVinylMat('#ffffff', { map: stoneTex, roughness: 0.9 }),
      rocks.length
    );
    rockMesh.castShadow = true;
    rockMesh.receiveShadow = true;
    rocks.forEach((r, i) => {
      dummy.position.set(r.x, r.y, r.z);
      dummy.rotation.set(r.rot * 0.4, r.rot, r.rot * 0.2);
      dummy.scale.set(r.sx, r.sy, r.sz);
      dummy.updateMatrix();
      rockMesh.setMatrixAt(i, dummy.matrix);
      rockMesh.setColorAt(i, c.set(r.col));
    });
    scene.add(rockMesh);
  }

  // =========================================================================
  // ANCIENT MOSSY RUINS ARCHWAYS & WOODEN TRAIL SIGNPOSTS
  // =========================================================================
  const ruinMat = makeVinylMat('#d6d0c0', { map: stoneTex, roughness: 0.85 });
  const runeMat = makeVinylMat('#2dd4bf', { emissive: '#14b8a6', emissiveIntensity: 0.9, roughness: 0.25 });

  for (const arch of RUIN_ARCHWAYS) {
    const grp = new THREE.Group();
    const y = getTerrainHeight(arch.x, arch.z);
    grp.position.set(arch.x, y, arch.z);
    grp.rotation.y = arch.yaw;
    grp.scale.setScalar(arch.scale);

    for (const side of [-1, 1] as const) {
      const colBase = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.7, 1.35), ruinMat);
      colBase.position.set(side * 3.1, 0.35, 0);
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.05, 4.4, 1.05), ruinMat);
      col.position.set(side * 3.1, 2.55, 0);
      col.castShadow = true;
      col.receiveShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.45, 1.4), ruinMat);
      cap.position.set(side * 3.1, 4.85, 0);
      grp.add(colBase, col, cap);
    }

    // Carved overhead lintel beam + glowing Zonai keystone
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(7.9, 0.95, 1.3), ruinMat);
    lintel.position.set(0, 5.45, 0);
    lintel.castShadow = true;
    const keystone = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), runeMat);
    keystone.position.set(0, 5.45, 0);
    keystone.scale.set(1.1, 1.1, 1.6);
    grp.add(lintel, keystone);

    scene.add(grp);
  }

  // Trail Signposts near Base Camp fork
  const signPostMat = makeVinylMat('#7c4a26', { map: barkTex, roughness: 0.82 });
  for (const [sx, sz, syaw] of [
    [3.8, 56.5, -0.4],
    [-16, 48, 0.65],
    [22, 40, -1.1],
  ] as const) {
    const sg = new THREE.Group();
    sg.position.set(sx, getTerrainHeight(sx, sz), sz);
    sg.rotation.y = syaw;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.0, 7), signPostMat);
    post.position.y = 1.0;
    post.castShadow = true;
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.36, 0.1), signPostMat);
    board.position.set(0.28, 1.62, 0);
    board.rotation.z = -0.04;
    sg.add(post, board);
    scene.add(sg);
  }

  // =========================================================================
  // SCULPTED FLOATING SKY ISLANDS (Tiered Stonework, Vines, Waterfalls & Updrafts)
  // =========================================================================
  const topGrassMat = makeVinylMat('#eab308', { roughness: 0.72, emissive: '#785a12', emissiveIntensity: 0.16 });
  const skyStoneMat = makeVinylMat('#cfc6b4', {
    map: stoneTex,
    roughness: 0.84,
    emissive: '#64748b',
    emissiveIntensity: 0.34,
  });
  const ruinGoldMat = makeVinylMat('#d69a32', {
    map: stoneTex,
    roughness: 0.56,
    emissive: '#7c5318',
    emissiveIntensity: 0.22,
  });
  const vineMat = makeVinylMat('#2d8a4e', { roughness: 0.75 });
  const waterfallMat = makeToonMat('#7dd3fc', {
    emissive: '#38bdf8',
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.52,
    side: THREE.DoubleSide,
  });

  const waterfalls: THREE.Mesh[] = [];

  for (const isl of SKY_ISLANDS) {
    const grp = new THREE.Group();
    grp.position.set(isl.x, isl.y, isl.z);

    // Golden-birch lawn deck with beveled stone curb
    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(isl.radius, isl.radius * 0.97, 1.15, 22),
      topGrassMat
    );
    deck.position.y = -0.58;
    deck.receiveShadow = true;
    grp.add(deck);

    const curb = new THREE.Mesh(
      new THREE.CylinderGeometry(isl.radius * 1.02, isl.radius * 0.94, 1.4, 16),
      skyStoneMat
    );
    curb.position.y = -1.65;
    grp.add(curb);

    // Multi-tier sculpted craggy rock underside (replaces plain sharp cone!)
    const midRock = new THREE.Mesh(
      new THREE.CylinderGeometry(isl.radius * 0.88, isl.radius * 0.56, isl.thickness * 0.55, 11),
      skyStoneMat
    );
    midRock.position.y = -2.35 - isl.thickness * 0.27;
    grp.add(midRock);

    const tipRock = new THREE.Mesh(
      new THREE.ConeGeometry(isl.radius * 0.55, isl.thickness * 0.65, 9),
      skyStoneMat
    );
    tipRock.rotation.x = Math.PI;
    tipRock.position.y = -2.35 - isl.thickness * 0.55 - isl.thickness * 0.32;
    grp.add(tipRock);

    // Carved temple pillars & hanging emerald vines around rim
    const pillarCount = isl.isBossArena ? 8 : 5;
    for (let i = 0; i < pillarCount; i++) {
      const ang = (i / pillarCount) * Math.PI * 2;
      const px = Math.cos(ang) * (isl.radius - 1.5);
      const pz = Math.sin(ang) * (isl.radius - 1.5);
      const pH = isl.isBossArena ? 5.2 : 3.2;
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.15, pH, 1.15), ruinGoldMat);
      col.position.set(px, pH * 0.5, pz);
      col.castShadow = true;
      grp.add(col);

      const brazier = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), runeMat);
      brazier.position.set(px, pH + 0.42, pz);
      grp.add(brazier);

      // Hanging vines dangling under rim
      const vine = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.04, 4.5 + (i % 3) * 1.8, 5), vineMat);
      vine.position.set(px * 1.02, -3.5, pz * 1.02);
      grp.add(vine);
    }

    // Translucent waterfall ribbon spilling off edge of Sky Islands!
    if (!isl.isBossArena) {
      const wf = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 19), waterfallMat);
      wf.position.set(0, -10.0, isl.radius - 0.1);
      grp.add(wf);
      waterfalls.push(wf);
    }

    scene.add(grp);
  }

  // Spiraling Luminous Updraft Wind Columns
  const windMat = makeToonMat('#a7f3d0', {
    emissive: '#34d399',
    emissiveIntensity: 0.78,
    transparent: true,
    opacity: 0.44,
    side: THREE.DoubleSide,
  });
  const updraftRibbons: THREE.Mesh[] = [];
  for (const up of SKY_UPDRAFTS) {
    const h = up.yTop - up.yBottom;
    const rings = Math.max(5, Math.floor(h / 3.8));
    for (let r = 0; r < rings; r++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(up.radius * (0.64 + (r % 2) * 0.12), 0.11, 6, 22, Math.PI * 1.45),
        windMat
      );
      ring.rotation.x = Math.PI * 0.5;
      ring.rotation.z = r * 1.1;
      ring.position.set(up.x, up.yBottom + (r / rings) * h, up.z);
      ring.userData = { yMin: up.yBottom, yMax: up.yTop, speed: up.liftSpeed * 0.5 };
      scene.add(ring);
      updraftRibbons.push(ring);
    }
  }

  return { updraftRibbons, waterfalls };
}

/** Recognizable 3D sculpted gatherable items instead of plain colored polyhedra! */
export function createDetailedPickupMesh(pck: Readonly<GatherPickup>): THREE.Group {
  const g = new THREE.Group();
  const id = pck.materialId;

  if (id === 'apple') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), makeVinylMat('#e11d48', { roughness: 0.25 }));
    body.scale.set(1.05, 0.94, 1.05);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.2, 6), makeVinylMat('#78350f'));
    stem.position.y = 0.34;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), makeVinylMat('#22c55e', { roughness: 0.45 }));
    leaf.scale.set(1.4, 0.28, 0.75);
    leaf.position.set(0.14, 0.36, 0);
    leaf.rotation.z = 0.35;
    g.add(body, stem, leaf);
  } else if (id === 'spicy_pepper') {
    const pod = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.56, 9), makeVinylMat('#ea580c', { emissive: '#c2410c', emissiveIntensity: 0.25, roughness: 0.28 }));
    pod.rotation.z = 0.35;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.14, 0.12, 7), makeVinylMat('#16a34a'));
    cap.position.set(-0.08, 0.26, 0);
    g.add(pod, cap);
  } else if (id === 'shroom') {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.34, 8), makeVinylMat('#fef3c7'));
    stem.position.y = -0.1;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), makeVinylMat('#f59e0b', { roughness: 0.42 }));
    cap.position.y = 0.05;
    g.add(stem, cap);
  } else if (id === 'stamina_herb') {
    const mat = makeVinylMat('#22c55e', { emissive: '#15803d', emissiveIntensity: 0.2 });
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.58, 6), mat);
      blade.rotation.set(0.28, (i * Math.PI * 2) / 3, 0.25);
      blade.position.y = 0.1;
      g.add(blade);
    }
  } else if (id === 'raw_meat') {
    const meat = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 10), makeVinylMat('#e11d48', { roughness: 0.48 }));
    meat.rotation.x = Math.PI * 0.5;
    const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.52, 8), makeVinylMat('#f8fafc'));
    bone.rotation.z = Math.PI * 0.5;
    g.add(meat, bone);
  } else if (id === 'wood') {
    const logMat = makeVinylMat('#8b4e24', { map: getWoodBarkTexture(), roughness: 0.85 });
    for (const [lx, ly] of [[-0.14, 0], [0.14, 0], [0, 0.18]]) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.62, 7), logMat);
      log.rotation.z = Math.PI * 0.5;
      log.position.set(0, ly, lx);
      g.add(log);
    }
  } else if (id === 'ice_crystal' || id === 'fire_ruby') {
    const col = id === 'ice_crystal' ? '#38bdf8' : '#f97316';
    const mat = makeVinylMat(col, { emissive: col, emissiveIntensity: 0.72, roughness: 0.15 });
    const main = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), mat);
    main.scale.set(0.85, 1.45, 0.85);
    const sub = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), mat);
    sub.position.set(0.18, -0.05, 0.08);
    sub.rotation.z = -0.45;
    g.add(main, sub);
  } else if (id === 'zonai_fan_part') {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.06, 8, 16), makeVinylMat('#0f766e', { metalness: 0.45 }));
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), makeVinylMat('#2dd4bf', { emissive: '#14b8a6', emissiveIntensity: 0.8 }));
    g.add(rim, core);
  } else {
    const col = id === 'iron_spike' ? '#cbd5e1' : id === 'flint' ? '#475569' : '#78716c';
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), makeVinylMat(col, { roughness: 0.72, metalness: id === 'iron_spike' ? 0.65 : 0.05 }));
    g.add(rock);
  }

  g.traverse((obj) => {
    if (obj instanceof THREE.Mesh) obj.castShadow = true;
  });
  g.position.set(pck.x, pck.y + 0.42, pck.z);
  return g;
}

/** Detailed fieldstone-ring campfire with wooden A-frame tripod, cast-iron pot, and layered flame. */
export function createDetailedCampfireGroup(cf: Readonly<CampfireSpot>): {
  group: THREE.Group;
  flame: THREE.Group;
  light: THREE.PointLight;
} {
  const group = new THREE.Group();
  group.position.set(cf.x, cf.y, cf.z);

  const stoneMat = makeVinylMat('#64748b', { roughness: 0.9 });
  const logMat = makeVinylMat('#4a2511', { map: getWoodBarkTexture(), roughness: 0.88 });
  const ironMat = makeVinylMat('#1e293b', { roughness: 0.42, metalness: 0.65 });

  // Stone hearth ring
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), stoneMat);
    st.scale.set(1.15, 0.68, 0.95);
    st.position.set(Math.cos(a) * 0.82, 0.13, Math.sin(a) * 0.82);
    st.castShadow = true;
    group.add(st);
  }

  // Charred logs
  for (let i = 0; i < 4; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.25, 7), logMat);
    log.rotation.z = Math.PI * 0.44;
    log.rotation.y = (i / 4) * Math.PI;
    log.position.y = 0.16;
    group.add(log);
  }

  // Wooden 3-pole cooking tripod
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 2.05, 6), logMat);
    pole.position.set(Math.cos(a) * 0.56, 0.92, Math.sin(a) * 0.56);
    pole.rotation.z = Math.cos(a) * 0.28;
    pole.rotation.x = -Math.sin(a) * 0.28;
    pole.castShadow = true;
    group.add(pole);
  }

  // Cast-iron hanging cooking pot with glowing stew
  const pot = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
    ironMat
  );
  pot.rotation.x = Math.PI;
  pot.position.y = 1.05;
  pot.castShadow = true;
  const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.045, 8, 16), ironMat);
  potRim.rotation.x = Math.PI * 0.5;
  potRim.position.y = 0.92;
  const stew = new THREE.Mesh(
    new THREE.CircleGeometry(0.4, 14),
    makeVinylMat('#ea580c', { emissive: '#f59e0b', emissiveIntensity: 0.45 })
  );
  stew.rotation.x = -Math.PI * 0.5;
  stew.position.y = 0.9;
  group.add(pot, potRim, stew);

  // Layered animated flame group
  const flame = new THREE.Group();
  flame.position.y = 0.35;
  const outerFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.4, 0.95, 8),
    makeToonMat('#f97316', { emissive: '#ea580c', emissiveIntensity: 1.0, transparent: true, opacity: 0.9 })
  );
  outerFlame.position.y = 0.26;
  const innerFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.62, 7),
    makeToonMat('#fef08a', { emissive: '#fde047', emissiveIntensity: 1.0 })
  );
  innerFlame.position.y = 0.16;
  flame.add(outerFlame, innerFlame);
  group.add(flame);

  const light = new THREE.PointLight('#fb923c', 2.8, 18);
  light.position.y = 1.3;
  group.add(light);

  return { group, flame, light };
}

/** Upgraded multi-part enemies & towering ornate Sky Citadel Boss. */
export function createDetailedEnemyMesh(e: Readonly<EnemyEntity>): {
  group: THREE.Group;
  frozenShell: THREE.Mesh;
  windupRing: THREE.Mesh;
  laserBeam?: THREE.Mesh;
} {
  const group = new THREE.Group();
  let laserBeam: THREE.Mesh | undefined;
  const stoneTex = getStoneMasonryTexture();

  if (e.kind === 'sky_boss') {
    const armorMat = makeVinylMat('#475569', { map: stoneTex, roughness: 0.55, metalness: 0.32 });
    const goldMat = makeVinylMat('#d97706', { roughness: 0.32, metalness: 0.72 });
    const coreMat = makeVinylMat('#2dd4bf', { emissive: '#14b8a6', emissiveIntensity: 1.1, roughness: 0.18 });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.35, 4.3, 10), armorMat);
    body.position.y = 2.65;
    body.castShadow = true;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.65, 1.15, 8), goldMat);
    crown.position.y = 5.1;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.92, 0), coreMat);
    core.position.set(0, 2.9, -1.95);
    const coreRing = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.12, 8, 20), goldMat);
    coreRing.position.set(0, 2.9, -1.9);

    for (const side of [-1, 1] as const) {
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 10), goldMat);
      pauldron.position.set(side * 2.55, 4.1, 0);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.05, 3.0, 1.15), armorMat);
      arm.position.set(side * 2.75, 2.35, -0.3);
      arm.castShadow = true;
      group.add(pauldron, arm);
    }

    laserBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 16, 8),
      makeToonMat('#ef4444', { emissive: '#ef4444', emissiveIntensity: 1.2, transparent: true, opacity: 0.8 })
    );
    laserBeam.rotation.x = Math.PI * 0.5;
    laserBeam.position.set(0, 1.8, -8.8);
    laserBeam.visible = false;
    group.add(body, crown, core, coreRing, laserBeam);
  } else if (e.kind === 'boar') {
    const furMat = makeVinylMat('#6b371b', { roughness: 0.82 });
    const snoutMat = makeVinylMat('#f48b99', { roughness: 0.5 });
    const tuskMat = makeVinylMat('#fefce8', { roughness: 0.3 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.68, 14, 10), furMat);
    body.scale.set(0.92, 0.86, 1.38);
    body.position.y = 0.72;
    body.castShadow = true;
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.32, 10), snoutMat);
    snout.rotation.x = Math.PI * 0.5;
    snout.position.set(0, 0.65, -0.96);
    for (const side of [-1, 1] as const) {
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.26, 6), tuskMat);
      tusk.position.set(side * 0.22, 0.65, -0.95);
      tusk.rotation.set(-0.5, 0, side * -0.4);
      const legF = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.48, 7), furMat);
      legF.position.set(side * 0.32, 0.24, -0.42);
      const legB = legF.clone();
      legB.position.z = 0.42;
      group.add(tusk, legF, legB);
    }
    group.add(body, snout);
  } else {
    const jacketCol =
      e.kind === 'frost_guard' ? '#0369a1' : e.kind === 'ruin_construct' ? '#0f766e' : '#6b21a8';
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 1.02, 10), makeVinylMat(jacketCol, { roughness: 0.68 }));
    torso.position.y = 0.84;
    torso.castShadow = true;
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 14, 12),
      makeVinylMat(e.kind === 'ruin_construct' ? '#334155' : '#f1b491', { roughness: 0.42 })
    );
    head.position.y = 1.65;
    head.castShadow = true;

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.16, 0.12),
      makeVinylMat(e.kind === 'ruin_construct' ? '#2dd4bf' : '#111827', {
        emissive: e.kind === 'ruin_construct' ? '#14b8a6' : '#000000',
        emissiveIntensity: e.kind === 'ruin_construct' ? 0.9 : 0,
        roughness: 0.2,
      })
    );
    visor.position.set(0, 1.68, -0.39);

    // Distinct silhouette topper (pompadour / fur hood / Zonai crest)
    const crest = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.24, 0.55),
      makeVinylMat(e.kind === 'frost_guard' ? '#e2e8f0' : e.kind === 'ruin_construct' ? '#d97706' : '#1e1b4b')
    );
    crest.position.set(0, 2.02, -0.08);
    group.add(torso, head, visor, crest);

    if (e.kind === 'frost_guard') {
      const shield = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.95, 0.65),
        makeVinylMat('#38bdf8', { emissive: '#0284c7', emissiveIntensity: 0.35, transparent: true, opacity: 0.85 })
      );
      shield.position.set(-0.56, 0.92, -0.25);
      group.add(shield);
    }
  }

  const frozenShell = new THREE.Mesh(
    new THREE.OctahedronGeometry(e.kind === 'sky_boss' ? 3.6 : 1.35, 0),
    makeVinylMat('#7dd3fc', { transparent: true, opacity: 0.55, emissive: '#38bdf8', emissiveIntensity: 0.4, roughness: 0.15 })
  );
  frozenShell.position.y = e.kind === 'sky_boss' ? 2.6 : 1.1;
  frozenShell.visible = false;

  const windupRing = new THREE.Mesh(
    new THREE.RingGeometry(e.attackRange * 0.72, e.attackRange * 0.96, 24),
    makeToonMat('#ef4444', {
      emissive: '#ef4444',
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
    })
  );
  windupRing.rotation.x = -Math.PI * 0.5;
  windupRing.position.y = 0.16;
  windupRing.visible = false;

  group.add(frozenShell, windupRing);
  return { group, frozenShell, windupRing, laserBeam };
}
