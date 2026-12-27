export type RadioPriority = 'low' | 'medium' | 'high' | 'critical';

export interface RadioMessage {
  id: number;
  speaker: 'COMMAND' | 'WING 1' | 'AWACS' | 'RWR';
  text: string;
  priority: RadioPriority;
  durationSec: number;
  timeLeft: number;
}

const PRIORITY_WEIGHT: Record<RadioPriority, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

export class RadioCommsManager {
  private current: RadioMessage | null = null;
  private nextId = 1;
  private lastKeyTime = new Map<string, number>();

  public push(
    speaker: RadioMessage['speaker'],
    text: string,
    priority: RadioPriority,
    dedupeKey: string,
    cooldownSec = 8,
    durationSec = 3.8
  ): boolean {
    const now = performance.now() / 1000;
    const prev = this.lastKeyTime.get(dedupeKey) ?? -999;
    if (now - prev < cooldownSec) return false;

    if (
      this.current &&
      this.current.timeLeft > 0.35 &&
      PRIORITY_WEIGHT[this.current.priority] > PRIORITY_WEIGHT[priority]
    ) {
      return false;
    }

    this.lastKeyTime.set(dedupeKey, now);
    this.current = {
      id: this.nextId++,
      speaker,
      text,
      priority,
      durationSec,
      timeLeft: durationSec,
    };
    return true;
  }

  public update(dt: number): RadioMessage | null {
    if (!this.current) return null;
    this.current.timeLeft -= dt;
    if (this.current.timeLeft <= 0) {
      this.current = null;
      return null;
    }
    return this.current;
  }

  public clear(): void {
    this.current = null;
    this.lastKeyTime.clear();
  }
}
