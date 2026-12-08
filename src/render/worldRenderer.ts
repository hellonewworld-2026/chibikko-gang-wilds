import * as THREE from 'three';
import { getEffectiveWeaponStats, getEquippedWeapon } from '../sim/fuse';
import type {
  Contraption,
  ContraptionPart,
  EnemyEntity,
  GatherPickup,
  MaterialId,
  UltrahandPartKind,
  WildsInput,
  WildsWorldState,
} from '../sim/types';
import {
  getBiomeAt,
  getTerrainHeight,
  getTerrainNormal,
  SKY_ISLANDS,
  SKY_UPDRAFTS,
  WATER_LEVEL,
  WORLD_HALF_EXTENT,
} from '../world/terrain';
import { createChibikkoModel, type ChibikkoVisualRig } from './chibikkoModel';
import { makeToonMat } from './toonMaterials';

export interface ProjectedOverlay {
  staminaScreen: { x: number; y: number } | null;
  popups: Array<{ x: number; y: number; text: string; color: string; alpha: number }>;
  enemyBars: Array<{ x: number; y: number; nameJa: string; ratio: number; isBoss: boolean }>;
}

const MATERIAL_COLORS: Record<MaterialId, string> = {
  apple: '#ef4444',
  spicy_pepper: '#f97316',
  shroom: '#f59e0b',
  stamina_herb: '#22c55e',
  raw_meat: '#fb7185',
  wood: '#92400e',
  flint: '#475569',
  boulder: '#78716c',
  iron_spike: '#cbd5e1',
  ice_crystal: '#38bdf8',
  fire_ruby: '#fb923c',
  zonai_fan_part: '#2dd4bf',
};

function buildPartMesh(kind: UltrahandPartKind, isPreview = false): THREE.Group {
  const g = new THREE.Group();
  const baseMat = (hex: string, emitHex?: string) =>
    makeToonMat(hex, {
      transparent: isPreview,
      opacity: isPreview ? 0.55 : 1,
      emissive: isPreview ? '#22c55e' : emitHex ?? '#000000',
      emissiveIntensity: isPreview ? 0.65 : emitHex ? 0.5 : 0,
    });

  if (kind === 'plank') {
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.22, 2.7), baseMat('#b45309'));
    board.castShadow = !isPreview;
    board.receiveShadow = true;
    g.add(board);
  } else if (kind === 'log') {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 2.8, 10), baseMat('#78350f'));
    log.rotation.x = Math.PI * 0.5;
    log.castShadow = !isPreview;
    g.add(log);
  } else if (kind === 'wheel') {
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.34, 14), baseMat('#1e293b'));
    tire.rotation.z = Math.PI * 0.5;
    tire.castShadow = !isPreview;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.38, 10), baseMat('#14b8a6', '#0d9488'));
    hub.rotation.z = Math.PI * 0.5;
    g.add(tire, hub);
  } else if (kind === 'fan') {
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.36, 14), baseMat('#334155'));
    housing.rotation.x = Math.PI * 0.5;
    housing.castShadow = !isPreview;
    const blades = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.06), baseMat('#2dd4bf', '#14b8a6'));
    blades.name = 'rotor';
    blades.position.z = -0.18;
    const blades2 = blades.clone();
    blades2.rotation.z = Math.PI * 0.5;
    blades.add(blades2);
    g.add(housing, blades);
  } else if (kind === 'rocket') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 1.15, 12), baseMat('#0f766e'));
    body.rotation.x = Math.PI * 0.5;
    body.castShadow = !isPreview;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.35, 12), baseMat('#2dd4bf', '#14b8a6'));
    nose.rotation.x = -Math.PI * 0.5;
    nose.position.z = -0.74;
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.9, 8), baseMat('#f97316', '#f97316'));
    flame.rotation.x = Math.PI * 0.5;
    flame.position.z = 0.98;
    flame.name = 'rocketFlame';
    flame.visible = false;
    g.add(body, nose, flame);
  } else {
    // steer control stick
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.52, 0.52), baseMat('#334155'));
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.72, 8), baseMat('#facc15'));
    bar.rotation.z = Math.PI * 0.5;
    bar.position.set(0, 0.34, -0.1);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), baseMat('#2dd4bf', '#14b8a6'));
    orb.position.set(0, 0.44, -0.1);
    g.add(ped, bar, orb);
  }
  return g;
}

export class WorldRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  private readonly dirLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly chibikko: ChibikkoVisualRig;

  private readonly shrineMeshes = new Map<string, THREE.Group>();
  private readonly campfireMeshes = new Map<string, { group: THREE.Group; flame: THREE.Mesh; light: THREE.PointLight }>();
  private readonly chestMeshes = new Map<string, { group: THREE.Group; lid: THREE.Object3D }>();
  private readonly pickupMeshes = new Map<string, THREE.Mesh>();
  private readonly enemyMeshes = new Map<
    string,
    {
      group: THREE.Group;
      frozenShell: THREE.Mesh;
      windupRing: THREE.Mesh;
      laserBeam?: THREE.Mesh;
    }
  >();
  private readonly arrowMeshes = new Map<string, THREE.Mesh>();
  private readonly loosePartMeshes = new Map<string, THREE.Group>();
  private readonly contraptionGroups = new Map<string, { group: THREE.Group; sig: string }>();
  private readonly vfxMeshes = new Map<number, THREE.Mesh>();
  private readonly updraftRings: THREE.Mesh[] = [];
  private readonly cloudMeshes: THREE.Mesh[] = [];

  private readonly ultrahandBeam: THREE.Line;
  private snapGhost: THREE.Group | null = null;
  private snapGhostKind: UltrahandPartKind | null = null;
  private waterMesh!: THREE.Mesh;

  private camX = 0;
  private camY = 12;
  private camZ = 84;
  private lookX = 0;
  private lookY = 8;
  private lookZ = 74;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#7ec8f2');
    this.scene.fog = new THREE.Fog('#bde4fa', 95, 295);

    this.camera = new THREE.PerspectiveCamera(54, 16 / 9, 0.3, 520);

    // Bright Zelda-inspired Sky Hemisphere + Crisp Sun Directional Light
    this.hemiLight = new THREE.HemisphereLight('#bfe9ff', '#587b4a', 0.92);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight('#fff7df', 1.65);
    this.dirLight.position.set(55, 95, 65);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 10;
    this.dirLight.shadow.camera.far = 260;
    const sd = 72;
    this.dirLight.shadow.camera.left = -sd;
    this.dirLight.shadow.camera.right = sd;
    this.dirLight.shadow.camera.top = sd;
    this.dirLight.shadow.camera.bottom = -sd;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    // Build Static 3D World Geometry
    this.buildTerrain();
    this.buildWaterAndClouds();
    this.buildSkyIslandsAndUpdrafts();
    this.buildInstancedScenery();

    // Articulated Chibikko Gang Boss Hero
    this.chibikko = createChibikkoModel();
    this.scene.add(this.chibikko.root);

    // Ultrahand Green Magic Beam
    const beamGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(0, 1, 0),
    ]);
    const beamMat = new THREE.LineBasicMaterial({ color: '#4ade80', transparent: true, opacity: 0.9 });
    this.ultrahandBeam = new THREE.Line(beamGeo, beamMat);
    this.ultrahandBeam.visible = false;
    this.scene.add(this.ultrahandBeam);
  }

  public resize(width: number, height: number, dpr = 1): void {
    const safeW = Math.max(2, width);
    const safeH = Math.max(2, height);
    this.renderer.setPixelRatio(Math.min(2, Math.max(1, dpr)));
    this.renderer.setSize(safeW, safeH, false);
    this.camera.aspect = safeW / safeH;
    this.camera.updateProjectionMatrix();
  }

  private buildTerrain(): void {
    const size = WORLD_HALF_EXTENT * 2;
    const segs = 148;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI * 0.5);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(x, z);
      pos.setY(i, y);

      const n = getTerrainNormal(x, z);
      const biome = getBiomeAt(x, z);

      if (y < WATER_LEVEL + 0.45) {
        c.set('#e5d19b'); // Warm sandy lake shore
      } else if (n.y < 0.72) {
        c.set(biome === 'snow' ? '#7b8798' : '#78685a'); // Crisp climbable cliff rock!
      } else if (biome === 'snow') {
        c.set('#f1f5f9');
      } else if (biome === 'forest') {
        c.set('#2e7d47');
      } else if (biome === 'ruins') {
        c.set('#c4a976');
      } else {
        // Stylized vibrant TotK meadow green with gentle variation
        const patch = Math.sin(x * 0.08) * Math.cos(z * 0.08);
        c.set(patch > 0 ? '#5ec250' : '#4bae42');
      }

      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const terrainMat = makeToonMat('#ffffff', { vertexColors: true });
    const mesh = new THREE.Mesh(geo, terrainMat);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  private buildWaterAndClouds(): void {
    const waterGeo = new THREE.PlaneGeometry(420, 420);
    waterGeo.rotateX(-Math.PI * 0.5);
    const waterMat = makeToonMat('#29b6f6', {
      transparent: true,
      opacity: 0.78,
      emissive: '#0284c7',
      emissiveIntensity: 0.2,
    });
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.position.y = WATER_LEVEL;
    this.scene.add(this.waterMesh);

    // Drifting stylized clouds hovering beneath Sky Islands
    const cloudMat = makeToonMat('#ffffff', { transparent: true, opacity: 0.88 });
    for (let i = 0; i < 18; i++) {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(6 + (i % 4) * 2.5, 1), cloudMat);
      puff.scale.set(1.8, 0.52, 1.3);
      puff.position.set(
        -150 + ((i * 53) % 300),
        22 + (i % 5) * 7,
        -150 + ((i * 89) % 300)
      );
      this.scene.add(puff);
      this.cloudMeshes.push(puff);
    }
  }

  private buildSkyIslandsAndUpdrafts(): void {
    const topGrassMat = makeToonMat('#eab308'); // Golden Zonai Sky birch grass
    const stoneMat = makeToonMat('#94a3b8');
    const ruinGoldMat = makeToonMat('#d97706');
    const glowMat = makeToonMat('#2dd4bf', { emissive: '#14b8a6', emissiveIntensity: 0.75 });

    for (const isl of SKY_ISLANDS) {
      const grp = new THREE.Group();
      grp.position.set(isl.x, isl.y, isl.z);

      // Golden sky lawn cylinder top
      const deck = new THREE.Mesh(new THREE.CylinderGeometry(isl.radius, isl.radius * 0.96, 1.2, 18), topGrassMat);
      deck.position.y = -0.6;
      deck.receiveShadow = true;
      grp.add(deck);

      // Craggy inverted stone underside cone
      const hull = new THREE.Mesh(
        new THREE.ConeGeometry(isl.radius * 0.94, isl.thickness, 12),
        stoneMat
      );
      hull.rotation.x = Math.PI;
      hull.position.y = -1.2 - isl.thickness * 0.5;
      grp.add(hull);

      // Decorative Zonai pillars on rim
      const pillarCount = isl.isBossArena ? 8 : 4;
      for (let i = 0; i < pillarCount; i++) {
        const ang = (i / pillarCount) * Math.PI * 2;
        const px = Math.cos(ang) * (isl.radius - 1.5);
        const pz = Math.sin(ang) * (isl.radius - 1.5);
        const col = new THREE.Mesh(
          new THREE.BoxGeometry(1.1, isl.isBossArena ? 4.8 : 2.8, 1.1),
          ruinGoldMat
        );
        col.position.set(px, isl.isBossArena ? 2.4 : 1.4, pz);
        col.castShadow = true;
        grp.add(col);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.35, 1.3), glowMat);
        cap.position.set(px, isl.isBossArena ? 4.9 : 2.9, pz);
        grp.add(cap);
      }

      this.scene.add(grp);
    }

    // Wind tunnel updraft columns connecting ground to Sky Islands
    const windMat = makeToonMat('#a7f3d0', {
      emissive: '#34d399',
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    });
    for (const up of SKY_UPDRAFTS) {
      const h = up.yTop - up.yBottom;
      const rings = Math.max(4, Math.floor(h / 4));
      for (let r = 0; r < rings; r++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(up.radius * 0.72, 0.12, 6, 18),
          windMat
        );
        ring.rotation.x = Math.PI * 0.5;
        ring.position.set(up.x, up.yBottom + (r / rings) * h, up.z);
        ring.userData = { yMin: up.yBottom, yMax: up.yTop, speed: up.liftSpeed * 0.55 };
        this.scene.add(ring);
        this.updraftRings.push(ring);
      }
    }
  }

  private buildInstancedScenery(): void {
    // Deterministic decorative trees, snow pines, golden sky birches, and boulders
    const trunkPositions: Array<{ x: number; y: number; z: number; scale: number; crown: string }> = [];
    const rockPositions: Array<{ x: number; y: number; z: number; scale: number }> = [];

    let seed = 1337;
    const rnd = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };

    for (let i = 0; i < 240; i++) {
      const x = (rnd() - 0.5) * 370;
      const z = (rnd() - 0.5) * 370;
      if (Math.hypot(x, z - 66) < 16) continue; // Keep spawn lookout & base camp open
      const y = getTerrainHeight(x, z);
      if (y < WATER_LEVEL + 0.65) continue;
      const n = getTerrainNormal(x, z);
      if (n.y < 0.78) continue;

      const biome = getBiomeAt(x, z);
      if (i % 5 === 0) {
        rockPositions.push({ x, y, z, scale: 0.7 + rnd() * 1.1 });
      } else {
        const crown =
          biome === 'snow'
            ? '#e2e8f0'
            : biome === 'forest'
            ? '#1b5e20'
            : biome === 'ruins'
            ? '#ca8a04'
            : '#22c55e';
        trunkPositions.push({ x, y, z, scale: 0.85 + rnd() * 0.7, crown });
      }
    }

    // Add golden birches on Sky Islands
    for (const isl of SKY_ISLANDS) {
      if (isl.isBossArena) continue;
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + 0.4;
        trunkPositions.push({
          x: isl.x + Math.cos(a) * (isl.radius * 0.58),
          y: isl.y,
          z: isl.z + Math.sin(a) * (isl.radius * 0.58),
          scale: 0.9,
          crown: '#facc15',
        });
      }
    }

    const dummy = new THREE.Object3D();

    // Instanced Trunks
    const trunks = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.24, 0.36, 2.4, 7),
      makeToonMat('#78350f'),
      trunkPositions.length
    );
    trunks.castShadow = true;

    const crowns = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(1.65, 1),
      makeToonMat('#ffffff'),
      trunkPositions.length
    );
    crowns.castShadow = true;
    const col = new THREE.Color();

    trunkPositions.forEach((t, idx) => {
      dummy.position.set(t.x, t.y + 1.1 * t.scale, t.z);
      dummy.scale.setScalar(t.scale);
      dummy.rotation.set(0, idx * 1.1, 0);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(t.x, t.y + 3.1 * t.scale, t.z);
      dummy.scale.set(t.scale * 1.05, t.scale * 1.15, t.scale * 1.05);
      dummy.updateMatrix();
      crowns.setMatrixAt(idx, dummy.matrix);
      crowns.setColorAt(idx, col.set(t.crown));
    });
    this.scene.add(trunks, crowns);

    // Instanced Boulders
    const rocks = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(1.2, 0),
      makeToonMat('#64748b'),
      rockPositions.length
    );
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    rockPositions.forEach((r, idx) => {
      dummy.position.set(r.x, r.y + 0.45 * r.scale, r.z);
      dummy.scale.set(r.scale * 1.2, r.scale * 0.85, r.scale);
      dummy.rotation.set(idx * 0.5, idx * 0.9, 0);
      dummy.updateMatrix();
      rocks.setMatrixAt(idx, dummy.matrix);
    });
    this.scene.add(rocks);
  }

  public syncAndRender(
    state: Readonly<WildsWorldState>,
    input: Readonly<WildsInput>,
    width: number,
    height: number
  ): ProjectedOverlay {
    this.syncLighting(state);
    this.syncShrines(state);
    this.syncCampfires(state);
    this.syncChests(state);
    this.syncPickups(state);
    this.syncEnemies(state);
    this.syncArrows(state);
    this.syncLooseParts(state);
    this.syncContraptions(state);
    this.syncUltrahandVfx(state);
    this.syncBurstVfx(state);

    // Animate Hero Chibikko Boss
    const eq = getEquippedWeapon(state);
    const eqStats = getEffectiveWeaponStats(eq);
    this.chibikko.update({
      x: state.player.x,
      y: state.player.y,
      z: state.player.z,
      yaw: state.player.yaw,
      mode: state.player.mode,
      walkPhase: state.player.walkPhase,
      attackTimer: state.player.attackAnimTimer,
      comboStep: state.player.comboStep,
      dodgeTimer: state.player.dodgeTimer,
      bowAiming: state.player.bowAiming,
      hasWeapon: eq !== null,
      fuseId: eq?.fuseId ?? null,
      weaponColor: eqStats.color,
      ultrahandActive: state.ultrahand.active,
      simTime: state.simTime,
    });

    // Animate water & clouds & updraft rings
    for (const r of this.updraftRings) {
      const ud = r.userData as { yMin: number; yMax: number; speed: number };
      r.position.y += 0.14;
      if (r.position.y > ud.yMax) r.position.y = ud.yMin;
    }
    for (const c of this.cloudMeshes) {
      c.position.x += 0.015;
      if (c.position.x > 180) c.position.x = -180;
    }

    // Update orbital third-person camera (cinematic sweep on title screen, snappy follow in-game)
    this.updateCamera(state, input);

    // Directional sun light follows player for sharp shadows everywhere
    this.dirLight.position.set(this.lookX + 36, this.lookY + 68, this.lookZ + 44);
    this.dirLight.target.position.set(this.lookX, this.lookY, this.lookZ);

    this.renderer.render(this.scene, this.camera);

    return this.computeProjectedOverlays(state, width, height);
  }

  private syncLighting(state: Readonly<WildsWorldState>): void {
    const t = state.timeOfDay;
    const dayBlend = Math.max(0, Math.sin(((t - 6) / 12) * Math.PI));
    const dusk = Math.exp(-Math.pow((t - 18.2) / 1.8, 2)) + Math.exp(-Math.pow((t - 6.0) / 1.5, 2));

    const skyColor = new THREE.Color('#0f172a')
      .lerp(new THREE.Color('#6ec6f5'), dayBlend)
      .lerp(new THREE.Color('#fb923c'), Math.min(0.65, dusk * 0.7));

    if (state.currentBiome === 'snow') {
      skyColor.lerp(new THREE.Color('#cbd5e1'), 0.32);
    } else if (state.currentBiome === 'sky') {
      skyColor.lerp(new THREE.Color('#38bdf8'), 0.25);
    }

    this.scene.background = skyColor;
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(skyColor);
    }
    this.dirLight.intensity = 0.45 + dayBlend * 1.25;
    this.hemiLight.intensity = 0.55 + dayBlend * 0.45;
  }

  private syncShrines(state: Readonly<WildsWorldState>): void {
    for (const s of state.shrines) {
      let grp = this.shrineMeshes.get(s.id);
      if (!grp) {
        grp = new THREE.Group();
        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(1.8, 2.2, 0.7, 8),
          makeToonMat('#475569')
        );
        base.position.y = 0.35;
        const rock = new THREE.Mesh(
          new THREE.OctahedronGeometry(1.15, 0),
          makeToonMat(s.completed ? '#38bdf8' : '#2dd4bf', {
            emissive: s.completed ? '#0284c7' : '#f97316',
            emissiveIntensity: 0.7,
          })
        );
        rock.scale.set(0.8, 1.8, 0.8);
        rock.position.y = 2.4;
        rock.name = 'orb';
        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.45, 24, 8),
          makeToonMat('#5eead4', {
            emissive: '#2dd4bf',
            emissiveIntensity: 0.8,
            transparent: true,
            opacity: 0.28,
          })
        );
        beam.position.y = 12;
        grp.add(base, rock, beam);
        grp.position.set(s.x, s.y, s.z);
        this.scene.add(grp);
        this.shrineMeshes.set(s.id, grp);
      }
      const orb = grp.getObjectByName('orb') as THREE.Mesh | undefined;
      if (orb) {
        orb.rotation.y = state.simTime * 1.4;
        orb.position.y = 2.4 + Math.sin(state.simTime * 2.5) * 0.22;
        const m = orb.material as THREE.MeshToonMaterial;
        m.emissive.set(s.completed ? '#38bdf8' : '#fb923c');
      }
    }
  }

  private syncCampfires(state: Readonly<WildsWorldState>): void {
    for (const cf of state.campfires) {
      let entry = this.campfireMeshes.get(cf.id);
      if (!entry) {
        const group = new THREE.Group();
        group.position.set(cf.x, cf.y, cf.z);
        const logMat = makeToonMat('#5c2d16');
        for (let i = 0; i < 4; i++) {
          const log = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.3, 6), logMat);
          log.rotation.z = Math.PI * 0.42;
          log.rotation.y = (i / 4) * Math.PI;
          log.position.y = 0.16;
          group.add(log);
        }
        const pot = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), makeToonMat('#334155', { side: THREE.DoubleSide }));
        pot.rotation.x = Math.PI;
        pot.position.y = 0.85;
        group.add(pot);

        const flame = new THREE.Mesh(
          new THREE.ConeGeometry(0.36, 0.9, 8),
          makeToonMat('#fb923c', { emissive: '#f97316', emissiveIntensity: 0.9 })
        );
        flame.position.y = 0.55;
        group.add(flame);

        const light = new THREE.PointLight('#fb923c', 2.2, 16);
        light.position.y = 1.1;
        group.add(light);

        this.scene.add(group);
        entry = { group, flame, light };
        this.campfireMeshes.set(cf.id, entry);
      }
      entry.flame.visible = cf.lit;
      entry.light.intensity = cf.lit ? 2.2 + Math.sin(state.simTime * 11) * 0.35 : 0;
      if (cf.lit) {
        entry.flame.scale.y = 1 + Math.sin(state.simTime * 12) * 0.18;
      }
    }
  }

  private syncChests(state: Readonly<WildsWorldState>): void {
    for (const ch of state.chests) {
      let entry = this.chestMeshes.get(ch.id);
      if (!entry) {
        const group = new THREE.Group();
        group.position.set(ch.x, ch.y, ch.z);
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.72, 0.86), makeToonMat('#92400e'));
        body.position.y = 0.36;
        body.castShadow = true;
        const trim = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.14, 0.9), makeToonMat('#facc15'));
        trim.position.y = 0.66;
        const lid = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.28, 0.88), makeToonMat('#b45309'));
        lid.position.y = 0.82;
        group.add(body, trim, lid);
        this.scene.add(group);
        entry = { group, lid };
        this.chestMeshes.set(ch.id, entry);
      }
      entry.lid.rotation.x = ch.opened ? -1.1 : 0;
      entry.lid.position.y = ch.opened ? 0.95 : 0.82;
      entry.lid.position.z = ch.opened ? 0.32 : 0;
    }
  }

  private syncPickups(state: Readonly<WildsWorldState>): void {
    const activeIds = new Set<string>();
    for (const pck of state.pickups) {
      activeIds.add(pck.id);
      let mesh = this.pickupMeshes.get(pck.id);
      if (!mesh) {
        mesh = createPickupMesh(pck);
        this.scene.add(mesh);
        this.pickupMeshes.set(pck.id, mesh);
      }
      mesh.visible = !pck.collected;
      if (!pck.collected) {
        mesh.position.set(pck.x, pck.y + 0.45 + Math.sin(state.simTime * 3.2 + pck.x) * 0.12, pck.z);
        mesh.rotation.y = state.simTime * 1.8;
      }
    }
    for (const [id, mesh] of this.pickupMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(mesh);
        this.pickupMeshes.delete(id);
      }
    }
  }

  private syncEnemies(state: Readonly<WildsWorldState>): void {
    const activeIds = new Set<string>();
    for (const e of state.enemies) {
      activeIds.add(e.id);
      let entry = this.enemyMeshes.get(e.id);
      if (!entry) {
        entry = createEnemyMesh(e);
        this.scene.add(entry.group);
        this.enemyMeshes.set(e.id, entry);
      }
      entry.group.visible = e.state !== 'dead';
      if (e.state === 'dead') continue;

      entry.group.position.set(e.x, e.y, e.z);
      entry.group.rotation.y = e.yaw;
      entry.frozenShell.visible = e.frozenTimer > 0;
      entry.windupRing.visible = e.state === 'windup';
      if (e.state === 'windup') {
        const s = 0.5 + 0.65 * (1 - Math.max(0, e.windupTimer) / e.windupMax);
        entry.windupRing.scale.set(s, 1, s);
      }
      if (entry.laserBeam) {
        entry.laserBeam.visible = e.laserSweepActive;
        if (e.laserSweepActive) {
          entry.laserBeam.rotation.y = e.laserAngle - e.yaw;
        }
      }
    }
    for (const [id, entry] of this.enemyMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(entry.group);
        this.enemyMeshes.delete(id);
      }
    }
  }

  private syncArrows(state: Readonly<WildsWorldState>): void {
    const active = new Set<string>();
    for (const a of state.arrows) {
      active.add(a.id);
      let mesh = this.arrowMeshes.get(a.id);
      if (!mesh) {
        const col = a.element === 'fire' ? '#f97316' : a.element === 'ice' ? '#38bdf8' : '#fef08a';
        mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.05, 0.85, 6),
          makeToonMat(col, { emissive: col, emissiveIntensity: 0.7 })
        );
        this.scene.add(mesh);
        this.arrowMeshes.set(a.id, mesh);
      }
      mesh.position.set(a.x, a.y, a.z);
      mesh.lookAt(a.x + a.vx, a.y + a.vy, a.z + a.vz);
      mesh.rotateX(Math.PI * 0.5);
    }
    for (const [id, mesh] of this.arrowMeshes.entries()) {
      if (!active.has(id)) {
        this.scene.remove(mesh);
        this.arrowMeshes.delete(id);
      }
    }
  }

  private syncLooseParts(state: Readonly<WildsWorldState>): void {
    const active = new Set<string>();
    for (const lp of state.looseParts) {
      active.add(lp.id);
      let mesh = this.loosePartMeshes.get(lp.id);
      if (!mesh) {
        mesh = buildPartMesh(lp.kind, false);
        this.scene.add(mesh);
        this.loosePartMeshes.set(lp.id, mesh);
      }
      mesh.position.set(lp.x, lp.y, lp.z);
      mesh.rotation.y = lp.yaw;
    }
    for (const [id, mesh] of this.loosePartMeshes.entries()) {
      if (!active.has(id)) {
        this.scene.remove(mesh);
        this.loosePartMeshes.delete(id);
      }
    }
  }

  private syncContraptions(state: Readonly<WildsWorldState>): void {
    const active = new Set<string>();
    for (const c of state.contraptions) {
      active.add(c.id);
      const sig = c.parts.map((p) => `${p.id}:${p.kind}`).join('|');
      let entry = this.contraptionGroups.get(c.id);
      if (!entry || entry.sig !== sig) {
        if (entry) this.scene.remove(entry.group);
        const group = rebuildContraptionGroup(c);
        this.scene.add(group);
        entry = { group, sig };
        this.contraptionGroups.set(c.id, entry);
      }
      entry.group.position.set(c.x, c.y, c.z);
      entry.group.rotation.y = c.yaw;

      // Animate spinning fans & rocket flames when powered!
      for (const child of entry.group.children) {
        const rotor = child.getObjectByName('rotor');
        if (rotor && c.powered) {
          rotor.rotation.z = state.simTime * 18;
        }
        const flame = child.getObjectByName('rocketFlame');
        if (flame) {
          flame.visible = c.powered && c.rocketTimer > 0;
        }
      }
    }
    for (const [id, entry] of this.contraptionGroups.entries()) {
      if (!active.has(id)) {
        this.scene.remove(entry.group);
        this.contraptionGroups.delete(id);
      }
    }
  }

  private syncUltrahandVfx(state: Readonly<WildsWorldState>): void {
    const uh = state.ultrahand;
    const src = uh.holdingSource;
    if (uh.active && src && src.type === 'loose') {
      const lp = state.looseParts.find((p) => p.id === src.id);
      if (lp) {
        const posAttr = this.ultrahandBeam.geometry.attributes.position as THREE.BufferAttribute;
        posAttr.setXYZ(0, state.player.x, state.player.y + 1.0, state.player.z);
        posAttr.setXYZ(1, lp.x, lp.y, lp.z);
        posAttr.needsUpdate = true;
        this.ultrahandBeam.visible = true;

        if (uh.snapTarget) {
          if (!this.snapGhost || this.snapGhostKind !== lp.kind) {
            if (this.snapGhost) this.scene.remove(this.snapGhost);
            this.snapGhost = buildPartMesh(lp.kind, true);
            this.snapGhostKind = lp.kind;
            this.scene.add(this.snapGhost);
          }
          this.snapGhost.visible = true;
          this.snapGhost.position.set(uh.snapTarget.worldX, uh.snapTarget.worldY, uh.snapTarget.worldZ);
          this.snapGhost.rotation.y = uh.yaw;
        } else if (this.snapGhost) {
          this.snapGhost.visible = false;
        }
        return;
      }
    }
    this.ultrahandBeam.visible = false;
    if (this.snapGhost) this.snapGhost.visible = false;
  }

  private syncBurstVfx(state: Readonly<WildsWorldState>): void {
    const active = new Set<number>();
    for (const v of state.vfx) {
      active.add(v.id);
      let mesh = this.vfxMeshes.get(v.id);
      if (!mesh) {
        const geo =
          v.kind === 'slash'
            ? new THREE.RingGeometry(0.4, v.radius, 18, 1, 0, Math.PI * 1.15)
            : v.kind === 'shock' || v.kind === 'shrine' || v.kind === 'boss_laser' || v.kind === 'glue' || v.kind === 'heal'
            ? new THREE.TorusGeometry(0.95, 0.09, 8, 22)
            : new THREE.SphereGeometry(0.45, 10, 10);
        const mat = makeToonMat(v.color, {
          emissive: v.color,
          emissiveIntensity: 0.85,
          transparent: true,
          opacity: 0.8,
          side: THREE.DoubleSide,
        });
        mesh = new THREE.Mesh(geo, mat);
        if (
          v.kind === 'slash' ||
          v.kind === 'shock' ||
          v.kind === 'shrine' ||
          v.kind === 'boss_laser' ||
          v.kind === 'glue' ||
          v.kind === 'heal'
        ) {
          mesh.rotation.x = Math.PI * 0.5;
        }
        this.scene.add(mesh);
        this.vfxMeshes.set(v.id, mesh);
      }
      const p = v.life / Math.max(0.01, v.maxLife);
      mesh.position.set(v.x, v.y, v.z);
      const scale = v.kind === 'slash' ? 0.75 + p * 0.5 : 0.4 + p * v.radius;
      mesh.scale.setScalar(scale);
      (mesh.material as THREE.MeshToonMaterial).opacity = Math.max(0, 0.85 * (1 - p));
    }
    for (const [id, mesh] of this.vfxMeshes.entries()) {
      if (!active.has(id)) {
        this.scene.remove(mesh);
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        this.vfxMeshes.delete(id);
      }
    }
  }

  private updateCamera(state: Readonly<WildsWorldState>, input: Readonly<WildsInput>): void {
    if (state.phase === 'title') {
      // Hero front-3/4 angle showcasing Chibikko Boss's face + Frostpeak, Mirror Lake & Sky Islands!
      const ang = Math.PI - 0.58 + Math.sin(state.simTime * 0.28) * 0.32;
      const px = state.player.x;
      const py = state.player.y;
      const pz = state.player.z;
      this.camera.position.set(px + Math.sin(ang) * 4.8, py + 2.35, pz + Math.cos(ang) * 4.8);
      this.camera.lookAt(px + 0.5, py + 1.15, pz - 1.2);
      this.lookX = px;
      this.lookY = py;
      this.lookZ = pz;
      return;
    }

    const p = state.player;
    const dist = p.bowAiming ? 4.4 : p.mode === 'mounted' ? 11.5 : 8.8;
    const pitch = Math.max(-0.22, Math.min(0.95, input.cameraPitch));
    const camOffX = Math.sin(input.cameraYaw) * Math.cos(pitch) * dist;
    const camOffY = Math.sin(pitch) * dist + 2.3;
    const camOffZ = Math.cos(input.cameraYaw) * Math.cos(pitch) * dist;

    const targetCamX = p.x + camOffX;
    const desiredCamY = p.y + camOffY;
    const terrainAtCam = getTerrainHeight(targetCamX, p.z + camOffZ);
    const targetCamY = Math.max(terrainAtCam + 1.4, desiredCamY);
    const targetCamZ = p.z + camOffZ;

    const alpha = 0.22;
    this.camX += (targetCamX - this.camX) * alpha;
    this.camY += (targetCamY - this.camY) * alpha;
    this.camZ += (targetCamZ - this.camZ) * alpha;

    const shake = state.screenShake > 0 ? (Math.random() - 0.5) * state.screenShake * 0.45 : 0;
    this.camera.position.set(this.camX + shake, this.camY + shake, this.camZ);

    this.lookX = p.x;
    this.lookY = p.y + 1.3;
    this.lookZ = p.z;
    this.camera.lookAt(this.lookX, this.lookY, this.lookZ);
  }

  private computeProjectedOverlays(
    state: Readonly<WildsWorldState>,
    width: number,
    height: number
  ): ProjectedOverlay {
    const v = new THREE.Vector3();
    const project = (wx: number, wy: number, wz: number): { x: number; y: number } | null => {
      v.set(wx, wy, wz).project(this.camera);
      if (v.z > 1) return null;
      return {
        x: (v.x * 0.5 + 0.5) * width,
        y: (-v.y * 0.5 + 0.5) * height,
      };
    };

    const showStam =
      state.player.stamina < state.player.maxStamina - 0.5 ||
      state.player.bonusStamina > 0 ||
      state.player.mode === 'climbing' ||
      state.player.mode === 'gliding';
    const staminaScreen = showStam
      ? project(state.player.x + 1.1, state.player.y + 1.5, state.player.z)
      : null;

    const popups: ProjectedOverlay['popups'] = [];
    for (const pop of state.popups) {
      const sp = project(pop.x, pop.y, pop.z);
      if (!sp) continue;
      popups.push({
        x: sp.x,
        y: sp.y,
        text: pop.text,
        color: pop.color,
        alpha: Math.max(0, 1 - pop.life / pop.maxLife),
      });
    }

    const enemyBars: ProjectedOverlay['enemyBars'] = [];
    for (const e of state.enemies) {
      if (e.state === 'dead') continue;
      if (e.hp >= e.maxHp && e.kind !== 'sky_boss') continue;
      const d = Math.hypot(e.x - state.player.x, e.z - state.player.z, e.y - state.player.y);
      if (d > (e.kind === 'sky_boss' ? 42 : 24)) continue;
      const sp = project(e.x, e.y + (e.kind === 'sky_boss' ? 5.6 : 2.3), e.z);
      if (!sp) continue;
      enemyBars.push({
        x: sp.x,
        y: sp.y,
        nameJa: e.nameJa,
        ratio: Math.max(0, e.hp / e.maxHp),
        isBoss: e.kind === 'sky_boss',
      });
    }

    return { staminaScreen, popups, enemyBars };
  }
}

function createPickupMesh(pck: Readonly<GatherPickup>): THREE.Mesh {
  const col = MATERIAL_COLORS[pck.materialId];
  const isCrystal =
    pck.materialId === 'ice_crystal' ||
    pck.materialId === 'fire_ruby' ||
    pck.materialId === 'zonai_fan_part';
  const geo = isCrystal ? new THREE.OctahedronGeometry(0.42, 0) : new THREE.DodecahedronGeometry(0.36, 0);
  const mesh = new THREE.Mesh(
    geo,
    makeToonMat(col, {
      emissive: col,
      emissiveIntensity: isCrystal ? 0.55 : 0.25,
    })
  );
  mesh.castShadow = true;
  mesh.position.set(pck.x, pck.y + 0.45, pck.z);
  return mesh;
}

function rebuildContraptionGroup(c: Readonly<Contraption>): THREE.Group {
  const grp = new THREE.Group();
  const glueMat = makeToonMat('#22c55e', { emissive: '#16a34a', emissiveIntensity: 0.45 });
  c.parts.forEach((p: ContraptionPart, idx: number) => {
    const pm = buildPartMesh(p.kind, false);
    pm.position.set(p.lx, p.ly, p.lz);
    pm.rotation.y = p.yaw;
    grp.add(pm);
    // Iconic green Zonai glue blob between connected parts!
    if (idx > 0) {
      const glue = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), glueMat);
      glue.position.set(p.lx * 0.72, p.ly, p.lz * 0.72);
      grp.add(glue);
    }
  });
  return grp;
}

function createEnemyMesh(e: Readonly<EnemyEntity>): {
  group: THREE.Group;
  frozenShell: THREE.Mesh;
  windupRing: THREE.Mesh;
  laserBeam?: THREE.Mesh;
} {
  const group = new THREE.Group();
  let laserBeam: THREE.Mesh | undefined;

  if (e.kind === 'sky_boss') {
    // Towering 天空の古代機神「ゾナウ・ゴリアテ」
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 2.25, 4.2, 8),
      makeToonMat('#475569')
    );
    body.position.y = 2.6;
    body.castShadow = true;
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(1.2, 1.5, 1.1, 8),
      makeToonMat('#d97706')
    );
    crown.position.y = 4.9;
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.85, 0),
      makeToonMat('#2dd4bf', { emissive: '#14b8a6', emissiveIntensity: 0.95 })
    );
    core.position.set(0, 2.8, -1.85);
    const armMat = makeToonMat('#334155');
    for (const side of [-1, 1] as const) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.8, 1.1), armMat);
      arm.position.set(side * 2.55, 2.6, -0.3);
      arm.castShadow = true;
      group.add(arm);
    }
    laserBeam = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.42, 15),
      makeToonMat('#ef4444', { emissive: '#ef4444', emissiveIntensity: 1.0, transparent: true, opacity: 0.75 })
    );
    laserBeam.position.set(0, 1.8, -8.5);
    laserBeam.visible = false;
    group.add(body, crown, core, laserBeam);
  } else if (e.kind === 'boar') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 1.45), makeToonMat('#78350f'));
    body.position.y = 0.65;
    body.castShadow = true;
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.35, 8), makeToonMat('#fb7185'));
    snout.rotation.x = Math.PI * 0.5;
    snout.position.set(0, 0.6, -0.82);
    group.add(body, snout);
  } else {
    const col =
      e.kind === 'frost_guard' ? '#0284c7' : e.kind === 'ruin_construct' ? '#0f766e' : '#7e22ce';
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 1.1, 8), makeToonMat(col));
    torso.position.y = 0.85;
    torso.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.44, 10, 10), makeToonMat('#f3b794'));
    head.position.y = 1.68;
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.16, 0.12),
      makeToonMat('#fde047', { emissive: '#f59e0b', emissiveIntensity: 0.6 })
    );
    visor.position.set(0, 1.72, -0.42);
    group.add(torso, head, visor);
  }

  const frozenShell = new THREE.Mesh(
    new THREE.OctahedronGeometry(e.kind === 'sky_boss' ? 3.5 : 1.35, 0),
    makeToonMat('#7dd3fc', { transparent: true, opacity: 0.55, emissive: '#38bdf8', emissiveIntensity: 0.4 })
  );
  frozenShell.position.y = e.kind === 'sky_boss' ? 2.5 : 1.1;
  frozenShell.visible = false;

  const windupRing = new THREE.Mesh(
    new THREE.RingGeometry(e.attackRange * 0.72, e.attackRange * 0.96, 22),
    makeToonMat('#ef4444', {
      emissive: '#ef4444',
      emissiveIntensity: 0.8,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    })
  );
  windupRing.rotation.x = -Math.PI * 0.5;
  windupRing.position.y = 0.15;
  windupRing.visible = false;

  group.add(frozenShell, windupRing);
  return { group, frozenShell, windupRing, laserBeam };
}
