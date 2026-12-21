import { useRef, useState } from 'react';
import { Car, Crosshair, Flame, Plane, Rocket, User } from 'lucide-react';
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
  onChangeInput: (patch: Partial<TouchInputState>) => void;
  onModeSwitch: (mode: PlayMode) => void;
}

export function MobileControls({
  mode,
  missileReady,
  onChangeInput,
  onModeSwitch,
}: MobileControlsProps) {
  const padRef = useRef<HTMLDivElement>(null);
  const activePointerId = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const maxRadius = 42;

  const updateStick = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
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

  const holdButtonProps = (key: keyof Pick<TouchInputState, 'firePrimary' | 'fireSecondary' | 'boost' | 'action' | 'throttleUp' | 'throttleDown' | 'ads'>) => ({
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

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between"
      style={{
        paddingLeft: 'max(14px, env(safe-area-inset-left))',
        paddingRight: 'max(14px, env(safe-area-inset-right))',
        paddingBottom: 'max(28px, env(safe-area-inset-bottom))',
      }}
    >
      {/* Left Thumbstick + Quick Air/Car/Foot Mode Pills */}
      <div className="pointer-events-auto flex flex-col items-start gap-2.5">
        <div className="flex items-center gap-1 rounded-lg border border-white/15 p-0.5" style={{ background: 'rgba(10, 18, 28, 0.72)' }}>
          {([
            { id: 'air', icon: Plane, label: 'Air' },
            { id: 'car', icon: Car, label: 'Car' },
            { id: 'foot', icon: User, label: 'Foot' },
          ] as const).map((item) => {
            const Icon = item.icon;
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onModeSwitch(item.id);
                }}
                className={`flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold cursor-pointer ${
                  active ? 'bg-sky-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                <Icon className="w-3 h-3" />
                {item.label}
              </button>
            );
          })}
        </div>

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
          className="relative w-28 h-28 rounded-full border-2 border-white/25 touch-none flex items-center justify-center"
          style={{ background: 'rgba(10, 18, 28, 0.45)' }}
        >
          <div className="absolute w-10 h-10 rounded-full border border-white/15" />
          <div
            className="w-12 h-12 rounded-full border-2 border-sky-300 shadow-lg"
            style={{
              background: 'rgba(56, 189, 248, 0.45)',
              transform: `translate(${knob.x}px, ${knob.y}px)`,
            }}
          />
        </div>
      </div>

      {/* Right Touch Action Cluster */}
      <div className="pointer-events-auto flex flex-col items-end gap-2 touch-none">
        {/* Top Row: Throttle / Boost / Jump */}
        <div className="flex items-center gap-2">
          {mode === 'air' ? (
            <>
              <button
                type="button"
                {...holdButtonProps('throttleDown')}
                className="w-12 h-11 rounded-xl border border-white/20 text-slate-200 font-display font-bold text-xs active:bg-white/20 touch-none"
                style={{ background: 'rgba(10, 18, 28, 0.68)' }}
              >
                THR-
              </button>
              <button
                type="button"
                {...holdButtonProps('throttleUp')}
                className="w-12 h-11 rounded-xl border border-sky-400/50 text-sky-200 font-display font-bold text-xs active:bg-sky-500/35 touch-none"
                style={{ background: 'rgba(10, 18, 28, 0.68)' }}
              >
                THR+
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                {...holdButtonProps('action')}
                className="px-3 h-11 rounded-xl border border-white/20 text-slate-200 font-display font-bold text-xs active:bg-white/25 touch-none"
                style={{ background: 'rgba(10, 18, 28, 0.68)' }}
              >
                {mode === 'car' ? 'BRK' : 'JUMP'}
              </button>
              <button
                type="button"
                {...holdButtonProps('boost')}
                className="px-3 h-11 rounded-xl border border-sky-400/50 text-sky-200 font-display font-bold text-xs flex items-center gap-1 active:bg-sky-500/35 touch-none"
                style={{ background: 'rgba(10, 18, 28, 0.68)' }}
              >
                <Flame className="w-3.5 h-3.5" />
                {mode === 'car' ? 'BOOST' : 'RUN'}
              </button>
              {mode === 'foot' && (
                <button
                  type="button"
                  {...holdButtonProps('ads')}
                  className="px-3 h-11 rounded-xl border border-amber-400/60 text-amber-200 font-display font-bold text-xs active:bg-amber-500/35 touch-none"
                  style={{ background: 'rgba(10, 18, 28, 0.68)' }}
                >
                  ADS
                </button>
              )}
            </>
          )}
        </div>

        {/* Bottom Row: Secondary (Missile/Shell/RPG) + Primary FIRE */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            {...holdButtonProps('fireSecondary')}
            className={`w-14 h-14 rounded-full border-2 flex flex-col items-center justify-center font-display font-bold text-[10px] touch-none ${
              missileReady
                ? 'border-amber-300 text-amber-100 active:bg-amber-400/45'
                : 'border-white/20 text-slate-400 opacity-65'
            }`}
            style={{ background: missileReady ? 'rgba(180, 83, 9, 0.55)' : 'rgba(10, 18, 28, 0.58)' }}
          >
            <Rocket className="w-4 h-4 mb-0.5" />
            {mode === 'air' ? 'MSL' : mode === 'car' ? 'SHL' : 'RPG'}
          </button>

          <button
            type="button"
            {...holdButtonProps('firePrimary')}
            className="w-20 h-20 rounded-full border-2 border-sky-300 text-white flex flex-col items-center justify-center font-display font-bold text-xs shadow-xl active:scale-95 active:bg-sky-400/55 touch-none"
            style={{ background: 'rgba(14, 165, 233, 0.5)' }}
          >
            <Crosshair className="w-6 h-6 mb-0.5" />
            FIRE
          </button>
        </div>
      </div>
    </div>
  );
}
