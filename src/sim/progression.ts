import type { PlayMode, UnitKind } from './combatTypes';

export type UpgradeKey = 'weapons' | 'armor' | 'engines' | 'radar' | 'logistics';

export type LiveryId = 'azure' | 'desert' | 'arctic' | 'obsidian' | 'solar';

export const MAX_BANDAGES = 10;
export const BANDAGE_HEAL_PCT = 0.4;
export const BANDAGE_COST = 180;
export const MEDKIT_PACK_COST = 460;
export const MEDKIT_PACK_COUNT = 3;
export const LOOT_CRATE_COST = 780;

export interface UpgradeDef {
  key: UpgradeKey;
  name: string;
  desc: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  perLevelLabel: string;
}

export const UPGRADE_DEFS: UpgradeDef[] = [
  {
    key: 'weapons',
    name: 'Weapons',
    desc: 'Boosts cannon, autocannon, rifle, and missile damage.',
    maxLevel: 5,
    baseCost: 540,
    costStep: 620,
    perLevelLabel: '+12% Dmg',
  },
  {
    key: 'armor',
    name: 'Armor Plating',
    desc: 'Increases max HP across air, armored car, and infantry.',
    maxLevel: 5,
    baseCost: 480,
    costStep: 580,
    perLevelLabel: '+20 Max HP',
  },
  {
    key: 'engines',
    name: 'Engines & Mobility',
    desc: 'Boosts car speed, sprint pace, and weapon fire rate.',
    maxLevel: 5,
    baseCost: 520,
    costStep: 620,
    perLevelLabel: '+7% Speed/ROF',
  },
  {
    key: 'radar',
    name: 'Radar & Lock',
    desc: 'Extends missile lock range and cuts secondary reload.',
    maxLevel: 5,
    baseCost: 580,
    costStep: 680,
    perLevelLabel: '+12% Range / -8% Reload',
  },
  {
    key: 'logistics',
    name: 'Logistics',
    desc: 'Stronger base repairs and higher XP & Credit payouts.',
    maxLevel: 5,
    baseCost: 620,
    costStep: 720,
    perLevelLabel: '+15% Rewards & Repair',
  },
];

export interface LiveryDef {
  id: LiveryId;
  name: string;
  cost: number;
  accentHex: number;
  swatch: string;
  unlockNote: string;
}

export const LIVERIES: LiveryDef[] = [
  { id: 'azure', name: 'Azure Squadron', cost: 0, accentHex: 0x0284c7, swatch: '#38bdf8', unlockNote: 'Default' },
  { id: 'desert', name: 'Desert Viper', cost: 980, accentHex: 0xd97706, swatch: '#f59e0b', unlockNote: '980 CR' },
  { id: 'arctic', name: 'Arctic Ghost', cost: 1580, accentHex: 0xcbd5e1, swatch: '#e2e8f0', unlockNote: '1,580 CR' },
  { id: 'obsidian', name: 'Obsidian Night', cost: 2400, accentHex: 0x334155, swatch: '#64748b', unlockNote: '2,400 CR' },
  { id: 'solar', name: 'Solar Vanguard', cost: 3800, accentHex: 0xeab308, swatch: '#fde047', unlockNote: '3,800 CR' },
];

export interface RankInfo {
  level: number;
  title: string;
  xpIntoLevel: number;
  xpForNextLevel: number;
  pct: number;
}

const RANK_TITLES = [
  'Cadet',
  'Ensign',
  'Lieutenant',
  'Flight Lead',
  'Captain',
  'Major',
  'Commander',
  'Colonel',
  'Brigadier',
  'Major General',
  'Air Marshal',
  'Supreme Commander',
];

export function xpRequiredForLevel(level: number): number {
  return 180 + (level - 1) * 95;
}

export function getRankInfo(totalXp: number): RankInfo {
  let level = 1;
  let remaining = Math.max(0, Math.floor(totalXp));
  while (remaining >= xpRequiredForLevel(level) && level < 99) {
    remaining -= xpRequiredForLevel(level);
    level++;
  }
  const xpForNextLevel = xpRequiredForLevel(level);
  const titleIdx = Math.min(RANK_TITLES.length - 1, Math.floor((level - 1) / 2));
  return {
    level,
    title: RANK_TITLES[titleIdx],
    xpIntoLevel: remaining,
    xpForNextLevel,
    pct: Math.min(100, Math.round((remaining / Math.max(1, xpForNextLevel)) * 100)),
  };
}

export interface ArmoryMultipliers {
  damageMult: number;
  maxHpBonus: number;
  speedMult: number;
  fireRateMult: number;
  lockRangeMult: number;
  missileReloadMult: number;
  rewardMult: number;
  repairMult: number;
}

export function getArmoryMultipliers(upgrades: Record<UpgradeKey, number>): ArmoryMultipliers {
  return {
    damageMult: 1 + (upgrades.weapons || 0) * 0.12,
    maxHpBonus: (upgrades.armor || 0) * 20,
    speedMult: 1 + (upgrades.engines || 0) * 0.07,
    fireRateMult: 1 + (upgrades.engines || 0) * 0.07,
    lockRangeMult: 1 + (upgrades.radar || 0) * 0.12,
    missileReloadMult: Math.max(0.55, 1 - (upgrades.radar || 0) * 0.08),
    rewardMult: 1 + (upgrades.logistics || 0) * 0.15,
    repairMult: 1 + (upgrades.logistics || 0) * 0.2,
  };
}

export function getUpgradeCost(def: UpgradeDef, currentLevel: number): number {
  return def.baseCost + currentLevel * def.costStep;
}

export type MissionKind =
  | 'any_kills'
  | 'air_kills'
  | 'car_kills'
  | 'foot_kills'
  | 'base_captures'
  | 'boss_kills'
  | 'continent_wins'
  | 'streak';

export interface ActiveMission {
  id: string;
  kind: MissionKind;
  title: string;
  progress: number;
  target: number;
  rewardCredits: number;
  rewardXp: number;
}

interface MissionTemplate {
  kind: MissionKind;
  title: (t: number) => string;
  targets: number[];
  baseCredits: number;
  baseXp: number;
}

const MISSION_TEMPLATES: MissionTemplate[] = [
  { kind: 'any_kills', title: (t) => `Eliminate ${t} enemies`, targets: [6, 10, 14], baseCredits: 95, baseXp: 120 },
  { kind: 'air_kills', title: (t) => `Score ${t} kills in the Air`, targets: [4, 7, 10], baseCredits: 120, baseXp: 150 },
  { kind: 'car_kills', title: (t) => `Score ${t} kills in Armored Car`, targets: [3, 5, 8], baseCredits: 120, baseXp: 150 },
  { kind: 'foot_kills', title: (t) => `Score ${t} kills On Foot`, targets: [3, 5, 7], baseCredits: 130, baseXp: 165 },
  { kind: 'base_captures', title: (t) => `Capture ${t} Military ${t === 1 ? 'Base' : 'Bases'}`, targets: [1, 2, 3], baseCredits: 135, baseXp: 180 },
  { kind: 'boss_kills', title: (t) => `Destroy ${t} Enemy Boss ${t === 1 ? 'Ace' : 'Aces'}`, targets: [1, 2], baseCredits: 165, baseXp: 210 },
  { kind: 'continent_wins', title: (t) => `Secure ${t} ${t === 1 ? 'Continent' : 'Continents'}`, targets: [1, 2], baseCredits: 220, baseXp: 280 },
  { kind: 'streak', title: (t) => `Reach a ${t}-kill streak`, targets: [3, 5], baseCredits: 140, baseXp: 175 },
];

let missionNonce = 1;

export function generateMission(excludeKinds: Set<MissionKind>, warTier: number): ActiveMission {
  const pool = MISSION_TEMPLATES.filter((m) => !excludeKinds.has(m.kind));
  const src = pool.length > 0 ? pool : MISSION_TEMPLATES;
  const tpl = src[Math.floor(Math.random() * src.length)];
  const target = tpl.targets[Math.floor(Math.random() * tpl.targets.length)];
  const scale = 1 + (Math.max(1, warTier) - 1) * 0.25;
  return {
    id: `m_${Date.now()}_${missionNonce++}`,
    kind: tpl.kind,
    title: tpl.title(target),
    progress: 0,
    target,
    rewardCredits: Math.round(tpl.baseCredits * scale),
    rewardXp: Math.round(tpl.baseXp * scale),
  };
}

export function createInitialMissions(warTier: number): ActiveMission[] {
  const used = new Set<MissionKind>();
  const out: ActiveMission[] = [];
  for (let i = 0; i < 3; i++) {
    const m = generateMission(used, warTier);
    used.add(m.kind);
    out.push(m);
  }
  return out;
}

export interface MedalDef {
  id: string;
  name: string;
  desc: string;
  rewardXp: number;
  rewardCredits: number;
  condition: (stats: CareerStats, battleFlags: { tripleThreat: boolean }) => boolean;
}

export interface CareerStats {
  xp: number;
  credits: number;
  warTier: number;
  worldSweeps: number;
  totalKills: number;
  airKills: number;
  carKills: number;
  footKills: number;
  bossKills: number;
  bestStreak: number;
  totalBasesCaptured: number;
  totalWins: number;
  upgrades: Record<UpgradeKey, number>;
  ownedLiveries: LiveryId[];
  activeLivery: LiveryId;
  medals: string[];
  missions: ActiveMission[];
  missionsCompleted: number;
  ownedWeapons: string[];
  activeWeaponId: string;
  ownedVehicles: string[];
  activeVehicleId: string;
  ownedPlanes: string[];
  activePlaneId: string;
  ownedDuties: string[];
  activeDutyId: string;
  conqueredLocationIds: string[];
  bandages: number;
}

export const MEDAL_DEFS: MedalDef[] = [
  { id: 'first_blood', name: 'First Blood', desc: 'Eliminate your first enemy unit.', rewardXp: 80, rewardCredits: 60, condition: (s) => s.totalKills >= 1 },
  { id: 'top_gun', name: 'Top Gun', desc: 'Score 10 kills from the cockpit.', rewardXp: 180, rewardCredits: 150, condition: (s) => s.airKills >= 10 },
  { id: 'road_warrior', name: 'Road Warrior', desc: 'Score 8 kills in the Armored Car.', rewardXp: 180, rewardCredits: 150, condition: (s) => s.carKills >= 8 },
  { id: 'boots_ground', name: 'Boots on the Ground', desc: 'Score 8 kills On Foot.', rewardXp: 180, rewardCredits: 150, condition: (s) => s.footKills >= 8 },
  { id: 'base_breaker', name: 'Base Breaker', desc: 'Capture 5 fortified military bases.', rewardXp: 200, rewardCredits: 180, condition: (s) => s.totalBasesCaptured >= 5 },
  { id: 'triple_threat', name: 'Triple Threat', desc: 'Kill in Air, Car, and On Foot in one battle.', rewardXp: 220, rewardCredits: 200, condition: (_s, f) => f.tripleThreat },
  { id: 'streak_5', name: 'Ace Streak', desc: 'Reach a 5-kill streak without falling.', rewardXp: 220, rewardCredits: 200, condition: (s) => s.bestStreak >= 5 },
  { id: 'boss_hunter', name: 'Ace Hunter', desc: 'Destroy 3 Enemy Boss Aces.', rewardXp: 260, rewardCredits: 240, condition: (s) => s.bossKills >= 3 },
  { id: 'liberator', name: 'Continent Liberator', desc: 'Win your first continent theater.', rewardXp: 240, rewardCredits: 220, condition: (s) => s.totalWins >= 1 },
  { id: 'mission_pro', name: 'Contract Specialist', desc: 'Complete 5 tactical missions.', rewardXp: 240, rewardCredits: 220, condition: (s) => s.missionsCompleted >= 5 },
  { id: 'world_conqueror', name: 'World Conqueror', desc: 'Dominate all 7 continents in one sweep.', rewardXp: 500, rewardCredits: 500, condition: (s) => s.worldSweeps >= 1 },
  { id: 'veteran_100', name: 'Legend of the Skies', desc: 'Achieve 100 career eliminations.', rewardXp: 600, rewardCredits: 600, condition: (s) => s.totalKills >= 100 },
];

export function createDefaultCareer(): CareerStats {
  return {
    xp: 0,
    credits: 0,
    warTier: 1,
    worldSweeps: 0,
    totalKills: 0,
    airKills: 0,
    carKills: 0,
    footKills: 0,
    bossKills: 0,
    bestStreak: 0,
    totalBasesCaptured: 0,
    totalWins: 0,
    upgrades: { weapons: 0, armor: 0, engines: 0, radar: 0, logistics: 0 },
    ownedLiveries: ['azure'],
    activeLivery: 'azure',
    medals: [],
    missions: createInitialMissions(1),
    missionsCompleted: 0,
    ownedWeapons: ['w_m4'],
    activeWeaponId: 'w_m4',
    ownedVehicles: ['v_scout'],
    activeVehicleId: 'v_scout',
    ownedPlanes: ['p_skyhawk'],
    activePlaneId: 'p_skyhawk',
    ownedDuties: ['d_pilot'],
    activeDutyId: 'd_pilot',
    conqueredLocationIds: [],
    bandages: 2,
  };
}

export function getStreakLabel(streak: number): string | null {
  if (streak === 2) return 'DOUBLE KILL';
  if (streak === 3) return 'TRIPLE KILL';
  if (streak === 4) return 'QUAD KILL';
  if (streak === 5) return 'ACE STREAK';
  if (streak >= 7 && streak % 2 === 1) return 'UNSTOPPABLE';
  return null;
}

export function getKillRewards(kind: UnitKind, isBoss: boolean, streak: number): { xp: number; credits: number } {
  const baseXp = isBoss ? 140 : kind === 'jet' ? 45 : kind === 'car' ? 35 : 22;
  const baseCr = isBoss ? 120 : kind === 'jet' ? 32 : kind === 'car' ? 24 : 15;
  const comboMult = Math.min(2.0, 1 + Math.max(0, streak - 1) * 0.15);
  return {
    xp: Math.round(baseXp * comboMult),
    credits: Math.round(baseCr * comboMult),
  };
}

export function applyMissionProgress(
  missions: ActiveMission[],
  event: { mode?: PlayMode; kind?: 'kill' | 'base' | 'boss' | 'win' | 'streak'; value?: number },
  warTier: number
): { nextMissions: ActiveMission[]; completed: ActiveMission[] } {
  const completed: ActiveMission[] = [];
  const nextMissions: ActiveMission[] = [];
  const existingKinds = new Set<MissionKind>();

  for (const m of missions) {
    let inc = 0;
    let setVal: number | null = null;
    if (event.kind === 'kill') {
      if (m.kind === 'any_kills') inc = 1;
      if (m.kind === 'air_kills' && event.mode === 'air') inc = 1;
      if (m.kind === 'car_kills' && event.mode === 'car') inc = 1;
      if (m.kind === 'foot_kills' && event.mode === 'foot') inc = 1;
    } else if (event.kind === 'base' && m.kind === 'base_captures') {
      inc = 1;
    } else if (event.kind === 'boss' && m.kind === 'boss_kills') {
      inc = 1;
    } else if (event.kind === 'win' && m.kind === 'continent_wins') {
      inc = 1;
    } else if (event.kind === 'streak' && m.kind === 'streak') {
      setVal = Math.max(m.progress, event.value || 0);
    }

    const updatedProgress = setVal !== null ? setVal : m.progress + inc;
    if (updatedProgress >= m.target) {
      completed.push({ ...m, progress: m.target });
    } else {
      nextMissions.push({ ...m, progress: updatedProgress });
      existingKinds.add(m.kind);
    }
  }

  while (nextMissions.length < 3) {
    const fresh = generateMission(existingKinds, warTier);
    existingKinds.add(fresh.kind);
    nextMissions.push(fresh);
  }

  return { nextMissions, completed };
}
