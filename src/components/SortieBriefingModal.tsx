import { Play, ShieldAlert, X } from 'lucide-react';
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

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Sortie Briefing"
    >
      <div className="w-full max-w-lg rounded-xl border border-amber-400/35 bg-[#0b1422] shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/10 flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-amber-300">
              Theater Briefing · Tier {warTier}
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

        <div className="p-6 flex flex-col gap-4 text-sm">
          <p className="text-slate-200 leading-relaxed">{ace.briefing}</p>

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/10 text-xs">
            <div className="flex flex-col gap-0.5">
              <span className="text-slate-400">Priority Hostile Ace</span>
              <span className="font-display text-base font-bold text-amber-300 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                {ace.callsign}
              </span>
              <span className="text-slate-400">{ace.title} · {ace.squad}</span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-slate-400">Theater Objectives</span>
              <span className="font-mono-num text-base font-semibold text-sky-200">
                {enemyBasesRemaining} / 15 Bases Left
              </span>
              <span className="text-slate-400">Combined Air, Armor & Foot</span>
            </div>
          </div>

          <div className="text-xs text-slate-400 pt-2 border-t border-white/10">
            Tip: Press <span className="font-mono-num text-slate-200">X</span> (or controller <span className="font-mono-num text-slate-200">B</span>) to deploy flares when incoming missiles lock on. Use <span className="font-mono-num text-slate-200">1 / 2 / 3</span> to command your wingman.
          </div>

          <div className="flex items-center justify-between pt-2">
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
              className="flex items-center gap-2 px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm cursor-pointer transition-colors"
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
