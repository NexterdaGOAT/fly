export interface GearStats {
  tier: number; // 1..5
  name: string;
  damageMult: number;
  maxHpBonus: number;
  ammoBonus: number;
  fireRateMult: number; // >1 fires faster
  missileReloadMult: number; // <1 reloads faster
  speedMult: number;
  lockRangeMult: number;
  regenPerSec: number;
  unlockedPerks: string[];
}

export const GEAR_TIERS: GearStats[] = [
  {
    tier: 1,
    name: 'Mk I Standard',
    damageMult: 1.0,
    maxHpBonus: 0,
    ammoBonus: 0,
    fireRateMult: 1.0,
    missileReloadMult: 1.0,
    speedMult: 1.0,
    lockRangeMult: 1.0,
    regenPerSec: 0,
    unlockedPerks: ['Standard Issue'],
  },
  {
    tier: 2,
    name: 'Mk II Tactical',
    damageMult: 1.25,
    maxHpBonus: 25,
    ammoBonus: 12,
    fireRateMult: 1.12,
    missileReloadMult: 0.85,
    speedMult: 1.08,
    lockRangeMult: 1.15,
    regenPerSec: 1.5,
    unlockedPerks: ['+25% Damage', '+25 Armor'],
  },
  {
    tier: 3,
    name: 'Mk III Heavy',
    damageMult: 1.5,
    maxHpBonus: 50,
    ammoBonus: 24,
    fireRateMult: 1.24,
    missileReloadMult: 0.72,
    speedMult: 1.16,
    lockRangeMult: 1.3,
    regenPerSec: 2.5,
    unlockedPerks: ['+50% Damage', 'Heavy Plating', 'Fast Missiles'],
  },
  {
    tier: 4,
    name: 'Mk IV Vanguard',
    damageMult: 1.8,
    maxHpBonus: 80,
    ammoBonus: 36,
    fireRateMult: 1.35,
    missileReloadMult: 0.58,
    speedMult: 1.24,
    lockRangeMult: 1.48,
    regenPerSec: 4.0,
    unlockedPerks: ['+80% Damage', 'Nano Repair', 'Rapid Lock'],
  },
  {
    tier: 5,
    name: 'Mk V Apex',
    damageMult: 2.15,
    maxHpBonus: 120,
    ammoBonus: 50,
    fireRateMult: 1.48,
    missileReloadMult: 0.45,
    speedMult: 1.34,
    lockRangeMult: 1.68,
    regenPerSec: 6.0,
    unlockedPerks: ['Apex Rounds', 'Reactive Armor', 'Hyper Reload'],
  },
];

/**
 * Computes effective gear stats from:
 * - capturedBasesInBattle: 1..16 military bases held right now
 * - totalCampaignBases: persistent total bases ever captured across continents
 */
export function computeGearStats(
  capturedBasesInBattle: number,
  totalCampaignBases: number
): GearStats {
  const rankPoints = Math.floor(Math.max(0, capturedBasesInBattle - 1) / 3) + Math.floor(totalCampaignBases / 12);
  const idx = Math.max(0, Math.min(GEAR_TIERS.length - 1, rankPoints));
  return GEAR_TIERS[idx];
}

export const BASE_REWARD_LABELS = [
  'Field Repair & Resupply',
  'Mk II Armory (+Damage & Armor)',
  'Mk III Heavy (+Reload & Fire Rate)',
  'Mk IV Vanguard (+Nano Repair & Lock)',
  'Mk V Apex (+Max Power & Armor)',
];
