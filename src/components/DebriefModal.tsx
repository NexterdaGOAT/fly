import { Award, Globe, Home, RotateCcw, Trophy } from 'lucide-react';
import type { RankInfo } from '../sim/progression';

export interface DebriefSummary {
  result: 'victory' | 'defeat';
  continentName: string;
  durationSec: number;
  kills: number;
  airKills: number;
  carKills: number;
  footKills: number;
  shotsFired: number;
  shotsHit: number;
  bestStreak: number;
  basesHeld: number;
  totalBases: number;
  creditsEarned: number;
  xpEarned: number;
  newMedals: string[];
  bossAceDefeated: boolean;
  bossCallsign: string;
  hasNextTheater: boolean;
  bestTimeSec?: number | null;
  isNewBestTime?: boolean;
  chapterLabel?: string;
  operationName?: string;
  victoryReport?: string;
}

interface DebriefModalProps {
  summary: DebriefSummary;
  rank: RankInfo;
  onNextTheater: () => void;
  onRetry: () => void;
  onOpenHangar: () => void;
  onMainMenu: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(Math.max(0, sec) / 60);
  const s = Math.floor(Math.max(0, sec) % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function DebriefModal({
  summary,
  rank,
  onNextTheater,
  onRetry,
  onOpenHangar,
  onMainMenu,
}: DebriefModalProps) {
  const isVictory = summary.result === 'victory';
  const accuracy =
    summary.shotsFired > 0
      ? Math.min(100, Math.round((summary.shotsHit / summary.shotsFired) * 100))
      : 0;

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
      aria-label="Sortie Debrief"
    >
      <div className="w-full max-w-xl rounded-xl border border-white/15 bg-[#0b1422] shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
        <div
          className={`px-4 sm:px-6 py-3.5 sm:py-5 border-b border-white/10 ${
            isVictory ? 'bg-emerald-950/45' : 'bg-red-950/45'
          }`}
        >
          <div className="text-[11px] sm:text-xs font-medium text-slate-300 truncate">
            {summary.chapterLabel ? `${summary.chapterLabel} · ` : ''}
            {summary.operationName ? `${summary.operationName} · ` : 'After-Action Debrief · '}
            {summary.continentName}
          </div>
          <div className="flex items-center justify-between gap-3 mt-1">
            <h2
              className={`font-display text-2xl sm:text-3xl font-bold leading-tight ${
                isVictory ? 'text-emerald-300' : 'text-red-300'
              }`}
            >
              {isVictory ? 'Theater Liberated' : 'Sortie Lost'}
            </h2>
            <div className="text-right shrink-0">
              <div className="font-mono-num text-sm text-slate-200">
                {formatDuration(summary.durationSec)}
              </div>
              {isVictory && (summary.isNewBestTime || typeof summary.bestTimeSec === 'number') && (
                <div className={`font-mono-num text-[10px] ${summary.isNewBestTime ? 'text-amber-300 font-semibold' : 'text-slate-400'}`}>
                  {summary.isNewBestTime ? 'NEW BEST' : `BEST ${formatDuration(summary.bestTimeSec!)}`}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-6 flex flex-col gap-4 sm:gap-5 overflow-y-auto">
          {isVictory && summary.victoryReport && (
            <p className="text-sm text-emerald-100/95 leading-relaxed pb-3 border-b border-white/10">
              {summary.victoryReport}
            </p>
          )}
          {/* Core metrics strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="p-3 rounded-lg bg-white/5">
              <div className="text-[11px] text-slate-400">Eliminations</div>
              <div className="font-mono-num text-xl font-bold text-slate-100 mt-0.5">{summary.kills}</div>
            </div>
            <div className="p-3 rounded-lg bg-white/5">
              <div className="text-[11px] text-slate-400">Accuracy</div>
              <div className="font-mono-num text-xl font-bold text-sky-300 mt-0.5">{accuracy}%</div>
            </div>
            <div className="p-3 rounded-lg bg-white/5">
              <div className="text-[11px] text-slate-400">Best Streak</div>
              <div className="font-mono-num text-xl font-bold text-amber-300 mt-0.5">{summary.bestStreak}</div>
            </div>
            <div className="p-3 rounded-lg bg-white/5">
              <div className="text-[11px] text-slate-400">Bases Held</div>
              <div className="font-mono-num text-xl font-bold text-emerald-300 mt-0.5">
                {summary.basesHeld}/{summary.totalBases}
              </div>
            </div>
          </div>

          {/* Breakdown row */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 py-2.5 border-y border-white/10">
            <span>
              Air <strong className="font-mono-num text-slate-100">{summary.airKills}</strong> · Armor{' '}
              <strong className="font-mono-num text-slate-100">{summary.carKills}</strong> · Foot{' '}
              <strong className="font-mono-num text-slate-100">{summary.footKills}</strong>
            </span>
            <span className={summary.bossAceDefeated ? 'text-amber-300 font-semibold' : 'text-slate-400'}>
              {summary.bossCallsign}: {summary.bossAceDefeated ? 'Downed' : 'Active'}
            </span>
          </div>

          {/* Rank & Rewards */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-100">
                Lv.{rank.level} {rank.title}
              </span>
              <span className="font-mono-num text-amber-300">
                +{summary.creditsEarned} CR · +{summary.xpEarned} XP
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-sky-400 transition-all duration-700"
                style={{ width: `${rank.pct}%` }}
              />
            </div>
            <div className="text-[11px] text-slate-400 font-mono-num">
              {rank.xpIntoLevel} / {rank.xpForNextLevel} XP to next rank
            </div>
          </div>

          {summary.newMedals.length > 0 && (
            <div className="flex flex-col gap-1.5 pt-2 border-t border-white/10">
              <div className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                <Trophy className="w-4 h-4" />
                Achievements Unlocked
              </div>
              <div className="text-xs text-slate-200">{summary.newMedals.join(' · ')}</div>
            </div>
          )}

          {/* Actions */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2">
            {isVictory && summary.hasNextTheater ? (
              <button
                type="button"
                onClick={onNextTheater}
                className="col-span-2 sm:col-span-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm cursor-pointer transition-colors"
              >
                <Globe className="w-4 h-4" />
                Next Theater
              </button>
            ) : (
              <button
                type="button"
                onClick={onRetry}
                className="col-span-2 sm:col-span-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                Retry Sortie
              </button>
            )}
            <button
              type="button"
              onClick={onOpenHangar}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 font-medium text-sm cursor-pointer transition-colors"
            >
              <Award className="w-4 h-4" />
              Hangar
            </button>
            <button
              type="button"
              onClick={onMainMenu}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-slate-100 font-medium text-sm cursor-pointer transition-colors"
            >
              <Home className="w-4 h-4" />
              Menu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
