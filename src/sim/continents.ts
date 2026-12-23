import type { WeatherPreset } from './types';

export type ContinentId =
  | 'north_america'
  | 'south_america'
  | 'europe'
  | 'africa'
  | 'asia'
  | 'oceania'
  | 'antarctica';

export interface ContinentAIProfile {
  label: string;
  tier: number; // 1..7
  hpMult: number;
  damageMult: number;
  speedMult: number;
  fireRateMult: number;
  turnRateMult: number;
  leadAccuracy: number; // 0..1 predictive target leading
  evasionChance: number; // 0..1 defensive break / strafe
  missileChance: number; // 0..1 chance to fire homing missile (jet/tank)
  burstCount: number; // 1..3 rounds per volley
  detectionMult: number;
  projectileSpeedMult: number;
  rewardMult: number;
}

export interface ContinentEnemyLoadout {
  planeId: string;
  vehicleId: string;
  weaponId: string;
  planeName: string;
  vehicleName: string;
  weaponName: string;
}

export interface ContinentDef {
  id: ContinentId;
  name: string;
  theater: string;
  difficulty: 'Standard' | 'Elevated' | 'Hard' | 'Severe' | 'Final';
  weather: WeatherPreset;
  timeOfDay: number;
  enemyTickets: number;
  allyTickets: number;
  enemyDamageMult: number;
  enemyLoadout: ContinentEnemyLoadout;
  aiProfile: ContinentAIProfile;
  terrainTint: string; // multiplies terrain vertex colors for distinct continent biome
  forestTint: string;
  waterDeep: string;
  waterShallow: string;
  sectorNames: [string, string, string];
  mapCenter: [number, number]; // SVG coordinates inside 1000x520 world map
  mapPath: string; // crisp stylized continent silhouette
  description: string;
  order: number;
}

export const CONTINENTS: ContinentDef[] = [
  {
    id: 'north_america',
    order: 1,
    name: 'North America',
    theater: 'Skyline Valley & Alpine Front',
    difficulty: 'Standard',
    weather: 'fair',
    timeOfDay: 10.2,
    enemyTickets: 420,
    allyTickets: 500,
    enemyDamageMult: 0.85,
    enemyLoadout: {
      planeId: 'p_skyhawk',
      vehicleId: 'v_scout',
      weaponId: 'w_m4',
      planeName: 'Skyhawk 172',
      vehicleName: 'Atlas 4x4 Scout',
      weaponName: 'M4A1 Tactical',
    },
    aiProfile: {
      label: 'Cadet AI',
      tier: 1,
      hpMult: 1.0,
      damageMult: 0.82,
      speedMult: 0.9,
      fireRateMult: 0.86,
      turnRateMult: 0.86,
      leadAccuracy: 0.14,
      evasionChance: 0.05,
      missileChance: 0.0,
      burstCount: 1,
      detectionMult: 0.9,
      projectileSpeedMult: 0.95,
      rewardMult: 1.0,
    },
    terrainTint: '#ffffff',
    forestTint: '#2f5a33',
    waterDeep: '#0c2f4f',
    waterShallow: '#195d7d',
    sectorNames: ['Skyline Airbase', 'Harbor Coast', 'Alpine Pass'],
    mapCenter: [210, 165],
    mapPath:
      'M 80,95 L 155,70 L 265,68 L 320,95 L 305,135 L 270,152 L 260,185 L 222,222 L 195,248 L 168,238 L 150,200 L 122,175 L 95,142 Z',
    description: 'Temperate valleys, pine forests, and coastal runways — ideal beachhead facing Cadet AI in light scout gear.',
  },
  {
    id: 'south_america',
    order: 2,
    name: 'South America',
    theater: 'Amazon Basin & Andes Ridge',
    difficulty: 'Standard',
    weather: 'fog',
    timeOfDay: 15.8,
    enemyTickets: 480,
    allyTickets: 500,
    enemyDamageMult: 0.95,
    enemyLoadout: {
      planeId: 'p_falcon',
      vehicleId: 'v_mrap',
      weaponId: 'w_ak74',
      planeName: 'Falcon F-16',
      vehicleName: 'Cougar MRAP',
      weaponName: 'AK-74M Spec',
    },
    aiProfile: {
      label: 'Skirmisher AI',
      tier: 2,
      hpMult: 1.2,
      damageMult: 0.98,
      speedMult: 0.99,
      fireRateMult: 1.0,
      turnRateMult: 0.98,
      leadAccuracy: 0.3,
      evasionChance: 0.14,
      missileChance: 0.06,
      burstCount: 1,
      detectionMult: 1.0,
      projectileSpeedMult: 1.04,
      rewardMult: 1.22,
    },
    terrainTint: '#b8e0b2',
    forestTint: '#1f4d27',
    waterDeep: '#0b3545',
    waterShallow: '#1b6d6b',
    sectorNames: ['Emerald Outpost', 'Canopy Crossing', 'Andes Citadel'],
    mapCenter: [295, 345],
    mapPath:
      'M 248,255 L 298,252 L 348,288 L 352,332 L 326,385 L 302,438 L 276,435 L 264,380 L 245,330 L 235,285 Z',
    description: 'Jungle haze and Andean ridges defended by Falcon fighters, Cougar MRAPs, and AK-74M squads.',
  },
  {
    id: 'europe',
    order: 3,
    name: 'Europe',
    theater: 'Nordic Fjords & Iron Coast',
    difficulty: 'Elevated',
    weather: 'overcast',
    timeOfDay: 11.4,
    enemyTickets: 540,
    allyTickets: 500,
    enemyDamageMult: 1.05,
    enemyLoadout: {
      planeId: 'p_typhoon',
      vehicleId: 'v_bradley',
      weaponId: 'w_scar',
      planeName: 'Eurofighter Typhoon',
      vehicleName: 'Bradley IFV',
      weaponName: 'SCAR-H Heavy',
    },
    aiProfile: {
      label: 'Veteran AI',
      tier: 3,
      hpMult: 1.42,
      damageMult: 1.12,
      speedMult: 1.08,
      fireRateMult: 1.14,
      turnRateMult: 1.1,
      leadAccuracy: 0.48,
      evasionChance: 0.24,
      missileChance: 0.14,
      burstCount: 2,
      detectionMult: 1.12,
      projectileSpeedMult: 1.14,
      rewardMult: 1.48,
    },
    terrainTint: '#cbd8e6',
    forestTint: '#364d3e',
    waterDeep: '#0f253c',
    waterShallow: '#284a63',
    sectorNames: ['North Bastion', 'Channel Dock', 'Iron Ridge'],
    mapCenter: [505, 132],
    mapPath:
      'M 442,102 L 495,72 L 560,78 L 578,125 L 555,158 L 515,172 L 480,165 L 448,148 L 434,125 Z',
    description: 'Overcast maritime fortresses guarded by Typhoon jets, Bradley IFVs, and Veteran SCAR-H fireteams.',
  },
  {
    id: 'africa',
    order: 4,
    name: 'Africa',
    theater: 'Sahara Dunes & Red Canyon',
    difficulty: 'Elevated',
    weather: 'clear',
    timeOfDay: 13.0,
    enemyTickets: 580,
    allyTickets: 500,
    enemyDamageMult: 1.12,
    enemyLoadout: {
      planeId: 'p_a10',
      vehicleId: 'v_gepard',
      weaponId: 'w_m249',
      planeName: 'Thunderbolt A-10',
      vehicleName: 'Gepard AA Flak',
      weaponName: 'M249 SAW',
    },
    aiProfile: {
      label: 'Hunter AI',
      tier: 4,
      hpMult: 1.65,
      damageMult: 1.26,
      speedMult: 1.15,
      fireRateMult: 1.28,
      turnRateMult: 1.2,
      leadAccuracy: 0.62,
      evasionChance: 0.34,
      missileChance: 0.22,
      burstCount: 2,
      detectionMult: 1.22,
      projectileSpeedMult: 1.22,
      rewardMult: 1.75,
    },
    terrainTint: '#f5cfa0',
    forestTint: '#877647',
    waterDeep: '#0b2d47',
    waterShallow: '#1f6480',
    sectorNames: ['Oasis Forward', 'Dune Ridge', 'Red Mesa'],
    mapCenter: [518, 285],
    mapPath:
      'M 435,198 L 502,190 L 565,205 L 598,258 L 576,320 L 548,386 L 510,398 L 482,350 L 456,292 L 424,252 Z',
    description: 'Clear desert skies patrolled by A-10 strikers, Gepard AA flak tanks, and Hunter SAW gunners.',
  },
  {
    id: 'asia',
    order: 5,
    name: 'Asia',
    theater: 'Jade Highlands & Dragon Bay',
    difficulty: 'Hard',
    weather: 'fair',
    timeOfDay: 17.4,
    enemyTickets: 640,
    allyTickets: 500,
    enemyDamageMult: 1.2,
    enemyLoadout: {
      planeId: 'p_su35',
      vehicleId: 'v_t90',
      weaponId: 'w_mg3',
      planeName: 'Flanker Su-35',
      vehicleName: 'Ironclad T-90',
      weaponName: 'MG3 Viper',
    },
    aiProfile: {
      label: 'Ace Wing AI',
      tier: 5,
      hpMult: 1.92,
      damageMult: 1.4,
      speedMult: 1.23,
      fireRateMult: 1.42,
      turnRateMult: 1.3,
      leadAccuracy: 0.74,
      evasionChance: 0.44,
      missileChance: 0.3,
      burstCount: 3,
      detectionMult: 1.32,
      projectileSpeedMult: 1.3,
      rewardMult: 2.05,
    },
    terrainTint: '#e8d8c4',
    forestTint: '#3e543a',
    waterDeep: '#0d263d',
    waterShallow: '#1e5c72',
    sectorNames: ['Jade Harbor', 'Sky Fortress', 'Dragon Pass'],
    mapCenter: [722, 168],
    mapPath:
      'M 588,82 L 690,64 L 820,76 L 872,118 L 842,188 L 792,226 L 732,248 L 685,232 L 638,204 L 592,165 Z',
    description: 'Golden-hour alpine strongholds held by Su-35 Flankers, Ironclad T-90 MBTs, and MG3 suppression teams.',
  },
  {
    id: 'oceania',
    order: 6,
    name: 'Oceania',
    theater: 'Coral Reef & Outback Rim',
    difficulty: 'Severe',
    weather: 'clear',
    timeOfDay: 16.0,
    enemyTickets: 700,
    allyTickets: 520,
    enemyDamageMult: 1.28,
    enemyLoadout: {
      planeId: 'p_f22',
      vehicleId: 'v_paladin',
      weaponId: 'w_m82',
      planeName: 'Raptor F-22',
      vehicleName: 'Paladin Siege',
      weaponName: 'M82 Barrett',
    },
    aiProfile: {
      label: 'Elite AI',
      tier: 6,
      hpMult: 2.24,
      damageMult: 1.56,
      speedMult: 1.31,
      fireRateMult: 1.56,
      turnRateMult: 1.4,
      leadAccuracy: 0.85,
      evasionChance: 0.54,
      missileChance: 0.38,
      burstCount: 3,
      detectionMult: 1.42,
      projectileSpeedMult: 1.38,
      rewardMult: 2.45,
    },
    terrainTint: '#f2b89b',
    forestTint: '#6c5a35',
    waterDeep: '#073c5c',
    waterShallow: '#17829e',
    sectorNames: ['Coral Strip', 'Red Outback', 'Reef Citadel'],
    mapCenter: [818, 355],
    mapPath:
      'M 748,318 L 808,298 L 866,315 L 888,362 L 855,398 L 792,402 L 748,376 Z',
    description: 'Sun-scorched outback mesas ruled by stealth F-22 Raptors, Paladin siege guns, and M82 snipers.',
  },
  {
    id: 'antarctica',
    order: 7,
    name: 'Antarctica',
    theater: 'Glacier Citadel (Final Stronghold)',
    difficulty: 'Final',
    weather: 'storm',
    timeOfDay: 6.2,
    enemyTickets: 820,
    allyTickets: 550,
    enemyDamageMult: 1.4,
    enemyLoadout: {
      planeId: 'p_apex_jet',
      vehicleId: 'v_mammoth',
      weaponId: 'w_apex',
      planeName: 'Apex Valkyrie',
      vehicleName: 'Apex Mammoth',
      weaponName: 'Apex Railgun',
    },
    aiProfile: {
      label: 'Supreme AI',
      tier: 7,
      hpMult: 2.6,
      damageMult: 1.78,
      speedMult: 1.38,
      fireRateMult: 1.72,
      turnRateMult: 1.5,
      leadAccuracy: 0.94,
      evasionChance: 0.65,
      missileChance: 0.48,
      burstCount: 3,
      detectionMult: 1.55,
      projectileSpeedMult: 1.48,
      rewardMult: 3.0,
    },
    terrainTint: '#e2f1ff',
    forestTint: '#a3bfd9',
    waterDeep: '#0b1e33',
    waterShallow: '#284d6b',
    sectorNames: ['Frost Gate', 'Ice Shelf', 'Glacier Citadel'],
    mapCenter: [500, 474],
    mapPath:
      'M 215,468 L 320,452 L 455,448 L 580,450 L 710,454 L 805,468 L 775,498 L 560,506 L 340,504 L 235,492 Z',
    description: 'Storm-lashed final stronghold armed with Apex Valkyrie jets, Mammoth tanks, and Railgun squads.',
  },
];

export const CONTINENT_MAP: Record<ContinentId, ContinentDef> = CONTINENTS.reduce(
  (acc, c) => {
    acc[c.id] = c;
    return acc;
  },
  {} as Record<ContinentId, ContinentDef>
);

export const CAMPAIGN_ROUTES: Array<[ContinentId, ContinentId]> = [
  ['north_america', 'south_america'],
  ['north_america', 'europe'],
  ['south_america', 'africa'],
  ['europe', 'africa'],
  ['europe', 'asia'],
  ['africa', 'asia'],
  ['asia', 'oceania'],
  ['south_america', 'antarctica'],
  ['africa', 'antarctica'],
  ['oceania', 'antarctica'],
];
