import { useMemo, useState } from 'react';
import { Check, Compass, Globe, Lock, Plane, RotateCcw, Search, Shield, Swords, X } from 'lucide-react';
import {
  CAMPAIGN_ROUTES,
  CONTINENTS,
  CONTINENT_MAP,
  type ContinentId,
} from '../sim/continents';
import { computeGearStats } from '../sim/gearSystem';
import { TOTAL_BASES, type SavedContinentProgress } from '../sim/combatTypes';
import { TOTAL_ATLAS_COUNT, WORLD_ATLAS, type AtlasLocation } from '../sim/worldAtlas';

interface WorldMapModalProps {
  conquered: ContinentId[];
  activeContinent: ContinentId;
  totalKills: number;
  totalBasesCaptured: number;
  warTier: number;
  worldSweeps: number;
  exploreMode: boolean;
  commercialMode?: boolean;
  commercialCompletedContinents?: ContinentId[];
  commercialUnlocked?: boolean;
  commercialMissingLabel?: string | null;
  continentProgress?: Partial<Record<ContinentId, SavedContinentProgress>>;
  onSelectContinent: (id: ContinentId, explore?: boolean) => void;
  onStartCommercialOnContinent?: (id: ContinentId) => void;
  onDeployLocation: (loc: AtlasLocation) => void;
  onStartNextWarTier: () => void;
  onClose?: () => void;
  onResetCampaign: () => void;
}

export function WorldMapModal({
  conquered,
  activeContinent,
  totalKills,
  totalBasesCaptured,
  warTier,
  worldSweeps,
  exploreMode,
  commercialMode = false,
  commercialCompletedContinents = [],
  commercialUnlocked = false,
  commercialMissingLabel = null,
  continentProgress,
  onSelectContinent,
  onStartCommercialOnContinent,
  onDeployLocation,
  onStartNextWarTier,
  onClose,
  onResetCampaign,
}: WorldMapModalProps) {
  const [selectedId, setSelectedId] = useState<ContinentId>(activeContinent);
  const isBattleUnlocked = (id: ContinentId) => {
    const idx = CONTINENTS.findIndex((c) => c.id === id);
    return idx <= 0 || conquered.includes(CONTINENTS[idx - 1].id);
  };
  const [view, setView] = useState<'world' | 'atlas'>('world');
  const [filterKind, setFilterKind] = useState<'all' | 'city' | 'base'>('all');
  const [query, setQuery] = useState('');

  const activeDef = CONTINENT_MAP[selectedId];
  const selectedIdx = CONTINENTS.findIndex((c) => c.id === selectedId);
  const selectedBattleUnlocked = isBattleUnlocked(selectedId);
  const selectedPrevName = selectedIdx > 0 ? CONTINENTS[selectedIdx - 1].name : '';
  const isAllConquered = conquered.length >= CONTINENTS.length;
  const pct = Math.round((conquered.length / CONTINENTS.length) * 100);
  const campaignGear = computeGearStats(0, totalBasesCaptured);

  const locations = WORLD_ATLAS[selectedId];
  const filteredLocations = useMemo(() => {
    const q = query.trim().toLowerCase();
    return locations.filter((l) => {
      if (filterKind !== 'all' && l.kind !== filterKind) return false;
      if (q && !l.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [locations, filterKind, query]);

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
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 px-3.5 sm:px-5 py-2.5 sm:py-3 border-b border-white/10">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <Globe className="w-5 h-5 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-white leading-tight truncate">
                World Domination · {TOTAL_ATLAS_COUNT} Cities & Bases
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400 truncate">
                War Tier {warTier} · {worldSweeps} Sweeps · {conquered.length}/{CONTINENTS.length} ({pct}%) · {campaignGear.name} · {totalKills} KO
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="flex items-center rounded-lg border border-white/15 bg-white/5 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setView('world')}
                className={`px-2.5 py-1.5 sm:py-1 rounded cursor-pointer whitespace-nowrap ${view === 'world' ? 'bg-sky-500 text-slate-950 font-semibold' : 'text-slate-300'}`}
              >
                World Map
              </button>
              <button
                type="button"
                onClick={() => setView('atlas')}
                className={`px-2.5 py-1.5 sm:py-1 rounded cursor-pointer whitespace-nowrap ${view === 'atlas' ? 'bg-sky-500 text-slate-950 font-semibold' : 'text-slate-300'}`}
              >
                {activeDef.name} ({locations.length})
              </button>
            </div>
            <button
              type="button"
              onClick={onResetCampaign}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/15 text-xs text-slate-300 hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 flex items-center justify-center rounded-lg border border-white/15 text-slate-300 hover:text-white cursor-pointer shrink-0"
                aria-label="Close World Map"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Global Conquest Progress Bar */}
        <div className="h-1.5 w-full bg-white/10 overflow-hidden">
          <div className="h-full bg-sky-400 transition-all duration-300" style={{ width: `${pct}%` }} />
        </div>

        {view === 'world' ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-0 flex-1 overflow-auto">
            <div className="lg:col-span-2 p-4 flex items-center justify-center bg-[#081320] relative min-h-[260px]">
              <svg viewBox="0 0 1000 520" className="w-full h-auto max-h-[430px]">
                {[130, 260, 390].map((y) => (
                  <line key={y} x1="0" y1={y} x2="1000" y2={y} stroke="rgba(148,163,184,0.08)" strokeWidth="1" />
                ))}
                {[200, 400, 600, 800].map((x) => (
                  <line key={x} x1={x} y1="0" x2={x} y2="520" stroke="rgba(148,163,184,0.08)" strokeWidth="1" />
                ))}

                {CAMPAIGN_ROUTES.map(([fromId, toId]) => {
                  const a = CONTINENT_MAP[fromId].mapCenter;
                  const b = CONTINENT_MAP[toId].mapCenter;
                  const fromWon = conquered.includes(fromId);
                  const toWon = conquered.includes(toId);
                  return (
                    <line
                      key={`${fromId}-${toId}`}
                      x1={a[0]}
                      y1={a[1]}
                      x2={b[0]}
                      y2={b[1]}
                      stroke={fromWon && toWon ? '#38bdf8' : fromWon ? '#fbbf24' : 'rgba(248,113,113,0.28)'}
                      strokeWidth={fromWon ? 2.2 : 1.5}
                      strokeDasharray="6 6"
                    />
                  );
                })}

                {CONTINENTS.map((c) => {
                  const won = conquered.includes(c.id);
                  const isActive = c.id === selectedId;
                  const isCurrent = c.id === activeContinent;
                  const battleUnlocked = isBattleUnlocked(c.id);
                  const lapDone = commercialCompletedContinents.includes(c.id);
                  const fill = !battleUnlocked
                    ? 'rgba(30, 41, 59, 0.52)'
                    : commercialMode && lapDone
                      ? 'rgba(16, 185, 129, 0.34)'
                      : won
                        ? 'rgba(14, 165, 233, 0.36)'
                        : isActive || isCurrent
                          ? 'rgba(251, 191, 36, 0.28)'
                          : 'rgba(220, 38, 38, 0.24)';
                  const stroke = isActive
                    ? '#fde047'
                    : !battleUnlocked
                      ? '#64748b'
                      : commercialMode && lapDone
                        ? '#34d399'
                        : won
                          ? '#38bdf8'
                          : isCurrent
                            ? '#fbbf24'
                            : '#f87171';

                  return (
                    <g
                      key={c.id}
                      onClick={() => setSelectedId(c.id)}
                      className="cursor-pointer hover:opacity-95"
                    >
                      <path d={c.mapPath} fill={fill} stroke={stroke} strokeWidth={isActive ? 3.6 : 1.8} strokeLinejoin="round" />
                      <circle cx={c.mapCenter[0]} cy={c.mapCenter[1]} r={isActive ? 7 : 5} fill={stroke} />
                      <text x={c.mapCenter[0]} y={c.mapCenter[1] - 12} textAnchor="middle" fill="#f8fafc" fontSize="14" fontWeight="600" fontFamily="Outfit, sans-serif">
                        {c.name}
                      </text>
                      <text
                        x={c.mapCenter[0]}
                        y={c.mapCenter[1] + 20}
                        textAnchor="middle"
                        fill={!battleUnlocked ? '#cbd5e1' : commercialMode && lapDone ? '#6ee7b7' : won ? '#7dd3fc' : isCurrent ? '#fde68a' : '#fca5a5'}
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {!battleUnlocked
                          ? 'LOCKED'
                          : commercialMode
                            ? lapDone
                              ? 'LAP DONE'
                              : isCurrent
                                ? 'FLYING LAP'
                                : 'READY'
                            : (() => {
                                const saved = continentProgress?.[c.id];
                                const held = won
                                  ? TOTAL_BASES
                                  : saved
                                    ? saved.sectors.filter((s) => s.owner === 'ally').length
                                    : 1;
                                return `${held}/${TOTAL_BASES} BASES · ${won ? 'OWNED' : isCurrent ? 'ACTIVE' : 'ENEMY'}`;
                              })()}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="border-t lg:border-t-0 lg:border-l border-white/10 p-4 flex flex-col gap-2.5">
              {isAllConquered && (
                <div className="rounded-lg border border-sky-400/60 bg-sky-500/15 p-3 text-center">
                  <div className="font-display font-bold text-base text-sky-200">World Dominated</div>
                  <button
                    type="button"
                    onClick={onStartNextWarTier}
                    className="mt-2 w-full px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-xs cursor-pointer"
                  >
                    Start War Tier {warTier + 1} (Campaign+)
                  </button>
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                {CONTINENTS.map((c, idx) => {
                  const won = conquered.includes(c.id);
                  const selected = c.id === selectedId;
                  const battleUnlocked = isBattleUnlocked(c.id);
                  const lapDone = commercialCompletedContinents.includes(c.id);
                  const prevName = idx > 0 ? CONTINENTS[idx - 1].name : '';
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedId(c.id)}
                      title={!battleUnlocked ? `Conquer ${prevName} to unlock ${c.name}` : undefined}
                      className={`flex items-center justify-between px-3 py-1.5 rounded-lg border text-left cursor-pointer ${
                        selected
                          ? 'border-sky-400 bg-sky-500/15 text-white'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {!battleUnlocked ? (
                          <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        ) : commercialMode && lapDone ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : won ? (
                          <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        ) : selected ? (
                          <Swords className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                        ) : (
                          <Shield className="w-3.5 h-3.5 text-red-400 shrink-0" />
                        )}
                        <span className="text-xs font-semibold truncate">{c.name}</span>
                      </div>
                      <span className={`font-mono-num text-[10px] ml-2 shrink-0 ${!battleUnlocked ? 'text-slate-400' : commercialMode && lapDone ? 'text-emerald-300' : 'text-amber-300/90'}`}>
                        {!battleUnlocked
                          ? 'LOCKED'
                          : commercialMode
                            ? lapDone
                              ? 'LAP DONE'
                              : c.id === activeContinent
                                ? 'ACTIVE'
                                : 'OPEN'
                            : (() => {
                                const saved = continentProgress?.[c.id];
                                const held = won
                                  ? TOTAL_BASES
                                  : saved
                                    ? saved.sectors.filter((s) => s.owner === 'ally').length
                                    : 1;
                                return `T${c.aiProfile.tier} · ${held}/${TOTAL_BASES}`;
                              })()}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-auto pt-2.5 border-t border-white/10 flex flex-col gap-2">
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-display font-bold text-base text-white">{activeDef.name}</h3>
                    <span className="font-mono-num text-[10px] text-amber-300">
                      {activeDef.aiProfile.label} · {activeDef.aiProfile.rewardMult.toFixed(1)}× CR/XP
                    </span>
                  </div>
                  <p className="text-[11px] text-sky-300">{activeDef.theater}</p>
                  <div className="mt-1.5 grid grid-cols-3 gap-1 text-[10px]">
                    <div className="rounded border border-white/10 bg-white/5 px-1.5 py-1 min-w-0">
                      <div className="text-slate-400 uppercase text-[9px] leading-none">Plane</div>
                      <div className="text-slate-100 font-medium truncate mt-0.5">{activeDef.enemyLoadout.planeName}</div>
                    </div>
                    <div className="rounded border border-white/10 bg-white/5 px-1.5 py-1 min-w-0">
                      <div className="text-slate-400 uppercase text-[9px] leading-none">Armor</div>
                      <div className="text-slate-100 font-medium truncate mt-0.5">{activeDef.enemyLoadout.vehicleName}</div>
                    </div>
                    <div className="rounded border border-white/10 bg-white/5 px-1.5 py-1 min-w-0">
                      <div className="text-slate-400 uppercase text-[9px] leading-none">Gun</div>
                      <div className="text-slate-100 font-medium truncate mt-0.5">{activeDef.enemyLoadout.weaponName}</div>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!selectedBattleUnlocked}
                  onClick={() => {
                    if (!selectedBattleUnlocked) return;
                    setView('atlas');
                  }}
                  title={!selectedBattleUnlocked ? `Conquer ${selectedPrevName} first` : undefined}
                  className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium ${
                    selectedBattleUnlocked
                      ? 'border-white/20 bg-white/5 hover:bg-white/10 text-white cursor-pointer'
                      : 'border-white/10 bg-white/5 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {!selectedBattleUnlocked && <Lock className="w-3.5 h-3.5" />}
                  Browse {locations.length} Cities & Bases
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!selectedBattleUnlocked}
                    onClick={() => {
                      if (!selectedBattleUnlocked) return;
                      onSelectContinent(activeDef.id, false);
                      if (onClose) onClose();
                    }}
                    title={!selectedBattleUnlocked ? `Conquer ${selectedPrevName} first` : undefined}
                    className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg font-display font-bold text-xs ${
                      selectedBattleUnlocked
                        ? 'bg-sky-500 hover:bg-sky-400 text-slate-950 cursor-pointer'
                        : 'bg-white/10 text-slate-400 border border-white/10 cursor-not-allowed'
                    }`}
                  >
                    {selectedBattleUnlocked ? <Plane className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    {selectedBattleUnlocked ? 'Raid Theater' : `Beat ${selectedPrevName}`}
                  </button>
                  <button
                    type="button"
                    disabled={!selectedBattleUnlocked}
                    onClick={() => {
                      if (!selectedBattleUnlocked) return;
                      onSelectContinent(activeDef.id, true);
                      if (onClose) onClose();
                    }}
                    title={!selectedBattleUnlocked ? `Conquer ${selectedPrevName} first` : undefined}
                    className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border font-display font-bold text-xs ${
                      !selectedBattleUnlocked
                        ? 'border-white/10 bg-white/5 text-slate-400 cursor-not-allowed'
                        : exploreMode
                          ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100 cursor-pointer'
                          : 'border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/15 cursor-pointer'
                    }`}
                  >
                    {selectedBattleUnlocked ? <Compass className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    {selectedBattleUnlocked ? 'Explore' : 'Locked'}
                  </button>
                </div>
                {onStartCommercialOnContinent && (
                  <button
                    type="button"
                    disabled={!commercialUnlocked || !selectedBattleUnlocked}
                    onClick={() => {
                      if (!commercialUnlocked || !selectedBattleUnlocked) return;
                      onStartCommercialOnContinent(activeDef.id);
                      if (onClose) onClose();
                    }}
                    title={!selectedBattleUnlocked ? `Conquer ${selectedPrevName} first` : undefined}
                    className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border font-display font-bold text-xs ${
                      commercialUnlocked && selectedBattleUnlocked
                        ? 'border-amber-400/70 bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 cursor-pointer'
                        : 'border-white/10 bg-white/5 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    {commercialUnlocked && selectedBattleUnlocked ? <Plane className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    {!selectedBattleUnlocked
                      ? `Commercial (Beat ${selectedPrevName})`
                      : commercialUnlocked
                        ? `Commercial Mode · ${activeDef.name}`
                        : `Commercial (${commercialMissingLabel || 'Unlock 737 & A350'})`}
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col flex-1 overflow-hidden p-4 gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-1 min-w-0 sm:min-w-[200px] px-3 py-1.5 rounded-lg border border-white/15 bg-white/5">
                <Search className="w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`Search ${locations.length} cities & bases in ${activeDef.name}...`}
                  className="bg-transparent text-xs text-white outline-none flex-1"
                />
              </div>
              <div className="flex items-center gap-1 text-[11px]">
                {(['all', 'city', 'base'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setFilterKind(k)}
                    className={`px-2.5 py-1.5 rounded-lg border cursor-pointer capitalize ${
                      filterKind === k ? 'border-sky-400 bg-sky-500/20 text-white' : 'border-white/10 text-slate-300'
                    }`}
                  >
                    {k === 'all' ? `All (${locations.length})` : k === 'city' ? 'Cities (56)' : 'Bases (52)'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 overflow-y-auto flex-1 pr-1">
              {filteredLocations.map((loc) => (
                <button
                  key={loc.id}
                  type="button"
                  disabled={!selectedBattleUnlocked}
                  onClick={() => {
                    if (!selectedBattleUnlocked) return;
                    onDeployLocation(loc);
                    if (onClose) onClose();
                  }}
                  className={`rounded-lg border p-2.5 text-left flex items-center justify-between gap-2 ${
                    selectedBattleUnlocked
                      ? 'border-white/12 bg-white/5 hover:border-sky-400/60 hover:bg-sky-500/10 cursor-pointer'
                      : 'border-white/10 bg-white/5 opacity-50 cursor-not-allowed'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">{loc.name}</div>
                    <div className="font-mono-num text-[10px] text-slate-400 mt-0.5">
                      {loc.kind === 'base' ? 'MILITARY BASE' : 'CITY'} · DEF {loc.defense}/5
                    </div>
                  </div>
                  <span className="font-mono-num text-[10px] text-amber-300 shrink-0">+{loc.rewardCredits} CR</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
