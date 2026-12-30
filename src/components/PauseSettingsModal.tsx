import { useState } from 'react';
import { Camera, Gamepad2, Home, Play, RotateCcw, Sliders, Volume2, X } from 'lucide-react';
import {
  GRAPHICS_PRESET_DEFAULTS,
  type GameSettings,
  type GraphicsPreset,
  type ViewDistanceMode,
} from '../sim/gameSettings';

interface PauseSettingsModalProps {
  settings: GameSettings;
  gamepadConnected: boolean;
  gamepadLabel: string;
  onChangeSettings: (next: GameSettings) => void;
  onResume: () => void;
  onEnterPhotoMode: () => void;
  onRestartSortie: () => void;
  onQuitToMenu: () => void;
}

type TabId = 'pause' | 'settings' | 'controls';

export function PauseSettingsModal({
  settings,
  gamepadConnected,
  gamepadLabel,
  onChangeSettings,
  onResume,
  onEnterPhotoMode,
  onRestartSortie,
  onQuitToMenu,
}: PauseSettingsModalProps) {
  const [tab, setTab] = useState<TabId>('pause');

  const update = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChangeSettings({ ...settings, [key]: value });
  };

  const applyPreset = (preset: GraphicsPreset) => {
    onChangeSettings({
      ...settings,
      graphicsPreset: preset,
      ...GRAPHICS_PRESET_DEFAULTS[preset],
    });
  };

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
      aria-label="Pause and Settings"
    >
      <div className="w-full max-w-2xl rounded-xl border border-white/15 bg-[#0b1422] shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 sm:py-4 border-b border-white/10">
          <div className="flex flex-wrap items-center gap-2 sm:gap-4 min-w-0">
            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-100 whitespace-nowrap">
              Flight Paused
            </h2>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-white/5 overflow-x-auto max-w-full">
              {(
                [
                  { id: 'pause', label: 'Menu' },
                  { id: 'settings', label: 'Settings' },
                  { id: 'controls', label: 'Controls' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    tab === t.id
                      ? 'bg-sky-500/25 text-sky-200'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={onResume}
            className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            aria-label="Resume game"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1">
          {tab === 'pause' && (
            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={onResume}
                className="w-full flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-base cursor-pointer transition-colors"
              >
                <Play className="w-5 h-5" />
                Resume Sortie
              </button>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setTab('settings')}
                  className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-white/12 bg-white/5 hover:bg-white/10 text-slate-100 font-medium text-sm cursor-pointer transition-colors"
                >
                  <Sliders className="w-4 h-4 text-sky-300" />
                  Graphics & Audio
                </button>
                <button
                  type="button"
                  onClick={onEnterPhotoMode}
                  className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-white/12 bg-white/5 hover:bg-white/10 text-slate-100 font-medium text-sm cursor-pointer transition-colors"
                >
                  <Camera className="w-4 h-4 text-emerald-300" />
                  Photo Mode
                </button>
                <button
                  type="button"
                  onClick={onRestartSortie}
                  className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-white/12 bg-white/5 hover:bg-white/10 text-slate-100 font-medium text-sm cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-4 h-4 text-amber-300" />
                  Restart Sortie
                </button>
                <button
                  type="button"
                  onClick={onQuitToMenu}
                  className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-red-400/30 bg-red-500/10 hover:bg-red-500/20 text-red-200 font-medium text-sm cursor-pointer transition-colors"
                >
                  <Home className="w-4 h-4 text-red-300" />
                  Main Menu
                </button>
              </div>
              <div className="mt-2 pt-3 border-t border-white/10 flex items-center justify-between text-xs text-slate-400">
                <span className="flex items-center gap-2">
                  <Gamepad2 className="w-4 h-4 text-sky-300" />
                  {gamepadConnected ? `Controller active · ${gamepadLabel}` : 'No controller detected'}
                </span>
                <span className="font-mono-num">Esc to resume</span>
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <div className="flex flex-col gap-5 text-sm">
              {/* Graphics Presets */}
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-100">Graphics Quality</span>
                  <span className="text-xs text-slate-400">Applied live</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 p-1 rounded-lg bg-white/5">
                  {(['low', 'balanced', 'high', 'ultra'] as GraphicsPreset[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => applyPreset(p)}
                      className={`py-2 text-xs font-semibold capitalize rounded-md cursor-pointer transition-colors ${
                        settings.graphicsPreset === p
                          ? 'bg-sky-500/30 text-sky-100'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <label className="flex flex-col gap-1.5 text-xs text-slate-300">
                    <span className="flex justify-between">
                      <span>Render Scale</span>
                      <span className="font-mono-num text-sky-300">{Math.round(settings.pixelRatioScale * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min={0.75}
                      max={1.5}
                      step={0.05}
                      value={settings.pixelRatioScale}
                      onChange={(e) => update('pixelRatioScale', parseFloat(e.target.value))}
                      className="sim-slider w-full"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-xs text-slate-300">
                    <span className="flex justify-between">
                      <span>Field of View</span>
                      <span className="font-mono-num text-sky-300">{Math.round(settings.fov)}°</span>
                    </span>
                    <input
                      type="range"
                      min={58}
                      max={88}
                      step={1}
                      value={settings.fov}
                      onChange={(e) => update('fov', parseFloat(e.target.value))}
                      className="sim-slider w-full"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <label className="flex items-center justify-between px-3 py-2 rounded-lg bg-white/5 text-xs text-slate-200 cursor-pointer">
                    <span>Dynamic Shadows</span>
                    <input
                      type="checkbox"
                      checked={settings.shadowsEnabled}
                      onChange={(e) => update('shadowsEnabled', e.target.checked)}
                      className="accent-sky-400 w-4 h-4"
                    />
                  </label>
                  <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-white/5 text-xs text-slate-200">
                    <span>City Traffic</span>
                    <div className="flex gap-1">
                      {[
                        { label: 'Off', val: 0 },
                        { label: 'Med', val: 0.5 },
                        { label: 'Full', val: 1 },
                      ].map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => update('trafficDensity', opt.val)}
                          className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer ${
                            settings.trafficDensity === opt.val
                              ? 'bg-sky-500/30 text-sky-100'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-white/5 text-xs text-slate-200 sm:col-span-2">
                    <span>Draw Distance</span>
                    <div className="flex gap-1">
                      {(['short', 'medium', 'far'] as ViewDistanceMode[]).map((vd) => (
                        <button
                          key={vd}
                          type="button"
                          onClick={() => update('viewDistance', vd)}
                          className={`px-2.5 py-0.5 rounded text-[11px] capitalize font-medium cursor-pointer ${
                            settings.viewDistance === vd
                              ? 'bg-sky-500/30 text-sky-100'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {vd}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Audio Mixer */}
              <div className="pt-4 border-t border-white/10 flex flex-col gap-3">
                <div className="flex items-center gap-2 font-semibold text-slate-100">
                  <Volume2 className="w-4 h-4 text-sky-300" />
                  Audio Mixer
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {(
                    [
                      { key: 'masterVolume', label: 'Master' },
                      { key: 'engineVolume', label: 'Engines & Wind' },
                      { key: 'sfxVolume', label: 'Combat & RWR' },
                      { key: 'musicVolume', label: 'Soundtrack' },
                    ] as const
                  ).map((row) => (
                    <label key={row.key} className="flex flex-col gap-1.5 text-xs text-slate-300">
                      <span className="flex justify-between">
                        <span>{row.label}</span>
                        <span className="font-mono-num text-amber-300">{Math.round(settings[row.key] * 100)}%</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={settings[row.key]}
                        onChange={(e) => update(row.key, parseFloat(e.target.value))}
                        className="sim-slider w-full"
                      />
                    </label>
                  ))}
                </div>
              </div>

              {/* Gameplay Comfort */}
              <div className="pt-4 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-slate-200">
                <label className="flex items-center justify-between px-3 py-2 rounded-lg bg-white/5 cursor-pointer">
                  <span>Screen Shake</span>
                  <input
                    type="checkbox"
                    checked={settings.screenShake}
                    onChange={(e) => update('screenShake', e.target.checked)}
                    className="accent-sky-400 w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between px-3 py-2 rounded-lg bg-white/5 cursor-pointer">
                  <span>Controller Rumble</span>
                  <input
                    type="checkbox"
                    checked={settings.rumbleEnabled}
                    onChange={(e) => update('rumbleEnabled', e.target.checked)}
                    className="accent-sky-400 w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between px-3 py-2 rounded-lg bg-white/5 cursor-pointer">
                  <span>Invert Pitch</span>
                  <input
                    type="checkbox"
                    checked={settings.invertPitch}
                    onChange={(e) => update('invertPitch', e.target.checked)}
                    className="accent-sky-400 w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between px-3 py-2 rounded-lg bg-white/5 cursor-pointer">
                  <span>Sortie Briefings</span>
                  <input
                    type="checkbox"
                    checked={settings.showBriefings}
                    onChange={(e) => update('showBriefings', e.target.checked)}
                    className="accent-sky-400 w-4 h-4"
                  />
                </label>
              </div>
            </div>
          )}

          {tab === 'controls' && (
            <div className="flex flex-col gap-4 text-xs text-slate-300">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="flex justify-between">
                    <span>Mouse Sensitivity</span>
                    <span className="font-mono-num text-sky-300">{settings.mouseSensitivity.toFixed(1)}×</span>
                  </span>
                  <input
                    type="range"
                    min={0.4}
                    max={2.0}
                    step={0.1}
                    value={settings.mouseSensitivity}
                    onChange={(e) => update('mouseSensitivity', parseFloat(e.target.value))}
                    className="sim-slider w-full"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="flex justify-between">
                    <span>Controller Sensitivity</span>
                    <span className="font-mono-num text-sky-300">{settings.controllerSensitivity.toFixed(1)}×</span>
                  </span>
                  <input
                    type="range"
                    min={0.4}
                    max={2.0}
                    step={0.1}
                    value={settings.controllerSensitivity}
                    onChange={(e) => update('controllerSensitivity', parseFloat(e.target.value))}
                    className="sim-slider w-full"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 pt-3 border-t border-white/10">
                <h3 className="sm:col-span-2 font-semibold text-slate-100 text-sm mb-1">Keyboard & Mouse</h3>
                {[
                  ['Flight / Move', 'W A S D'],
                  ['Roll / Strafe', 'Q / E or Mouse'],
                  ['Primary Fire', 'F / Left Click'],
                  ['Missile / ADS', 'V / Right Click'],
                  ['Deploy Flares', 'X'],
                  ['Switch Unit', '1 Air · 2 Tank · 3 Foot'],
                  ['Wingman Orders', '4 Follow · 5 Attack · 6 Defend'],
                  ['Use Bandage', 'B'],
                  ['Camera / Pause', 'C / Esc'],
                ].map(([action, key]) => (
                  <div key={action} className="flex items-center justify-between py-1 border-b border-white/5">
                    <span>{action}</span>
                    <span className="font-mono-num text-sky-200">{key}</span>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 pt-2">
                <h3 className="sm:col-span-2 font-semibold text-slate-100 text-sm mb-1">Controller (Xbox / Steam Deck)</h3>
                {[
                  ['Steer / Move', 'Left Stick'],
                  ['Look / Aim', 'Right Stick'],
                  ['Fire / Throttle', 'RB / RT'],
                  ['Missile / ADS', 'LB / LT'],
                  ['Deploy Flares', 'B'],
                  ['Wingman Orders', 'D-Pad ← / ↑ / →'],
                  ['Switch Mode / Camera', 'Y / View'],
                  ['Pause Menu', 'Menu'],
                ].map(([action, key]) => (
                  <div key={action} className="flex items-center justify-between py-1 border-b border-white/5">
                    <span>{action}</span>
                    <span className="font-mono-num text-amber-200">{key}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
