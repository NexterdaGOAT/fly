import { useState } from 'react';
import { Award, CheckCircle2, Lock, X } from 'lucide-react';
import { CONTINENTS } from '../sim/continents';
import { MEDAL_DEFS, getRankInfo, type CareerStats } from '../sim/progression';

interface AchievementsModalProps {
  career: CareerStats;
  conqueredCount: number;
  bestTimesSec?: Partial<Record<string, number>>;
  onClose: () => void;
}

type FilterMode = 'all' | 'unlocked' | 'locked';

function getMedalProgress(id: string, c: CareerStats): { current: number; target: number } | null {
  switch (id) {
    case 'first_blood':
      return { current: Math.min(1, c.totalKills), target: 1 };
    case 'top_gun':
      return { current: Math.min(10, c.airKills), target: 10 };
    case 'road_warrior':
      return { current: Math.min(8, c.carKills), target: 8 };
    case 'boots_ground':
      return { current: Math.min(8, c.footKills), target: 8 };
    case 'base_breaker':
      return { current: Math.min(5, c.totalBasesCaptured), target: 5 };
    case 'streak_5':
      return { current: Math.min(5, c.bestStreak), target: 5 };
    case 'boss_hunter':
      return { current: Math.min(3, c.bossKills), target: 3 };
    case 'liberator':
      return { current: Math.min(1, c.totalWins), target: 1 };
    case 'mission_pro':
      return { current: Math.min(5, c.missionsCompleted), target: 5 };
    case 'world_conqueror':
      return { current: Math.min(1, c.worldSweeps), target: 1 };
    case 'veteran_100':
      return { current: Math.min(100, c.totalKills), target: 100 };
    default:
      return null;
  }
}

function formatBestTime(sec: number): string {
  const m = Math.floor(Math.max(0, sec) / 60);
  const s = Math.floor(Math.max(0, sec) % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function AchievementsModal({ career, conqueredCount, bestTimesSec, onClose }: AchievementsModalProps) {
  const [filter, setFilter] = useState<FilterMode>('all');
  const rank = getRankInfo(career.xp);
  const unlockedSet = new Set(career.medals);
  const recordedTheaters = bestTimesSec
    ? CONTINENTS.filter((c) => typeof bestTimesSec[c.id] === 'number' && Number.isFinite(bestTimesSec[c.id]!))
    : [];

  const visibleMedals = MEDAL_DEFS.filter((m) => {
    const unlocked = unlockedSet.has(m.id);
    if (filter === 'unlocked') return unlocked;
    if (filter === 'locked') return !unlocked;
    return true;
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{
        background: 'rgba(2, 6, 23, 0.86)',
        paddingTop: 'max(10px, env(safe-area-inset-top))',
        paddingBottom: 'max(10px, env(safe-area-inset-bottom))',
        paddingLeft: 'max(10px, env(safe-area-inset-left))',
        paddingRight: 'max(10px, env(safe-area-inset-right))',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Career and Achievements"
    >
      <div className="w-full max-w-3xl rounded-xl border border-white/15 bg-[#0b1422] shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
        <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-100 flex items-center gap-2">
              <Award className="w-5 h-5 text-amber-300 shrink-0" />
              <span className="truncate">Career & Achievements</span>
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 truncate">
              Lv.{rank.level} {rank.title} · {career.medals.length}/{MEDAL_DEFS.length} Medals · {conqueredCount}/7 Continents
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            aria-label="Close achievements"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto flex flex-col gap-4 sm:gap-5">
          {/* Career Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
            {[
              ['Total Kills', career.totalKills, 'text-slate-100'],
              ['Air / Armor / Foot', `${career.airKills}/${career.carKills}/${career.footKills}`, 'text-sky-300'],
              ['Bases Captured', career.totalBasesCaptured, 'text-emerald-300'],
              ['Best Streak', career.bestStreak, 'text-amber-300'],
              ['World Sweeps', career.worldSweeps, 'text-slate-100'],
            ].map(([label, val, color]) => (
              <div key={String(label)} className="p-3 rounded-lg bg-white/5">
                <div className="text-[11px] text-slate-400">{label}</div>
                <div className={`font-mono-num text-base font-bold mt-0.5 ${color}`}>{val}</div>
              </div>
            ))}
          </div>

          {recordedTheaters.length > 0 && (
            <div className="pt-1 pb-2 border-b border-white/10">
              <div className="text-[11px] font-medium text-slate-400 mb-2">Best Theater Times</div>
              <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs">
                {recordedTheaters.map((cont) => (
                  <span key={cont.id} className="text-slate-300">
                    {cont.name}{' '}
                    <strong className="font-mono-num text-emerald-300 ml-1">
                      {formatBestTime(bestTimesSec![cont.id]!)}
                    </strong>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Filter Tabs */}
          <div className="flex items-center justify-between gap-2 overflow-x-auto">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-white/5 shrink-0">
              {(
                [
                  { id: 'all', label: `All (${MEDAL_DEFS.length})` },
                  { id: 'unlocked', label: `Unlocked (${career.medals.length})` },
                  { id: 'locked', label: `Locked (${Math.max(0, MEDAL_DEFS.length - career.medals.length)})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilter(t.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                    filter === t.id ? 'bg-sky-500/25 text-sky-100' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Medals Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {visibleMedals.map((medal) => {
              const unlocked = unlockedSet.has(medal.id);
              const prog = getMedalProgress(medal.id, career);
              const pct = prog ? Math.round((prog.current / Math.max(1, prog.target)) * 100) : unlocked ? 100 : 0;
              return (
                <div
                  key={medal.id}
                  className={`p-4 rounded-lg border flex flex-col gap-2 ${
                    unlocked
                      ? 'border-amber-400/35 bg-amber-500/8'
                      : 'border-white/10 bg-white/4'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className={`font-display text-sm font-bold ${unlocked ? 'text-amber-200' : 'text-slate-200'}`}>
                        {medal.name}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">{medal.desc}</div>
                    </div>
                    {unlocked ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                    )}
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden mt-1">
                    <div
                      className={`h-full transition-all ${unlocked ? 'bg-amber-400' : 'bg-sky-400/75'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-400">
                    <span>
                      {unlocked
                        ? 'Earned'
                        : prog
                          ? `${prog.current} / ${prog.target}`
                          : 'In Battle'}
                    </span>
                    <span>
                      +{medal.rewardCredits} CR · +{medal.rewardXp} XP
                    </span>
                  </div>
                </div>
              );
            })}
            {visibleMedals.length === 0 && (
              <div className="sm:col-span-2 text-center py-8 text-xs text-slate-400">
                No medals in this filter yet.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
