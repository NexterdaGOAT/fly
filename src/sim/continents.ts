import type { WeatherPreset } from './types';

export type ContinentId =
  | 'north_america'
  | 'south_america'
  | 'europe'
  | 'africa'
  | 'asia'
  | 'oceania'
  | 'antarctica';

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
    terrainTint: '#ffffff',
    forestTint: '#2f5a33',
    waterDeep: '#0c2f4f',
    waterShallow: '#195d7d',
    sectorNames: ['Skyline Airbase', 'Harbor Coast', 'Alpine Pass'],
    mapCenter: [210, 165],
    mapPath:
      'M 80,95 L 155,70 L 265,68 L 320,95 L 305,135 L 270,152 L 260,185 L 222,222 L 195,248 L 168,238 L 150,200 L 122,175 L 95,142 Z',
    description: 'Temperate valleys, pine forests, and coastal runways — ideal beachhead to launch the campaign.',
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
    terrainTint: '#b8e0b2',
    forestTint: '#1f4d27',
    waterDeep: '#0b3545',
    waterShallow: '#1b6d6b',
    sectorNames: ['Emerald Outpost', 'Canopy Crossing', 'Andes Citadel'],
    mapCenter: [295, 345],
    mapPath:
      'M 248,255 L 298,252 L 348,288 L 352,332 L 326,385 L 302,438 L 276,435 L 264,380 L 245,330 L 235,285 Z',
    description: 'Dense tropical jungle haze and steep Andean ridges with aggressive ground armor patrols.',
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
    terrainTint: '#cbd8e6',
    forestTint: '#364d3e',
    waterDeep: '#0f253c',
    waterShallow: '#284a63',
    sectorNames: ['North Bastion', 'Channel Dock', 'Iron Ridge'],
    mapCenter: [505, 132],
    mapPath:
      'M 442,102 L 495,72 L 560,78 L 578,125 L 555,158 L 515,172 L 480,165 L 448,148 L 434,125 Z',
    description: 'Overcast skies and contested maritime airfields where interceptor jets patrol constantly.',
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
    terrainTint: '#f5cfa0',
    forestTint: '#877647',
    waterDeep: '#0b2d47',
    waterShallow: '#1f6480',
    sectorNames: ['Oasis Forward', 'Dune Ridge', 'Red Mesa'],
    mapCenter: [518, 285],
    mapPath:
      'M 435,198 L 502,190 L 565,205 L 598,258 L 576,320 L 548,386 L 510,398 L 482,350 L 456,292 L 424,252 Z',
    description: 'Blazing clear desert skies perfect for high-speed armored car warfare and long-range missiles.',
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
    terrainTint: '#e8d8c4',
    forestTint: '#3e543a',
    waterDeep: '#0d263d',
    waterShallow: '#1e5c72',
    sectorNames: ['Jade Harbor', 'Sky Fortress', 'Dragon Pass'],
    mapCenter: [722, 168],
    mapPath:
      'M 588,82 L 690,64 L 820,76 L 872,118 L 842,188 L 792,226 L 732,248 L 685,232 L 638,204 L 592,165 Z',
    description: 'Massive alpine theater at golden hour with heavy Crimson Dominion air superiority wings.',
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
    terrainTint: '#f2b89b',
    forestTint: '#6c5a35',
    waterDeep: '#073c5c',
    waterShallow: '#17829e',
    sectorNames: ['Coral Strip', 'Red Outback', 'Reef Citadel'],
    mapCenter: [818, 355],
    mapPath:
      'M 748,318 L 808,298 L 866,315 L 888,362 L 855,398 L 792,402 L 748,376 Z',
    description: 'Sun-scorched rust mesas encircled by bright turquoise seas and fierce coastal dogfights.',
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
    terrainTint: '#e2f1ff',
    forestTint: '#a3bfd9',
    waterDeep: '#0b1e33',
    waterShallow: '#284d6b',
    sectorNames: ['Frost Gate', 'Ice Shelf', 'Glacier Citadel'],
    mapCenter: [500, 474],
    mapPath:
      'M 215,468 L 320,452 L 455,448 L 580,450 L 710,454 L 805,468 L 775,498 L 560,506 L 340,504 L 235,492 Z',
    description: 'Storm-lashed frozen fortress at dawn. Defeat the Crimson Dominion here to claim the world.',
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
