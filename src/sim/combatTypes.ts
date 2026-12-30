import {
  WATER_LEVEL,
  getActiveTerrainContinent,
  getTerrainHeightRaw,
  isNearAnyAirport,
  setActiveTerrainContinent,
} from './worldData';
import type { ContinentId } from './continents';

export type PlayMode = 'air' | 'car' | 'foot';
export type Faction = 'ally' | 'enemy';
export type UnitKind = 'jet' | 'car' | 'soldier';

export interface SectorDef {
  id: string;
  code: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  tier: number; // 0 = Allied HQ, 1..5 = progressive enemy base difficulty
  tierLabel: string;
  garrisonMax: number;
  turretFireInterval: number;
  turretDamage: number;
  rewardCredits: number;
  rewardXp: number;
  isIsland?: boolean;
  islandElevation?: number;
  runwayHeadingDeg: number;
  runwayLength: number;
  runwayWidth: number;
  runwayOffsetX: number;
}

export const HARD_ISLAND_CONTINENTS: readonly ContinentId[] = ['africa', 'asia', 'oceania', 'antarctica'];

interface IslandSlot {
  x: number;
  z: number;
  headingDeg: number;
  elevation: number;
  name: string;
}

// Fortified island airbases placed cleanly inside each of the 4 hard continents' oceans/channels
const CONTINENT_ISLAND_SLOTS: Partial<Record<ContinentId, IslandSlot[]>> = {
  africa: [
    { x: -3550, z: -1850, headingDeg: 10, elevation: 26, name: 'Cape Verde Atoll' },
    { x: -4900, z: -900, headingDeg: 350, elevation: 28, name: 'Corsair Cay' },
    { x: -3800, z: 950, headingDeg: 15, elevation: 25, name: 'Dune Isle Airbase' },
    { x: -5050, z: 2250, headingDeg: 345, elevation: 30, name: 'Goldcoast Reef' },
    { x: -3750, z: 3650, headingDeg: 25, elevation: 27, name: 'Savanna Key' },
    { x: -4950, z: 4650, headingDeg: 0, elevation: 32, name: 'Obsidian Atoll' },
  ],
  asia: [
    { x: 3750, z: -2850, headingDeg: 350, elevation: 28, name: 'Lotus Isle' },
    { x: 5000, z: -1600, headingDeg: 15, elevation: 30, name: 'Pearl Harbor Cay' },
    { x: 3800, z: -200, headingDeg: 0, elevation: 26, name: 'Jade Shoal' },
    { x: 5100, z: 1150, headingDeg: 340, elevation: 32, name: 'Typhoon Atoll' },
    { x: 3850, z: 2650, headingDeg: 20, elevation: 29, name: 'Serpent Key' },
    { x: 4950, z: 4050, headingDeg: 355, elevation: 34, name: 'Dragon Isle Citadel' },
  ],
  oceania: [
    { x: -3950, z: 2950, headingDeg: 85, elevation: 25, name: 'Lagoon Strip' },
    { x: -2450, z: 4350, headingDeg: 100, elevation: 27, name: 'Coral Cay' },
    { x: -650, z: 3550, headingDeg: 75, elevation: 24, name: 'Azure Atoll' },
    { x: 1150, z: 4550, headingDeg: 95, elevation: 28, name: 'Manta Key' },
    { x: 2850, z: 3450, headingDeg: 80, elevation: 26, name: 'Barrier Reef Base' },
    { x: 4350, z: 4550, headingDeg: 90, elevation: 30, name: 'Pacific Bastion' },
  ],
  antarctica: [
    { x: -3150, z: -2950, headingDeg: 20, elevation: 26, name: 'Drift Ice Base' },
    { x: -4750, z: -2050, headingDeg: 350, elevation: 28, name: 'Pack Ice Atoll' },
    { x: -3450, z: -750, headingDeg: 10, elevation: 25, name: 'Aurora Key' },
    { x: -4950, z: 650, headingDeg: 345, elevation: 30, name: 'Blizzard Reef' },
    { x: -3550, z: 2050, headingDeg: 25, elevation: 27, name: 'Frostbite Isle' },
    { x: -4850, z: 3450, headingDeg: 0, elevation: 31, name: 'Polar Outpost' },
    { x: -2750, z: 4350, headingDeg: 75, elevation: 34, name: 'Glacier Island Core' },
  ],
};

const TIER_NAMES = ['Allied HQ', 'Outpost', 'Stronghold', 'Bastion', 'Citadel', 'Fortress'];

const DEFAULT_BASE_NAMES = [
  'Skyline HQ',
  'Alpha Outpost',
  'Ridge Watch',
  'Pine Gate',
  'Iron Depot',
  'Valley Post',
  'North Shield',
  'Canyon Fort',
  'Granite Hold',
  'Timber Bastion',
  'Storm Keep',
  'Mesa Citadel',
  'Redspire Post',
  'Eagle Citadel',
  'Highland Core',
  'Obsidian Fortress',
];

function buildTheaterBases(continentId: ContinentId = 'north_america'): SectorDef[] {
  const prevCont = getActiveTerrainContinent();
  setActiveTerrainContinent(continentId);
  const hqX = 410;
  const hqZ = -180;
  const islandSlots = CONTINENT_ISLAND_SLOTS[continentId] ?? [];
  const totalEnemy = 15;
  const firstIslandIdx = totalEnemy - islandSlots.length + 1; // e.g. 10..15 (6 islands) or 9..15 (7 islands)

  const bases: SectorDef[] = [
    {
      id: 'base_hq',
      code: 'HQ',
      name: DEFAULT_BASE_NAMES[0],
      x: hqX,
      z: hqZ,
      radius: 175,
      tier: 0,
      tierLabel: 'Allied HQ',
      garrisonMax: 0,
      turretFireInterval: 1.05,
      turretDamage: 18,
      rewardCredits: 0,
      rewardXp: 0,
      isIsland: false,
      runwayHeadingDeg: 0,
      runwayLength: 480,
      runwayWidth: 38,
      runwayOffsetX: 116,
    },
  ];

  // 15 enemy bases arranged across mainland rings + offshore islands on the 4 hard continents
  const ringConfigs: Array<{ count: number; minR: number; maxR: number; tier: number; garrison: number; tCd: number; tDmg: number; cr: number; xp: number }> = [
    { count: 3, minR: 1050, maxR: 1620, tier: 1, garrison: 2, tCd: 2.1, tDmg: 4, cr: 75, xp: 95 },
    { count: 3, minR: 1780, maxR: 2480, tier: 2, garrison: 4, tCd: 1.7, tDmg: 6, cr: 110, xp: 140 },
    { count: 4, minR: 2620, maxR: 3450, tier: 3, garrison: 6, tCd: 1.38, tDmg: 8, cr: 155, xp: 195 },
    { count: 3, minR: 3600, maxR: 4380, tier: 4, garrison: 8, tCd: 1.12, tDmg: 10, cr: 210, xp: 265 },
    { count: 2, minR: 4500, maxR: 5350, tier: 5, garrison: 10, tCd: 0.9, tDmg: 13, cr: 290, xp: 360 },
  ];

  let idx = 1;
  for (const cfg of ringConfigs) {
    for (let k = 0; k < cfg.count; k++) {
      if (idx >= firstIslandIdx && islandSlots.length > 0) {
        const slot = islandSlots[idx - firstIslandIdx];
        bases.push({
          id: `base_${idx}`,
          code: `B${idx}`,
          name: slot.name,
          x: slot.x,
          z: slot.z,
          radius: 155 + cfg.tier * 6,
          tier: cfg.tier,
          tierLabel: `T${cfg.tier} Island ${TIER_NAMES[cfg.tier]}`,
          garrisonMax: cfg.garrison,
          turretFireInterval: cfg.tCd,
          turretDamage: cfg.tDmg,
          rewardCredits: cfg.cr + 30,
          rewardXp: cfg.xp + 35,
          isIsland: true,
          islandElevation: slot.elevation,
          runwayHeadingDeg: slot.headingDeg,
          runwayLength: 430,
          runwayWidth: 34,
          runwayOffsetX: 112,
        });
        idx++;
        continue;
      }

      let chosenX = hqX + cfg.minR;
      let chosenZ = hqZ;
      let found = false;

      // Search angles favoring dry land while checking terrain, airports, city & island moats
      const startAngle = -Math.PI * 0.65 + ((idx * 2.399) % (Math.PI * 2));
      for (let attempt = 0; attempt < 120 && !found; attempt++) {
        const ang = startAngle + (attempt / 120) * Math.PI * 2;
        const r = cfg.minR + ((attempt * 73) % 100) / 100 * (cfg.maxR - cfg.minR);
        const cx = Math.round(hqX + Math.cos(ang) * r);
        const cz = Math.round(hqZ + Math.sin(ang) * r);
        if (Math.hypot(cx, cz) > 6400) continue;
        const h = getTerrainHeightRaw(cx, cz);
        if (h < WATER_LEVEL + 10 || h > 320) continue;
        if (isNearAnyAirport(cx, cz, 750)) continue;
        // Keep away from city skyline center (-1250, -320)
        if (cx > -2150 && cx < -240 && cz > -1320 && cz < 620) continue;
        let tooClose = false;
        const minGap = attempt < 80 ? 1180 : 940;
        for (const existing of bases) {
          if (Math.hypot(cx - existing.x, cz - existing.z) < minGap) {
            tooClose = true;
            break;
          }
        }
        if (!tooClose) {
          for (const sl of islandSlots) {
            if (Math.hypot(cx - sl.x, cz - sl.z) < 1180) {
              tooClose = true;
              break;
            }
          }
        }
        if (!tooClose) {
          chosenX = cx;
          chosenZ = cz;
          found = true;
        }
      }

      if (!found) {
        const ang = -0.9 + (idx / 16) * 2.1;
        const r = (cfg.minR + cfg.maxR) * 0.5;
        chosenX = Math.round(Math.max(550, hqX + Math.cos(ang) * r));
        chosenZ = Math.round(hqZ + Math.sin(ang) * r);
      }

      const rwHdg = (idx * 35) % 360;
      bases.push({
        id: `base_${idx}`,
        code: `B${idx}`,
        name: DEFAULT_BASE_NAMES[idx] || `Sector ${idx}`,
        x: chosenX,
        z: chosenZ,
        radius: 145 + cfg.tier * 8,
        tier: cfg.tier,
        tierLabel: `T${cfg.tier} ${TIER_NAMES[cfg.tier]}`,
        garrisonMax: cfg.garrison,
        turretFireInterval: cfg.tCd,
        turretDamage: cfg.tDmg,
        rewardCredits: cfg.cr,
        rewardXp: cfg.xp,
        isIsland: false,
        runwayHeadingDeg: rwHdg,
        runwayLength: 420,
        runwayWidth: 34,
        runwayOffsetX: 112,
      });
      idx++;
    }
  }

  setActiveTerrainContinent(prevCont);
  return bases;
}

export const BATTLE_SECTORS: SectorDef[] = buildTheaterBases('north_america');
export const TOTAL_BASES = BATTLE_SECTORS.length; // 16 (1 Allied HQ + 15 Enemy Bases)
export const ENEMY_BASE_COUNT = TOTAL_BASES - 1; // 15

export function applyActiveContinentBases(continentId: ContinentId): SectorDef[] {
  const next = buildTheaterBases(continentId);
  BATTLE_SECTORS.length = 0;
  for (const s of next) BATTLE_SECTORS.push(s);
  return BATTLE_SECTORS;
}

export interface SectorState {
  id: string;
  code: string;
  name: string;
  reward: string;
  x: number;
  z: number;
  owner: Faction | 'neutral';
  progress: number; // -1 enemy .. 0 neutral .. +1 ally
  tier: number;
  tierLabel: string;
  garrisonAlive: number;
  garrisonMax: number;
  distanceM: number;
  isIsland?: boolean;
  runwayHeadingDeg?: number;
  runwayLength?: number;
  runwayWidth?: number;
  runwayOffsetX?: number;
}

export interface ActiveBaseCapture {
  code: string;
  name: string;
  reward: string;
  owner: Faction | 'neutral';
  progress: number; // -1..1
  tier: number;
  tierLabel: string;
  garrisonAlive: number;
  garrisonMax: number;
  inRepairZone: boolean;
  raidAirDone: boolean;
  raidCarDone: boolean;
  raidFootDone: boolean;
}

export interface TargetProjection {
  id: number;
  kind: UnitKind;
  screenX: number; // 0..1 normalized
  screenY: number; // 0..1 normalized
  leadScreenX?: number; // War Thunder predictive lead reticle X
  leadScreenY?: number; // War Thunder predictive lead reticle Y
  distM: number;
  hpPct: number;
  locked: boolean;
  isBoss?: boolean;
}

export interface VehicleModules {
  engine: number; // 0..100
  turret: number; // 0..100
  hull: number; // 0..100
  tracks: number; // 0..100
  crew: number; // 0..100
}

export interface KillFeedEntry {
  id: number;
  text: string;
  faction: Faction;
  isPlayer: boolean;
}

export interface KillEvent {
  mode: PlayMode;
  kind: UnitKind;
  isBoss: boolean;
  streak: number;
}

export interface CombatUnitBlip {
  x: number;
  z: number;
  faction: Faction;
  kind: UnitKind;
}

export interface BaseCaptureEvent {
  code: string;
  name: string;
  tier: number;
  rewardCredits: number;
  rewardXp: number;
  allThreeRaid: boolean;
}

export interface LootPickupEvent {
  credits: number;
  xp: number;
  bandages: number;
  reviveKits?: number;
  ammoRefilled: number;
  fuelAdded: number;
  isJackpot: boolean;
  label: string;
}

export interface SavedSectorState {
  id: string;
  owner: Faction | 'neutral';
  progress: number;
  garrisonAlive: number;
  garrisonMax: number;
  raidAirDone: boolean;
  raidCarDone: boolean;
  raidFootDone: boolean;
}

export interface SavedContinentProgress {
  sectors: SavedSectorState[];
  kills: number;
  battleResult: 'victory' | 'defeat' | null;
  bossDefeated?: boolean;
}

export interface SavedPlayerSnapshot {
  continentId: string;
  mode: PlayMode;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hpRatio: number;
  ammo: number;
  exploreMode: boolean;
}

export interface CombatTelemetry {
  mode: PlayMode;
  playerHp: number;
  playerMaxHp: number;
  ammo: number;
  maxAmmo: number;
  missileReady: boolean;
  missileCooldownPct: number; // 0 ready .. 1 recharging
  kills: number;
  allyScore: number; // legacy field kept equal to basesHeld
  enemyScore: number; // legacy field kept equal to enemy bases left
  allyMaxScore: number; // 16
  enemyMaxScore: number; // 15
  allyCount: number;
  enemyCount: number;
  sectors: SectorState[];
  targets: TargetProjection[];
  blips: CombatUnitBlip[];
  hitMarkerTimer: number;
  lastEvent: string | null;
  battleResult: 'victory' | 'defeat' | null;
  vehicleSpeedKph: number;
  vehicleHeadingDeg: number;
  footHeadingDeg: number;
  posX: number;
  posZ: number;
  posY: number;
  lockTargetId: number | null;
  gearTier: number;
  gearName: string;
  gearPerks: string[];
  basesHeld: number; // 1..16
  totalBases: number; // 16
  enemyBasesRemaining: number; // 15..0
  nextTargetBase: { code: string; name: string; tier: number; tierLabel: string; distM: number; bearingDeg: number; garrisonAlive: number } | null;
  campaignObjective: {
    kind: 'base' | 'boss';
    code: string;
    name: string;
    actionHint: string;
    distM: number;
    bearingDeg: number;
    screenX: number;
    screenY: number;
    onScreen: boolean;
    hpPct?: number;
    garrisonAlive?: number;
  } | null;
  aceObjective: {
    name: string;
    distM: number;
    bearingDeg: number;
    screenX: number;
    screenY: number;
    onScreen: boolean;
    hpPct: number;
  } | null;
  activeBase: ActiveBaseCapture | null;
  streakCount: number;
  streakTimer: number;
  comboLabel: string | null;
  reloading: boolean;
  exploreMode: boolean;
  raidBonusReady: boolean;
  nearestLandmark: string | null;
  penStatus: 'none' | 'pen' | 'partial' | 'ricochet';
  hitCallout: string | null;
  modules: VehicleModules;
  killFeed: KillFeedEntry[];
  exploreLandmarks: Array<{ name: string; x: number; z: number; discovered: boolean }>;
  discoveredCount: number;
  inSecuredBase: boolean;
  securedBaseName: string | null;
  lootCrateBlips: Array<{ x: number; z: number; isJackpot: boolean }>;
  planeFuel: number;
  tankFuel: number;
  wingmanOrder: 'follow' | 'attack' | 'defend';
  flaresReady: boolean;
  flareCooldownPct: number;
  missileWarning: { active: boolean; count: number; bearingDeg: number; distM: number };
  hitFromAngleDeg: number | null;
  hitKillFlash: number;
  activeBoss: { name: string; hpPct: number; distM: number } | null;
  bossCallsign: string;
  bossDefeated: boolean;
  shotsFired: number;
  shotsHit: number;
  endlessMode: boolean;
  endlessWave: number;
  endlessTargetWave: number;
  endlessWaveKills: number;
  endlessWaveTotal: number;
  endlessDifficultyTier: number;
  endlessBetweenWaveTimer: number;
  endlessWave30Ready: boolean;
  endlessTotalKills: number;
  onlineBattleMode: boolean;
  onlineBonusTroops: number;
}

export const DEFAULT_COMBAT_TELEMETRY: CombatTelemetry = {
  mode: 'air',
  playerHp: 100,
  playerMaxHp: 100,
  ammo: 60,
  maxAmmo: 60,
  missileReady: true,
  missileCooldownPct: 0,
  kills: 0,
  allyScore: 1,
  enemyScore: ENEMY_BASE_COUNT,
  allyMaxScore: TOTAL_BASES,
  enemyMaxScore: ENEMY_BASE_COUNT,
  allyCount: 12,
  enemyCount: 12,
  sectors: BATTLE_SECTORS.map((s, i) => ({
    id: s.id,
    code: s.code,
    name: s.name,
    reward: i === 0 ? 'Field Repair & Resupply' : `T${s.tier} · +${s.rewardCredits} CR`,
    x: s.x,
    z: s.z,
    owner: i === 0 ? 'ally' : 'enemy',
    progress: i === 0 ? 1 : -1,
    tier: s.tier,
    tierLabel: s.tierLabel,
    garrisonAlive: s.garrisonMax,
    garrisonMax: s.garrisonMax,
    distanceM: 0,
    isIsland: s.isIsland,
    runwayHeadingDeg: s.runwayHeadingDeg,
    runwayLength: s.runwayLength,
    runwayWidth: s.runwayWidth,
    runwayOffsetX: s.runwayOffsetX,
  })),
  targets: [],
  blips: [],
  hitMarkerTimer: 0,
  lastEvent: null,
  battleResult: null,
  vehicleSpeedKph: 0,
  vehicleHeadingDeg: 0,
  footHeadingDeg: 0,
  posX: 0,
  posZ: 820,
  posY: 30,
  lockTargetId: null,
  gearTier: 1,
  gearName: 'Mk I Standard',
  gearPerks: ['Standard Issue'],
  basesHeld: 1,
  totalBases: TOTAL_BASES,
  enemyBasesRemaining: ENEMY_BASE_COUNT,
  nextTargetBase: null,
  campaignObjective: null,
  aceObjective: null,
  activeBase: null,
  streakCount: 0,
  streakTimer: 0,
  comboLabel: null,
  reloading: false,
  exploreMode: false,
  raidBonusReady: false,
  nearestLandmark: null,
  penStatus: 'none',
  hitCallout: null,
  modules: { engine: 100, turret: 100, hull: 100, tracks: 100, crew: 100 },
  killFeed: [],
  exploreLandmarks: [],
  discoveredCount: 0,
  inSecuredBase: true,
  securedBaseName: 'HQ',
  lootCrateBlips: [],
  planeFuel: 100,
  tankFuel: 100,
  wingmanOrder: 'follow',
  flaresReady: true,
  flareCooldownPct: 0,
  missileWarning: { active: false, count: 0, bearingDeg: 0, distM: 0 },
  hitFromAngleDeg: null,
  hitKillFlash: 0,
  activeBoss: null,
  bossCallsign: 'VIPER-1',
  bossDefeated: false,
  shotsFired: 0,
  shotsHit: 0,
  endlessMode: false,
  endlessWave: 1,
  endlessTargetWave: 30,
  endlessWaveKills: 0,
  endlessWaveTotal: 11,
  endlessDifficultyTier: 1,
  endlessBetweenWaveTimer: 0,
  endlessWave30Ready: false,
  endlessTotalKills: 0,
  onlineBattleMode: false,
  onlineBonusTroops: 0,
};

export interface BaseCaptureRect {
  deckMinX: number;
  deckMaxX: number;
  width: number;
  length: number;
  centerX: number;
  headingDeg: number;
  cos: number;
  sin: number;
}

/**
 * Rotated rectangle matching the full military base footprint in runway-local space:
 * west-flank trenches, compound, full concrete deck, stepped retaining skirt, and runway.
 */
export function getBaseCaptureRect(def: {
  runwayHeadingDeg: number;
  runwayLength: number;
  runwayWidth: number;
  runwayOffsetX: number;
}): BaseCaptureRect {
  const pad = 18;
  const deckMinX = -78 - pad;
  const deckMaxX = def.runwayOffsetX + def.runwayWidth * 0.5 + 34 + pad;
  const width = deckMaxX - deckMinX;
  const length = def.runwayLength + 52 + pad * 2;
  const centerX = (deckMinX + deckMaxX) * 0.5;
  const rad = (def.runwayHeadingDeg * Math.PI) / 180;
  return {
    deckMinX,
    deckMaxX,
    width,
    length,
    centerX,
    headingDeg: def.runwayHeadingDeg,
    cos: Math.cos(rad),
    sin: Math.sin(rad),
  };
}

export function isPointInBaseRect(
  px: number,
  pz: number,
  bx: number,
  bz: number,
  rect: BaseCaptureRect
): boolean {
  const dx = px - bx;
  const dz = pz - bz;
  const localX = dx * rect.cos + dz * rect.sin;
  const localZ = -dx * rect.sin + dz * rect.cos;
  return (
    Math.abs(localX - rect.centerX) <= rect.width * 0.5 &&
    Math.abs(localZ) <= rect.length * 0.5
  );
}

