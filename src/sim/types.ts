import type { PlayMode } from './combatTypes';

export type AircraftId = 'skyhawk' | 'falcon' | 'horizon';
export type CameraMode = 'chase' | 'cockpit' | 'wing' | 'orbit' | 'tower';
export type WeatherPreset = 'clear' | 'fair' | 'overcast' | 'storm' | 'fog';
export type SpawnId = 'kslv_runway' | 'kslv_approach' | 'kbay_runway' | 'kmnt_approach' | 'scenic_cruise';
export type FlightPhase = 'menu' | 'flying' | 'crashed';

export interface AircraftSpec {
  id: AircraftId;
  name: string;
  category: string;
  cruiseKts: number;
  maxKts: number;
  stallKts: number;
  maxThrust: number; // Newtons-equivalent scaled force
  mass: number;
  wingArea: number;
  liftSlope: number;
  baseDrag: number;
  maxPitchRate: number; // rad/s
  maxRollRate: number;
  maxYawRate: number;
  gearHeight: number; // distance from model origin to bottom of wheels
  hasRetractableGear: boolean;
  engineType: 'prop' | 'jet' | 'airliner';
  liveryAccent: string;
  cockpitOffset: [number, number, number]; // local x,y,z eye position
  wingCamOffset: [number, number, number];
  chaseDistance: number;
  chaseHeight: number;
  description: string;
}

export const AIRCRAFT_SPECS: Record<AircraftId, AircraftSpec> = {
  skyhawk: {
    id: 'skyhawk',
    name: 'Skyhawk 172',
    category: 'Touring Prop',
    cruiseKts: 122,
    maxKts: 158,
    stallKts: 45,
    maxThrust: 22,
    mass: 1.0,
    wingArea: 1.18,
    liftSlope: 1.05,
    baseDrag: 0.036,
    maxPitchRate: 1.15,
    maxRollRate: 1.65,
    maxYawRate: 0.72,
    gearHeight: 1.65,
    hasRetractableGear: false,
    engineType: 'prop',
    liveryAccent: '#e0a426',
    cockpitOffset: [-0.32, 0.78, -0.25],
    wingCamOffset: [4.2, 0.85, 0.9],
    chaseDistance: 15,
    chaseHeight: 4.5,
    description: 'High-wing single propeller trainer. Steady, forgiving, ideal for bush strips.',
  },
  falcon: {
    id: 'falcon',
    name: 'Falcon F-16',
    category: 'Supersonic Jet',
    cruiseKts: 380,
    maxKts: 620,
    stallKts: 105,
    maxThrust: 92,
    mass: 1.35,
    wingArea: 0.92,
    liftSlope: 0.88,
    baseDrag: 0.022,
    maxPitchRate: 1.85,
    maxRollRate: 2.9,
    maxYawRate: 0.85,
    gearHeight: 1.85,
    hasRetractableGear: true,
    engineType: 'jet',
    liveryAccent: '#38bdf8',
    cockpitOffset: [0, 0.98, -2.1],
    wingCamOffset: [4.6, 0.65, 2.2],
    chaseDistance: 18,
    chaseHeight: 4.8,
    description: 'Agile swept-wing jet with variable afterburner and crisp high-speed roll.',
  },
  horizon: {
    id: 'horizon',
    name: 'Horizon 737',
    category: 'Twinjet Airliner',
    cruiseKts: 280,
    maxKts: 430,
    stallKts: 96,
    maxThrust: 58,
    mass: 2.2,
    wingArea: 1.5,
    liftSlope: 0.96,
    baseDrag: 0.028,
    maxPitchRate: 0.82,
    maxRollRate: 1.05,
    maxYawRate: 0.48,
    gearHeight: 2.95,
    hasRetractableGear: true,
    engineType: 'airliner',
    liveryAccent: '#0ea5e9',
    cockpitOffset: [0, 1.55, -8.3],
    wingCamOffset: [6.8, 1.3, 4.2],
    chaseDistance: 34,
    chaseHeight: 9.2,
    description: 'Twin-engine commercial narrowbody with winglets and smooth heavy momentum.',
  },
};

export interface WeatherSpec {
  id: WeatherPreset;
  label: string;
  cloudOpacity: number;
  cloudDarkness: number; // 0 bright white -> 1 dark storm
  fogMultiplier: number;
  windSpeedKts: number;
  windDirDeg: number; // direction wind blows FROM
  gustIntensity: number;
  rainIntensity: number;
  sunDim: number; // multiplier on sun intensity
}

export const WEATHER_PRESETS: Record<WeatherPreset, WeatherSpec> = {
  clear: {
    id: 'clear',
    label: 'Clear Skies',
    cloudOpacity: 0.25,
    cloudDarkness: 0.0,
    fogMultiplier: 0.85,
    windSpeedKts: 4,
    windDirDeg: 270,
    gustIntensity: 0.05,
    rainIntensity: 0,
    sunDim: 1.0,
  },
  fair: {
    id: 'fair',
    label: 'Fair Weather',
    cloudOpacity: 0.72,
    cloudDarkness: 0.08,
    fogMultiplier: 1.0,
    windSpeedKts: 10,
    windDirDeg: 300,
    gustIntensity: 0.16,
    rainIntensity: 0,
    sunDim: 0.92,
  },
  overcast: {
    id: 'overcast',
    label: 'Overcast',
    cloudOpacity: 0.94,
    cloudDarkness: 0.42,
    fogMultiplier: 1.75,
    windSpeedKts: 16,
    windDirDeg: 240,
    gustIntensity: 0.28,
    rainIntensity: 0,
    sunDim: 0.48,
  },
  storm: {
    id: 'storm',
    label: 'Storm Front',
    cloudOpacity: 0.98,
    cloudDarkness: 0.72,
    fogMultiplier: 2.3,
    windSpeedKts: 28,
    windDirDeg: 215,
    gustIntensity: 0.65,
    rainIntensity: 1.0,
    sunDim: 0.28,
  },
  fog: {
    id: 'fog',
    label: 'Alpine Mist',
    cloudOpacity: 0.65,
    cloudDarkness: 0.25,
    fogMultiplier: 3.4,
    windSpeedKts: 6,
    windDirDeg: 180,
    gustIntensity: 0.08,
    rainIntensity: 0.15,
    sunDim: 0.58,
  },
};

export interface AirportDef {
  id: string;
  icao: string;
  name: string;
  x: number;
  z: number;
  elevation: number; // meters
  headingDeg: number; // runway heading (direction toward -Z rotated clockwise by heading)
  runwayLength: number; // meters
  runwayWidth: number; // meters
  hasTower: boolean;
  hasCity: boolean;
  towerOffset: [number, number, number]; // local x,y,z relative to airport center
}

export interface FlightTelemetry {
  airspeedKts: number;
  groundSpeedKts: number;
  altitudeFt: number;
  aglFt: number;
  headingDeg: number;
  pitchDeg: number;
  rollDeg: number;
  verticalSpeedFpm: number;
  throttle: number; // 0..1
  flaps: number; // 0, 1, 2 (0, 15, 30 deg)
  gearDown: boolean;
  braking: boolean;
  stalling: boolean;
  onGround: boolean;
  autopilot: boolean;
  apAltitudeFt: number;
  apHeadingDeg: number;
  posX: number;
  posZ: number;
  gForce: number;
  angleOfAttackDeg: number;
  nearestAirportIcao: string;
  nearestAirportDistNm: number;
  nearestAirportBearingDeg: number;
  ilsDeviation: number; // -1..1 localizer for nearest runway
  glideDeviation: number; // -1..1 glideslope
  waypointsPassed: number;
  totalWaypoints: number;
  nextWaypointDistNm: number;
  nextWaypointBearingDeg: number;
  lastLandingMessage: string | null;
  lastLandingSeverity: 'good' | 'warn' | 'bad' | null;
  crashReason: string | null;
  windSpeedKts: number;
  windDirDeg: number;
  trim: number; // -1..1
}

export interface SimControlState {
  aircraft: AircraftId;
  playMode: PlayMode;
  camera: CameraMode;
  weather: WeatherPreset;
  timeOfDay: number; // 0..24 hours
  autoDayNight: boolean; // automatic 10-minute 24h day/night cycle
  muted: boolean;
  paused: boolean;
  hudVisible: boolean;
  mapVisible: boolean;
  waypointsEnabled: boolean;
  mouseYoke: boolean;
}
