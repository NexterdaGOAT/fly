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
}

export const BATTLE_SECTORS: SectorDef[] = [
  { id: 'sec_a', code: 'A', name: 'Skyline Airbase', x: 0, z: -260, radius: 340 },
  { id: 'sec_b', code: 'B', name: 'Harbor Coast', x: -1250, z: -550, radius: 320 },
  { id: 'sec_c', code: 'C', name: 'East Valley', x: 1180, z: -920, radius: 320 },
];

export interface SectorState {
  id: string;
  code: string;
  name: string;
  reward: string;
  x: number;
  z: number;
  owner: Faction | 'neutral';
  progress: number; // -1 enemy .. 0 neutral .. +1 ally
}

export interface ActiveBaseCapture {
  code: string;
  name: string;
  reward: string;
  owner: Faction | 'neutral';
  progress: number; // -1..1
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
  distM: number;
  hpPct: number;
  locked: boolean;
  isBoss?: boolean;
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

export interface CombatTelemetry {
  mode: PlayMode;
  playerHp: number;
  playerMaxHp: number;
  ammo: number;
  maxAmmo: number;
  missileReady: boolean;
  missileCooldownPct: number; // 0 ready .. 1 recharging
  kills: number;
  allyScore: number; // current tickets
  enemyScore: number;
  allyMaxScore: number;
  enemyMaxScore: number;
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
  basesHeld: number;
  activeBase: ActiveBaseCapture | null;
  streakCount: number;
  streakTimer: number;
  comboLabel: string | null;
  reloading: boolean;
  exploreMode: boolean;
  raidBonusReady: boolean;
  nearestLandmark: string | null;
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
  allyScore: 500,
  enemyScore: 500,
  allyMaxScore: 500,
  enemyMaxScore: 500,
  allyCount: 12,
  enemyCount: 12,
  sectors: BATTLE_SECTORS.map((s, i) => ({
    id: s.id,
    code: s.code,
    name: s.name,
    reward: i === 0 ? 'Field Repair & Resupply' : i === 1 ? 'Mk II Armory (+Dmg & Armor)' : 'Mk III Radar (+Reload & Lock)',
    x: s.x,
    z: s.z,
    owner: i === 0 ? 'ally' : i === 2 ? 'enemy' : 'neutral',
    progress: i === 0 ? 1 : i === 2 ? -1 : 0,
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
  activeBase: null,
  streakCount: 0,
  streakTimer: 0,
  comboLabel: null,
  reloading: false,
  exploreMode: false,
  raidBonusReady: false,
  nearestLandmark: null,
};
