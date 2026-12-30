import type { AirportDef, SpawnId } from './types';
import type { ContinentId } from './continents';

export const WORLD_SIZE = 26000; // 26km x 26km playable world
export const WATER_LEVEL = 0;
export const METERS_TO_FEET = 3.28084;
export const MPS_TO_KTS = 1.94384;
export const METERS_TO_NM = 0.000539957;

let activeTerrainContinent: ContinentId = 'north_america';

export interface BaseFlattenZone {
  x: number;
  z: number;
  radius: number;
  isIsland?: boolean;
  islandElevation?: number;
  runwayHeadingDeg: number;
  runwayLength: number;
  runwayWidth: number;
  runwayOffsetX: number;
}

const baseFlattenZones: BaseFlattenZone[] = [];

export function setActiveTerrainContinent(id: ContinentId): void {
  activeTerrainContinent = id;
}

export function getActiveTerrainContinent(): ContinentId {
  return activeTerrainContinent;
}

export function setBaseFlattenZones(zones: BaseFlattenZone[]): void {
  baseFlattenZones.length = 0;
  for (const z of zones) baseFlattenZones.push(z);
}

export function getBaseFlattenZones(): readonly BaseFlattenZone[] {
  return baseFlattenZones;
}

export interface BuildingCrateSpot {
  x: number;
  z: number;
  y: number;
  kind: 'bunker' | 'cabin' | 'house' | 'barn' | 'hangar' | 'terminal' | 'lobby' | 'dome';
}

const buildingSpotGroups: Record<'props' | 'world' | 'city', BuildingCrateSpot[]> = {
  props: [],
  world: [],
  city: [],
};

export function setBuildingCrateSpots(group: 'props' | 'world' | 'city', spots: BuildingCrateSpot[]): void {
  buildingSpotGroups[group] = spots;
}

export function getBuildingCrateSpots(): BuildingCrateSpot[] {
  return [...buildingSpotGroups.world, ...buildingSpotGroups.city, ...buildingSpotGroups.props];
}

export function getBaseTargetElevation(bz: {
  x: number;
  z: number;
  isIsland?: boolean;
  islandElevation?: number;
}): number {
  if (bz.isIsland) return bz.islandElevation ?? 28;
  let targetH = Math.round(Math.max(22, Math.min(340, getTerrainHeightRaw(bz.x, bz.z))));
  for (let ai = 0; ai < AIRPORTS.length; ai++) {
    const ap = AIRPORTS[ai];
    if (Math.hypot(bz.x - ap.x, bz.z - ap.z) < ap.runwayLength * 0.72 + 450) {
      targetH = ap.elevation;
      break;
    }
  }
  return targetH;
}

export function isNearAnyBaseRunway(x: number, z: number, margin = 85): boolean {
  for (let i = 0; i < baseFlattenZones.length; i++) {
    const bz = baseFlattenZones[i];
    const rad = (bz.runwayHeadingDeg * Math.PI) / 180;
    const dx = x - bz.x;
    const dz = z - bz.z;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const localX = dx * cos + dz * sin;
    const localZ = -dx * sin + dz * cos;
    // Full rotated base footprint: west trenches (-96) through runway east curb (+offsetX + width/2 + 52)
    const minX = -96 - margin;
    const maxX = bz.runwayOffsetX + bz.runwayWidth * 0.5 + 52 + margin;
    const halfL = bz.runwayLength * 0.5 + 44 + margin;
    if (localX >= minX && localX <= maxX && Math.abs(localZ) <= halfL) {
      return true;
    }
    // Safety circle around HQ/compound center
    if (Math.hypot(localX, localZ) < Math.max(bz.radius, 125) + margin) return true;
  }
  return false;
}

export const CONTINENT_AIRPORTS: Record<ContinentId, AirportDef[]> = {
  north_america: [
    {
      id: 'kslv',
      icao: 'KSLV',
      name: 'Skyline Valley',
      x: 0,
      z: 0,
      elevation: 28,
      headingDeg: 0,
      runwayLength: 1900,
      runwayWidth: 52,
      hasTower: true,
      hasCity: true,
      towerOffset: [165, 0, 120],
    },
    {
      id: 'kbay',
      icao: 'KBAY',
      name: 'Emerald Bay',
      x: -5400,
      z: -4800,
      elevation: 18,
      headingDeg: 35,
      runwayLength: 1350,
      runwayWidth: 44,
      hasTower: true,
      hasCity: false,
      towerOffset: [110, 0, 60],
    },
    {
      id: 'kmnt',
      icao: 'KMNT',
      name: 'Alpine Crest',
      x: 4900,
      z: -5600,
      elevation: 440,
      headingDeg: 315,
      runwayLength: 1150,
      runwayWidth: 38,
      hasTower: false,
      hasCity: false,
      towerOffset: [80, 0, 40],
    },
    {
      id: 'kcsl',
      icao: 'KCSL',
      name: 'Canyon Ridge',
      x: 4200,
      z: 4400,
      elevation: 165,
      headingDeg: 65,
      runwayLength: 1400,
      runwayWidth: 44,
      hasTower: true,
      hasCity: false,
      towerOffset: [108, 0, 56],
    },
    {
      id: 'kspt',
      icao: 'KSPT',
      name: 'Harbor Point',
      x: -4100,
      z: 4600,
      elevation: 22,
      headingDeg: 120,
      runwayLength: 1320,
      runwayWidth: 44,
      hasTower: true,
      hasCity: false,
      towerOffset: [104, 0, 52],
    },
  ],
  south_america: [
    {
      id: 'sbsp',
      icao: 'SBSP',
      name: 'Sao Paulo Hub',
      x: 0,
      z: 0,
      elevation: 28,
      headingDeg: 0,
      runwayLength: 1900,
      runwayWidth: 52,
      hasTower: true,
      hasCity: true,
      towerOffset: [165, 0, 120],
    },
    {
      id: 'sbgl',
      icao: 'SBGL',
      name: 'Rio Coastline',
      x: 4800,
      z: 3400,
      elevation: 18,
      headingDeg: 50,
      runwayLength: 1400,
      runwayWidth: 44,
      hasTower: true,
      hasCity: false,
      towerOffset: [110, 0, 58],
    },
    {
      id: 'sbeg',
      icao: 'SBEG',
      name: 'Manaus Canopy',
      x: -3800,
      z: -4700,
      elevation: 42,
      headingDeg: 110,
      runwayLength: 1350,
      runwayWidth: 44,
      hasTower: true,
      hasCity: false,
      towerOffset: [106, 0, 54],
    },
    {
      id: 'scel',
      icao: 'SCEL',
      name: 'Andes Summit',
      x: -5200,
      z: 4200,
      elevation: 460,
      headingDeg: 15,
      runwayLength: 1280,
      runwayWidth: 40,
      hasTower: true,
      hasCity: false,
      towerOffset: [100, 0, 48],
    },
    {
      id: 'skbo',
      icao: 'SKBO',
      name: 'Cloud Plateau',
      x: 2200,
      z: -5600,
      elevation: 260,
      headingDeg: 300,
      runwayLength: 1260,
      runwayWidth: 40,
      hasTower: false,
      hasCity: false,
      towerOffset: [84, 0, 42],
    },
  ],
  europe: [
    {
      id: 'egll',
      icao: 'EGLL',
      name: 'Thames Metro',
      x: 0,
      z: 0,
      elevation: 28,
      headingDeg: 0,
      runwayLength: 1900,
      runwayWidth: 52,
      hasTower: true,
      hasCity: true,
      towerOffset: [165, 0, 120],
    },
    {
      id: 'engm',
      icao: 'ENGM',
      name: 'Fjord Gate',
      x: -3900,
      z: -4600,
      elevation: 24,
      headingDeg: 20,
      runwayLength: 1380,
      runwayWidth: 44,
      hasTower: true,
      hasCity: false,
      towerOffset: [108, 0, 56],
    },
    {
      id: 'lszh',
      icao: 'LSZH',
      name: 'Alpine Valley',
      x: 5000,
      z: 4100,
      elevation: 390,
      headingDeg: 310,
      runwayLength: 1280,
      runwayWidth: 42,
      hasTower: true,
      hasCity: false,
      towerOffset: [102, 0, 50],
    },
    {
      id: 'lemd',
      icao: 'LEMD',
      name: 'Iberia Mesa',
      x: -4800,
      z: 3800,
      elevation: 140,
      headingDeg: 85,
      runwayLength: 1420,
      runwayWidth: 44,
      hasTower: true,
      hasCity: false,
      towerOffset: [110, 0, 58],
    },
    {
      id: 'ekch',
      icao: 'EKCH',
      name: 'Baltic Sound',
      x: 4400,
      z: -4500,
      elevation: 20,
      headingDeg: 145,
      runwayLength: 1340,
      runwayWidth: 42,
      hasTower: false,
      hasCity: false,
      towerOffset: [84, 0, 42],
    },
  ],
  africa: [
    {
      id: 'heca',
      icao: 'HECA',
      name: 'Nile Gateway',
      x: 0,
      z: 0,
      elevation: 28,
      headingDeg: 0,
      runwayLength: 1900,
      runwayWidth: 52,
      hasTower: true,
      hasCity: true,
      towerOffset: [165, 0, 120],
    },
    {
      id: 'gmmn',
      icao: 'GMMN',
      name: 'Atlas Coast',
      x: -4600,
      z: -4200,
      elevation: 22,
      headingDeg: 40,
      runwayLength: 1380,
      runwayWidth: 44,
      hasTower: true,
      hasCity: false,
      towerOffset: [108, 0, 56],
    },
    {
      id: 'htkj',
      icao: 'HTKJ',
      name: 'Kili Highland',
      x: 4500,
      z: -4600,
      elevation: 380,
      headingDeg: 330,
      runwayLength: 1260,
      runwayWidth: 40,
      hasTower: true,
      hasCity: false,
      towerOffset: [100, 0, 48],
    },
    {
      id: 'faor',
      icao: 'FAOR',
      name: 'Red Mesa',
      x: 4600,
      z: 4300,
      elevation: 240,
      headingDeg: 70,
      runwayLength: 1380,
      runwayWidth: 44,
      hasTower: true,
      hasCity: false,
      towerOffset: [108, 0, 54],
    },
    {
      id: 'fact',
      icao: 'FACT',
      name: 'Cape Harbor',
      x: -4200,
      z: 4800,
      elevation: 18,
      headingDeg: 160,
      runwayLength: 1350,
      runwayWidth: 44,
      hasTower: false,
      hasCity: false,
      towerOffset: [84, 0, 42],
    },
  ],
  asia: [
    {
      id: 'rjtt',
      icao: 'RJTT',
      name: 'Imperial Hub',
      x: 0,
      z: 0,
      elevation: 28,
      headingDeg: 0,
      runwayLength: 1900,
      runwayWidth: 52,
      hasTower: true,
      hasCity: true,
      towerOffset: [165, 0, 120],
    },
    {
      id: 'vhhh',
      icao: 'VHHH',
      name: 'Dragon Bay',
      x: 5100,
      z: 3800,
      elevation: 18,
      headingDeg: 60,
      runwayLength: 1440,
      runwayWidth: 46,
      hasTower: true,
      hasCity: false,
      towerOffset: [112, 0, 58],
    },
    {
      id: 'vnkt',
      icao: 'VNKT',
      name: 'Himalaya Strip',
      x: -3200,
      z: -5200,
      elevation: 480,
      headingDeg: 290,
      runwayLength: 1220,
      runwayWidth: 40,
      hasTower: true,
      hasCity: false,
      towerOffset: [98, 0, 48],
    },
    {
      id: 'omdb',
      icao: 'OMDB',
      name: 'Golden Basin',
      x: -5200,
      z: 3200,
      elevation: 32,
      headingDeg: 105,
      runwayLength: 1460,
      runwayWidth: 46,
      hasTower: true,
      hasCity: false,
      towerOffset: [112, 0, 58],
    },
    {
      id: 'rksi',
      icao: 'RKSI',
      name: 'Jade Terrace',
      x: 4200,
      z: -4400,
      elevation: 190,
      headingDeg: 15,
      runwayLength: 1340,
      runwayWidth: 42,
      hasTower: false,
      hasCity: false,
      towerOffset: [84, 0, 42],
    },
  ],
  oceania: [
    {
      id: 'yssy',
      icao: 'YSSY',
      name: 'Sydney Harbor',
      x: 0,
      z: 0,
      elevation: 28,
      headingDeg: 0,
      runwayLength: 1900,
      runwayWidth: 52,
      hasTower: true,
      hasCity: true,
      towerOffset: [165, 0, 120],
    },
    {
      id: 'ybcs',
      icao: 'YBCS',
      name: 'Coral Lagoon',
      x: -3800,
      z: 4700,
      elevation: 16,
      headingDeg: 55,
      runwayLength: 1380,
      runwayWidth: 44,
      hasTower: true,
      hasCity: false,
      towerOffset: [108, 0, 56],
    },
    {
      id: 'yaye',
      icao: 'YAYE',
      name: 'Uluru Strip',
      x: 3400,
      z: -3900,
      elevation: 145,
      headingDeg: 340,
      runwayLength: 1320,
      runwayWidth: 42,
      hasTower: true,
      hasCity: false,
      towerOffset: [104, 0, 52],
    },
    {
      id: 'nzqn',
      icao: 'NZQN',
      name: 'Southern Peaks',
      x: 4900,
      z: 4100,
      elevation: 260,
      headingDeg: 25,
      runwayLength: 1260,
      runwayWidth: 40,
      hasTower: true,
      hasCity: false,
      towerOffset: [100, 0, 50],
    },
    {
      id: 'ypph',
      icao: 'YPPH',
      name: 'Outback West',
      x: -5300,
      z: -3200,
      elevation: 38,
      headingDeg: 125,
      runwayLength: 1380,
      runwayWidth: 44,
      hasTower: false,
      hasCity: false,
      towerOffset: [84, 0, 42],
    },
  ],
  antarctica: [
    {
      id: 'nzcm',
      icao: 'NZCM',
      name: 'McMurdo Main',
      x: 0,
      z: 0,
      elevation: 28,
      headingDeg: 0,
      runwayLength: 1900,
      runwayWidth: 52,
      hasTower: true,
      hasCity: true,
      towerOffset: [165, 0, 120],
    },
    {
      id: 'nvok',
      icao: 'NVOK',
      name: 'Vostok Shelf',
      x: -4400,
      z: -4800,
      elevation: 210,
      headingDeg: 30,
      runwayLength: 1360,
      runwayWidth: 44,
      hasTower: true,
      hasCity: false,
      towerOffset: [106, 0, 54],
    },
    {
      id: 'sawb',
      icao: 'SAWB',
      name: 'Glacier Ridge',
      x: 4900,
      z: -4300,
      elevation: 360,
      headingDeg: 305,
      runwayLength: 1260,
      runwayWidth: 42,
      hasTower: true,
      hasCity: false,
      towerOffset: [102, 0, 50],
    },
    {
      id: 'scrm',
      icao: 'SCRM',
      name: 'Polar Bay',
      x: -4600,
      z: 4100,
      elevation: 22,
      headingDeg: 80,
      runwayLength: 1360,
      runwayWidth: 44,
      hasTower: true,
      hasCity: false,
      towerOffset: [108, 0, 56],
    },
    {
      id: 'nzsp',
      icao: 'NZSP',
      name: 'Frost Summit',
      x: 3900,
      z: 4900,
      elevation: 290,
      headingDeg: 140,
      runwayLength: 1280,
      runwayWidth: 40,
      hasTower: false,
      hasCity: false,
      towerOffset: [84, 0, 42],
    },
  ],
};

export const AIRPORTS: AirportDef[] = CONTINENT_AIRPORTS.north_america.map((a) => ({ ...a }));

export function applyActiveContinentAirports(continentId: ContinentId): AirportDef[] {
  const next = CONTINENT_AIRPORTS[continentId] || CONTINENT_AIRPORTS.north_america;
  AIRPORTS.length = 0;
  for (const a of next) AIRPORTS.push({ ...a });
  return AIRPORTS;
}

export function getAirportRunwayNumbers(headingDeg: number): [string, string] {
  const norm = ((Math.round(headingDeg / 10) % 36) + 36) % 36 || 36;
  const opp = ((norm + 17) % 36) + 1;
  return [String(norm).padStart(2, '0'), String(opp).padStart(2, '0')];
}

export interface SpawnPreset {
  id: SpawnId;
  label: string;
  subtitle: string;
  x: number;
  y: number; // height above terrain/runway
  z: number;
  headingDeg: number;
  airspeedKts: number;
  throttle: number;
  gearDown: boolean;
  flaps: number;
  airborne: boolean;
}

export const SPAWN_PRESETS: SpawnPreset[] = [
  {
    id: 'kslv_runway',
    label: 'KSLV Runway',
    subtitle: 'Skyline Valley · Cold Ready',
    x: 0,
    y: 0,
    z: 820,
    headingDeg: 0,
    airspeedKts: 0,
    throttle: 0,
    gearDown: true,
    flaps: 0,
    airborne: false,
  },
  {
    id: 'kslv_approach',
    label: 'KSLV Approach',
    subtitle: 'Final · 3 nm out',
    x: 0,
    y: 260,
    z: 4200,
    headingDeg: 0,
    airspeedKts: 125,
    throttle: 0.56,
    gearDown: true,
    flaps: 1,
    airborne: true,
  },
  {
    id: 'kbay_runway',
    label: 'KBAY Coastal',
    subtitle: 'Emerald Bay · Oceanfront',
    x: -5400 - Math.sin((35 * Math.PI) / 180) * 560,
    y: 0,
    z: -4800 + Math.cos((35 * Math.PI) / 180) * 560,
    headingDeg: 35,
    airspeedKts: 0,
    throttle: 0,
    gearDown: true,
    flaps: 0,
    airborne: false,
  },
  {
    id: 'kmnt_approach',
    label: 'KMNT Alpine',
    subtitle: 'Mountain Ridge · Airborne',
    x: 2800,
    y: 780,
    z: -3200,
    headingDeg: 325,
    airspeedKts: 135,
    throttle: 0.65,
    gearDown: false,
    flaps: 0,
    airborne: true,
  },
  {
    id: 'scenic_cruise',
    label: 'Alpine Cruise',
    subtitle: 'High Altitude · Clear Vista',
    x: -1400,
    y: 1220,
    z: -1600,
    headingDeg: 48,
    airspeedKts: 170,
    throttle: 0.72,
    gearDown: false,
    flaps: 0,
    airborne: true,
  },
];

// Deterministic fast value noise for exact terrain height matching across physics & geometry
function hash2(ix: number, iz: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function valueNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm(x: number, z: number, octaves = 5): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise(x * freq, z * freq);
    norm += amp;
    freq *= 2.04;
    amp *= 0.48;
  }
  return val / norm;
}

function ridgeFbm(x: number, z: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(valueNoise(x * freq, z * freq) * 2 - 1);
    val += amp * n * n;
    norm += amp;
    freq *= 2.1;
    amp *= 0.46;
  }
  return val / norm;
}

/**
 * Exact raw terrain height (before airport flattening), combining:
 * - Scenic western ocean bay & coastal delta
 * - Central rolling valley
 * - Dramatic northeastern & eastern snow-capped alpine range
 * - Southern foothills
 */
export function getTerrainHeightRaw(x: number, z: number): number {
  const c = activeTerrainContinent;
  const s = 0.00018;
  const coastNoise = (fbm(x * 0.00022 + 3.1, z * 0.00022 - 1.7, 3) - 0.5) * 3200;
  let h = 0;

  if (c === 'south_america') {
    // Amazon River basin winding diagonally + towering western/southern Andes wall
    const base = fbm(x * s + 31.4, z * s + 12.8, 5);
    const detail = fbm(x * 0.00085 + 9.2, z * 0.00085 - 4.1, 3);
    const andes = ridgeFbm(x * 0.00028 + 14.3, z * 0.00028 + 5.6, 4);
    const eastOcean = smoothstep(2200, 6800, x - z * 0.25 + coastNoise * 0.5);
    const andesBelt = smoothstep(-400, -5600, x + z * 0.18 + coastNoise * 0.25);
    const southPeaks = smoothstep(-600, 6400, z + coastNoise * 0.25);
    const mWeight = Math.min(1, andesBelt * 0.95 + southPeaks * 0.48);

    h = (base - 0.28) * 115 + (detail - 0.5) * 38;
    h += mWeight * (andes * 1580 + base * 280);

    // Winding wide Amazon river cutting across the lush lowlands
    const riverCenterZ = Math.sin(x * 0.00042 + 0.6) * 1900 - 1100;
    const riverDist = Math.abs(z - riverCenterZ);
    const inLowlands = 1 - smoothstep(-1400, -4000, x);
    const riverCarve = (1 - smoothstep(220, 720, riverDist)) * inLowlands;
    h = h * (1 - riverCarve * 0.92) - riverCarve * 24;

    h = h * (1 - eastOcean) + (-52 - base * 26) * eastOcean;
  } else if (c === 'europe') {
    // Dramatic northern fjords + rolling green central plains + jagged eastern/southern Alps
    const base = fbm(x * s - 18.2, z * s + 27.9, 5);
    const detail = fbm(x * 0.0009 - 7.4, z * 0.0009 + 11.3, 3);
    const alps = ridgeFbm(x * 0.00031 - 5.2, z * 0.00031 + 19.7, 4);
    const northSea = smoothstep(-800, -5400, z - Math.abs(x) * 0.12 + coastNoise * 0.55);
    const fjordWave = Math.sin(x * 0.0014 + base * 3.8);
    const fjordCarve = smoothstep(0.55, 0.92, fjordWave) * (1 - smoothstep(-2800, -100, z));

    const alpsBelt = smoothstep(900, 5800, x * 0.65 + z * 0.58 + coastNoise * 0.35);
    h = (base - 0.31) * 150 + (detail - 0.5) * 44;
    h += alpsBelt * (alps * 1650 + 180);
    h = h * (1 - fjordCarve * 0.85) - fjordCarve * 38;
    h = h * (1 - northSea) + (-48 - base * 24) * northSea;
  } else if (c === 'africa') {
    // Sweeping wind-rippled Sahara dunes + flat-topped Red Mesas + Rift canyon + shimmering oasis
    const base = fbm(x * s + 52.3, z * s - 41.7, 5);
    const detail = fbm(x * 0.00075 + 21.1, z * 0.00075 - 15.6, 3);
    const dunes = Math.sin((x * 0.0013 + z * 0.0007) + base * 4.5) * 0.5 + 0.5;
    const rawMesa = fbm(x * 0.00024 - 11.2, z * 0.00024 + 8.4, 3);
    // Flat-topped mesa terrace shaping
    const mesaStep = smoothstep(0.46, 0.6, rawMesa) * 280 + smoothstep(0.62, 0.72, rawMesa) * 380;
    const kiliDist = Math.hypot(x - 3600, z + 3800);
    const kili = (1 - smoothstep(450, 2600, kiliDist)) * (720 + ridgeFbm(x * 0.0004, z * 0.0004, 3) * 620);

    h = 22 + base * 95 + dunes * 48 + (detail - 0.5) * 24 + mesaStep + kili;

    // Carve coastal ocean to the west & shimmering oasis pool east-south
    const westSea = smoothstep(-2800, -6800, x + coastNoise * 0.45);
    const oasisDist = Math.hypot((x - 1650) * 1.1, (z - 1900) * 0.9);
    const oasisCarve = 1 - smoothstep(260, 820, oasisDist);
    h = h * (1 - oasisCarve * 0.95) - oasisCarve * 18;
    h = h * (1 - westSea) + (-48 - base * 22) * westSea;
  } else if (c === 'asia') {
    // Himalayan northern snow wall + dramatic steep karst pillars + eastern Dragon Bay archipelago
    const base = fbm(x * s - 64.1, z * s - 29.3, 5);
    const detail = fbm(x * 0.0011 + 4.8, z * 0.0011 + 8.2, 3);
    const himalaya = ridgeFbm(x * 0.00026 + 22.1, z * 0.00026 - 14.5, 4);
    const karstNoise = ridgeFbm(x * 0.00058 + 7.4, z * 0.00058 + 3.1, 3);
    const karstPillars = Math.pow(Math.max(0, karstNoise - 0.48) / 0.52, 2.2) * 620;

    const northWall = smoothstep(-400, -6200, z + coastNoise * 0.35);
    const eastBay = smoothstep(2600, 6800, x + z * 0.28 + coastNoise * 0.55);
    const dragonIsland = 1 - smoothstep(550, 1750, Math.hypot(x - 6200, z - 2800));

    h = (base - 0.3) * 130 + (detail - 0.5) * 32 + karstPillars;
    h += northWall * (himalaya * 1780 + 260);
    h = h * (1 - eastBay) + (-45 - base * 25) * eastBay;
    h += dragonIsland * (220 + karstPillars * 0.7);
  } else if (c === 'oceania') {
    // Sun-baked Outback plains + iconic giant red monoliths/mesas + turquoise coral lagoon islands
    const base = fbm(x * s + 88.2, z * s + 33.4, 4);
    const detail = fbm(x * 0.0008 - 12.1, z * 0.0008 + 6.4, 3);
    // Giant red monoliths (Uluru-inspired ridges)
    const mono1 = (1 - smoothstep(520, 1450, Math.hypot((x - 2450) * 0.85, (z + 2350) * 1.15))) * 460;
    const mono2 = (1 - smoothstep(420, 1200, Math.hypot((x + 2800) * 1.1, (z - 2800) * 0.9))) * 390;
    const mono3 = (1 - smoothstep(650, 1850, Math.hypot((x - 3600) * 0.95, (z - 2100) * 1.05))) * 520;
    const rangeNE = smoothstep(2400, 7200, x - z * 0.4) * ridgeFbm(x * 0.00028, z * 0.00028, 3) * 860;

    h = 18 + (base - 0.25) * 95 + (detail - 0.5) * 26 + mono1 + mono2 + mono3 + rangeNE;

    // Turquoise Coral Lagoon opening south/southwest
    const southLagoon = smoothstep(1800, 6200, z - x * 0.22 + coastNoise * 0.45);
    const reefAtoll = 1 - smoothstep(380, 1200, Math.hypot(x + 1200, z - 4600));
    h = h * (1 - southLagoon) + (-36 - base * 16) * southLagoon;
    h += reefAtoll * 85;
  } else if (c === 'antarctica') {
    // Frozen flat ice shelves + towering serrated glacial spires + deep polar fjord channels
    const base = fbm(x * s - 92.6, z * s + 71.2, 4);
    const detail = fbm(x * 0.00095 + 16.5, z * 0.00095 - 9.8, 3);
    const spires = ridgeFbm(x * 0.00034 + 19.2, z * 0.00034 + 41.3, 4);
    const shelf = 28 + (base - 0.35) * 42 + (detail - 0.5) * 18;
    const outerPeaks = smoothstep(2400, 6400, Math.hypot(x - 1600, z + 1800));
    const iceWall = smoothstep(-2200, 4800, x * 0.55 - z * 0.55 + coastNoise * 0.35);

    h = shelf + Math.max(0, outerPeaks * 0.7 + iceWall * 0.5) * (spires * 1420 + 180);

    // Deep icy channel west-southwest
    const channel = smoothstep(-1800, -5600, x + z * 0.3 + coastNoise * 0.4);
    h = h * (1 - channel) + (-56 - base * 22) * channel;
  } else {
    // North America: classic western ocean bay, central valley & Rocky Mountain snow peaks
    const base = fbm(x * s + 11.7, z * s - 4.3, 5);
    const detail = fbm(x * 0.00085 - 3.1, z * 0.00085 + 7.2, 3);
    const ridges = ridgeFbm(x * 0.00024 + 2.5, z * 0.00024 - 1.9, 4);

    const seaFactor = smoothstep(-1600, -5200, x + z * 0.28 + coastNoise);
    const eastBelt = smoothstep(-600, 5600, x - z * 0.35 + coastNoise * 0.45);
    const northPeaks = smoothstep(2000, -6800, z + coastNoise * 0.35);
    const mountainWeight = Math.min(1, eastBelt * 0.92 + northPeaks * 0.42);

    const distIsland = Math.hypot(x + 8800, z + 1500);
    const islandMask = 1 - smoothstep(1100, 3200, distIsland);

    h = (base - 0.32) * 140 + (detail - 0.5) * 40;
    h += mountainWeight * (ridges * 1480 + base * 220);
    h += islandMask * (ridges * 520 + 180);

    const bayDist = Math.hypot((x + 3300) * 1.15, (z - 400) * 0.85);
    const bayCarve = 1 - smoothstep(1100, 2600, bayDist);
    h = h * (1 - bayCarve * 0.95) - bayCarve * 42;
    h = h * (1 - seaFactor) + (-55 - base * 25) * seaFactor;
  }

  // Keep gentle coastal peninsula for North America's KBAY & dry elevated plain under city (-1250, -320)
  if (c === 'north_america') {
    const kbayDist = Math.hypot(x + 5400, z + 4800);
    const kbayBoost = 1 - smoothstep(700, 1800, kbayDist);
    h = h * (1 - kbayBoost * 0.85) + 18 * kbayBoost * 0.85;
  }

  const cityDist = Math.hypot(x + 1250, z + 260);
  const cityPad = 1 - smoothstep(680, 1280, cityDist);
  h = h * (1 - cityPad * 0.78) + 28 * cityPad * 0.78;

  // Soft outer rim fade down to sea at very far edges (>11km) so horizon never shows cliffs ending
  const radial = Math.hypot(x, z);
  const rimFade = smoothstep(10400, 12800, radial);
  h = h * (1 - rimFade) + (-22) * rimFade;

  return h;
}

/**
 * Exact authoritative ground height including flattened airport plateaus & military base pads.
 * Shared by terrain geometry, tree/cabin/house placement, and aircraft collision physics!
 */
export function getTerrainHeight(x: number, z: number): number {
  let h = getTerrainHeightRaw(x, z);

  // 1. Keep military base compounds, runways & wide surrounding area dead-flat.
  // Any base sitting near an international airport (like Allied HQ beside KSLV) locks to that airport's exact elevation
  // so no hillside or raised base terrace ever cuts across the airport!
  for (let i = 0; i < baseFlattenZones.length; i++) {
    const bz = baseFlattenZones[i];
    const rad = (bz.runwayHeadingDeg * Math.PI) / 180;
    const dx = x - bz.x;
    const dz = z - bz.z;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const localX = dx * cos + dz * sin;
    const localZ = -dx * sin + dz * cos;
    const midX = bz.runwayOffsetX * 0.42;

    if (bz.isIsland) {
      const ex = (localX - midX) / 365;
      const ez = localZ / 495;
      const ed = Math.hypot(ex, ez);
      if (ed < 2.38) {
        const targetH = bz.islandElevation ?? 28;
        if (ed <= 1.04) {
          h = targetH;
        } else if (ed < 1.54) {
          const drop = smoothstep(1.04, 1.54, ed);
          h = targetH * (1 - drop) + -26 * drop;
        } else if (ed < 1.98) {
          h = Math.min(h, -26);
        } else {
          const outBlend = smoothstep(1.98, 2.38, ed);
          h = Math.min(h, -26) * (1 - outBlend) + h * outBlend;
        }
      }
      continue;
    }

    const halfW = Math.max(320, bz.runwayOffsetX * 0.5 + bz.runwayWidth * 0.5 + 235);
    const halfL = bz.runwayLength * 0.5 + 290;
    const ox = Math.max(0, Math.abs(localX - midX) - halfW);
    const oz = Math.max(0, Math.abs(localZ) - halfL);
    const dist = Math.hypot(ox, oz);
    if (dist < 460) {
      const blend = 1 - smoothstep(0, 460, dist);
      const targetH = getBaseTargetElevation(bz);
      h = h * (1 - blend) + targetH * blend;
    }
  }

  // 2. Final pass: Flatten airport plateaus LAST with generous wide margins covering
  // runway, approach ends, taxiway apron, hangars, terminal, and control tower cleanly.
  for (let i = 0; i < AIRPORTS.length; i++) {
    const ap = AIRPORTS[i];
    const rad = (ap.headingDeg * Math.PI) / 180;
    const dx = x - ap.x;
    const dz = z - ap.z;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const localX = dx * cos + dz * sin;
    const localZ = -dx * sin + dz * cos;

    // Extra margin on +X (apron/hangars/terminal/tower) and ±Z (approach lighting) so grid triangles stay dead-flat
    const halfW = ap.runwayWidth * 0.5 + (ap.hasCity ? 410 : 280);
    const halfL = ap.runwayLength * 0.5 + 340;

    const ox = Math.max(0, Math.abs(localX) - halfW);
    const oz = Math.max(0, Math.abs(localZ) - halfL);
    const dist = Math.hypot(ox, oz);
    if (dist < 720) {
      const blend = 1 - smoothstep(0, 720, dist);
      h = h * (1 - blend) + ap.elevation * blend;
    }
  }

  return h;
}

export function getGroundOrWaterHeight(x: number, z: number): number {
  return Math.max(WATER_LEVEL, getTerrainHeight(x, z));
}

export interface WaypointDef {
  id: number;
  x: number;
  y: number;
  z: number;
  label: string;
}

/**
 * Scenic flight circuit through the bay, valley, and alpine pass.
 */
export function buildWaypoints(): WaypointDef[] {
  const pts: Array<[number, number, number, string]> = [
    [0, 180, -1450, 'Departure Gate'],
    [-1900, 320, -3000, 'Emerald Channel'],
    [-4600, 290, -4100, 'Bay Overfly'],
    [-2100, 560, -6400, 'North Ridge'],
    [1800, 860, -6900, 'Glacier Pass'],
    [4100, 740, -4600, 'Alpine Approach'],
    [3200, 580, -1100, 'East Canyon'],
    [1200, 360, 2200, 'Base Turn'],
    [0, 220, 2600, 'Final KSLV'],
  ];
  return pts.map(([x, y, z, label], idx) => ({
    id: idx + 1,
    x,
    y: Math.max(y, getTerrainHeight(x, z) + 95),
    z,
    label,
  }));
}

export const WAYPOINTS: WaypointDef[] = buildWaypoints();

export function isOnAnyRunway(x: number, z: number): boolean {
  for (const ap of AIRPORTS) {
    const rad = (ap.headingDeg * Math.PI) / 180;
    const dx = x - ap.x;
    const dz = z - ap.z;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const localX = dx * cos + dz * sin;
    const localZ = -dx * sin + dz * cos;
    if (
      Math.abs(localX) <= ap.runwayWidth * 0.65 &&
      Math.abs(localZ) <= ap.runwayLength * 0.54
    ) {
      return true;
    }
  }
  for (const bz of baseFlattenZones) {
    const rad = (bz.runwayHeadingDeg * Math.PI) / 180;
    const dx = x - bz.x;
    const dz = z - bz.z;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const localX = dx * cos + dz * sin;
    const localZ = -dx * sin + dz * cos;
    if (
      Math.abs(localX - bz.runwayOffsetX) <= bz.runwayWidth * 0.72 &&
      Math.abs(localZ) <= bz.runwayLength * 0.56
    ) {
      return true;
    }
  }
  return false;
}

export function isNearAnyAirport(x: number, z: number, margin = 420): boolean {
  for (const ap of AIRPORTS) {
    const rad = (ap.headingDeg * Math.PI) / 180;
    const dx = x - ap.x;
    const dz = z - ap.z;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const localX = dx * cos + dz * sin;
    const localZ = -dx * sin + dz * cos;
    if (
      Math.abs(localX) <= ap.runwayWidth * 0.5 + margin &&
      Math.abs(localZ) <= ap.runwayLength * 0.5 + margin
    ) {
      return true;
    }
  }
  return false;
}
