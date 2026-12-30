import { useState } from 'react';
import {
  Camera,
  Car,
  ChevronDown,
  ChevronUp,
  Cloud,
  Compass,
  Eye,
  HelpCircle,
  Lock,
  Map,
  MousePointer2,
  Pause,
  Play,
  Plane,
  RotateCcw,
  Sun,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  WEATHER_PRESETS,
  type CameraMode,
  type SimControlState,
  type SpawnId,
  type WeatherPreset,
} from '../sim/types';
import { PLANE_CATALOG } from '../sim/arsenal';
import type { PlayMode } from '../sim/combatTypes';
import { SPAWN_PRESETS } from '../sim/worldData';

interface ControlDockProps {
  state: SimControlState;
  ownedPlanes: string[];
  activePlaneId: string;
  throttle: number;
  autopilot: boolean;
  shopLocked?: boolean;
  commercialMode?: boolean;
  onChangeState: (patch: Partial<SimControlState>) => void;
  onSelectOwnedPlane: (planeId: string) => void;
  onOpenHangar: () => void;
  onModeSwitch: (mode: PlayMode) => void;
  onSpawn: (spawnId: SpawnId) => void;
  onResetBattle: () => void;
  onThrottleChange: (t: number) => void;
  onToggleAutopilot: () => void;
  onToggleGear: () => void;
  onCycleFlaps: () => void;
}

const CAMERA_OPTIONS: Array<{ id: CameraMode; label: string }> = [
  { id: 'chase', label: 'Chase' },
  { id: 'cockpit', label: 'Cockpit' },
  { id: 'wing', label: 'Wing' },
  { id: 'orbit', label: 'Orbit' },
  { id: 'tower', label: 'Tower' },
];

export function ControlDock({
  state,
  ownedPlanes,
  activePlaneId,
  throttle,
  autopilot,
  shopLocked = false,
  commercialMode = false,
  onChangeState,
  onSelectOwnedPlane,
  onOpenHangar,
  onModeSwitch,
  onSpawn,
  onResetBattle,
  onThrottleChange,
  onToggleAutopilot,
  onToggleGear,
  onCycleFlaps,
}: ControlDockProps) {
  const [collapsed, setCollapsed] = useState(() =>
    typeof window !== 'undefined' &&
    (window.innerWidth < 820 || window.matchMedia('(pointer: coarse)').matches)
  );
  const [activeTab, setActiveTab] = useState<'combat' | 'world' | 'help'>('combat');

  const formatTime = (h: number) => {
    const hrs = Math.floor(h) % 24;
    const mins = Math.round((h - Math.floor(h)) * 60) % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  };

  return (
    <div
      className="fixed left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[96vw]"
      style={{ bottom: 'max(8px, env(safe-area-inset-bottom))' }}
    >
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        className="flex items-center gap-1.5 px-3.5 py-1.5 min-h-[34px] rounded-t-lg border border-b-0 border-white/15 text-[11px] font-medium text-slate-200 hover:text-white cursor-pointer"
        style={{ background: 'rgba(10, 18, 28, 0.86)' }}
      >
        {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        <span>{collapsed ? 'Controls' : 'Hide Controls'}</span>
      </button>

      {!collapsed && (
        <div
          className="rounded-xl rounded-t-none border border-white/15 px-3 py-2 shadow-2xl flex flex-col gap-2 max-h-[55dvh] overflow-y-auto w-full"
          style={{ background: 'rgba(10, 18, 28, 0.86)' }}
        >
          {/* Primary Row: Mode Switch (Air / Car / Foot) + Tabs + Quick Icons */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {/* Play Mode Switcher */}
            <div className="flex items-center rounded-lg bg-white/5 p-0.5 border border-white/10">
              <button
                type="button"
                onClick={() => onModeSwitch('air')}
                className={`px-2.5 py-1 text-xs rounded-md flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  state.playMode === 'air' ? 'bg-sky-500 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Plane className="w-3.5 h-3.5" /> {commercialMode ? 'Air Only' : 'Air (1)'}
              </button>
              {!commercialMode && (
                <>
                  <button
                    type="button"
                    onClick={() => onModeSwitch('car')}
                    className={`px-2.5 py-1 text-xs rounded-md flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                      state.playMode === 'car' ? 'bg-sky-500 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Car className="w-3.5 h-3.5" /> Car (2)
                  </button>
                  <button
                    type="button"
                    onClick={() => onModeSwitch('foot')}
                    className={`px-2.5 py-1 text-xs rounded-md flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                      state.playMode === 'foot' ? 'bg-sky-500 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <User className="w-3.5 h-3.5" /> Foot (3)
                  </button>
                </>
              )}
            </div>

            <div className="h-5 w-px bg-white/10 hidden sm:block" />

            {/* Sub-Tabs */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setActiveTab('combat')}
                className={`px-2 py-1 text-[11px] rounded border cursor-pointer whitespace-nowrap ${
                  activeTab === 'combat' ? 'border-white/30 bg-white/10 text-white' : 'border-white/10 text-slate-300 hover:text-white'
                }`}
              >
                Loadout
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('world')}
                className={`px-2 py-1 text-[11px] rounded border flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  activeTab === 'world' ? 'border-white/30 bg-white/10 text-white' : 'border-white/10 text-slate-300 hover:text-white'
                }`}
              >
                <Cloud className="w-3 h-3" /> World
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('help')}
                className={`px-2 py-1 text-[11px] rounded border flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  activeTab === 'help' ? 'border-white/30 bg-white/10 text-white' : 'border-white/10 text-slate-300 hover:text-white'
                }`}
              >
                <HelpCircle className="w-3 h-3" /> Keys
              </button>
            </div>

            <div className="h-5 w-px bg-white/10 hidden sm:block" />

            {/* Quick Action Icons */}
            <div className="flex items-center gap-1">
              {state.playMode === 'air' && (
                <button
                  type="button"
                  onClick={() => onChangeState({ mouseYoke: !state.mouseYoke })}
                  title="Toggle mouse yoke steering"
                  className={`px-2 py-1 text-[11px] rounded border flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    state.mouseYoke ? 'border-sky-400 bg-sky-500/20 text-sky-200' : 'border-white/10 text-slate-300 hover:text-white'
                  }`}
                >
                  <MousePointer2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onChangeState({ hudVisible: !state.hudVisible })}
                title="Toggle HUD (H)"
                className={`p-1.5 rounded border cursor-pointer ${
                  state.hudVisible ? 'border-white/25 text-white' : 'border-white/10 text-slate-400'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onChangeState({ mapVisible: !state.mapVisible })}
                title="Toggle Radar Map"
                className={`p-1.5 rounded border cursor-pointer ${
                  state.mapVisible ? 'border-white/25 text-white' : 'border-white/10 text-slate-400'
                }`}
              >
                <Map className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onResetBattle}
                title="Reset Battle"
                className="p-1.5 rounded border border-white/10 text-slate-300 hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onChangeState({ paused: !state.paused })}
                title="Pause (Esc)"
                className={`p-1.5 rounded border cursor-pointer ${
                  state.paused ? 'border-amber-400 text-amber-200 bg-amber-500/20' : 'border-white/10 text-slate-300 hover:text-white'
                }`}
              >
                {state.paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => onChangeState({ muted: !state.muted })}
                title="Mute Audio (M)"
                className="p-1.5 rounded border border-white/10 text-slate-300 hover:text-white cursor-pointer"
              >
                {state.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Expandable Context Row */}
          <div className="border-t border-white/10 pt-2 flex flex-wrap items-center justify-center gap-3 text-xs">
            {activeTab === 'combat' && state.playMode === 'air' && (
              <>
                <div className="flex items-center gap-1">
                  {PLANE_CATALOG.filter((p) => ownedPlanes.includes(p.id)).slice(0, 4).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSelectOwnedPlane(p.id)}
                      className={`px-2 py-1 rounded border cursor-pointer whitespace-nowrap text-[11px] ${
                        activePlaneId === p.id
                          ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                          : 'border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      {p.name}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={onOpenHangar}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded border cursor-pointer whitespace-nowrap text-[11px] ${
                      shopLocked
                        ? 'border-white/15 text-slate-400 hover:text-slate-200'
                        : 'border-amber-400/45 text-amber-200 hover:bg-amber-500/15'
                    }`}
                  >
                    {shopLocked && <Lock className="w-3 h-3" />}
                    <span>{shopLocked ? 'Shop (Base Req.)' : `Hangar (${ownedPlanes.length}/${PLANE_CATALOG.length})`}</span>
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <Camera className="w-3.5 h-3.5 text-slate-400" />
                  {CAMERA_OPTIONS.map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => onChangeState({ camera: cam.id })}
                      className={`px-2 py-1 text-[11px] rounded border cursor-pointer whitespace-nowrap ${
                        state.camera === cam.id ? 'border-sky-400 bg-sky-500/20 text-sky-200' : 'border-white/10 text-slate-300'
                      }`}
                    >
                      {cam.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={throttle}
                    onChange={(e) => onThrottleChange(Number(e.target.value))}
                    className="sim-slider w-20"
                  />
                  <button type="button" onClick={onToggleGear} className="px-2 py-1 rounded border border-white/10 text-[11px] text-slate-200 cursor-pointer">
                    Gear
                  </button>
                  <button type="button" onClick={onCycleFlaps} className="px-2 py-1 rounded border border-white/10 text-[11px] text-slate-200 cursor-pointer">
                    Flaps
                  </button>
                  <button
                    type="button"
                    onClick={onToggleAutopilot}
                    className={`px-2 py-1 rounded border text-[11px] flex items-center gap-1 cursor-pointer ${
                      autopilot ? 'border-sky-400 bg-sky-500/20 text-sky-200' : 'border-white/10 text-slate-200'
                    }`}
                  >
                    <Compass className="w-3 h-3" /> AP
                  </button>
                </div>
              </>
            )}

            {activeTab === 'combat' && state.playMode !== 'air' && (
              <div className="flex flex-wrap items-center justify-center gap-2.5 text-[11px] text-slate-300">
                <span>
                  {state.playMode === 'car'
                    ? 'Armored 4x4 · Roof Autocannon + Heavy Shell'
                    : 'Assault Trooper · Rifle + Anti-Air RPG'}
                </span>
                {state.playMode === 'foot' && (
                  <div className="flex items-center gap-1">
                    <Camera className="w-3.5 h-3.5 text-slate-400" />
                    <button
                      type="button"
                      onClick={() => onChangeState({ camera: 'chase' })}
                      className={`px-2 py-0.5 text-[11px] rounded border cursor-pointer whitespace-nowrap ${
                        state.camera !== 'cockpit' ? 'border-sky-400 bg-sky-500/20 text-sky-200' : 'border-white/10 text-slate-300'
                      }`}
                    >
                      3rd Person
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeState({ camera: 'cockpit' })}
                      className={`px-2 py-0.5 text-[11px] rounded border cursor-pointer whitespace-nowrap ${
                        state.camera === 'cockpit' ? 'border-sky-400 bg-sky-500/20 text-sky-200' : 'border-white/10 text-slate-300'
                      }`}
                    >
                      1st Person
                    </button>
                  </div>
                )}
                <span className="text-slate-500">·</span>
                <span><strong className="text-white">Click / F</strong> Fire</span>
                <span><strong className="text-white">Right-Click / V</strong> {state.playMode === 'car' ? 'Heavy Shell' : 'RPG'}</span>
                {state.playMode === 'foot' && <span><strong className="text-white">C</strong> View</span>}
                <span><strong className="text-white">Shift</strong> {state.playMode === 'car' ? 'Boost' : 'Sprint'}</span>
              </div>
            )}

            {activeTab === 'world' && (
              <>
                <div className="flex items-center gap-2">
                  <Sun className={`w-3.5 h-3.5 shrink-0 ${state.timeOfDay >= 6 && state.timeOfDay < 19 ? 'text-amber-300' : 'text-sky-300'}`} />
                  <input
                    type="range"
                    min={0}
                    max={24}
                    step={0.1}
                    value={state.timeOfDay}
                    onChange={(e) => onChangeState({ timeOfDay: Number(e.target.value) })}
                    className="sim-slider w-24"
                    aria-label="Time of day"
                  />
                  <span className="font-mono-num text-[11px] text-slate-200 w-10 tabular-nums">{formatTime(state.timeOfDay)}</span>
                  <button
                    type="button"
                    onClick={() => onChangeState({ autoDayNight: !state.autoDayNight })}
                    className={`px-2 py-1 rounded border text-[11px] cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                      state.autoDayNight
                        ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                        : 'border-white/15 text-slate-300 hover:text-white'
                    }`}
                    title="Toggle 10-minute automatic day and night cycle"
                  >
                    {state.autoDayNight ? 'Auto 10m' : 'Hold'}
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  {(Object.keys(WEATHER_PRESETS) as WeatherPreset[]).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => onChangeState({ weather: w })}
                      className={`px-2 py-1 rounded border text-[11px] cursor-pointer whitespace-nowrap ${
                        state.weather === w ? 'border-sky-400 bg-sky-500/20 text-sky-200' : 'border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      {WEATHER_PRESETS[w].label}
                    </button>
                  ))}
                </div>
                {state.playMode === 'air' && (
                  <div className="flex items-center gap-1">
                    {SPAWN_PRESETS.slice(0, 3).map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => onSpawn(sp.id)}
                        className="px-2 py-1 rounded border border-white/10 text-slate-300 hover:text-white text-[11px] cursor-pointer whitespace-nowrap"
                      >
                        {sp.label}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            {activeTab === 'help' && (
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-slate-300">
                <span><strong className="text-white">1 / 2 / 3</strong> Air / Car / Foot</span>
                <span><strong className="text-white">F / L-Click</strong> Gun / Rifle</span>
                <span><strong className="text-white">V / R-Click</strong> Missile / Shell / RPG</span>
                <span><strong className="text-white">WASD</strong> Move / Fly</span>
                <span><strong className="text-white">Shift</strong> Thrust / Boost / Sprint</span>
                <span><strong className="text-white">Space</strong> Brake / Jump</span>
                <span><strong className="text-white">Drag / Q,E</strong> Look / Turret</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
