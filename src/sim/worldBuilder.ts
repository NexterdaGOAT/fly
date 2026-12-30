import * as THREE from 'three';
import {
  AIRPORTS,
  WATER_LEVEL,
  WAYPOINTS,
  WORLD_SIZE,
  applyActiveContinentAirports,
  getAirportRunwayNumbers,
  getBaseTargetElevation,
  getTerrainHeight,
  isNearAnyAirport,
  setActiveTerrainContinent,
  setBaseFlattenZones,
  setBuildingCrateSpots,
  type BuildingCrateSpot,
} from './worldData';
import {
  createBuildingFacadeTextures,
  createCityRoadTexture,
  createGlowSpriteTexture,
  createIntersectionTexture,
  createRunwayTexture,
  createTerrainDetailTexture,
} from './textures';
import type { ContinentDef, ContinentId } from './continents';
import { buildContinentLandmarks, type LandmarkInfo, type LandmarkRig } from './landmarks';
import {
  buildContinentProps,
  getContinentCityTint,
  getContinentSlopeRockColors,
  writeContinentBiomeColor,
  type ContinentPropsRig,
} from './worldProps';
import { addBoxCollider, addCylCollider, clearColliderGroup, getSurfaceHeight, setTerrainHeightGrid } from './collision';
import { BATTLE_SECTORS, applyActiveContinentBases } from './combatTypes';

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
  const syncBaseFlattenZones = () => {
    setBaseFlattenZones(
      BATTLE_SECTORS.map((b) => ({
        x: b.x,
        z: b.z,
        radius: b.radius,
        isIsland: b.isIsland,
        islandElevation: b.islandElevation,
        runwayHeadingDeg: b.runwayHeadingDeg,
        runwayLength: b.runwayLength,
        runwayWidth: b.runwayWidth,
        runwayOffsetX: b.runwayOffsetX,
      }))
    );
  };
  applyActiveContinentAirports('north_america');
  applyActiveContinentBases('north_america');
  syncBaseFlattenZones();
  setActiveTerrainContinent('north_america');

  // 1. Procedural High-Detail Multi-Continent Biome Terrain Mesh
  const segments = isSoftwareGl ? 120 : 160;
  const terrainGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segments, segments);
  terrainGeo.rotateX(-Math.PI / 2);

  const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
  const heightGrid = new Float32Array(pos.count);
  const colors = new Float32Array(pos.count * 3);
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const cTemp = new THREE.Color();
  const cTmpA = new THREE.Color();
  const cTmpB = new THREE.Color();

  const rebuildTerrainGeometry = (continentId: ContinentId) => {
    setActiveTerrainContinent(continentId);
    const colAttr = terrainGeo.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = getTerrainHeight(x, z);
      pos.setY(i, h);
      heightGrid[i] = h;
      writeContinentBiomeColor(continentId, h, x, z, cTemp, cTmpA, cTmpB);
      colAttr.setXYZ(i, cTemp.r, cTemp.g, cTemp.b);
    }

    // Hard guarantee: lock every terrain vertex of every triangle overlapping a base concrete/trench/runway
    // footprint (plus 1 full grid cell margin) strictly flat so zero hills or grass triangles ever poke through!
    const cellPad = WORLD_SIZE / segments + 48;
    const stride = segments + 1;
    const halfWorld = WORLD_SIZE * 0.5;
    for (let bi = 0; bi < BATTLE_SECTORS.length; bi++) {
      const bz = BATTLE_SECTORS[bi];
      const targetH = getBaseTargetElevation(bz);
      const rad = (bz.runwayHeadingDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const minLX = -96 - cellPad;
      const maxLX = bz.runwayOffsetX + bz.runwayWidth * 0.5 + 52 + cellPad;
      const halfLZ = bz.runwayLength * 0.5 + 44 + cellPad;
      const boundR = Math.hypot(Math.max(Math.abs(minLX), Math.abs(maxLX)), halfLZ) + 60;

      const minIx = Math.max(0, Math.floor(((bz.x - boundR + halfWorld) / WORLD_SIZE) * segments));
      const maxIx = Math.min(segments, Math.ceil(((bz.x + boundR + halfWorld) / WORLD_SIZE) * segments));
      const minIz = Math.max(0, Math.floor(((bz.z - boundR + halfWorld) / WORLD_SIZE) * segments));
      const maxIz = Math.min(segments, Math.ceil(((bz.z + boundR + halfWorld) / WORLD_SIZE) * segments));

      for (let iz = minIz; iz <= maxIz; iz++) {
        for (let ix = minIx; ix <= maxIx; ix++) {
          const vi = iz * stride + ix;
          const vx = pos.getX(vi);
          const vz = pos.getZ(vi);
          const dx = vx - bz.x;
          const dz = vz - bz.z;
          const localX = dx * cos + dz * sin;
          const localZ = -dx * sin + dz * cos;
          if (localX >= minLX && localX <= maxLX && Math.abs(localZ) <= halfLZ) {
            // Keep island perimeter vertices underwater if outside inner island deck, flat inside
            if (bz.isIsland) {
              const innerMinX = -96 - 120;
              const innerMaxX = bz.runwayOffsetX + bz.runwayWidth * 0.5 + 52 + 120;
              const innerHalfZ = bz.runwayLength * 0.5 + 110;
              if (localX >= innerMinX && localX <= innerMaxX && Math.abs(localZ) <= innerHalfZ) {
                pos.setY(vi, targetH);
                heightGrid[vi] = targetH;
                colAttr.setXYZ(vi, 0.39, 0.42, 0.44);
              }
            } else {
              pos.setY(vi, targetH);
              heightGrid[vi] = targetH;
              colAttr.setXYZ(vi, 0.39, 0.42, 0.44);
            }
          }
        }
      }
    }

    pos.needsUpdate = true;
    setTerrainHeightGrid(WORLD_SIZE, segments, heightGrid);
    terrainGeo.computeVertexNormals();

    // Slope-based cliff rock shading tailored to each continent's geology
    const normals = terrainGeo.attributes.normal as THREE.BufferAttribute;
    const { rock, darkRock } = getContinentSlopeRockColors(continentId);
    for (let i = 0; i < pos.count; i++) {
      const ny = normals.getY(i);
      const h = pos.getY(i);
      if (h > 25 && ny < 0.84) {
        const slopeRock = THREE.MathUtils.clamp((0.84 - ny) / 0.28, 0, 1);
        cTemp.setRGB(colAttr.getX(i), colAttr.getY(i), colAttr.getZ(i));
        cTemp.lerp(h > 780 ? darkRock : rock, slopeRock * 0.82);
        colAttr.setXYZ(i, cTemp.r, cTemp.g, cTemp.b);
      }
    }
    colAttr.needsUpdate = true;
    terrainGeo.computeBoundingSphere();
  };

  rebuildTerrainGeometry('north_america');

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
  const terminalGlassMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a5f,
    roughness: 0.12,
    metalness: 0.55,
    emissive: new THREE.Color('#476b99'),
    emissiveIntensity: 0.18,
  });
  disposables.push(concreteMat, hangarRoofMat, terminalGlassMat);

  let towerLightPos = new THREE.Vector3(165, 62, 120);
  let airportInteriorSpots: BuildingCrateSpot[] = [];
  const airportsContainer = new THREE.Group();
  let airportLightMats: THREE.SpriteMaterial[] = [];
  let airportDisposables: Array<{ dispose: () => void }> = [];
  group.add(airportsContainer);

  const rebuildAirports = () => {
    clearColliderGroup('airports');
    // Clean up previous continent's airport meshes, textures, geometries & materials
    while (airportsContainer.children.length > 0) {
      airportsContainer.remove(airportsContainer.children[0]);
    }
    while (beaconGroup.children.length > 0) {
      beaconGroup.remove(beaconGroup.children[0]);
    }
    for (const d of airportDisposables) d.dispose();
    airportDisposables = [];
    airportLightMats = [];
    airportInteriorSpots = [];

    const hFloorMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.92, metalness: 0.08 });
    const hGlowMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
    const apMatWarmWhite = new THREE.SpriteMaterial({ map: glowTex, color: 0xfef3c7, transparent: true, depthWrite: false, opacity: 0.65 });
    const apMatAmber = new THREE.SpriteMaterial({ map: glowTex, color: 0xfbbf24, transparent: true, depthWrite: false, opacity: 0.65 });
    const apMatWhite = new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, depthWrite: false, opacity: 0.72 });
    const apMatRed = new THREE.SpriteMaterial({ map: glowTex, color: 0xef4444, transparent: true, depthWrite: false, opacity: 0.9 });
    const apMatGreen = new THREE.SpriteMaterial({ map: glowTex, color: 0x22c55e, transparent: true, depthWrite: false, opacity: 0.85 });
    airportLightMats.push(apMatWarmWhite, apMatAmber, apMatWhite, apMatRed, apMatGreen);
    airportDisposables.push(hFloorMat, hGlowMat, apMatWarmWhite, apMatAmber, apMatWhite, apMatRed, apMatGreen);

    for (let ai = 0; ai < AIRPORTS.length; ai++) {
      const ap = AIRPORTS[ai];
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
    const [rwyA, rwyB] = getAirportRunwayNumbers(ap.headingDeg);
    const rwTex = createRunwayTexture(anisotropy, rwyA, rwyB);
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
    airportDisposables.push(rwTex, rwGeo, rwMat);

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
    airportDisposables.push(apronGeo, apronMat);

    // Runway edge lights & green/red threshold bars (shared SpriteMaterials to minimize shader/state switches)
    const edgeStep = ap.runwayLength / 16;
    for (let z = -ap.runwayLength * 0.5; z <= ap.runwayLength * 0.5; z += edgeStep) {
      for (const side of [-1, 1]) {
        const sprite = new THREE.Sprite(Math.abs(z) > ap.runwayLength * 0.35 ? apMatAmber : apMatWarmWhite);
        sprite.position.set(side * (ap.runwayWidth * 0.5 + 3.5), 1.4, z);
        sprite.scale.set(6.5, 6.5, 1);
        apGroup.add(sprite);
      }
    }

    // Approach light centerline strobe array (south approach end)
    for (let k = 1; k <= 6; k++) {
      const sprite = new THREE.Sprite(apMatWhite);
      sprite.position.set(0, 1.8 + k * 0.35, ap.runwayLength * 0.5 + k * 55);
      sprite.scale.set(9.5, 9.5, 1);
      apGroup.add(sprite);
    }

    // PAPI Approach lights (4-light visual glideslope indicator left of touchdown zone)
    for (let p = 0; p < 4; p++) {
      const papi = new THREE.Sprite(p < 2 ? apMatRed : apMatWhite);
      papi.position.set(-(ap.runwayWidth * 0.5 + 14 + p * 6), 1.8, ap.runwayLength * 0.33);
      papi.scale.set(7.5, 7.5, 1);
      apGroup.add(papi);
    }

    // Green threshold lights (south end)
    for (let tx = -ap.runwayWidth * 0.45; tx <= ap.runwayWidth * 0.45; tx += 9) {
      const green = new THREE.Sprite(apMatGreen);
      green.position.set(tx, 1.3, ap.runwayLength * 0.5 + 2);
      green.scale.set(5.5, 5.5, 1);
      apGroup.add(green);
    }

    // Enterable Open-Bay Hangars (hollow left/right/back walls, arched roof, floor & open front facing apron!)
    const hangarCount = ap.hasCity ? 4 : 2;
    for (let h = 0; h < hangarCount; h++) {
      const hg = new THREE.Group();
      const hw = 34;
      const hl = 28;
      const hh = 10;
      const wt = 1.1;

      const hFloor = new THREE.Mesh(new THREE.BoxGeometry(hw, 0.3, hl), hFloorMat);
      hFloor.position.y = 0.15;
      hFloor.receiveShadow = true;
      const hFound = new THREE.Mesh(new THREE.BoxGeometry(hw + 0.4, 4.6, hl + 0.4), concreteMat);
      hFound.position.y = -2.3;
      const backW = new THREE.Mesh(new THREE.BoxGeometry(wt, hh, hl), concreteMat);
      backW.position.set(hw * 0.5 - wt * 0.5, hh * 0.5, 0);
      backW.castShadow = false;
      backW.receiveShadow = true;
      const sideGeo = new THREE.BoxGeometry(hw, hh, wt);
      const sideL = new THREE.Mesh(sideGeo, concreteMat);
      sideL.position.set(0, hh * 0.5, -hl * 0.5 + wt * 0.5);
      sideL.castShadow = false;
      const sideR = new THREE.Mesh(sideGeo, concreteMat);
      sideR.position.set(0, hh * 0.5, hl * 0.5 - wt * 0.5);
      sideR.castShadow = false;
      const ceilLight = new THREE.Mesh(new THREE.BoxGeometry(16, 0.25, 2.2), hGlowMat);
      ceilLight.position.set(0, hh - 0.15, 0);

      const roof = new THREE.Mesh(
        new THREE.CylinderGeometry(hl * 0.52, hl * 0.52, hw + 1.5, 12, 1, false, 0, Math.PI),
        hangarRoofMat
      );
      roof.rotation.z = Math.PI / 2;
      roof.rotation.y = Math.PI;
      roof.scale.set(0.32, 1, 1);
      roof.position.y = hh;
      hg.add(hFloor, hFound, backW, sideL, sideR, ceilLight, roof);

      const hLocalX = ap.runwayWidth * 0.5 + apronW * 0.8 + 18;
      const hLocalZ = -160 + h * 72;
      hg.position.set(hLocalX, 0, hLocalZ);
      apGroup.add(hg);
      // 3-wall hollow collider leaving front (-X) bay wide open!
      const [bwx, bwz] = toWorldXZ(hLocalX + hw * 0.5 - wt * 0.5, hLocalZ);
      const [slx, slz] = toWorldXZ(hLocalX, hLocalZ - hl * 0.5 + wt * 0.5);
      const [srx, srz] = toWorldXZ(hLocalX, hLocalZ + hl * 0.5 - wt * 0.5);
      const [rfx, rfz] = toWorldXZ(hLocalX, hLocalZ);
      addBoxCollider('airports', bwx, bwz, ap.elevation - 1, ap.elevation + hh, wt, hl, apRotY, `${ap.icao} Hangar`);
      addBoxCollider('airports', slx, slz, ap.elevation - 1, ap.elevation + hh, hw, wt, apRotY, `${ap.icao} Hangar`);
      addBoxCollider('airports', srx, srz, ap.elevation - 1, ap.elevation + hh, hw, wt, apRotY, `${ap.icao} Hangar`);
      addBoxCollider('airports', rfx, rfz, ap.elevation + hh, ap.elevation + hh + 5, hw, hl, apRotY, `${ap.icao} Hangar Roof`);
      airportInteriorSpots.push({ x: rfx, z: rfz, y: ap.elevation + 0.4, kind: 'hangar' });
    }

    // Enterable Airport Terminal Concourse & Control Tower
    if (ap.hasTower) {
      const term = new THREE.Group();
      const tw = 44;
      const th = 14;
      const td = 140;
      const wt = 1.6;
      const doorW = 14;
      const sideD = (td - doorW) * 0.5;
      const tLocalX = ap.runwayWidth * 0.5 + 135;
      const tLocalZ = -320;

      const tFloor = new THREE.Mesh(new THREE.BoxGeometry(tw, 0.35, td), hFloorMat);
      tFloor.position.y = 0.18;
      const tFound = new THREE.Mesh(new THREE.BoxGeometry(tw + 0.6, 5.0, td + 0.6), concreteMat);
      tFound.position.y = -2.5;
      const endGeo = new THREE.BoxGeometry(tw, th, wt);
      const tNorth = new THREE.Mesh(endGeo, concreteMat);
      tNorth.position.set(0, th * 0.5, -td * 0.5 + wt * 0.5);
      const tSouth = new THREE.Mesh(endGeo, concreteMat);
      tSouth.position.set(0, th * 0.5, td * 0.5 - wt * 0.5);
      const glassPanelGeo = new THREE.BoxGeometry(wt, th, sideD);
      const lintelGeo = new THREE.BoxGeometry(wt, th - 6.5, doorW);
      for (const sx of [-1, 1]) {
        const wx = sx * (tw * 0.5 - wt * 0.5);
        const p1 = new THREE.Mesh(glassPanelGeo, terminalGlassMat);
        p1.position.set(wx, th * 0.5, -(doorW * 0.5 + sideD * 0.5));
        const p2 = new THREE.Mesh(glassPanelGeo, terminalGlassMat);
        p2.position.set(wx, th * 0.5, doorW * 0.5 + sideD * 0.5);
        const lint = new THREE.Mesh(lintelGeo, concreteMat);
        lint.position.set(wx, 6.5 + (th - 6.5) * 0.5, 0);
        term.add(p1, p2, lint);
      }
      const desk = new THREE.Mesh(new THREE.BoxGeometry(6, 1.4, 34), hangarRoofMat);
      desk.position.set(8, 0.7, 0);
      const tLight = new THREE.Mesh(new THREE.BoxGeometry(6, 0.25, 92), hGlowMat);
      tLight.position.set(0, th - 0.2, 0);
      const overhang = new THREE.Mesh(new THREE.BoxGeometry(52, 2.2, 148), hangarRoofMat);
      overhang.position.y = 15;
      term.add(tFloor, tFound, tNorth, tSouth, desk, tLight, overhang);
      term.position.set(tLocalX, 0, tLocalZ);
      apGroup.add(term);

      const [tnx, tnz] = toWorldXZ(tLocalX, tLocalZ - td * 0.5 + wt * 0.5);
      const [tsx, tsz] = toWorldXZ(tLocalX, tLocalZ + td * 0.5 - wt * 0.5);
      const [trx, trz] = toWorldXZ(tLocalX, tLocalZ);
      addBoxCollider('airports', tnx, tnz, ap.elevation - 1, ap.elevation + th, tw, wt, apRotY, `${ap.icao} Terminal`);
      addBoxCollider('airports', tsx, tsz, ap.elevation - 1, ap.elevation + th, tw, wt, apRotY, `${ap.icao} Terminal`);
      addBoxCollider('airports', trx, trz, ap.elevation + th, ap.elevation + th + 2.4, 52, 148, apRotY, `${ap.icao} Terminal Roof`);
      airportInteriorSpots.push({ x: trx, z: trz, y: ap.elevation + 0.45, kind: 'terminal' });
      for (const sx of [-1, 1]) {
        const lx = tLocalX + sx * (tw * 0.5 - wt * 0.5);
        const [p1x, p1z] = toWorldXZ(lx, tLocalZ - (doorW * 0.5 + sideD * 0.5));
        const [p2x, p2z] = toWorldXZ(lx, tLocalZ + (doorW * 0.5 + sideD * 0.5));
        addBoxCollider('airports', p1x, p1z, ap.elevation - 1, ap.elevation + th, wt, sideD, apRotY, `${ap.icao} Terminal`);
        addBoxCollider('airports', p2x, p2z, ap.elevation - 1, ap.elevation + th, wt, sideD, apRotY, `${ap.icao} Terminal`);
      }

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
      addCylCollider('airports', atcx, atcz, ap.elevation, ap.elevation + 44, 10.2, `${ap.icao} Control Tower`);

      if (ai === 0) {
        towerLightPos = new THREE.Vector3(
          ap.x + ap.towerOffset[0],
          ap.elevation + 40,
          ap.z + ap.towerOffset[2]
        );
        // Rotating airport beacon (green/white)
        beaconGroup.position.set(ap.towerOffset[0], 45.2, ap.towerOffset[2]);
        const b1Mat = new THREE.SpriteMaterial({ map: glowTex, color: 0x22c55e, transparent: true, depthWrite: false });
        const b2Mat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, depthWrite: false });
        airportDisposables.push(b1Mat, b2Mat);
        const b1 = new THREE.Sprite(b1Mat);
        b1.position.set(2.5, 0, 0);
        b1.scale.set(14, 14, 1);
        const b2 = new THREE.Sprite(b2Mat);
        b2.position.set(-2.5, 0, 0);
        b2.scale.set(14, 14, 1);
        beaconGroup.add(b1, b2);
        apGroup.add(beaconGroup);
      }
    }

    airportsContainer.add(apGroup);
    }
  };
  rebuildAirports();

  // 4. Enterable Coastal City Skyline + Aligned 4-Lane Road Grid, Crosswalks, Sidewalks & Streetlights
  const CITY_CX = -1250;
  const CITY_CZ = -260;
  const GRID_HALF = 7;
  const BLOCK_PITCH = 96;
  const ROAD_W = 20;
  const LOT_SIZE = BLOCK_PITCH - ROAD_W; // 76m between asphalt edges
  const ROAD_THICK = 2.4;
  const ROAD_TOP_OFFSET = 0.24;
  const SIDEWALK_THICK = 3.8;
  const SIDEWALK_TOP_OFFSET = 0.38;
  const MAX_INTERSECTIONS = (GRID_HALF * 2 + 1) * (GRID_HALF * 2 + 1); // 225
  const MAX_ROAD_SEGS = 920;
  const MAX_BLOCKS = GRID_HALF * 2 * (GRID_HALF * 2); // 196
  const LAMPS_PER_BLOCK = isSoftwareGl ? 2 : 4;
  const MAX_LAMPS = MAX_BLOCKS * LAMPS_PER_BLOCK;

  const roadTex = createCityRoadTexture(anisotropy);
  const intersectionTex = createIntersectionTexture(anisotropy);
  const asphaltSideMat = new THREE.MeshStandardMaterial({ color: 0x262a31, roughness: 0.94, metalness: 0.02 });
  const roadTopMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    roughness: 0.88,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const intersectionTopMat = new THREE.MeshStandardMaterial({
    map: intersectionTex,
    roughness: 0.88,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0xc2c8d0,
    roughness: 0.9,
    metalness: 0.03,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const lampMetalMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.45, metalness: 0.65 });
  const lampHeadMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: new THREE.Color('#ffcf70'),
    emissiveIntensity: 0.15,
    roughness: 0.35,
  });

  const roadBoxGeo = new THREE.BoxGeometry(ROAD_W, ROAD_THICK, 1);
  const interBoxGeo = new THREE.BoxGeometry(ROAD_W, ROAD_THICK, ROAD_W);
  const sidewalkGeo = new THREE.BoxGeometry(LOT_SIZE, SIDEWALK_THICK, LOT_SIZE);
  const lampPoleGeo = new THREE.CylinderGeometry(0.16, 0.24, 8.4, 6);
  lampPoleGeo.translate(0, 4.2, 0);
  const lampArmGeo = new THREE.BoxGeometry(0.18, 0.16, 2.5);
  lampArmGeo.translate(0, 8.2, 1.15);
  const lampHeadGeo = new THREE.BoxGeometry(0.5, 0.22, 0.82);
  lampHeadGeo.translate(0, 8.08, 2.15);

  const roadSegMesh = new THREE.InstancedMesh(
    roadBoxGeo,
    [asphaltSideMat, asphaltSideMat, roadTopMat, asphaltSideMat, asphaltSideMat, asphaltSideMat],
    MAX_ROAD_SEGS
  );
  roadSegMesh.receiveShadow = true;
  const intersectionMesh = new THREE.InstancedMesh(
    interBoxGeo,
    [asphaltSideMat, asphaltSideMat, intersectionTopMat, asphaltSideMat, asphaltSideMat, asphaltSideMat],
    MAX_INTERSECTIONS
  );
  intersectionMesh.receiveShadow = true;
  const sidewalkMesh = new THREE.InstancedMesh(sidewalkGeo, sidewalkMat, MAX_BLOCKS);
  sidewalkMesh.receiveShadow = true;
  const lampPoleMesh = new THREE.InstancedMesh(lampPoleGeo, lampMetalMat, MAX_LAMPS);
  const lampArmMesh = new THREE.InstancedMesh(lampArmGeo, lampMetalMat, MAX_LAMPS);
  const lampHeadMesh = new THREE.InstancedMesh(lampHeadGeo, lampHeadMat, MAX_LAMPS);

  const cityCount = isSoftwareGl ? 110 : 185;
  const maxMultiLevel = isSoftwareGl ? 10 : 20;
  const lobbyH = 7.0;
  const FLOOR_H = 6.5;
  const SLAB_T = 0.42;
  const cityUpperGeo = new THREE.BoxGeometry(1, 1, 1);
  cityUpperGeo.translate(0, 0.5, 0);
  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const lobbyWallGeo = new THREE.BoxGeometry(1, lobbyH, 1);
  lobbyWallGeo.translate(0, lobbyH * 0.5, 0);
  const lobbyFloorGeo = new THREE.BoxGeometry(1, 0.3, 1);
  lobbyFloorGeo.translate(0, 0.15, 0);
  const lobbyCeilGeo = new THREE.BoxGeometry(1, 0.35, 1);
  lobbyCeilGeo.translate(0, lobbyH - 0.175, 0);
  const lobbyFoundGeo = new THREE.BoxGeometry(1, 5.2, 1);
  lobbyFoundGeo.translate(0, -2.6, 0);
  const lobbyGlowGeo = new THREE.BoxGeometry(0.55, 0.22, 0.55);
  lobbyGlowGeo.translate(0, lobbyH - 0.44, 0);

  const lobbyWallMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72, metalness: 0.25 });
  const lobbyFloorMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85, metalness: 0.1 });
  const stairRampMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.78, metalness: 0.28 });
  const railAccentMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55, metalness: 0.2 });
  const lobbyGlowMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
  const cityMesh = new THREE.InstancedMesh(cityUpperGeo, cityEmissiveMat, cityCount);
  const cityTier2 = new THREE.InstancedMesh(cityUpperGeo, cityEmissiveMat, cityCount);
  const cityTier3 = new THREE.InstancedMesh(cityUpperGeo, cityEmissiveMat, cityCount);
  const lobbyLeft = new THREE.InstancedMesh(lobbyWallGeo, lobbyWallMat, cityCount);
  const lobbyRight = new THREE.InstancedMesh(lobbyWallGeo, lobbyWallMat, cityCount);
  const lobbyBack = new THREE.InstancedMesh(lobbyWallGeo, lobbyWallMat, cityCount);
  const lobbyFrontL = new THREE.InstancedMesh(lobbyWallGeo, lobbyWallMat, cityCount);
  const lobbyFrontR = new THREE.InstancedMesh(lobbyWallGeo, lobbyWallMat, cityCount);
  const lobbyFloor = new THREE.InstancedMesh(lobbyFloorGeo, lobbyFloorMat, cityCount);
  lobbyFloor.receiveShadow = true;
  const lobbyCeil = new THREE.InstancedMesh(lobbyCeilGeo, concreteMat, cityCount);
  const lobbyFound = new THREE.InstancedMesh(lobbyFoundGeo, concreteMat, cityCount);
  const lobbyGlow = new THREE.InstancedMesh(lobbyGlowGeo, lobbyGlowMat, cityCount);
  const lobbyParts = [
    lobbyLeft,
    lobbyRight,
    lobbyBack,
    lobbyFrontL,
    lobbyFrontR,
    lobbyFloor,
    lobbyFound,
    lobbyGlow,
  ];
  // Instanced batches for all multi-level walkable skyscraper interiors (collapses ~580 draw calls -> 6!)
  const MAX_ML_FLOOR = maxMultiLevel * 4 + 8;
  const MAX_ML_WALL = maxMultiLevel * 8 + 16;
  const MAX_ML_CONC = maxMultiLevel * 9 + 18;
  const MAX_ML_RAMP = maxMultiLevel * 2 + 4;
  const MAX_ML_RAIL = maxMultiLevel * 4 + 8;
  const MAX_ML_GLOW = maxMultiLevel * 2 + 4;
  const mlFloorMesh = new THREE.InstancedMesh(unitBoxGeo, lobbyFloorMat, MAX_ML_FLOOR);
  mlFloorMesh.receiveShadow = true;
  const mlWallMesh = new THREE.InstancedMesh(unitBoxGeo, lobbyWallMat, MAX_ML_WALL);
  const mlConcreteMesh = new THREE.InstancedMesh(unitBoxGeo, concreteMat, MAX_ML_CONC);
  const mlRampMesh = new THREE.InstancedMesh(unitBoxGeo, stairRampMat, MAX_ML_RAMP);
  mlRampMesh.receiveShadow = true;
  const mlRailMesh = new THREE.InstancedMesh(unitBoxGeo, railAccentMat, MAX_ML_RAIL);
  const mlGlowMesh = new THREE.InstancedMesh(unitBoxGeo, lobbyGlowMat, MAX_ML_GLOW);
  const mlMeshes = [mlFloorMesh, mlWallMesh, mlConcreteMesh, mlRampMesh, mlRailMesh, mlGlowMesh];

  const dummy = new THREE.Object3D();
  const cTint = new THREE.Color();

  const rebuildCitySkyline = () => {
    clearColliderGroup('city');
    let mlFloorCount = 0;
    let mlWallCount = 0;
    let mlConcCount = 0;
    let mlRampCount = 0;
    let mlRailCount = 0;
    let mlGlowCount = 0;
    setBuildingCrateSpots('world', airportInteriorSpots);
    const lobbySpots: BuildingCrateSpot[] = [];
    const wt = 1.4;
    const doorW = 6.2;

    const hitsAnyBase = (x: number, z: number, pad: number): boolean => {
      for (let bi = 0; bi < BATTLE_SECTORS.length; bi++) {
        if (Math.hypot(x - BATTLE_SECTORS[bi].x, z - BATTLE_SECTORS[bi].z) < pad) return true;
      }
      return false;
    };

    const nodeX = (gx: number) => CITY_CX + gx * BLOCK_PITCH;
    const nodeZ = (gz: number) => CITY_CZ + gz * BLOCK_PITCH;
    const nodeHeightCache = new Map<string, number>();
    const getNodeH = (gx: number, gz: number): number => {
      const k = `${gx},${gz}`;
      const cached = nodeHeightCache.get(k);
      if (cached !== undefined) return cached;
      const h = Math.max(WATER_LEVEL + 0.6, getSurfaceHeight(nodeX(gx), nodeZ(gz)));
      nodeHeightCache.set(k, h);
      return h;
    };

    // Gather valid city blocks inside flattened plain, sorted downtown-outward
    interface BlockCandidate {
      gx: number;
      gz: number;
      bcx: number;
      bcz: number;
      bh: number;
      dist: number;
      seed: number;
    }
    const candidates: BlockCandidate[] = [];
    for (let gx = -GRID_HALF; gx < GRID_HALF; gx++) {
      for (let gz = -GRID_HALF; gz < GRID_HALF; gz++) {
        const bcx = nodeX(gx) + BLOCK_PITCH * 0.5;
        const bcz = nodeZ(gz) + BLOCK_PITCH * 0.5;
        const dist = Math.hypot(bcx - CITY_CX, bcz - CITY_CZ);
        if (dist > 690) continue;
        const bh = getSurfaceHeight(bcx, bcz);
        if (bh < 6 || bh > 95 || isNearAnyAirport(bcx, bcz, 288) || hitsAnyBase(bcx, bcz, 136)) continue;
        const seed = Math.abs((gx * 73856093) ^ (gz * 19349663) ^ 4242);
        candidates.push({ gx, gz, bcx, bcz, bh, dist, seed });
      }
    }
    candidates.sort((a, b) => a.dist - b.dist);
    const activeBlocks = candidates.slice(0, cityCount);

    // Populate the complete closed 15x15 street grid so zero roads are ever cut off
    const usedNodes = new Map<string, [number, number]>();
    const usedEdgesX = new Map<string, [number, number]>();
    const usedEdgesZ = new Map<string, [number, number]>();
    for (let gx = -GRID_HALF; gx <= GRID_HALF; gx++) {
      for (let gz = -GRID_HALF; gz <= GRID_HALF; gz++) {
        usedNodes.set(`${gx},${gz}`, [gx, gz]);
        if (gx < GRID_HALF) usedEdgesX.set(`${gx},${gz}`, [gx, gz]);
        if (gz < GRID_HALF) usedEdgesZ.set(`${gx},${gz}`, [gx, gz]);
      }
    }

    let placedBuildings = 0;
    let placedUpperMain = 0;
    let placedTier2 = 0;
    let placedTier3 = 0;
    let placedL1Ceils = 0;
    let placedMulti = 0;
    let placedSidewalks = 0;
    let placedLamps = 0;

    for (let idx = 0; idx < activeBlocks.length; idx++) {
      const blk = activeBlocks[idx];
      const { bcx, bcz, bh, dist, seed } = blk;

      // Concrete sidewalk / plaza base filling the block between the 4 road edges
      const baseTopY = bh + SIDEWALK_TOP_OFFSET;
      dummy.rotation.order = 'XYZ';
      dummy.position.set(bcx, baseTopY - SIDEWALK_THICK * 0.5, bcz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      sidewalkMesh.setMatrixAt(placedSidewalks++, dummy.matrix);
      addBoxCollider(
        'city',
        bcx,
        bcz,
        baseTopY - SIDEWALK_THICK,
        baseTopY,
        LOT_SIZE,
        LOT_SIZE,
        0,
        'City Sidewalk',
        undefined,
        { isFloorSlab: true, solidInExplore: true }
      );

      // Streetlights at block corners overhanging the adjacent avenues
      const lampCornerOffset = LOT_SIZE * 0.5 - 1.5;
      const cornerDefs: Array<[number, number, number]> =
        LAMPS_PER_BLOCK === 2
          ? [
              [-lampCornerOffset, -lampCornerOffset, Math.PI],
              [lampCornerOffset, lampCornerOffset, 0],
            ]
          : [
              [-lampCornerOffset, -lampCornerOffset, Math.PI],
              [lampCornerOffset, -lampCornerOffset, Math.PI / 2],
              [-lampCornerOffset, lampCornerOffset, -Math.PI / 2],
              [lampCornerOffset, lampCornerOffset, 0],
            ];
      for (let c = 0; c < cornerDefs.length && placedLamps < MAX_LAMPS; c++) {
        const [ox, oz, lyaw] = cornerDefs[c];
        const lx = bcx + ox;
        const lz = bcz + oz;
        const lh = Math.max(bh, getSurfaceHeight(lx, lz)) + SIDEWALK_TOP_OFFSET - 0.04;
        dummy.position.set(lx, lh, lz);
        dummy.rotation.set(0, lyaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lampPoleMesh.setMatrixAt(placedLamps, dummy.matrix);
        lampArmMesh.setMatrixAt(placedLamps, dummy.matrix);
        lampHeadMesh.setMatrixAt(placedLamps, dummy.matrix);
        placedLamps++;
      }

      // Skyscraper neatly centered inside its block lot with generous sidewalk promenade
      const w = 26 + ((seed * 19) % 24);
      const d = 26 + ((seed * 23) % 24);
      const tallBonus = Math.max(0, 1 - dist / 760);
      const h = Math.max(26, 20 + Math.pow(((seed * 37) % 100) / 100, 1.75) * (155 * tallBonus + 44));
      const rotY = ((seed * 17) % 4) * (Math.PI / 2);
      const cos = Math.cos(rotY);
      const sin = Math.sin(rotY);
      const toW = (lx: number, lz: number): [number, number] => [
        bcx + lx * cos + lz * sin,
        bcz - lx * sin + lz * cos,
      ];

      const isMultiLevel = placedMulti < maxMultiLevel && w >= 34 && d >= 34;
      const tone = 0.72 + ((seed * 13) % 28) * 0.01;
      cTint.setRGB(tone, tone * 1.02, tone * 1.06);

      // Ground-floor hollow lobby walls with deep foundation skirt & open front doorway (+Z) facing street
      const putWall = (mesh: THREE.InstancedMesh, lx: number, lz: number, sw: number, sd: number) => {
        const [wx, wz] = toW(lx, lz);
        dummy.position.set(wx, baseTopY, wz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(sw, 1, sd);
        dummy.updateMatrix();
        mesh.setMatrixAt(placedBuildings, dummy.matrix);
        addBoxCollider('city', wx, wz, baseTopY - 5.2, baseTopY + lobbyH, sw, sd, rotY, 'Lobby Wall');
      };
      const sideW = Math.max(2, (w - doorW) * 0.5);
      putWall(lobbyLeft, -w * 0.5 + wt * 0.5, 0, wt, d);
      putWall(lobbyRight, w * 0.5 - wt * 0.5, 0, wt, d);
      putWall(lobbyBack, 0, -d * 0.5 + wt * 0.5, w, wt);
      putWall(lobbyFrontL, -(doorW * 0.5 + sideW * 0.5), d * 0.5 - wt * 0.5, sideW, wt);
      putWall(lobbyFrontR, doorW * 0.5 + sideW * 0.5, d * 0.5 - wt * 0.5, sideW, wt);

      dummy.position.set(bcx, baseTopY, bcz);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(w, 1, d);
      dummy.updateMatrix();
      lobbyFloor.setMatrixAt(placedBuildings, dummy.matrix);
      lobbyFound.setMatrixAt(placedBuildings, dummy.matrix);
      lobbyGlow.setMatrixAt(placedBuildings, dummy.matrix);
      addBoxCollider(
        'city',
        bcx,
        bcz,
        baseTopY - 5.2,
        baseTopY + 0.3,
        w,
        d,
        rotY,
        'Skyscraper Floor',
        undefined,
        { isFloorSlab: true, solidInExplore: true }
      );
      lobbySpots.push({ x: bcx, z: bcz, y: baseTopY + 0.3, kind: 'lobby' });

      // Helper to place tiered setback upper tower shafts (adds authentic multi-level skyline silhouette)
      const addUpperTieredTower = (startY: number, totalTopH: number) => {
        const shaftH = totalTopH - (startY - baseTopY);
        if (shaftH < 6) return;
        dummy.position.set(bcx, startY, bcz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(w, shaftH, d);
        dummy.updateMatrix();
        cityMesh.setMatrixAt(placedUpperMain, dummy.matrix);
        cityMesh.setColorAt(placedUpperMain, cTint);
        placedUpperMain++;
        addBoxCollider('city', bcx, bcz, startY - 0.1, startY + shaftH, w, d, rotY, 'Skyscraper');

        // Second narrower setback tier for medium & tall buildings
        const curTopY = startY + shaftH;
        if (totalTopH > 44) {
          const t2W = w * 0.68;
          const t2D = d * 0.68;
          const t2H = 14 + (seed % 24);
          dummy.position.set(bcx, curTopY, bcz);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(t2W, t2H, t2D);
          dummy.updateMatrix();
          cityTier2.setMatrixAt(placedTier2, dummy.matrix);
          cityTier2.setColorAt(placedTier2, cTint);
          placedTier2++;
          addBoxCollider('city', bcx, bcz, curTopY - 0.1, curTopY + t2H, t2W, t2D, rotY, 'Skyscraper Tier');

          // Third penthouse crown tier on tallest downtown towers
          if (totalTopH > 72) {
            const t3W = w * 0.38;
            const t3D = d * 0.38;
            const t3H = 8 + ((seed * 7) % 14);
            dummy.position.set(bcx, curTopY + t2H, bcz);
            dummy.rotation.set(0, rotY, 0);
            dummy.scale.set(t3W, t3H, t3D);
            dummy.updateMatrix();
            cityTier3.setMatrixAt(placedTier3, dummy.matrix);
            cityTier3.setColorAt(placedTier3, cTint);
            placedTier3++;
            addBoxCollider(
              'city',
              bcx,
              bcz,
              curTopY + t2H - 0.1,
              curTopY + t2H + t3H,
              t3W,
              t3D,
              rotY,
              'Skyscraper Crown'
            );
          }
        }
      };

      if (isMultiLevel) {
        // Walkable 3-Level Hero Skyscraper: Ground Lobby (L1) -> Mid Deck (L2) -> High Deck (L3) + optional Spire!
        const l1Top = baseTopY + 0.3;
        const l2Top = l1Top + FLOOR_H;
        const l3Top = l2Top + FLOOR_H;
        const ceilY = l3Top + FLOOR_H;
        const bayW = 6.4;
        const rampW = 4.8;
        const landingD = 6.6;
        const rampPadFront = 5.2;

        const addBuildingPart = (
          lx: number,
          centerY: number,
          lz: number,
          pw: number,
          ph: number,
          pd: number,
          matKind: 'floor' | 'wall' | 'conc',
          isFloor: boolean,
          label: string
        ) => {
          const [wx, wz] = toW(lx, lz);
          dummy.rotation.order = 'XYZ';
          dummy.position.set(wx, centerY, wz);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(pw, ph, pd);
          dummy.updateMatrix();
          if (matKind === 'floor' && mlFloorCount < MAX_ML_FLOOR) {
            mlFloorMesh.setMatrixAt(mlFloorCount++, dummy.matrix);
          } else if (matKind === 'wall' && mlWallCount < MAX_ML_WALL) {
            mlWallMesh.setMatrixAt(mlWallCount++, dummy.matrix);
          } else if (matKind === 'conc' && mlConcCount < MAX_ML_CONC) {
            mlConcreteMesh.setMatrixAt(mlConcCount++, dummy.matrix);
          }
          addBoxCollider(
            'city',
            wx,
            wz,
            centerY - ph * 0.5,
            centerY + ph * 0.5,
            pw,
            pd,
            rotY,
            label,
            undefined,
            isFloor ? { isFloorSlab: true, solidInExplore: true } : undefined
          );
        };

        const addWalkableRamp = (
          lx: number,
          zStart: number,
          yStart: number,
          zEnd: number,
          yEnd: number
        ) => {
          const zMid = (zStart + zEnd) * 0.5;
          const [wx, wz] = toW(lx, zMid);
          const dz = zEnd - zStart;
          const dy = yEnd - yStart;
          const len = Math.hypot(dz, dy);
          const pitch = -Math.atan2(dy, dz);
          const rampThick = 0.36;

          if (mlRampCount < MAX_ML_RAMP) {
            dummy.rotation.order = 'YXZ';
            dummy.position.set(wx, (yStart + yEnd) * 0.5 - rampThick * 0.5, wz);
            dummy.rotation.set(pitch, rotY, 0);
            dummy.scale.set(rampW, rampThick, len);
            dummy.updateMatrix();
            mlRampMesh.setMatrixAt(mlRampCount++, dummy.matrix);
          }

          // High-visibility amber side curb strip along ramp edges so stairs pop immediately
          for (const side of [-1, 1]) {
            if (mlRailCount >= MAX_ML_RAIL) break;
            const [rx, rz] = toW(lx + side * (rampW * 0.5 - 0.14), zMid);
            dummy.rotation.order = 'YXZ';
            dummy.position.set(rx, (yStart + yEnd) * 0.5 + 0.18, rz);
            dummy.rotation.set(pitch, rotY, 0);
            dummy.scale.set(0.24, 0.36, len);
            dummy.updateMatrix();
            mlRailMesh.setMatrixAt(mlRailCount++, dummy.matrix);
          }
          dummy.rotation.order = 'XYZ';

          addBoxCollider(
            'city',
            wx,
            wz,
            Math.min(yStart, yEnd) - 0.8,
            Math.max(yStart, yEnd) + 0.15,
            rampW,
            Math.abs(dz),
            rotY,
            'Skyscraper Stairs',
            undefined,
            { isFloorSlab: true, solidInExplore: true, rampStartY: yStart, rampEndY: yEnd }
          );
        };

        // Helper for open-view perimeter tactical parapets (1.28m) + 4 corner structural columns
        const addDeckPerimeter = (deckY: number, withColumns: boolean) => {
          const paraH = 1.28;
          const paraT = 0.85;
          const pY = deckY + paraH * 0.5;
          addBuildingPart(-w * 0.5 + paraT * 0.5, pY, 0, paraT, paraH, d, 'wall', false, 'Deck Rail');
          addBuildingPart(w * 0.5 - paraT * 0.5, pY, 0, paraT, paraH, d, 'wall', false, 'Deck Rail');
          addBuildingPart(0, pY, -d * 0.5 + paraT * 0.5, w, paraH, paraT, 'wall', false, 'Deck Rail');
          addBuildingPart(0, pY, d * 0.5 - paraT * 0.5, w, paraH, paraT, 'wall', false, 'Deck Rail');

          if (withColumns) {
            const colS = 1.8;
            const colY = deckY + FLOOR_H * 0.5;
            for (const sx of [-1, 1]) {
              for (const sz of [-1, 1]) {
                addBuildingPart(
                  sx * (w * 0.5 - colS * 0.5),
                  colY,
                  sz * (d * 0.5 - colS * 0.5),
                  colS,
                  FLOOR_H,
                  colS,
                  'conc',
                  false,
                  'Skyscraper Column'
                );
              }
            }
          }
        };

        // Ramp 1: Left interior bay (-X), rising from front (+Z) L1 lobby to back (-Z) L2 landing
        addWalkableRamp(-w * 0.5 + wt + rampW * 0.5, -d * 0.5 + landingD, l2Top, d * 0.5 - rampPadFront, l1Top);

        // Level 2 Floor Deck (with open stairwell cutout directly above Ramp 1)
        addBuildingPart(bayW * 0.5, l2Top - SLAB_T * 0.5, 0, w - bayW, SLAB_T, d, 'floor', true, 'Skyscraper Floor L2');
        addBuildingPart(
          -w * 0.5 + bayW * 0.5,
          l2Top - SLAB_T * 0.5,
          -d * 0.5 + landingD * 0.5,
          bayW,
          SLAB_T,
          landingD,
          'floor',
          true,
          'Skyscraper Landing L2'
        );
        addDeckPerimeter(l2Top, true);

        // Ramp 2: Right interior bay (+X), rising from back (-Z) L2 deck to front (+Z) L3 landing
        addWalkableRamp(w * 0.5 - wt - rampW * 0.5, -d * 0.5 + rampPadFront, l2Top, d * 0.5 - landingD, l3Top);

        // Level 3 Floor Deck (with open stairwell cutout directly above Ramp 2)
        addBuildingPart(-bayW * 0.5, l3Top - SLAB_T * 0.5, 0, w - bayW, SLAB_T, d, 'floor', true, 'Skyscraper Floor L3');
        addBuildingPart(
          w * 0.5 - bayW * 0.5,
          l3Top - SLAB_T * 0.5,
          d * 0.5 - landingD * 0.5,
          bayW,
          SLAB_T,
          landingD,
          'floor',
          true,
          'Skyscraper Landing L3'
        );

        // Ceiling glow lights on Level 2 & Level 3
        if (mlGlowCount < MAX_ML_GLOW) {
          dummy.rotation.order = 'XYZ';
          dummy.position.set(bcx, l3Top - SLAB_T - 0.14, bcz);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(w * 0.35, 0.18, d * 0.35);
          dummy.updateMatrix();
          mlGlowMesh.setMatrixAt(mlGlowCount++, dummy.matrix);
        }

        const [l2cx, l2cz] = toW(bayW * 0.4, 0);
        const [l3cx, l3cz] = toW(-bayW * 0.4, 0);
        lobbySpots.push({ x: l2cx, z: l2cz, y: l2Top, kind: 'lobby' });
        lobbySpots.push({ x: l3cx, z: l3cz, y: l3Top, kind: 'lobby' });

        // Alternate between soaring tiered spires above Level 3 and open-air Level 3 rooftop decks!
        const hasUpperSpire = h > ceilY - baseTopY + 14;
        addDeckPerimeter(l3Top, hasUpperSpire);
        if (hasUpperSpire) {
          addBuildingPart(0, ceilY - SLAB_T * 0.5, 0, w, SLAB_T, d, 'conc', true, 'Skyscraper Deck Ceiling');
          if (mlGlowCount < MAX_ML_GLOW) {
            dummy.rotation.order = 'XYZ';
            dummy.position.set(bcx, ceilY - SLAB_T - 0.14, bcz);
            dummy.rotation.set(0, rotY, 0);
            dummy.scale.set(w * 0.35, 0.18, d * 0.35);
            dummy.updateMatrix();
            mlGlowMesh.setMatrixAt(mlGlowCount++, dummy.matrix);
          }
          addUpperTieredTower(ceilY, h);
        }

        placedMulti++;
      } else {
        // Standard skyscraper: hollow ground lobby + solid ceiling + multi-tier setback upper tower
        dummy.position.set(bcx, baseTopY, bcz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(w, 1, d);
        dummy.updateMatrix();
        lobbyCeil.setMatrixAt(placedL1Ceils++, dummy.matrix);
        addUpperTieredTower(baseTopY + lobbyH, h);
      }

      placedBuildings++;
    }

    // Place 4-way crosswalk intersections at every registered grid corner
    let placedInters = 0;
    usedNodes.forEach(([gx, gz]) => {
      if (placedInters >= MAX_INTERSECTIONS) return;
      const ix = nodeX(gx);
      const iz = nodeZ(gz);
      const ih = getNodeH(gx, gz);
      dummy.rotation.order = 'XYZ';
      dummy.position.set(ix, ih + ROAD_TOP_OFFSET - ROAD_THICK * 0.5, iz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      intersectionMesh.setMatrixAt(placedInters++, dummy.matrix);
    });

    // Helper: place a sloped 4-lane road sub-segment between two world endpoints
    let placedRoads = 0;
    const placeRoadSubSeg = (xA: number, yA: number, zA: number, xB: number, yB: number, zB: number, alongX: boolean) => {
      if (placedRoads >= MAX_ROAD_SEGS) return;
      const dx = xB - xA;
      const dz = zB - zA;
      const horiz = alongX ? dx : dz;
      const dy = yB - yA;
      const segLen = Math.hypot(horiz, dy) + 1.4;
      dummy.rotation.order = 'YXZ';
      dummy.position.set(
        (xA + xB) * 0.5,
        (yA + yB) * 0.5 + ROAD_TOP_OFFSET - ROAD_THICK * 0.5,
        (zA + zB) * 0.5
      );
      dummy.rotation.set(-Math.atan2(dy, horiz), alongX ? Math.PI / 2 : 0, 0);
      dummy.scale.set(1, 1, segLen);
      dummy.updateMatrix();
      roadSegMesh.setMatrixAt(placedRoads++, dummy.matrix);
    };

    const edgeInset = ROAD_W * 0.5 - 1.1;
    // East–West (X-axis) road spans (2 terrain-hugging sub-segments per block edge)
    usedEdgesX.forEach(([gx, gz]) => {
      const x0 = nodeX(gx);
      const x1 = nodeX(gx + 1);
      const z = nodeZ(gz);
      const h0 = getNodeH(gx, gz);
      const h1 = getNodeH(gx + 1, gz);
      const xm = (x0 + x1) * 0.5;
      const hm = Math.max(WATER_LEVEL + 0.6, getSurfaceHeight(xm, z), (h0 + h1) * 0.5);
      placeRoadSubSeg(x0 + edgeInset, h0, z, xm, hm, z, true);
      placeRoadSubSeg(xm, hm, z, x1 - edgeInset, h1, z, true);
    });
    // North–South (Z-axis) road spans
    usedEdgesZ.forEach(([gx, gz]) => {
      const x = nodeX(gx);
      const z0 = nodeZ(gz);
      const z1 = nodeZ(gz + 1);
      const h0 = getNodeH(gx, gz);
      const h1 = getNodeH(gx, gz + 1);
      const zm = (z0 + z1) * 0.5;
      const hm = Math.max(WATER_LEVEL + 0.6, getSurfaceHeight(x, zm), (h0 + h1) * 0.5);
      placeRoadSubSeg(x, h0, z0 + edgeInset, x, hm, zm, false);
      placeRoadSubSeg(x, hm, zm, x, h1, z1 - edgeInset, false);
    });

    dummy.rotation.order = 'XYZ';

    setBuildingCrateSpots('city', lobbySpots);
    roadSegMesh.count = placedRoads;
    roadSegMesh.instanceMatrix.needsUpdate = true;
    roadSegMesh.computeBoundingSphere();

    intersectionMesh.count = placedInters;
    intersectionMesh.instanceMatrix.needsUpdate = true;
    intersectionMesh.computeBoundingSphere();

    sidewalkMesh.count = placedSidewalks;
    sidewalkMesh.instanceMatrix.needsUpdate = true;
    sidewalkMesh.computeBoundingSphere();

    for (const lm of [lampPoleMesh, lampArmMesh, lampHeadMesh]) {
      lm.count = placedLamps;
      lm.instanceMatrix.needsUpdate = true;
      lm.computeBoundingSphere();
    }

    cityMesh.count = placedUpperMain;
    cityMesh.instanceMatrix.needsUpdate = true;
    if (cityMesh.instanceColor) cityMesh.instanceColor.needsUpdate = true;
    cityMesh.computeBoundingSphere();

    cityTier2.count = placedTier2;
    cityTier2.instanceMatrix.needsUpdate = true;
    if (cityTier2.instanceColor) cityTier2.instanceColor.needsUpdate = true;
    cityTier2.computeBoundingSphere();

    cityTier3.count = placedTier3;
    cityTier3.instanceMatrix.needsUpdate = true;
    if (cityTier3.instanceColor) cityTier3.instanceColor.needsUpdate = true;
    cityTier3.computeBoundingSphere();

    lobbyCeil.count = placedL1Ceils;
    lobbyCeil.instanceMatrix.needsUpdate = true;
    lobbyCeil.computeBoundingSphere();

    mlFloorMesh.count = mlFloorCount;
    mlWallMesh.count = mlWallCount;
    mlConcreteMesh.count = mlConcCount;
    mlRampMesh.count = mlRampCount;
    mlRailMesh.count = mlRailCount;
    mlGlowMesh.count = mlGlowCount;
    for (const mm of mlMeshes) {
      mm.instanceMatrix.needsUpdate = true;
      mm.computeBoundingSphere();
    }

    for (const lp of lobbyParts) {
      lp.count = placedBuildings;
      lp.instanceMatrix.needsUpdate = true;
      lp.computeBoundingSphere();
    }
  };

  rebuildCitySkyline();
  group.add(
    roadSegMesh,
    intersectionMesh,
    sidewalkMesh,
    lampPoleMesh,
    lampArmMesh,
    lampHeadMesh,
    cityMesh,
    cityTier2,
    cityTier3,
    lobbyCeil,
    ...mlMeshes,
    ...lobbyParts
  );
  disposables.push(
    roadTex,
    intersectionTex,
    asphaltSideMat,
    roadTopMat,
    intersectionTopMat,
    sidewalkMat,
    lampMetalMat,
    lampHeadMat,
    roadBoxGeo,
    interBoxGeo,
    sidewalkGeo,
    lampPoleGeo,
    lampArmGeo,
    lampHeadGeo,
    cityUpperGeo,
    unitBoxGeo,
    lobbyWallGeo,
    lobbyFloorGeo,
    lobbyCeilGeo,
    lobbyFoundGeo,
    lobbyGlowGeo,
    lobbyWallMat,
    lobbyFloorMat,
    stairRampMat,
    railAccentMat,
    lobbyGlowMat
  );

  // 5. Continent-specific Forests, Log Cabins, Houses, Barns, Windmills, Rocks & Icebergs
  let activePropsRig: ContinentPropsRig = buildContinentProps('north_america', isSoftwareGl);
  group.add(activePropsRig.group);

  // 6. Enterable Scenic Coastal Lighthouse on Emerald Bay point (hollow lower shaft + doorway)
  const lhX = -4350;
  const lhZ = -3550;
  const lighthouse = new THREE.Group();
  const lhWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.7, side: THREE.DoubleSide });
  const lhBase = new THREE.Mesh(new THREE.CylinderGeometry(5, 7, 28, 12, 1, true, Math.PI * 0.14, Math.PI * 1.72), lhWhiteMat);
  lhBase.position.y = 14;
  const lhFloor = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 8.2, 5.2, 12), concreteMat);
  lhFloor.position.y = -2.5;
  const lhCoreLight = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 26, 8), new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));
  lhCoreLight.position.y = 13;
  const lhStripe = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.2, 6, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65, side: THREE.DoubleSide }));
  lhStripe.position.y = 18;
  const lhCap = new THREE.Mesh(new THREE.ConeGeometry(6, 6, 12), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 }));
  lhCap.position.y = 33;
  const lhLight = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTex, color: 0xfff3b0, transparent: true, depthWrite: false })
  );
  lhLight.position.y = 29;
  lhLight.scale.set(22, 22, 1);
  nightLightSprites.push(lhLight);
  lighthouse.add(lhBase, lhFloor, lhCoreLight, lhStripe, lhCap, lhLight);
  const lhY = Math.max(8, getSurfaceHeight(lhX, lhZ));
  lighthouse.position.set(lhX, lhY, lhZ);
  group.add(lighthouse);
  for (let s = 1; s < 6; s++) {
    const ang = (s / 6) * Math.PI * 2;
    addBoxCollider('city', lhX + Math.cos(ang) * 6.4, lhZ + Math.sin(ang) * 6.4, lhY - 2, lhY + 30, 1.5, 5.8, -ang, 'Coastal Lighthouse');
  }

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
    lampHeadMat.emissiveIntensity = isNight ? 2.4 : 0.15;
    for (let i = 0; i < activePropsRig.windmillBlades.length; i++) {
      activePropsRig.windmillBlades[i].rotation.z = elapsed * (0.9 + (i % 3) * 0.18) + i;
    }

    for (let i = 0; i < nightLightSprites.length; i++) {
      const mat = nightLightSprites[i].material as THREE.SpriteMaterial;
      mat.opacity = isNight ? 0.95 : 0.42;
    }
    const apOpacity = isNight ? 0.95 : 0.42;
    for (let i = 0; i < airportLightMats.length; i++) {
      airportLightMats[i].opacity = apOpacity;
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
  let loadedContinentId: ContinentId = 'north_america';

  const applyContinentTheme = (continent: ContinentDef) => {
    if (continent.id !== loadedContinentId) {
      loadedContinentId = continent.id;
      applyActiveContinentAirports(continent.id);
      applyActiveContinentBases(continent.id);
      syncBaseFlattenZones();
      rebuildTerrainGeometry(continent.id);
      rebuildAirports();
      rebuildCitySkyline();
      const newLhY = Math.max(8, getSurfaceHeight(lhX, lhZ));
      lighthouse.position.y = newLhY;
      for (let s = 1; s < 6; s++) {
        const ang = (s / 6) * Math.PI * 2;
        addBoxCollider('city', lhX + Math.cos(ang) * 6.4, lhZ + Math.sin(ang) * 6.4, newLhY - 2, newLhY + 30, 1.5, 5.8, -ang, 'Coastal Lighthouse');
      }
    }
    terrainMat.color.set('#ffffff');
    cityEmissiveMat.color.setHex(getContinentCityTint(continent.id));

    group.remove(activePropsRig.group);
    activePropsRig.dispose();
    activePropsRig = buildContinentProps(continent.id, isSoftwareGl);
    group.add(activePropsRig.group);

    group.remove(activeLandmarkRig.group);
    activeLandmarkRig.dispose();
    activeLandmarkRig = buildContinentLandmarks(continent.id);
    group.add(activeLandmarkRig.group);
  };

  const getLandmarks = () => activeLandmarkRig.landmarks;

  const dispose = () => {
    activePropsRig.dispose();
    activeLandmarkRig.dispose();
    for (const d of airportDisposables) d.dispose();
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
