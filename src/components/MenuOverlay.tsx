import { useEffect, useRef, useState } from 'react';
import { Award, Car, ChevronDown, ChevronUp, Compass, Flame, Globe, HeartHandshake, Lock, Plane, SlidersHorizontal, Sun, Trophy, User, Wifi } from 'lucide-react';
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
  onOpenOnlineBattle: (tab?: 'coop' | 'race' | 'friends') => void;
  activeUsername: string | null;
  onOpenAccount: () => void;
  rejoinServer?: { roomId: string; continentName: string } | null;
  onRejoinServer?: () => void;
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
  rejoinServer = null,
  onRejoinServer,
  gamepadConnected = false,
  gamepadLabel = '',
}: MenuOverlayProps) {
  const [openSolo, setOpenSolo] = useState(false);
  const [mobileSetupOpen, setMobileSetupOpen] = useState(false);
  const groupWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openSolo) return;
    const onPointerDown = (e: PointerEvent) => {
      if (groupWrapRef.current && !groupWrapRef.current.contains(e.target as Node)) {
        setOpenSolo(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenSolo(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openSolo]);

  const activePlane = PLANE_CATALOG.find((p) => p.id === activePlaneId) || PLANE_CATALOG[0];
  const featuredPlanes = [
    PLANE_CATALOG.find((p) => p.id === 'p_skyhawk')!,
    PLANE_CATALOG.find((p) => p.id === 'p_falcon')!,
    PLANE_CATALOG.find((p) => p.id === 'p_horizon')!,
  ];
  const activeTimeLabel =
    TIME_PRESETS.reduce((best, tp) =>
      Math.abs(tp.h - timeOfDay) < Math.abs(best.h - timeOfDay) ? tp : best
    , TIME_PRESETS[2]).label;
  const commercialDisabled = !commercialUnlocked && credits <= 0 && commercialLockBadge === '(0 CR)';

  return (
    <div
      className="fixed inset-0 z-30 flex flex-col justify-between gap-2 sm:gap-4 overflow-y-auto pointer-events-none"
      style={{
        paddingTop: 'max(10px, env(safe-area-inset-top))',
        paddingBottom: 'max(10px, env(safe-area-inset-bottom))',
        paddingLeft: 'max(10px, env(safe-area-inset-left))',
        paddingRight: 'max(10px, env(safe-area-inset-right))',
      }}
    >
      <div
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background:
            'linear-gradient(180deg, rgba(6,12,20,0.62) 0%, rgba(6,12,20,0.08) 42%, rgba(6,12,20,0.82) 100%)',
        }}
      />

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-1.5 sm:gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-xl sm:text-4xl md:text-5xl [@media(max-height:520px)]:text-xl font-bold tracking-tight text-stone-100 leading-none">
            Skyline Thunder
          </h1>
          <p className="text-[10px] sm:text-sm text-stone-300 mt-0.5 sm:mt-1 max-w-lg truncate sm:whitespace-normal">
            {rankLabel} · {activeContinentName} ({conqueredCount}/7)
            <span className="hidden sm:inline"> · {activePlane.name}</span>
          </p>
        </div>

        <div className="flex items-center gap-1 sm:gap-2 pointer-events-auto shrink-0 flex-wrap justify-end">
          <button
            type="button"
            onClick={onOpenAccount}
            className={`flex items-center gap-1 px-2 sm:px-3.5 py-1.5 sm:py-2.5 rounded-lg sm:rounded-xl border text-[11px] sm:text-sm font-semibold cursor-pointer whitespace-nowrap transition-colors ${
              activeUsername
                ? 'border-sky-400/60 text-sky-100 hover:bg-sky-500/20'
                : 'border-white/20 text-slate-200 hover:bg-white/10'
            }`}
            style={{ background: 'rgba(10, 18, 28, 0.84)' }}
            title="Optional username & password login (local profile)"
          >
            <User className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-300 shrink-0" />
            <span>{activeUsername ? `@${activeUsername}` : 'Sign In'}</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenArmory('planes')}
            className="flex items-center gap-1 px-2 sm:px-4 py-1.5 sm:py-2.5 rounded-lg sm:rounded-xl border border-amber-400/50 text-amber-100 hover:bg-amber-500/20 text-[11px] sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
            style={{ background: 'rgba(10, 18, 28, 0.84)' }}
          >
            <Award className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300 shrink-0" />
            <span className="sm:hidden">{credits} CR</span>
            <span className="hidden sm:inline">Hangar · {credits} CR</span>
          </button>
          {onOpenAchievements && (
            <button
              type="button"
              onClick={onOpenAchievements}
              className="flex items-center gap-1 px-2 sm:px-4 py-1.5 sm:py-2.5 rounded-lg sm:rounded-xl border border-emerald-400/45 text-emerald-100 hover:bg-emerald-500/20 text-[11px] sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
              style={{ background: 'rgba(10, 18, 28, 0.84)' }}
              aria-label="Achievements"
            >
              <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-300 shrink-0" />
              <span className="hidden sm:inline">Achievements</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenWorldMap}
            className="flex items-center gap-1 px-2 sm:px-4 py-1.5 sm:py-2.5 rounded-lg sm:rounded-xl border border-sky-400/50 text-sky-100 hover:bg-sky-500/20 text-[11px] sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
            style={{ background: 'rgba(10, 18, 28, 0.84)' }}
          >
            <Globe className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-400 shrink-0" />
            <span>Map ({conqueredCount}/7)</span>
          </button>
        </div>
      </div>

      {/* Bottom Controls + CTAs */}
      <div className="pointer-events-auto flex flex-col gap-1.5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-2 sm:gap-4">
          <div
            className="rounded-xl border border-white/15 p-2 sm:p-4 flex flex-col gap-1.5 sm:gap-3 max-w-4xl"
            style={{ background: 'rgba(9, 16, 26, 0.88)' }}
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
                    className={`text-left px-2 sm:px-3 py-1.5 sm:py-2.5 rounded-lg border cursor-pointer transition-colors sm:min-w-[165px] sm:flex-1 ${
                      active
                        ? 'border-sky-400 bg-sky-500/20 text-white'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 font-display font-semibold text-xs sm:text-sm">
                      <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-300 shrink-0" />
                      <span className="sm:hidden">{role.shortTitle}</span>
                      <span className="hidden sm:inline">{role.title}</span>
                    </div>
                    <div className="hidden sm:block text-[11px] text-slate-400 mt-0.5 [@media(max-height:520px)]:hidden">{role.desc}</div>
                  </button>
                );
              })}
            </div>

            {/* Mobile / Short-screen single-line Customize Toggle */}
            <button
              type="button"
              onClick={() => setMobileSetupOpen((v) => !v)}
              className="flex sm:hidden [@media(max-height:520px)]:flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/5 text-[11px] text-slate-200 cursor-pointer"
            >
              <span className="flex items-center gap-1.5 min-w-0 truncate">
                <SlidersHorizontal className="w-3 h-3 text-sky-300 shrink-0" />
                <span className="truncate">
                  {activePlane.name} · {activeTimeLabel} · {WEATHER_PRESETS[weather].label}
                </span>
              </span>
              <span className="flex items-center gap-1 text-sky-300 font-semibold shrink-0">
                <span>{mobileSetupOpen ? 'Done' : 'Edit'}</span>
                {mobileSetupOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </span>
            </button>

            {/* Hangar Aircraft & Environment Row (always visible on tall desktop, toggleable on mobile/short screens) */}
            <div
              className={`${
                mobileSetupOpen ? 'flex' : 'hidden sm:flex [@media(max-height:520px)]:hidden'
              } flex-wrap items-center gap-x-4 gap-y-2 pt-2 border-t border-white/10 text-[11px] sm:text-xs`}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-400 mr-0.5">Aircraft</span>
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
                      className={`flex items-center gap-1 px-2 py-1 rounded border cursor-pointer whitespace-nowrap ${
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
                  className="px-2 py-1 rounded border border-amber-400/50 bg-amber-500/12 text-amber-200 hover:bg-amber-500/22 cursor-pointer whitespace-nowrap font-medium"
                >
                  Hangar ({ownedPlanes.length}/{PLANE_CATALOG.length})
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1">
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

              <div className="flex flex-wrap items-center gap-1">
                <span className="text-slate-400 mr-0.5">Weather</span>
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

          <div className="flex flex-col sm:items-end gap-1.5 sm:gap-2 shrink-0" ref={groupWrapRef}>
            {rejoinServer && onRejoinServer && (
              <button
                type="button"
                onClick={onRejoinServer}
                className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg border border-emerald-400/55 text-emerald-100 hover:bg-emerald-500/20 text-[11px] sm:text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
                style={{ background: 'rgba(6, 26, 22, 0.92)' }}
              >
                <HeartHandshake className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span>Rejoin {rejoinServer.roomId} · {rejoinServer.continentName}</span>
              </button>
            )}

            {/* Secondary Modes: Solo dropdown · Online button */}
            <div className="relative flex items-center gap-1.5 w-full sm:w-auto">
              {openSolo && (
                <div
                  role="menu"
                  className="absolute bottom-full mb-2 left-0 sm:left-auto sm:right-0 w-72 max-w-[92vw] rounded-xl border border-white/15 p-2 shadow-2xl flex flex-col gap-1 z-40"
                  style={{ background: 'rgba(9, 16, 26, 0.97)' }}
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenSolo(false);
                      onStartExplore();
                    }}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-left hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Compass className="w-4 h-4 text-emerald-300 shrink-0" />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-white whitespace-nowrap">Explore</span>
                        <span className="block text-[11px] text-slate-400">Free-roam sightseeing</span>
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    disabled={commercialDisabled}
                    onClick={() => {
                      setOpenSolo(false);
                      onStartCommercial();
                    }}
                    title={commercialUnlocked ? 'Fly Commercial Routes for Credits' : commercialMissingLabel || 'Buy Horizon 737 & Turkish Voyager to unlock'}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-left transition-colors ${
                      commercialDisabled
                        ? 'opacity-55 cursor-not-allowed'
                        : 'hover:bg-white/10 cursor-pointer'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      {commercialUnlocked ? (
                        <Plane className="w-4 h-4 text-sky-300 shrink-0" />
                      ) : (
                        <Lock className={`w-4 h-4 shrink-0 ${commercialLockBadge === '(0 CR)' ? 'text-red-300' : 'text-amber-300'}`} />
                      )}
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-white whitespace-nowrap">Commercial</span>
                        <span className="block text-[11px] text-slate-400 truncate">
                          {commercialUnlocked ? 'Passenger routes for credits' : commercialMissingLabel || 'Requires 737 & A350'}
                        </span>
                      </span>
                    </span>
                    {!commercialUnlocked && (
                      <span className={`text-[11px] font-mono-num shrink-0 ${commercialLockBadge === '(0 CR)' ? 'text-red-300' : 'text-amber-300'}`}>
                        {commercialLockBadge || '737+A350'}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenSolo(false);
                      onOpenEndless();
                    }}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-left hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      {conqueredCount >= 7 ? (
                        <Flame className="w-4 h-4 text-amber-300 shrink-0" />
                      ) : (
                        <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-white whitespace-nowrap">Endless Waves</span>
                        <span className="block text-[11px] text-slate-400">
                          {conqueredCount >= 7 ? 'Airport defense · solo or co-op' : 'Beat all 7 continents to unlock'}
                        </span>
                      </span>
                    </span>
                    {conqueredCount < 7 && (
                      <span className="text-[11px] font-mono-num text-amber-300 shrink-0">{conqueredCount}/7</span>
                    )}
                  </button>
                </div>
              )}

              <button
                type="button"
                aria-expanded={openSolo}
                onClick={() => setOpenSolo((v) => !v)}
                className={`flex-1 sm:flex-initial flex items-center justify-center gap-1 px-3 sm:px-4 py-2 sm:py-2.5 rounded-lg border text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                  openSolo
                    ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100'
                    : 'border-white/20 text-slate-200 hover:border-white/35 hover:text-white'
                }`}
                style={openSolo ? undefined : { background: 'rgba(10, 18, 28, 0.88)' }}
              >
                <Compass className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-300 shrink-0" />
                <span>Solo</span>
                <ChevronUp className={`w-3.5 h-3.5 text-slate-400 transition-transform ${openSolo ? 'rotate-180' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpenSolo(false);
                  onOpenOnlineBattle('coop');
                }}
                title="Open Online Lobbies (Team Co-op, Base Race PvP & Friends)"
                className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 sm:px-5 py-2 sm:py-2.5 rounded-lg border border-sky-400/65 text-sky-100 hover:bg-sky-500/20 text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap transition-colors"
                style={{ background: 'rgba(10, 24, 40, 0.9)' }}
              >
                <Wifi className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-300 shrink-0" />
                <span>Online</span>
              </button>
            </div>

            {/* Primary Focal CTA: Campaign */}
            <button
              type="button"
              onClick={() => {
                setOpenSolo(false);
                onStart();
              }}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 sm:px-8 py-2.5 sm:py-4 [@media(max-height:520px)]:py-2 rounded-xl bg-gradient-to-b from-amber-500 to-red-600 hover:from-amber-400 hover:to-red-500 text-stone-950 font-display font-extrabold text-sm sm:text-lg tracking-wide shadow-xl cursor-pointer transition-colors whitespace-nowrap"
            >
              {playMode === 'air' ? <Plane className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" /> : playMode === 'car' ? <Car className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" /> : <User className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />}
              <span>Campaign</span>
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
