import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';
import { ShopId } from './types';

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
}

export interface ShopZone {
  id: ShopId;
  name: string;
  x: number;
  z: number;
  radius: number;
}

export interface DestructibleProp {
  id: number;
  kind: 'hydrant' | 'crate';
  mesh: THREE.Group;
  x: number;
  z: number;
  hp: number;
  destroyed: boolean;
  respawnTimer: number;
}

export interface CashPickup {
  id: number;
  mesh: THREE.Group;
  x: number;
  z: number;
  amount: number;
  active: boolean;
  respawnTimer: number;
}

export interface StuntRamp {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  dirZ: number; // +1 or -1
  height: number;
}

export interface CityWorld {
  group: THREE.Group;
  colliders: BoxCollider[];
  shops: ShopZone[];
  tennisTrigger: { x: number; z: number; courtCenterX: number; courtCenterZ: number; radius: number };
  destructibles: DestructibleProp[];
  pickups: CashPickup[];
  ramps: StuntRamp[];
  roadMaterial: THREE.MeshPhysicalMaterial;
  buildingMaterials: THREE.MeshStandardMaterial[];
  lampBulbMaterial: THREE.MeshStandardMaterial;
  lampLights: THREE.PointLight[];
  neonSignMaterials: THREE.MeshStandardMaterial[];
  roadLines: number[]; // [-88, -44, 0, 44, 88]
}

export function buildCityWorld(textures: ProceduralTextureSet, isSoftwareGl: boolean): CityWorld {
  const group = new THREE.Group();
  const colliders: BoxCollider[] = [];
  const shops: ShopZone[] = [];
  const destructibles: DestructibleProp[] = [];
  const pickups: CashPickup[] = [];
  const ramps: StuntRamp[] = [];
  const buildingMaterials: THREE.MeshStandardMaterial[] = [];
  const lampLights: THREE.PointLight[] = [];
  const neonSignMaterials: THREE.MeshStandardMaterial[] = [];

  const roadLines = [-88, -44, 0, 44, 88];
  const blockCenters = [-66, -22, 22, 66];

  // 1. Base Asphalt Ground Plane (extends far to horizon so there's never a void edge)
  const roadMaterial = new THREE.MeshPhysicalMaterial({
    map: textures.asphalt,
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.06,
    clearcoat: 0.0,
    clearcoatRoughness: 0.14,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(760, 760), roadMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  ground.receiveShadow = true;
  group.add(ground);

  // Hudson River Waterfront Strip on the far West (x < -118)
  const riverMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f2d42,
    roughness: 0.18,
    metalness: 0.25,
    clearcoat: 0.85,
    clearcoatRoughness: 0.1,
  });
  const river = new THREE.Mesh(new THREE.PlaneGeometry(240, 760), riverMat);
  river.rotation.x = -Math.PI / 2;
  river.position.set(-245, 0.02, 0);
  river.receiveShadow = true;
  group.add(river);

  // Waterfront seawall promenade
  const seawallMat = new THREE.MeshStandardMaterial({ color: 0x6b7078, roughness: 0.8 });
  const seawall = new THREE.Mesh(new THREE.BoxGeometry(6, 0.7, 420), seawallMat);
  seawall.position.set(-124, 0.35, 0);
  seawall.receiveShadow = true;
  group.add(seawall);
  colliders.push({ minX: -127, maxX: -121, minZ: -210, maxZ: 210, maxY: 2 });

  // 2. Road Markings (Double yellow centerlines + crosswalks) using InstancedMesh for crisp low-draw-call rendering
  const yellowLineMat = new THREE.MeshBasicMaterial({
    color: 0xeab308,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const whiteLineMat = new THREE.MeshBasicMaterial({
    color: 0xe2e8f0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const yellowDummy = new THREE.Object3D();
  const yellowGeo = new THREE.PlaneGeometry(0.22, 26);
  yellowGeo.rotateX(-Math.PI / 2);
  // 5 avenues * 4 block spans * 2 parallel lines * 2 orientations = 80 segments
  const yellowMesh = new THREE.InstancedMesh(yellowGeo, yellowLineMat, 160);
  let yIdx = 0;

  for (const rPos of roadLines) {
    for (const bPos of blockCenters) {
      // North-south avenues
      [-0.22, 0.22].forEach((offset) => {
        yellowDummy.position.set(rPos + offset, 0.03, bPos);
        yellowDummy.rotation.set(0, 0, 0);
        yellowDummy.updateMatrix();
        yellowMesh.setMatrixAt(yIdx++, yellowDummy.matrix);
      });
      // East-west streets
      [-0.22, 0.22].forEach((offset) => {
        yellowDummy.position.set(bPos, 0.03, rPos + offset);
        yellowDummy.rotation.set(0, Math.PI / 2, 0);
        yellowDummy.updateMatrix();
        yellowMesh.setMatrixAt(yIdx++, yellowDummy.matrix);
      });
    }
  }
  yellowMesh.count = yIdx;
  yellowMesh.instanceMatrix.needsUpdate = true;
  yellowMesh.computeBoundingSphere();
  group.add(yellowMesh);

  // Crosswalk stripes at major intersections
  const cwGeo = new THREE.PlaneGeometry(0.65, 3.2);
  cwGeo.rotateX(-Math.PI / 2);
  const cwMesh = new THREE.InstancedMesh(cwGeo, whiteLineMat, 1200);
  let cwIdx = 0;
  for (const rx of roadLines) {
    for (const rz of roadLines) {
      for (let s = -5; s <= 5; s += 2) {
        // North & South crosswalks
        [-8.8, 8.8].forEach((dz) => {
          yellowDummy.position.set(rx + s * 0.9, 0.035, rz + dz);
          yellowDummy.rotation.set(0, 0, 0);
          yellowDummy.updateMatrix();
          cwMesh.setMatrixAt(cwIdx++, yellowDummy.matrix);
        });
        // East & West crosswalks
        [-8.8, 8.8].forEach((dx) => {
          yellowDummy.position.set(rx + dx, 0.035, rz + s * 0.9);
          yellowDummy.rotation.set(0, Math.PI / 2, 0);
          yellowDummy.updateMatrix();
          cwMesh.setMatrixAt(cwIdx++, yellowDummy.matrix);
        });
      }
    }
  }
  cwMesh.count = cwIdx;
  cwMesh.instanceMatrix.needsUpdate = true;
  cwMesh.computeBoundingSphere();
  group.add(cwMesh);

  // 3. Facade Materials (shared across buildings so day/night window emissives update cleanly)
  const glassMat = new THREE.MeshStandardMaterial({
    map: textures.buildingGlass.map,
    emissiveMap: textures.buildingGlass.emissiveMap,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.1,
    roughness: 0.25,
    metalness: 0.65,
  });
  const brickMat = new THREE.MeshStandardMaterial({
    map: textures.buildingBrick.map,
    emissiveMap: textures.buildingBrick.emissiveMap,
    emissive: new THREE.Color(0xffdca8),
    emissiveIntensity: 0.1,
    roughness: 0.78,
    metalness: 0.05,
  });
  const decoMat = new THREE.MeshStandardMaterial({
    map: textures.buildingDeco.map,
    emissiveMap: textures.buildingDeco.emissiveMap,
    emissive: new THREE.Color(0xffe6ba),
    emissiveIntensity: 0.1,
    roughness: 0.55,
    metalness: 0.25,
  });
  buildingMaterials.push(glassMat, brickMat, decoMat);

  const roofTrimMat = new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.6, metalness: 0.35 });
  const sidewalkMat = new THREE.MeshStandardMaterial({ map: textures.sidewalk, roughness: 0.82, metalness: 0.04 });

  // Lamp bulb shared emissive material
  const lampBulbMaterial = new THREE.MeshStandardMaterial({
    color: 0xfff5d6,
    emissive: 0xffd180,
    emissiveIntensity: 0.2,
    roughness: 0.2,
  });
  const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.38, metalness: 0.85 });

  // Tree geometry & instancing arrays
  const treePositions: { x: number; z: number; scale: number }[] = [];

  function addSidewalkBlock(bx: number, bz: number) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(28, 0.16, 28), sidewalkMat);
    slab.position.set(bx, 0.08, bz);
    slab.receiveShadow = true;
    group.add(slab);
  }

  function addBuildingTower(
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    mat: THREE.MeshStandardMaterial,
    hasSpire = false,
    collide = true
  ) {
    const bGroup = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    base.position.y = h / 2 + 0.16;
    base.castShadow = true;
    base.receiveShadow = true;
    bGroup.add(base);

    // Rooftop crown / mechanical penthouse
    const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.68, Math.min(5, h * 0.15), d * 0.68), roofTrimMat);
    crown.position.y = h + 0.16 + Math.min(2.5, h * 0.075);
    crown.castShadow = true;
    bGroup.add(crown);

    if (hasSpire) {
      const tier2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, 10, d * 0.42), mat);
      tier2.position.y = h + 7;
      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.9, 18, 12),
        new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.2, metalness: 0.9 })
      );
      spire.position.y = h + 21;
      bGroup.add(tier2, spire);
    }

    bGroup.position.set(cx, 0, cz);
    group.add(bGroup);

    if (collide) {
      colliders.push({
        minX: cx - w / 2,
        maxX: cx + w / 2,
        minZ: cz - d / 2,
        maxZ: cz + d / 2,
        maxY: h + 0.16,
      });
    }
  }

  function addStorefrontCanopy(
    bx: number,
    bz: number,
    side: 'east' | 'west',
    title: string,
    subtitle: string,
    bgHex: string,
    accentHex: string,
    glowHex: number
  ) {
    const dir = side === 'east' ? 1 : -1;
    const signTex = textures.makeSignTexture(title, subtitle, bgHex, accentHex);
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.75,
      roughness: 0.3,
    });
    neonSignMaterials.push(signMat);

    // Awning overhang
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.35, 8.2),
      new THREE.MeshStandardMaterial({ color: glowHex, roughness: 0.55 })
    );
    awning.position.set(bx + dir * 11.4, 3.6, bz);
    group.add(awning);

    // Illuminated sign board
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.8, 7.6), signMat);
    signBoard.position.set(bx + dir * 10.6, 4.7, bz);
    group.add(signBoard);

    // Ground interaction ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 1.75, 28),
      new THREE.MeshBasicMaterial({ color: glowHex, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(bx + dir * 12.6, 0.19, bz);
    group.add(ring);
  }

  // 4. Build the 4x4 Core Manhattan Blocks
  for (let gx = 0; gx < blockCenters.length; gx++) {
    for (let gz = 0; gz < blockCenters.length; gz++) {
      const bx = blockCenters[gx];
      const bz = blockCenters[gz];
      addSidewalkBlock(bx, bz);

      // Streetlamps on corners of each block
      if ((gx + gz) % 2 === 0) {
        const lx = bx + (bx < 0 ? 12.6 : -12.6);
        const lz = bz + (bz < 0 ? 12.6 : -12.6);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 5.8, 8), lampPoleMat);
        pole.position.set(lx, 3.06, lz);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.1), lampPoleMat);
        arm.position.set(lx + (bx < 0 ? 0.65 : -0.65), 5.9, lz);
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.28), lampBulbMaterial);
        bulb.position.set(lx + (bx < 0 ? 1.15 : -1.15), 5.82, lz);
        group.add(pole, arm, bulb);

        if (!isSoftwareGl && lampLights.length < 4) {
          const pLight = new THREE.PointLight(0xffcf86, 0, 24, 1.8);
          pLight.position.set(lx + (bx < 0 ? 1.15 : -1.15), 5.5, lz);
          group.add(pLight);
          lampLights.push(pLight);
        }
      }

      // Special Landmark Block 1: Midtown Tennis Club & Central Park Plaza (22, -22)
      if (bx === 22 && bz === -22) {
        const parkGrass = new THREE.Mesh(
          new THREE.BoxGeometry(24.5, 0.04, 24.5),
          new THREE.MeshStandardMaterial({ color: 0x2f6a3c, roughness: 0.92 })
        );
        parkGrass.position.set(bx, 0.18, bz);
        parkGrass.receiveShadow = true;
        group.add(parkGrass);

        // Tennis Court surface
        const courtMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(13.5, 22.5),
          new THREE.MeshStandardMaterial({ map: textures.tennisCourt, roughness: 0.72, metalness: 0.05 })
        );
        courtMesh.rotation.x = -Math.PI / 2;
        courtMesh.position.set(bx, 0.21, bz);
        courtMesh.receiveShadow = true;
        group.add(courtMesh);

        // Net & Posts
        const postMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.8 });
        [-5.4, 5.4].forEach((px) => {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.05, 8), postMat);
          post.position.set(bx + px, 0.72, bz);
          group.add(post);
        });
        const net = new THREE.Mesh(
          new THREE.BoxGeometry(10.8, 0.85, 0.05),
          new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.8, transparent: true, opacity: 0.75 })
        );
        net.position.set(bx, 0.65, bz);
        group.add(net);
        const netTape = new THREE.Mesh(
          new THREE.BoxGeometry(10.85, 0.09, 0.08),
          new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 })
        );
        netTape.position.set(bx, 1.08, bz);
        group.add(netTape);

        // Low Chain-link style perimeter fence posts (with openings on West side)
        const signTex = textures.makeSignTexture('MIDTOWN TENNIS CLUB', 'PRESS [E] TO PLAY MATCH', '#14532d', '#fbbf24');
        const signMat = new THREE.MeshStandardMaterial({
          map: signTex,
          emissiveMap: signTex,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.65,
        });
        neonSignMaterials.push(signMat);
        const clubSign = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.4, 6.2), signMat);
        clubSign.position.set(bx - 12.2, 3.1, bz);
        const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.4, 8), postMat);
        postL.position.set(bx - 12.2, 1.8, bz - 2.8);
        const postR = postL.clone();
        postR.position.z = bz + 2.8;
        group.add(clubSign, postL, postR);

        // Tennis entry ring
        const tennisRing = new THREE.Mesh(
          new THREE.RingGeometry(1.4, 1.75, 28),
          new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide })
        );
        tennisRing.rotation.x = -Math.PI / 2;
        tennisRing.position.set(bx - 10.2, 0.22, bz);
        group.add(tennisRing);

        // Corner park trees around court
        treePositions.push(
          { x: bx - 10.5, z: bz - 10.5, scale: 1.0 },
          { x: bx + 10.5, z: bz - 10.5, scale: 1.15 },
          { x: bx - 10.5, z: bz + 10.5, scale: 1.1 },
          { x: bx + 10.5, z: bz + 10.5, scale: 0.95 }
        );
        continue;
      }

      // Special Landmark Block 2: 2nd Ave Armory (Gun Shop) at (-22, -22)
      if (bx === -22 && bz === -22) {
        addBuildingTower(bx, bz, 20.5, 20.5, 22, brickMat);
        addStorefrontCanopy(bx, bz, 'east', '2ND AVE ARMORY', 'WEAPONS & AMMO · [E]', '#271214', '#ef4444', 0xef4444);
        shops.push({ id: 'armory', name: '2nd Ave Armory', x: bx + 12.6, z: bz, radius: 3.4 });
        continue;
      }

      // Special Landmark Block 3: SoHo Outfitters (Clothing & Speed Shop) at (-22, 22)
      if (bx === -22 && bz === 22) {
        addBuildingTower(bx, bz, 20.5, 20.5, 26, decoMat);
        addStorefrontCanopy(bx, bz, 'east', 'SOHO OUTFITTERS', 'APPAREL & GEAR · [E]', '#131c2e', '#38bdf8', 0x38bdf8);
        shops.push({ id: 'boutique', name: 'SoHo Outfitters', x: bx + 12.6, z: bz, radius: 3.4 });
        continue;
      }

      // Special Landmark Block 4: Corner Bodega (Food & Kevlar) at (22, 22)
      if (bx === 22 && bz === 22) {
        addBuildingTower(bx, bz, 20.5, 20.5, 19, brickMat);
        addStorefrontCanopy(bx, bz, 'west', 'MIDTOWN BODEGA', 'COFFEE · PIZZA · VESTS · [E]', '#1c2414', '#f59e0b', 0xf59e0b);
        shops.push({ id: 'bodega', name: 'Midtown Bodega', x: bx - 12.6, z: bz, radius: 3.4 });
        continue;
      }

      // Central Park North Grove at (22, -66)
      if (bx === 22 && bz === -66) {
        const parkGrass = new THREE.Mesh(
          new THREE.BoxGeometry(24.5, 0.04, 24.5),
          new THREE.MeshStandardMaterial({ color: 0x2d6a38, roughness: 0.92 })
        );
        parkGrass.position.set(bx, 0.18, bz);
        parkGrass.receiveShadow = true;
        group.add(parkGrass);

        // Fountain plaza center
        const basin = new THREE.Mesh(
          new THREE.CylinderGeometry(3.8, 4.1, 0.65, 20),
          new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.65 })
        );
        basin.position.set(bx, 0.5, bz);
        const water = new THREE.Mesh(
          new THREE.CylinderGeometry(3.4, 3.4, 0.1, 20),
          new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.1, clearcoat: 1 })
        );
        water.position.set(bx, 0.8, bz);
        group.add(basin, water);
        colliders.push({ minX: bx - 4, maxX: bx + 4, minZ: bz - 4, maxZ: bz + 4, maxY: 1.5 });

        for (let t = 0; t < 8; t++) {
          const ang = (t / 8) * Math.PI * 2;
          treePositions.push({ x: bx + Math.cos(ang) * 9.2, z: bz + Math.sin(ang) * 9.2, scale: 0.9 + (t % 3) * 0.15 });
        }
        continue;
      }

      // Standard NYC Skyscrapers & Brownstones with deterministic variety
      const seed = Math.abs(bx * 7 + bz * 13);
      const mats = [glassMat, brickMat, decoMat];
      const bMat = mats[seed % mats.length];
      const isEmpire = bx === -22 && bz === -66;
      const height = isEmpire ? 68 : 20 + (seed % 5) * 9;
      addBuildingTower(bx, bz, 20.4, 20.4, height, bMat, isEmpire);

      // Add a glowing Times-Square style billboard on tall Midtown towers
      if (height >= 40 && seed % 2 === 0) {
        const adTex = textures.makeSignTexture(
          seed % 4 === 0 ? 'MANHATTAN NIGHTS' : 'EMPIRE MOTORS',
          seed % 4 === 0 ? 'TIMES SQUARE · NYC' : 'DRIVE THE LEGEND',
          '#111827',
          seed % 4 === 0 ? '#f43f5e' : '#facc15'
        );
        const adMat = new THREE.MeshStandardMaterial({
          map: adTex,
          emissiveMap: adTex,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.8,
        });
        neonSignMaterials.push(adMat);
        const adPanel = new THREE.Mesh(new THREE.BoxGeometry(12, 4.2, 0.3), adMat);
        adPanel.position.set(bx, 11, bz + 10.35);
        group.add(adPanel);
      }

      // Add 1 sidewalk tree near alternating corners
      if (seed % 3 === 0) {
        treePositions.push({ x: bx + 12.2, z: bz - 12.2, scale: 0.95 });
      }
    }
  }

  // 5. Outer Manhattan Skyline Ring (extends city horizon seamlessly without floating void)
  const outerCoords: [number, number][] = [];
  for (let x = -110; x <= 154; x += 44) {
    outerCoords.push([x, -110], [x, 110]);
  }
  for (let z = -66; z <= 66; z += 44) {
    outerCoords.push([-110, z], [110, z], [154, z]);
  }
  outerCoords.forEach(([ox, oz], idx) => {
    addSidewalkBlock(ox, oz);
    const h = 24 + ((idx * 17) % 42);
    const mats = [glassMat, decoMat, brickMat];
    addBuildingTower(ox, oz, 21, 21, h, mats[idx % 3], idx % 9 === 0, true);
  });

  // 6. Instanced Central Park & Sidewalk Trees (3-part composite: trunk + 2 canopy tiers)
  if (treePositions.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 2.4, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.9 });
    const canopyGeo1 = new THREE.DodecahedronGeometry(1.75, 1);
    const canopyGeo2 = new THREE.DodecahedronGeometry(1.25, 1);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.85 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
    const canopies1 = new THREE.InstancedMesh(canopyGeo1, canopyMat, treePositions.length);
    const canopies2 = new THREE.InstancedMesh(canopyGeo2, canopyMat, treePositions.length);
    trunks.castShadow = true;
    canopies1.castShadow = true;

    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    treePositions.forEach((tp, i) => {
      dummy.position.set(tp.x, 0.16 + 1.2 * tp.scale, tp.z);
      dummy.scale.setScalar(tp.scale);
      dummy.rotation.set(0, i * 1.1, 0);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tp.x, 0.16 + 3.1 * tp.scale, tp.z);
      dummy.updateMatrix();
      canopies1.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tp.x + 0.35 * tp.scale, 0.16 + 4.3 * tp.scale, tp.z - 0.25 * tp.scale);
      dummy.updateMatrix();
      canopies2.setMatrixAt(i, dummy.matrix);

      tint.setHSL(0.31 + (i % 5) * 0.015, 0.45, 0.28 + (i % 4) * 0.03);
      canopies1.setColorAt(i, tint);
      canopies2.setColorAt(i, tint);

      colliders.push({
        minX: tp.x - 0.5,
        maxX: tp.x + 0.5,
        minZ: tp.z - 0.5,
        maxZ: tp.z + 0.5,
        maxY: 4,
      });
    });

    trunks.instanceMatrix.needsUpdate = true;
    canopies1.instanceMatrix.needsUpdate = true;
    canopies2.instanceMatrix.needsUpdate = true;
    if (canopies1.instanceColor) canopies1.instanceColor.needsUpdate = true;
    if (canopies2.instanceColor) canopies2.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    canopies1.computeBoundingSphere();
    canopies2.computeBoundingSphere();
    group.add(trunks, canopies1, canopies2);
  }

  // 7. Destructible Street Props (NYC Fire Hydrants & Wooden Supply Crates)
  const hydrantMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.4 });
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x926239, roughness: 0.85 });

  const hydrantCoords: [number, number][] = [
    [-12.5, -6],
    [12.5, 8],
    [-12.5, 36],
    [32, -12.5],
    [-32, 12.5],
    [12.5, -36],
  ];
  let propId = 1;
  hydrantCoords.forEach(([hx, hz]) => {
    const hGroup = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.72, 10), hydrantMat);
    body.position.y = 0.36;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), hydrantMat);
    cap.position.y = 0.74;
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.44, 8), hydrantMat);
    nozzle.rotation.z = Math.PI / 2;
    nozzle.position.y = 0.52;
    hGroup.add(body, cap, nozzle);
    hGroup.position.set(hx, 0.16, hz);
    group.add(hGroup);
    destructibles.push({ id: propId++, kind: 'hydrant', mesh: hGroup, x: hx, z: hz, hp: 30, destroyed: false, respawnTimer: 0 });
  });

  const crateCoords: [number, number][] = [
    [-11.5, -34],
    [34, 11.5],
    [-34, -11.5],
    [11.5, 38],
    [-55, -11.5],
    [55, 11.5],
  ];
  crateCoords.forEach(([cx, cz]) => {
    const cGroup = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 1.05), crateMat);
    box.position.y = 0.525;
    box.castShadow = true;
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(1.08, 0.14, 1.08),
      new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.4, metalness: 0.8 })
    );
    band.position.y = 0.525;
    cGroup.add(box, band);
    cGroup.position.set(cx, 0.16, cz);
    group.add(cGroup);
    destructibles.push({ id: propId++, kind: 'crate', mesh: cGroup, x: cx, z: cz, hp: 35, destroyed: false, respawnTimer: 0 });
  });

  // 8. Collectible Cash Stacks scattered in alleys & plazas
  const cashGreenMat = new THREE.MeshStandardMaterial({
    color: 0x16a34a,
    emissive: 0x22c55e,
    emissiveIntensity: 0.35,
    roughness: 0.4,
  });
  const cashBandMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.5 });
  const cashSpots: [number, number, number][] = [
    [0, -32, 150],
    [-44, 0, 200],
    [44, 0, 200],
    [22, -60, 250],
    [-88, -44, 300],
    [88, 44, 300],
  ];
  cashSpots.forEach(([cx, cz, amount], i) => {
    const pGroup = new THREE.Group();
    const stack = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.34), cashGreenMat);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.25, 0.35), cashBandMat);
    pGroup.add(stack, band);
    pGroup.position.set(cx, 0.65, cz);
    group.add(pGroup);
    pickups.push({ id: i + 1, mesh: pGroup, x: cx, z: cz, amount, active: true, respawnTimer: 0 });
  });

  // 9. Two Stunt Ramps on Midtown Avenues for car/motorcycle jumps
  const rampMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55, metalness: 0.2 });
  const rampDefs: { x: number; z: number; dirZ: number }[] = [
    { x: 4.2, z: -56, dirZ: 1 },
    { x: -48.2, z: 24, dirZ: -1 },
  ];
  rampDefs.forEach((rd) => {
    const rShape = new THREE.Shape();
    rShape.moveTo(0, 0);
    rShape.lineTo(6.5, 0);
    rShape.lineTo(6.5, 1.65);
    rShape.closePath();
    const rGeo = new THREE.ExtrudeGeometry(rShape, { depth: 3.4, bevelEnabled: false });
    rGeo.center();
    // Align slope along Z
    rGeo.rotateY(rd.dirZ > 0 ? -Math.PI / 2 : Math.PI / 2);
    const rampMesh = new THREE.Mesh(rGeo, rampMat);
    rampMesh.position.set(rd.x, 0.825, rd.z);
    rampMesh.castShadow = true;
    rampMesh.receiveShadow = true;
    group.add(rampMesh);
    ramps.push({
      minX: rd.x - 1.75,
      maxX: rd.x + 1.75,
      minZ: rd.z - 3.25,
      maxZ: rd.z + 3.25,
      dirZ: rd.dirZ,
      height: 1.65,
    });
  });

  return {
    group,
    colliders,
    shops,
    tennisTrigger: { x: 11.8, z: -22, courtCenterX: 22, courtCenterZ: -22, radius: 3.2 },
    destructibles,
    pickups,
    ramps,
    roadMaterial,
    buildingMaterials,
    lampBulbMaterial,
    lampLights,
    neonSignMaterials,
    roadLines,
  };
}
