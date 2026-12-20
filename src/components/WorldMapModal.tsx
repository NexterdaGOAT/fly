import { Check, Globe, Plane, RotateCcw, Shield, Swords, X } from 'lucide-react';
import {
  CAMPAIGN_ROUTES,
  CONTINENTS,
  CONTINENT_MAP,
  type ContinentId,
} from '../sim/continents';
import { computeGearStats } from '../sim/gearSystem';

interface WorldMapModalProps {
  conquered: ContinentId[];
  activeContinent: ContinentId;
  totalKills: number;
  totalBasesCaptured: number;
  warTier: number;
  worldSweeps: number;
  onSelectContinent: (id: ContinentId) => void;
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
  onSelectContinent,
  onStartNextWarTier,
  onClose,
  onResetCampaign,
}: WorldMapModalProps) {
  const activeDef = CONTINENT_MAP[activeContinent];
  const isAllConquered = conquered.length >= CONTINENTS.length;
  const pct = Math.round((conquered.length / CONTINENTS.length) * 100);
  const campaignGear = computeGearStats(0, totalBasesCaptured);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#060c14]/88 p-4">
      <div
        className="w-full max-w-5xl rounded-2xl border border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        style={{ background: 'rgba(10, 18, 28, 0.96)' }}
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/10">
          <div className="flex items-center gap-3">
            <Globe className="w-5 h-5 text-sky-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-white leading-tight">
                World Domination Campaign
              </h2>
              <p className="text-xs text-slate-400">
                War Tier {warTier} · {worldSweeps} Sweeps · {conquered.length}/{CONTINENTS.length} ({pct}%) · {totalBasesCaptured} Bases · {campaignGear.name} · {totalKills} KO
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onResetCampaign}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 text-xs text-slate-300 hover:text-white hover:border-white/30 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Campaign
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg border border-white/15 text-slate-300 hover:text-white cursor-pointer"
                aria-label="Close World Map"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Global Conquest Progress Bar */}
        <div className="h-1.5 w-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-sky-400 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* Main Content: Interactive SVG World Map + Theater Briefing */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-0 flex-1 overflow-auto">
          {/* Interactive 7-Continent SVG Map */}
          <div className="lg:col-span-2 p-4 flex items-center justify-center bg-[#081320] relative min-h-[280px]">
            <svg viewBox="0 0 1000 520" className="w-full h-auto max-h-[430px]">
              {/* Subtle latitude / longitude grid */}
              {[130, 260, 390].map((y) => (
                <line key={y} x1="0" y1={y} x2="1000" y2={y} stroke="rgba(148,163,184,0.08)" strokeWidth="1" />
              ))}
              {[200, 400, 600, 800].map((x) => (
                <line key={x} x1={x} y1="0" x2={x} y2="520" stroke="rgba(148,163,184,0.08)" strokeWidth="1" />
              ))}

              {/* Invasion Route Lines */}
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

              {/* Continent Silhouettes */}
              {CONTINENTS.map((c) => {
                const won = conquered.includes(c.id);
                const isActive = c.id === activeContinent;
                const fill = won
                  ? 'rgba(14, 165, 233, 0.36)'
                  : isActive
                    ? 'rgba(251, 191, 36, 0.28)'
                    : 'rgba(220, 38, 38, 0.24)';
                const stroke = won ? '#38bdf8' : isActive ? '#fbbf24' : '#f87171';

                return (
                  <g
                    key={c.id}
                    onClick={() => onSelectContinent(c.id)}
                    className="cursor-pointer transition-opacity hover:opacity-95"
                  >
                    <path
                      d={c.mapPath}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={isActive ? 3.2 : 1.8}
                      strokeLinejoin="round"
                    />
                    <circle
                      cx={c.mapCenter[0]}
                      cy={c.mapCenter[1]}
                      r={isActive ? 7 : 5}
                      fill={stroke}
                    />
                    <text
                      x={c.mapCenter[0]}
                      y={c.mapCenter[1] - 12}
                      textAnchor="middle"
                      fill="#f8fafc"
                      fontSize="14"
                      fontWeight="600"
                      fontFamily="Outfit, sans-serif"
                    >
                      {c.name}
                    </text>
                    <text
                      x={c.mapCenter[0]}
                      y={c.mapCenter[1] + 20}
                      textAnchor="middle"
                      fill={won ? '#7dd3fc' : isActive ? '#fde68a' : '#fca5a5'}
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {won ? 'SECURED' : isActive ? 'ACTIVE' : 'ENEMY'}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Right Panel: Continent List & Selected Theater Briefing */}
          <div className="border-t lg:border-t-0 lg:border-l border-white/10 p-4 flex flex-col gap-3">
            {isAllConquered && (
              <div className="rounded-lg border border-sky-400/60 bg-sky-500/15 p-3 text-center">
                <div className="font-display font-bold text-base text-sky-200">
                  World Dominated
                </div>
                <div className="text-xs text-slate-300 mt-0.5">
                  All 7 continents secured. Ready for a fiercer campaign?
                </div>
                <button
                  type="button"
                  onClick={onStartNextWarTier}
                  className="mt-2.5 w-full px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-xs cursor-pointer"
                >
                  Start War Tier {warTier + 1} (Campaign+)
                </button>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              {CONTINENTS.map((c) => {
                const won = conquered.includes(c.id);
                const selected = c.id === activeContinent;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectContinent(c.id)}
                    className={`flex items-center justify-between px-3 py-2 rounded-lg border text-left cursor-pointer transition-colors ${
                      selected
                        ? 'border-sky-400 bg-sky-500/15 text-white'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {won ? (
                        <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      ) : selected ? (
                        <Swords className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      ) : (
                        <Shield className="w-3.5 h-3.5 text-red-400 shrink-0" />
                      )}
                      <span className="text-xs font-semibold truncate">{c.name}</span>
                    </div>
                    <span className="font-mono-num text-[10px] text-slate-400 shrink-0 ml-2">
                      {won ? 'Owned' : c.difficulty}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Selected Continent Briefing */}
            <div className="mt-auto pt-3 border-t border-white/10">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-display font-bold text-base text-white">{activeDef.name}</h3>
                <span className="font-mono-num text-[11px] text-amber-300">
                  {activeDef.enemyTickets} Enemy Tickets
                </span>
              </div>
              <p className="text-[11px] text-sky-300 mt-0.5">{activeDef.theater}</p>
              <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                {activeDef.description}
              </p>

              <button
                type="button"
                onClick={() => {
                  onSelectContinent(activeDef.id);
                  if (onClose) onClose();
                }}
                className="mt-3 w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-display font-bold text-sm cursor-pointer"
              >
                <Plane className="w-4 h-4" />
                {conquered.includes(activeDef.id) ? `Replay ${activeDef.name}` : `Invade ${activeDef.name}`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
