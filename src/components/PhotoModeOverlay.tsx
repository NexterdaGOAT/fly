import { Camera, Sun, X } from 'lucide-react';

interface PhotoModeOverlayProps {
  fov: number;
  timeOfDay: number;
  onChangeFov: (fov: number) => void;
  onChangeTime: (h: number) => void;
  onCaptureScreenshot: () => void;
  onExit: () => void;
}

export function PhotoModeOverlay({
  fov,
  timeOfDay,
  onChangeFov,
  onChangeTime,
  onCaptureScreenshot,
  onExit,
}: PhotoModeOverlayProps) {
  return (
    <div
      className="fixed inset-x-0 bottom-0 z-50 p-4 flex justify-center pointer-events-none"
      style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
    >
      <div className="pointer-events-auto flex flex-wrap items-center gap-4 px-5 py-3 rounded-xl border border-white/15 bg-slate-950/80 backdrop-blur-md shadow-2xl">
        <div className="text-xs text-slate-300 whitespace-nowrap">
          <span className="font-display font-bold text-slate-100 mr-2">Photo Mode</span>
          Drag to orbit · Scroll to zoom
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-300">
          <Sun className="w-3.5 h-3.5 text-amber-300" />
          <input
            type="range"
            min={0}
            max={23.9}
            step={0.1}
            value={timeOfDay}
            onChange={(e) => onChangeTime(parseFloat(e.target.value))}
            className="sim-slider w-24"
          />
          <span className="font-mono-num w-10 text-right">{timeOfDay.toFixed(1)}h</span>
        </label>

        <label className="flex items-center gap-2 text-xs text-slate-300">
          <span>FOV</span>
          <input
            type="range"
            min={32}
            max={95}
            step={1}
            value={fov}
            onChange={(e) => onChangeFov(parseFloat(e.target.value))}
            className="sim-slider w-20"
          />
          <span className="font-mono-num w-7 text-right">{Math.round(fov)}°</span>
        </label>

        <button
          type="button"
          onClick={onCaptureScreenshot}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs cursor-pointer transition-colors whitespace-nowrap"
        >
          <Camera className="w-3.5 h-3.5" />
          Save PNG
        </button>

        <button
          type="button"
          onClick={onExit}
          className="flex items-center gap-1 px-3 py-2 rounded-lg border border-white/15 text-slate-200 hover:bg-white/10 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap"
        >
          <X className="w-3.5 h-3.5" />
          Exit
        </button>
      </div>
    </div>
  );
}
