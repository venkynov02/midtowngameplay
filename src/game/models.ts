import * as THREE from 'three';
import { OutfitItem, VehicleKind, WeaponId } from './types';

export interface PlayerRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Mesh;
  jacketMat: THREE.MeshStandardMaterial;
  pantsMat: THREE.MeshStandardMaterial;
  shoeMat: THREE.MeshStandardMaterial;
  hatMesh: THREE.Mesh;
  shadesMesh: THREE.Mesh;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  pistolMesh: THREE.Group;
  smgMesh: THREE.Group;
  shotgunMesh: THREE.Group;
  racketMesh: THREE.Group;
  muzzleFlash: THREE.Mesh;
  applyOutfit: (outfit: OutfitItem) => void;
  setWeaponVisible: (weapon: WeaponId) => void;
}

export interface VehicleRig {
  root: THREE.Group;
  kind: VehicleKind;
  name: string;
  bodyGroup: THREE.Group;
  wheels: THREE.Object3D[];
  frontWheelSteerPivots: THREE.Object3D[];
  headlightMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  headlightSpot?: THREE.SpotLight;
  maxSpeed: number;
  accel: number;
  turnSpeed: number;
  width: number;
  length: number;
}

function createChevronTeeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  // Royal cobalt blue base
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 256);
  // Subtle darker chevron V stripes across front chest (tinted by material color)
  ctx.strokeStyle = 'rgba(10, 30, 95, 0.34)';
  ctx.lineWidth = 14;
  for (let y = 36; y <= 170; y += 30) {
    ctx.beginPath();
    ctx.moveTo(24, y - 36);
    ctx.lineTo(128, y + 32);
    ctx.lineTo(232, y - 36);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createPlayerRig(shadowTex: THREE.Texture, isPlayerHero = true): PlayerRig {
  const root = new THREE.Group();

  // Contact shadow disc grounded at y=0.02
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 1.1),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.55 })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.02;
  root.add(shadowPlane);

  const hips = new THREE.Group();
  hips.position.y = 0.9;
  root.add(hips);

  // Match the person in the photo for the playable hero
  const skinMat = new THREE.MeshStandardMaterial({
    color: isPlayerHero ? 0x8c5535 : 0xc68b65,
    roughness: 0.72,
    metalness: 0.02,
  });
  const teeTex = isPlayerHero ? createChevronTeeTexture() : null;
  const jacketMat = new THREE.MeshStandardMaterial({
    color: 0x1152e0,
    map: teeTex,
    roughness: 0.72,
    metalness: 0.04,
  });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2e64a8, roughness: 0.82, metalness: 0.03 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x363a40, roughness: 0.62, metalness: 0.08 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xdcd8c8, roughness: 0.85 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x141210, roughness: 0.88 });

  // Torso (Primary Silhouette - fitted athletic tee / jacket)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 0.28), jacketMat);
  torso.position.y = 0.31;
  torso.castShadow = true;
  hips.add(torso);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.14, 12), skinMat);
  neck.position.y = 0.64;
  hips.add(neck);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.172, 18, 16), skinMat);
  head.scale.set(0.95, 1.06, 0.98);
  head.position.y = 0.81;
  head.castShadow = true;
  hips.add(head);

  // Ears
  [-0.16, 0.16].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), skinMat);
    ear.scale.set(0.55, 1.1, 0.75);
    ear.position.set(ex, 0.8, 0.01);
    hips.add(ear);
  });

  // Short cropped dark hair with slight top volume matching photo
  const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.31), hairMat);
  hairTop.position.set(0, 0.95, -0.01);
  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.174, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  hairBack.position.set(0, 0.83, -0.015);
  hairBack.rotation.x = -0.15;
  hips.add(hairTop, hairBack);

  // Mustache & light goatee stubble (for the hero likeness)
  if (isPlayerHero) {
    const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.028, 0.03), hairMat);
    mustache.position.set(0, 0.755, 0.162);
    const chinBeard = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.045, 0.032), hairMat);
    chinBeard.position.set(0, 0.685, 0.142);
    hips.add(mustache, chinBeard);
  }

  // Optional Street Cap
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x181a20, roughness: 0.55 });
  const hatMesh = new THREE.Group() as unknown as THREE.Mesh;
  const capCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.185, 0.11, 16), hatMat);
  capCrown.position.y = 0.92;
  const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.16), hatMat);
  capBrim.position.set(0, 0.88, 0.14);
  hatMesh.add(capCrown, capBrim);
  hatMesh.visible = false;
  hips.add(hatMesh);

  // Signature Square Dark Reflective Sunglasses (visible by default on hero!)
  const shadesGroup = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.25, metalness: 0.7 });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: 0x1c3148,
    roughness: 0.08,
    metalness: 0.85,
    clearcoat: 1.0,
  });
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.018, 0.025), frameMat);
  bridge.position.set(0, 0.84, 0.165);
  [-0.068, 0.068].forEach((lx) => {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.056, 0.024), lensMat);
    lens.position.set(lx, 0.83, 0.168);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.104, 0.068, 0.018), frameMat);
    rim.position.set(lx, 0.83, 0.162);
    shadesGroup.add(rim, lens);
  });
  // Temple arms
  [-0.125, 0.125].forEach((tx) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.016, 0.18), frameMat);
    arm.position.set(tx, 0.84, 0.075);
    shadesGroup.add(arm);
  });
  shadesGroup.visible = isPlayerHero;
  hips.add(shadesGroup);
  const shadesMesh = shadesGroup as unknown as THREE.Mesh;

  // Legs (Denim Jeans + Two-Tone Clogs with cream soles!)
  function createLeg(xOffset: number): THREE.Group {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 0.9, 0);
    const legMesh = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.78, 0.2), pantsMat);
    legMesh.position.y = -0.39;
    legMesh.castShadow = true;
    pivot.add(legMesh);

    // Shoe upper (charcoal clog)
    const shoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.085, 0.29), shoeMat);
    shoeUpper.position.set(0, -0.81, 0.045);
    shoeUpper.castShadow = true;
    // Cream/off-white sole
    const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.04, 0.3), soleMat);
    shoeSole.position.set(0, -0.875, 0.045);
    pivot.add(shoeUpper, shoeSole);
    root.add(pivot);
    return pivot;
  }
  const leftLegPivot = createLeg(-0.135);
  const rightLegPivot = createLeg(0.135);

  // Arms (Short-sleeve blue t-shirt upper sleeve + exposed bare forearms!)
  function createArm(xOffset: number): THREE.Group {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 0.55, 0);
    // Short sleeve
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.2, 0.165), jacketMat);
    sleeve.position.y = -0.09;
    sleeve.castShadow = true;
    pivot.add(sleeve);

    // Bare forearm
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.3, 10), isPlayerHero ? skinMat : jacketMat);
    forearm.position.y = -0.33;
    forearm.castShadow = true;
    pivot.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.064, 10, 10), skinMat);
    hand.position.y = -0.5;
    pivot.add(hand);
    hips.add(pivot);
    return pivot;
  }
  const leftArmPivot = createArm(-0.34);
  const rightArmPivot = createArm(0.34);

  // Handheld Weapons & Tennis Racket attached to right hand
  const gunMetal = new THREE.MeshStandardMaterial({ color: 0x20242c, roughness: 0.32, metalness: 0.85 });
  const gunWood = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.65 });

  // Pistol
  const pistolMesh = new THREE.Group();
  const pSlide = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.065, 0.24), gunMetal);
  pSlide.position.set(0, -0.5, 0.1);
  const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.12, 0.06), gunMetal);
  pGrip.position.set(0, -0.56, 0.01);
  pistolMesh.add(pSlide, pGrip);
  pistolMesh.visible = false;
  rightArmPivot.add(pistolMesh);

  // SMG
  const smgMesh = new THREE.Group();
  const sBody = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.42), gunMetal);
  sBody.position.set(0, -0.5, 0.18);
  const sMag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.055), gunMetal);
  sMag.position.set(0, -0.6, 0.22);
  smgMesh.add(sBody, sMag);
  smgMesh.visible = false;
  rightArmPivot.add(smgMesh);

  // Shotgun
  const shotgunMesh = new THREE.Group();
  const sgBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.62, 10), gunMetal);
  sgBarrel.rotation.x = Math.PI / 2;
  sgBarrel.position.set(0, -0.48, 0.28);
  const sgStock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.26), gunWood);
  sgStock.position.set(0, -0.51, 0.02);
  shotgunMesh.add(sgBarrel, sgStock);
  shotgunMesh.visible = false;
  rightArmPivot.add(shotgunMesh);

  // Tennis Racket
  const racketMesh = new THREE.Group();
  const rHandle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.024, 0.24, 10),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7 })
  );
  rHandle.rotation.x = Math.PI / 2;
  rHandle.position.set(0, -0.5, 0.14);
  const rFrame = new THREE.Mesh(
    new THREE.TorusGeometry(0.15, 0.016, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.65 })
  );
  rFrame.scale.set(0.85, 1.18, 1);
  rFrame.rotation.x = Math.PI / 2;
  rFrame.position.set(0, -0.5, 0.42);
  const rStrings = new THREE.Mesh(
    new THREE.CircleGeometry(0.135, 16),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.32, side: THREE.DoubleSide })
  );
  rStrings.scale.set(0.85, 1.18, 1);
  rStrings.rotation.x = Math.PI / 2;
  rStrings.position.set(0, -0.5, 0.42);
  racketMesh.add(rHandle, rFrame, rStrings);
  racketMesh.visible = false;
  rightArmPivot.add(racketMesh);

  // Muzzle flash sprite mesh
  const muzzleFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffd166 })
  );
  muzzleFlash.position.set(0, -0.49, 0.56);
  muzzleFlash.visible = false;
  rightArmPivot.add(muzzleFlash);

  const applyOutfit = (outfit: OutfitItem) => {
    jacketMat.color.setHex(outfit.jacketColor);
    pantsMat.color.setHex(outfit.pantsColor);
    shoeMat.color.setHex(outfit.shoeColor);
    shadesMesh.visible = outfit.hasShades;
    if (outfit.hatColor !== null) {
      hatMat.color.setHex(outfit.hatColor);
      hatMesh.visible = true;
    } else {
      hatMesh.visible = false;
    }
  };

  const setWeaponVisible = (weapon: WeaponId) => {
    pistolMesh.visible = weapon === 'pistol';
    smgMesh.visible = weapon === 'smg';
    shotgunMesh.visible = weapon === 'shotgun';
    racketMesh.visible = weapon === 'racket';
  };

  return {
    root,
    hips,
    torso,
    jacketMat,
    pantsMat,
    shoeMat,
    hatMesh,
    shadesMesh,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    pistolMesh,
    smgMesh,
    shotgunMesh,
    racketMesh,
    muzzleFlash,
    applyOutfit,
    setWeaponVisible,
  };
}

export function createCarRig(
  variant: 'taxi' | 'coupe',
  shadowTex: THREE.Texture,
  isSoftwareGl: boolean,
  customColor?: number
): VehicleRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const isTaxi = variant === 'taxi';
  const bodyColor = customColor ?? (isTaxi ? 0xf5b81d : 0xc81e32);
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    roughness: 0.24,
    metalness: 0.45,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x16222f,
    roughness: 0.08,
    metalness: 0.15,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.85,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1a1d23, roughness: 0.72, metalness: 0.2 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd9e0e8, roughness: 0.16, metalness: 0.92 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.88, metalness: 0.05 });

  // Contact shadow beneath car
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 5.1),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.65 })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  // 1. Extruded Side-Profile Lower Chassis
  const chassisShape = new THREE.Shape();
  chassisShape.moveTo(-2.25, 0.28);
  chassisShape.lineTo(2.25, 0.28);
  chassisShape.lineTo(2.3, 0.68);
  chassisShape.lineTo(1.75, 0.85);
  chassisShape.lineTo(-1.85, 0.88);
  chassisShape.lineTo(-2.3, 0.72);
  chassisShape.closePath();

  const chassisGeo = new THREE.ExtrudeGeometry(chassisShape, {
    depth: 1.88,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  chassisGeo.center();
  // Rotate so length is along Z (+Z forward)
  chassisGeo.rotateY(Math.PI / 2);
  const chassisMesh = new THREE.Mesh(chassisGeo, paintMat);
  chassisMesh.position.y = 0.62;
  chassisMesh.castShadow = true;
  chassisMesh.receiveShadow = true;
  bodyGroup.add(chassisMesh);

  // 2. Cabin & Glass Canopy
  const cabinLen = isTaxi ? 2.25 : 1.95;
  const cabinHeight = isTaxi ? 0.56 : 0.48;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, cabinHeight, cabinLen), glassMat);
  cabin.position.set(0, 1.14, -0.15);
  cabin.castShadow = true;
  bodyGroup.add(cabin);

  // Roof cap
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.08, cabinLen - 0.16), paintMat);
  roof.position.set(0, 1.14 + cabinHeight / 2 + 0.02, -0.15);
  bodyGroup.add(roof);

  // 3. Front & Rear Bumpers + Grille
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.22, 0.18), trimMat);
  frontBumper.position.set(0, 0.38, 2.26);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.22, 0.18), trimMat);
  rearBumper.position.set(0, 0.38, -2.26);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.22, 0.06), chromeMat);
  grille.position.set(0, 0.64, 2.31);
  bodyGroup.add(frontBumper, rearBumper, grille);

  // 4. Headlights & Taillights
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: 0xfff3cc,
    emissiveIntensity: 0.3,
    roughness: 0.15,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.4,
    roughness: 0.2,
  });

  [-0.68, 0.68].forEach((x) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), headlightMat);
    hl.position.set(x, 0.68, 2.31);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.08), taillightMat);
    tl.position.set(x, 0.72, -2.31);
    bodyGroup.add(hl, tl);
  });

  // 5. Taxi Roof Sign OR Coupe Rear Spoiler
  if (isTaxi) {
    const taxiSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.16, 0.26),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfacc15,
        emissiveIntensity: 0.9,
        roughness: 0.25,
      })
    );
    taxiSign.position.set(0, 1.54, 0.05);
    bodyGroup.add(taxiSign);
  } else {
    const spoilerWing = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.06, 0.28), trimMat);
    spoilerWing.position.set(0, 1.12, -2.05);
    const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.14), trimMat);
    s1.position.set(-0.55, 0.99, -2.05);
    const s2 = s1.clone();
    s2.position.x = 0.55;
    bodyGroup.add(spoilerWing, s1, s2);
  }

  // 6. Dual Exhaust Pipes
  [-0.5, 0.5].forEach((x) => {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.18, 10), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(x, 0.28, -2.34);
    bodyGroup.add(pipe);
  });

  // 7. 4 Wheels (Front two inside steering pivots)
  const wheels: THREE.Object3D[] = [];
  const frontWheelSteerPivots: THREE.Object3D[] = [];

  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 20);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.27, 12);
  rimGeo.rotateZ(Math.PI / 2);

  const wheelPositions: [number, number, boolean][] = [
    [-0.94, 1.38, true],
    [0.94, 1.38, true],
    [-0.94, -1.38, false],
    [0.94, -1.38, false],
  ];

  wheelPositions.forEach(([wx, wz, isFront]) => {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wx, 0.36, wz);

    const spinGroup = new THREE.Group();
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, chromeMat);
    spinGroup.add(tire, rim);

    steerPivot.add(spinGroup);
    root.add(steerPivot);
    wheels.push(spinGroup);
    if (isFront) frontWheelSteerPivots.push(steerPivot);
  });

  // Optional SpotLight for night driving (skip heavy extra dynamic lights on software WebGL)
  let headlightSpot: THREE.SpotLight | undefined;
  if (!isSoftwareGl) {
    headlightSpot = new THREE.SpotLight(0xfff4d6, 0, 42, Math.PI / 4.2, 0.5, 1.5);
    headlightSpot.position.set(0, 0.72, 2.25);
    headlightSpot.target.position.set(0, 0.2, 16);
    bodyGroup.add(headlightSpot);
    bodyGroup.add(headlightSpot.target);
  }

  return {
    root,
    kind: variant,
    name: isTaxi ? 'NYC Yellow Cab' : 'Midnight Coupe',
    bodyGroup,
    wheels,
    frontWheelSteerPivots,
    headlightMat,
    taillightMat,
    headlightSpot,
    maxSpeed: isTaxi ? 31 : 40,
    accel: isTaxi ? 17 : 23,
    turnSpeed: isTaxi ? 2.2 : 2.55,
    width: 2.05,
    length: 4.6,
  };
}

export function createMotorcycleRig(
  shadowTex: THREE.Texture,
  isSoftwareGl: boolean,
  colorHex = 0xe11d48
): VehicleRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    roughness: 0.2,
    metalness: 0.55,
    clearcoat: 0.95,
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.45, metalness: 0.75 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdbe3ec, roughness: 0.15, metalness: 0.95 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.85, metalness: 0.05 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.78 });

  // Contact shadow
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 2.6),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.58 })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  // Main Engine & Frame Core
  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.58), frameMat);
  engineBlock.position.set(0, 0.44, 0.02);
  engineBlock.castShadow = true;
  bodyGroup.add(engineBlock);

  // Sculpted Fuel Tank
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.26, 0.62), paintMat);
  tank.position.set(0, 0.76, 0.24);
  tank.rotation.x = -0.18;
  tank.castShadow = true;
  bodyGroup.add(tank);

  // Rider Seat & Tail Fairing
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.62), seatMat);
  seat.position.set(0, 0.73, -0.34);
  const tailFairing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.44), paintMat);
  tailFairing.position.set(0, 0.82, -0.78);
  tailFairing.rotation.x = 0.24;
  bodyGroup.add(seat, tailFairing);

  // Dual Chrome Exhausts
  [-0.22, 0.22].forEach((x) => {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.88, 10), chromeMat);
    pipe.rotation.x = Math.PI / 2 - 0.12;
    pipe.position.set(x, 0.34, -0.45);
    bodyGroup.add(pipe);
  });

  // Rear Tire
  const wheelGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.18, 20);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.19, 12);
  rimGeo.rotateZ(Math.PI / 2);

  const rearWheelSpin = new THREE.Group();
  rearWheelSpin.position.set(0, 0.33, -0.78);
  const rTire = new THREE.Mesh(wheelGeo, tireMat);
  rTire.castShadow = true;
  const rRim = new THREE.Mesh(rimGeo, chromeMat);
  rearWheelSpin.add(rTire, rRim);
  bodyGroup.add(rearWheelSpin);

  // Front Fork Steering Assembly
  const frontSteerPivot = new THREE.Group();
  frontSteerPivot.position.set(0, 0.33, 0.82);

  const frontWheelSpin = new THREE.Group();
  const fTire = new THREE.Mesh(wheelGeo, tireMat);
  fTire.castShadow = true;
  const fRim = new THREE.Mesh(rimGeo, chromeMat);
  frontWheelSpin.add(fTire, fRim);
  frontSteerPivot.add(frontWheelSpin);

  // Twin Front Forks
  [-0.12, 0.12].forEach((x) => {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.72, 8), chromeMat);
    fork.position.set(x, 0.34, -0.08);
    fork.rotation.x = -0.32;
    frontSteerPivot.add(fork);
  });

  // Handlebars
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.74, 8), frameMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.67, -0.2);
  frontSteerPivot.add(bar);

  // Front Headlight Fairing & Lamp
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff5d6,
    emissiveIntensity: 0.4,
    roughness: 0.1,
  });
  const headlight = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 12), headlightMat);
  headlight.rotation.x = Math.PI / 2;
  headlight.position.set(0, 0.56, 0.02);
  frontSteerPivot.add(headlight);

  bodyGroup.add(frontSteerPivot);

  // Taillight
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.4,
    roughness: 0.2,
  });
  const taillight = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.06), taillightMat);
  taillight.position.set(0, 0.85, -0.98);
  bodyGroup.add(taillight);

  let headlightSpot: THREE.SpotLight | undefined;
  if (!isSoftwareGl) {
    headlightSpot = new THREE.SpotLight(0xfff4d6, 0, 38, Math.PI / 4.5, 0.5, 1.5);
    headlightSpot.position.set(0, 0.88, 0.84);
    headlightSpot.target.position.set(0, 0.1, 14);
    bodyGroup.add(headlightSpot);
    bodyGroup.add(headlightSpot.target);
  }

  return {
    root,
    kind: 'motorcycle',
    name: 'Streetfighter 900',
    bodyGroup,
    wheels: [frontWheelSpin, rearWheelSpin],
    frontWheelSteerPivots: [frontSteerPivot],
    headlightMat,
    taillightMat,
    headlightSpot,
    maxSpeed: 44,
    accel: 28,
    turnSpeed: 3.1,
    width: 1.0,
    length: 2.2,
  };
}
