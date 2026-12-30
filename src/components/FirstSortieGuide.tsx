import React from 'react';
import { Compass, Crosshair, X } from 'lucide-react';

interface FirstSortieGuideProps {
  baseCode: string;
  distanceM: number;
  bearingDeg: number;
  onDismiss: () => void;
}

export const FirstSortieGuide: React.FC<FirstSortieGuideProps> = ({
  baseCode,
  distanceM,
  bearingDeg,
  onDismiss,
}) => {
  const distLabel =
    distanceM >= 1000 ? `${(distanceM / 1000).toFixed(1)} km` : `${Math.round(distanceM)} m`;

  return (
    <div
      className="pointer-events-auto absolute top-[calc(max(10px,env(safe-area-inset-top))+106px)] sm:top-20 max-sm:left-[max(10px,env(safe-area-inset-left))] max-sm:translate-x-0 max-sm:w-[calc(100vw-110px)] sm:left-1/2 sm:-translate-x-1/2 sm:w-[340px] max-w-[92vw] z-30 rounded-xl border border-sky-400/50 px-3 sm:px-3.5 py-2 sm:py-2.5 shadow-xl"
      style={{ backgroundColor: 'rgba(10, 18, 30, 0.92)' }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-500/20 text-sky-300 border border-sky-400/40">
            <Crosshair className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
              First Sortie Objective
            </div>
            <div className="text-xs font-semibold text-white truncate">
              Capture {baseCode} to start your campaign
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          title="Dismiss guide"
          aria-label="Dismiss guide"
          className="w-8 h-8 flex items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white transition-colors shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-300 border-t border-white/10 pt-2">
        <span className="inline-flex items-center gap-1 font-mono text-sky-200">
          <Compass className="h-3.5 w-3.5 text-sky-400" />
          {String(Math.round(bearingDeg)).padStart(3, '0')}° · {distLabel}
        </span>
        <span className="text-[10px] text-slate-400">
          [1] Air · [2] Tank · [3] Foot
        </span>
      </div>
    </div>
  );
};
