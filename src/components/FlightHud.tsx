import { useMemo } from 'react';
import { AIRCRAFT_SPECS, type AircraftId, type FlightTelemetry } from '../sim/types';
import type { CombatTelemetry } from '../sim/combatTypes';
import type { RadioMessage } from '../sim/radioComms';
import type { WingmanOrder } from '../sim/gamepadInput';
import { AIRPORTS, WAYPOINTS } from '../sim/worldData';

interface FlightHudProps {
  telemetry: FlightTelemetry;
  combat: CombatTelemetry;
  aircraftId: AircraftId;
  visible: boolean;
  mapVisible: boolean;
  waypointsEnabled: boolean;
  careerBanner?: string | null;
  topMission?: { title: string; progress: number; target: number } | null;
  bandages?: number;
  isTouch?: boolean;
  onToggleAutopilot: () => void;
  onUseBandage?: () => void;
  onLandOrTakeoff?: () => void;
  onNextLandmark?: () => void;
  commercial?: {
    originId: string;
    destId: string;
    payout: number;
    flightsCompleted: number;
    planeName: string;
    legIndex: number;
    visitedIds: string[];
    continentName?: string;
  } | null;
  radioMessage?: RadioMessage | null;
  onDeployFlares?: () => void;
  onSetWingmanOrder?: (order: WingmanOrder) => void;
  endlessRoomCode?: string | null;
  endlessSquadCount?: number;
  onlineBattle?: {
    roomCode: string;
    myBases: number;
    topRivalBases: number;
    topRivalName: string;
    claimedTotal: number;
    playerCount: number;
  } | null;
  coopBattle?: {
    roomCode: string;
    reviveKits: number;
    teamCount: number;
    downedTeammates: Array<{ uid: string; name: string }>;
    onReviveTeammate: (uid: string) => void;
    onResumeSolo: () => void;
  } | null;
}

const COMPASS_LABELS: Record<number, string> = {
  0: 'N',
  45: 'NE',
  90: 'E',
  135: 'SE',
  180: 'S',
  225: 'SW',
  270: 'W',
  315: 'NW',
};

export function FlightHud({
  telemetry: t,
  combat: c,
  aircraftId,
  visible,
  mapVisible,
  waypointsEnabled,
  careerBanner,
  topMission,
  bandages = 0,
  isTouch = false,
  onToggleAutopilot,
  onUseBandage,
  onLandOrTakeoff,
  onNextLandmark,
  commercial,
  radioMessage,
  onDeployFlares,
  onSetWingmanOrder,
  endlessRoomCode = null,
  endlessSquadCount = 0,
  onlineBattle = null,
  coopBattle = null,
}: FlightHudProps) {
  const spec = AIRCRAFT_SPECS[aircraftId];
  const isAir = c.mode === 'air';
  const headingDeg = isAir ? t.headingDeg : c.mode === 'car' ? c.vehicleHeadingDeg : c.footHeadingDeg;

  const ticks = useMemo(() => {
    const out: Array<{ deg: number; offset: number; label?: string; major: boolean }> = [];
    const base = Math.floor(headingDeg / 5) * 5;
    for (let d = base - 50; d <= base + 50; d += 5) {
      const norm = ((d % 360) + 360) % 360;
      const offset = d - headingDeg;
      if (Math.abs(offset) <= 45) {
        const label =
          COMPASS_LABELS[norm] || (norm % 15 === 0 ? String(norm).padStart(3, '0') : undefined);
        out.push({ deg: norm, offset, label, major: norm % 15 === 0 });
      }
    }
    return out;
  }, [headingDeg]);

  if (!visible) return null;

  const pitchOffsetPx = Math.max(-72, Math.min(72, t.pitchDeg * 3.1));
  const hpPct = Math.max(0, Math.min(100, (c.playerHp / Math.max(1, c.playerMaxHp)) * 100));
  const conquestPct = Math.max(0, Math.min(100, (c.basesHeld / Math.max(1, c.totalBases)) * 100));

  return (
    <div className="pointer-events-none fixed inset-0 z-10 text-slate-100">
      {/* High-speed subtle edge vignette in Air mode */}
      {isAir && t.airspeedKts > 250 && (
        <div
          className="fixed inset-0 pointer-events-none transition-opacity duration-200"
          style={{
            background:
              'radial-gradient(circle at center, transparent 58%, rgba(2, 6, 23, 0.38) 100%)',
            opacity: Math.min(1, (t.airspeedKts - 250) / 140),
          }}
        />
      )}

      {/* Low-HP subtle crimson edge vignette */}
      {!c.exploreMode && hpPct < 32 && (
        <div
          className="fixed inset-0 pointer-events-none transition-opacity duration-200"
          style={{
            background:
              'radial-gradient(circle at center, transparent 52%, rgba(220, 38, 38, 0.34) 100%)',
            opacity: Math.min(1, (32 - hpPct) / 22),
          }}
        />
      )}

      {/* Center Hitmarker / Kill Cross Flash */}
      {!c.exploreMode && (c.hitMarkerTimer > 0 || c.hitKillFlash > 0) && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
          <svg
            width="44"
            height="44"
            viewBox="0 0 44 44"
            className="transition-transform duration-100"
            style={{ transform: c.hitKillFlash > 0 ? 'scale(1.22)' : 'scale(1)' }}
          >
            {[
              [8, 8, 16, 16],
              [36, 8, 28, 16],
              [8, 36, 16, 28],
              [36, 36, 28, 28],
            ].map(([x1, y1, x2, y2], idx) => (
              <line
                key={idx}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={c.hitKillFlash > 0 ? '#ef4444' : '#f8fafc'}
                strokeWidth={c.hitKillFlash > 0 ? 3 : 2.2}
                strokeLinecap="round"
              />
            ))}
          </svg>
        </div>
      )}

      {/* Directional Damage Arc */}
      {!c.exploreMode && c.hitFromAngleDeg !== null && (
        <div
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-56 h-56 pointer-events-none"
          style={{ transform: `translate(-50%, -50%) rotate(${c.hitFromAngleDeg}deg)` }}
        >
          <svg width="224" height="224" viewBox="0 0 224 224">
            <path
              d="M 68 32 A 92 92 0 0 1 156 32"
              fill="none"
              stroke="rgba(239, 68, 68, 0.9)"
              strokeWidth="6"
              strokeLinecap="round"
            />
          </svg>
        </div>
      )}

      {/* RWR Incoming Missile Warning */}
      {!c.exploreMode && c.missileWarning.active && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 pointer-events-none max-w-[92vw] ${
            isTouch
              ? 'bottom-[calc(max(14px,env(safe-area-inset-bottom))+214px)] [@media(max-height:520px)]:bottom-[calc(max(12px,env(safe-area-inset-bottom))+48px)]'
              : 'bottom-28 sm:bottom-32'
          }`}
        >
          <div className="px-3 sm:px-4 py-1.5 rounded-lg border border-red-400/80 bg-red-950/88 text-red-100 font-mono-num text-[11px] sm:text-xs font-bold tracking-wider shadow-lg flex items-center gap-2 whitespace-nowrap">
            <span>MISSILE LOCK</span>
            <span className="text-amber-300">{c.missileWarning.distM}m</span>
            <span className="text-white/90">{isTouch ? 'TAP FLR' : 'FLARE [X]'}</span>
          </div>
        </div>
      )}

      {/* Tactical Radio Comms Caption */}
      {radioMessage && (
        <div
          className={`fixed pointer-events-none max-w-[calc(100vw-20px)] sm:max-w-xs ${
            isTouch
              ? 'left-2.5 bottom-[calc(max(14px,env(safe-area-inset-bottom))+256px)] [@media(max-height:520px)]:bottom-auto [@media(max-height:520px)]:top-[calc(max(10px,env(safe-area-inset-top))+102px)] [@media(max-height:520px)]:max-w-[220px]'
              : 'left-3 sm:left-5 bottom-36 sm:bottom-40 max-w-[290px]'
          }`}
        >
          <div className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg border border-white/15 bg-slate-950/88 shadow-lg">
            <div
              className={`text-[10px] font-mono-num font-bold tracking-wider ${
                radioMessage.priority === 'critical'
                  ? 'text-red-300'
                  : radioMessage.priority === 'high'
                    ? 'text-amber-300'
                    : 'text-sky-300'
              }`}
            >
              {radioMessage.speaker}
            </div>
            <div className="text-[11px] sm:text-xs text-slate-100 leading-snug mt-0.5">{radioMessage.text}</div>
          </div>
        </div>
      )}

      {/* Screen-Space Enemy Target Brackets, Lock-On & War Thunder Ballistic Lead Indicator */}
      {!c.exploreMode && c.targets.map((tgt) => (
        <div key={tgt.id}>
          {tgt.leadScreenX !== undefined && tgt.leadScreenY !== undefined && (tgt.locked || isAir || c.mode === 'car') && (
            <div
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${tgt.leadScreenX * 100}%`, top: `${tgt.leadScreenY * 100}%` }}
            >
              <div
                className={`rounded-full border border-dashed ${
                  tgt.locked
                    ? 'w-5 h-5 border-amber-300 bg-amber-300/10'
                    : 'w-4 h-4 border-white/55'
                }`}
              />
            </div>
          )}
          <div
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${tgt.screenX * 100}%`, top: `${tgt.screenY * 100}%` }}
          >
            <div
              className={`relative flex items-center justify-center ${
                tgt.isBoss
                  ? 'w-12 h-12 border-2 border-amber-300'
                  : tgt.locked
                    ? 'w-11 h-11 border-2 border-amber-400'
                    : 'w-6 h-6 border border-red-400/80'
              }`}
            >
              {(tgt.locked || tgt.isBoss) && (
                <div className="absolute -top-4 left-1/2 -translate-x-1/2 font-mono-num text-[9px] font-semibold text-amber-300 whitespace-nowrap">
                  {tgt.isBoss ? `${c.bossCallsign} ${tgt.distM}m` : `LOCK ${tgt.distM}m`}
                </div>
              )}
              <div className={`w-1 h-1 ${tgt.isBoss ? 'bg-amber-300' : 'bg-red-400'}`} />
            </div>
            <div className="mt-0.5 w-full h-0.5 bg-black/60 overflow-hidden">
              <div className={`h-full ${tgt.isBoss ? 'bg-amber-300' : 'bg-red-400'}`} style={{ width: `${tgt.hpPct}%` }} />
            </div>
            {!tgt.locked && !tgt.isBoss && (
              <div className="text-center font-mono-num text-[8px] text-red-200/90 mt-0.5">
                {tgt.kind === 'jet' ? 'AIR' : tgt.kind === 'car' ? 'MBT' : 'INF'} {tgt.distM}m
              </div>
            )}
          </div>
        </div>
      ))}

      {/* 3D / Edge-Clamped Campaign Objective Waypoint Marker */}
      {!c.exploreMode && c.campaignObjective && (!c.activeBase || c.activeBase.owner === 'ally') && (() => {
        const obj = c.campaignObjective;
        const isBoss = obj.kind === 'boss';
        const distLabel = obj.distM >= 1000 ? `${(obj.distM / 1000).toFixed(1)}km` : `${obj.distM}m`;
        const dx = obj.screenX - 0.5;
        const dy = obj.screenY - 0.5;
        const arrowDeg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
        return (
          <div
            className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none z-10 flex flex-col items-center gap-0.5"
            style={{ left: `${obj.screenX * 100}%`, top: `${obj.screenY * 100}%` }}
          >
            {obj.onScreen ? (
              <div
                className={`w-4 h-4 rotate-45 border-2 shadow-lg ${
                  isBoss
                    ? 'border-amber-200 bg-red-500/80'
                    : 'border-amber-200 bg-amber-400/75'
                }`}
              />
            ) : (
              <div
                className={`w-0 h-0 border-l-[7px] border-r-[7px] border-b-[12px] border-l-transparent border-r-transparent ${
                  isBoss ? 'border-b-red-400' : 'border-b-amber-300'
                }`}
                style={{ transform: `rotate(${arrowDeg}deg)` }}
              />
            )}
            <div
              className="px-1.5 py-0.5 rounded border border-amber-300/60 font-mono-num text-[9px] sm:text-[10px] font-bold text-amber-100 whitespace-nowrap shadow-md"
              style={{ background: 'rgba(10, 18, 28, 0.86)' }}
            >
              {isBoss ? `${obj.name}` : `${obj.code} · ${obj.name}`} · {distLabel}
            </div>
          </div>
        );
      })()}

      {/* Dedicated Boss Ace Directional Arrow in Planes (even while bases remain) */}
      {isAir && !c.exploreMode && c.aceObjective && c.campaignObjective?.kind !== 'boss' && (() => {
        const ace = c.aceObjective;
        const bossBracketOnScreen = ace.onScreen && c.targets.some((tgt) => tgt.isBoss);
        if (bossBracketOnScreen) return null;
        const distLabel = ace.distM >= 1000 ? `${(ace.distM / 1000).toFixed(1)}km` : `${ace.distM}m`;
        const dx = ace.screenX - 0.5;
        const dy = ace.screenY - 0.5;
        const arrowDeg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
        return (
          <div
            className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none z-10 flex flex-col items-center gap-0.5"
            style={{ left: `${ace.screenX * 100}%`, top: `${ace.screenY * 100}%` }}
          >
            {ace.onScreen ? (
              <div className="w-4 h-4 rotate-45 border-2 border-amber-200 bg-red-500/85 shadow-lg" />
            ) : (
              <div
                className="w-0 h-0 border-l-[7px] border-r-[7px] border-b-[12px] border-l-transparent border-r-transparent border-b-red-400"
                style={{ transform: `rotate(${arrowDeg}deg)` }}
              />
            )}
            <div
              className="px-1.5 py-0.5 rounded border border-red-400/70 font-mono-num text-[9px] sm:text-[10px] font-bold text-red-100 whitespace-nowrap shadow-md"
              style={{ background: 'rgba(28, 10, 14, 0.88)' }}
            >
              ACE · {ace.name} · {distLabel}
            </div>
          </div>
        );
      })()}

      {/* Top-Center Nation Battle Score / Commercial 3-Airport Route + Compass */}
      <div
        className={`absolute flex flex-col gap-1 ${
          isTouch
            ? 'left-[max(10px,env(safe-area-inset-left))] right-[max(102px,calc(env(safe-area-inset-right)+92px))] top-[calc(max(10px,env(safe-area-inset-top))+46px)] items-start sm:items-center [@media(min-height:521px)]:sm:left-1/2 [@media(min-height:521px)]:sm:right-auto [@media(min-height:521px)]:sm:-translate-x-1/2 [@media(min-height:521px)]:sm:top-[max(10px,env(safe-area-inset-top))] [@media(min-height:521px)]:sm:max-w-[calc(100vw-260px)]'
            : 'left-1/2 -translate-x-1/2 items-center top-[max(10px,env(safe-area-inset-top))] max-w-[calc(100vw-20px)]'
        }`}
      >
        {/* Allies vs Enemy Nation Tickets, Commercial Continent Airport Circuit, or Explore Mode header */}
        {commercial ? (() => {
          const dest = AIRPORTS.find((a) => a.id === commercial.destId) || AIRPORTS[1] || AIRPORTS[0];
          const dx = dest.x - c.posX;
          const dz = dest.z - c.posZ;
          const distM = Math.hypot(dx, dz);
          const distNm = (distM / 1852).toFixed(1);
          const bearing = ((Math.round((Math.atan2(dx, -dz) * 180) / Math.PI) % 360) + 360) % 360;
          const onApproach = distM < 1300;
          const totalStops = AIRPORTS.length;
          return (
            <div
              className="rounded-lg border border-sky-400/50 px-2 sm:px-3 py-1 sm:py-1.5 flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-2 text-[9px] sm:text-[11px] font-mono-num whitespace-nowrap shadow-lg max-w-full"
              style={{ background: 'rgba(8, 22, 38, 0.88)' }}
            >
              <div className="flex items-center gap-0.5 sm:gap-1 overflow-x-auto max-w-full">
                {AIRPORTS.map((ap, idx) => {
                  const isDest = ap.id === commercial.destId;
                  const isDone = commercial.visitedIds.includes(ap.id);
                  return (
                    <div key={ap.id} className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                      {idx > 0 && <span className="text-white/25">→</span>}
                      <span
                        className={`px-1 sm:px-1.5 py-0.5 rounded font-bold leading-none ${
                          isDest
                            ? 'bg-sky-500/30 text-sky-200 ring-1 ring-sky-400/80'
                            : isDone
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'text-slate-400'
                        }`}
                      >
                        {ap.icao}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2 text-[9px] sm:text-[11px]">
                <span className="text-sky-300 font-semibold">
                  {commercial.continentName || ''} {commercial.legIndex + 1}/{totalStops}
                </span>
                <span className="hidden sm:inline text-white/20">|</span>
                <span className="hidden sm:inline text-slate-300">{dest.name}</span>
                <span className={onApproach ? 'text-amber-300 font-bold animate-pulse' : 'text-white'}>
                  {onApproach ? `APP ${Math.round(distM)}m` : `${distNm} NM`}
                </span>
                <span className="text-white/20">·</span>
                <span className="text-slate-300">{String(bearing).padStart(3, '0')}°</span>
                <span className="text-white/20">·</span>
                <span className="text-emerald-300 font-semibold">+{commercial.payout} CR</span>
              </div>
            </div>
          );
        })() : c.exploreMode ? (
          <div
            className="flex items-center gap-2.5 sm:gap-3 px-3 sm:px-4 py-1 sm:py-1.5 rounded-lg border border-emerald-400/45"
            style={{ background: 'rgba(6, 48, 38, 0.84)' }}
          >
            <span className="font-display font-semibold text-xs text-emerald-200 tracking-wide">
              Explore Mode
            </span>
            <span className="w-px h-3.5 bg-emerald-300/30" />
            <span className="font-mono-num text-[11px] text-emerald-100">
              {c.discoveredCount}/{c.exploreLandmarks.length} Landmarks
            </span>
            {c.nearestLandmark && (
              <>
                <span className="hidden sm:inline w-px h-3.5 bg-emerald-300/30" />
                <span className="hidden sm:inline text-[11px] text-emerald-200/90 max-w-[180px] truncate">
                  {c.nearestLandmark}
                </span>
              </>
            )}
          </div>
        ) : c.endlessMode ? (
          <div
            className="flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-1 sm:py-1.5 rounded-lg border border-amber-400/40"
            style={{ background: 'rgba(18, 12, 10, 0.86)' }}
          >
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] text-amber-300 font-bold uppercase tracking-wide">Wave</span>
              <span className="font-mono-num text-xs sm:text-sm font-black text-white">
                {c.endlessWave <= c.endlessTargetWave ? `${c.endlessWave}/${c.endlessTargetWave}` : c.endlessWave}
              </span>
            </div>
            <div className="w-20 sm:w-32 h-2 rounded-full bg-red-950/80 border border-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-400 to-red-500 transition-all duration-300"
                style={{
                  width: `${Math.min(100, (c.endlessWaveKills / Math.max(1, c.endlessWaveTotal)) * 100)}%`,
                }}
              />
            </div>
            <span className="font-mono-num text-[10px] text-amber-200 whitespace-nowrap">
              {c.endlessBetweenWaveTimer > 0
                ? `Next in ${c.endlessBetweenWaveTimer.toFixed(1)}s`
                : `${Math.max(0, c.endlessWaveTotal - c.endlessWaveKills)} left · T${c.endlessDifficultyTier}`}
            </span>
            {endlessRoomCode && (
              <span className="hidden sm:inline font-mono-num text-[10px] text-emerald-300 font-bold whitespace-nowrap border-l border-white/15 pl-2">
                {endlessRoomCode} · {Math.max(1, endlessSquadCount)}p
              </span>
            )}
          </div>
        ) : c.onlineBattleMode && onlineBattle ? (
          <div
            className="flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-1 sm:py-1.5 rounded-lg border border-sky-400/50"
            style={{ background: 'rgba(10, 18, 34, 0.88)' }}
          >
            <div className="flex items-center gap-1.5 font-mono-num text-xs sm:text-sm">
              <span className="text-[10px] text-sky-300 font-bold uppercase tracking-wide">You</span>
              <span className="font-black text-white">{onlineBattle.myBases}</span>
              <span className="text-white/25">vs</span>
              <span className="text-[10px] text-purple-300 font-bold truncate max-w-[72px]">
                {onlineBattle.topRivalName || 'Rival'}
              </span>
              <span className="font-black text-purple-200">{onlineBattle.topRivalBases}</span>
            </div>
            <div className="w-16 sm:w-24 h-2 rounded-full bg-slate-800 border border-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-300"
                style={{ width: `${Math.min(100, (onlineBattle.claimedTotal / 15) * 100)}%` }}
              />
            </div>
            <span className="font-mono-num text-[10px] text-emerald-300 font-bold whitespace-nowrap">
              +{c.onlineBonusTroops} Troops
            </span>
            <span className="hidden sm:inline font-mono-num text-[10px] text-amber-300 font-semibold whitespace-nowrap border-l border-white/15 pl-2">
              {onlineBattle.claimedTotal}/15 · STARTER
            </span>
          </div>
        ) : (
          <div
            className="flex items-center gap-1.5 sm:gap-3 px-2.5 sm:px-4 py-1 sm:py-1.5 rounded-lg border border-white/15 max-w-full overflow-hidden"
            style={{ background: 'rgba(10, 18, 28, 0.84)' }}
          >
            <div className="flex items-center gap-1 shrink-0">
              <span className="hidden sm:inline text-[10px] text-sky-300 font-semibold uppercase tracking-wide">Bases</span>
              <span className="font-mono-num text-[11px] sm:text-sm font-bold text-white">
                {c.basesHeld}/{c.totalBases}
              </span>
            </div>
            <div className="w-12 sm:w-32 h-1.5 sm:h-2 rounded-full bg-red-950/80 border border-white/10 overflow-hidden shrink-0">
              <div className="h-full bg-sky-400 transition-all duration-300" style={{ width: `${conquestPct}%` }} />
            </div>
            {c.campaignObjective ? (
              <div className="flex items-center gap-1 sm:gap-1.5 font-mono-num text-[10px] text-amber-200 whitespace-nowrap truncate min-w-0">
                <span className={`font-bold ${c.campaignObjective.kind === 'boss' ? 'text-amber-300' : 'text-red-300'}`}>
                  {c.campaignObjective.kind === 'boss' ? c.campaignObjective.name : c.campaignObjective.code}
                </span>
                <span className="text-slate-400">·</span>
                <span className="tabular-nums">
                  {c.campaignObjective.distM >= 1000
                    ? `${(c.campaignObjective.distM / 1000).toFixed(1)}km`
                    : `${c.campaignObjective.distM}m`}
                </span>
                <span className="hidden md:inline text-slate-400">· {c.campaignObjective.actionHint}</span>
              </div>
            ) : c.bossDefeated ? (
              <span className="font-mono-num text-[10px] text-emerald-300 font-semibold whitespace-nowrap">ALL SECURED</span>
            ) : (
              <span className="font-mono-num text-[10px] text-amber-300 font-semibold whitespace-nowrap truncate">DEFEAT {c.bossCallsign}</span>
            )}
          </div>
        )}

        {/* Compact Compass Ribbon */}
        <div
          className={`relative h-5 sm:h-7 overflow-hidden rounded border border-white/10 ${
            isTouch
              ? 'w-full max-w-[360px] [@media(max-height:520px)]:max-w-[300px]'
              : 'w-[min(360px,76vw)] [@media(max-height:520px)]:w-[min(250px,42vw)]'
          }`}
          style={{ background: 'rgba(10, 18, 28, 0.68)' }}
        >
          <div className="absolute left-1/2 top-0 bottom-0 w-px bg-sky-400/90 -translate-x-1/2 z-10" />
          {!c.exploreMode && c.campaignObjective && (() => {
            const rawDiff = ((c.campaignObjective.bearingDeg - headingDeg + 540) % 360) - 180;
            const clampedDiff = Math.max(-45, Math.min(45, rawDiff));
            const leftPct = 50 + (clampedDiff / 45) * 46;
            const isBoss = c.campaignObjective.kind === 'boss';
            return (
              <div
                className={`absolute top-1 z-20 -translate-x-1/2 w-2.5 h-2.5 rotate-45 border ${
                  isBoss ? 'bg-red-500 border-amber-200' : 'bg-amber-400 border-amber-100'
                }`}
                style={{ left: `${leftPct}%` }}
                title={`${c.campaignObjective.name} (${c.campaignObjective.bearingDeg}°)`}
              />
            );
          })()}
          {isAir && !c.exploreMode && c.aceObjective && c.campaignObjective?.kind !== 'boss' && (() => {
            const rawDiff = ((c.aceObjective.bearingDeg - headingDeg + 540) % 360) - 180;
            const clampedDiff = Math.max(-45, Math.min(45, rawDiff));
            const leftPct = 50 + (clampedDiff / 45) * 46;
            return (
              <div
                className="absolute top-1 z-20 -translate-x-1/2 w-2.5 h-2.5 rotate-45 border bg-red-500 border-amber-200"
                style={{ left: `${leftPct}%` }}
                title={`ACE ${c.aceObjective.name} (${c.aceObjective.bearingDeg}°)`}
              />
            );
          })()}
          {ticks.map((tk) => (
            <div
              key={tk.deg}
              className="absolute top-0 bottom-0 flex flex-col items-center justify-end pb-0.5"
              style={{ left: `${50 + (tk.offset / 45) * 48}%`, transform: 'translateX(-50%)' }}
            >
              {tk.label && (
                <span
                  className={`font-mono-num text-[9px] leading-none mb-0.5 ${
                    COMPASS_LABELS[tk.deg] ? 'text-sky-300 font-semibold' : 'text-slate-300'
                  }`}
                >
                  {tk.label}
                </span>
              )}
              <div className={`w-px ${tk.major ? 'h-1.5 bg-slate-200' : 'h-1 bg-slate-500'}`} />
            </div>
          ))}
        </div>
      </div>

      {/* Center Reticle (Pitch Horizon in Air / Tactical Crosshair in Car & On Foot + Hitmarker) */}
      <div className="absolute inset-0 flex items-center justify-center">
        {isAir ? (
          <svg width="240" height="170" viewBox="0 0 240 170" className="overflow-visible opacity-65">
            <g transform={`translate(120, 85) rotate(${-t.rollDeg}) translate(0, ${pitchOffsetPx})`}>
              <line x1="-62" y1="0" x2="-20" y2="0" stroke="#7dd3fc" strokeWidth="1.3" />
              <line x1="20" y1="0" x2="62" y2="0" stroke="#7dd3fc" strokeWidth="1.3" />
              {[-10, 10].map((p) => (
                <g key={p}>
                  <line x1="-24" y1={-p * 3.1} x2="-12" y2={-p * 3.1} stroke="#e2e8f0" strokeWidth="1" />
                  <line x1="12" y1={-p * 3.1} x2="24" y2={-p * 3.1} stroke="#e2e8f0" strokeWidth="1" />
                </g>
              ))}
            </g>
            <path d="M 103 85 L 113 85 L 116 89 M 137 85 L 127 85 L 124 89" stroke="#f8fafc" strokeWidth="1.5" fill="none" />
            <circle cx="120" cy="85" r="2" fill="#38bdf8" />
          </svg>
        ) : c.mode === 'car' ? (
          /* War Thunder Tank Gunsight with Range Mil-Dots & Armor Penetration Pip */
          <svg width="160" height="120" viewBox="0 0 160 120" className="opacity-90">
            <line x1="20" y1="60" x2="66" y2="60" stroke="#e2e8f0" strokeWidth="1.2" />
            <line x1="94" y1="60" x2="140" y2="60" stroke="#e2e8f0" strokeWidth="1.2" />
            <line x1="80" y1="64" x2="80" y2="108" stroke="#e2e8f0" strokeWidth="1.2" />
            {[-42, -26, 26, 42].map((dx) => (
              <line key={dx} x1={80 + dx} y1="56" x2={80 + dx} y2="64" stroke="#cbd5e1" strokeWidth="1" />
            ))}
            {[12, 24, 36].map((dy, i) => (
              <g key={dy}>
                <line x1={74 - i * 2} y1={60 + dy} x2={86 + i * 2} y2={60 + dy} stroke="#cbd5e1" strokeWidth="1" />
              </g>
            ))}
            <circle
              cx="80"
              cy="60"
              r="3.2"
              fill={
                c.penStatus === 'pen'
                  ? '#4ade80'
                  : c.penStatus === 'partial'
                    ? '#fbbf24'
                    : c.penStatus === 'ricochet'
                      ? '#f87171'
                      : '#e2e8f0'
              }
            />
          </svg>
        ) : (
          <svg width="44" height="44" viewBox="0 0 44 44" className="opacity-85">
            <line x1="22" y1="6" x2="22" y2="15" stroke="#e2e8f0" strokeWidth="1.6" />
            <line x1="22" y1="29" x2="22" y2="38" stroke="#e2e8f0" strokeWidth="1.6" />
            <line x1="6" y1="22" x2="15" y2="22" stroke="#e2e8f0" strokeWidth="1.6" />
            <line x1="29" y1="22" x2="38" y2="22" stroke="#e2e8f0" strokeWidth="1.6" />
            <circle cx="22" cy="22" r="1.8" fill="#38bdf8" />
          </svg>
        )}

        {/* Instant Hit Confirmation X */}
        {!c.exploreMode && c.hitMarkerTimer > 0 && (
          <svg width="34" height="34" viewBox="0 0 34 34" className="absolute">
            <line x1="6" y1="6" x2="12" y2="12" stroke="#fbbf24" strokeWidth="2.4" />
            <line x1="28" y1="6" x2="22" y2="12" stroke="#fbbf24" strokeWidth="2.4" />
            <line x1="6" y1="28" x2="12" y2="22" stroke="#fbbf24" strokeWidth="2.4" />
            <line x1="28" y1="28" x2="22" y2="22" stroke="#fbbf24" strokeWidth="2.4" />
          </svg>
        )}

        {/* War Thunder Hit / Penetration / Target Destroyed Callout */}
        {!c.exploreMode && c.hitCallout && (
          <div
            className={`absolute translate-y-14 font-display font-bold text-xs tracking-wider px-2.5 py-0.5 rounded ${
              c.hitCallout.includes('DESTROYED')
                ? 'text-red-300 bg-red-950/75'
                : c.hitCallout.includes('CRITICAL')
                  ? 'text-amber-200 bg-amber-950/75'
                  : 'text-emerald-200 bg-black/65'
            }`}
          >
            {c.hitCallout}
          </div>
        )}
      </div>

      {/* Live Battle Event / Stall Toasts & Active Military Base Capture Bar */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 ${
          isTouch
            ? 'top-[calc(max(10px,env(safe-area-inset-top))+102px)] [@media(min-height:521px)]:sm:top-[calc(max(10px,env(safe-area-inset-top))+68px)] max-w-[calc(100vw-180px)] sm:max-w-[320px] max-sm:left-[max(10px,env(safe-area-inset-left))] max-sm:right-[max(96px,calc(env(safe-area-inset-right)+86px))] max-sm:translate-x-0 max-sm:max-w-none max-sm:items-start'
            : 'top-24 max-w-[90vw]'
        }`}
      >
        {!c.exploreMode && c.activeBase && (
          <div
            className="w-full max-w-[260px] sm:w-72 sm:max-w-[84vw] rounded-lg border border-white/20 px-2.5 sm:px-3.5 py-1.5 sm:py-2 shadow-xl"
            style={{ background: 'rgba(10, 18, 28, 0.88)' }}
          >
            <div className="flex items-center justify-between text-[11px] font-medium gap-2">
              <span className="text-white font-display truncate">
                {c.activeBase.code} · {c.activeBase.name}
              </span>
              <span
                className={`shrink-0 ${
                  c.activeBase.owner === 'ally'
                    ? 'text-sky-300'
                    : c.activeBase.garrisonAlive <= 0
                      ? 'text-amber-300'
                      : 'text-red-300'
                }`}
              >
                {c.activeBase.inRepairZone
                  ? 'Allied Repair'
                  : c.activeBase.garrisonAlive <= 0
                    ? 'Securing…'
                    : `${c.activeBase.garrisonAlive}/${c.activeBase.garrisonMax} Defenders`}
              </span>
            </div>
            <div className="flex items-center justify-between text-[9px] text-slate-300 mt-0.5 font-mono-num">
              <span>{c.activeBase.tierLabel}</span>
              <span>{c.activeBase.owner === 'ally' ? 'Captured Permanently' : c.activeBase.reward}</span>
            </div>
            <div className="mt-1.5 h-2 w-full rounded-full bg-white/15 overflow-hidden">
              <div
                className={`h-full transition-all duration-100 ${
                  c.activeBase.owner === 'ally'
                    ? 'bg-sky-400'
                    : c.activeBase.garrisonAlive <= 0
                      ? 'bg-amber-400'
                      : 'bg-red-500'
                }`}
                style={{
                  width: `${Math.round(((c.activeBase.progress + 1) / 2) * 100)}%`,
                }}
              />
            </div>
            {c.activeBase.owner !== 'ally' && (
              <div className="grid grid-cols-3 gap-1 mt-1.5 font-mono-num text-[9px] text-center">
                <div className={`rounded px-1 py-0.5 border ${c.activeBase.raidAirDone ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200' : 'border-white/15 text-slate-400'}`}>
                  {c.activeBase.raidAirDone ? '✓' : '1.'} AIR
                </div>
                <div className={`rounded px-1 py-0.5 border ${c.activeBase.raidCarDone ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200' : 'border-white/15 text-slate-400'}`}>
                  {c.activeBase.raidCarDone ? '✓' : '2.'} TANK
                </div>
                <div className={`rounded px-1 py-0.5 border ${c.activeBase.raidFootDone ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200' : 'border-white/15 text-slate-400'}`}>
                  {c.activeBase.raidFootDone ? '✓' : '3.'} FOOT
                </div>
              </div>
            )}
          </div>
        )}
        {coopBattle && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5">
            <div
              className="flex items-center gap-2 px-3 py-1 rounded-lg border border-emerald-400/45 text-[11px] font-mono-num"
              style={{ background: 'rgba(6, 40, 32, 0.88)' }}
            >
              <span className="text-emerald-300 font-bold uppercase">Co-op {coopBattle.roomCode}</span>
              <span className="text-white/25">·</span>
              <span className="text-slate-200">{coopBattle.teamCount}p</span>
              <span className="text-white/25">·</span>
              <span className={coopBattle.reviveKits > 0 ? 'text-amber-300 font-bold' : 'text-slate-400'}>
                {coopBattle.reviveKits} Revive {coopBattle.reviveKits === 1 ? 'Kit' : 'Kits'}
              </span>
              <button
                type="button"
                onClick={coopBattle.onResumeSolo}
                title="Keep playing — server stays online so past players can rejoin anytime"
                className="ml-1 px-2 py-0.5 rounded bg-sky-500/25 hover:bg-sky-500/40 border border-sky-400/50 text-sky-100 text-[10px] font-bold uppercase cursor-pointer"
              >
                Resume Online
              </button>
            </div>
            {coopBattle.downedTeammates.map((dm) => (
              <div
                key={dm.uid}
                className="flex items-center gap-2 px-3 py-1 rounded-lg border border-rose-400/60 text-xs font-semibold text-rose-100 shadow-lg"
                style={{ background: 'rgba(80, 12, 24, 0.9)' }}
              >
                <span>{dm.name} is down!</span>
                {coopBattle.reviveKits > 0 ? (
                  <button
                    type="button"
                    onClick={() => coopBattle.onReviveTeammate(dm.uid)}
                    className="px-2.5 py-0.5 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 text-[10px] font-black uppercase cursor-pointer"
                  >
                    Revive (1 Kit)
                  </button>
                ) : (
                  <span className="text-[10px] font-bold text-amber-300">
                    Find Gold Crate!
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
        {!c.exploreMode && c.comboLabel && (
          <div
            className="px-4 py-1 rounded border border-amber-400/80 text-amber-200 font-display font-bold text-sm tracking-wide shadow-lg"
            style={{ background: 'rgba(120, 53, 15, 0.88)' }}
          >
            {c.comboLabel}{c.streakCount >= 2 ? ` · ${c.streakCount}x` : ''}
          </div>
        )}
        {careerBanner && (
          <div
            className="px-4 py-1 rounded border border-emerald-400/70 text-emerald-100 font-display font-semibold text-xs shadow-lg"
            style={{ background: 'rgba(6, 78, 59, 0.9)' }}
          >
            {careerBanner}
          </div>
        )}
        {isAir && t.stalling && (
          <div
            className="px-3.5 py-1 rounded border border-red-400/70 text-red-200 font-display font-semibold text-xs"
            style={{ background: 'rgba(127, 29, 29, 0.85)' }}
          >
            Stall warning — nose down, add thrust
          </div>
        )}
        {(c.lastEvent || t.lastLandingMessage) && (
          <div
            className="px-3.5 py-1 rounded border border-sky-400/40 text-sky-100 text-xs font-medium"
            style={{ background: 'rgba(10, 18, 28, 0.84)' }}
          >
            {c.lastEvent || t.lastLandingMessage}
          </div>
        )}
      </div>

      {/* Explore Mode Activities Card OR Compact Active Contract Tracker (top-left beneath nav bar) */}
      {c.exploreMode && !commercial ? (
        <div
          className={`pointer-events-auto absolute rounded-lg border border-emerald-400/35 px-2.5 sm:px-3 py-2 text-[11px] w-44 max-w-[calc(100vw-112px)] sm:w-56 shadow-lg ${
            isTouch
              ? 'top-[calc(max(10px,env(safe-area-inset-top))+104px)] [@media(min-height:521px)]:sm:top-[calc(max(10px,env(safe-area-inset-top))+44px)]'
              : 'top-14 sm:top-12'
          }`}
          style={{
            background: 'rgba(6, 36, 30, 0.84)',
            left: 'max(10px, env(safe-area-inset-left))',
          }}
        >
          <div className="flex items-center justify-between gap-2 text-emerald-200 font-display font-semibold text-[11px]">
            <span>Landmark Tour</span>
            <span className="font-mono-num text-emerald-300">
              {c.discoveredCount}/{c.exploreLandmarks.length}
            </span>
          </div>
          <div className="flex gap-1.5 mt-2">
            <button
              type="button"
              onClick={onLandOrTakeoff}
              className="flex-1 px-2 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-[10px] sm:text-[11px] cursor-pointer"
            >
              {c.mode !== 'air' || t.onGround ? 'Take Off (L)' : 'Land Here (L)'}
            </button>
            <button
              type="button"
              onClick={onNextLandmark}
              className="flex-1 px-2 py-1.5 rounded border border-emerald-300/45 bg-emerald-950/60 hover:bg-emerald-900/70 text-emerald-100 font-medium text-[10px] sm:text-[11px] cursor-pointer"
            >
              Next (N)
            </button>
          </div>
          {c.exploreLandmarks.length > 0 && (
            <div className="mt-2 pt-1.5 border-t border-emerald-300/20 max-h-32 sm:max-h-40 overflow-y-auto space-y-1">
              {c.exploreLandmarks.map((lm) => (
                <div
                  key={lm.name}
                  className={`flex items-center gap-1.5 text-[10px] ${
                    lm.discovered ? 'text-emerald-300/85 line-through' : 'text-slate-100'
                  }`}
                >
                  <span className={`font-mono-num shrink-0 ${lm.discovered ? 'text-emerald-300' : 'text-emerald-400/70'}`}>
                    {lm.discovered ? '✓' : '○'}
                  </span>
                  <span className="truncate">{lm.name}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : topMission ? (
        <div
          className="hidden sm:block absolute top-12 rounded-lg border border-white/12 px-2.5 py-1.5 text-[10px] w-48"
          style={{
            background: 'rgba(10, 18, 28, 0.72)',
            left: 'max(12px, env(safe-area-inset-left))',
          }}
        >
          <div className="flex items-center justify-between gap-2 text-slate-200">
            <span className="truncate">{topMission.title}</span>
            <span className="font-mono-num text-amber-300 shrink-0">
              {topMission.progress}/{topMission.target}
            </span>
          </div>
          <div className="h-1 w-full bg-white/12 rounded-full mt-1 overflow-hidden">
            <div
              className="h-full bg-amber-400"
              style={{ width: `${Math.min(100, Math.round((topMission.progress / Math.max(1, topMission.target)) * 100))}%` }}
            />
          </div>
        </div>
      ) : null}

      {/* Top-Right Tactical Battlefield Radar Map */}
      {mapVisible && (
        <div
          className="absolute w-[76px] h-[76px] [@media(max-height:520px)]:w-[74px] [@media(max-height:520px)]:h-[74px] sm:w-32 sm:h-32 md:w-36 md:h-36 rounded-lg border border-white/15 overflow-hidden p-1 sm:p-1.5"
          style={{
            background: 'rgba(10, 18, 28, 0.8)',
            top: isTouch ? 'calc(max(10px, env(safe-area-inset-top)) + 44px)' : 'max(10px, env(safe-area-inset-top))',
            right: 'max(10px, env(safe-area-inset-right))',
          }}
        >
          <svg viewBox="-6200 -6200 12400 12400" className="w-full h-full">
            <rect x="-6200" y="-6200" width="12400" height="12400" fill="#0f1d2e" />
            <circle cx="410" cy="-180" r="4600" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="60" />
            <circle cx="410" cy="-180" r="2600" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="60" />

            {/* All 5 continent airport runway marks (visible in Battle, Explore & Commercial) */}
            {AIRPORTS.map((ap) => (
              <g key={ap.id} transform={`translate(${ap.x}, ${ap.z})`}>
                <g transform={`rotate(${ap.headingDeg})`}>
                  <rect
                    x={-55}
                    y={-ap.runwayLength * 0.46}
                    width="110"
                    height={ap.runwayLength * 0.92}
                    rx={18}
                    fill="#94a3b8"
                    opacity="0.88"
                  />
                </g>
                {!commercial && (
                  <text
                    x={0}
                    y={ap.runwayLength * 0.46 + 440}
                    textAnchor="middle"
                    fontSize="300"
                    fontWeight="600"
                    fill="#cbd5e1"
                    opacity="0.82"
                  >
                    {ap.icao}
                  </text>
                )}
              </g>
            ))}

            {/* Waypoints when in air */}
            {isAir && waypointsEnabled && (
              <polyline
                points={WAYPOINTS.map((w) => `${w.x},${w.z}`).join(' ')}
                fill="none"
                stroke="#38bdf8"
                strokeWidth="45"
                strokeDasharray="140 110"
                opacity="0.38"
              />
            )}

            {/* Sector Capture Rings (16-Base Conquest) or Landmark Pins (Explore) */}
            {c.exploreMode ? (
              <>
                {c.sectors
                  .filter((s) => s.isIsland || s.tier >= 4)
                  .map((s) => {
                    const rwHdg = s.runwayHeadingDeg ?? 0;
                    const rwLen = Math.max(540, (s.runwayLength ?? 420) * 1.28);
                    const rwW = 86;
                    const rwOff = 240 + s.tier * 28 + 62;
                    return (
                      <g key={`exp_rw_${s.id}`} transform={`translate(${s.x}, ${s.z})`}>
                        {(s.isIsland || Boolean(commercial)) && (
                          <ellipse
                            cx={rwOff * 0.25}
                            cy={0}
                            rx={commercial ? 390 : 450}
                            ry={Math.max(commercial ? 410 : 460, rwLen * 0.72)}
                            transform={`rotate(${rwHdg})`}
                            fill={commercial ? 'rgba(245,158,11,0.16)' : 'rgba(14,165,233,0.14)'}
                            stroke={commercial ? 'rgba(251,191,36,0.72)' : 'rgba(56,189,248,0.5)'}
                            strokeWidth="32"
                            strokeDasharray="110 70"
                          />
                        )}
                        <g transform={`rotate(${rwHdg})`}>
                          <rect
                            x={rwOff - rwW * 0.5}
                            y={-rwLen * 0.5}
                            width={rwW}
                            height={rwLen}
                            rx={14}
                            fill={commercial ? '#fbbf24' : '#cbd5e1'}
                            opacity="0.92"
                          />
                          <line
                            x1={rwOff}
                            y1={-rwLen * 0.42}
                            x2={rwOff}
                            y2={rwLen * 0.42}
                            stroke="#1e293b"
                            strokeWidth="16"
                            strokeDasharray="55 42"
                          />
                        </g>
                        {commercial && (
                          <text
                            x={0}
                            y={-420}
                            textAnchor="middle"
                            fontSize="270"
                            fontWeight="800"
                            fill="#fcd34d"
                          >
                            FUEL
                          </text>
                        )}
                      </g>
                    );
                  })}
                {commercial && (() => {
                  const stops = AIRPORTS;
                  return (
                    <g>
                      {stops.map((ap, i) => {
                        const next = stops[(i + 1) % stops.length];
                        const isActiveLeg =
                          ap.id === commercial.originId && next.id === commercial.destId;
                        return (
                          <line
                            key={`comm_leg_${ap.id}`}
                            x1={ap.x}
                            y1={ap.z}
                            x2={next.x}
                            y2={next.z}
                            stroke={isActiveLeg ? '#38bdf8' : 'rgba(148,163,184,0.45)'}
                            strokeWidth={isActiveLeg ? '85' : '45'}
                            strokeDasharray={isActiveLeg ? '260 140' : '160 160'}
                          />
                        );
                      })}
                      {stops.map((ap) => {
                        const isDest = ap.id === commercial.destId;
                        const isDone = commercial.visitedIds.includes(ap.id);
                        return (
                          <g key={`comm_ap_${ap.id}`}>
                            <circle
                              cx={ap.x}
                              cy={ap.z}
                              r={isDest ? 440 : 280}
                              fill={
                                isDest
                                  ? 'rgba(56,189,248,0.28)'
                                  : isDone
                                    ? 'rgba(16,185,129,0.28)'
                                    : 'rgba(226,232,240,0.18)'
                              }
                              stroke={isDest ? '#fde047' : isDone ? '#34d399' : '#cbd5e1'}
                              strokeWidth={isDest ? '95' : '58'}
                            />
                            <text
                              x={ap.x}
                              y={ap.z + (isDest ? 860 : 720)}
                              textAnchor="middle"
                              fontSize="360"
                              fontWeight="700"
                              fill={isDest ? '#fde047' : isDone ? '#6ee7b7' : '#e2e8f0'}
                            >
                              {ap.icao}
                            </text>
                          </g>
                        );
                      })}
                    </g>
                  );
                })()}
                {!commercial && c.exploreLandmarks.map((lm) => (
                  <circle
                    key={lm.name}
                    cx={lm.x}
                    cy={lm.z}
                    r={lm.discovered ? 130 : 200}
                    fill={lm.discovered ? '#10b981' : '#6ee7b7'}
                    stroke="#052e23"
                    strokeWidth="48"
                    opacity={lm.discovered ? 0.65 : 0.95}
                  />
                ))}
              </>
            ) : (
              <>
                {c.sectors.map((s) => {
                  const isAlly = s.owner === 'ally';
                  const isRival = c.onlineBattleMode && s.owner === 'neutral';
                  const isCleared = !isAlly && !isRival && s.garrisonAlive <= 0;
                  const fillCol = isAlly
                    ? 'rgba(56,189,248,0.28)'
                    : isRival
                      ? 'rgba(168,85,247,0.34)'
                      : isCleared
                        ? 'rgba(251,191,36,0.3)'
                        : 'rgba(239,68,68,0.26)';
                  const strokeCol = isAlly
                    ? '#38bdf8'
                    : isRival
                      ? '#a855f7'
                      : isCleared
                        ? '#fbbf24'
                        : s.tier >= 4
                          ? '#fca5a5'
                          : '#ef4444';
                  const rad = s.code === 'HQ' ? 340 : 240 + s.tier * 28;
                  const rwHdg = s.runwayHeadingDeg ?? 0;
                  const rwLen = Math.max(540, (s.runwayLength ?? 420) * 1.28);
                  const rwW = 86;
                  const rwOff = rad + 62;
                  const rectX = -rad * 0.86;
                  const rectW = rwOff + rwW * 0.5 + 90 - rectX;
                  const rectH = Math.max(rad * 1.45, rwLen + 150);
                  return (
                    <g key={s.id} transform={`translate(${s.x}, ${s.z})`}>
                      {s.isIsland && (
                        <ellipse
                          cx={rwOff * 0.25}
                          cy={0}
                          rx={rad + 210}
                          ry={Math.max(460, rwLen * 0.72)}
                          transform={`rotate(${rwHdg})`}
                          fill="rgba(14,165,233,0.16)"
                          stroke="rgba(56,189,248,0.62)"
                          strokeWidth="36"
                          strokeDasharray="110 70"
                        />
                      )}
                      <g transform={`rotate(${rwHdg})`}>
                        <rect
                          x={rectX}
                          y={-rectH * 0.5}
                          width={rectW}
                          height={rectH}
                          rx={42}
                          fill={fillCol}
                          stroke={strokeCol}
                          strokeWidth={s.tier >= 4 ? '64' : '44'}
                        />
                        <rect
                          x={rwOff - rwW * 0.5}
                          y={-rwLen * 0.5}
                          width={rwW}
                          height={rwLen}
                          rx={14}
                          fill="#cbd5e1"
                          opacity="0.92"
                        />
                        <line
                          x1={rwOff}
                          y1={-rwLen * 0.42}
                          x2={rwOff}
                          y2={rwLen * 0.42}
                          stroke="#1e293b"
                          strokeWidth="16"
                          strokeDasharray="55 42"
                        />
                      </g>
                      <text
                        x="0"
                        y="75"
                        textAnchor="middle"
                        fill="#f8fafc"
                        fontSize={s.code === 'HQ' ? '260' : '210'}
                        fontWeight="bold"
                        fontFamily="Outfit, sans-serif"
                      >
                        {s.code}
                      </text>
                    </g>
                  );
                })}

                {/* Live Allied & Enemy Units */}
                {c.blips.map((b, i) => (
                  <circle
                    key={i}
                    cx={b.x}
                    cy={b.z}
                    r={b.kind === 'jet' ? 120 : b.kind === 'car' ? 92 : 66}
                    fill={b.faction === 'ally' ? '#60a5fa' : '#f87171'}
                  />
                ))}
              </>
            )}

            {/* Player Arrow */}
            <g transform={`translate(${c.posX}, ${c.posZ}) rotate(${headingDeg})`}>
              <polygon points="0,-290 210,220 0,105 -210,220" fill="#fef08a" stroke="#09111c" strokeWidth="48" />
            </g>
          </svg>
        </div>
      )}

      {/* Live War Thunder Kill Feed (beneath radar) */}
      {!c.exploreMode && c.killFeed.length > 0 && (
        <div
          className="hidden sm:flex flex-col items-end gap-0.5 absolute right-3 font-mono-num text-[10px]"
          style={{
            top: 'calc(max(10px, env(safe-area-inset-top)) + 150px)',
            right: 'max(10px, env(safe-area-inset-right))',
          }}
        >
          {c.killFeed.map((kf) => (
            <div
              key={kf.id}
              className={`px-2 py-0.5 rounded ${
                kf.isPlayer
                  ? 'text-amber-200 bg-amber-950/75'
                  : kf.faction === 'ally'
                    ? 'text-sky-200 bg-slate-950/70'
                    : 'text-red-300 bg-red-950/70'
              }`}
            >
              {kf.text}
            </div>
          ))}
        </div>
      )}

      {/* Touch-only Compact Bottom-Center Telemetry Pill (keeps iPhone 17 landscape & portrait 100% clear of thumbsticks) */}
      {isTouch ? (
        <div
          className="absolute left-1/2 -translate-x-1/2 [@media(max-height:520px)]:bottom-[max(12px,env(safe-area-inset-bottom))] [@media(max-height:520px)]:max-w-[calc(100vw-308px)] [@media(max-height:520px)]:flex-nowrap [@media(max-height:520px)]:overflow-x-auto bottom-[calc(max(14px,env(safe-area-inset-bottom))+168px)] max-w-[calc(100vw-20px)] rounded-xl border border-white/15 px-2.5 sm:px-3 py-1 sm:py-1.5 flex flex-wrap justify-center items-center gap-x-2 gap-y-0.5 text-[10px] font-mono-num whitespace-nowrap shadow-lg"
          style={{ background: 'rgba(10, 18, 28, 0.82)' }}
        >
          <span className="font-semibold text-white">
            {isAir ? `${t.airspeedKts}kt` : c.mode === 'car' ? `${c.vehicleSpeedKph}km/h` : c.exploreMode ? `${c.discoveredCount}✓` : `${c.kills} KO`}
          </span>
          {isAir && (
            <>
              <span className="text-white/20">|</span>
              <span className="text-sky-200">{t.altitudeFt}ft</span>
              <span className="text-white/20">|</span>
              <span className="text-slate-300">{Math.round(t.throttle * 100)}%</span>
              <span className="text-white/20">|</span>
              <button
                type="button"
                onClick={onToggleAutopilot}
                className={`pointer-events-auto cursor-pointer px-1.5 py-0.5 rounded border text-[9px] font-semibold transition-colors ${
                  t.autopilot
                    ? 'border-emerald-400 text-emerald-100 bg-emerald-500/30'
                    : 'border-white/20 text-slate-200 bg-white/5'
                }`}
              >
                AP {t.autopilot ? 'ON' : 'OFF'}
              </button>
            </>
          )}
          {(!c.exploreMode || Boolean(commercial)) && (isAir || c.mode === 'car') && (
            <>
              <span className="text-white/20">|</span>
              <span
                className={
                  (isAir ? c.planeFuel : c.tankFuel) > 35
                    ? 'text-cyan-300'
                    : (isAir ? c.planeFuel : c.tankFuel) > 15
                      ? 'text-amber-300'
                      : 'text-red-400 animate-pulse font-bold'
                }
              >
                F {isAir ? c.planeFuel : c.tankFuel}%
              </span>
            </>
          )}
          {!c.exploreMode && (
            <>
              <span className="text-white/20">|</span>
              <div className="flex items-center gap-1.5">
                <span className={hpPct > 45 ? 'text-emerald-300 font-semibold' : hpPct > 20 ? 'text-amber-300 font-semibold' : 'text-red-400 font-semibold'}>
                  {c.playerHp}/{c.playerMaxHp}
                </span>
                <div className="w-10 h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className={`h-full ${hpPct > 45 ? 'bg-emerald-400' : hpPct > 20 ? 'bg-amber-400' : 'bg-red-500'}`}
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
              </div>
              <span className="text-white/20">|</span>
              <span className="text-slate-200">
                {c.reloading ? 'RLD…' : `${c.ammo}/${c.maxAmmo}`}
              </span>
            </>
          )}
        </div>
      ) : (
      <>
      {/* Bottom-Left Mode Telemetry + Armor/Health Bar */}
      <div
        className="absolute bottom-14 sm:bottom-24 left-2.5 sm:left-4 max-w-[calc(50%-14px)] sm:max-w-none rounded-lg border border-white/15 px-2 sm:px-3.5 py-1.5 sm:py-2.5 flex items-end gap-2 sm:gap-4 overflow-hidden"
        style={{ background: 'rgba(10, 18, 28, 0.8)' }}
      >
        <div>
          <div className="text-[10px] text-slate-400">
            {isAir ? 'Airspeed' : c.mode === 'car' ? 'Vehicle Speed' : c.exploreMode ? 'Explorer' : 'Infantry'}
          </div>
          <div className="font-mono-num text-xl font-semibold text-white leading-tight">
            {isAir ? t.airspeedKts : c.mode === 'car' ? c.vehicleSpeedKph : c.exploreMode ? `${c.discoveredCount}` : `${c.kills}`}
            <span className="text-[11px] font-normal text-slate-400 ml-1">
              {isAir ? 'kts' : c.mode === 'car' ? 'km/h' : c.exploreMode ? 'found' : 'kills'}
            </span>
          </div>
          {!c.exploreMode && (
            <>
              <div className="font-mono-num text-[10px] text-sky-300">
                HP {c.playerHp}/{c.playerMaxHp} · {c.kills} KO
              </div>
              <div className="mt-1 h-1.5 w-24 rounded-full bg-white/15 overflow-hidden">
                <div
                  className={`h-full ${hpPct > 45 ? 'bg-emerald-400' : hpPct > 20 ? 'bg-amber-400' : 'bg-red-500'}`}
                  style={{ width: `${hpPct}%` }}
                />
              </div>
            </>
          )}
          {!c.exploreMode && c.mode !== 'foot' && (
            <div className="flex items-center gap-1.5 mt-1.5 font-mono-num text-[8px] text-slate-300">
              {(
                [
                  ['HUL', c.modules.hull],
                  ['TUR', c.modules.turret],
                  ['ENG', c.modules.engine],
                  ['TRK', c.modules.tracks],
                  ['CRW', c.modules.crew],
                ] as const
              ).map(([lbl, val]) => (
                <span
                  key={lbl}
                  className={
                    val > 60
                      ? 'text-emerald-300'
                      : val > 30
                        ? 'text-amber-300'
                        : 'text-red-400'
                  }
                >
                  {lbl}
                </span>
              ))}
            </div>
          )}
        </div>

        {!c.exploreMode && onUseBandage && (
          <>
            <div className="h-10 w-px bg-white/10" />
            <button
              type="button"
              onClick={onUseBandage}
              disabled={bandages <= 0 || c.playerHp >= c.playerMaxHp}
              className={`pointer-events-auto flex flex-col items-center justify-center rounded-md border px-2 py-1 text-[10px] font-mono-num transition-colors ${
                bandages > 0 && c.playerHp < c.playerMaxHp
                  ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/35 cursor-pointer'
                  : 'border-white/10 bg-white/5 text-slate-400 cursor-not-allowed opacity-70'
              }`}
              title="Use Bandage (B) — Restore +40% HP"
            >
              <span className="font-bold text-xs leading-none">+ {bandages}</span>
              <span className="text-[9px] text-slate-300 mt-0.5">Heal (B)</span>
            </button>
          </>
        )}

        {isAir && (
          <>
            <div className="h-10 w-px bg-white/10" />
            <div className="w-16">
              <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                <span>Thr</span>
                <span className="font-mono-num text-slate-200">{Math.round(t.throttle * 100)}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                <div className="h-full bg-sky-400" style={{ width: `${Math.round(t.throttle * 100)}%` }} />
              </div>
              <div className="font-mono-num text-[10px] text-slate-400 mt-1">
                {spec.hasRetractableGear ? (t.gearDown ? 'GEAR DN' : 'GEAR UP') : 'FIXED'}
              </div>
            </div>
          </>
        )}

        {(!c.exploreMode || Boolean(commercial)) && (isAir || c.mode === 'car') && (() => {
          const fuelVal = isAir ? c.planeFuel : c.tankFuel;
          const low = fuelVal <= 20;
          const barCls = fuelVal > 35 ? 'bg-cyan-400' : fuelVal > 15 ? 'bg-amber-400' : 'bg-red-500 animate-pulse';
          const txtCls = fuelVal > 35 ? 'text-cyan-200' : fuelVal > 15 ? 'text-amber-300' : 'text-red-400 animate-pulse';
          return (
            <>
              <div className="h-10 w-px bg-white/10" />
              <div className="w-16">
                <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                  <span>Fuel</span>
                  <span className={`font-mono-num font-semibold ${txtCls}`}>{fuelVal}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                  <div className={`h-full transition-all ${barCls}`} style={{ width: `${fuelVal}%` }} />
                </div>
                <div className={`font-mono-num text-[9px] mt-1 ${low ? 'text-red-300 font-semibold' : 'text-slate-400'}`}>
                  {fuelVal <= 0 ? 'EMPTY' : low ? 'LOW FUEL' : 'FUEL OK'}
                </div>
              </div>
            </>
          );
        })()}
      </div>

      {/* Subtle Foot-Mode Controls Hint (no-drag mouselook) */}
      {c.mode === 'foot' && (
        <div className="hidden sm:block absolute bottom-20 left-1/2 -translate-x-1/2 text-[11px] font-medium text-slate-200/80 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] whitespace-nowrap">
          Move mouse to look · L-Click fire · R-Click ADS · R reload · L Take Off · 1 Air · 2 Tank
        </div>
      )}

      {/* Bottom-Right Weapons, Ammo, Gear Rank, Missile/RPG & Altitude */}
      <div
        className="absolute bottom-14 sm:bottom-24 right-2.5 sm:right-4 max-w-[calc(50%-14px)] sm:max-w-none rounded-lg border border-white/15 px-2 sm:px-3.5 py-1.5 sm:py-2.5 flex items-end gap-2 sm:gap-4 overflow-hidden"
        style={{ background: 'rgba(10, 18, 28, 0.8)' }}
      >
        {commercial ? (
          <div className="flex flex-col gap-1 text-[11px] font-mono-num">
            <span className="text-sky-300 font-semibold text-[10px]">
              {commercial.continentName ? `${commercial.continentName} · ` : 'COMMERCIAL · '}
              {commercial.planeName}
            </span>
            <span className="text-slate-200 text-[10px]">
              Airports <strong className="text-white">{commercial.visitedIds.length}/{AIRPORTS.length}</strong> · Flights{' '}
              <strong className="text-white">{commercial.flightsCompleted}</strong> · Pay{' '}
              <strong className="text-emerald-300">+{commercial.payout} CR</strong>
            </span>
            {isAir && (
              <button
                type="button"
                onClick={onToggleAutopilot}
                className={`pointer-events-auto cursor-pointer px-2 py-0.5 rounded border text-[9px] font-semibold w-fit transition-colors ${
                  t.autopilot
                    ? 'border-sky-400 text-sky-100 bg-sky-500/30 shadow-[0_0_10px_rgba(56,189,248,0.28)]'
                    : 'border-white/20 text-slate-200 bg-white/5 hover:bg-white/10'
                }`}
              >
                {t.autopilot ? 'AUTOPILOT ON (P)' : 'AUTOPILOT (P)'}
              </button>
            )}
          </div>
        ) : c.exploreMode ? (
          <div className="flex flex-col gap-1 text-[11px] font-mono-num">
            <span className="text-emerald-300 font-semibold text-[10px]">
              {c.mode === 'air' ? 'FREE FLIGHT' : c.mode === 'car' ? 'GROUND ROVER' : 'ON FOOT'}
            </span>
            <span className="text-slate-200 text-[10px]">
              Discovered <strong className="text-white">{c.discoveredCount}</strong>/{c.exploreLandmarks.length}
            </span>
            {isAir && (
              <button
                type="button"
                onClick={onToggleAutopilot}
                className={`pointer-events-auto cursor-pointer px-2 py-0.5 rounded border text-[9px] font-semibold w-fit transition-colors ${
                  t.autopilot
                    ? 'border-emerald-400 text-emerald-100 bg-emerald-500/30 shadow-[0_0_10px_rgba(16,185,129,0.28)]'
                    : 'border-white/20 text-slate-200 bg-white/5 hover:bg-white/10'
                }`}
              >
                {t.autopilot ? 'AUTOPILOT ON (P)' : 'AUTOPILOT (P)'}
              </button>
            )}
          </div>
        ) : (
        <div className="flex flex-col gap-1 text-[11px] font-mono-num">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sky-300 font-semibold text-[10px]">{c.gearName}</span>
            <span className="text-slate-400 text-[10px]">Bases {c.basesHeld}/{c.totalBases}</span>
          </div>
          {c.gearPerks.length > 0 && (
            <div className="text-[9px] text-amber-200/85 truncate max-w-[190px]">
              {c.gearPerks.join(' · ')}
            </div>
          )}
          <div className="flex items-center gap-2">
            <span className="text-slate-200">
              {c.reloading ? (
                <span className="text-amber-300 font-semibold">RELOADING…</span>
              ) : (
                <>
                  {isAir ? 'CANNON' : c.mode === 'car' ? 'AUTOCAN' : 'FPS'}{' '}
                  <strong className="text-white">{c.ammo}</strong>/{c.maxAmmo}
                </>
              )}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className={c.missileReady ? 'text-amber-300 font-semibold' : 'text-slate-400'}>
              {isAir ? 'MISSILE (V)' : c.mode === 'car' ? 'SHELL (V)' : 'RPG (V)'}{' '}
              {c.missileReady ? 'RDY' : `${Math.round((1 - c.missileCooldownPct) * 100)}%`}
            </span>
            {isAir && (
              <button
                type="button"
                onClick={onToggleAutopilot}
                className={`pointer-events-auto cursor-pointer px-2 py-0.5 rounded border text-[9px] font-semibold transition-colors ${
                  t.autopilot
                    ? 'border-sky-400 text-sky-100 bg-sky-500/30 shadow-[0_0_10px_rgba(56,189,248,0.28)]'
                    : 'border-white/20 text-slate-200 bg-white/5 hover:bg-white/10'
                }`}
              >
                {t.autopilot ? 'AUTOPILOT ON (P)' : 'AUTOPILOT (P)'}
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {onDeployFlares && (
              <button
                type="button"
                onClick={onDeployFlares}
                disabled={!c.flaresReady}
                className={`pointer-events-auto px-2 py-0.5 rounded border text-[9px] font-semibold transition-colors ${
                  c.flaresReady
                    ? 'border-amber-400/70 text-amber-200 bg-amber-500/15 hover:bg-amber-500/25 cursor-pointer'
                    : 'border-white/10 text-slate-500 cursor-not-allowed'
                }`}
              >
                {c.flaresReady ? 'FLARES (X)' : `FLARE ${Math.round((1 - c.flareCooldownPct) * 100)}%`}
              </button>
            )}
            {onSetWingmanOrder && (
              <div className="flex items-center gap-0.5 pointer-events-auto">
                {(
                  [
                    { id: 'follow', label: '4 FLW' },
                    { id: 'attack', label: '5 ATK' },
                    { id: 'defend', label: '6 DEF' },
                  ] as const
                ).map((ord) => (
                  <button
                    key={ord.id}
                    type="button"
                    onClick={() => onSetWingmanOrder(ord.id)}
                    className={`px-1.5 py-0.5 rounded border text-[9px] font-semibold cursor-pointer transition-colors ${
                      c.wingmanOrder === ord.id
                        ? 'border-sky-400 text-sky-100 bg-sky-500/25'
                        : 'border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    {ord.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        )}

        {isAir && (
          <>
            <div className="h-10 w-px bg-white/10" />
            <div className="text-right">
              <div className="text-[10px] text-slate-400">Altitude</div>
              <div className="font-mono-num text-xl font-semibold text-white leading-tight">
                {t.altitudeFt.toLocaleString()}
                <span className="text-[11px] font-normal text-slate-400 ml-1">ft</span>
              </div>
              <div className="font-mono-num text-[10px] text-slate-400">
                FLAP {t.flaps * 15}° · {t.nearestAirportIcao}
              </div>
            </div>
          </>
        )}
      </div>
      </>
      )}
    </div>
  );
}
