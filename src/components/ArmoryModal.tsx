import { useEffect, useState } from 'react';
import { Award, Car, Check, Coins, Crosshair, HeartPulse, Lock, Package, Plane, Shield, Star, Target, UserCheck, Wrench, X } from 'lucide-react';
import {
  BANDAGE_COST,
  BANDAGE_HEAL_PCT,
  LIVERIES,
  LOOT_CRATE_COST,
  MAX_BANDAGES,
  MEDKIT_PACK_COST,
  MEDKIT_PACK_COUNT,
  MEDAL_DEFS,
  UPGRADE_DEFS,
  getRankInfo,
  getUpgradeCost,
  type CareerStats,
  type LiveryId,
  type UpgradeKey,
} from '../sim/progression';
import {
  DUTY_CATALOG,
  PLANE_CATALOG,
  VEHICLE_CATALOG,
  WEAPON_CATALOG,
} from '../sim/arsenal';
import { HangarPreview3D } from './HangarPreview3D';

export type HQTab = 'weapons' | 'vehicles' | 'planes' | 'duties' | 'supplies' | 'upgrades' | 'missions' | 'career';

interface ArmoryModalProps {
  career: CareerStats;
  initialTab?: HQTab;
  inCombat?: boolean;
  securedBaseName?: string | null;
  playerHp?: number;
  playerMaxHp?: number;
  lastCrateReward?: string | null;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onSelectOrBuyLivery: (id: LiveryId) => void;
  onSelectOrBuyWeapon: (id: string) => void;
  onSelectOrBuyVehicle: (id: string) => void;
  onSelectOrBuyPlane: (id: string) => void;
  onSelectOrBuyDuty: (id: string) => void;
  onBuyBandage: () => void;
  onBuyMedkitPack: () => void;
  onBuyLootCrate: () => void;
  onUseBandage: () => void;
  onClose: () => void;
}

const PLANE_CLASSES = ['All', 'Prop', 'Fighter', 'Strike', 'Stealth', 'Bomber', 'Heavy'] as const;
const VEHICLE_CLASSES = ['All', 'Recon', 'Assault', 'APC', 'Tank', 'AA', 'Artillery'] as const;
const WEAPON_CLASSES = ['All', 'Rifle', 'SMG', 'Shotgun', 'LMG', 'Marksman', 'Launcher', 'Rail'] as const;

const PLANE_CLASS_ROLE: Record<string, string> = {
  Prop: 'Light Support',
  Fighter: 'Air Superiority',
  Strike: 'Ground Attack',
  Stealth: 'Low-Observable',
  Bomber: 'Heavy Payload',
  Heavy: 'Gunship / Transport',
};

const VEHICLE_CLASS_ROLE: Record<string, string> = {
  Recon: 'Fast Scout',
  Assault: 'Multi-Role IFV',
  APC: 'Armored Carrier',
  Tank: 'Main Battle Armor',
  AA: 'Anti-Air Defense',
  Artillery: 'Long-Range Siege',
};

const WEAPON_CLASS_ROLE: Record<string, string> = {
  Rifle: 'Balanced Range',
  SMG: 'Rapid Close-Quarters',
  Shotgun: 'Breaching Spread',
  LMG: 'Sustained Suppression',
  Marksman: 'Precision Long-Range',
  Launcher: 'Splash Explosive',
  Rail: 'Hyper-Velocity',
};

export function ArmoryModal({
  career,
  initialTab = 'planes',
  inCombat = false,
  securedBaseName = null,
  playerHp = 100,
  playerMaxHp = 100,
  lastCrateReward = null,
  onBuyUpgrade,
  onSelectOrBuyLivery,
  onSelectOrBuyWeapon,
  onSelectOrBuyVehicle,
  onSelectOrBuyPlane,
  onSelectOrBuyDuty,
  onBuyBandage,
  onBuyMedkitPack,
  onBuyLootCrate,
  onUseBandage,
  onClose,
}: ArmoryModalProps) {
  const [tab, setTab] = useState<HQTab>(initialTab);
  const [planeClass, setPlaneClass] = useState<string>('All');
  const [vehicleClass, setVehicleClass] = useState<string>('All');
  const [weaponClass, setWeaponClass] = useState<string>('All');
  const [hoverPlaneId, setHoverPlaneId] = useState<string | null>(null);
  const [hoverVehicleId, setHoverVehicleId] = useState<string | null>(null);
  const [hoverWeaponId, setHoverWeaponId] = useState<string | null>(null);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const rank = getRankInfo(career.xp);
  const activeLivery = LIVERIES.find((l) => l.id === career.activeLivery) || LIVERIES[0];
  const filteredPlanes = planeClass === 'All' ? PLANE_CATALOG : PLANE_CATALOG.filter((p) => p.category === planeClass);
  const filteredVehicles = vehicleClass === 'All' ? VEHICLE_CATALOG : VEHICLE_CATALOG.filter((v) => v.category === vehicleClass);
  const filteredWeapons = weaponClass === 'All' ? WEAPON_CATALOG : WEAPON_CATALOG.filter((w) => w.category === weaponClass);
  const previewPlane = PLANE_CATALOG.find((p) => p.id === (hoverPlaneId || career.activePlaneId)) || filteredPlanes[0] || PLANE_CATALOG[0];
  const previewVehicle = VEHICLE_CATALOG.find((v) => v.id === (hoverVehicleId || career.activeVehicleId)) || filteredVehicles[0] || VEHICLE_CATALOG[0];
  const previewWeapon = WEAPON_CATALOG.find((w) => w.id === (hoverWeaponId || career.activeWeaponId)) || filteredWeapons[0] || WEAPON_CATALOG[0];
  const medkitSavings = BANDAGE_COST * MEDKIT_PACK_COUNT - MEDKIT_PACK_COST;

  const tabs: Array<{ id: HQTab; label: string; icon: typeof Wrench }> = [
    { id: 'planes', label: `Aircraft (${career.ownedPlanes.length}/${PLANE_CATALOG.length})`, icon: Plane },
    { id: 'supplies', label: `Supplies (${career.bandages}/${MAX_BANDAGES})`, icon: HeartPulse },
    { id: 'vehicles', label: `Cars & Tanks (${career.ownedVehicles.length}/${VEHICLE_CATALOG.length})`, icon: Car },
    { id: 'weapons', label: `Weapons (${career.ownedWeapons.length}/${WEAPON_CATALOG.length})`, icon: Crosshair },
    { id: 'duties', label: `Duties (${career.ownedDuties.length}/${DUTY_CATALOG.length})`, icon: UserCheck },
    { id: 'upgrades', label: 'Tech & Paint', icon: Wrench },
    { id: 'missions', label: `Contracts (${career.missions.length})`, icon: Target },
    { id: 'career', label: `Medals (${career.medals.length}/${MEDAL_DEFS.length})`, icon: Shield },
  ];

  const renderSwatchTriplet = (primary: number, secondary: number, accent: number) => {
    const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
    return (
      <div className="flex items-center gap-0.5 shrink-0" aria-hidden="true">
        <span className="w-3.5 h-3.5 rounded-sm border border-white/15" style={{ backgroundColor: hex(primary) }} />
        <span className="w-2 h-3.5 rounded-sm border border-white/15" style={{ backgroundColor: hex(secondary) }} />
        <span className="w-2 h-3.5 rounded-sm border border-white/15" style={{ backgroundColor: hex(accent) }} />
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#060c14]/90"
      style={{
        paddingTop: 'max(10px, env(safe-area-inset-top))',
        paddingBottom: 'max(10px, env(safe-area-inset-bottom))',
        paddingLeft: 'max(10px, env(safe-area-inset-left))',
        paddingRight: 'max(10px, env(safe-area-inset-right))',
      }}
    >
      <div
        className="w-full max-w-5xl rounded-2xl border border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[94dvh]"
        style={{ background: 'rgba(10, 18, 28, 0.97)' }}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 px-3.5 sm:px-5 py-2.5 sm:py-3 border-b border-white/10">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <Award className="w-5 h-5 text-amber-300 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-white leading-tight truncate">
                Command HQ & Hangar
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-300 mt-0.5 truncate">
                Lv.{rank.level} {rank.title} · Credits-only unlock · War Tier {career.warTier}
                {inCombat && securedBaseName ? ` · Docked at ${securedBaseName}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-amber-400/40 bg-amber-500/12 font-mono-num text-xs sm:text-sm font-semibold text-amber-200 whitespace-nowrap">
              <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300 shrink-0" />
              {career.credits.toLocaleString()} CR
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 flex items-center justify-center rounded-lg border border-white/15 text-slate-300 hover:text-white cursor-pointer shrink-0"
              aria-label="Close Command HQ"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* XP Bar */}
        <div className="px-3.5 sm:px-5 py-1.5 sm:py-2 border-b border-white/10 bg-[#08121f] flex items-center gap-3 text-[11px]">
          <span className="font-mono-num text-sky-300 font-semibold shrink-0">Lv.{rank.level}</span>
          <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
            <div className="h-full bg-sky-400 transition-all duration-300" style={{ width: `${rank.pct}%` }} />
          </div>
          <span className="font-mono-num text-slate-400 shrink-0">
            {rank.xpIntoLevel}/{rank.xpForNextLevel} XP
          </span>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 px-3 sm:px-4 py-2 sm:py-2.5 border-b border-white/10 overflow-x-auto">
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-1.5 px-2.5 py-2 sm:py-1.5 min-h-[36px] sm:min-h-0 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-sky-400 bg-sky-500/20 text-white'
                    : 'border-white/10 text-slate-300 hover:text-white hover:border-white/25'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-3 sm:p-5 overflow-y-auto flex-1">
          {tab === 'planes' && (
            <div className="flex flex-col gap-3">
              <HangarPreview3D item={{ kind: 'plane', def: previewPlane }} liveryAccentHex={activeLivery.accentHex} />
              <div className="flex items-center gap-1 p-1 rounded-lg bg-white/[0.04] overflow-x-auto">
                {PLANE_CLASSES.map((cls) => (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => setPlaneClass(cls)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      planeClass === cls ? 'bg-sky-500/25 text-white' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {cls}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {filteredPlanes.map((p) => {
                  const owned = career.ownedPlanes.includes(p.id);
                  const active = career.activePlaneId === p.id;
                  const canAfford = career.credits >= p.cost;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={!owned && !canAfford}
                      onMouseEnter={() => setHoverPlaneId(p.id)}
                      onFocus={() => setHoverPlaneId(p.id)}
                      onClick={() => onSelectOrBuyPlane(p.id)}
                      className={`rounded-xl border p-3 text-left flex flex-col gap-1.5 cursor-pointer disabled:cursor-not-allowed transition-colors ${
                        active
                          ? 'border-sky-400 bg-sky-500/18 text-white'
                          : owned
                            ? 'border-white/15 bg-white/5 text-slate-200 hover:border-white/35'
                            : canAfford
                              ? 'border-amber-400/50 bg-amber-500/10 text-amber-100 hover:bg-amber-500/20'
                              : 'border-white/10 bg-white/[0.03] text-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        {renderSwatchTriplet(p.hullHex, p.secondaryHex, p.liveryHex)}
                        {active ? (
                          <Check className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                        ) : !owned ? (
                          <Lock className={`w-3 h-3 shrink-0 ${canAfford ? 'text-amber-300' : 'text-slate-500'}`} />
                        ) : null}
                      </div>
                      <div className="font-display font-semibold text-sm text-white leading-tight">{p.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {p.category} · {PLANE_CLASS_ROLE[p.category] ?? 'Aircraft'}
                      </div>
                      <div className="font-mono-num text-[10px] text-slate-300 tabular-nums">
                        HP {120 + p.hpBonus} · SPD {Math.round(p.speedMult * 100)}% · MSL {Math.round(p.missileDmgMult * 100)}%
                      </div>
                      <div
                        className={`font-mono-num text-[10px] mt-auto pt-1 font-semibold tabular-nums ${
                          active ? 'text-sky-300' : owned ? 'text-emerald-300' : canAfford ? 'text-amber-300' : 'text-slate-500'
                        }`}
                      >
                        {active ? 'Equipped' : owned ? 'Equip' : canAfford ? `Buy · ${p.cost.toLocaleString()} CR` : `${p.cost.toLocaleString()} CR`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'supplies' && (
            <div className="flex flex-col gap-4">
              {/* Current Bandage Stock & Quick Heal */}
              <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
                    <HeartPulse className="w-5 h-5 text-emerald-300" />
                  </div>
                  <div>
                    <div className="font-display font-semibold text-base text-white">
                      Field Bandages: <span className="font-mono-num text-emerald-300">{career.bandages}/{MAX_BANDAGES}</span>
                    </div>
                    <p className="text-xs text-slate-300">
                      Press <span className="font-mono-num font-semibold text-white">B</span> in combat to apply a bandage (+{Math.round(BANDAGE_HEAL_PCT * 100)}% Max HP).
                      {inCombat ? ` Current HP: ${playerHp}/${playerMaxHp}` : ''}
                    </p>
                  </div>
                </div>
                {inCombat && (
                  <button
                    type="button"
                    disabled={career.bandages <= 0 || playerHp >= playerMaxHp}
                    onClick={onUseBandage}
                    className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:cursor-not-allowed transition-colors ${
                      career.bandages > 0 && playerHp < playerMaxHp
                        ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                        : 'bg-white/10 text-slate-500 border border-white/10'
                    }`}
                  >
                    {playerHp >= playerMaxHp ? 'HP Full' : career.bandages <= 0 ? 'No Bandages' : `Use Bandage (+${Math.round(playerMaxHp * BANDAGE_HEAL_PCT)} HP)`}
                  </button>
                )}
              </div>

              {lastCrateReward && (
                <div className="rounded-xl border border-amber-400/60 bg-amber-500/15 px-4 py-2.5 text-sm font-semibold text-amber-200 flex items-center gap-2">
                  <Package className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>{lastCrateReward}</span>
                </div>
              )}

              {/* Shop Supply Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-white/15 bg-white/5 p-4 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <HeartPulse className="w-5 h-5 text-emerald-300" />
                    <span className="font-mono-num text-[11px] text-emerald-300">+1 Bandage</span>
                  </div>
                  <h3 className="font-display font-semibold text-base text-white">Field Bandage</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Restores {Math.round(BANDAGE_HEAL_PCT * 100)}% of your max HP in Air, Tank, or Foot mode. Max carry {MAX_BANDAGES}.
                  </p>
                  <button
                    type="button"
                    disabled={career.bandages >= MAX_BANDAGES || career.credits < BANDAGE_COST}
                    onClick={onBuyBandage}
                    className={`mt-auto pt-2 py-2 px-3 rounded-lg font-mono-num text-xs font-semibold cursor-pointer disabled:cursor-not-allowed transition-colors ${
                      career.bandages >= MAX_BANDAGES
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                        : career.credits >= BANDAGE_COST
                          ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                          : 'bg-white/10 text-slate-500 border border-white/10'
                    }`}
                  >
                    {career.bandages >= MAX_BANDAGES ? 'Inventory Full' : `Buy · ${BANDAGE_COST} CR`}
                  </button>
                </div>

                <div className="rounded-xl border border-emerald-400/35 bg-white/5 p-4 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <HeartPulse className="w-5 h-5 text-emerald-400" />
                    <span className="font-mono-num text-[11px] text-emerald-300">+{MEDKIT_PACK_COUNT} Bandages</span>
                  </div>
                  <h3 className="font-display font-semibold text-base text-white">Medkit Pack (×{MEDKIT_PACK_COUNT})</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Bundle discount for three field bandages (saves {medkitSavings} CR). Refills up to {MAX_BANDAGES} max.
                  </p>
                  <button
                    type="button"
                    disabled={career.bandages >= MAX_BANDAGES || career.credits < MEDKIT_PACK_COST}
                    onClick={onBuyMedkitPack}
                    className={`mt-auto pt-2 py-2 px-3 rounded-lg font-mono-num text-xs font-semibold cursor-pointer disabled:cursor-not-allowed transition-colors ${
                      career.bandages >= MAX_BANDAGES
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                        : career.credits >= MEDKIT_PACK_COST
                          ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                          : 'bg-white/10 text-slate-500 border border-white/10'
                    }`}
                  >
                    {career.bandages >= MAX_BANDAGES ? 'Inventory Full' : `Buy Pack · ${MEDKIT_PACK_COST} CR`}
                  </button>
                </div>

                <div className="rounded-xl border border-amber-400/45 bg-amber-500/10 p-4 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <Package className="w-5 h-5 text-amber-300" />
                    <span className="font-mono-num text-[11px] text-amber-300">Supplies Only</span>
                  </div>
                  <h3 className="font-display font-semibold text-base text-white">Tactical Supply Crate</h3>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    Mostly green crates (1–2 bandages, ammo & +35% fuel), with a low 12% chance for a rare gold crate (4 bandages, full ammo, missile reset & full fuel). No Credits drop.
                  </p>
                  <button
                    type="button"
                    disabled={career.credits < LOOT_CRATE_COST}
                    onClick={onBuyLootCrate}
                    className={`mt-auto pt-2 py-2 px-3 rounded-lg font-mono-num text-xs font-semibold cursor-pointer disabled:cursor-not-allowed transition-colors ${
                      career.credits >= LOOT_CRATE_COST
                        ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                        : 'bg-white/10 text-slate-500 border border-white/10'
                    }`}
                  >
                    Open Crate · {LOOT_CRATE_COST} CR
                  </button>
                </div>
              </div>

              <div className="rounded-lg border border-white/10 bg-white/[0.03] px-4 py-3 text-xs text-slate-300">
                <strong className="text-white">Field Supply Tip:</strong> Supply crates are hidden from the map — check bunkers, hangars, terminals, cabins, houses, barns, domes, city lobbies, and outer airport runways (one gold crate each in Explore &amp; Battle Mode) to collect bandages, ammo, and fuel.
              </div>
            </div>
          )}

          {tab === 'vehicles' && (
            <div className="flex flex-col gap-3">
              <HangarPreview3D item={{ kind: 'vehicle', def: previewVehicle }} liveryAccentHex={activeLivery.accentHex} />
              <div className="flex items-center gap-1 p-1 rounded-lg bg-white/[0.04] overflow-x-auto">
                {VEHICLE_CLASSES.map((cls) => (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => setVehicleClass(cls)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      vehicleClass === cls ? 'bg-sky-500/25 text-white' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {cls}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {filteredVehicles.map((v) => {
                  const owned = career.ownedVehicles.includes(v.id);
                  const active = career.activeVehicleId === v.id;
                  const canAfford = career.credits >= v.cost;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      disabled={!owned && !canAfford}
                      onMouseEnter={() => setHoverVehicleId(v.id)}
                      onFocus={() => setHoverVehicleId(v.id)}
                      onClick={() => onSelectOrBuyVehicle(v.id)}
                      className={`rounded-xl border p-3 text-left flex flex-col gap-1.5 cursor-pointer disabled:cursor-not-allowed transition-colors ${
                        active
                          ? 'border-sky-400 bg-sky-500/18 text-white'
                          : owned
                            ? 'border-white/15 bg-white/5 text-slate-200 hover:border-white/35'
                            : canAfford
                              ? 'border-amber-400/50 bg-amber-500/10 text-amber-100 hover:bg-amber-500/20'
                              : 'border-white/10 bg-white/[0.03] text-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        {renderSwatchTriplet(v.paintHex, v.secondaryHex, v.accentHex)}
                        {active ? (
                          <Check className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                        ) : !owned ? (
                          <Lock className={`w-3 h-3 shrink-0 ${canAfford ? 'text-amber-300' : 'text-slate-500'}`} />
                        ) : null}
                      </div>
                      <div className="font-display font-semibold text-sm text-white leading-tight">{v.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {v.category} · {VEHICLE_CLASS_ROLE[v.category] ?? 'Armor'}
                      </div>
                      <div className="font-mono-num text-[10px] text-slate-300 tabular-nums">
                        HP {160 + v.hpBonus} · SPD {Math.round(v.speedMult * 100)}% · SHL {Math.round(v.shellDmgMult * 100)}%
                      </div>
                      <div
                        className={`font-mono-num text-[10px] mt-auto pt-1 font-semibold tabular-nums ${
                          active ? 'text-sky-300' : owned ? 'text-emerald-300' : canAfford ? 'text-amber-300' : 'text-slate-500'
                        }`}
                      >
                        {active ? 'Equipped' : owned ? 'Equip' : canAfford ? `Buy · ${v.cost.toLocaleString()} CR` : `${v.cost.toLocaleString()} CR`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'weapons' && (
            <div className="flex flex-col gap-3">
              <HangarPreview3D item={{ kind: 'weapon', def: previewWeapon }} />
              <div className="flex items-center gap-1 p-1 rounded-lg bg-white/[0.04] overflow-x-auto">
                {WEAPON_CLASSES.map((cls) => (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => setWeaponClass(cls)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      weaponClass === cls ? 'bg-sky-500/25 text-white' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {cls}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {filteredWeapons.map((w) => {
                  const owned = career.ownedWeapons.includes(w.id);
                  const active = career.activeWeaponId === w.id;
                  const canAfford = career.credits >= w.cost;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      disabled={!owned && !canAfford}
                      onMouseEnter={() => setHoverWeaponId(w.id)}
                      onFocus={() => setHoverWeaponId(w.id)}
                      onClick={() => onSelectOrBuyWeapon(w.id)}
                      className={`rounded-xl border p-3 text-left flex flex-col gap-1.5 cursor-pointer disabled:cursor-not-allowed transition-colors ${
                        active
                          ? 'border-sky-400 bg-sky-500/18 text-white'
                          : owned
                            ? 'border-white/15 bg-white/5 text-slate-200 hover:border-white/35'
                            : canAfford
                              ? 'border-amber-400/50 bg-amber-500/10 text-amber-100 hover:bg-amber-500/20'
                              : 'border-white/10 bg-white/[0.03] text-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        {renderSwatchTriplet(w.bodyHex, 0x111827, w.accentHex)}
                        {active ? (
                          <Check className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                        ) : !owned ? (
                          <Lock className={`w-3 h-3 shrink-0 ${canAfford ? 'text-amber-300' : 'text-slate-500'}`} />
                        ) : null}
                      </div>
                      <div className="font-display font-semibold text-sm text-white leading-tight">{w.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {w.category} · {WEAPON_CLASS_ROLE[w.category] ?? 'Weapon'}
                      </div>
                      <div className="font-mono-num text-[10px] text-slate-300 tabular-nums">
                        DMG {w.damage} · MAG {w.magSize} · {Math.round(1 / w.fireInterval)} RPS
                      </div>
                      <div
                        className={`font-mono-num text-[10px] mt-auto pt-1 font-semibold tabular-nums ${
                          active ? 'text-sky-300' : owned ? 'text-emerald-300' : canAfford ? 'text-amber-300' : 'text-slate-500'
                        }`}
                      >
                        {active ? 'Equipped' : owned ? 'Equip' : canAfford ? `Buy · ${w.cost.toLocaleString()} CR` : `${w.cost.toLocaleString()} CR`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'duties' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {DUTY_CATALOG.map((d) => {
                const owned = career.ownedDuties.includes(d.id);
                const active = career.activeDutyId === d.id;
                const canAfford = career.credits >= d.cost;
                return (
                  <button
                    key={d.id}
                    type="button"
                    disabled={!owned && !canAfford}
                    onClick={() => onSelectOrBuyDuty(d.id)}
                    className={`rounded-xl border p-3 text-left flex flex-col gap-1.5 cursor-pointer disabled:cursor-not-allowed transition-colors ${
                      active
                        ? 'border-sky-400 bg-sky-500/18 text-white'
                        : owned
                          ? 'border-white/15 bg-white/5 text-slate-200 hover:border-white/35'
                          : canAfford
                            ? 'border-amber-400/50 bg-amber-500/10 text-amber-100 hover:bg-amber-500/20'
                            : 'border-white/10 bg-white/[0.03] text-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-sky-300">{d.category}</span>
                      {active ? (
                        <Check className="w-3.5 h-3.5 text-sky-300 ml-auto" />
                      ) : !owned ? (
                        <Lock className={`w-3 h-3 ml-auto ${canAfford ? 'text-amber-300' : 'text-slate-500'}`} />
                      ) : null}
                    </div>
                    <div className="font-display font-semibold text-sm text-white leading-tight">{d.name}</div>
                    <div className="text-[11px] text-slate-300">{d.perkSummary}</div>
                    <div
                      className={`font-mono-num text-[10px] mt-auto pt-1 font-semibold ${
                        active ? 'text-sky-300' : owned ? 'text-emerald-300' : canAfford ? 'text-amber-300' : 'text-slate-500'
                      }`}
                    >
                      {active ? 'Active Duty' : owned ? 'Assign' : canAfford ? `Buy · ${d.cost} CR` : `${d.cost} CR`}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'upgrades' && (
            <div className="flex flex-col gap-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {UPGRADE_DEFS.map((def) => {
                  const lvl = career.upgrades[def.key] || 0;
                  const maxed = lvl >= def.maxLevel;
                  const cost = getUpgradeCost(def, lvl);
                  const canAfford = career.credits >= cost;
                  return (
                    <div key={def.key} className="rounded-xl border border-white/12 bg-white/5 p-3.5 flex flex-col gap-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-display font-semibold text-sm text-white">{def.name}</h3>
                          <p className="text-[11px] text-slate-400 mt-0.5">{def.desc}</p>
                        </div>
                        <span className="font-mono-num text-[11px] text-sky-300 shrink-0">{def.perLevelLabel}</span>
                      </div>
                      <div className="flex items-center justify-between gap-3 pt-1">
                        <div className="flex items-center gap-1">
                          {Array.from({ length: def.maxLevel }).map((_, i) => (
                            <div key={i} className={`h-2 w-6 rounded-sm ${i < lvl ? 'bg-sky-400' : 'bg-white/12'}`} />
                          ))}
                          <span className="font-mono-num text-[11px] text-slate-400 ml-1.5">{lvl}/{def.maxLevel}</span>
                        </div>
                        <button
                          type="button"
                          disabled={maxed || !canAfford}
                          onClick={() => onBuyUpgrade(def.key)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold font-mono-num cursor-pointer disabled:cursor-not-allowed ${
                            maxed
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                              : canAfford
                                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                                : 'bg-white/10 text-slate-500 border border-white/10'
                          }`}
                        >
                          {maxed ? 'Maxed' : `${cost} CR`}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="pt-3 border-t border-white/10">
                <h3 className="font-display font-semibold text-sm text-white mb-2.5">Custom Accent Paint</h3>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {LIVERIES.map((liv) => {
                    const owned = career.ownedLiveries.includes(liv.id);
                    const active = career.activeLivery === liv.id;
                    const canBuy = career.credits >= liv.cost;
                    return (
                      <button
                        key={liv.id}
                        type="button"
                        disabled={!owned && !canBuy}
                        onClick={() => onSelectOrBuyLivery(liv.id)}
                        className={`rounded-lg border p-2.5 text-left cursor-pointer disabled:cursor-not-allowed ${
                          active ? 'border-sky-400 bg-sky-500/18 text-white' : owned ? 'border-white/15 bg-white/5 text-slate-200' : canBuy ? 'border-amber-400/40 bg-amber-500/10 text-amber-100' : 'border-white/10 bg-white/5 text-slate-500'
                        }`}
                      >
                        <span className="w-4 h-4 rounded-sm block mb-1" style={{ backgroundColor: liv.swatch }} />
                        <div className="text-[11px] font-semibold">{liv.name}</div>
                        <div className="font-mono-num text-[10px] text-slate-400">{active ? 'Active' : owned ? 'Owned' : liv.unlockNote}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'missions' && (
            <div className="flex flex-col gap-3">
              {career.missions.map((m) => {
                const pct = Math.min(100, Math.round((m.progress / Math.max(1, m.target)) * 100));
                return (
                  <div key={m.id} className="rounded-xl border border-white/12 bg-white/5 p-4 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-display font-semibold text-sm text-white">{m.title}</h3>
                      <span className="font-mono-num text-xs text-amber-300 shrink-0">+{m.rewardCredits} CR · +{m.rewardXp} XP</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-2 rounded-full bg-white/12 overflow-hidden">
                        <div className="h-full bg-amber-400" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="font-mono-num text-xs text-slate-300 w-12 text-right">{m.progress}/{m.target}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'career' && (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { label: 'Total Kills', value: career.totalKills },
                  { label: 'Best Streak', value: career.bestStreak },
                  { label: 'Bases Captured', value: career.totalBasesCaptured },
                  { label: 'Boss Aces Down', value: career.bossKills },
                  { label: 'Air Kills', value: career.airKills },
                  { label: 'Car Kills', value: career.carKills },
                  { label: 'FPS Foot Kills', value: career.footKills },
                  { label: 'Theater Wins', value: career.totalWins },
                ].map((st) => (
                  <div key={st.label} className="rounded-lg border border-white/10 bg-white/5 px-3 py-2.5">
                    <div className="text-[10px] text-slate-400">{st.label}</div>
                    <div className="font-mono-num text-xl font-bold text-white mt-0.5">{st.value}</div>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {MEDAL_DEFS.map((med) => {
                  const unlocked = career.medals.includes(med.id);
                  return (
                    <div key={med.id} className={`rounded-lg border p-3 flex items-start gap-2.5 ${unlocked ? 'border-amber-400/55 bg-amber-500/12' : 'border-white/10 bg-white/5 opacity-60'}`}>
                      <Star className={`w-4 h-4 shrink-0 mt-0.5 ${unlocked ? 'text-amber-300 fill-amber-300' : 'text-slate-500'}`} />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{med.name}</div>
                        <div className="text-[10px] text-slate-300 mt-0.5 leading-snug">{med.desc}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
