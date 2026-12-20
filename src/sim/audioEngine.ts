import type { AircraftId } from './types';

/**
 * Zero-dependency Web Audio procedural flight sound engine:
 * - Piston propeller hum & blade thump (Skyhawk)
 * - Turbine whine + jet roar (Falcon / Horizon)
 * - Dynamic airflow wind rush
 * - Stall warning horn, gear clunk, touchdown chirp, waypoint chime
 */
export class FlightAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private jetNoiseFilter: BiquadFilterNode | null = null;
  private jetNoiseGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private initialized = false;
  private muted = false;
  private stallCooldown = 0;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.28;
      this.masterGain.connect(this.ctx.destination);

      // Shared white noise buffer for jet exhaust + airflow wind
      const bufferSize = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Propeller / Turbine tonal oscillators
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;

      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'triangle';
      this.engineOsc2.frequency.value = 110;

      const engineFilter = this.ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 260;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;

      this.engineOsc.connect(engineFilter);
      this.engineOsc2.connect(engineFilter);
      engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);
      this.engineOsc.start();
      this.engineOsc2.start();

      // Jet exhaust noise loop
      const jetSrc = this.ctx.createBufferSource();
      jetSrc.buffer = noiseBuf;
      jetSrc.loop = true;
      this.jetNoiseFilter = this.ctx.createBiquadFilter();
      this.jetNoiseFilter.type = 'bandpass';
      this.jetNoiseFilter.frequency.value = 320;
      this.jetNoiseFilter.Q.value = 0.7;
      this.jetNoiseGain = this.ctx.createGain();
      this.jetNoiseGain.gain.value = 0.0;
      jetSrc.connect(this.jetNoiseFilter);
      this.jetNoiseFilter.connect(this.jetNoiseGain);
      this.jetNoiseGain.connect(this.masterGain);
      jetSrc.start();

      // Rushing wind noise loop
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'lowpass';
      this.windFilter.frequency.value = 420;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.0;
      windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.masterGain);
      windSrc.start();

      this.initialized = true;
    } catch {
      // Audio unavailable in restricted sandbox
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.28, this.ctx.currentTime, 0.06);
    }
  }

  public update(
    dt: number,
    aircraft: AircraftId,
    throttle: number,
    airspeedKts: number,
    stalling: boolean,
    active: boolean
  ): void {
    if (!this.initialized || !this.ctx || !this.engineOsc || !this.engineOsc2 || !this.engineGain || !this.jetNoiseFilter || !this.jetNoiseGain || !this.windFilter || !this.windGain) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.15);
      this.jetNoiseGain.gain.setTargetAtTime(0, now, 0.15);
      this.windGain.gain.setTargetAtTime(0, now, 0.15);
      return;
    }

    if (aircraft === 'skyhawk') {
      const freq = 42 + throttle * 64 + Math.min(20, airspeedKts * 0.08);
      this.engineOsc.frequency.setTargetAtTime(freq, now, 0.08);
      this.engineOsc2.frequency.setTargetAtTime(freq * 1.98, now, 0.08);
      this.engineGain.gain.setTargetAtTime(0.16 + throttle * 0.22, now, 0.08);
      this.jetNoiseGain.gain.setTargetAtTime(0.04 + throttle * 0.06, now, 0.1);
    } else if (aircraft === 'falcon') {
      const whine = 190 + throttle * 460;
      this.engineOsc.frequency.setTargetAtTime(whine, now, 0.09);
      this.engineOsc2.frequency.setTargetAtTime(whine * 1.5, now, 0.09);
      this.engineGain.gain.setTargetAtTime(0.045 + throttle * 0.075, now, 0.08);
      this.jetNoiseFilter.frequency.setTargetAtTime(240 + throttle * 820, now, 0.1);
      this.jetNoiseGain.gain.setTargetAtTime(0.14 + throttle * 0.42, now, 0.09);
    } else {
      const whine = 120 + throttle * 210;
      this.engineOsc.frequency.setTargetAtTime(whine, now, 0.12);
      this.engineOsc2.frequency.setTargetAtTime(whine * 2.02, now, 0.12);
      this.engineGain.gain.setTargetAtTime(0.05 + throttle * 0.06, now, 0.1);
      this.jetNoiseFilter.frequency.setTargetAtTime(190 + throttle * 480, now, 0.12);
      this.jetNoiseGain.gain.setTargetAtTime(0.11 + throttle * 0.28, now, 0.1);
    }

    const windNorm = Math.min(1, airspeedKts / 340);
    this.windFilter.frequency.setTargetAtTime(260 + windNorm * 1400, now, 0.1);
    this.windGain.gain.setTargetAtTime(windNorm * 0.24, now, 0.1);

    this.stallCooldown = Math.max(0, this.stallCooldown - dt);
    if (stalling && this.stallCooldown <= 0 && !this.muted) {
      this.playBeep(760, 0.14, 0.18, 'square');
      this.stallCooldown = 0.48;
    }
  }

  public playTouchdown(hard: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.playBeep(hard ? 85 : 140, 0.18, hard ? 0.36 : 0.22, 'triangle');
  }

  public playWaypointChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.playBeep(660, 0.14, 0.16, 'sine');
    setTimeout(() => this.playBeep(880, 0.22, 0.16, 'sine'), 90);
  }

  public playGearClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.playBeep(190, 0.08, 0.14, 'square');
  }

  public playGunShot(mode: 'air' | 'car' | 'foot'): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const freq = mode === 'air' ? 145 : mode === 'car' ? 110 : 210;
    this.playBeep(freq + Math.random() * 25, 0.055, mode === 'foot' ? 0.14 : 0.18, 'sawtooth');
  }

  public playMissileLaunch(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.playBeep(360, 0.24, 0.2, 'sawtooth');
    setTimeout(() => this.playBeep(180, 0.28, 0.18, 'triangle'), 60);
  }

  public playExplosion(loud: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.playBeep(68, loud ? 0.42 : 0.26, loud ? 0.34 : 0.18, 'triangle');
  }

  public playHitTick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.playBeep(1320, 0.035, 0.1, 'sine');
  }

  public playSectorCapture(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.playBeep(523, 0.12, 0.16, 'sine');
    setTimeout(() => this.playBeep(659, 0.16, 0.16, 'sine'), 110);
    setTimeout(() => this.playBeep(784, 0.24, 0.18, 'sine'), 220);
  }

  public playKillStreak(streak: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const base = 440 + Math.min(streak, 8) * 55;
    this.playBeep(base, 0.11, 0.16, 'triangle');
    setTimeout(() => this.playBeep(base * 1.25, 0.16, 0.18, 'sine'), 75);
  }

  public playBossKill(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.playBeep(110, 0.45, 0.32, 'sawtooth');
    setTimeout(() => this.playBeep(440, 0.18, 0.2, 'triangle'), 90);
    setTimeout(() => this.playBeep(554, 0.18, 0.2, 'triangle'), 180);
    setTimeout(() => this.playBeep(659, 0.32, 0.24, 'sine'), 270);
  }

  public playLevelUp(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playBeep(n, idx === 3 ? 0.36 : 0.14, 0.2, 'sine'), idx * 95);
    });
  }

  public playMedalChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.playBeep(784, 0.14, 0.17, 'sine');
    setTimeout(() => this.playBeep(1174, 0.28, 0.19, 'sine'), 100);
  }

  private playBeep(freq: number, dur: number, vol: number, type: OscillatorType): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start();
    osc.stop(this.ctx.currentTime + dur);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.initialized = false;
  }
}
