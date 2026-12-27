export type WingmanOrder = 'follow' | 'attack' | 'defend';

export interface GamepadState {
  connected: boolean;
  label: string;
  hasActivity: boolean;
  leftX: number;
  leftY: number;
  rightX: number;
  rightY: number;
  throttleUp: number; // RT 0..1
  throttleDown: number; // LT 0..1
  fireHeld: boolean;
  adsHeld: boolean;
  missilePressed: boolean;
  flarePressed: boolean;
  gearPressed: boolean;
  pausePressed: boolean;
  cameraPressed: boolean;
  modeCyclePressed: boolean;
  healPressed: boolean;
  jumpPressed: boolean;
  wingOrder: WingmanOrder | null;
}

const EMPTY_GAMEPAD_STATE: GamepadState = {
  connected: false,
  label: '',
  hasActivity: false,
  leftX: 0,
  leftY: 0,
  rightX: 0,
  rightY: 0,
  throttleUp: 0,
  throttleDown: 0,
  fireHeld: false,
  adsHeld: false,
  missilePressed: false,
  flarePressed: false,
  gearPressed: false,
  pausePressed: false,
  cameraPressed: false,
  modeCyclePressed: false,
  healPressed: false,
  jumpPressed: false,
  wingOrder: null,
};

const prevButtons = new Map<number, boolean>();

function applyDeadzone(val: number, deadzone = 0.14): number {
  const abs = Math.abs(val);
  if (abs < deadzone) return 0;
  const scaled = (abs - deadzone) / (1 - deadzone);
  return Math.sign(val) * Math.min(1, scaled * scaled * 0.35 + scaled * 0.65);
}

function pressedEdge(index: number, isDown: boolean): boolean {
  const wasDown = prevButtons.get(index) || false;
  prevButtons.set(index, isDown);
  return isDown && !wasDown;
}

export function pollGamepad(sensitivity: number, invertPitch: boolean): GamepadState {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return EMPTY_GAMEPAD_STATE;
  }
  const pads = navigator.getGamepads();
  const pad = pads.find((p): p is Gamepad => p !== null && p.connected);
  if (!pad) {
    prevButtons.clear();
    return EMPTY_GAMEPAD_STATE;
  }

  const sens = Math.max(0.4, Math.min(2.0, sensitivity));
  const rawLX = applyDeadzone(pad.axes[0] || 0);
  const rawLY = applyDeadzone(pad.axes[1] || 0) * (invertPitch ? -1 : 1);
  const rawRX = applyDeadzone(pad.axes[2] || 0) * sens;
  const rawRY = applyDeadzone(pad.axes[3] || 0) * sens;

  const btn = (i: number) => Boolean(pad.buttons[i]?.pressed);
  const btnVal = (i: number) => pad.buttons[i]?.value ?? (btn(i) ? 1 : 0);

  const lt = btnVal(6);
  const rt = btnVal(7);

  // Standard Xbox / DualSense layout:
  // A(0)=Jump/Fire alt, B(1)=Flare, X(2)=Heal/Reload, Y(3)=Cycle Mode
  // LB(4)=Missile, RB(5)=Fire, LT(6)=Brake/ADS, RT(7)=Throttle/Fire
  // Back/Select(8)=Camera, Start(9)=Pause, R3(11)=Gear
  // D-Pad: Up(12)=Attack, Left(14)=Follow, Right(15)=Defend
  const missilePressed = pressedEdge(4, btn(4));
  const flarePressed = pressedEdge(1, btn(1));
  const gearPressed = pressedEdge(11, btn(11));
  const pausePressed = pressedEdge(9, btn(9));
  const cameraPressed = pressedEdge(8, btn(8));
  const modeCyclePressed = pressedEdge(3, btn(3));
  const healPressed = pressedEdge(2, btn(2));
  const jumpPressed = pressedEdge(0, btn(0));

  let wingOrder: WingmanOrder | null = null;
  if (pressedEdge(12, btn(12))) wingOrder = 'attack';
  else if (pressedEdge(14, btn(14))) wingOrder = 'follow';
  else if (pressedEdge(15, btn(15))) wingOrder = 'defend';

  const fireHeld = btn(5) || rt > 0.45;
  const adsHeld = lt > 0.35;

  const hasActivity =
    Math.abs(rawLX) > 0.01 ||
    Math.abs(rawLY) > 0.01 ||
    Math.abs(rawRX) > 0.01 ||
    Math.abs(rawRY) > 0.01 ||
    lt > 0.08 ||
    rt > 0.08 ||
    pad.buttons.some((b) => b.pressed);

  return {
    connected: true,
    label: pad.id.replace(/\(.*?\)/g, '').trim().slice(0, 28) || 'Controller',
    hasActivity,
    leftX: rawLX,
    leftY: rawLY,
    rightX: rawRX,
    rightY: rawRY,
    throttleUp: rt,
    throttleDown: lt,
    fireHeld,
    adsHeld,
    missilePressed,
    flarePressed,
    gearPressed,
    pausePressed,
    cameraPressed,
    modeCyclePressed,
    healPressed,
    jumpPressed,
    wingOrder,
  };
}

let lastRumbleMs = 0;

export function triggerGamepadRumble(
  enabled: boolean,
  strongMagnitude: number,
  weakMagnitude: number,
  durationMs: number
): void {
  if (!enabled || typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
  const now = performance.now();
  if (now - lastRumbleMs < 60) return;
  lastRumbleMs = now;
  const pads = navigator.getGamepads();
  const pad = pads.find((p): p is Gamepad => p !== null && p.connected);
  if (!pad) return;
  const actuator = (pad as Gamepad & {
    vibrationActuator?: { playEffect?: (type: string, params: Record<string, number>) => Promise<unknown> };
  }).vibrationActuator;
  if (actuator && typeof actuator.playEffect === 'function') {
    void actuator
      .playEffect('dual-rumble', {
        startDelay: 0,
        duration: Math.min(450, Math.max(40, durationMs)),
        strongMagnitude: Math.min(1, Math.max(0, strongMagnitude)),
        weakMagnitude: Math.min(1, Math.max(0, weakMagnitude)),
      })
      .catch(() => {
        // unsupported controller
      });
  }
}
