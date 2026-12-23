import * as THREE from 'three';
import {
  AIRPORTS,
  WAYPOINTS,
  WORLD_SIZE,
  fbm,
  getTerrainHeight,
  isNearAnyAirport,
} from './worldData';
import {
  createBuildingFacadeTextures,
  createGlowSpriteTexture,
  createRunwayTexture,
  createTerrainDetailTexture,
} from './textures';
import type { ContinentDef } from './continents';
import { buildContinentLandmarks, type LandmarkInfo, type LandmarkRig } from './landmarks';
import { addBoxCollider, addCylCollider, clearColliderGroup, setTerrainHeightGrid } from './collision';
import { BATTLE_SECTORS } from './combatTypes';

export interface WorldHandles {
  group: THREE.Group;
  waypointMeshes: THREE.Mesh[];
  waypointGroup: THREE.Group;
  beaconGroup: THREE.Group;
  nightLightSprites: THREE.Sprite[];
  cityEmissiveMat: THREE.MeshStandardMaterial;
  towerLightPos: THREE.Vector3;
  applyContinentTheme: (continent: ContinentDef) => void;
  getLandmarks: () => LandmarkInfo[];
  update: (elapsed: number, isNight: boolean, activeWaypointIndex: number, showWaypoints: boolean) => void;
  dispose: () => void;
}

export function buildWorld(anisotropy: number, isSoftwareGl: boolean): WorldHandles {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  clearColliderGroup('world');

  // 1. Procedural High-Detail Biome Terrain Mesh
  const segments = isSoftwareGl ? 150 : 220;
  const terrainGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segments, segments);
  terrainGeo.rotateX(-Math.PI / 2);

  const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
  const heightGrid = new Float32Array(pos.count);
  const colors = new Float32Array(pos.count * 3);
  const cSand = new THREE.Color('#c8b68c');
  const cValleyGrass = new THREE.Color('#4b6d3f');
  const cFarmland = new THREE.Color('#667c41');
  const cForest = new THREE.Color('#2f4c2f');
  const cAlpineGrass = new THREE.Color('#5b6a48');
  const cRock = new THREE.Color('#6c6e72');
  const cDarkRock = new THREE.Color('#474b52');
  const cSnow = new THREE.Color('#edf2f7');
  const cSeabed = new THREE.Color('#193347');
  const cTemp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = getTerrainHeight(x, z);
    pos.setY(i, h);
    heightGrid[i] = h;

    // Biome blending by elevation & noise
    const n = fbm(x * 0.0009, z * 0.0009, 3);
    const farmPatch = fbm(x * 0.0022 + 5.1, z * 0.0022 - 2.3, 2);

    if (h < -2) {
      cTemp.copy(cSeabed);
    } else if (h < 10) {
      cTemp.copy(cSand).lerp(cValleyGrass, THREE.MathUtils.clamp((h - 1) / 9, 0, 1));
    } else if (h < 185) {
      cTemp.copy(cValleyGrass).lerp(cFarmland, farmPatch > 0.52 ? 0.55 : 0.15);
      cTemp.lerp(cForest, THREE.MathUtils.clamp((n - 0.35) * 1.4, 0, 0.72));
    } else if (h < 470) {
      const t = (h - 185) / 285;
      cTemp.copy(cForest).lerp(cAlpineGrass, t * 0.7).lerp(cRock, Math.max(0, n - 0.48) * 1.2);
    } else if (h < 820) {
      const t = (h - 470) / 350;
      cTemp.copy(cRock).lerp(cDarkRock, n * 0.55).lerp(cSnow, Math.max(0, t - 0.45) * 0.9);
    } else {
      const t = THREE.MathUtils.clamp((h - 820) / 240, 0, 1);
      cTemp.copy(cRock).lerp(cSnow, 0.65 + t * 0.35);
    }

    // Subtle tone variation near airports for manicured turf
    if (isNearAnyAirport(x, z, 260) && h > 12) {
      cTemp.lerp(new THREE.Color('#4f6b3e'), 0.45);
    }

    colors[i * 3] = cTemp.r;
    colors[i * 3 + 1] = cTemp.g;
    colors[i * 3 + 2] = cTemp.b;
  }

  setTerrainHeightGrid(WORLD_SIZE, segments, heightGrid);
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  // Slightly darken steep cliff faces toward granite gray for dramatic MSFS mountain relief
  const normals = terrainGeo.attributes.normal as THREE.BufferAttribute;
  const colAttr = terrainGeo.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const ny = normals.getY(i);
    const h = pos.getY(i);
    if (h > 25 && ny < 0.84) {
      const slopeRock = THREE.MathUtils.clamp((0.84 - ny) / 0.28, 0, 1);
      cTemp.setRGB(colAttr.getX(i), colAttr.getY(i), colAttr.getZ(i));
      cTemp.lerp(h > 780 ? cDarkRock : cRock, slopeRock * 0.82);
      colAttr.setXYZ(i, cTemp.r, cTemp.g, cTemp.b);
    }
  }
  colAttr.needsUpdate = true;

  const detailTex = createTerrainDetailTexture(anisotropy);
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: detailTex,
    roughness: 0.94,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);
  disposables.push(terrainGeo, terrainMat, detailTex);

  // 2. Shared Glow Sprite Texture for Airport Lighting
  const glowTex = createGlowSpriteTexture();
  disposables.push(glowTex);
  const nightLightSprites: THREE.Sprite[] = [];
  const beaconGroup = new THREE.Group();

  // 3. Build Airports (Runways, Taxiways, Hangars, Terminal, Control Tower, Lights, PAPI)
  const buildingTextures = createBuildingFacadeTextures(anisotropy);
  disposables.push(buildingTextures.map, buildingTextures.emissiveMap);

  const cityEmissiveMat = new THREE.MeshStandardMaterial({
    map: buildingTextures.map,
    emissiveMap: buildingTextures.emissiveMap,
    emissive: new THREE.Color('#ffcf86'),
    emissiveIntensity: 0,
    roughness: 0.65,
    metalness: 0.18,
  });
  disposables.push(cityEmissiveMat);

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xbac2ca, roughness: 0.88, metalness: 0.05 });
  const hangarRoofMat = new THREE.MeshStandardMaterial({ color: 0x3b4d63, roughness: 0.45, metalness: 0.6 });
  const terminalGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e3a5f,
    roughness: 0.08,
    metalness: 0.25,
    clearcoat: 1.0,
    emissive: new THREE.Color('#476b99'),
    emissiveIntensity: 0.18,
  });
  disposables.push(concreteMat, hangarRoofMat, terminalGlassMat);

  let towerLightPos = new THREE.Vector3(165, 62, 120);

  for (const ap of AIRPORTS) {
    const apGroup = new THREE.Group();
    const apRotY = (-ap.headingDeg * Math.PI) / 180;
    const apCos = Math.cos(apRotY);
    const apSin = Math.sin(apRotY);
    const toWorldXZ = (lx: number, lz: number): [number, number] => [
      ap.x + lx * apCos + lz * apSin,
      ap.z - lx * apSin + lz * apCos,
    ];
    apGroup.position.set(ap.x, ap.elevation + 0.18, ap.z);
    apGroup.rotation.y = apRotY;

    // Runway surface with polygonOffset to avoid Z-fighting
    const rwTex = createRunwayTexture(
      anisotropy,
      ap.icao === 'KSLV' ? '36' : ap.icao === 'KBAY' ? '04' : '32',
      ap.icao === 'KSLV' ? '18' : ap.icao === 'KBAY' ? '22' : '14'
    );
    const rwGeo = new THREE.PlaneGeometry(ap.runwayWidth, ap.runwayLength);
    rwGeo.rotateX(-Math.PI / 2);
    const rwMat = new THREE.MeshStandardMaterial({
      map: rwTex,
      roughness: 0.86,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const rwMesh = new THREE.Mesh(rwGeo, rwMat);
    rwMesh.receiveShadow = true;
    apGroup.add(rwMesh);
    disposables.push(rwTex, rwGeo, rwMat);

    // Asphalt apron / taxiway slab
    const apronW = ap.hasCity ? 185 : 95;
    const apronL = ap.runwayLength * 0.55;
    const apronGeo = new THREE.PlaneGeometry(apronW, apronL);
    apronGeo.rotateX(-Math.PI / 2);
    const apronMat = new THREE.MeshStandardMaterial({
      color: 0x3b4047,
      roughness: 0.9,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const apron = new THREE.Mesh(apronGeo, apronMat);
    apron.position.set(ap.runwayWidth * 0.5 + apronW * 0.5 + 18, -0.05, 0);
    apron.receiveShadow = true;
    apGroup.add(apron);
    disposables.push(apronGeo, apronMat);

    // Runway edge lights & green/red threshold bars
    const edgeStep = ap.runwayLength / 16;
    for (let z = -ap.runwayLength * 0.5; z <= ap.runwayLength * 0.5; z += edgeStep) {
      for (const side of [-1, 1]) {
        const sprite = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTex,
            color: Math.abs(z) > ap.runwayLength * 0.35 ? 0xfbbf24 : 0xfef3c7,
            transparent: true,
            depthWrite: false,
            opacity: 0.65,
          })
        );
        sprite.position.set(side * (ap.runwayWidth * 0.5 + 3.5), 1.4, z);
        sprite.scale.set(6.5, 6.5, 1);
        apGroup.add(sprite);
        nightLightSprites.push(sprite);
      }
    }

    // Approach light centerline strobe array (south approach end)
    for (let k = 1; k <= 6; k++) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: 0xffffff,
          transparent: true,
          depthWrite: false,
          opacity: 0.72,
        })
      );
      sprite.position.set(0, 1.8 + k * 0.35, ap.runwayLength * 0.5 + k * 55);
      sprite.scale.set(9.5, 9.5, 1);
      apGroup.add(sprite);
      nightLightSprites.push(sprite);
    }

    // PAPI Approach lights (4-light visual glideslope indicator left of touchdown zone)
    for (let p = 0; p < 4; p++) {
      const papi = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: p < 2 ? 0xef4444 : 0xffffff,
          transparent: true,
          depthWrite: false,
          opacity: 0.9,
        })
      );
      papi.position.set(-(ap.runwayWidth * 0.5 + 14 + p * 6), 1.8, ap.runwayLength * 0.33);
      papi.scale.set(7.5, 7.5, 1);
      apGroup.add(papi);
      nightLightSprites.push(papi);
    }

    // Green threshold lights (south end)
    for (let tx = -ap.runwayWidth * 0.45; tx <= ap.runwayWidth * 0.45; tx += 9) {
      const green = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: 0x22c55e,
          transparent: true,
          depthWrite: false,
          opacity: 0.85,
        })
      );
      green.position.set(tx, 1.3, ap.runwayLength * 0.5 + 2);
      green.scale.set(5.5, 5.5, 1);
      apGroup.add(green);
      nightLightSprites.push(green);
    }

    // Hangars (composite body + arched roof)
    const hangarCount = ap.hasCity ? 4 : 2;
    for (let h = 0; h < hangarCount; h++) {
      const hg = new THREE.Group();
      const hw = 34;
      const hl = 28;
      const hh = 10;
      const body = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, hl), concreteMat);
      body.position.y = hh * 0.5;
      body.castShadow = !isSoftwareGl;
      body.receiveShadow = true;
      hg.add(body);

      const roof = new THREE.Mesh(
        new THREE.CylinderGeometry(hl * 0.52, hl * 0.52, hw + 1.5, 12, 1, false, 0, Math.PI),
        hangarRoofMat
      );
      roof.rotation.z = Math.PI / 2;
      roof.rotation.y = Math.PI;
      roof.scale.set(0.32, 1, 1);
      roof.position.y = hh;
      hg.add(roof);

      const door = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, hh * 0.78, hl * 0.76),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.5 })
      );
      door.position.set(-hw * 0.5 - 0.1, hh * 0.39, 0);
      hg.add(door);

      const hLocalX = ap.runwayWidth * 0.5 + apronW * 0.8 + 18;
      const hLocalZ = -160 + h * 72;
      hg.position.set(hLocalX, 0, hLocalZ);
      apGroup.add(hg);
      const [hwx, hwz] = toWorldXZ(hLocalX, hLocalZ);
      addBoxCollider('world', hwx, hwz, ap.elevation, ap.elevation + hh + 5, hw, hl, apRotY, `${ap.icao} Hangar`);
    }

    // Terminal building & Control Tower
    if (ap.hasTower) {
      const term = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(44, 14, 140), concreteMat);
      base.position.y = 7;
      term.add(base);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(45.5, 7, 134), terminalGlassMat);
      glass.position.y = 8.5;
      term.add(glass);
      const overhang = new THREE.Mesh(new THREE.BoxGeometry(52, 2.2, 148), hangarRoofMat);
      overhang.position.y = 15;
      term.add(overhang);
      const tLocalX = ap.runwayWidth * 0.5 + 135;
      const tLocalZ = -320;
      term.position.set(tLocalX, 0, tLocalZ);
      apGroup.add(term);
      const [twx, twz] = toWorldXZ(tLocalX, tLocalZ);
      addBoxCollider('world', twx, twz, ap.elevation, ap.elevation + 16.5, 50, 146, apRotY, `${ap.icao} Terminal`);

      // Air Traffic Control Tower
      const tower = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 6.2, 34, 10), concreteMat);
      shaft.position.y = 17;
      tower.add(shaft);
      const deck = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 5.2, 3.2, 10), hangarRoofMat);
      deck.position.y = 35;
      tower.add(deck);
      const cab = new THREE.Mesh(new THREE.CylinderGeometry(10.2, 8.8, 5.8, 10), terminalGlassMat);
      cab.position.y = 39.2;
      tower.add(cab);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(10.6, 10.6, 1.4, 10), concreteMat);
      cap.position.y = 42.6;
      tower.add(cap);
      tower.position.set(ap.towerOffset[0], 0, ap.towerOffset[2]);
      apGroup.add(tower);
      const [atcx, atcz] = toWorldXZ(ap.towerOffset[0], ap.towerOffset[2]);
      addCylCollider('world', atcx, atcz, ap.elevation, ap.elevation + 44, 10.2, `${ap.icao} Control Tower`);

      if (ap.icao === 'KSLV') {
        towerLightPos = new THREE.Vector3(
          ap.x + ap.towerOffset[0],
          ap.elevation + 40,
          ap.z + ap.towerOffset[2]
        );
        // Rotating airport beacon (green/white)
        beaconGroup.position.set(ap.towerOffset[0], 45.2, ap.towerOffset[2]);
        const b1 = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: glowTex, color: 0x22c55e, transparent: true, depthWrite: false })
        );
        b1.position.set(2.5, 0, 0);
        b1.scale.set(14, 14, 1);
        const b2 = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, depthWrite: false })
        );
        b2.position.set(-2.5, 0, 0);
        b2.scale.set(14, 14, 1);
        beaconGroup.add(b1, b2);
        apGroup.add(beaconGroup);
      }
    }

    group.add(apGroup);
  }

  // 4. Coastal City Skyline near KSLV Bay
  const cityCount = isSoftwareGl ? 140 : 240;
  const cityGeo = new THREE.BoxGeometry(1, 1, 1);
  cityGeo.translate(0, 0.5, 0); // pivot at bottom-center
  const cityMesh = new THREE.InstancedMesh(cityGeo, cityEmissiveMat, cityCount);
  const dummy = new THREE.Object3D();
  const cTint = new THREE.Color();
  let placedBuildings = 0;

  for (let i = 0; i < cityCount * 3 && placedBuildings < cityCount; i++) {
    const bx = -1650 + Math.sin(i * 12.9898) * 620 + ((i * 73) % 850);
    const bz = -680 + Math.cos(i * 78.233) * 900 + ((i * 41) % 700);
    const bh = getTerrainHeight(bx, bz);
    if (bh < 5 || bh > 65 || isNearAnyAirport(bx, bz, 300)) continue;
    let hitsBase = false;
    for (let bi = 0; bi < BATTLE_SECTORS.length; bi++) {
      if (Math.hypot(bx - BATTLE_SECTORS[bi].x, bz - BATTLE_SECTORS[bi].z) < 130) {
        hitsBase = true;
        break;
      }
    }
    if (hitsBase) continue;

    const w = 22 + ((i * 19) % 34);
    const d = 22 + ((i * 23) % 32);
    const distCenter = Math.hypot(bx + 1250, bz + 260);
    const tallBonus = Math.max(0, 1 - distCenter / 900);
    const h = 18 + Math.pow(((i * 37) % 100) / 100, 2) * (155 * tallBonus + 48);
    const rotY = ((i * 17) % 4) * (Math.PI / 2);

    dummy.position.set(bx, bh - 1.5, bz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    cityMesh.setMatrixAt(placedBuildings, dummy.matrix);
    addBoxCollider('world', bx, bz, bh - 2, bh - 1.5 + h, w, d, rotY, 'Skyscraper');

    const tone = 0.72 + ((i * 13) % 28) * 0.01;
    cTint.setRGB(tone, tone * 1.02, tone * 1.06);
    cityMesh.setColorAt(placedBuildings, cTint);
    placedBuildings++;
  }
  cityMesh.count = placedBuildings;
  cityMesh.instanceMatrix.needsUpdate = true;
  if (cityMesh.instanceColor) cityMesh.instanceColor.needsUpdate = true;
  cityMesh.computeBoundingSphere();
  group.add(cityMesh);
  disposables.push(cityGeo);

  // 5. Dense Instanced Alpine Conifer Forest (grounded on exact terrainHeight)
  const treeCount = isSoftwareGl ? 900 : 1850;
  const trunkGeo = new THREE.CylinderGeometry(0.65, 1.15, 7, 5);
  trunkGeo.translate(0, 3.5, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3828, roughness: 0.95 });

  // Multi-tier conifer crown merged manually using simple cone layers
  const crownGeo = new THREE.ConeGeometry(5.5, 18, 6);
  crownGeo.translate(0, 13, 0);
  const crownMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.02,
  });

  const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crownMesh = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  let placedTrees = 0;

  for (let i = 0; i < treeCount * 6 && placedTrees < treeCount; i++) {
    // Deterministic pseudo-random distribution across valley & mountain foothills
    const r1 = Math.sin(i * 12.9898 + 1.3) * 43758.5453;
    const r2 = Math.sin(i * 78.233 + 4.7) * 43758.5453;
    const fx = r1 - Math.floor(r1);
    const fz = r2 - Math.floor(r2);
    const tx = (fx - 0.5) * 14500;
    const tz = (fz - 0.5) * 14500;

    if (isNearAnyAirport(tx, tz, 180)) continue;
    const h = getTerrainHeight(tx, tz);
    if (h < 14 || h > 560) continue;
    const forestMask = fbm(tx * 0.00075, tz * 0.00075, 2);
    if (forestMask < 0.36) continue;

    const s = 0.85 + ((i * 29) % 45) * 0.022;
    dummy.position.set(tx, h - 0.6, tz);
    dummy.rotation.set(0, fx * Math.PI * 2, 0);
    dummy.scale.set(s, s * (0.9 + fz * 0.35), s);
    dummy.updateMatrix();
    trunkMesh.setMatrixAt(placedTrees, dummy.matrix);
    crownMesh.setMatrixAt(placedTrees, dummy.matrix);

    const gShift = 0.24 + (fz * 0.14);
    cTint.setRGB(0.14 + fx * 0.08, gShift, 0.13 + fx * 0.05);
    crownMesh.setColorAt(placedTrees, cTint);
    placedTrees++;
  }
  trunkMesh.count = placedTrees;
  crownMesh.count = placedTrees;
  trunkMesh.instanceMatrix.needsUpdate = true;
  crownMesh.instanceMatrix.needsUpdate = true;
  if (crownMesh.instanceColor) crownMesh.instanceColor.needsUpdate = true;
  trunkMesh.computeBoundingSphere();
  crownMesh.computeBoundingSphere();
  group.add(trunkMesh, crownMesh);
  disposables.push(trunkGeo, trunkMat, crownGeo, crownMat);

  // 6. Scenic Coastal Lighthouse on Emerald Bay point
  const lhX = -4350;
  const lhZ = -3550;
  const lhY = Math.max(8, getTerrainHeight(lhX, lhZ));
  const lighthouse = new THREE.Group();
  const lhBase = new THREE.Mesh(new THREE.CylinderGeometry(5, 7, 28, 12), new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.7 }));
  lhBase.position.y = 14;
  const lhStripe = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.2, 6, 12), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65 }));
  lhStripe.position.y = 18;
  const lhCap = new THREE.Mesh(new THREE.ConeGeometry(6, 6, 12), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 }));
  lhCap.position.y = 33;
  const lhLight = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTex, color: 0xfff3b0, transparent: true, depthWrite: false })
  );
  lhLight.position.y = 29;
  lhLight.scale.set(22, 22, 1);
  nightLightSprites.push(lhLight);
  lighthouse.add(lhBase, lhStripe, lhCap, lhLight);
  lighthouse.position.set(lhX, lhY - 2, lhZ);
  group.add(lighthouse);
  addCylCollider('world', lhX, lhZ, lhY - 2, lhY + 34, 7.2, 'Coastal Lighthouse');

  // 7. 3D Glowing Aviation Waypoint Gates
  const waypointGroup = new THREE.Group();
  const waypointMeshes: THREE.Mesh[] = [];
  const ringGeo = new THREE.TorusGeometry(46, 2.2, 10, 32);
  for (let i = 0; i < WAYPOINTS.length; i++) {
    const wp = WAYPOINTS[i];
    const next = WAYPOINTS[(i + 1) % WAYPOINTS.length];
    const ringMat = new THREE.MeshBasicMaterial({
      color: i === 0 ? 0x38bdf8 : 0xfbbf24,
      transparent: true,
      opacity: i === 0 ? 0.85 : 0.35,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(wp.x, wp.y, wp.z);
    ring.lookAt(next.x, next.y, next.z);
    waypointGroup.add(ring);
    waypointMeshes.push(ring);
    disposables.push(ringMat);
  }
  disposables.push(ringGeo);
  group.add(waypointGroup);

  const update = (elapsed: number, isNight: boolean, activeWaypointIndex: number, showWaypoints: boolean) => {
    beaconGroup.rotation.y = elapsed * 2.2;
    cityEmissiveMat.emissiveIntensity = isNight ? 1.35 : 0.0;

    for (let i = 0; i < nightLightSprites.length; i++) {
      const mat = nightLightSprites[i].material as THREE.SpriteMaterial;
      mat.opacity = isNight ? 0.95 : 0.42;
    }

    waypointGroup.visible = showWaypoints;
    if (showWaypoints) {
      for (let i = 0; i < waypointMeshes.length; i++) {
        const mesh = waypointMeshes[i];
        const mat = mesh.material as THREE.MeshBasicMaterial;
        if (i < activeWaypointIndex) {
          mesh.visible = false;
        } else if (i === activeWaypointIndex) {
          mesh.visible = true;
          mat.color.setHex(0x38bdf8);
          mat.opacity = 0.72 + Math.sin(elapsed * 4.5) * 0.2;
          const sc = 1 + Math.sin(elapsed * 3) * 0.04;
          mesh.scale.set(sc, sc, sc);
        } else {
          mesh.visible = true;
          mat.color.setHex(0xfbbf24);
          mat.opacity = 0.28;
          mesh.scale.set(1, 1, 1);
        }
      }
    }
  };

  let activeLandmarkRig: LandmarkRig = buildContinentLandmarks('north_america');
  group.add(activeLandmarkRig.group);

  const applyContinentTheme = (continent: ContinentDef) => {
    terrainMat.color.set(continent.terrainTint);
    crownMat.color.set(continent.forestTint);
    group.remove(activeLandmarkRig.group);
    activeLandmarkRig.dispose();
    activeLandmarkRig = buildContinentLandmarks(continent.id);
    group.add(activeLandmarkRig.group);
  };

  const getLandmarks = () => activeLandmarkRig.landmarks;

  const dispose = () => {
    activeLandmarkRig.dispose();
    for (const d of disposables) d.dispose();
  };

  return {
    group,
    waypointMeshes,
    waypointGroup,
    beaconGroup,
    nightLightSprites,
    cityEmissiveMat,
    towerLightPos,
    applyContinentTheme,
    getLandmarks,
    update,
    dispose,
  };
}
