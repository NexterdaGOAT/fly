import { Award, Car, Compass, Flame, Globe, Lock, Plane, Sun, Swords, Trophy, User } from 'lucide-react';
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
  onOpenAchievements?: () => void;
  onSelectOwnedPlane: (planeId: string) => void;
  onSelectMode: (mode: PlayMode) => void;
  onSelectSpawn: (id: SpawnId) => void;
  onSelectWeather: (id: WeatherPreset) => void;
  onChangeTime: (h: number) => void;
  onStart: () => void;
  onStartExplore: () => void;
  commercialUnlocked: boolean;
  commercialMissingLabel?: string | null;
  commercialLockBadge?: string | null;
  onStartCommercial: () => void;
  onOpenEndless: () => void;
  onOpenOnlineBattle: () => void;
  activeUsername: string | null;
  onOpenAccount: () => void;
  gamepadConnected?: boolean;
  gamepadLabel?: string;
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
  onOpenAchievements,
  onSelectOwnedPlane,
  onSelectMode,
  onSelectWeather,
  onChangeTime,
  onStart,
  onStartExplore,
  commercialUnlocked,
  commercialMissingLabel,
  commercialLockBadge,
  onStartCommercial,
  onOpenEndless,
  onOpenOnlineBattle,
  activeUsername,
  onOpenAccount,
  gamepadConnected = false,
  gamepadLabel = '',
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

      <div className="flex flex-wrap items-start justify-between gap-2.5 sm:gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-4xl md:text-5xl [@media(max-height:520px)]:text-2xl font-bold tracking-tight text-stone-100 leading-none">
            Skyline Thunder
          </h1>
          <p className="text-[11px] sm:text-sm text-stone-300 mt-1 max-w-lg truncate sm:whitespace-normal">
            {rankLabel} · {activeContinentName} ({conqueredCount}/7) · {activePlane.name}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pointer-events-auto shrink-0">
          <button
            type="button"
            onClick={onOpenAccount}
            className={`flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 sm:py-2.5 rounded-xl border text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap transition-colors ${
              activeUsername
                ? 'border-sky-400/60 text-sky-100 hover:bg-sky-500/20'
                : 'border-white/20 text-slate-200 hover:bg-white/10'
            }`}
            style={{ background: 'rgba(10, 18, 28, 0.84)' }}
            title="Optional username & password login (local profile)"
          >
            <User className="w-4 h-4 text-sky-300" />
            <span>{activeUsername ? `@${activeUsername}` : 'Sign In'}</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenArmory('planes')}
            className="flex items-center gap-1.5 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl border border-amber-400/50 text-amber-100 hover:bg-amber-500/20 text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
            style={{ background: 'rgba(10, 18, 28, 0.84)' }}
          >
            <Award className="w-4 h-4 text-amber-300" />
            <span>Hangar · {credits} CR</span>
          </button>
          {onOpenAchievements && (
            <button
              type="button"
              onClick={onOpenAchievements}
              className="flex items-center gap-1.5 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl border border-emerald-400/45 text-emerald-100 hover:bg-emerald-500/20 text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
              style={{ background: 'rgba(10, 18, 28, 0.84)' }}
            >
              <Trophy className="w-4 h-4 text-emerald-300" />
              <span className="hidden sm:inline">Achievements</span>
              <span className="sm:hidden">Medals</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenWorldMap}
            className="flex items-center gap-1.5 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl border border-sky-400/50 text-sky-100 hover:bg-sky-500/20 text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
            style={{ background: 'rgba(10, 18, 28, 0.84)' }}
          >
            <Globe className="w-4 h-4 text-sky-400" />
            <span>Map ({conqueredCount}/7)</span>
          </button>
        </div>
      </div>

      <div className="pointer-events-auto flex flex-col gap-1.5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-2.5 sm:gap-4">
        <div
          className="rounded-xl border border-white/15 p-3 sm:p-4 flex flex-col gap-2.5 sm:gap-3 max-w-4xl"
          style={{ background: 'rgba(9, 16, 26, 0.86)' }}
        >
          {/* Deployment Role Selector */}
          <div className="grid grid-cols-3 sm:flex sm:flex-wrap gap-1.5 sm:gap-2">
            {[
              { id: 'air' as PlayMode, title: 'Air Wing', shortTitle: 'Air', desc: `${ownedPlanes.length}/${PLANE_CATALOG.length} owned · ${activePlane.name}`, icon: Plane },
              { id: 'car' as PlayMode, title: 'Ground Armor', shortTitle: 'Armor', desc: '16 buggies, APCs & MBTs', icon: Car },
              { id: 'foot' as PlayMode, title: 'Infantry (1st-Person)', shortTitle: 'Foot', desc: '16 FPS guns & ADS', icon: User },
            ].map((role) => {
              const Icon = role.icon;
              const active = playMode === role.id;
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => onSelectMode(role.id)}
                  className={`text-left px-2.5 sm:px-3 py-2 sm:py-2.5 rounded-lg border cursor-pointer transition-colors sm:min-w-[165px] sm:flex-1 ${
                    active
                      ? 'border-sky-400 bg-sky-500/20 text-white'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-1.5 sm:gap-2 font-display font-semibold text-xs sm:text-sm">
                    <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-300 shrink-0" />
                    <span className="sm:hidden">{role.shortTitle}</span>
                    <span className="hidden sm:inline">{role.title}</span>
                  </div>
                  <div className="hidden sm:block text-[11px] text-slate-400 mt-0.5 [@media(max-height:520px)]:hidden">{role.desc}</div>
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
                Shop Planes ({ownedPlanes.length}/{PLANE_CATALOG.length})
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

        <div className="grid grid-cols-2 sm:flex sm:flex-row gap-2 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onStartCommercial}
            disabled={!commercialUnlocked && credits <= 0 && commercialLockBadge === '(0 CR)'}
            className={`col-span-2 sm:col-span-1 flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 sm:py-4 [@media(max-height:520px)]:py-2 rounded-xl border font-display font-bold text-sm sm:text-base shadow-xl whitespace-nowrap transition-colors ${
              commercialUnlocked
                ? 'border-sky-400/70 bg-sky-900/65 hover:bg-sky-800/75 text-sky-100 cursor-pointer'
                : commercialLockBadge === '(0 CR)'
                  ? 'border-red-400/45 bg-slate-900/80 text-red-200/75 opacity-80 cursor-not-allowed'
                  : 'border-amber-400/45 bg-slate-900/80 hover:bg-slate-800/85 text-amber-200/90 cursor-pointer'
            }`}
            title={commercialUnlocked ? 'Fly Commercial Routes for Credits' : commercialMissingLabel || 'Buy Horizon 737 & Turkish Voyager to unlock'}
          >
            {commercialUnlocked ? (
              <Plane className="w-4 h-4 sm:w-5 sm:h-5 text-sky-300" />
            ) : (
              <Lock className={`w-4 h-4 ${commercialLockBadge === '(0 CR)' ? 'text-red-300' : 'text-amber-300'}`} />
            )}
            <span>Commercial</span>
            {!commercialUnlocked && (
              <span className={`text-[10px] font-mono-num font-normal ml-0.5 ${commercialLockBadge === '(0 CR)' ? 'text-red-300' : 'text-amber-300/90'}`}>
                {commercialLockBadge || '(737+A350)'}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onStartExplore}
            className="flex items-center justify-center gap-2 px-4 sm:px-5 py-3 sm:py-4 [@media(max-height:520px)]:py-2.5 rounded-xl border border-emerald-400/60 bg-emerald-900/55 hover:bg-emerald-800/65 text-emerald-100 font-display font-bold text-sm sm:text-base shadow-xl cursor-pointer whitespace-nowrap"
          >
            <Compass className="w-4 h-4 sm:w-5 sm:h-5" />
            Explore
          </button>
          <button
            type="button"
            onClick={onOpenEndless}
            title={conqueredCount >= 7 ? 'Endless Wave Survival & Online Co-op' : `Beat all 7 continents in Battle Mode to unlock (${conqueredCount}/7)`}
            className={`flex items-center justify-center gap-1.5 px-3.5 sm:px-5 py-3 sm:py-4 [@media(max-height:520px)]:py-2.5 rounded-xl border font-display font-bold text-sm sm:text-base shadow-xl cursor-pointer whitespace-nowrap transition-colors ${
              conqueredCount >= 7
                ? 'border-amber-400/75 bg-gradient-to-b from-red-900/80 to-amber-950/85 hover:from-red-800/85 hover:to-amber-900/90 text-amber-200'
                : 'border-white/20 bg-slate-900/80 hover:bg-slate-800/85 text-slate-300'
            }`}
          >
            {conqueredCount >= 7 ? (
              <Flame className="w-4 h-4 sm:w-5 sm:h-5 text-amber-300" />
            ) : (
              <Lock className="w-4 h-4 text-slate-400" />
            )}
            <span>Endless</span>
            {conqueredCount < 7 && (
              <span className="text-[10px] font-mono-num text-amber-300/90">
                {conqueredCount}/7
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onOpenOnlineBattle}
            title="Online Lobbies — Team Co-op (keep your gear, Gold Crate revives, resume solo) or Base Race (PvP)"
            className="flex items-center justify-center gap-1.5 px-3.5 sm:px-5 py-3 sm:py-4 [@media(max-height:520px)]:py-2.5 rounded-xl border border-sky-400/75 bg-gradient-to-b from-sky-900/75 to-indigo-950/85 hover:from-sky-800/80 hover:to-indigo-900/90 text-sky-100 font-display font-bold text-sm sm:text-base shadow-xl cursor-pointer whitespace-nowrap transition-colors"
          >
            <Swords className="w-4 h-4 sm:w-5 sm:h-5 text-sky-300" />
            <span>Online</span>
          </button>
          <button
            type="button"
            onClick={onStart}
            className="flex items-center justify-center gap-2 px-5 sm:px-8 py-3 sm:py-4 [@media(max-height:520px)]:py-2.5 rounded-xl bg-gradient-to-b from-amber-500 to-red-600 hover:from-amber-400 hover:to-red-500 text-stone-950 font-display font-extrabold text-base sm:text-lg tracking-wide shadow-xl cursor-pointer transition-colors whitespace-nowrap"
          >
            {playMode === 'air' ? <Plane className="w-4 h-4 sm:w-5 sm:h-5" /> : playMode === 'car' ? <Car className="w-4 h-4 sm:w-5 sm:h-5" /> : <User className="w-4 h-4 sm:w-5 sm:h-5" />}
            To Battle
          </button>
        </div>
        </div>

        <div className="hidden sm:flex items-center justify-between text-[11px] font-mono-num text-slate-300/75 px-0.5 [@media(max-height:520px)]:hidden">
          <span>
            {gamepadConnected
              ? `Controller ready${gamepadLabel ? ` · ${gamepadLabel.slice(0, 32)}` : ''}`
              : 'F Fire · V Missile · X Flares · 1–3 Wingman · Esc Pause'}
          </span>
          <span className="text-slate-400/80">War Tier {warTier}</span>
        </div>
      </div>
    </div>
  );
}
