import type { AircraftId } from './types';

export interface WeaponDef {
  id: string;
  name: string;
  category: 'Rifle' | 'SMG' | 'Shotgun' | 'LMG' | 'Marksman' | 'Launcher' | 'Rail';
  damage: number;
  fireInterval: number; // seconds between shots
  magSize: number;
  reloadSec: number;
  recoil: number;
  spread: number;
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
  hpBonus: number;
  speedMult: number;
  gunDmgMult: number;
  shellDmgMult: number;
  cost: number;
  rankReq: number;
  paintHex: number;
  swatch: string;
}

export interface PlaneDef {
  id: string;
  name: string;
  category: 'Prop' | 'Fighter' | 'Stealth' | 'Strike' | 'Bomber' | 'Heavy';
  airframe: AircraftId;
  hpBonus: number;
  speedMult: number;
  gunDmgMult: number;
  missileDmgMult: number;
  cost: number;
  rankReq: number;
  liveryHex: number;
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
  { id: 'w_m4', name: 'M4A1 Tactical', category: 'Rifle', damage: 18, fireInterval: 0.095, magSize: 32, reloadSec: 1.35, recoil: 0.012, spread: 0.008, cost: 0, rankReq: 1, bodyHex: 0x2a313c, accentHex: 0x38bdf8, swatch: '#38bdf8' },
  { id: 'w_mp7', name: 'MP7 Vector', category: 'SMG', damage: 14, fireInterval: 0.068, magSize: 40, reloadSec: 1.15, recoil: 0.009, spread: 0.015, cost: 140, rankReq: 1, bodyHex: 0x1f2937, accentHex: 0x22d3ee, swatch: '#22d3ee' },
  { id: 'w_ak74', name: 'AK-74M Spec', category: 'Rifle', damage: 24, fireInterval: 0.115, magSize: 30, reloadSec: 1.45, recoil: 0.018, spread: 0.01, cost: 220, rankReq: 2, bodyHex: 0x3b2f26, accentHex: 0xf59e0b, swatch: '#f59e0b' },
  { id: 'w_m870', name: 'M870 Breacher', category: 'Shotgun', damage: 46, fireInterval: 0.42, magSize: 10, reloadSec: 1.6, recoil: 0.042, spread: 0.04, cost: 280, rankReq: 2, bodyHex: 0x27272a, accentHex: 0xef4444, swatch: '#ef4444' },
  { id: 'w_scar', name: 'SCAR-H Heavy', category: 'Rifle', damage: 29, fireInterval: 0.125, magSize: 28, reloadSec: 1.45, recoil: 0.019, spread: 0.006, cost: 360, rankReq: 3, bodyHex: 0x8d7b5e, accentHex: 0xfde68a, swatch: '#d6b77f' },
  { id: 'w_p90', name: 'P90 Horizon', category: 'SMG', damage: 16, fireInterval: 0.062, magSize: 52, reloadSec: 1.35, recoil: 0.008, spread: 0.014, cost: 420, rankReq: 3, bodyHex: 0x334155, accentHex: 0x818cf8, swatch: '#818cf8' },
  { id: 'w_m249', name: 'M249 SAW', category: 'LMG', damage: 23, fireInterval: 0.088, magSize: 80, reloadSec: 2.0, recoil: 0.016, spread: 0.014, cost: 520, rankReq: 4, bodyHex: 0x3f4c3f, accentHex: 0x84cc16, swatch: '#84cc16' },
  { id: 'w_mk14', name: 'MK14 EBR', category: 'Marksman', damage: 48, fireInterval: 0.28, magSize: 18, reloadSec: 1.45, recoil: 0.025, spread: 0.002, cost: 600, rankReq: 5, bodyHex: 0x475569, accentHex: 0x38bdf8, swatch: '#64748b' },
  { id: 'w_aa12', name: 'AA-12 Auto', category: 'Shotgun', damage: 38, fireInterval: 0.24, magSize: 20, reloadSec: 1.6, recoil: 0.028, spread: 0.036, cost: 720, rankReq: 5, bodyHex: 0x1e293b, accentHex: 0xf97316, swatch: '#f97316' },
  { id: 'w_acr', name: 'ACR MW-Spec', category: 'Rifle', damage: 30, fireInterval: 0.086, magSize: 38, reloadSec: 1.2, recoil: 0.009, spread: 0.005, cost: 850, rankReq: 6, bodyHex: 0x4b5563, accentHex: 0x60a5fa, swatch: '#60a5fa' },
  { id: 'w_mg3', name: 'MG3 Viper', category: 'LMG', damage: 28, fireInterval: 0.072, magSize: 95, reloadSec: 1.9, recoil: 0.017, spread: 0.012, cost: 980, rankReq: 7, bodyHex: 0x262626, accentHex: 0x10b981, swatch: '#10b981' },
  { id: 'w_m82', name: 'M82 Barrett', category: 'Marksman', damage: 92, fireInterval: 0.56, magSize: 10, reloadSec: 1.75, recoil: 0.048, spread: 0.001, cost: 1120, rankReq: 8, bodyHex: 0x3f3f46, accentHex: 0xfacc15, swatch: '#facc15' },
  { id: 'w_sig', name: 'MCX Spear', category: 'Rifle', damage: 36, fireInterval: 0.09, magSize: 36, reloadSec: 1.2, recoil: 0.011, spread: 0.004, cost: 1280, rankReq: 9, bodyHex: 0x7c6f5b, accentHex: 0x38bdf8, swatch: '#a89578' },
  { id: 'w_xm25', name: 'XM25 Airburst', category: 'Launcher', damage: 78, fireInterval: 0.48, magSize: 12, reloadSec: 1.7, recoil: 0.032, spread: 0.012, cost: 1450, rankReq: 10, bodyHex: 0x1f2937, accentHex: 0xf43f5e, swatch: '#f43f5e' },
  { id: 'w_pulse', name: 'MK-IX Gauss', category: 'Rail', damage: 58, fireInterval: 0.14, magSize: 30, reloadSec: 1.15, recoil: 0.01, spread: 0.002, cost: 1700, rankReq: 12, bodyHex: 0x0f172a, accentHex: 0x38bdf8, swatch: '#0ea5e9' },
  { id: 'w_apex', name: 'Apex Railgun', category: 'Rail', damage: 115, fireInterval: 0.34, magSize: 18, reloadSec: 1.1, recoil: 0.02, spread: 0.001, cost: 2100, rankReq: 14, bodyHex: 0x111827, accentHex: 0xfde047, swatch: '#fde047' },
];

export const VEHICLE_CATALOG: VehicleDef[] = [
  { id: 'v_scout', name: 'Atlas 4x4 Scout', category: 'Recon', hpBonus: 0, speedMult: 1.0, gunDmgMult: 1.0, shellDmgMult: 1.0, cost: 0, rankReq: 1, paintHex: 0x3b82f6, swatch: '#3b82f6' },
  { id: 'v_buggy', name: 'Dune Striker', category: 'Recon', hpBonus: -15, speedMult: 1.28, gunDmgMult: 1.05, shellDmgMult: 0.95, cost: 160, rankReq: 1, paintHex: 0xd97706, swatch: '#d97706' },
  { id: 'v_humvee', name: 'Kodiak Armored', category: 'Assault', hpBonus: 35, speedMult: 1.08, gunDmgMult: 1.15, shellDmgMult: 1.05, cost: 250, rankReq: 2, paintHex: 0x4d5d53, swatch: '#5f7367' },
  { id: 'v_intercept', name: 'Viper Interceptor', category: 'Recon', hpBonus: 15, speedMult: 1.38, gunDmgMult: 1.18, shellDmgMult: 1.1, cost: 340, rankReq: 2, paintHex: 0x0ea5e9, swatch: '#0ea5e9' },
  { id: 'v_mrap', name: 'Cougar MRAP', category: 'APC', hpBonus: 70, speedMult: 0.96, gunDmgMult: 1.2, shellDmgMult: 1.18, cost: 430, rankReq: 3, paintHex: 0xa1887f, swatch: '#a1887f' },
  { id: 'v_stryker', name: 'Stryker ICV', category: 'APC', hpBonus: 95, speedMult: 1.06, gunDmgMult: 1.28, shellDmgMult: 1.22, cost: 540, rankReq: 4, paintHex: 0x64748b, swatch: '#64748b' },
  { id: 'v_bradley', name: 'Bradley IFV', category: 'Assault', hpBonus: 120, speedMult: 1.02, gunDmgMult: 1.36, shellDmgMult: 1.32, cost: 680, rankReq: 5, paintHex: 0x6b705c, swatch: '#7c8467' },
  { id: 'v_gepard', name: 'Gepard AA Flak', category: 'AA', hpBonus: 110, speedMult: 1.04, gunDmgMult: 1.5, shellDmgMult: 1.28, cost: 800, rankReq: 6, paintHex: 0x334155, swatch: '#475569' },
  { id: 'v_rocket', name: 'HIMARS Buggy', category: 'Artillery', hpBonus: 80, speedMult: 1.16, gunDmgMult: 1.2, shellDmgMult: 1.65, cost: 920, rankReq: 6, paintHex: 0xb91c1c, swatch: '#dc2626' },
  { id: 'v_scorpion', name: 'Scorpion Light', category: 'Tank', hpBonus: 140, speedMult: 1.12, gunDmgMult: 1.42, shellDmgMult: 1.5, cost: 1080, rankReq: 7, paintHex: 0x059669, swatch: '#10b981' },
  { id: 'v_t90', name: 'Ironclad T-90', category: 'Tank', hpBonus: 190, speedMult: 0.94, gunDmgMult: 1.45, shellDmgMult: 1.68, cost: 1240, rankReq: 8, paintHex: 0x3f4c3f, swatch: '#4d604d' },
  { id: 'v_leopard', name: 'Leopard 2A7', category: 'Tank', hpBonus: 220, speedMult: 1.04, gunDmgMult: 1.52, shellDmgMult: 1.75, cost: 1400, rankReq: 9, paintHex: 0x4b5563, swatch: '#6b7280' },
  { id: 'v_abrams', name: 'M1A2 Abrams X', category: 'Tank', hpBonus: 260, speedMult: 1.08, gunDmgMult: 1.6, shellDmgMult: 1.88, cost: 1620, rankReq: 10, paintHex: 0x9ca3af, swatch: '#9ca3af' },
  { id: 'v_pantsir', name: 'Aegis AA Titan', category: 'AA', hpBonus: 200, speedMult: 1.14, gunDmgMult: 1.85, shellDmgMult: 1.8, cost: 1850, rankReq: 11, paintHex: 0x0284c7, swatch: '#0284c7' },
  { id: 'v_paladin', name: 'Paladin Siege', category: 'Artillery', hpBonus: 250, speedMult: 1.0, gunDmgMult: 1.65, shellDmgMult: 2.15, cost: 2050, rankReq: 12, paintHex: 0xd97706, swatch: '#f59e0b' },
  { id: 'v_mammoth', name: 'Apex Mammoth', category: 'Tank', hpBonus: 340, speedMult: 1.18, gunDmgMult: 2.0, shellDmgMult: 2.35, cost: 2450, rankReq: 14, paintHex: 0xeab308, swatch: '#fde047' },
];

export const PLANE_CATALOG: PlaneDef[] = [
  { id: 'p_falcon', name: 'Falcon F-16', category: 'Fighter', airframe: 'falcon', hpBonus: 0, speedMult: 1.0, gunDmgMult: 1.0, missileDmgMult: 1.0, cost: 0, rankReq: 1, liveryHex: 0x38bdf8, swatch: '#38bdf8' },
  { id: 'p_skyhawk', name: 'Skyhawk 172', category: 'Prop', airframe: 'skyhawk', hpBonus: 15, speedMult: 0.9, gunDmgMult: 0.95, missileDmgMult: 1.0, cost: 0, rankReq: 1, liveryHex: 0xdca12a, swatch: '#e0a426' },
  { id: 'p_horizon', name: 'Horizon 737', category: 'Heavy', airframe: 'horizon', hpBonus: 70, speedMult: 0.95, gunDmgMult: 1.1, missileDmgMult: 1.15, cost: 0, rankReq: 1, liveryHex: 0x0ea5e9, swatch: '#0ea5e9' },
  { id: 'p_texan', name: 'Texan II CAS', category: 'Prop', airframe: 'skyhawk', hpBonus: 40, speedMult: 1.0, gunDmgMult: 1.25, missileDmgMult: 1.12, cost: 220, rankReq: 2, liveryHex: 0x16a34a, swatch: '#22c55e' },
  { id: 'p_gripen', name: 'Gripen E', category: 'Fighter', airframe: 'falcon', hpBonus: 30, speedMult: 1.08, gunDmgMult: 1.18, missileDmgMult: 1.16, cost: 340, rankReq: 2, liveryHex: 0x64748b, swatch: '#94a3b8' },
  { id: 'p_rafale', name: 'Rafale M', category: 'Fighter', airframe: 'falcon', hpBonus: 45, speedMult: 1.12, gunDmgMult: 1.26, missileDmgMult: 1.25, cost: 480, rankReq: 3, liveryHex: 0x2563eb, swatch: '#3b82f6' },
  { id: 'p_typhoon', name: 'Eurofighter Typhoon', category: 'Fighter', airframe: 'falcon', hpBonus: 60, speedMult: 1.16, gunDmgMult: 1.32, missileDmgMult: 1.3, cost: 640, rankReq: 4, liveryHex: 0x475569, swatch: '#64748b' },
  { id: 'p_a10', name: 'Thunderbolt A-10', category: 'Strike', airframe: 'skyhawk', hpBonus: 120, speedMult: 1.04, gunDmgMult: 1.75, missileDmgMult: 1.38, cost: 780, rankReq: 5, liveryHex: 0x4d5d53, swatch: '#6b7e72' },
  { id: 'p_su35', name: 'Flanker Su-35', category: 'Fighter', airframe: 'falcon', hpBonus: 85, speedMult: 1.2, gunDmgMult: 1.42, missileDmgMult: 1.45, cost: 920, rankReq: 6, liveryHex: 0x06b6d4, swatch: '#22d3ee' },
  { id: 'p_ac130', name: 'Spectre Gunship', category: 'Heavy', airframe: 'horizon', hpBonus: 165, speedMult: 1.0, gunDmgMult: 1.85, missileDmgMult: 1.55, cost: 1080, rankReq: 7, liveryHex: 0x334155, swatch: '#475569' },
  { id: 'p_f15ex', name: 'Eagle F-15EX', category: 'Strike', airframe: 'falcon', hpBonus: 105, speedMult: 1.24, gunDmgMult: 1.5, missileDmgMult: 1.62, cost: 1260, rankReq: 8, liveryHex: 0x94a3b8, swatch: '#cbd5e1' },
  { id: 'p_f35', name: 'Lightning F-35', category: 'Stealth', airframe: 'falcon', hpBonus: 125, speedMult: 1.26, gunDmgMult: 1.6, missileDmgMult: 1.7, cost: 1450, rankReq: 9, liveryHex: 0x1e293b, swatch: '#334155' },
  { id: 'p_b2', name: 'Spirit B-2', category: 'Bomber', airframe: 'horizon', hpBonus: 200, speedMult: 1.12, gunDmgMult: 1.7, missileDmgMult: 2.0, cost: 1650, rankReq: 10, liveryHex: 0x0f172a, swatch: '#1e293b' },
  { id: 'p_f22', name: 'Raptor F-22', category: 'Stealth', airframe: 'falcon', hpBonus: 155, speedMult: 1.32, gunDmgMult: 1.78, missileDmgMult: 1.85, cost: 1880, rankReq: 11, liveryHex: 0x60a5fa, swatch: '#60a5fa' },
  { id: 'p_sr71', name: 'Darkstar SR-72', category: 'Stealth', airframe: 'falcon', hpBonus: 180, speedMult: 1.48, gunDmgMult: 1.85, missileDmgMult: 1.98, cost: 2150, rankReq: 13, liveryHex: 0xd97706, swatch: '#f59e0b' },
  { id: 'p_apex_jet', name: 'Apex Valkyrie', category: 'Stealth', airframe: 'falcon', hpBonus: 240, speedMult: 1.52, gunDmgMult: 2.2, missileDmgMult: 2.35, cost: 2600, rankReq: 15, liveryHex: 0xfde047, swatch: '#fde047' },
];

export const DUTY_CATALOG: DutyDef[] = [
  { id: 'd_pilot', name: 'Combat Aviator', category: 'Air', perkSummary: '+10% Speed · +8% Dmg', dmgBonus: 0.08, hpBonus: 0, speedBonus: 0.1, rewardBonus: 0.0, repairBonus: 0, reloadBonus: 0.0, cost: 0, rankReq: 1 },
  { id: 'd_rifleman', name: 'Assault Rifleman', category: 'Infantry', perkSummary: '+12% Dmg · +15 HP', dmgBonus: 0.12, hpBonus: 15, speedBonus: 0, rewardBonus: 0.0, repairBonus: 0, reloadBonus: 0.0, cost: 120, rankReq: 1 },
  { id: 'd_driver', name: 'Armored Driver', category: 'Ground', perkSummary: '+14% Speed · +25 HP', dmgBonus: 0, hpBonus: 25, speedBonus: 0.14, rewardBonus: 0.0, repairBonus: 0.1, reloadBonus: 0, cost: 180, rankReq: 2 },
  { id: 'd_medic', name: 'Field Medic', category: 'Infantry', perkSummary: '+60% Repair · +20 HP', dmgBonus: 0, hpBonus: 20, speedBonus: 0.05, rewardBonus: 0, repairBonus: 0.6, reloadBonus: 0, cost: 260, rankReq: 2 },
  { id: 'd_recon', name: 'Recon Specialist', category: 'Infantry', perkSummary: '+15% Speed · +15% CR/XP', dmgBonus: 0.06, hpBonus: 0, speedBonus: 0.15, rewardBonus: 0.15, repairBonus: 0, reloadBonus: 0.05, cost: 340, rankReq: 3 },
  { id: 'd_engineer', name: 'Combat Engineer', category: 'Ground', perkSummary: '+45% Repair · -12% Reload', dmgBonus: 0.05, hpBonus: 20, speedBonus: 0, rewardBonus: 0.08, repairBonus: 0.45, reloadBonus: 0.12, cost: 420, rankReq: 4 },
  { id: 'd_jtac', name: 'JTAC Air Caller', category: 'Air', perkSummary: '+16% Dmg · -15% Reload', dmgBonus: 0.16, hpBonus: 0, speedBonus: 0.06, rewardBonus: 0.1, repairBonus: 0, reloadBonus: 0.15, cost: 520, rankReq: 4 },
  { id: 'd_raider', name: 'Base Raider', category: 'Command', perkSummary: '+20% CR/XP · +25 HP', dmgBonus: 0.1, hpBonus: 25, speedBonus: 0.08, rewardBonus: 0.2, repairBonus: 0, reloadBonus: 0.05, cost: 640, rankReq: 5 },
  { id: 'd_demo', name: 'Demolition Tech', category: 'Ground', perkSummary: '+22% Dmg · -18% Reload', dmgBonus: 0.22, hpBonus: 10, speedBonus: 0, rewardBonus: 0, repairBonus: 0, reloadBonus: 0.18, cost: 760, rankReq: 6 },
  { id: 'd_paratroop', name: 'Airborne Ranger', category: 'Infantry', perkSummary: '+18% Speed · +18% Dmg', dmgBonus: 0.18, hpBonus: 25, speedBonus: 0.18, rewardBonus: 0.1, repairBonus: 0, reloadBonus: 0.06, cost: 880, rankReq: 7 },
  { id: 'd_tankcmd', name: 'Armor Commander', category: 'Ground', perkSummary: '+55 HP · +15% Dmg', dmgBonus: 0.15, hpBonus: 55, speedBonus: 0.08, rewardBonus: 0.1, repairBonus: 0.2, reloadBonus: 0.08, cost: 1020, rankReq: 8 },
  { id: 'd_winglead', name: 'Squadron Leader', category: 'Air', perkSummary: '+20% Speed · -20% Reload', dmgBonus: 0.18, hpBonus: 20, speedBonus: 0.2, rewardBonus: 0.15, repairBonus: 0, reloadBonus: 0.2, cost: 1180, rankReq: 9 },
  { id: 'd_quarter', name: 'Quartermaster', category: 'Command', perkSummary: '+45% CR/XP · +25% Repair', dmgBonus: 0.05, hpBonus: 20, speedBonus: 0.05, rewardBonus: 0.45, repairBonus: 0.25, reloadBonus: 0.1, cost: 1320, rankReq: 10 },
  { id: 'd_specops', name: 'MW3 Ghost Ops', category: 'Infantry', perkSummary: '+28% Dmg · +22% Speed', dmgBonus: 0.28, hpBonus: 30, speedBonus: 0.22, rewardBonus: 0.2, repairBonus: 0.1, reloadBonus: 0.16, cost: 1520, rankReq: 11 },
  { id: 'd_marshall', name: 'Theater Marshal', category: 'Command', perkSummary: '+35% CR/XP · +45 HP · +20% Dmg', dmgBonus: 0.2, hpBonus: 45, speedBonus: 0.12, rewardBonus: 0.35, repairBonus: 0.25, reloadBonus: 0.16, cost: 1800, rankReq: 13 },
  { id: 'd_supreme', name: 'Supreme Commander', category: 'Command', perkSummary: '+35% Dmg · +70 HP · +40% CR/XP', dmgBonus: 0.35, hpBonus: 70, speedBonus: 0.24, rewardBonus: 0.4, repairBonus: 0.45, reloadBonus: 0.24, cost: 2250, rankReq: 15 },
];
