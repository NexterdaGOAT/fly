import { ChevronLeft, ChevronRight, Eye, HeartHandshake } from 'lucide-react';
import type { OnlineSquadmate } from '../sim/endlessOnline';

interface SpectateOverlayProps {
  target: OnlineSquadmate;
  targetIndex: number;
  totalTargets: number;
  canSelfRevive: boolean;
  onPrev: () => void;
  onNext: () => void;
  onSelfRevive?: () => void;
}

export function SpectateOverlay({
  target,
  targetIndex,
  totalTargets,
  canSelfRevive,
  onPrev,
  onNext,
  onSelfRevive,
}: SpectateOverlayProps) {
  const modeLabel = target.mode === 'car' ? 'Armor' : target.mode === 'foot' ? 'Infantry' : 'Air';

  return (
    <div
      className="pointer-events-auto fixed left-1/2 -translate-x-1/2 z-40 rounded-xl border border-amber-400/50 px-3 sm:px-4 py-2.5 sm:py-3 shadow-2xl flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 max-w-[94vw]"
      style={{
        background: 'rgba(9, 16, 26, 0.94)',
        top: 'max(12px, env(safe-area-inset-top))',
      }}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Eye className="w-4 h-4 text-amber-300 shrink-0" />
        <div className="min-w-0">
          <div className="text-[11px] font-semibold text-amber-200 leading-none">
            Spectating teammate ({targetIndex + 1}/{totalTargets})
          </div>
          <div className="text-sm font-bold text-white truncate mt-1">
            {target.displayName} · {modeLabel} · {Math.round(target.hpPct)}% HP
          </div>
        </div>
      </div>

      {totalTargets > 1 && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onPrev}
            className="p-2 rounded-lg border border-white/20 bg-white/5 hover:bg-white/15 text-slate-100 cursor-pointer"
            title="Previous teammate ([)"
            aria-label="Previous teammate"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onNext}
            className="p-2 rounded-lg border border-white/20 bg-white/5 hover:bg-white/15 text-slate-100 cursor-pointer"
            title="Next teammate (])"
            aria-label="Next teammate"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {canSelfRevive && onSelfRevive && (
        <button
          type="button"
          onClick={onSelfRevive}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
        >
          <HeartHandshake className="w-4 h-4" />
          Use Revive Kit
        </button>
      )}
    </div>
  );
}
