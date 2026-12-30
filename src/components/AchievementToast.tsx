import { Award, CheckCircle2, Star } from 'lucide-react';

export interface AchievementToastItem {
  id: number;
  kind: 'medal' | 'level' | 'contract';
  title: string;
  subtitle: string;
}

interface AchievementToastProps {
  item: AchievementToastItem | null;
}

export function AchievementToast({ item }: AchievementToastProps) {
  if (!item) return null;

  const isLevel = item.kind === 'level';
  const isContract = item.kind === 'contract';

  const borderCls = isLevel
    ? 'border-sky-400/60'
    : isContract
      ? 'border-emerald-400/55'
      : 'border-amber-400/60';

  const iconWrapCls = isLevel
    ? 'bg-sky-500/20 text-sky-300'
    : isContract
      ? 'bg-emerald-500/20 text-emerald-300'
      : 'bg-amber-500/20 text-amber-300';

  const kickerCls = isLevel
    ? 'text-sky-300'
    : isContract
      ? 'text-emerald-300'
      : 'text-amber-300';

  const kickerText = isLevel
    ? 'Promotion'
    : isContract
      ? 'Contract Complete'
      : 'Achievement Unlocked';

  return (
    <div
      className="fixed left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-4 top-[calc(max(10px,env(safe-area-inset-top))+148px)] sm:top-auto sm:bottom-20 z-50 pointer-events-none w-[calc(100vw-24px)] max-w-[270px] sm:max-w-xs"
      role="status"
      aria-live="polite"
    >
      <div
        className={`flex items-center gap-2.5 sm:gap-3 px-3 py-2 sm:px-4 sm:py-3 rounded-xl border ${borderCls} shadow-2xl transition-all duration-300`}
        style={{ background: 'rgba(9, 17, 28, 0.94)' }}
      >
        <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${iconWrapCls}`}>
          {isLevel ? (
            <Star className="w-5 h-5" />
          ) : isContract ? (
            <CheckCircle2 className="w-5 h-5" />
          ) : (
            <Award className="w-5 h-5" />
          )}
        </div>
        <div className="min-w-0">
          <div className={`text-[10px] font-mono-num font-semibold uppercase tracking-wider ${kickerCls}`}>
            {kickerText}
          </div>
          <div className="font-display text-sm font-bold text-slate-100 leading-tight truncate">
            {item.title}
          </div>
          <div className="text-[11px] font-mono-num text-slate-300 truncate mt-0.5">
            {item.subtitle}
          </div>
        </div>
      </div>
    </div>
  );
}
