import * as THREE from 'three';
import { getChibikkoFaceTexture, getStripedTieTexture, makeToonMat } from './toonMaterials';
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
  scarfTail: THREE.Mesh;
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
    bowAiming: boolean;
    hasWeapon: boolean;
    fuseId: FuseMaterialId | null;
    weaponColor: string;
    ultrahandActive: boolean;
    simTime: number;
  }) => void;
}

export function createChibikkoModel(): ChibikkoVisualRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const skinMat = makeToonMat('#f3b794');
  const hairMat = makeToonMat('#262226');
  const suitMat = makeToonMat('#1e293b');
  const shirtMat = makeToonMat('#f8fafc');
  const shoeMat = makeToonMat('#4a2c1d');
  const tieMat = makeToonMat('#ffffff', { map: getStripedTieTexture() });
  const scarfMat = makeToonMat('#dc2626');
  const badgeMat = makeToonMat('#cbd5e1', { emissive: '#94a3b8', emissiveIntensity: 0.25 });

  // Torso (Chibi 2-head-tall suit jacket!)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.56, 12), suitMat);
  torso.position.y = 0.62;
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Crisp white shirt triangle on chest (-Z front!)
  const shirt = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.32, 4), shirtMat);
  shirt.rotation.set(Math.PI, Math.PI * 0.25, 0);
  shirt.position.set(0, 0.72, -0.25);
  bodyPivot.add(shirt);

  // Striped gang tie
  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.28, 0.04), tieMat);
  tie.position.set(0, 0.65, -0.34);
  bodyPivot.add(tie);

  // Gang lapel pin
  const pin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.03), badgeMat);
  pin.position.set(0.17, 0.76, -0.31);
  bodyPivot.add(pin);

  // Adventurer scarf collar & fluttering tail on +Z back
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.075, 8, 16), scarfMat);
  collar.rotation.x = Math.PI * 0.5;
  collar.position.y = 0.91;
  bodyPivot.add(collar);

  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.44), scarfMat);
  scarfTail.position.set(-0.08, 0.85, 0.34);
  scarfTail.rotation.x = 0.32;
  bodyPivot.add(scarfTail);

  // Adventurer small pack
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.22), makeToonMat('#78350f'));
  pack.position.set(0, 0.65, 0.32);
  pack.castShadow = true;
  bodyPivot.add(pack);

  // Head Group (Big expressive chibi vinyl toy head!)
  const head = new THREE.Group();
  head.position.y = 1.24;
  bodyPivot.add(head);

  const faceMat = new THREE.MeshToonMaterial({
    map: getChibikkoFaceTexture(),
    gradientMap: makeToonMat('#ffffff').gradientMap,
  });
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 16), faceMat);
  // Rotate +X (UV x=0.5 center of canvas) cleanly toward -Z front!
  headMesh.rotation.y = Math.PI * 0.5;
  headMesh.castShadow = true;
  head.add(headMesh);

  // Cute round chibi nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), skinMat);
  nose.position.set(0, -0.02, -0.41);
  head.add(nose);

  // Sculpted Ears
  for (const dir of [-1, 1] as const) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), skinMat);
    ear.scale.set(0.55, 1.0, 0.85);
    ear.position.set(dir * 0.41, -0.02, 0.02);
    head.add(ear);
  }

  // Sculpted Hair cap + gang boss parted hairline & sideburns matching gang.jpg
  const hairBack = new THREE.Mesh(
    new THREE.SphereGeometry(0.436, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.54),
    hairMat
  );
  hairBack.rotation.x = 0.36;
  hairBack.castShadow = true;
  head.add(hairBack);

  const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.39, 14, 12), hairMat);
  hairCrown.scale.set(1.06, 0.48, 0.92);
  hairCrown.position.set(0, 0.27, -0.02);
  head.add(hairCrown);

  // Legs
  const buildLeg = (xOff: number) => {
    const leg = new THREE.Group();
    leg.position.set(xOff, 0.36, 0);
    const pants = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.28, 10), suitMat);
    pants.position.y = -0.14;
    pants.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 10), shoeMat);
    shoe.scale.set(0.95, 0.72, 1.45);
    shoe.position.set(0, -0.28, -0.05);
    shoe.castShadow = true;
    leg.add(pants, shoe);
    bodyPivot.add(leg);
    return leg;
  };
  const leftLeg = buildLeg(-0.15);
  const rightLeg = buildLeg(0.15);

  // Arms
  const buildArm = (xOff: number) => {
    const arm = new THREE.Group();
    arm.position.set(xOff, 0.84, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.32, 10), suitMat);
    sleeve.position.y = -0.16;
    sleeve.castShadow = true;
    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), skinMat);
    fist.position.y = -0.34;
    arm.add(sleeve, fist);
    bodyPivot.add(arm);
    return arm;
  };
  const leftArm = buildArm(-0.4);
  const rightArm = buildArm(0.4);

  // Dynamic Weapon + Visible Scrabuild Fuse Slot mounted on right hand!
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0, -0.34, -0.04);
  weaponGroup.rotation.x = Math.PI * 0.45;
  rightArm.add(weaponGroup);

  const shaftMat = makeToonMat('#92400e');
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.92, 8), shaftMat);
  shaft.position.y = 0.42;
  shaft.castShadow = true;
  weaponGroup.add(shaft);

  const fuseSlot = new THREE.Group();
  fuseSlot.position.set(0, 0.86, 0);
  weaponGroup.add(fuseSlot);

  // Pre-build 5 crisp Fuse visual attachments so switching never allocates during frame!
  const fuseVisuals: Record<FuseMaterialId, THREE.Object3D> = {
    boulder: new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), makeToonMat('#78716c')),
    iron_spike: (() => {
      const g = new THREE.Group();
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), makeToonMat('#cbd5e1'));
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.34, 6), makeToonMat('#e2e8f0'));
      tip.position.y = 0.24;
      g.add(core, tip);
      return g;
    })(),
    ice_crystal: new THREE.Mesh(
      new THREE.OctahedronGeometry(0.23, 0),
      makeToonMat('#38bdf8', { emissive: '#0284c7', emissiveIntensity: 0.45, transparent: true, opacity: 0.9 })
    ),
    fire_ruby: new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.22, 0),
      makeToonMat('#f97316', { emissive: '#ea580c', emissiveIntensity: 0.65 })
    ),
    zonai_fan_part: (() => {
      const g = new THREE.Group();
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 8, 16), makeToonMat('#14b8a6'));
      const blades = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.03), makeToonMat('#6ee7b7'));
      g.add(rim, blades);
      return g;
    })(),
  };
  for (const vis of Object.values(fuseVisuals)) {
    vis.visible = false;
    fuseSlot.add(vis);
  }

  // TotK-inspired Chibikko Paraglider above head!
  const gliderGroup = new THREE.Group();
  gliderGroup.position.set(0, 1.98, 0.05);
  gliderGroup.visible = false;
  bodyPivot.add(gliderGroup);

  const canopyMat = makeToonMat('#ef4444', { side: THREE.DoubleSide });
  const trimMat = makeToonMat('#facc15', { side: THREE.DoubleSide });
  const wingGeo = new THREE.ConeGeometry(1.45, 0.42, 4);
  const canopy = new THREE.Mesh(wingGeo, canopyMat);
  canopy.scale.set(1.45, 1.0, 0.72);
  canopy.rotation.y = Math.PI * 0.25;
  canopy.castShadow = true;
  gliderGroup.add(canopy);

  const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.06, 0.55), trimMat);
  emblem.position.y = 0.08;
  gliderGroup.add(emblem);

  // Twin wood struts reaching down toward Hero's hands
  for (const dir of [-1, 1] as const) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.78, 6), shaftMat);
    strut.position.set(dir * 0.36, -0.36, -0.02);
    strut.rotation.z = dir * 0.25;
    gliderGroup.add(strut);
  }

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
    scarfTail,
    weaponGroup,
    fuseSlot,
    update(params) {
      root.position.set(params.x, params.y, params.z);
      root.rotation.y = params.yaw;

      // Reset poses smoothly
      bodyPivot.position.set(0, 0, 0);
      bodyPivot.rotation.set(0, 0, 0);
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

      weaponGroup.visible = params.hasWeapon && params.mode !== 'gliding' && params.mode !== 'climbing';

      if (params.mode === 'gliding') {
        gliderGroup.visible = true;
        bodyPivot.rotation.x = 0.14;
        leftArm.rotation.x = -2.45;
        leftArm.rotation.z = 0.2;
        rightArm.rotation.x = -2.45;
        rightArm.rotation.z = -0.2;
        leftLeg.rotation.x = 0.32 + Math.sin(params.simTime * 5) * 0.12;
        rightLeg.rotation.x = -0.22 - Math.sin(params.simTime * 5) * 0.12;
        gliderGroup.rotation.z = Math.sin(params.simTime * 2.5) * 0.05;
      } else if (params.mode === 'climbing') {
        const c = Math.sin(params.walkPhase);
        leftArm.rotation.x = -1.9 + c * 0.55;
        rightArm.rotation.x = -1.9 - c * 0.55;
        leftLeg.rotation.x = -0.45 - c * 0.45;
        rightLeg.rotation.x = -0.45 + c * 0.45;
      } else if (params.mode === 'mounted') {
        bodyPivot.position.y = -0.15;
        leftArm.rotation.x = -1.15;
        rightArm.rotation.x = -1.15;
        leftLeg.rotation.x = -0.8;
        rightLeg.rotation.x = -0.8;
      } else if (params.dodgeTimer > 0) {
        bodyPivot.rotation.x = (1 - params.dodgeTimer / 0.34) * Math.PI * 2;
      } else {
        const stride = Math.sin(params.walkPhase);
        leftLeg.rotation.x = stride * 0.55;
        rightLeg.rotation.x = -stride * 0.55;
        leftArm.rotation.x = -stride * 0.45;
        rightArm.rotation.x = stride * 0.45;
        bodyPivot.position.y = Math.abs(stride) * 0.04;
      }

      // Ultrahand raised-hand magic cast pose
      if (params.ultrahandActive) {
        leftArm.rotation.x = -1.55;
        leftArm.rotation.z = 0.15;
      }

      // Bow aim pose
      if (params.bowAiming) {
        leftArm.rotation.x = -1.55;
        rightArm.rotation.x = -1.45;
      }

      // Weapon slash swing animation
      if (params.attackTimer > 0) {
        const t = 1 - params.attackTimer / 0.3;
        const swingDir = params.comboStep === 2 ? -1 : 1;
        rightArm.rotation.x = -2.2 + t * 2.8;
        rightArm.rotation.y = swingDir * (-0.9 + t * 1.8);
      }

      // Fluttering scarf tail
      scarfTail.rotation.x = 0.28 + Math.sin(params.simTime * 7.5) * 0.14;
    },
  };
}
