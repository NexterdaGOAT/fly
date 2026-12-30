import { useEffect, useRef, useState } from 'react';
import { Camera, Car, Crosshair, Flame, HeartPulse, Plane, RefreshCw, Rocket, User } from 'lucide-react';
import type { PlayMode } from '../sim/combatTypes';

export interface TouchInputState {
  moveX: number; // -1..1 (roll/steer/strafe)
  moveY: number; // -1..1 (+1 = forward/up, -1 = back/down)
  firePrimary: boolean;
  fireSecondary: boolean;
  boost: boolean; // sprint in foot, boost in car
  action: boolean; // jump in foot, brake in car
  throttleUp: boolean;
  throttleDown: boolean;
  ads: boolean;
}

export const EMPTY_TOUCH_INPUT: TouchInputState = {
  moveX: 0,
  moveY: 0,
  firePrimary: false,
  fireSecondary: false,
  boost: false,
  action: false,
  throttleUp: false,
  throttleDown: false,
  ads: false,
};

interface MobileControlsProps {
  mode: PlayMode;
  missileReady: boolean;
  exploreMode?: boolean;
  commercialMode?: boolean;
  bandages?: number;
  canHeal?: boolean;
  flaresReady?: boolean;
  onChangeInput: (patch: Partial<TouchInputState>) => void;
  onModeSwitch: (mode: PlayMode) => void;
  onUseBandage?: () => void;
  onDeployFlares?: () => void;
  onReload?: () => void;
  onCycleCamera?: () => void;
  cameraIsThirdPerson?: boolean;
}

export function MobileControls({
  mode,
  missileReady,
  exploreMode = false,
  commercialMode = false,
  bandages = 0,
  canHeal = false,
  flaresReady = false,
  onChangeInput,
  onModeSwitch,
  onUseBandage,
  onDeployFlares,
  onReload,
  onCycleCamera,
  cameraIsThirdPerson = true,
}: MobileControlsProps) {
  const padRef = useRef<HTMLDivElement>(null);
  const activePointerId = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [adsOn, setAdsOn] = useState(false);

  useEffect(() => {
    if (mode !== 'foot' || exploreMode) {
      setAdsOn(false);
      onChangeInput({ ads: false });
    }
  }, [mode, exploreMode, onChangeInput]);

  const updateStick = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxRadius = Math.max(26, rect.width * 0.36);
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnob({ x: dx, y: dy });
    onChangeInput({
      moveX: Number((dx / maxRadius).toFixed(3)),
      moveY: Number((-dy / maxRadius).toFixed(3)),
    });
  };

  const resetStick = () => {
    activePointerId.current = null;
    setKnob({ x: 0, y: 0 });
    onChangeInput({ moveX: 0, moveY: 0 });
  };

  const holdButtonProps = (
    key: keyof Pick<
      TouchInputState,
      'firePrimary' | 'fireSecondary' | 'boost' | 'action' | 'throttleUp' | 'throttleDown' | 'ads'
    >
  ) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      onChangeInput({ [key]: true });
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      onChangeInput({ [key]: false });
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      onChangeInput({ [key]: false });
    },
  });

  const tapStop = (fn?: () => void) => (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    fn?.();
  };

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between gap-2 select-none"
      style={{
        paddingLeft: 'max(10px, env(safe-area-inset-left))',
        paddingRight: 'max(10px, env(safe-area-inset-right))',
        paddingBottom: 'max(14px, env(safe-area-inset-bottom))',
      }}
    >
      {/* Left Thumbstick + Quick Air/Car/Foot Mode Pills */}
      <div className="pointer-events-auto flex flex-col items-start gap-2 touch-none">
        {!commercialMode && (
          <div
            className="flex items-center gap-0.5 rounded-xl border border-white/15 p-0.5"
            style={{ background: 'rgba(10, 18, 28, 0.78)' }}
          >
            {(
              [
                { id: 'air', icon: Plane, label: 'Air' },
                { id: 'car', icon: Car, label: 'Car' },
                { id: 'foot', icon: User, label: 'Foot' },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onPointerDown={tapStop(() => onModeSwitch(item.id))}
                  className={`flex items-center gap-1 px-2 max-[420px]:px-1.5 min-h-[36px] max-[420px]:min-h-[34px] rounded-lg text-[11px] max-[420px]:text-[10px] font-semibold cursor-pointer touch-none whitespace-nowrap ${
                    active ? 'bg-sky-500 text-slate-950' : 'text-slate-200 active:bg-white/10'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 max-[420px]:w-3 max-[420px]:h-3 shrink-0" />
                  {item.label}
                </button>
              );
            })}
          </div>
        )}

        <div
          ref={padRef}
          onPointerDown={(e) => {
            e.stopPropagation();
            activePointerId.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateStick(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (activePointerId.current !== e.pointerId) return;
            e.stopPropagation();
            updateStick(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (activePointerId.current !== e.pointerId) return;
            e.stopPropagation();
            resetStick();
          }}
          onPointerCancel={(e) => {
            if (activePointerId.current !== e.pointerId) return;
            e.stopPropagation();
            resetStick();
          }}
          className="relative w-[84px] h-[84px] min-[421px]:w-24 min-[421px]:h-24 sm:w-28 sm:h-28 [@media(max-height:520px)]:w-24 [@media(max-height:520px)]:h-24 rounded-full border-2 border-white/25 touch-none flex items-center justify-center"
          style={{ background: 'rgba(10, 18, 28, 0.44)' }}
        >
          <div className="absolute w-8 h-8 min-[421px]:w-9 min-[421px]:h-9 sm:w-10 sm:h-10 rounded-full border border-white/15" />
          <div
            className="w-9 h-9 min-[421px]:w-10 min-[421px]:h-10 sm:w-12 sm:h-12 [@media(max-height:520px)]:w-10 [@media(max-height:520px)]:h-10 rounded-full border-2 border-sky-300 shadow-lg"
            style={{
              background: 'rgba(56, 189, 248, 0.48)',
              transform: `translate(${knob.x}px, ${knob.y}px)`,
            }}
          />
        </div>
      </div>

      {/* Right Touch Action Cluster */}
      <div className="pointer-events-auto flex flex-col items-end gap-1.5 sm:gap-2 touch-none max-w-[calc(100vw-114px)] [@media(max-height:520px)]:max-w-none">
        {/* Top Row: Throttle / Boost / Jump / ADS / Reload / Camera */}
        <div className="flex flex-wrap justify-end items-center gap-1 sm:gap-1.5">
          {mode === 'air' ? (
            <>
              {!exploreMode && !commercialMode && onDeployFlares && (
                <button
                  type="button"
                  onPointerDown={tapStop(onDeployFlares)}
                  disabled={!flaresReady}
                  className={`px-2.5 h-10 [@media(max-height:520px)]:h-9 rounded-xl border font-display font-bold text-[11px] touch-none transition-colors ${
                    flaresReady
                      ? 'border-amber-400/80 text-amber-200 active:bg-amber-500/35'
                      : 'border-white/15 text-slate-500 opacity-70'
                  }`}
                  style={{ background: 'rgba(10, 18, 28, 0.78)' }}
                  aria-label="Deploy Flares"
                >
                  FLR
                </button>
              )}
              {onCycleCamera && (
                <button
                  type="button"
                  onPointerDown={tapStop(onCycleCamera)}
                  className="w-10 h-10 [@media(max-height:520px)]:w-9 [@media(max-height:520px)]:h-9 rounded-xl border border-white/20 text-slate-200 flex items-center justify-center active:bg-white/25 touch-none"
                  style={{ background: 'rgba(10, 18, 28, 0.72)' }}
                  aria-label="Cycle Camera"
                >
                  <Camera className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                {...holdButtonProps('throttleDown')}
                className="w-11 sm:w-12 h-10 [@media(max-height:520px)]:h-9 rounded-xl border border-white/20 text-slate-200 font-display font-bold text-[11px] sm:text-xs active:bg-white/25 touch-none"
                style={{ background: 'rgba(10, 18, 28, 0.72)' }}
              >
                THR-
              </button>
              <button
                type="button"
                {...holdButtonProps('throttleUp')}
                className="w-11 sm:w-12 h-10 [@media(max-height:520px)]:h-9 rounded-xl border border-sky-400/55 text-sky-200 font-display font-bold text-[11px] sm:text-xs active:bg-sky-500/35 touch-none"
                style={{ background: 'rgba(10, 18, 28, 0.72)' }}
              >
                THR+
              </button>
            </>
          ) : (
            <>
              {mode === 'foot' && onCycleCamera && (
                <button
                  type="button"
                  onPointerDown={tapStop(onCycleCamera)}
                  className={`px-2.5 h-10 [@media(max-height:520px)]:h-9 rounded-xl border text-xs font-display font-bold flex items-center gap-1 active:bg-white/25 touch-none ${
                    cameraIsThirdPerson ? 'border-sky-400/70 text-sky-200' : 'border-white/20 text-slate-200'
                  }`}
                  style={{ background: cameraIsThirdPerson ? 'rgba(12, 74, 110, 0.78)' : 'rgba(10, 18, 28, 0.72)' }}
                  aria-label="Toggle 1st/3rd Person View"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{cameraIsThirdPerson ? '3P' : '1P'}</span>
                </button>
              )}
              {mode === 'foot' && onReload && !exploreMode && (
                <button
                  type="button"
                  onPointerDown={tapStop(onReload)}
                  className="w-10 h-10 [@media(max-height:520px)]:w-9 [@media(max-height:520px)]:h-9 rounded-xl border border-white/20 text-slate-200 flex items-center justify-center active:bg-white/25 touch-none"
                  style={{ background: 'rgba(10, 18, 28, 0.72)' }}
                  aria-label="Reload Weapon"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                {...holdButtonProps('action')}
                className="px-3 h-10 [@media(max-height:520px)]:h-9 rounded-xl border border-white/20 text-slate-200 font-display font-bold text-xs active:bg-white/25 touch-none"
                style={{ background: 'rgba(10, 18, 28, 0.72)' }}
              >
                {mode === 'car' ? 'BRK' : 'JUMP'}
              </button>
              <button
                type="button"
                {...holdButtonProps('boost')}
                className="px-2.5 h-10 [@media(max-height:520px)]:h-9 rounded-xl border border-sky-400/55 text-sky-200 font-display font-bold text-xs flex items-center gap-1 active:bg-sky-500/35 touch-none"
                style={{ background: 'rgba(10, 18, 28, 0.72)' }}
              >
                <Flame className="w-3.5 h-3.5" />
                {mode === 'car' ? 'BST' : 'RUN'}
              </button>
              {mode === 'foot' && !exploreMode && (
                <button
                  type="button"
                  onPointerDown={tapStop(() => {
                    setAdsOn((prev) => {
                      const next = !prev;
                      onChangeInput({ ads: next });
                      return next;
                    });
                  })}
                  className={`px-2.5 h-10 [@media(max-height:520px)]:h-9 rounded-xl border font-display font-bold text-xs touch-none transition-colors ${
                    adsOn
                      ? 'border-amber-300 text-slate-950'
                      : 'border-amber-400/60 text-amber-200 active:bg-amber-500/35'
                  }`}
                  style={{ background: adsOn ? 'rgba(251, 191, 36, 0.92)' : 'rgba(10, 18, 28, 0.72)' }}
                  aria-pressed={adsOn}
                >
                  ADS
                </button>
              )}
            </>
          )}
        </div>

        {/* Bottom Row: Heal + Secondary (Missile/Shell/RPG) + Primary FIRE */}
        {!exploreMode && !commercialMode && (
          <div className="flex items-center gap-1 min-[421px]:gap-1.5 sm:gap-2">
            {onUseBandage && (
              <button
                type="button"
                onPointerDown={tapStop(onUseBandage)}
                className={`w-10 h-10 min-[421px]:w-11 min-[421px]:h-11 sm:w-12 sm:h-12 [@media(max-height:520px)]:w-11 [@media(max-height:520px)]:h-11 rounded-full border-2 flex flex-col items-center justify-center font-mono-num text-[10px] font-bold touch-none active:scale-95 ${
                  canHeal
                    ? 'border-emerald-400 text-emerald-100 bg-emerald-600/50'
                    : 'border-white/20 text-slate-300 opacity-65 bg-slate-900/55'
                }`}
                aria-label="Use Bandage"
              >
                <HeartPulse className="w-3.5 h-3.5 leading-none" />
                <span className="text-[9px] leading-tight">{bandages}</span>
              </button>
            )}

            <button
              type="button"
              {...holdButtonProps('fireSecondary')}
              className={`w-11 h-11 min-[421px]:w-12 min-[421px]:h-12 sm:w-14 sm:h-14 [@media(max-height:520px)]:w-12 [@media(max-height:520px)]:h-12 rounded-full border-2 flex flex-col items-center justify-center font-display font-bold text-[9px] min-[421px]:text-[10px] touch-none active:scale-95 ${
                missileReady
                  ? 'border-amber-300 text-amber-100 active:bg-amber-400/45'
                  : 'border-white/20 text-slate-400 opacity-65'
              }`}
              style={{ background: missileReady ? 'rgba(180, 83, 9, 0.6)' : 'rgba(10, 18, 28, 0.6)' }}
            >
              <Rocket className="w-3.5 h-3.5 min-[421px]:w-4 min-[421px]:h-4 mb-0.5" />
              {mode === 'air' ? 'MSL' : mode === 'car' ? 'SHL' : 'RPG'}
            </button>

            <button
              type="button"
              {...holdButtonProps('firePrimary')}
              className="w-[62px] h-[62px] min-[421px]:w-[68px] min-[421px]:h-[68px] sm:w-[78px] sm:h-[78px] [@media(max-height:520px)]:w-16 [@media(max-height:520px)]:h-16 rounded-full border-2 border-sky-300 text-white flex flex-col items-center justify-center font-display font-bold text-[10px] min-[421px]:text-[11px] sm:text-xs shadow-xl active:scale-95 active:bg-sky-400/60 touch-none"
              style={{ background: 'rgba(14, 165, 233, 0.54)' }}
            >
              <Crosshair className="w-5 h-5 sm:w-6 sm:h-6 [@media(max-height:520px)]:w-5 [@media(max-height:520px)]:h-5 mb-0.5" />
              FIRE
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
