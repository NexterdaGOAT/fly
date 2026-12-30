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
  private engineBusGain: GainNode | null = null;
  private sfxBusGain: GainNode | null = null;
  private musicBusGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private jetNoiseFilter: BiquadFilterNode | null = null;
  private jetNoiseGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private fireLoopSrc: AudioBufferSourceNode | null = null;
  private fireLoopGain: GainNode | null = null;
  private fireCrackleTimer: number | null = null;
  private fireActive = false;
  private initialized = false;
  private muted = false;
  private stallCooldown = 0;
  private rwrCooldown = 0;
  private musicStepTimer = 0;
  private musicStepIdx = 0;
  private volMaster = 0.78;
  private volEngines = 0.75;
  private volSfx = 0.9;
  private volMusic = 0.55;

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
      this.masterGain.gain.value = this.muted ? 0 : this.volMaster * 0.36;
      this.masterGain.connect(this.ctx.destination);

      this.engineBusGain = this.ctx.createGain();
      this.engineBusGain.gain.value = this.volEngines;
      this.engineBusGain.connect(this.masterGain);

      this.sfxBusGain = this.ctx.createGain();
      this.sfxBusGain.gain.value = this.volSfx;
      this.sfxBusGain.connect(this.masterGain);

      this.musicBusGain = this.ctx.createGain();
      this.musicBusGain.gain.value = this.volMusic;
      this.musicBusGain.connect(this.masterGain);

      // Shared white noise buffer for jet exhaust + airflow wind + crash explosions
      const bufferSize = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuf = noiseBuf;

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
      this.engineGain.connect(this.engineBusGain);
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
      this.jetNoiseGain.connect(this.engineBusGain);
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
      this.windGain.connect(this.engineBusGain);
      windSrc.start();

      this.initialized = true;
    } catch {
      // Audio unavailable in restricted sandbox
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : this.volMaster * 0.36, this.ctx.currentTime, 0.06);
    }
  }

  public setVolumeMix(mix: { master: number; engines: number; sfx: number; music: number }): void {
    this.volMaster = Math.max(0, Math.min(1, mix.master));
    this.volEngines = Math.max(0, Math.min(1, mix.engines));
    this.volSfx = Math.max(0, Math.min(1, mix.sfx));
    this.volMusic = Math.max(0, Math.min(1, mix.music));
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volMaster * 0.36, now, 0.05);
    }
    if (this.engineBusGain) this.engineBusGain.gain.setTargetAtTime(this.volEngines, now, 0.05);
    if (this.sfxBusGain) this.sfxBusGain.gain.setTargetAtTime(this.volSfx, now, 0.05);
    if (this.musicBusGain) this.musicBusGain.gain.setTargetAtTime(this.volMusic, now, 0.05);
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

  public playGunShot(mode: 'air' | 'car' | 'foot', weaponSound?: string): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const out = this.sfxBusGain || this.masterGain;

    // Noise burst helper for crisp realistic gunpowder crack
    const fireNoise = (freq: number, q: number, dur: number, vol: number, type: BiquadFilterType = 'bandpass') => {
      if (!this.ctx || !this.noiseBuf) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const flt = this.ctx.createBiquadFilter();
      flt.type = type;
      flt.frequency.setValueAtTime(freq, now);
      flt.Q.value = q;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(flt);
      flt.connect(g);
      g.connect(out);
      src.start(now, Math.random() * 0.8, dur + 0.02);
    };

    const s = weaponSound || mode;
    if (s === 'shotgun') {
      // Heavy chesty buckshot boom + crisp scatter hiss
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.16);
      g.gain.setValueAtTime(0.42, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.2);
      fireNoise(1200, 0.7, 0.22, 0.38, 'lowpass');
      fireNoise(3200, 1.2, 0.07, 0.22, 'highpass');
      return;
    }
    if (s === 'sniper') {
      // Thunderous .50 BMG rifle crack + supersonic whip
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.24);
      g.gain.setValueAtTime(0.36, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.28);
      fireNoise(1650, 0.9, 0.28, 0.36, 'lowpass');
      fireNoise(4200, 1.8, 0.09, 0.26, 'bandpass');
      return;
    }
    if (s === 'launcher') {
      // Hollow airburst grenade *THOOMP*
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(185, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.18);
      g.gain.setValueAtTime(0.45, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.22);
      fireNoise(520, 1.1, 0.12, 0.24, 'bandpass');
      return;
    }
    if (s === 'rail') {
      // Magnetic railgun hyper-crack + high electric discharge
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(120, now + 0.18);
      g.gain.setValueAtTime(0.28, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.22);
      fireNoise(3600, 2.2, 0.16, 0.25, 'bandpass');
      return;
    }
    if (s === 'smg') {
      fireNoise(2100 + Math.random() * 400, 1.4, 0.055, 0.18, 'bandpass');
      this.playBeep(260 + Math.random() * 35, 0.035, 0.11, 'square');
      return;
    }
    if (s === 'lmg') {
      fireNoise(1500 + Math.random() * 250, 1.0, 0.085, 0.24, 'bandpass');
      this.playBeep(175 + Math.random() * 20, 0.05, 0.16, 'sawtooth');
      return;
    }
    if (s === 'flak') {
      fireNoise(900, 0.9, 0.1, 0.26, 'bandpass');
      this.playBeep(125 + Math.random() * 20, 0.06, 0.2, 'sawtooth');
      return;
    }
    if (mode === 'air') {
      // Rapid 20/30mm aircraft autocannon punch
      fireNoise(1150 + Math.random() * 200, 1.0, 0.065, 0.22, 'lowpass');
      this.playBeep(135 + Math.random() * 22, 0.048, 0.16, 'sawtooth');
      return;
    }
    if (mode === 'car') {
      // Heavy vehicle coaxial cannon
      fireNoise(980 + Math.random() * 160, 0.9, 0.095, 0.25, 'lowpass');
      this.playBeep(108 + Math.random() * 18, 0.06, 0.18, 'sawtooth');
      return;
    }
    // Crisp tactical rifle snap
    fireNoise(1950 + Math.random() * 260, 1.2, 0.075, 0.22, 'bandpass');
    this.playBeep(205 + Math.random() * 25, 0.048, 0.13, 'sawtooth');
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

  public playCrashImpact(
    surface: 'ground' | 'water' | 'building',
    intensity = 1,
    kind: 'aircraft' | 'vehicle' | 'trooper' = 'aircraft',
    options?: { withFireAmbience?: boolean }
  ): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const amp = Math.min(1.4, Math.max(0.65, intensity));

    if (kind === 'trooper') {
      // Crisp grounded thud + subtle armor/rifle clatter (no aircraft fireball or crackling fire)
      const thud = this.ctx.createOscillator();
      const tGain = this.ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(surface === 'water' ? 110 : 95, now);
      thud.frequency.exponentialRampToValueAtTime(34, now + 0.24);
      tGain.gain.setValueAtTime(0.55 * amp, now);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      thud.connect(tGain);
      tGain.connect(this.masterGain);
      thud.start(now);
      thud.stop(now + 0.3);

      if (this.noiseBuf) {
        const cSrc = this.ctx.createBufferSource();
        cSrc.buffer = this.noiseBuf;
        const cFilter = this.ctx.createBiquadFilter();
        cFilter.type = 'bandpass';
        cFilter.frequency.setValueAtTime(surface === 'water' ? 760 : 920, now + 0.08);
        cFilter.Q.value = surface === 'water' ? 0.7 : 2.1;
        const cGain = this.ctx.createGain();
        cGain.gain.setValueAtTime(0.22 * amp, now + 0.08);
        cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        cSrc.connect(cFilter);
        cFilter.connect(cGain);
        cGain.connect(this.masterGain);
        cSrc.start(now + 0.08, Math.random() * 1.1, 0.22);
      }
      return;
    }

    // 1. Deep sub-bass impact boom (pitch sweep down)
    const subOsc = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(surface === 'water' ? 92 : 128, now);
    subOsc.frequency.exponentialRampToValueAtTime(24, now + 0.72);
    subGain.gain.setValueAtTime(0.85 * amp, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.92);
    subOsc.connect(subGain);
    subGain.connect(this.masterGain);
    subOsc.start(now);
    subOsc.stop(now + 0.95);

    // 2. Heavy punch triangle harmonic
    const punchOsc = this.ctx.createOscillator();
    const punchGain = this.ctx.createGain();
    punchOsc.type = 'triangle';
    punchOsc.frequency.setValueAtTime(surface === 'water' ? 140 : 185, now);
    punchOsc.frequency.exponentialRampToValueAtTime(38, now + 0.38);
    punchGain.gain.setValueAtTime(0.55 * amp, now);
    punchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    punchOsc.connect(punchGain);
    punchGain.connect(this.masterGain);
    punchOsc.start(now);
    punchOsc.stop(now + 0.48);

    if (this.noiseBuf) {
      // 3. Broad explosion roar / ocean splash hiss
      const roarSrc = this.ctx.createBufferSource();
      roarSrc.buffer = this.noiseBuf;
      roarSrc.loop = true;
      const roarFilter = this.ctx.createBiquadFilter();
      roarFilter.type = surface === 'water' ? 'bandpass' : 'lowpass';
      roarFilter.frequency.setValueAtTime(surface === 'water' ? 980 : 1350, now);
      roarFilter.frequency.exponentialRampToValueAtTime(surface === 'water' ? 280 : 120, now + 1.55);
      roarFilter.Q.value = surface === 'water' ? 0.55 : 0.7;
      const roarGain = this.ctx.createGain();
      roarGain.gain.setValueAtTime(0.01, now);
      roarGain.gain.linearRampToValueAtTime(0.75 * amp, now + 0.03);
      roarGain.gain.exponentialRampToValueAtTime(0.001, now + 1.75);
      roarSrc.connect(roarFilter);
      roarFilter.connect(roarGain);
      roarGain.connect(this.masterGain);
      roarSrc.start(now);
      roarSrc.stop(now + 1.8);

      // 4. Staggered metallic crunch / tearing airframe transients
      const crunchOffsets = surface === 'water' ? [0.02, 0.14] : [0.0, 0.07, 0.16, 0.28, 0.44];
      for (const offset of crunchOffsets) {
        const t = now + offset;
        const cSrc = this.ctx.createBufferSource();
        cSrc.buffer = this.noiseBuf;
        const cFilter = this.ctx.createBiquadFilter();
        cFilter.type = 'bandpass';
        cFilter.frequency.setValueAtTime((surface === 'water' ? 600 : 1200) + Math.random() * 1900, t);
        cFilter.Q.value = surface === 'water' ? 0.8 : 2.6;
        const cGain = this.ctx.createGain();
        const peak = (surface === 'water' ? 0.26 : 0.42) * amp * (1 - offset * 0.65);
        cGain.gain.setValueAtTime(peak, t);
        cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.12 + Math.random() * 0.11);
        cSrc.connect(cFilter);
        cFilter.connect(cGain);
        cGain.connect(this.masterGain);
        cSrc.start(t, Math.random() * 1.2, 0.28);
      }
    }

    const withFire = options?.withFireAmbience ?? true;
    if (withFire && surface !== 'water') {
      this.startFireAmbience();
    }
  }

  public startFireAmbience(): void {
    if (this.fireActive || !this.ctx || !this.masterGain || !this.noiseBuf) return;
    this.fireActive = true;
    try {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 340;
      filter.Q.value = 0.65;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.35);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);

      this.fireLoopSrc = src;
      this.fireLoopGain = gain;

      const scheduleCrackle = () => {
        if (!this.fireActive || !this.ctx || !this.masterGain || !this.noiseBuf) return;
        if (!this.muted) {
          const t = this.ctx.currentTime;
          const pSrc = this.ctx.createBufferSource();
          pSrc.buffer = this.noiseBuf;
          const pFilter = this.ctx.createBiquadFilter();
          pFilter.type = 'highpass';
          pFilter.frequency.value = 2100 + Math.random() * 2400;
          const pGain = this.ctx.createGain();
          const vol = 0.06 + Math.random() * 0.14;
          pGain.gain.setValueAtTime(vol, t);
          pGain.gain.exponentialRampToValueAtTime(0.001, t + 0.02 + Math.random() * 0.035);
          pSrc.connect(pFilter);
          pFilter.connect(pGain);
          pGain.connect(this.masterGain);
          pSrc.start(t, Math.random() * 1.4, 0.07);
        }
        this.fireCrackleTimer = window.setTimeout(scheduleCrackle, 80 + Math.random() * 220);
      };
      this.fireCrackleTimer = window.setTimeout(scheduleCrackle, 180);
    } catch {
      this.fireActive = false;
    }
  }

  public stopFireAmbience(): void {
    this.fireActive = false;
    if (this.fireCrackleTimer !== null) {
      window.clearTimeout(this.fireCrackleTimer);
      this.fireCrackleTimer = null;
    }
    if (this.fireLoopGain && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        this.fireLoopGain.gain.cancelScheduledValues(now);
        this.fireLoopGain.gain.setTargetAtTime(0.0001, now, 0.06);
      } catch {
        // ignore
      }
    }
    const oldSrc = this.fireLoopSrc;
    this.fireLoopSrc = null;
    this.fireLoopGain = null;
    if (oldSrc) {
      window.setTimeout(() => {
        try {
          oldSrc.stop();
          oldSrc.disconnect();
        } catch {
          // ignore already stopped
        }
      }, 220);
    }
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

  public playRwrLockTick(dt: number, active: boolean, urgency = 0.5): void {
    if (!active || !this.ctx || !this.sfxBusGain || this.muted) {
      this.rwrCooldown = 0;
      return;
    }
    this.rwrCooldown -= dt;
    if (this.rwrCooldown <= 0) {
      this.playBeep(urgency > 0.75 ? 1680 : 1240, 0.07, 0.14, 'square');
      this.rwrCooldown = urgency > 0.75 ? 0.16 : 0.34;
    }
  }

  public playFlareDeploy(): void {
    if (!this.ctx || !this.sfxBusGain || !this.noiseBuf || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1900, now);
    filter.frequency.exponentialRampToValueAtTime(620, now + 0.38);
    filter.Q.value = 1.2;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBusGain);
    src.start(now, Math.random() * 0.5, 0.45);
    this.playBeep(480, 0.06, 0.12, 'triangle');
  }

  public playIncomingHit(): void {
    if (!this.ctx || !this.sfxBusGain || this.muted) return;
    this.playBeep(92, 0.09, 0.24, 'sawtooth');
  }

  public playRadioSquelch(highPriority = false): void {
    if (!this.ctx || !this.sfxBusGain || this.muted) return;
    this.playBeep(highPriority ? 980 : 740, 0.045, 0.08, 'sine');
    setTimeout(() => this.playBeep(highPriority ? 1320 : 880, 0.055, 0.07, 'sine'), 50);
  }

  public playWingmanAck(): void {
    if (!this.ctx || !this.sfxBusGain || this.muted) return;
    this.playBeep(660, 0.06, 0.11, 'triangle');
    setTimeout(() => this.playBeep(880, 0.08, 0.11, 'triangle'), 65);
  }

  public updateAdaptiveMusic(dt: number, active: boolean, intensity: number): void {
    if (!active || !this.initialized || !this.ctx || !this.musicBusGain || this.muted || this.volMusic <= 0.01) {
      return;
    }
    const clamped = Math.max(0, Math.min(1, intensity));
    const stepInterval = clamped > 0.72 ? 0.24 : clamped > 0.35 ? 0.34 : 0.68;
    this.musicStepTimer -= dt;
    if (this.musicStepTimer > 0) return;
    this.musicStepTimer = stepInterval;

    // D minor tactical aviation ostinato — calm fifths in explore, driving pulse in battle
    const calmNotes = [146.83, 220.0, 174.61, 220.0];
    const battleNotes = [73.42, 73.42, 87.31, 73.42, 98.0, 73.42, 110.0, 82.41];
    const bossNotes = [73.42, 110.0, 73.42, 116.54, 73.42, 130.81, 87.31, 110.0];

    const pattern = clamped > 0.72 ? bossNotes : clamped > 0.35 ? battleNotes : calmNotes;
    const freq = pattern[this.musicStepIdx % pattern.length];
    this.musicStepIdx++;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = clamped > 0.35 ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(clamped > 0.72 ? 520 : clamped > 0.35 ? 360 : 280, now);

    const peakVol = clamped > 0.72 ? 0.14 : clamped > 0.35 ? 0.095 : 0.055;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peakVol, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + stepInterval * 0.92);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicBusGain);
    osc.start(now);
    osc.stop(now + stepInterval);

    // Subtle high shimmer every 4th beat on boss intensity
    if (clamped > 0.72 && this.musicStepIdx % 4 === 0) {
      const lead = this.ctx.createOscillator();
      const lGain = this.ctx.createGain();
      lead.type = 'sine';
      lead.frequency.setValueAtTime(freq * 4, now);
      lGain.gain.setValueAtTime(0.001, now);
      lGain.gain.linearRampToValueAtTime(0.045, now + 0.03);
      lGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      lead.connect(lGain);
      lGain.connect(this.musicBusGain);
      lead.start(now);
      lead.stop(now + 0.34);
    }
  }

  private playBeep(freq: number, dur: number, vol: number, type: OscillatorType): void {
    if (!this.ctx || !this.sfxBusGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(this.sfxBusGain);
    osc.start();
    osc.stop(this.ctx.currentTime + dur);
  }

  public dispose(): void {
    this.stopFireAmbience();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.initialized = false;
  }
}
