import { useCallback, useEffect, useRef, useState } from 'react';
import { Award, Camera, Car, Compass, Globe, Home, Lock, Pause, Plane, RotateCcw, User, Volume2, VolumeX } from 'lucide-react';
import { FlightViewport, type FlightViewportActions } from './components/FlightViewport';
import { FlightHud } from './components/FlightHud';
import { ControlDock } from './components/ControlDock';
import { MenuOverlay } from './components/MenuOverlay';
import { WorldMapModal } from './components/WorldMapModal';
import { ArmoryModal, type HQTab } from './components/ArmoryModal';
import { AccountModal } from './components/AccountModal';
import { PauseSettingsModal } from './components/PauseSettingsModal';
import { SortieBriefingModal } from './components/SortieBriefingModal';
import { DebriefModal } from './components/DebriefModal';
import { AchievementsModal } from './components/AchievementsModal';
import { AchievementToast, type AchievementToastItem } from './components/AchievementToast';
import { EndlessLobbyModal } from './components/EndlessLobbyModal';
import { OnlineBattleModal, type CloudSaveUiStatus } from './components/OnlineBattleModal';
import { OnlineScoreboard, type ScoreboardRow } from './components/OnlineScoreboard';
import { SpectateOverlay } from './components/SpectateOverlay';
import { FirstSortieGuide } from './components/FirstSortieGuide';
import { Wave30Modal } from './components/Wave30Modal';
import { PhotoModeOverlay } from './components/PhotoModeOverlay';
import { MobileControls, type TouchInputState } from './components/MobileControls';
import { getBossAceProfile, getEndlessTargetWave, loadGameSettings, saveGameSettings, type GameSettings } from './sim/gameSettings';
import { RadioCommsManager, type RadioMessage } from './sim/radioComms';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth } from './sim/firebase';
import {
  leaveSurvivalRoom,
  pushSquadmateState,
  submitSurvivalScore,
  subscribeToSurvivalRoom,
  updateRoomHostState,
  type OnlineSquadmate,
  type OnlineSurvivalRoom,
} from './sim/endlessOnline';
import {
  castBattleContinentVote,
  claimBattleBase,
  endBattleRoom,
  launchBattleRoom,
  leaveBattleRoom,
  pushBattlePlayerState,
  setBattleRoomVisibility,
  subscribeToBattleRoom,
  type BattleRoomVisibility,
  type OnlineBattlePlayer,
  type OnlineBattleRoom,
} from './sim/onlineBattle';
import {
  launchCoopBattleRoom,
  leaveCoopBattleRoom,
  markCoopBaseCaptured,
  markCoopBossDefeated,
  pushCoopPlayerState,
  setCoopRoomVisibility,
  subscribeToCoopBattleRoom,
  triggerCoopRevive,
  type CoopBattlePlayer,
  type CoopBattleRoom,
  type RoomVisibility,
} from './sim/coopBattle';
import { subscribeToFriends, type FriendsState } from './sim/friends';
import {
  hashSavePayload,
  loadCloudSave,
  saveCloudSave,
  shouldPreferCloudSave,
} from './sim/cloudSave';
import {
  clearInviteParamsFromUrl,
  parseStartupInviteParams,
  type PendingInvite,
} from './sim/inviteLinks';
import { getLiveryPaintHex } from './sim/liveryColors';
import {
  clearLastCoopServer,
  loadLastCoopServer,
  saveLastCoopServer,
  type MatchFeedItem,
  type SavedLastCoopServer,
} from './sim/matchFeed';
import {
  createLocalAccount,
  getActiveLocalUser,
  getLocalAccountNames,
  saveLocalAccountData,
  signInLocalAccount,
  signOutLocalAccount,
} from './sim/localAuth';
import {
  AIRCRAFT_SPECS,
  WEATHER_PRESETS,
  type AircraftId,
  type CameraMode,
  type FlightPhase,
  type FlightTelemetry,
  type SimControlState,
  type SpawnId,
  type WeatherPreset,
} from './sim/types';
import {
  DEFAULT_COMBAT_TELEMETRY,
  type BaseCaptureEvent,
  type CombatTelemetry,
  type KillEvent,
  type LootPickupEvent,
  type PlayMode,
  type SavedContinentProgress,
  type SavedPlayerSnapshot,
} from './sim/combatTypes';
import { CONTINENTS, CONTINENT_MAP, type ContinentId } from './sim/continents';
import { AIRPORTS, CONTINENT_AIRPORTS } from './sim/worldData';
import {
  BANDAGE_COST,
  BANDAGE_HEAL_PCT,
  LIVERIES,
  LOOT_CRATE_COST,
  MAX_BANDAGES,
  MEDKIT_PACK_COST,
  MEDKIT_PACK_COUNT,
  MEDAL_DEFS,
  UPGRADE_DEFS,
  applyMissionProgress,
  createDefaultCareer,
  createInitialMissions,
  getArmoryMultipliers,
  getKillRewards,
  getRankInfo,
  getUpgradeCost,
  type CareerStats,
  type LiveryId,
  type UpgradeKey,
} from './sim/progression';
import {
  DUTY_CATALOG,
  PLANE_CATALOG,
  VEHICLE_CATALOG,
  WEAPON_CATALOG,
} from './sim/arsenal';
import type { AtlasLocation } from './sim/worldAtlas';

const CAMERA_CYCLE: CameraMode[] = ['chase', 'cockpit', 'wing', 'orbit', 'tower'];
const CAMPAIGN_STORAGE_KEY = 'skyline_world_campaign_v1';
const CAREER_STORAGE_KEY = 'skyline_career_v2';
const BEST_TIMES_STORAGE_KEY = 'skyline_best_times_v1';
const COMMERCIAL_PLANES = ['p_horizon', 'p_turkish_a350'] as const;
const COMMERCIAL_CRASH_FINE = 400;
const COMMERCIAL_CIRCUIT_BONUS = 500;

function loadBestTimes(): Partial<Record<string, number>> {
  try {
    const raw = localStorage.getItem(BEST_TIMES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Partial<Record<string, number>> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

interface CommercialRouteState {
  originId: string;
  destId: string;
  payout: number;
  legIndex: number;
  visitedIds: string[];
}

function getNextCommercialRoute(
  originId: string,
  visitedIds: string[] = [],
  airportsList = AIRPORTS
): CommercialRouteState {
  const curIdx = airportsList.findIndex((a) => a.id === originId);
  const legIndex = curIdx >= 0 ? curIdx : 0;
  const nextIdx = (legIndex + 1) % airportsList.length;
  const origin = airportsList[legIndex] || airportsList[0];
  const dest = airportsList[nextIdx] || airportsList[0];
  const distM = Math.hypot(dest.x - origin.x, dest.z - origin.z);
  const basePay = Math.max(550, Math.round(distM / 11) + (dest.elevation >= 200 ? 140 : 0));
  return { originId: origin.id, destId: dest.id, payout: basePay, legIndex, visitedIds };
}

interface CommercialPendingSwitch {
  arrivedAirportId: string;
  arrivedIcao: string;
  arrivedName: string;
  totalPay: number;
  grade: string;
  circuitBonus: number;
  visitedCount: number;
  totalStops: number;
  advancesToContinentId: ContinentId | null;
  advancesToContinentName: string | null;
  nextPlaneId: (typeof COMMERCIAL_PLANES)[number];
  nextPlaneName: string;
  nextRoute: CommercialRouteState;
  nextDestIcao: string;
  nextDestName: string;
}

interface CampaignState {
  activeContinent: ContinentId;
  conquered: ContinentId[];
  totalKills: number;
  totalBasesCaptured: number;
  continentProgress: Partial<Record<ContinentId, SavedContinentProgress>>;
  discoveredLandmarks: string[];
  exploreMode: boolean;
  playerSnapshot: SavedPlayerSnapshot | null;
  commercialCompletedContinents: ContinentId[];
}

function isContinentUnlockedForBattle(id: ContinentId, conquered: ContinentId[]): boolean {
  const idx = CONTINENTS.findIndex((c) => c.id === id);
  return idx <= 0 || conquered.includes(CONTINENTS[idx - 1].id);
}

function loadCampaign(): CampaignState {
  try {
    const raw = localStorage.getItem(CAMPAIGN_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CampaignState> | null;
      if (parsed && typeof parsed === 'object') {
        const validIds = new Set(CONTINENTS.map((c) => c.id));
        const conquered = Array.isArray(parsed.conquered)
          ? parsed.conquered.filter((id): id is ContinentId => validIds.has(id))
          : [];
        const rawActive =
          parsed.activeContinent && validIds.has(parsed.activeContinent)
            ? parsed.activeContinent
            : 'north_america';
        const activeContinent: ContinentId = isContinentUnlockedForBattle(rawActive, conquered)
          ? rawActive
          : 'north_america';
        const continentProgress: Partial<Record<ContinentId, SavedContinentProgress>> = {};
        if (parsed.continentProgress && typeof parsed.continentProgress === 'object') {
          for (const id of validIds) {
            const entry = parsed.continentProgress[id];
            if (entry && Array.isArray(entry.sectors) && entry.sectors.length > 0) {
              continentProgress[id] = {
                sectors: entry.sectors,
                kills: typeof entry.kills === 'number' && Number.isFinite(entry.kills) ? entry.kills : 0,
                battleResult:
                  entry.battleResult === 'victory' || entry.battleResult === 'defeat' ? entry.battleResult : null,
                bossDefeated: Boolean(entry.bossDefeated || entry.battleResult === 'victory'),
              };
            }
          }
        }
        const discoveredLandmarks = Array.isArray(parsed.discoveredLandmarks)
          ? parsed.discoveredLandmarks.filter((s): s is string => typeof s === 'string')
          : [];
        const rawSnap = parsed.playerSnapshot;
        const playerSnapshot: SavedPlayerSnapshot | null =
          rawSnap &&
          typeof rawSnap === 'object' &&
          typeof rawSnap.continentId === 'string' &&
          validIds.has(rawSnap.continentId as ContinentId) &&
          typeof rawSnap.x === 'number' &&
          Number.isFinite(rawSnap.x) &&
          typeof rawSnap.y === 'number' &&
          Number.isFinite(rawSnap.y) &&
          typeof rawSnap.z === 'number' &&
          Number.isFinite(rawSnap.z)
            ? {
                continentId: rawSnap.continentId,
                mode: rawSnap.mode === 'car' || rawSnap.mode === 'foot' ? rawSnap.mode : 'air',
                x: rawSnap.x,
                y: rawSnap.y,
                z: rawSnap.z,
                yaw: typeof rawSnap.yaw === 'number' && Number.isFinite(rawSnap.yaw) ? rawSnap.yaw : 0,
                hpRatio:
                  typeof rawSnap.hpRatio === 'number' && Number.isFinite(rawSnap.hpRatio)
                    ? rawSnap.hpRatio
                    : 1,
                ammo: typeof rawSnap.ammo === 'number' && Number.isFinite(rawSnap.ammo) ? rawSnap.ammo : 60,
                exploreMode: Boolean(rawSnap.exploreMode),
              }
            : null;
        const commercialCompletedContinents = Array.isArray(parsed.commercialCompletedContinents)
          ? parsed.commercialCompletedContinents.filter((id): id is ContinentId => validIds.has(id))
          : [];
        return {
          activeContinent,
          conquered,
          totalKills: typeof parsed.totalKills === 'number' && Number.isFinite(parsed.totalKills) ? parsed.totalKills : 0,
          totalBasesCaptured:
            typeof parsed.totalBasesCaptured === 'number' && Number.isFinite(parsed.totalBasesCaptured)
              ? parsed.totalBasesCaptured
              : 0,
          continentProgress,
          discoveredLandmarks,
          exploreMode: Boolean(parsed.exploreMode),
          playerSnapshot,
          commercialCompletedContinents,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    activeContinent: 'north_america',
    conquered: [],
    totalKills: 0,
    totalBasesCaptured: 0,
    continentProgress: {},
    discoveredLandmarks: [],
    exploreMode: false,
    playerSnapshot: null,
    commercialCompletedContinents: [],
  };
}

function loadCareer(campaign: CampaignState): CareerStats {
  const base = createDefaultCareer();
  try {
    const raw = localStorage.getItem(CAREER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CareerStats> | null;
      if (parsed && typeof parsed === 'object') {
        const validMissions =
          Array.isArray(parsed.missions) &&
          parsed.missions.length === 3 &&
          parsed.missions.every((m) => m && typeof m.title === 'string' && typeof m.target === 'number');
        const merged: CareerStats = {
          ...base,
          ...parsed,
          xp: typeof parsed.xp === 'number' && Number.isFinite(parsed.xp) ? parsed.xp : 0,
          credits: typeof parsed.credits === 'number' && Number.isFinite(parsed.credits) ? parsed.credits : 0,
          warTier: typeof parsed.warTier === 'number' && parsed.warTier >= 1 ? parsed.warTier : 1,
          upgrades: {
            ...base.upgrades,
            ...(parsed.upgrades && typeof parsed.upgrades === 'object' ? parsed.upgrades : {}),
          },
          ownedLiveries: Array.isArray(parsed.ownedLiveries) && parsed.ownedLiveries.length > 0 ? parsed.ownedLiveries : ['azure'],
          ownedWeapons: Array.isArray(parsed.ownedWeapons) && parsed.ownedWeapons.length > 0 ? parsed.ownedWeapons : base.ownedWeapons,
          activeWeaponId: typeof parsed.activeWeaponId === 'string' && parsed.activeWeaponId ? parsed.activeWeaponId : base.activeWeaponId,
          ownedVehicles: Array.isArray(parsed.ownedVehicles) && parsed.ownedVehicles.length > 0 ? parsed.ownedVehicles : base.ownedVehicles,
          activeVehicleId: typeof parsed.activeVehicleId === 'string' && parsed.activeVehicleId ? parsed.activeVehicleId : base.activeVehicleId,
          ownedPlanes:
            Array.isArray(parsed.ownedPlanes) && parsed.ownedPlanes.length > 0
              ? Array.from(new Set(['p_skyhawk', ...parsed.ownedPlanes]))
              : base.ownedPlanes,
          activePlaneId:
            typeof parsed.activePlaneId === 'string' && parsed.activePlaneId
              ? parsed.activePlaneId
              : base.activePlaneId,
          ownedDuties: Array.isArray(parsed.ownedDuties) && parsed.ownedDuties.length > 0 ? parsed.ownedDuties : base.ownedDuties,
          activeDutyId: typeof parsed.activeDutyId === 'string' && parsed.activeDutyId ? parsed.activeDutyId : base.activeDutyId,
          conqueredLocationIds: Array.isArray(parsed.conqueredLocationIds) ? parsed.conqueredLocationIds : base.conqueredLocationIds,
          bandages:
            typeof parsed.bandages === 'number' && Number.isFinite(parsed.bandages)
              ? Math.min(MAX_BANDAGES, Math.max(0, Math.floor(parsed.bandages)))
              : base.bandages,
          medals: Array.isArray(parsed.medals) ? parsed.medals : [],
          missions: validMissions ? parsed.missions! : createInitialMissions(typeof parsed.warTier === 'number' && parsed.warTier >= 1 ? parsed.warTier : 1),
        };
        if (!merged.ownedPlanes.includes(merged.activePlaneId)) {
          merged.activePlaneId = 'p_skyhawk';
        }
        return merged;
      }
    }
  } catch {
    // ignore storage errors
  }
  // Seed career with any existing campaign progress for returning players
  return {
    ...base,
    totalKills: campaign.totalKills,
    totalBasesCaptured: campaign.totalBasesCaptured,
    xp: campaign.totalKills * 30 + campaign.totalBasesCaptured * 60 + campaign.conquered.length * 140,
    credits: campaign.totalKills * 22 + campaign.totalBasesCaptured * 45 + campaign.conquered.length * 120,
  };
}

const DEFAULT_TELEMETRY: FlightTelemetry = {
  airspeedKts: 0,
  groundSpeedKts: 0,
  altitudeFt: 98,
  aglFt: 0,
  headingDeg: 0,
  pitchDeg: 0,
  rollDeg: 0,
  verticalSpeedFpm: 0,
  throttle: 0,
  flaps: 0,
  gearDown: true,
  braking: false,
  stalling: false,
  onGround: true,
  autopilot: false,
  apAltitudeFt: 1500,
  apHeadingDeg: 0,
  posX: 0,
  posZ: 820,
  gForce: 1.0,
  angleOfAttackDeg: 0,
  nearestAirportIcao: 'KSLV',
  nearestAirportDistNm: 0.4,
  nearestAirportBearingDeg: 0,
  ilsDeviation: 0,
  glideDeviation: 0,
  waypointsPassed: 0,
  totalWaypoints: 9,
  nextWaypointDistNm: 1.2,
  nextWaypointBearingDeg: 0,
  lastLandingMessage: null,
  lastLandingSeverity: null,
  crashReason: null,
  windSpeedKts: 10,
  windDirDeg: 300,
  trim: 0,
};

function loadInitialState(): SimControlState {
  try {
    const raw = localStorage.getItem('skyline_flight_prefs');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SimControlState> | null;
      if (parsed && typeof parsed === 'object') {
        const aircraft: AircraftId =
          parsed.aircraft && parsed.aircraft in AIRCRAFT_SPECS ? parsed.aircraft : 'skyhawk';
        const weather: WeatherPreset =
          parsed.weather && parsed.weather in WEATHER_PRESETS ? parsed.weather : 'fair';
        const playMode: PlayMode =
          parsed.playMode === 'air' || parsed.playMode === 'car' || parsed.playMode === 'foot'
            ? parsed.playMode
            : 'air';
        const camera: CameraMode =
          parsed.camera && CAMERA_CYCLE.includes(parsed.camera) ? parsed.camera : 'chase';
        return {
          aircraft,
          playMode,
          camera,
          weather,
          timeOfDay:
            typeof parsed.timeOfDay === 'number' && Number.isFinite(parsed.timeOfDay)
              ? parsed.timeOfDay
              : 10.2,
          autoDayNight: parsed.autoDayNight !== false,
          muted: Boolean(parsed.muted),
          paused: false,
          hudVisible: parsed.hudVisible !== false,
          mapVisible: parsed.mapVisible !== false,
          waypointsEnabled: parsed.waypointsEnabled !== false,
          mouseYoke: false,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    aircraft: 'skyhawk',
    playMode: 'air',
    camera: 'chase',
    weather: 'fair',
    timeOfDay: 10.2,
    autoDayNight: true,
    muted: false,
    paused: false,
    hudVisible: true,
    mapVisible: true,
    waypointsEnabled: true,
    mouseYoke: false,
  };
}

export default function App() {
  const [simState, setSimState] = useState<SimControlState>(loadInitialState);
  const [campaign, setCampaign] = useState<CampaignState>(loadCampaign);
  const [career, setCareer] = useState<CareerStats>(() => loadCareer(loadCampaign()));
  const [worldMapOpen, setWorldMapOpen] = useState(false);
  const [armoryOpen, setArmoryOpen] = useState(false);
  const [armoryTab, setArmoryTab] = useState<HQTab>('planes');
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [activeUsername, setActiveUsername] = useState<string | null>(() => getActiveLocalUser());
  const activeUsernameRef = useRef<string | null>(activeUsername);
  activeUsernameRef.current = activeUsername;
  const [exploreMode, setExploreMode] = useState<boolean>(() => campaign.exploreMode);
  const [commercialMode, setCommercialMode] = useState(false);
  const [commercialRoute, setCommercialRoute] = useState<CommercialRouteState>(() =>
    getNextCommercialRoute('kslv', [])
  );
  const [commercialFlights, setCommercialFlights] = useState(0);
  const [commercialPendingSwitch, setCommercialPendingSwitch] = useState<CommercialPendingSwitch | null>(null);
  const [phase, setPhase] = useState<FlightPhase>('menu');
  const [selectedSpawn, setSelectedSpawn] = useState<SpawnId>('kslv_runway');
  const [telemetry, setTelemetry] = useState<FlightTelemetry>(DEFAULT_TELEMETRY);
  const [combat, setCombat] = useState<CombatTelemetry>(DEFAULT_COMBAT_TELEMETRY);
  const [crashReason, setCrashReason] = useState<string | null>(null);
  const [careerBanner, setCareerBanner] = useState<string | null>(null);
  const [lastCrateReward, setLastCrateReward] = useState<string | null>(null);
  const careerRef = useRef<CareerStats>(career);
  careerRef.current = career;
  const campaignRef = useRef<CampaignState>(campaign);
  campaignRef.current = campaign;
  const activeContinentRef = useRef(campaign.activeContinent);
  activeContinentRef.current = campaign.activeContinent;
  const phaseRef = useRef<FlightPhase>(phase);
  phaseRef.current = phase;
  const exploreModeRef = useRef<boolean>(exploreMode);
  exploreModeRef.current = exploreMode;
  const commercialModeRef = useRef<boolean>(commercialMode);
  commercialModeRef.current = commercialMode;
  const commercialRouteRef = useRef<CommercialRouteState>(commercialRoute);
  commercialRouteRef.current = commercialRoute;
  const [isTouchDevice, setIsTouchDevice] = useState(
    () =>
      typeof window !== 'undefined' &&
      ((typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) ||
        'ontouchstart' in window ||
        (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0))
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(pointer: coarse)');
    const onChange = () => setIsTouchDevice(mq.matches || navigator.maxTouchPoints > 0);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const actionsRef = useRef<FlightViewportActions | null>(null);
  const victoryRecordedRef = useRef(false);
  const bannerTimerRef = useRef<number | null>(null);
  const battleModesKilledRef = useRef<Set<PlayMode>>(new Set());

  // Steam-readiness state: settings, radio comms, briefing, achievements, photo mode, gamepad
  const [gameSettings, setGameSettings] = useState<GameSettings>(() => loadGameSettings());
  const [briefingOpen, setBriefingOpen] = useState(false);
  const [achievementsOpen, setAchievementsOpen] = useState(false);
  const [photoMode, setPhotoMode] = useState(false);
  const [photoFov, setPhotoFov] = useState(60);
  const [gamepadConnected, setGamepadConnected] = useState(false);
  const [gamepadLabel, setGamepadLabel] = useState('');
  const radioManagerRef = useRef<RadioCommsManager>(new RadioCommsManager());
  const [radioMessage, setRadioMessage] = useState<RadioMessage | null>(null);
  const sortieStartRef = useRef<number>(Date.now());
  const sortieStatsRef = useRef({
    airKills: 0,
    carKills: 0,
    footKills: 0,
    bestStreak: 0,
    bossDowned: false,
    xpStart: 0,
    creditsStart: 0,
    medalsStart: [] as string[],
  });

  // Endless Wave Survival + Firebase Online Co-op state
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [endlessLobbyOpen, setEndlessLobbyOpen] = useState(false);
  const [endlessMode, setEndlessMode] = useState(false);
  const [endlessContinentId, setEndlessContinentId] = useState<ContinentId>('north_america');
  const [endlessTier, setEndlessTier] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('skyline_endless_v1');
      if (raw) return Math.max(1, Number(JSON.parse(raw).difficultyTier) || 1);
    } catch {
      // ignore
    }
    return 1;
  });
  const [endlessUnlockedIdx, setEndlessUnlockedIdx] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('skyline_endless_v1');
      if (raw) return Math.max(0, Math.min(CONTINENTS.length - 1, Number(JSON.parse(raw).unlockedIdx) || 0));
    } catch {
      // ignore
    }
    return 0;
  });
  const [endlessBestWave, setEndlessBestWave] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('skyline_endless_v1');
      if (raw) return Math.max(0, Number(JSON.parse(raw).bestWave) || 0);
    } catch {
      // ignore
    }
    return 0;
  });
  const [wave30Open, setWave30Open] = useState(false);
  const [onlineRoom, setOnlineRoom] = useState<OnlineSurvivalRoom | null>(null);
  const [squadmates, setSquadmates] = useState<OnlineSquadmate[]>([]);
  const endlessModeRef = useRef(false);
  const onlineRoomRef = useRef<OnlineSurvivalRoom | null>(null);
  const combatRef = useRef<CombatTelemetry>(DEFAULT_COMBAT_TELEMETRY);
  const endlessContinentRef = useRef<ContinentId>('north_america');
  const endlessTierRef = useRef(endlessTier);
  const firebaseUserRef = useRef<FirebaseUser | null>(null);
  endlessModeRef.current = endlessMode;
  onlineRoomRef.current = onlineRoom;
  combatRef.current = combat;
  endlessContinentRef.current = endlessContinentId;
  endlessTierRef.current = endlessTier;
  firebaseUserRef.current = firebaseUser;

  // Online Battle (Continent Vote · Starter Gear Lock · Base Race) state
  const [onlineBattleOpen, setOnlineBattleOpen] = useState(false);
  const [onlineBattleTab, setOnlineBattleTab] = useState<'coop' | 'race' | 'friends'>('coop');
  const [onlineBattleMode, setOnlineBattleMode] = useState(false);
  const [battleRoom, setBattleRoom] = useState<OnlineBattleRoom | null>(null);
  const [battlePlayers, setBattlePlayers] = useState<OnlineBattlePlayer[]>([]);
  const onlineBattleModeRef = useRef(false);
  const battleRoomRef = useRef<OnlineBattleRoom | null>(null);
  const battlePlayersRef = useRef<OnlineBattlePlayer[]>([]);
  const battleEndedSentRef = useRef(false);
  onlineBattleModeRef.current = onlineBattleMode;
  battleRoomRef.current = battleRoom;
  battlePlayersRef.current = battlePlayers;

  // Team Co-op Battle (Own Gear · Shared Bases · Gold Crate Revive Kits · Resume Solo) state
  const [coopBattleMode, setCoopBattleMode] = useState(false);
  const [coopRoom, setCoopRoom] = useState<CoopBattleRoom | null>(null);
  const [coopPlayers, setCoopPlayers] = useState<CoopBattlePlayer[]>([]);
  const [coopReviveKits, setCoopReviveKits] = useState(0);
  const [friendsState, setFriendsState] = useState<FriendsState>({
    accepted: [],
    incoming: [],
    outgoing: [],
  });
  const coopBattleModeRef = useRef(false);
  const coopRoomRef = useRef<CoopBattleRoom | null>(null);
  const coopPlayersRef = useRef<CoopBattlePlayer[]>([]);
  const coopReviveKitsRef = useRef(0);
  const lastReviveSeqRef = useRef(0);
  const coopBossSentRef = useRef(false);
  const playModeRef = useRef<PlayMode>(simState.playMode);
  const [scoreboardOpen, setScoreboardOpen] = useState(false);
  const [matchFeed, setMatchFeed] = useState<MatchFeedItem[]>([]);
  const [spectateIdx, setSpectateIdx] = useState(0);
  const [lastCoopServer, setLastCoopServer] = useState<SavedLastCoopServer | null>(() => loadLastCoopServer());
  const prevBattleRoomIdRef = useRef<string | null>(null);
  const prevBattleOwnersRef = useRef<Record<string, string>>({});
  const prevCoopRoomIdRef = useRef<string | null>(null);
  const prevCoopBasesRef = useRef<Record<string, string>>({});
  const prevCoopReviveMapRef = useRef<Record<string, number>>({});
  const prevCoopBossDefeatedRef = useRef(false);
  const feedCounterRef = useRef(0);
  coopBattleModeRef.current = coopBattleMode;
  coopRoomRef.current = coopRoom;
  coopPlayersRef.current = coopPlayers;
  coopReviveKitsRef.current = coopReviveKits;
  playModeRef.current = simState.playMode;

  const pushFeedItem = useCallback((text: string, tone: MatchFeedItem['tone']) => {
    feedCounterRef.current += 1;
    const id = `feed_${feedCounterRef.current}`;
    const createdAtMs = Date.now();
    setMatchFeed((prev) => [...prev.slice(-5), { id, text, tone, createdAtMs }]);
    window.setTimeout(() => {
      setMatchFeed((prev) => prev.filter((item) => item.id !== id));
    }, 7000);
  }, []);

  useEffect(() => {
    if ((!onlineBattleMode && !coopBattleMode) || phase !== 'flying') {
      setScoreboardOpen(false);
    }
  }, [onlineBattleMode, coopBattleMode, phase]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.key === 'Tab' && !e.repeat && (onlineBattleModeRef.current || coopBattleModeRef.current) && phaseRef.current === 'flying') {
        e.preventDefault();
        setScoreboardOpen((prev) => !prev);
        return;
      }
      if (
        phaseRef.current === 'crashed' &&
        (coopBattleModeRef.current || (endlessModeRef.current && Boolean(onlineRoomRef.current)))
      ) {
        if (e.key === '[') {
          setSpectateIdx((prev) => prev - 1);
        } else if (e.key === ']') {
          setSpectateIdx((prev) => prev + 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!firebaseUser) {
      setFriendsState({ accepted: [], incoming: [], outgoing: [] });
      return;
    }
    return subscribeToFriends(setFriendsState);
  }, [firebaseUser]);

  useEffect(() => {
    try {
      localStorage.setItem(
        'skyline_endless_v1',
        JSON.stringify({
          difficultyTier: endlessTier,
          unlockedIdx: endlessUnlockedIdx,
          bestWave: endlessBestWave,
        })
      );
    } catch {
      // ignore
    }
  }, [endlessTier, endlessUnlockedIdx, endlessBestWave]);

  const [pendingInvite, setPendingInvite] = useState<PendingInvite | null>(null);
  const [guideDismissed, setGuideDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('skyline_first_sortie_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const [cloudSaveStatus, setCloudSaveStatus] = useState<CloudSaveUiStatus>({
    state: 'idle',
    label: 'Ready',
  });
  const cloudLoadedUidRef = useRef<string | null>(null);
  const lastCloudHashRef = useRef<string>('');
  const cloudSaveTimerRef = useRef<number | null>(null);
  const endlessTierRefVal = useRef(endlessTier);
  const endlessUnlockedIdxRefVal = useRef(endlessUnlockedIdx);
  const endlessBestWaveRefVal = useRef(endlessBestWave);
  endlessTierRefVal.current = endlessTier;
  endlessUnlockedIdxRefVal.current = endlessUnlockedIdx;
  endlessBestWaveRefVal.current = endlessBestWave;

  // Open Online Lobbies automatically if the user arrived via an invite link
  useEffect(() => {
    const inv = parseStartupInviteParams();
    if (!inv) return;
    setPendingInvite(inv);
    setOnlineBattleOpen(true);
    clearInviteParamsFromUrl();
  }, []);

  const buildCloudSavePayload = useCallback(() => {
    const c = careerRef.current;
    const camp = campaignRef.current;
    const endlessObj = {
      difficultyTier: endlessTierRefVal.current,
      unlockedIdx: endlessUnlockedIdxRefVal.current,
      bestWave: endlessBestWaveRefVal.current,
    };
    return {
      totalBasesCaptured: camp.totalBasesCaptured || 0,
      credits: c.credits || 0,
      xp: c.xp || 0,
      careerJson: JSON.stringify(c),
      campaignJson: JSON.stringify(camp),
      endlessJson: JSON.stringify(endlessObj),
    };
  }, []);

  const applyCloudRecord = useCallback((record: { careerJson: string; campaignJson: string; endlessJson: string }) => {
    try {
      const parsedCareer = JSON.parse(record.careerJson) as CareerStats;
      if (parsedCareer && typeof parsedCareer.credits === 'number') {
        setCareer((prev) => ({ ...prev, ...parsedCareer }));
      }
      const parsedCamp = JSON.parse(record.campaignJson) as CampaignState;
      if (parsedCamp && typeof parsedCamp.totalBasesCaptured === 'number') {
        setCampaign((prev) => ({ ...prev, ...parsedCamp }));
      }
      const parsedEndless = JSON.parse(record.endlessJson) as {
        difficultyTier?: number;
        unlockedIdx?: number;
        bestWave?: number;
      };
      if (parsedEndless && typeof parsedEndless === 'object') {
        if (typeof parsedEndless.difficultyTier === 'number') setEndlessTier(parsedEndless.difficultyTier);
        if (typeof parsedEndless.unlockedIdx === 'number') setEndlessUnlockedIdx(parsedEndless.unlockedIdx);
        if (typeof parsedEndless.bestWave === 'number') setEndlessBestWave(parsedEndless.bestWave);
      }
      return true;
    } catch {
      return false;
    }
  }, []);

  const handleSaveToCloudNow = useCallback(async () => {
    if (!firebaseUserRef.current) return;
    const payload = buildCloudSavePayload();
    const h = hashSavePayload(payload);
    if (h === lastCloudHashRef.current) {
      setCloudSaveStatus({ state: 'saved', label: 'Up to date' });
      return;
    }
    setCloudSaveStatus({ state: 'saving', label: 'Saving…' });
    try {
      const ok = await saveCloudSave(payload);
      if (ok) {
        lastCloudHashRef.current = h;
        setCloudSaveStatus({ state: 'saved', label: 'Saved to cloud' });
      } else {
        setCloudSaveStatus({ state: 'error', label: 'Save skipped (too large)' });
      }
    } catch {
      setCloudSaveStatus({ state: 'error', label: 'Save failed' });
    }
  }, [buildCloudSavePayload]);

  const handleLoadFromCloudNow = useCallback(async () => {
    if (!firebaseUserRef.current) return;
    setCloudSaveStatus({ state: 'loading', label: 'Loading…' });
    try {
      const rec = await loadCloudSave();
      if (!rec) {
        setCloudSaveStatus({ state: 'idle', label: 'No cloud save yet' });
        return;
      }
      const applied = applyCloudRecord(rec);
      if (applied) {
        lastCloudHashRef.current = hashSavePayload(rec);
        setCloudSaveStatus({ state: 'saved', label: 'Loaded from cloud' });
        setCareerBanner('Cloud career save restored!');
        if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
        bannerTimerRef.current = window.setTimeout(() => setCareerBanner(null), 3500);
      } else {
        setCloudSaveStatus({ state: 'error', label: 'Corrupt cloud save' });
      }
    } catch {
      setCloudSaveStatus({ state: 'error', label: 'Load failed' });
    }
  }, [applyCloudRecord]);

  useEffect(() => {
    if (!firebaseUser) {
      cloudLoadedUidRef.current = null;
      lastCloudHashRef.current = '';
      setCloudSaveStatus({ state: 'idle', label: 'Sign in to sync' });
      return;
    }
    if (cloudLoadedUidRef.current === firebaseUser.uid) return;
    cloudLoadedUidRef.current = firebaseUser.uid;
    let cancelled = false;
    setCloudSaveStatus({ state: 'loading', label: 'Checking cloud…' });
    void loadCloudSave()
      .then((rec) => {
        if (cancelled) return;
        const localPayload = buildCloudSavePayload();
        if (!rec) {
          // Seed cloud save on first sign-in
          const localHash = hashSavePayload(localPayload);
          return saveCloudSave(localPayload).then((ok) => {
            if (!cancelled && ok) {
              lastCloudHashRef.current = localHash;
              setCloudSaveStatus({ state: 'saved', label: 'Synced' });
            }
          });
        }
        if (shouldPreferCloudSave(localPayload, rec)) {
          if (applyCloudRecord(rec)) {
            lastCloudHashRef.current = hashSavePayload(rec);
            setCloudSaveStatus({ state: 'saved', label: 'Cloud restored' });
            setCareerBanner('Restored newer Cloud Save progress!');
            if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
            bannerTimerRef.current = window.setTimeout(() => setCareerBanner(null), 3800);
          }
        } else {
          lastCloudHashRef.current = hashSavePayload(localPayload);
          setCloudSaveStatus({ state: 'saved', label: 'Local newer · synced' });
        }
      })
      .catch(() => {
        if (!cancelled) setCloudSaveStatus({ state: 'error', label: 'Sync offline' });
      });
    return () => {
      cancelled = true;
    };
  }, [firebaseUser, buildCloudSavePayload, applyCloudRecord]);

  // Debounced auto-save to Firestore (skips identical no-op writes)
  useEffect(() => {
    if (!firebaseUser || cloudLoadedUidRef.current !== firebaseUser.uid) return;
    if (cloudSaveTimerRef.current) window.clearTimeout(cloudSaveTimerRef.current);
    cloudSaveTimerRef.current = window.setTimeout(() => {
      const payload = buildCloudSavePayload();
      const h = hashSavePayload(payload);
      if (h === lastCloudHashRef.current) return;
      setCloudSaveStatus({ state: 'saving', label: 'Auto-saving…' });
      void saveCloudSave(payload)
        .then((ok) => {
          if (ok) {
            lastCloudHashRef.current = h;
            setCloudSaveStatus({ state: 'saved', label: 'Auto-saved' });
          }
        })
        .catch(() => {
          setCloudSaveStatus({ state: 'error', label: 'Auto-save paused' });
        });
    }, 4500);
    return () => {
      if (cloudSaveTimerRef.current) window.clearTimeout(cloudSaveTimerRef.current);
    };
  }, [
    firebaseUser,
    career.credits,
    career.xp,
    career.ownedPlanes.length,
    career.ownedVehicles.length,
    career.ownedWeapons.length,
    campaign.totalBasesCaptured,
    endlessUnlockedIdx,
    endlessBestWave,
    buildCloudSavePayload,
  ]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
    });
    return () => unsub();
  }, []);

  const restoreCareerLoadout = useCallback(() => {
    const c = careerRef.current;
    actionsRef.current?.stopOnlineBattle();
    actionsRef.current?.stopCoopBattle();
    actionsRef.current?.setArmoryMultipliers(getArmoryMultipliers(c.upgrades));
    actionsRef.current?.setWarTier(c.warTier);
    const weapon = WEAPON_CATALOG.find((w) => w.id === c.activeWeaponId) || WEAPON_CATALOG[0];
    const vehicle = VEHICLE_CATALOG.find((v) => v.id === c.activeVehicleId) || VEHICLE_CATALOG[0];
    const plane = PLANE_CATALOG.find((p) => p.id === c.activePlaneId) || PLANE_CATALOG[0];
    const duty = DUTY_CATALOG.find((d) => d.id === c.activeDutyId) || DUTY_CATALOG[0];
    actionsRef.current?.setLoadout(weapon, vehicle, plane, duty);
    const liv = LIVERIES.find((l) => l.id === c.activeLivery) || LIVERIES[0];
    actionsRef.current?.setLiveryHex(liv.accentHex);
    setSimState((prev) => ({ ...prev, aircraft: plane.airframe }));
  }, []);

  const launchOnlineBattleLocal = useCallback((continentId: ContinentId) => {
    const def = CONTINENT_MAP[continentId];
    battleEndedSentRef.current = false;
    onlineBattleModeRef.current = true;
    coopBattleModeRef.current = false;
    setCoopBattleMode(false);
    setOnlineBattleMode(true);
    setOnlineBattleOpen(false);
    setEndlessMode(false);
    setWave30Open(false);
    setCommercialMode(false);
    setExploreMode(false);
    setCrashReason(null);
    setSimState((prev) => ({
      ...prev,
      aircraft: PLANE_CATALOG[0].airframe,
      paused: false,
    }));
    actionsRef.current?.setLoadout(WEAPON_CATALOG[0], VEHICLE_CATALOG[0], PLANE_CATALOG[0], DUTY_CATALOG[0]);
    actionsRef.current?.setArmoryMultipliers(
      getArmoryMultipliers({ weapons: 0, armor: 0, engines: 0, radar: 0, logistics: 0 })
    );
    actionsRef.current?.startOnlineBattle(continentId);
    setPhase('flying');
    radioManagerRef.current.clear();
    if (
      radioManagerRef.current.push(
        'COMMAND',
        `Online Battle live on ${def.name}! Starter gear locked — capture bases to grow your army!`,
        'high',
        'online_battle_start',
        6,
        4.2
      )
    ) {
      const cur = radioManagerRef.current.update(0);
      if (cur) setRadioMessage({ ...cur });
    }
  }, []);

  const launchEndlessLocal = useCallback(
    (continentId: ContinentId, tier: number, startWave = 1) => {
      const def = CONTINENT_MAP[continentId];
      if (onlineBattleModeRef.current) {
        setOnlineBattleMode(false);
        restoreCareerLoadout();
      }
      if (coopBattleModeRef.current) {
        coopBattleModeRef.current = false;
        setCoopBattleMode(false);
        actionsRef.current?.stopCoopBattle();
      }
      setEndlessMode(true);
      setEndlessContinentId(continentId);
      setEndlessTier(tier);
      setEndlessLobbyOpen(false);
      setWave30Open(false);
      setCommercialMode(false);
      setExploreMode(false);
      setCrashReason(null);
      setSimState((prev) => ({
        ...prev,
        paused: false,
      }));
      actionsRef.current?.startEndless(continentId, tier, startWave);
      setPhase('flying');
      radioManagerRef.current.clear();
      if (radioManagerRef.current.push('COMMAND', `Endless Waves live over ${def.name} (Tier ${tier}). Defend HQ!`, 'high', 'endless_start', 6, 4.0)) {
        const cur = radioManagerRef.current.update(0);
        if (cur) setRadioMessage({ ...cur });
      }
    },
    [restoreCareerLoadout]
  );

  // Real-time Firestore room & squadmate subscription
  useEffect(() => {
    const roomId = onlineRoom?.roomId;
    if (!roomId || !firebaseUser) return;
    const unsub = subscribeToSurvivalRoom(
      roomId,
      (nextRoom) => {
        if (!nextRoom || nextRoom.status === 'ended') {
          setOnlineRoom(null);
          setSquadmates([]);
          return;
        }
        setOnlineRoom(nextRoom);
        const amHost = nextRoom.hostUid === firebaseUser.uid;
        if (!amHost) {
          if (nextRoom.status === 'active') {
            if (!endlessModeRef.current || nextRoom.continentId !== endlessContinentRef.current) {
              launchEndlessLocal(nextRoom.continentId, nextRoom.difficultyTier, nextRoom.wave);
            } else {
              actionsRef.current?.syncEndlessHostWave(nextRoom.wave, nextRoom.difficultyTier);
            }
            setWave30Open(false);
          } else if (nextRoom.status === 'wave30') {
            setWave30Open(true);
          }
        }
      },
      (players) => {
        setSquadmates(players);
      }
    );
    return () => unsub();
  }, [onlineRoom?.roomId, firebaseUser, launchEndlessLocal]);

  // Throttled live position push (1.3s interval, never inside rAF/onSnapshot)
  useEffect(() => {
    if (!endlessMode || phase !== 'flying' || !onlineRoom?.roomId || !firebaseUser) return;
    const id = window.setInterval(() => {
      const c = combatRef.current;
      const rm = onlineRoomRef.current;
      if (!rm) return;
      void pushSquadmateState(rm.roomId, {
        displayName: firebaseUser.displayName || undefined,
        mode: c.mode,
        x: c.posX,
        y: c.posY,
        z: c.posZ,
        yaw: (c.vehicleHeadingDeg * Math.PI) / 180,
        hpPct: c.playerMaxHp > 0 ? Math.round((c.playerHp / c.playerMaxHp) * 100) : 100,
        kills: c.endlessTotalKills,
        alive: c.playerHp > 0,
      }).catch(() => {
        // non-fatal transient network hiccup
      });
    }, 1300);
    return () => window.clearInterval(id);
  }, [endlessMode, phase, onlineRoom?.roomId, firebaseUser]);

  const handleEndlessWaveClear = useCallback((wave: number) => {
    setEndlessBestWave((prev) => Math.max(prev, wave));
    const goalWave = getEndlessTargetWave(endlessContinentRef.current, endlessTierRef.current);
    const rm = onlineRoomRef.current;
    const u = firebaseUserRef.current;
    if (rm && u && rm.hostUid === u.uid && wave !== goalWave) {
      void updateRoomHostState(rm.roomId, { wave: wave + 1, waveKills: 0 }).catch(() => {});
    }
    if (u && (wave % 5 === 0 || wave >= goalWave)) {
      void submitSurvivalScore(
        endlessContinentRef.current,
        wave,
        combatRef.current.endlessTotalKills,
        endlessTierRef.current,
        Boolean(rm),
        u.displayName || undefined
      ).catch(() => {});
    }
  }, []);

  const handleEndlessWave30 = useCallback(() => {
    const goalWave = getEndlessTargetWave(endlessContinentRef.current, endlessTierRef.current);
    setEndlessBestWave((prev) => Math.max(prev, goalWave));
    setWave30Open(true);
    const rm = onlineRoomRef.current;
    const u = firebaseUserRef.current;
    if (rm && u && rm.hostUid === u.uid) {
      void updateRoomHostState(rm.roomId, { wave: goalWave, status: 'wave30' }).catch(() => {});
    }
    if (u) {
      void submitSurvivalScore(
        endlessContinentRef.current,
        goalWave,
        combatRef.current.endlessTotalKills,
        endlessTierRef.current,
        Boolean(rm),
        u.displayName || undefined
      ).catch(() => {});
    }
  }, []);

  const handleWave30KeepGoing = useCallback(() => {
    const goalWave = getEndlessTargetWave(endlessContinentRef.current, endlessTierRef.current);
    setWave30Open(false);
    actionsRef.current?.continueEndlessWave30();
    const rm = onlineRoomRef.current;
    const u = firebaseUserRef.current;
    if (rm && u && rm.hostUid === u.uid) {
      void updateRoomHostState(rm.roomId, { wave: goalWave + 1, waveKills: 0, status: 'active' }).catch(() => {});
    }
  }, []);

  const handleWave30NextContinent = useCallback(() => {
    const curIdx = CONTINENTS.findIndex((c) => c.id === endlessContinentRef.current);
    const nextIdx = (curIdx + 1) % CONTINENTS.length;
    const nextCont = CONTINENTS[nextIdx].id;
    const nextTier = endlessTierRef.current + 1;
    setEndlessUnlockedIdx((prev) => Math.max(prev, nextIdx));
    setWave30Open(false);
    const rm = onlineRoomRef.current;
    const u = firebaseUserRef.current;
    if (rm && u && rm.hostUid === u.uid) {
      void updateRoomHostState(rm.roomId, {
        continentId: nextCont,
        difficultyTier: nextTier,
        wave: 1,
        waveKills: 0,
        status: 'active',
      }).catch(() => {});
    }
    launchEndlessLocal(nextCont, nextTier, 1);
  }, [launchEndlessLocal]);

  const handleLeaveOnlineRoom = useCallback(() => {
    const rm = onlineRoomRef.current;
    const u = firebaseUserRef.current;
    if (rm && u) {
      void leaveSurvivalRoom(rm.roomId, rm.hostUid === u.uid);
    }
    setOnlineRoom(null);
    setSquadmates([]);
  }, []);

  const handleHostLaunchEndless = useCallback(() => {
    const rm = onlineRoomRef.current;
    if (!rm) return;
    void updateRoomHostState(rm.roomId, { status: 'active', wave: 1, waveKills: 0, isOpen: true }).catch(() => {});
    launchEndlessLocal(rm.continentId, rm.difficultyTier, 1);
  }, [launchEndlessLocal]);

  // Real-time Firestore Online Battle room subscription
  useEffect(() => {
    const roomId = battleRoom?.roomId;
    if (!roomId || !firebaseUser) return;
    const unsub = subscribeToBattleRoom(
      roomId,
      (nextRoom) => {
        if (!nextRoom) {
          setBattleRoom(null);
          setBattlePlayers([]);
          if (onlineBattleModeRef.current) {
            setOnlineBattleMode(false);
            restoreCareerLoadout();
          }
          return;
        }
        setBattleRoom(nextRoom);
        if (prevBattleRoomIdRef.current !== nextRoom.roomId) {
          prevBattleRoomIdRef.current = nextRoom.roomId;
          prevBattleOwnersRef.current = { ...nextRoom.baseOwners };
        } else {
          for (const [code, ownerUid] of Object.entries(nextRoom.baseOwners)) {
            if (prevBattleOwnersRef.current[code] !== ownerUid) {
              const capturer =
                ownerUid === firebaseUser.uid
                  ? 'You'
                  : battlePlayersRef.current.find((p) => p.uid === ownerUid)?.displayName || 'Rival';
              pushFeedItem(
                `${capturer} captured ${code}`,
                ownerUid === firebaseUser.uid ? 'ally' : 'rival'
              );
            }
          }
          prevBattleOwnersRef.current = { ...nextRoom.baseOwners };
        }
        if (nextRoom.status === 'active') {
          if (!onlineBattleModeRef.current) {
            launchOnlineBattleLocal(nextRoom.continentId);
          }
          actionsRef.current?.applyRemoteBattleOwners(nextRoom.baseOwners, firebaseUser.uid);
        } else if (nextRoom.status === 'ended') {
          if (onlineBattleModeRef.current) {
            setOnlineBattleMode(false);
            restoreCareerLoadout();
            setOnlineBattleOpen(true);
            setPhase('menu');
          }
        }
      },
      (players) => {
        setBattlePlayers(players);
      }
    );
    return () => unsub();
  }, [battleRoom?.roomId, firebaseUser, launchOnlineBattleLocal, restoreCareerLoadout, pushFeedItem]);

  // Host ends Online Battle once all 15 outer bases are claimed
  useEffect(() => {
    if (!battleRoom || battleRoom.status !== 'active' || !firebaseUser) return;
    if (battleRoom.hostUid !== firebaseUser.uid || battleEndedSentRef.current) return;
    const owners = battleRoom.baseOwners;
    if (Object.keys(owners).length < 15) return;
    battleEndedSentRef.current = true;
    const counts = new Map<string, number>();
    for (const uid of Object.values(owners)) {
      counts.set(uid, (counts.get(uid) || 0) + 1);
    }
    let bestUid = firebaseUser.uid;
    let bestScore = -1;
    for (const [uid, score] of counts.entries()) {
      if (score > bestScore) {
        bestScore = score;
        bestUid = uid;
      }
    }
    const winnerName =
      battlePlayersRef.current.find((p) => p.uid === bestUid)?.displayName ||
      (bestUid === firebaseUser.uid ? firebaseUser.displayName || 'Pilot' : 'Pilot');
    void endBattleRoom(battleRoom.roomId, bestUid, winnerName).catch(() => {});
  }, [battleRoom, firebaseUser]);

  // Throttled live position push for Online Battle (1.3s interval)
  useEffect(() => {
    if (!onlineBattleMode || phase !== 'flying' || !battleRoom?.roomId || !firebaseUser) return;
    const id = window.setInterval(() => {
      const c = combatRef.current;
      const rm = battleRoomRef.current;
      if (!rm) return;
      const myBases = Object.values(rm.baseOwners).filter((u) => u === firebaseUser.uid).length;
      void pushBattlePlayerState(rm.roomId, {
        displayName: firebaseUser.displayName || undefined,
        mode: c.mode,
        x: c.posX,
        y: c.posY,
        z: c.posZ,
        yaw: (c.vehicleHeadingDeg * Math.PI) / 180,
        hpPct: c.playerMaxHp > 0 ? Math.round((c.playerHp / c.playerMaxHp) * 100) : 100,
        kills: c.kills,
        basesCaptured: myBases,
        alive: c.playerHp > 0,
        paintHex: getLiveryPaintHex(careerRef.current.activeLivery),
      }).catch(() => {});
    }, 1300);
    return () => window.clearInterval(id);
  }, [onlineBattleMode, phase, battleRoom?.roomId, firebaseUser]);

  const handleBattleVoteContinent = useCallback((continentId: ContinentId) => {
    const rm = battleRoomRef.current;
    if (!rm) return;
    void castBattleContinentVote(rm.roomId, continentId).catch(() => {});
  }, []);

  const handleHostLaunchBattle = useCallback(
    (winningContinent: ContinentId) => {
      const rm = battleRoomRef.current;
      if (!rm) return;
      void launchBattleRoom(rm.roomId, winningContinent).catch(() => {});
      launchOnlineBattleLocal(winningContinent);
    },
    [launchOnlineBattleLocal]
  );

  const handleLeaveBattleRoom = useCallback(() => {
    const rm = battleRoomRef.current;
    const u = firebaseUserRef.current;
    if (rm && u) {
      void leaveBattleRoom(rm.roomId, rm.hostUid === u.uid);
    }
    setBattleRoom(null);
    setBattlePlayers([]);
    if (onlineBattleModeRef.current) {
      setOnlineBattleMode(false);
      restoreCareerLoadout();
      setPhase('menu');
    }
  }, [restoreCareerLoadout]);

  const launchCoopBattleLocal = useCallback((room: CoopBattleRoom) => {
    const def = CONTINENT_MAP[room.continentId];
    coopBattleModeRef.current = true;
    onlineBattleModeRef.current = false;
    coopBossSentRef.current = Boolean(room.bossDefeated);
    const myUid = firebaseUserRef.current?.uid || '';
    lastReviveSeqRef.current = myUid ? room.reviveMap[myUid] || 0 : 0;
    setCoopBattleMode(true);
    saveLastCoopServer({
      roomId: room.roomId,
      continentId: room.continentId,
      hostName: room.hostName,
    });
    setLastCoopServer({
      roomId: room.roomId,
      continentId: room.continentId,
      hostName: room.hostName,
      savedAtMs: Date.now(),
    });
    setOnlineBattleMode(false);
    setOnlineBattleOpen(false);
    setEndlessMode(false);
    setWave30Open(false);
    setCommercialMode(false);
    setExploreMode(false);
    setCrashReason(null);
    activeContinentRef.current = room.continentId;
    setCampaign((prev) => ({ ...prev, activeContinent: room.continentId, exploreMode: false }));
    setSimState((prev) => ({
      ...prev,
      paused: false,
    }));
    // Keep player's OWN saved career loadout & upgrades!
    const cur = careerRef.current;
    const weapon = WEAPON_CATALOG.find((w) => w.id === cur.activeWeaponId) || WEAPON_CATALOG[0];
    const vehicle = VEHICLE_CATALOG.find((v) => v.id === cur.activeVehicleId) || VEHICLE_CATALOG[0];
    const plane = PLANE_CATALOG.find((p) => p.id === cur.activePlaneId) || PLANE_CATALOG[0];
    const duty = DUTY_CATALOG.find((d) => d.id === cur.activeDutyId) || DUTY_CATALOG[0];
    actionsRef.current?.setLoadout(weapon, vehicle, plane, duty);
    actionsRef.current?.setArmoryMultipliers(getArmoryMultipliers(cur.upgrades));
    actionsRef.current?.startCoopBattle(
      room.continentId,
      Object.keys(room.capturedBases),
      room.bossDefeated
    );
    setPhase('flying');
    radioManagerRef.current.clear();
    if (
      radioManagerRef.current.push(
        'COMMAND',
        `Team Co-op live on ${def.name}! Use your own gear — Gold Crates drop Revive Kits.`,
        'high',
        'coop_battle_start',
        6,
        4.2
      )
    ) {
      const curMsg = radioManagerRef.current.update(0);
      if (curMsg) setRadioMessage({ ...curMsg });
    }
  }, []);

  // Real-time Firestore Team Co-op Battle subscription
  useEffect(() => {
    const roomId = coopRoom?.roomId;
    if (!roomId || !firebaseUser) return;
    const unsub = subscribeToCoopBattleRoom(
      roomId,
      (nextRoom) => {
        if (!nextRoom || nextRoom.status === 'ended') {
          setCoopRoom(null);
          setCoopPlayers([]);
          if (coopBattleModeRef.current) {
            coopBattleModeRef.current = false;
            setCoopBattleMode(false);
            actionsRef.current?.stopCoopBattle();
            setCareerBanner('Team lobby closed — continuing solo with all captured bases!');
            if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
            bannerTimerRef.current = window.setTimeout(() => setCareerBanner(null), 3800);
          }
          return;
        }
        setCoopRoom(nextRoom);
        if (prevCoopRoomIdRef.current !== nextRoom.roomId) {
          prevCoopRoomIdRef.current = nextRoom.roomId;
          prevCoopBasesRef.current = { ...nextRoom.capturedBases };
          prevCoopReviveMapRef.current = { ...nextRoom.reviveMap };
          prevCoopBossDefeatedRef.current = Boolean(nextRoom.bossDefeated);
        } else {
          for (const [code, capturerUid] of Object.entries(nextRoom.capturedBases)) {
            if (!(code in prevCoopBasesRef.current)) {
              const name =
                capturerUid === firebaseUser.uid
                  ? 'You'
                  : coopPlayersRef.current.find((p) => p.uid === capturerUid)?.displayName ||
                    nextRoom.members[capturerUid] ||
                    'Teammate';
              pushFeedItem(`${name} captured ${code}`, 'ally');
            }
          }
          for (const [targetUid, seq] of Object.entries(nextRoom.reviveMap)) {
            if (seq > (prevCoopReviveMapRef.current[targetUid] || 0)) {
              const name =
                targetUid === firebaseUser.uid
                  ? 'You were'
                  : `${
                      coopPlayersRef.current.find((p) => p.uid === targetUid)?.displayName ||
                      nextRoom.members[targetUid] ||
                      'Teammate'
                    } was`;
              pushFeedItem(`${name} revived!`, 'revive');
            }
          }
          if (nextRoom.bossDefeated && !prevCoopBossDefeatedRef.current) {
            pushFeedItem('Team boss defeated!', 'boss');
          }
          prevCoopBasesRef.current = { ...nextRoom.capturedBases };
          prevCoopReviveMapRef.current = { ...nextRoom.reviveMap };
          prevCoopBossDefeatedRef.current = Boolean(nextRoom.bossDefeated);
        }
        if (nextRoom.status === 'active') {
          if (!coopBattleModeRef.current) {
            launchCoopBattleLocal(nextRoom);
          }
          actionsRef.current?.applyRemoteCoopBases(nextRoom.capturedBases, nextRoom.bossDefeated);
          const myReviveSeq = nextRoom.reviveMap[firebaseUser.uid] || 0;
          if (myReviveSeq > lastReviveSeqRef.current) {
            lastReviveSeqRef.current = myReviveSeq;
            if (phaseRef.current === 'crashed') {
              setCrashReason(null);
              setSimState((prev) => ({ ...prev, paused: false }));
              actionsRef.current?.respawnPlayer(playModeRef.current);
              setPhase('flying');
              setCareerBanner('Revived by your team with a Gold Crate Revive Kit!');
              if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
              bannerTimerRef.current = window.setTimeout(() => setCareerBanner(null), 3800);
              actionsRef.current?.playFanfare('level');
            }
          }
        }
      },
      (players) => {
        setCoopPlayers(players);
      }
    );
    return () => unsub();
  }, [coopRoom?.roomId, firebaseUser, launchCoopBattleLocal, pushFeedItem]);

  // Broadcast boss Ace defeat in Team Co-op
  useEffect(() => {
    if (!coopBattleMode || !coopRoom || !combat.bossDefeated || coopBossSentRef.current) return;
    coopBossSentRef.current = true;
    void markCoopBossDefeated(coopRoom.roomId).catch(() => {});
  }, [coopBattleMode, coopRoom, combat.bossDefeated]);

  // Throttled live position & revive kit sync for Team Co-op (1.3s interval)
  useEffect(() => {
    if (!coopBattleMode || !coopRoom?.roomId || !firebaseUser) return;
    if (phase !== 'flying' && phase !== 'crashed') return;
    const id = window.setInterval(() => {
      const c = combatRef.current;
      const rm = coopRoomRef.current;
      if (!rm) return;
      void pushCoopPlayerState(rm.roomId, {
        displayName: firebaseUser.displayName || undefined,
        mode: c.mode,
        x: c.posX,
        y: c.posY,
        z: c.posZ,
        yaw: (c.vehicleHeadingDeg * Math.PI) / 180,
        hpPct: phase === 'crashed' ? 0 : c.playerMaxHp > 0 ? Math.round((c.playerHp / c.playerMaxHp) * 100) : 100,
        kills: c.kills,
        reviveKits: coopReviveKitsRef.current,
        alive: phase !== 'crashed' && c.playerHp > 0,
        paintHex: getLiveryPaintHex(careerRef.current.activeLivery),
      }).catch(() => {});
    }, 1300);
    return () => window.clearInterval(id);
  }, [coopBattleMode, phase, coopRoom?.roomId, firebaseUser]);

  const handleCoopHostLaunch = useCallback(() => {
    const rm = coopRoomRef.current;
    if (!rm) return;
    void launchCoopBattleRoom(rm.roomId, rm.continentId).catch(() => {});
    launchCoopBattleLocal({ ...rm, status: 'active' });
  }, [launchCoopBattleLocal]);

  const handleCoopLeaveRoom = useCallback(() => {
    const rm = coopRoomRef.current;
    const u = firebaseUserRef.current;
    if (rm && u) {
      // Keep the server open & online so past players can rejoin anytime
      void leaveCoopBattleRoom(rm.roomId, false);
    }
    setCoopRoom(null);
    setCoopPlayers([]);
    if (coopBattleModeRef.current) {
      coopBattleModeRef.current = false;
      setCoopBattleMode(false);
      actionsRef.current?.stopCoopBattle();
      setPhase('menu');
    }
    if (rm) {
      setCareerBanner(`Left ${rm.roomId} — Server stays online so anyone who played can rejoin.`);
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = window.setTimeout(() => setCareerBanner(null), 4200);
    }
  }, []);

  const handleCoopCloseRoom = useCallback(() => {
    const rm = coopRoomRef.current;
    const u = firebaseUserRef.current;
    if (!rm || !u || rm.hostUid !== u.uid) return;
    void leaveCoopBattleRoom(rm.roomId, true);
    clearLastCoopServer();
    setLastCoopServer(null);
    setCoopRoom(null);
    setCoopPlayers([]);
    if (coopBattleModeRef.current) {
      coopBattleModeRef.current = false;
      setCoopBattleMode(false);
      actionsRef.current?.stopCoopBattle();
      setPhase('menu');
    }
    setCareerBanner(`Closed Team Co-op server ${rm.roomId}.`);
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => setCareerBanner(null), 3500);
  }, []);

  const handleToggleCoopVisibility = useCallback((visibility: RoomVisibility) => {
    const rm = coopRoomRef.current;
    const u = firebaseUserRef.current;
    if (!rm || !u || rm.hostUid !== u.uid) return;
    void setCoopRoomVisibility(rm.roomId, visibility)
      .then(() => {
        setCareerBanner(
          visibility === 'friends'
            ? `Server ${rm.roomId} is now Friends Only.`
            : `Server ${rm.roomId} is now Public.`
        );
        if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
        bannerTimerRef.current = window.setTimeout(() => setCareerBanner(null), 3200);
      })
      .catch(() => {});
  }, []);

  const handleToggleRaceVisibility = useCallback((visibility: BattleRoomVisibility) => {
    const rm = battleRoomRef.current;
    const u = firebaseUserRef.current;
    if (!rm || !u || rm.hostUid !== u.uid) return;
    void setBattleRoomVisibility(rm.roomId, visibility)
      .then(() => {
        setCareerBanner(
          visibility === 'friends'
            ? `Base Race ${rm.roomId} is now Friends Only.`
            : `Base Race ${rm.roomId} is now Public.`
        );
        if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
        bannerTimerRef.current = window.setTimeout(() => setCareerBanner(null), 3200);
      })
      .catch(() => {});
  }, []);

  const handleCoopResumeSolo = useCallback(() => {
    const rm = coopRoomRef.current;
    const u = firebaseUserRef.current;
    const snap = actionsRef.current?.getContinentSaveState();
    const targetCont = rm?.continentId || activeContinentRef.current;
    if (snap) {
      setCampaign((prev) => ({
        ...prev,
        activeContinent: targetCont,
        exploreMode: false,
        continentProgress: {
          ...prev.continentProgress,
          [targetCont]: snap,
        },
      }));
    }
    setOnlineBattleOpen(false);
    setCrashReason(null);
    setSimState((prev) => ({ ...prev, paused: false }));

    if (rm) {
      // Keep the server online & stay connected so teammates who played can rejoin anytime
      if (rm.status === 'waiting') {
        void launchCoopBattleRoom(rm.roomId, rm.continentId).catch(() => {});
        launchCoopBattleLocal({ ...rm, status: 'active', isOpen: true });
      } else if (!coopBattleModeRef.current) {
        launchCoopBattleLocal({ ...rm, status: 'active', isOpen: true });
      } else if (phaseRef.current !== 'flying') {
        actionsRef.current?.respawnPlayer(playModeRef.current);
        setPhase('flying');
      }
      if (u) {
        const c = combatRef.current;
        void pushCoopPlayerState(rm.roomId, {
          displayName: u.displayName || undefined,
          mode: c.mode,
          x: c.posX,
          y: c.posY,
          z: c.posZ,
          yaw: (c.vehicleHeadingDeg * Math.PI) / 180,
          hpPct: 100,
          kills: c.kills,
          reviveKits: coopReviveKitsRef.current,
          alive: true,
          paintHex: getLiveryPaintHex(careerRef.current.activeLivery),
        }).catch(() => {});
      }
      setCareerBanner(
        `Resumed ${rm.roomId} — Still online! Players who played can rejoin anytime.`
      );
    } else {
      if (phaseRef.current !== 'flying') {
        actionsRef.current?.respawnPlayer(playModeRef.current);
        setPhase('flying');
      }
      setCareerBanner('Resumed with all captured bases kept.');
    }
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => setCareerBanner(null), 4200);
  }, [launchCoopBattleLocal]);

  const handleCoopReviveTeammate = useCallback((targetUid: string) => {
    const rm = coopRoomRef.current;
    if (!rm) return;
    if (coopReviveKitsRef.current <= 0) {
      setCareerBanner('Find a Gold Supply Crate to get a Revive Kit!');
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = window.setTimeout(() => setCareerBanner(null), 3800);
      return;
    }
    setCoopReviveKits((prev) => Math.max(0, prev - 1));
    void triggerCoopRevive(rm.roomId, targetUid)
      .then((ok) => {
        if (ok) {
          const targetName =
            coopPlayersRef.current.find((p) => p.uid === targetUid)?.displayName || 'Teammate';
          setCareerBanner(`Revive Kit sent to ${targetName}!`);
          if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
          bannerTimerRef.current = window.setTimeout(() => setCareerBanner(null), 3800);
          actionsRef.current?.playFanfare('medal');
        } else {
          setCoopReviveKits((prev) => Math.min(10, prev + 1));
        }
      })
      .catch(() => {
        setCoopReviveKits((prev) => Math.min(10, prev + 1));
      });
  }, []);

  const handleCoopSelfRevive = useCallback(() => {
    if (coopReviveKitsRef.current <= 0) return;
    setCoopReviveKits((prev) => Math.max(0, prev - 1));
    setCrashReason(null);
    setSimState((prev) => ({ ...prev, paused: false }));
    actionsRef.current?.respawnPlayer(playModeRef.current);
    setPhase('flying');
    setCareerBanner('Self-revived with 1 Gold Crate Revive Kit!');
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => setCareerBanner(null), 3800);
    actionsRef.current?.playFanfare('level');
  }, []);

  useEffect(() => {
    saveGameSettings(gameSettings);
  }, [gameSettings]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const next = radioManagerRef.current.update(0.18);
      setRadioMessage(next ? { ...next } : null);
    }, 180);
    return () => window.clearInterval(id);
  }, []);

  const handleRadioEvent = useCallback(
    (speaker: 'COMMAND' | 'WING 1' | 'AWACS' | 'RWR', text: string, priority: 'low' | 'medium' | 'high' | 'critical', key: string) => {
      const pushed = radioManagerRef.current.push(speaker, text, priority, key, priority === 'critical' ? 6 : 9, 3.6);
      if (pushed) {
        const cur = radioManagerRef.current.update(0);
        if (cur) setRadioMessage({ ...cur });
      }
    },
    []
  );

  const handleGamepadStatus = useCallback((connected: boolean, label: string) => {
    setGamepadConnected(connected);
    setGamepadLabel(label);
  }, []);

  const [bestTimesSec, setBestTimesSec] = useState<Partial<Record<string, number>>>(() => loadBestTimes());
  const [sortieIsNewBest, setSortieIsNewBest] = useState(false);
  const bestTimesRef = useRef<Partial<Record<string, number>>>(bestTimesSec);
  bestTimesRef.current = bestTimesSec;
  const [activeToast, setActiveToast] = useState<AchievementToastItem | null>(null);
  const toastQueueRef = useRef<AchievementToastItem[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const toastSeqRef = useRef(1);

  const pumpToastQueue = useCallback(() => {
    if (toastTimerRef.current !== null) return;
    const next = toastQueueRef.current.shift() || null;
    setActiveToast(next);
    if (!next) return;
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      pumpToastQueue();
    }, 3400);
  }, []);

  const enqueueToast = useCallback(
    (kind: AchievementToastItem['kind'], title: string, subtitle: string) => {
      toastQueueRef.current.push({ id: toastSeqRef.current++, kind, title, subtitle });
      pumpToastQueue();
    },
    [pumpToastQueue]
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (bannerTimerRef.current !== null) window.clearTimeout(bannerTimerRef.current);
    };
  }, []);

  const showCareerBanner = useCallback((msg: string) => {
    setCareerBanner(msg);
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => setCareerBanner(null), 3800);
  }, []);

  // Persist user preferences, campaign, and lifetime career stats
  useEffect(() => {
    try {
      const { paused: _paused, mouseYoke: _yoke, ...persist } = simState;
      localStorage.setItem('skyline_flight_prefs', JSON.stringify(persist));
    } catch {
      // ignore storage errors
    }
  }, [simState]);

  // Smooth 10-minute automatic day & night cycle (24h / 600s = 0.04 hr/s = +0.02 hr every 0.5s)
  useEffect(() => {
    if (phase !== 'flying' || simState.paused || !simState.autoDayNight) return;
    const id = window.setInterval(() => {
      setSimState((prev) => {
        if (!prev.autoDayNight || prev.paused) return prev;
        const nextHour = (prev.timeOfDay + 0.02) % 24;
        return { ...prev, timeOfDay: nextHour };
      });
    }, 500);
    return () => window.clearInterval(id);
  }, [phase, simState.paused, simState.autoDayNight]);

  useEffect(() => {
    try {
      localStorage.setItem(CAMPAIGN_STORAGE_KEY, JSON.stringify(campaign));
    } catch {
      // ignore storage errors
    }
  }, [campaign]);

  useEffect(() => {
    if (!activeUsername) return;
    const t = window.setTimeout(() => {
      saveLocalAccountData(activeUsername, careerRef.current, campaignRef.current);
    }, 450);
    return () => window.clearTimeout(t);
  }, [activeUsername, career, campaign]);

  const saveProgressNow = useCallback((includePlayerSnap = true) => {
    if (onlineBattleModeRef.current || endlessModeRef.current) return;
    const actions = actionsRef.current;
    if (!actions) return;
    const activeId = activeContinentRef.current;
    const continentSave = actions.getContinentSaveState();
    const playerSnap =
      includePlayerSnap && phaseRef.current === 'flying'
        ? actions.getPlayerSaveSnapshot(activeId)
        : campaignRef.current.playerSnapshot;

    const nextCampaign: CampaignState = {
      ...campaignRef.current,
      exploreMode: exploreModeRef.current,
      continentProgress: {
        ...campaignRef.current.continentProgress,
        [activeId]: continentSave,
      },
      playerSnapshot: playerSnap,
    };
    campaignRef.current = nextCampaign;
    try {
      localStorage.setItem(CAMPAIGN_STORAGE_KEY, JSON.stringify(nextCampaign));
      localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify(careerRef.current));
      if (activeUsernameRef.current) {
        saveLocalAccountData(activeUsernameRef.current, careerRef.current, nextCampaign);
      }
    } catch {
      // ignore storage errors
    }
    setCampaign(nextCampaign);
  }, []);

  useEffect(() => {
    const onHide = () => saveProgressNow(true);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') saveProgressNow(true);
    };
    window.addEventListener('beforeunload', onHide);
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVisibility);
    const timer = window.setInterval(() => {
      if (phaseRef.current === 'flying') saveProgressNow(true);
    }, 2500);
    return () => {
      window.removeEventListener('beforeunload', onHide);
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(timer);
    };
  }, [saveProgressNow]);

  useEffect(() => {
    try {
      localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify(career));
    } catch {
      // ignore storage errors
    }
  }, [career]);

  // Apply career rewards, mission updates, rank-ups, and medals atomically
  const applyCareerUpdate = useCallback(
    (
      updater: (prev: CareerStats) => {
        next: CareerStats;
        xpAdd: number;
        crAdd: number;
        missionEvent?: { mode?: PlayMode; kind?: 'kill' | 'base' | 'boss' | 'win' | 'streak'; value?: number }[];
      }
    ) => {
      setCareer((prev) => {
        const prevLevel = getRankInfo(prev.xp).level;
        const { next: draft, xpAdd, crAdd, missionEvent } = updater(prev);
        const activeDuty = DUTY_CATALOG.find((d) => d.id === draft.activeDutyId) || DUTY_CATALOG[0];
        const mult = getArmoryMultipliers(draft.upgrades).rewardMult + (activeDuty?.rewardBonus || 0);
        let bonusXp = Math.round(xpAdd * mult);
        let bonusCr = Math.round(crAdd * mult);
        let missions = draft.missions;
        let missionsCompleted = draft.missionsCompleted;
        const notices: string[] = [];

        const completedContracts: Array<{ title: string; rewardCredits: number; rewardXp: number }> = [];

        if (missionEvent) {
          for (const ev of missionEvent) {
            const res = applyMissionProgress(missions, ev, draft.warTier);
            missions = res.nextMissions;
            for (const c of res.completed) {
              missionsCompleted++;
              bonusXp += c.rewardXp;
              bonusCr += c.rewardCredits;
              notices.push(`Contract Complete: ${c.title} (+${c.rewardCredits} CR)`);
              completedContracts.push({ title: c.title, rewardCredits: c.rewardCredits, rewardXp: c.rewardXp });
            }
          }
        }

        let updated: CareerStats = {
          ...draft,
          xp: draft.xp + bonusXp,
          credits: draft.credits + bonusCr,
          missions,
          missionsCompleted,
        };

        const tripleThreat = battleModesKilledRef.current.size >= 3;
        const newMedals: Array<{ id: string; name: string; rewardCredits: number; rewardXp: number }> = [];
        for (const med of MEDAL_DEFS) {
          if (!updated.medals.includes(med.id) && med.condition(updated, { tripleThreat })) {
            newMedals.push({ id: med.id, name: med.name, rewardCredits: med.rewardCredits, rewardXp: med.rewardXp });
            updated = {
              ...updated,
              xp: updated.xp + med.rewardXp,
              credits: updated.credits + med.rewardCredits,
              medals: [...updated.medals, med.id],
            };
            notices.push(`Medal Earned: ${med.name} (+${med.rewardCredits} CR)`);
          }
        }

        const nextRank = getRankInfo(updated.xp);
        if (nextRank.level > prevLevel) {
          actionsRef.current?.playFanfare('level');
          enqueueToast('level', `Rank Lv.${nextRank.level} ${nextRank.title}`, 'New command clearance unlocked');
        }
        for (const med of newMedals) {
          enqueueToast('medal', med.name, `+${med.rewardCredits} CR · +${med.rewardXp} XP`);
        }
        for (const c of completedContracts) {
          enqueueToast('contract', c.title, `+${c.rewardCredits} CR · +${c.rewardXp} XP`);
        }
        if (nextRank.level <= prevLevel && (newMedals.length > 0 || notices.length > 0)) {
          actionsRef.current?.playFanfare('medal');
        }
        return updated;
      });
    },
    [enqueueToast]
  );

  // Automatically record continent conquest & best theater completion time on victory
  useEffect(() => {
    if (combat.battleResult === 'victory' && !victoryRecordedRef.current) {
      victoryRecordedRef.current = true;
      const prevConquered = campaign.conquered;
      const isNewContinent = !prevConquered.includes(campaign.activeContinent);
      const nextCount = isNewContinent ? prevConquered.length + 1 : prevConquered.length;
      const completedSweep = isNewContinent && nextCount >= CONTINENTS.length;
      const durationSec = Math.max(1, (Date.now() - sortieStartRef.current) / 1000);
      const prevBest = bestTimesRef.current[campaign.activeContinent];
      const isBetter = typeof prevBest !== 'number' || durationSec < prevBest;
      setSortieIsNewBest(isBetter);
      if (isBetter) {
        const nextBest = { ...bestTimesRef.current, [campaign.activeContinent]: durationSec };
        bestTimesRef.current = nextBest;
        setBestTimesSec(nextBest);
        try {
          localStorage.setItem(BEST_TIMES_STORAGE_KEY, JSON.stringify(nextBest));
        } catch {
          // ignore storage errors
        }
      }

      setCampaign((prev) => ({
        ...prev,
        conquered: prev.conquered.includes(prev.activeContinent)
          ? prev.conquered
          : [...prev.conquered, prev.activeContinent],
        totalKills: prev.totalKills + combat.kills,
      }));

      applyCareerUpdate((prev) => ({
        next: {
          ...prev,
          totalWins: prev.totalWins + 1,
          worldSweeps: completedSweep ? prev.worldSweeps + 1 : prev.worldSweeps,
        },
        xpAdd: completedSweep ? 650 : 220,
        crAdd: completedSweep ? 550 : 180,
        missionEvent: [{ kind: 'win' }],
      }));
    } else if (!combat.battleResult) {
      victoryRecordedRef.current = false;
      setSortieIsNewBest(false);
    }
  }, [combat.battleResult, combat.kills, campaign.conquered, campaign.activeContinent, applyCareerUpdate]);

  const updateState = useCallback((patch: Partial<SimControlState>) => {
    setSimState((prev) => ({ ...prev, ...patch }));
  }, []);

  const syncLoadout = useCallback((c: CareerStats) => {
    const weapon = WEAPON_CATALOG.find((w) => w.id === c.activeWeaponId) || WEAPON_CATALOG[0];
    const vehicle = VEHICLE_CATALOG.find((v) => v.id === c.activeVehicleId) || VEHICLE_CATALOG[0];
    const plane = PLANE_CATALOG.find((p) => p.id === c.activePlaneId) || PLANE_CATALOG[0];
    const duty = DUTY_CATALOG.find((d) => d.id === c.activeDutyId) || DUTY_CATALOG[0];
    actionsRef.current?.setLoadout(weapon, vehicle, plane, duty);
  }, []);

  const handleActionsReady = useCallback((actions: FlightViewportActions) => {
    actionsRef.current = actions;
    const savedCampaign = campaignRef.current;
    actions.setCampaignBases(savedCampaign.totalBasesCaptured);
    actions.setWarTier(careerRef.current.warTier);
    actions.setArmoryMultipliers(getArmoryMultipliers(careerRef.current.upgrades));
    const liv = LIVERIES.find((l) => l.id === careerRef.current.activeLivery) || LIVERIES[0];
    actions.setLiveryHex(liv.accentHex);
    const activePlane = PLANE_CATALOG.find((p) => p.id === careerRef.current.activePlaneId) || PLANE_CATALOG[0];
    setSimState((prev) => ({ ...prev, aircraft: activePlane.airframe }));
    syncLoadout(careerRef.current);
    actions.setDiscoveredLandmarks(savedCampaign.discoveredLandmarks);
    actions.setExploreMode(savedCampaign.exploreMode);
    const c = CONTINENT_MAP[savedCampaign.activeContinent];
    const savedCont = savedCampaign.continentProgress[c.id] || null;
    actions.loadContinent(c.id, savedCont);
    // Keep the main menu showcase parked cleanly on the runway;
    // launchSortieNow / handleStartExplore restores saved battle position on launch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAllyBaseCaptured = useCallback((ev?: BaseCaptureEvent) => {
    if (onlineBattleModeRef.current) {
      const rm = battleRoomRef.current;
      if (rm && ev?.code) {
        void claimBattleBase(rm.roomId, ev.code)
          .then((claimed) => {
            if (claimed) {
              showCareerBanner(`${ev.code} claimed! +2 allied troops deployed.`);
            } else {
              showCareerBanner(`${ev.code} was already claimed by a rival!`);
            }
          })
          .catch(() => {});
      }
      return;
    }
    if (coopBattleModeRef.current && battleRoomRef.current === null) {
      const rm = coopRoomRef.current;
      if (rm && ev?.code) {
        void markCoopBaseCaptured(rm.roomId, ev.code).catch(() => {});
      }
    }
    const rewardMult = CONTINENT_MAP[activeContinentRef.current]?.aiProfile.rewardMult ?? 1;
    const activeId = activeContinentRef.current;
    const snap = actionsRef.current?.getContinentSaveState();
    setCampaign((prev) => {
      const nextTotal = prev.totalBasesCaptured + 1;
      actionsRef.current?.setCampaignBases(nextTotal);
      const next: CampaignState = {
        ...prev,
        totalBasesCaptured: nextTotal,
        continentProgress: snap
          ? { ...prev.continentProgress, [activeId]: snap }
          : prev.continentProgress,
      };
      campaignRef.current = next;
      return next;
    });
    applyCareerUpdate((prev) => ({
      next: { ...prev, totalBasesCaptured: prev.totalBasesCaptured + 1 },
      xpAdd: Math.round((ev ? ev.rewardXp : 95) * rewardMult),
      crAdd: Math.round((ev ? ev.rewardCredits : 75) * rewardMult),
      missionEvent: [{ kind: 'base' }],
    }));
  }, [applyCareerUpdate]);

  const handleKillEvents = useCallback(
    (events: KillEvent[]) => {
      const rewardMult = CONTINENT_MAP[activeContinentRef.current]?.aiProfile.rewardMult ?? 1;
      for (const ke of events) {
        battleModesKilledRef.current.add(ke.mode);
        if (ke.mode === 'air') sortieStatsRef.current.airKills++;
        else if (ke.mode === 'car') sortieStatsRef.current.carKills++;
        else sortieStatsRef.current.footKills++;
        if (ke.streak > sortieStatsRef.current.bestStreak) sortieStatsRef.current.bestStreak = ke.streak;
        if (ke.isBoss) sortieStatsRef.current.bossDowned = true;
      }
      setCampaign((prev) => ({ ...prev, totalKills: prev.totalKills + events.length }));
      applyCareerUpdate((prev) => {
        let airKills = prev.airKills;
        let carKills = prev.carKills;
        let footKills = prev.footKills;
        let bossKills = prev.bossKills;
        let bestStreak = prev.bestStreak;
        let xpAdd = 0;
        let crAdd = 0;
        const missionEvent: Array<{ mode?: PlayMode; kind?: 'kill' | 'base' | 'boss' | 'win' | 'streak'; value?: number }> = [];

        for (const ke of events) {
          if (ke.mode === 'air') airKills++;
          else if (ke.mode === 'car') carKills++;
          else footKills++;
          if (ke.isBoss) {
            bossKills++;
            missionEvent.push({ kind: 'boss' });
          }
          if (ke.streak > bestStreak) bestStreak = ke.streak;
          const r = getKillRewards(ke.kind, ke.isBoss, ke.streak);
          xpAdd += Math.round(r.xp * rewardMult);
          crAdd += Math.round(r.credits * rewardMult);
          missionEvent.push({ kind: 'kill', mode: ke.mode });
          missionEvent.push({ kind: 'streak', value: ke.streak });
        }

        return {
          next: {
            ...prev,
            totalKills: prev.totalKills + events.length,
            airKills,
            carKills,
            footKills,
            bossKills,
            bestStreak,
          },
          xpAdd,
          crAdd,
          missionEvent,
        };
      });
    },
    [applyCareerUpdate]
  );

  const handleBuyUpgrade = useCallback((key: UpgradeKey) => {
    const def = UPGRADE_DEFS.find((d) => d.key === key);
    if (!def) return;
    setCareer((prev) => {
      const cur = prev.upgrades[key] || 0;
      if (cur >= def.maxLevel) return prev;
      const cost = getUpgradeCost(def, cur);
      if (prev.credits < cost) return prev;
      const nextUpgrades = { ...prev.upgrades, [key]: cur + 1 };
      actionsRef.current?.setArmoryMultipliers(getArmoryMultipliers(nextUpgrades));
      actionsRef.current?.playFanfare('medal');
      return {
        ...prev,
        credits: prev.credits - cost,
        upgrades: nextUpgrades,
      };
    });
  }, []);

  const handleSelectOrBuyLivery = useCallback((id: LiveryId) => {
    const liv = LIVERIES.find((l) => l.id === id);
    if (!liv) return;
    setCareer((prev) => {
      if (prev.ownedLiveries.includes(id)) {
        actionsRef.current?.setLiveryHex(liv.accentHex);
        return { ...prev, activeLivery: id };
      }
      if (prev.credits < liv.cost) return prev;
      actionsRef.current?.setLiveryHex(liv.accentHex);
      actionsRef.current?.playFanfare('medal');
      return {
        ...prev,
        credits: prev.credits - liv.cost,
        ownedLiveries: [...prev.ownedLiveries, id],
        activeLivery: id,
      };
    });
  }, []);

  const handleSelectOrBuyWeapon = useCallback(
    (id: string) => {
      const item = WEAPON_CATALOG.find((w) => w.id === id);
      if (!item) return;
      setCareer((prev) => {
        if (prev.ownedWeapons.includes(id)) {
          const next = { ...prev, activeWeaponId: id };
          syncLoadout(next);
          return next;
        }
        if (prev.credits < item.cost) return prev;
        const next: CareerStats = {
          ...prev,
          credits: prev.credits - item.cost,
          ownedWeapons: [...prev.ownedWeapons, id],
          activeWeaponId: id,
        };
        syncLoadout(next);
        actionsRef.current?.playFanfare('medal');
        showCareerBanner(`Purchased & Equipped ${item.name}`);
        return next;
      });
    },
    [syncLoadout, showCareerBanner]
  );

  const handleSelectOrBuyVehicle = useCallback(
    (id: string) => {
      const item = VEHICLE_CATALOG.find((v) => v.id === id);
      if (!item) return;
      setCareer((prev) => {
        if (prev.ownedVehicles.includes(id)) {
          const next = { ...prev, activeVehicleId: id };
          syncLoadout(next);
          return next;
        }
        if (prev.credits < item.cost) return prev;
        const next: CareerStats = {
          ...prev,
          credits: prev.credits - item.cost,
          ownedVehicles: [...prev.ownedVehicles, id],
          activeVehicleId: id,
        };
        syncLoadout(next);
        actionsRef.current?.playFanfare('medal');
        showCareerBanner(`Purchased & Equipped ${item.name}`);
        return next;
      });
    },
    [syncLoadout, showCareerBanner]
  );

  const handleSelectOrBuyPlane = useCallback(
    (id: string) => {
      if (commercialModeRef.current) {
        showCareerBanner('Switch planes after you land at the next airport!');
        return;
      }
      const item = PLANE_CATALOG.find((p) => p.id === id);
      if (!item) return;
      setCareer((prev) => {
        if (prev.ownedPlanes.includes(id)) {
          const next = { ...prev, activePlaneId: id };
          syncLoadout(next);
          setSimState((s) => ({ ...s, aircraft: item.airframe }));
          return next;
        }
        if (prev.credits < item.cost) return prev;
        const next: CareerStats = {
          ...prev,
          credits: prev.credits - item.cost,
          ownedPlanes: [...prev.ownedPlanes, id],
          activePlaneId: id,
        };
        syncLoadout(next);
        setSimState((s) => ({ ...s, aircraft: item.airframe }));
        actionsRef.current?.playFanfare('medal');
        showCareerBanner(`Purchased & Equipped ${item.name}`);
        return next;
      });
    },
    [syncLoadout, showCareerBanner]
  );

  const handleSelectOrBuyDuty = useCallback(
    (id: string) => {
      const item = DUTY_CATALOG.find((d) => d.id === id);
      if (!item) return;
      setCareer((prev) => {
        if (prev.ownedDuties.includes(id)) {
          const next = { ...prev, activeDutyId: id };
          syncLoadout(next);
          return next;
        }
        if (prev.credits < item.cost) return prev;
        const next: CareerStats = {
          ...prev,
          credits: prev.credits - item.cost,
          ownedDuties: [...prev.ownedDuties, id],
          activeDutyId: id,
        };
        syncLoadout(next);
        actionsRef.current?.playFanfare('medal');
        showCareerBanner(`Duty Purchased: ${item.name}`);
        return next;
      });
    },
    [syncLoadout, showCareerBanner]
  );

  const handleLootPickups = useCallback(
    (events: LootPickupEvent[]) => {
      if (events.length === 0) return;
      let totalBandages = 0;
      let totalReviveKits = 0;
      for (const ev of events) {
        totalBandages += ev.bandages;
        totalReviveKits += ev.reviveKits || 0;
      }
      if (totalReviveKits > 0 && coopBattleModeRef.current) {
        setCoopReviveKits((prev) => Math.min(10, prev + totalReviveKits));
      }
      applyCareerUpdate((prev) => ({
        next: {
          ...prev,
          bandages: Math.min(MAX_BANDAGES, prev.bandages + totalBandages),
        },
        xpAdd: 0,
        crAdd: 0,
      }));
      showCareerBanner(events[events.length - 1].label);
    },
    [applyCareerUpdate, showCareerBanner]
  );

  const handleUseBandage = useCallback(() => {
    if (exploreMode || phase !== 'flying') return;
    if (careerRef.current.bandages <= 0) {
      showCareerBanner('No bandages left! Buy more at a secured base Shop.');
      return;
    }
    const healed = actionsRef.current?.healPlayerPercent(BANDAGE_HEAL_PCT) ?? 0;
    if (healed <= 0) {
      showCareerBanner('HP is already full.');
      return;
    }
    setCareer((prev) => ({
      ...prev,
      bandages: Math.max(0, prev.bandages - 1),
    }));
    showCareerBanner(`Bandage used! +${healed} HP`);
  }, [exploreMode, phase, showCareerBanner]);

  const handleBuyBandage = useCallback(() => {
    if (careerRef.current.bandages >= MAX_BANDAGES || careerRef.current.credits < BANDAGE_COST) return;
    setCareer((prev) => {
      if (prev.bandages >= MAX_BANDAGES || prev.credits < BANDAGE_COST) return prev;
      return {
        ...prev,
        credits: prev.credits - BANDAGE_COST,
        bandages: Math.min(MAX_BANDAGES, prev.bandages + 1),
      };
    });
    actionsRef.current?.playFanfare('medal');
    showCareerBanner('Purchased +1 Field Bandage');
  }, [showCareerBanner]);

  const handleBuyMedkitPack = useCallback(() => {
    if (careerRef.current.bandages >= MAX_BANDAGES || careerRef.current.credits < MEDKIT_PACK_COST) return;
    setCareer((prev) => {
      if (prev.bandages >= MAX_BANDAGES || prev.credits < MEDKIT_PACK_COST) return prev;
      return {
        ...prev,
        credits: prev.credits - MEDKIT_PACK_COST,
        bandages: Math.min(MAX_BANDAGES, prev.bandages + MEDKIT_PACK_COUNT),
      };
    });
    actionsRef.current?.playFanfare('medal');
    showCareerBanner(`Purchased Medkit Pack (+${MEDKIT_PACK_COUNT} Bandages)`);
  }, [showCareerBanner]);

  const handleBuyLootCrate = useCallback(() => {
    if (careerRef.current.credits < LOOT_CRATE_COST) return;
    const isJackpot = Math.random() < 0.12;
    const rewardBandages = isJackpot ? 4 : Math.random() < 0.5 ? 2 : 1;
    const ammoAdded = actionsRef.current?.refillAmmoPercent(isJackpot ? 1.0 : 0.75) ?? 0;
    const fuelAdded = actionsRef.current?.refillFuelPercent(isJackpot ? 1.0 : 0.35) ?? 0;
    const ammoLabel = ammoAdded > 0 ? `+${ammoAdded} Ammo` : 'Ammo Full';
    const fuelLabel = fuelAdded > 0 ? `+${fuelAdded}% Fuel` : 'Fuel Full';
    const msg = isJackpot
      ? `GOLD SUPPLY CRATE! +${rewardBandages} Bandages · ${ammoLabel} · ${fuelLabel}`
      : `Green Supply Crate: +${rewardBandages} Bandage${rewardBandages > 1 ? 's' : ''} · ${ammoLabel} · ${fuelLabel}`;

    applyCareerUpdate((prev) => {
      if (prev.credits < LOOT_CRATE_COST) return { next: prev, xpAdd: 0, crAdd: 0 };
      return {
        next: {
          ...prev,
          credits: prev.credits - LOOT_CRATE_COST,
          bandages: Math.min(MAX_BANDAGES, prev.bandages + rewardBandages),
        },
        xpAdd: 0,
        crAdd: 0,
      };
    });
    setLastCrateReward(msg);
    actionsRef.current?.playFanfare(isJackpot ? 'level' : 'medal');
    showCareerBanner(msg);
  }, [applyCareerUpdate, showCareerBanner]);

  const handleStartNextWarTier = useCallback(() => {
    victoryRecordedRef.current = false;
    battleModesKilledRef.current.clear();
    const nextTier = career.warTier + 1;
    setCareer((prev) => ({
      ...prev,
      warTier: nextTier,
      missions: createInitialMissions(nextTier),
    }));
    setCampaign((prev) => ({
      ...prev,
      activeContinent: 'north_america',
      conquered: [],
      continentProgress: {},
      playerSnapshot: null,
    }));
    const def = CONTINENT_MAP.north_america;
    setSimState((prev) => ({ ...prev, weather: def.weather, timeOfDay: def.timeOfDay, paused: false }));
    actionsRef.current?.setWarTier(nextTier);
    actionsRef.current?.loadContinent('north_america', null);
    setWorldMapOpen(false);
    setPhase('flying');
    showCareerBanner(`War Tier ${nextTier} Started — Stronger Enemies, Bigger Rewards!`);
  }, [career.warTier, showCareerBanner]);

  const handleTelemetry = useCallback((t: FlightTelemetry) => setTelemetry(t), []);
  const handleCombatTelemetry = useCallback((ct: CombatTelemetry) => setCombat(ct), []);

  const handleCrash = useCallback((reason: string) => {
    if (endlessModeRef.current) {
      const c = combatRef.current;
      const reachedWave = Math.max(1, c.endlessWave);
      setEndlessBestWave((prev) => Math.max(prev, reachedWave));
      const u = firebaseUserRef.current;
      if (u) {
        void submitSurvivalScore(
          endlessContinentRef.current,
          reachedWave,
          c.endlessTotalKills,
          endlessTierRef.current,
          Boolean(onlineRoomRef.current),
          u.displayName || undefined
        ).catch(() => {});
      }
      setCrashReason(`${reason} · Reached Wave ${reachedWave} (${c.endlessTotalKills} kills)`);
      setPhase('crashed');
      return;
    }
    if (coopBattleModeRef.current) {
      const rm = coopRoomRef.current;
      const u = firebaseUserRef.current;
      if (rm && u) {
        const c = combatRef.current;
        void pushCoopPlayerState(rm.roomId, {
          displayName: u.displayName || undefined,
          mode: c.mode,
          x: c.posX,
          y: c.posY,
          z: c.posZ,
          yaw: (c.vehicleHeadingDeg * Math.PI) / 180,
          hpPct: 0,
          kills: c.kills,
          reviveKits: coopReviveKitsRef.current,
          alive: false,
          paintHex: getLiveryPaintHex(careerRef.current.activeLivery),
        }).catch(() => {});
      }
      setCrashReason(`${reason} · Downed! Waiting for a teammate with a Gold Crate Revive Kit.`);
      setPhase('crashed');
      return;
    }
    if (commercialModeRef.current) {
      const fine = Math.min(careerRef.current.credits, COMMERCIAL_CRASH_FINE);
      const remaining = Math.max(0, careerRef.current.credits - fine);
      setCareer((prev) => ({
        ...prev,
        credits: Math.max(0, prev.credits - fine),
      }));
      setCrashReason(
        remaining <= 0
          ? `${reason} · Lost ${fine} CR penalty — 0 CR left! Commercial Mode locked until you earn more CR.`
          : `${reason} · Lost ${fine} CR penalty for aircraft damage.`
      );
      setPhase('crashed');
      return;
    }
    setCrashReason(reason);
    setPhase('crashed');
  }, []);

  const handleCommercialArrival = useCallback(
    (airportId: string, touchdownSpeedFpm: number) => {
      const route = commercialRouteRef.current;
      if (!commercialModeRef.current || airportId !== route.destId) return;
      const dest = AIRPORTS.find((a) => a.id === airportId) || AIRPORTS[1];
      let bonus = 0;
      let grade = 'Firm Landing';
      if (touchdownSpeedFpm <= 240) {
        bonus = 200;
        grade = 'Smooth Touchdown';
      } else if (touchdownSpeedFpm <= 420) {
        bonus = 100;
        grade = 'Good Landing';
      } else if (touchdownSpeedFpm > 650) {
        bonus = -100;
        grade = 'Hard Landing';
      }
      const nextVisited = route.visitedIds.includes(dest.id)
        ? route.visitedIds
        : [...route.visitedIds, dest.id];
      const totalStops = AIRPORTS.length;
      const completedCircuit = AIRPORTS.every((ap) => nextVisited.includes(ap.id));
      const circuitBonus = completedCircuit ? COMMERCIAL_CIRCUIT_BONUS : 0;
      const totalPay = Math.max(250, route.payout + bonus) + circuitBonus;
      setCareer((prev) => ({
        ...prev,
        credits: prev.credits + totalPay,
      }));
      setCommercialFlights((n) => n + 1);

      let advancesToContinentId: ContinentId | null = null;
      let advancesToContinentName: string | null = null;
      let nextRoute: CommercialRouteState;
      let nextDest: (typeof AIRPORTS)[number];
      if (completedCircuit) {
        const finishedContId = activeContinentRef.current;
        setCampaign((prev) => ({
          ...prev,
          commercialCompletedContinents: prev.commercialCompletedContinents.includes(finishedContId)
            ? prev.commercialCompletedContinents
            : [...prev.commercialCompletedContinents, finishedContId],
        }));
        const curContIdx = CONTINENTS.findIndex((c) => c.id === finishedContId);
        const nextCont = CONTINENTS[(curContIdx + 1) % CONTINENTS.length];
        if (isContinentUnlockedForBattle(nextCont.id, campaignRef.current.conquered)) {
          advancesToContinentId = nextCont.id;
          advancesToContinentName = nextCont.name;
          const nextContAirports = CONTINENT_AIRPORTS[nextCont.id] || AIRPORTS;
          nextRoute = getNextCommercialRoute(nextContAirports[0].id, [], nextContAirports);
          nextDest = nextContAirports.find((a) => a.id === nextRoute.destId) || nextContAirports[1] || nextContAirports[0];
        } else {
          const curContAirports = CONTINENT_AIRPORTS[finishedContId] || AIRPORTS;
          nextRoute = getNextCommercialRoute(dest.id, [], curContAirports);
          nextDest = curContAirports.find((a) => a.id === nextRoute.destId) || curContAirports[0];
        }
      } else {
        nextRoute = getNextCommercialRoute(dest.id, nextVisited, AIRPORTS);
        nextDest = AIRPORTS.find((a) => a.id === nextRoute.destId) || AIRPORTS[0];
      }

      const curPlaneId = careerRef.current.activePlaneId;
      const nextPlaneId: (typeof COMMERCIAL_PLANES)[number] =
        curPlaneId === 'p_horizon' ? 'p_turkish_a350' : 'p_horizon';
      const nextPlaneName =
        PLANE_CATALOG.find((p) => p.id === nextPlaneId)?.name ||
        (nextPlaneId === 'p_horizon' ? 'Horizon 737' : 'Turkish Voyager');
      setSimState((prev) => ({ ...prev, paused: true }));
      setCommercialPendingSwitch({
        arrivedAirportId: dest.id,
        arrivedIcao: dest.icao,
        arrivedName: dest.name,
        totalPay,
        grade,
        circuitBonus,
        visitedCount: nextVisited.length,
        totalStops,
        advancesToContinentId,
        advancesToContinentName,
        nextPlaneId,
        nextPlaneName,
        nextRoute,
        nextDestIcao: nextDest.icao,
        nextDestName: nextDest.name,
      });
      actionsRef.current?.playFanfare('medal');
    },
    []
  );

  const handleCommercialSwitchAndGo = useCallback(() => {
    const pending = commercialPendingSwitch;
    if (!pending) return;
    const planeDef = PLANE_CATALOG.find((p) => p.id === pending.nextPlaneId) || PLANE_CATALOG[0];
    const nextCareer: CareerStats = {
      ...careerRef.current,
      activePlaneId: pending.nextPlaneId,
    };
    syncLoadout(nextCareer);
    setCareer(nextCareer);
    setCommercialRoute(pending.nextRoute);
    setCommercialPendingSwitch(null);

    if (pending.advancesToContinentId) {
      const nextId = pending.advancesToContinentId;
      const nextDef = CONTINENT_MAP[nextId];
      const prevId = activeContinentRef.current;
      const prevSave = actionsRef.current?.getContinentSaveState();
      const mergedProgress: Partial<Record<ContinentId, SavedContinentProgress>> = {
        ...campaignRef.current.continentProgress,
        ...(prevSave ? { [prevId]: prevSave } : {}),
      };
      activeContinentRef.current = nextId;
      setCampaign((prev) => ({
        ...prev,
        activeContinent: nextId,
        exploreMode: false,
        continentProgress: mergedProgress,
      }));
      setSimState((prev) => ({
        ...prev,
        aircraft: planeDef.airframe,
        playMode: 'air',
        paused: false,
      }));
      actionsRef.current?.loadContinent(nextId, mergedProgress[nextId] || null);
      actionsRef.current?.setCommercialMode(true);
      actionsRef.current?.setCommercialDestination(pending.nextRoute.destId);
      actionsRef.current?.spawnAtAirport(pending.nextRoute.originId);
      showCareerBanner(
        `New Continent: ${nextDef.name}! · ${pending.nextPlaneName} → ${pending.nextDestIcao} (+${pending.nextRoute.payout} CR)`
      );
      return;
    }

    setSimState((prev) => ({
      ...prev,
      aircraft: planeDef.airframe,
      playMode: 'air',
      paused: false,
    }));
    actionsRef.current?.setCommercialDestination(pending.nextRoute.destId);
    actionsRef.current?.spawnAtAirport(pending.arrivedAirportId);
    showCareerBanner(
      `Switched to ${pending.nextPlaneName} · ${pending.arrivedIcao} → ${pending.nextDestIcao} (+${pending.nextRoute.payout} CR)`
    );
  }, [commercialPendingSwitch, showCareerBanner, syncLoadout]);

  const handleCameraCycle = useCallback(() => {
    setSimState((prev) => {
      if (prev.playMode === 'foot') {
        return { ...prev, camera: prev.camera === 'cockpit' ? 'chase' : 'cockpit' };
      }
      const idx = CAMERA_CYCLE.indexOf(prev.camera);
      return { ...prev, camera: CAMERA_CYCLE[(idx + 1) % CAMERA_CYCLE.length] };
    });
  }, []);

  const handleModeSwitch = useCallback((mode: PlayMode) => {
    if (phaseRef.current === 'crashed') return;
    if (commercialModeRef.current && mode !== 'air') {
      showCareerBanner('Commercial Mode is plane-only!');
      return;
    }
    const res = actionsRef.current?.setMode(mode);
    if (res && !res.allowed) {
      if (res.message) showCareerBanner(res.message);
      return;
    }
    setSimState((prev) => ({
      ...prev,
      playMode: mode,
      camera: mode === 'foot' && prev.playMode !== 'foot' ? 'chase' : prev.camera,
      paused: false,
    }));
    if (res?.message) showCareerBanner(res.message);
  }, [showCareerBanner]);

  const handleTogglePause = useCallback(() => {
    setSimState((prev) => {
      const nextPaused = !prev.paused;
      if (nextPaused) saveProgressNow(true);
      return { ...prev, paused: nextPaused };
    });
  }, [saveProgressNow]);

  const handleToggleHud = useCallback(() => {
    setSimState((prev) => ({ ...prev, hudVisible: !prev.hudVisible }));
  }, []);

  const handleToggleMute = useCallback(() => {
    setSimState((prev) => ({ ...prev, muted: !prev.muted }));
  }, []);

  const handleSelectContinent = useCallback((id: ContinentId, explore?: boolean) => {
    if (!isContinentUnlockedForBattle(id, campaignRef.current.conquered)) {
      const targetIdx = CONTINENTS.findIndex((c) => c.id === id);
      const prevName = targetIdx > 0 ? CONTINENTS[targetIdx - 1].name : 'previous continent';
      showCareerBanner(`Conquer ${prevName} first to unlock ${CONTINENT_MAP[id].name}!`);
      return;
    }
    const actions = actionsRef.current;
    const prevId = activeContinentRef.current;
    const prevSave = actions?.getContinentSaveState();
    const def = CONTINENT_MAP[id];
    const nextExplore = explore !== undefined ? explore : exploreMode;
    const leavingExplore = exploreMode && !nextExplore;
    if (explore !== undefined && commercialModeRef.current) {
      setCommercialPendingSwitch(null);
      setCommercialMode(false);
      actions?.setCommercialMode(false);
    }
    setExploreMode(nextExplore);
    const mergedProgress: Partial<Record<ContinentId, SavedContinentProgress>> = {
      ...campaignRef.current.continentProgress,
      ...(prevSave ? { [prevId]: prevSave } : {}),
    };
    const nextSaved = mergedProgress[id] || null;
    setCampaign((prev) => ({
      ...prev,
      activeContinent: id,
      exploreMode: nextExplore,
      continentProgress: mergedProgress,
      playerSnapshot:
        !leavingExplore && prev.playerSnapshot && prev.playerSnapshot.continentId === id && (!prev.playerSnapshot.exploreMode || nextExplore)
          ? prev.playerSnapshot
          : null,
    }));
    setSimState((prev) => ({
      ...prev,
      playMode: leavingExplore ? 'air' : prev.playMode,
      weather: def.weather,
      timeOfDay: def.timeOfDay,
      paused: false,
    }));
    if (leavingExplore) setSelectedSpawn('kslv_runway');
    victoryRecordedRef.current = Boolean(nextSaved?.battleResult === 'victory');
    battleModesKilledRef.current.clear();
    actions?.setExploreMode(nextExplore);
    actions?.loadContinent(id, nextSaved);
    if (commercialModeRef.current) {
      const nextAps = CONTINENT_AIRPORTS[id] || AIRPORTS;
      const nextRoute = getNextCommercialRoute(nextAps[0].id, [], nextAps);
      setCommercialRoute(nextRoute);
      actions?.setCommercialMode(true);
      actions?.setCommercialDestination(nextRoute.destId);
      actions?.spawnAtAirport(nextAps[0].id);
    } else if (leavingExplore) {
      actions?.respawnPlayer('air');
    }
    setCrashReason(null);
    setPhase('flying');
  }, [exploreMode, showCareerBanner]);

  const handleDeployLocation = useCallback(
    (loc: AtlasLocation) => {
      if (commercialModeRef.current) {
        showCareerBanner('Open World Map and pick a continent to start a new Commercial lap!');
        return;
      }
      if (!isContinentUnlockedForBattle(loc.continentId, campaignRef.current.conquered)) {
        const targetIdx = CONTINENTS.findIndex((c) => c.id === loc.continentId);
        const prevName = targetIdx > 0 ? CONTINENTS[targetIdx - 1].name : 'previous continent';
        showCareerBanner(`Conquer ${prevName} first to unlock ${CONTINENT_MAP[loc.continentId].name}!`);
        return;
      }
      const actions = actionsRef.current;
      const prevId = activeContinentRef.current;
      const prevSave = actions?.getContinentSaveState();
      const def = CONTINENT_MAP[loc.continentId];
      const mergedProgress: Partial<Record<ContinentId, SavedContinentProgress>> = {
        ...campaignRef.current.continentProgress,
        ...(prevSave ? { [prevId]: prevSave } : {}),
      };
      const nextSaved = mergedProgress[loc.continentId] || null;
      setCampaign((prev) => ({
        ...prev,
        activeContinent: loc.continentId,
        continentProgress: mergedProgress,
      }));
      setSimState((prev) => ({
        ...prev,
        weather: def.weather,
        timeOfDay: def.timeOfDay,
        paused: false,
      }));
      victoryRecordedRef.current = Boolean(nextSaved?.battleResult === 'victory');
      battleModesKilledRef.current.clear();
      actions?.setExploreMode(exploreMode);
      actions?.loadContinent(loc.continentId, nextSaved);
      actions?.teleportTo(loc.x, loc.z);
      setWorldMapOpen(false);
      setCrashReason(null);
      setPhase('flying');
      showCareerBanner(`Deploying to ${loc.name}…`);
    },
    [exploreMode, showCareerBanner]
  );

  const handleToggleExplore = useCallback(() => {
    if (commercialModeRef.current) {
      setCommercialPendingSwitch(null);
      setCommercialMode(false);
      setExploreMode(false);
      setCampaign((c) => ({ ...c, exploreMode: false }));
      actionsRef.current?.setCommercialMode(false);
      actionsRef.current?.setExploreMode(false);
      setSimState((prev) => ({ ...prev, playMode: 'air', paused: false }));
      actionsRef.current?.respawnPlayer('air');
      showCareerBanner('Combat Mode — Returned to Allied HQ.');
      return;
    }
    const next = !exploreModeRef.current;
    setExploreMode(next);
    setCampaign((c) => ({
      ...c,
      exploreMode: next,
      playerSnapshot: !next && c.playerSnapshot?.exploreMode ? null : c.playerSnapshot,
    }));
    actionsRef.current?.setExploreMode(next);
    if (!next) {
      // Switching from Explore Mode back to War Mode always returns you to your plane at Allied HQ
      setSimState((prev) => ({ ...prev, playMode: 'air', paused: false }));
      setSelectedSpawn('kslv_runway');
      actionsRef.current?.respawnPlayer('air');
      showCareerBanner('Combat Mode — Returned to your plane at Allied HQ.');
    } else {
      showCareerBanner('Explore Mode — Free Roam Landmarks');
    }
  }, [showCareerBanner]);

  const handleLandmarkDiscovered = useCallback(
    (name: string) => {
      setCampaign((prev) => ({
        ...prev,
        discoveredLandmarks: prev.discoveredLandmarks.includes(name)
          ? prev.discoveredLandmarks
          : [...prev.discoveredLandmarks, name],
      }));
      applyCareerUpdate((prev) => ({ next: prev, xpAdd: 120, crAdd: 100 }));
      showCareerBanner(`Discovered ${name}! +100 CR · +120 XP`);
    },
    [applyCareerUpdate, showCareerBanner]
  );

  const handleSpawn = useCallback((spawnId: SpawnId, aircraftOverride?: AircraftId) => {
    setSelectedSpawn(spawnId);
    setCrashReason(null);
    setSimState((prev) => ({ ...prev, paused: false }));
    actionsRef.current?.spawn(spawnId, aircraftOverride);
    setPhase('flying');
  }, []);

  const canOpenShop =
    !onlineBattleMode &&
    (phase !== 'flying' || exploreMode || Boolean(combat.battleResult) || combat.inSecuredBase);

  const handleOpenArmoryTab = useCallback(
    (tab: HQTab = 'planes') => {
      if (phase === 'flying' && !exploreMode && !combat.battleResult && !combat.inSecuredBase) {
        showCareerBanner('Return to a secured base to open the Shop!');
        return;
      }
      setArmoryTab(tab);
      setLastCrateReward(null);
      if (phase === 'flying') {
        setSimState((prev) => ({ ...prev, paused: true }));
      }
      setArmoryOpen(true);
    },
    [phase, exploreMode, combat.battleResult, combat.inSecuredBase, showCareerBanner]
  );

  const launchSortieNow = useCallback(() => {
    actionsRef.current?.unlockAudio();
    const savedCampaign = campaignRef.current;
    const def = CONTINENT_MAP[savedCampaign.activeContinent];
    const savedCont = savedCampaign.continentProgress[def.id] || null;
    const rawSnap =
      savedCampaign.playerSnapshot && savedCampaign.playerSnapshot.continentId === def.id
        ? savedCampaign.playerSnapshot
        : null;
    const isStaleDefaultApproach = Boolean(
      rawSnap &&
        rawSnap.mode === 'air' &&
        Math.hypot(rawSnap.x - 0, rawSnap.z - 4200) < 280 &&
        Math.abs(rawSnap.y - 260) < 60
    );
    const savedSnap = rawSnap && !rawSnap.exploreMode && !isStaleDefaultApproach ? rawSnap : null;
    const targetMode: PlayMode = simState.playMode;
    setCommercialPendingSwitch(null);
    setCommercialMode(false);
    setExploreMode(false);
    setBriefingOpen(false);
    setPhotoMode(false);
    sortieStartRef.current = Date.now();
    sortieStatsRef.current = {
      airKills: 0,
      carKills: 0,
      footKills: 0,
      bestStreak: 0,
      bossDowned: false,
      xpStart: careerRef.current.xp,
      creditsStart: careerRef.current.credits,
      medalsStart: [...careerRef.current.medals],
    };
    setCampaign((prev) => ({
      ...prev,
      exploreMode: false,
      playerSnapshot: savedSnap,
    }));
    setSimState((prev) => ({
      ...prev,
      playMode: targetMode,
      paused: false,
    }));
    const spawnForMode: SpawnId = 'kslv_runway';
    setSelectedSpawn(spawnForMode);
    battleModesKilledRef.current.clear();
    if (onlineBattleModeRef.current) {
      setOnlineBattleMode(false);
      restoreCareerLoadout();
    }
    if (coopBattleModeRef.current) {
      coopBattleModeRef.current = false;
      setCoopBattleMode(false);
      actionsRef.current?.stopCoopBattle();
    }
    setEndlessMode(false);
    setWave30Open(false);
    actionsRef.current?.setCommercialMode(false);
    actionsRef.current?.setExploreMode(false);
    actionsRef.current?.loadContinent(def.id, savedCont);
    if (savedSnap && savedSnap.mode === targetMode) {
      actionsRef.current?.restorePlayerSnapshot(savedSnap);
    } else {
      actionsRef.current?.respawnPlayer(targetMode);
    }
    setCrashReason(null);
    victoryRecordedRef.current = Boolean(savedCont?.battleResult === 'victory');
    setPhase('flying');
    radioManagerRef.current.clear();
    const ace = getBossAceProfile(def.id);
    handleRadioEvent(
      'COMMAND',
      `${ace.chapterLabel} · ${ace.operationName}: Follow the amber waypoint arrow to clear enemy bases, then down ${ace.callsign}.`,
      'high',
      'sortie_start'
    );
  }, [simState.playMode, handleRadioEvent, restoreCareerLoadout]);

  const handleStart = useCallback(() => {
    actionsRef.current?.unlockAudio();
    if (gameSettings.showBriefings) {
      setBriefingOpen(true);
      return;
    }
    launchSortieNow();
  }, [gameSettings.showBriefings, launchSortieNow]);

  const handleStartCommercialOnContinent = useCallback(
    (targetContinentId: ContinentId) => {
      actionsRef.current?.unlockAudio();
      if (!isContinentUnlockedForBattle(targetContinentId, campaignRef.current.conquered)) {
        const targetIdx = CONTINENTS.findIndex((c) => c.id === targetContinentId);
        const prevName = targetIdx > 0 ? CONTINENTS[targetIdx - 1].name : 'previous continent';
        showCareerBanner(`Conquer ${prevName} first to unlock ${CONTINENT_MAP[targetContinentId].name}!`);
        return;
      }
      const curCareer = careerRef.current;
      const ownsHorizon = curCareer.ownedPlanes.includes('p_horizon');
      const ownsVoyager = curCareer.ownedPlanes.includes('p_turkish_a350');
      if (!ownsHorizon || !ownsVoyager) {
        const missing = !ownsHorizon && !ownsVoyager
          ? 'Horizon 737 and Turkish Voyager'
          : !ownsHorizon
            ? 'Horizon 737'
            : 'Turkish Voyager';
        setArmoryTab('planes');
        setArmoryOpen(true);
        showCareerBanner(`Buy ${missing} in the Armory to unlock Commercial Mode!`);
        return;
      }
      if (curCareer.credits <= 0) {
        showCareerBanner('0 CR — Earn credits in Battle or Explore Mode to fly Commercial!');
        return;
      }
      const chosenId = (COMMERCIAL_PLANES as readonly string[]).includes(curCareer.activePlaneId)
        ? curCareer.activePlaneId
        : 'p_turkish_a350';
      const planeDef = PLANE_CATALOG.find((p) => p.id === chosenId) || PLANE_CATALOG[0];
      const nextCareer: CareerStats = { ...curCareer, activePlaneId: chosenId };
      syncLoadout(nextCareer);
      setCareer(nextCareer);
      const activeDef = CONTINENT_MAP[targetContinentId];
      activeContinentRef.current = targetContinentId;
      const contAps = CONTINENT_AIRPORTS[activeDef.id] || AIRPORTS;
      const nextRoute = getNextCommercialRoute(contAps[0].id, [], contAps);
      const dest = contAps.find((a) => a.id === nextRoute.destId) || contAps[1] || contAps[0];
      setCommercialPendingSwitch(null);
      setCommercialRoute(nextRoute);
      if (onlineBattleModeRef.current) {
        setOnlineBattleMode(false);
        restoreCareerLoadout();
      }
      if (coopBattleModeRef.current) {
        coopBattleModeRef.current = false;
        setCoopBattleMode(false);
        actionsRef.current?.stopCoopBattle();
      }
      setCommercialMode(true);
      setExploreMode(false);
      setEndlessMode(false);
      setWave30Open(false);
      setCampaign((prev) => ({ ...prev, activeContinent: targetContinentId, exploreMode: false }));
      setSimState((prev) => ({
        ...prev,
        aircraft: planeDef.airframe,
        playMode: 'air',
        paused: false,
      }));
      setCrashReason(null);
      actionsRef.current?.loadContinent(activeDef.id, campaignRef.current.continentProgress[activeDef.id] || null);
      actionsRef.current?.setCommercialMode(true);
      actionsRef.current?.setCommercialDestination(nextRoute.destId);
      actionsRef.current?.spawnAtAirport(contAps[0].id);
      setWorldMapOpen(false);
      setPhase('flying');
      showCareerBanner(
        `${activeDef.name} ${contAps.length}-Airport Lap · ${planeDef.name} → ${dest.icao} (+${nextRoute.payout} CR)`
      );
    },
    [showCareerBanner, syncLoadout, restoreCareerLoadout]
  );

  const handleStartCommercial = useCallback(() => {
    handleStartCommercialOnContinent(activeContinentRef.current);
  }, [handleStartCommercialOnContinent]);

  const handleStartExplore = useCallback(() => {
    actionsRef.current?.unlockAudio();
    const savedCampaign = campaignRef.current;
    const def = CONTINENT_MAP[savedCampaign.activeContinent];
    const savedCont = savedCampaign.continentProgress[def.id] || null;
    setCommercialPendingSwitch(null);
    setCommercialMode(false);
    setExploreMode(true);
    setCampaign((prev) => ({ ...prev, exploreMode: true }));
    setSimState((prev) => ({
      ...prev,
      paused: false,
    }));
    const spawnForMode: SpawnId = 'kslv_runway';
    setSelectedSpawn(spawnForMode);
    battleModesKilledRef.current.clear();
    if (onlineBattleModeRef.current) {
      setOnlineBattleMode(false);
      restoreCareerLoadout();
    }
    if (coopBattleModeRef.current) {
      coopBattleModeRef.current = false;
      setCoopBattleMode(false);
      actionsRef.current?.stopCoopBattle();
    }
    setEndlessMode(false);
    setWave30Open(false);
    actionsRef.current?.setCommercialMode(false);
    actionsRef.current?.setExploreMode(true);
    actionsRef.current?.loadContinent(def.id, savedCont);
    const rawExploreSnap =
      savedCampaign.playerSnapshot && savedCampaign.playerSnapshot.continentId === def.id
        ? savedCampaign.playerSnapshot
        : null;
    const isStaleApproach = Boolean(
      rawExploreSnap &&
        rawExploreSnap.mode === 'air' &&
        Math.hypot(rawExploreSnap.x - 0, rawExploreSnap.z - 4200) < 280 &&
        Math.abs(rawExploreSnap.y - 260) < 60
    );
    if (rawExploreSnap && !isStaleApproach && rawExploreSnap.mode === simState.playMode) {
      actionsRef.current?.restorePlayerSnapshot(rawExploreSnap);
    } else {
      actionsRef.current?.respawnPlayer(simState.playMode);
    }
    setCrashReason(null);
    victoryRecordedRef.current = Boolean(savedCont?.battleResult === 'victory');
    setPhase('flying');
    showCareerBanner(`Exploring ${def.name} Landmarks`);
  }, [simState.playMode, showCareerBanner, restoreCareerLoadout]);

  const handleRespawn = useCallback((mode: PlayMode) => {
    setCrashReason(null);
    if (commercialModeRef.current) {
      if (careerRef.current.credits <= 0) {
        setCommercialMode(false);
        setExploreMode(false);
        actionsRef.current?.setCommercialMode(false);
        actionsRef.current?.setExploreMode(false);
        setPhase('menu');
        return;
      }
      setSimState((prev) => ({ ...prev, playMode: 'air', paused: false }));
      actionsRef.current?.spawnAtAirport(commercialRouteRef.current.originId);
      actionsRef.current?.setCommercialDestination(commercialRouteRef.current.destId);
      setPhase('flying');
      return;
    }
    setSimState((prev) => ({ ...prev, playMode: mode, paused: false }));
    actionsRef.current?.respawnPlayer(mode);
    setPhase('flying');
  }, []);

  const handleResetBattle = useCallback(() => {
    setCrashReason(null);
    victoryRecordedRef.current = false;
    battleModesKilledRef.current.clear();
    setSimState((prev) => ({ ...prev, paused: false }));
    const activeId = campaign.activeContinent;
    setCampaign((prev) => {
      const nextProgress = { ...prev.continentProgress };
      delete nextProgress[activeId];
      return {
        ...prev,
        continentProgress: nextProgress,
        playerSnapshot:
          prev.playerSnapshot && prev.playerSnapshot.continentId === activeId
            ? null
            : prev.playerSnapshot,
      };
    });
    actionsRef.current?.loadContinent(activeId, null);
    setPhase('flying');
  }, [campaign.activeContinent]);

  const handleResetCampaign = useCallback(() => {
    victoryRecordedRef.current = false;
    battleModesKilledRef.current.clear();
    setExploreMode(false);
    setCampaign({
      activeContinent: 'north_america',
      conquered: [],
      totalKills: 0,
      totalBasesCaptured: 0,
      continentProgress: {},
      discoveredLandmarks: [],
      exploreMode: false,
      playerSnapshot: null,
      commercialCompletedContinents: [],
    });
    const def = CONTINENT_MAP.north_america;
    setSimState((prev) => ({ ...prev, weather: def.weather, timeOfDay: def.timeOfDay }));
    actionsRef.current?.setDiscoveredLandmarks([]);
    actionsRef.current?.setExploreMode(false);
    actionsRef.current?.setCampaignBases(0);
    actionsRef.current?.loadContinent('north_america', null);
  }, []);

  const handleTouchInput = useCallback((patch: Partial<TouchInputState>) => {
    actionsRef.current?.setTouchInput(patch);
  }, []);

  const activeDef = CONTINENT_MAP[campaign.activeContinent];
  const nextUnconquered = CONTINENTS.find((c) => !campaign.conquered.includes(c.id));
  const worldDominated = campaign.conquered.length >= CONTINENTS.length;
  const ownsHorizon = career.ownedPlanes.includes('p_horizon');
  const ownsVoyager = career.ownedPlanes.includes('p_turkish_a350');
  const hasCommercialCredits = career.credits > 0;
  const commercialUnlocked = ownsHorizon && ownsVoyager && hasCommercialCredits;
  const commercialLockBadge = !ownsHorizon || !ownsVoyager
    ? '(737+A350)'
    : !hasCommercialCredits
      ? '(0 CR)'
      : null;
  const commercialMissingLabel = !commercialUnlocked
    ? !ownsHorizon && !ownsVoyager
      ? 'Buy Horizon 737 & Turkish Voyager in the Armory to unlock Commercial Mode'
      : !ownsHorizon
        ? 'Buy Horizon 737 in the Armory to unlock Commercial Mode'
        : !ownsVoyager
          ? 'Buy Turkish Voyager in the Armory to unlock Commercial Mode'
          : 'You have 0 CR — earn credits in Battle or Explore Mode to fly Commercial'
    : null;
  const activeCommercialPlaneName =
    PLANE_CATALOG.find((p) => p.id === career.activePlaneId)?.name || 'Turkish Voyager';
  const rank = getRankInfo(career.xp);
  const rankLabel = `Lv.${rank.level} ${rank.title}`;
  const topMission = career.missions[0] || null;

  const onlineBattleHudStats = (() => {
    if (!onlineBattleMode || !battleRoom) return null;
    const myUid = firebaseUser?.uid || '';
    const counts = new Map<string, number>();
    for (const uid of Object.values(battleRoom.baseOwners)) {
      counts.set(uid, (counts.get(uid) || 0) + 1);
    }
    const myBases = counts.get(myUid) || 0;
    let topRivalBases = 0;
    let topRivalName = 'Rival';
    for (const [uid, score] of counts.entries()) {
      if (uid === myUid) continue;
      if (score >= topRivalBases) {
        topRivalBases = score;
        topRivalName = battlePlayers.find((p) => p.uid === uid)?.displayName || 'Rival';
      }
    }
    return {
      roomCode: battleRoom.roomId,
      myBases,
      topRivalBases,
      topRivalName,
      claimedTotal: Object.keys(battleRoom.baseOwners).length,
      playerCount: battlePlayers.length,
    };
  })();

  const activeRemoteSquadmates: OnlineSquadmate[] = onlineBattleMode
    ? battlePlayers
        .filter((p) => !firebaseUser || p.uid !== firebaseUser.uid)
        .map((p) => ({
          uid: p.uid,
          roomId: p.roomId,
          displayName: p.displayName,
          mode: p.mode,
          x: p.x,
          y: p.y,
          z: p.z,
          yaw: p.yaw,
          hpPct: p.hpPct,
          kills: p.kills,
          alive: p.alive,
          paintHex: p.paintHex,
        }))
    : coopBattleMode
      ? coopPlayers
          .filter((p) => !firebaseUser || p.uid !== firebaseUser.uid)
          .map((p) => ({
            uid: p.uid,
            roomId: p.roomId,
            displayName: p.displayName,
            mode: p.mode,
            x: p.x,
            y: p.y,
            z: p.z,
            yaw: p.yaw,
            hpPct: p.hpPct,
            kills: p.kills,
            alive: p.alive,
            paintHex: p.paintHex,
          }))
      : firebaseUser
        ? squadmates.filter((sq) => sq.uid !== firebaseUser.uid)
        : [];

  const livingTeammates = activeRemoteSquadmates.filter((m) => m.alive);
  const canSpectate =
    phase === 'crashed' &&
    (coopBattleMode || (endlessMode && Boolean(onlineRoom))) &&
    livingTeammates.length > 0;
  const spectateTargetIdx = canSpectate
    ? ((spectateIdx % livingTeammates.length) + livingTeammates.length) % livingTeammates.length
    : 0;
  const activeSpectateTarget = canSpectate ? livingTeammates[spectateTargetIdx] : null;

  const myPaintHex = getLiveryPaintHex(career.activeLivery);
  const scoreboardRows: ScoreboardRow[] = onlineBattleMode && battleRoom
    ? battlePlayers.map((p) => ({
        uid: p.uid,
        displayName: p.displayName,
        mode: p.mode,
        kills: p.kills,
        bases: Object.values(battleRoom.baseOwners).filter((u) => u === p.uid).length,
        hpPct: p.hpPct,
        alive: p.alive,
        isMe: Boolean(firebaseUser && p.uid === firebaseUser.uid),
        isHost: p.uid === battleRoom.hostUid,
        paintHex: firebaseUser && p.uid === firebaseUser.uid ? myPaintHex : p.paintHex,
      }))
    : coopBattleMode && coopRoom
      ? coopPlayers.map((p) => ({
          uid: p.uid,
          displayName: p.displayName,
          mode: p.mode,
          kills: p.kills,
          bases: Object.values(coopRoom.capturedBases).filter((u) => u === p.uid).length,
          reviveKits: p.reviveKits,
          hpPct: p.hpPct,
          alive: p.alive,
          isMe: Boolean(firebaseUser && p.uid === firebaseUser.uid),
          isHost: p.uid === coopRoom.hostUid,
          paintHex: firebaseUser && p.uid === firebaseUser.uid ? myPaintHex : p.paintHex,
        }))
      : [];

  const coopBattleHudProps =
    coopBattleMode && coopRoom
      ? {
          roomCode: coopRoom.roomId,
          reviveKits: coopReviveKits,
          teamCount: coopPlayers.length,
          downedTeammates: coopPlayers
            .filter((p) => !p.alive && (!firebaseUser || p.uid !== firebaseUser.uid))
            .map((p) => ({ uid: p.uid, name: p.displayName })),
          onReviveTeammate: handleCoopReviveTeammate,
          onResumeSolo: handleCoopResumeSolo,
        }
      : null;

  const activeContinentCapturedCodes = (
    campaign.continentProgress[campaign.activeContinent]?.sectors || []
  )
    .filter((s) => s.owner === 'ally' && /^base_\d{1,2}$/.test(s.id))
    .map((s) => s.id.replace(/^base_(\d+)$/, 'B$1'));
  const activeContinentBossDefeated = Boolean(
    campaign.continentProgress[campaign.activeContinent]?.bossDefeated
  );

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#09111c]">
      <FlightViewport
        simState={simState}
        phase={phase}
        initialSpawn={selectedSpawn}
        settings={gameSettings}
        photoMode={photoMode}
        photoFov={photoFov}
        onTelemetry={handleTelemetry}
        onCombatTelemetry={handleCombatTelemetry}
        onAllyBaseCaptured={handleAllyBaseCaptured}
        onKillEvents={handleKillEvents}
        onLootPickups={handleLootPickups}
        onUseBandage={handleUseBandage}
        onCrash={handleCrash}
        onCameraCycle={handleCameraCycle}
        onModeSwitch={handleModeSwitch}
        onTogglePause={handleTogglePause}
        onToggleHud={handleToggleHud}
        onToggleMute={handleToggleMute}
        onLandmarkDiscovered={handleLandmarkDiscovered}
        onCommercialArrival={handleCommercialArrival}
        onGamepadStatus={handleGamepadStatus}
        onRadioEvent={handleRadioEvent}
        remoteSquadmates={activeRemoteSquadmates}
        remoteIsRival={onlineBattleMode}
        spectateUid={activeSpectateTarget?.uid || null}
        onEndlessWaveClear={handleEndlessWaveClear}
        onEndlessWave30={handleEndlessWave30}
        onActionsReady={handleActionsReady}
      />

      {activeSpectateTarget && (
        <SpectateOverlay
          target={activeSpectateTarget}
          targetIndex={spectateTargetIdx}
          totalTargets={livingTeammates.length}
          canSelfRevive={coopBattleMode && coopReviveKits > 0}
          onPrev={() => setSpectateIdx((prev) => prev - 1)}
          onNext={() => setSpectateIdx((prev) => prev + 1)}
          onSelfRevive={handleCoopSelfRevive}
        />
      )}

      {(onlineBattleMode || coopBattleMode) && phase === 'flying' && (
        <OnlineScoreboard
          open={scoreboardOpen}
          variant={onlineBattleMode ? 'race' : 'coop'}
          roomId={onlineBattleMode ? battleRoom?.roomId || '' : coopRoom?.roomId || ''}
          continentName={
            CONTINENT_MAP[
              onlineBattleMode
                ? battleRoom?.continentId || campaign.activeContinent
                : coopRoom?.continentId || campaign.activeContinent
            ]?.name || 'Theater'
          }
          rows={scoreboardRows}
          feed={matchFeed}
        />
      )}

      {phase === 'flying' &&
        !guideDismissed &&
        !exploreMode &&
        !commercialMode &&
        !endlessMode &&
        !onlineBattleMode &&
        !coopBattleMode &&
        campaign.totalBasesCaptured === 0 &&
        combat.nextTargetBase && (
          <FirstSortieGuide
            baseCode={combat.nextTargetBase.code}
            distanceM={combat.nextTargetBase.distM}
            bearingDeg={combat.nextTargetBase.bearingDeg}
            onDismiss={() => {
              setGuideDismissed(true);
              try {
                localStorage.setItem('skyline_first_sortie_dismissed', '1');
              } catch {
                // ignore
              }
            }}
          />
        )}

      {phase === 'menu' && (
        <MenuOverlay
          ownedPlanes={career.ownedPlanes}
          activePlaneId={career.activePlaneId}
          playMode={simState.playMode}
          spawn={selectedSpawn}
          weather={simState.weather}
          timeOfDay={simState.timeOfDay}
          activeContinentName={activeDef.name}
          conqueredCount={campaign.conquered.length}
          rankLabel={rankLabel}
          credits={career.credits}
          warTier={career.warTier}
          onOpenWorldMap={() => setWorldMapOpen(true)}
          onOpenArmory={(tab) => handleOpenArmoryTab(tab || 'planes')}
          onOpenAchievements={() => setAchievementsOpen(true)}
          onSelectOwnedPlane={handleSelectOrBuyPlane}
          onSelectMode={(mode) => {
            setSimState((prev) => ({ ...prev, playMode: mode }));
            actionsRef.current?.setMode(mode);
          }}
          onSelectSpawn={(id) => {
            setSelectedSpawn(id);
            actionsRef.current?.spawn(id);
          }}
          onSelectWeather={(weather) => updateState({ weather })}
          onChangeTime={(timeOfDay) => updateState({ timeOfDay })}
          onStart={handleStart}
          onStartExplore={handleStartExplore}
          commercialUnlocked={commercialUnlocked}
          commercialMissingLabel={commercialMissingLabel}
          commercialLockBadge={commercialLockBadge}
          onStartCommercial={handleStartCommercial}
          onOpenEndless={() => setEndlessLobbyOpen(true)}
          onOpenOnlineBattle={(tab) => {
            setOnlineBattleTab(tab || 'coop');
            setOnlineBattleOpen(true);
          }}
          activeUsername={activeUsername}
          onOpenAccount={() => setAccountModalOpen(true)}
          rejoinServer={
            firebaseUser && lastCoopServer && !coopRoom
              ? {
                  roomId: lastCoopServer.roomId,
                  continentName: CONTINENT_MAP[lastCoopServer.continentId as ContinentId]?.name || 'Theater',
                }
              : null
          }
          onRejoinServer={() => {
            if (!lastCoopServer) return;
            setPendingInvite({ kind: 'server', code: lastCoopServer.roomId, mode: 'coop' });
            setOnlineBattleTab('coop');
            setOnlineBattleOpen(true);
          }}
          gamepadConnected={gamepadConnected}
          gamepadLabel={gamepadLabel}
        />
      )}

      {phase === 'flying' && (
        <>
          <FlightHud
            telemetry={telemetry}
            combat={combat}
            aircraftId={simState.aircraft}
            visible={simState.hudVisible && !photoMode}
            mapVisible={simState.mapVisible}
            waypointsEnabled={simState.waypointsEnabled}
            careerBanner={careerBanner}
            topMission={topMission}
            bandages={career.bandages}
            isTouch={isTouchDevice}
            onToggleAutopilot={() => actionsRef.current?.toggleAutopilot()}
            onUseBandage={handleUseBandage}
            onLandOrTakeoff={() => actionsRef.current?.landOrTakeoff()}
            radioMessage={radioMessage}
            onDeployFlares={() => actionsRef.current?.deployFlares()}
            onSetWingmanOrder={(ord) => actionsRef.current?.setWingmanOrder(ord)}
            commercial={
              commercialMode
                ? {
                    originId: commercialRoute.originId,
                    destId: commercialRoute.destId,
                    payout: commercialRoute.payout,
                    flightsCompleted: commercialFlights,
                    planeName: activeCommercialPlaneName,
                    legIndex: commercialRoute.legIndex,
                    visitedIds: commercialRoute.visitedIds,
                    continentName: activeDef.name,
                  }
                : null
            }
            onNextLandmark={() => actionsRef.current?.flyToNextLandmark()}
            endlessRoomCode={endlessMode ? onlineRoom?.roomId || null : null}
            endlessSquadCount={squadmates.length}
            onlineBattle={onlineBattleHudStats}
            coopBattle={coopBattleHudProps}
          />

          {!isTouchDevice && (
            <ControlDock
              state={simState}
              ownedPlanes={career.ownedPlanes}
              activePlaneId={career.activePlaneId}
              throttle={telemetry.throttle}
              autopilot={telemetry.autopilot}
              shopLocked={!canOpenShop}
              commercialMode={commercialMode}
              onChangeState={updateState}
              onSelectOwnedPlane={handleSelectOrBuyPlane}
              onOpenHangar={() => handleOpenArmoryTab('planes')}
              onModeSwitch={handleModeSwitch}
              onSpawn={(sp) => handleSpawn(sp)}
              onResetBattle={handleResetBattle}
              onThrottleChange={(t) => actionsRef.current?.setThrottle(t)}
              onToggleAutopilot={() => actionsRef.current?.toggleAutopilot()}
              onToggleGear={() => actionsRef.current?.toggleGear()}
              onCycleFlaps={() => actionsRef.current?.cycleFlaps(telemetry.flaps >= 2 ? -2 : 1)}
            />
          )}

          {isTouchDevice && !simState.paused && !combat.battleResult && !worldMapOpen && !armoryOpen && (
            <MobileControls
              mode={simState.playMode}
              missileReady={combat.missileReady}
              exploreMode={exploreMode}
              commercialMode={commercialMode}
              bandages={career.bandages}
              canHeal={career.bandages > 0 && combat.playerHp < combat.playerMaxHp}
              flaresReady={combat.flaresReady}
              onChangeInput={handleTouchInput}
              onModeSwitch={handleModeSwitch}
              onUseBandage={handleUseBandage}
              onDeployFlares={() => actionsRef.current?.deployFlares()}
              onReload={() => actionsRef.current?.triggerReload()}
              onCycleCamera={handleCameraCycle}
              cameraIsThirdPerson={simState.camera !== 'cockpit'}
            />
          )}

          {/* Top-Left Navigation: single crisp row on iPhone 17, full labels on desktop */}
          <div
            className="fixed z-20 flex flex-nowrap items-center gap-1 sm:gap-2 overflow-x-auto max-w-[calc(100vw-104px)] sm:max-w-none"
            style={{
              top: 'max(10px, env(safe-area-inset-top))',
              left: 'max(10px, env(safe-area-inset-left))',
            }}
          >
            <button
              type="button"
              onClick={() => {
                saveProgressNow(true);
                setSimState((prev) => ({ ...prev, paused: false }));
                setPhase('menu');
              }}
              className="flex items-center gap-1 px-2.5 sm:px-2.5 min-h-[36px] sm:min-h-0 py-1.5 rounded-lg border border-white/15 text-xs font-medium text-slate-200 hover:text-white cursor-pointer shrink-0"
              style={{ background: 'rgba(10, 18, 28, 0.8)' }}
              aria-label="Menu"
            >
              <Home className="w-3.5 h-3.5" />
              {!isTouchDevice && <span className="hidden sm:inline">Menu</span>}
            </button>
            <button
              type="button"
              onClick={() => {
                setSimState((prev) => ({ ...prev, paused: true }));
                setWorldMapOpen(true);
              }}
              className="flex items-center gap-1 px-2.5 sm:px-2.5 min-h-[36px] sm:min-h-0 py-1.5 rounded-lg border border-sky-400/40 text-[11px] sm:text-xs font-medium text-sky-200 hover:text-white cursor-pointer shrink-0 whitespace-nowrap"
              style={{ background: 'rgba(10, 18, 28, 0.82)' }}
            >
              <Globe className="w-3.5 h-3.5 text-sky-400" />
              {isTouchDevice ? (
                <span>{campaign.conquered.length}/7</span>
              ) : (
                <>
                  <span className="sm:hidden">{campaign.conquered.length}/7</span>
                  <span className="hidden sm:inline">{activeDef.name} ({campaign.conquered.length}/7)</span>
                </>
              )}
            </button>
            {simState.playMode === 'foot' && (
              <button
                type="button"
                onClick={handleCameraCycle}
                className={`flex items-center gap-1 px-2 sm:px-2.5 min-h-[36px] sm:min-h-0 py-1.5 rounded-lg border text-[11px] sm:text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap transition-colors ${
                  simState.camera !== 'cockpit'
                    ? 'border-sky-400/70 text-sky-200 hover:text-white'
                    : 'border-amber-400/60 text-amber-200 hover:text-white'
                }`}
                style={{
                  background: simState.camera !== 'cockpit' ? 'rgba(12, 74, 110, 0.78)' : 'rgba(10, 18, 28, 0.82)',
                }}
                title="Switch between 3rd-Person and 1st-Person view (C)"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{isTouchDevice ? (simState.camera !== 'cockpit' ? '3P' : '1P') : simState.camera !== 'cockpit' ? '3P View' : '1P View'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleOpenArmoryTab(canOpenShop ? 'supplies' : 'planes')}
              className={`flex items-center gap-1 px-2.5 sm:px-2.5 min-h-[36px] sm:min-h-0 py-1.5 rounded-lg border text-[11px] sm:text-xs font-medium cursor-pointer transition-colors shrink-0 whitespace-nowrap ${
                canOpenShop
                  ? 'border-emerald-400/50 text-emerald-200 hover:text-white'
                  : 'border-white/15 text-slate-400 hover:text-slate-200'
              }`}
              style={{
                background: canOpenShop ? 'rgba(6, 78, 59, 0.78)' : 'rgba(10, 18, 28, 0.8)',
              }}
              title={
                canOpenShop
                  ? 'Open Command HQ & Shop'
                  : 'Return to a secured base (HQ or captured B1–B15) to open the Shop'
              }
            >
              {canOpenShop ? (
                <Award className="w-3.5 h-3.5 text-amber-300" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-slate-400" />
              )}
              {isTouchDevice ? (
                <span>{canOpenShop ? `${career.credits} CR` : 'Shop'}</span>
              ) : (
                <>
                  <span className="sm:hidden">{canOpenShop ? `${career.credits} CR` : 'Shop'}</span>
                  <span className="hidden sm:inline">
                    {canOpenShop
                      ? combat.inSecuredBase && !exploreMode
                        ? `Shop · ${combat.securedBaseName || 'Base'} · ${career.credits} CR`
                        : `Shop · ${career.credits} CR`
                      : `Shop (Base Req.) · ${career.credits} CR`}
                  </span>
                </>
              )}
            </button>
            {commercialMode && (
              <div
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg border border-sky-400/35 text-[10px] sm:text-[11px] font-semibold shrink-0 whitespace-nowrap"
                style={{ background: 'rgba(10, 18, 28, 0.82)' }}
                title="Switch aircraft automatically when you land at the destination airport"
              >
                <span className="text-sky-200">
                  {career.activePlaneId === 'p_horizon' ? '737' : 'Voyager'}
                </span>
                <span className="text-white/30">→</span>
                <span className="text-slate-400">
                  {career.activePlaneId === 'p_horizon' ? 'Voyager' : '737'}
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={handleToggleExplore}
              className={`flex items-center gap-1 px-2.5 sm:px-2.5 min-h-[36px] sm:min-h-0 py-1.5 rounded-lg border text-[11px] sm:text-xs font-medium cursor-pointer shrink-0 whitespace-nowrap ${
                commercialMode
                  ? 'border-sky-400/50 text-sky-200 hover:text-white'
                  : exploreMode
                    ? 'border-emerald-400/50 text-emerald-200 hover:text-white'
                    : 'border-white/15 text-slate-300 hover:text-white'
              }`}
              style={{
                background: commercialMode
                  ? 'rgba(8, 47, 73, 0.82)'
                  : exploreMode
                    ? 'rgba(6, 78, 59, 0.78)'
                    : 'rgba(10, 18, 28, 0.8)',
              }}
              aria-label={commercialMode ? 'Exit Commercial to Combat' : exploreMode ? 'Switch to Combat' : 'Switch to Explore'}
            >
              {commercialMode ? (
                <Plane className="w-3.5 h-3.5 text-sky-300" />
              ) : (
                <Compass className={`w-3.5 h-3.5 ${exploreMode ? 'text-emerald-300' : 'text-slate-400'}`} />
              )}
              {!isTouchDevice && (
                <span className="hidden sm:inline">
                  {commercialMode ? 'Exit' : exploreMode ? 'Explore' : 'Combat'}
                </span>
              )}
            </button>
          </div>

          {/* Top-Right Touch Quick Controls: Mute & Pause (keeps radar cleanly below on iPhone 17) */}
          {isTouchDevice && (
            <div
              className="fixed z-20 flex items-center gap-1"
              style={{
                top: 'max(10px, env(safe-area-inset-top))',
                right: 'max(10px, env(safe-area-inset-right))',
              }}
            >
              <button
                type="button"
                onClick={handleToggleMute}
                className="w-9 h-9 flex items-center justify-center rounded-lg border border-white/15 text-slate-200 cursor-pointer"
                style={{ background: 'rgba(10, 18, 28, 0.82)' }}
                aria-label="Toggle Mute"
              >
                {simState.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={handleTogglePause}
                className="w-9 h-9 flex items-center justify-center rounded-lg border border-white/15 text-slate-200 cursor-pointer"
                style={{ background: 'rgba(10, 18, 28, 0.82)' }}
                aria-label="Pause"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>
          )}

          {combat.battleResult && !worldMapOpen && !armoryOpen && (
            <DebriefModal
              summary={{
                result: combat.battleResult,
                continentName: activeDef.name,
                durationSec: (Date.now() - sortieStartRef.current) / 1000,
                kills: combat.kills,
                airKills: sortieStatsRef.current.airKills,
                carKills: sortieStatsRef.current.carKills,
                footKills: sortieStatsRef.current.footKills,
                shotsFired: combat.shotsFired,
                shotsHit: combat.shotsHit,
                bestStreak: Math.max(sortieStatsRef.current.bestStreak, combat.streakCount),
                basesHeld: combat.basesHeld,
                totalBases: combat.totalBases,
                creditsEarned: Math.max(0, career.credits - sortieStatsRef.current.creditsStart),
                xpEarned: Math.max(0, career.xp - sortieStatsRef.current.xpStart),
                newMedals: career.medals
                  .filter((id) => !sortieStatsRef.current.medalsStart.includes(id))
                  .map((id) => MEDAL_DEFS.find((m) => m.id === id)?.name || id),
                bossAceDefeated: combat.bossDefeated || sortieStatsRef.current.bossDowned,
                bossCallsign: getBossAceProfile(activeDef.id).callsign,
                hasNextTheater: Boolean(nextUnconquered || worldDominated),
                bestTimeSec: bestTimesSec[activeDef.id] ?? null,
                isNewBestTime: sortieIsNewBest,
                chapterLabel: getBossAceProfile(activeDef.id).chapterLabel,
                operationName: getBossAceProfile(activeDef.id).operationName,
                victoryReport: getBossAceProfile(activeDef.id).victoryReport,
              }}
              rank={getRankInfo(career.xp)}
              onNextTheater={() => {
                if (worldDominated) handleStartNextWarTier();
                else if (nextUnconquered) handleSelectContinent(nextUnconquered.id);
              }}
              onRetry={handleResetBattle}
              onOpenHangar={() => setArmoryOpen(true)}
              onMainMenu={() => {
                setSimState((prev) => ({ ...prev, paused: false }));
                setPhase('menu');
              }}
            />
          )}

          {commercialPendingSwitch && !worldMapOpen && !armoryOpen && (
            <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/58 p-4">
              <div
                className="rounded-xl border border-sky-400/60 px-6 sm:px-8 py-5 sm:py-6 text-center max-w-sm w-full shadow-2xl"
                style={{ background: 'rgba(8, 22, 38, 0.96)' }}
              >
                <div className="text-[10px] font-mono-num uppercase tracking-widest text-emerald-300">
                  Arrived {commercialPendingSwitch.arrivedIcao} · Stop {commercialPendingSwitch.visitedCount}/{commercialPendingSwitch.totalStops}
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
                  +{commercialPendingSwitch.totalPay} CR
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 mt-1">
                  {commercialPendingSwitch.arrivedName} · {commercialPendingSwitch.grade}
                  {commercialPendingSwitch.circuitBonus > 0
                    ? ` · All ${commercialPendingSwitch.totalStops} Bonus +${commercialPendingSwitch.circuitBonus} CR!`
                    : ''}
                </p>
                <div className="mt-4 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-200">
                  {commercialPendingSwitch.advancesToContinentName ? (
                    <>
                      Lap complete! Next continent:{' '}
                      <strong className="text-emerald-300">{commercialPendingSwitch.advancesToContinentName}</strong>
                      <div className="mt-1 text-[11px] text-slate-300">
                        <strong className="text-sky-300">{commercialPendingSwitch.nextPlaneName}</strong> →{' '}
                        <strong className="text-white">{commercialPendingSwitch.nextDestIcao}</strong>{' '}
                        <span className="text-slate-400">({commercialPendingSwitch.nextDestName})</span>
                      </div>
                    </>
                  ) : (
                    <>
                      Next flight:{' '}
                      <strong className="text-sky-300">{commercialPendingSwitch.nextPlaneName}</strong>{' '}
                      → <strong className="text-white">{commercialPendingSwitch.nextDestIcao}</strong>{' '}
                      <span className="text-slate-400">({commercialPendingSwitch.nextDestName})</span>
                    </>
                  )}
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2 mt-5">
                  <button
                    type="button"
                    onClick={handleCommercialSwitchAndGo}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-display font-bold text-sm cursor-pointer"
                  >
                    <Plane className="w-4 h-4" />
                    {commercialPendingSwitch.advancesToContinentName
                      ? `Switch & Fly to ${commercialPendingSwitch.advancesToContinentName}`
                      : `Switch to ${commercialPendingSwitch.nextPlaneName} & Go`}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCommercialPendingSwitch(null);
                      setCommercialMode(false);
                      setExploreMode(false);
                      actionsRef.current?.setCommercialMode(false);
                      actionsRef.current?.setExploreMode(false);
                      setSimState((prev) => ({ ...prev, paused: false }));
                      setPhase('menu');
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-3 rounded-lg border border-white/20 text-slate-200 hover:text-white text-sm cursor-pointer"
                  >
                    <Home className="w-4 h-4" /> Menu
                  </button>
                </div>
              </div>
            </div>
          )}

          {simState.paused && !photoMode && !commercialPendingSwitch && !combat.battleResult && !worldMapOpen && !armoryOpen && (
            <PauseSettingsModal
              settings={gameSettings}
              gamepadConnected={gamepadConnected}
              gamepadLabel={gamepadLabel}
              onChangeSettings={setGameSettings}
              onResume={() => updateState({ paused: false })}
              onEnterPhotoMode={() => {
                setPhotoFov(gameSettings.fov);
                setPhotoMode(true);
              }}
              onRestartSortie={handleResetBattle}
              onQuitToMenu={() => {
                saveProgressNow(true);
                setPhotoMode(false);
                setSimState((prev) => ({ ...prev, paused: false }));
                setPhase('menu');
              }}
            />
          )}

          {photoMode && (
            <PhotoModeOverlay
              fov={photoFov}
              timeOfDay={simState.timeOfDay}
              onChangeFov={setPhotoFov}
              onChangeTime={(h) => setSimState((prev) => ({ ...prev, timeOfDay: h }))}
              onCaptureScreenshot={() => actionsRef.current?.captureScreenshot()}
              onExit={() => setPhotoMode(false)}
            />
          )}
        </>
      )}

      {briefingOpen && (
        <SortieBriefingModal
          continentId={activeDef.id}
          continentName={activeDef.name}
          warTier={career.warTier}
          enemyBasesRemaining={combat.enemyBasesRemaining}
          skipFutureBriefings={!gameSettings.showBriefings}
          onToggleSkipBriefings={(skip) =>
            setGameSettings((prev) => ({ ...prev, showBriefings: !skip }))
          }
          onLaunch={launchSortieNow}
          onCancel={() => setBriefingOpen(false)}
        />
      )}

      {achievementsOpen && (
        <AchievementsModal
          career={career}
          conqueredCount={campaign.conquered.length}
          bestTimesSec={bestTimesSec}
          onClose={() => setAchievementsOpen(false)}
        />
      )}

      {worldMapOpen && (
        <WorldMapModal
          conquered={campaign.conquered}
          activeContinent={campaign.activeContinent}
          totalKills={campaign.totalKills}
          totalBasesCaptured={campaign.totalBasesCaptured}
          warTier={career.warTier}
          worldSweeps={career.worldSweeps}
          exploreMode={exploreMode}
          commercialMode={commercialMode}
          commercialCompletedContinents={campaign.commercialCompletedContinents}
          commercialUnlocked={commercialUnlocked}
          commercialMissingLabel={commercialMissingLabel}
          continentProgress={campaign.continentProgress}
          onSelectContinent={(id, explore) => {
            handleSelectContinent(id, explore);
            setWorldMapOpen(false);
          }}
          onStartCommercialOnContinent={handleStartCommercialOnContinent}
          onDeployLocation={handleDeployLocation}
          onStartNextWarTier={handleStartNextWarTier}
          onClose={() => {
            setWorldMapOpen(false);
            if (phase === 'flying' && !combat.battleResult && !armoryOpen) {
              setSimState((prev) => ({ ...prev, paused: false }));
            }
          }}
          onResetCampaign={handleResetCampaign}
        />
      )}

      {armoryOpen && (
        <ArmoryModal
          career={career}
          initialTab={armoryTab}
          inCombat={phase === 'flying' && !exploreMode}
          securedBaseName={combat.securedBaseName}
          playerHp={combat.playerHp}
          playerMaxHp={combat.playerMaxHp}
          lastCrateReward={lastCrateReward}
          onBuyUpgrade={handleBuyUpgrade}
          onSelectOrBuyLivery={handleSelectOrBuyLivery}
          onSelectOrBuyWeapon={handleSelectOrBuyWeapon}
          onSelectOrBuyVehicle={handleSelectOrBuyVehicle}
          onSelectOrBuyPlane={handleSelectOrBuyPlane}
          onSelectOrBuyDuty={handleSelectOrBuyDuty}
          onBuyBandage={handleBuyBandage}
          onBuyMedkitPack={handleBuyMedkitPack}
          onBuyLootCrate={handleBuyLootCrate}
          onUseBandage={handleUseBandage}
          onClose={() => {
            setArmoryOpen(false);
            if (phase === 'flying' && !combat.battleResult && !worldMapOpen) {
              setSimState((prev) => ({ ...prev, paused: false }));
            }
          }}
        />
      )}

      {phase === 'crashed' && (
        <div className="fixed inset-x-0 bottom-0 z-40 flex items-end justify-center p-3 sm:p-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pointer-events-none">
          <div
            className={`pointer-events-auto w-full max-w-2xl rounded-2xl border px-4 py-3.5 sm:px-5 sm:py-4 shadow-2xl ${
              commercialMode
                ? 'border-amber-400/50'
                : exploreMode
                  ? 'border-emerald-400/50'
                  : 'border-red-400/50'
            }`}
            style={{ background: 'rgba(11, 14, 22, 0.90)' }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="min-w-0 text-left">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-display text-lg sm:text-xl font-bold text-white leading-tight">
                    {commercialMode ? 'Flight Incident' : exploreMode ? 'Crash Landing' : 'Unit Destroyed'}
                  </h2>
                  {exploreMode && !commercialMode && (
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-emerald-300">
                      Free Respawn
                    </span>
                  )}
                  <span className="text-[11px] text-slate-400">Drag to orbit · Scroll to zoom</span>
                </div>
                <p
                  className={`text-xs sm:text-sm mt-1 leading-snug ${
                    commercialMode ? 'text-amber-200' : exploreMode ? 'text-emerald-100' : 'text-red-200'
                  }`}
                >
                  {crashReason || 'Aircraft lost on impact.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {commercialMode ? (
                  <>
                    {career.credits > 0 ? (
                      <button
                        type="button"
                        onClick={() => handleRespawn('air')}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs sm:text-sm cursor-pointer"
                      >
                        <Plane className="w-4 h-4" /> Retry Flight
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setCrashReason(null);
                          setCommercialMode(false);
                          setExploreMode(false);
                          actionsRef.current?.setCommercialMode(false);
                          actionsRef.current?.setExploreMode(false);
                          handleStart();
                        }}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs sm:text-sm cursor-pointer"
                      >
                        <Award className="w-4 h-4" /> 0 CR · Earn in Battle
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setCrashReason(null);
                        setCommercialMode(false);
                        setExploreMode(false);
                        actionsRef.current?.setCommercialMode(false);
                        actionsRef.current?.setExploreMode(false);
                        setPhase('menu');
                      }}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm border border-white/20 cursor-pointer"
                    >
                      <Home className="w-4 h-4" /> Menu
                    </button>
                  </>
                ) : exploreMode ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleRespawn('air')}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-semibold text-xs sm:text-sm cursor-pointer"
                    >
                      <Plane className="w-4 h-4" /> Instant Respawn
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRespawn('car')}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm border border-white/20 cursor-pointer"
                    >
                      <Car className="w-4 h-4" /> Car
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRespawn('foot')}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm border border-white/20 cursor-pointer"
                    >
                      <User className="w-4 h-4" /> Foot
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCrashReason(null);
                        setPhase('menu');
                      }}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm border border-white/20 cursor-pointer"
                    >
                      <Home className="w-4 h-4" /> Menu
                    </button>
                  </>
                ) : coopBattleMode ? (
                  <>
                    {coopReviveKits > 0 && (
                      <button
                        type="button"
                        onClick={handleCoopSelfRevive}
                        className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm cursor-pointer"
                      >
                        Self-Revive (1 Kit)
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleCoopResumeSolo}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs sm:text-sm cursor-pointer"
                    >
                      Resume (Online)
                    </button>
                    <button
                      type="button"
                      onClick={handleCoopLeaveRoom}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm border border-white/20 cursor-pointer"
                    >
                      <Home className="w-4 h-4" /> Leave
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleRespawn('air')}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs sm:text-sm cursor-pointer"
                    >
                      <Plane className="w-4 h-4" /> Air
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRespawn('car')}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm border border-white/20 cursor-pointer"
                    >
                      <Car className="w-4 h-4" /> Car
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRespawn('foot')}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm border border-white/20 cursor-pointer"
                    >
                      <User className="w-4 h-4" /> On Foot
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCrashReason(null);
                        setPhase('menu');
                      }}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm border border-white/20 cursor-pointer"
                    >
                      <Home className="w-4 h-4" /> Menu
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {accountModalOpen && (
        <AccountModal
          activeUsername={activeUsername}
          knownUsernames={getLocalAccountNames()}
          onSignIn={async (username, password) => {
            const res = await signInLocalAccount<CareerStats, CampaignState>(username, password);
            if (!res.ok) return res.error;
            setActiveUsername(res.username);
            if (res.data?.career) {
              setCareer(res.data.career);
              careerRef.current = res.data.career;
              syncLoadout(res.data.career);
              try {
                localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify(res.data.career));
              } catch {
                // ignore
              }
            }
            if (res.data?.campaign) {
              setCampaign(res.data.campaign);
              campaignRef.current = res.data.campaign;
              setExploreMode(Boolean(res.data.campaign.exploreMode));
              try {
                localStorage.setItem(CAMPAIGN_STORAGE_KEY, JSON.stringify(res.data.campaign));
              } catch {
                // ignore
              }
            }
            showCareerBanner(`Signed in as @${res.username}`);
            return null;
          }}
          onCreateAccount={async (username, password) => {
            const res = await createLocalAccount(username, password, careerRef.current, campaignRef.current);
            if (!res.ok) return res.error;
            setActiveUsername(res.username);
            showCareerBanner(`Account created · @${res.username}`);
            return null;
          }}
          onSignOut={() => {
            signOutLocalAccount();
            setActiveUsername(null);
            showCareerBanner('Signed out — playing as Guest');
          }}
          onClose={() => setAccountModalOpen(false)}
        />
      )}

      <AchievementToast item={activeToast} />

      <EndlessLobbyModal
        open={endlessLobbyOpen}
        conqueredCount={campaign.conquered.length}
        unlockedContinentIdx={endlessUnlockedIdx}
        difficultyTier={endlessTier}
        bestWave={endlessBestWave}
        firebaseUser={firebaseUser}
        activeRoom={onlineRoom}
        squadmates={squadmates}
        onClose={() => setEndlessLobbyOpen(false)}
        onStartSolo={(contId, tier) => launchEndlessLocal(contId, tier, 1)}
        onRoomJoined={(rm) => setOnlineRoom(rm)}
        onHostLaunch={handleHostLaunchEndless}
        onLeaveRoom={handleLeaveOnlineRoom}
      />

      <Wave30Modal
        open={wave30Open && endlessMode}
        targetWave={getEndlessTargetWave(endlessContinentId, endlessTier)}
        continentName={CONTINENT_MAP[endlessContinentId]?.name || 'Theater'}
        nextContinentName={
          CONTINENTS[(CONTINENTS.findIndex((c) => c.id === endlessContinentId) + 1) % CONTINENTS.length]
            ?.name || 'Next Theater'
        }
        currentTier={endlessTier}
        nextTier={endlessTier + 1}
        isCoopHost={Boolean(onlineRoom && firebaseUser && onlineRoom.hostUid === firebaseUser.uid)}
        isCoopGuest={Boolean(onlineRoom && firebaseUser && onlineRoom.hostUid !== firebaseUser.uid)}
        onKeepGoing={handleWave30KeepGoing}
        onNextContinent={handleWave30NextContinent}
      />

      <OnlineBattleModal
        open={onlineBattleOpen}
        preferredTab={onlineBattleTab}
        firebaseUser={firebaseUser}
        activeContinentId={campaign.activeContinent}
        activeContinentCapturedCodes={activeContinentCapturedCodes}
        activeContinentBossDefeated={activeContinentBossDefeated}
        activeRoom={battleRoom}
        players={battlePlayers}
        onClose={() => setOnlineBattleOpen(false)}
        onRoomJoined={(rm) => setBattleRoom(rm)}
        onVoteContinent={handleBattleVoteContinent}
        onHostLaunch={handleHostLaunchBattle}
        onToggleRaceVisibility={handleToggleRaceVisibility}
        onLeaveRoom={handleLeaveBattleRoom}
        activeCoopRoom={coopRoom}
        coopPlayers={coopPlayers}
        onCoopRoomJoined={(rm) => {
          setCoopRoom(rm);
          saveLastCoopServer({
            roomId: rm.roomId,
            continentId: rm.continentId,
            hostName: rm.hostName,
          });
          setLastCoopServer({
            roomId: rm.roomId,
            continentId: rm.continentId,
            hostName: rm.hostName,
            savedAtMs: Date.now(),
          });
        }}
        onCoopHostLaunch={handleCoopHostLaunch}
        onCoopLeaveRoom={handleCoopLeaveRoom}
        onCoopCloseRoom={handleCoopCloseRoom}
        onCoopResumeSolo={handleCoopResumeSolo}
        onToggleCoopVisibility={handleToggleCoopVisibility}
        friendsState={friendsState}
        pendingInvite={pendingInvite}
        onClearPendingInvite={() => setPendingInvite(null)}
        cloudSaveStatus={cloudSaveStatus}
        onSaveToCloudNow={() => void handleSaveToCloudNow()}
        onLoadFromCloudNow={() => void handleLoadFromCloudNow()}
      />
    </div>
  );
}
