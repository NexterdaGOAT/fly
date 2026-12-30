import { ArrowRight, Flame, Trophy } from 'lucide-react';

interface Wave30ModalProps {
  open: boolean;
  targetWave: number;
  continentName: string;
  nextContinentName: string;
  nextTier: number;
  currentTier: number;
  isCoopHost: boolean;
  isCoopGuest: boolean;
  onKeepGoing: () => void;
  onNextContinent: () => void;
}

export function Wave30Modal({
  open,
  targetWave,
  continentName,
  nextContinentName,
  nextTier,
  currentTier,
  isCoopHost,
  isCoopGuest,
  onKeepGoing,
  onNextContinent,
}: Wave30ModalProps) {
  if (!open) return null;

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
    >
      <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-xl bg-slate-950 border border-amber-400/50 shadow-2xl text-white">
        <div className="px-5 py-4 bg-gradient-to-r from-amber-950/60 via-slate-900 to-slate-950 border-b border-white/10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-amber-500/20 border border-amber-400/50 flex items-center justify-center">
            <Trophy className="w-5 h-5 text-amber-300" />
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
              Milestone Reached
            </div>
            <h2 className="text-lg font-black text-white">Wave {targetWave} Cleared!</h2>
          </div>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-300 leading-relaxed">
            You survived {targetWave} escalating waves across <strong className="text-white">{continentName}</strong> (Tier {currentTier}). Choose how to continue:
          </p>

          {isCoopGuest ? (
            <div className="px-3.5 py-3 rounded-lg bg-slate-900 border border-white/10 text-xs text-slate-300 text-center">
              Waiting for your squad host to choose the next phase…
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={onKeepGoing}
                className="w-full flex items-center justify-between px-4 py-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-amber-400/40 text-left transition cursor-pointer"
              >
                <div>
                  <div className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5" /> Keep Going (Wave {targetWave + 1}+)
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Stay in {continentName} and push your personal best wave.
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-amber-300 shrink-0" />
              </button>

              <button
                type="button"
                onClick={onNextContinent}
                className="w-full flex items-center justify-between px-4 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-left transition cursor-pointer"
              >
                <div>
                  <div className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                    Next Continent (Harder)
                  </div>
                  <div className="text-[11px] text-slate-900/80 font-semibold mt-0.5">
                    Deploy to {nextContinentName} · Tier {nextTier} enemies
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          )}

          {isCoopHost && (
            <div className="text-[10px] text-emerald-300 text-center">
              Your decision will sync live to your online squadmates.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
