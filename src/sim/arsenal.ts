import type { AircraftId } from './types';

export type WeaponModelStyle =
  | 'rifle'
  | 'smg'
  | 'p90'
  | 'shotgun'
  | 'auto_shotgun'
  | 'lmg'
  | 'marksman'
  | 'sniper'
  | 'launcher'
  | 'rail';

export type VehicleChassisStyle =
  | 'scout4x4'
  | 'buggy'
  | 'interceptor'
  | 'mrap'
  | 'ifv'
  | 'aa_flak'
  | 'aa_sam'
  | 'rocket'
  | 'artillery'
  | 'light_tank'
  | 'mbt'
  | 'mammoth';

export type PlaneVisualId =
  | 'skyhawk172'
  | 'texan_cas'
  | 'a10_warthog'
  | 'f16_falcon'
  | 'gripen_e'
  | 'rafale_m'
  | 'typhoon'
  | 'su35_flanker'
  | 'f15_eagle'
  | 'f35_lightning'
  | 'f22_raptor'
  | 'sr72_darkstar'
  | 'apex_valkyrie'
  | 'horizon_737'
  | 'a350_turkish'
  | 'ac130_spectre'
  | 'b2_spirit';

export type WeaponProjectileKind =
  | 'fmj'
  | 'pellet'
  | 'heavy_ap'
  | 'grenade'
  | 'rail_cyan'
  | 'rail_gold';

export interface WeaponDef {
  id: string;
  name: string;
  category: 'Rifle' | 'SMG' | 'Shotgun' | 'LMG' | 'Marksman' | 'Launcher' | 'Rail';
  modelStyle: WeaponModelStyle;
  damage: number; // total damage per trigger pull (split across pellets for shotguns)
  fireInterval: number; // seconds between shots
  magSize: number;
  reloadSec: number;
  recoil: number;
  spread: number;
  pellets: number; // projectiles fired per shot
  muzzleSpeed: number; // m/s
  gravity: number; // m/s^2 downward drop
  pierce: number; // extra enemies pierced after first hit (0 = stops on first)
  blastRadius: number; // AoE blast radius in meters (0 = no explosion)
  proxRadius: number; // proximity airburst fuse radius (0 = impact only)
  tracerEvery: number; // 1 = every round glowing tracer, 3 = real belt 1-in-3 tracer
  armorMult: number; // damage multiplier vs vehicles & jets
  falloffStart: number; // distance (m) where damage falloff begins
  falloffEnd: number; // distance (m) where min damage is reached
  projectileKind: WeaponProjectileKind;
  behaviorTag: string;
  cost: number;
  rankReq: number;
  bodyHex: number;
  accentHex: number;
  swatch: string;
}

export interface VehicleDef {
  id: string;
  name: string;
  category: 'Recon' | 'Assault' | 'APC' | 'Tank' | 'AA' | 'Artillery';
  chassisStyle: VehicleChassisStyle;
  hpBonus: number;
  speedMult: number;
  gunDmgMult: number;
  shellDmgMult: number;
  cost: number;
  rankReq: number;
  paintHex: number;
  secondaryHex: number;
  accentHex: number;
  swatch: string;
}

export interface PlaneDef {
  id: string;
  name: string;
  category: 'Prop' | 'Fighter' | 'Stealth' | 'Strike' | 'Bomber' | 'Heavy';
  airframe: AircraftId;
  visualId: PlaneVisualId;
  hpBonus: number;
  speedMult: number;
  gunDmgMult: number;
  missileDmgMult: number;
  cost: number;
  rankReq: number;
  hullHex: number;
  secondaryHex: number;
  liveryHex: number;
  canopyHex: number;
  swatch: string;
}

export interface DutyDef {
  id: string;
  name: string;
  category: 'Air' | 'Ground' | 'Infantry' | 'Command';
  perkSummary: string;
  dmgBonus: number; // +fraction
  hpBonus: number;
  speedBonus: number;
  rewardBonus: number; // +fraction XP & CR
  repairBonus: number; // +fraction
  reloadBonus: number; // -fraction cooldown
  cost: number;
  rankReq: number;
}

export const WEAPON_CATALOG: WeaponDef[] = [
  { id: 'w_m4', name: 'M4A1 Tactical', category: 'Rifle', modelStyle: 'rifle', damage: 19, fireInterval: 0.095, magSize: 32, reloadSec: 1.35, recoil: 0.012, spread: 0.012, pellets: 1, muzzleSpeed: 330, gravity: 1.8, pierce: 0, blastRadius: 0, proxRadius: 0, tracerEvery: 2, armorMult: 0.9, falloffStart: 85, falloffEnd: 220, projectileKind: 'fmj', behaviorTag: 'Balanced 5.56 Auto', cost: 0, rankReq: 1, bodyHex: 0x2c3440, accentHex: 0x38bdf8, swatch: '#38bdf8' },
  { id: 'w_mp7', name: 'MP7 Vector', category: 'SMG', modelStyle: 'smg', damage: 15, fireInterval: 0.068, magSize: 40, reloadSec: 1.15, recoil: 0.009, spread: 0.028, pellets: 1, muzzleSpeed: 265, gravity: 2.2, pierce: 0, blastRadius: 0, proxRadius: 0, tracerEvery: 2, armorMult: 0.78, falloffStart: 38, falloffEnd: 115, projectileKind: 'fmj', behaviorTag: 'High-ROF CQB', cost: 600, rankReq: 1, bodyHex: 0x1e293b, accentHex: 0x22d3ee, swatch: '#22d3ee' },
  { id: 'w_ak74', name: 'AK-74M Spec', category: 'Rifle', modelStyle: 'rifle', damage: 25, fireInterval: 0.115, magSize: 30, reloadSec: 1.45, recoil: 0.018, spread: 0.018, pellets: 1, muzzleSpeed: 315, gravity: 2.0, pierce: 0, blastRadius: 0, proxRadius: 0, tracerEvery: 2, armorMult: 1.0, falloffStart: 95, falloffEnd: 240, projectileKind: 'fmj', behaviorTag: 'Hard-Hitting 5.45', cost: 960, rankReq: 1, bodyHex: 0x5c3d28, accentHex: 0xf59e0b, swatch: '#f59e0b' },
  { id: 'w_m870', name: 'M870 Breacher', category: 'Shotgun', modelStyle: 'shotgun', damage: 64, fireInterval: 0.44, magSize: 10, reloadSec: 1.6, recoil: 0.044, spread: 0.095, pellets: 9, muzzleSpeed: 235, gravity: 3.5, pierce: 0, blastRadius: 0, proxRadius: 0, tracerEvery: 1, armorMult: 0.75, falloffStart: 18, falloffEnd: 58, projectileKind: 'pellet', behaviorTag: '9× Buckshot Spread', cost: 1240, rankReq: 1, bodyHex: 0x2b2d30, accentHex: 0xef4444, swatch: '#ef4444' },
  { id: 'w_scar', name: 'SCAR-H Heavy', category: 'Rifle', modelStyle: 'rifle', damage: 31, fireInterval: 0.125, magSize: 28, reloadSec: 1.45, recoil: 0.019, spread: 0.01, pellets: 1, muzzleSpeed: 350, gravity: 1.6, pierce: 0, blastRadius: 0, proxRadius: 0, tracerEvery: 2, armorMult: 1.12, falloffStart: 115, falloffEnd: 280, projectileKind: 'heavy_ap', behaviorTag: '7.62 Heavy Rifle', cost: 1620, rankReq: 1, bodyHex: 0x9c8662, accentHex: 0xfde68a, swatch: '#d6b77f' },
  { id: 'w_p90', name: 'P90 Horizon', category: 'SMG', modelStyle: 'p90', damage: 17, fireInterval: 0.062, magSize: 52, reloadSec: 1.35, recoil: 0.008, spread: 0.025, pellets: 1, muzzleSpeed: 280, gravity: 2.0, pierce: 0, blastRadius: 0, proxRadius: 0, tracerEvery: 2, armorMult: 0.85, falloffStart: 42, falloffEnd: 125, projectileKind: 'fmj', behaviorTag: '52-Rd Spray PDW', cost: 1890, rankReq: 1, bodyHex: 0x334155, accentHex: 0x818cf8, swatch: '#818cf8' },
  { id: 'w_m249', name: 'M249 SAW', category: 'LMG', modelStyle: 'lmg', damage: 24, fireInterval: 0.088, magSize: 80, reloadSec: 2.0, recoil: 0.016, spread: 0.024, pellets: 1, muzzleSpeed: 330, gravity: 1.9, pierce: 0, blastRadius: 0, proxRadius: 0, tracerEvery: 3, armorMult: 1.05, falloffStart: 105, falloffEnd: 260, projectileKind: 'fmj', behaviorTag: 'Belt-Fed · 1:3 Tracer', cost: 2350, rankReq: 1, bodyHex: 0x3f4f3c, accentHex: 0x84cc16, swatch: '#84cc16' },
  { id: 'w_mk14', name: 'MK14 EBR', category: 'Marksman', modelStyle: 'marksman', damage: 52, fireInterval: 0.28, magSize: 18, reloadSec: 1.45, recoil: 0.025, spread: 0.003, pellets: 1, muzzleSpeed: 445, gravity: 1.1, pierce: 1, blastRadius: 0, proxRadius: 0, tracerEvery: 1, armorMult: 1.25, falloffStart: 180, falloffEnd: 420, projectileKind: 'heavy_ap', behaviorTag: 'Precision · Pierces 1', cost: 2700, rankReq: 1, bodyHex: 0x475569, accentHex: 0x38bdf8, swatch: '#64748b' },
  { id: 'w_aa12', name: 'AA-12 Auto', category: 'Shotgun', modelStyle: 'auto_shotgun', damage: 52, fireInterval: 0.25, magSize: 20, reloadSec: 1.6, recoil: 0.03, spread: 0.082, pellets: 7, muzzleSpeed: 225, gravity: 3.6, pierce: 0, blastRadius: 0, proxRadius: 0, tracerEvery: 1, armorMult: 0.78, falloffStart: 16, falloffEnd: 52, projectileKind: 'pellet', behaviorTag: '7× Auto Buckshot', cost: 3250, rankReq: 1, bodyHex: 0x1e293b, accentHex: 0xf97316, swatch: '#f97316' },
  { id: 'w_acr', name: 'ACR MW-Spec', category: 'Rifle', modelStyle: 'rifle', damage: 31, fireInterval: 0.086, magSize: 38, reloadSec: 1.2, recoil: 0.009, spread: 0.008, pellets: 1, muzzleSpeed: 360, gravity: 1.4, pierce: 0, blastRadius: 0, proxRadius: 0, tracerEvery: 2, armorMult: 1.05, falloffStart: 115, falloffEnd: 275, projectileKind: 'fmj', behaviorTag: 'Low-Recoil Laser', cost: 3850, rankReq: 1, bodyHex: 0x4f5a69, accentHex: 0x60a5fa, swatch: '#60a5fa' },
  { id: 'w_mg3', name: 'MG3 Viper', category: 'LMG', modelStyle: 'lmg', damage: 29, fireInterval: 0.072, magSize: 95, reloadSec: 1.9, recoil: 0.017, spread: 0.022, pellets: 1, muzzleSpeed: 345, gravity: 1.8, pierce: 0, blastRadius: 0, proxRadius: 0, tracerEvery: 3, armorMult: 1.12, falloffStart: 115, falloffEnd: 280, projectileKind: 'heavy_ap', behaviorTag: 'Rapid Belt · 1:3 Tracer', cost: 4450, rankReq: 1, bodyHex: 0x262a2e, accentHex: 0x10b981, swatch: '#10b981' },
  { id: 'w_m82', name: 'M82 Barrett', category: 'Marksman', modelStyle: 'sniper', damage: 98, fireInterval: 0.56, magSize: 10, reloadSec: 1.75, recoil: 0.05, spread: 0.001, pellets: 1, muzzleSpeed: 580, gravity: 0.7, pierce: 2, blastRadius: 0, proxRadius: 0, tracerEvery: 1, armorMult: 1.5, falloffStart: 300, falloffEnd: 650, projectileKind: 'heavy_ap', behaviorTag: '.50 AP · Pierces 2', cost: 5100, rankReq: 1, bodyHex: 0x3f434a, accentHex: 0xfacc15, swatch: '#facc15' },
  { id: 'w_sig', name: 'MCX Spear', category: 'Rifle', modelStyle: 'rifle', damage: 38, fireInterval: 0.09, magSize: 36, reloadSec: 1.2, recoil: 0.011, spread: 0.007, pellets: 1, muzzleSpeed: 385, gravity: 1.2, pierce: 0, blastRadius: 0, proxRadius: 0, tracerEvery: 2, armorMult: 1.2, falloffStart: 135, falloffEnd: 310, projectileKind: 'heavy_ap', behaviorTag: 'High-Vel 6.8mm', cost: 5850, rankReq: 1, bodyHex: 0x877559, accentHex: 0x38bdf8, swatch: '#a89578' },
  { id: 'w_xm25', name: 'XM25 Airburst', category: 'Launcher', modelStyle: 'launcher', damage: 84, fireInterval: 0.5, magSize: 12, reloadSec: 1.7, recoil: 0.035, spread: 0.012, pellets: 1, muzzleSpeed: 135, gravity: 16.5, pierce: 0, blastRadius: 22, proxRadius: 8.5, tracerEvery: 1, armorMult: 1.2, falloffStart: 999, falloffEnd: 1200, projectileKind: 'grenade', behaviorTag: 'Airburst AoE Grenade', cost: 6650, rankReq: 1, bodyHex: 0x252f3d, accentHex: 0xf43f5e, swatch: '#f43f5e' },
  { id: 'w_pulse', name: 'MK-IX Gauss', category: 'Rail', modelStyle: 'rail', damage: 60, fireInterval: 0.14, magSize: 30, reloadSec: 1.15, recoil: 0.011, spread: 0.002, pellets: 1, muzzleSpeed: 620, gravity: 0, pierce: 2, blastRadius: 0, proxRadius: 0, tracerEvery: 1, armorMult: 1.3, falloffStart: 350, falloffEnd: 700, projectileKind: 'rail_cyan', behaviorTag: 'Hyper-Vel · Pierces 2', cost: 7850, rankReq: 1, bodyHex: 0x0f172a, accentHex: 0x38bdf8, swatch: '#0ea5e9' },
  { id: 'w_apex', name: 'Apex Railgun', category: 'Rail', modelStyle: 'rail', damage: 122, fireInterval: 0.34, magSize: 18, reloadSec: 1.1, recoil: 0.022, spread: 0.001, pellets: 1, muzzleSpeed: 780, gravity: 0, pierce: 3, blastRadius: 6, proxRadius: 0, tracerEvery: 1, armorMult: 1.48, falloffStart: 420, falloffEnd: 850, projectileKind: 'rail_gold', behaviorTag: 'Rail Slug · Pierces 3', cost: 9800, rankReq: 1, bodyHex: 0x161b26, accentHex: 0xfde047, swatch: '#fde047' },
];

export const VEHICLE_CATALOG: VehicleDef[] = [
  { id: 'v_scout', name: 'Atlas 4x4 Scout', category: 'Recon', chassisStyle: 'scout4x4', hpBonus: 0, speedMult: 1.0, gunDmgMult: 1.0, shellDmgMult: 1.0, cost: 0, rankReq: 1, paintHex: 0x3b6ea5, secondaryHex: 0x1e293b, accentHex: 0x38bdf8, swatch: '#3b82f6' },
  { id: 'v_buggy', name: 'Dune Striker', category: 'Recon', chassisStyle: 'buggy', hpBonus: -15, speedMult: 1.28, gunDmgMult: 1.05, shellDmgMult: 0.95, cost: 700, rankReq: 1, paintHex: 0xc97b2c, secondaryHex: 0x292524, accentHex: 0xfbbf24, swatch: '#d97706' },
  { id: 'v_humvee', name: 'Kodiak Armored', category: 'Assault', chassisStyle: 'scout4x4', hpBonus: 35, speedMult: 1.08, gunDmgMult: 1.15, shellDmgMult: 1.05, cost: 1100, rankReq: 1, paintHex: 0x4b5d44, secondaryHex: 0x232920, accentHex: 0xc2a362, swatch: '#5f7367' },
  { id: 'v_intercept', name: 'Viper Interceptor', category: 'Recon', chassisStyle: 'interceptor', hpBonus: 15, speedMult: 1.38, gunDmgMult: 1.18, shellDmgMult: 1.1, cost: 1520, rankReq: 1, paintHex: 0x0c4a6e, secondaryHex: 0x0f172a, accentHex: 0x38bdf8, swatch: '#0ea5e9' },
  { id: 'v_mrap', name: 'Cougar MRAP', category: 'APC', chassisStyle: 'mrap', hpBonus: 70, speedMult: 0.96, gunDmgMult: 1.2, shellDmgMult: 1.18, cost: 1940, rankReq: 1, paintHex: 0xa1886f, secondaryHex: 0x3b352d, accentHex: 0xfde68a, swatch: '#a1887f' },
  { id: 'v_stryker', name: 'Stryker ICV', category: 'APC', chassisStyle: 'mrap', hpBonus: 95, speedMult: 1.06, gunDmgMult: 1.28, shellDmgMult: 1.22, cost: 2450, rankReq: 1, paintHex: 0x5c6b7a, secondaryHex: 0x262e36, accentHex: 0x94a3b8, swatch: '#64748b' },
  { id: 'v_bradley', name: 'Bradley IFV', category: 'Assault', chassisStyle: 'ifv', hpBonus: 120, speedMult: 1.02, gunDmgMult: 1.36, shellDmgMult: 1.32, cost: 3100, rankReq: 1, paintHex: 0x626b54, secondaryHex: 0x272b21, accentHex: 0xeab308, swatch: '#7c8467' },
  { id: 'v_gepard', name: 'Gepard AA Flak', category: 'AA', chassisStyle: 'aa_flak', hpBonus: 110, speedMult: 1.04, gunDmgMult: 1.5, shellDmgMult: 1.28, cost: 3650, rankReq: 1, paintHex: 0x3a4756, secondaryHex: 0x1e252e, accentHex: 0x22d3ee, swatch: '#475569' },
  { id: 'v_rocket', name: 'HIMARS Buggy', category: 'Artillery', chassisStyle: 'rocket', hpBonus: 80, speedMult: 1.16, gunDmgMult: 1.2, shellDmgMult: 1.65, cost: 4200, rankReq: 1, paintHex: 0x9e2a2b, secondaryHex: 0x27272a, accentHex: 0xf97316, swatch: '#dc2626' },
  { id: 'v_scorpion', name: 'Scorpion Light', category: 'Tank', chassisStyle: 'light_tank', hpBonus: 140, speedMult: 1.12, gunDmgMult: 1.42, shellDmgMult: 1.5, cost: 4950, rankReq: 1, paintHex: 0x1f6f54, secondaryHex: 0x16241f, accentHex: 0x34d399, swatch: '#10b981' },
  { id: 'v_t90', name: 'Ironclad T-90', category: 'Tank', chassisStyle: 'mbt', hpBonus: 190, speedMult: 0.94, gunDmgMult: 1.45, shellDmgMult: 1.68, cost: 5700, rankReq: 1, paintHex: 0x3f4c3f, secondaryHex: 0x1c211c, accentHex: 0x84cc16, swatch: '#4d604d' },
  { id: 'v_leopard', name: 'Leopard 2A7', category: 'Tank', chassisStyle: 'mbt', hpBonus: 220, speedMult: 1.04, gunDmgMult: 1.52, shellDmgMult: 1.75, cost: 6450, rankReq: 1, paintHex: 0x4b5563, secondaryHex: 0x1f242b, accentHex: 0xfbbf24, swatch: '#6b7280' },
  { id: 'v_abrams', name: 'M1A2 Abrams X', category: 'Tank', chassisStyle: 'mbt', hpBonus: 260, speedMult: 1.08, gunDmgMult: 1.6, shellDmgMult: 1.88, cost: 7450, rankReq: 1, paintHex: 0x9c8e70, secondaryHex: 0x2e2a22, accentHex: 0xfef08a, swatch: '#b8a885' },
  { id: 'v_pantsir', name: 'Aegis AA Titan', category: 'AA', chassisStyle: 'aa_sam', hpBonus: 200, speedMult: 1.14, gunDmgMult: 1.85, shellDmgMult: 1.8, cost: 8550, rankReq: 1, paintHex: 0x1d4e89, secondaryHex: 0x0f172a, accentHex: 0x38bdf8, swatch: '#0284c7' },
  { id: 'v_paladin', name: 'Paladin Siege', category: 'Artillery', chassisStyle: 'artillery', hpBonus: 250, speedMult: 1.0, gunDmgMult: 1.65, shellDmgMult: 2.15, cost: 9500, rankReq: 1, paintHex: 0xb45309, secondaryHex: 0x26211c, accentHex: 0xfcd34d, swatch: '#f59e0b' },
  { id: 'v_mammoth', name: 'Apex Mammoth', category: 'Tank', chassisStyle: 'mammoth', hpBonus: 340, speedMult: 1.18, gunDmgMult: 2.0, shellDmgMult: 2.35, cost: 11500, rankReq: 1, paintHex: 0x1e2430, secondaryHex: 0x0b0f17, accentHex: 0xfde047, swatch: '#fde047' },
];

export const PLANE_CATALOG: PlaneDef[] = [
  { id: 'p_skyhawk', name: 'Skyhawk 172', category: 'Prop', airframe: 'skyhawk', visualId: 'skyhawk172', hpBonus: 0, speedMult: 0.92, gunDmgMult: 0.95, missileDmgMult: 1.0, cost: 0, rankReq: 1, hullHex: 0xf4f6f8, secondaryHex: 0x102a4c, liveryHex: 0xdca12a, canopyHex: 0x1a334e, swatch: '#e0a426' },
  { id: 'p_falcon', name: 'Falcon F-16', category: 'Fighter', airframe: 'falcon', visualId: 'f16_falcon', hpBonus: 15, speedMult: 1.0, gunDmgMult: 1.05, missileDmgMult: 1.05, cost: 780, rankReq: 1, hullHex: 0x64748b, secondaryHex: 0x334155, liveryHex: 0x38bdf8, canopyHex: 0x1e293b, swatch: '#38bdf8' },
  { id: 'p_texan', name: 'Texan II CAS', category: 'Prop', airframe: 'skyhawk', visualId: 'texan_cas', hpBonus: 40, speedMult: 1.02, gunDmgMult: 1.25, missileDmgMult: 1.12, cost: 1160, rankReq: 1, hullHex: 0x4b5d44, secondaryHex: 0x22291f, liveryHex: 0x22c55e, canopyHex: 0x111827, swatch: '#22c55e' },
  { id: 'p_horizon', name: 'Horizon 737', category: 'Heavy', airframe: 'horizon', visualId: 'horizon_737', hpBonus: 75, speedMult: 0.96, gunDmgMult: 1.12, missileDmgMult: 1.18, cost: 1540, rankReq: 1, hullHex: 0xf1f5f9, secondaryHex: 0x0f2947, liveryHex: 0x0ea5e9, canopyHex: 0x0d1b2a, swatch: '#0ea5e9' },
  { id: 'p_turkish_a350', name: 'Turkish Voyager', category: 'Heavy', airframe: 'horizon', visualId: 'a350_turkish', hpBonus: 95, speedMult: 1.04, gunDmgMult: 1.18, missileDmgMult: 1.24, cost: 1550, rankReq: 1, hullHex: 0xf8fafc, secondaryHex: 0xe30a17, liveryHex: 0xe30a17, canopyHex: 0x0b1220, swatch: '#e30a17' },
  { id: 'p_gripen', name: 'Gripen E', category: 'Fighter', airframe: 'falcon', visualId: 'gripen_e', hpBonus: 45, speedMult: 1.08, gunDmgMult: 1.2, missileDmgMult: 1.18, cost: 1980, rankReq: 1, hullHex: 0x7c8b99, secondaryHex: 0x2b3642, liveryHex: 0xf59e0b, canopyHex: 0x1e293b, swatch: '#94a3b8' },
  { id: 'p_rafale', name: 'Rafale M', category: 'Fighter', airframe: 'falcon', visualId: 'rafale_m', hpBonus: 60, speedMult: 1.12, gunDmgMult: 1.26, missileDmgMult: 1.25, cost: 2540, rankReq: 1, hullHex: 0x25406b, secondaryHex: 0x15253d, liveryHex: 0x60a5fa, canopyHex: 0x0f172a, swatch: '#3b82f6' },
  { id: 'p_typhoon', name: 'Eurofighter Typhoon', category: 'Fighter', airframe: 'falcon', visualId: 'typhoon', hpBonus: 70, speedMult: 1.16, gunDmgMult: 1.32, missileDmgMult: 1.3, cost: 3100, rankReq: 1, hullHex: 0x9aa6b2, secondaryHex: 0x3b4754, liveryHex: 0xef4444, canopyHex: 0x0f172a, swatch: '#ef4444' },
  { id: 'p_a10', name: 'Thunderbolt A-10', category: 'Strike', airframe: 'skyhawk', visualId: 'a10_warthog', hpBonus: 135, speedMult: 1.06, gunDmgMult: 1.75, missileDmgMult: 1.38, cost: 3750, rankReq: 1, hullHex: 0x525e50, secondaryHex: 0x2a3129, liveryHex: 0xeab308, canopyHex: 0x111827, swatch: '#6b7e72' },
  { id: 'p_su35', name: 'Flanker Su-35', category: 'Fighter', airframe: 'falcon', visualId: 'su35_flanker', hpBonus: 95, speedMult: 1.2, gunDmgMult: 1.42, missileDmgMult: 1.45, cost: 4400, rankReq: 1, hullHex: 0x155e75, secondaryHex: 0x0f172a, liveryHex: 0x22d3ee, canopyHex: 0x164e63, swatch: '#22d3ee' },
  { id: 'p_ac130', name: 'Spectre Gunship', category: 'Heavy', airframe: 'horizon', visualId: 'ac130_spectre', hpBonus: 170, speedMult: 1.0, gunDmgMult: 1.85, missileDmgMult: 1.55, cost: 5150, rankReq: 1, hullHex: 0x334155, secondaryHex: 0x181e27, liveryHex: 0xf97316, canopyHex: 0x0b1220, swatch: '#f97316' },
  { id: 'p_f15ex', name: 'Eagle F-15EX', category: 'Strike', airframe: 'falcon', visualId: 'f15_eagle', hpBonus: 115, speedMult: 1.24, gunDmgMult: 1.5, missileDmgMult: 1.62, cost: 5900, rankReq: 1, hullHex: 0x94a3b8, secondaryHex: 0x28323e, liveryHex: 0xf97316, canopyHex: 0x1e293b, swatch: '#cbd5e1' },
  { id: 'p_f35', name: 'Lightning F-35', category: 'Stealth', airframe: 'falcon', visualId: 'f35_lightning', hpBonus: 135, speedMult: 1.26, gunDmgMult: 1.6, missileDmgMult: 1.7, cost: 6750, rankReq: 1, hullHex: 0x27303f, secondaryHex: 0x111827, liveryHex: 0x38bdf8, canopyHex: 0xb45309, swatch: '#475569' },
  { id: 'p_b2', name: 'Spirit B-2', category: 'Bomber', airframe: 'horizon', visualId: 'b2_spirit', hpBonus: 210, speedMult: 1.12, gunDmgMult: 1.7, missileDmgMult: 2.0, cost: 7650, rankReq: 1, hullHex: 0x141821, secondaryHex: 0x090c12, liveryHex: 0x64748b, canopyHex: 0x1e293b, swatch: '#334155' },
  { id: 'p_f22', name: 'Raptor F-22', category: 'Stealth', airframe: 'falcon', visualId: 'f22_raptor', hpBonus: 160, speedMult: 1.32, gunDmgMult: 1.78, missileDmgMult: 1.85, cost: 8750, rankReq: 1, hullHex: 0x526073, secondaryHex: 0x1f2937, liveryHex: 0x60a5fa, canopyHex: 0xd97706, swatch: '#60a5fa' },
  { id: 'p_sr71', name: 'Darkstar SR-72', category: 'Stealth', airframe: 'falcon', visualId: 'sr72_darkstar', hpBonus: 185, speedMult: 1.48, gunDmgMult: 1.85, missileDmgMult: 1.98, cost: 10000, rankReq: 1, hullHex: 0x111318, secondaryHex: 0x06070a, liveryHex: 0xf59e0b, canopyHex: 0x38bdf8, swatch: '#f59e0b' },
  { id: 'p_apex_jet', name: 'Apex Valkyrie', category: 'Stealth', airframe: 'falcon', visualId: 'apex_valkyrie', hpBonus: 245, speedMult: 1.52, gunDmgMult: 2.2, missileDmgMult: 2.35, cost: 12200, rankReq: 1, hullHex: 0x1a1f2c, secondaryHex: 0x0b0f18, liveryHex: 0xfde047, canopyHex: 0x22d3ee, swatch: '#fde047' },
];

export const DUTY_CATALOG: DutyDef[] = [
  { id: 'd_pilot', name: 'Combat Aviator', category: 'Air', perkSummary: '+10% Speed · +8% Dmg', dmgBonus: 0.08, hpBonus: 0, speedBonus: 0.1, rewardBonus: 0.0, repairBonus: 0, reloadBonus: 0.0, cost: 0, rankReq: 1 },
  { id: 'd_rifleman', name: 'Assault Rifleman', category: 'Infantry', perkSummary: '+12% Dmg · +15 HP', dmgBonus: 0.12, hpBonus: 15, speedBonus: 0, rewardBonus: 0.0, repairBonus: 0, reloadBonus: 0.0, cost: 520, rankReq: 1 },
  { id: 'd_driver', name: 'Armored Driver', category: 'Ground', perkSummary: '+14% Speed · +25 HP', dmgBonus: 0, hpBonus: 25, speedBonus: 0.14, rewardBonus: 0.0, repairBonus: 0.1, reloadBonus: 0, cost: 800, rankReq: 1 },
  { id: 'd_medic', name: 'Field Medic', category: 'Infantry', perkSummary: '+60% Repair · +20 HP', dmgBonus: 0, hpBonus: 20, speedBonus: 0.05, rewardBonus: 0, repairBonus: 0.6, reloadBonus: 0, cost: 1180, rankReq: 1 },
  { id: 'd_recon', name: 'Recon Specialist', category: 'Infantry', perkSummary: '+15% Speed · +15% CR/XP', dmgBonus: 0.06, hpBonus: 0, speedBonus: 0.15, rewardBonus: 0.15, repairBonus: 0, reloadBonus: 0.05, cost: 1540, rankReq: 1 },
  { id: 'd_engineer', name: 'Combat Engineer', category: 'Ground', perkSummary: '+45% Repair · -12% Reload', dmgBonus: 0.05, hpBonus: 20, speedBonus: 0, rewardBonus: 0.08, repairBonus: 0.45, reloadBonus: 0.12, cost: 1920, rankReq: 1 },
  { id: 'd_jtac', name: 'JTAC Air Caller', category: 'Air', perkSummary: '+16% Dmg · -15% Reload', dmgBonus: 0.16, hpBonus: 0, speedBonus: 0.06, rewardBonus: 0.1, repairBonus: 0, reloadBonus: 0.15, cost: 2380, rankReq: 1 },
  { id: 'd_raider', name: 'Base Raider', category: 'Command', perkSummary: '+20% CR/XP · +25 HP', dmgBonus: 0.1, hpBonus: 25, speedBonus: 0.08, rewardBonus: 0.2, repairBonus: 0, reloadBonus: 0.05, cost: 2940, rankReq: 1 },
  { id: 'd_demo', name: 'Demolition Tech', category: 'Ground', perkSummary: '+22% Dmg · -18% Reload', dmgBonus: 0.22, hpBonus: 10, speedBonus: 0, rewardBonus: 0, repairBonus: 0, reloadBonus: 0.18, cost: 3500, rankReq: 1 },
  { id: 'd_paratroop', name: 'Airborne Ranger', category: 'Infantry', perkSummary: '+18% Speed · +18% Dmg', dmgBonus: 0.18, hpBonus: 25, speedBonus: 0.18, rewardBonus: 0.1, repairBonus: 0, reloadBonus: 0.06, cost: 4050, rankReq: 1 },
  { id: 'd_tankcmd', name: 'Armor Commander', category: 'Ground', perkSummary: '+55 HP · +15% Dmg', dmgBonus: 0.15, hpBonus: 55, speedBonus: 0.08, rewardBonus: 0.1, repairBonus: 0.2, reloadBonus: 0.08, cost: 4700, rankReq: 1 },
  { id: 'd_winglead', name: 'Squadron Leader', category: 'Air', perkSummary: '+20% Speed · -20% Reload', dmgBonus: 0.18, hpBonus: 20, speedBonus: 0.2, rewardBonus: 0.15, repairBonus: 0, reloadBonus: 0.2, cost: 5450, rankReq: 1 },
  { id: 'd_quarter', name: 'Quartermaster', category: 'Command', perkSummary: '+45% CR/XP · +25% Repair', dmgBonus: 0.05, hpBonus: 20, speedBonus: 0.05, rewardBonus: 0.45, repairBonus: 0.25, reloadBonus: 0.1, cost: 6100, rankReq: 1 },
  { id: 'd_specops', name: 'MW3 Ghost Ops', category: 'Infantry', perkSummary: '+28% Dmg · +22% Speed', dmgBonus: 0.28, hpBonus: 30, speedBonus: 0.22, rewardBonus: 0.2, repairBonus: 0.1, reloadBonus: 0.16, cost: 7050, rankReq: 1 },
  { id: 'd_marshall', name: 'Theater Marshal', category: 'Command', perkSummary: '+35% CR/XP · +45 HP · +20% Dmg', dmgBonus: 0.2, hpBonus: 45, speedBonus: 0.12, rewardBonus: 0.35, repairBonus: 0.25, reloadBonus: 0.16, cost: 8350, rankReq: 1 },
  { id: 'd_supreme', name: 'Supreme Commander', category: 'Command', perkSummary: '+35% Dmg · +70 HP · +40% CR/XP', dmgBonus: 0.35, hpBonus: 70, speedBonus: 0.24, rewardBonus: 0.4, repairBonus: 0.45, reloadBonus: 0.24, cost: 10500, rankReq: 1 },
];
