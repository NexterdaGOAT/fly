import { useMemo } from 'react';
import { AIRCRAFT_SPECS, type AircraftId, type FlightTelemetry } from '../sim/types';
import type { CombatTelemetry } from '../sim/combatTypes';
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
  onToggleAutopilot: () => void;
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
  onToggleAutopilot,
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
  const allyPct = Math.max(0, Math.min(100, (c.allyScore / Math.max(1, c.allyMaxScore)) * 100));
  const enemyPct = Math.max(0, Math.min(100, (c.enemyScore / Math.max(1, c.enemyMaxScore)) * 100));

  return (
    <div className="pointer-events-none fixed inset-0 z-10 text-slate-100">
      {/* Screen-Space Enemy Target Brackets & Lock-On Reticles */}
      {c.targets.map((tgt) => (
        <div
          key={tgt.id}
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
                {tgt.isBoss ? `ACE ${tgt.distM}m` : `LOCK ${tgt.distM}m`}
              </div>
            )}
            <div className={`w-1 h-1 ${tgt.isBoss ? 'bg-amber-300' : 'bg-red-400'}`} />
          </div>
          <div className="mt-0.5 w-full h-0.5 bg-black/60 overflow-hidden">
            <div className={`h-full ${tgt.isBoss ? 'bg-amber-300' : 'bg-red-400'}`} style={{ width: `${tgt.hpPct}%` }} />
          </div>
          {!tgt.locked && !tgt.isBoss && (
            <div className="text-center font-mono-num text-[8px] text-red-200/90 mt-0.5">
              {tgt.kind === 'jet' ? 'JET' : tgt.kind === 'car' ? 'CAR' : 'INF'} {tgt.distM}m
            </div>
          )}
        </div>
      ))}

      {/* Top-Center Nation Battle Score & Sector Status + Compass */}
      <div
        className="absolute left-1/2 -translate-x-1/2 flex flex-col items-center gap-1"
        style={{ top: 'max(10px, env(safe-area-inset-top))' }}
      >
        {/* Allies vs Enemy Nation Tickets & Sectors A/B/C */}
        <div
          className="flex items-center gap-2 sm:gap-3 px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-lg border border-white/15"
          style={{ background: 'rgba(10, 18, 28, 0.8)' }}
        >
          <div className="flex items-center gap-1.5 sm:gap-2 w-16 sm:w-28">
            <span className="font-mono-num text-[11px] sm:text-xs font-semibold text-sky-300 w-7 sm:w-8">{c.allyScore}</span>
            <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden flex justify-end">
              <div className="h-full bg-sky-400" style={{ width: `${allyPct}%` }} />
            </div>
          </div>

          <div className="flex items-center gap-1">
            {c.sectors.map((s) => (
              <div
                key={s.id}
                className={`w-5 h-5 sm:w-6 sm:h-6 rounded flex items-center justify-center font-display font-bold text-[10px] sm:text-xs border ${
                  s.owner === 'ally'
                    ? 'border-sky-400 bg-sky-500/25 text-sky-200'
                    : s.owner === 'enemy'
                      ? 'border-red-400 bg-red-500/25 text-red-200'
                      : 'border-amber-400/70 bg-amber-500/15 text-amber-200'
                }`}
              >
                {s.code}
              </div>
            ))}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 w-16 sm:w-28">
            <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div className="h-full bg-red-500" style={{ width: `${enemyPct}%` }} />
            </div>
            <span className="font-mono-num text-[11px] sm:text-xs font-semibold text-red-300 w-7 sm:w-8 text-right">{c.enemyScore}</span>
          </div>
        </div>

        {/* Compact Compass Ribbon */}
        <div
          className="relative h-7 w-[min(360px,78vw)] overflow-hidden rounded border border-white/10"
          style={{ background: 'rgba(10, 18, 28, 0.68)' }}
        >
          <div className="absolute left-1/2 top-0 bottom-0 w-px bg-sky-400/90 -translate-x-1/2 z-10" />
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
        {c.hitMarkerTimer > 0 && (
          <svg width="34" height="34" viewBox="0 0 34 34" className="absolute">
            <line x1="6" y1="6" x2="12" y2="12" stroke="#fbbf24" strokeWidth="2.4" />
            <line x1="28" y1="6" x2="22" y2="12" stroke="#fbbf24" strokeWidth="2.4" />
            <line x1="6" y1="28" x2="12" y2="22" stroke="#fbbf24" strokeWidth="2.4" />
            <line x1="28" y1="28" x2="22" y2="22" stroke="#fbbf24" strokeWidth="2.4" />
          </svg>
        )}
      </div>

      {/* Live Battle Event / Stall Toasts & Active Military Base Capture Bar */}
      <div className="absolute top-24 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
        {c.activeBase && (
          <div
            className="w-72 rounded-lg border border-white/20 px-3.5 py-2 shadow-xl"
            style={{ background: 'rgba(10, 18, 28, 0.88)' }}
          >
            <div className="flex items-center justify-between text-[11px] font-medium">
              <span className="text-white font-display">
                Base {c.activeBase.code} · {c.activeBase.name}
              </span>
              <span
                className={
                  c.activeBase.owner === 'ally'
                    ? 'text-sky-300'
                    : c.activeBase.owner === 'enemy'
                      ? 'text-red-300'
                      : 'text-amber-300'
                }
              >
                {c.activeBase.inRepairZone
                  ? 'Repairing'
                  : c.activeBase.owner === 'enemy'
                    ? 'Enemy Held'
                    : 'Capturing…'}
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full rounded-full bg-white/15 overflow-hidden relative">
              <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/40 z-10" />
              <div
                className={`h-full transition-all duration-100 ${
                  c.activeBase.progress >= 0 ? 'bg-sky-400' : 'bg-red-500'
                }`}
                style={{
                  width: `${Math.abs(c.activeBase.progress) * 50}%`,
                  marginLeft: c.activeBase.progress >= 0 ? '50%' : `${50 - Math.abs(c.activeBase.progress) * 50}%`,
                }}
              />
            </div>
            <div className="text-[10px] text-amber-200/90 mt-1 text-center">
              {c.activeBase.owner === 'ally' ? 'Resupply & Gear Online' : `Unlocks: ${c.activeBase.reward}`}
            </div>
            {c.activeBase.owner !== 'ally' && (
              <div className="grid grid-cols-3 gap-1 mt-1.5 font-mono-num text-[9px] text-center">
                <div className={`rounded px-1 py-0.5 border ${c.activeBase.raidAirDone ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200' : 'border-white/15 text-slate-400'}`}>
                  {c.activeBase.raidAirDone ? '✓' : '1.'} AIR
                </div>
                <div className={`rounded px-1 py-0.5 border ${c.activeBase.raidCarDone ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200' : 'border-white/15 text-slate-400'}`}>
                  {c.activeBase.raidCarDone ? '✓' : '2.'} CAR
                </div>
                <div className={`rounded px-1 py-0.5 border ${c.activeBase.raidFootDone ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200' : 'border-white/15 text-slate-400'}`}>
                  {c.activeBase.raidFootDone ? '✓' : '3.'} FOOT
                </div>
              </div>
            )}
          </div>
        )}
        {c.exploreMode && (
          <div
            className="px-3.5 py-1 rounded border border-emerald-400/70 text-emerald-200 font-display font-semibold text-xs"
            style={{ background: 'rgba(6, 78, 59, 0.85)' }}
          >
            Explore Mode{c.nearestLandmark ? ` · ${c.nearestLandmark}` : ''}
          </div>
        )}
        {c.comboLabel && (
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

      {/* Compact Active Contract Tracker (top-left beneath nav bar) */}
      {topMission && (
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
      )}

      {/* Top-Right Tactical Battlefield Radar Map */}
      {mapVisible && (
        <div
          className="absolute w-24 h-24 sm:w-36 sm:h-36 rounded-lg border border-white/15 overflow-hidden p-1 sm:p-1.5"
          style={{
            background: 'rgba(10, 18, 28, 0.8)',
            top: 'max(10px, env(safe-area-inset-top))',
            right: 'max(10px, env(safe-area-inset-right))',
          }}
        >
          <svg viewBox="-2600 -2600 5200 5200" className="w-full h-full">
            <rect x="-2600" y="-2600" width="5200" height="5200" fill="#0f1d2e" />
            <circle cx="0" cy="-400" r="1800" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="40" />
            <circle cx="0" cy="-400" r="900" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="40" />

            {/* Airport runway mark */}
            {AIRPORTS.slice(0, 1).map((ap) => (
              <rect
                key={ap.id}
                x={ap.x - 45}
                y={ap.z - 520}
                width="90"
                height="1040"
                fill="#475569"
              />
            ))}

            {/* Waypoints when in air */}
            {isAir && waypointsEnabled && (
              <polyline
                points={WAYPOINTS.map((w) => `${w.x},${w.z}`).join(' ')}
                fill="none"
                stroke="#38bdf8"
                strokeWidth="30"
                strokeDasharray="80 60"
                opacity="0.45"
              />
            )}

            {/* Sector Capture Rings */}
            {c.sectors.map((s) => (
              <g key={s.id} transform={`translate(${s.x}, ${s.z})`}>
                <circle
                  r="310"
                  fill={s.owner === 'ally' ? 'rgba(56,189,248,0.16)' : s.owner === 'enemy' ? 'rgba(239,68,68,0.16)' : 'rgba(251,191,36,0.14)'}
                  stroke={s.owner === 'ally' ? '#38bdf8' : s.owner === 'enemy' ? '#ef4444' : '#fbbf24'}
                  strokeWidth="32"
                />
                <text x="0" y="95" textAnchor="middle" fill="#f8fafc" fontSize="290" fontWeight="bold" fontFamily="Outfit, sans-serif">
                  {s.code}
                </text>
              </g>
            ))}

            {/* Live Allied & Enemy Units */}
            {c.blips.map((b, i) => (
              <circle
                key={i}
                cx={b.x}
                cy={b.z}
                r={b.kind === 'jet' ? 88 : b.kind === 'car' ? 68 : 48}
                fill={b.faction === 'ally' ? '#60a5fa' : '#f87171'}
              />
            ))}

            {/* Player Arrow */}
            <g transform={`translate(${c.posX}, ${c.posZ}) rotate(${headingDeg})`}>
              <polygon points="0,-190 135,140 0,65 -135,140" fill="#fef08a" stroke="#09111c" strokeWidth="30" />
            </g>
          </svg>
        </div>
      )}

      {/* Bottom-Left Mode Telemetry + Armor/Health Bar */}
      <div
        className="absolute bottom-44 sm:bottom-24 left-3 sm:left-4 rounded-lg border border-white/15 px-2.5 sm:px-3.5 py-2 sm:py-2.5 flex items-end gap-3 sm:gap-4"
        style={{ background: 'rgba(10, 18, 28, 0.8)' }}
      >
        <div>
          <div className="text-[10px] text-slate-400">
            {isAir ? 'Airspeed' : c.mode === 'car' ? 'Vehicle Speed' : 'Infantry'}
          </div>
          <div className="font-mono-num text-xl font-semibold text-white leading-tight">
            {isAir ? t.airspeedKts : c.mode === 'car' ? c.vehicleSpeedKph : `${c.kills}`}
            <span className="text-[11px] font-normal text-slate-400 ml-1">
              {isAir ? 'kts' : c.mode === 'car' ? 'km/h' : 'kills'}
            </span>
          </div>
          <div className="font-mono-num text-[10px] text-sky-300">
            HP {c.playerHp}/{c.playerMaxHp} · {c.kills} KO
          </div>
          <div className="mt-1 h-1.5 w-24 rounded-full bg-white/15 overflow-hidden">
            <div
              className={`h-full ${hpPct > 45 ? 'bg-emerald-400' : hpPct > 20 ? 'bg-amber-400' : 'bg-red-500'}`}
              style={{ width: `${hpPct}%` }}
            />
          </div>
        </div>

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
      </div>

      {/* Bottom-Right Weapons, Ammo, Gear Rank, Missile/RPG & Altitude */}
      <div
        className="absolute bottom-44 sm:bottom-24 right-3 sm:right-4 rounded-lg border border-white/15 px-2.5 sm:px-3.5 py-2 sm:py-2.5 flex items-end gap-3 sm:gap-4"
        style={{ background: 'rgba(10, 18, 28, 0.8)' }}
      >
        <div className="flex flex-col gap-1 text-[11px] font-mono-num">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sky-300 font-semibold text-[10px]">{c.gearName}</span>
            <span className="text-slate-400 text-[10px]">Bases {c.basesHeld}/3</span>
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
                className={`pointer-events-auto cursor-pointer px-1.5 py-0.5 rounded border text-[9px] ${
                  t.autopilot ? 'border-sky-400 text-sky-200 bg-sky-500/20' : 'border-white/15 text-slate-400'
                }`}
              >
                AP {t.autopilot ? 'ON' : 'OFF'}
              </button>
            )}
          </div>
        </div>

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
    </div>
  );
}
