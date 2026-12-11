import * as THREE from 'three';
import type { BiomeId } from '../sim/types';
import {
  getBiomeAt,
  getTerrainHeight,
  getTerrainNormal,
  getTrailFactor,
  SKY_ISLANDS,
  WATER_LEVEL,
  WORLD_HALF_EXTENT,
} from '../world/terrain';
import { makeVinylMat } from './toonMaterials';

export interface SkyWaterGrassSystem {
  skyMesh: THREE.Mesh;
  waterMesh: THREE.Mesh;
  grassMesh: THREE.InstancedMesh;
  flowerMesh: THREE.InstancedMesh;
  cloudGroups: THREE.Group[];
  update: (params: {
    simTime: number;
    timeOfDay: number;
    biome: BiomeId;
    cameraPos: THREE.Vector3;
    playerPos: THREE.Vector3;
    sunDir: THREE.Vector3;
  }) => void;
}

/** Bake a compact 128x128 terrain height DataTexture for accurate shoreline water foam in GLSL. */
function buildTerrainHeightTexture(): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const extent = WORLD_HALF_EXTENT * 2;
  for (let iz = 0; iz < size; iz++) {
    const z = -WORLD_HALF_EXTENT + (iz / (size - 1)) * extent;
    for (let ix = 0; ix < size; ix++) {
      const x = -WORLD_HALF_EXTENT + (ix / (size - 1)) * extent;
      const h = getTerrainHeight(x, z);
      // Map height [-10..+40] -> [0..255]
      const norm = Math.max(0, Math.min(1, (h + 10) / 50));
      const v = Math.round(norm * 255);
      const idx = (iz * size + ix) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Build a 3-blade stylized grass tuft BufferGeometry (12 triangles, grounded at y=0). */
function createGrassTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const blades = [
    { ox: 0, oz: 0, rot: 0, h: 0.72, w: 0.14, lean: 0.14 },
    { ox: -0.1, oz: 0.08, rot: 2.1, h: 0.58, w: 0.12, lean: 0.18 },
    { ox: 0.11, oz: -0.07, rot: 4.2, h: 0.64, w: 0.13, lean: 0.16 },
  ];
  for (const b of blades) {
    const c = Math.cos(b.rot);
    const s = Math.sin(b.rot);
    const hw = b.w * 0.5;
    const x0 = b.ox - c * hw;
    const z0 = b.oz - s * hw;
    const x1 = b.ox + c * hw;
    const z1 = b.oz + s * hw;
    const xm = b.ox + s * (b.lean * 0.45);
    const zm = b.oz - c * (b.lean * 0.45);
    const xt = b.ox + s * b.lean;
    const zt = b.oz - c * b.lean;

    // Lower quad (2 tris)
    positions.push(
      x0, 0, z0,
      x1, 0, z1,
      xm + c * (hw * 0.55), b.h * 0.55, zm + s * (hw * 0.55),
      x0, 0, z0,
      xm + c * (hw * 0.55), b.h * 0.55, zm + s * (hw * 0.55),
      xm - c * (hw * 0.55), b.h * 0.55, zm - s * (hw * 0.55)
    );
    uvs.push(0, 0, 1, 0, 1, 0.55, 0, 0, 1, 0.55, 0, 0.55);

    // Tapered tip triangle
    positions.push(
      xm - c * (hw * 0.55), b.h * 0.55, zm - s * (hw * 0.55),
      xm + c * (hw * 0.55), b.h * 0.55, zm + s * (hw * 0.55),
      xt, b.h, zt
    );
    uvs.push(0, 0.55, 1, 0.55, 0.5, 1.0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

export function createSkyWaterGrassSystem(scene: THREE.Scene): SkyWaterGrassSystem {
  // =========================================================================
  // 1. ATMOSPHERIC SKY DOME GLSL SHADER
  // =========================================================================
  const skyUniforms = {
    uZenithColor: { value: new THREE.Color('#2679d6') },
    uMidColor: { value: new THREE.Color('#6ec6f5') },
    uHorizonColor: { value: new THREE.Color('#d8f1ff') },
    uSunDir: { value: new THREE.Vector3(0.45, 0.65, 0.55).normalize() },
    uSunColor: { value: new THREE.Color('#fff4cc') },
    uNightFactor: { value: 0.0 },
    uTime: { value: 0.0 },
  };

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenithColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uNightFactor;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uZenithColor, smoothstep(0.22, 0.85, h));

        // Crisp sun disc + atmospheric warm corona glow
        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunAmt, 12.0) * 0.28 * (1.0 - uNightFactor * 0.7);
        col += uSunColor * smoothstep(0.9965, 0.9992, sunAmt) * 1.1 * (1.0 - uNightFactor * 0.8);

        // Starfield twinkling at night
        if (uNightFactor > 0.05 && dir.y > 0.08) {
          vec2 starUv = floor(dir.xz / (dir.y + 0.35) * 95.0);
          float s = hash21(starUv);
          if (s > 0.992) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 3.0 + s * 60.0);
            col += vec3(0.9, 0.96, 1.0) * twinkle * uNightFactor * smoothstep(0.08, 0.3, dir.y);
          }
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(430, 32, 20), skyMat);
  scene.add(skyMesh);

  // =========================================================================
  // 2. ANIMATED STYLIZED WATER GLSL SHADER WITH ACCURATE SHORELINE FOAM
  // =========================================================================
  const heightTex = buildTerrainHeightTexture();
  const waterUniforms = {
    uTime: { value: 0 },
    uHeightTex: { value: heightTex },
    uWorldSize: { value: WORLD_HALF_EXTENT * 2 },
    uWaterLevel: { value: WATER_LEVEL },
    uSunDir: { value: new THREE.Vector3(0.45, 0.65, 0.55).normalize() },
    uShallowColor: { value: new THREE.Color('#38d3e8') },
    uDeepColor: { value: new THREE.Color('#0c6998') },
    uSkyColor: { value: new THREE.Color('#bae6fd') },
  };

  const waterGeo = new THREE.PlaneGeometry(WORLD_HALF_EXTENT * 2, WORLD_HALF_EXTENT * 2, 1, 1);
  waterGeo.rotateX(-Math.PI * 0.5);
  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: waterUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D uHeightTex;
      uniform float uWorldSize;
      uniform float uWaterLevel;
      uniform vec3 uSunDir;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform vec3 uSkyColor;
      varying vec3 vWorldPos;

      void main() {
        vec2 uv = (vWorldPos.xz + uWorldSize * 0.5) / uWorldSize;
        float terrainH = texture2D(uHeightTex, clamp(uv, 0.0, 1.0)).r * 50.0 - 10.0;
        float depth = uWaterLevel - terrainH;

        // Animated dual scrolling stylized wave ripples
        float w1 = sin(vWorldPos.x * 0.85 + uTime * 2.1 + cos(vWorldPos.z * 0.65 + uTime * 1.4));
        float w2 = cos(vWorldPos.z * 1.1 - uTime * 1.8 + sin(vWorldPos.x * 0.72 - uTime * 1.3));
        float ripple = (w1 + w2) * 0.5;

        // Shallow turquoise -> deep cerulean blend
        float depthT = clamp(depth / 4.2, 0.0, 1.0);
        vec3 col = mix(uShallowColor, uDeepColor, depthT);

        // Stylized bright ripple highlights
        float caustic = smoothstep(0.55, 0.92, ripple);
        col += vec3(0.22, 0.34, 0.38) * caustic * (1.0 - depthT * 0.45);

        // Fresnel sky reflection
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 normal = normalize(vec3(w1 * 0.08, 1.0, w2 * 0.08));
        float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 3.0);
        col = mix(col, uSkyColor, fresnel * 0.52);

        // Crisp sun shimmer glints
        vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
        float spec = pow(max(dot(normal, halfVec), 0.0), 48.0);
        col += vec3(1.0, 0.97, 0.85) * spec * 0.65;

        // Animated crisp white shoreline foam band!
        float foamLine = 1.0 - smoothstep(0.0, 0.85, depth + ripple * 0.18);
        float foamRing = smoothstep(0.55, 0.85, sin(depth * 7.0 - uTime * 2.4)) * (1.0 - smoothstep(0.4, 1.45, depth));
        float foam = clamp(foamLine + foamRing * 0.55, 0.0, 1.0);
        col = mix(col, vec3(0.95, 0.99, 1.0), foam * 0.88);

        float alpha = mix(0.62, 0.9, depthT);
        alpha = max(alpha, foam * 0.92);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = WATER_LEVEL;
  scene.add(waterMesh);

  // =========================================================================
  // 3. WIND-SWAYING 3D GRASS BLADES & MEADOW WILDFLOWERS (InstancedMesh)
  // =========================================================================
  const grassUniforms = {
    uTime: { value: 0 },
    uPlayerPos: { value: new THREE.Vector3(0, 0, 74) },
    uSunColor: { value: new THREE.Color('#fff6db') },
  };

  const grassMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: grassUniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uPlayerPos;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vWind;

      void main() {
        vUv = uv;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(0.32, 0.72, 0.28);
        #endif

        vec4 worldBase = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vec3 pos = position;

        // Gentle sweeping TotK wind waves across the grass tips
        float tip = uv.y * uv.y;
        float wave = sin(worldBase.x * 0.16 + worldBase.z * 0.12 + uTime * 2.3) * 0.22
                   + cos(worldBase.x * 0.34 - uTime * 3.1) * 0.07;
        vWind = wave;

        // Part grass softly around Chibikko Boss as he runs!
        vec2 toGrass = worldBase.xz - uPlayerPos.xz;
        float distP = length(toGrass);
        float push = (1.0 - smoothstep(0.25, 1.65, distP)) * smoothstep(2.2, 0.0, abs(worldBase.y - uPlayerPos.y));
        vec2 pushDir = distP > 0.01 ? toGrass / distP : vec2(1.0, 0.0);

        vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);
        wp.x += (wave + pushDir.x * push * 0.55) * tip;
        wp.z += (wave * 0.6 + pushDir.y * push * 0.55) * tip;
        wp.y -= push * 0.24 * tip;

        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunColor;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vWind;

      void main() {
        // Rich shaded root -> sunlit golden-green tip
        vec3 rootCol = vColor * 0.56;
        vec3 tipCol = mix(vColor * 1.24, uSunColor, 0.18 + max(0.0, vWind) * 0.32);
        vec3 col = mix(rootCol, tipCol, smoothstep(0.05, 0.95, vUv.y));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const grassPoints: Array<{ x: number; y: number; z: number; s: number; rot: number; color: string }> = [];
  const flowerPoints: Array<{ x: number; y: number; z: number; s: number; color: string }> = [];

  let seed = 88421;
  const rnd = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };

  // Dense lush grass around Meadow, Lookout, Base Camp, Forest & Lake banks
  for (let i = 0; i < 2600; i++) {
    // Concentrate 55% in scenic inner zone [-100..100], 45% across broader world
    const span = i < 1450 ? 160 : 320;
    const x = (rnd() - 0.5) * span;
    const z = (rnd() - 0.5) * span + (i < 1450 ? 28 : 0);
    const biome = getBiomeAt(x, z);
    if (biome === 'snow') continue;
    if (getTrailFactor(x, z) > 0.22) continue; // Keep dirt roads cleanly weed-free!

    const y = getTerrainHeight(x, z);
    if (y < WATER_LEVEL + 0.55) continue;
    const n = getTerrainNormal(x, z);
    if (n.y < 0.78) continue;

    let col = '#4eb842';
    if (biome === 'forest') col = rnd() > 0.5 ? '#2d8242' : '#3d994a';
    else if (biome === 'ruins') col = rnd() > 0.5 ? '#8ca843' : '#a8a245';
    else col = rnd() > 0.5 ? '#58c448' : '#44a93d';

    grassPoints.push({
      x,
      y: y - 0.04,
      z,
      s: 0.78 + rnd() * 0.78,
      rot: rnd() * Math.PI * 2,
      color: col,
    });

    if (biome === 'meadow' && flowerPoints.length < 340 && rnd() < 0.24) {
      const palette = ['#ffffff', '#fde047', '#93c5fd', '#fda4af'];
      flowerPoints.push({
        x: x + (rnd() - 0.5) * 0.4,
        y: y + 0.28,
        z: z + (rnd() - 0.5) * 0.4,
        s: 0.85 + rnd() * 0.6,
        color: palette[Math.floor(rnd() * palette.length)],
      });
    }
  }

  // Golden waving grass tufts on Floating Sky Islands!
  for (const isl of SKY_ISLANDS) {
    if (isl.isBossArena) continue;
    for (let k = 0; k < 48; k++) {
      const ang = rnd() * Math.PI * 2;
      const rad = Math.sqrt(rnd()) * (isl.radius - 1.6);
      grassPoints.push({
        x: isl.x + Math.cos(ang) * rad,
        y: isl.y - 0.02,
        z: isl.z + Math.sin(ang) * rad,
        s: 0.8 + rnd() * 0.55,
        rot: rnd() * Math.PI * 2,
        color: rnd() > 0.4 ? '#eab308' : '#facc15',
      });
    }
  }

  const grassGeo = createGrassTuftGeometry();
  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassPoints.length);
  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  grassPoints.forEach((gp, idx) => {
    dummy.position.set(gp.x, gp.y, gp.z);
    dummy.rotation.set(0, gp.rot, 0);
    dummy.scale.set(gp.s, gp.s, gp.s);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(idx, dummy.matrix);
    grassMesh.setColorAt(idx, c.set(gp.color));
  });
  grassMesh.frustumCulled = false;
  scene.add(grassMesh);

  // Wildflowers (small crisp sunlit petal rosettes)
  const flowerGeo = new THREE.DodecahedronGeometry(0.15, 0);
  const flowerMat = makeVinylMat('#ffffff', { roughness: 0.55, emissive: '#ffffff', emissiveIntensity: 0.14 });
  const flowerMesh = new THREE.InstancedMesh(flowerGeo, flowerMat, Math.max(1, flowerPoints.length));
  flowerPoints.forEach((fp, idx) => {
    dummy.position.set(fp.x, fp.y, fp.z);
    dummy.rotation.set(0, idx * 0.8, 0);
    dummy.scale.set(fp.s, fp.s * 0.55, fp.s);
    dummy.updateMatrix();
    flowerMesh.setMatrixAt(idx, dummy.matrix);
    flowerMesh.setColorAt(idx, c.set(fp.color));
  });
  scene.add(flowerMesh);

  // =========================================================================
  // 4. CLUSTERED STYLIZED VOLUMETRIC-FEEL CLOUDS
  // =========================================================================
  const cloudMat = makeVinylMat('#ffffff', { roughness: 0.92, transparent: true, opacity: 0.92 });
  const cloudGroups: THREE.Group[] = [];
  const cloudGeo = new THREE.IcosahedronGeometry(1.0, 0);
  for (let i = 0; i < 16; i++) {
    const grp = new THREE.Group();
    const lobes = 4 + (i % 2);
    for (let l = 0; l < lobes; l++) {
      const r = 4.2 + ((l * 1.9 + i) % 3.5);
      const puff = new THREE.Mesh(cloudGeo, cloudMat);
      puff.scale.set(r * 1.45, r * 0.62, r * 1.15);
      puff.position.set((l - lobes * 0.5) * 4.2, Math.sin(l * 1.4) * 1.3, Math.cos(l * 1.7) * 2.2);
      grp.add(puff);
    }
    grp.position.set(
      -170 + ((i * 61) % 340),
      26 + (i % 5) * 8,
      -170 + ((i * 97) % 340)
    );
    scene.add(grp);
    cloudGroups.push(grp);
  }

  return {
    skyMesh,
    waterMesh,
    grassMesh,
    flowerMesh,
    cloudGroups,
    update({ simTime, timeOfDay, biome, cameraPos, playerPos, sunDir }) {
      const dayBlend = Math.max(0, Math.sin(((timeOfDay - 6) / 12) * Math.PI));
      const dusk =
        Math.exp(-Math.pow((timeOfDay - 18.2) / 1.8, 2)) +
        Math.exp(-Math.pow((timeOfDay - 6.0) / 1.5, 2));
      const nightFactor = Math.max(0, 1 - dayBlend * 1.6);

      const zenith = new THREE.Color('#091224')
        .lerp(new THREE.Color('#2174d4'), dayBlend)
        .lerp(new THREE.Color('#6b3b8c'), Math.min(0.65, dusk * 0.7));
      const mid = new THREE.Color('#132342')
        .lerp(new THREE.Color('#66c2f5'), dayBlend)
        .lerp(new THREE.Color('#f97316'), Math.min(0.75, dusk * 0.75));
      const horizon = new THREE.Color('#1e293b')
        .lerp(new THREE.Color('#dff4ff'), dayBlend)
        .lerp(new THREE.Color('#fed7aa'), Math.min(0.85, dusk * 0.85));

      if (biome === 'snow') {
        mid.lerp(new THREE.Color('#cbd5e1'), 0.25);
        horizon.lerp(new THREE.Color('#f1f5f9'), 0.35);
      } else if (biome === 'sky') {
        zenith.lerp(new THREE.Color('#0ea5e9'), 0.22);
      }

      skyUniforms.uZenithColor.value.copy(zenith);
      skyUniforms.uMidColor.value.copy(mid);
      skyUniforms.uHorizonColor.value.copy(horizon);
      skyUniforms.uSunDir.value.copy(sunDir);
      skyUniforms.uNightFactor.value = nightFactor;
      skyUniforms.uTime.value = simTime;
      skyMesh.position.copy(cameraPos);

      waterUniforms.uTime.value = simTime;
      waterUniforms.uSunDir.value.copy(sunDir);
      waterUniforms.uSkyColor.value.copy(horizon);

      grassUniforms.uTime.value = simTime;
      grassUniforms.uPlayerPos.value.copy(playerPos);

      for (const cg of cloudGroups) {
        cg.position.x += 0.018;
        if (cg.position.x > 210) cg.position.x = -210;
      }
    },
  };
}
