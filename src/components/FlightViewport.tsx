import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AIRCRAFT_SPECS,
  WEATHER_PRESETS,
  type AircraftId,
  type CameraMode,
  type FlightPhase,
  type FlightTelemetry,
  type SimControlState,
  type SpawnId,
} from '../sim/types';
import type {
  BaseCaptureEvent,
  CombatTelemetry,
  KillEvent,
  LootPickupEvent,
  PlayMode,
  SavedContinentProgress,
  SavedPlayerSnapshot,
} from '../sim/combatTypes';
import { createAtmosphereSystem } from '../sim/atmosphere';
import { buildWorld } from '../sim/worldBuilder';
import { buildAircraftModel, type AircraftRig, type PlaneVisualStyle } from '../sim/aircraftModels';
import { FlightPhysics } from '../sim/flightPhysics';
import { FlightAudioEngine } from '../sim/audioEngine';
import { CombatEngine, type ModeSwitchResult } from '../sim/combatEngine';
import { CrashEffectsEngine, EnemyExplosionPool, type CrashKind, type CrashSurface } from '../sim/crashEffects';
import { CONTINENT_MAP, type ContinentId } from '../sim/continents';
import type { ArmoryMultipliers } from '../sim/progression';
import { EMPTY_TOUCH_INPUT, type TouchInputState } from './MobileControls';
import { buildFPSWeaponRig } from '../sim/fpsWeaponRig';
import type { DutyDef, PlaneDef, VehicleDef, WeaponDef } from '../sim/arsenal';
import { AIRPORTS, WATER_LEVEL } from '../sim/worldData';
import { getSolidSurfaceHeight, getSurfaceHeight, sweepSphereVsWorld } from '../sim/collision';
import { buildCityTraffic, type TrafficHitInfo } from '../sim/cityTraffic';
import { DEFAULT_GAME_SETTINGS, type GameSettings } from '../sim/gameSettings';
import { pollGamepad, triggerGamepadRumble, type WingmanOrder } from '../sim/gamepadInput';
import type { OnlineSquadmate } from '../sim/endlessOnline';
import { RemotePlayerRenderer } from '../sim/remotePlayerRenderer';
import { CombatJuiceState } from '../sim/combatJuice';

export interface FlightViewportActions {
  spawn: (spawnId: SpawnId, aircraftId?: AircraftId) => void;
  setThrottle: (t: number) => void;
  toggleGear: () => void;
  cycleFlaps: (dir: number) => void;
  toggleAutopilot: () => void;
  unlockAudio: () => void;
  resetWaypoints: () => void;
  setTrim: (trim: number) => void;
  setMode: (mode: PlayMode) => ModeSwitchResult;
  resetBattle: () => void;
  respawnPlayer: (mode: PlayMode) => void;
  loadContinent: (id: ContinentId, saved?: SavedContinentProgress | null) => void;
  getContinentSaveState: () => SavedContinentProgress;
  getPlayerSaveSnapshot: (continentId: ContinentId) => SavedPlayerSnapshot;
  restorePlayerSnapshot: (snap: SavedPlayerSnapshot) => void;
  setDiscoveredLandmarks: (names: string[]) => void;
  setCampaignBases: (count: number) => void;
  setArmoryMultipliers: (mults: ArmoryMultipliers) => void;
  setWarTier: (tier: number) => void;
  setLiveryHex: (hex: number) => void;
  playFanfare: (kind: 'level' | 'medal') => void;
  setTouchInput: (patch: Partial<TouchInputState>) => void;
  setLoadout: (weapon: WeaponDef, vehicle: VehicleDef, plane: PlaneDef, duty: DutyDef) => void;
  setExploreMode: (enabled: boolean) => void;
  setCommercialMode: (enabled: boolean) => void;
  setCommercialDestination: (airportId: string | null) => void;
  spawnAtAirport: (airportId: string) => void;
  teleportTo: (x: number, z: number) => void;
  triggerReload: () => void;
  healPlayerPercent: (pct: number) => number;
  refillAmmoPercent: (pct: number) => number;
  refillFuelPercent: (pct: number) => number;
  landOrTakeoff: () => void;
  flyToNextLandmark: () => void;
  deployFlares: () => void;
  setWingmanOrder: (order: WingmanOrder) => void;
  captureScreenshot: () => void;
  startEndless: (continentId: ContinentId, difficultyTier: number, startWave?: number) => void;
  continueEndlessWave30: () => void;
  syncEndlessHostWave: (wave: number, difficultyTier: number) => void;
  startOnlineBattle: (continentId: ContinentId) => void;
  stopOnlineBattle: () => void;
  applyRemoteBattleOwners: (baseOwners: Record<string, string>, localUid: string) => void;
  startCoopBattle: (continentId: ContinentId, initialCapturedCodes?: string[], bossDefeated?: boolean) => void;
  stopCoopBattle: () => void;
  applyRemoteCoopBases: (capturedBases: Record<string, string>, bossDefeated?: boolean) => void;
}

interface FlightViewportProps {
  simState: SimControlState;
  phase: FlightPhase;
  initialSpawn: SpawnId;
  settings?: GameSettings;
  photoMode?: boolean;
  photoFov?: number;
  onTelemetry: (t: FlightTelemetry) => void;
  onCombatTelemetry: (ct: CombatTelemetry) => void;
  onAllyBaseCaptured: (ev?: BaseCaptureEvent) => void;
  onKillEvents: (events: KillEvent[]) => void;
  onLootPickups?: (events: LootPickupEvent[]) => void;
  onUseBandage?: () => void;
  onLandmarkDiscovered?: (name: string) => void;
  onCommercialArrival?: (airportId: string, touchdownSpeedFpm: number) => void;
  onCrash: (reason: string) => void;
  onCameraCycle: () => void;
  onModeSwitch: (mode: PlayMode) => void;
  onTogglePause: () => void;
  onToggleHud: () => void;
  onToggleMute: () => void;
  onGamepadStatus?: (connected: boolean, label: string) => void;
  onRadioEvent?: (speaker: 'COMMAND' | 'WING 1' | 'AWACS' | 'RWR', text: string, priority: 'low' | 'medium' | 'high' | 'critical', key: string) => void;
  remoteSquadmates?: OnlineSquadmate[];
  remoteIsRival?: boolean;
  spectateUid?: string | null;
  onEndlessWaveClear?: (wave: number) => void;
  onEndlessWave30?: () => void;
  onActionsReady: (actions: FlightViewportActions) => void;
}

const isSoftwareGl = (() => {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

export function FlightViewport({
  simState,
  phase,
  initialSpawn,
  settings = DEFAULT_GAME_SETTINGS,
  photoMode = false,
  photoFov = 60,
  onTelemetry,
  onCombatTelemetry,
  onAllyBaseCaptured,
  onKillEvents,
  onLootPickups,
  onUseBandage,
  onLandmarkDiscovered,
  onCommercialArrival,
  onCrash,
  onCameraCycle,
  onModeSwitch,
  onTogglePause,
  onToggleHud,
  onToggleMute,
  onGamepadStatus,
  onRadioEvent,
  remoteSquadmates = [],
  remoteIsRival = false,
  spectateUid = null,
  onEndlessWaveClear,
  onEndlessWave30,
  onActionsReady,
}: FlightViewportProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const killFlashRef = useRef<HTMLDivElement>(null);
  const lowHullRef = useRef<HTMLDivElement>(null);
  const [contextLost, setContextLost] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  const simRef = useRef(simState);
  const phaseRef = useRef(phase);
  const settingsRef = useRef(settings);
  const photoModeRef = useRef(photoMode);
  const photoFovRef = useRef(photoFov);
  const telemetryCbRef = useRef(onTelemetry);
  const combatCbRef = useRef(onCombatTelemetry);
  const baseCapCbRef = useRef(onAllyBaseCaptured);
  const killCbRef = useRef(onKillEvents);
  const lootCbRef = useRef(onLootPickups);
  const bandageCbRef = useRef(onUseBandage);
  const landmarkCbRef = useRef(onLandmarkDiscovered);
  const commercialArrivalCbRef = useRef(onCommercialArrival);
  const crashCbRef = useRef(onCrash);
  const camCycleRef = useRef(onCameraCycle);
  const modeSwitchRef = useRef(onModeSwitch);
  const pauseRef = useRef(onTogglePause);
  const hudRef = useRef(onToggleHud);
  const muteRef = useRef(onToggleMute);
  const gamepadCbRef = useRef(onGamepadStatus);
  const radioCbRef = useRef(onRadioEvent);
  const remoteSquadmatesRef = useRef<OnlineSquadmate[]>(remoteSquadmates);
  const remoteIsRivalRef = useRef<boolean>(remoteIsRival);
  const spectateUidRef = useRef<string | null>(spectateUid);
  const endlessWaveClearRef = useRef(onEndlessWaveClear);
  const endlessWave30Ref = useRef(onEndlessWave30);
  const initialSpawnRef = useRef(initialSpawn);
  const touchRef = useRef<TouchInputState>({ ...EMPTY_TOUCH_INPUT });

  simRef.current = simState;
  phaseRef.current = phase;
  settingsRef.current = settings;
  photoModeRef.current = photoMode;
  photoFovRef.current = photoFov;
  telemetryCbRef.current = onTelemetry;
  combatCbRef.current = onCombatTelemetry;
  baseCapCbRef.current = onAllyBaseCaptured;
  killCbRef.current = onKillEvents;
  lootCbRef.current = onLootPickups;
  bandageCbRef.current = onUseBandage;
  landmarkCbRef.current = onLandmarkDiscovered;
  commercialArrivalCbRef.current = onCommercialArrival;
  crashCbRef.current = onCrash;
  camCycleRef.current = onCameraCycle;
  modeSwitchRef.current = onModeSwitch;
  pauseRef.current = onTogglePause;
  hudRef.current = onToggleHud;
  muteRef.current = onToggleMute;
  gamepadCbRef.current = onGamepadStatus;
  radioCbRef.current = onRadioEvent;
  remoteSquadmatesRef.current = remoteSquadmates;
  remoteIsRivalRef.current = remoteIsRival;
  spectateUidRef.current = spectateUid;
  endlessWaveClearRef.current = onEndlessWaveClear;
  endlessWave30Ref.current = onEndlessWave30;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch (err) {
      try {
        renderer = new THREE.WebGLRenderer({ antialias: false });
      } catch {
        setWebglError(err instanceof Error ? err.message : 'Unable to initialize 3D WebGL graphics.');
        return;
      }
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    const isCoarsePointer =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, isCoarsePointer ? 1.15 : 1.35)
    );
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    const fog = new THREE.FogExp2('#bdd8f2', 0.000105);
    scene.fog = fog;

    let envTex: THREE.Texture | null = null;
    try {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmremGenerator.dispose();
    } catch {
      envTex = null;
    }

    const camera = new THREE.PerspectiveCamera(
      62,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.08,
      26000
    );
    scene.add(camera);

    // MW3-style camera-mounted 1st-person weapon viewmodel
    const fpsRig = buildFPSWeaponRig();
    camera.add(fpsRig.root);

    const atmosphere = createAtmosphereSystem(scene, isSoftwareGl);
    const world = buildWorld(maxAniso, isSoftwareGl);
    scene.add(world.group);

    // Composite 3D multiplayer players (dead reckoning, callsigns, HP bars, revive beacons)
    const squadGroup = new THREE.Group();
    scene.add(squadGroup);
    const remoteRenderer = new RemotePlayerRenderer(squadGroup);
    const combatJuice = new CombatJuiceState();
    const _shakeSample = { x: 0, y: 0, z: 0 };

    // Living City Traffic Pool (batched InstancedMesh on 15x15 city road grid)
    const cityTraffic = buildCityTraffic();
    cityTraffic.setDensity(isSoftwareGl ? 0 : settingsRef.current.trafficDensity);
    scene.add(cityTraffic.group);

    // Combined-Arms Battlefield Engine (Allies vs Enemy Nation in Air, Car, & On Foot)
    const combat = new CombatEngine(isSoftwareGl);
    scene.add(combat.group);

    // Crash Physics, Debris Scatter & Multi-Stage Explosion VFX Engine (player + pooled AI kills)
    const crashFx = new CrashEffectsEngine(isSoftwareGl);
    scene.add(crashFx.group);
    const enemyCrashPool = new EnemyExplosionPool(isSoftwareGl);
    scene.add(enemyCrashPool.group);

    // Subtle wingtip contrail particle ring buffer
    const trailCount = isSoftwareGl ? 70 : 140;
    const trailPositions = new Float32Array(trailCount * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    const trailMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 2.2,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const trailPoints = new THREE.Points(trailGeo, trailMat);
    trailPoints.frustumCulled = false;
    scene.add(trailPoints);
    let trailIdx = 0;
    let lastGamepadConnected = false;

    // Aircraft model manager
    let activeAircraftId: AircraftId = simRef.current.aircraft;
    let aircraftRig: AircraftRig = buildAircraftModel(activeAircraftId, maxAniso);
    scene.add(aircraftRig.root);

    // Explore Mode Landmark Discovery Beacons (glowing emerald columns above undiscovered monuments)
    const discoveredLandmarks = new Set<string>();
    const exploreBeaconGroup = new THREE.Group();
    const beaconGeo = new THREE.CylinderGeometry(8, 12, 340, 12, 1, true);
    const beaconRingGeo = new THREE.TorusGeometry(42, 2.6, 8, 28).rotateX(Math.PI / 2);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beaconRingMat = new THREE.MeshBasicMaterial({
      color: 0x6ee7b7,
      transparent: true,
      opacity: 0.72,
    });
    let beaconEntries: Array<{ name: string; x: number; z: number; pillar: THREE.Mesh; ring: THREE.Mesh }> = [];
    let exploreModeActive = false;
    const rebuildExploreBeacons = () => {
      while (exploreBeaconGroup.children.length > 0) {
        exploreBeaconGroup.remove(exploreBeaconGroup.children[0]);
      }
      beaconEntries = world.getLandmarks().map((lm) => {
        const gy = Math.max(WATER_LEVEL, getSurfaceHeight(lm.x, lm.z));
        const pillar = new THREE.Mesh(beaconGeo, beaconMat);
        pillar.position.set(lm.x, gy + 170, lm.z);
        const ring = new THREE.Mesh(beaconRingGeo, beaconRingMat);
        ring.position.set(lm.x, gy + 28, lm.z);
        exploreBeaconGroup.add(pillar, ring);
        return { name: lm.name, x: lm.x, z: lm.z, pillar, ring };
      });
    };
    rebuildExploreBeacons();
    exploreBeaconGroup.visible = false;
    scene.add(exploreBeaconGroup);

    // Commercial Mode Destination Airport Beacon (sky-cyan pillar + pulsing ring over target runway)
    let commercialModeActive = false;
    let commercialDestId: string | null = null;
    let commercialArrived = false;
    let lastTouchdownFpm = 180;
    const commBeaconGroup = new THREE.Group();
    const commBeaconMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const commRingMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.85,
    });
    const commPillar = new THREE.Mesh(beaconGeo, commBeaconMat);
    commPillar.scale.set(1.3, 1.5, 1.3);
    const commRing = new THREE.Mesh(beaconRingGeo, commRingMat);
    commRing.scale.set(1.35, 1.35, 1);
    commBeaconGroup.add(commPillar, commRing);
    commBeaconGroup.visible = false;
    scene.add(commBeaconGroup);
    const positionCommBeacon = (airportId: string | null) => {
      commercialDestId = airportId;
      commercialArrived = false;
      const ap = airportId ? AIRPORTS.find((a) => a.id === airportId) : null;
      if (!ap || !commercialModeActive) {
        commBeaconGroup.visible = false;
        return;
      }
      const gy = Math.max(WATER_LEVEL, getSurfaceHeight(ap.x, ap.z));
      commPillar.position.set(ap.x, gy + 255, ap.z);
      commRing.position.set(ap.x, gy + 26, ap.z);
      commBeaconGroup.visible = true;
    };

    const physics = new FlightPhysics();
    physics.resetToSpawn(initialSpawnRef.current, activeAircraftId);

    const audio = new FlightAudioEngine();

    let activeLiveryHex = 0xdca12a;
    let activePlaneStyle: PlaneVisualStyle | undefined;
    let activeSoldierColors: { suitHex: number; gearHex: number; accentHex: number } = {
      suitHex: 0x3b4d3e,
      gearHex: 0x1e293b,
      accentHex: 0x38bdf8,
    };
    let activePlaneKey = '';
    let crashHidAircraft = false;
    let crashShakePending = 0;
    let wreckOrbitYaw = 0.65;
    let wreckOrbitPitch = 0.34;
    let wreckOrbitDist = 34;
    let wreckZoomScale = 1.0;

    // Pilotless runaway aircraft after exiting air mode — keeps flying or rolling (even inside bases) until crash or stop
    const ghostPlane = {
      active: false,
      airborne: true,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      quat: new THREE.Quaternion(),
      throttle: 0,
      yaw: 0,
      heightOffset: 2.0,
      rollRate: 0.35,
      age: 0,
      lastTrail: 0,
    };
    const _ghostFwd = new THREE.Vector3();
    const _ghostUp = new THREE.Vector3(0, 1, 0);
    const _ghostMat = new THREE.Matrix4();
    const _ghostTarget = new THREE.Vector3();
    const _ghostRollQuat = new THREE.Quaternion();
    const _ghostBankAngle = { v: 0 };

    const clearCrashState = (clearEnemies = false) => {
      crashFx.clear();
      if (clearEnemies) enemyCrashPool.clear();
      audio.stopFireAmbience();
      crashHidAircraft = false;
      crashShakePending = 0;
      wreckZoomScale = 1.0;
      ghostPlane.active = false;
    };

    const triggerCrashSequence = (
      surface: CrashSurface,
      kind: CrashKind,
      pos: THREE.Vector3,
      vel: THREE.Vector3,
      quat: THREE.Quaternion | undefined,
      impactSpeedMps: number
    ) => {
      const airScale =
        activeAircraftId === 'horizon' ? 1.75 : activeAircraftId === 'falcon' ? 1.15 : 0.96;
      const scale = kind === 'aircraft' ? airScale : kind === 'vehicle' ? 1.18 : 1.0;
      const hullHex =
        kind === 'trooper'
          ? activeSoldierColors.suitHex
          : kind === 'vehicle'
            ? 0x4b5563
            : activePlaneStyle?.hullHex ??
              (activeAircraftId === 'horizon' ? 0xe5ebf2 : activeAircraftId === 'falcon' ? 0x64748b : 0xf1f5f9);
      const secondaryHex =
        kind === 'trooper'
          ? activeSoldierColors.gearHex
          : kind === 'vehicle'
            ? 0x334155
            : activePlaneStyle?.secondaryHex ?? 0x475569;
      const liveryHex =
        kind === 'trooper'
          ? activeSoldierColors.accentHex
          : activePlaneStyle?.liveryHex ?? activeLiveryHex;

      crashFx.trigger({
        position: pos,
        velocity: vel,
        quaternion: quat,
        surface,
        kind,
        scale,
        hullHex,
        secondaryHex,
        liveryHex,
        impactSpeedMps: Math.max(kind === 'trooper' ? 5 : 25, impactSpeedMps),
      });

      // Mutual parked-vehicle explosion if the player crashes into their own parked tank or plane
      const parkedCarRadius = activeAircraftId === 'horizon' ? 28 : 20;
      if (kind !== 'vehicle' && combat.hasParkedCar && pos.distanceTo(combat.carPos) < parkedCarRadius) {
        const tankPos = combat.carPos.clone();
        combat.clearParkedCar();
        enemyCrashPool.trigger({
          position: tankPos,
          velocity: new THREE.Vector3(0, 6, 0),
          surface: 'ground',
          kind: 'vehicle',
          scale: 1.15,
          hullHex: 0x4b5563,
          secondaryHex: 0x334155,
          liveryHex: activeLiveryHex,
          impactSpeedMps: Math.max(28, impactSpeedMps * 0.8),
        });
      }
      if (kind !== 'aircraft' && combat.hasParkedPlane && pos.distanceTo(combat.parkedPlanePos) < 22) {
        const pPos = combat.parkedPlanePos.clone();
        combat.clearParkedPlane();
        enemyCrashPool.trigger({
          position: pPos,
          velocity: new THREE.Vector3(0, 8, 0),
          surface: 'ground',
          kind: 'aircraft',
          scale: airScale,
          hullHex: activePlaneStyle?.hullHex ?? 0x64748b,
          secondaryHex: activePlaneStyle?.secondaryHex ?? 0x475569,
          liveryHex: activePlaneStyle?.liveryHex ?? activeLiveryHex,
          impactSpeedMps: Math.max(32, impactSpeedMps * 0.85),
        });
      }

      const intensity = THREE.MathUtils.clamp(impactSpeedMps / 70, 0.85, 1.35) * (kind === 'aircraft' ? 1.15 : 0.9);
      audio.playCrashImpact(surface, intensity, kind);
      crashShakePending = kind === 'aircraft' ? 2.1 : kind === 'vehicle' ? 1.45 : 0.45;
      if (kind === 'aircraft') crashHidAircraft = true;

      // Frame initial orbit camera from a dramatic side-rear three-quarter angle
      if (kind === 'trooper') {
        wreckOrbitYaw = groundAimYaw + 0.65;
        wreckOrbitPitch = 0.56;
        wreckOrbitDist = 6.2;
      } else {
        if (vel.lengthSq() > 4) {
          wreckOrbitYaw = Math.atan2(-vel.x, -vel.z) + 0.7;
        } else {
          wreckOrbitYaw = 0.65;
        }
        wreckOrbitPitch = surface === 'water' ? 0.36 : 0.3;
        const specNow = AIRCRAFT_SPECS[activeAircraftId];
        wreckOrbitDist = kind === 'aircraft' ? Math.max(26, specNow.chaseDistance * 1.65) : 24;
      }
      wreckZoomScale = 1.0;
    };

    const swapAircraft = (nextId: AircraftId, styleOverride?: PlaneVisualStyle, planeKey?: string) => {
      const nextKey = planeKey ?? activePlaneKey;
      if (nextId === activeAircraftId && nextKey === activePlaneKey) return;
      scene.remove(aircraftRig.root);
      aircraftRig.dispose();
      activeAircraftId = nextId;
      if (styleOverride !== undefined) activePlaneStyle = styleOverride;
      if (planeKey !== undefined) activePlaneKey = planeKey;
      const useStyle = activePlaneStyle && (planeKey !== undefined || !planeKey) ? activePlaneStyle : undefined;
      aircraftRig = buildAircraftModel(nextId, maxAniso, useStyle);
      aircraftRig.setAccentColor(activeLiveryHex);
      scene.add(aircraftRig.root);
      physics.aircraftId = nextId;
      if (nextId === 'skyhawk') physics.gearDown = true;
      if (physics.onGround) {
        const gy = Math.max(WATER_LEVEL, getSurfaceHeight(physics.position.x, physics.position.z));
        physics.position.y = gy + AIRCRAFT_SPECS[nextId].gearHeight;
      }
    };

    const actions: FlightViewportActions = {
      spawn: (spawnId: SpawnId, aircraftId?: AircraftId) => {
        audio.unlock();
        clearCrashState(true);
        if (aircraftId) swapAircraft(aircraftId);
        physics.resetToSpawn(spawnId, aircraftId || activeAircraftId);
        combat.setMode(simRef.current.playMode, physics.position, physics.quaternion);
        combat.playerHp = combat.playerMaxHp;
        trailPositions.fill(-99999);
        (trailGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      },
      setThrottle: (t: number) => {
        physics.throttle = THREE.MathUtils.clamp(t, 0, 1);
      },
      toggleGear: () => {
        physics.toggleGear();
        audio.playGearClick();
      },
      cycleFlaps: (dir: number) => {
        physics.cycleFlaps(dir);
        audio.playGearClick();
      },
      toggleAutopilot: () => {
        physics.toggleAutopilot();
      },
      unlockAudio: () => audio.unlock(),
      resetWaypoints: () => {
        physics.waypointsPassed = 0;
      },
      setTrim: (trim: number) => {
        physics.trim = THREE.MathUtils.clamp(trim, -1, 1);
      },
      setMode: (mode: PlayMode): ModeSwitchResult => {
        audio.unlock();
        if (commercialModeActive && mode !== 'air') {
          return { allowed: false, message: 'Commercial Mode is plane-only!' };
        }
        if (phaseRef.current === 'menu') {
          physics.resetToSpawn('kslv_runway', activeAircraftId);
          combat.resetGroundPositionsNear(0, 820, 0);
          combat.setMode(mode, physics.position, physics.quaternion);
          aircraftRig.root.visible = mode === 'air';
          combat.carRig.root.visible = mode === 'car';
          combat.footRig.root.visible = mode === 'foot';
          return { allowed: true };
        }
        const prevMode = combat.mode;
        const leaveSpeed = physics.airspeedMps;
        const leaveThrottle = physics.throttle;
        const leavePos = physics.position.clone();
        const leaveQuat = physics.quaternion.clone();
        const leaveVel = physics.velocity.clone();
        const res = combat.tryRequestModeSwitch(mode, physics.position, physics.quaternion, physics.onGround);
        if (!res.allowed) return res;

        if (res.parachuted) {
          // Launch abandoned aircraft forward on its exact velocity vector so you watch it crash!
          ghostPlane.active = true;
          ghostPlane.airborne = true;
          ghostPlane.pos.copy(leavePos);
          ghostPlane.quat.copy(leaveQuat);
          ghostPlane.throttle = leaveThrottle;
          _ghostFwd.set(0, 0, -1).applyQuaternion(leaveQuat);
          ghostPlane.yaw = Math.atan2(-_ghostFwd.x, -_ghostFwd.z);
          const launchSpd = Math.max(58, leaveSpeed);
          if (leaveVel.lengthSq() > 400) {
            ghostPlane.vel.copy(leaveVel);
            if (ghostPlane.vel.length() < launchSpd) ghostPlane.vel.setLength(launchSpd);
          } else {
            ghostPlane.vel.copy(_ghostFwd).multiplyScalar(launchSpd);
          }
          ghostPlane.rollRate = (Math.random() < 0.5 ? 1 : -1) * (0.28 + Math.random() * 0.25);
          ghostPlane.age = 0;
          ghostPlane.lastTrail = 0;
          _ghostBankAngle.v = 0;
          crashHidAircraft = false;
          combat.clearParkedPlane();
          radioCbRef.current?.('COMMAND', 'Chute away! Empty airframe still airborne — brace for impact.', 'medium', 'bailout');
        } else if (prevMode === 'air' && mode !== 'air' && (leaveSpeed > 1.8 || leaveThrottle > 0.12)) {
          // Exiting a moving or throttled-up plane on the ground (even inside a base!): keep it rolling with its momentum & throttle!
          ghostPlane.active = true;
          ghostPlane.airborne = false;
          ghostPlane.pos.copy(leavePos);
          ghostPlane.quat.copy(leaveQuat);
          ghostPlane.throttle = leaveThrottle;
          _ghostFwd.set(0, 0, -1).applyQuaternion(leaveQuat);
          const hLen = Math.hypot(_ghostFwd.x, _ghostFwd.z) || 1;
          const fx = _ghostFwd.x / hLen;
          const fz = _ghostFwd.z / hLen;
          ghostPlane.yaw = Math.atan2(-fx, -fz);
          const groundHere = Math.max(WATER_LEVEL, getSurfaceHeight(leavePos.x, leavePos.z));
          ghostPlane.heightOffset = Math.max(1.2, leavePos.y - groundHere);
          const rollSpd = Math.max(0, leaveSpeed);
          ghostPlane.vel.set(fx * rollSpd, 0, fz * rollSpd);
          ghostPlane.rollRate = (Math.random() < 0.5 ? 1 : -1) * (0.22 + Math.random() * 0.22);
          ghostPlane.age = 0;
          ghostPlane.lastTrail = 0;
          _ghostBankAngle.v = 0;
          crashHidAircraft = false;
          combat.clearParkedPlane();
          radioCbRef.current?.(
            'COMMAND',
            leaveThrottle > 0.25
              ? 'Watch out — unmanned aircraft still under thrust!'
              : 'Unmanned aircraft still rolling.',
            'medium',
            'runaway_roll'
          );
        }

        if (mode === 'air') {
          ghostPlane.active = false;
          const spec = AIRCRAFT_SPECS[activeAircraftId];
          if (res.boardedParkedPlane) {
            const gy = Math.max(WATER_LEVEL, getSurfaceHeight(combat.parkedPlanePos.x, combat.parkedPlanePos.z));
            physics.position.set(combat.parkedPlanePos.x, gy + spec.gearHeight, combat.parkedPlanePos.z);
            physics.quaternion.setFromEuler(new THREE.Euler(0, combat.parkedPlaneYaw, 0, 'YXZ'));
            physics.velocity.set(0, 0, 0);
            physics.airspeedMps = 0;
            physics.throttle = 0;
            physics.actualThrust = 0;
            physics.gearDown = true;
            physics.onGround = true;
            physics.crashed = false;
            physics.crashReason = null;
          } else if (res.deployedAtBase) {
            const srcX = prevMode === 'car' ? combat.carPos.x : combat.footPos.x;
            const srcZ = prevMode === 'car' ? combat.carPos.z : combat.footPos.z;
            const pyaw = prevMode === 'car' ? combat.carYaw : combat.footYaw;
            // Probe side/front/back offsets to pick dry, obstacle-free ground beside the parked tank/soldier
            const sideOff = activeAircraftId === 'horizon' ? 34 : 24;
            const fwdOff = activeAircraftId === 'horizon' ? 36 : 26;
            const cosY = Math.cos(pyaw);
            const sinY = Math.sin(pyaw);
            const candidates: Array<[number, number]> = [
              [srcX + cosY * sideOff, srcZ - sinY * sideOff],
              [srcX - cosY * sideOff, srcZ + sinY * sideOff],
              [srcX - sinY * fwdOff, srcZ - cosY * fwdOff],
              [srcX + sinY * fwdOff, srcZ + cosY * fwdOff],
            ];
            let px = candidates[0][0];
            let pz = candidates[0][1];
            let gy = Math.max(WATER_LEVEL, getSurfaceHeight(px, pz));
            const probeR = activeAircraftId === 'horizon' ? 12 : 7;
            for (const [cx, cz] of candidates) {
              const rawH = getSurfaceHeight(cx, cz);
              if (rawH < WATER_LEVEL + 0.5) continue;
              const hit = sweepSphereVsWorld(cx, rawH + spec.gearHeight + 1.5, cz, cx, rawH + spec.gearHeight + 1.5, cz, probeR, exploreModeActive);
              if (!hit.hit) {
                px = cx;
                pz = cz;
                gy = rawH;
                break;
              }
            }
            physics.position.set(px, gy + spec.gearHeight, pz);
            physics.quaternion.setFromEuler(new THREE.Euler(0, pyaw, 0, 'YXZ'));
            physics.velocity.set(0, 0, 0);
            physics.airspeedMps = 0;
            physics.throttle = 0;
            physics.actualThrust = 0;
            physics.flaps = 0;
            physics.autopilot = false;
            physics.gearDown = true;
            physics.onGround = true;
            physics.crashed = false;
            physics.crashReason = null;
          }
        }
        aircraftRig.root.visible = !crashHidAircraft && (mode === 'air' || combat.hasParkedPlane || ghostPlane.active);
        return res;
      },
      resetBattle: () => {
        audio.unlock();
        clearCrashState(true);
        combat.resetBattle();
        physics.resetToSpawn(initialSpawnRef.current, activeAircraftId);
        combat.setMode(simRef.current.playMode, physics.position, physics.quaternion);
      },
      respawnPlayer: (mode: PlayMode) => {
        audio.unlock();
        clearCrashState();
        combat.resetParkedAndChuteState();
        physics.resetToSpawn('kslv_runway', activeAircraftId);
        combat.resetGroundPositionsNear(0, 820, 0);
        combat.setMode(mode, physics.position, physics.quaternion);
        combat.playerHp = combat.playerMaxHp;
        combat.ammo = combat.maxAmmo;
        combat.planeFuel = 100;
        combat.tankFuel = 100;
        aircraftRig.root.visible = mode === 'air';
        combat.carRig.root.visible = mode === 'car';
        combat.footRig.root.visible = mode === 'foot';
      },
      loadContinent: (id: ContinentId, saved?: SavedContinentProgress | null) => {
        audio.unlock();
        clearCrashState(true);
        const c = CONTINENT_MAP[id];
        world.applyContinentTheme(c);
        rebuildExploreBeacons();
        atmosphere.setWaterColors(c.waterDeep, c.waterShallow);
        combat.startContinentBattle(c, saved);
        physics.resetToSpawn('kslv_runway', activeAircraftId);
        combat.resetGroundPositionsNear(0, 820, 0);
        combat.setMode(simRef.current.playMode, physics.position, physics.quaternion);
        aircraftRig.root.visible = simRef.current.playMode === 'air';
      },
      startEndless: (continentId: ContinentId, difficultyTier: number, startWave = 1) => {
        audio.unlock();
        clearCrashState(true);
        exploreModeActive = false;
        commercialModeActive = false;
        exploreBeaconGroup.visible = false;
        commBeaconGroup.visible = false;
        const c = CONTINENT_MAP[continentId];
        world.applyContinentTheme(c);
        rebuildExploreBeacons();
        atmosphere.setWaterColors(c.waterDeep, c.waterShallow);
        combat.setEndlessMode(true, c, difficultyTier, startWave);
        physics.resetToSpawn('kslv_runway', activeAircraftId);
        combat.resetGroundPositionsNear(0, 820, 0);
        combat.setMode(simRef.current.playMode, physics.position, physics.quaternion);
        aircraftRig.root.visible = simRef.current.playMode === 'air';
      },
      continueEndlessWave30: () => {
        combat.continuePastWave30();
      },
      syncEndlessHostWave: (wave: number, difficultyTier: number) => {
        combat.syncEndlessFromHost(wave, difficultyTier);
      },
      startOnlineBattle: (continentId: ContinentId) => {
        audio.unlock();
        clearCrashState(true);
        exploreModeActive = false;
        commercialModeActive = false;
        exploreBeaconGroup.visible = false;
        commBeaconGroup.visible = false;
        const c = CONTINENT_MAP[continentId];
        world.applyContinentTheme(c);
        rebuildExploreBeacons();
        atmosphere.setWaterColors(c.waterDeep, c.waterShallow);
        combat.startOnlineBattle(c);
        physics.resetToSpawn('kslv_runway', activeAircraftId);
        combat.resetGroundPositionsNear(0, 820, 0);
        combat.setMode(simRef.current.playMode, physics.position, physics.quaternion);
        aircraftRig.root.visible = simRef.current.playMode === 'air';
      },
      stopOnlineBattle: () => {
        combat.stopOnlineBattle();
      },
      applyRemoteBattleOwners: (baseOwners: Record<string, string>, localUid: string) => {
        combat.applyRemoteBattleBaseOwners(baseOwners, localUid);
      },
      startCoopBattle: (continentId: ContinentId, initialCapturedCodes: string[] = [], bossDefeated = false) => {
        audio.unlock();
        clearCrashState(true);
        exploreModeActive = false;
        commercialModeActive = false;
        exploreBeaconGroup.visible = false;
        commBeaconGroup.visible = false;
        const c = CONTINENT_MAP[continentId];
        world.applyContinentTheme(c);
        rebuildExploreBeacons();
        atmosphere.setWaterColors(c.waterDeep, c.waterShallow);
        combat.startCoopBattle(c, initialCapturedCodes, bossDefeated);
        physics.resetToSpawn('kslv_runway', activeAircraftId);
        combat.resetGroundPositionsNear(0, 820, 0);
        combat.setMode(simRef.current.playMode, physics.position, physics.quaternion);
        aircraftRig.root.visible = simRef.current.playMode === 'air';
      },
      stopCoopBattle: () => {
        combat.stopCoopBattle();
      },
      applyRemoteCoopBases: (capturedBases: Record<string, string>, bossDefeated?: boolean) => {
        combat.applyRemoteCoopCapturedBases(capturedBases, bossDefeated);
      },
      getContinentSaveState: () => combat.exportState(),
      getPlayerSaveSnapshot: (continentId: ContinentId) => {
        const mode = simRef.current.playMode;
        const pos = combat.getPlayerPosition(physics.position);
        let yaw = 0;
        if (mode === 'air') {
          const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(physics.quaternion);
          yaw = Math.atan2(-fwd.x, -fwd.z);
        } else if (mode === 'car') {
          yaw = combat.carYaw;
        } else {
          yaw = combat.footYaw;
        }
        return {
          continentId,
          mode,
          x: Math.round(pos.x * 10) / 10,
          y: Math.round(pos.y * 10) / 10,
          z: Math.round(pos.z * 10) / 10,
          yaw: Math.round(yaw * 1000) / 1000,
          hpRatio: combat.playerMaxHp > 0 ? Math.max(0.05, Math.min(1, combat.playerHp / combat.playerMaxHp)) : 1,
          ammo: Math.round(combat.ammo),
          exploreMode: exploreModeActive,
        };
      },
      restorePlayerSnapshot: (snap: SavedPlayerSnapshot) => {
        if (!Number.isFinite(snap.x) || !Number.isFinite(snap.z) || !Number.isFinite(snap.y)) return;
        const mode = snap.mode === 'car' || snap.mode === 'foot' ? snap.mode : 'air';
        const sx = THREE.MathUtils.clamp(snap.x, -6400, 6400);
        const sz = THREE.MathUtils.clamp(snap.z, -6400, 6400);
        const groundY = Math.max(WATER_LEVEL, getSurfaceHeight(sx, sz));
        if (mode === 'air') {
          const spec = AIRCRAFT_SPECS[activeAircraftId];
          const gearY = groundY + spec.gearHeight;
          const airborne = snap.y > gearY + 6;
          const sy = airborne ? Math.max(groundY + 18, Math.min(2600, snap.y)) : gearY;
          const yaw = Number.isFinite(snap.yaw) ? snap.yaw : 0;
          physics.position.set(sx, sy, sz);
          physics.quaternion.setFromEuler(new THREE.Euler(0, yaw, 0, 'YXZ'));
          const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(physics.quaternion);
          if (airborne) {
            physics.velocity.copy(fwd).multiplyScalar(82);
            physics.airspeedMps = 82;
            physics.throttle = 0.68;
            physics.actualThrust = 0.68;
            physics.gearDown = false;
            physics.onGround = false;
          } else {
            physics.velocity.set(0, 0, 0);
            physics.airspeedMps = 0;
            physics.throttle = 0;
            physics.actualThrust = 0;
            physics.gearDown = true;
            physics.onGround = true;
          }
          physics.flaps = 0;
          physics.autopilot = false;
          physics.crashed = false;
          physics.crashReason = null;
          combat.setMode('air', physics.position, physics.quaternion);
          aircraftRig.root.visible = true;
        } else {
          combat.setMode(mode, physics.position, physics.quaternion);
          combat.restoreGroundPose(sx, sz, Number.isFinite(snap.yaw) ? snap.yaw : 0, mode);
          aircraftRig.root.visible = false;
        }
        combat.restoreVitals(snap.hpRatio, snap.ammo);
      },
      setDiscoveredLandmarks: (names: string[]) => {
        discoveredLandmarks.clear();
        for (const n of names) {
          if (typeof n === 'string' && n) discoveredLandmarks.add(n);
        }
      },
      setCampaignBases: (count: number) => {
        combat.setCampaignBases(count);
      },
      setArmoryMultipliers: (mults: ArmoryMultipliers) => {
        combat.setArmoryMultipliers(mults);
      },
      setWarTier: (tier: number) => {
        combat.setWarTier(tier);
      },
      setLiveryHex: (hex: number) => {
        activeLiveryHex = hex;
        aircraftRig.setAccentColor(hex);
      },
      playFanfare: (kind: 'level' | 'medal') => {
        if (kind === 'level') audio.playLevelUp();
        else audio.playMedalChime();
      },
      deployFlares: () => {
        const pPos = combat.getPlayerPosition(physics.position);
        const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(physics.quaternion);
        const res = combat.deployFlares(pPos, fwd);
        if (res.deployed) {
          audio.playFlareDeploy();
          triggerGamepadRumble(settingsRef.current.rumbleEnabled, 0.35, 0.55, 160);
          if (res.brokeLocks > 0) {
            radioCbRef.current?.('RWR', 'Countermeasures effective — missile lock broken.', 'medium', 'flare_ok',);
          }
        }
      },
      setWingmanOrder: (order: WingmanOrder) => {
        combat.setWingmanOrder(order);
        audio.playWingmanAck();
        const msg =
          order === 'attack'
            ? 'Copy, engaging your priority target.'
            : order === 'defend'
              ? 'Copy, holding defensive cap over HQ.'
              : 'Copy, forming on your wing.';
        radioCbRef.current?.('WING 1', msg, 'medium', 'wing_ack');
      },
      captureScreenshot: () => {
        try {
          renderer.render(scene, camera);
          const dataUrl = renderer.domElement.toDataURL('image/png');
          const a = document.createElement('a');
          a.href = dataUrl;
          a.download = `skyline-thunder-${Date.now()}.png`;
          a.click();
        } catch {
          // ignore export failure
        }
      },
      setTouchInput: (patch: Partial<TouchInputState>) => {
        touchRef.current = { ...touchRef.current, ...patch };
      },
      setLoadout: (weapon: WeaponDef, vehicle: VehicleDef, plane: PlaneDef, duty: DutyDef) => {
        combat.setLoadout(weapon, vehicle, plane, duty);
        fpsRig.setWeaponStyle(weapon.modelStyle, weapon.bodyHex, weapon.accentHex);
        activeSoldierColors = {
          suitHex:
            duty.category === 'Air'
              ? 0x2f5378
              : duty.category === 'Ground'
                ? 0x4b5540
                : duty.category === 'Command'
                  ? 0x1e3a5f
                  : 0x3b4d3e,
          gearHex: 0x1e293b,
          accentHex: weapon.accentHex,
        };
        activeLiveryHex = plane.liveryHex;
        swapAircraft(
          plane.airframe,
          {
            visualId: plane.visualId,
            hullHex: plane.hullHex,
            secondaryHex: plane.secondaryHex,
            liveryHex: plane.liveryHex,
            canopyHex: plane.canopyHex,
          },
          plane.id
        );
        aircraftRig.setAccentColor(plane.liveryHex);
      },
      setExploreMode: (enabled: boolean) => {
        exploreModeActive = enabled;
        if (enabled) {
          enemyCrashPool.clear();
        } else {
          commercialModeActive = false;
          commBeaconGroup.visible = false;
        }
        combat.setExploreMode(enabled);
        exploreBeaconGroup.visible = enabled && !commercialModeActive;
      },
      setCommercialMode: (enabled: boolean) => {
        commercialModeActive = enabled;
        exploreModeActive = enabled;
        combat.setCommercialMode(enabled);
        exploreBeaconGroup.visible = false;
        if (!enabled) {
          commBeaconGroup.visible = false;
        } else {
          positionCommBeacon(commercialDestId);
        }
      },
      setCommercialDestination: (airportId: string | null) => {
        positionCommBeacon(airportId);
      },
      spawnAtAirport: (airportId: string) => {
        clearCrashState();
        const ap = AIRPORTS.find((a) => a.id === airportId) || AIRPORTS[0];
        const apRotY = (-ap.headingDeg * Math.PI) / 180;
        const apSin = Math.sin(apRotY);
        const apCos = Math.cos(apRotY);
        const startOffset = ap.runwayLength * 0.36;
        const sx = ap.x + startOffset * apSin;
        const sz = ap.z + startOffset * apCos;
        const sy = Math.max(WATER_LEVEL, getSurfaceHeight(sx, sz));
        const spec = AIRCRAFT_SPECS[activeAircraftId];
        physics.crashed = false;
        physics.crashReason = null;
        physics.position.set(sx, sy + spec.gearHeight + 0.08, sz);
        physics.velocity.set(0, 0, 0);
        physics.quaternion.setFromEuler(new THREE.Euler(0, apRotY, 0, 'YXZ'));
        physics.throttle = 0;
        physics.actualThrust = 0;
        physics.airspeedMps = 0;
        physics.onGround = true;
        physics.gearDown = true;
        physics.flaps = 1;
        physics.autopilot = false;
        combat.setMode('air', physics.position, physics.quaternion);
        combat.planeFuel = 100;
        commercialArrived = false;
        lastTouchdownFpm = 180;
      },
      teleportTo: (x: number, z: number) => {
        if (simRef.current.playMode === 'air') {
          physics.position.set(x, Math.max(WATER_LEVEL, getSurfaceHeight(x, z)) + 190, z + 340);
          physics.quaternion.identity();
          physics.velocity.set(0, 0, -82);
          physics.airspeedMps = 82;
          physics.throttle = 0.72;
          physics.actualThrust = 0.72;
          physics.gearDown = false;
          physics.autopilot = false;
          physics.onGround = false;
          physics.crashed = false;
          physics.crashReason = null;
        } else {
          combat.resetGroundPositionsNear(x, z, 0);
        }
      },
      triggerReload: () => {
        combat.triggerReload();
      },
      healPlayerPercent: (pct: number) => {
        const healed = combat.healPlayerPercent(pct);
        if (healed > 0) audio.playMedalChime();
        return healed;
      },
      refillAmmoPercent: (pct: number) => {
        return combat.refillAmmoPercent(pct);
      },
      refillFuelPercent: (pct: number) => {
        return combat.refillFuelPercent(pct);
      },
      landOrTakeoff: () => {
        audio.unlock();
        const curMode = simRef.current.playMode;
        const spec = AIRCRAFT_SPECS[activeAircraftId];
        if (curMode !== 'air') {
          // Respect War Mode aircraft access rules before launching
          modeSwitchRef.current('air');
          if (combat.mode !== 'air') return;
          const p = combat.getPlayerPosition(physics.position);
          const gy = Math.max(WATER_LEVEL, getSurfaceHeight(p.x, p.z));
          physics.position.set(p.x, gy + 140, p.z + 180);
          physics.quaternion.identity();
          physics.velocity.set(0, 0, -85);
          physics.airspeedMps = 85;
          physics.throttle = 0.78;
          physics.actualThrust = 0.78;
          physics.gearDown = false;
          physics.autopilot = false;
          physics.onGround = false;
          physics.crashed = false;
          physics.crashReason = null;
          return;
        }
        if (physics.onGround || physics.position.y - Math.max(WATER_LEVEL, getSurfaceHeight(physics.position.x, physics.position.z)) < 18) {
          // Launch cleanly into sky from ground
          const gy = Math.max(WATER_LEVEL, getSurfaceHeight(physics.position.x, physics.position.z));
          physics.position.y = gy + 130;
          physics.quaternion.identity();
          physics.velocity.set(0, 0, -86);
          physics.airspeedMps = 86;
          physics.throttle = 0.8;
          physics.actualThrust = 0.8;
          physics.gearDown = false;
          physics.autopilot = false;
          physics.onGround = false;
          physics.crashed = false;
          physics.crashReason = null;
          audio.playGearClick();
          return;
        }
        // Smart Explore Land: snap smoothly beside nearest landmark if within 900m, otherwise land right below
        let lx = physics.position.x;
        let lz = physics.position.z;
        let bestLmDist = 900;
        for (const lm of world.getLandmarks()) {
          const d = Math.hypot(physics.position.x - lm.x, physics.position.z - lm.z);
          if (d < bestLmDist) {
            bestLmDist = d;
            lx = lm.x + 85;
            lz = lm.z + 95;
          }
        }
        if (getSurfaceHeight(lx, lz) < WATER_LEVEL + 3) {
          lx = 0;
          lz = 820;
        }
        const gy = Math.max(WATER_LEVEL, getSurfaceHeight(lx, lz));
        physics.position.set(lx, gy + spec.gearHeight, lz);
        physics.quaternion.identity();
        physics.velocity.set(0, 0, 0);
        physics.airspeedMps = 0;
        physics.throttle = 0;
        physics.actualThrust = 0;
        physics.flaps = 0;
        physics.autopilot = false;
        physics.gearDown = true;
        physics.onGround = true;
        physics.crashed = false;
        physics.crashReason = null;
        combat.resetGroundPositionsNear(lx + 12, lz, 0);
        audio.playTouchdown(false);
      },
      flyToNextLandmark: () => {
        const list = world.getLandmarks();
        if (list.length === 0) return;
        const target = list.find((lm) => !discoveredLandmarks.has(lm.name)) || list[0];
        const gy = Math.max(WATER_LEVEL, getSurfaceHeight(target.x, target.z));
        if (simRef.current.playMode === 'air') {
          physics.position.set(target.x + 40, gy + 155, target.z + 340);
          physics.quaternion.identity();
          physics.velocity.set(0, 0, -78);
          physics.airspeedMps = 78;
          physics.throttle = 0.68;
          physics.actualThrust = 0.68;
          physics.gearDown = false;
          physics.autopilot = false;
          physics.onGround = false;
          physics.crashed = false;
          physics.crashReason = null;
        } else {
          combat.resetGroundPositionsNear(target.x + 65, target.z + 75, 0);
        }
      },
    };
    onActionsReady(actions);

    if (!isSoftwareGl) {
      try {
        renderer.compile(scene, camera);
      } catch {
        // ignore shader precompile issues
      }
    }

    // Input state
    const keys = new Set<string>();
    let pointerPrimaryDown = false;
    let pointerSecondaryDown = false;
    let adsToggled = false;

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        return;
      }
      const code = e.code;
      keys.add(code);
      audio.unlock();

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      if (e.repeat) return;
      const playingNow = phaseRef.current === 'flying' && !simRef.current.paused;
      const allowModeKeys = phaseRef.current === 'menu' || playingNow;
      if (allowModeKeys && code === 'Digit1') modeSwitchRef.current('air');
      if (allowModeKeys && code === 'Digit2') modeSwitchRef.current('car');
      if (allowModeKeys && code === 'Digit3') modeSwitchRef.current('foot');
      if (playingNow) {
        if (code === 'KeyC') camCycleRef.current();
        if (code === 'KeyG' && simRef.current.playMode === 'air') {
          physics.toggleGear();
          audio.playGearClick();
        }
        if ((code === 'BracketLeft' || code === 'KeyZ') && simRef.current.playMode === 'air') {
          physics.cycleFlaps(-1);
          audio.playGearClick();
        }
        if (code === 'BracketRight' && simRef.current.playMode === 'air') {
          physics.cycleFlaps(1);
          audio.playGearClick();
        }
        if (code === 'KeyX') actions.deployFlares();
        if (code === 'Digit4') actions.setWingmanOrder('follow');
        if (code === 'Digit5') actions.setWingmanOrder('attack');
        if (code === 'Digit6') actions.setWingmanOrder('defend');
        if (code === 'KeyP' && simRef.current.playMode === 'air') physics.toggleAutopilot();
        if (code === 'KeyL') actions.landOrTakeoff();
        if (code === 'KeyN') actions.flyToNextLandmark();
        if (code === 'KeyR' && simRef.current.playMode === 'foot') combat.triggerReload();
        if (code === 'KeyB') bandageCbRef.current?.();
      }
      if (code === 'KeyH' && phaseRef.current === 'flying') hudRef.current();
      if (code === 'KeyM') muteRef.current();
      if (code === 'Escape') {
        if (document.pointerLockElement) document.exitPointerLock?.();
        pauseRef.current();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };
    const onWindowBlur = () => {
      keys.clear();
      pointerPrimaryDown = false;
      pointerSecondaryDown = false;
      activeDragPointerId = null;
      isDragging = false;
      hasLastPtr = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);

    // Pointer aim / orbit / weapon fire (NO-DRAG 1st-person mouselook + multi-touch safe pointerId tracking)
    let isDragging = false;
    let activeDragPointerId: number | null = null;
    let hasLastPtr = false;
    let lastPtrX = 0;
    let lastPtrY = 0;
    let orbitYaw = 0;
    let orbitPitch = 0.22;
    let orbitDistScale = 1.0;
    let groundAimYaw = 0;
    let groundAimPitch = 0.04;
    let lastObservedCombatMode: PlayMode = simRef.current.playMode;
    let lastObservedParachuting = false;
    let mouseYokeX = 0;
    let mouseYokeY = 0;

    const onContextMenu = (e: MouseEvent) => e.preventDefault();
    const onGesturePrevent = (e: Event) => e.preventDefault();
    const onPointerDown = (e: PointerEvent) => {
      audio.unlock();
      if (e.button === 2) {
        if (simRef.current.playMode === 'foot' && phaseRef.current === 'flying' && !simRef.current.paused) {
          adsToggled = !adsToggled;
        } else {
          pointerSecondaryDown = true;
        }
        return;
      }
      if (e.button === 0 || e.pointerType === 'touch') {
        if (phaseRef.current === 'flying' && e.pointerType !== 'touch') {
          pointerPrimaryDown = true;
          // Request Pointer Lock in 1st-person Foot mode for crisp infinite 360° mouselook
          if (simRef.current.playMode === 'foot' && document.pointerLockElement !== renderer.domElement) {
            try {
              const maybePromise = renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
              maybePromise?.catch?.(() => {});
            } catch {
              // fallback to free mousemove look below
            }
          }
        }
        if (activeDragPointerId === null) {
          activeDragPointerId = e.pointerId;
          isDragging = true;
          hasLastPtr = true;
          lastPtrX = e.clientX;
          lastPtrY = e.clientY;
        }
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') {
        const rect = renderer.domElement.getBoundingClientRect();
        mouseYokeX = THREE.MathUtils.clamp(((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1, -1, 1);
        mouseYokeY = THREE.MathUtils.clamp(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1, -1, 1);
      }

      const isLocked = document.pointerLockElement === renderer.domElement;
      const isActiveDrag = isDragging && (activeDragPointerId === null || e.pointerId === activeDragPointerId);
      const isDesktopFootFreeLook =
        phaseRef.current === 'flying' &&
        !simRef.current.paused &&
        simRef.current.playMode === 'foot' &&
        e.pointerType !== 'touch';

      if (!isLocked && !isDesktopFootFreeLook && !isActiveDrag) return;

      let dx = 0;
      let dy = 0;
      if (isLocked) {
        dx = e.movementX || 0;
        dy = e.movementY || 0;
      } else if (hasLastPtr) {
        dx = e.clientX - lastPtrX;
        dy = e.clientY - lastPtrY;
      }
      hasLastPtr = true;
      lastPtrX = e.clientX;
      lastPtrY = e.clientY;

      const sens = settingsRef.current.mouseSensitivity;
      if (isLocked || isDesktopFootFreeLook) {
        // No drag needed in 1st-person! Just move the mouse to look around smoothly.
        groundAimYaw -= dx * 0.0034 * sens;
        groundAimPitch = THREE.MathUtils.clamp(groundAimPitch - dy * 0.003 * sens * (settingsRef.current.invertPitch ? -1 : 1), -0.85, 0.85);
        return;
      }

      const touchBoost = e.pointerType === 'touch' ? 1.35 : 1;
      if (photoModeRef.current) {
        orbitYaw -= dx * 0.0065 * touchBoost;
        orbitPitch = THREE.MathUtils.clamp(orbitPitch + dy * 0.005 * touchBoost, -0.35, 1.3);
      } else if (phaseRef.current === 'crashed') {
        wreckOrbitYaw -= dx * 0.0068 * touchBoost;
        wreckOrbitPitch = THREE.MathUtils.clamp(wreckOrbitPitch + dy * 0.0052 * touchBoost, 0.06, 1.32);
      } else if (simRef.current.playMode === 'air') {
        orbitYaw -= dx * 0.006 * touchBoost * sens;
        orbitPitch = THREE.MathUtils.clamp(orbitPitch + dy * 0.005 * touchBoost * sens, -0.35, 1.25);
      } else {
        groundAimYaw -= dx * 0.0055 * touchBoost * sens;
        groundAimPitch = THREE.MathUtils.clamp(groundAimPitch - dy * 0.0045 * touchBoost * sens, -0.65, 0.78);
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.button === 2) pointerSecondaryDown = false;
      if (e.pointerId === activeDragPointerId) {
        activeDragPointerId = null;
        isDragging = false;
        hasLastPtr = false;
      }
      if (e.button === 0 && e.pointerType !== 'touch') {
        pointerPrimaryDown = false;
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (phaseRef.current === 'crashed') {
        wreckZoomScale = THREE.MathUtils.clamp(wreckZoomScale + e.deltaY * 0.0009, 0.45, 2.8);
      } else {
        orbitDistScale = THREE.MathUtils.clamp(orbitDistScale + e.deltaY * 0.0008, 0.55, 2.2);
      }
    };

    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    renderer.domElement.addEventListener('gesturestart', onGesturePrevent, { passive: false });
    renderer.domElement.addEventListener('gesturechange', onGesturePrevent, { passive: false });
    renderer.domElement.addEventListener('gestureend', onGesturePrevent, { passive: false });
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Zero-GC reusable math objects
    const _camDesired = new THREE.Vector3();
    const _camLook = new THREE.Vector3();
    const _camUp = new THREE.Vector3(0, 1, 0);
    const _offset = new THREE.Vector3();
    const _right = new THREE.Vector3();
    const _camCurrentPos = new THREE.Vector3(0, 42, 855);
    const _camCurrentLook = new THREE.Vector3(0, 30, 820);
    const _camChaseOffset = new THREE.Vector3(0, 8, 24);
    const _camChaseLookOffset = new THREE.Vector3(0, 1.4, -32);
    const _camCurrentUp = new THREE.Vector3(0, 1, 0);
    const _camTargetUp = new THREE.Vector3(0, 1, 0);
    const _camWorldUp = new THREE.Vector3(0, 1, 0);
    const _camTailDir = new THREE.Vector3();
    const _fwd = new THREE.Vector3();
    const _quatTemp = new THREE.Quaternion();
    let chaseCamActive = false;
    let trafficHitCooldown = 0;
    const _trafficHit: TrafficHitInfo = { index: -1, x: 0, y: 0, z: 0, dirX: 0, dirZ: 1, speedMps: 0 };

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let lastTelemetryTime = 0;
    let lastTrailTime = 0;
    let shakeAmount = 0;
    let prevLoopPhase: typeof phaseRef.current = phaseRef.current;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext | null;
      if (!gl || typeof gl.fenceSync !== 'function' || typeof gl.getSyncParameter !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      const sim = simRef.current;
      const curPhase = phaseRef.current;

      if (sim.aircraft !== activeAircraftId) {
        swapAircraft(sim.aircraft);
      }
      if (sim.playMode !== combat.mode) {
        combat.setMode(sim.playMode, physics.position, physics.quaternion);
      }
      if (combat.mode !== lastObservedCombatMode || (combat.isParachuting && !lastObservedParachuting)) {
        if (combat.mode === 'foot') {
          groundAimYaw = combat.footYaw;
          groundAimPitch = combat.isParachuting ? -0.18 : 0.02;
        } else if (combat.mode === 'car') {
          groundAimYaw = combat.carYaw;
          groundAimPitch = 0.04;
          adsToggled = false;
        } else {
          adsToggled = false;
        }
        lastObservedCombatMode = combat.mode;
      }
      if (curPhase === 'menu' && prevLoopPhase !== 'menu') {
        clearCrashState(true);
        combat.resetParkedAndChuteState();
        physics.resetToSpawn('kslv_runway', activeAircraftId);
        combat.resetGroundPositionsNear(0, 820, 0);
        combat.carRig.root.rotation.y = combat.carYaw;
        combat.footRig.root.rotation.y = combat.footYaw;
        aircraftRig.root.visible = sim.playMode === 'air';
        combat.carRig.root.visible = sim.playMode === 'car';
        combat.footRig.root.visible = sim.playMode === 'foot';
      }
      prevLoopPhase = curPhase;
      if (curPhase === 'menu' && crashFx.active) {
        clearCrashState(true);
      }
      lastObservedParachuting = combat.isParachuting;
      aircraftRig.root.visible =
        curPhase === 'menu'
          ? sim.playMode === 'air'
          : !crashHidAircraft && (sim.playMode === 'air' || combat.hasParkedPlane || ghostPlane.active);
      const curSettings = settingsRef.current;
      audio.setMuted(sim.muted);
      audio.setVolumeMix({
        master: curSettings.masterVolume,
        engines: curSettings.engineVolume,
        sfx: curSettings.sfxVolume,
        music: curSettings.musicVolume,
      });

      // Live graphics preset application (cheap equality guards)
      const desiredRatio = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, curSettings.pixelRatioScale);
      if (Math.abs(renderer.getPixelRatio() - desiredRatio) > 0.04) {
        renderer.setPixelRatio(desiredRatio);
      }
      const desiredShadows = !isSoftwareGl && curSettings.shadowsEnabled;
      if (renderer.shadowMap.enabled !== desiredShadows) {
        renderer.shadowMap.enabled = desiredShadows;
      }
      // Keep camera.far safely beyond the 22000-unit sky dome so it never clips to black
      if (camera.far < 28000) {
        camera.far = 28000;
        camera.updateProjectionMatrix();
      }
      cityTraffic.setDensity(isSoftwareGl ? 0 : curSettings.trafficDensity);

      // Unified Gamepad polling (PC & Steam Deck ready)
      const gp = pollGamepad(curSettings.controllerSensitivity, curSettings.invertPitch);
      if (gp.connected !== lastGamepadConnected) {
        lastGamepadConnected = gp.connected;
        gamepadCbRef.current?.(gp.connected, gp.label);
      }
      if (gp.pausePressed && (curPhase === 'flying' || sim.paused)) pauseRef.current();
      if (gp.cameraPressed && curPhase === 'flying') camCycleRef.current();
      if (gp.modeCyclePressed && curPhase === 'flying' && !sim.paused) {
        const order: PlayMode[] = ['air', 'car', 'foot'];
        const next = order[(order.indexOf(sim.playMode) + 1) % order.length];
        modeSwitchRef.current(next);
      }
      if (gp.flarePressed && curPhase === 'flying' && !sim.paused) actions.deployFlares();
      if (gp.wingOrder && curPhase === 'flying' && !sim.paused) actions.setWingmanOrder(gp.wingOrder);
      if (gp.gearPressed && curPhase === 'flying' && sim.playMode === 'air') actions.toggleGear();
      if (gp.healPressed && curPhase === 'flying' && !sim.paused) bandageCbRef.current?.();

      const isActive = curPhase === 'flying' && !sim.paused;

      const touch = touchRef.current;

      // Weapon fire inputs (keyboard / mouse / touch / gamepad)
      const isFootMode = sim.playMode === 'foot';
      if (!isActive || !isFootMode || combat.isParachuting) {
        adsToggled = false;
      }
      const adsActive = isActive && isFootMode && (adsToggled || touch.ads || gp.adsHeld);
      const firePrimary =
        isActive && !commercialModeActive && (keys.has('KeyF') || pointerPrimaryDown || touch.firePrimary || (isFootMode ? gp.fireHeld : gp.fireHeld));
      // In MW3 Foot mode, Right-Click is ADS! Use V/Q/Mobile RPG button or LB for RPG/Missile.
      const fireSecondary =
        isActive &&
        !commercialModeActive &&
        (isFootMode
          ? keys.has('KeyV') || touch.fireSecondary || gp.missilePressed
          : keys.has('KeyV') || pointerSecondaryDown || touch.fireSecondary || gp.missilePressed);

      // Flight physics when in Air mode
      let pitch = 0;
      let roll = 0;
      let yaw = 0;
      let throttleDelta = 0;
      const brake = keys.has('KeyK') || (sim.playMode === 'air' && physics.onGround && keys.has('Space'));

      if (isActive && sim.playMode === 'air') {
        if (keys.has('KeyS') || keys.has('ArrowDown')) pitch += 1;
        if (keys.has('KeyW') || keys.has('ArrowUp')) pitch -= 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) roll -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) roll += 1;
        if (Math.abs(touch.moveY) > 0.08) pitch -= touch.moveY;
        if (Math.abs(touch.moveX) > 0.08) roll += touch.moveX;
        if (Math.abs(gp.leftY) > 0.01) pitch += gp.leftY;
        if (Math.abs(gp.leftX) > 0.01) roll += gp.leftX;
        if (keys.has('KeyQ')) yaw -= 1;
        if (keys.has('KeyE')) yaw += 1;
        if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyR') || touch.throttleUp) throttleDelta += 1;
        if (keys.has('ControlLeft') || keys.has('ControlRight') || touch.throttleDown) throttleDelta -= 1;
        if (gp.throttleUp > 0.15) throttleDelta += gp.throttleUp;
        if (gp.throttleDown > 0.15) throttleDelta -= gp.throttleDown;
        if (curSettings.invertPitch) pitch = -pitch;

        pitch = THREE.MathUtils.clamp(pitch, -1, 1);
        roll = THREE.MathUtils.clamp(roll, -1, 1);

        if (sim.mouseYoke && !isDragging && pitch === 0 && roll === 0) {
          roll = Math.abs(mouseYokeX) > 0.08 ? mouseYokeX * 0.95 : 0;
          pitch = Math.abs(mouseYokeY) > 0.08 ? mouseYokeY * 0.9 : 0;
        }

        const outOfFuel = combat.consumePlaneFuel(
          dt,
          physics.actualThrust,
          physics.onGround,
          physics.position.x,
          physics.position.z
        );
        if (outOfFuel) {
          physics.throttle = 0;
          throttleDelta = -1;
        }

        const result = physics.step(dt, elapsed, { pitch, roll, yaw, throttleDelta, brake }, sim.weather, exploreModeActive);
        if (result.justTouchedDown) {
          lastTouchdownFpm = result.touchdownSpeedFpm;
          audio.playTouchdown(result.touchdownSpeedFpm > 500);
        }
        if (result.passedWaypoint) audio.playWaypointChime();
        if (result.justCrashed && physics.crashReason) {
          triggerCrashSequence(
            result.crashSurface || 'ground',
            'aircraft',
            physics.position,
            physics.crashVelocity,
            physics.quaternion,
            physics.crashImpactSpeedMps
          );
          crashCbRef.current(physics.crashReason);
        }
      }

      // Ground Car / Soldier inputs (merged with mobile joystick + gamepad)
      const kbForward =
        (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
        (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const kbStrafe =
        (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
        (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const gForward = THREE.MathUtils.clamp(kbForward + (Math.abs(touch.moveY) > 0.08 ? touch.moveY : 0) - gp.leftY, -1, 1);
      const gStrafe = THREE.MathUtils.clamp(kbStrafe + (Math.abs(touch.moveX) > 0.08 ? touch.moveX : 0) + gp.leftX, -1, 1);
      const gSprint = keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.boost;
      const gJump = keys.has('Space') || touch.action || gp.jumpPressed;

      // Allow Q/E or Right Stick to rotate turret/aim smoothly without dragging
      if (sim.playMode !== 'air') {
        if (keys.has('KeyQ')) groundAimYaw += 1.9 * dt;
        if (keys.has('KeyE')) groundAimYaw -= 1.9 * dt;
        if (Math.abs(gp.rightX) > 0.01) groundAimYaw -= gp.rightX * 2.4 * dt;
        if (Math.abs(gp.rightY) > 0.01) groundAimPitch = THREE.MathUtils.clamp(groundAimPitch - gp.rightY * 1.8 * dt, -0.75, 0.78);
        if (sim.playMode === 'car' && !isDragging && Math.abs(gp.rightX) < 0.01) {
          // Gently keep turret facing car forward when driving
          const diff = ((combat.carYaw - groundAimYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          groundAimYaw += diff * (1 - Math.exp(-2.6 * dt));
        }
      }

      const spec = AIRCRAFT_SPECS[activeAircraftId];
      const weatherSpec = WEATHER_PRESETS[sim.weather];

      // Update aircraft model & atmosphere anchored on active player unit
      if (sim.playMode === 'air') {
        aircraftRig.root.position.copy(physics.position);
        aircraftRig.root.quaternion.copy(physics.quaternion);
      } else if (ghostPlane.active) {
        if (!sim.paused) {
          ghostPlane.age += dt;
          const prevX = ghostPlane.pos.x;
          const prevY = ghostPlane.pos.y;
          const prevZ = ghostPlane.pos.z;

          if (!ghostPlane.airborne) {
            // Ground-rolling unmanned plane keeps going with leftover momentum & engine thrust (even inside a base)
            const fx = -Math.sin(ghostPlane.yaw);
            const fz = -Math.cos(ghostPlane.yaw);
            const curSpd = Math.hypot(ghostPlane.vel.x, ghostPlane.vel.z);
            const maxSpdMps = spec.maxKts * 0.5144;
            const thrustAccel = ghostPlane.throttle > 0.05 ? ghostPlane.throttle * 18.5 : 0;
            const dragDecel = 1.65 + curSpd * 0.045;
            const nextSpd = THREE.MathUtils.clamp(curSpd + (thrustAccel - dragDecel) * dt, 0, maxSpdMps);
            ghostPlane.vel.set(fx * nextSpd, 0, fz * nextSpd);
            ghostPlane.pos.x += ghostPlane.vel.x * dt;
            ghostPlane.pos.z += ghostPlane.vel.z * dt;

            const rawGround = getSurfaceHeight(ghostPlane.pos.x, ghostPlane.pos.z);
            const waterOrGround = Math.max(WATER_LEVEL, rawGround);
            ghostPlane.pos.y = waterOrGround + ghostPlane.heightOffset;
            ghostPlane.quat.setFromEuler(new THREE.Euler(0, ghostPlane.yaw, 0, 'YXZ'));

            // If leftover throttle accelerates it past rotation speed, lift off pilotless!
            const rotateSpdMps = Math.max(38, spec.stallKts * 1.15) * 0.5144;
            if (ghostPlane.throttle > 0.25 && nextSpd >= rotateSpdMps) {
              ghostPlane.airborne = true;
              ghostPlane.vel.y = Math.max(9.5, nextSpd * 0.22);
              ghostPlane.age = 0;
              _ghostBankAngle.v = 0;
            } else {
              const worldHit = sweepSphereVsWorld(
                prevX, prevY, prevZ,
                ghostPlane.pos.x, ghostPlane.pos.y, ghostPlane.pos.z,
                4.2,
                exploreModeActive
              );
              const hitWater = rawGround < WATER_LEVEL - 0.5;
              if ((worldHit.hit && nextSpd > 8) || (hitWater && nextSpd > 6)) {
                const impPos = worldHit.hit
                  ? new THREE.Vector3(worldHit.hx, worldHit.hy, worldHit.hz)
                  : new THREE.Vector3(ghostPlane.pos.x, WATER_LEVEL + 0.5, ghostPlane.pos.z);
                const surf: CrashSurface = worldHit.hit ? 'building' : 'water';
                ghostPlane.active = false;
                aircraftRig.root.visible = false;
                const pPosNow = combat.getPlayerPosition(physics.position);
                const distToPlayer = impPos.distanceTo(pPosNow);
                enemyCrashPool.trigger({
                  surface: surf,
                  kind: 'aircraft',
                  position: impPos,
                  velocity: ghostPlane.vel.clone(),
                  quaternion: ghostPlane.quat.clone(),
                  impactSpeedMps: Math.max(28, nextSpd),
                  scale: 1.3,
                  hullHex: 0xcbd5e1,
                  secondaryHex: 0x334155,
                  liveryHex: activeLiveryHex,
                });
                combat.applyBlastDamage(
                  impPos,
                  68,
                  Math.min(120, 45 + nextSpd * 1.2),
                  'environment',
                  true,
                  pPosNow,
                  physics.quaternion,
                  undefined,
                  undefined,
                  isActive
                );
                if (distToPlayer < 2200) {
                  const distScale = THREE.MathUtils.clamp(1 - distToPlayer / 2200, 0.25, 1.0);
                  audio.playCrashImpact(surf, distScale * 1.15, 'aircraft', { withFireAmbience: false });
                  crashShakePending = Math.max(crashShakePending, distScale * 0.9);
                  triggerGamepadRumble(curSettings.rumbleEnabled, distScale * 0.65, distScale * 0.45, 220);
                }
                radioCbRef.current?.('COMMAND', 'Runaway aircraft impacted — fireball confirmed.', 'high', 'ghost_crash');
              } else if (nextSpd <= 0.35 && ghostPlane.throttle <= 0.05) {
                // Coasted safely to a stop — park it at its new spot so you can still board it!
                ghostPlane.active = false;
                combat.parkPlaneAt(ghostPlane.pos, ghostPlane.yaw);
              }
            }
          } else {
            // Airborne uncontrolled gradual nose-over dive + slight bank spiral
            ghostPlane.vel.y -= (8.8 + Math.min(8, ghostPlane.age * 1.4)) * dt;
            _ghostBankAngle.v += ghostPlane.rollRate * dt;
            const horizSpd = Math.hypot(ghostPlane.vel.x, ghostPlane.vel.z);
            if (horizSpd > 8) {
              const turnYaw = Math.sin(_ghostBankAngle.v) * 0.18 * dt;
              const c = Math.cos(turnYaw);
              const s = Math.sin(turnYaw);
              const nvx = ghostPlane.vel.x * c - ghostPlane.vel.z * s;
              const nvz = ghostPlane.vel.x * s + ghostPlane.vel.z * c;
              ghostPlane.vel.x = nvx;
              ghostPlane.vel.z = nvz;
            }
            ghostPlane.pos.addScaledVector(ghostPlane.vel, dt);

            // Align nose along live velocity vector with spiral roll
            _ghostTarget.copy(ghostPlane.pos).sub(ghostPlane.vel);
            _ghostMat.lookAt(ghostPlane.pos, _ghostTarget, _ghostUp);
            ghostPlane.quat.setFromRotationMatrix(_ghostMat);
            _ghostRollQuat.setFromAxisAngle(new THREE.Vector3(0, 0, 1), _ghostBankAngle.v);
            ghostPlane.quat.multiply(_ghostRollQuat);

            // Trail white/smoke contrail behind runaway airframe
            if (elapsed - ghostPlane.lastTrail > 0.04) {
              ghostPlane.lastTrail = elapsed;
              const idx3 = trailIdx * 3;
              trailPositions[idx3] = ghostPlane.pos.x;
              trailPositions[idx3 + 1] = ghostPlane.pos.y;
              trailPositions[idx3 + 2] = ghostPlane.pos.z;
              trailGeo.attributes.position.needsUpdate = true;
              trailIdx = (trailIdx + 1) % trailCount;
            }

            // Check solid building/mountain/ground/water impact
            const rawGround = getSurfaceHeight(ghostPlane.pos.x, ghostPlane.pos.z);
            const waterOrGround = Math.max(WATER_LEVEL, rawGround);
            const worldHit = sweepSphereVsWorld(
              prevX, prevY, prevZ,
              ghostPlane.pos.x, ghostPlane.pos.y, ghostPlane.pos.z,
              4.5,
              exploreModeActive
            );
            const hitSurface = worldHit.hit || ghostPlane.pos.y <= waterOrGround + 1.8 || ghostPlane.age > 32;
            if (hitSurface) {
              const impPos = worldHit.hit
                ? new THREE.Vector3(worldHit.hx, worldHit.hy, worldHit.hz)
                : new THREE.Vector3(ghostPlane.pos.x, waterOrGround + 0.5, ghostPlane.pos.z);
              const surf: CrashSurface = worldHit.hit
                ? 'building'
                : rawGround < WATER_LEVEL
                  ? 'water'
                  : 'ground';
              ghostPlane.active = false;
              aircraftRig.root.visible = false;
              const pPosNow = combat.getPlayerPosition(physics.position);
              const distToPlayer = impPos.distanceTo(pPosNow);
              enemyCrashPool.trigger({
                surface: surf,
                kind: 'aircraft',
                position: impPos,
                velocity: ghostPlane.vel.clone(),
                quaternion: ghostPlane.quat.clone(),
                impactSpeedMps: Math.max(55, ghostPlane.vel.length()),
                scale: 1.35,
                hullHex: 0xcbd5e1,
                secondaryHex: 0x334155,
                liveryHex: activeLiveryHex,
              });
              combat.applyBlastDamage(
                impPos,
                78,
                120,
                'environment',
                true,
                pPosNow,
                physics.quaternion,
                undefined,
                undefined,
                isActive
              );
              if (distToPlayer < 2200) {
                const distScale = THREE.MathUtils.clamp(1 - distToPlayer / 2200, 0.25, 1.0);
                audio.playCrashImpact(surf, distScale * 1.2, 'aircraft', { withFireAmbience: false });
                crashShakePending = Math.max(crashShakePending, distScale * 0.95);
                triggerGamepadRumble(curSettings.rumbleEnabled, distScale * 0.7, distScale * 0.5, 240);
              }
              radioCbRef.current?.('COMMAND', 'Empty aircraft impacted — fireball confirmed.', 'high', 'ghost_crash');
            }
          }
        }
        aircraftRig.root.position.copy(ghostPlane.pos);
        aircraftRig.root.quaternion.copy(ghostPlane.quat);
      } else if (combat.hasParkedPlane) {
        aircraftRig.root.position.copy(combat.parkedPlanePos);
        aircraftRig.root.quaternion.setFromEuler(new THREE.Euler(0, combat.parkedPlaneYaw, 0, 'YXZ'));
      }
      const activePlayerPos = combat.getPlayerPosition(physics.position);

      atmosphere.update(dt, elapsed, sim.timeOfDay, weatherSpec, activePlayerPos, fog);
      // Apply viewDistance preference via fog density so camera.far always keeps the 22000-unit sky dome visible
      const viewDistMult =
        curSettings.viewDistance === 'short' ? 1.48 : curSettings.viewDistance === 'far' ? 0.72 : 1.0;
      fog.density *= viewDistMult;
      world.update(
        elapsed,
        atmosphere.isNight,
        physics.waypointsPassed,
        sim.waypointsEnabled && curPhase === 'flying' && sim.playMode === 'air'
      );
      if (!sim.paused) {
        cityTraffic.update(dt, atmosphere.isNight);
      }

      aircraftRig.updateVisuals({
        dt,
        elapsed,
        throttle: ghostPlane.active ? ghostPlane.throttle : physics.actualThrust,
        pitchInput: ghostPlane.active ? 0 : physics.pitchInputSmooth,
        rollInput: ghostPlane.active ? 0 : physics.rollInputSmooth,
        yawInput: ghostPlane.active ? 0 : physics.yawInputSmooth,
        flaps: physics.flaps,
        gearDown: ghostPlane.active ? !ghostPlane.airborne || physics.gearDown : physics.gearDown,
        airspeedKts: (ghostPlane.active ? ghostPlane.vel.length() : physics.airspeedMps) * 1.94384,
        isNight: atmosphere.isNight,
        isCockpitCam: curPhase === 'flying' && sim.camera === 'cockpit' && sim.playMode === 'air',
      });

      // Emit subtle wingtip contrails in Air mode
      if (
        isActive &&
        sim.playMode === 'air' &&
        !physics.onGround &&
        (physics.airspeedMps > 62 || physics.position.y > 720) &&
        elapsed - lastTrailTime > 0.045
      ) {
        lastTrailTime = elapsed;
        _right.set(1, 0, 0).applyQuaternion(physics.quaternion);
        const span = activeAircraftId === 'horizon' ? 13.8 : activeAircraftId === 'falcon' ? 5.2 : 5.6;
        for (const side of [-1, 1]) {
          trailPositions[trailIdx * 3] = physics.position.x + _right.x * span * side;
          trailPositions[trailIdx * 3 + 1] = physics.position.y + _right.y * span * side;
          trailPositions[trailIdx * 3 + 2] = physics.position.z + _right.z * span * side;
          trailIdx = (trailIdx + 1) % trailCount;
        }
        (trailGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }

      // Step active crash physics, debris scatter, smoke, embers & firelight (player + AI wrecks)
      if (crashFx.active) {
        crashFx.step(dt);
      }
      enemyCrashPool.step(dt);

      // Camera positioning for Menu / Free-Orbit Wreck / Air / Car / On Foot
      const camMode: CameraMode = curPhase === 'menu' ? 'orbit' : sim.camera;
      const isAirChase =
        !(curPhase === 'crashed' && crashFx.active) &&
        curPhase !== 'menu' &&
        sim.playMode === 'air' &&
        camMode === 'chase';
      if (!isAirChase) {
        chaseCamActive = false;
      }

      if (curPhase === 'crashed' && crashFx.active) {
        const dist = wreckOrbitDist * wreckZoomScale;
        const cosP = Math.cos(wreckOrbitPitch);
        const sinP = Math.sin(wreckOrbitPitch);
        _camDesired.set(
          crashFx.orbitCenter.x + Math.sin(wreckOrbitYaw) * cosP * dist,
          crashFx.orbitCenter.y + sinP * dist + 2.2,
          crashFx.orbitCenter.z + Math.cos(wreckOrbitYaw) * cosP * dist
        );
        const groundFloor = getSolidSurfaceHeight(_camDesired.x, _camDesired.z, exploreModeActive);
        _camDesired.y = Math.max(_camDesired.y, groundFloor + 2.8);
        _camCurrentPos.lerp(_camDesired, 1 - Math.exp(-6.2 * dt));
        _camCurrentLook.lerp(crashFx.orbitCenter, 1 - Math.exp(-7.5 * dt));
        camera.position.copy(_camCurrentPos);
        camera.up.set(0, 1, 0);
        camera.lookAt(_camCurrentLook);
        if (Math.abs(camera.fov - 60) > 0.2) {
          camera.fov = THREE.MathUtils.lerp(camera.fov, 60, 1 - Math.exp(-5 * dt));
          camera.updateProjectionMatrix();
        }
      } else if (curPhase === 'menu') {
        const ang = elapsed * 0.22;
        if (sim.playMode === 'car') {
          aircraftRig.root.visible = false;
          combat.carRig.root.visible = true;
          combat.carRig.root.position.copy(combat.carPos);
          combat.carRig.root.rotation.y = combat.carYaw;
          combat.footRig.root.visible = false;
          const dist = 11.2;
          _camDesired.set(
            combat.carPos.x + Math.sin(ang) * dist,
            combat.carPos.y + 4.1,
            combat.carPos.z + Math.cos(ang) * dist
          );
          const camGround = getSolidSurfaceHeight(_camDesired.x, _camDesired.z, exploreModeActive, combat.carPos.y + 2.5);
          _camDesired.y = Math.max(_camDesired.y, camGround + 1.5);
          _camLook.set(combat.carPos.x, combat.carPos.y + 1.35, combat.carPos.z);
        } else if (sim.playMode === 'foot') {
          aircraftRig.root.visible = false;
          combat.carRig.root.visible = false;
          combat.footRig.root.visible = true;
          combat.footRig.root.position.copy(combat.footPos);
          combat.footRig.root.rotation.y = combat.footYaw;
          const dist = 4.9;
          _camDesired.set(
            combat.footPos.x + Math.sin(ang) * dist,
            combat.footPos.y + 2.05,
            combat.footPos.z + Math.cos(ang) * dist
          );
          const camGround = getSolidSurfaceHeight(_camDesired.x, _camDesired.z, exploreModeActive, combat.footPos.y + 2.0);
          _camDesired.y = Math.max(_camDesired.y, camGround + 0.85);
          _camLook.set(combat.footPos.x, combat.footPos.y + 1.15, combat.footPos.z);
        } else {
          aircraftRig.root.visible = true;
          combat.carRig.root.visible = false;
          combat.footRig.root.visible = false;
          const dist = spec.chaseDistance * 1.35;
          _camDesired.set(
            physics.position.x + Math.sin(ang) * dist,
            physics.position.y + spec.chaseHeight * 1.05 + 1.8,
            physics.position.z + Math.cos(ang) * dist
          );
          _camLook.set(physics.position.x, physics.position.y + 1.2, physics.position.z - 2);
        }
        _camCurrentPos.lerp(_camDesired, 1 - Math.exp(-4.8 * dt));
        _camCurrentLook.lerp(_camLook, 1 - Math.exp(-6.0 * dt));
        camera.position.copy(_camCurrentPos);
        camera.up.set(0, 1, 0);
        camera.lookAt(_camCurrentLook);
      } else if (sim.playMode === 'car') {
        const dist = 13.5;
        const bx = Math.sin(groundAimYaw) * Math.cos(groundAimPitch) * dist;
        const bz = Math.cos(groundAimYaw) * Math.cos(groundAimPitch) * dist;
        _camDesired.set(combat.carPos.x + bx, combat.carPos.y + 5.2 - groundAimPitch * 3.8, combat.carPos.z + bz);
        _camLook.set(
          combat.carPos.x - Math.sin(groundAimYaw) * 28,
          combat.carPos.y + 2.4 + groundAimPitch * 18,
          combat.carPos.z - Math.cos(groundAimYaw) * 28
        );
        const camGround = getSolidSurfaceHeight(_camDesired.x, _camDesired.z, exploreModeActive, combat.carPos.y + 3.0);
        _camDesired.y = Math.max(_camDesired.y, camGround + 2.2);
        _camCurrentPos.lerp(_camDesired, 1 - Math.exp(-10 * dt));
        _camCurrentLook.lerp(_camLook, 1 - Math.exp(-12 * dt));
        camera.position.copy(_camCurrentPos);
        camera.up.set(0, 1, 0);
        camera.lookAt(_camCurrentLook);
      } else if (sim.playMode === 'foot' && combat.isParachuting) {
        // 3rd-person parachute camera so the canopy, soldier, and landing zone are clearly visible
        const dist = 16.5;
        const bx = Math.sin(groundAimYaw) * dist;
        const bz = Math.cos(groundAimYaw) * dist;
        _camDesired.set(combat.footPos.x + bx, combat.footPos.y + 8.6 - groundAimPitch * 6.5, combat.footPos.z + bz);
        _camLook.set(combat.footPos.x, combat.footPos.y + 2.6, combat.footPos.z);
        const camGround = getSolidSurfaceHeight(_camDesired.x, _camDesired.z, exploreModeActive);
        _camDesired.y = Math.max(_camDesired.y, camGround + 2.2);
        _camCurrentPos.lerp(_camDesired, 1 - Math.exp(-9 * dt));
        _camCurrentLook.lerp(_camLook, 1 - Math.exp(-11 * dt));
        camera.position.copy(_camCurrentPos);
        camera.up.set(0, 1, 0);
        camera.lookAt(_camCurrentLook);
        if (Math.abs(camera.fov - 68) > 0.2) {
          camera.fov = THREE.MathUtils.lerp(camera.fov, 68, 1 - Math.exp(-8 * dt));
          camera.updateProjectionMatrix();
        }
      } else if (sim.playMode === 'foot' && sim.camera !== 'cockpit') {
        combat.thirdPersonFoot = true;
        combat.footRig.root.visible = true;
        combat.footRig.root.position.copy(combat.footPos);
        combat.footRig.root.rotation.y = combat.footYaw;
        // Tactical Over-the-Shoulder 3rd-Person Camera (smooth ADS zoom, sprint pullback, clear crosshair sightline)
        const dist = adsActive ? 2.85 : gSprint && combat.footSpeed > 10 ? 5.35 : 4.6;
        const shoulderRight = adsActive ? 0.68 : 0.78;
        const shoulderUp = adsActive ? 1.88 : 2.15;
        const sinY = Math.sin(groundAimYaw);
        const cosY = Math.cos(groundAimYaw);
        const cosP = Math.cos(groundAimPitch);
        const sinP = Math.sin(groundAimPitch);

        // Right vector perpendicular to aim yaw
        const rx = cosY * shoulderRight;
        const rz = -sinY * shoulderRight;
        const backX = sinY * cosP * dist;
        const backZ = cosY * cosP * dist;
        const camY = combat.footPos.y + shoulderUp - sinP * dist * 0.68;

        _camDesired.set(combat.footPos.x + rx + backX, camY, combat.footPos.z + rz + backZ);
        const camGround = getSolidSurfaceHeight(_camDesired.x, _camDesired.z, exploreModeActive, combat.footPos.y + 2.6);
        _camDesired.y = Math.max(_camDesired.y, camGround + 0.85);

        // Look downrange along the player's exact aim ray past the right shoulder
        _fwd.set(-sinY * cosP, sinP, -cosY * cosP);
        _camLook.set(
          combat.footPos.x + rx * 0.5 + _fwd.x * 26,
          combat.footPos.y + 1.66 + _fwd.y * 26,
          combat.footPos.z + rz * 0.5 + _fwd.z * 26
        );
        _camCurrentPos.lerp(_camDesired, 1 - Math.exp(-14 * dt));
        _camCurrentLook.lerp(_camLook, 1 - Math.exp(-18 * dt));
        camera.position.copy(_camCurrentPos);
        camera.up.set(0, 1, 0);
        camera.lookAt(_camCurrentLook);
        const targetFov = adsActive ? 48 : gSprint && combat.footSpeed > 10 ? 74 : 66;
        if (Math.abs(camera.fov - targetFov) > 0.15) {
          camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-14 * dt));
          camera.updateProjectionMatrix();
        }
      } else if (sim.playMode === 'foot') {
        combat.thirdPersonFoot = false;
        if (!combat.isParachuting) combat.footRig.root.visible = false;
        // MW3-style First-Person Eye Camera with smooth ADS FOV zoom & sprint head-bob
        const headBob = combat.footSpeed > 1 && combat.footGrounded ? Math.sin(elapsed * 12) * 0.055 : 0;
        const eyeY = combat.footPos.y + 1.66 + headBob;
        camera.position.set(combat.footPos.x, eyeY, combat.footPos.z);
        _fwd.set(
          -Math.sin(groundAimYaw) * Math.cos(groundAimPitch),
          Math.sin(groundAimPitch),
          -Math.cos(groundAimYaw) * Math.cos(groundAimPitch)
        );
        camera.up.set(0, 1, 0);
        camera.lookAt(
          camera.position.x + _fwd.x * 40,
          camera.position.y + _fwd.y * 40,
          camera.position.z + _fwd.z * 40
        );
        const targetFov = adsActive ? 42 : gSprint && combat.footSpeed > 10 ? 74 : 68;
        if (Math.abs(camera.fov - targetFov) > 0.15) {
          camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-14 * dt));
          camera.updateProjectionMatrix();
        }
      } else if (camMode === 'chase') {
        if (!isDragging) {
          if (Math.abs(orbitYaw) > 0.002) {
            orbitYaw = THREE.MathUtils.lerp(orbitYaw, 0, 1 - Math.exp(-3.4 * dt));
          }
          if (Math.abs(orbitPitch - 0.22) > 0.002) {
            orbitPitch = THREE.MathUtils.lerp(orbitPitch, 0.22, 1 - Math.exp(-3.4 * dt));
          }
        }

        _fwd.set(0, 0, -1).applyQuaternion(physics.quaternion).normalize();
        _camUp.set(0, 1, 0).applyQuaternion(physics.quaternion).normalize();

        // Blend world-up with aircraft-up so banking feels alive while avoiding vertical climb flips
        const verticalFactor = Math.abs(_fwd.y);
        const bankWeight = 0.28 * THREE.MathUtils.clamp(1 - (verticalFactor - 0.72) / 0.26, 0, 1);
        _camTargetUp.copy(_camWorldUp).lerp(_camUp, bankWeight).normalize();
        if (_camTargetUp.lengthSq() < 0.001) _camTargetUp.copy(_camWorldUp);

        const airspeedKts = physics.airspeedMps * 1.94384;
        const speedPullback =
          1 +
          THREE.MathUtils.clamp((airspeedKts - 140) / 300, 0, 0.16) +
          (physics.actualThrust > 0.92 ? 0.06 : 0);
        const dist = spec.chaseDistance * orbitDistScale * speedPullback;
        const height = spec.chaseHeight * (0.68 + orbitPitch * 1.15);

        // True 3D tail vector behind aircraft flight orientation
        _camTailDir.copy(_fwd).negate();
        if (Math.abs(orbitYaw) > 0.0005) {
          _quatTemp.setFromAxisAngle(_camWorldUp, orbitYaw);
          _camTailDir.applyQuaternion(_quatTemp);
        }
        const pitchDelta = orbitPitch - 0.22;
        if (Math.abs(pitchDelta) > 0.0005) {
          _right.crossVectors(_fwd, _camTargetUp);
          if (_right.lengthSq() > 0.0001) {
            _right.normalize();
            _quatTemp.setFromAxisAngle(_right, -pitchDelta * 0.65);
            _camTailDir.applyQuaternion(_quatTemp);
          }
        }
        _offset.copy(_camTailDir).multiplyScalar(dist).addScaledVector(_camTargetUp, height);

        // Look ahead along flight path so plane stays framed cleanly in lower-center
        _camLook.copy(_fwd).multiplyScalar(32).addScaledVector(_camTargetUp, 1.5);

        if (!chaseCamActive) {
          _camChaseOffset.copy(_offset);
          _camChaseLookOffset.copy(_camLook);
          _camCurrentUp.copy(_camTargetUp);
          chaseCamActive = true;
        } else {
          // Damp in relative aircraft space so high airspeed never causes lagging world-space drift
          _camChaseOffset.lerp(_offset, 1 - Math.exp(-9.5 * dt));
          _camChaseLookOffset.lerp(_camLook, 1 - Math.exp(-12 * dt));
          _camCurrentUp.lerp(_camTargetUp, 1 - Math.exp(-8 * dt)).normalize();
        }

        _camDesired.copy(physics.position).add(_camChaseOffset);
        const chaseGround = getSolidSurfaceHeight(_camDesired.x, _camDesired.z, exploreModeActive);
        _camDesired.y = Math.max(_camDesired.y, chaseGround + 2.5);

        _camCurrentPos.copy(_camDesired);
        _camCurrentLook.copy(physics.position).add(_camChaseLookOffset);
        camera.position.copy(_camCurrentPos);
        camera.up.copy(_camCurrentUp);
        camera.lookAt(_camCurrentLook);

        const speedBoost = THREE.MathUtils.clamp((airspeedKts - 140) / 220, 0, 1) * 11;
        const afterburnerBoost = physics.actualThrust > 0.92 ? 3.5 : 0;
        const targetFov = THREE.MathUtils.clamp(curSettings.fov + speedBoost + afterburnerBoost, 50, 92);
        if (Math.abs(camera.fov - targetFov) > 0.1) {
          camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-5 * dt));
          camera.updateProjectionMatrix();
        }
      } else if (camMode === 'cockpit') {
        _offset.set(spec.cockpitOffset[0], spec.cockpitOffset[1], spec.cockpitOffset[2]).applyQuaternion(physics.quaternion);
        camera.position.copy(physics.position).add(_offset);
        _fwd.set(0, -0.04, -1).applyQuaternion(physics.quaternion);
        _camUp.set(0, 1, 0).applyQuaternion(physics.quaternion);
        camera.up.copy(_camUp);
        camera.lookAt(camera.position.x + _fwd.x * 200, camera.position.y + _fwd.y * 200, camera.position.z + _fwd.z * 200);
        const cockpitFov = THREE.MathUtils.clamp(curSettings.fov + 4 + (physics.airspeedMps * 1.94384 > 220 ? 3.5 : 0), 54, 88);
        if (Math.abs(camera.fov - cockpitFov) > 0.15) {
          camera.fov = THREE.MathUtils.lerp(camera.fov, cockpitFov, 1 - Math.exp(-5 * dt));
          camera.updateProjectionMatrix();
        }
      } else if (camMode === 'wing') {
        _offset.set(spec.wingCamOffset[0], spec.wingCamOffset[1], spec.wingCamOffset[2]).applyQuaternion(physics.quaternion);
        camera.position.copy(physics.position).add(_offset);
        _quatTemp.copy(physics.quaternion);
        _fwd.set(-0.22, -0.06, -1).applyQuaternion(_quatTemp);
        _camUp.set(0, 1, 0).applyQuaternion(_quatTemp);
        camera.up.copy(_camUp);
        camera.lookAt(camera.position.x + _fwd.x * 180, camera.position.y + _fwd.y * 180, camera.position.z + _fwd.z * 180);
      } else if (camMode === 'orbit') {
        const dist = spec.chaseDistance * 1.45 * orbitDistScale;
        _camDesired.set(
          physics.position.x + Math.sin(orbitYaw) * Math.cos(orbitPitch) * dist,
          physics.position.y + Math.sin(orbitPitch) * dist + 2.5,
          physics.position.z + Math.cos(orbitYaw) * Math.cos(orbitPitch) * dist
        );
        camera.position.lerp(_camDesired, 1 - Math.exp(-8 * dt));
        camera.up.set(0, 1, 0);
        camera.lookAt(physics.position);
      } else if (camMode === 'tower') {
        camera.position.lerp(world.towerLightPos, 1 - Math.exp(-4 * dt));
        camera.up.set(0, 1, 0);
        camera.lookAt(physics.position);
        const distToPlane = camera.position.distanceTo(physics.position);
        const zoomFov = THREE.MathUtils.clamp(1800 / Math.max(40, distToPlane), 18, 62);
        camera.fov = THREE.MathUtils.lerp(camera.fov, zoomFov, 1 - Math.exp(-4 * dt));
        camera.updateProjectionMatrix();
      }

      // Sync 3rd-person visibility so the full operator rig renders and animates in 3rd-person Foot mode
      combat.thirdPersonFoot = isFootMode && sim.camera !== 'cockpit';

      // Step Combined-Arms Battlefield Simulation (always lively even behind menu!)
      const combatStep = combat.step(
        dt,
        elapsed,
        camera,
        physics.position,
        physics.quaternion,
        firePrimary,
        fireSecondary,
        {
          forward: gForward,
          strafe: gStrafe,
          sprint: gSprint,
          jump: gJump,
          aimYaw: groundAimYaw,
          aimPitch: groundAimPitch,
          firePrimary,
          fireSecondary,
        },
        isActive
      );

      if (combatStep.events.firedGun) audio.playGunShot(sim.playMode, combatStep.events.weaponSound);
      if (combatStep.events.firedMissile) audio.playMissileLaunch();
      if (combatStep.events.destroyedUnits.length > 0) {
        for (const du of combatStep.events.destroyedUnits) {
          enemyCrashPool.trigger({
            position: du.position,
            velocity: du.velocity,
            quaternion: du.quaternion,
            surface: du.surface,
            kind: du.kind === 'car' ? 'vehicle' : 'aircraft',
            scale: du.scale,
            hullHex: du.hullHex,
            secondaryHex: du.secondaryHex,
            liveryHex: du.liveryHex,
            impactSpeedMps: du.kind === 'jet' ? Math.max(55, du.velocity.length()) : 38,
          });
          if (du.distanceToPlayer < 1650) {
            const distScale = THREE.MathUtils.clamp(1 - du.distanceToPlayer / 1650, 0.25, 1.0);
            const bossBoost = du.isBoss ? 1.25 : 1.0;
            audio.playCrashImpact(
              du.surface,
              Math.min(1.35, distScale * bossBoost * 1.05),
              du.kind === 'car' ? 'vehicle' : 'aircraft',
              { withFireAmbience: false }
            );
          }
        }
      }
      if (combatStep.events.explosion) {
        audio.playExplosion(combatStep.events.explosionNear);
        if (combatStep.events.explosionNear) triggerGamepadRumble(curSettings.rumbleEnabled, 0.55, 0.4, 180);
      }
      if (combatStep.events.hitConfirmed) {
        audio.playHitTick();
        triggerGamepadRumble(curSettings.rumbleEnabled, 0.15, 0.3, 60);
      }
      if (combatStep.events.playerHit) {
        audio.playIncomingHit();
        triggerGamepadRumble(curSettings.rumbleEnabled, 0.7, 0.5, 170);
      }
      if (trafficHitCooldown > 0) trafficHitCooldown = Math.max(0, trafficHitCooldown - dt);
      let trafficDied = false;
      if (isActive && !combatStep.events.playerDied && trafficHitCooldown <= 0) {
        const tpPos = combat.getPlayerPosition(physics.position);
        const tpRad = sim.playMode === 'air' ? 7.5 : sim.playMode === 'car' ? 3.5 : 1.45;
        const knockOutCar = sim.playMode !== 'foot';
        if (cityTraffic.checkCollision(tpPos.x, tpPos.y, tpPos.z, tpRad, _trafficHit, knockOutCar)) {
          trafficHitCooldown = 0.45;
          const res = combat.applyTrafficHit(
            _trafficHit.x,
            _trafficHit.y,
            _trafficHit.z,
            _trafficHit.dirX,
            _trafficHit.dirZ,
            _trafficHit.speedMps,
            physics.quaternion,
            knockOutCar
          );
          audio.playIncomingHit();
          if (knockOutCar) {
            audio.playCrashImpact('ground', 0.65);
          }
          combatJuice.addShake(sim.playMode === 'foot' ? 0.65 : 0.9);
          triggerGamepadRumble(curSettings.rumbleEnabled, 0.85, 0.6, 200);
          trafficDied = res.died;
        }
      }
      if (combatStep.events.sectorCaptured) {
        audio.playSectorCapture();
        combatJuice.triggerFlash(0.18);
        combatJuice.addShake(0.45);
      }
      if (combatStep.events.baseCaptures.length > 0) {
        for (const bc of combatStep.events.baseCaptures) {
          radioCbRef.current?.('COMMAND', `${bc.code} ${bc.name} secured! +${bc.rewardCredits} CR`, 'high', `cap_${bc.code}`);
          baseCapCbRef.current(bc);
        }
      } else if (combatStep.events.allyBaseCaptured) {
        baseCapCbRef.current();
      }
      if (combatStep.events.killEvents.length > 0) {
        for (const ke of combatStep.events.killEvents) {
          if (ke.isBoss) {
            audio.playBossKill();
            combatJuice.triggerHitStop(0.065);
            combatJuice.triggerFlash(0.24);
            combatJuice.addShake(1.45);
            radioCbRef.current?.('COMMAND', `${combatStep.telemetry.bossCallsign} confirmed splashed! Great flying.`, 'high', 'boss_down');
          } else {
            combatJuice.triggerFlash(0.1);
            combatJuice.addShake(0.32);
            if (ke.streak >= 2) {
              audio.playKillStreak(ke.streak);
            }
          }
        }
        killCbRef.current(combatStep.events.killEvents);
      }
      if (combatStep.events.lootPickups.length > 0) {
        audio.playMedalChime();
        lootCbRef.current?.(combatStep.events.lootPickups);
      }
      if (combatStep.events.endlessWaveCleared !== null) {
        audio.playSectorCapture();
        radioCbRef.current?.('COMMAND', `Wave ${combatStep.events.endlessWaveCleared} cleared! Resupplying +20% hull.`, 'high', `wave_clr_${combatStep.events.endlessWaveCleared}`);
        endlessWaveClearRef.current?.(combatStep.events.endlessWaveCleared);
      }
      if (combatStep.events.endlessWave30Reached) {
        audio.playBossKill();
        radioCbRef.current?.(
          'COMMAND',
          `Wave ${combatStep.telemetry.endlessTargetWave} beaten! Choose to push higher or deploy to the next continent.`,
          'high',
          'wave_milestone'
        );
        endlessWave30Ref.current?.();
      }

      // Sync remote online players with composite 3D rigs, dead reckoning, nameplates & revive beacons
      const _localPos = combat.getPlayerPosition(physics.position);
      remoteRenderer.update(remoteSquadmatesRef.current, dt, elapsed, remoteIsRivalRef.current, _localPos);
      // RWR missile lock audio & radio warning
      const missileWarn = combatStep.telemetry.missileWarning;
      audio.playRwrLockTick(dt, isActive && missileWarn.active && !exploreModeActive, missileWarn.distM < 320 ? 0.9 : 0.45);
      if (isActive && missileWarn.active && !exploreModeActive) {
        radioCbRef.current?.('RWR', `Incoming missile lock at ${missileWarn.distM}m — pop flares [X]!`, 'critical', 'rwr_lock');
      }
      // Adaptive music pulse intensity
      const musicIntensity = exploreModeActive || commercialModeActive
        ? 0.15
        : missileWarn.active
          ? 0.95
          : combatStep.telemetry.activeBoss && combatStep.telemetry.activeBoss.distM < 1300
            ? 0.85
            : 0.52;
      audio.updateAdaptiveMusic(dt, isActive, musicIntensity);

      if (crashShakePending > 0) {
        combatJuice.addShake(crashShakePending);
        shakeAmount = Math.max(shakeAmount, crashShakePending);
        crashShakePending = 0;
      }
      if (combatStep.events.shakeImpulse > 0 && curSettings.screenShake) {
        combatJuice.addShake(combatStep.events.shakeImpulse);
        shakeAmount = Math.min(2.6, shakeAmount + combatStep.events.shakeImpulse);
      }
      combatJuice.step(dt);
      if (combatJuice.shake > 0.008 && curSettings.screenShake && (isActive || curPhase === 'crashed')) {
        combatJuice.sampleShake(_shakeSample);
        const mult = curPhase === 'crashed' ? 1.35 : 0.9;
        camera.position.x += _shakeSample.x * mult;
        camera.position.y += _shakeSample.y * mult;
        camera.position.z += _shakeSample.z * mult;
        shakeAmount = combatJuice.shake;
      } else {
        shakeAmount = 0;
      }
      if (killFlashRef.current) {
        const fi = combatJuice.getFlashIntensity();
        killFlashRef.current.style.opacity = fi > 0.01 ? String((fi * 0.24).toFixed(3)) : '0';
      }
      if (lowHullRef.current) {
        const hpRatio = combatStep.telemetry.playerMaxHp > 0
          ? combatStep.telemetry.playerHp / combatStep.telemetry.playerMaxHp
          : 1;
        if (isActive && !exploreModeActive && hpRatio > 0 && hpRatio < 0.28) {
          const severity = (0.28 - hpRatio) / 0.28;
          const pulse = 0.55 + 0.45 * Math.sin(elapsed * 6.5);
          lowHullRef.current.style.opacity = (severity * pulse * 0.42).toFixed(3);
        } else {
          lowHullRef.current.style.opacity = '0';
        }
      }

      // Downed Co-op / Endless spectator camera smoothly follows chosen living teammate
      const specId = spectateUidRef.current;
      if (specId && curPhase === 'crashed' && !photoModeRef.current) {
        const tr = remoteRenderer.getTrackedTransform(specId, _camLook);
        if (tr.found) {
          const d = tr.mode === 'foot' ? 14 : tr.mode === 'car' ? 22 : 34;
          const h = tr.mode === 'foot' ? 5 : tr.mode === 'car' ? 9 : 11;
          const camYaw = tr.yaw + wreckOrbitYaw * 0.25;
          _camDesired.set(
            _camLook.x + Math.sin(camYaw) * d,
            Math.max(getSolidSurfaceHeight(_camLook.x, _camLook.z, true) + 2, _camLook.y + h),
            _camLook.z + Math.cos(camYaw) * d
          );
          camera.position.lerp(_camDesired, 1 - Math.exp(-6.5 * dt));
          camera.up.set(0, 1, 0);
          camera.lookAt(_camLook.x, _camLook.y + 1.5, _camLook.z);
        }
      }

      // Live Photo Mode free orbit camera while paused
      if (photoModeRef.current) {
        const focus = combat.getPlayerPosition(physics.position);
        const dist = (sim.playMode === 'foot' ? 10 : 28) * orbitDistScale;
        camera.position.set(
          focus.x + Math.sin(orbitYaw) * Math.cos(orbitPitch) * dist,
          Math.max(getSolidSurfaceHeight(focus.x, focus.z, true) + 1.4, focus.y + 3.5 + Math.sin(orbitPitch) * dist),
          focus.z + Math.cos(orbitYaw) * Math.cos(orbitPitch) * dist
        );
        camera.up.set(0, 1, 0);
        camera.lookAt(focus.x, focus.y + 1.8, focus.z);
        if (Math.abs(camera.fov - photoFovRef.current) > 0.15) {
          camera.fov = photoFovRef.current;
          camera.updateProjectionMatrix();
        }
      }
      if ((combatStep.events.playerDied || trafficDied) && isActive) {
        const pPos = combat.getPlayerPosition(physics.position);
        const overWater = getSurfaceHeight(pPos.x, pPos.z) < WATER_LEVEL;
        const kind: CrashKind = sim.playMode === 'air' ? 'aircraft' : sim.playMode === 'car' ? 'vehicle' : 'trooper';
        triggerCrashSequence(
          overWater ? 'water' : 'ground',
          kind,
          pPos,
          sim.playMode === 'air' ? physics.velocity : new THREE.Vector3(0, 6, 0),
          sim.playMode === 'air' ? physics.quaternion : undefined,
          sim.playMode === 'air' ? Math.max(45, physics.airspeedMps) : 35
        );
        crashCbRef.current(
          sim.playMode === 'air'
            ? 'Your aircraft was shot down by enemy forces.'
            : sim.playMode === 'car'
              ? 'Your armored vehicle was destroyed.'
              : 'Your trooper was eliminated in combat.'
        );
      }

      // Audio loop (engine hum in air, quiet wind/combat on ground)
      audio.update(
        dt,
        activeAircraftId,
        sim.playMode === 'air' ? physics.actualThrust : sim.playMode === 'car' ? Math.abs(combat.carSpeed) / 45 : 0,
        sim.playMode === 'air' ? physics.airspeedMps * 1.94384 : sim.playMode === 'car' ? Math.abs(combat.carSpeed) * 2.5 : 10,
        sim.playMode === 'air' ? physics.stalled : false,
        isActive
      );

      // Update MW3 First-Person Weapon Viewmodel directly attached to camera (hidden in 3rd-person)
      fpsRig.update({
        dt,
        elapsed,
        visible: isFootMode && !combat.isParachuting && sim.camera === 'cockpit' && curPhase === 'flying',
        ads: adsActive,
        moveSpeed: combat.footSpeed,
        firing: firePrimary && combat.ammo > 0 && !combatStep.telemetry.reloading,
        reloading: combatStep.telemetry.reloading,
        recoilImpulse: combatStep.events.fpsRecoilImpulse,
      });

      // Release pointer lock cleanly when leaving Foot mode or pausing
      if ((sim.playMode !== 'foot' || curPhase !== 'flying' || sim.paused) && document.pointerLockElement === renderer.domElement) {
        document.exitPointerLock?.();
      }

      // Explore Mode Landmark Discovery Beacons, auto-discovery & HUD list
      const isExplore = combatStep.telemetry.exploreMode && !commercialModeActive;
      exploreBeaconGroup.visible = isExplore;

      // Commercial Mode Destination Airport Beacon & Arrival Payout Check
      if (commercialModeActive && commercialDestId) {
        const destAp = AIRPORTS.find((a) => a.id === commercialDestId);
        if (destAp) {
          commBeaconGroup.visible = true;
          const pulse = 1.35 * (1 + Math.sin(elapsed * 3.0) * 0.12);
          commRing.scale.set(pulse, pulse, 1);
          const distToDest = Math.hypot(physics.position.x - destAp.x, physics.position.z - destAp.z);
          if (
            isActive &&
            sim.playMode === 'air' &&
            physics.onGround &&
            !physics.crashed &&
            !commercialArrived &&
            distToDest <= Math.max(340, destAp.runwayLength * 0.56)
          ) {
            commercialArrived = true;
            combat.planeFuel = 100;
            audio.playMedalChime();
            commercialArrivalCbRef.current?.(destAp.id, lastTouchdownFpm);
          }
        }
      } else {
        commBeaconGroup.visible = false;
      }

      if (isExplore) {
        let nearestLm: string | null = null;
        let nearestLmDist = Infinity;
        let discoveredCount = 0;
        const exploreLandmarks: Array<{ name: string; x: number; z: number; discovered: boolean }> = [];
        for (const be of beaconEntries) {
          const d = Math.hypot(activePlayerPos.x - be.x, activePlayerPos.z - be.z);
          if (isActive && d < 165 && !discoveredLandmarks.has(be.name)) {
            discoveredLandmarks.add(be.name);
            audio.playMedalChime();
            landmarkCbRef.current?.(be.name);
          }
          const disc = discoveredLandmarks.has(be.name);
          if (disc) discoveredCount++;
          be.pillar.visible = !disc;
          be.ring.visible = !disc;
          if (be.ring.visible) {
            const pulse = 1 + Math.sin(elapsed * 3.2) * 0.1;
            be.ring.scale.set(pulse, pulse, 1);
          }
          exploreLandmarks.push({ name: be.name, x: be.x, z: be.z, discovered: disc });
          if (d < nearestLmDist) {
            nearestLmDist = d;
            nearestLm = `${be.name} (${Math.round(d)}m)${disc ? ' ✓' : ''}`;
          }
        }
        combatStep.telemetry.nearestLandmark = nearestLm;
        combatStep.telemetry.exploreLandmarks = exploreLandmarks;
        combatStep.telemetry.discoveredCount = discoveredCount;
      }

      if (elapsed - lastTelemetryTime > 0.16) {
        lastTelemetryTime = elapsed;
        const tel = physics.getTelemetry(sim.weather);
        tel.braking = brake;
        telemetryCbRef.current(tel);
        combatCbRef.current(combatStep.telemetry);
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    if (isSoftwareGl) afterDraw(tick);
    else frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      renderer.domElement.removeEventListener('gesturestart', onGesturePrevent);
      renderer.domElement.removeEventListener('gesturechange', onGesturePrevent);
      renderer.domElement.removeEventListener('gestureend', onGesturePrevent);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      atmosphere.dispose();
      world.dispose();
      cityTraffic.dispose();
      combat.dispose();
      crashFx.dispose();
      enemyCrashPool.dispose();
      fpsRig.dispose();
      aircraftRig.dispose();
      trailGeo.dispose();
      trailMat.dispose();
      beaconGeo.dispose();
      beaconRingGeo.dispose();
      beaconMat.dispose();
      beaconRingMat.dispose();
      commBeaconMat.dispose();
      commRingMat.dispose();
      remoteRenderer.dispose();
      envTex?.dispose();
      audio.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [onActionsReady]);

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div ref={mountRef} className="w-full h-full cursor-crosshair" />
      <div
        ref={killFlashRef}
        className="pointer-events-none absolute inset-0 z-10"
        style={{
          opacity: 0,
          boxShadow: 'inset 0 0 90px rgba(251, 191, 36, 0.85)',
        }}
      />
      <div
        ref={lowHullRef}
        className="pointer-events-none absolute inset-0 z-10"
        style={{
          opacity: 0,
          boxShadow: 'inset 0 0 110px rgba(220, 38, 38, 0.9)',
        }}
      />
      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#09111c] z-50 text-center p-6">
          <div className="max-w-md rounded-xl border border-amber-400/40 bg-[#0d1726] p-6">
            <h2 className="font-display text-xl font-semibold text-white">3D Graphics Unavailable</h2>
            <p className="text-slate-300 text-sm mt-2">{webglError}</p>
            <p className="text-slate-400 text-xs mt-2">Try enabling hardware acceleration or opening in Safari/Chrome.</p>
          </div>
        </div>
      )}
      {contextLost && !webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#09111c]/95 z-50 text-center p-6">
          <div>
            <h2 className="font-display text-xl font-semibold text-white">Graphics context interrupted</h2>
            <p className="text-slate-400 text-sm mt-2">Restoring 3D viewport automatically…</p>
          </div>
        </div>
      )}
    </div>
  );
}
