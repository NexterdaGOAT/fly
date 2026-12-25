import * as THREE from 'three';
import {
  AIRCRAFT_SPECS,
  WEATHER_PRESETS,
  type AircraftId,
  type FlightTelemetry,
  type SpawnId,
  type WeatherPreset,
} from './types';
import {
  AIRPORTS,
  METERS_TO_FEET,
  METERS_TO_NM,
  MPS_TO_KTS,
  SPAWN_PRESETS,
  WATER_LEVEL,
  WAYPOINTS,
  isOnAnyRunway,
} from './worldData';
import { getSurfaceHeight, getSurfaceNormal, sweepSphereVsWorld } from './collision';

export interface FlightInput {
  pitch: number; // -1 nose down .. +1 nose up
  roll: number; // -1 bank left .. +1 bank right
  yaw: number; // -1 rudder left .. +1 rudder right
  throttleDelta: number; // continuous -1..1
  brake: boolean;
}

export class FlightPhysics {
  public position = new THREE.Vector3();
  public quaternion = new THREE.Quaternion();
  public velocity = new THREE.Vector3(); // world m/s
  public aircraftId: AircraftId = 'skyhawk';
  public throttle = 0; // 0..1
  public actualThrust = 0; // lagged engine spool
  public flaps = 0; // 0, 1, 2
  public gearDown = true;
  public onGround = true;
  public autopilot = false;
  public apAltitudeFt = 1500;
  public apHeadingDeg = 0;
  public trim = 0; // -1..1
  public stalled = false;
  public crashed = false;
  public crashReason: string | null = null;
  public waypointsPassed = 0;
  public lastLandingMessage: string | null = null;
  public lastLandingSeverity: 'good' | 'warn' | 'bad' | null = null;
  public lastLandingTimer = 0;

  // Derived smoothed states for UI/visuals
  public pitchInputSmooth = 0;
  public rollInputSmooth = 0;
  public yawInputSmooth = 0;
  public gForce = 1.0;
  public aoaDeg = 0;
  public airspeedMps = 0;
  public verticalSpeedMps = 0;

  private prevOnGround = true;
  private prevVy = 0;

  // Reusable math scratch objects (zero GC in loop)
  private readonly _fwd = new THREE.Vector3();
  private readonly _up = new THREE.Vector3();
  private readonly _right = new THREE.Vector3();
  private readonly _localVel = new THREE.Vector3();
  private readonly _windVec = new THREE.Vector3();
  private readonly _airVel = new THREE.Vector3();
  private readonly _qPitch = new THREE.Quaternion();
  private readonly _qRoll = new THREE.Quaternion();
  private readonly _qYaw = new THREE.Quaternion();
  private readonly _invQ = new THREE.Quaternion();
  private readonly _euler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly _xAxis = new THREE.Vector3(1, 0, 0);
  private readonly _yAxis = new THREE.Vector3(0, 1, 0);
  private readonly _zAxis = new THREE.Vector3(0, 0, 1);

  public resetToSpawn(spawnId: SpawnId, aircraftId?: AircraftId): void {
    if (aircraftId) this.aircraftId = aircraftId;
    const spec = AIRCRAFT_SPECS[this.aircraftId];
    const preset = SPAWN_PRESETS.find((p) => p.id === spawnId) || SPAWN_PRESETS[0];

    const terrainY = Math.max(WATER_LEVEL, getSurfaceHeight(preset.x, preset.z));
    const startY = preset.airborne ? Math.max(preset.y, terrainY + 80) : terrainY + spec.gearHeight;

    this.position.set(preset.x, startY, preset.z);
    const headingRad = (-preset.headingDeg * Math.PI) / 180;
    this.quaternion.setFromEuler(new THREE.Euler(0, headingRad, 0, 'YXZ'));

    const speedMps = preset.airborne
      ? Math.max(preset.airspeedKts, spec.stallKts * 1.45) / MPS_TO_KTS
      : 0;
    this._fwd.set(0, 0, -1).applyQuaternion(this.quaternion);
    this.velocity.copy(this._fwd).multiplyScalar(speedMps);

    this.throttle = preset.airborne ? Math.max(preset.throttle, 0.58) : 0;
    this.actualThrust = this.throttle;
    this.flaps = preset.flaps;
    this.gearDown = preset.airborne ? preset.gearDown : true;
    this.onGround = !preset.airborne;
    this.prevOnGround = this.onGround;
    this.autopilot = false;
    this.apAltitudeFt = Math.round(startY * METERS_TO_FEET);
    this.apHeadingDeg = preset.headingDeg;
    this.trim = 0;
    this.stalled = false;
    this.crashed = false;
    this.crashReason = null;
    this.pitchInputSmooth = 0;
    this.rollInputSmooth = 0;
    this.yawInputSmooth = 0;
    this.gForce = 1.0;
    this.aoaDeg = 0;
    this.airspeedMps = speedMps;
    this.verticalSpeedMps = 0;
    this.lastLandingMessage = null;
    this.lastLandingSeverity = null;
    this.lastLandingTimer = 0;
  }

  public toggleGear(): void {
    const spec = AIRCRAFT_SPECS[this.aircraftId];
    if (!spec.hasRetractableGear || this.onGround) return;
    this.gearDown = !this.gearDown;
  }

  public cycleFlaps(dir: number): void {
    this.flaps = Math.max(0, Math.min(2, this.flaps + dir));
  }

  public toggleAutopilot(): void {
    if (this.crashed) return;
    if (this.onGround) {
      this.autopilot = false;
      this.lastLandingMessage = 'Take off first to engage Autopilot';
      this.lastLandingSeverity = 'warn';
      this.lastLandingTimer = 2.6;
      return;
    }
    this.autopilot = !this.autopilot;
    if (this.autopilot) {
      this.apAltitudeFt = Math.round((this.position.y * METERS_TO_FEET) / 50) * 50;
      this.apHeadingDeg = this.getHeadingDeg();
      this.lastLandingMessage = `Autopilot ON · ${this.apAltitudeFt.toLocaleString()} ft · HDG ${Math.round(this.apHeadingDeg).toString().padStart(3, '0')}°`;
      this.lastLandingSeverity = 'good';
      this.lastLandingTimer = 3.0;
    } else {
      this.lastLandingMessage = 'Autopilot OFF';
      this.lastLandingSeverity = 'warn';
      this.lastLandingTimer = 2.2;
    }
  }

  public getHeadingDeg(): number {
    this._fwd.set(0, 0, -1).applyQuaternion(this.quaternion);
    const rad = Math.atan2(this._fwd.x, -this._fwd.z);
    return (THREE.MathUtils.radToDeg(rad) + 360) % 360;
  }

  public step(
    dt: number,
    elapsed: number,
    input: FlightInput,
    weatherId: WeatherPreset,
    exploreMode = false
  ): {
    justTouchedDown: boolean;
    touchdownSpeedFpm: number;
    passedWaypoint: boolean;
    justCrashed: boolean;
  } {
    let justTouchedDown = false;
    let touchdownSpeedFpm = 0;
    let passedWaypoint = false;
    let justCrashed = false;

    if (this.crashed) {
      return { justTouchedDown, touchdownSpeedFpm, passedWaypoint, justCrashed };
    }

    const clampedDt = Math.min(dt, 0.05);
    const spec = AIRCRAFT_SPECS[this.aircraftId];
    const weather = WEATHER_PRESETS[weatherId];

    if (this.lastLandingTimer > 0) {
      this.lastLandingTimer -= clampedDt;
      if (this.lastLandingTimer <= 0) {
        this.lastLandingMessage = null;
        this.lastLandingSeverity = null;
      }
    }

    // Throttle & engine spool lag (jets spool slower than props)
    this.throttle = THREE.MathUtils.clamp(this.throttle + input.throttleDelta * 0.55 * clampedDt, 0, 1);
    const spoolRate = spec.engineType === 'prop' ? 3.8 : spec.engineType === 'jet' ? 2.4 : 1.7;
    this.actualThrust = THREE.MathUtils.lerp(this.actualThrust, this.throttle, 1 - Math.exp(-spoolRate * clampedDt));

    // Local axes
    this._fwd.set(0, 0, -1).applyQuaternion(this.quaternion).normalize();
    this._up.set(0, 1, 0).applyQuaternion(this.quaternion).normalize();
    this._right.set(1, 0, 0).applyQuaternion(this.quaternion).normalize();

    // Wind & gusts
    const windRad = (weather.windDirDeg * Math.PI) / 180;
    const gust =
      (Math.sin(elapsed * 0.7) * 0.5 + Math.cos(elapsed * 1.9) * 0.5) * weather.gustIntensity * 9;
    const windMps = Math.max(0, weather.windSpeedKts / MPS_TO_KTS + gust);
    this._windVec.set(-Math.sin(windRad) * windMps, 0, Math.cos(windRad) * windMps);

    // Air-relative velocity
    this._airVel.copy(this.velocity).sub(this._windVec);
    this._invQ.copy(this.quaternion).invert();
    this._localVel.copy(this._airVel).applyQuaternion(this._invQ);

    const forwardSpeed = Math.max(0, -this._localVel.z);
    const airspeed = this._airVel.length();
    this.airspeedMps = airspeed;
    const airspeedKts = airspeed * MPS_TO_KTS;

    // Angle of Attack (degrees)
    const aoaRad = forwardSpeed > 4 ? Math.atan2(-this._localVel.y, forwardSpeed) : 0;
    this.aoaDeg = THREE.MathUtils.radToDeg(aoaRad);

    // Autopilot smooth altitude & heading hold
    let pitchCmd = input.pitch;
    let rollCmd = input.roll;
    let yawCmd = input.yaw;

    if (this.autopilot && !this.onGround) {
      if (Math.abs(input.pitch) > 0.15 || Math.abs(input.roll) > 0.15) {
        // User overrides autopilot gently
      } else {
        const altFt = this.position.y * METERS_TO_FEET;
        const altErr = this.apAltitudeFt - altFt;
        const targetPitchDeg = THREE.MathUtils.clamp(altErr * 0.04, -12, 12);
        this._euler.setFromQuaternion(this.quaternion, 'YXZ');
        const curPitchDeg = THREE.MathUtils.radToDeg(this._euler.x);
        const curRollDeg = THREE.MathUtils.radToDeg(this._euler.z);
        pitchCmd = THREE.MathUtils.clamp((targetPitchDeg - curPitchDeg) * 0.14, -0.75, 0.75);

        const curHdg = this.getHeadingDeg();
        let hdgErr = ((this.apHeadingDeg - curHdg + 540) % 360) - 180;
        const targetBankDeg = THREE.MathUtils.clamp(-hdgErr * 0.9, -24, 24);
        rollCmd = THREE.MathUtils.clamp((curRollDeg - targetBankDeg) * 0.08, -0.7, 0.7);
      }
      // Gentle cruise throttle floor while Autopilot holds altitude & heading (respects manual throttle-down / fuel cutoff)
      if (input.throttleDelta === 0 && this.throttle > 0.05 && this.throttle < 0.58) {
        this.throttle = THREE.MathUtils.lerp(this.throttle, 0.58, 1 - Math.exp(-1.5 * clampedDt));
      }
    }

    // Smooth control surface input response
    const ctrlDamp = 1 - Math.exp(-9 * clampedDt);
    this.pitchInputSmooth = THREE.MathUtils.lerp(this.pitchInputSmooth, pitchCmd, ctrlDamp);
    this.rollInputSmooth = THREE.MathUtils.lerp(this.rollInputSmooth, rollCmd, ctrlDamp);
    this.yawInputSmooth = THREE.MathUtils.lerp(this.yawInputSmooth, yawCmd, ctrlDamp);

    // Control effectiveness scales with dynamic airspeed
    const authority = THREE.MathUtils.clamp(airspeedKts / (spec.stallKts * 1.1), 0.08, 1.15);
    const highSpeedDamp = airspeedKts > spec.cruiseKts ? THREE.MathUtils.clamp(spec.cruiseKts / airspeedKts, 0.62, 1) : 1;

    // Stall physics
    const stallThreshold = spec.stallKts * (1 - this.flaps * 0.09);
    const isAirborneSlow = !this.onGround && airspeedKts < stallThreshold && this.position.y - getSurfaceHeight(this.position.x, this.position.z) > 12;
    this.stalled = isAirborneSlow || (!this.onGround && this.aoaDeg > 19.5 && airspeedKts < spec.cruiseKts * 0.95);

    if (this.onGround) {
      // Ground steering & takeoff rotation
      const steerRate = THREE.MathUtils.clamp(this.velocity.length() / 16, 0, 1) * 1.15;
      const groundYaw = (-this.yawInputSmooth - this.rollInputSmooth * 0.4) * steerRate;
      this._qYaw.setFromAxisAngle(this._yAxis, groundYaw * clampedDt);
      this.quaternion.premultiply(this._qYaw);

      this._euler.setFromQuaternion(this.quaternion, 'YXZ');
      // Only allow pitching nose UP once close to rotation speed (Vr)
      const canRotate = airspeedKts > stallThreshold * 0.78;
      let targetPitchRate = 0;
      if (canRotate && this.pitchInputSmooth > 0) {
        targetPitchRate = this.pitchInputSmooth * spec.maxPitchRate * 0.72 * clampedDt;
      } else if (this.pitchInputSmooth < 0 && this._euler.x > 0) {
        targetPitchRate = this.pitchInputSmooth * spec.maxPitchRate * clampedDt;
      }
      this._euler.x = THREE.MathUtils.clamp(this._euler.x + targetPitchRate, -0.02, 0.24);
      this._euler.z = THREE.MathUtils.lerp(this._euler.z, 0, 1 - Math.exp(-8 * clampedDt));
      this.quaternion.setFromEuler(this._euler);
    } else {
      // Airborne 6-DOF rotation: pitch, roll, coordinated turn yaw
      const rollRate = -this.rollInputSmooth * spec.maxRollRate * authority * highSpeedDamp;
      let pitchRate = (this.pitchInputSmooth + this.trim * 0.25) * spec.maxPitchRate * authority * highSpeedDamp;

      // Natural stall nose-drop recovery
      if (this.stalled) {
        pitchRate -= 0.42;
      }

      // Gentle turbulence roll/pitch kicks in stormy weather
      const turb = weather.gustIntensity * (0.3 + Math.min(0.7, airspeedKts / 250));
      const turbRoll = Math.sin(elapsed * 3.1 + this.position.x * 0.01) * turb * 0.14;
      const turbPitch = Math.cos(elapsed * 2.4 + this.position.z * 0.01) * turb * 0.07;

      // Coordinated bank-to-turn yaw
      this._euler.setFromQuaternion(this.quaternion, 'YXZ');
      const bankAngle = this._euler.z;
      const autoTurnYaw = Math.sin(bankAngle) * (12 / Math.max(25, airspeed)) * 0.85;
      const yawRate = -this.yawInputSmooth * spec.maxYawRate * authority + autoTurnYaw;

      this._qPitch.setFromAxisAngle(this._xAxis, (pitchRate + turbPitch) * clampedDt);
      this._qRoll.setFromAxisAngle(this._zAxis, (rollRate + turbRoll) * clampedDt);
      this._qYaw.setFromAxisAngle(this._yAxis, yawRate * clampedDt);

      this.quaternion.multiply(this._qRoll).multiply(this._qPitch);
      this.quaternion.premultiply(this._qYaw).normalize();
    }

    // Recompute axes after rotation
    this._fwd.set(0, 0, -1).applyQuaternion(this.quaternion).normalize();
    this._up.set(0, 1, 0).applyQuaternion(this.quaternion).normalize();
    this._right.set(1, 0, 0).applyQuaternion(this.quaternion).normalize();

    // Aerodynamic forces
    const g = 9.81;
    const thrustAccel = (this.actualThrust * spec.maxThrust) / spec.mass;

    // Lift curve: scales with v^2, AoA, flaps, and subtle ground effect
    const groundY = Math.max(WATER_LEVEL, getSurfaceHeight(this.position.x, this.position.z));
    const agl = Math.max(0, this.position.y - groundY - spec.gearHeight);
    const groundEffect = 1 + 0.16 * Math.exp(-agl / 14);
    const flapLift = this.flaps * 0.24;
    const stallLiftDrop = this.stalled ? 0.42 : 1.0;

    // Baseline trim speed where lift == weight at 0 deg pitch
    const refSpeedMps = (spec.stallKts * 1.18) / MPS_TO_KTS;
    const qRatio = Math.min(2.6, (forwardSpeed / refSpeedMps) ** 2);
    const aoaFactor = THREE.MathUtils.clamp(1 + aoaRad * 3.4, 0.1, 2.25);
    const liftAccel =
      g * qRatio * (0.72 + flapLift) * aoaFactor * spec.liftSlope * groundEffect * stallLiftDrop;

    // Parasitic + induced + flaps + gear + brake drag
    const gearDrag = this.gearDown && spec.hasRetractableGear ? 0.012 : 0;
    const flapDrag = this.flaps * 0.018;
    const brakeDrag = input.brake ? (this.onGround ? 0.48 : 0.085) : 0;
    const totalDragCoeff = spec.baseDrag + gearDrag + flapDrag + brakeDrag + (this.stalled ? 0.06 : 0);
    const maxSpeedMps = spec.maxKts / MPS_TO_KTS;
    const speedRatio = airspeed / maxSpeedMps;
    const dragAccel = totalDragCoeff * airspeed * (0.35 + speedRatio * 1.65) + (this.onGround ? (input.brake ? 14 : 0.9) : 0);

    // Sum acceleration vector
    const ax = this._fwd.x * thrustAccel + this._up.x * liftAccel - this._airVel.x * dragAccel * 0.18;
    const ay = this._fwd.y * thrustAccel + this._up.y * liftAccel - g - this._airVel.y * dragAccel * 0.18;
    const az = this._fwd.z * thrustAccel + this._up.z * liftAccel - this._airVel.z * dragAccel * 0.18;

    this.velocity.x += ax * clampedDt;
    this.velocity.y += ay * clampedDt;
    this.velocity.z += az * clampedDt;

    // Smoothly align velocity vector slightly toward nose (weathervane aerodynamic stability)
    if (!this.onGround && forwardSpeed > 10) {
      const targetSpeed = THREE.MathUtils.clamp(this.velocity.length(), 8, maxSpeedMps * 1.06);
      const blend = 1 - Math.exp(-(this.stalled ? 0.8 : 2.8) * clampedDt);
      this._airVel.copy(this._fwd).multiplyScalar(targetSpeed);
      this.velocity.lerp(this._airVel, blend);
    }

    // Clamp max airspeed gently
    const spdNow = this.velocity.length();
    if (spdNow > maxSpeedMps * 1.08) {
      this.velocity.multiplyScalar((maxSpeedMps * 1.08) / spdNow);
    }

    // Apply rolling friction along ground
    if (this.onGround) {
      const rollFric = input.brake ? 0.96 : 0.996;
      this.velocity.x *= Math.pow(rollFric, clampedDt * 60);
      this.velocity.z *= Math.pow(rollFric, clampedDt * 60);
      if (this.throttle < 0.02 && this.velocity.length() < 0.6) {
        this.velocity.set(0, 0, 0);
      }
      // Keep velocity aligned with nosewheel direction on runway
      const groundSpd = Math.hypot(this.velocity.x, this.velocity.z);
      if (groundSpd > 0.2) {
        const horizFwdX = this._fwd.x;
        const horizFwdZ = this._fwd.z;
        const len = Math.hypot(horizFwdX, horizFwdZ) || 1;
        this.velocity.x = (horizFwdX / len) * groundSpd;
        this.velocity.z = (horizFwdZ / len) * groundSpd;
      }
    }

    // Integrate position (save previous point for swept terrain & building collision)
    const prevX = this.position.x;
    const prevY = this.position.y;
    const prevZ = this.position.z;
    this.position.x += this.velocity.x * clampedDt;
    this.position.y += this.velocity.y * clampedDt;
    this.position.z += this.velocity.z * clampedDt;

    // Softly wrap / turn around far world boundaries (12km radius)
    const distFromOrigin = Math.hypot(this.position.x, this.position.z);
    if (distFromOrigin > 11600) {
      const nx = this.position.x / distFromOrigin;
      const nz = this.position.z / distFromOrigin;
      this.position.x = nx * 11600;
      this.position.z = nz * 11600;
    }

    // Smooth G-force meter
    const instantG = 1 + (this.velocity.y - this.prevVy) / Math.max(0.01, clampedDt * g);
    this.gForce = THREE.MathUtils.lerp(this.gForce, THREE.MathUtils.clamp(instantG, -2.5, 9.0), 1 - Math.exp(-8 * clampedDt));
    this.prevVy = this.velocity.y;
    this.verticalSpeedMps = THREE.MathUtils.lerp(this.verticalSpeedMps, this.velocity.y, 1 - Math.exp(-8 * clampedDt));

    // 1. Swept Solid Building / Airport / Landmark / Base Collision (ignore hidden combat bases in Explore Mode)
    const airHitRadius = this.onGround ? 5.2 : 6.2;
    const bHit = sweepSphereVsWorld(
      prevX,
      prevY,
      prevZ,
      this.position.x,
      this.position.y,
      this.position.z,
      airHitRadius,
      exploreMode
    );
    if (bHit.hit) {
      const impactSpeed = this.velocity.length();
      // Push aircraft cleanly out of the obstacle surface
      const pushMag = Math.max(bHit.pushDist + 0.8, 1.2);
      this.position.x = bHit.hx + bHit.nx * pushMag;
      this.position.y = bHit.hy + bHit.ny * pushMag;
      this.position.z = bHit.hz + bHit.nz * pushMag;

      if (exploreMode || (this.onGround && impactSpeed < 22)) {
        // Forgiving deflection in Explore Mode or low-speed ground taxi bump
        const vn = this.velocity.x * bHit.nx + this.velocity.y * bHit.ny + this.velocity.z * bHit.nz;
        if (vn < 0) {
          const bounce = exploreMode ? 1.55 : 1.15;
          this.velocity.x -= bHit.nx * vn * bounce;
          this.velocity.y -= bHit.ny * vn * bounce;
          this.velocity.z -= bHit.nz * vn * bounce;
        }
        if (exploreMode && !this.onGround && this.velocity.y < 8) {
          this.velocity.y = Math.max(this.velocity.y, 12);
        }
        this.lastLandingMessage = bHit.label ? `Solid wall · ${bHit.label}` : 'Solid obstacle';
        this.lastLandingSeverity = 'warn';
        this.lastLandingTimer = 2.0;
      } else {
        this.crashed = true;
        this.crashReason = bHit.label
          ? `Collision with ${bHit.label}.`
          : 'Building impact — pulled off course.';
        justCrashed = true;
      }
    }

    // 2. Swept Terrain / Cliff & Water Contact / Touchdown Rating / Crash Detection
    let rawTerrain = getSurfaceHeight(this.position.x, this.position.z);
    if (!this.crashed && !this.onGround) {
      const stepDist = Math.hypot(this.position.x - prevX, this.position.z - prevZ);
      const tSamples = Math.max(1, Math.min(8, Math.ceil(stepDist / 14)));
      for (let s = 1; s < tSamples; s++) {
        const t = s / tSamples;
        const sx = prevX + (this.position.x - prevX) * t;
        const sy = prevY + (this.position.y - prevY) * t;
        const sz = prevZ + (this.position.z - prevZ) * t;
        const sH = Math.max(WATER_LEVEL, getSurfaceHeight(sx, sz));
        if (sy <= sH + spec.gearHeight) {
          this.position.x = sx;
          this.position.z = sz;
          this.position.y = sH + spec.gearHeight;
          rawTerrain = getSurfaceHeight(sx, sz);
          break;
        }
      }
    }
    const overWater = rawTerrain < WATER_LEVEL;
    const surfaceY = Math.max(WATER_LEVEL, rawTerrain);
    const minY = surfaceY + spec.gearHeight;

    this.prevOnGround = this.onGround;

    if (!this.crashed && this.position.y <= minY) {
      const descentFpm = Math.abs(Math.min(0, this.velocity.y)) * METERS_TO_FEET * 60;
      this._euler.setFromQuaternion(this.quaternion, 'YXZ');
      const bankDeg = Math.abs(THREE.MathUtils.radToDeg(this._euler.z));
      const pitchDeg = Math.abs(THREE.MathUtils.radToDeg(this._euler.x));
      const onRunway = isOnAnyRunway(this.position.x, this.position.z);
      const surfNorm = { x: 0, y: 1, z: 0 };
      if (!overWater) getSurfaceNormal(this.position.x, this.position.z, surfNorm);
      const steepCliff = !overWater && surfNorm.y < 0.72 && !this.prevOnGround;

      this.position.y = minY;

      if (exploreMode && !this.prevOnGround && (overWater || steepCliff || descentFpm > 950 || (!this.gearDown && spec.hasRetractableGear))) {
        // Gentle Explore Mode bounce off mountains/water so sightseeing stays frustration-free
        this.position.y = minY + 6;
        this.velocity.x += surfNorm.x * 16;
        this.velocity.z += surfNorm.z * 16;
        this.velocity.y = Math.max(22, Math.abs(this.velocity.y) * 0.45);
        this.onGround = false;
        this._euler.x = Math.max(0.08, this._euler.x);
        this._euler.z *= 0.4;
        this.quaternion.setFromEuler(this._euler);
        this.lastLandingMessage = overWater ? 'Skimmed water — pulled up' : 'Deflected off terrain — press L to land';
        this.lastLandingSeverity = 'warn';
        this.lastLandingTimer = 2.2;
      } else if (!this.prevOnGround && descentFpm > 35) {
        if (overWater) {
          this.crashed = true;
          this.crashReason = 'Water impact — ditching outside runway.';
          justCrashed = true;
        } else if (steepCliff) {
          this.crashed = true;
          this.crashReason = 'Mountain terrain impact.';
          justCrashed = true;
        } else if (!this.gearDown && spec.hasRetractableGear) {
          this.crashed = true;
          this.crashReason = 'Belly landing — landing gear was retracted.';
          justCrashed = true;
        } else if (bankDeg > 32 || pitchDeg > 30 || descentFpm > 1350) {
          this.crashed = true;
          this.crashReason =
            bankDeg > 32
              ? 'Excessive wing bank on touchdown.'
              : pitchDeg > 30
                ? 'Steep nose impact with terrain.'
                : `Hard impact (${Math.round(descentFpm)} fpm vertical speed).`;
          justCrashed = true;
        } else {
          justTouchedDown = true;
          touchdownSpeedFpm = descentFpm;
          this.autopilot = false;
          this.lastLandingTimer = 6.5;
          if (descentFpm < 180) {
            this.lastLandingMessage = `Butter landing · ${Math.round(descentFpm)} fpm${onRunway ? ' on runway' : ' off-strip'}`;
            this.lastLandingSeverity = 'good';
          } else if (descentFpm < 420) {
            this.lastLandingMessage = `Smooth touchdown · ${Math.round(descentFpm)} fpm`;
            this.lastLandingSeverity = 'good';
          } else if (descentFpm < 750) {
            this.lastLandingMessage = `Firm landing · ${Math.round(descentFpm)} fpm`;
            this.lastLandingSeverity = 'warn';
          } else {
            this.lastLandingMessage = `Hard landing · ${Math.round(descentFpm)} fpm`;
            this.lastLandingSeverity = 'bad';
          }
        }
      }

      if (!this.crashed && !exploreMode) {
        if (this.velocity.y < 0) this.velocity.y = 0;
        this.onGround = true;
        this._euler.z = THREE.MathUtils.lerp(this._euler.z, 0, 1 - Math.exp(-10 * clampedDt));
        if (this._euler.x < -0.02) this._euler.x = -0.02;
        this.quaternion.setFromEuler(this._euler);
      } else if (!this.crashed && exploreMode && this.position.y <= minY + 0.5) {
        if (this.velocity.y < 0) this.velocity.y = 0;
        this.onGround = true;
        this._euler.z = THREE.MathUtils.lerp(this._euler.z, 0, 1 - Math.exp(-10 * clampedDt));
        if (this._euler.x < -0.02) this._euler.x = -0.02;
        this.quaternion.setFromEuler(this._euler);
      }
    } else if (this.position.y > minY + 0.45) {
      this.onGround = false;
    }

    // Check active waypoint gate pass
    if (this.waypointsPassed < WAYPOINTS.length) {
      const wp = WAYPOINTS[this.waypointsPassed];
      const d = Math.hypot(this.position.x - wp.x, this.position.y - wp.y, this.position.z - wp.z);
      if (d < 85) {
        this.waypointsPassed++;
        passedWaypoint = true;
        this.lastLandingMessage = `Gate ${wp.id} cleared · ${wp.label}`;
        this.lastLandingSeverity = 'good';
        this.lastLandingTimer = 3.2;
      }
    }

    return { justTouchedDown, touchdownSpeedFpm, passedWaypoint, justCrashed };
  }

  public getTelemetry(weatherId: WeatherPreset): FlightTelemetry {
    const weather = WEATHER_PRESETS[weatherId];
    const groundY = Math.max(WATER_LEVEL, getSurfaceHeight(this.position.x, this.position.z));
    const spec = AIRCRAFT_SPECS[this.aircraftId];
    this._euler.setFromQuaternion(this.quaternion, 'YXZ');

    // Nearest airport calculations + ILS localizer/glideslope
    let nearest = AIRPORTS[0];
    let bestDist = Infinity;
    for (const ap of AIRPORTS) {
      const d = Math.hypot(this.position.x - ap.x, this.position.z - ap.z);
      if (d < bestDist) {
        bestDist = d;
        nearest = ap;
      }
    }
    const bearingToAp = (THREE.MathUtils.radToDeg(Math.atan2(nearest.x - this.position.x, -(nearest.z - this.position.z))) + 360) % 360;

    // Simple ILS deviation relative to nearest runway centerline
    const apRad = (nearest.headingDeg * Math.PI) / 180;
    const dx = this.position.x - nearest.x;
    const dz = this.position.z - nearest.z;
    const localX = dx * Math.cos(apRad) + dz * Math.sin(apRad);
    const localZ = -dx * Math.sin(apRad) + dz * Math.cos(apRad);
    const ilsDeviation = THREE.MathUtils.clamp(localX / 260, -1, 1);
    const targetGlideAlt = nearest.elevation + Math.max(0, localZ - nearest.runwayLength * 0.35) * 0.055;
    const glideDeviation = THREE.MathUtils.clamp((this.position.y - targetGlideAlt) / 140, -1, 1);

    // Next waypoint navigation
    const nextWp = WAYPOINTS[Math.min(this.waypointsPassed, WAYPOINTS.length - 1)];
    const wpDist = Math.hypot(nextWp.x - this.position.x, nextWp.z - this.position.z);
    const wpBearing = (THREE.MathUtils.radToDeg(Math.atan2(nextWp.x - this.position.x, -(nextWp.z - this.position.z))) + 360) % 360;

    return {
      airspeedKts: Math.round(this.airspeedMps * MPS_TO_KTS),
      groundSpeedKts: Math.round(Math.hypot(this.velocity.x, this.velocity.z) * MPS_TO_KTS),
      altitudeFt: Math.round(this.position.y * METERS_TO_FEET),
      aglFt: Math.max(0, Math.round((this.position.y - groundY - spec.gearHeight) * METERS_TO_FEET)),
      headingDeg: Math.round(this.getHeadingDeg()) % 360,
      pitchDeg: Math.round(THREE.MathUtils.radToDeg(this._euler.x) * 10) / 10,
      rollDeg: Math.round(-THREE.MathUtils.radToDeg(this._euler.z) * 10) / 10,
      verticalSpeedFpm: Math.round(this.verticalSpeedMps * METERS_TO_FEET * 60),
      throttle: this.throttle,
      flaps: this.flaps,
      gearDown: this.gearDown,
      braking: false,
      stalling: this.stalled,
      onGround: this.onGround,
      autopilot: this.autopilot,
      apAltitudeFt: this.apAltitudeFt,
      apHeadingDeg: Math.round(this.apHeadingDeg) % 360,
      posX: this.position.x,
      posZ: this.position.z,
      gForce: Math.round(this.gForce * 10) / 10,
      angleOfAttackDeg: Math.round(this.aoaDeg * 10) / 10,
      nearestAirportIcao: nearest.icao,
      nearestAirportDistNm: Math.round(bestDist * METERS_TO_NM * 10) / 10,
      nearestAirportBearingDeg: Math.round(bearingToAp) % 360,
      ilsDeviation,
      glideDeviation,
      waypointsPassed: this.waypointsPassed,
      totalWaypoints: WAYPOINTS.length,
      nextWaypointDistNm: Math.round(wpDist * METERS_TO_NM * 10) / 10,
      nextWaypointBearingDeg: Math.round(wpBearing) % 360,
      lastLandingMessage: this.lastLandingMessage,
      lastLandingSeverity: this.lastLandingSeverity,
      crashReason: this.crashReason,
      windSpeedKts: weather.windSpeedKts,
      windDirDeg: weather.windDirDeg,
      trim: this.trim,
    };
  }
}
