import * as THREE from 'three';
import {
  getChibikkoSkinTexture,
  getContactShadowTexture,
  getStripedTieTexture,
  getWoodBarkTexture,
  makeVinylMat,
} from './toonMaterials';
import type { FuseMaterialId, PlayerMode } from '../sim/types';

export interface ChibikkoVisualRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  gliderGroup: THREE.Group;
  weaponGroup: THREE.Group;
  fuseSlot: THREE.Group;
  update: (params: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    mode: PlayerMode;
    walkPhase: number;
    attackTimer: number;
    comboStep: number;
    dodgeTimer: number;
    landingSquash: number;
    bowAiming: boolean;
    hasWeapon: boolean;
    fuseId: FuseMaterialId | null;
    weaponColor: string;
    ultrahandActive: boolean;
    simTime: number;
  }) => void;
}

/**
 * High-detail articulated 3D vinyl figurine model faithful to `gang.jpg`:
 * - Chunky 2-head-tall chibi proportions
 * - High open forehead with neat side-parted hairline tufts & tapered sideburns (NO helmet cap!)
 * - 3D sculpted massive angled black V-eyebrows, glossy glaring eyes w/ catchlights, bulbous nose,
 *   and expressive open shouting mouth with teeth & tongue
 * - Tailored dark-navy gang suit with V-shirt, diagonal striped tie, folded lapels, silver lapel pin,
 *   jacket button, pocket flaps, sculpted fists, and glossy dark-brown leather dress shoes
 */
export function createChibikkoModel(): ChibikkoVisualRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Soft ground contact shadow under Chibikko's shoes
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.35, 1.35),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    })
  );
  shadowPlane.rotation.x = -Math.PI * 0.5;
  shadowPlane.position.y = 0.03;
  root.add(shadowPlane);

  // Faithful gang.jpg vinyl figurine materials
  const skinMat = makeVinylMat('#f3bc98', { roughness: 0.38, metalness: 0.02 });
  const skinHeadMat = makeVinylMat('#ffffff', {
    map: getChibikkoSkinTexture(),
    roughness: 0.38,
    metalness: 0.02,
  });
  const earInnerMat = makeVinylMat('#d98d68', { roughness: 0.48 });
  const hairMat = makeVinylMat('#2b231f', { roughness: 0.34, metalness: 0.06 });
  const browMat = makeVinylMat('#161314', { roughness: 0.28, metalness: 0.05 });
  const scleraMat = makeVinylMat('#ffffff', { roughness: 0.16, metalness: 0.02 });
  const pupilMat = makeVinylMat('#141114', { roughness: 0.12, metalness: 0.08 });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const mouthCavityMat = makeVinylMat('#581318', { roughness: 0.42 });
  const teethMat = makeVinylMat('#ffffff', { roughness: 0.2 });
  const tongueMat = makeVinylMat('#dc5454', { roughness: 0.32 });

  const suitMat = makeVinylMat('#222e42', { roughness: 0.68, metalness: 0.05 });
  const suitDarkMat = makeVinylMat('#182233', { roughness: 0.72 });
  const shirtMat = makeVinylMat('#f8fafc', { roughness: 0.55 });
  const tieMat = makeVinylMat('#ffffff', { map: getStripedTieTexture(), roughness: 0.48 });
  const pinMat = makeVinylMat('#e2e8f0', { roughness: 0.22, metalness: 0.82 });
  const shoeMat = makeVinylMat('#3a1f12', { roughness: 0.22, metalness: 0.12 });
  const leatherPackMat = makeVinylMat('#7c431f', { roughness: 0.62 });
  const brassMat = makeVinylMat('#eab308', { roughness: 0.28, metalness: 0.72 });

  // =========================================================================
  // 1. TAILORED DARK-NAVY GANG SUIT TORSO (Broad & stocky vinyl figurine!)
  // =========================================================================
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.39, 0.52, 16), suitMat);
  torso.scale.set(1.12, 1.0, 0.88);
  torso.position.y = 0.58;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  // Rounded jacket shoulders & upper chest fullness
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), suitMat);
  chest.scale.set(1.12, 0.58, 0.88);
  chest.position.y = 0.76;
  chest.castShadow = true;
  bodyPivot.add(chest);

  // Crisp White Dress Shirt V-front recessed cleanly behind lapels
  const shirtV = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.25, 0.04), shirtMat);
  shirtV.position.set(0, 0.72, -0.292);
  shirtV.rotation.x = -0.06;
  bodyPivot.add(shirtV);

  // Iconic Diagonal Navy-and-Silver Striped Tie (Knot + Tapered Blade)
  const tieKnot = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.075, 0.055), tieMat);
  tieKnot.position.set(0, 0.805, -0.315);
  tieKnot.rotation.z = Math.PI * 0.25;
  bodyPivot.add(tieKnot);

  const tieBlade = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.23, 0.036), tieMat);
  tieBlade.position.set(0, 0.665, -0.322);
  bodyPivot.add(tieBlade);

  // 3D Sculpted Suit Lapels cleanly framing the V-shirt & striped tie
  for (const dir of [-1, 1] as const) {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.31, 0.05), suitDarkMat);
    lapel.position.set(dir * 0.145, 0.70, -0.302);
    lapel.rotation.set(-0.08, dir * -0.22, dir * 0.34);
    bodyPivot.add(lapel);

    // Jacket pocket flaps on lower front
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.038, 0.038), suitDarkMat);
    pocket.position.set(dir * 0.21, 0.44, -0.325);
    pocket.rotation.y = dir * -0.22;
    bodyPivot.add(pocket);
  }

  // Metallic Square Gang Lapel Pin on Left Chest (+X) with dark center dot — iconic gang.jpg detail!
  const lapelPin = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.07, 0.028), pinMat);
  lapelPin.position.set(0.175, 0.675, -0.332);
  lapelPin.rotation.y = -0.22;
  bodyPivot.add(lapelPin);

  const pinDot = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.034), browMat);
  pinDot.position.set(0.175, 0.675, -0.335);
  pinDot.rotation.y = -0.22;
  bodyPivot.add(pinDot);

  // Suit center button
  const suitBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.025, 10), suitDarkMat);
  suitBtn.rotation.x = Math.PI * 0.5;
  suitBtn.position.set(0, 0.5, -0.348);
  bodyPivot.add(suitBtn);

  // Compact Adventurer Leather Satchel + Rolled Paraglider Pack on BACK (+Z) — never obscures front tie!
  const packGroup = new THREE.Group();
  packGroup.position.set(0, 0.62, 0.32);
  const packBody = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.18), leatherPackMat);
  packBody.castShadow = true;
  const packFlap = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.2), makeVinylMat('#5c2e14', { roughness: 0.58 }));
  packFlap.position.y = 0.12;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.04), brassMat);
  buckle.position.set(0, 0.06, 0.1);
  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.44, 10), makeVinylMat('#dc2626', { roughness: 0.65 }));
  bedroll.rotation.z = Math.PI * 0.5;
  bedroll.position.y = 0.23;
  packGroup.add(packBody, packFlap, buckle, bedroll);
  bodyPivot.add(packGroup);

  // =========================================================================
  // 2. ICONIC GANG.JPG 3D SCULPTED CHIBI HEAD!
  // =========================================================================
  const head = new THREE.Group();
  head.position.y = 1.26;
  bodyPivot.add(head);

  // Slightly chubby wide chibi skull:
  // NOTE: skull.rotation.y = PI/2 swaps local X<->Z, so scale(0.98, 0.96, 1.07) makes world-X wide (1.07) & world-Z compact (0.98)!
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.455, 28, 22), skinHeadMat);
  skull.scale.set(0.98, 0.96, 1.07);
  skull.rotation.y = Math.PI * 0.5;
  skull.castShadow = true;
  skull.receiveShadow = true;
  head.add(skull);

  // Sculpted Cupped Ears (outer rim + warm inner concha)
  for (const dir of [-1, 1] as const) {
    const earGrp = new THREE.Group();
    earGrp.position.set(dir * 0.485, -0.02, 0.01);
    const outerEar = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), skinMat);
    outerEar.scale.set(0.54, 1.05, 0.85);
    outerEar.castShadow = true;
    const innerEar = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), earInnerMat);
    innerEar.scale.set(0.5, 0.92, 0.72);
    innerEar.position.set(dir * 0.022, -0.01, -0.025);
    earGrp.add(outerEar, innerEar);
    head.add(earGrp);
  }

  // Seamless Full-Back & High-Forehead Hair matching gang.jpg (authentic open forehead + full back wrap!)
  const hairBackCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.476, 26, 20, 0, Math.PI * 2, 0, Math.PI * 0.52),
    hairMat
  );
  hairBackCap.scale.set(1.08, 0.98, 1.02);
  hairBackCap.rotation.x = 0.76;
  hairBackCap.position.set(0, 0.012, 0.015);
  hairBackCap.castShadow = true;
  head.add(hairBackCap);

  // Full lower back + behind-ear wrap covering +Z completely down to the collar line!
  const hairNape = new THREE.Mesh(
    new THREE.SphereGeometry(0.474, 24, 16, -Math.PI * 0.04, Math.PI * 1.08, Math.PI * 0.22, Math.PI * 0.64),
    hairMat
  );
  hairNape.scale.set(1.08, 0.97, 1.02);
  hairNape.position.set(0, 0, 0.012);
  hairNape.castShadow = true;
  head.add(hairNape);

  // Small crisp dark hair notches along the high open forehead hairline (gang.jpg trademark!)
  for (const [tx, ty, tz, rz] of [
    [-0.17, 0.36, -0.22, 0.28],
    [-0.06, 0.382, -0.23, 0.14],
    [0.05, 0.382, -0.23, -0.08],
    [0.16, 0.365, -0.215, -0.24],
    [0.26, 0.325, -0.175, -0.4],
  ] as const) {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.1, 6), hairMat);
    tuft.position.set(tx, ty, tz);
    tuft.rotation.set(1.05, 0, rz);
    head.add(tuft);
  }

  // Tapered Sideburns hugging both temples cleanly in front of the ears
  for (const dir of [-1, 1] as const) {
    const sideburn = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.25, 0.13), hairMat);
    sideburn.position.set(dir * 0.455, 0.09, -0.045);
    sideburn.rotation.set(0.16, dir * 0.24, dir * 0.06);
    head.add(sideburn);
  }

  // 3D SCULPTED FIERCE EYES (Big expressive white globes + bold dark pupils + catchlights + V-angled lids!)
  for (const dir of [-1, 1] as const) {
    const eyeGrp = new THREE.Group();
    eyeGrp.position.set(dir * 0.16, 0.032, -0.402);
    eyeGrp.rotation.y = dir * -0.24;

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.098, 16, 12), scleraMat);
    sclera.scale.set(1.1, 0.82, 0.42);
    eyeGrp.add(sclera);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), pupilMat);
    pupil.scale.set(0.96, 0.96, 0.45);
    pupil.position.set(-dir * 0.015, -0.004, -0.035);
    eyeGrp.add(pupil);

    const spec = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), catchlightMat);
    spec.position.set(-dir * 0.032, 0.016, -0.052);
    eyeGrp.add(spec);

    // Fierce V-angled upper eyelid rim plunging DOWN toward the nose bridge (dir * +0.24 -> \/)!
    const upperLid = new THREE.Mesh(new THREE.BoxGeometry(0.215, 0.036, 0.058), browMat);
    upperLid.position.set(0, 0.058, -0.025);
    upperLid.rotation.z = dir * 0.24;
    eyeGrp.add(upperLid);

    // Soft under-eye cheek contour
    const lowerLid = new THREE.Mesh(new THREE.SphereGeometry(0.078, 10, 8), skinMat);
    lowerLid.scale.set(1.22, 0.34, 0.44);
    lowerLid.position.set(0, -0.076, -0.01);
    eyeGrp.add(lowerLid);

    head.add(eyeGrp);
  }

  // 3D SCULPTED MASSIVE THICK BLACK V-EYEBROWS (gang.jpg signature fierce \/ frown!)
  for (const dir of [-1, 1] as const) {
    const browGrp = new THREE.Group();
    browGrp.position.set(dir * 0.168, 0.166, -0.404);
    // dir * +0.36 angles inner brow ends sharply DOWN toward the nose bridge (\/)!
    browGrp.rotation.set(-0.08, dir * -0.24, dir * 0.36);

    const browMain = new THREE.Mesh(new THREE.BoxGeometry(0.255, 0.08, 0.072), browMat);
    browMain.castShadow = true;
    const browIn = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), browMat);
    browIn.position.set(-dir * 0.118, 0, 0);
    const browOut = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), browMat);
    browOut.position.set(dir * 0.12, -0.008, 0);

    browGrp.add(browMain, browIn, browOut);
    head.add(browGrp);
  }

  // 3D SCULPTED BULBOUS CHIBI NOSE
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.086, 14, 12), makeVinylMat('#f0ad86', { roughness: 0.34 }));
  nose.scale.set(1.22, 0.86, 0.92);
  nose.position.set(0, -0.055, -0.442);
  nose.castShadow = true;
  head.add(nose);

  // 3D SCULPTED EXPRESSIVE MOUTH (Dynamic Idle Scowl <-> Fierce Battle Shout!)
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, -0.215, -0.39);
  head.add(mouthGroup);

  const mouthCavity = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.135, 0.06), mouthCavityMat);
  const mouthUpperLip = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.032, 0.072), skinMat);
  mouthUpperLip.position.y = 0.072;
  const mouthLowerLip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.028, 0.068), skinMat);
  mouthLowerLip.position.y = -0.072;

  const upperTeeth = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.038, 0.05), teethMat);
  upperTeeth.position.set(0, 0.042, -0.015);

  const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.078, 12, 10), tongueMat);
  tongue.scale.set(1.25, 0.45, 0.65);
  tongue.position.set(0, -0.038, -0.012);

  mouthGroup.add(mouthCavity, mouthUpperLip, mouthLowerLip, upperTeeth, tongue);

  // =========================================================================
  // 3. CHUNKY LEGS & GLOSSY LEATHER SHOES
  // =========================================================================
  const buildLeg = (xOff: number) => {
    const leg = new THREE.Group();
    leg.position.set(xOff, 0.34, 0);
    const pants = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.105, 0.26, 12), suitMat);
    pants.position.y = -0.13;
    pants.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 10), shoeMat);
    shoe.scale.set(0.96, 0.68, 1.48);
    shoe.position.set(0, -0.26, -0.05);
    shoe.castShadow = true;
    leg.add(pants, shoe);
    bodyPivot.add(leg);
    return leg;
  };
  const leftLeg = buildLeg(-0.165);
  const rightLeg = buildLeg(0.165);

  // =========================================================================
  // 4. CHUNKY SUIT ARMS, CUFFS & SCULPTED FISTS (Tucked cleanly into tailored shoulders!)
  // =========================================================================
  const buildArm = (xOff: number, isRight: boolean) => {
    const arm = new THREE.Group();
    arm.position.set(xOff, 0.74, 0);
    arm.rotation.z = isRight ? 0.16 : -0.16;

    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), suitMat);
    shoulder.castShadow = true;
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.09, 0.29, 12), suitMat);
    sleeve.position.y = -0.15;
    sleeve.castShadow = true;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.038, 12), shirtMat);
    cuff.position.y = -0.3;

    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.108, 12, 10), skinMat);
    fist.position.y = -0.36;
    fist.castShadow = true;
    const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), skinMat);
    thumb.position.set(isRight ? -0.07 : 0.07, -0.34, -0.06);

    arm.add(shoulder, sleeve, cuff, fist, thumb);
    bodyPivot.add(arm);
    return arm;
  };
  const leftArm = buildArm(-0.375, false);
  const rightArm = buildArm(0.375, true);

  // =========================================================================
  // 5. DETAILED 3D WEAPON + SCRABUILD FUSE ATTACHMENTS
  // =========================================================================
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0, -0.37, -0.06);
  weaponGroup.rotation.x = Math.PI * 0.45;
  rightArm.add(weaponGroup);

  const shaftMat = makeVinylMat('#8b4e24', { map: getWoodBarkTexture(), roughness: 0.65 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.96, 10), shaftMat);
  shaft.position.y = 0.44;
  shaft.castShadow = true;
  const hiltGuard = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 10), brassMat);
  hiltGuard.position.y = 0.16;
  weaponGroup.add(shaft, hiltGuard);

  const fuseSlot = new THREE.Group();
  fuseSlot.position.set(0, 0.9, 0);
  weaponGroup.add(fuseSlot);

  const fuseVisuals: Record<FuseMaterialId, THREE.Object3D> = {
    boulder: (() => {
      const g = new THREE.Group();
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.25, 0), makeVinylMat('#78716c', { roughness: 0.85 }));
      const rock2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15, 0), makeVinylMat('#57534e', { roughness: 0.88 }));
      rock2.position.set(0.13, 0.08, 0.08);
      g.add(rock, rock2);
      return g;
    })(),
    iron_spike: (() => {
      const g = new THREE.Group();
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), makeVinylMat('#94a3b8', { metalness: 0.78, roughness: 0.25 }));
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.38, 6), makeVinylMat('#e2e8f0', { metalness: 0.85, roughness: 0.2 }));
      tip.position.y = 0.26;
      g.add(core, tip);
      return g;
    })(),
    ice_crystal: (() => {
      const g = new THREE.Group();
      const mat = makeVinylMat('#38bdf8', {
        emissive: '#0284c7',
        emissiveIntensity: 0.55,
        roughness: 0.15,
        transparent: true,
        opacity: 0.88,
      });
      const main = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), mat);
      main.scale.set(0.85, 1.45, 0.85);
      const side = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), mat);
      side.position.set(0.13, -0.02, 0.06);
      side.rotation.z = -0.5;
      g.add(main, side);
      return g;
    })(),
    fire_ruby: (() => {
      const g = new THREE.Group();
      const core = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.23, 0),
        makeVinylMat('#f97316', { emissive: '#ea580c', emissiveIntensity: 0.9, roughness: 0.22 })
      );
      const aura = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.31, 0),
        makeVinylMat('#fde047', { emissive: '#f59e0b', emissiveIntensity: 0.7, transparent: true, opacity: 0.35 })
      );
      g.add(core, aura);
      return g;
    })(),
    zonai_fan_part: (() => {
      const g = new THREE.Group();
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.045, 10, 18), makeVinylMat('#0f766e', { metalness: 0.45, roughness: 0.32 }));
      const blades = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 0.03), makeVinylMat('#5eead4', { emissive: '#14b8a6', emissiveIntensity: 0.5 }));
      blades.name = 'fuseFan';
      const b2 = blades.clone();
      b2.rotation.z = Math.PI * 0.5;
      blades.add(b2);
      g.add(rim, blades);
      return g;
    })(),
  };
  for (const vis of Object.values(fuseVisuals)) {
    vis.visible = false;
    fuseSlot.add(vis);
  }

  // =========================================================================
  // 6. RIBBED CHIBIKKO PARAGLIDER (ちびっこパラセール)
  // =========================================================================
  const gliderGroup = new THREE.Group();
  gliderGroup.position.set(0, 2.08, 0.04);
  gliderGroup.visible = false;
  bodyPivot.add(gliderGroup);

  const canopyMat = makeVinylMat('#dc2626', { roughness: 0.65, side: THREE.DoubleSide });
  const trimMat = makeVinylMat('#facc15', { roughness: 0.45, metalness: 0.25, side: THREE.DoubleSide });
  const frameMat = makeVinylMat('#78350f', { map: getWoodBarkTexture(), roughness: 0.72 });

  // Wing pair slightly arched like TotK paraglider!
  for (const dir of [-1, 1] as const) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.05, 1.05), canopyMat);
    wing.position.set(dir * 0.66, 0.06, 0);
    wing.rotation.z = dir * -0.14;
    wing.castShadow = true;
    gliderGroup.add(wing);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.056, 0.16), trimMat);
    stripe.position.set(dir * 0.66, 0.065, -0.35);
    stripe.rotation.z = dir * -0.14;
    gliderGroup.add(stripe);

    // Diagonal wood spars & hanging grips
    const spar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.82, 8), frameMat);
    spar.position.set(dir * 0.36, -0.36, -0.02);
    spar.rotation.z = dir * 0.28;
    gliderGroup.add(spar);
  }
  const centerSpine = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.24, 8), frameMat);
  centerSpine.rotation.x = Math.PI * 0.5;
  centerSpine.position.y = 0.14;
  gliderGroup.add(centerSpine);

  let lastWeaponColor = '';
  let lastFuseId: FuseMaterialId | null | undefined = undefined;

  return {
    root,
    bodyPivot,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    gliderGroup,
    weaponGroup,
    fuseSlot,
    update(params) {
      root.position.set(params.x, params.y, params.z);
      root.rotation.y = params.yaw;

      // Landing / Jump Squash-and-Stretch juice!
      const sq = params.landingSquash;
      const sy = 1 - sq * 0.22;
      const sxz = 1 + sq * 0.14;
      bodyPivot.scale.set(sxz, sy, sxz);

      bodyPivot.position.set(0, 0, 0);
      bodyPivot.rotation.set(0, 0, 0);
      head.rotation.set(0, 0, 0);
      leftArm.rotation.set(0, 0, 0);
      rightArm.rotation.set(0, 0, 0);
      leftLeg.rotation.set(0, 0, 0);
      rightLeg.rotation.set(0, 0, 0);
      gliderGroup.visible = false;

      if (params.weaponColor !== lastWeaponColor) {
        shaftMat.color.set(params.weaponColor);
        lastWeaponColor = params.weaponColor;
      }
      if (params.fuseId !== lastFuseId) {
        for (const [k, obj] of Object.entries(fuseVisuals)) {
          obj.visible = k === params.fuseId;
        }
        lastFuseId = params.fuseId;
      }

      if (params.fuseId === 'zonai_fan_part') {
        const fan = fuseVisuals.zonai_fan_part.getObjectByName('fuseFan');
        if (fan) fan.rotation.z = params.simTime * 10;
      }

      weaponGroup.visible = params.hasWeapon && params.mode !== 'gliding' && params.mode !== 'climbing';

      // Dynamic facial expression: wide fierce gang.jpg shout during action, gritty scowl at rest!
      const shouting =
        params.attackTimer > 0 ||
        params.dodgeTimer > 0 ||
        params.mode === 'air' ||
        params.ultrahandActive;
      mouthGroup.scale.set(shouting ? 1.12 : 0.96, shouting ? 1.18 : 0.86, 1.0);

      // Hide contact shadow while gliding high off the ground
      shadowPlane.visible = params.mode === 'ground' || params.mode === 'mounted';

      if (params.mode === 'gliding') {
        gliderGroup.visible = true;
        bodyPivot.rotation.x = 0.16;
        leftArm.rotation.x = -2.55;
        leftArm.rotation.z = 0.24;
        rightArm.rotation.x = -2.55;
        rightArm.rotation.z = -0.24;
        leftLeg.rotation.x = 0.34 + Math.sin(params.simTime * 5.2) * 0.12;
        rightLeg.rotation.x = -0.22 - Math.sin(params.simTime * 5.2) * 0.12;
        gliderGroup.rotation.z = Math.sin(params.simTime * 2.6) * 0.055;
      } else if (params.mode === 'climbing') {
        const c = Math.sin(params.walkPhase);
        leftArm.rotation.x = -2.0 + c * 0.55;
        rightArm.rotation.x = -2.0 - c * 0.55;
        leftLeg.rotation.x = -0.45 - c * 0.45;
        rightLeg.rotation.x = -0.45 + c * 0.45;
      } else if (params.mode === 'mounted') {
        bodyPivot.position.y = -0.14;
        leftArm.rotation.x = -1.15;
        rightArm.rotation.x = -1.15;
        leftLeg.rotation.x = -0.82;
        rightLeg.rotation.x = -0.82;
      } else if (params.dodgeTimer > 0) {
        bodyPivot.rotation.x = (1 - params.dodgeTimer / 0.34) * Math.PI * 2;
      } else {
        const stride = Math.sin(params.walkPhase);
        leftLeg.rotation.x = stride * 0.6;
        rightLeg.rotation.x = -stride * 0.6;
        leftArm.rotation.x = -stride * 0.52;
        rightArm.rotation.x = stride * 0.52;
        bodyPivot.position.y = Math.abs(stride) * 0.045;
        // Subtle head bob & confident swagger
        head.rotation.z = stride * 0.045;
      }

      if (params.ultrahandActive) {
        leftArm.rotation.x = -1.6;
        leftArm.rotation.z = 0.16;
      }

      if (params.bowAiming) {
        leftArm.rotation.x = -1.55;
        rightArm.rotation.x = -1.45;
      }

      if (params.attackTimer > 0) {
        const t = 1 - params.attackTimer / 0.3;
        const swingDir = params.comboStep === 2 ? -1 : 1;
        rightArm.rotation.x = -2.25 + t * 2.9;
        rightArm.rotation.y = swingDir * (-0.95 + t * 1.9);
      }
    },
  };
}
