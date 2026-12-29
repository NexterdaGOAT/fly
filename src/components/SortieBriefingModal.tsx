import { CheckCircle2, Compass, Play, ShieldAlert, Target, X } from 'lucide-react';
import { getBossAceProfile } from '../sim/gameSettings';

interface SortieBriefingModalProps {
  continentId: string;
  continentName: string;
  warTier: number;
  enemyBasesRemaining: number;
  skipFutureBriefings: boolean;
  onToggleSkipBriefings: (skip: boolean) => void;
  onLaunch: () => void;
  onCancel: () => void;
}

export function SortieBriefingModal({
  continentId,
  continentName,
  warTier,
  enemyBasesRemaining,
  skipFutureBriefings,
  onToggleSkipBriefings,
  onLaunch,
  onCancel,
}: SortieBriefingModalProps) {
  const ace = getBossAceProfile(continentId);
  const basesCaptured = Math.max(0, 15 - enemyBasesRemaining);
  const allBasesDone = enemyBasesRemaining <= 0;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ background: 'rgba(2, 6, 23, 0.84)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Sortie Briefing"
    >
      <div className="w-full max-w-xl rounded-xl border border-amber-400/35 bg-[#0b1422] shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">
        <div className="px-6 py-4 border-b border-white/10 flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-amber-300">
              {ace.chapterLabel} · {ace.operationName} · Tier {warTier}
            </div>
            <h2 className="font-display text-2xl font-bold text-slate-100 mt-0.5">
              {continentName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Close briefing"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 flex flex-col gap-4 text-sm overflow-y-auto">
          <p className="text-slate-200 leading-relaxed">{ace.storyHook}</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-white/10 text-xs">
            <div className="flex flex-col gap-1">
              <span className="text-slate-400">Priority Hostile Ace</span>
              <span className="font-display text-base font-bold text-amber-300 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                {ace.callsign}
              </span>
              <span className="text-slate-400">{ace.title} · {ace.squad}</span>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-slate-400">Required Campaign Steps</span>
              <div className="flex items-center gap-2 text-slate-200">
                <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${allBasesDone ? 'text-emerald-400' : 'text-slate-500'}`} />
                <span className="tabular-nums">
                  01. Capture 15 enemy bases ({basesCaptured}/15)
                </span>
              </div>
              <div className="flex items-center gap-2 text-slate-200">
                <Target className={`w-3.5 h-3.5 shrink-0 ${allBasesDone ? 'text-amber-300' : 'text-slate-500'}`} />
                <span>02. Shoot down {ace.callsign}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-400">
                <Compass className="w-3.5 h-3.5 shrink-0 text-sky-300" />
                <span>03. Advance to the next theater</span>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-amber-400/25 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-100 leading-relaxed">
            <strong className="text-amber-300">How to find targets:</strong> {ace.intelObjective} Follow the glowing gold sky beam and on-screen diamond arrow straight to your next objective.
          </div>

          <div className="text-xs text-slate-400 pt-2 border-t border-white/10">
            Controls: <span className="font-mono-num text-slate-200">1 / 2 / 3</span> switch Air, Tank &amp; Foot · <span className="font-mono-num text-slate-200">4 / 5 / 6</span> Wingman orders · <span className="font-mono-num text-slate-200">X</span> deploy flares.
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={skipFutureBriefings}
                onChange={(e) => onToggleSkipBriefings(e.target.checked)}
                className="accent-sky-400 w-3.5 h-3.5"
              />
              <span>Skip briefings next time</span>
            </label>
            <button
              type="button"
              onClick={onLaunch}
              className="flex items-center gap-2 px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm cursor-pointer transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4" />
              Launch Sortie
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
