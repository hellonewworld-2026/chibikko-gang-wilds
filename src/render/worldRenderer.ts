import * as THREE from 'three';
import { getEffectiveWeaponStats, getEquippedWeapon } from '../sim/fuse';
import type {
  Contraption,
  ContraptionPart,
  UltrahandPartKind,
  WildsInput,
  WildsWorldState,
} from '../sim/types';
import {
  getBiomeAt,
  getTerrainHeight,
  getTerrainNormal,
  getTrailFactor,
  sampleWalkableSurface,
  WATER_LEVEL,
  WORLD_HALF_EXTENT,
} from '../world/terrain';
import { createChibikkoModel, type ChibikkoVisualRig } from './chibikkoModel';
import { createSkyWaterGrassSystem, type SkyWaterGrassSystem } from './skyWaterGrass';
import {
  getPainterlyTerrainTexture,
  getWoodBarkTexture,
  makeToonMat,
  makeVinylMat,
} from './toonMaterials';
import {
  buildDetailedWorldScenery,
  createDetailedCampfireGroup,
  createDetailedEnemyMesh,
  createDetailedPickupMesh,
} from './worldAssets';

export interface ProjectedOverlay {
  staminaScreen: { x: number; y: number } | null;
  lockOnScreen: { x: number; y: number; nameJa: string } | null;
  popups: Array<{ x: number; y: number; text: string; color: string; alpha: number }>;
  enemyBars: Array<{ x: number; y: number; nameJa: string; ratio: number; isBoss: boolean }>;
}

function buildPartMesh(kind: UltrahandPartKind, isPreview = false): THREE.Group {
  const g = new THREE.Group();
  const bark = getWoodBarkTexture();
  const baseMat = (
    hex: string,
    opts?: { emitHex?: string; metalness?: number; roughness?: number; map?: THREE.Texture }
  ) =>
    makeVinylMat(hex, {
      transparent: isPreview,
      opacity: isPreview ? 0.58 : 1,
      emissive: isPreview ? '#22c55e' : opts?.emitHex ?? '#000000',
      emissiveIntensity: isPreview ? 0.65 : opts?.emitHex ? 0.55 : 0,
      metalness: opts?.metalness ?? 0.1,
      roughness: opts?.roughness ?? 0.62,
      map: isPreview ? undefined : opts?.map,
    });

  if (kind === 'plank') {
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.22, 2.7),
      baseMat('#b8682b', { map: bark, roughness: 0.82 })
    );
    board.castShadow = !isPreview;
    board.receiveShadow = true;
    const strapMat = baseMat('#475569', { metalness: 0.55, roughness: 0.4 });
    for (const z of [-0.95, 0.95]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.24, 0.14), strapMat);
      strap.position.z = z;
      g.add(strap);
    }
    g.add(board);
  } else if (kind === 'log') {
    const log = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.34, 2.8, 12),
      baseMat('#7c431b', { map: bark, roughness: 0.88 })
    );
    log.rotation.x = Math.PI * 0.5;
    log.castShadow = !isPreview;
    g.add(log);
  } else if (kind === 'wheel') {
    const tire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.46, 0.34, 16),
      baseMat('#1e293b', { roughness: 0.78 })
    );
    tire.rotation.z = Math.PI * 0.5;
    tire.castShadow = !isPreview;
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.38, 12),
      baseMat('#14b8a6', { emitHex: '#0d9488', metalness: 0.45, roughness: 0.3 })
    );
    hub.rotation.z = Math.PI * 0.5;
    g.add(tire, hub);
  } else if (kind === 'fan') {
    const housing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.5, 0.36, 16),
      baseMat('#334155', { metalness: 0.45, roughness: 0.42 })
    );
    housing.rotation.x = Math.PI * 0.5;
    housing.castShadow = !isPreview;
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.49, 0.06, 8, 18),
      baseMat('#0f766e', { metalness: 0.5 })
    );
    const blades = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.14, 0.06),
      baseMat('#2dd4bf', { emitHex: '#14b8a6', roughness: 0.28 })
    );
    blades.name = 'rotor';
    blades.position.z = -0.18;
    const blades2 = blades.clone();
    blades2.rotation.z = Math.PI * 0.5;
    blades.add(blades2);
    g.add(housing, rim, blades);
  } else if (kind === 'rocket') {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.3, 1.15, 14),
      baseMat('#0f766e', { metalness: 0.38, roughness: 0.38 })
    );
    body.rotation.x = Math.PI * 0.5;
    body.castShadow = !isPreview;
    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.38, 14),
      baseMat('#2dd4bf', { emitHex: '#14b8a6', roughness: 0.25 })
    );
    nose.rotation.x = -Math.PI * 0.5;
    nose.position.z = -0.76;
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.95, 8),
      makeToonMat('#f97316', { emissive: '#f97316', emissiveIntensity: 1.0 })
    );
    flame.rotation.x = Math.PI * 0.5;
    flame.position.z = 0.98;
    flame.name = 'rocketFlame';
    flame.visible = false;
    g.add(body, nose, flame);
  } else {
    // Steer control stick
    const ped = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.52, 0.52),
      baseMat('#334155', { metalness: 0.4, roughness: 0.48 })
    );
    const bar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.72, 10),
      baseMat('#facc15', { metalness: 0.55, roughness: 0.3 })
    );
    bar.rotation.z = Math.PI * 0.5;
    bar.position.set(0, 0.34, -0.1);
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.15, 0),
      baseMat('#2dd4bf', { emitHex: '#14b8a6', roughness: 0.2 })
    );
    orb.position.set(0, 0.45, -0.1);
    g.add(ped, bar, orb);
  }
  return g;
}

export class WorldRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  private readonly dirLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly chibikko: ChibikkoVisualRig;
  private readonly skyWaterGrass: SkyWaterGrassSystem;

  private readonly shrineMeshes = new Map<string, THREE.Group>();
  private readonly campfireMeshes = new Map<
    string,
    { group: THREE.Group; flame: THREE.Group; light: THREE.PointLight }
  >();
  private readonly chestMeshes = new Map<string, { group: THREE.Group; lid: THREE.Object3D }>();
  private readonly pickupMeshes = new Map<string, THREE.Group>();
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
  private readonly updraftRibbons: THREE.Mesh[] = [];
  private readonly waterfalls: THREE.Mesh[] = [];

  private readonly ultrahandBeam: THREE.Line;
  private snapGhost: THREE.Group | null = null;
  private snapGhostKind: UltrahandPartKind | null = null;

  private readonly sunDirVec = new THREE.Vector3(0.45, 0.65, 0.55).normalize();
  private readonly playerPosVec = new THREE.Vector3();

  private camX = 0;
  private camY = 12;
  private camZ = 84;
  private lookX = 0;
  private lookY = 8;
  private lookZ = 74;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#7ec8f2');
    this.scene.fog = new THREE.Fog('#c8e8fb', 115, 345);

    this.camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.25, 580);

    // 3-Point Vibrant Zelda/Nintendo Outdoor Lighting
    this.hemiLight = new THREE.HemisphereLight('#c8ecff', '#557845', 0.96);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight('#fff5da', 1.78);
    this.dirLight.position.set(55, 95, 65);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.bias = -0.0005;
    this.dirLight.shadow.normalBias = 0.035;
    this.dirLight.shadow.camera.near = 10;
    this.dirLight.shadow.camera.far = 220;
    const sd = 52;
    this.dirLight.shadow.camera.left = -sd;
    this.dirLight.shadow.camera.right = sd;
    this.dirLight.shadow.camera.top = sd;
    this.dirLight.shadow.camera.bottom = -sd;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    // Cool sky-blue rim fill light so Chibikko's sculpted vinyl silhouette pops against foliage
    this.rimLight = new THREE.DirectionalLight('#93c5fd', 0.48);
    this.rimLight.position.set(-45, 32, -55);
    this.scene.add(this.rimLight);

    // Build Rich Commercial-Grade 3D World Geometry
    this.buildTerrain();
    this.skyWaterGrass = createSkyWaterGrassSystem(this.scene);
    const scenery = buildDetailedWorldScenery(this.scene);
    this.updraftRibbons.push(...scenery.updraftRibbons);
    this.waterfalls.push(...scenery.waterfalls);

    // Sculpted gang.jpg-Faithful Articulated Chibikko Boss Hero
    this.chibikko = createChibikkoModel();
    this.scene.add(this.chibikko.root);

    // Ultrahand Green Magic Beam
    const beamGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(0, 1, 0),
    ]);
    const beamMat = new THREE.LineBasicMaterial({
      color: '#4ade80',
      transparent: true,
      opacity: 0.92,
    });
    this.ultrahandBeam = new THREE.Line(beamGeo, beamMat);
    this.ultrahandBeam.visible = false;
    this.scene.add(this.ultrahandBeam);
  }

  public resize(width: number, height: number, dpr = 1): void {
    const safeW = Math.max(2, width);
    const safeH = Math.max(2, height);
    this.renderer.setPixelRatio(Math.min(1.5, Math.max(1, dpr)));
    this.renderer.setSize(safeW, safeH, false);
    this.camera.aspect = safeW / safeH;
    this.camera.updateProjectionMatrix();
  }

  private buildTerrain(): void {
    const size = WORLD_HALF_EXTENT * 2;
    const segs = 124;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI * 0.5);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const roadColor = new THREE.Color('#c8a775');
    const cliffRockColor = new THREE.Color('#77685b');
    const snowRockColor = new THREE.Color('#7c8a9e');

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(x, z);
      pos.setY(i, y);

      const n = getTerrainNormal(x, z);
      const biome = getBiomeAt(x, z);
      const trail = getTrailFactor(x, z);

      if (y < WATER_LEVEL + 0.52) {
        // Warm golden-sand lakebed & shoreline transitioning into wet sand
        const wet = Math.max(0, Math.min(1, (WATER_LEVEL + 0.52 - y) / 1.4));
        c.set('#e7d29d').lerp(new THREE.Color('#b69e6d'), wet);
      } else if (n.y < 0.72) {
        // Crisp climbable cliff rock with subtle elevation strata
        const strata = (Math.sin(y * 1.4) + 1) * 0.08;
        c.copy(biome === 'snow' ? snowRockColor : cliffRockColor).offsetHSL(0, 0, strata - 0.04);
      } else {
        if (biome === 'snow') {
          c.set('#eef4fa');
        } else if (biome === 'forest') {
          const patch = Math.sin(x * 0.09) * Math.cos(z * 0.09);
          c.set(patch > 0 ? '#2f854b' : '#256c3c');
        } else if (biome === 'ruins') {
          const patch = Math.sin(x * 0.1 + z * 0.08);
          c.set(patch > 0 ? '#c4ab77' : '#a99766');
        } else {
          // Lush BotW/TotK painterly meadow greens with sunlit mottling
          const patch = Math.sin(x * 0.065) * Math.cos(z * 0.065) + Math.sin((x + z) * 0.03) * 0.5;
          c.set('#59bc4d').lerp(new THREE.Color('#77cf53'), Math.max(0, Math.min(1, patch * 0.45 + 0.5)));
        }

        // Smoothly blend beaten-earth adventure trails over walkable terrain!
        if (trail > 0.01 && n.y >= 0.76) {
          c.lerp(roadColor, trail * 0.88);
        }
      }

      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const terrainMat = new THREE.MeshLambertMaterial({
      color: '#ffffff',
      vertexColors: true,
      map: getPainterlyTerrainTexture(),
    });
    const mesh = new THREE.Mesh(geo, terrainMat);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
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

    // Animate Hero Chibikko Boss (on title screen, turn 3/4 toward camera so gang.jpg face shines!)
    const eq = getEquippedWeapon(state);
    const eqStats = getEffectiveWeaponStats(eq);
    const displayYaw = state.phase === 'title' ? -2.62 : state.player.yaw;
    this.chibikko.update({
      x: state.player.x,
      y: state.player.y,
      z: state.player.z,
      yaw: displayYaw,
      mode: state.player.mode,
      walkPhase: state.player.walkPhase,
      attackTimer: state.player.attackAnimTimer,
      comboStep: state.player.comboStep,
      dodgeTimer: state.player.dodgeTimer,
      landingSquash: state.player.landingSquash,
      bowAiming: state.player.bowAiming,
      hasWeapon: eq !== null,
      fuseId: eq?.fuseId ?? null,
      weaponColor: eqStats.color,
      ultrahandActive: state.ultrahand.active,
      simTime: state.simTime,
    });

    // Animate spiraling updraft wind ribbons & shimmering sky waterfalls
    for (const r of this.updraftRibbons) {
      const ud = r.userData as { yMin: number; yMax: number; speed: number };
      r.position.y += 0.14;
      r.rotation.z += 0.055;
      if (r.position.y > ud.yMax) r.position.y = ud.yMin;
    }
    for (let i = 0; i < this.waterfalls.length; i++) {
      const wf = this.waterfalls[i];
      wf.scale.x = 0.94 + Math.sin(state.simTime * 5 + i) * 0.07;
    }

    // Update orbital third-person / Z-targeting / scenic Title camera
    this.updateCamera(state, input);

    // Update Atmospheric Sky Dome, Shoreline-Foam Water, Wind-Swaying Grass & Clouds
    this.playerPosVec.set(state.player.x, state.player.y, state.player.z);
    this.skyWaterGrass.update({
      simTime: state.simTime,
      timeOfDay: state.timeOfDay,
      biome: state.currentBiome,
      cameraPos: this.camera.position,
      playerPos: this.playerPosVec,
      sunDir: this.sunDirVec,
    });

    // Directional sun light follows player for crisp 2048px shadows everywhere
    this.dirLight.position.set(
      this.lookX + this.sunDirVec.x * 86,
      this.lookY + this.sunDirVec.y * 86,
      this.lookZ + this.sunDirVec.z * 86
    );
    this.dirLight.target.position.set(this.lookX, this.lookY, this.lookZ);

    this.renderer.render(this.scene, this.camera);

    return this.computeProjectedOverlays(state, width, height);
  }

  private syncLighting(state: Readonly<WildsWorldState>): void {
    const t = state.timeOfDay;
    const dayBlend = Math.max(0, Math.sin(((t - 6) / 12) * Math.PI));
    const dusk =
      Math.exp(-Math.pow((t - 18.2) / 1.8, 2)) + Math.exp(-Math.pow((t - 6.0) / 1.5, 2));

    // Sun arcs gently across the sky with time of day
    const sunAz = ((t - 6) / 12) * Math.PI;
    this.sunDirVec
      .set(Math.cos(sunAz) * 0.55 + 0.25, Math.max(0.28, Math.sin(sunAz) * 0.88), 0.52)
      .normalize();

    const fogColor = new THREE.Color('#162540')
      .lerp(new THREE.Color('#c8e8fb'), dayBlend)
      .lerp(new THREE.Color('#fdba74'), Math.min(0.55, dusk * 0.65));

    if (state.currentBiome === 'snow') {
      fogColor.lerp(new THREE.Color('#dce6f2'), 0.38);
    } else if (state.currentBiome === 'sky') {
      fogColor.lerp(new THREE.Color('#bae6fd'), 0.25);
    }

    this.scene.background = fogColor;
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(fogColor);
    }

    const sunTint = new THREE.Color('#fff5da').lerp(
      new THREE.Color('#fb923c'),
      Math.min(0.6, dusk * 0.7)
    );
    this.dirLight.color.copy(sunTint);
    this.dirLight.intensity = 0.55 + dayBlend * 1.3;
    this.hemiLight.intensity = 0.58 + dayBlend * 0.44;
    this.rimLight.intensity = 0.35 + dayBlend * 0.22;
  }

  private syncShrines(state: Readonly<WildsWorldState>): void {
    for (const s of state.shrines) {
      let grp = this.shrineMeshes.get(s.id);
      if (!grp) {
        grp = new THREE.Group();
        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(1.9, 2.35, 0.72, 8),
          makeVinylMat('#57534e', { roughness: 0.82 })
        );
        base.position.y = 0.36;
        base.receiveShadow = true;
        base.castShadow = true;

        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(1.55, 0.14, 8, 22),
          makeVinylMat('#d97706', { metalness: 0.55, roughness: 0.35 })
        );
        ring.rotation.x = Math.PI * 0.5;
        ring.position.y = 0.74;

        const rock = new THREE.Mesh(
          new THREE.OctahedronGeometry(1.15, 0),
          makeVinylMat(s.completed ? '#38bdf8' : '#2dd4bf', {
            emissive: s.completed ? '#0284c7' : '#f97316',
            emissiveIntensity: 0.75,
            roughness: 0.2,
          })
        );
        rock.scale.set(0.82, 1.85, 0.82);
        rock.position.y = 2.45;
        rock.name = 'orb';

        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.48, 26, 10),
          makeToonMat('#5eead4', {
            emissive: '#2dd4bf',
            emissiveIntensity: 0.85,
            transparent: true,
            opacity: 0.24,
          })
        );
        beam.position.y = 13;
        grp.add(base, ring, rock, beam);
        grp.position.set(s.x, s.y, s.z);
        this.scene.add(grp);
        this.shrineMeshes.set(s.id, grp);
      }
      const orb = grp.getObjectByName('orb') as THREE.Mesh | undefined;
      if (orb) {
        orb.rotation.y = state.simTime * 1.4;
        orb.position.y = 2.45 + Math.sin(state.simTime * 2.5) * 0.22;
        const m = orb.material as THREE.MeshStandardMaterial;
        m.emissive.set(s.completed ? '#38bdf8' : '#fb923c');
      }
    }
  }

  private syncCampfires(state: Readonly<WildsWorldState>): void {
    for (const cf of state.campfires) {
      let entry = this.campfireMeshes.get(cf.id);
      if (!entry) {
        entry = createDetailedCampfireGroup(cf);
        this.scene.add(entry.group);
        this.campfireMeshes.set(cf.id, entry);
      }
      entry.flame.visible = cf.lit;
      entry.light.intensity = cf.lit ? 2.6 + Math.sin(state.simTime * 11) * 0.42 : 0;
      if (cf.lit) {
        entry.flame.scale.y = 1 + Math.sin(state.simTime * 12) * 0.18;
        entry.flame.rotation.y = state.simTime * 2.2;
      }
    }
  }

  private syncChests(state: Readonly<WildsWorldState>): void {
    for (const ch of state.chests) {
      let entry = this.chestMeshes.get(ch.id);
      if (!entry) {
        const group = new THREE.Group();
        group.position.set(ch.x, ch.y, ch.z);
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(1.22, 0.72, 0.86),
          makeVinylMat('#854d0e', { map: getWoodBarkTexture(), roughness: 0.75 })
        );
        body.position.y = 0.36;
        body.castShadow = true;
        const trim = new THREE.Mesh(
          new THREE.BoxGeometry(1.26, 0.15, 0.9),
          makeVinylMat('#facc15', { metalness: 0.65, roughness: 0.28 })
        );
        trim.position.y = 0.66;
        const lock = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.26, 0.08),
          makeVinylMat('#fde047', { metalness: 0.72, roughness: 0.22 })
        );
        lock.position.set(0, 0.6, -0.45);
        const lid = new THREE.Mesh(
          new THREE.BoxGeometry(1.24, 0.28, 0.88),
          makeVinylMat('#a16207', { map: getWoodBarkTexture(), roughness: 0.72 })
        );
        lid.position.y = 0.82;
        group.add(body, trim, lock, lid);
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
        mesh = createDetailedPickupMesh(pck);
        this.scene.add(mesh);
        this.pickupMeshes.set(pck.id, mesh);
      }
      mesh.visible = !pck.collected;
      if (!pck.collected) {
        mesh.position.set(
          pck.x,
          pck.y + 0.42 + Math.sin(state.simTime * 3.1 + pck.x) * 0.1,
          pck.z
        );
        mesh.rotation.y = state.simTime * 1.65;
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
        entry = createDetailedEnemyMesh(e);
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
          new THREE.CylinderGeometry(0.05, 0.05, 0.88, 6),
          makeToonMat(col, { emissive: col, emissiveIntensity: 0.75 })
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
          this.snapGhost.position.set(
            uh.snapTarget.worldX,
            uh.snapTarget.worldY,
            uh.snapTarget.worldZ
          );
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
        const isFlatRing =
          v.kind === 'slash' ||
          v.kind === 'shock' ||
          v.kind === 'shrine' ||
          v.kind === 'boss_laser' ||
          v.kind === 'glue' ||
          v.kind === 'heal' ||
          v.kind === 'splash';
        const geo =
          v.kind === 'slash'
            ? new THREE.RingGeometry(0.4, v.radius, 18, 1, 0, Math.PI * 1.15)
            : v.kind === 'splash'
            ? new THREE.TorusGeometry(0.65, 0.08, 7, 20)
            : isFlatRing
            ? new THREE.TorusGeometry(0.95, 0.09, 8, 22)
            : v.kind === 'dust'
            ? new THREE.SphereGeometry(0.32, 8, 8)
            : new THREE.SphereGeometry(0.45, 10, 10);
        const mat = makeToonMat(v.color, {
          emissive: v.kind === 'dust' ? '#94a3b8' : v.color,
          emissiveIntensity: v.kind === 'dust' ? 0.22 : 0.85,
          transparent: true,
          opacity: v.kind === 'dust' ? 0.55 : 0.82,
          side: THREE.DoubleSide,
        });
        mesh = new THREE.Mesh(geo, mat);
        if (isFlatRing) {
          mesh.rotation.x = Math.PI * 0.5;
        }
        this.scene.add(mesh);
        this.vfxMeshes.set(v.id, mesh);
      }
      const p = v.life / Math.max(0.01, v.maxLife);
      const lift = v.kind === 'dust' ? p * 0.45 : 0;
      mesh.position.set(v.x, v.y + lift, v.z);
      const scale =
        v.kind === 'slash'
          ? 0.75 + p * 0.5
          : v.kind === 'dust'
          ? 0.55 + p * v.radius * 1.25
          : 0.4 + p * v.radius;
      mesh.scale.setScalar(scale);
      const baseOp = v.kind === 'dust' ? 0.55 : 0.85;
      (mesh.material as THREE.MeshToonMaterial).opacity = Math.max(0, baseOp * (1 - p));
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
    const p = state.player;
    if (state.phase === 'title') {
      // Heroic front-3/4 portrait framing BOTH Chibikko's sculpted gang.jpg face/suit
      // AND the sweeping open world behind him (mossy archway, Base Camp, Mirror Lake, Frostpeak & Sky Islands)!
      const sway = Math.sin(state.simTime * 0.35) * 0.22;
      const isPortrait = this.camera.aspect < 1;
      const sideOff = isPortrait ? 0.72 : 1.05;
      const distZ = isPortrait ? 3.85 : 3.45;
      this.camera.position.set(p.x + sideOff + sway, p.y + 1.44, p.z + distZ);
      this.camera.lookAt(p.x + (isPortrait ? 0.12 : 0.25), p.y + 1.48, p.z - 4.0);
      this.lookX = p.x;
      this.lookY = p.y + 1.2;
      this.lookZ = p.z;
      return;
    }

    const lockedEnemy = p.lockOnEnemyId
      ? state.enemies.find((e) => e.id === p.lockOnEnemyId && e.state !== 'dead') ?? null
      : null;

    const dist = p.bowAiming ? 4.4 : p.mode === 'mounted' ? 11.5 : lockedEnemy ? 8.2 : 8.6;
    const pitch = Math.max(-0.22, Math.min(0.95, input.cameraPitch));
    const camOffX = Math.sin(input.cameraYaw) * Math.cos(pitch) * dist;
    const camOffY = Math.sin(pitch) * dist + 2.25;
    const camOffZ = Math.cos(input.cameraYaw) * Math.cos(pitch) * dist;

    const targetCamX = p.x + camOffX;
    const targetCamZ = p.z + camOffZ;
    const desiredCamY = p.y + camOffY;
    const terrainAtCam = Math.max(
      getTerrainHeight(targetCamX, targetCamZ),
      sampleWalkableSurface(targetCamX, desiredCamY + 1.5, targetCamZ).floorY
    );
    const targetCamY = Math.max(terrainAtCam + 1.35, desiredCamY);

    const alpha = 0.2;
    this.camX += (targetCamX - this.camX) * alpha;
    this.camY += (targetCamY - this.camY) * alpha;
    this.camZ += (targetCamZ - this.camZ) * alpha;

    const shake = state.screenShake > 0 ? (Math.random() - 0.5) * state.screenShake * 0.45 : 0;
    this.camera.position.set(this.camX + shake, this.camY + shake, this.camZ);

    // When Z-targeting lock-on is active, bias lookAt slightly toward the locked enemy for Zelda combat framing!
    if (lockedEnemy) {
      this.lookX = p.x * 0.65 + lockedEnemy.x * 0.35;
      this.lookY = (p.y + 1.35) * 0.65 + (lockedEnemy.y + 1.45) * 0.35;
      this.lookZ = p.z * 0.65 + lockedEnemy.z * 0.35;
    } else {
      this.lookX = p.x;
      this.lookY = p.y + 1.35;
      this.lookZ = p.z;
    }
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

    let lockOnScreen: ProjectedOverlay['lockOnScreen'] = null;
    if (state.player.lockOnEnemyId) {
      const target = state.enemies.find(
        (e) => e.id === state.player.lockOnEnemyId && e.state !== 'dead'
      );
      if (target) {
        const sp = project(target.x, target.y + (target.kind === 'sky_boss' ? 3.1 : 1.35), target.z);
        if (sp) {
          lockOnScreen = { x: sp.x, y: sp.y, nameJa: target.nameJa };
        }
      }
    }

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
      if (e.hp >= e.maxHp && e.kind !== 'sky_boss' && e.id !== state.player.lockOnEnemyId) continue;
      const d = Math.hypot(e.x - state.player.x, e.z - state.player.z, e.y - state.player.y);
      if (d > (e.kind === 'sky_boss' ? 42 : 24)) continue;
      const sp = project(e.x, e.y + (e.kind === 'sky_boss' ? 5.8 : 2.35), e.z);
      if (!sp) continue;
      enemyBars.push({
        x: sp.x,
        y: sp.y,
        nameJa: e.nameJa,
        ratio: Math.max(0, e.hp / e.maxHp),
        isBoss: e.kind === 'sky_boss',
      });
    }

    return { staminaScreen, lockOnScreen, popups, enemyBars };
  }
}

function rebuildContraptionGroup(c: Readonly<Contraption>): THREE.Group {
  const grp = new THREE.Group();
  const glueMat = makeVinylMat('#22c55e', {
    emissive: '#16a34a',
    emissiveIntensity: 0.45,
    roughness: 0.3,
  });
  c.parts.forEach((p: ContraptionPart, idx: number) => {
    const pm = buildPartMesh(p.kind, false);
    pm.position.set(p.lx, p.ly, p.lz);
    pm.rotation.y = p.yaw;
    grp.add(pm);
    if (idx > 0) {
      const glue = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), glueMat);
      glue.position.set(p.lx * 0.72, p.ly, p.lz * 0.72);
      grp.add(glue);
    }
  });
  return grp;
}
