import * as THREE from 'three';
import type { Faction } from './combatTypes';
import { WATER_LEVEL } from './worldData';
import { addBoxCollider, addCylCollider, getSurfaceHeight } from './collision';
import { createRunwayTexture } from './textures';

export interface BaseRunwayOpts {
  headingDeg: number;
  length: number;
  width: number;
  offsetX: number;
  isIsland?: boolean;
}

let cachedBaseRunwayTex: THREE.CanvasTexture | null = null;
function getBaseRunwayTexture(): THREE.CanvasTexture {
  if (!cachedBaseRunwayTex) {
    cachedBaseRunwayTex = createRunwayTexture(4, '36', '18');
  }
  return cachedBaseRunwayTex;
}

export interface MilitaryBaseRig {
  group: THREE.Group;
  runwayGroup: THREE.Group;
  radarDish: THREE.Group;
  turretPivot: THREE.Group;
  flagMesh: THREE.Mesh;
  beaconLight: THREE.Mesh;
  crateGlow: THREE.Mesh;
  turretWorldPos: THREE.Vector3;
  turretCooldown: number;
  setOwnerVisual: (owner: Faction | 'neutral') => void;
  dispose: () => void;
}

/**
 * Builds a fortified 3D Military Base compound grounded flush on terrain:
 * - Hollow enterable Command Bunker HQ with front & back blast doorways, interior console & light
 * - Reinforced perimeter walls with wide gates
 * - Watchtower + glowing faction flag banner
 * - Fuel tanks + illuminated weapon/gear supply crates
 * - Automated anti-air / base defense turret that flips sides when captured!
 * - Attached tactical asphalt runway with embankment, connecting taxiway & glowing edge/threshold lights!
 */
export function buildMilitaryBase(
  x: number,
  z: number,
  initialOwner: Faction | 'neutral',
  tier = 0,
  baseIdx = 0,
  runwayOpts?: BaseRunwayOpts
): MilitaryBaseRig {
  const group = new THREE.Group();
  const rwCfg: BaseRunwayOpts = runwayOpts ?? {
    headingDeg: 0,
    length: 420,
    width: 34,
    offsetX: 112,
    isIsland: false,
  };
  const rwRad = (rwCfg.headingDeg * Math.PI) / 180;
  const rwCos = Math.cos(rwRad);
  const rwSin = Math.sin(rwRad);
  const sampleWorldY = (lx: number, lz: number) =>
    getSurfaceHeight(x + lx * rwCos - lz * rwSin, z + lx * rwSin + lz * rwCos);
  const centerY = getSurfaceHeight(x, z);
  const deckMinSampleX = -92;
  const deckMaxSampleX = rwCfg.offsetX + rwCfg.width * 0.5 + 34;
  const deckHalfSampleL = rwCfg.length * 0.5 + 26;
  const maxCornerY = Math.max(
    centerY,
    sampleWorldY(deckMinSampleX, -deckHalfSampleL),
    sampleWorldY(deckMinSampleX, deckHalfSampleL),
    sampleWorldY(deckMaxSampleX, -deckHalfSampleL),
    sampleWorldY(deckMaxSampleX, deckHalfSampleL),
    sampleWorldY(rwCfg.offsetX, 0),
    sampleWorldY(rwCfg.offsetX, rwCfg.length * 0.48),
    sampleWorldY(rwCfg.offsetX, -rwCfg.length * 0.48)
  );
  // Keep entire deck cleanly above every corner of the flat terrain plateau so zero grass or hills ever clip through
  const groundY = Math.max(WATER_LEVEL + 0.5, maxCornerY) + 0.24;
  group.position.set(x, groundY, z);
  const bScale = tier >= 4 ? 1.18 : tier >= 2 ? 1.08 : 1;
  group.scale.setScalar(bScale);
  const isOuterRunway = Boolean(rwCfg.isIsland || tier >= 4);

  // Helper to convert runwayGroup local (lx, lz) into world (wx, wz)
  const localToWorldXZ = (lx: number, lz: number): [number, number] => [
    x + lx * rwCos - lz * rwSin,
    z + lx * rwSin + lz * rwCos,
  ];

  // Solid compound foundation pad, courtyard floor, and hollow Command Bunker floor
  addBoxCollider('base', x, z, groundY - 28.06 * bScale, groundY - 0.06 * bScale, 82 * bScale, 82 * bScale, 0, 'Base Foundation', baseIdx, { isFloorSlab: true });
  addBoxCollider('base', x, z, groundY - 0.16 * bScale, groundY + 0.08 * bScale, 76 * bScale, 76 * bScale, 0, 'Base Floor', baseIdx, { isFloorSlab: true });
  addBoxCollider('base', x, z, groundY - 0.2 * bScale, groundY + 0.3 * bScale, 24 * bScale, 18 * bScale, 0, 'Bunker Floor', baseIdx, { isFloorSlab: true });

  // Hollow Command Bunker colliders (24 x 18, wall thickness 1.2, open 6m front & back doorways along ±Z)
  const wT = 1.2 * bScale;
  const bunkerMaxY = groundY + 10.6 * bScale;
  const wallMinY = groundY - 64;
  // Left & Right side walls
  addBoxCollider('base', x - 11.4 * bScale, z, wallMinY, bunkerMaxY, wT, 18 * bScale, 0, 'Bunker Wall', baseIdx);
  addBoxCollider('base', x + 11.4 * bScale, z, wallMinY, bunkerMaxY, wT, 18 * bScale, 0, 'Bunker Wall', baseIdx);
  // Front & Back split walls (leaving 6m central doorway gap x in [-3, +3])
  for (const sz of [-1, 1]) {
    const wz = z + sz * 8.4 * bScale;
    addBoxCollider('base', x - 7.5 * bScale, wz, wallMinY, bunkerMaxY, 9 * bScale, wT, 0, 'Bunker Wall', baseIdx);
    addBoxCollider('base', x + 7.5 * bScale, wz, wallMinY, bunkerMaxY, 9 * bScale, wT, 0, 'Bunker Wall', baseIdx);
  }
  // Roof ceiling slab so planes/soldiers above stand on roof
  addBoxCollider('base', x, z, groundY + 8.8 * bScale, groundY + 10.8 * bScale, 26 * bScale, 20 * bScale, 0, 'Bunker Roof', baseIdx);
  // Watchtower, fuel tanks, crates, turret, perimeter walls
  addCylCollider('base', x - 22 * bScale, z - 16 * bScale, wallMinY, groundY + 22 * bScale, 4.4 * bScale, 'Watchtower', baseIdx);
  addBoxCollider('base', x + 22 * bScale, z - 10.5 * bScale, wallMinY, groundY + 8.5 * bScale, 12.5 * bScale, 19.5 * bScale, 0, 'Fuel Tanks', baseIdx);
  addBoxCollider('base', x + 22.4 * bScale, z + 18.2 * bScale, wallMinY, groundY + 3.4 * bScale, 11.2 * bScale, 6.2 * bScale, 0, 'Supply Crates', baseIdx);
  addCylCollider('base', x - 14 * bScale, z + 20 * bScale, wallMinY, groundY + 5.8 * bScale, 4.2 * bScale, 'Defense Turret', baseIdx);
  const wallCorners: Array<[number, number, number]> = [
    [28, 28, Math.PI / 4],
    [-28, 28, -Math.PI / 4],
    [28, -28, -Math.PI / 4],
    [-28, -28, Math.PI / 4],
  ];
  for (const [cx, cz, ry] of wallCorners) {
    addBoxCollider('base', x + cx * bScale, z + cz * bScale, wallMinY, groundY + 4.8 * bScale, 26 * bScale, 2.8 * bScale, ry, 'Base Wall', baseIdx);
  }

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const concreteMat = track(new THREE.MeshStandardMaterial({ color: 0x7b838e, roughness: 0.9, metalness: 0.05 }));
  const apronMat = track(new THREE.MeshStandardMaterial({ color: 0x4b535e, roughness: 0.92, metalness: 0.04 }));
  const curbMat = track(new THREE.MeshStandardMaterial({ color: 0x949ca8, roughness: 0.88, metalness: 0.06 }));
  const floorMat = track(new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.94, metalness: 0.06 }));
  const darkMetalMat = track(new THREE.MeshStandardMaterial({ color: 0x2a313b, roughness: 0.45, metalness: 0.72 }));
  const camoMat = track(new THREE.MeshStandardMaterial({ color: 0x4b5544, roughness: 0.82, metalness: 0.12 }));
  const crateMat = track(new THREE.MeshStandardMaterial({ color: 0x5c5340, roughness: 0.78, metalness: 0.2 }));
  const paintYellowMat = track(new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
  const paintWhiteMat = track(new THREE.MeshBasicMaterial({ color: 0xf1f5f9 }));

  const initHex = initialOwner === 'ally' ? 0x38bdf8 : initialOwner === 'enemy' ? 0xef4444 : 0xfbbf24;
  const flagMat = track(new THREE.MeshStandardMaterial({ color: initHex, emissive: initHex, emissiveIntensity: 0.35, side: THREE.DoubleSide }));
  const beaconMat = track(new THREE.MeshBasicMaterial({ color: initHex }));
  const crateGlowMat = track(new THREE.MeshBasicMaterial({ color: initHex, transparent: true, opacity: 0.45 }));

  // Clean square courtyard concrete slab inside the perimeter walls (deeply grounded)
  const pad = new THREE.Mesh(track(new THREE.BoxGeometry(82, 28, 82)), curbMat);
  pad.position.y = -14.06;
  pad.receiveShadow = true;
  group.add(pad);
  const courtyard = new THREE.Mesh(track(new THREE.BoxGeometry(76, 0.24, 76)), apronMat);
  courtyard.position.y = -0.04;
  courtyard.receiveShadow = true;
  group.add(courtyard);

  // Enterable Hollow Command Bunker HQ (24 x 9 x 18, open front & back blast doors)
  const bFloor = new THREE.Mesh(track(new THREE.BoxGeometry(24, 0.3, 18)), floorMat);
  bFloor.position.set(0, 0.15, 0);
  bFloor.receiveShadow = true;
  group.add(bFloor);

  const sideGeo = track(new THREE.BoxGeometry(1.2, 9, 18));
  const leftWall = new THREE.Mesh(sideGeo, concreteMat);
  leftWall.position.set(-11.4, 4.5, 0);
  leftWall.castShadow = false;
  leftWall.receiveShadow = true;
  const rightWall = new THREE.Mesh(sideGeo, concreteMat);
  rightWall.position.set(11.4, 4.5, 0);
  rightWall.castShadow = false;
  rightWall.receiveShadow = true;
  group.add(leftWall, rightWall);

  const endPanelGeo = track(new THREE.BoxGeometry(9, 9, 1.2));
  const lintelGeo = track(new THREE.BoxGeometry(6.2, 3.6, 1.2));
  for (const sz of [-1, 1]) {
    const wz = sz * 8.4;
    const pL = new THREE.Mesh(endPanelGeo, concreteMat);
    pL.position.set(-7.5, 4.5, wz);
    pL.castShadow = false;
    const pR = new THREE.Mesh(endPanelGeo, concreteMat);
    pR.position.set(7.5, 4.5, wz);
    pR.castShadow = false;
    const lintel = new THREE.Mesh(lintelGeo, concreteMat);
    lintel.position.set(0, 7.2, wz);
    group.add(pL, pR, lintel);
  }

  // Interior tactical desk + warm ceiling strip light
  const desk = new THREE.Mesh(track(new THREE.BoxGeometry(5.5, 1.15, 2.2)), darkMetalMat);
  desk.position.set(-6.5, 0.65, 0);
  const screen = new THREE.Mesh(track(new THREE.BoxGeometry(3.4, 0.9, 0.25)), track(new THREE.MeshBasicMaterial({ color: initHex })));
  screen.position.set(-6.5, 1.65, -0.6);
  const ceilLight = new THREE.Mesh(track(new THREE.BoxGeometry(10, 0.22, 1.4)), track(new THREE.MeshBasicMaterial({ color: 0xfef3c7 })));
  ceilLight.position.set(0, 8.75, 0);
  group.add(desk, screen, ceilLight);

  const bunkerRoof = new THREE.Mesh(track(new THREE.BoxGeometry(26, 1.5, 20)), camoMat);
  bunkerRoof.position.set(0, 9.6, 0);
  bunkerRoof.castShadow = false;
  group.add(bunkerRoof);

  // Rotating Radar Dish on Bunker Roof
  const radarDish = new THREE.Group();
  radarDish.position.set(6, 11.2, 0);
  const mast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.6, 0.9, 5, 8)), darkMetalMat);
  mast.position.y = 2;
  radarDish.add(mast);
  const dish = new THREE.Mesh(track(new THREE.BoxGeometry(10, 2.8, 0.8)), darkMetalMat);
  dish.position.set(0, 5, 0);
  dish.rotation.x = -0.22;
  radarDish.add(dish);
  const beaconLight = new THREE.Mesh(track(new THREE.SphereGeometry(1.1, 8, 8)), beaconMat);
  beaconLight.position.set(0, 7.2, 0);
  radarDish.add(beaconLight);
  group.add(radarDish);

  // Watchtower + Faction Flag Banner
  const towerLegs = new THREE.Mesh(track(new THREE.CylinderGeometry(2.8, 4.2, 18, 6)), darkMetalMat);
  towerLegs.position.set(-22, 9, -16);
  group.add(towerLegs);
  const cab = new THREE.Mesh(track(new THREE.BoxGeometry(7, 4.2, 7)), camoMat);
  cab.position.set(-22, 19.5, -16);
  group.add(cab);

  const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.28, 13, 6)), darkMetalMat);
  pole.position.set(-22, 26, -16);
  group.add(pole);
  const flagMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(8.5, 4.8)), flagMat);
  flagMesh.position.set(-17.8, 29.8, -16);
  group.add(flagMesh);

  // Fuel Depot Tanks
  for (let i = 0; i < 2; i++) {
    const tank = new THREE.Mesh(track(new THREE.CylinderGeometry(4.2, 4.2, 12, 12)), camoMat);
    tank.rotation.z = Math.PI / 2;
    tank.position.set(22, 4.2, -16 + i * 11);
    tank.castShadow = false;
    group.add(tank);
  }

  // Supply & Gear Upgrade Crates (glows with owning faction color)
  const crateStack = new THREE.Group();
  crateStack.position.set(20, 0, 18);
  const c1 = new THREE.Mesh(track(new THREE.BoxGeometry(4.5, 3, 4.5)), crateMat);
  c1.position.set(0, 1.5, 0);
  const c2 = new THREE.Mesh(track(new THREE.BoxGeometry(3.8, 2.5, 3.8)), crateMat);
  c2.position.set(5.2, 1.25, 0.5);
  const crateGlow = new THREE.Mesh(track(new THREE.BoxGeometry(11.5, 4.5, 6.8)), crateGlowMat);
  crateGlow.position.set(2.4, 2.25, 0.2);
  crateStack.add(c1, c2, crateGlow);
  group.add(crateStack);

  // Fortified Perimeter Wall Segments with wide open entry gates (North/South/East/West)
  const wallGeo = track(new THREE.BoxGeometry(26, 4.6, 2.4));
  const corners: Array<[number, number, number]> = [
    [28, 28, Math.PI / 4],
    [-28, 28, -Math.PI / 4],
    [28, -28, -Math.PI / 4],
    [-28, -28, Math.PI / 4],
  ];
  for (const [cx, cz, ry] of corners) {
    const w = new THREE.Mesh(wallGeo, concreteMat);
    w.position.set(cx, 2.3, cz);
    w.rotation.y = ry;
    w.castShadow = false;
    w.receiveShadow = true;
    group.add(w);
  }

  // Automated Base Defense / Anti-Air Turret (flips teams when captured!)
  const turretBase = new THREE.Mesh(track(new THREE.CylinderGeometry(3.2, 4.2, 3.2, 10)), concreteMat);
  turretBase.position.set(-14, 1.6, 20);
  group.add(turretBase);

  const turretPivot = new THREE.Group();
  turretPivot.position.set(-14, 3.8, 20);
  const turretHead = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 2.6, 4.8)), darkMetalMat);
  turretHead.position.y = 1.2;
  turretPivot.add(turretHead);
  for (const s of [-0.9, 0.9]) {
    const barrel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.34, 6.8, 8)), darkMetalMat);
    barrel.rotation.x = Math.PI / 2 - 0.25;
    barrel.position.set(s, 1.8, -3.2);
    turretPivot.add(barrel);
  }
  group.add(turretPivot);

  // Clean Unified Flat Concrete Airbase Deck + Runway, Taxiway, Helipad & Markings
  const runwayGroup = new THREE.Group();
  runwayGroup.position.set(x, groundY, z);
  runwayGroup.rotation.y = -rwRad;

  const deckMinX = -78;
  const deckMaxX = rwCfg.offsetX + rwCfg.width * 0.5 + 34;
  const deckW = deckMaxX - deckMinX;
  const deckCX = (deckMinX + deckMaxX) * 0.5;
  const deckL = rwCfg.length + 52;

  // Deep 64m retaining concrete terrace under entire compound + runway so zero gaps appear on any hillside
  const deckSlab = new THREE.Mesh(track(new THREE.BoxGeometry(deckW, 64, deckL)), curbMat);
  deckSlab.position.set(deckCX, -32.12, 0);
  deckSlab.receiveShadow = true;
  runwayGroup.add(deckSlab);
  // Stepped outer retaining skirt meeting surrounding ground cleanly
  const skirt = new THREE.Mesh(track(new THREE.BoxGeometry(deckW + 28, 42, deckL + 28)), concreteMat);
  skirt.position.set(deckCX, -23.6, 0);
  skirt.receiveShadow = true;
  runwayGroup.add(skirt);

  // Solid colliders for the entire base floor slab and outer retaining wall underneath the floor
  const [deckWX, deckWZ] = localToWorldXZ(deckCX, 0);
  addBoxCollider('base', deckWX, deckWZ, groundY - 64.12, groundY - 0.12, deckW, deckL, -rwRad, 'Base Floor', baseIdx, {
    isFloorSlab: true,
    solidInExplore: isOuterRunway,
  });
  addBoxCollider('base', deckWX, deckWZ, groundY - 64.12, groundY - 2.6, deckW + 28, deckL + 28, -rwRad, 'Base Retaining Wall', baseIdx, {
    isFloorSlab: true,
    solidInExplore: isOuterRunway,
  });

  // Clean compacted concrete/gravel apron surface inside the base curb (no grass bleeding across the deck)
  const shoulderMat = track(
    new THREE.MeshStandardMaterial({
      color: rwCfg.isIsland ? 0x6b7c86 : 0x687075,
      roughness: 0.94,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const shoulder = new THREE.Mesh(track(new THREE.PlaneGeometry(deckW - 8, deckL - 8).rotateX(-Math.PI / 2)), shoulderMat);
  shoulder.position.set(deckCX, -0.09, 0);
  shoulder.receiveShadow = true;
  runwayGroup.add(shoulder);

  // Asphalt Runway Surface
  const rwGeo = track(new THREE.PlaneGeometry(rwCfg.width, rwCfg.length));
  rwGeo.rotateX(-Math.PI / 2);
  const rwMat = track(
    new THREE.MeshStandardMaterial({
      map: getBaseRunwayTexture(),
      roughness: 0.86,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const rwMesh = new THREE.Mesh(rwGeo, rwMat);
  rwMesh.position.set(rwCfg.offsetX, 0.16, 0);
  rwMesh.receiveShadow = true;
  runwayGroup.add(rwMesh);
  const [rwWX, rwWZ] = localToWorldXZ(rwCfg.offsetX, 0);
  addBoxCollider('base', rwWX, rwWZ, groundY - 0.5, groundY + 0.16, rwCfg.width, rwCfg.length, -rwRad, 'Runway Surface', baseIdx, {
    isFloorSlab: true,
    solidInExplore: isOuterRunway,
  });

  // Clean paved taxiway apron linking base courtyard smoothly to runway centerline
  const taxiStart = 38;
  const taxiEnd = rwCfg.offsetX - rwCfg.width * 0.5 + 1;
  const taxiLen = Math.max(24, taxiEnd - taxiStart);
  const taxi = new THREE.Mesh(track(new THREE.BoxGeometry(taxiLen, 0.22, 34)), apronMat);
  taxi.position.set(taxiStart + taxiLen * 0.5, -0.02, 0);
  taxi.receiveShadow = true;
  runwayGroup.add(taxi);
  const [taxiWX, taxiWZ] = localToWorldXZ(taxiStart + taxiLen * 0.5, 0);
  addBoxCollider('base', taxiWX, taxiWZ, groundY - 0.2, groundY + 0.09, taxiLen, 34, -rwRad, 'Taxiway Surface', baseIdx, {
    isFloorSlab: true,
    solidInExplore: isOuterRunway,
  });

  // Painted yellow taxiway centerline & apron safety stripes
  const taxiLine = new THREE.Mesh(track(new THREE.PlaneGeometry(taxiLen - 4, 0.75).rotateX(-Math.PI / 2)), paintYellowMat);
  taxiLine.position.set(taxiStart + taxiLen * 0.5, 0.13, 0);
  runwayGroup.add(taxiLine);

  // Crisp concrete parking apron & painted 'H' Helipad north of the taxiway beside the compound
  const heliApron = new THREE.Mesh(track(new THREE.BoxGeometry(46, 0.22, 46)), apronMat);
  heliApron.position.set(22, -0.02, -76);
  heliApron.receiveShadow = true;
  runwayGroup.add(heliApron);
  const [heliWX, heliWZ] = localToWorldXZ(22, -76);
  addBoxCollider('base', heliWX, heliWZ, groundY - 0.2, groundY + 0.09, 46, 46, -rwRad, 'Helipad Surface', baseIdx, {
    isFloorSlab: true,
    solidInExplore: isOuterRunway,
  });
  const heliRing = new THREE.Mesh(track(new THREE.RingGeometry(13.5, 15.2, 24).rotateX(-Math.PI / 2)), paintWhiteMat);
  heliRing.position.set(22, 0.13, -76);
  runwayGroup.add(heliRing);
  const hBarL = new THREE.Mesh(track(new THREE.PlaneGeometry(2.1, 13).rotateX(-Math.PI / 2)), paintYellowMat);
  hBarL.position.set(17, 0.13, -76);
  const hBarR = new THREE.Mesh(track(new THREE.PlaneGeometry(2.1, 13).rotateX(-Math.PI / 2)), paintYellowMat);
  hBarR.position.set(27, 0.13, -76);
  const hBarM = new THREE.Mesh(track(new THREE.PlaneGeometry(10, 2.1).rotateX(-Math.PI / 2)), paintYellowMat);
  hBarM.position.set(22, 0.13, -76);
  runwayGroup.add(hBarL, hBarR, hBarM);

  // Glowing Runway Edge Lights & Green/Amber Threshold Bars
  const edgeLightGeo = track(new THREE.BoxGeometry(1.1, 1.35, 1.1));
  const whiteLightMat = track(new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));
  const amberLightMat = track(new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
  const greenLightMat = track(new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  const rwSteps = 10;
  for (let s = 0; s <= rwSteps; s++) {
    const lz = -rwCfg.length * 0.48 + (s / rwSteps) * (rwCfg.length * 0.96);
    const lMat = s === 0 || s === rwSteps ? greenLightMat : s === 1 || s === rwSteps - 1 ? amberLightMat : whiteLightMat;
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(edgeLightGeo, lMat);
      post.position.set(rwCfg.offsetX + side * (rwCfg.width * 0.5 + 2.4), 0.72, lz);
      runwayGroup.add(post);
    }
  }
  // Faction-tinted runway approach end marker bars
  const endBarGeo = track(new THREE.BoxGeometry(rwCfg.width + 6, 0.9, 1.8));
  const endBarMat = track(new THREE.MeshBasicMaterial({ color: initHex }));
  for (const sz of [-1, 1]) {
    const bar = new THREE.Mesh(endBarGeo, endBarMat);
    bar.position.set(rwCfg.offsetX, 0.55, sz * (rwCfg.length * 0.5 + 4.5));
    runwayGroup.add(bar);
  }

  // On island bases, add a deep coastal concrete seawall frame anchored into the seafloor
  if (rwCfg.isIsland) {
    const seaWallGeo = track(new THREE.BoxGeometry(deckW + 22, 48, deckL + 22));
    const seaWall = new THREE.Mesh(seaWallGeo, track(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9, metalness: 0.08 })));
    seaWall.position.set(deckCX, -24.35, 0);
    runwayGroup.add(seaWall);
    addBoxCollider('base', deckWX, deckWZ, groundY - 64.12, groundY - 0.35, deckW + 22, deckL + 22, -rwRad, 'Base Seawall', baseIdx, {
      isFloorSlab: true,
      solidInExplore: isOuterRunway,
    });
  }

  // Fortified Walkable Military Trench Network along the open west flank of the base deck
  const dirtMat = track(new THREE.MeshStandardMaterial({ color: 0x544535, roughness: 0.97, metalness: 0.02 }));
  const sandbagMat = track(new THREE.MeshStandardMaterial({ color: 0x8f8262, roughness: 0.94, metalness: 0.02 }));
  const timberMat = track(new THREE.MeshStandardMaterial({ color: 0x4a3827, roughness: 0.9, metalness: 0.05 }));
  const tinRoofMat = track(new THREE.MeshStandardMaterial({ color: 0x475058, roughness: 0.65, metalness: 0.45 }));
  const wireMat = track(new THREE.MeshStandardMaterial({ color: 0x3f444a, roughness: 0.55, metalness: 0.72 }));
  const lanternMat = track(new THREE.MeshBasicMaterial({ color: 0xfcd34d }));

  const addTrenchCollider = (lx: number, lz: number, w: number, d: number, maxH: number) => {
    const wx = x + lx * rwCos - lz * rwSin;
    const wz = z + lx * rwSin + lz * rwCos;
    addBoxCollider('base', wx, wz, groundY - 2, groundY + maxH, w, d, -rwRad, 'Trench Wall', baseIdx);
  };

  const trenchCenterX = -59;
  const bayHalfW = 2.4;
  const bermW = 2.8;
  const bagGeo = track(new THREE.BoxGeometry(1.15, 0.52, 2.1));
  const postGeo = track(new THREE.BoxGeometry(0.28, 1.9, 0.28));
  const duckGeo = track(new THREE.BoxGeometry(3.2, 0.14, 1.1));
  const stakeGeo = track(new THREE.CylinderGeometry(0.08, 0.1, 1.65, 5));
  const wireStrandGeo = track(new THREE.BoxGeometry(0.12, 0.12, 6.6));

  const bagMatrices: THREE.Matrix4[] = [];
  const postMatrices: THREE.Matrix4[] = [];
  const duckMatrices: THREE.Matrix4[] = [];
  const stakeMatrices: THREE.Matrix4[] = [];
  const strandMatrices: THREE.Matrix4[] = [];
  const _tMat = new THREE.Matrix4();
  const _tPos = new THREE.Vector3();
  const _tQuat = new THREE.Quaternion();
  const _tEuler = new THREE.Euler();
  const _tScale = new THREE.Vector3(1, 1, 1);
  const pushInst = (list: THREE.Matrix4[], px: number, py: number, pz: number, rx = 0, ry = 0, rz = 0) => {
    _tPos.set(px, py, pz);
    _tEuler.set(rx, ry, rz);
    _tQuat.setFromEuler(_tEuler);
    _tMat.compose(_tPos, _tQuat, _tScale);
    list.push(_tMat.clone());
  };

  const buildTrenchBay = (zStart: number, zEnd: number, bayX: number) => {
    const len = Math.abs(zEnd - zStart);
    const zMid = (zStart + zEnd) * 0.5;

    // Outer & inner sloped earthen berms leaving a wide walkable interior channel
    for (const side of [-1, 1]) {
      const bx = bayX + side * (bayHalfW + bermW * 0.5);
      const berm = new THREE.Mesh(track(new THREE.BoxGeometry(bermW, 1.45, len)), dirtMat);
      berm.position.set(bx, 0.62, zMid);
      berm.castShadow = false;
      berm.receiveShadow = true;
      runwayGroup.add(berm);

      // Timber plank retaining siding facing the inside of the trench
      const wall = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 1.38, len - 0.6)), timberMat);
      wall.position.set(bayX + side * (bayHalfW + 0.12), 0.64, zMid);
      wall.receiveShadow = true;
      runwayGroup.add(wall);

      // Stacked sandbag parapet along outer firing edge (and low cover edge on base side)
      const bagStep = 2.55;
      const bagCount = Math.floor(len / bagStep);
      for (let i = 0; i < bagCount; i++) {
        const bz = zStart + 1.4 + i * bagStep;
        const skipTop = side === -1 && i % 4 === 2;
        pushInst(bagMatrices, bayX + side * (bayHalfW + 0.95), 1.56, bz);
        if (!skipTop && side === -1) {
          pushInst(
            bagMatrices,
            bayX + side * (bayHalfW + 1.05),
            2.02,
            bz + 0.25,
            0,
            (i % 2 === 0 ? 1 : -1) * 0.08,
            0
          );
        }
      }

      // Vertical timber bracing posts along inner channel wall
      const postCount = Math.floor(len / 6);
      for (let p = 0; p <= postCount; p++) {
        const pz = zStart + 0.6 + p * 6;
        if (pz > zEnd - 0.4) break;
        pushInst(postMatrices, bayX + side * (bayHalfW + 0.14), 0.9, pz);
      }

      // Solid rotated wall collider (waist-to-chest height cover so players walk freely inside the bay!)
      addTrenchCollider(bx, zMid, bermW, len, side === -1 ? 2.15 : 1.75);
    }

    // Wooden duckboard plank walkway lining the trench floor
    const duckCount = Math.floor(len / 2.2);
    for (let d = 0; d < duckCount; d++) {
      const dz = zStart + 1.1 + d * 2.2;
      pushInst(duckMatrices, bayX, 0.02, dz);
    }

    // Ammunition crates & tactical gear tucked beside firing line
    for (const cz of [zStart + 7, zEnd - 7]) {
      const aCrate = new THREE.Mesh(track(new THREE.BoxGeometry(1.4, 0.85, 2.0)), crateMat);
      aCrate.position.set(bayX - bayHalfW + 0.85, 0.48, cz);
      runwayGroup.add(aCrate);
    }

    // Coiled barbed-wire stake barrier running parallel outside the enemy-facing parapet
    for (let wz = zStart + 1; wz <= zEnd - 1; wz += 6.5) {
      for (const tilt of [-0.45, 0.45]) {
        pushInst(stakeMatrices, bayX - 8.6, 0.72, wz, 0, 0, tilt);
      }
      pushInst(strandMatrices, bayX - 8.6, 1.05, wz + 3.2);
    }
  };

  // North & South fortified trench bays with a sheltered command entrance gap at center (z = -10..+10)
  buildTrenchBay(-76, -10, trenchCenterX);
  buildTrenchBay(10, 76, trenchCenterX);

  const flushInst = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    mats: THREE.Matrix4[],
    receiveShadow = false
  ) => {
    if (mats.length === 0) return;
    const im = new THREE.InstancedMesh(geo, mat, mats.length);
    for (let i = 0; i < mats.length; i++) im.setMatrixAt(i, mats[i]);
    im.instanceMatrix.needsUpdate = true;
    im.receiveShadow = receiveShadow;
    im.castShadow = false;
    runwayGroup.add(im);
  };
  flushInst(bagGeo, sandbagMat, bagMatrices, false);
  flushInst(postGeo, timberMat, postMatrices, false);
  flushInst(duckGeo, timberMat, duckMatrices, true);
  flushInst(stakeGeo, wireMat, stakeMatrices, false);
  flushInst(wireStrandGeo, wireMat, strandMatrices, false);

  // Two covered overhead dugout bunker roofs at the outer ends with timber support posts & warm amber lanterns
  const dugoutPostGeo = track(new THREE.BoxGeometry(0.42, 2.95, 0.42));
  for (const dz of [-68, 68]) {
    for (const px of [-3.6, 3.6]) {
      for (const pz of [-5.8, 5.8]) {
        const support = new THREE.Mesh(dugoutPostGeo, timberMat);
        support.position.set(trenchCenterX + px, 1.38, dz + pz);
        support.castShadow = false;
        runwayGroup.add(support);
      }
    }
    const roof = new THREE.Mesh(track(new THREE.BoxGeometry(8.6, 0.42, 13.5)), tinRoofMat);
    roof.position.set(trenchCenterX, 2.85, dz);
    roof.castShadow = false;
    runwayGroup.add(roof);
    const dirtTop = new THREE.Mesh(track(new THREE.BoxGeometry(8.2, 0.4, 12.8)), sandbagMat);
    dirtTop.position.set(trenchCenterX, 3.22, dz);
    runwayGroup.add(dirtTop);
    const lamp = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.3, 0.45)), lanternMat);
    lamp.position.set(trenchCenterX, 2.55, dz);
    runwayGroup.add(lamp);
  }

  // Forward sandbagged shield wall right across the center entry gap for tactical cover
  const entryShield = new THREE.Mesh(track(new THREE.BoxGeometry(2.0, 1.85, 11.0)), sandbagMat);
  entryShield.position.set(trenchCenterX - 5.2, 0.88, 0);
  entryShield.castShadow = false;
  runwayGroup.add(entryShield);
  addTrenchCollider(trenchCenterX - 5.2, 0, 2.0, 11.0, 1.9);

  // End sandbag caps on outer flanks of north & south ends (open inner doorways on base side)
  for (const ez of [-77, 77]) {
    const cap = new THREE.Mesh(track(new THREE.BoxGeometry(9.6, 1.7, 2.1)), sandbagMat);
    cap.position.set(trenchCenterX, 0.82, ez);
    cap.castShadow = false;
    runwayGroup.add(cap);
    addTrenchCollider(trenchCenterX, ez, 9.6, 2.1, 1.75);
  }

  const turretWorldPos = new THREE.Vector3(x - 14 * bScale, groundY + 5.5 * bScale, z + 20 * bScale);

  const setOwnerVisual = (owner: Faction | 'neutral') => {
    const hex = owner === 'ally' ? 0x38bdf8 : owner === 'enemy' ? 0xef4444 : 0xfbbf24;
    flagMat.color.setHex(hex);
    flagMat.emissive.setHex(hex);
    beaconMat.color.setHex(hex);
    crateGlowMat.color.setHex(hex);
    (screen.material as THREE.MeshBasicMaterial).color.setHex(hex);
    endBarMat.color.setHex(hex);
  };

  return {
    group,
    runwayGroup,
    radarDish,
    turretPivot,
    flagMesh,
    beaconLight,
    crateGlow,
    turretWorldPos,
    turretCooldown: 1.0,
    setOwnerVisual,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
