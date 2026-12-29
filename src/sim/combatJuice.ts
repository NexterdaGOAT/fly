export interface CombatShakeSample {
  x: number;
  y: number;
  z: number;
}

/**
 * Zero-allocation helper managing exponential camera shake impulses,
 * subtle hit-stop time dilation, and kill/capture flash timers.
 */
export class CombatJuiceState {
  public shake = 0;
  public hitStopRemaining = 0;
  public flashTimer = 0;
  private flashDuration = 0.14;
  private phase = 0;

  public addShake(amount: number, maxShake = 3.2): void {
    this.shake = Math.min(maxShake, this.shake + amount);
  }

  public triggerHitStop(seconds: number): void {
    this.hitStopRemaining = Math.max(this.hitStopRemaining, Math.min(0.085, seconds));
  }

  public triggerFlash(duration = 0.14): void {
    this.flashDuration = Math.max(0.06, duration);
    this.flashTimer = Math.max(this.flashTimer, duration);
  }

  /**
   * Advances juice timers and returns a gentle simulation time-scale factor
   * (1.0 normally, temporarily 0.35 during micro hit-stop).
   */
  public step(rawDt: number): number {
    this.phase += rawDt * 42;
    this.shake *= Math.exp(-9.5 * rawDt);
    if (this.shake < 0.008) this.shake = 0;

    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - rawDt);
    }

    if (this.hitStopRemaining > 0) {
      this.hitStopRemaining = Math.max(0, this.hitStopRemaining - rawDt);
      return 0.35;
    }
    return 1.0;
  }

  public sampleShake(out: CombatShakeSample): CombatShakeSample {
    if (this.shake <= 0) {
      out.x = 0;
      out.y = 0;
      out.z = 0;
      return out;
    }
    const mag = this.shake * 0.48;
    out.x = (Math.sin(this.phase * 1.13) + Math.cos(this.phase * 2.41) * 0.45) * mag;
    out.y = (Math.cos(this.phase * 1.37) + Math.sin(this.phase * 2.09) * 0.4) * mag;
    out.z = Math.sin(this.phase * 1.71) * mag * 0.4;
    return out;
  }

  public getFlashIntensity(): number {
    if (this.flashTimer <= 0) return 0;
    return Math.min(1, this.flashTimer / this.flashDuration);
  }

  public reset(): void {
    this.shake = 0;
    this.hitStopRemaining = 0;
    this.flashTimer = 0;
  }
}
