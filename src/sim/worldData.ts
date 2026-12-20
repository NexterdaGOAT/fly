import type { AirportDef, SpawnId } from './types';

export const WORLD_SIZE = 26000; // 26km x 26km playable world
export const WATER_LEVEL = 0;
export const METERS_TO_FEET = 3.28084;
export const MPS_TO_KTS = 1.94384;
export const METERS_TO_NM = 0.000539957;

export const AIRPORTS: AirportDef[] = [
  {
    id: 'kslv',
    icao: 'KSLV',
    name: 'Skyline Valley',
    x: 0,
    z: 0,
    elevation: 28,
    headingDeg: 0, // aligned north-south (-Z)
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
];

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
  const s = 0.00018;
  const base = fbm(x * s + 11.7, z * s - 4.3, 5);
  const detail = fbm(x * 0.00085 - 3.1, z * 0.00085 + 7.2, 3);
  const ridges = ridgeFbm(x * 0.00024 + 2.5, z * 0.00024 - 1.9, 4);

  // Coastline mask: ocean opens toward west (-X) and south-west
  const coastNoise = (fbm(x * 0.00022, z * 0.00022, 3) - 0.5) * 3200;
  const seaFactor = smoothstep(-1600, -5200, x + z * 0.28 + coastNoise);

  // Big alpine mountain belt to the east and north-east
  const eastBelt = smoothstep(-600, 5600, x - z * 0.35 + coastNoise * 0.45);
  const northPeaks = smoothstep(2000, -6800, z + coastNoise * 0.35);
  const mountainWeight = Math.min(1, eastBelt * 0.92 + northPeaks * 0.42);

  // Secondary dramatic peak cluster northwest of bay across channel
  const distIsland = Math.hypot(x + 8800, z + 1500);
  const islandMask = 1 - smoothstep(1100, 3200, distIsland);

  let h = (base - 0.32) * 140 + (detail - 0.5) * 40;
  h += mountainWeight * (ridges * 1480 + base * 220);
  h += islandMask * (ridges * 520 + 180);

  // Carve shimmering bay west of KSLV
  const bayDist = Math.hypot((x + 3300) * 1.15, (z - 400) * 0.85);
  const bayCarve = 1 - smoothstep(1100, 2600, bayDist);
  h = h * (1 - bayCarve * 0.95) - bayCarve * 42;

  // Push outer west ocean below water level
  h = h * (1 - seaFactor) + (-55 - base * 25) * seaFactor;

  // Gentle coastal peninsula for KBAY
  const kbayDist = Math.hypot(x + 5400, z + 4800);
  const kbayBoost = 1 - smoothstep(700, 1800, kbayDist);
  h = h * (1 - kbayBoost * 0.85) + 18 * kbayBoost * 0.85;

  // Soft outer rim fade down to sea at very far edges (>11km) so horizon never shows cliffs ending
  const radial = Math.hypot(x, z);
  const rimFade = smoothstep(10400, 12800, radial);
  h = h * (1 - rimFade) + (-22) * rimFade;

  return h;
}

/**
 * Exact authoritative ground height including flattened airport plateaus.
 * Shared by terrain geometry, tree/building placement, and aircraft collision physics!
 */
export function getTerrainHeight(x: number, z: number): number {
  let h = getTerrainHeightRaw(x, z);

  for (let i = 0; i < AIRPORTS.length; i++) {
    const ap = AIRPORTS[i];
    const rad = (ap.headingDeg * Math.PI) / 180;
    const dx = x - ap.x;
    const dz = z - ap.z;
    // Transform into airport local space where localZ aligns with runway length (inverse of rotation.y = -rad)
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const localX = dx * cos + dz * sin;
    const localZ = -dx * sin + dz * cos;

    const halfW = ap.runwayWidth * 0.5 + 240;
    const halfL = ap.runwayLength * 0.5 + 260;

    // Rectangular signed distance with smooth falloff apron
    const ox = Math.max(0, Math.abs(localX) - halfW);
    const oz = Math.max(0, Math.abs(localZ) - halfL);
    const dist = Math.hypot(ox, oz);
    if (dist < 620) {
      const blend = 1 - smoothstep(0, 620, dist);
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
