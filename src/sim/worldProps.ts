import * as THREE from 'three';
import type { ContinentId } from './continents';
import { WATER_LEVEL, fbm, getTerrainHeight, isNearAnyAirport, isNearAnyBaseRunway, setBuildingCrateSpots, type BuildingCrateSpot } from './worldData';
import { addBoxCollider, clearColliderGroup, getSurfaceHeight } from './collision';

export interface ContinentPropsRig {
  group: THREE.Group;
  windmillBlades: THREE.Object3D[];
  dispose: () => void;
}

interface BiomePalette {
  seabed: string;
  sand: string;
  lowland: string;
  farm: string;
  forest: string;
  highland: string;
  rock: string;
  darkRock: string;
  snow: string;
  cityTint: number;
  trunkHex: number;
  primaryTreeColors: string[];
  secondaryTreeColors: string[];
  primaryTreeShape: 'pine' | 'canopy' | 'palm' | 'acacia' | 'sakura';
  secondaryTreeShape: 'pine' | 'canopy' | 'palm' | 'acacia' | 'sakura' | 'ice';
  treeCount: number;
  cabinCount: number;
  houseCount: number;
  barnCount: number;
  rockCount: number;
  houseWallColors: number[];
  houseRoofColors: number[];
  barnWallHex: number;
  barnRoofHex: number;
  cabinWallHex: number;
  cabinRoofHex: number;
  hasWindmills: boolean;
  hasIcebergs: boolean;
  hasPolarDomes: boolean;
  hasPagodaRoofs: boolean;
}

const BIOME_PALETTES: Record<ContinentId, BiomePalette> = {
  north_america: {
    seabed: '#14334b',
    sand: '#ccb98f',
    lowland: '#4b6e3f',
    farm: '#7c8b45',
    forest: '#2b4d2e',
    highland: '#5b6c4a',
    rock: '#6c6f75',
    darkRock: '#434852',
    snow: '#f1f5f9',
    cityTint: 0xdbeafe,
    trunkHex: 0x4b3626,
    primaryTreeColors: ['#1f4627', '#2b5930', '#1d3b22', '#356337'],
    secondaryTreeColors: ['#d49a2a', '#c97e24', '#dfb63d', '#3e6e38'], // Golden autumn aspens!
    primaryTreeShape: 'pine',
    secondaryTreeShape: 'canopy',
    treeCount: 1550,
    cabinCount: 72,
    houseCount: 95,
    barnCount: 22,
    rockCount: 130,
    houseWallColors: [0xe2e8f0, 0xdbeafe, 0xfef3c7, 0xe5e7eb, 0xf1d4c4],
    houseRoofColors: [0x334155, 0x475569, 0x7c2d12, 0x1e293b],
    barnWallHex: 0x991b1b,
    barnRoofHex: 0x334155,
    cabinWallHex: 0x6b4226,
    cabinRoofHex: 0x3b2a1e,
    hasWindmills: true,
    hasIcebergs: false,
    hasPolarDomes: false,
    hasPagodaRoofs: false,
  },
  south_america: {
    seabed: '#0d363e',
    sand: '#bda97e',
    lowland: '#2c6b31',
    farm: '#4a7f34',
    forest: '#174823',
    highland: '#416840',
    rock: '#5e625c',
    darkRock: '#3b3f3c',
    snow: '#e6eff5',
    cityTint: 0xfde6cc,
    trunkHex: 0x4e3b2b,
    primaryTreeColors: ['#14532d', '#166534', '#1e6e3a', '#1b4e27'],
    secondaryTreeColors: ['#2e7d32', '#3f8f3b', '#1b5e20', '#4caf50'],
    primaryTreeShape: 'canopy',
    secondaryTreeShape: 'palm',
    treeCount: 1700,
    cabinCount: 58,
    houseCount: 82,
    barnCount: 16,
    rockCount: 110,
    houseWallColors: [0xfef3c7, 0xfed7aa, 0xfecaca, 0xbae6fd, 0xd9f99d],
    houseRoofColors: [0xb45309, 0x9a3412, 0x7c2d12, 0x475569],
    barnWallHex: 0x8d5524,
    barnRoofHex: 0x5c381f,
    cabinWallHex: 0x5c3c24,
    cabinRoofHex: 0x4b5535,
    hasWindmills: false,
    hasIcebergs: false,
    hasPolarDomes: false,
    hasPagodaRoofs: false,
  },
  europe: {
    seabed: '#0f2840',
    sand: '#b5b8b1',
    lowland: '#4c7542',
    farm: '#829448',
    forest: '#2b4736',
    highland: '#546652',
    rock: '#68707a',
    darkRock: '#3f4752',
    snow: '#eef4fa',
    cityTint: 0xe2e8f0,
    trunkHex: 0x4a3829,
    primaryTreeColors: ['#223f2c', '#2c4f37', '#1e3727', '#335941'],
    secondaryTreeColors: ['#3f6a38', '#4f7a3e', '#657d3e', '#345832'],
    primaryTreeShape: 'pine',
    secondaryTreeShape: 'canopy',
    treeCount: 1500,
    cabinCount: 68,
    houseCount: 108,
    barnCount: 24,
    rockCount: 120,
    houseWallColors: [0xf1f5f9, 0xe7e5e4, 0xfde68a, 0xfecdd3, 0xd6d3d1],
    houseRoofColors: [0x9a3412, 0x334155, 0x1e293b, 0x7f1d1d],
    barnWallHex: 0x785a40,
    barnRoofHex: 0x334155,
    cabinWallHex: 0x6f4b2f,
    cabinRoofHex: 0x2f3640,
    hasWindmills: true,
    hasIcebergs: false,
    hasPolarDomes: false,
    hasPagodaRoofs: false,
  },
  africa: {
    seabed: '#123e54',
    sand: '#e5c17d',
    lowland: '#d9b168',
    farm: '#c89b54',
    forest: '#938547',
    highland: '#b87649',
    rock: '#945a3c',
    darkRock: '#623a29',
    snow: '#f8fafc',
    cityTint: 0xfde2c0,
    trunkHex: 0x5c422a,
    primaryTreeColors: ['#5f6e33', '#717d38', '#4e5d2c', '#7c823c'],
    secondaryTreeColors: ['#3d6b2f', '#4e7c38', '#2f5a27'],
    primaryTreeShape: 'acacia',
    secondaryTreeShape: 'palm',
    treeCount: 680,
    cabinCount: 38,
    houseCount: 92,
    barnCount: 14,
    rockCount: 180,
    houseWallColors: [0xe6c79c, 0xd9b382, 0xedd6b5, 0xc99c6b, 0xf2e2c8],
    houseRoofColors: [0xb58d5d, 0x9c7248, 0x805a39],
    barnWallHex: 0xb0895c,
    barnRoofHex: 0x7a5938,
    cabinWallHex: 0x7c5838,
    cabinRoofHex: 0x9e7a4f,
    hasWindmills: true,
    hasIcebergs: false,
    hasPolarDomes: false,
    hasPagodaRoofs: false,
  },
  asia: {
    seabed: '#103147',
    sand: '#c9bd98',
    lowland: '#4d7341',
    farm: '#6f8c46',
    forest: '#254a32',
    highland: '#4b6350',
    rock: '#63686f',
    darkRock: '#3d424a',
    snow: '#f3f7fb',
    cityTint: 0xd1fae5,
    trunkHex: 0x473428,
    primaryTreeColors: ['#f9a8d4', '#f472b6', '#fbcfe8', '#fce7f3'], // Sakura cherry blossoms!
    secondaryTreeColors: ['#1b4332', '#2d6a4f', '#1d4c37', '#265c3e'],
    primaryTreeShape: 'sakura',
    secondaryTreeShape: 'pine',
    treeCount: 1550,
    cabinCount: 62,
    houseCount: 98,
    barnCount: 18,
    rockCount: 165,
    houseWallColors: [0xf5f5f4, 0xe7e5e4, 0xfef3c7, 0xd6d3d1],
    houseRoofColors: [0x991b1b, 0x1e293b, 0x334155, 0x115e59],
    barnWallHex: 0x7c3f2c,
    barnRoofHex: 0x1e293b,
    cabinWallHex: 0x5f3d28,
    cabinRoofHex: 0x1f2937,
    hasWindmills: false,
    hasIcebergs: false,
    hasPolarDomes: false,
    hasPagodaRoofs: true,
  },
  oceania: {
    seabed: '#09526e',
    sand: '#ead5a2',
    lowland: '#c97b4b',
    farm: '#a3894c',
    forest: '#6b7a44',
    highland: '#a65336',
    rock: '#9a4028',
    darkRock: '#682a1b',
    snow: '#f8e6d8',
    cityTint: 0xe0f2fe,
    trunkHex: 0x8b7e6b, // pale eucalyptus bark
    primaryTreeColors: ['#5f7848', '#748a54', '#4e673d', '#879660'],
    secondaryTreeColors: ['#2e6f38', '#3c8041', '#255c2e'],
    primaryTreeShape: 'canopy',
    secondaryTreeShape: 'palm',
    treeCount: 820,
    cabinCount: 44,
    houseCount: 86,
    barnCount: 18,
    rockCount: 175,
    houseWallColors: [0xf8fafc, 0xfef3c7, 0xe0f2fe, 0xfed7aa, 0xe2e8f0],
    houseRoofColors: [0x94a3b8, 0x64748b, 0xb45309, 0x0f766e],
    barnWallHex: 0x9a4f36,
    barnRoofHex: 0x64748b,
    cabinWallHex: 0x7a5136,
    cabinRoofHex: 0x475569,
    hasWindmills: true,
    hasIcebergs: false,
    hasPolarDomes: false,
    hasPagodaRoofs: false,
  },
  antarctica: {
    seabed: '#0d2238',
    sand: '#c9d9e8',
    lowland: '#e3edf7',
    farm: '#d5e4f2',
    forest: '#bfd3e6',
    highland: '#9db7cf',
    rock: '#637385',
    darkRock: '#394657',
    snow: '#f8fbff',
    cityTint: 0xe0f2fe,
    trunkHex: 0x4a5568,
    primaryTreeColors: ['#64748b', '#4e6e7a', '#7c93a6', '#94b3c9'],
    secondaryTreeColors: ['#bae6fd', '#e0f2fe', '#7dd3fc', '#cbd5e1'],
    primaryTreeShape: 'pine',
    secondaryTreeShape: 'ice',
    treeCount: 420,
    cabinCount: 34,
    houseCount: 42,
    barnCount: 8,
    rockCount: 150,
    houseWallColors: [0xf97316, 0xeab308, 0xf1f5f9, 0xe2e8f0],
    houseRoofColors: [0x1e293b, 0x334155, 0x0f172a],
    barnWallHex: 0xea580c,
    barnRoofHex: 0x1e293b,
    cabinWallHex: 0x5d4736,
    cabinRoofHex: 0xe2e8f0, // snow-covered cabin roof!
    hasWindmills: true,
    hasIcebergs: true,
    hasPolarDomes: true,
    hasPagodaRoofs: false,
  },
};

export function getContinentCityTint(continentId: ContinentId): number {
  return BIOME_PALETTES[continentId].cityTint;
}

export function writeContinentBiomeColor(
  continentId: ContinentId,
  h: number,
  x: number,
  z: number,
  out: THREE.Color,
  tmpA: THREE.Color,
  tmpB: THREE.Color
): void {
  const pal = BIOME_PALETTES[continentId];
  const n = fbm(x * 0.0009 + 1.3, z * 0.0009 - 2.1, 3);
  const patch = fbm(x * 0.0022 + 5.1, z * 0.0022 - 2.3, 2);

  if (h < -2) {
    out.set(pal.seabed);
  } else if (h < 10) {
    out.set(pal.sand).lerp(tmpA.set(pal.lowland), THREE.MathUtils.clamp((h - 1) / 9, 0, 1));
  } else if (h < 185) {
    out.set(pal.lowland).lerp(tmpA.set(pal.farm), patch > 0.5 ? 0.58 : 0.16);
    out.lerp(tmpB.set(pal.forest), THREE.MathUtils.clamp((n - 0.34) * 1.4, 0, 0.72));
  } else if (h < 460) {
    const t = (h - 185) / 275;
    out.set(pal.forest).lerp(tmpA.set(pal.highland), t * 0.72).lerp(tmpB.set(pal.rock), Math.max(0, n - 0.48) * 1.15);
  } else if (h < 820) {
    const t = (h - 460) / 360;
    out.set(pal.rock).lerp(tmpA.set(pal.darkRock), n * 0.52).lerp(tmpB.set(pal.snow), Math.max(0, t - 0.45) * 0.9);
  } else {
    const t = THREE.MathUtils.clamp((h - 820) / 240, 0, 1);
    out.set(pal.rock).lerp(tmpA.set(pal.snow), 0.65 + t * 0.35);
  }

  // Slight lush grass polish around civilian runways, clean graded gravel/concrete around military bases
  if (isNearAnyBaseRunway(x, z, 36) && h > 10) {
    out.set('#62696d');
  } else if (isNearAnyAirport(x, z, 250) && h > 12 && continentId !== 'antarctica') {
    out.lerp(tmpA.set(continentId === 'africa' ? '#c9a66b' : continentId === 'oceania' ? '#b37a4e' : '#4f6b3e'), 0.4);
  }
}

export function getContinentSlopeRockColors(continentId: ContinentId): { rock: THREE.Color; darkRock: THREE.Color } {
  const pal = BIOME_PALETTES[continentId];
  return {
    rock: new THREE.Color(pal.rock),
    darkRock: new THREE.Color(pal.darkRock),
  };
}

function createTrunkGeometry(shape: BiomePalette['primaryTreeShape'] | BiomePalette['secondaryTreeShape']): THREE.BufferGeometry {
  // Extend every trunk solidly INSIDE its foliage crown so zero leaves ever float
  let h = 10.5;
  let rTop = 0.55;
  let rBot = 1.05;
  if (shape === 'pine') {
    h = 9.2;
    rTop = 0.52;
    rBot = 1.05;
  } else if (shape === 'canopy') {
    h = 10.0;
    rTop = 0.62;
    rBot = 1.18;
  } else if (shape === 'sakura') {
    h = 10.2;
    rTop = 0.58;
    rBot = 1.12;
  } else if (shape === 'acacia') {
    // Acacia crown is at y=11.2 (bottom 9.8); extend trunk up to 11.4 so it anchors cleanly inside!
    h = 11.4;
    rTop = 0.52;
    rBot = 1.0;
  } else if (shape === 'palm') {
    // Palm crown is at y=14.2 (bottom 12.87); extend trunk up to 14.3 so fronds sit directly on trunk!
    h = 14.3;
    rTop = 0.48;
    rBot = 0.92;
  }
  const g = new THREE.CylinderGeometry(rTop, rBot, h + 1.8, 6);
  // Start 1.8m below origin so trunks never float on slopes
  g.translate(0, (h - 1.8) * 0.5, 0);
  return g;
}

function createTreeGeometry(shape: BiomePalette['primaryTreeShape'] | BiomePalette['secondaryTreeShape']): THREE.BufferGeometry {
  if (shape === 'pine') {
    const g = new THREE.ConeGeometry(5.5, 18, 6);
    g.translate(0, 12.5, 0);
    return g;
  }
  if (shape === 'canopy') {
    const g = new THREE.DodecahedronGeometry(6.6, 0);
    g.scale(1.15, 0.85, 1.15);
    g.translate(0, 10.2, 0);
    return g;
  }
  if (shape === 'sakura') {
    const g = new THREE.IcosahedronGeometry(6.4, 1);
    g.scale(1.25, 0.72, 1.25);
    g.translate(0, 10.5, 0);
    return g;
  }
  if (shape === 'acacia') {
    const g = new THREE.CylinderGeometry(7.8, 3.2, 2.8, 7);
    g.translate(0, 11.2, 0);
    return g;
  }
  if (shape === 'palm') {
    const g = new THREE.ConeGeometry(7.4, 3.8, 6);
    g.scale(1.2, 0.7, 1.2);
    g.translate(0, 14.2, 0);
    return g;
  }
  // ice crystal spire (embedded slightly below origin)
  const g = new THREE.ConeGeometry(4.8, 24, 5);
  g.translate(0, 9.5, 0);
  return g;
}

/**
 * Adds rotated hollow perimeter wall colliders for an enterable rectangular building
 * with an open front doorway (and optional back doorway for drive-through barns).
 */
function addHollowRoomColliders(
  cx: number,
  cz: number,
  baseY: number,
  height: number,
  width: number,
  depth: number,
  wallT: number,
  doorW: number,
  rotY: number,
  passThrough: boolean,
  label: string
): void {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const toWorld = (lx: number, lz: number): [number, number] => [
    cx + lx * cos + lz * sin,
    cz - lx * sin + lz * cos,
  ];
  const minY = baseY - 2;
  const maxY = baseY + height;
  // Left & Right walls
  for (const sx of [-1, 1]) {
    const [wx, wz] = toWorld(sx * (width * 0.5 - wallT * 0.5), 0);
    addBoxCollider('props', wx, wz, minY, maxY, wallT, depth, rotY, label);
  }
  // Front wall (+Z) split around open doorway
  const sideW = Math.max(0.8, (width - doorW) * 0.5);
  for (const sx of [-1, 1]) {
    const [wx, wz] = toWorld(sx * (doorW * 0.5 + sideW * 0.5), depth * 0.5 - wallT * 0.5);
    addBoxCollider('props', wx, wz, minY, maxY, sideW, wallT, rotY, label);
  }
  // Back wall (-Z): split if passThrough, else solid
  if (passThrough) {
    for (const sx of [-1, 1]) {
      const [wx, wz] = toWorld(sx * (doorW * 0.5 + sideW * 0.5), -depth * 0.5 + wallT * 0.5);
      addBoxCollider('props', wx, wz, minY, maxY, sideW, wallT, rotY, label);
    }
  } else {
    const [bx, bz] = toWorld(0, -depth * 0.5 + wallT * 0.5);
    addBoxCollider('props', bx, bz, minY, maxY, width, wallT, rotY, label);
  }
}

function makeRoomInstancedParts(
  w: number,
  h: number,
  d: number,
  t: number,
  doorW: number,
  doorH: number,
  passThrough: boolean,
  wallMat: THREE.Material,
  floorMat: THREE.Material,
  foundMat: THREE.Material,
  glowMat: THREE.Material,
  count: number,
  track: <T extends { dispose: () => void }>(o: T) => T
) {
  const sideGeo = track(new THREE.BoxGeometry(t, h, d));
  sideGeo.translate(0, h * 0.5, 0);
  const sidePanelW = Math.max(0.6, (w - doorW) * 0.5);
  const endPanelGeo = track(new THREE.BoxGeometry(sidePanelW, h, t));
  endPanelGeo.translate(0, h * 0.5, 0);
  const lintelH = Math.max(0.4, h - doorH);
  const lintelGeo = track(new THREE.BoxGeometry(doorW + 0.1, lintelH, t));
  lintelGeo.translate(0, doorH + lintelH * 0.5, 0);
  const solidBackGeo = track(new THREE.BoxGeometry(w, h, t));
  solidBackGeo.translate(0, h * 0.5, 0);
  const floorGeo = track(new THREE.BoxGeometry(w - t * 0.4, 0.25, d - t * 0.4));
  floorGeo.translate(0, 0.125, 0);
  // Deep foundation skirt extending 4.5m below terrain so corners never float on slopes
  const foundGeo = track(new THREE.BoxGeometry(w + 0.25, 4.6, d + 0.25));
  foundGeo.translate(0, -2.3, 0);
  const glowGeo = track(new THREE.BoxGeometry(Math.min(w * 0.55, 5.2), 0.18, Math.min(d * 0.45, 3.2)));
  glowGeo.translate(0, h - 0.15, 0);

  const leftM = new THREE.InstancedMesh(sideGeo, wallMat, count);
  const rightM = new THREE.InstancedMesh(sideGeo, wallMat, count);
  const frontL = new THREE.InstancedMesh(endPanelGeo, wallMat, count);
  const frontR = new THREE.InstancedMesh(endPanelGeo, wallMat, count);
  const frontTop = new THREE.InstancedMesh(lintelGeo, wallMat, count);
  const backSolid = passThrough ? null : new THREE.InstancedMesh(solidBackGeo, wallMat, count);
  const backL = passThrough ? new THREE.InstancedMesh(endPanelGeo, wallMat, count) : null;
  const backR = passThrough ? new THREE.InstancedMesh(endPanelGeo, wallMat, count) : null;
  const backTop = passThrough ? new THREE.InstancedMesh(lintelGeo, wallMat, count) : null;
  const floorM = new THREE.InstancedMesh(floorGeo, floorMat, count);
  const foundM = new THREE.InstancedMesh(foundGeo, foundMat, count);
  const glowM = new THREE.InstancedMesh(glowGeo, glowMat, count);

  const allMeshes: THREE.InstancedMesh[] = [leftM, rightM, frontL, frontR, frontTop, floorM, foundM, glowM];
  if (backSolid) allMeshes.push(backSolid);
  if (backL && backR && backTop) allMeshes.push(backL, backR, backTop);

  const off = new THREE.Matrix4();
  const baseMat = new THREE.Matrix4();
  const putPart = (mesh: THREE.InstancedMesh, idx: number, lx: number, lz: number, parentMat: THREE.Matrix4) => {
    off.makeTranslation(lx, 0, lz);
    baseMat.copy(parentMat).multiply(off);
    mesh.setMatrixAt(idx, baseMat);
  };

  const wallMeshes: THREE.InstancedMesh[] = passThrough
    ? [leftM, rightM, frontL, frontR, frontTop, backL!, backR!, backTop!]
    : [leftM, rightM, frontL, frontR, frontTop, backSolid!];

  return {
    allMeshes,
    wallMeshes,
    setInstance(idx: number, parentMat: THREE.Matrix4, color?: THREE.Color) {
      putPart(leftM, idx, -w * 0.5 + t * 0.5, 0, parentMat);
      putPart(rightM, idx, w * 0.5 - t * 0.5, 0, parentMat);
      putPart(frontL, idx, -(doorW * 0.5 + sidePanelW * 0.5), d * 0.5 - t * 0.5, parentMat);
      putPart(frontR, idx, doorW * 0.5 + sidePanelW * 0.5, d * 0.5 - t * 0.5, parentMat);
      putPart(frontTop, idx, 0, d * 0.5 - t * 0.5, parentMat);
      if (backSolid) {
        putPart(backSolid, idx, 0, -d * 0.5 + t * 0.5, parentMat);
      } else {
        putPart(backL!, idx, -(doorW * 0.5 + sidePanelW * 0.5), -d * 0.5 + t * 0.5, parentMat);
        putPart(backR!, idx, doorW * 0.5 + sidePanelW * 0.5, -d * 0.5 + t * 0.5, parentMat);
        putPart(backTop!, idx, 0, -d * 0.5 + t * 0.5, parentMat);
      }
      floorM.setMatrixAt(idx, parentMat);
      foundM.setMatrixAt(idx, parentMat);
      glowM.setMatrixAt(idx, parentMat);
      if (color) {
        for (const wm of this.wallMeshes) wm.setColorAt(idx, color);
      }
    },
    finalize(placed: number, hasColors: boolean) {
      for (const m of allMeshes) {
        m.count = placed;
        m.instanceMatrix.needsUpdate = true;
        if (hasColors && m.instanceColor && this.wallMeshes.includes(m)) {
          m.instanceColor.needsUpdate = true;
        }
      }
    },
  };
}

function pseudoRand(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function isNearBase(x: number, z: number, margin = 120): boolean {
  return isNearAnyBaseRunway(x, z, margin);
}

function isInCityZone(x: number, z: number): boolean {
  return x > -2100 && x < -350 && z > -1300 && z < 600;
}

export function buildContinentProps(continentId: ContinentId, isSoftwareGl: boolean): ContinentPropsRig {
  clearColliderGroup('props');
  const interiorSpots: BuildingCrateSpot[] = [];
  const pal = BIOME_PALETTES[continentId];
  const group = new THREE.Group();
  const windmillBlades: THREE.Object3D[] = [];
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const scaleFactor = isSoftwareGl ? 0.58 : 1;
  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color();

  // Seed offset per continent so tree/village layouts are completely different!
  const seedBase =
    continentId === 'north_america'
      ? 100
      : continentId === 'south_america'
        ? 2300
        : continentId === 'europe'
          ? 4700
          : continentId === 'africa'
            ? 7100
            : continentId === 'asia'
              ? 9700
              : continentId === 'oceania'
                ? 12300
                : 15100;

  // ------------------------------------------------------------------
  // 1. TWO-SPECIES CONTINENT FORESTS (Trunks matched to exact crown height!)
  // ------------------------------------------------------------------
  const totalTrees = Math.round(pal.treeCount * scaleFactor);
  const primaryCap = Math.round(totalTrees * 0.65);
  const secondaryCap = totalTrees - primaryCap;

  const primTrunkGeo = track(createTrunkGeometry(pal.primaryTreeShape));
  const secTrunkGeo = track(createTrunkGeometry(pal.secondaryTreeShape));
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: pal.trunkHex, roughness: 0.94 }));

  const primGeo = track(createTreeGeometry(pal.primaryTreeShape));
  const primMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 }));
  const secGeo = track(createTreeGeometry(pal.secondaryTreeShape));
  const secMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: pal.secondaryTreeShape === 'ice' ? 0.25 : 0.86,
      metalness: pal.secondaryTreeShape === 'ice' ? 0.12 : 0.02,
      transparent: pal.secondaryTreeShape === 'ice',
      opacity: pal.secondaryTreeShape === 'ice' ? 0.86 : 1,
    })
  );

  const primTrunks = new THREE.InstancedMesh(primTrunkGeo, trunkMat, primaryCap);
  const primCrowns = new THREE.InstancedMesh(primGeo, primMat, primaryCap);
  const secTrunks = new THREE.InstancedMesh(secTrunkGeo, trunkMat, secondaryCap);
  const secCrowns = new THREE.InstancedMesh(secGeo, secMat, secondaryCap);

  let pCount = 0;
  let sCount = 0;
  const maxAlt = continentId === 'antarctica' ? 320 : continentId === 'africa' ? 280 : 540;

  for (let i = 0; i < totalTrees * 6 && (pCount < primaryCap || sCount < secondaryCap); i++) {
    const fx = pseudoRand(seedBase + i * 3 + 1);
    const fz = pseudoRand(seedBase + i * 3 + 2);
    const fr = pseudoRand(seedBase + i * 3 + 3);
    const tx = (fx - 0.5) * 14200;
    const tz = (fz - 0.5) * 14200;

    if (isNearAnyAirport(tx, tz, 190) || isInCityZone(tx, tz) || isNearBase(tx, tz, 135)) continue;
    const h = getSurfaceHeight(tx, tz);
    if (h < 10 || h > maxAlt) continue;

    // Oasis/water clustering for desert palms & savanna acacia
    const forestMask = fbm(tx * 0.00072 + seedBase * 0.01, tz * 0.00072, 2);
    if (continentId === 'africa' && forestMask < 0.42 && h > 95) continue;
    if (continentId !== 'africa' && continentId !== 'oceania' && forestMask < 0.34) continue;

    const useSecondary = sCount < secondaryCap && (pCount >= primaryCap || fr > 0.63);
    const sc = 0.82 + fr * 0.68;
    dummy.position.set(tx, h, tz);
    dummy.rotation.set(0, fx * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * (0.9 + fz * 0.35), sc);
    dummy.updateMatrix();

    if (useSecondary) {
      if (pal.secondaryTreeShape !== 'ice') secTrunks.setMatrixAt(sCount, dummy.matrix);
      secCrowns.setMatrixAt(sCount, dummy.matrix);
      const hex = pal.secondaryTreeColors[Math.floor(fr * pal.secondaryTreeColors.length) % pal.secondaryTreeColors.length];
      secCrowns.setColorAt(sCount, tmpCol.set(hex));
      sCount++;
    } else {
      primTrunks.setMatrixAt(pCount, dummy.matrix);
      primCrowns.setMatrixAt(pCount, dummy.matrix);
      const hex = pal.primaryTreeColors[Math.floor(fr * pal.primaryTreeColors.length) % pal.primaryTreeColors.length];
      primCrowns.setColorAt(pCount, tmpCol.set(hex));
      pCount++;
    }
  }
  primTrunks.count = pCount;
  primCrowns.count = pCount;
  secTrunks.count = pal.secondaryTreeShape === 'ice' ? 0 : sCount;
  secCrowns.count = sCount;
  primTrunks.instanceMatrix.needsUpdate = true;
  primCrowns.instanceMatrix.needsUpdate = true;
  if (primCrowns.instanceColor) primCrowns.instanceColor.needsUpdate = true;
  secTrunks.instanceMatrix.needsUpdate = true;
  secCrowns.instanceMatrix.needsUpdate = true;
  if (secCrowns.instanceColor) secCrowns.instanceColor.needsUpdate = true;
  group.add(primTrunks, primCrowns, secCrowns);
  if (pal.secondaryTreeShape !== 'ice') group.add(secTrunks);

  const stoneFoundMat = track(new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.96 }));
  const woodFloorMat = track(new THREE.MeshStandardMaterial({ color: 0x4b3826, roughness: 0.92 }));
  const warmGlowMat = track(new THREE.MeshBasicMaterial({ color: 0xfde68a }));

  // ------------------------------------------------------------------
  // 2. ENTERABLE LOG CABINS (Hollow timber walls, open doorway, deep foundation, roof & chimney!)
  // ------------------------------------------------------------------
  const cabinCap = Math.round(pal.cabinCount * scaleFactor);
  const cabBodyMat = track(new THREE.MeshStandardMaterial({ color: pal.cabinWallHex, roughness: 0.92 }));
  const cabRoofMat = track(new THREE.MeshStandardMaterial({ color: pal.cabinRoofHex, roughness: 0.85, side: THREE.DoubleSide }));
  const cabChimMat = track(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.95 }));
  const cabRoofGeo = track(new THREE.ConeGeometry(8.2, 4.4, 4));
  cabRoofGeo.rotateY(Math.PI / 4);
  cabRoofGeo.scale(1.12, 1, 0.92);
  cabRoofGeo.translate(0, 7.2, 0);
  const cabChimGeo = track(new THREE.BoxGeometry(1.4, 5.2, 1.4));
  cabChimGeo.translate(3.4, 6.4, -1.8);

  const cabRoom = makeRoomInstancedParts(10.5, 5.2, 8.2, 0.65, 2.6, 3.6, false, cabBodyMat, woodFloorMat, stoneFoundMat, warmGlowMat, cabinCap, track);
  const cabRoofs = new THREE.InstancedMesh(cabRoofGeo, cabRoofMat, cabinCap);
  const cabChims = new THREE.InstancedMesh(cabChimGeo, cabChimMat, cabinCap);

  let cPlaced = 0;
  for (let i = 0; i < cabinCap * 18 && cPlaced < cabinCap; i++) {
    const fx = pseudoRand(seedBase + 2000 + i * 3 + 1);
    const fz = pseudoRand(seedBase + 2000 + i * 3 + 2);
    const fr = pseudoRand(seedBase + 2000 + i * 3 + 3);
    const cx = (fx - 0.5) * 9800;
    const cz = (fz - 0.5) * 9800;
    if (isNearAnyAirport(cx, cz, 260) || isInCityZone(cx, cz) || isNearBase(cx, cz, 155)) continue;
    const h = getSurfaceHeight(cx, cz);
    if (h < 12 || h > 420) continue;
    const hx = getSurfaceHeight(cx + 8, cz);
    const hz = getSurfaceHeight(cx, cz + 8);
    if (Math.abs(hx - h) > 6.0 || Math.abs(hz - h) > 6.0) continue;

    const sc = 0.92 + fr * 0.42;
    const rotY = fx * Math.PI * 2;
    dummy.position.set(cx, h, cz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    cabRoom.setInstance(cPlaced, dummy.matrix);
    cabRoofs.setMatrixAt(cPlaced, dummy.matrix);
    cabChims.setMatrixAt(cPlaced, dummy.matrix);
    addHollowRoomColliders(cx, cz, h, 5.4 * sc, 10.5 * sc, 8.2 * sc, 0.65 * sc, 2.6 * sc, rotY, false, 'Log Cabin');
    interiorSpots.push({ x: cx, z: cz, y: h + 0.25, kind: 'cabin' });
    cPlaced++;
  }
  cabRoom.finalize(cPlaced, false);
  cabRoofs.count = cPlaced;
  cabChims.count = cPlaced;
  cabRoofs.instanceMatrix.needsUpdate = true;
  cabChims.instanceMatrix.needsUpdate = true;
  group.add(...cabRoom.allMeshes, cabRoofs, cabChims);

  // ------------------------------------------------------------------
  // 3. ENTERABLE VILLAGE HOUSES (Hollow regional homes with open doorway & interior light!)
  // ------------------------------------------------------------------
  const houseCap = Math.round(pal.houseCount * scaleFactor);
  const hRoofGeo = track(
    pal.hasPagodaRoofs
      ? new THREE.ConeGeometry(10.8, 5.2, 4)
      : new THREE.ConeGeometry(9.6, 5.0, 4)
  );
  hRoofGeo.rotateY(Math.PI / 4);
  hRoofGeo.scale(1.12, 1, 0.96);
  hRoofGeo.translate(0, 9.2, 0);

  const hBodyMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }));
  const hRoofMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, side: THREE.DoubleSide }));
  const hFloorMat = track(new THREE.MeshStandardMaterial({ color: 0x6b6358, roughness: 0.9 }));

  const hRoom = makeRoomInstancedParts(12.5, 6.8, 10.5, 0.7, 3.0, 4.0, false, hBodyMat, hFloorMat, stoneFoundMat, warmGlowMat, houseCap, track);
  const hRoofs = new THREE.InstancedMesh(hRoofGeo, hRoofMat, houseCap);

  const villageCenters: Array<{ x: number; z: number }> = [];
  for (let v = 0; v < 24 && villageCenters.length < 7; v++) {
    const vx = (pseudoRand(seedBase + 4000 + v * 5) - 0.5) * 7600;
    const vz = (pseudoRand(seedBase + 4000 + v * 5 + 1) - 0.5) * 7600;
    if (isNearAnyAirport(vx, vz, 420) || isInCityZone(vx, vz) || isNearBase(vx, vz, 200)) continue;
    const vh = getSurfaceHeight(vx, vz);
    if (vh < 14 || vh > 240) continue;
    villageCenters.push({ x: vx, z: vz });
  }
  if (villageCenters.length === 0) {
    villageCenters.push({ x: 920, z: 1180 }, { x: -850, z: 1450 }, { x: 1480, z: -980 });
  }

  let hPlaced = 0;
  for (let i = 0; i < houseCap * 6 && hPlaced < houseCap; i++) {
    const vc = villageCenters[i % villageCenters.length];
    const ang = pseudoRand(seedBase + 5000 + i * 2) * Math.PI * 2;
    const dist = 24 + pseudoRand(seedBase + 5000 + i * 2 + 1) * 290;
    const hx = vc.x + Math.cos(ang) * dist;
    const hz = vc.z + Math.sin(ang) * dist;
    if (isNearAnyAirport(hx, hz, 280) || isInCityZone(hx, hz) || isNearBase(hx, hz, 160)) continue;
    const h = getSurfaceHeight(hx, hz);
    if (h < 10 || h > 280) continue;

    const sc = 0.9 + pseudoRand(seedBase + 5500 + i) * 0.45;
    const rotY = Math.round(pseudoRand(seedBase + 5700 + i) * 4) * (Math.PI / 2);
    dummy.position.set(hx, h, hz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    hRoom.setInstance(hPlaced, dummy.matrix, tmpCol.setHex(pal.houseWallColors[i % pal.houseWallColors.length]));
    hRoofs.setMatrixAt(hPlaced, dummy.matrix);
    hRoofs.setColorAt(hPlaced, tmpCol.setHex(pal.houseRoofColors[i % pal.houseRoofColors.length]));
    addHollowRoomColliders(hx, hz, h, 7.0 * sc, 12.5 * sc, 10.5 * sc, 0.7 * sc, 3.0 * sc, rotY, false, 'House');
    interiorSpots.push({ x: hx, z: hz, y: h + 0.25, kind: 'house' });
    hPlaced++;
  }
  hRoom.finalize(hPlaced, true);
  hRoofs.count = hPlaced;
  hRoofs.instanceMatrix.needsUpdate = true;
  if (hRoofs.instanceColor) hRoofs.instanceColor.needsUpdate = true;
  group.add(...hRoom.allMeshes, hRoofs);

  // ------------------------------------------------------------------
  // 4. ENTERABLE DRIVE-THROUGH BARNS & SILOS (Open front & back bays!)
  // ------------------------------------------------------------------
  const barnCap = Math.round(pal.barnCount * scaleFactor);
  const bRoofGeo = track(new THREE.CylinderGeometry(9.6, 9.6, 21, 6, 1, false, 0, Math.PI));
  bRoofGeo.rotateZ(Math.PI / 2);
  bRoofGeo.scale(1, 0.62, 0.8);
  bRoofGeo.translate(0, 10.4, 0);
  const siloGeo = track(new THREE.CylinderGeometry(3.2, 3.2, 20.5, 10));
  siloGeo.translate(12.2, 6.2, -3);

  const bBodyMat = track(new THREE.MeshStandardMaterial({ color: pal.barnWallHex, roughness: 0.9 }));
  const bRoofMat = track(new THREE.MeshStandardMaterial({ color: pal.barnRoofHex, roughness: 0.72, metalness: 0.25, side: THREE.DoubleSide }));
  const siloMat = track(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.45, metalness: 0.55 }));

  const bRoom = makeRoomInstancedParts(20, 10.5, 14, 0.9, 6.8, 7.2, true, bBodyMat, woodFloorMat, stoneFoundMat, warmGlowMat, barnCap, track);
  const bRoofs = new THREE.InstancedMesh(bRoofGeo, bRoofMat, barnCap);
  const silos = new THREE.InstancedMesh(siloGeo, siloMat, barnCap);

  let bPlaced = 0;
  for (let i = 0; i < barnCap * 16 && bPlaced < barnCap; i++) {
    const fx = pseudoRand(seedBase + 7000 + i * 3);
    const fz = pseudoRand(seedBase + 7000 + i * 3 + 1);
    const bx = (fx - 0.5) * 9200;
    const bz = (fz - 0.5) * 9200;
    if (isNearAnyAirport(bx, bz, 360) || isInCityZone(bx, bz) || isNearBase(bx, bz, 200)) continue;
    const h = getSurfaceHeight(bx, bz);
    if (h < 12 || h > 210) continue;

    const rotY = fx * Math.PI * 2;
    dummy.position.set(bx, h, bz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    bRoom.setInstance(bPlaced, dummy.matrix);
    bRoofs.setMatrixAt(bPlaced, dummy.matrix);
    silos.setMatrixAt(bPlaced, dummy.matrix);
    addHollowRoomColliders(bx, bz, h, 10.8, 20, 14, 0.9, 6.8, rotY, true, 'Barn');
    interiorSpots.push({ x: bx, z: bz, y: h + 0.25, kind: 'barn' });
    bPlaced++;
  }
  bRoom.finalize(bPlaced, false);
  bRoofs.count = bPlaced;
  silos.count = bPlaced;
  bRoofs.instanceMatrix.needsUpdate = true;
  silos.instanceMatrix.needsUpdate = true;
  group.add(...bRoom.allMeshes, bRoofs, silos);

  // ------------------------------------------------------------------
  // 5. ROCK BOULDERS & OUTCROPS
  // ------------------------------------------------------------------
  const rockCap = Math.round(pal.rockCount * scaleFactor);
  const rockGeo = track(new THREE.DodecahedronGeometry(6.5, 0));
  rockGeo.scale(1.25, 0.72, 1.05);
  const rockMat = track(
    new THREE.MeshStandardMaterial({
      color: pal.rock,
      roughness: 0.96,
      metalness: 0.04,
    })
  );
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCap);
  let rPlaced = 0;
  for (let i = 0; i < rockCap * 10 && rPlaced < rockCap; i++) {
    const fx = pseudoRand(seedBase + 9000 + i * 3);
    const fz = pseudoRand(seedBase + 9000 + i * 3 + 1);
    const fr = pseudoRand(seedBase + 9000 + i * 3 + 2);
    const rx = (fx - 0.5) * 14500;
    const rz = (fz - 0.5) * 14500;
    if (isNearAnyAirport(rx, rz, 280) || isInCityZone(rx, rz) || isNearBase(rx, rz, 155)) continue;
    const h = getSurfaceHeight(rx, rz);
    if (h < 6) continue;
    const sc = 0.75 + fr * 2.1;
    dummy.position.set(rx, h - sc * 1.6, rz);
    dummy.rotation.set(fx * 0.4, fz * Math.PI * 2, fr * 0.35);
    dummy.scale.set(sc, sc * (0.65 + fr * 0.6), sc);
    dummy.updateMatrix();
    rocks.setMatrixAt(rPlaced, dummy.matrix);
    rPlaced++;
  }
  rocks.count = rPlaced;
  rocks.instanceMatrix.needsUpdate = true;
  group.add(rocks);

  // ------------------------------------------------------------------
  // 6. SPECIAL REAL-WORLD FEATURES: WINDMILLS, ENTERABLE POLAR DOMES, ICEBERGS
  // ------------------------------------------------------------------
  if (pal.hasWindmills) {
    const poleMat = track(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4, metalness: 0.3 }));
    const bladeMat = track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35 }));
    const poleGeo = track(new THREE.CylinderGeometry(0.9, 2.0, 38, 8));
    const bladeGeo = track(new THREE.BoxGeometry(1.4, 18, 0.35));
    bladeGeo.translate(0, 9, 0);

    let wmCount = 0;
    for (let i = 0; i < 40 && wmCount < (isSoftwareGl ? 6 : 10); i++) {
      const vc = villageCenters[i % villageCenters.length];
      const wx = vc.x + (pseudoRand(seedBase + 11000 + i * 2) - 0.5) * 900;
      const wz = vc.z + (pseudoRand(seedBase + 11000 + i * 2 + 1) - 0.5) * 900;
      if (isNearAnyAirport(wx, wz, 420) || isInCityZone(wx, wz) || isNearBase(wx, wz, 210)) continue;
      const h = getSurfaceHeight(wx, wz);
      if (h < 16 || h > 360) continue;

      const wm = new THREE.Group();
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.y = 15;
      const rotor = new THREE.Group();
      rotor.position.set(0, 33.5, 1.8);
      for (let b = 0; b < 3; b++) {
        const bl = new THREE.Mesh(bladeGeo, bladeMat);
        bl.rotation.z = (b * Math.PI * 2) / 3;
        rotor.add(bl);
      }
      wm.add(pole, rotor);
      wm.position.set(wx, h, wz);
      group.add(wm);
      windmillBlades.push(rotor);
      wmCount++;
    }
  }

  if (pal.hasPolarDomes) {
    // Open-airlock hollow geodesic domes grounded with deep foundation pads
    const domeGeo = track(new THREE.SphereGeometry(12, 12, 8, Math.PI * 0.14, Math.PI * 1.72, 0, Math.PI / 2));
    const domeMat = track(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35, metalness: 0.2, side: THREE.DoubleSide }));
    const domeFloorGeo = track(new THREE.CylinderGeometry(12.2, 13.0, 4.2, 14));
    const domeLightMat = track(new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));
    const domeLightGeo = track(new THREE.SphereGeometry(1.2, 8, 8));
    const domeCap = isSoftwareGl ? 10 : 16;
    let dPlaced = 0;
    for (let i = 0; i < domeCap * 10 && dPlaced < domeCap; i++) {
      const dx = (pseudoRand(seedBase + 13000 + i * 2) - 0.5) * 7600;
      const dz = (pseudoRand(seedBase + 13000 + i * 2 + 1) - 0.5) * 7600;
      if (isNearAnyAirport(dx, dz, 320) || isNearBase(dx, dz, 175)) continue;
      const h = getSurfaceHeight(dx, dz);
      if (h < 18 || h > 220) continue;
      const sc = 0.85 + pseudoRand(seedBase + 13500 + i) * 0.55;
      const dg = new THREE.Group();
      const shell = new THREE.Mesh(domeGeo, domeMat);
      const pad = new THREE.Mesh(domeFloorGeo, stoneFoundMat);
      pad.position.y = -2.0;
      const coreLight = new THREE.Mesh(domeLightGeo, domeLightMat);
      coreLight.position.y = 8.2;
      dg.add(shell, pad, coreLight);
      dg.position.set(dx, h, dz);
      dg.scale.setScalar(sc);
      group.add(dg);
      // Segmented wall colliders leaving the airlock opening facing +X clear
      const segCount = 6;
      const r = 11.4 * sc;
      for (let s = 1; s < segCount; s++) {
        const ang = (s / segCount) * Math.PI * 2;
        const wx = dx + Math.cos(ang) * r;
        const wz = dz + Math.sin(ang) * r;
        addBoxCollider('props', wx, wz, h - 1, h + 9 * sc, 2.2 * sc, 8.5 * sc, -ang, 'Polar Dome');
      }
      interiorSpots.push({ x: dx, z: dz, y: h + 0.25, kind: 'dome' });
      dPlaced++;
    }
  }
  setBuildingCrateSpots('props', interiorSpots);

  if (pal.hasIcebergs) {
    const bergGeo = track(new THREE.DodecahedronGeometry(26, 0));
    bergGeo.scale(1.6, 0.72, 1.3);
    const bergMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xdbeafe,
        roughness: 0.25,
        metalness: 0.08,
        emissive: new THREE.Color(0x1e3a5f),
        emissiveIntensity: 0.2,
      })
    );
    const bergCap = isSoftwareGl ? 24 : 42;
    const bergs = new THREE.InstancedMesh(bergGeo, bergMat, bergCap);
    let gPlaced = 0;
    for (let i = 0; i < bergCap * 12 && gPlaced < bergCap; i++) {
      const bx = (pseudoRand(seedBase + 14000 + i * 2) - 0.5) * 18000;
      const bz = (pseudoRand(seedBase + 14000 + i * 2 + 1) - 0.5) * 18000;
      const h = getTerrainHeight(bx, bz);
      if (h > -4) continue; // Only float in open polar water!
      const sc = 0.75 + pseudoRand(seedBase + 14500 + i) * 1.9;
      dummy.position.set(bx, WATER_LEVEL + 2, bz);
      dummy.rotation.set(0, pseudoRand(seedBase + 14800 + i) * Math.PI * 2, 0);
      dummy.scale.set(sc, sc * 0.85, sc);
      dummy.updateMatrix();
      bergs.setMatrixAt(gPlaced, dummy.matrix);
      gPlaced++;
    }
    bergs.count = gPlaced;
    bergs.instanceMatrix.needsUpdate = true;
    group.add(bergs);
  }

  const dispose = () => {
    for (const d of disposables) d.dispose();
  };

  return { group, windmillBlades, dispose };
}
