import { Award, Car, Compass, Globe, Lock, Plane, Sun, User } from 'lucide-react';
import {
  WEATHER_PRESETS,
  type SpawnId,
  type WeatherPreset,
} from '../sim/types';
import { PLANE_CATALOG } from '../sim/arsenal';
import type { PlayMode } from '../sim/combatTypes';

interface MenuOverlayProps {
  ownedPlanes: string[];
  activePlaneId: string;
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
  onOpenArmory: (tab?: 'planes' | 'vehicles' | 'weapons' | 'duties') => void;
  onSelectOwnedPlane: (planeId: string) => void;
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
  ownedPlanes,
  activePlaneId,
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
  onSelectOwnedPlane,
  onSelectMode,
  onSelectWeather,
  onChangeTime,
  onStart,
  onStartExplore,
}: MenuOverlayProps) {
  const activePlane = PLANE_CATALOG.find((p) => p.id === activePlaneId) || PLANE_CATALOG[0];
  const featuredPlanes = [
    PLANE_CATALOG.find((p) => p.id === 'p_skyhawk')!,
    PLANE_CATALOG.find((p) => p.id === 'p_falcon')!,
    PLANE_CATALOG.find((p) => p.id === 'p_horizon')!,
  ];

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
          <h1 className="font-display text-4xl md:text-5xl font-bold tracking-tight text-stone-100">
            Skyline Thunder
          </h1>
          <p className="text-sm text-stone-300 mt-1.5 max-w-lg">
            {rankLabel} · BR {(warTier * 2.3 + conqueredCount * 0.4).toFixed(1)} · {activeContinentName} ({conqueredCount}/7) · Active: {activePlane.name}
          </p>
        </div>

        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={() => onOpenArmory('planes')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-amber-400/50 text-amber-100 hover:bg-amber-500/20 text-sm font-semibold cursor-pointer"
            style={{ background: 'rgba(10, 18, 28, 0.84)' }}
          >
            <Award className="w-4 h-4 text-amber-300" />
            Hangar ({credits} CR)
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
          {/* Deployment Role Selector */}
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'air' as PlayMode, title: 'Air Wing', desc: `${ownedPlanes.length}/16 planes owned · Start in ${activePlane.name}`, icon: Plane },
              { id: 'car' as PlayMode, title: 'Ground Armor', desc: '16 distinct buggies, APCs, AA, artillery & MBTs', icon: Car },
              { id: 'foot' as PlayMode, title: 'Infantry (1st-Person)', desc: 'MW3-style FPS with 16 unique guns & red-dot ADS', icon: User },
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

          {/* Hangar Aircraft & Environment Row */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 pt-2 border-t border-white/10 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-400 mr-1">Aircraft</span>
              {featuredPlanes.map((p) => {
                const isOwned = ownedPlanes.includes(p.id);
                const isActive = activePlaneId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      if (isOwned) onSelectOwnedPlane(p.id);
                      else onOpenArmory('planes');
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded border cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200 font-medium'
                        : isOwned
                          ? 'border-white/15 text-slate-200 hover:text-white'
                          : 'border-amber-400/35 text-amber-200/90 hover:bg-amber-500/15'
                    }`}
                  >
                    {!isOwned && <Lock className="w-3 h-3 text-amber-300" />}
                    <span>{p.name}</span>
                    {!isOwned && <span className="font-mono-num text-[10px] text-amber-300">{p.cost} CR</span>}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => onOpenArmory('planes')}
                className="px-2.5 py-1 rounded border border-amber-400/50 bg-amber-500/12 text-amber-200 hover:bg-amber-500/22 cursor-pointer whitespace-nowrap font-medium"
              >
                Shop Planes ({ownedPlanes.length}/16)
              </button>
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
            className="flex items-center justify-center gap-2 px-5 py-4 rounded-xl border border-emerald-400/60 bg-emerald-900/55 hover:bg-emerald-800/65 text-emerald-100 font-display font-bold text-base shadow-xl cursor-pointer whitespace-nowrap"
          >
            <Compass className="w-5 h-5" />
            Explore Mode
          </button>
          <button
            type="button"
            onClick={onStart}
            className="flex items-center justify-center gap-2.5 px-8 py-4 rounded-xl bg-gradient-to-b from-amber-500 to-red-600 hover:from-amber-400 hover:to-red-500 text-stone-950 font-display font-extrabold text-lg tracking-wide shadow-xl cursor-pointer transition-colors whitespace-nowrap"
          >
            {playMode === 'air' ? <Plane className="w-5 h-5" /> : playMode === 'car' ? <Car className="w-5 h-5" /> : <User className="w-5 h-5" />}
            To Battle
          </button>
        </div>
      </div>
    </div>
  );
}
