import { WATER_LEVEL, getTerrainHeight, isNearAnyAirport } from './worldData';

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
}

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

function buildTheaterBases(): SectorDef[] {
  const hqX = 410;
  const hqZ = -180;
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
    },
  ];

  // 15 enemy bases arranged in expanding dry-land rings around HQ (harder further out!)
  const ringConfigs: Array<{ count: number; minR: number; maxR: number; tier: number; garrison: number; tCd: number; tDmg: number; cr: number; xp: number }> = [
    { count: 3, minR: 720, maxR: 1180, tier: 1, garrison: 2, tCd: 2.1, tDmg: 4, cr: 75, xp: 95 },
    { count: 3, minR: 1350, maxR: 1920, tier: 2, garrison: 4, tCd: 1.7, tDmg: 6, cr: 110, xp: 140 },
    { count: 4, minR: 2050, maxR: 2780, tier: 3, garrison: 6, tCd: 1.38, tDmg: 8, cr: 155, xp: 195 },
    { count: 3, minR: 2850, maxR: 3580, tier: 4, garrison: 8, tCd: 1.12, tDmg: 10, cr: 210, xp: 265 },
    { count: 2, minR: 3680, maxR: 4550, tier: 5, garrison: 10, tCd: 0.9, tDmg: 13, cr: 290, xp: 360 },
  ];

  let idx = 1;
  for (const cfg of ringConfigs) {
    for (let k = 0; k < cfg.count; k++) {
      let chosenX = hqX + cfg.minR;
      let chosenZ = hqZ;
      let found = false;

      // Search angles favoring dry land (East, North, South, NE, SE) while checking terrain & spacing
      const startAngle = -Math.PI * 0.65 + ((idx * 2.399) % (Math.PI * 2));
      for (let attempt = 0; attempt < 96 && !found; attempt++) {
        const ang = startAngle + (attempt / 96) * Math.PI * 2;
        const r = cfg.minR + ((attempt * 73) % 100) / 100 * (cfg.maxR - cfg.minR);
        const cx = Math.round(hqX + Math.cos(ang) * r);
        const cz = Math.round(hqZ + Math.sin(ang) * r);
        if (Math.hypot(cx, cz) > 6400) continue;
        const h = getTerrainHeight(cx, cz);
        if (h < WATER_LEVEL + 8 || h > 760) continue;
        if (isNearAnyAirport(cx, cz, 260)) continue;
        // Keep away from city skyline center (-1250, -320)
        if (cx > -2150 && cx < -240 && cz > -1320 && cz < 620) continue;
        let tooClose = false;
        for (const existing of bases) {
          if (Math.hypot(cx - existing.x, cz - existing.z) < 520) {
            tooClose = true;
            break;
          }
        }
        if (!tooClose) {
          chosenX = cx;
          chosenZ = cz;
          found = true;
        }
      }

      if (!found) {
        // Safe dry-land fallback east/south-east into rolling valley/foothills
        const ang = -0.9 + (idx / 16) * 2.1;
        const r = (cfg.minR + cfg.maxR) * 0.5;
        chosenX = Math.round(Math.max(550, hqX + Math.cos(ang) * r));
        chosenZ = Math.round(hqZ + Math.sin(ang) * r);
      }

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
      });
      idx++;
    }
  }

  return bases;
}

export const BATTLE_SECTORS: SectorDef[] = buildTheaterBases();
export const TOTAL_BASES = BATTLE_SECTORS.length; // 16 (1 Allied HQ + 15 Enemy Bases)
export const ENEMY_BASE_COUNT = TOTAL_BASES - 1; // 15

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
  ammoRefilled: number;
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
};
