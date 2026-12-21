import { Award, Car, Compass, Globe, Plane, Sun, User } from 'lucide-react';
import {
  AIRCRAFT_SPECS,
  WEATHER_PRESETS,
  type AircraftId,
  type SpawnId,
  type WeatherPreset,
} from '../sim/types';
import type { PlayMode } from '../sim/combatTypes';

interface MenuOverlayProps {
  aircraft: AircraftId;
  playMode: PlayMode;
  spawn: SpawnId;
  weather: WeatherPreset;
  timeOfDay: number;
  activeContinentName: string;
  conqueredCount: number;
  rankLabel: string;
  credits: number;
  warTier: number;
  onOpenWorldMap: () => void;
  onOpenArmory: () => void;
  onSelectAircraft: (id: AircraftId) => void;
  onSelectMode: (mode: PlayMode) => void;
  onSelectSpawn: (id: SpawnId) => void;
  onSelectWeather: (id: WeatherPreset) => void;
  onChangeTime: (h: number) => void;
  onStart: () => void;
  onStartExplore: () => void;
}

const TIME_PRESETS = [
  { label: 'Dawn', h: 6.4 },
  { label: 'Morning', h: 9.5 },
  { label: 'Noon', h: 12.6 },
  { label: 'Golden', h: 17.6 },
  { label: 'Night', h: 22.0 },
];

export function MenuOverlay({
  aircraft,
  playMode,
  weather,
  timeOfDay,
  activeContinentName,
  conqueredCount,
  rankLabel,
  credits,
  warTier,
  onOpenWorldMap,
  onOpenArmory,
  onSelectAircraft,
  onSelectMode,
  onSelectWeather,
  onChangeTime,
  onStart,
  onStartExplore,
}: MenuOverlayProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex flex-col justify-between gap-4 overflow-y-auto pointer-events-none"
      style={{
        paddingTop: 'max(18px, env(safe-area-inset-top))',
        paddingBottom: 'max(18px, env(safe-area-inset-bottom))',
        paddingLeft: 'max(18px, env(safe-area-inset-left))',
        paddingRight: 'max(18px, env(safe-area-inset-right))',
      }}
    >
      <div
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background:
            'linear-gradient(180deg, rgba(6,12,20,0.62) 0%, rgba(6,12,20,0.08) 42%, rgba(6,12,20,0.8) 100%)',
        }}
      />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl md:text-5xl font-bold tracking-tight text-white">
            Skyline Flight
          </h1>
          <p className="text-sm text-slate-200 mt-1.5 max-w-lg">
            {rankLabel} · War Tier {warTier} · {activeContinentName} ({conqueredCount}/7)
          </p>
        </div>

        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={onOpenArmory}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-amber-400/50 text-amber-100 hover:bg-amber-500/20 text-sm font-semibold cursor-pointer"
            style={{ background: 'rgba(10, 18, 28, 0.84)' }}
          >
            <Award className="w-4 h-4 text-amber-300" />
            Command HQ ({credits} CR)
          </button>
          <button
            type="button"
            onClick={onOpenWorldMap}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-sky-400/50 text-sky-100 hover:bg-sky-500/20 text-sm font-semibold cursor-pointer"
            style={{ background: 'rgba(10, 18, 28, 0.84)' }}
          >
            <Globe className="w-4 h-4 text-sky-400" />
            World Map ({conqueredCount}/7)
          </button>
        </div>
      </div>

      <div className="pointer-events-auto flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div
          className="rounded-xl border border-white/15 p-4 flex flex-col gap-3 max-w-4xl"
          style={{ background: 'rgba(9, 16, 26, 0.86)' }}
        >
          {/* Deployment Role Selector: Air, Car, On Foot */}
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'air' as PlayMode, title: 'Air Wing', desc: 'Dogfight jets, fire cannons & homing missiles', icon: Plane },
              { id: 'car' as PlayMode, title: 'Armored Car', desc: 'Drive 4x4 turret vehicle & capture sectors', icon: Car },
              { id: 'foot' as PlayMode, title: 'On Foot (1st-Person)', desc: 'MW3-style FPS with red-dot ADS, 16 guns & RPG', icon: User },
            ].map((role) => {
              const Icon = role.icon;
              const active = playMode === role.id;
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => onSelectMode(role.id)}
                  className={`text-left px-3 py-2.5 rounded-lg border cursor-pointer transition-colors min-w-[175px] flex-1 ${
                    active
                      ? 'border-sky-400 bg-sky-500/20 text-white'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2 font-display font-semibold text-sm">
                    <Icon className="w-4 h-4 text-sky-300" />
                    {role.title}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{role.desc}</div>
                </button>
              );
            })}
          </div>

          {/* Aircraft & Environment Row */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 pt-2 border-t border-white/10 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-400 mr-1">Aircraft</span>
              {(Object.keys(AIRCRAFT_SPECS) as AircraftId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectAircraft(id)}
                  className={`px-2.5 py-1 rounded border cursor-pointer whitespace-nowrap ${
                    aircraft === id
                      ? 'border-sky-400 bg-sky-500/20 text-sky-200 font-medium'
                      : 'border-white/10 text-slate-300 hover:text-white'
                  }`}
                >
                  {AIRCRAFT_SPECS[id].name}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Sun className="w-3.5 h-3.5 text-amber-300" />
              {TIME_PRESETS.map((tp) => (
                <button
                  key={tp.label}
                  type="button"
                  onClick={() => onChangeTime(tp.h)}
                  className={`px-2 py-1 rounded border cursor-pointer whitespace-nowrap ${
                    Math.abs(timeOfDay - tp.h) < 0.8
                      ? 'border-amber-400/80 bg-amber-500/18 text-amber-200'
                      : 'border-white/10 text-slate-300 hover:text-white'
                  }`}
                >
                  {tp.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-400 mr-1">Weather</span>
              {(Object.keys(WEATHER_PRESETS) as WeatherPreset[]).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => onSelectWeather(w)}
                  className={`px-2 py-1 rounded border cursor-pointer whitespace-nowrap ${
                    weather === w
                      ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                      : 'border-white/10 text-slate-300 hover:text-white'
                  }`}
                >
                  {WEATHER_PRESETS[w].label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onStartExplore}
            className="flex items-center justify-center gap-2 px-5 py-4 rounded-xl border border-emerald-400/60 bg-emerald-600/35 hover:bg-emerald-500/45 text-emerald-100 font-display font-bold text-base shadow-xl cursor-pointer whitespace-nowrap"
          >
            <Compass className="w-5 h-5" />
            Explore
          </button>
          <button
            type="button"
            onClick={onStart}
            className="flex items-center justify-center gap-2.5 px-8 py-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-display font-bold text-lg shadow-xl cursor-pointer transition-colors whitespace-nowrap"
          >
            {playMode === 'air' ? <Plane className="w-5 h-5" /> : playMode === 'car' ? <Car className="w-5 h-5" /> : <User className="w-5 h-5" />}
            Deploy Now
          </button>
        </div>
      </div>
    </div>
  );
}
