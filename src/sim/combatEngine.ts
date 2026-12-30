import * as THREE from 'three';
import {
  BATTLE_SECTORS,
  ENEMY_BASE_COUNT,
  TOTAL_BASES,
  getBaseCaptureRect,
  isPointInBaseRect,
  type BaseCaptureEvent,
  type BaseCaptureRect,
  type CombatTelemetry,
  type CombatUnitBlip,
  type Faction,
  type KillEvent,
  type KillFeedEntry,
  type LootPickupEvent,
  type PlayMode,
  type SavedContinentProgress,
  type SectorState,
  type TargetProjection,
  type UnitKind,
} from './combatTypes';
import {
  buildArmoredCarModel,
  buildCombatJetModel,
  buildSoldierModel,
  type ArmoredCarRig,
  type CombatJetRig,
  type SoldierRig,
} from './combatModels';
import { AIRPORTS, CONTINENT_AIRPORTS, WATER_LEVEL, getBuildingCrateSpots, isNearAnyAirport } from './worldData';
import { CONTINENTS, type ContinentAIProfile, type ContinentDef } from './continents';
import { buildMilitaryBase, type MilitaryBaseRig } from './militaryBases';
import { BASE_REWARD_LABELS, computeGearStats, type GearStats } from './gearSystem';
import { getArmoryMultipliers, getStreakLabel, type ArmoryMultipliers } from './progression';
import { getBossAceProfile, getEndlessBossAceProfile, getEndlessTargetWave } from './gameSettings';
import type { WingmanOrder } from './gamepadInput';
import {
  DUTY_CATALOG,
  PLANE_CATALOG,
  VEHICLE_CATALOG,
  WEAPON_CATALOG,
  type DutyDef,
  type PlaneDef,
  type VehicleDef,
  type WeaponDef,
} from './arsenal';
import {
  addBoxCollider,
  clearColliderGroup,
  getSolidSurfaceHeight,
  getSurfaceHeight,
  resolveGroundCollision,
  sweepSphereVsWorld,
} from './collision';

const BASE_CAPTURE_RECTS: BaseCaptureRect[] = BATTLE_SECTORS.map((d) => getBaseCaptureRect(d));

function buildRectBorderGeometry(rect: BaseCaptureRect, borderWidth = 7.5): THREE.BufferGeometry {
  const halfL = rect.length * 0.5;
  const minX = rect.deckMinX;
  const maxX = rect.deckMaxX;
  const bw = Math.min(borderWidth, rect.width * 0.25, rect.length * 0.25);

  const shape = new THREE.Shape();
  shape.moveTo(minX, -halfL);
  shape.lineTo(maxX, -halfL);
  shape.lineTo(maxX, halfL);
  shape.lineTo(minX, halfL);
  shape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(minX + bw, -halfL + bw);
  hole.lineTo(minX + bw, halfL - bw);
  hole.lineTo(maxX - bw, halfL - bw);
  hole.lineTo(maxX - bw, -halfL + bw);
  hole.closePath();
  shape.holes.push(hole);

  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
}

interface AIUnit {
  id: number;
  faction: Faction;
  kind: UnitKind;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  yaw: number;
  pitch: number;
  roll: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  fireCooldown: number;
  targetSectorIdx: number;
  orbitPhase: number;
  jetRig?: CombatJetRig;
  carRig?: ArmoredCarRig;
  soldierRig?: SoldierRig;
  firingFlashTimer: number;
  isBoss?: boolean;
  isEndlessWaveUnit?: boolean;
  isOnlineBonusAlly?: boolean;
}

type ProjectileVisualKind =
  | 'fmj'
  | 'fmj_tracer'
  | 'pellet'
  | 'heavy_ap'
  | 'heavy_tracer'
  | 'grenade'
  | 'rail_cyan'
  | 'rail_gold'
  | 'flak'
  | 'missile'
  | 'shell'
  | 'enemy_tracer'
  | 'enemy_bullet';

interface Projectile {
  mesh: THREE.Object3D;
  faction: Faction;
  fromPlayer: boolean;
  isMissile: boolean;
  visualKind: ProjectileVisualKind;
  origin: THREE.Vector3;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  damage: number;
  life: number;
  targetId: number | null;
  gravity: number;
  pierceLeft: number;
  hitIds: number[] | null;
  blastRadius: number;
  proxRadius: number;
  armorMult: number;
  falloffStart: number;
  falloffEnd: number;
  trailTimer: number;
}

interface ExplosionFX {
  group: THREE.Group;
  flash: THREE.Mesh;
  ring: THREE.Mesh;
  life: number;
  maxLife: number;
  scaleBase: number;
  kind: 'explosion' | 'spark' | 'muzzle' | 'smoke';
}

export interface DestroyedUnitEvent {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  quaternion?: THREE.Quaternion;
  kind: UnitKind;
  faction: Faction;
  isBoss: boolean;
  scale: number;
  hullHex: number;
  secondaryHex: number;
  liveryHex: number;
  surface: 'ground' | 'water';
  distanceToPlayer: number;
}

export interface CombatEvents {
  firedGun: boolean;
  firedMissile: boolean;
  weaponSound?: string;
  explosion: boolean;
  explosionNear: boolean;
  hitConfirmed: boolean;
  sectorCaptured: boolean;
  allyBaseCaptured: boolean;
  baseCaptures: BaseCaptureEvent[];
  lootPickups: LootPickupEvent[];
  playerHit: boolean;
  playerDied: boolean;
  killEvents: KillEvent[];
  destroyedUnits: DestroyedUnitEvent[];
  shakeImpulse: number;
  fpsRecoilImpulse: number;
  raidStageCompleted: string | null;
  endlessWaveCleared: number | null;
  endlessWave30Reached: boolean;
}

export interface PlayerGroundInput {
  forward: number; // -1..1
  strafe: number; // -1..1 (steer for car, strafe for foot)
  sprint: boolean;
  jump: boolean;
  aimYaw: number;
  aimPitch: number;
  firePrimary: boolean;
  fireSecondary: boolean;
}

export interface ModeSwitchResult {
  allowed: boolean;
  message?: string;
  boardedParkedPlane?: boolean;
  parachuted?: boolean;
  deployedAtBase?: boolean;
}

export class CombatEngine {
  public readonly group = new THREE.Group();
  public mode: PlayMode = 'air';
  public playerHp = 100;
  public playerMaxHp = 100;
  public ammo = 60;
  public maxAmmo = 60;
  public planeFuel = 100;
  public tankFuel = 100;
  public kills = 0;
  public allyScore = 1;
  public enemyScore = ENEMY_BASE_COUNT;
  public allyMaxScore = TOTAL_BASES;
  public enemyMaxScore = ENEMY_BASE_COUNT;
  public enemyDamageMult = 1.0;
  public battleResult: 'victory' | 'defeat' | null = null;
  public bossDefeated = false;
  public endlessMode = false;
  public endlessWave = 1;
  public endlessTargetWave = 30;
  public endlessWaveKills = 0;
  public endlessWaveTotal = 11;
  public endlessDifficultyTier = 1;
  public endlessBetweenWaveTimer = 0;
  public endlessWave30Ready = false;
  public endlessWave30OfferedForContinent = false;
  public endlessTotalKills = 0;
  private endlessPendingSpawns: Array<{ kind: UnitKind; isBoss: boolean }> = [];
  private endlessSpawnTimer = 0;
  private endlessWave30EventQueued = false;
  private endlessClearedEventWave: number | null = null;
  private endlessAirportBases: Array<{
    pillar: THREE.Mesh;
    ring: THREE.Mesh;
    baseRig: MilitaryBaseRig;
    state: SectorState;
    radius: number;
    turretCooldown: number;
  }> = [];
  public onlineBattleMode = false;
  public onlineBasesOwnedBySelf = 0;
  public onlineBonusTroops = 0;
  public coopBattleMode = false;
  private onlineBattleRivalBases = new Set<string>();
  private allBasesAceWarned = false;
  private pendingBlastKills: KillEvent[] = [];
  private pendingBlastDestroyed: DestroyedUnitEvent[] = [];
  private pendingBlastPlayerHit = false;
  private pendingBlastPlayerDied = false;
  private pendingBlastShake = 0;
  public lastEvent: string | null = null;
  public lastEventTimer = 0;
  public hitMarkerTimer = 0;

  // Player Vehicle (Main Battle Tank) state
  public carPos = new THREE.Vector3(BATTLE_SECTORS[0].x, 30, BATTLE_SECTORS[0].z + 58);
  public carVel = new THREE.Vector3();
  public carYaw = 0;
  public carSpeed = 0;
  public carRig: ArmoredCarRig;

  // Player Soldier (On Foot FPS) state
  public footPos = new THREE.Vector3(BATTLE_SECTORS[0].x + 18, 30, BATTLE_SECTORS[0].z + 58);
  public footVelY = 0;
  public footYaw = 0;
  public footGrounded = true;
  public footSpeed = 0;
  public footRig: SoldierRig;
  public thirdPersonFoot = false;

  // Parachute & parked vehicle persistence
  public isParachuting = false;
  public hasParkedPlane = false;
  private lastAirPos = new THREE.Vector3();
  private hasLastAirPos = false;
  public parkedPlanePos = new THREE.Vector3();
  public parkedPlaneYaw = 0;
  public hasParkedCar = false;
  public commercialMode = false;
  private parachuteRig: THREE.Group;
  private parachuteCanopy: THREE.Group;

  private units: AIUnit[] = [];
  private projectiles: Projectile[] = [];
  private explosions: ExplosionFX[] = [];
  private sectorMeshes: Array<{
    pillar: THREE.Mesh;
    ring: THREE.Mesh;
    fuelGroup: THREE.Group | null;
    baseRig: MilitaryBaseRig;
    state: SectorState;
    raidAirDone: boolean;
    raidCarDone: boolean;
    raidFootDone: boolean;
  }> = [];
  private lootCrates: Array<{
    group: THREE.Group;
    crate: THREE.Group;
    body: THREE.Mesh;
    lid: THREE.Mesh;
    strapL: THREE.Mesh;
    strapR: THREE.Mesh;
    latchF: THREE.Mesh;
    latchB: THREE.Mesh;
    ring: THREE.Mesh;
    pillar: THREE.Mesh;
    x: number;
    y: number;
    z: number;
    active: boolean;
    respawnTimer: number;
    isJackpot: boolean;
    alwaysGold: boolean;
    isTempDrop: boolean;
    indoor: boolean;
  }> = [];
  private nextId = 1;
  private totalCampaignBases = 0;
  private currentGear: GearStats = computeGearStats(1, 0);
  private armory: ArmoryMultipliers = getArmoryMultipliers({ weapons: 0, armor: 0, engines: 0, radar: 0, logistics: 0 });
  private eqWeapon: WeaponDef = WEAPON_CATALOG[0];
  private eqVehicle: VehicleDef = VEHICLE_CATALOG[0];
  private eqPlane: PlaneDef = PLANE_CATALOG[0];
  private eqDuty: DutyDef = DUTY_CATALOG[0];
  private exploreMode = false;
  private reloading = false;
  private warTier = 1;
  private activeContinent: ContinentDef = CONTINENTS[0];
  private activeAIProfile: ContinentAIProfile = CONTINENTS[0].aiProfile;
  private prevPlayerPos = new THREE.Vector3();
  private playerVel = new THREE.Vector3();
  private hasPrevPlayerPos = false;
  private streakCount = 0;
  private streakTimer = 0;
  private comboLabel: string | null = null;
  private comboLabelTimer = 0;
  private hitCallout: string | null = null;
  private hitCalloutTimer = 0;
  private killFeed: KillFeedEntry[] = [];
  private killFeedSeq = 1;

  private primaryCooldown = 0;
  private missileCooldown = 0;
  private readonly missileCooldownMax = 2.8;
  private flareCooldown = 0;
  private readonly flareCooldownMax = 6.0;
  private flareDecoys: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3; life: number }> = [];
  private readonly flareGeo = new THREE.SphereGeometry(1.1, 6, 6);
  private readonly flareMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  private wingmanOrder: WingmanOrder = 'follow';
  private hitFromAngleDeg: number | null = null;
  private hitFromTimer = 0;
  private hitKillFlash = 0;
  public shotsFired = 0;
  public shotsHit = 0;
  private reloadTimer = 0;
  private currentLockId: number | null = null;
  private playerShotSeq = 0;

  // Shared realistic projectile geometries & PBR materials (zero per-shot allocation)
  private readonly tracerGeo = new THREE.CylinderGeometry(0.18, 0.18, 7.5, 5);
  private readonly bulletOgiveGeo: THREE.LatheGeometry;
  private readonly heavyOgiveGeo: THREE.LatheGeometry;
  private readonly tracerTailGeo = new THREE.ConeGeometry(0.085, 3.6, 6);
  private readonly heavyTailGeo = new THREE.ConeGeometry(0.13, 6.2, 6);
  private readonly pelletGeo = new THREE.SphereGeometry(0.095, 6, 5);
  private readonly pelletTailGeo = new THREE.ConeGeometry(0.05, 1.5, 5);
  private readonly railCoreGeo = new THREE.CylinderGeometry(0.075, 0.045, 7.2, 6);
  private readonly railSleeveGeo = new THREE.CylinderGeometry(0.22, 0.11, 8.6, 7);
  private readonly grenadeBodyGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.55, 8);
  private readonly grenadeTipGeo = new THREE.SphereGeometry(0.19, 8, 6);
  private readonly finGeo = new THREE.BoxGeometry(0.04, 0.42, 0.36);
  private readonly missileBodyGeo = new THREE.CylinderGeometry(0.22, 0.24, 2.7, 8);
  private readonly missileNoseGeo = new THREE.ConeGeometry(0.22, 0.95, 8);
  private readonly missileFinGeo = new THREE.BoxGeometry(0.05, 0.92, 0.58);
  private readonly missilePlumeGeo = new THREE.ConeGeometry(0.24, 2.6, 7);
  private readonly sparkCoreGeo = new THREE.OctahedronGeometry(0.42, 0);
  private readonly smokePuffGeo = new THREE.SphereGeometry(0.65, 6, 5);

  private readonly copperJacketMat = new THREE.MeshStandardMaterial({
    color: 0xe09145,
    metalness: 0.92,
    roughness: 0.18,
    emissive: 0x3b1a06,
    emissiveIntensity: 0.35,
  });
  private readonly brassApMat = new THREE.MeshStandardMaterial({
    color: 0xf1c763,
    metalness: 0.94,
    roughness: 0.16,
    emissive: 0x5c3a04,
    emissiveIntensity: 0.45,
  });
  private readonly leadPelletMat = new THREE.MeshStandardMaterial({
    color: 0x3b4048,
    metalness: 0.72,
    roughness: 0.42,
  });
  private readonly grenadeBodyMat = new THREE.MeshStandardMaterial({
    color: 0x4b5c42,
    metalness: 0.35,
    roughness: 0.58,
  });
  private readonly grenadeTipMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    metalness: 0.3,
    roughness: 0.35,
    emissive: 0x9a3412,
    emissiveIntensity: 0.55,
  });
  private readonly missileBodyMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.35,
    roughness: 0.38,
  });
  private readonly missileNoseMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.6,
    roughness: 0.32,
  });
  private readonly tracerHotMat = new THREE.MeshBasicMaterial({
    color: 0xfff5d1,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private readonly tracerAmberMat = new THREE.MeshBasicMaterial({
    color: 0xffa733,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private readonly tracerPelletMat = new THREE.MeshBasicMaterial({
    color: 0xffb85c,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private readonly railCyanCoreMat = new THREE.MeshBasicMaterial({ color: 0xe0f7ff });
  private readonly railCyanGlowMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private readonly railGoldCoreMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
  private readonly railGoldGlowMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.62,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private readonly missilePlumeMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  private readonly objectiveBeaconGroup = new THREE.Group();
  private readonly objectiveBeamGeo = new THREE.CylinderGeometry(5, 11, 560, 12, 1, true);
  private readonly objectiveRingGeo = new THREE.TorusGeometry(62, 3.2, 8, 32).rotateX(Math.PI / 2);
  private readonly objectiveBeamMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  private readonly objectiveRingMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.85,
  });
  private readonly objectiveBeam: THREE.Mesh;
  private readonly objectiveRing: THREE.Mesh;
  private readonly bulletGeo = new THREE.SphereGeometry(0.32, 6, 6);
  private readonly missileGeo = new THREE.ConeGeometry(0.45, 3.8, 7);
  private readonly allyTracerMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  private readonly enemyTracerMat = new THREE.MeshBasicMaterial({
    color: 0xff5a4f,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private readonly missileMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  private readonly expSphereGeo = new THREE.SphereGeometry(1, 10, 8);
  private readonly expRingGeo = new THREE.RingGeometry(0.7, 1.0, 18);
  private readonly crateBodyGeo = new THREE.BoxGeometry(5.2, 3.2, 3.8);
  private readonly crateLidGeo = new THREE.BoxGeometry(5.6, 0.7, 4.2);
  private readonly crateStrapGeo = new THREE.BoxGeometry(0.6, 3.4, 4.0);
  private readonly crateLatchGeo = new THREE.BoxGeometry(1.1, 0.9, 0.4);
  private readonly crateRingGeo = new THREE.RingGeometry(4.2, 5.8, 20);
  private readonly cratePillarGeo = new THREE.CylinderGeometry(1.2, 2.8, 88, 10, 1, true);
  private readonly crateBodyMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, emissive: 0x14532d, emissiveIntensity: 0.25, roughness: 0.5, metalness: 0.2 });
  private readonly crateJackpotBodyMat = new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0x92400e, emissiveIntensity: 0.35, roughness: 0.3, metalness: 0.72 });
  private readonly crateStrapMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.38, metalness: 0.45 });
  private readonly crateGreenLatchMat = new THREE.MeshStandardMaterial({ color: 0x86efac, roughness: 0.35, metalness: 0.4 });
  private readonly crateGoldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.45, roughness: 0.28, metalness: 0.8 });
  private readonly crateStdRingMat = new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false });
  private readonly crateJackpotRingMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false });
  private readonly crateStdPillarMat = new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  private readonly crateJackpotPillarMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  private readonly goldCrateChance = 0.12;

  // Reusable math helpers (zero GC in render loop)
  private readonly _tmpVec = new THREE.Vector3();
  private readonly _tmpVec2 = new THREE.Vector3();
  private readonly _tmpVec3 = new THREE.Vector3();
  private readonly _tmpDir = new THREE.Vector3();
  private readonly _tmpRight = new THREE.Vector3();
  private readonly _tmpUp = new THREE.Vector3();
  private readonly _worldUp = new THREE.Vector3(0, 1, 0);
  private readonly _mat4 = new THREE.Matrix4();

  constructor(isSoftwareGl: boolean) {
    // True spitzer/ogive bullet profile rotated so +Z points forward along velocity
    const fmjProfile = [
      new THREE.Vector2(0.0, -0.34),
      new THREE.Vector2(0.078, -0.34),
      new THREE.Vector2(0.095, -0.18),
      new THREE.Vector2(0.095, 0.08),
      new THREE.Vector2(0.075, 0.22),
      new THREE.Vector2(0.036, 0.34),
      new THREE.Vector2(0.0, 0.41),
    ];
    this.bulletOgiveGeo = new THREE.LatheGeometry(fmjProfile, 8).rotateX(Math.PI / 2);

    const heavyProfile = [
      new THREE.Vector2(0.0, -0.58),
      new THREE.Vector2(0.115, -0.58),
      new THREE.Vector2(0.145, -0.32),
      new THREE.Vector2(0.145, 0.14),
      new THREE.Vector2(0.11, 0.38),
      new THREE.Vector2(0.052, 0.56),
      new THREE.Vector2(0.0, 0.68),
    ];
    this.heavyOgiveGeo = new THREE.LatheGeometry(heavyProfile, 9).rotateX(Math.PI / 2);

    this.tracerGeo.rotateX(Math.PI / 2);
    this.tracerTailGeo.rotateX(-Math.PI / 2);
    this.heavyTailGeo.rotateX(-Math.PI / 2);
    this.pelletTailGeo.rotateX(-Math.PI / 2);
    this.railCoreGeo.rotateX(Math.PI / 2);
    this.railSleeveGeo.rotateX(Math.PI / 2);
    this.grenadeBodyGeo.rotateX(Math.PI / 2);
    this.missileBodyGeo.rotateX(Math.PI / 2);
    this.missileNoseGeo.rotateX(Math.PI / 2);
    this.missilePlumeGeo.rotateX(-Math.PI / 2);
    this.missileGeo.rotateX(Math.PI / 2);
    this.expRingGeo.rotateX(-Math.PI / 2);
    this.crateRingGeo.rotateX(-Math.PI / 2);

    // Player Car & Soldier rigs
    this.carRig = buildArmoredCarModel('ally', true);
    this.carRig.root.visible = false;
    this.group.add(this.carRig.root);

    this.footRig = buildSoldierModel('ally', true);
    this.footRig.root.visible = false;
    this.group.add(this.footRig.root);

    // Parachute canopy rig (shown above soldier during airborne bailout)
    this.parachuteRig = new THREE.Group();
    this.parachuteRig.visible = false;
    this.parachuteCanopy = new THREE.Group();
    this.parachuteCanopy.position.set(0, 4.9, 0);

    const canopyMain = new THREE.Mesh(
      new THREE.SphereGeometry(3.8, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.48),
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.65,
        metalness: 0.05,
        side: THREE.DoubleSide,
      })
    );
    canopyMain.scale.set(1.18, 0.66, 0.92);
    this.parachuteCanopy.add(canopyMain);

    const canopyStripe = new THREE.Mesh(
      new THREE.SphereGeometry(3.84, 18, 8, -0.45, 0.9, 0, Math.PI * 0.47),
      new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0x7c2d12,
        emissiveIntensity: 0.12,
        roughness: 0.6,
        side: THREE.DoubleSide,
      })
    );
    canopyStripe.scale.set(1.18, 0.66, 0.92);
    this.parachuteCanopy.add(canopyStripe);

    const canopyRim = new THREE.Mesh(
      new THREE.TorusGeometry(3.75, 0.11, 6, 20).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.5 })
    );
    canopyRim.scale.set(1.18, 1, 0.92);
    canopyRim.position.y = 0.14;
    this.parachuteCanopy.add(canopyRim);

    const cordMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    const harnessTop = new THREE.Vector3(0, 1.35, 0);
    const anchors: Array<[number, number, number]> = [
      [-3.3, 4.95, -2.0],
      [3.3, 4.95, -2.0],
      [-3.3, 4.95, 2.0],
      [3.3, 4.95, 2.0],
    ];
    for (const [ax, ay, az] of anchors) {
      const end = new THREE.Vector3(ax, ay, az);
      const len = harnessTop.distanceTo(end);
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, len, 4), cordMat);
      cord.position.copy(harnessTop).add(end).multiplyScalar(0.5);
      cord.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        end.clone().sub(harnessTop).normalize()
      );
      this.parachuteRig.add(cord);
    }
    this.parachuteRig.add(this.parachuteCanopy);
    this.footRig.root.add(this.parachuteRig);

    // Build all 16 Military Bases (1 Allied HQ + 15 Progressive Enemy Bases) + Solid Compound Colliders
    clearColliderGroup('base');
    for (let i = 0; i < BATTLE_SECTORS.length; i++) {
      const def = BATTLE_SECTORS[i];
      const groundY = Math.max(WATER_LEVEL, getSurfaceHeight(def.x, def.z));
      const initialOwner: Faction = i === 0 ? 'ally' : 'enemy';
      const color = initialOwner === 'ally' ? 0x38bdf8 : def.tier >= 4 ? 0xdc2626 : 0xef4444;
      const pillarHeight = i === 0 ? 220 : 185 + def.tier * 46;

      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(i === 0 ? 6 : 5 + def.tier * 0.8, i === 0 ? 6 : 5 + def.tier * 0.8, pillarHeight, 12, 1, true),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: i === 0 ? 0.2 : 0.16 + def.tier * 0.025,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      pillar.position.set(def.x, groundY + pillarHeight * 0.5, def.z);
      this.group.add(pillar);

      const captureRect = BASE_CAPTURE_RECTS[i];
      const ring = new THREE.Mesh(
        buildRectBorderGeometry(captureRect, 7.5),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.48,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      ring.position.set(def.x, groundY + 2.4, def.z);
      ring.rotation.y = (-captureRect.headingDeg * Math.PI) / 180;
      this.group.add(ring);

      const baseRig = buildMilitaryBase(def.x, def.z, initialOwner, def.tier, i, {
        headingDeg: def.runwayHeadingDeg,
        length: def.runwayLength,
        width: def.runwayWidth,
        offsetX: def.runwayOffsetX,
        isIsland: def.isIsland,
      });
      this.group.add(baseRig.group);
      this.group.add(baseRig.runwayGroup);

      const isOuterRunway = Boolean(def.isIsland || def.tier >= 4);
      let fuelGroup: THREE.Group | null = null;
      if (isOuterRunway) {
        const apRotY = (-def.runwayHeadingDeg * Math.PI) / 180;
        const rwx = def.x + Math.cos(apRotY) * def.runwayOffsetX;
        const rwz = def.z - Math.sin(apRotY) * def.runwayOffsetX;
        const rwy = Math.max(WATER_LEVEL, getSurfaceHeight(rwx, rwz));
        fuelGroup = new THREE.Group();
        const fPillar = new THREE.Mesh(
          new THREE.CylinderGeometry(8, 12, 165, 10, 1, true),
          new THREE.MeshBasicMaterial({
            color: 0xf59e0b,
            transparent: true,
            opacity: 0.24,
            side: THREE.DoubleSide,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
        );
        fPillar.position.y = 82.5;
        const fRing = new THREE.Mesh(
          new THREE.RingGeometry(48, 60, 28).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({
            color: 0xfbbf24,
            transparent: true,
            opacity: 0.78,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        fRing.position.y = 1.6;
        // Twin amber fuel tanks beside the apron edge
        const tankMat = new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0x78350f,
          emissiveIntensity: 0.25,
          roughness: 0.4,
          metalness: 0.45,
        });
        const tankGeo = new THREE.CylinderGeometry(4.2, 4.2, 14, 12);
        tankGeo.rotateZ(Math.PI / 2);
        const t1 = new THREE.Mesh(tankGeo, tankMat);
        t1.position.set(def.runwayWidth * 0.5 + 14, 4.6, -12);
        const t2 = new THREE.Mesh(tankGeo, tankMat);
        t2.position.set(def.runwayWidth * 0.5 + 14, 4.6, 12);
        fuelGroup.add(fPillar, fRing, t1, t2);
        fuelGroup.position.set(rwx, rwy, rwz);
        fuelGroup.rotation.y = apRotY;
        fuelGroup.visible = false;
        this.group.add(fuelGroup);
      }

      this.sectorMeshes.push({
        pillar,
        ring,
        fuelGroup,
        baseRig,
        raidAirDone: false,
        raidCarDone: false,
        raidFootDone: false,
        state: {
          id: def.id,
          code: def.code,
          name: def.name,
          reward: i === 0 ? BASE_REWARD_LABELS[0] : `${def.tierLabel} · +${def.rewardCredits} CR`,
          x: def.x,
          z: def.z,
          owner: initialOwner,
          progress: initialOwner === 'ally' ? 1 : -1,
          tier: def.tier,
          tierLabel: def.tierLabel,
          garrisonAlive: def.garrisonMax,
          garrisonMax: def.garrisonMax,
          distanceM: 0,
          isIsland: def.isIsland,
          runwayHeadingDeg: def.runwayHeadingDeg,
          runwayLength: def.runwayLength,
          runwayWidth: def.runwayWidth,
          runwayOffsetX: def.runwayOffsetX,
        },
      });
    }

    // Build initial in-world tactical loot crates around HQ & frontier bases
    this.initLootCrates();

    // Streamed combined-arms AI pool (defends active frontier bases without 150-unit perf cost)
    const allyJets = isSoftwareGl ? 2 : 3;
    const enemyJets = isSoftwareGl ? 4 : 5;
    const allyCars = isSoftwareGl ? 2 : 3;
    const enemyCars = isSoftwareGl ? 4 : 5;
    const allyInf = isSoftwareGl ? 3 : 4;
    const enemyInf = isSoftwareGl ? 5 : 7;

    for (let i = 0; i < allyJets; i++) this.spawnAIUnit('ally', 'jet', i);
    for (let i = 0; i < enemyJets; i++) this.spawnAIUnit('enemy', 'jet', i);
    for (let i = 0; i < allyCars; i++) this.spawnAIUnit('ally', 'car', i);
    for (let i = 0; i < enemyCars; i++) this.spawnAIUnit('enemy', 'car', i);
    for (let i = 0; i < allyInf; i++) this.spawnAIUnit('ally', 'soldier', i);
    for (let i = 0; i < enemyInf; i++) this.spawnAIUnit('enemy', 'soldier', i);

    // Spawn 1 high-value Enemy Boss Ace fighter guarding outer fortresses
    this.spawnAIUnit('enemy', 'jet', 0, true);

    // Golden sky beacon marking the active required campaign target (next base or Boss Ace)
    this.objectiveBeam = new THREE.Mesh(this.objectiveBeamGeo, this.objectiveBeamMat);
    this.objectiveBeam.position.y = 280;
    this.objectiveRing = new THREE.Mesh(this.objectiveRingGeo, this.objectiveRingMat);
    this.objectiveRing.position.y = 20;
    this.objectiveBeaconGroup.add(this.objectiveBeam, this.objectiveRing);
    this.objectiveBeaconGroup.visible = false;
    this.group.add(this.objectiveBeaconGroup);

    this.resetGroundPositionsNear(BATTLE_SECTORS[0].x, BATTLE_SECTORS[0].z + 58, 0);
  }

  private getNearestEnemyBaseIdx(px: number, pz: number): number {
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 1; i < this.sectorMeshes.length; i++) {
      if (this.sectorMeshes[i].state.owner === 'ally') continue;
      const d = Math.hypot(px - BATTLE_SECTORS[i].x, pz - BATTLE_SECTORS[i].z);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  private getActiveEnemySectorIdx(u: AIUnit): number {
    const cur = this.sectorMeshes[u.targetSectorIdx];
    if (cur && cur.state.owner !== 'ally' && u.targetSectorIdx > 0) return u.targetSectorIdx;
    const next = this.getNearestEnemyBaseIdx(u.position.x, u.position.z);
    return next >= 0 ? next : 0;
  }

  private spawnAIUnit(faction: Faction, kind: UnitKind, indexHint = 0, isBoss = false): void {
    const id = this.nextId++;
    // Allies start at HQ; enemies spread across near/mid/outer enemy bases
    const targetSectorIdx =
      faction === 'ally'
        ? 0
        : isBoss
          ? BATTLE_SECTORS.length - 1
          : 1 + ((indexHint * 3 + (id % 5)) % ENEMY_BASE_COUNT);
    const base = BATTLE_SECTORS[targetSectorIdx];
    const spread = kind === 'jet' ? 680 : kind === 'car' ? 140 : 95;
    const angle = (id * 2.399) % (Math.PI * 2);
    const rad = isBoss ? 320 : 52 + ((id * 41) % spread);
    const x = base.x + Math.cos(angle) * rad;
    const z = base.z + Math.sin(angle) * rad;
    const groundY = Math.max(WATER_LEVEL, getSurfaceHeight(x, z));
    const tierScale = faction === 'enemy' ? (1 + base.tier * 0.14) * this.activeAIProfile.hpMult : 1;
    const baseHp = (kind === 'jet' ? (isBoss ? 255 : 85) : kind === 'car' ? 108 : 42) * tierScale;

    const unit: AIUnit = {
      id,
      faction,
      kind,
      isBoss,
      position: new THREE.Vector3(
        x,
        kind === 'jet' ? groundY + (isBoss ? 340 : 250 + (indexHint % 3) * 85) : groundY,
        z
      ),
      velocity: new THREE.Vector3(),
      yaw: faction === 'ally' ? 0 : Math.PI,
      pitch: 0,
      roll: 0,
      hp: Math.round(baseHp),
      maxHp: Math.round(baseHp),
      alive: true,
      respawnTimer: 0,
      fireCooldown: 0.6 + Math.random() * 1.4,
      targetSectorIdx,
      orbitPhase: Math.random() * Math.PI * 2,
      firingFlashTimer: 0,
    };

    if (kind === 'jet') {
      unit.jetRig = buildCombatJetModel(faction);
      if (isBoss) {
        unit.jetRig.root.scale.setScalar(1.52);
        const crown = new THREE.Mesh(
          new THREE.OctahedronGeometry(2.1, 0),
          new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
        );
        crown.position.set(0, 4.2, 0);
        unit.jetRig.root.add(crown);
      }
      unit.jetRig.root.position.copy(unit.position);
      this.group.add(unit.jetRig.root);
    } else if (kind === 'car') {
      unit.carRig = buildArmoredCarModel(faction, false);
      unit.carRig.root.position.copy(unit.position);
      this.group.add(unit.carRig.root);
    } else {
      unit.soldierRig = buildSoldierModel(faction, false);
      unit.soldierRig.root.position.copy(unit.position);
      this.group.add(unit.soldierRig.root);
    }

    this.units.push(unit);
  }

  public setArmoryMultipliers(mults: ArmoryMultipliers): void {
    this.armory = mults;
    this.refreshGearStats(false);
  }

  public setWarTier(tier: number): void {
    this.warTier = Math.max(1, tier);
  }

  public setCommercialMode(enabled: boolean): void {
    this.commercialMode = enabled;
    if (enabled) {
      this.setExploreMode(true);
      this.lastEvent = 'Commercial Flight Mode — Land at the highlighted airport runway to earn credits!';
      this.lastEventTimer = 4.6;
    }
  }

  public setExploreMode(enabled: boolean): void {
    const leavingExplore = this.exploreMode && !enabled;
    this.exploreMode = enabled;
    if (!enabled) this.commercialMode = false;
    if (enabled && this.endlessMode) this.setEndlessMode(false);
    if (enabled && this.onlineBattleMode) this.stopOnlineBattle();
    if (enabled && this.coopBattleMode) this.stopCoopBattle();
    for (const u of this.units) {
      const obj = u.jetRig?.root || u.carRig?.root || u.soldierRig?.root;
      if (obj) obj.visible = !enabled && u.alive;
    }
    for (let i = 0; i < this.sectorMeshes.length; i++) {
      const sm = this.sectorMeshes[i];
      const def = BATTLE_SECTORS[i];
      const isOuterRunway = Boolean(def.isIsland || def.tier >= 4);
      const hideForBaseRace = this.onlineBattleMode && i === 0;
      sm.pillar.visible = !enabled && (!this.endlessMode || i === 0) && !hideForBaseRace;
      sm.ring.visible = !enabled && (!this.endlessMode || i === 0) && !hideForBaseRace;
      sm.baseRig.group.visible = !enabled && (!this.endlessMode || i === 0) && !hideForBaseRace;
      sm.baseRig.runwayGroup.visible = (!enabled || isOuterRunway) && !hideForBaseRace;
      if (sm.fuelGroup) {
        sm.fuelGroup.visible = this.commercialMode && isOuterRunway && !hideForBaseRace;
      }
    }
    for (const lc of this.lootCrates) {
      lc.group.visible = lc.active && (!enabled || (lc.alwaysGold && !this.commercialMode));
    }
    if (enabled) {
      for (const p of this.projectiles) this.group.remove(p.mesh);
      this.projectiles.length = 0;
      this.battleResult = null;
      this.playerHp = this.playerMaxHp;
      this.killFeed = [];
      this.hitCallout = null;
      this.lastEvent = 'Explore Mode — Peaceful free-roam! Press L to Land or N for next landmark';
      this.lastEventTimer = 4.2;
    } else {
      if (leavingExplore) {
        this.resetParkedAndChuteState();
      }
      this.lastEvent = 'Combat Mode — Capture all 15 enemy bases!';
      this.lastEventTimer = 3.2;
    }
  }

  private clearEndlessUnits(): void {
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      if (!u.isEndlessWaveUnit) continue;
      const obj = u.jetRig?.root || u.carRig?.root || u.soldierRig?.root;
      if (obj) {
        this.group.remove(obj);
        this.disposeRigObject(obj);
      }
      this.units.splice(i, 1);
    }
    this.endlessPendingSpawns.length = 0;
  }

  private clearEndlessAirportBases(): void {
    for (const eb of this.endlessAirportBases) {
      this.group.remove(eb.pillar);
      eb.pillar.geometry.dispose();
      (eb.pillar.material as THREE.Material).dispose();
      this.group.remove(eb.ring);
      eb.ring.geometry.dispose();
      (eb.ring.material as THREE.Material).dispose();
      this.group.remove(eb.baseRig.group);
      eb.baseRig.dispose();
    }
    this.endlessAirportBases.length = 0;
  }

  private buildEndlessAirportBases(): void {
    this.clearEndlessAirportBases();
    const aps = (CONTINENT_AIRPORTS[this.activeContinent.id] || AIRPORTS).slice(0, 5);
    for (let i = 0; i < aps.length; i++) {
      const ap = aps[i];
      const apRotY = (-ap.headingDeg * Math.PI) / 180;
      const offsetDist = ap.runwayWidth * 0.5 + 118;
      // Offset base compound right beside the airport runway so tarmac stays clear for landings/takeoffs
      const bx = ap.x + Math.cos(apRotY) * offsetDist;
      const bz = ap.z - Math.sin(apRotY) * offsetDist;
      const groundY = Math.max(WATER_LEVEL, getSurfaceHeight(ap.x, ap.z));
      const radius = Math.max(360, Math.round(ap.runwayLength * 0.42));

      const pillarHeight = 235;
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(6.5, 6.5, pillarHeight, 12, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      pillar.position.set(bx, groundY + pillarHeight * 0.5, bz);
      this.group.add(pillar);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(radius - 9, radius, 40).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.34,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      ring.position.set(ap.x, groundY + 2.6, ap.z);
      this.group.add(ring);

      const baseRig = buildMilitaryBase(bx, bz, 'ally', 0, 100 + i, {
        headingDeg: ap.headingDeg,
        length: 0,
        width: 0,
        offsetX: 0,
        isIsland: false,
      });
      this.group.add(baseRig.group);

      this.endlessAirportBases.push({
        pillar,
        ring,
        baseRig,
        radius,
        turretCooldown: 0.8 + i * 0.15,
        state: {
          id: `endless_ap_${ap.id}`,
          code: ap.icao,
          name: `${ap.name} Base`,
          reward: 'Allied Airport Base · Air / Tank / Foot',
          x: ap.x,
          z: ap.z,
          owner: 'ally',
          progress: 1,
          tier: 0,
          tierLabel: 'Allied Airport Base',
          garrisonAlive: 0,
          garrisonMax: 0,
          distanceM: 0,
          isIsland: false,
          runwayHeadingDeg: ap.headingDeg,
          runwayLength: ap.runwayLength,
          runwayWidth: ap.runwayWidth,
          runwayOffsetX: 0,
        },
      });
    }
  }

  private buildEndlessWaveQueue(wave: number, tier: number): Array<{ kind: UnitKind; isBoss: boolean }> {
    const total = Math.min(120, 8 + wave * 3 + (tier - 1) * 4);
    const queue: Array<{ kind: UnitKind; isBoss: boolean }> = [];
    const hasBoss = wave % 5 === 0;
    const regularCount = hasBoss ? total - 1 : total;

    for (let i = 0; i < regularCount; i++) {
      const r = Math.random();
      if (wave <= 4) {
        queue.push({ kind: r < 0.72 ? 'soldier' : 'car', isBoss: false });
      } else if (wave <= 9) {
        queue.push({ kind: r < 0.48 ? 'soldier' : r < 0.84 ? 'car' : 'jet', isBoss: false });
      } else {
        queue.push({ kind: r < 0.38 ? 'soldier' : r < 0.72 ? 'car' : 'jet', isBoss: false });
      }
    }
    if (hasBoss) {
      queue.push({ kind: 'jet', isBoss: true });
    }
    return queue;
  }

  private spawnEndlessUnit(kind: UnitKind, isBoss: boolean): void {
    const id = this.nextId++;
    const hq = this.endlessAirportBases[0]?.state || BATTLE_SECTORS[0];
    const px = this.mode === 'air' ? hq.x : this.mode === 'car' ? this.carPos.x : this.footPos.x;
    const pz = this.mode === 'air' ? hq.z : this.mode === 'car' ? this.carPos.z : this.footPos.z;
    let anchorX = hq.x;
    let anchorZ = hq.z;
    if (this.endlessAirportBases.length > 0) {
      let bestD = Infinity;
      for (const eb of this.endlessAirportBases) {
        const d = Math.hypot(px - eb.state.x, pz - eb.state.z);
        if (d < bestD) {
          bestD = d;
          anchorX = eb.state.x;
          anchorZ = eb.state.z;
        }
      }
      if (bestD > 1600) {
        anchorX = px;
        anchorZ = pz;
      }
    }
    const angle = Math.random() * Math.PI * 2;
    const rad = kind === 'jet' ? 560 + Math.random() * 280 : 280 + Math.random() * 190;
    let x = anchorX + Math.cos(angle) * rad;
    let z = anchorZ + Math.sin(angle) * rad;
    let groundY = Math.max(WATER_LEVEL, getSurfaceHeight(x, z));

    if (kind !== 'jet') {
      const col = resolveGroundCollision(x, groundY, z, 3.0, 3.0, false);
      x = col.x;
      z = col.z;
      groundY = Math.max(WATER_LEVEL, getSurfaceHeight(x, z));
    }

    const waveHpMult =
      (1 + (this.endlessDifficultyTier - 1) * 0.22 + (this.endlessWave - 1) * 0.045) *
      this.activeAIProfile.hpMult;
    const baseHp = kind === 'jet' ? (isBoss ? 290 : 88) : kind === 'car' ? 112 : 44;
    const maxHp = Math.round(baseHp * waveHpMult);

    const el = this.activeContinent.enemyLoadout;
    const ai = this.activeAIProfile;
    const enemyPlane = PLANE_CATALOG.find((p) => p.id === el.planeId) || PLANE_CATALOG[0];
    const enemyVehicle = VEHICLE_CATALOG.find((v) => v.id === el.vehicleId) || VEHICLE_CATALOG[0];
    const enemyWeapon = WEAPON_CATALOG.find((w) => w.id === el.weaponId) || WEAPON_CATALOG[0];

    const unit: AIUnit = {
      id,
      faction: 'enemy',
      kind,
      isBoss,
      isEndlessWaveUnit: true,
      position: new THREE.Vector3(
        x,
        kind === 'jet' ? groundY + (isBoss ? 320 : 220 + Math.random() * 150) : groundY,
        z
      ),
      velocity: new THREE.Vector3(),
      yaw: Math.atan2(-(anchorX - x), -(anchorZ - z)),
      pitch: 0,
      roll: 0,
      hp: maxHp,
      maxHp,
      alive: true,
      respawnTimer: 999999,
      fireCooldown: 0.7 + Math.random() * 1.2,
      targetSectorIdx: 0,
      orbitPhase: Math.random() * Math.PI * 2,
      firingFlashTimer: 0,
    };

    if (kind === 'jet') {
      unit.jetRig = buildCombatJetModel('enemy', {
        hullHex: enemyPlane.hullHex,
        secondaryHex: enemyPlane.secondaryHex,
        glowHex: isBoss ? 0xfbbf24 : enemyPlane.liveryHex,
        wingSpan: 5.0 + ai.tier * 0.25,
        twinTail: ai.tier >= 2,
        stealthChine: ai.tier >= 6,
      });
      if (isBoss) {
        unit.jetRig.root.scale.setScalar(1.52);
        const crown = new THREE.Mesh(
          new THREE.OctahedronGeometry(2.1, 0),
          new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
        );
        crown.position.set(0, 4.2, 0);
        unit.jetRig.root.add(crown);
      }
      unit.jetRig.root.position.copy(unit.position);
      this.group.add(unit.jetRig.root);
    } else if (kind === 'car') {
      unit.carRig = buildArmoredCarModel('enemy', false, {
        chassisStyle: enemyVehicle.chassisStyle,
        paintHex: enemyVehicle.paintHex,
        secondaryHex: enemyVehicle.secondaryHex,
        accentHex: enemyVehicle.accentHex,
      });
      unit.carRig.root.position.copy(unit.position);
      this.group.add(unit.carRig.root);
    } else {
      const suitHex = ai.tier >= 6 ? 0x1e2430 : ai.tier >= 4 ? 0x4b3b34 : 0x5c2e2e;
      unit.soldierRig = buildSoldierModel('enemy', false, {
        suitHex,
        gearHex: enemyVehicle.secondaryHex,
        accentHex: enemyWeapon.accentHex,
        glowHex: ai.tier >= 6 ? 0xfbbf24 : 0xef4444,
        gunHex: enemyWeapon.bodyHex,
      });
      unit.soldierRig.root.position.copy(unit.position);
      this.group.add(unit.soldierRig.root);
    }

    this.units.push(unit);
  }

  private startEndlessWave(wave: number): void {
    this.endlessWave = Math.max(1, Math.round(wave));
    this.endlessWaveKills = 0;
    this.endlessPendingSpawns = this.buildEndlessWaveQueue(this.endlessWave, this.endlessDifficultyTier);
    this.endlessWaveTotal = this.endlessPendingSpawns.length;
    this.endlessBetweenWaveTimer = 0;
    this.endlessSpawnTimer = 0.2;
    this.enemyDamageMult =
      this.activeAIProfile.damageMult *
      (1 + (this.endlessDifficultyTier - 1) * 0.16 + Math.min(1.8, (this.endlessWave - 1) * 0.025));

    const bossTag = this.endlessWave % 5 === 0 ? ` · ${this.getActiveAceProfile().callsign} inbound!` : '';
    this.lastEvent = `WAVE ${this.endlessWave} (Tier ${this.endlessDifficultyTier}) · ${this.endlessWaveTotal} hostiles${bossTag}`;
    this.lastEventTimer = 4.2;
  }

  private getActiveAceProfile() {
    return this.endlessMode
      ? getEndlessBossAceProfile(this.activeContinent.id)
      : getBossAceProfile(this.activeContinent.id);
  }

  public setEndlessMode(enabled: boolean, continent?: ContinentDef, difficultyTier = 1, startWave = 1): void {
    this.clearEndlessUnits();
    this.clearEndlessAirportBases();
    this.endlessMode = enabled;
    this.endlessWave30Ready = false;
    this.endlessWave30OfferedForContinent = false;
    this.endlessWave30EventQueued = false;
    this.endlessClearedEventWave = null;
    this.endlessBetweenWaveTimer = 0;
    this.endlessTotalKills = 0;

    if (!enabled) {
      for (const u of this.units) {
        if (u.faction === 'enemy') {
          u.alive = true;
          u.respawnTimer = 0;
          const obj = u.jetRig?.root || u.carRig?.root || u.soldierRig?.root;
          if (obj) obj.visible = !this.exploreMode;
        }
      }
      for (const sm of this.sectorMeshes) {
        sm.pillar.visible = !this.exploreMode;
        sm.ring.visible = !this.exploreMode;
        sm.baseRig.group.visible = !this.exploreMode;
        sm.baseRig.runwayGroup.visible = !this.exploreMode;
      }
      return;
    }

    if (continent) {
      this.activeContinent = continent;
      this.activeAIProfile = continent.aiProfile;
    }
    if (this.onlineBattleMode) this.stopOnlineBattle();
    if (this.coopBattleMode) this.stopCoopBattle();
    this.exploreMode = false;
    this.commercialMode = false;
    this.battleResult = null;
    this.bossDefeated = false;
    this.endlessDifficultyTier = Math.max(1, Math.round(difficultyTier));
    this.endlessTargetWave = getEndlessTargetWave(this.activeContinent.id, this.endlessDifficultyTier);
    this.kills = 0;
    this.streakCount = 0;
    this.killFeed = [];
    this.hitCallout = null;
    this.missileCooldown = 0;
    this.reloading = false;
    this.refreshGearStats(false);
    this.playerHp = this.playerMaxHp;
    this.ammo = this.maxAmmo;
    this.planeFuel = 100;
    this.tankFuel = 100;

    for (const p of this.projectiles) this.group.remove(p.mesh);
    this.projectiles.length = 0;

    // Hide standard campaign bases during Endless — replaced by 5 allied airport bases
    for (let i = 0; i < this.sectorMeshes.length; i++) {
      const sm = this.sectorMeshes[i];
      sm.state.owner = i === 0 ? 'ally' : 'enemy';
      sm.state.progress = i === 0 ? 1 : -1;
      sm.state.garrisonAlive = 0;
      sm.state.garrisonMax = 0;
      sm.pillar.visible = false;
      sm.ring.visible = false;
      sm.baseRig.group.visible = false;
      sm.baseRig.runwayGroup.visible = false;
      if (sm.fuelGroup) sm.fuelGroup.visible = false;
    }

    // Hide standard campaign enemy units so only Endless wave units attack
    for (const u of this.units) {
      if (u.faction === 'enemy') {
        u.alive = false;
        u.hp = 0;
        u.respawnTimer = 999999;
        const obj = u.jetRig?.root || u.carRig?.root || u.soldierRig?.root;
        if (obj) obj.visible = false;
      } else {
        this.respawnUnit(u);
      }
    }

    this.regroundBasesToTerrain();
    // Re-hide campaign bases after regroundBasesToTerrain(), then place the 5 allied airport bases
    for (const sm of this.sectorMeshes) {
      sm.pillar.visible = false;
      sm.ring.visible = false;
      sm.baseRig.group.visible = false;
      sm.baseRig.runwayGroup.visible = false;
      if (sm.fuelGroup) sm.fuelGroup.visible = false;
    }
    this.buildEndlessAirportBases();
    this.resetLootCrates();
    this.resetParkedAndChuteState();
    const spawnAp = this.endlessAirportBases[0]?.state || BATTLE_SECTORS[0];
    this.resetGroundPositionsNear(spawnAp.x + 56, spawnAp.z + 40, 0);
    this.startEndlessWave(startWave);
  }

  public continuePastWave30(): void {
    if (!this.endlessMode) return;
    this.endlessWave30Ready = false;
    this.endlessWave30EventQueued = false;
    this.clearEndlessUnits();
    this.startEndlessWave(Math.max(this.endlessWave + 1, this.endlessTargetWave + 1));
  }

  public syncEndlessFromHost(wave: number, difficultyTier: number): void {
    if (!this.endlessMode) return;
    const safeTier = Math.max(1, Math.round(difficultyTier));
    if (safeTier !== this.endlessDifficultyTier) {
      this.endlessDifficultyTier = safeTier;
    }
    if (wave > this.endlessWave && !this.endlessWave30Ready) {
      this.clearEndlessUnits();
      this.startEndlessWave(wave);
    }
  }

  private clearOnlineExtraAllies(): void {
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      if (!u.isOnlineBonusAlly) continue;
      const obj = u.jetRig?.root || u.carRig?.root || u.soldierRig?.root;
      if (obj) {
        this.group.remove(obj);
        this.disposeRigObject(obj);
      }
      this.units.splice(i, 1);
    }
    this.onlineBonusTroops = 0;
  }

  private syncOnlineBattleAllies(): void {
    if (!this.onlineBattleMode) return;
    const desired = Math.min(24, this.onlineBasesOwnedBySelf * 2);
    let current = 0;
    for (const u of this.units) {
      if (u.isOnlineBonusAlly) current++;
    }
    while (current < desired) {
      const kind: UnitKind = current % 3 === 0 ? 'soldier' : current % 3 === 1 ? 'car' : 'jet';
      const allyBases = this.sectorMeshes.filter((sm) => sm.state.owner === 'ally');
      const spawnBase = allyBases[current % Math.max(1, allyBases.length)]?.state || BATTLE_SECTORS[0];
      const id = this.nextId++;
      const angle = (id * 2.399) % (Math.PI * 2);
      const rad = kind === 'jet' ? 240 : 48 + ((id * 23) % 70);
      const x = spawnBase.x + Math.cos(angle) * rad;
      const z = spawnBase.z + Math.sin(angle) * rad;
      const gy = Math.max(WATER_LEVEL, getSurfaceHeight(x, z));
      const baseHp = kind === 'jet' ? 90 : kind === 'car' ? 115 : 46;
      const unit: AIUnit = {
        id,
        faction: 'ally',
        kind,
        isOnlineBonusAlly: true,
        position: new THREE.Vector3(x, kind === 'jet' ? gy + 240 : gy, z),
        velocity: new THREE.Vector3(),
        yaw: 0,
        pitch: 0,
        roll: 0,
        hp: baseHp,
        maxHp: baseHp,
        alive: true,
        respawnTimer: 0,
        fireCooldown: 0.5 + Math.random() * 1.1,
        targetSectorIdx: 0,
        orbitPhase: Math.random() * Math.PI * 2,
        firingFlashTimer: 0,
      };
      if (kind === 'jet') {
        unit.jetRig = buildCombatJetModel('ally');
        unit.jetRig.root.position.copy(unit.position);
        this.group.add(unit.jetRig.root);
      } else if (kind === 'car') {
        unit.carRig = buildArmoredCarModel('ally', false);
        unit.carRig.root.position.copy(unit.position);
        this.group.add(unit.carRig.root);
      } else {
        unit.soldierRig = buildSoldierModel('ally', false);
        unit.soldierRig.root.position.copy(unit.position);
        this.group.add(unit.soldierRig.root);
      }
      this.units.push(unit);
      current++;
    }
    this.onlineBonusTroops = current;
  }

  public startOnlineBattle(continent: ContinentDef): void {
    this.clearEndlessUnits();
    this.clearEndlessAirportBases();
    this.clearOnlineExtraAllies();
    this.endlessMode = false;
    this.coopBattleMode = false;
    this.onlineBattleMode = true;
    this.onlineBasesOwnedBySelf = 0;
    this.onlineBattleRivalBases.clear();

    // Enforce strict Starter Gear lock for fair Online Battle
    this.setArmoryMultipliers(getArmoryMultipliers({ weapons: 0, armor: 0, engines: 0, radar: 0, logistics: 0 }));
    this.setLoadout(WEAPON_CATALOG[0], VEHICLE_CATALOG[0], PLANE_CATALOG[0], DUTY_CATALOG[0]);
    this.setWarTier(1);
    this.setExploreMode(false);
    this.startContinentBattle(continent, null);
    this.lastEvent = `BASE RACE · ${continent.name} · 0 starting bases · Starter Gear Locked · +2 troops per base!`;
    this.lastEventTimer = 5.5;
  }

  public stopOnlineBattle(): void {
    if (!this.onlineBattleMode) return;
    this.onlineBattleMode = false;
    this.onlineBasesOwnedBySelf = 0;
    this.onlineBattleRivalBases.clear();
    this.clearOnlineExtraAllies();
    const hq = this.sectorMeshes[0];
    if (hq) {
      hq.state.owner = 'ally';
      hq.state.progress = 1;
      hq.state.garrisonAlive = 0;
      hq.state.garrisonMax = 0;
      hq.baseRig.setOwnerVisual('ally');
      const showHq = !this.exploreMode && !this.endlessMode;
      hq.pillar.visible = showHq;
      hq.ring.visible = showHq;
      hq.baseRig.group.visible = showHq;
      hq.baseRig.runwayGroup.visible = showHq;
    }
  }

  public applyRemoteBattleBaseOwners(baseOwners: Record<string, string>, localUid: string): void {
    if (!this.onlineBattleMode) return;
    let selfCount = 0;
    const rivalCodes = new Set<string>();
    for (let i = 1; i < this.sectorMeshes.length; i++) {
      const sm = this.sectorMeshes[i];
      const ownerUid = baseOwners[sm.state.code];
      if (!ownerUid) continue;
      if (ownerUid === localUid) {
        selfCount++;
        if (sm.state.owner !== 'ally') {
          sm.state.owner = 'ally';
          sm.state.progress = 1;
          sm.state.garrisonAlive = 0;
          sm.baseRig.setOwnerVisual('ally');
        }
      } else {
        rivalCodes.add(sm.state.code);
        sm.state.owner = 'neutral';
        sm.state.progress = 0;
        sm.state.garrisonAlive = 0;
      }
    }
    this.onlineBattleRivalBases = rivalCodes;
    this.onlineBasesOwnedBySelf = selfCount;
    this.syncOnlineBattleAllies();
  }

  public startCoopBattle(
    continent: ContinentDef,
    initialCapturedCodes: string[] = [],
    bossDefeated = false
  ): void {
    this.clearEndlessUnits();
    this.clearEndlessAirportBases();
    this.clearOnlineExtraAllies();
    this.endlessMode = false;
    this.onlineBattleMode = false;
    this.coopBattleMode = true;
    this.setExploreMode(false);
    this.startContinentBattle(continent, null);
    const map: Record<string, string> = {};
    for (const code of initialCapturedCodes) map[code] = 'team';
    this.applyRemoteCoopCapturedBases(map, bossDefeated);
    this.lastEvent = `TEAM CO-OP · ${continent.name} · Keep your gear · Gold Crates drop Revive Kits!`;
    this.lastEventTimer = 5.5;
  }

  public stopCoopBattle(): void {
    if (!this.coopBattleMode) return;
    this.coopBattleMode = false;
  }

  public applyRemoteCoopCapturedBases(
    capturedBases: Record<string, string>,
    bossDefeated?: boolean
  ): void {
    if (!this.coopBattleMode) return;
    let changed = false;
    for (let i = 1; i < this.sectorMeshes.length; i++) {
      const sm = this.sectorMeshes[i];
      if (capturedBases[sm.state.code] && sm.state.owner !== 'ally') {
        sm.state.owner = 'ally';
        sm.state.progress = 1;
        sm.state.garrisonAlive = 0;
        sm.baseRig.setOwnerVisual('ally');
        changed = true;
      }
    }
    if (bossDefeated && !this.bossDefeated) {
      this.bossDefeated = true;
      for (const u of this.units) {
        if (u.isBoss && u.alive) {
          u.alive = false;
          u.hp = 0;
          const obj = u.jetRig?.root || u.carRig?.root || u.soldierRig?.root;
          if (obj) obj.visible = false;
        }
      }
    }
    if (changed) {
      this.refreshGearStats(true);
    }
  }

  private applyCrateRarityMaterials(lc: (typeof this.lootCrates)[number], isJackpot: boolean): void {
    lc.isJackpot = isJackpot;
    lc.body.material = isJackpot ? this.crateJackpotBodyMat : this.crateBodyMat;
    lc.lid.material = isJackpot ? this.crateGoldMat : this.crateStrapMat;
    lc.strapL.material = isJackpot ? this.crateGoldMat : this.crateStrapMat;
    lc.strapR.material = isJackpot ? this.crateGoldMat : this.crateStrapMat;
    lc.latchF.material = isJackpot ? this.crateGoldMat : this.crateGreenLatchMat;
    lc.latchB.material = isJackpot ? this.crateGoldMat : this.crateGreenLatchMat;
    lc.ring.material = isJackpot ? this.crateJackpotRingMat : this.crateStdRingMat;
    lc.pillar.material = isJackpot ? this.crateJackpotPillarMat : this.crateStdPillarMat;
  }

  private createLootCrateEntry(x: number, z: number, isJackpot: boolean, isTempDrop = false, indoor = false, floorY?: number, alwaysGold = false) {
    const gy = floorY !== undefined ? floorY : Math.max(WATER_LEVEL, getSurfaceHeight(x, z));
    const root = new THREE.Group();
    const crate = new THREE.Group();

    const body = new THREE.Mesh(this.crateBodyGeo, isJackpot ? this.crateJackpotBodyMat : this.crateBodyMat);
    body.position.y = 1.6;
    const lid = new THREE.Mesh(this.crateLidGeo, isJackpot ? this.crateGoldMat : this.crateStrapMat);
    lid.position.y = 3.25;
    const strapL = new THREE.Mesh(this.crateStrapGeo, isJackpot ? this.crateGoldMat : this.crateStrapMat);
    strapL.position.set(-1.55, 1.7, 0);
    const strapR = new THREE.Mesh(this.crateStrapGeo, isJackpot ? this.crateGoldMat : this.crateStrapMat);
    strapR.position.set(1.55, 1.7, 0);
    const latchF = new THREE.Mesh(this.crateLatchGeo, isJackpot ? this.crateGoldMat : this.crateGreenLatchMat);
    latchF.position.set(0, 2.2, 2.02);
    const latchB = new THREE.Mesh(this.crateLatchGeo, isJackpot ? this.crateGoldMat : this.crateGreenLatchMat);
    latchB.position.set(0, 2.2, -2.02);
    crate.add(body, lid, strapL, strapR, latchF, latchB);
    if (indoor) crate.scale.setScalar(0.54);

    const ring = new THREE.Mesh(this.crateRingGeo, isJackpot ? this.crateJackpotRingMat : this.crateStdRingMat);
    ring.position.y = indoor ? 0.35 : 0.6;
    const pillar = new THREE.Mesh(this.cratePillarGeo, isJackpot ? this.crateJackpotPillarMat : this.crateStdPillarMat);
    if (indoor) {
      // Short subtle interior beacon so crates inside cabins/houses stay inside the room
      pillar.scale.set(0.42, 0.065, 0.42);
      pillar.position.y = 3.2;
    } else {
      pillar.position.y = 44;
    }

    root.add(crate, ring, pillar);
    root.position.set(x, gy + (indoor ? 0.12 : 0.4), z);
    root.visible = !this.exploreMode || (alwaysGold && !this.commercialMode);
    this.group.add(root);

    return {
      group: root,
      crate,
      body,
      lid,
      strapL,
      strapR,
      latchF,
      latchB,
      ring,
      pillar,
      x,
      y: gy + (indoor ? 0.12 : 0.4),
      z,
      active: true,
      respawnTimer: 0,
      isJackpot,
      alwaysGold,
      isTempDrop,
      indoor,
    };
  }

  private getDefaultCrateCoords(): Array<{ x: number; z: number; y?: number; isJackpot: boolean; alwaysGold?: boolean; indoor: boolean }> {
    const out: Array<{ x: number; z: number; y?: number; isJackpot: boolean; alwaysGold?: boolean; indoor: boolean }> = [];
    const rollGold = () => Math.random() < this.goldCrateChance;

    // 1. Inside Military Base Command Bunkers (offset +3.5m right of the tactical desk)
    for (let i = 0; i < BATTLE_SECTORS.length; i++) {
      const def = BATTLE_SECTORS[i];
      const by = Math.max(WATER_LEVEL + 0.5, getSurfaceHeight(def.x, def.z)) + 0.48;
      // Always keep HQ starter crate green so players immediately see standard green vs rare gold
      out.push({
        x: def.x + 3.5,
        z: def.z,
        y: by,
        isJackpot: i === 0 ? false : rollGold(),
        indoor: true,
      });
    }

    // 2. Inside Enterable Buildings across the map (hangars, terminals, lobbies, cabins, houses, barns, domes)
    const allSpots = getBuildingCrateSpots();
    const byKind: Record<string, typeof allSpots> = {};
    for (const sp of allSpots) {
      if (!byKind[sp.kind]) byKind[sp.kind] = [];
      byKind[sp.kind].push(sp);
    }
    const maxPerKind: Record<string, number> = {
      hangar: 4,
      terminal: 2,
      lobby: 6,
      cabin: 6,
      house: 6,
      barn: 4,
      dome: 4,
    };
    for (const kind of Object.keys(maxPerKind)) {
      const list = byKind[kind];
      if (!list || list.length === 0) continue;
      const take = Math.min(maxPerKind[kind], list.length);
      const step = list.length / take;
      for (let k = 0; k < take; k++) {
        const sp = list[Math.floor(k * step)];
        out.push({
          x: sp.x,
          z: sp.z,
          y: sp.y,
          isJackpot: rollGold(),
          indoor: true,
        });
      }
    }

    // 3. One guaranteed Gold Supply Crate centered on each outer airport runway (Explore & Battle)
    for (let ai = 1; ai < AIRPORTS.length; ai++) {
      const ap = AIRPORTS[ai];
      out.push({
        x: ap.x,
        z: ap.z,
        isJackpot: true,
        alwaysGold: true,
        indoor: false,
      });
    }

    return out;
  }

  private initLootCrates(): void {
    const coords = this.getDefaultCrateCoords();
    for (const c of coords) {
      this.lootCrates.push(this.createLootCrateEntry(c.x, c.z, c.isJackpot, false, c.indoor, c.y, Boolean(c.alwaysGold)));
    }
  }

  private resetLootCrates(): void {
    for (const lc of this.lootCrates) {
      this.group.remove(lc.group);
    }
    this.lootCrates.length = 0;
    this.initLootCrates();
  }

  private dropCrateAt(x: number, z: number, isJackpot: boolean): void {
    const gy = Math.max(WATER_LEVEL, getSurfaceHeight(x, z));
    const existing = this.lootCrates.find((c) => c.isTempDrop && !c.active);
    if (existing) {
      existing.x = x;
      existing.z = z;
      existing.y = gy + 0.4;
      existing.active = true;
      existing.respawnTimer = 0;
      existing.group.position.set(x, existing.y, z);
      this.applyCrateRarityMaterials(existing, isJackpot);
      existing.group.visible = !this.exploreMode;
      return;
    }
    if (this.lootCrates.length < 56) {
      this.lootCrates.push(this.createLootCrateEntry(x, z, isJackpot, true, false));
    }
  }

  public healPlayerPercent(pct: number): number {
    if (this.playerHp <= 0 || this.playerHp >= this.playerMaxHp) return 0;
    const prev = this.playerHp;
    const amount = Math.max(1, Math.round(this.playerMaxHp * pct));
    this.playerHp = Math.min(this.playerMaxHp, this.playerHp + amount);
    const healed = Math.max(0, Math.round(this.playerHp - prev));
    if (healed > 0) {
      this.lastEvent = `Bandage applied! +${healed} HP`;
      this.lastEventTimer = 2.6;
    }
    return healed;
  }

  public applyTrafficHit(
    hitX: number,
    hitY: number,
    hitZ: number,
    dirX: number,
    dirZ: number,
    carSpeedMps: number,
    aircraftQuat: THREE.Quaternion,
    explodeCar: boolean
  ): { died: boolean; dmg: number } {
    if (this.playerHp <= 0 || this.battleResult !== null) {
      return { died: false, dmg: 0 };
    }
    let dmg = 0;
    if (this.mode === 'foot') {
      dmg = Math.round(THREE.MathUtils.clamp(22 + carSpeedMps * 1.1, 24, 52));
      this.footPos.x += dirX * 3.0;
      this.footPos.z += dirZ * 3.0;
      this.footVelY = Math.max(this.footVelY, 5.2);
      this.footGrounded = false;
    } else if (this.mode === 'car') {
      dmg = Math.round(THREE.MathUtils.clamp(10 + (carSpeedMps + Math.abs(this.carSpeed)) * 0.42, 12, 30));
      this.carSpeed *= 0.45;
    } else {
      dmg = Math.round(THREE.MathUtils.clamp(42 + carSpeedMps * 0.9, 44, 68));
    }

    this.playerHp = Math.max(0, this.playerHp - dmg);
    const pPos = this.mode === 'air' ? this.prevPlayerPos : this.mode === 'car' ? this.carPos : this.footPos;
    const worldAngle = Math.atan2(hitX - pPos.x, hitZ - pPos.z);
    this._tmpDir.set(0, 0, -1).applyQuaternion(aircraftQuat);
    const playerYaw =
      this.mode === 'air'
        ? Math.atan2(-this._tmpDir.x, -this._tmpDir.z)
        : this.mode === 'car'
          ? this.carYaw
          : this.footYaw;
    this.hitFromAngleDeg = ((THREE.MathUtils.radToDeg(worldAngle - playerYaw) % 360) + 360) % 360;
    this.hitFromTimer = 1.1;
    this.lastEvent = `Struck by city traffic! -${dmg} HP`;
    this.lastEventTimer = 2.6;

    if (explodeCar) {
      this._tmpVec.set(hitX, hitY, hitZ);
      this.spawnExplosion(this._tmpVec, this.mode === 'air' ? 1.25 : 0.95);
    }

    if (this.playerHp <= 0) {
      this.streakCount = 0;
      this.streakTimer = 0;
      this._tmpVec.set(hitX, hitY, hitZ);
      this.spawnExplosion(this._tmpVec, this.mode === 'air' ? 1.85 : 1.35);
      return { died: true, dmg };
    }
    return { died: false, dmg };
  }

  public refillAmmoPercent(pct: number): number {
    const prev = this.ammo;
    const amount = Math.max(1, Math.round(this.maxAmmo * pct));
    this.ammo = Math.min(this.maxAmmo, this.ammo + amount);
    if (pct >= 0.99) this.missileCooldown = 0;
    return Math.max(0, this.ammo - prev);
  }

  public refillFuelPercent(pct: number): number {
    const amount = Math.max(1, Math.round(100 * pct));
    const prevPlane = this.planeFuel;
    const prevTank = this.tankFuel;
    this.planeFuel = Math.min(100, this.planeFuel + amount);
    this.tankFuel = Math.min(100, this.tankFuel + amount);
    const planeGain = Math.round(this.planeFuel - prevPlane);
    const tankGain = Math.round(this.tankFuel - prevTank);
    return Math.max(planeGain, tankGain);
  }

  public consumePlaneFuel(
    dt: number,
    actualThrust: number,
    onGround: boolean,
    x: number,
    z: number
  ): boolean {
    if (this.exploreMode && !this.commercialMode) {
      this.planeFuel = 100;
      return false;
    }
    const clampedDt = Math.min(dt, 0.05);
    if (onGround) {
      if (this.commercialMode) {
        const stationName = this.isOnCommercialFuelStation(x, z);
        if (stationName) {
          if (this.planeFuel < 100) {
            this.planeFuel = Math.min(100, this.planeFuel + 28 * clampedDt);
            const pct = Math.round(this.planeFuel);
            this.lastEvent =
              pct >= 100
                ? `FUEL STATION (${stationName}) · 100% Full — Ready for takeoff!`
                : `FUEL STATION (${stationName}) · Refueling ${pct}%…`;
            this.lastEventTimer = 1.4;
          }
          return false;
        }
      }
      if (this.isInAlliedBaseOrAirport(x, z)) {
        if (this.planeFuel < 100) {
          this.planeFuel = Math.min(100, this.planeFuel + 22 * clampedDt);
        }
        return false;
      }
    }
    if (actualThrust > 0.02 && this.planeFuel > 0) {
      const burn = (0.08 + actualThrust * 0.56) * clampedDt;
      this.planeFuel = Math.max(0, this.planeFuel - burn);
      if (this.planeFuel <= 0) {
        this.lastEvent = 'OUT OF FUEL! Glide to land or press 3 to parachute!';
        this.lastEventTimer = 4.2;
      }
    }
    return this.planeFuel <= 0;
  }

  public setLoadout(weapon: WeaponDef, vehicle: VehicleDef, plane: PlaneDef, duty: DutyDef): void {
    const prevVehicleId = this.eqVehicle.id;
    this.eqWeapon = weapon;
    this.eqVehicle = vehicle;
    this.eqPlane = plane;
    this.eqDuty = duty;
    if (vehicle.id !== prevVehicleId) {
      const prevVis = this.carRig.root.visible;
      const prevPos = this.carRig.root.position.clone();
      const prevRot = this.carRig.root.rotation.clone();
      const prevTurretRotY = this.carRig.turretPivot.rotation.y;
      this.group.remove(this.carRig.root);
      this.carRig.dispose();
      this.carRig = buildArmoredCarModel('ally', true, {
        chassisStyle: vehicle.chassisStyle,
        paintHex: vehicle.paintHex,
        secondaryHex: vehicle.secondaryHex,
        accentHex: vehicle.accentHex,
      });
      this.carRig.root.position.copy(prevPos);
      this.carRig.root.rotation.copy(prevRot);
      this.carRig.turretPivot.rotation.y = prevTurretRotY;
      this.carRig.root.visible = prevVis;
      this.group.add(this.carRig.root);
    }
    this.refreshGearStats(false);
    this.ammo = this.maxAmmo;
  }

  public triggerReload(): void {
    if (this.ammo < this.maxAmmo && !this.reloading) {
      this.reloading = true;
      this.reloadTimer = 0;
    }
  }

  public setCampaignBases(count: number): void {
    this.totalCampaignBases = Math.max(0, count);
    this.refreshGearStats(false);
  }

  private getHeldBasesCount(): number {
    let held = 0;
    for (const sm of this.sectorMeshes) {
      if (sm.state.owner === 'ally') held++;
    }
    return held;
  }

  private refreshGearStats(healBonus: boolean): void {
    const prevTier = this.currentGear.tier;
    const prevMaxHp = this.playerMaxHp;
    const prevRatio = prevMaxHp > 0 ? Math.max(0, Math.min(1, this.playerHp / prevMaxHp)) : 1;
    this.currentGear = computeGearStats(this.getHeldBasesCount(), this.totalCampaignBases);
    const modeHp =
      this.mode === 'car'
        ? 160 + this.eqVehicle.hpBonus
        : this.mode === 'air'
          ? 120 + this.eqPlane.hpBonus
          : 100;
    const modeAmmo =
      this.mode === 'car'
        ? 48
        : this.mode === 'air'
          ? 80
          : this.eqWeapon.magSize;
    if (this.onlineBattleMode) {
      this.playerMaxHp = Math.max(60, modeHp + this.eqDuty.hpBonus);
      this.maxAmmo = modeAmmo;
      if (this.playerHp > this.playerMaxHp) this.playerHp = this.playerMaxHp;
      if (this.ammo > this.maxAmmo) this.ammo = this.maxAmmo;
      return;
    }
    this.playerMaxHp = Math.max(60, modeHp + this.currentGear.maxHpBonus + this.armory.maxHpBonus + this.eqDuty.hpBonus);
    this.maxAmmo = modeAmmo + this.currentGear.ammoBonus;
    if (this.currentGear.tier > prevTier) {
      this.ammo = this.maxAmmo;
      this.playerHp = this.playerMaxHp;
    } else if (healBonus && this.playerMaxHp > prevMaxHp) {
      this.playerHp = Math.min(this.playerMaxHp, this.playerHp + (this.playerMaxHp - prevMaxHp));
    } else if (this.playerMaxHp !== prevMaxHp) {
      this.playerHp =
        this.playerHp <= 0
          ? 0
          : Math.max(1, Math.min(this.playerMaxHp, prevRatio * this.playerMaxHp));
    }
  }

  private disposeRigObject(obj: THREE.Object3D): void {
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          for (const m of child.material) m.dispose();
        } else {
          child.material.dispose();
        }
      }
    });
  }

  private rebuildEnemyUnitModels(continent: ContinentDef): void {
    const ai = continent.aiProfile;
    const el = continent.enemyLoadout;
    const enemyPlane = PLANE_CATALOG.find((p) => p.id === el.planeId) || PLANE_CATALOG[0];
    const enemyVehicle = VEHICLE_CATALOG.find((v) => v.id === el.vehicleId) || VEHICLE_CATALOG[0];
    const enemyWeapon = WEAPON_CATALOG.find((w) => w.id === el.weaponId) || WEAPON_CATALOG[0];

    const suitHex = ai.tier >= 6 ? 0x1e2430 : ai.tier >= 4 ? 0x4b3b34 : 0x5c2e2e;
    const glowHex = ai.tier >= 6 ? 0xfbbf24 : 0xef4444;

    for (const u of this.units) {
      if (u.faction !== 'enemy') continue;
      if (u.kind === 'jet' && u.jetRig) {
        this.group.remove(u.jetRig.root);
        this.disposeRigObject(u.jetRig.root);
        const rig = buildCombatJetModel('enemy', {
          hullHex: enemyPlane.hullHex,
          secondaryHex: enemyPlane.secondaryHex,
          glowHex: enemyPlane.liveryHex,
          wingSpan: 5.0 + ai.tier * 0.25,
          twinTail: ai.tier >= 2,
          stealthChine: ai.tier >= 6,
        });
        if (u.isBoss) {
          rig.root.scale.setScalar(1.52);
          const crown = new THREE.Mesh(
            new THREE.OctahedronGeometry(2.1, 0),
            new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
          );
          crown.position.set(0, 4.2, 0);
          rig.root.add(crown);
        }
        rig.root.position.copy(u.position);
        rig.root.visible = !this.exploreMode && u.alive;
        u.jetRig = rig;
        this.group.add(rig.root);
      } else if (u.kind === 'car' && u.carRig) {
        this.group.remove(u.carRig.root);
        this.disposeRigObject(u.carRig.root);
        const rig = buildArmoredCarModel('enemy', false, {
          chassisStyle: enemyVehicle.chassisStyle,
          paintHex: enemyVehicle.paintHex,
          secondaryHex: enemyVehicle.secondaryHex,
          accentHex: enemyVehicle.accentHex,
        });
        rig.root.position.copy(u.position);
        rig.root.visible = !this.exploreMode && u.alive;
        u.carRig = rig;
        this.group.add(rig.root);
      } else if (u.kind === 'soldier' && u.soldierRig) {
        this.group.remove(u.soldierRig.root);
        this.disposeRigObject(u.soldierRig.root);
        const rig = buildSoldierModel('enemy', false, {
          suitHex,
          gearHex: enemyVehicle.secondaryHex,
          accentHex: enemyWeapon.accentHex,
          glowHex,
          gunHex: enemyWeapon.bodyHex,
        });
        rig.root.position.copy(u.position);
        rig.root.visible = !this.exploreMode && u.alive;
        u.soldierRig = rig;
        this.group.add(rig.root);
      }
    }
  }

  public exportState(): SavedContinentProgress {
    return {
      sectors: this.sectorMeshes.map((sm) => ({
        id: sm.state.id,
        owner: sm.state.owner,
        progress: sm.state.progress,
        garrisonAlive: sm.state.garrisonAlive,
        garrisonMax: sm.state.garrisonMax,
        raidAirDone: sm.raidAirDone,
        raidCarDone: sm.raidCarDone,
        raidFootDone: sm.raidFootDone,
      })),
      kills: this.kills,
      battleResult: this.battleResult,
      bossDefeated: this.bossDefeated,
    };
  }

  public applySavedState(saved: SavedContinentProgress): void {
    const byId = new Map(saved.sectors.map((s) => [s.id, s]));
    let allyBases = 0;
    for (let i = 0; i < this.sectorMeshes.length; i++) {
      const sm = this.sectorMeshes[i];
      const rec = byId.get(sm.state.id);
      if (rec) {
        if (i === 0) {
          sm.state.owner = 'ally';
          sm.state.progress = 1;
          sm.state.garrisonAlive = 0;
        } else {
          sm.state.owner = rec.owner === 'ally' ? 'ally' : rec.owner === 'neutral' ? 'neutral' : 'enemy';
          sm.state.progress = sm.state.owner === 'ally' ? 1 : THREE.MathUtils.clamp(rec.progress, -1, 0.97);
          sm.state.garrisonMax = Math.max(sm.state.garrisonMax, Math.max(0, Math.round(rec.garrisonMax)));
          sm.state.garrisonAlive =
            sm.state.owner === 'ally'
              ? 0
              : Math.min(sm.state.garrisonMax, Math.max(0, Math.round(rec.garrisonAlive)));
        }
        sm.raidAirDone = Boolean(rec.raidAirDone);
        sm.raidCarDone = Boolean(rec.raidCarDone);
        sm.raidFootDone = Boolean(rec.raidFootDone);
        sm.baseRig.setOwnerVisual(sm.state.owner);
        const col =
          sm.state.owner === 'ally'
            ? 0x38bdf8
            : sm.state.garrisonAlive <= 0
              ? 0xfbbf24
              : BATTLE_SECTORS[i].tier >= 4
                ? 0xdc2626
                : 0xef4444;
        (sm.pillar.material as THREE.MeshBasicMaterial).color.setHex(col);
        (sm.ring.material as THREE.MeshBasicMaterial).color.setHex(col);
      }
      if (sm.state.owner === 'ally') allyBases++;
    }
    this.allyScore = allyBases;
    this.enemyScore = Math.max(0, TOTAL_BASES - allyBases);
    this.kills = Math.max(0, Math.round(saved.kills || 0));
    this.bossDefeated = Boolean(saved.bossDefeated || saved.battleResult === 'victory');
    this.battleResult =
      this.enemyScore <= 0 && this.bossDefeated
        ? 'victory'
        : saved.battleResult === 'victory' || saved.battleResult === 'defeat'
          ? saved.battleResult
          : null;
  }

  public restoreVitals(hpRatio: number, ammo: number): void {
    const safeRatio = THREE.MathUtils.clamp(hpRatio, 0.05, 1);
    this.playerHp = Math.max(1, Math.round(this.playerMaxHp * safeRatio));
    this.ammo = Math.max(0, Math.min(this.maxAmmo, Math.round(ammo)));
    this.reloading = false;
  }

  public restoreGroundPose(x: number, z: number, yaw: number, mode: PlayMode): void {
    this.resetGroundPositionsNear(x, z, yaw);
    if (mode === 'car') {
      this.carYaw = yaw;
      this.carRig.root.rotation.y = yaw;
    } else if (mode === 'foot') {
      this.footYaw = yaw;
      this.footRig.root.rotation.y = yaw;
    }
  }

  private regroundBasesToTerrain(): void {
    clearColliderGroup('base');
    for (let i = 0; i < this.sectorMeshes.length; i++) {
      const sm = this.sectorMeshes[i];
      const def = BATTLE_SECTORS[i];
      const groundY = Math.max(WATER_LEVEL, getSurfaceHeight(def.x, def.z));
      const pillarHeight = i === 0 ? 220 : 185 + def.tier * 46;
      sm.pillar.position.set(def.x, groundY + pillarHeight * 0.5, def.z);
      const captureRect = BASE_CAPTURE_RECTS[i];
      sm.ring.geometry.dispose();
      sm.ring.geometry = buildRectBorderGeometry(captureRect, 7.5);
      sm.ring.position.set(def.x, groundY + 2.4, def.z);
      sm.ring.rotation.y = (-captureRect.headingDeg * Math.PI) / 180;
      this.group.remove(sm.baseRig.group);
      this.group.remove(sm.baseRig.runwayGroup);
      sm.baseRig.dispose();
      const newRig = buildMilitaryBase(def.x, def.z, sm.state.owner, def.tier, i, {
        headingDeg: def.runwayHeadingDeg,
        length: def.runwayLength,
        width: def.runwayWidth,
        offsetX: def.runwayOffsetX,
        isIsland: def.isIsland,
      });
      const isOuterRunway = Boolean(def.isIsland || def.tier >= 4);
      const hideForBaseRace = this.onlineBattleMode && i === 0;
      sm.pillar.visible = !this.exploreMode && !hideForBaseRace;
      sm.ring.visible = !this.exploreMode && !hideForBaseRace;
      newRig.group.visible = !this.exploreMode && !hideForBaseRace;
      newRig.runwayGroup.visible = (!this.exploreMode || isOuterRunway) && !hideForBaseRace;
      if (sm.fuelGroup) {
        if (isOuterRunway) {
          const apRotY = (-def.runwayHeadingDeg * Math.PI) / 180;
          const rwx = def.x + Math.cos(apRotY) * def.runwayOffsetX;
          const rwz = def.z - Math.sin(apRotY) * def.runwayOffsetX;
          const rwy = Math.max(WATER_LEVEL, getSurfaceHeight(rwx, rwz));
          sm.fuelGroup.position.set(rwx, rwy, rwz);
          sm.fuelGroup.rotation.y = apRotY;
        }
        sm.fuelGroup.visible = this.commercialMode && isOuterRunway && !hideForBaseRace;
      }
      sm.baseRig = newRig;
      this.group.add(newRig.group);
      this.group.add(newRig.runwayGroup);
    }
  }

  public startContinentBattle(continent: ContinentDef, saved?: SavedContinentProgress | null): void {
    if (this.endlessMode) {
      this.endlessMode = false;
      this.clearEndlessUnits();
      this.clearEndlessAirportBases();
      this.endlessWave30Ready = false;
      this.endlessWave30OfferedForContinent = false;
      this.endlessWave30EventQueued = false;
      this.endlessClearedEventWave = null;
      this.endlessBetweenWaveTimer = 0;
    }
    const tierDmgScale = 1 + (this.warTier - 1) * 0.14;
    const ai = continent.aiProfile;
    const el = continent.enemyLoadout;
    this.activeContinent = continent;
    this.activeAIProfile = ai;
    this.allyMaxScore = this.onlineBattleMode ? ENEMY_BASE_COUNT : TOTAL_BASES;
    this.enemyMaxScore = ENEMY_BASE_COUNT;
    this.allyScore = this.onlineBattleMode ? 0 : 1;
    this.enemyScore = ENEMY_BASE_COUNT;
    this.enemyDamageMult = ai.damageMult * tierDmgScale;
    this.hasPrevPlayerPos = false;
    this.playerVel.set(0, 0, 0);
    this.kills = 0;
    this.streakCount = 0;
    this.streakTimer = 0;
    this.comboLabel = null;
    this.comboLabelTimer = 0;
    this.battleResult = null;
    this.bossDefeated = false;
    this.allBasesAceWarned = false;
    this.missileCooldown = 0;
    this.reloading = false;
    this.killFeed = [];
    this.hitCallout = null;
    this.hitCalloutTimer = 0;

    for (let i = 0; i < this.sectorMeshes.length; i++) {
      const sm = this.sectorMeshes[i];
      const def = BATTLE_SECTORS[i];
      sm.state.x = def.x;
      sm.state.z = def.z;
      sm.state.name = i === 0 ? `${continent.name.split(' ')[0]} HQ` : def.name;
      sm.state.tierLabel = def.tierLabel;
      sm.state.reward = i === 0 ? BASE_REWARD_LABELS[0] : `${def.tierLabel} · +${def.rewardCredits} CR`;
      sm.state.isIsland = def.isIsland;
      sm.state.runwayHeadingDeg = def.runwayHeadingDeg;
      sm.state.runwayLength = def.runwayLength;
      sm.state.runwayWidth = def.runwayWidth;
      sm.state.runwayOffsetX = def.runwayOffsetX;
      const hideForBaseRace = this.onlineBattleMode && i === 0;
      sm.state.owner = i === 0 ? (this.onlineBattleMode ? 'neutral' : 'ally') : 'enemy';
      sm.state.progress = i === 0 ? (this.onlineBattleMode ? 0 : 1) : -1;
      sm.state.garrisonAlive = i === 0 ? 0 : Math.min(def.garrisonMax + Math.floor((this.warTier - 1) * 1.5), 14);
      sm.state.garrisonMax = sm.state.garrisonAlive;
      sm.raidAirDone = false;
      sm.raidCarDone = false;
      sm.raidFootDone = false;
      sm.pillar.visible = !this.exploreMode && !hideForBaseRace;
      sm.ring.visible = !this.exploreMode && !hideForBaseRace;
    }

    if (saved && Array.isArray(saved.sectors) && saved.sectors.length > 0) {
      this.applySavedState(saved);
    }
    this.regroundBasesToTerrain();

    this.lastEvent = this.exploreMode
      ? `Exploring ${continent.name} — Press L to Land or N for next landmark`
      : saved && this.allyScore > 1
        ? `Resumed ${continent.name} (${this.allyScore}/${TOTAL_BASES} bases secured) · ${ai.label}`
        : `${continent.name} (${ai.label}) · ${el.planeName}, ${el.vehicleName}, ${el.weaponName}`;
    this.lastEventTimer = 5.2;

    this.refreshGearStats(false);
    this.playerHp = this.playerMaxHp;
    this.ammo = this.maxAmmo;
    this.planeFuel = 100;
    this.tankFuel = 100;
    this.resetLootCrates();

    for (const p of this.projectiles) this.group.remove(p.mesh);
    this.projectiles.length = 0;
    this.rebuildEnemyUnitModels(continent);
    for (const u of this.units) {
      if (u.isBoss && u.faction === 'enemy' && this.bossDefeated) {
        u.alive = false;
        u.hp = 0;
        u.respawnTimer = 999999;
        const obj = u.jetRig?.root || u.carRig?.root || u.soldierRig?.root;
        if (obj) obj.visible = false;
      } else {
        this.respawnUnit(u);
      }
    }
    this.resetParkedAndChuteState();
    this.resetGroundPositionsNear(BATTLE_SECTORS[0].x, BATTLE_SECTORS[0].z + 58, 0);
  }

  public resetBattle(): void {
    this.allyScore = 1;
    this.enemyScore = ENEMY_BASE_COUNT;
    this.kills = 0;
    this.streakCount = 0;
    this.streakTimer = 0;
    this.comboLabel = null;
    this.comboLabelTimer = 0;
    this.battleResult = null;
    this.bossDefeated = false;
    this.allBasesAceWarned = false;
    this.playerHp = this.playerMaxHp;
    this.ammo = this.maxAmmo;
    this.planeFuel = 100;
    this.tankFuel = 100;
    this.missileCooldown = 0;
    this.flareCooldown = 0;
    this.hitFromAngleDeg = null;
    this.hitFromTimer = 0;
    this.hitKillFlash = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.reloading = false;
    this.killFeed = [];
    this.hitCallout = null;
    this.hitCalloutTimer = 0;
    this.lastEvent = `Battle reset — Capture all 15 bases & defeat ${getBossAceProfile(this.activeContinent.id).callsign}!`;
    this.lastEventTimer = 3.2;

    for (let i = 0; i < this.sectorMeshes.length; i++) {
      const sm = this.sectorMeshes[i];
      const def = BATTLE_SECTORS[i];
      sm.state.owner = i === 0 ? 'ally' : 'enemy';
      sm.state.progress = i === 0 ? 1 : -1;
      sm.state.garrisonAlive = i === 0 ? 0 : def.garrisonMax;
      sm.state.garrisonMax = sm.state.garrisonAlive;
      sm.raidAirDone = false;
      sm.raidCarDone = false;
      sm.raidFootDone = false;
      sm.baseRig.setOwnerVisual(sm.state.owner);
    }

    this.resetLootCrates();
    for (const p of this.projectiles) this.group.remove(p.mesh);
    this.projectiles.length = 0;
    for (const u of this.units) this.respawnUnit(u);
    this.resetParkedAndChuteState();
    this.resetGroundPositionsNear(BATTLE_SECTORS[0].x, BATTLE_SECTORS[0].z + 58, 0);
  }

  private respawnUnit(u: AIUnit): void {
    let targetIdx = 0;
    if (u.faction === 'enemy') {
      const nearest = this.getNearestEnemyBaseIdx(this.carPos.x, this.carPos.z);
      if (u.isBoss) {
        // Boss Ace patrols the furthest remaining enemy fortress
        let farIdx = -1;
        for (let i = this.sectorMeshes.length - 1; i >= 1; i--) {
          if (this.sectorMeshes[i].state.owner !== 'ally') {
            farIdx = i;
            break;
          }
        }
        targetIdx = farIdx >= 0 ? farIdx : BATTLE_SECTORS.length - 1;
      } else {
        targetIdx = nearest >= 0 ? nearest : 1 + Math.floor(Math.random() * ENEMY_BASE_COUNT);
      }
    }
    u.targetSectorIdx = targetIdx;
    const base = BATTLE_SECTORS[targetIdx];
    const angle = Math.random() * Math.PI * 2;
    const rad = u.kind === 'jet' ? 220 + Math.random() * 480 : 62 + Math.random() * 92;
    let x = base.x + Math.cos(angle) * rad;
    let z = base.z + Math.sin(angle) * rad;
    let groundY = Math.max(WATER_LEVEL, getSurfaceHeight(x, z));

    if (u.kind !== 'jet') {
      const col = resolveGroundCollision(x, groundY, z, 3.0, 3.0, false);
      x = col.x;
      z = col.z;
      groundY = Math.max(WATER_LEVEL, getSurfaceHeight(x, z));
    }

    u.position.set(
      x,
      u.kind === 'jet' ? groundY + (u.isBoss ? 340 : 250 + Math.random() * 160) : groundY,
      z
    );
    const baseTier = u.faction === 'enemy' ? base.tier : 0;
    const tierHpMult =
      u.faction === 'enemy'
        ? (1 + (this.warTier - 1) * 0.16) * (1 + baseTier * 0.18) * this.activeAIProfile.hpMult
        : 1;
    const baseHp = u.kind === 'jet' ? (u.isBoss ? 255 : 85) : u.kind === 'car' ? 108 : 42;
    u.maxHp = Math.round(baseHp * tierHpMult);
    u.hp = u.maxHp;
    u.alive = true;
    u.respawnTimer = 0;
    const obj = u.jetRig?.root || u.carRig?.root || u.soldierRig?.root;
    if (obj) {
      obj.visible = !this.exploreMode;
      obj.rotation.set(0, u.yaw, 0);
    }
    if (u.kind === 'soldier' && u.soldierRig) {
      u.soldierRig.setDowned?.(false);
    }
  }

  public resetGroundPositionsNear(x: number, z: number, headingRad: number): void {
    let sx = x;
    let sz = z;
    if (getSurfaceHeight(sx, sz) < WATER_LEVEL + 3) {
      sx = BATTLE_SECTORS[0].x;
      sz = BATTLE_SECTORS[0].z + 58;
    }
    const gy = Math.max(WATER_LEVEL, getSurfaceHeight(sx, sz));
    const carCol = resolveGroundCollision(sx, gy, sz, 3.2, 3.2, this.exploreMode);
    this.carPos.set(carCol.x, Math.max(WATER_LEVEL, getSurfaceHeight(carCol.x, carCol.z)), carCol.z);
    this.carVel.set(0, 0, 0);
    this.carYaw = headingRad;
    this.carSpeed = 0;

    const footCol = resolveGroundCollision(carCol.x + 8, gy, carCol.z + 5, 0.9, 1.9, this.exploreMode);
    this.footPos.set(footCol.x, Math.max(WATER_LEVEL, getSurfaceHeight(footCol.x, footCol.z)), footCol.z);
    this.footVelY = 0;
    this.footYaw = headingRad;
    this.footGrounded = true;
    this.footSpeed = 0;
  }

  private syncParkedColliders(): void {
    clearColliderGroup('parked');
    if (this.hasParkedCar && this.mode !== 'car') {
      addBoxCollider(
        'parked',
        this.carPos.x,
        this.carPos.z,
        this.carPos.y - 0.8,
        this.carPos.y + 3.1,
        3.9,
        6.8,
        this.carYaw,
        'Parked Tank'
      );
    }
    if (this.hasParkedPlane && this.mode !== 'air') {
      const v = this.eqPlane.visualId;
      const isHeavyAirliner = v === 'horizon_737' || v === 'a350_turkish' || v === 'ac130_spectre';
      const isB2 = v === 'b2_spirit';
      const py = this.parkedPlanePos.y;
      const sinY = Math.sin(this.parkedPlaneYaw);
      const cosY = Math.cos(this.parkedPlaneYaw);
      const addPlaneBox = (localZ: number, width: number, depth: number, minOffY: number, maxOffY: number) => {
        const wx = this.parkedPlanePos.x + localZ * sinY;
        const wz = this.parkedPlanePos.z + localZ * cosY;
        addBoxCollider('parked', wx, wz, py + minOffY, py + maxOffY, width, depth, this.parkedPlaneYaw, 'Parked Plane');
      };
      if (isHeavyAirliner) {
        addPlaneBox(-0.3, 3.6, 29.0, -3.2, 5.4);
        addPlaneBox(1.8, v === 'a350_turkish' ? 32.0 : 29.5, 6.2, -2.8, 2.4);
        addPlaneBox(12.2, 12.2, 3.2, -2.8, 3.2);
      } else if (isB2) {
        addPlaneBox(0.5, 24.0, 9.5, -2.4, 3.0);
      } else {
        addPlaneBox(0, 2.8, 15.0, -2.4, 3.6);
        addPlaneBox(1.2, 12.2, 4.4, -2.4, 2.2);
      }
    }
  }

  public resetParkedAndChuteState(): void {
    this.isParachuting = false;
    this.parachuteRig.visible = false;
    this.parachuteCanopy.rotation.set(0, 0, 0);
    this.hasParkedPlane = false;
    this.hasParkedCar = false;
    this.hasLastAirPos = false;
    this.syncParkedColliders();
  }

  public parkPlaneAt(pos: THREE.Vector3, yaw: number): void {
    this.hasParkedPlane = true;
    this.parkedPlanePos.copy(pos);
    this.parkedPlaneYaw = yaw;
    this.syncParkedColliders();
  }

  public clearParkedPlane(): void {
    if (!this.hasParkedPlane) return;
    this.hasParkedPlane = false;
    this.syncParkedColliders();
  }

  public clearParkedCar(): void {
    if (!this.hasParkedCar) return;
    this.hasParkedCar = false;
    this.carRig.root.visible = false;
    this.syncParkedColliders();
  }

  public isOnCommercialFuelStation(x: number, z: number): string | null {
    for (let i = 0; i < BATTLE_SECTORS.length; i++) {
      const def = BATTLE_SECTORS[i];
      if (!def.isIsland && def.tier < 4) continue;
      const rad = (def.runwayHeadingDeg * Math.PI) / 180;
      const dx = x - def.x;
      const dz = z - def.z;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const localX = dx * cos + dz * sin;
      const localZ = -dx * sin + dz * cos;
      if (
        Math.abs(localX - def.runwayOffsetX) <= def.runwayWidth * 0.5 + 95 &&
        Math.abs(localZ) <= def.runwayLength * 0.5 + 125
      ) {
        return this.sectorMeshes[i]?.state.name || def.name;
      }
    }
    return null;
  }

  public isInAlliedBaseOrAirport(x: number, z: number): boolean {
    if (this.endlessMode && this.endlessAirportBases.length > 0) {
      for (const eb of this.endlessAirportBases) {
        if (Math.hypot(x - eb.state.x, z - eb.state.z) <= eb.radius + 45) {
          return true;
        }
      }
      return isNearAnyAirport(x, z, 340);
    }
    if (isNearAnyAirport(x, z, 280)) return true;
    for (let i = 0; i < this.sectorMeshes.length; i++) {
      const sm = this.sectorMeshes[i];
      if (sm.state.owner !== 'ally') continue;
      const def = BATTLE_SECTORS[i];
      if (Math.hypot(x - def.x, z - def.z) <= Math.max(165, def.radius + 25)) {
        return true;
      }
    }
    return false;
  }

  public tryRequestModeSwitch(
    nextMode: PlayMode,
    aircraftPos: THREE.Vector3,
    aircraftQuat: THREE.Quaternion,
    aircraftOnGround: boolean
  ): ModeSwitchResult {
    if (nextMode === this.mode) return { allowed: true };

    this._tmpDir.set(0, 0, -1).applyQuaternion(aircraftQuat);
    const airYaw = Math.atan2(-this._tmpDir.x, -this._tmpDir.z);
    const groundAtPlane = Math.max(WATER_LEVEL, getSurfaceHeight(aircraftPos.x, aircraftPos.z));
    const agl = aircraftPos.y - groundAtPlane;
    const planeIsLanded = aircraftOnGround || agl <= 14;

    if (nextMode === 'foot') {
      if (this.mode === 'air') {
        if (!planeIsLanded) {
          // Bail out mid-air with parachute; plane is abandoned/lost
          this.mode = 'foot';
          this.isParachuting = true;
          this.parachuteRig.visible = true;
          this.parachuteCanopy.rotation.set(0, 0, 0);
          this.hasParkedPlane = false;
          this.footPos.set(aircraftPos.x, Math.max(groundAtPlane + 5, aircraftPos.y - 2.2), aircraftPos.z);
          this.footVelY = -4.2;
          this.footYaw = airYaw;
          this.footGrounded = false;
          this.footSpeed = 0;
          this.refreshGearStats(false);
          this.ammo = this.maxAmmo;
          this.carRig.root.visible = this.hasParkedCar;
          this.footRig.root.position.copy(this.footPos);
          this.footRig.root.rotation.y = this.footYaw;
          this.footRig.root.visible = true;
          this.syncParkedColliders();
          const msg = this.exploreMode
            ? 'Chute deployed! Steer with WASD / stick.'
            : 'Chute deployed! Steer down · Get a new plane at any allied base.';
          this.lastEvent = msg;
          this.lastEventTimer = 4.2;
          return { allowed: true, parachuted: true, message: msg };
        }

        // Landed plane exit: park plane visibly right where it landed (clear of wings/engines)
        this.hasParkedPlane = true;
        this.parkedPlanePos.copy(aircraftPos);
        this.parkedPlaneYaw = airYaw;
        this.mode = 'foot';
        this.isParachuting = false;
        this.parachuteRig.visible = false;
        const v = this.eqPlane.visualId;
        const isHeavy = v === 'horizon_737' || v === 'a350_turkish' || v === 'ac130_spectre';
        const fwdOff = isHeavy ? 7.5 : 0;
        const sideDist = isHeavy ? 6.5 : 11;
        const sideX = Math.cos(airYaw) * sideDist - Math.sin(airYaw) * fwdOff;
        const sideZ = -Math.sin(airYaw) * sideDist - Math.cos(airYaw) * fwdOff;
        const fx = THREE.MathUtils.clamp(aircraftPos.x + sideX, -6400, 6400);
        const fz = THREE.MathUtils.clamp(aircraftPos.z + sideZ, -6400, 6400);
        this.syncParkedColliders();
        const fCol = resolveGroundCollision(fx, groundAtPlane, fz, 0.9, 1.9, this.exploreMode);
        const exitFloorY =
          fCol.topY > -Infinity
            ? Math.max(WATER_LEVEL + 0.1, getSurfaceHeight(fCol.x, fCol.z), fCol.topY)
            : Math.max(WATER_LEVEL + 0.1, getSolidSurfaceHeight(fCol.x, fCol.z, this.exploreMode));
        this.footPos.set(fCol.x, exitFloorY, fCol.z);
        this.footVelY = 0;
        this.footYaw = airYaw;
        this.footGrounded = true;
        this.footSpeed = 0;
        this.refreshGearStats(false);
        this.ammo = this.maxAmmo;
        this.carRig.root.visible = this.hasParkedCar;
        this.footRig.root.visible = false;
        const msg = 'Exited plane — walk back and press 1 to board it again.';
        this.lastEvent = msg;
        this.lastEventTimer = 3.8;
        return { allowed: true, message: msg };
      }

      // Leaving tank on foot: park tank visibly right where it is
      this.hasParkedCar = true;
      this.mode = 'foot';
      this.isParachuting = false;
      this.parachuteRig.visible = false;
      const sideX = Math.cos(this.carYaw) * 6.5;
      const sideZ = -Math.sin(this.carYaw) * 6.5;
      const fx = THREE.MathUtils.clamp(this.carPos.x + sideX, -6400, 6400);
      const fz = THREE.MathUtils.clamp(this.carPos.z + sideZ, -6400, 6400);
      const gy = Math.max(WATER_LEVEL + 0.1, getSolidSurfaceHeight(fx, fz, this.exploreMode));
      this.syncParkedColliders();
      const fCol = resolveGroundCollision(fx, gy, fz, 0.9, 1.9, this.exploreMode);
      const exitTankY =
        fCol.topY > -Infinity
          ? Math.max(WATER_LEVEL + 0.1, getSurfaceHeight(fCol.x, fCol.z), fCol.topY)
          : Math.max(WATER_LEVEL + 0.1, getSolidSurfaceHeight(fCol.x, fCol.z, this.exploreMode));
      this.footPos.set(fCol.x, exitTankY, fCol.z);
      this.footVelY = 0;
      this.footYaw = this.carYaw;
      this.footGrounded = true;
      this.footSpeed = 0;
      this.refreshGearStats(false);
      this.ammo = this.maxAmmo;
      this.carRig.root.visible = true;
      this.carRig.root.position.copy(this.carPos);
      this.footRig.root.visible = false;
      const msg = 'Exited tank — walk back and press 2 to re-enter.';
      this.lastEvent = msg;
      this.lastEventTimer = 3.2;
      return { allowed: true, message: msg };
    }

    if (nextMode === 'car') {
      let boardedParkedTank = false;
      if (this.mode === 'foot') {
        const nearParkedTank =
          this.hasParkedCar &&
          Math.hypot(this.footPos.x - this.carPos.x, this.footPos.z - this.carPos.z) <= 28;
        const atBase = this.isInAlliedBaseOrAirport(this.footPos.x, this.footPos.z);
        if (!this.exploreMode && !nearParkedTank && !atBase) {
          const msg = 'Get your tank at an allied base or airport!';
          this.lastEvent = msg;
          this.lastEventTimer = 3.4;
          return { allowed: false, message: msg };
        }
        if (nearParkedTank) {
          boardedParkedTank = true;
        } else {
          this.resetGroundPositionsNear(this.footPos.x, this.footPos.z, this.footYaw);
        }
      } else if (this.mode === 'air') {
        const atBase = this.isInAlliedBaseOrAirport(aircraftPos.x, aircraftPos.z);
        if (!this.exploreMode && (!planeIsLanded || !atBase)) {
          const msg = 'Land at an allied base or airport to get your tank!';
          this.lastEvent = msg;
          this.lastEventTimer = 3.6;
          return { allowed: false, message: msg };
        }
        if (planeIsLanded) {
          this.hasParkedPlane = true;
          this.parkedPlanePos.copy(aircraftPos);
          this.parkedPlaneYaw = airYaw;
        } else {
          this.hasParkedPlane = false;
        }
        const v = this.eqPlane.visualId;
        const isHeavy = v === 'horizon_737' || v === 'a350_turkish' || v === 'ac130_spectre';
        const isB2 = v === 'b2_spirit';
        const fwdOff = isHeavy ? 12.5 : 0;
        const sideOff = isHeavy ? 26 : isB2 ? 20 : 18;
        this.mode = 'car';
        this.syncParkedColliders();
        this.resetGroundPositionsNear(
          aircraftPos.x + Math.cos(airYaw) * sideOff - Math.sin(airYaw) * fwdOff,
          aircraftPos.z - Math.sin(airYaw) * sideOff - Math.cos(airYaw) * fwdOff,
          airYaw
        );
      }

      this.mode = 'car';
      this.isParachuting = false;
      this.parachuteRig.visible = false;
      this.hasParkedCar = true;
      this.syncParkedColliders();
      this.refreshGearStats(false);
      this.ammo = this.maxAmmo;
      if (!boardedParkedTank) {
        this.tankFuel = 100;
      }
      this.carRig.root.visible = true;
      this.carRig.root.position.copy(this.carPos);
      this.footRig.root.visible = false;
      const msg = boardedParkedTank ? 'Back in your tank.' : 'Tank ready!';
      this.lastEvent = msg;
      this.lastEventTimer = 2.6;
      return { allowed: true, message: msg };
    }

    // nextMode === 'air'
    const px = this.mode === 'car' ? this.carPos.x : this.footPos.x;
    const pz = this.mode === 'car' ? this.carPos.z : this.footPos.z;
    const nearParkedPlane =
      this.hasParkedPlane &&
      Math.hypot(px - this.parkedPlanePos.x, pz - this.parkedPlanePos.z) <= 32;
    const atBase = this.isInAlliedBaseOrAirport(px, pz);
    if (!this.exploreMode && !nearParkedPlane && !atBase) {
      const msg = 'Return to your parked plane or an allied base to fly again!';
      this.lastEvent = msg;
      this.lastEventTimer = 3.6;
      return { allowed: false, message: msg };
    }
    if (this.mode === 'car') {
      this.hasParkedCar = true;
    }
    this.mode = 'air';
    this.isParachuting = false;
    this.parachuteRig.visible = false;
    this.hasParkedPlane = false;
    this.syncParkedColliders();
    this.refreshGearStats(false);
    this.ammo = this.maxAmmo;
    if (!nearParkedPlane) {
      this.planeFuel = 100;
    }
    this.carRig.root.visible = this.hasParkedCar;
    this.footRig.root.visible = false;
    const msg = nearParkedPlane ? 'Back in your plane!' : 'Plane ready at base — clear for takeoff!';
    this.lastEvent = msg;
    this.lastEventTimer = 3.0;
    return {
      allowed: true,
      boardedParkedPlane: nearParkedPlane,
      deployedAtBase: !nearParkedPlane,
      message: msg,
    };
  }

  public setMode(nextMode: PlayMode, aircraftPos: THREE.Vector3, aircraftQuat: THREE.Quaternion): void {
    if (this.mode === nextMode) return;
    this.mode = nextMode;
    this.hasLastAirPos = false;
    this.isParachuting = false;
    this.parachuteRig.visible = false;

    if (nextMode === 'car') {
      this._tmpDir.set(0, 0, -1).applyQuaternion(aircraftQuat);
      const yaw = Math.atan2(-this._tmpDir.x, -this._tmpDir.z);
      this.resetGroundPositionsNear(aircraftPos.x, aircraftPos.z, yaw);
      this.hasParkedCar = true;
    } else if (nextMode === 'foot') {
      const srcPos = this.carRig.root.visible ? this.carPos : aircraftPos;
      const yaw = this.carRig.root.visible ? this.carYaw : this.footYaw;
      this.resetGroundPositionsNear(srcPos.x, srcPos.z, yaw);
    }
    this.refreshGearStats(false);
    this.ammo = this.maxAmmo;

    this.carRig.root.visible = nextMode === 'car' || (nextMode === 'foot' && this.hasParkedCar);
    this.footRig.root.visible = nextMode === 'foot';
    this.syncParkedColliders();
  }

  public getPlayerPosition(aircraftPos: THREE.Vector3): THREE.Vector3 {
    if (this.mode === 'car') return this.carPos;
    if (this.mode === 'foot') return this.footPos;
    return aircraftPos;
  }

  private buildProjectileVisual(visualKind: ProjectileVisualKind): THREE.Object3D {
    const g = new THREE.Group();
    if (visualKind === 'missile') {
      const body = new THREE.Mesh(this.missileBodyGeo, this.missileBodyMat);
      const nose = new THREE.Mesh(this.missileNoseGeo, this.missileNoseMat);
      nose.position.z = 1.82;
      const finV = new THREE.Mesh(this.missileFinGeo, this.missileNoseMat);
      finV.position.z = -1.05;
      const finH = new THREE.Mesh(this.missileFinGeo, this.missileNoseMat);
      finH.rotation.z = Math.PI / 2;
      finH.position.z = -1.05;
      const plume = new THREE.Mesh(this.missilePlumeGeo, this.missilePlumeMat);
      plume.position.z = -2.6;
      g.add(body, nose, finV, finH, plume);
      return g;
    }
    if (visualKind === 'grenade' || visualKind === 'shell') {
      const scale = visualKind === 'shell' ? 1.55 : 1.0;
      const body = new THREE.Mesh(this.grenadeBodyGeo, this.grenadeBodyMat);
      const tip = new THREE.Mesh(this.grenadeTipGeo, this.grenadeTipMat);
      tip.position.z = 0.28;
      const finV = new THREE.Mesh(this.finGeo, this.brassApMat);
      finV.position.z = -0.28;
      const finH = new THREE.Mesh(this.finGeo, this.brassApMat);
      finH.rotation.z = Math.PI / 2;
      finH.position.z = -0.28;
      const ember = new THREE.Mesh(this.pelletTailGeo, this.tracerAmberMat);
      ember.position.z = -1.05;
      g.add(body, tip, finV, finH, ember);
      g.scale.setScalar(scale);
      return g;
    }
    if (visualKind === 'rail_cyan' || visualKind === 'rail_gold') {
      const coreMat = visualKind === 'rail_gold' ? this.railGoldCoreMat : this.railCyanCoreMat;
      const glowMat = visualKind === 'rail_gold' ? this.railGoldGlowMat : this.railCyanGlowMat;
      const core = new THREE.Mesh(this.railCoreGeo, coreMat);
      const sleeve = new THREE.Mesh(this.railSleeveGeo, glowMat);
      sleeve.position.z = -0.6;
      const tip = new THREE.Mesh(this.heavyOgiveGeo, coreMat);
      tip.scale.setScalar(0.9);
      tip.position.z = 3.5;
      g.add(core, sleeve, tip);
      return g;
    }
    if (visualKind === 'pellet') {
      const lead = new THREE.Mesh(this.pelletGeo, this.leadPelletMat);
      const spark = new THREE.Mesh(this.pelletTailGeo, this.tracerPelletMat);
      spark.position.z = -0.78;
      g.add(lead, spark);
      return g;
    }
    if (visualKind === 'flak') {
      const slug = new THREE.Mesh(this.heavyOgiveGeo, this.brassApMat);
      const tail = new THREE.Mesh(this.heavyTailGeo, this.tracerAmberMat);
      tail.position.z = -3.35;
      g.add(slug, tail);
      g.scale.setScalar(1.35);
      return g;
    }
    if (visualKind === 'heavy_ap' || visualKind === 'heavy_tracer') {
      const slug = new THREE.Mesh(this.heavyOgiveGeo, this.brassApMat);
      g.add(slug);
      if (visualKind === 'heavy_tracer') {
        const tail = new THREE.Mesh(this.heavyTailGeo, this.tracerAmberMat);
        tail.position.z = -3.4;
        const core = new THREE.Mesh(this.tracerTailGeo, this.tracerHotMat);
        core.scale.set(0.85, 0.85, 0.72);
        core.position.z = -1.7;
        g.add(tail, core);
      } else {
        const glint = new THREE.Mesh(this.pelletTailGeo, this.tracerPelletMat);
        glint.position.z = -1.2;
        g.add(glint);
      }
      return g;
    }
    if (visualKind === 'enemy_tracer' || visualKind === 'enemy_bullet') {
      const slug = new THREE.Mesh(
        visualKind === 'enemy_tracer' ? this.heavyOgiveGeo : this.bulletOgiveGeo,
        this.copperJacketMat
      );
      g.add(slug);
      const tail = new THREE.Mesh(
        visualKind === 'enemy_tracer' ? this.heavyTailGeo : this.tracerTailGeo,
        this.enemyTracerMat
      );
      tail.position.z = visualKind === 'enemy_tracer' ? -3.2 : -1.95;
      g.add(tail);
      return g;
    }
    // Standard copper-jacketed FMJ bullet (+ optional blazing tracer tail)
    const slug = new THREE.Mesh(this.bulletOgiveGeo, this.copperJacketMat);
    g.add(slug);
    if (visualKind === 'fmj_tracer') {
      const tail = new THREE.Mesh(this.tracerTailGeo, this.tracerAmberMat);
      tail.position.z = -2.0;
      const core = new THREE.Mesh(this.pelletTailGeo, this.tracerHotMat);
      core.scale.set(0.8, 0.8, 0.9);
      core.position.z = -0.9;
      g.add(tail, core);
    } else {
      const glint = new THREE.Mesh(this.pelletTailGeo, this.tracerPelletMat);
      glint.scale.set(0.6, 0.6, 0.65);
      glint.position.z = -0.78;
      g.add(glint);
    }
    return g;
  }

  private fireProjectile(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    speed: number,
    faction: Faction,
    fromPlayer: boolean,
    isMissile: boolean,
    damage: number,
    targetId: number | null = null,
    opts?: {
      visualKind?: ProjectileVisualKind;
      gravity?: number;
      pierce?: number;
      blastRadius?: number;
      proxRadius?: number;
      armorMult?: number;
      falloffStart?: number;
      falloffEnd?: number;
      life?: number;
      countShot?: boolean;
    }
  ): void {
    const visualKind: ProjectileVisualKind =
      opts?.visualKind ??
      (isMissile
        ? 'missile'
        : faction === 'enemy'
          ? speed > 165
            ? 'enemy_tracer'
            : 'enemy_bullet'
          : speed > 280
            ? 'heavy_tracer'
            : 'fmj_tracer');
    const mesh = this.buildProjectileVisual(visualKind);
    mesh.position.copy(origin);
    this._tmpVec.copy(origin).add(direction);
    mesh.lookAt(this._tmpVec);
    this.group.add(mesh);

    this.projectiles.push({
      mesh,
      faction,
      fromPlayer,
      isMissile,
      visualKind,
      origin: origin.clone(),
      position: origin.clone(),
      velocity: direction.clone().normalize().multiplyScalar(speed),
      damage,
      life: opts?.life ?? (isMissile ? 6.5 : visualKind === 'pellet' ? 0.55 : visualKind === 'grenade' ? 3.8 : 2.3),
      targetId,
      gravity: opts?.gravity ?? (isMissile ? 0 : 1.5),
      pierceLeft: opts?.pierce ?? 0,
      hitIds: opts?.pierce && opts.pierce > 0 ? [] : null,
      blastRadius: opts?.blastRadius ?? 0,
      proxRadius: opts?.proxRadius ?? 0,
      armorMult: opts?.armorMult ?? 1.0,
      falloffStart: opts?.falloffStart ?? 999,
      falloffEnd: opts?.falloffEnd ?? 1200,
      trailTimer: 0,
    });
    if (fromPlayer && opts?.countShot !== false) {
      this.shotsFired++;
    }
  }

  public setWingmanOrder(order: WingmanOrder): void {
    this.wingmanOrder = order;
    const label =
      order === 'attack'
        ? 'Wing 1: Weapons free on your target'
        : order === 'defend'
          ? 'Wing 1: Holding defensive perimeter over HQ'
          : 'Wing 1: Forming on your wing';
    this.lastEvent = label;
    this.lastEventTimer = 2.6;
  }

  public deployFlares(origin: THREE.Vector3, forward: THREE.Vector3): { deployed: boolean; brokeLocks: number } {
    if (this.flareCooldown > 0) return { deployed: false, brokeLocks: 0 };
    this.flareCooldown = this.flareCooldownMax;

    // Spawn bright decoy flare puffs aft/sideways
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(this.flareGeo, this.flareMat);
      m.position.copy(origin);
      const side = (i % 2 === 0 ? 1 : -1) * (10 + Math.random() * 14);
      const vel = new THREE.Vector3(
        -forward.x * (18 + Math.random() * 14) + side,
        -6 - Math.random() * 10,
        -forward.z * (18 + Math.random() * 14) + (Math.random() - 0.5) * 14
      );
      this.group.add(m);
      this.flareDecoys.push({ mesh: m, vel, life: 2.2 + Math.random() * 0.6 });
    }

    // Break tracking on incoming enemy missiles aimed at the player
    let brokeLocks = 0;
    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (p.isMissile && p.faction === 'enemy' && p.targetId === -1) {
        p.targetId = null;
        // Deflect missile off course slightly toward the flare cloud
        p.velocity.x += (Math.random() - 0.5) * 55;
        p.velocity.y -= 18;
        p.velocity.z += (Math.random() - 0.5) * 55;
        brokeLocks++;
      }
    }
    return { deployed: true, brokeLocks };
  }

  private spawnExplosion(pos: THREE.Vector3, scale = 1.0): void {
    const g = new THREE.Group();
    g.position.copy(pos);
    const flash = new THREE.Mesh(
      this.expSphereGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffa042,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const ring = new THREE.Mesh(
      this.expRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    g.add(flash, ring);
    this.group.add(g);

    this.explosions.push({
      group: g,
      flash,
      ring,
      life: 0,
      maxLife: 0.72,
      scaleBase: scale,
      kind: 'explosion',
    });
  }

  private spawnImpactSpark(pos: THREE.Vector3, scale = 1.0, colorHex = 0xfde047): void {
    const g = new THREE.Group();
    g.position.copy(pos);
    const flash = new THREE.Mesh(
      this.sparkCoreGeo,
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const ring = new THREE.Mesh(
      this.expRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffa838,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    g.add(flash, ring);
    this.group.add(g);

    this.explosions.push({
      group: g,
      flash,
      ring,
      life: 0,
      maxLife: 0.19,
      scaleBase: scale,
      kind: 'spark',
    });
  }

  private spawnMuzzleFlash(pos: THREE.Vector3, scale = 1.0, colorHex = 0xffcf70): void {
    const g = new THREE.Group();
    g.position.copy(pos);
    const flash = new THREE.Mesh(
      this.sparkCoreGeo,
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const ring = new THREE.Mesh(
      this.expRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0xfff5d1,
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    g.add(flash, ring);
    this.group.add(g);

    this.explosions.push({
      group: g,
      flash,
      ring,
      life: 0,
      maxLife: 0.065,
      scaleBase: scale,
      kind: 'muzzle',
    });
  }

  private spawnSmokePuff(pos: THREE.Vector3, scale = 0.65, colorHex = 0xcbd5e1): void {
    if (this.explosions.length > 90) return;
    const g = new THREE.Group();
    g.position.copy(pos);
    const flash = new THREE.Mesh(
      this.smokePuffGeo,
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
    const ring = new THREE.Mesh(
      this.expRingGeo,
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.visible = false;
    g.add(flash, ring);
    this.group.add(g);

    this.explosions.push({
      group: g,
      flash,
      ring,
      life: 0,
      maxLife: 0.42,
      scaleBase: scale,
      kind: 'smoke',
    });
  }

  private registerUnitKill(
    u: AIUnit,
    killerFaction: Faction | 'environment',
    fromPlayer: boolean,
    playerPos: THREE.Vector3,
    events: CombatEvents,
    isBlastKill = false
  ): void {
    u.alive = false;
    if (this.endlessMode && u.faction === 'enemy') {
      u.respawnTimer = 999999;
      this.endlessWaveKills = Math.min(this.endlessWaveTotal, this.endlessWaveKills + 1);
      this.endlessTotalKills++;
      if (this.endlessWaveKills >= this.endlessWaveTotal && this.endlessPendingSpawns.length === 0) {
        const cleared = this.endlessWave;
        this.endlessClearedEventWave = cleared;
        this.playerHp = Math.min(this.playerMaxHp, this.playerHp + Math.round(this.playerMaxHp * 0.2));
        this.refillAmmoPercent(0.6);
        this.refillFuelPercent(0.35);
        if (cleared === this.endlessTargetWave && !this.endlessWave30OfferedForContinent) {
          this.endlessWave30OfferedForContinent = true;
          this.endlessWave30Ready = true;
          this.endlessWave30EventQueued = true;
          this.lastEvent = `WAVE ${cleared} CLEARED! Choose: Keep Going (${cleared + 1}+) or Next Continent (Harder)!`;
          this.lastEventTimer = 8.0;
        } else {
          this.endlessBetweenWaveTimer = 3.0;
          this.lastEvent = `WAVE ${cleared} CLEARED! +20% HP · Next wave incoming…`;
          this.lastEventTimer = 3.0;
        }
      }
    } else if (u.isBoss && u.faction === 'enemy') {
      this.bossDefeated = true;
      u.respawnTimer = 999999;
      const ace = getBossAceProfile(this.activeContinent.id);
      this.lastEvent =
        this.enemyScore > 0
          ? `${ace.callsign} defeated! Secure the remaining ${this.enemyScore} base${this.enemyScore === 1 ? '' : 's'} to advance.`
          : `${ace.callsign} defeated! ${this.activeContinent.name} liberated!`;
      this.lastEventTimer = 5.0;
    } else {
      u.respawnTimer = u.kind === 'soldier' ? 11.5 : 9.5;
    }

    const obj = u.jetRig?.root || u.carRig?.root || u.soldierRig?.root;
    if (u.kind === 'soldier' && u.soldierRig) {
      const gy = Math.max(WATER_LEVEL, getSolidSurfaceHeight(u.position.x, u.position.z, false));
      u.soldierRig.root.visible = !this.exploreMode;
      u.soldierRig.root.position.set(u.position.x, gy + 0.24, u.position.z);
      u.soldierRig.root.rotation.order = 'YXZ';
      u.soldierRig.root.rotation.set(-Math.PI / 2, u.yaw + (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.25);
      u.soldierRig.setDowned?.(true);
      this.spawnExplosion(u.position, 0.26);
    } else {
      if (obj) obj.visible = false;
      const el = this.activeContinent.enemyLoadout;
      const enemyPlane = PLANE_CATALOG.find((pl) => pl.id === el.planeId) || PLANE_CATALOG[0];
      const enemyVehicle = VEHICLE_CATALOG.find((v) => v.id === el.vehicleId) || VEHICLE_CATALOG[0];
      const isJet = u.kind === 'jet';
      const isEnemyUnit = u.faction === 'enemy';
      const hullHex = isJet
        ? isEnemyUnit
          ? enemyPlane.hullHex
          : 0xcbd5e1
        : isEnemyUnit
          ? enemyVehicle.paintHex
          : 0x4b5563;
      const secondaryHex = isJet
        ? isEnemyUnit
          ? enemyPlane.secondaryHex
          : 0x334155
        : isEnemyUnit
          ? enemyVehicle.secondaryHex
          : 0x334155;
      const liveryHex = u.isBoss
        ? 0xfbbf24
        : isJet
          ? isEnemyUnit
            ? enemyPlane.liveryHex
            : 0x38bdf8
          : isEnemyUnit
            ? enemyVehicle.accentHex
            : 0x38bdf8;
      const unitPos = u.position.clone();
      const rawGroundY = getSurfaceHeight(unitPos.x, unitPos.z);
      const unitGroundY = Math.max(WATER_LEVEL, rawGroundY);
      const unitSurface: 'ground' | 'water' =
        rawGroundY < WATER_LEVEL && unitPos.y - unitGroundY < 22 ? 'water' : 'ground';
      const expDist = unitPos.distanceTo(playerPos);
      events.destroyedUnits.push({
        position: unitPos,
        velocity: u.velocity.clone(),
        quaternion: obj ? obj.quaternion.clone() : undefined,
        kind: u.kind,
        faction: u.faction,
        isBoss: Boolean(u.isBoss),
        scale: u.isBoss ? 1.65 : isJet ? 1.15 : 1.08,
        hullHex,
        secondaryHex,
        liveryHex,
        surface: unitSurface,
        distanceToPlayer: expDist,
      });
      if (expDist < 520) {
        events.explosionNear = true;
        events.shakeImpulse = Math.max(
          events.shakeImpulse,
          u.isBoss ? 1.15 : (isJet ? 0.65 : 0.55) * (1 - expDist / 520)
        );
      }
    }

    const aceCallsign = u.isBoss ? this.getActiveAceProfile().callsign : '';
    const unitLabel = u.isBoss ? aceCallsign : u.kind === 'jet' ? 'FIGHTER' : u.kind === 'car' ? 'MBT TANK' : 'INFANTRY';
    const killerLabel =
      fromPlayer && isBlastKill
        ? 'BLAST'
        : fromPlayer
          ? 'YOU'
          : killerFaction === 'ally'
            ? 'ALLY'
            : killerFaction === 'environment'
              ? 'CRASH'
              : 'OPFOR';
    this.killFeed = [
      {
        id: this.killFeedSeq++,
        text: `${killerLabel} ▸ ${unitLabel}`,
        faction: killerFaction === 'environment' ? 'ally' : killerFaction,
        isPlayer: Boolean(fromPlayer),
      },
      ...this.killFeed,
    ].slice(0, 4);

    if (u.faction === 'enemy') {
      let hitBaseIdx = -1;
      let hitBaseDist = 680;
      for (let bi = 1; bi < this.sectorMeshes.length; bi++) {
        const sm = this.sectorMeshes[bi];
        if (sm.state.owner === 'ally' || sm.state.garrisonAlive <= 0) continue;
        const db = Math.hypot(u.position.x - sm.state.x, u.position.z - sm.state.z);
        if (db < hitBaseDist) {
          hitBaseDist = db;
          hitBaseIdx = bi;
        }
      }
      if (hitBaseIdx >= 1) {
        const hitSm = this.sectorMeshes[hitBaseIdx];
        hitSm.state.garrisonAlive = Math.max(0, hitSm.state.garrisonAlive - 1);
        if (hitSm.state.garrisonAlive === 0 && fromPlayer) {
          this.lastEvent = `${hitSm.state.code} garrison cleared — move inside to capture!`;
          this.lastEventTimer = 4.0;
        }
      }

      if (fromPlayer) {
        this.kills++;
        this.streakCount++;
        this.streakTimer = 12;
        this.hitKillFlash = 0.45;
        this.hitCallout = u.isBoss ? `${aceCallsign} DOWN` : isBlastKill ? 'BLAST KILL' : 'TARGET DESTROYED';
        this.hitCalloutTimer = 2.0;
        const lbl = u.isBoss ? `${aceCallsign} DESTROYED` : getStreakLabel(this.streakCount);
        if (lbl) {
          this.comboLabel = lbl;
          this.comboLabelTimer = 2.6;
        }
        events.killEvents.push({
          mode: this.mode,
          kind: u.kind,
          isBoss: Boolean(u.isBoss),
          streak: this.streakCount,
        });
      }
    }
  }

  public applyBlastDamage(
    center: THREE.Vector3,
    radius: number,
    maxDamage: number,
    sourceFaction: Faction | 'environment',
    fromPlayer: boolean,
    playerPos: THREE.Vector3,
    playerQuat: THREE.Quaternion,
    events?: CombatEvents,
    excludeUnitId?: number,
    active = true,
    depth = 0
  ): void {
    if (this.exploreMode || radius <= 0 || maxDamage <= 0) return;

    const targetEvents: CombatEvents = events ?? {
      firedGun: false,
      firedMissile: false,
      explosion: false,
      explosionNear: false,
      hitConfirmed: false,
      sectorCaptured: false,
      allyBaseCaptured: false,
      baseCaptures: [],
      lootPickups: [],
      playerHit: false,
      playerDied: false,
      killEvents: [],
      destroyedUnits: [],
      shakeImpulse: 0,
      fpsRecoilImpulse: 0,
      raidStageCompleted: null,
      endlessWaveCleared: null,
      endlessWave30Reached: false,
    };

    const distToPlayer = center.distanceTo(playerPos);
    if (distToPlayer < Math.max(radius * 3.5, 180)) {
      targetEvents.explosionNear = true;
      targetEvents.shakeImpulse = Math.max(
        targetEvents.shakeImpulse,
        Math.min(1.0, (1 - distToPlayer / Math.max(radius * 3.5, 180)) * 0.85)
      );
    }

    // 1. Splash damage to nearby AI units
    const chainKills: AIUnit[] = [];
    for (let j = 0; j < this.units.length; j++) {
      const u = this.units[j];
      if (!u.alive) continue;
      if (excludeUnitId !== undefined && u.id === excludeUnitId) continue;
      if (sourceFaction !== 'environment' && u.faction === sourceFaction) continue;
      const dist = center.distanceTo(u.position);
      const unitRad = u.kind === 'jet' ? 8 : u.kind === 'car' ? 5 : 2.5;
      if (dist > radius + unitRad) continue;
      const t = Math.max(0, Math.min(1, dist / (radius + unitRad)));
      const falloff = Math.max(0.18, 1 - Math.pow(t, 1.35));
      const dmg = maxDamage * falloff;
      u.hp -= dmg;
      if (fromPlayer && u.faction === 'enemy') {
        this.hitMarkerTimer = 0.22;
        targetEvents.hitConfirmed = true;
      }
      if (u.hp <= 0) {
        this.registerUnitKill(u, sourceFaction, fromPlayer, playerPos, targetEvents, true);
        if (depth < 2 && u.kind !== 'soldier') {
          chainKills.push(u);
        }
      }
    }

    // 2. Splash damage to the player (if in range & not already dead)
    if (active && this.playerHp > 0 && distToPlayer < radius + (this.mode === 'air' ? 9 : this.mode === 'car' ? 4 : 2)) {
      const t = Math.max(0, Math.min(1, distToPlayer / (radius + 9)));
      const falloff = Math.max(0.15, 1 - Math.pow(t, 1.35));
      const mult =
        sourceFaction === 'environment'
          ? 0.85
          : sourceFaction === 'enemy'
            ? this.enemyDamageMult
            : fromPlayer
              ? 0.45
              : 0;
      const dmg = maxDamage * falloff * mult;
      if (dmg > 0.5) {
        this.playerHp = Math.max(0, this.playerHp - dmg);
        const dx = center.x - playerPos.x;
        const dz = center.z - playerPos.z;
        const worldAngle = Math.atan2(dx, -dz);
        this._tmpDir.set(0, 0, -1).applyQuaternion(playerQuat);
        const playerYaw =
          this.mode === 'air'
            ? Math.atan2(-this._tmpDir.x, -this._tmpDir.z)
            : this.mode === 'car'
              ? this.carYaw
              : this.footYaw;
        this.hitFromAngleDeg = ((THREE.MathUtils.radToDeg(worldAngle - playerYaw) % 360) + 360) % 360;
        this.hitFromTimer = 0.72;
        targetEvents.playerHit = true;
        targetEvents.shakeImpulse = Math.max(targetEvents.shakeImpulse, Math.min(1.0, 0.35 + falloff * 0.55));
        if (this.playerHp <= 0) {
          this.spawnExplosion(playerPos, 1.9);
          this.streakCount = 0;
          this.streakTimer = 0;
          targetEvents.explosion = true;
          targetEvents.playerDied = true;
          targetEvents.shakeImpulse = 1.0;
        }
      }
    }

    // 3. Chain-reaction blasts from destroyed jets / tanks / aces (capped at depth < 2)
    for (const ck of chainKills) {
      const ckRad = ck.isBoss ? 65 : ck.kind === 'jet' ? 46 : 34;
      const ckDmg = ck.isBoss ? 95 : ck.kind === 'jet' ? 65 : 52;
      this.spawnExplosion(ck.position, ck.isBoss ? 1.7 : ck.kind === 'jet' ? 1.25 : 0.95);
      this.applyBlastDamage(
        ck.position,
        ckRad,
        ckDmg,
        sourceFaction,
        fromPlayer,
        playerPos,
        playerQuat,
        targetEvents,
        ck.id,
        active,
        depth + 1
      );
    }

    // Buffer external call results so step() emits them cleanly next frame
    if (!events) {
      if (targetEvents.killEvents.length > 0) this.pendingBlastKills.push(...targetEvents.killEvents);
      if (targetEvents.destroyedUnits.length > 0) this.pendingBlastDestroyed.push(...targetEvents.destroyedUnits);
      if (targetEvents.playerHit) this.pendingBlastPlayerHit = true;
      if (targetEvents.playerDied) this.pendingBlastPlayerDied = true;
      this.pendingBlastShake = Math.max(this.pendingBlastShake, targetEvents.shakeImpulse);
    }
  }

  public step(
    dt: number,
    elapsed: number,
    camera: THREE.PerspectiveCamera,
    aircraftPos: THREE.Vector3,
    aircraftQuat: THREE.Quaternion,
    airFirePrimary: boolean,
    airFireSecondary: boolean,
    groundInput: PlayerGroundInput,
    active: boolean
  ): { events: CombatEvents; telemetry: CombatTelemetry } {
    const events: CombatEvents = {
      firedGun: false,
      firedMissile: false,
      explosion: false,
      explosionNear: false,
      hitConfirmed: false,
      sectorCaptured: false,
      allyBaseCaptured: false,
      baseCaptures: [],
      lootPickups: [],
      playerHit: false,
      playerDied: false,
      killEvents: [],
      destroyedUnits: [],
      shakeImpulse: 0,
      fpsRecoilImpulse: 0,
      raidStageCompleted: null,
      endlessWaveCleared: this.endlessClearedEventWave,
      endlessWave30Reached: this.endlessWave30EventQueued,
    };
    this.endlessClearedEventWave = null;
    this.endlessWave30EventQueued = false;

    if (this.pendingBlastKills.length > 0) {
      events.killEvents.push(...this.pendingBlastKills);
      this.pendingBlastKills.length = 0;
    }
    if (this.pendingBlastDestroyed.length > 0) {
      events.destroyedUnits.push(...this.pendingBlastDestroyed);
      this.pendingBlastDestroyed.length = 0;
    }
    if (this.pendingBlastPlayerHit) {
      events.playerHit = true;
      this.pendingBlastPlayerHit = false;
    }
    if (this.pendingBlastPlayerDied) {
      events.playerDied = true;
      this.pendingBlastPlayerDied = false;
    }
    if (this.pendingBlastShake > 0) {
      events.shakeImpulse = Math.max(events.shakeImpulse, this.pendingBlastShake);
      this.pendingBlastShake = 0;
    }

    const clampedDt = Math.min(dt, 0.05);
    this.primaryCooldown = Math.max(0, this.primaryCooldown - clampedDt);
    this.missileCooldown = Math.max(0, this.missileCooldown - clampedDt);
    this.flareCooldown = Math.max(0, this.flareCooldown - clampedDt);
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - clampedDt);
    this.hitKillFlash = Math.max(0, this.hitKillFlash - clampedDt);
    if (this.hitFromTimer > 0) {
      this.hitFromTimer -= clampedDt;
      if (this.hitFromTimer <= 0) this.hitFromAngleDeg = null;
    }
    for (let fi = this.flareDecoys.length - 1; fi >= 0; fi--) {
      const fl = this.flareDecoys[fi];
      fl.life -= clampedDt;
      fl.vel.y -= 9.5 * clampedDt;
      fl.vel.multiplyScalar(Math.max(0.9, 1 - 0.8 * clampedDt));
      fl.mesh.position.addScaledVector(fl.vel, clampedDt);
      const s = Math.max(0.15, (fl.life / 2.6) * 1.45);
      fl.mesh.scale.setScalar(s);
      if (fl.life <= 0) {
        this.group.remove(fl.mesh);
        this.flareDecoys.splice(fi, 1);
      }
    }
    if (this.streakTimer > 0) {
      this.streakTimer -= clampedDt;
      if (this.streakTimer <= 0) this.streakCount = 0;
    }
    if (this.comboLabelTimer > 0) {
      this.comboLabelTimer -= clampedDt;
      if (this.comboLabelTimer <= 0) this.comboLabel = null;
    }
    if (this.lastEventTimer > 0) {
      this.lastEventTimer -= clampedDt;
      if (this.lastEventTimer <= 0) this.lastEvent = null;
    }
    if (this.hitCalloutTimer > 0) {
      this.hitCalloutTimer -= clampedDt;
      if (this.hitCalloutTimer <= 0) this.hitCallout = null;
    }

    // Active reload (R key or auto-reload when empty)
    if (this.ammo <= 0 && !this.reloading) {
      this.reloading = true;
      this.reloadTimer = 0;
    }
    if (this.reloading) {
      this.reloadTimer += clampedDt;
      const reloadTarget = (this.mode === 'foot' ? this.eqWeapon.reloadSec : 1.25) * Math.max(0.55, 1 - this.eqDuty.reloadBonus);
      if (this.reloadTimer >= reloadTarget) {
        this.ammo = this.maxAmmo;
        this.reloading = false;
        this.reloadTimer = 0;
      }
    }

    const playerPos = this.getPlayerPosition(aircraftPos);
    if (this.hasPrevPlayerPos && clampedDt > 0.0005) {
      this._tmpVec.copy(playerPos).sub(this.prevPlayerPos).divideScalar(Math.max(0.008, clampedDt));
      if (this._tmpVec.lengthSq() > 180 * 180) this._tmpVec.setLength(180);
      this.playerVel.lerp(this._tmpVec, 1 - Math.exp(-10 * clampedDt));
    } else {
      this.playerVel.set(0, 0, 0);
    }
    this.prevPlayerPos.copy(playerPos);
    this.hasPrevPlayerPos = true;

    // Passive nano-armor repair from captured bases + Duty perk
    if (active && this.playerHp > 0 && this.playerHp < this.playerMaxHp && (this.currentGear.regenPerSec > 0 || this.eqDuty.repairBonus > 0)) {
      const regen = (this.currentGear.regenPerSec + (this.eqDuty.repairBonus > 0 ? 1.2 : 0)) * (this.armory.repairMult + this.eqDuty.repairBonus);
      this.playerHp = Math.min(this.playerMaxHp, this.playerHp + regen * clampedDt);
    }

    const dutyReload = Math.max(0.55, 1 - this.eqDuty.reloadBonus);
    const effectiveMissileCd = this.missileCooldownMax * this.currentGear.missileReloadMult * this.armory.missileReloadMult * dutyReload;
    const dmgMult = this.currentGear.damageMult * this.armory.damageMult * (1 + this.eqDuty.dmgBonus);
    const rateMult = this.currentGear.fireRateMult * this.armory.fireRateMult;
    const spdMult =
      this.currentGear.speedMult *
      this.armory.speedMult *
      (1 + this.eqDuty.speedBonus) *
      (this.mode === 'car' ? this.eqVehicle.speedMult : this.mode === 'air' ? this.eqPlane.speedMult : 1);

    // 1. Update Player Tank / On-Foot FPS Physics with SOLID TERRAIN & BUILDING COLLISION
    if (active && this.mode === 'car') {
      if (this.exploreMode) {
        this.tankFuel = 100;
      } else if (Math.abs(this.carSpeed) < 3 && this.isInAlliedBaseOrAirport(this.carPos.x, this.carPos.z)) {
        this.tankFuel = Math.min(100, this.tankFuel + 22 * clampedDt);
      }

      const accel = (groundInput.sprint ? 48 : 30) * spdMult;
      if (groundInput.forward !== 0) {
        if (this.exploreMode || this.tankFuel > 0) {
          this.carSpeed += groundInput.forward * accel * clampedDt;
          if (!this.exploreMode) {
            const burn = (groundInput.sprint ? 0.92 : 0.45) * clampedDt;
            this.tankFuel = Math.max(0, this.tankFuel - burn);
            if (this.tankFuel <= 0) {
              this.lastEvent = 'Tank out of fuel! Grab a supply crate or refuel at base.';
              this.lastEventTimer = 4.0;
            }
          }
        } else {
          this.carSpeed *= Math.pow(0.92, clampedDt * 60);
          if (this.lastEventTimer <= 0) {
            this.lastEvent = 'Tank out of fuel! Exit on foot (3) to find a crate.';
            this.lastEventTimer = 3.5;
          }
        }
      } else {
        this.carSpeed *= Math.pow(0.92, clampedDt * 60);
      }
      if (groundInput.jump) {
        this.carSpeed *= Math.pow(0.82, clampedDt * 60);
      }
      const maxSpd = (groundInput.sprint ? 46 : 30) * spdMult;
      this.carSpeed = THREE.MathUtils.clamp(this.carSpeed, -14, maxSpd);

      const steerStrength = 1.95 * THREE.MathUtils.clamp(Math.abs(this.carSpeed) / 6 + 0.25, 0.25, 1.0);
      const steerDir = this.carSpeed >= -0.1 ? 1 : -1;
      this.carYaw -= groundInput.strafe * steerStrength * steerDir * clampedDt;

      const nextX = THREE.MathUtils.clamp(this.carPos.x - Math.sin(this.carYaw) * this.carSpeed * clampedDt, -6500, 6500);
      const nextZ = THREE.MathUtils.clamp(this.carPos.z - Math.cos(this.carYaw) * this.carSpeed * clampedDt, -6500, 6500);

      // Block driving into deep water (solid concrete island decks stay drivable)
      if (getSolidSurfaceHeight(nextX, nextZ, this.exploreMode, this.carPos.y + 2.4) > WATER_LEVEL - 0.8) {
        this.carPos.x = nextX;
        this.carPos.z = nextZ;
      } else {
        this.carSpeed *= -0.25;
      }

      // Resolve solid collisions against skyscrapers, hangars, landmarks, base walls & retaining walls under base floors
      const col = resolveGroundCollision(this.carPos.x, this.carPos.y, this.carPos.z, 2.9, 3.2, this.exploreMode);
      if (col.hit) {
        this.carPos.x = col.x;
        this.carPos.z = col.z;
        if (Math.abs(this.carSpeed) > 6) {
          events.shakeImpulse = Math.max(events.shakeImpulse, 0.14);
        }
        this.carSpeed *= 0.62;
      }

      const rawHC = Math.max(WATER_LEVEL + 0.3, getSurfaceHeight(this.carPos.x, this.carPos.z));
      const onDeck = col.topY > rawHC;
      const hC = onDeck ? col.topY : rawHC;
      const sampleTiltY = onDeck
        ? (sx: number, sz: number) => getSolidSurfaceHeight(sx, sz, this.exploreMode, hC + 2.4)
        : (sx: number, sz: number) => Math.max(WATER_LEVEL + 0.3, getSurfaceHeight(sx, sz));
      const hF = sampleTiltY(this.carPos.x - Math.sin(this.carYaw) * 2.8, this.carPos.z - Math.cos(this.carYaw) * 2.8);
      const hR = sampleTiltY(this.carPos.x + Math.cos(this.carYaw) * 2.0, this.carPos.z - Math.sin(this.carYaw) * 2.0);
      this.carPos.y = THREE.MathUtils.lerp(this.carPos.y, hC, 1 - Math.exp(-22 * clampedDt));

      this.carRig.root.position.copy(this.carPos);
      this.carRig.root.rotation.order = 'YXZ';
      this.carRig.root.rotation.y = this.carYaw;
      this.carRig.root.rotation.x = THREE.MathUtils.clamp((hF - hC) * 0.22, -0.35, 0.35);
      this.carRig.root.rotation.z = THREE.MathUtils.clamp((hC - hR) * 0.28, -0.35, 0.35);

      for (const w of this.carRig.wheels) {
        w.rotation.x -= this.carSpeed * clampedDt * 1.4;
      }
      this.carRig.turretPivot.rotation.y = groundInput.aimYaw - this.carYaw;

      if (!this.exploreMode && groundInput.firePrimary && this.primaryCooldown <= 0 && this.ammo > 0 && !this.reloading) {
        const isAA = this.eqVehicle.category === 'AA';
        const isHeavyTank = this.eqVehicle.category === 'Tank' || this.eqVehicle.category === 'Artillery';
        this.primaryCooldown = (isAA ? 0.075 : 0.1) / rateMult;
        this.ammo--;
        this.playerShotSeq++;
        this._tmpDir.set(
          -Math.sin(groundInput.aimYaw) * Math.cos(groundInput.aimPitch),
          Math.sin(groundInput.aimPitch),
          -Math.cos(groundInput.aimYaw) * Math.cos(groundInput.aimPitch)
        ).normalize();
        this._tmpRight.crossVectors(this._tmpDir, this._worldUp).normalize();
        const barrelSide = isAA ? (this.playerShotSeq % 2 === 0 ? -0.9 : 0.9) : 0;
        this._tmpVec
          .set(this.carPos.x, this.carPos.y + 3.1, this.carPos.z)
          .addScaledVector(this._tmpDir, 3.1)
          .addScaledVector(this._tmpRight, barrelSide);
        const isTracer = this.playerShotSeq % 2 === 0 || isAA || isHeavyTank;
        this.fireProjectile(
          this._tmpVec,
          this._tmpDir,
          isAA ? 340 : isHeavyTank ? 255 : 230,
          'ally',
          true,
          false,
          (isAA ? 17 : 18) * dmgMult * this.eqVehicle.gunDmgMult,
          null,
          {
            visualKind: isAA ? 'flak' : isHeavyTank ? 'heavy_tracer' : isTracer ? 'fmj_tracer' : 'fmj',
            gravity: isAA ? 1.0 : 2.2,
            blastRadius: isAA ? 18 : 0,
            proxRadius: isAA ? 14 : 0,
            armorMult: isHeavyTank ? 1.3 : isAA ? 1.35 : 1.0,
          }
        );
        this.spawnMuzzleFlash(this._tmpVec, isAA ? 1.15 : 0.95);
        events.firedGun = true;
        events.weaponSound = isAA ? 'flak' : 'car';
      }
      if (!this.exploreMode && groundInput.fireSecondary && this.missileCooldown <= 0) {
        const isRocketTruck = this.eqVehicle.chassisStyle === 'rocket';
        const isArtillery = this.eqVehicle.category === 'Artillery' && !isRocketTruck;
        this.missileCooldown = effectiveMissileCd * (isRocketTruck ? 0.78 : 0.85);
        this._tmpDir.set(
          -Math.sin(groundInput.aimYaw) * Math.cos(groundInput.aimPitch),
          Math.sin(groundInput.aimPitch) + (isArtillery ? 0.08 : 0.04),
          -Math.cos(groundInput.aimYaw) * Math.cos(groundInput.aimPitch)
        ).normalize();
        this._tmpRight.crossVectors(this._tmpDir, this._worldUp).normalize();
        const salvo = isRocketTruck ? 2 : 1;
        for (let r = 0; r < salvo; r++) {
          const offset = salvo > 1 ? (r === 0 ? -0.95 : 0.95) : 0;
          this._tmpVec
            .set(this.carPos.x, this.carPos.y + 3.25, this.carPos.z)
            .addScaledVector(this._tmpDir, 3.4)
            .addScaledVector(this._tmpRight, offset);
          this.fireProjectile(
            this._tmpVec,
            this._tmpDir,
            isRocketTruck ? 175 : 160,
            'ally',
            true,
            true,
            (isArtillery ? 84 : isRocketTruck ? 58 : 65) * dmgMult * this.eqVehicle.shellDmgMult,
            this.currentLockId,
            {
              visualKind: isRocketTruck || this.currentLockId !== null ? 'missile' : 'shell',
              gravity: isRocketTruck || this.currentLockId !== null ? 0 : isArtillery ? 11.5 : 5.5,
              blastRadius: isArtillery ? 44 : 34,
            }
          );
        }
        events.firedMissile = true;
        events.shakeImpulse = Math.max(events.shakeImpulse, isArtillery ? 0.48 : 0.35);
      }
    } else if (active && this.mode === 'foot') {
      const moveSpd = this.isParachuting
        ? (groundInput.sprint ? 26 : 18) * spdMult
        : (groundInput.sprint ? 16 : 9.5) * spdMult;
      const fwdX = -Math.sin(groundInput.aimYaw);
      const fwdZ = -Math.cos(groundInput.aimYaw);
      const rightX = Math.cos(groundInput.aimYaw);
      const rightZ = -Math.sin(groundInput.aimYaw);

      const mx = fwdX * groundInput.forward + rightX * groundInput.strafe;
      const mz = fwdZ * groundInput.forward + rightZ * groundInput.strafe;
      const mLen = Math.hypot(mx, mz);
      if (mLen > 0.05) {
        const nextX = THREE.MathUtils.clamp(this.footPos.x + (mx / mLen) * moveSpd * clampedDt, -6500, 6500);
        const nextZ = THREE.MathUtils.clamp(this.footPos.z + (mz / mLen) * moveSpd * clampedDt, -6500, 6500);
        const curH = getSolidSurfaceHeight(this.footPos.x, this.footPos.z, this.exploreMode, this.footPos.y + 2.0);
        const nextH = getSolidSurfaceHeight(nextX, nextZ, this.exploreMode, this.footPos.y + 2.0);
        if (this.isParachuting || nextH > WATER_LEVEL - 0.5 || nextH > curH) {
          this.footPos.x = nextX;
          this.footPos.z = nextZ;
        }
        this.footSpeed = moveSpd;
      } else {
        this.footSpeed = 0;
      }
      this.footYaw = groundInput.aimYaw;

      // Solid wall-sliding collision against buildings, monuments, bunkers & walls (+ roof stepping!)
      const fCol = resolveGroundCollision(this.footPos.x, this.footPos.y, this.footPos.z, 0.85, 1.9, this.exploreMode);
      this.footPos.x = fCol.x;
      this.footPos.z = fCol.z;

      const terrainY = Math.max(WATER_LEVEL + 0.1, getSurfaceHeight(this.footPos.x, this.footPos.z));
      const floorY = fCol.topY > terrainY ? fCol.topY : terrainY;
      if (this.isParachuting) {
        this.footVelY = Math.max(-8.2, this.footVelY - 4.6 * clampedDt);
        this.footPos.y += this.footVelY * clampedDt;
        const swayRoll = -groundInput.strafe * 0.22 + Math.sin(elapsed * 2.1) * 0.04;
        const swayPitch = groundInput.forward * 0.14 + Math.cos(elapsed * 1.7) * 0.03;
        this.parachuteCanopy.rotation.z = THREE.MathUtils.lerp(this.parachuteCanopy.rotation.z, swayRoll, 1 - Math.exp(-6 * clampedDt));
        this.parachuteCanopy.rotation.x = THREE.MathUtils.lerp(this.parachuteCanopy.rotation.x, swayPitch, 1 - Math.exp(-6 * clampedDt));
        if (this.footPos.y <= floorY) {
          this.footPos.y = floorY;
          this.footVelY = 0;
          this.footGrounded = true;
          this.isParachuting = false;
          this.parachuteRig.visible = false;
          this.parachuteCanopy.rotation.set(0, 0, 0);
          this.lastEvent = 'Touchdown! Chute packed.';
          this.lastEventTimer = 2.8;
        }
      } else {
        if (groundInput.jump && this.footGrounded) {
          this.footVelY = 10.5;
          this.footGrounded = false;
        }
        this.footVelY -= 24 * clampedDt;
        this.footPos.y += this.footVelY * clampedDt;
        if (this.footPos.y <= floorY) {
          this.footPos.y = floorY;
          this.footVelY = 0;
          this.footGrounded = true;
        }
      }

      this.footRig.root.position.copy(this.footPos);
      this.footRig.root.rotation.y = this.footYaw;
      this.footRig.root.visible = this.isParachuting || this.thirdPersonFoot;
      this.parachuteRig.visible = this.isParachuting;
      this.carRig.root.visible = this.hasParkedCar;
      if (this.footRig.root.visible) {
        const isFiringFoot =
          !this.isParachuting &&
          !this.exploreMode &&
          groundInput.firePrimary &&
          this.ammo > 0 &&
          !this.reloading;
        this.footRig.animateWalk(this.isParachuting ? 0 : this.footSpeed, elapsed, isFiringFoot);
      }

      if (!this.exploreMode && !this.isParachuting && groundInput.firePrimary && this.primaryCooldown <= 0 && this.ammo > 0 && !this.reloading) {
        const w = this.eqWeapon;
        this.primaryCooldown = w.fireInterval / rateMult;
        this.ammo--;
        this.playerShotSeq++;

        // Aim basis for authentic cone spread (horizontal + vertical)
        const baseForwardX = -Math.sin(groundInput.aimYaw) * Math.cos(groundInput.aimPitch);
        const baseForwardY = Math.sin(groundInput.aimPitch);
        const baseForwardZ = -Math.cos(groundInput.aimYaw) * Math.cos(groundInput.aimPitch);
        this._tmpDir.set(baseForwardX, baseForwardY, baseForwardZ).normalize();
        this._tmpRight.crossVectors(this._tmpDir, this._worldUp);
        if (this._tmpRight.lengthSq() < 0.001) this._tmpRight.set(1, 0, 0);
        else this._tmpRight.normalize();
        this._tmpUp.crossVectors(this._tmpRight, this._tmpDir).normalize();
        this._tmpVec.set(this.footPos.x, this.footPos.y + 1.62, this.footPos.z).addScaledVector(this._tmpDir, 1.15);

        const isTracer = this.playerShotSeq % Math.max(1, w.tracerEvery) === 0;
        const visualKind: ProjectileVisualKind =
          w.projectileKind === 'pellet'
            ? 'pellet'
            : w.projectileKind === 'grenade'
              ? 'grenade'
              : w.projectileKind === 'rail_cyan'
                ? 'rail_cyan'
                : w.projectileKind === 'rail_gold'
                  ? 'rail_gold'
                  : w.projectileKind === 'heavy_ap'
                    ? isTracer
                      ? 'heavy_tracer'
                      : 'heavy_ap'
                    : isTracer
                      ? 'fmj_tracer'
                      : 'fmj';

        const pelletCount = Math.max(1, w.pellets);
        const perPelletDmg = (w.damage * dmgMult) / pelletCount;

        for (let pIdx = 0; pIdx < pelletCount; pIdx++) {
          let sx = 0;
          let sy = 0;
          if (pelletCount > 1) {
            if (pIdx === 0) {
              // One reliable center buckshot pellet with minimal jitter
              sx = (Math.random() - 0.5) * w.spread * 0.22;
              sy = (Math.random() - 0.5) * w.spread * 0.22;
            } else {
              // Evenly distributed circular buckshot cone + natural scatter
              const ringFrac = (pIdx - 1) / (pelletCount - 1);
              const ang = ringFrac * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
              const radius = w.spread * (0.48 + (pIdx % 2) * 0.42 + (Math.random() - 0.5) * 0.24);
              sx = Math.cos(ang) * radius;
              sy = Math.sin(ang) * radius;
            }
          } else {
            sx = (Math.random() - 0.5) * w.spread;
            sy = (Math.random() - 0.5) * w.spread;
          }
          this._tmpVec2
            .set(baseForwardX, baseForwardY, baseForwardZ)
            .addScaledVector(this._tmpRight, sx)
            .addScaledVector(this._tmpUp, sy)
            .normalize();
          this.fireProjectile(
            this._tmpVec,
            this._tmpVec2,
            w.muzzleSpeed * (pelletCount > 1 ? 0.94 + Math.random() * 0.12 : 1.0),
            'ally',
            true,
            false,
            perPelletDmg,
            null,
            {
              visualKind,
              gravity: w.gravity,
              pierce: w.pierce,
              blastRadius: w.blastRadius,
              proxRadius: w.proxRadius,
              armorMult: w.armorMult,
              falloffStart: w.falloffStart,
              falloffEnd: w.falloffEnd,
              // Count 1 shot per trigger pull for fair accuracy tracking
              countShot: pIdx === 0,
            }
          );
        }

        const flashColor =
          w.projectileKind === 'rail_cyan'
            ? 0x7dd3fc
            : w.projectileKind === 'rail_gold'
              ? 0xfde047
              : 0xffcf70;
        this.spawnMuzzleFlash(this._tmpVec, w.category === 'Shotgun' ? 1.35 : w.category === 'Launcher' ? 1.1 : 0.72, flashColor);

        events.firedGun = true;
        events.weaponSound =
          w.category === 'Shotgun'
            ? 'shotgun'
            : w.category === 'Marksman'
              ? 'sniper'
              : w.category === 'Launcher'
                ? 'launcher'
                : w.category === 'Rail'
                  ? 'rail'
                  : w.category === 'SMG'
                    ? 'smg'
                    : w.category === 'LMG'
                      ? 'lmg'
                      : 'rifle';
        events.fpsRecoilImpulse = Math.max(events.fpsRecoilImpulse, w.recoil * 3.0);
        events.shakeImpulse = Math.max(events.shakeImpulse, w.recoil * 2.5);
      }
      if (!this.exploreMode && groundInput.fireSecondary && this.missileCooldown <= 0) {
        this.missileCooldown = effectiveMissileCd;
        this._tmpDir.set(
          -Math.sin(groundInput.aimYaw) * Math.cos(groundInput.aimPitch),
          Math.sin(groundInput.aimPitch) + 0.06,
          -Math.cos(groundInput.aimYaw) * Math.cos(groundInput.aimPitch)
        ).normalize();
        this._tmpVec.set(this.footPos.x, this.footPos.y + 1.65, this.footPos.z).addScaledVector(this._tmpDir, 1.5);
        this.fireProjectile(this._tmpVec, this._tmpDir, 150, 'ally', true, true, 82 * dmgMult, this.currentLockId, {
          visualKind: 'missile',
          blastRadius: 34,
        });
        events.firedMissile = true;
        events.shakeImpulse = Math.max(events.shakeImpulse, 0.34);
      }
    } else if (active && this.mode === 'air' && !this.exploreMode) {
      if (airFirePrimary && this.primaryCooldown <= 0 && this.ammo > 0 && !this.reloading) {
        const isGunship = this.eqPlane.visualId === 'a10_warthog' || this.eqPlane.visualId === 'ac130_spectre';
        this.primaryCooldown = (isGunship ? 0.055 : 0.075) / rateMult;
        this.ammo--;
        this.playerShotSeq++;
        this._tmpDir.set(0, 0, -1).applyQuaternion(aircraftQuat).normalize();
        if (this.currentLockId !== null) {
          const tgt = this.units.find((u) => u.id === this.currentLockId && u.alive);
          if (tgt) {
            this._tmpVec2.copy(tgt.position).sub(aircraftPos).normalize();
            if (this._tmpVec2.dot(this._tmpDir) > 0.94) {
              this._tmpDir.lerp(this._tmpVec2, 0.55).normalize();
            }
          }
        }
        const wingX = isGunship ? (this.ammo % 2 === 0 ? -0.45 : 0.45) : this.ammo % 2 === 0 ? -2.2 : 2.2;
        this._tmpVec.set(wingX, isGunship ? -0.6 : 0, -3.5).applyQuaternion(aircraftQuat).add(aircraftPos);
        const isTracer = this.playerShotSeq % 2 === 0 || isGunship;
        this.fireProjectile(
          this._tmpVec,
          this._tmpDir,
          isGunship ? 470 : 420,
          'ally',
          true,
          false,
          (isGunship ? 26 : 24) * dmgMult * this.eqPlane.gunDmgMult,
          null,
          {
            visualKind: isGunship ? 'heavy_tracer' : isTracer ? 'heavy_tracer' : 'heavy_ap',
            gravity: 0.6,
            armorMult: isGunship ? 1.4 : 1.15,
          }
        );
        events.firedGun = true;
        events.weaponSound = 'air';
      }
      if (airFireSecondary && this.missileCooldown <= 0) {
        const isBomber = this.eqPlane.category === 'Bomber';
        this.missileCooldown = effectiveMissileCd;
        this._tmpDir.set(0, 0, -1).applyQuaternion(aircraftQuat).normalize();
        const salvo = isBomber ? 2 : 1;
        for (let m = 0; m < salvo; m++) {
          const mx = salvo > 1 ? (m === 0 ? -2.4 : 2.4) : 0;
          this._tmpVec.set(mx, -1.2, -3.8).applyQuaternion(aircraftQuat).add(aircraftPos);
          this.fireProjectile(
            this._tmpVec,
            this._tmpDir,
            isBomber ? 185 : 230,
            'ally',
            true,
            true,
            (isBomber ? 96 : 88) * dmgMult * this.eqPlane.missileDmgMult,
            this.currentLockId,
            {
              visualKind: isBomber && this.currentLockId === null ? 'shell' : 'missile',
              gravity: isBomber && this.currentLockId === null ? 9.5 : 0,
              blastRadius: isBomber ? 48 : 34,
            }
          );
        }
        events.firedMissile = true;
        events.shakeImpulse = Math.max(events.shakeImpulse, isBomber ? 0.36 : 0.28);
      }
    }

    // 1b. Endless Wave Survival Spawner & Wave Progression
    if (this.endlessMode && active && !this.exploreMode && !this.battleResult && !this.endlessWave30Ready) {
      if (this.endlessBetweenWaveTimer > 0) {
        this.endlessBetweenWaveTimer -= clampedDt;
        if (this.endlessBetweenWaveTimer <= 0) {
          this.clearEndlessUnits();
          this.startEndlessWave(this.endlessWave + 1);
        }
      } else if (this.endlessPendingSpawns.length > 0) {
        this.endlessSpawnTimer -= clampedDt;
        if (this.endlessSpawnTimer <= 0) {
          let activeEndless = 0;
          for (let ei = 0; ei < this.units.length; ei++) {
            if (this.units[ei].isEndlessWaveUnit && this.units[ei].alive) activeEndless++;
          }
          if (activeEndless < 16) {
            const next = this.endlessPendingSpawns.shift()!;
            this.spawnEndlessUnit(next.kind, next.isBoss);
            this.endlessSpawnTimer = 0.55;
          } else {
            this.endlessSpawnTimer = 0.4;
          }
        }
      }
    }

    // 2. Step AI Units (Streamed defenders around active frontier bases)
    let allyCount = 1;
    let enemyCount = 0;

    for (let i = 0; !this.exploreMode && i < this.units.length; i++) {
      const u = this.units[i];
      if (!u.alive) {
        if (this.endlessMode && u.faction === 'enemy') {
          continue;
        }
        if (u.isBoss && u.faction === 'enemy' && this.bossDefeated) {
          continue;
        }
        u.respawnTimer -= clampedDt;
        if (u.respawnTimer <= 0 && !this.battleResult) {
          this.respawnUnit(u);
        }
        continue;
      }

      if (u.faction === 'ally') allyCount++;
      else enemyCount++;

      // Pull distant enemy units toward the nearest uncaptured base to the player so every base feels defended
      if (u.faction === 'enemy' && !u.isBoss && !this.endlessMode) {
        const curSec = this.sectorMeshes[u.targetSectorIdx];
        if (!curSec || curSec.state.owner === 'ally' || u.position.distanceTo(playerPos) > 1900) {
          const nearIdx = this.getNearestEnemyBaseIdx(playerPos.x, playerPos.z);
          if (nearIdx >= 0 && u.targetSectorIdx !== nearIdx) {
            u.targetSectorIdx = nearIdx;
            const nb = BATTLE_SECTORS[nearIdx];
            if (u.kind !== 'jet' && u.position.distanceTo(playerPos) > 1900) {
              const ang = (u.id * 2.399) % (Math.PI * 2);
              const r = 56 + ((u.id * 37) % 85);
              const rx = nb.x + Math.cos(ang) * r;
              const rz = nb.z + Math.sin(ang) * r;
              u.position.set(rx, getSolidSurfaceHeight(rx, rz, false), rz);
              const baseTierMult = (1 + (this.warTier - 1) * 0.16) * (1 + nb.tier * 0.18) * this.activeAIProfile.hpMult;
              u.maxHp = Math.round((u.kind === 'car' ? 108 : 42) * baseTierMult);
              u.hp = u.maxHp;
            }
          }
        }
      }

      u.fireCooldown -= clampedDt;
      u.firingFlashTimer = Math.max(0, u.firingFlashTimer - clampedDt);

      const isEnemy = u.faction === 'enemy';
      const ai = this.activeAIProfile;
      let targetPos: THREE.Vector3 | null = null;
      let targetVel: THREE.Vector3 | null = null;
      let targetUnitId: number | null = null;
      let targetDist = Infinity;
      let targetIsPlayer = false;

      if (isEnemy && active) {
        const dp = u.position.distanceTo(playerPos);
        const detectRange = this.endlessMode
          ? 6000
          : (u.kind === 'jet' ? 1400 : u.kind === 'car' ? 540 : 420) * ai.detectionMult;
        if (dp < detectRange) {
          targetPos = playerPos;
          targetVel = this.playerVel;
          targetUnitId = -1;
          targetDist = dp;
          targetIsPlayer = true;
        }
      }
      for (let j = 0; j < this.units.length; j++) {
        const other = this.units[j];
        if (!other.alive || other.faction === u.faction) continue;
        const d = u.position.distanceTo(other.position);
        let weight = other.kind === u.kind ? 0.72 : 1.0;
        if (!isEnemy && this.wingmanOrder === 'attack' && this.currentLockId === other.id) {
          weight = 0.25;
        }
        if (d * weight < targetDist) {
          targetDist = d * weight;
          targetPos = other.position;
          targetVel = other.velocity;
          targetUnitId = other.id;
          targetIsPlayer = false;
        }
      }

      const secIdx = isEnemy
        ? this.getActiveEnemySectorIdx(u)
        : this.wingmanOrder === 'defend'
          ? 0
          : Math.max(0, this.getNearestEnemyBaseIdx(playerPos.x, playerPos.z));
      const sector = BATTLE_SECTORS[secIdx];
      const tierDmgBoost = isEnemy ? 1 + sector.tier * 0.12 : 1;

      if (u.kind === 'jet' && u.jetRig) {
        let goalX =
          !isEnemy && this.wingmanOrder === 'follow' && !targetPos
            ? playerPos.x + Math.cos(elapsed * 0.55 + u.orbitPhase) * 190
            : targetPos
              ? targetPos.x
              : sector.x + Math.cos(elapsed * 0.4 + u.orbitPhase) * 520;
        let goalZ =
          !isEnemy && this.wingmanOrder === 'follow' && !targetPos
            ? playerPos.z + Math.sin(elapsed * 0.55 + u.orbitPhase) * 190
            : targetPos
              ? targetPos.z
              : sector.z + Math.sin(elapsed * 0.4 + u.orbitPhase) * 520;
        const terrainAt = Math.max(WATER_LEVEL, getSurfaceHeight(u.position.x, u.position.z));
        let desiredAlt = Math.max(terrainAt + 145, targetPos ? Math.max(targetPos.y, 190) : 290 + Math.sin(elapsed + u.orbitPhase) * 70);

        if (isEnemy && targetPos && targetIsPlayer && targetDist < 420 && ai.evasionChance > 0) {
          const breakWave = Math.sin(elapsed * (1.8 + ai.tier * 0.25) + u.id);
          const breakAmt = 260 * ai.evasionChance;
          goalX += Math.cos(u.yaw) * breakWave * breakAmt;
          goalZ += -Math.sin(u.yaw) * breakWave * breakAmt;
          desiredAlt = Math.max(terrainAt + 145, desiredAlt + Math.cos(elapsed * (1.4 + ai.tier * 0.2) + u.id) * 110 * ai.evasionChance);
        }

        const desiredYaw = Math.atan2(-(goalX - u.position.x), -(goalZ - u.position.z));
        const yawDiff = ((desiredYaw - u.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        const maxTurn = 1.25 * (isEnemy ? ai.turnRateMult : 1);
        u.yaw += THREE.MathUtils.clamp(yawDiff, -maxTurn * clampedDt, maxTurn * clampedDt);
        u.roll = THREE.MathUtils.lerp(u.roll, THREE.MathUtils.clamp(-yawDiff * 1.4, -1.05, 1.05), 1 - Math.exp(-5 * clampedDt));
        const altErr = desiredAlt - u.position.y;
        u.pitch = THREE.MathUtils.lerp(u.pitch, THREE.MathUtils.clamp(altErr * 0.008, -0.45, 0.45), 1 - Math.exp(-4 * clampedDt));

        const spd = (74 + (isEnemy ? sector.tier * 3.5 : 0)) * (isEnemy ? ai.speedMult : 1);
        u.velocity.set(
          -Math.sin(u.yaw) * Math.cos(u.pitch) * spd,
          Math.sin(u.pitch) * spd,
          -Math.cos(u.yaw) * Math.cos(u.pitch) * spd
        );
        u.position.addScaledVector(u.velocity, clampedDt);
        if (u.position.y < terrainAt + 80) u.position.y = terrainAt + 80;

        u.jetRig.root.position.copy(u.position);
        u.jetRig.root.rotation.order = 'YXZ';
        u.jetRig.root.rotation.set(u.pitch, u.yaw, u.roll);
        u.jetRig.afterburner.scale.set(1, 1, 0.85 + Math.sin(elapsed * 42 + u.id) * 0.22);

        const jetFireRange = 980 * (isEnemy ? ai.detectionMult : 1);
        if (active && targetPos && targetDist < jetFireRange && u.fireCooldown <= 0) {
          const baseCd = Math.max(0.7, (targetIsPlayer ? 1.65 : 1.15) - sector.tier * 0.08);
          u.fireCooldown = isEnemy ? Math.max(0.45, baseCd / ai.fireRateMult) : baseCd;
          const projSpd = 240 * (isEnemy ? ai.projectileSpeedMult : 1);
          const leadT = isEnemy && targetVel ? Math.min(1.6, targetDist / projSpd) * ai.leadAccuracy : 0;
          this._tmpVec2.copy(targetPos);
          if (targetVel && leadT > 0) this._tmpVec2.addScaledVector(targetVel, leadT);
          const fireMissile = isEnemy && targetDist < 900 && Math.random() < ai.missileChance;
          if (fireMissile) {
            this._tmpDir.copy(this._tmpVec2).sub(u.position).normalize();
            this._tmpVec.copy(u.position).addScaledVector(this._tmpDir, 7.5);
            this.fireProjectile(this._tmpVec, this._tmpDir, Math.max(195, projSpd * 0.82), u.faction, false, true, (targetIsPlayer ? 12 : 24) * tierDmgBoost, targetUnitId);
          } else {
            const bursts = isEnemy ? ai.burstCount : 1;
            for (let b = 0; b < bursts; b++) {
              this._tmpDir.copy(this._tmpVec2).sub(u.position).normalize();
              if (bursts > 1) {
                const spread = 0.032 * (1 - ai.leadAccuracy * 0.5);
                this._tmpDir.x += (Math.random() - 0.5) * spread;
                this._tmpDir.y += (Math.random() - 0.5) * spread;
                this._tmpDir.z += (Math.random() - 0.5) * spread;
                this._tmpDir.normalize();
              }
              this._tmpVec.copy(u.position).addScaledVector(this._tmpDir, 7 + b * 2.5);
              this.fireProjectile(this._tmpVec, this._tmpDir, projSpd, u.faction, false, false, (targetIsPlayer ? 5 : 14) * tierDmgBoost);
            }
          }
        }
      } else if (u.kind === 'car' && u.carRig) {
        let goalX = sector.x + Math.cos(elapsed * 0.22 + u.orbitPhase) * 110;
        let goalZ = sector.z + Math.sin(elapsed * 0.22 + u.orbitPhase) * 110;
        if (isEnemy && targetPos && targetDist < 420 && ai.evasionChance > 0.1) {
          const flankAng = elapsed * (0.45 + ai.tier * 0.08) + u.orbitPhase;
          const standoff = 135;
          goalX = targetPos.x + Math.cos(flankAng) * standoff;
          goalZ = targetPos.z + Math.sin(flankAng) * standoff;
        }
        const desiredYaw = Math.atan2(-(goalX - u.position.x), -(goalZ - u.position.z));
        const yawDiff = ((desiredYaw - u.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        const maxTurn = 1.1 * (isEnemy ? ai.turnRateMult : 1);
        u.yaw += THREE.MathUtils.clamp(yawDiff, -maxTurn * clampedDt, maxTurn * clampedDt);
        const spd = (targetPos && targetDist < 120 ? 7 : 14) * (isEnemy ? ai.speedMult : 1);

        const prevX = u.position.x;
        const prevZ = u.position.z;
        const nx = u.position.x - Math.sin(u.yaw) * spd * clampedDt;
        const nz = u.position.z - Math.cos(u.yaw) * spd * clampedDt;
        let carTopY = -Infinity;
        if (getSolidSurfaceHeight(nx, nz, false) > WATER_LEVEL + 1.5) {
          const c = resolveGroundCollision(nx, u.position.y, nz, 2.8, 3.0, false);
          u.position.x = c.x;
          u.position.z = c.z;
          carTopY = c.topY;
          if (c.hit) u.yaw += 1.5 * clampedDt;
        } else {
          u.yaw += 1.6 * clampedDt;
        }
        const carTerrainY = Math.max(WATER_LEVEL + 0.2, getSurfaceHeight(u.position.x, u.position.z));
        u.position.y = carTopY > carTerrainY ? carTopY : carTerrainY;
        u.velocity.set((u.position.x - prevX) / Math.max(0.008, clampedDt), 0, (u.position.z - prevZ) / Math.max(0.008, clampedDt));
        u.carRig.root.position.copy(u.position);
        u.carRig.root.rotation.y = u.yaw;
        for (const w of u.carRig.wheels) w.rotation.x -= spd * clampedDt * 1.3;

        const carFireRange = 420 * (isEnemy ? ai.detectionMult : 1);
        if (targetPos && targetDist < carFireRange) {
          const projSpd = 140 * (isEnemy ? ai.projectileSpeedMult : 1);
          const leadT = isEnemy && targetVel ? Math.min(1.4, targetDist / projSpd) * ai.leadAccuracy : 0;
          this._tmpVec2.set(targetPos.x, targetPos.y + 1.5, targetPos.z);
          if (targetVel && leadT > 0) this._tmpVec2.addScaledVector(targetVel, leadT);
          const tYaw = Math.atan2(-(this._tmpVec2.x - u.position.x), -(this._tmpVec2.z - u.position.z));
          u.carRig.turretPivot.rotation.y = tYaw - u.yaw;
          if (active && u.fireCooldown <= 0) {
            const baseCd = Math.max(0.8, (targetIsPlayer ? 1.85 : 1.25) - sector.tier * 0.1);
            u.fireCooldown = isEnemy ? Math.max(0.5, baseCd / ai.fireRateMult) : baseCd;
            const fireMissile = isEnemy && Math.random() < ai.missileChance * 0.7;
            this._tmpDir.copy(this._tmpVec2).sub(u.position).normalize();
            this._tmpVec.set(u.position.x, u.position.y + 3.0, u.position.z).addScaledVector(this._tmpDir, 3);
            if (fireMissile) {
              this.fireProjectile(this._tmpVec, this._tmpDir, Math.max(135, projSpd * 0.9), u.faction, false, true, (targetIsPlayer ? 11 : 24) * tierDmgBoost, targetUnitId);
            } else {
              const bursts = isEnemy ? Math.min(2, ai.burstCount) : 1;
              for (let b = 0; b < bursts; b++) {
                this._tmpDir.copy(this._tmpVec2).sub(u.position).normalize();
                if (bursts > 1) {
                  this._tmpDir.x += (Math.random() - 0.5) * 0.025;
                  this._tmpDir.z += (Math.random() - 0.5) * 0.025;
                  this._tmpDir.normalize();
                }
                this.fireProjectile(this._tmpVec, this._tmpDir, projSpd, u.faction, false, false, (targetIsPlayer ? 6 : 16) * tierDmgBoost);
              }
            }
          }
        }
      } else if (u.kind === 'soldier' && u.soldierRig) {
        const goalX = sector.x + Math.cos(u.orbitPhase) * 80;
        const goalZ = sector.z + Math.sin(u.orbitPhase) * 80;
        const dGoal = Math.hypot(goalX - u.position.x, goalZ - u.position.z);
        let spd = 0;
        const prevX = u.position.x;
        const prevZ = u.position.z;
        let soldierTopY = -Infinity;
        if (dGoal > 14 && !(targetPos && targetDist < 85)) {
          const moveYaw = Math.atan2(-(goalX - u.position.x), -(goalZ - u.position.z));
          u.yaw = moveYaw;
          spd = 6.2 * (isEnemy ? ai.speedMult : 1);
          const nx = u.position.x - Math.sin(u.yaw) * spd * clampedDt;
          const nz = u.position.z - Math.cos(u.yaw) * spd * clampedDt;
          if (getSolidSurfaceHeight(nx, nz, false) > WATER_LEVEL + 0.8) {
            const c = resolveGroundCollision(nx, u.position.y, nz, 0.8, 1.8, false);
            u.position.x = c.x;
            u.position.z = c.z;
            soldierTopY = c.topY;
          }
        } else if (targetPos) {
          u.yaw = Math.atan2(-(targetPos.x - u.position.x), -(targetPos.z - u.position.z));
          if (isEnemy && ai.evasionChance > 0.12 && targetDist < 190) {
            const strafeDir = Math.sin(elapsed * (1.8 + ai.tier * 0.28) + u.id) >= 0 ? 1 : -1;
            const strafeYaw = u.yaw + (Math.PI / 2) * strafeDir;
            spd = 5.0 * ai.speedMult * ai.evasionChance;
            const nx = u.position.x - Math.sin(strafeYaw) * spd * clampedDt;
            const nz = u.position.z - Math.cos(strafeYaw) * spd * clampedDt;
            if (getSolidSurfaceHeight(nx, nz, false) > WATER_LEVEL + 0.8) {
              const c = resolveGroundCollision(nx, u.position.y, nz, 0.8, 1.8, false);
              u.position.x = c.x;
              u.position.z = c.z;
              soldierTopY = c.topY;
            }
          }
        } else {
          const c = resolveGroundCollision(u.position.x, u.position.y, u.position.z, 0.8, 1.8, false);
          u.position.x = c.x;
          u.position.z = c.z;
          soldierTopY = c.topY;
        }
        const sTerrainY = Math.max(WATER_LEVEL + 0.1, getSurfaceHeight(u.position.x, u.position.z));
        u.position.y = soldierTopY > sTerrainY ? soldierTopY : sTerrainY;
        u.velocity.set((u.position.x - prevX) / Math.max(0.008, clampedDt), 0, (u.position.z - prevZ) / Math.max(0.008, clampedDt));
        u.soldierRig.root.position.copy(u.position);
        u.soldierRig.root.rotation.y = u.yaw;
        u.soldierRig.animateWalk(spd, elapsed + u.id * 0.7, u.firingFlashTimer > 0);

        const soldierFireRange = 260 * (isEnemy ? ai.detectionMult : 1);
        if (active && targetPos && targetDist < soldierFireRange && u.fireCooldown <= 0) {
          const baseCd = Math.max(0.5, (targetIsPlayer ? 1.15 : 0.8) - sector.tier * 0.06 + Math.random() * 0.22);
          u.fireCooldown = isEnemy ? Math.max(0.32, baseCd / ai.fireRateMult) : baseCd;
          u.firingFlashTimer = 0.12;
          const projSpd = 125 * (isEnemy ? ai.projectileSpeedMult : 1);
          const leadT = isEnemy && targetVel ? Math.min(1.0, targetDist / projSpd) * ai.leadAccuracy : 0;
          this._tmpVec2.set(targetPos.x, targetPos.y + 1.3, targetPos.z);
          if (targetVel && leadT > 0) this._tmpVec2.addScaledVector(targetVel, leadT);
          const bursts = isEnemy ? ai.burstCount : 1;
          for (let b = 0; b < bursts; b++) {
            this._tmpDir.copy(this._tmpVec2).sub(u.position).normalize();
            if (bursts > 1) {
              const spread = 0.036 * (1 - ai.leadAccuracy * 0.45);
              this._tmpDir.x += (Math.random() - 0.5) * spread;
              this._tmpDir.y += (Math.random() - 0.5) * spread;
              this._tmpDir.z += (Math.random() - 0.5) * spread;
              this._tmpDir.normalize();
            }
            this._tmpVec.set(u.position.x, u.position.y + 1.5, u.position.z).addScaledVector(this._tmpDir, 1.2 + b * 0.8);
            this.fireProjectile(this._tmpVec, this._tmpDir, projSpd, u.faction, false, false, (targetIsPlayer ? 3 : 8) * tierDmgBoost);
          }
        }
      }
    }

    // 3. Step Projectiles with SOLID TERRAIN & BUILDING COVER BLOCKING
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= clampedDt;

      if (p.isMissile && p.targetId !== null) {
        if (p.targetId === -1 && p.faction === 'enemy' && active && !this.exploreMode) {
          const speed = p.velocity.length();
          this._tmpVec.copy(playerPos).sub(p.position).normalize();
          const turnRate = 2.1 + this.activeAIProfile.tier * 0.14;
          this._tmpDir.copy(p.velocity).normalize().lerp(this._tmpVec, 1 - Math.exp(-turnRate * clampedDt)).normalize();
          p.velocity.copy(this._tmpDir).multiplyScalar(speed);
        } else {
          const tgt = this.units.find((u) => u.id === p.targetId && u.alive);
          if (tgt) {
            const speed = p.velocity.length();
            this._tmpVec.copy(tgt.position).sub(p.position).normalize();
            this._tmpDir.copy(p.velocity).normalize().lerp(this._tmpVec, 1 - Math.exp(-6.5 * clampedDt)).normalize();
            p.velocity.copy(this._tmpDir).multiplyScalar(speed);
          }
        }
      }

      const prevX = p.position.x;
      const prevY = p.position.y;
      const prevZ = p.position.z;
      if (p.gravity > 0) {
        p.velocity.y -= p.gravity * clampedDt;
      }
      p.position.addScaledVector(p.velocity, clampedDt);
      p.mesh.position.copy(p.position);
      this._tmpVec.copy(p.position).add(p.velocity);
      p.mesh.lookAt(this._tmpVec);

      // Subtle trailing exhaust smoke behind flying missiles, grenades & shells
      if (p.isMissile || p.visualKind === 'grenade' || p.visualKind === 'shell') {
        p.trailTimer -= clampedDt;
        if (p.trailTimer <= 0 && p.position.distanceTo(playerPos) < 480) {
          p.trailTimer = p.isMissile ? 0.045 : 0.075;
          this.spawnSmokePuff(
            p.position,
            p.isMissile ? 0.72 : 0.42,
            p.isMissile ? 0xe2e8f0 : 0x94a3b8
          );
        }
      }

      const groundYAtProj = Math.max(WATER_LEVEL, getSurfaceHeight(p.position.x, p.position.z));
      let remove = p.life <= 0 || p.position.y < groundYAtProj;
      let blastTriggered = false;
      const isExplosive = p.isMissile || p.blastRadius > 0;

      // Ground splash spark for regular bullets hitting dirt/water
      if (remove && p.position.y < groundYAtProj && !isExplosive && p.fromPlayer && p.position.distanceTo(playerPos) < 280) {
        this._tmpVec3.set(p.position.x, groundYAtProj + 0.15, p.position.z);
        this.spawnImpactSpark(this._tmpVec3, p.visualKind === 'pellet' ? 0.35 : 0.55, 0xfde047);
      }

      // Check solid building/bunker/mountain cover impact
      if (!remove) {
        const coverHit = sweepSphereVsWorld(prevX, prevY, prevZ, p.position.x, p.position.y, p.position.z, 0.5, this.exploreMode);
        if (coverHit.hit) {
          remove = true;
          this._tmpVec3.set(coverHit.hx, coverHit.hy, coverHit.hz);
          if (isExplosive) {
            blastTriggered = true;
            const bRad = p.blastRadius > 0 ? p.blastRadius : 34;
            this.spawnExplosion(this._tmpVec3, Math.max(0.55, bRad / 36));
            events.explosion = true;
            this.applyBlastDamage(
              this._tmpVec3,
              bRad,
              Math.max(38, p.damage * 0.9),
              p.faction,
              Boolean(p.fromPlayer),
              playerPos,
              aircraftQuat,
              events,
              undefined,
              active
            );
          } else if (p.fromPlayer && p.position.distanceTo(playerPos) < 420) {
            this.spawnImpactSpark(this._tmpVec3, p.visualKind === 'rail_gold' ? 0.95 : p.visualKind === 'rail_cyan' ? 0.72 : 0.5, p.visualKind === 'rail_cyan' ? 0x38bdf8 : 0xfde047);
          }
        }
      }

      // Check swept segment hits on AI units (so hyper-velocity .50 BMG / Rail slugs never tunnel!)
      if (!remove) {
        const segX = p.position.x - prevX;
        const segY = p.position.y - prevY;
        const segZ = p.position.z - prevZ;
        const segLenSq = segX * segX + segY * segY + segZ * segZ;

        for (let j = 0; j < this.units.length; j++) {
          const u = this.units[j];
          if (!u.alive || u.faction === p.faction) continue;
          if (p.hitIds && p.hitIds.includes(u.id)) continue;

          // Closest point on projectile travel segment [prev -> current] to unit center
          let t = 1;
          if (segLenSq > 0.0001) {
            t =
              ((u.position.x - prevX) * segX +
                (u.position.y - prevY) * segY +
                (u.position.z - prevZ) * segZ) /
              segLenSq;
            if (t < 0) t = 0;
            else if (t > 1) t = 1;
          }
          const cx = prevX + segX * t;
          const cy = prevY + segY * t;
          const cz = prevZ + segZ * t;
          const distToUnit = Math.hypot(cx - u.position.x, cy - u.position.y, cz - u.position.z);

          // Proximity airburst fuse (XM25 grenade & AA flak)
          if (p.proxRadius > 0 && distToUnit < p.proxRadius) {
            remove = true;
            blastTriggered = true;
            this._tmpVec3.set(cx, cy, cz);
            const bRad = Math.max(16, p.blastRadius);
            this.spawnExplosion(this._tmpVec3, Math.max(0.55, bRad / 32));
            events.explosion = true;
            this.applyBlastDamage(
              this._tmpVec3,
              bRad,
              Math.max(24, p.damage * 0.95),
              p.faction,
              Boolean(p.fromPlayer),
              playerPos,
              aircraftQuat,
              events,
              undefined,
              active
            );
            break;
          }

          const hitRad = u.kind === 'jet' ? (p.isMissile ? 19 : 13) : u.kind === 'car' ? (p.isMissile ? 12 : 7.5) : p.isMissile ? 9 : 4.2;
          if (distToUnit < hitRad) {
            // Realistic distance falloff (shotgun scatter strong close, softens at range)
            let dmgMultDist = 1.0;
            if (p.falloffEnd > p.falloffStart) {
              const travel = p.position.distanceTo(p.origin);
              if (travel > p.falloffStart) {
                const frac = Math.min(1, (travel - p.falloffStart) / (p.falloffEnd - p.falloffStart));
                dmgMultDist = 1.0 - frac * 0.68;
              }
            }
            const armorFactor = u.kind === 'soldier' ? 1.0 : p.armorMult;
            const dealtDmg = p.damage * dmgMultDist * armorFactor;
            u.hp -= dealtDmg;

            if (p.fromPlayer) {
              this.hitMarkerTimer = 0.22;
              this.shotsHit++;
              events.hitConfirmed = true;
              this._tmpVec3.set(cx, cy, cz);
              const spColor =
                p.visualKind === 'rail_cyan'
                  ? 0x38bdf8
                  : p.visualKind === 'rail_gold'
                    ? 0xfde047
                    : 0xffa838;
              this.spawnImpactSpark(this._tmpVec3, p.visualKind === 'pellet' ? 0.38 : 0.68, spColor);
              if (u.hp > 0) {
                const isCrit = p.isMissile || p.pierceLeft > 0 || u.hp < u.maxHp * 0.4;
                this.hitCallout = isCrit
                  ? p.pierceLeft > 0
                    ? 'ARMOR PIERCED · THROUGH-SHOT'
                    : 'CRITICAL HIT · MODULE DAMAGED'
                  : 'HIT · ARMOR PENETRATED';
                this.hitCalloutTimer = 1.4;
              }
            }
            if (u.hp <= 0) {
              this.registerUnitKill(u, p.faction, Boolean(p.fromPlayer), playerPos, events, false);
              if (u.kind !== 'soldier') {
                blastTriggered = true;
                const blastRad = u.isBoss ? 65 : u.kind === 'jet' ? 46 : 34;
                const blastDmg = u.isBoss ? 95 : u.kind === 'jet' ? 65 : 52;
                this.applyBlastDamage(
                  u.position,
                  blastRad,
                  blastDmg,
                  p.faction,
                  Boolean(p.fromPlayer),
                  playerPos,
                  aircraftQuat,
                  events,
                  u.id,
                  active
                );
              }
            } else if (isExplosive) {
              blastTriggered = true;
              const bRad = p.blastRadius > 0 ? p.blastRadius : 30;
              this.spawnExplosion(p.position, Math.max(0.5, bRad / 32));
              events.explosion = true;
              this.applyBlastDamage(
                p.position,
                bRad,
                Math.max(24, p.damage * 0.7),
                p.faction,
                Boolean(p.fromPlayer),
                playerPos,
                aircraftQuat,
                events,
                u.id,
                active
              );
            }

            if (!isExplosive && p.pierceLeft > 0 && p.hitIds) {
              p.pierceLeft--;
              p.hitIds.push(u.id);
              // Keep flying straight through to pierce the next enemy in line!
              continue;
            }
            remove = true;
            break;
          }
        }
      }

      // Check hits on player (disabled in Explore Mode)
      if (!remove && active && !this.exploreMode && p.faction === 'enemy') {
        const pHitRad = this.mode === 'air' ? 9.5 : this.mode === 'car' ? 4.2 : 1.9;
        if (p.position.distanceTo(playerPos) < pHitRad) {
          this.playerHp = Math.max(0, this.playerHp - p.damage * this.enemyDamageMult);
          const worldAngle = Math.atan2(-p.velocity.x, -p.velocity.z);
          this._tmpDir.set(0, 0, -1).applyQuaternion(aircraftQuat);
          const playerYaw = this.mode === 'air' ? Math.atan2(-this._tmpDir.x, -this._tmpDir.z) : this.mode === 'car' ? this.carYaw : this.footYaw;
          this.hitFromAngleDeg = ((THREE.MathUtils.radToDeg(worldAngle - playerYaw) % 360) + 360) % 360;
          this.hitFromTimer = 0.72;
          events.playerHit = true;
          events.shakeImpulse = Math.max(events.shakeImpulse, 0.38);
          remove = true;
          if (this.playerHp <= 0) {
            this.spawnExplosion(playerPos, 1.9);
            this.streakCount = 0;
            this.streakTimer = 0;
            events.explosion = true;
            events.playerDied = true;
            events.shakeImpulse = 1.0;
          }
        }
      }

      if (remove) {
        if (isExplosive && !blastTriggered && (p.isMissile || p.life > 0 || p.position.y <= groundYAtProj)) {
          const bRad = p.blastRadius > 0 ? p.blastRadius : 34;
          this.spawnExplosion(p.position, Math.max(0.55, bRad / 32));
          events.explosion = true;
          this.applyBlastDamage(
            p.position,
            bRad,
            Math.max(28, p.damage * 0.85),
            p.faction,
            Boolean(p.fromPlayer),
            playerPos,
            aircraftQuat,
            events,
            undefined,
            active
          );
        }
        this.group.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // 3b. Mutual Collision Explosions (if something hits something else, both explode!)
    if (!active || this.exploreMode) {
      this.hasLastAirPos = false;
    } else {
      let playerAirSpeed = 0;
      if (this.mode === 'air') {
        if (this.hasLastAirPos && clampedDt > 0.001) {
          const jumpDist = this.lastAirPos.distanceTo(playerPos);
          // Ignore single-frame teleports / spawns / mode switches when estimating collision speed
          if (jumpDist <= 180 * clampedDt) {
            playerAirSpeed = jumpDist / clampedDt;
          }
        }
        this.lastAirPos.copy(playerPos);
        this.hasLastAirPos = true;
      } else {
        this.hasLastAirPos = false;
      }

      const pRad = this.mode === 'air' ? 8.0 : this.mode === 'car' ? 3.8 : 1.4;
      const pSpeed =
        this.mode === 'air'
          ? playerAirSpeed
          : this.mode === 'car'
            ? Math.abs(this.carSpeed)
            : Math.abs(this.footSpeed);

      // Player vs AI unit collisions
      if (this.playerHp > 0 && !events.playerDied) {
        for (const u of this.units) {
          if (!u.alive) continue;
          if (this.mode === 'foot' && u.kind === 'soldier') continue;
          const uRad = u.kind === 'jet' ? 9.0 : u.kind === 'car' ? 4.0 : 1.6;
          const dist = playerPos.distanceTo(u.position);
          if (dist >= pRad + uRad) continue;
          const uSpeed = u.velocity.length();
          const minSpeed = this.mode === 'air' || u.kind === 'jet' ? 12 : 10;
          if (Math.max(pSpeed, uSpeed) < minSpeed) continue;
          // Avoid instant accidental runway collision with parked/slow allied vehicles
          if (u.faction === 'ally' && u.kind !== 'jet' && this.mode !== 'air' && pSpeed < 16) continue;

          // Tank/plane hitting a foot soldier: only the foot soldier dies, never the tank or plane!
          if (this.mode !== 'foot' && u.kind === 'soldier') {
            this.spawnImpactSpark(u.position, 0.72, 0xfde047);
            this.registerUnitKill(u, 'ally', u.faction === 'enemy', playerPos, events);
            if (u.faction === 'enemy') {
              this.hitMarkerTimer = 0.22;
              events.hitConfirmed = true;
            }
            events.shakeImpulse = Math.max(events.shakeImpulse, 0.18);
            continue;
          }

          // Foot player hit by a tank or plane: only the foot player dies, not the tank or plane!
          if (this.mode === 'foot' && u.kind !== 'soldier') {
            this.playerHp = 0;
            this.spawnImpactSpark(playerPos, 0.85, 0xffa838);
            this.streakCount = 0;
            this.streakTimer = 0;
            events.playerHit = true;
            events.playerDied = true;
            events.shakeImpulse = 0.75;
            break;
          }

          // Vehicle/aircraft vs vehicle/aircraft mutual crash explosion
          this.spawnExplosion(u.position, u.kind === 'jet' ? 1.65 : 1.15);
          this.registerUnitKill(u, 'environment', u.faction === 'enemy', playerPos, events);
          this.playerHp = 0;
          this.spawnExplosion(playerPos, this.mode === 'air' ? 1.9 : 1.45);
          this.streakCount = 0;
          this.streakTimer = 0;
          events.explosion = true;
          events.explosionNear = true;
          events.playerDied = true;
          events.shakeImpulse = 1.0;
          break;
        }
      }

      // AI vs AI unit collisions (opposite factions, or any jet crashing into a vehicle)
      const nUnits = this.units.length;
      for (let i = 0; i < nUnits; i++) {
        const a = this.units[i];
        if (!a.alive) continue;
        const rA = a.kind === 'jet' ? 8.5 : a.kind === 'car' ? 3.8 : 1.4;
        for (let j = i + 1; j < nUnits; j++) {
          const b = this.units[j];
          if (!b.alive) continue;
          if (a.kind === 'soldier' && b.kind === 'soldier') continue;
          const sameFaction = a.faction === b.faction;
          const jetVsCar = (a.kind === 'jet' && b.kind === 'car') || (a.kind === 'car' && b.kind === 'jet');
          if (sameFaction && !jetVsCar) continue;
          const rB = b.kind === 'jet' ? 8.5 : b.kind === 'car' ? 3.8 : 1.4;
          const dx = a.position.x - b.position.x;
          const dy = a.position.y - b.position.y;
          const dz = a.position.z - b.position.z;
          const hitDist = rA + rB;
          if (dx * dx + dy * dy + dz * dz >= hitDist * hitDist) continue;
          const relSpeed = Math.hypot(
            a.velocity.x - b.velocity.x,
            a.velocity.y - b.velocity.y,
            a.velocity.z - b.velocity.z
          );
          const minRel = a.kind === 'jet' || b.kind === 'jet' ? 16 : 9;
          if (relSpeed < minRel) continue;

          // Tank/plane vs foot soldier: only the foot soldier dies!
          if (a.kind === 'soldier' && b.kind !== 'soldier') {
            this.spawnImpactSpark(a.position, 0.65, 0xffa838);
            this.registerUnitKill(a, b.faction, false, playerPos, events);
            break;
          }
          if (b.kind === 'soldier' && a.kind !== 'soldier') {
            this.spawnImpactSpark(b.position, 0.65, 0xffa838);
            this.registerUnitKill(b, a.faction, false, playerPos, events);
            continue;
          }

          this.spawnExplosion(a.position, a.kind === 'jet' ? 1.55 : 1.1);
          this.spawnExplosion(b.position, b.kind === 'jet' ? 1.55 : 1.1);
          this.registerUnitKill(a, 'environment', false, playerPos, events);
          this.registerUnitKill(b, 'environment', false, playerPos, events);
          events.explosion = true;
          if (a.position.distanceTo(playerPos) < 620 || b.position.distanceTo(playerPos) < 620) {
            events.explosionNear = true;
          }
          break;
        }
      }
    }

    // 4. Step Explosion VFX
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const fx = this.explosions[i];
      fx.life += clampedDt;
      const t = fx.life / fx.maxLife;
      if (t >= 1) {
        this.group.remove(fx.group);
        (fx.flash.material as THREE.Material).dispose();
        (fx.ring.material as THREE.Material).dispose();
        this.explosions.splice(i, 1);
        continue;
      }
      if (fx.kind === 'smoke') {
        fx.flash.scale.setScalar(fx.scaleBase * (1 + t * 2.8));
        (fx.flash.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.42;
      } else if (fx.kind === 'muzzle') {
        const s = fx.scaleBase * (0.7 + (1 - t) * 1.4);
        fx.flash.scale.setScalar(s);
        fx.flash.rotation.z = t * 5;
        (fx.flash.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.92;
        fx.ring.scale.setScalar(s * 0.85);
        (fx.ring.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.48;
      } else if (fx.kind === 'spark') {
        const s = fx.scaleBase * (1 + t * 3.8);
        fx.flash.scale.setScalar(s);
        (fx.flash.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.95;
        fx.ring.scale.setScalar(s * 1.35);
        (fx.ring.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.65;
      } else {
        const s = fx.scaleBase * (1 + t * 18);
        fx.flash.scale.setScalar(s * 0.65);
        (fx.flash.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.95;
        fx.ring.scale.setScalar(s * 1.15);
        (fx.ring.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.72;
      }
    }

    // 5. 16-Base Conquest Loop (1 Allied HQ vs 15 Progressive Enemy Bases — Permanent Capture!)
    let allyBases = 0;
    let activeBase: CombatTelemetry['activeBase'] = null;
    let nextTargetBase: CombatTelemetry['nextTargetBase'] = null;
    let bestTargetDist = Infinity;
    let inSecuredBase = false;
    let securedBaseName: string | null = null;
    let bestSecuredDist = Infinity;

    if (this.endlessMode && this.endlessAirportBases.length > 0) {
      for (let i = 0; i < this.endlessAirportBases.length; i++) {
        const eb = this.endlessAirportBases[i];
        const dp = Math.hypot(playerPos.x - eb.state.x, playerPos.z - eb.state.z);
        eb.state.distanceM = Math.round(dp);
        eb.baseRig.radarDish.rotation.y = elapsed * 0.9 + i;
        eb.baseRig.flagMesh.rotation.y = Math.sin(elapsed * 3.1 + i) * 0.16;

        if (dp <= eb.radius && dp < bestSecuredDist) {
          bestSecuredDist = dp;
          inSecuredBase = true;
          securedBaseName = eb.state.code;
          activeBase = {
            code: eb.state.code,
            name: eb.state.name,
            reward: 'Allied Base · Air / Tank / Foot',
            owner: 'ally',
            progress: 1,
            tier: 0,
            tierLabel: 'Allied Airport Base',
            garrisonAlive: 0,
            garrisonMax: 0,
            inRepairZone: true,
            raidAirDone: false,
            raidCarDone: false,
            raidFootDone: false,
          };
          if (active) {
            this.playerHp = Math.min(
              this.playerMaxHp,
              this.playerHp + 12 * (this.armory.repairMult + this.eqDuty.repairBonus) * clampedDt
            );
          }
        }

        // Automated allied defense turret at each airport base
        if (active) {
          eb.turretCooldown -= clampedDt;
          let tTarget: THREE.Vector3 | null = null;
          let tDist = 620;
          for (const u of this.units) {
            if (!u.alive || u.faction !== 'enemy') continue;
            const d = u.position.distanceTo(eb.baseRig.turretWorldPos);
            if (d < tDist) {
              tDist = d;
              tTarget = u.position;
            }
          }
          if (tTarget) {
            eb.baseRig.turretPivot.rotation.y = Math.atan2(
              -(tTarget.x - eb.baseRig.turretWorldPos.x),
              -(tTarget.z - eb.baseRig.turretWorldPos.z)
            );
            if (eb.turretCooldown <= 0) {
              eb.turretCooldown = 1.05;
              this._tmpDir.copy(tTarget).sub(eb.baseRig.turretWorldPos).normalize();
              this._tmpVec.copy(eb.baseRig.turretWorldPos).addScaledVector(this._tmpDir, 4.5);
              this.fireProjectile(this._tmpVec, this._tmpDir, 195, 'ally', false, false, 20);
            }
          }
        }
      }
    }

    for (let i = 0; !this.endlessMode && i < this.sectorMeshes.length; i++) {
      if (this.onlineBattleMode && i === 0) continue;
      const sm = this.sectorMeshes[i];
      const def = BATTLE_SECTORS[i];
      const dp = Math.hypot(playerPos.x - def.x, playerPos.z - def.z);
      sm.state.distanceM = Math.round(dp);
      const insideRect = isPointInBaseRect(playerPos.x, playerPos.z, def.x, def.z, BASE_CAPTURE_RECTS[i]);

      if (sm.state.owner === 'ally' && insideRect && dp < bestSecuredDist) {
        bestSecuredDist = dp;
        inSecuredBase = true;
        securedBaseName = sm.state.code === 'HQ' ? 'HQ' : sm.state.code;
      }

      if (sm.state.owner !== 'ally' && dp < bestTargetDist) {
        bestTargetDist = dp;
        const bearing = (Math.round(THREE.MathUtils.radToDeg(Math.atan2(def.x - playerPos.x, -(def.z - playerPos.z)))) + 360) % 360;
        nextTargetBase = {
          code: sm.state.code,
          name: sm.state.name,
          tier: def.tier,
          tierLabel: def.tierLabel,
          distM: Math.round(dp),
          bearingDeg: bearing,
          garrisonAlive: sm.state.garrisonAlive,
        };
      }

      sm.baseRig.radarDish.rotation.y = elapsed * 0.9 + i;
      sm.baseRig.flagMesh.rotation.y = Math.sin(elapsed * 3.1 + i) * 0.16;

      let playerInside = false;
      if (active && !this.exploreMode && insideRect) {
        playerInside = true;
        if (sm.state.owner !== 'ally') {
          if (this.onlineBattleMode && this.onlineBattleRivalBases.has(sm.state.code)) {
            continue;
          }
          if (this.mode === 'air' && !sm.raidAirDone) {
            sm.raidAirDone = true;
            events.raidStageCompleted = 'Air Strike';
            this.lastEvent = `${sm.state.code}: Air Strike logged! Switch to Tank (2) to breach`;
            this.lastEventTimer = 3.5;
          } else if (this.mode === 'car' && !sm.raidCarDone) {
            sm.raidCarDone = true;
            events.raidStageCompleted = 'Tank Breach';
            this.lastEvent = `${sm.state.code}: Perimeter breached! Go On Foot (3) to secure`;
            this.lastEventTimer = 3.5;
          } else if (this.mode === 'foot' && !sm.raidFootDone) {
            sm.raidFootDone = true;
            events.raidStageCompleted = 'Foot Assault';
            this.lastEvent = `${sm.state.code}: Compound infiltrated!`;
            this.lastEventTimer = 3.5;
          }

          // Garrison-gated capture: clearing defenders unlocks rapid permanent capture!
          const captureRate =
            sm.state.garrisonAlive <= 0
              ? 0.58 // ~3.4s once cleared
              : 0.03; // slow chip while defenders remain
          sm.state.progress = THREE.MathUtils.clamp(sm.state.progress + captureRate * clampedDt, -1, 1);

          if (sm.state.progress >= 0.98) {
            sm.state.owner = 'ally';
            sm.state.progress = 1;
            sm.state.garrisonAlive = 0;
            sm.baseRig.setOwnerVisual('ally');
            events.sectorCaptured = true;
            events.allyBaseCaptured = true;
            const allThree = sm.raidAirDone && sm.raidCarDone && sm.raidFootDone;
            events.baseCaptures.push({
              code: sm.state.code,
              name: sm.state.name,
              tier: def.tier,
              rewardCredits: def.rewardCredits + (allThree ? 50 : 0),
              rewardXp: def.rewardXp + (allThree ? 60 : 0),
              allThreeRaid: allThree,
            });
            this.playerHp = this.playerMaxHp;
            this.ammo = this.maxAmmo;
            this.refreshGearStats(true);
            if (this.onlineBattleMode) {
              this.onlineBasesOwnedBySelf++;
              this.syncOnlineBattleAllies();
              this.lastEvent = `${sm.state.code} CLAIMED! You now have +${this.onlineBonusTroops} allied troops!`;
              this.lastEventTimer = 4.5;
            } else {
              this.dropCrateAt(def.x + 36, def.z + 36, Math.random() < this.goldCrateChance);
              this.lastEvent = allThree
                ? `3-STAGE RAID! ${sm.state.code} (${def.tierLabel}) Secured · +${def.rewardCredits + 50} CR · Crate Dropped!`
                : `${sm.state.code} (${def.tierLabel}) Secured! +${def.rewardCredits} CR · Supply Crate Dropped!`;
              this.lastEventTimer = 4.6;
            }
          }
        } else {
          // Friendly base repair & resupply
          this.playerHp = Math.min(this.playerMaxHp, this.playerHp + 12 * (this.armory.repairMult + this.eqDuty.repairBonus) * clampedDt);
        }
      }

      // Automated base defense turret (scales rate & damage by distance tier!)
      if (active && !this.exploreMode) {
        sm.baseRig.turretCooldown -= clampedDt;
        const tOwner = sm.state.owner === 'ally' ? 'ally' : 'enemy';
        let tTarget: THREE.Vector3 | null = null;
        let tDist = 480 + def.tier * 35;
        if (tOwner === 'enemy' && playerPos.distanceTo(sm.baseRig.turretWorldPos) < tDist) {
          tTarget = playerPos;
          tDist = playerPos.distanceTo(sm.baseRig.turretWorldPos);
        }
        for (const u of this.units) {
          if (!u.alive || u.faction === tOwner) continue;
          const d = u.position.distanceTo(sm.baseRig.turretWorldPos);
          if (d < tDist) {
            tDist = d;
            tTarget = u.position;
          }
        }
        if (tTarget) {
          const aimYaw = Math.atan2(
            -(tTarget.x - sm.baseRig.turretWorldPos.x),
            -(tTarget.z - sm.baseRig.turretWorldPos.z)
          );
          sm.baseRig.turretPivot.rotation.y = aimYaw;
          if (sm.baseRig.turretCooldown <= 0) {
            sm.baseRig.turretCooldown = def.turretFireInterval;
            this._tmpDir.copy(tTarget).sub(sm.baseRig.turretWorldPos).normalize();
            this._tmpVec.copy(sm.baseRig.turretWorldPos).addScaledVector(this._tmpDir, 4.5);
            this.fireProjectile(
              this._tmpVec,
              this._tmpDir,
              185,
              tOwner,
              false,
              false,
              tOwner === 'ally' ? 18 : def.turretDamage
            );
          }
        }
      }

      if (playerInside) {
        activeBase = {
          code: sm.state.code,
          name: sm.state.name,
          reward: sm.state.reward,
          owner: sm.state.owner,
          progress: sm.state.progress,
          tier: def.tier,
          tierLabel: def.tierLabel,
          garrisonAlive: sm.state.garrisonAlive,
          garrisonMax: sm.state.garrisonMax,
          inRepairZone: sm.state.owner === 'ally',
          raidAirDone: sm.raidAirDone,
          raidCarDone: sm.raidCarDone,
          raidFootDone: sm.raidFootDone,
        };
      }

      const col =
        this.onlineBattleMode && this.onlineBattleRivalBases.has(sm.state.code)
          ? 0xa855f7
          : sm.state.owner === 'ally'
            ? 0x38bdf8
            : sm.state.garrisonAlive <= 0
              ? 0xfbbf24
              : def.tier >= 4
                ? 0xdc2626
                : 0xef4444;
      (sm.pillar.material as THREE.MeshBasicMaterial).color.setHex(col);
      (sm.ring.material as THREE.MeshBasicMaterial).color.setHex(col);

      if (sm.state.owner === 'ally') allyBases++;
    }

    const enemyBasesRemaining = this.onlineBattleMode
      ? Math.max(0, ENEMY_BASE_COUNT - allyBases - this.onlineBattleRivalBases.size)
      : TOTAL_BASES - allyBases;
    this.allyScore = allyBases;
    this.enemyScore = enemyBasesRemaining;

    if (active && !this.exploreMode && !this.endlessMode && !this.onlineBattleMode && !this.battleResult && enemyBasesRemaining <= 0) {
      if (this.bossDefeated) {
        this.battleResult = 'victory';
      } else if (!this.allBasesAceWarned) {
        this.allBasesAceWarned = true;
        const ace = getBossAceProfile(this.activeContinent.id);
        this.lastEvent = `All bases secured — defeat ${ace.callsign} to unlock the next continent!`;
        this.lastEventTimer = 6.0;
      }
    }

    // 6. Project In-View Enemy Target Brackets & Predictive Lead Reticle
    const targets: TargetProjection[] = [];
    const blips: CombatUnitBlip[] = [];
    let bestLockId: number | null = null;
    let bestLockScore = Infinity;

    camera.updateMatrixWorld();
    this._mat4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);

    if (!this.exploreMode) {
      for (const u of this.units) {
        if (!u.alive) continue;
        blips.push({ x: u.position.x, z: u.position.z, faction: u.faction, kind: u.kind });
        if (u.faction !== 'enemy') continue;

        const dist = u.position.distanceTo(camera.position);
        if (dist > 3200 * this.currentGear.lockRangeMult * this.armory.lockRangeMult) continue;

        this._tmpVec3.copy(u.position).applyMatrix4(this._mat4);
        if (this._tmpVec3.z < -1 || this._tmpVec3.z > 1) continue;
        const sx = (this._tmpVec3.x + 1) * 0.5;
        const sy = (-this._tmpVec3.y + 1) * 0.5;
        if (sx < 0.04 || sx > 0.96 || sy < 0.06 || sy > 0.94) continue;

        const centerDist = Math.hypot(sx - 0.5, sy - 0.5);
        const score = centerDist * 1000 + dist * 0.08;
        if (centerDist < 0.28 && score < bestLockScore) {
          bestLockScore = score;
          bestLockId = u.id;
        }

        let leadScreenX: number | undefined;
        let leadScreenY: number | undefined;
        const projSpeed = this.mode === 'air' ? 320 : this.mode === 'car' ? 245 : 340;
        const leadT = Math.min(2.2, dist / projSpeed);
        if (u.velocity.lengthSq() > 4) {
          this._tmpVec2.copy(u.position).addScaledVector(u.velocity, leadT).applyMatrix4(this._mat4);
          if (this._tmpVec2.z >= -1 && this._tmpVec2.z <= 1) {
            const lx = (this._tmpVec2.x + 1) * 0.5;
            const ly = (-this._tmpVec2.y + 1) * 0.5;
            if (lx > 0.03 && lx < 0.97 && ly > 0.05 && ly < 0.95) {
              leadScreenX = lx;
              leadScreenY = ly;
            }
          }
        }

        targets.push({
          id: u.id,
          kind: u.kind,
          screenX: sx,
          screenY: sy,
          leadScreenX,
          leadScreenY,
          distM: Math.round(dist),
          hpPct: Math.max(0, Math.round((u.hp / u.maxHp) * 100)),
          locked: false,
          isBoss: u.isBoss,
        });
      }
    }

    this.currentLockId = bestLockId;
    let penStatus: 'none' | 'pen' | 'partial' | 'ricochet' = 'none';
    for (const t of targets) {
      if (t.id === bestLockId) {
        t.locked = true;
        penStatus = t.distM < 620 ? 'pen' : t.distM < 1150 ? 'partial' : 'ricochet';
      }
    }

    // 6. Step In-World Tactical Loot Crates (hidden from radar map)
    const lootCrateBlips: Array<{ x: number; z: number; isJackpot: boolean }> = [];
    for (const lc of this.lootCrates) {
      if (this.commercialMode || (this.exploreMode && !lc.alwaysGold)) {
        lc.group.visible = false;
        continue;
      }
      if (!lc.active) {
        if (!lc.isTempDrop && lc.respawnTimer > 0) {
          lc.respawnTimer -= clampedDt;
          if (lc.respawnTimer <= 0) {
            lc.active = true;
            this.applyCrateRarityMaterials(lc, lc.alwaysGold || Math.random() < this.goldCrateChance);
            lc.group.visible = true;
          }
        }
        continue;
      }
      lc.group.visible = true;
      lc.crate.rotation.y = elapsed * 0.9;
      lc.crate.position.y = Math.sin(elapsed * 2.4 + lc.x * 0.05) * (lc.indoor ? 0.25 : 0.65);
      const basePulse = lc.indoor ? 0.52 : 1;
      const pulse = basePulse * (1 + Math.sin(elapsed * 3.1) * 0.14);
      lc.ring.scale.set(pulse, pulse, 1);

      if (active) {
        const horizDist = Math.hypot(playerPos.x - lc.x, playerPos.z - lc.z);
        const vertDist = Math.abs(playerPos.y - (lc.y + (lc.indoor ? 1.5 : 3)));
        const collected = lc.indoor
          ? this.mode !== 'air' && horizDist <= 9.5 && vertDist <= 8
          : this.mode === 'air'
            ? horizDist <= 62 && vertDist <= 85
            : horizDist <= 18 && vertDist <= 28;
        if (collected) {
          lc.active = false;
          lc.respawnTimer = 90;
          lc.group.visible = false;
          const isJackpot = lc.isJackpot;
          const credits = 0;
          const xp = 0;
          const bandages = isJackpot ? 3 : Math.random() < 0.45 ? 2 : 1;
          const reviveKits = isJackpot && this.coopBattleMode ? 1 : 0;
          const ammoRefilled = this.refillAmmoPercent(isJackpot ? 1.0 : 0.6);
          const fuelAdded = this.refillFuelPercent(isJackpot ? 1.0 : 0.35);
          const ammoTxt = ammoRefilled > 0 ? `+${ammoRefilled} Ammo` : 'Ammo Full';
          const fuelTxt = fuelAdded > 0 ? `+${fuelAdded}% Fuel` : 'Fuel Full';
          const label = isJackpot
            ? reviveKits > 0
              ? `GOLD SUPPLY CRATE! +${reviveKits} Revive Kit · +${bandages} Bandages · ${ammoTxt}`
              : `GOLD SUPPLY CRATE! +${bandages} Bandages · ${ammoTxt} · ${fuelTxt}`
            : `Green Supply Crate! +${bandages} Bandage${bandages > 1 ? 's' : ''} · ${ammoTxt} · ${fuelTxt}`;
          events.lootPickups.push({ credits, xp, bandages, reviveKits, ammoRefilled, fuelAdded, isJackpot, label });
          this.lastEvent = label;
          this.lastEventTimer = 3.8;
        }
      }
    }

    const hpRatio = Math.max(0, Math.min(1, this.playerHp / Math.max(1, this.playerMaxHp)));
    const modules = {
      hull: Math.round(hpRatio * 100),
      turret: Math.round(Math.min(1, hpRatio * 1.12) * 100),
      engine: Math.round(Math.min(1, Math.max(0, hpRatio * 1.05 - (hpRatio < 0.4 ? 0.18 : 0))) * 100),
      tracks: Math.round(Math.min(1, Math.max(0, hpRatio * 1.08 - (hpRatio < 0.35 ? 0.22 : 0))) * 100),
      crew: Math.round(Math.min(1, hpRatio * 1.18) * 100),
    };

    let incomingCount = 0;
    let closestMissileDist = Infinity;
    let closestMissileBearing = 0;
    for (let mi = 0; mi < this.projectiles.length; mi++) {
      const mp = this.projectiles[mi];
      if (mp.isMissile && mp.faction === 'enemy' && mp.targetId === -1) {
        incomingCount++;
        const md = mp.position.distanceTo(playerPos);
        if (md < closestMissileDist) {
          closestMissileDist = md;
          const mWorld = Math.atan2(mp.position.x - playerPos.x, mp.position.z - playerPos.z);
          this._tmpDir.set(0, 0, -1).applyQuaternion(aircraftQuat);
          const pYaw = this.mode === 'air' ? Math.atan2(-this._tmpDir.x, -this._tmpDir.z) : this.mode === 'car' ? this.carYaw : this.footYaw;
          closestMissileBearing = ((THREE.MathUtils.radToDeg(mWorld - pYaw) % 360) + 360) % 360;
        }
      }
    }

    let activeBoss: { name: string; hpPct: number; distM: number } | null = null;
    let bossUnitRef: AIUnit | null = null;
    if (!this.exploreMode) {
      const bossUnit = this.units.find((u) => u.isBoss && u.alive && u.faction === 'enemy');
      if (bossUnit) {
        bossUnitRef = bossUnit;
        const ace = this.getActiveAceProfile();
        activeBoss = {
          name: `${ace.callsign} · ${ace.title}`,
          hpPct: Math.max(0, Math.min(100, Math.round((bossUnit.hp / Math.max(1, bossUnit.maxHp)) * 100))),
          distM: Math.round(bossUnit.position.distanceTo(playerPos)),
        };
      }
    }

    // Unified 3D objective beacon & screen-space waypoint marker for the next required campaign target
    let campaignObjective: CombatTelemetry['campaignObjective'] = null;
    let aceObjective: CombatTelemetry['aceObjective'] = null;
    if (!this.exploreMode && !this.endlessMode && this.battleResult === null) {
      let targetPos: THREE.Vector3 | null = null;
      let kind: 'base' | 'boss' = 'base';
      let code = '';
      let name = '';
      let actionHint = '';
      let distM = 0;
      let bearingDeg = 0;
      let hpPct: number | undefined;
      let garrisonAlive: number | undefined;

      if (nextTargetBase) {
        const targetSm = this.sectorMeshes.find((sm) => sm.state.code === nextTargetBase!.code);
        if (targetSm) {
          const gy = Math.max(WATER_LEVEL, getSurfaceHeight(targetSm.state.x, targetSm.state.z));
          targetPos = this._tmpVec.set(targetSm.state.x, gy + (this.mode === 'air' ? 48 : 16), targetSm.state.z);
          this.objectiveBeaconGroup.position.set(targetSm.state.x, gy, targetSm.state.z);
          const pulse = 1 + Math.sin(elapsed * 3.4) * 0.14;
          this.objectiveRing.scale.set(pulse, pulse, 1);
          this.objectiveBeam.visible = true;
          this.objectiveBeaconGroup.visible = true;
          kind = 'base';
          code = nextTargetBase.code;
          name = nextTargetBase.name;
          garrisonAlive = nextTargetBase.garrisonAlive;
          actionHint =
            nextTargetBase.garrisonAlive > 0
              ? `Clear ${nextTargetBase.garrisonAlive} defenders & capture`
              : 'Hold inside zone to secure';
          distM = nextTargetBase.distM;
          bearingDeg = nextTargetBase.bearingDeg;
        }
      } else if (bossUnitRef) {
        const ace = this.getActiveAceProfile();
        targetPos = this._tmpVec.copy(bossUnitRef.position);
        targetPos.y += 14;
        this.objectiveBeaconGroup.position.set(bossUnitRef.position.x, bossUnitRef.position.y - 24, bossUnitRef.position.z);
        const pulse = 0.72 + Math.sin(elapsed * 4.2) * 0.12;
        this.objectiveRing.scale.set(pulse, pulse, 1);
        this.objectiveBeam.visible = true;
        this.objectiveBeaconGroup.visible = true;
        kind = 'boss';
        code = 'ACE';
        name = ace.callsign;
        hpPct = activeBoss?.hpPct;
        actionHint = `Shoot down ${ace.callsign}`;
        distM = Math.round(bossUnitRef.position.distanceTo(playerPos));
        bearingDeg =
          (Math.round(THREE.MathUtils.radToDeg(Math.atan2(bossUnitRef.position.x - playerPos.x, -(bossUnitRef.position.z - playerPos.z)))) +
            360) %
          360;
      } else {
        this.objectiveBeaconGroup.visible = false;
      }

      if (targetPos) {
        this._tmpVec2.copy(targetPos).project(camera);
        const behind = this._tmpVec2.z > 1;
        let sx = (this._tmpVec2.x + 1) * 0.5;
        let sy = (-this._tmpVec2.y + 1) * 0.5;
        if (behind) {
          sx = 1 - sx;
          sy = sy < 0.5 ? 0.92 : 0.08;
        }
        const onScreen = !behind && sx >= 0.04 && sx <= 0.96 && sy >= 0.06 && sy <= 0.92;
        const clampedX = Math.max(0.06, Math.min(0.94, sx));
        const clampedY = Math.max(0.14, Math.min(0.86, sy));
        campaignObjective = {
          kind,
          code,
          name,
          actionHint,
          distM,
          bearingDeg,
          screenX: onScreen ? sx : clampedX,
          screenY: onScreen ? sy : clampedY,
          onScreen,
          hpPct,
          garrisonAlive,
        };
      }

      // Dedicated live Ace arrow telemetry (always available while Boss Ace is alive, e.g. for planes)
      if (bossUnitRef) {
        const ace = this.getActiveAceProfile();
        this._tmpVec.copy(bossUnitRef.position);
        this._tmpVec.y += 14;
        this._tmpVec2.copy(this._tmpVec).project(camera);
        const behind = this._tmpVec2.z > 1;
        let sx = (this._tmpVec2.x + 1) * 0.5;
        let sy = (-this._tmpVec2.y + 1) * 0.5;
        if (behind) {
          sx = 1 - sx;
          sy = sy < 0.5 ? 0.92 : 0.08;
        }
        const onScreen = !behind && sx >= 0.04 && sx <= 0.96 && sy >= 0.06 && sy <= 0.92;
        const clampedX = Math.max(0.06, Math.min(0.94, sx));
        const clampedY = Math.max(0.14, Math.min(0.86, sy));
        aceObjective = {
          name: ace.callsign,
          distM: Math.round(bossUnitRef.position.distanceTo(playerPos)),
          bearingDeg:
            (Math.round(THREE.MathUtils.radToDeg(Math.atan2(bossUnitRef.position.x - playerPos.x, -(bossUnitRef.position.z - playerPos.z)))) +
              360) %
            360,
          screenX: onScreen ? sx : clampedX,
          screenY: onScreen ? sy : clampedY,
          onScreen,
          hpPct: activeBoss?.hpPct ?? 100,
        };
      }
    } else {
      this.objectiveBeaconGroup.visible = false;
    }

    return {
      events,
      telemetry: {
        mode: this.mode,
        playerHp: Math.round(this.playerHp),
        playerMaxHp: this.playerMaxHp,
        ammo: this.ammo,
        maxAmmo: this.maxAmmo,
        missileReady: this.missileCooldown <= 0,
        missileCooldownPct: THREE.MathUtils.clamp(this.missileCooldown / Math.max(0.2, effectiveMissileCd), 0, 1),
        kills: this.kills,
        allyScore: allyBases,
        enemyScore: enemyBasesRemaining,
        allyMaxScore: this.onlineBattleMode ? ENEMY_BASE_COUNT : TOTAL_BASES,
        enemyMaxScore: ENEMY_BASE_COUNT,
        allyCount,
        enemyCount,
        sectors: this.endlessMode
          ? this.endlessAirportBases.map((eb) => ({ ...eb.state }))
          : (this.onlineBattleMode ? this.sectorMeshes.slice(1) : this.sectorMeshes).map((sm) => ({ ...sm.state })),
        targets: targets.slice(0, 10),
        blips,
        hitMarkerTimer: this.hitMarkerTimer,
        lastEvent: this.lastEvent,
        battleResult: this.battleResult,
        vehicleSpeedKph: Math.round(Math.abs(this.carSpeed) * 3.6),
        vehicleHeadingDeg: (Math.round(THREE.MathUtils.radToDeg(-this.carYaw)) + 360) % 360,
        footHeadingDeg: (Math.round(THREE.MathUtils.radToDeg(-this.footYaw)) + 360) % 360,
        posX: playerPos.x,
        posZ: playerPos.z,
        posY: playerPos.y,
        lockTargetId: bestLockId,
        gearTier: this.currentGear.tier,
        gearName: this.currentGear.name,
        gearPerks: this.currentGear.unlockedPerks,
        basesHeld: allyBases,
        totalBases: this.onlineBattleMode ? ENEMY_BASE_COUNT : TOTAL_BASES,
        enemyBasesRemaining,
        nextTargetBase,
        campaignObjective,
        aceObjective,
        activeBase,
        streakCount: this.streakCount,
        streakTimer: this.streakTimer,
        comboLabel: this.comboLabel,
        reloading: this.reloading,
        exploreMode: this.exploreMode,
        raidBonusReady: Boolean(activeBase && activeBase.raidAirDone && activeBase.raidCarDone && activeBase.raidFootDone),
        nearestLandmark: null,
        exploreLandmarks: [],
        discoveredCount: 0,
        inSecuredBase,
        securedBaseName,
        lootCrateBlips,
        planeFuel: Math.round(this.planeFuel),
        tankFuel: Math.round(this.tankFuel),
        penStatus,
        hitCallout: this.hitCallout,
        modules,
        killFeed: this.killFeed,
        wingmanOrder: this.wingmanOrder,
        flaresReady: this.flareCooldown <= 0,
        flareCooldownPct: THREE.MathUtils.clamp(this.flareCooldown / this.flareCooldownMax, 0, 1),
        missileWarning: {
          active: incomingCount > 0,
          count: incomingCount,
          bearingDeg: Math.round(closestMissileBearing),
          distM: incomingCount > 0 ? Math.round(closestMissileDist) : 0,
        },
        hitFromAngleDeg: this.hitFromAngleDeg,
        hitKillFlash: this.hitKillFlash,
        activeBoss,
        bossCallsign: this.getActiveAceProfile().callsign,
        bossDefeated: this.bossDefeated,
        shotsFired: this.shotsFired,
        shotsHit: this.shotsHit,
        endlessMode: this.endlessMode,
        endlessWave: this.endlessWave,
        endlessTargetWave: this.endlessTargetWave,
        endlessWaveKills: this.endlessWaveKills,
        endlessWaveTotal: this.endlessWaveTotal,
        endlessDifficultyTier: this.endlessDifficultyTier,
        endlessBetweenWaveTimer: Math.max(0, Math.round(this.endlessBetweenWaveTimer * 10) / 10),
        endlessWave30Ready: this.endlessWave30Ready,
        endlessTotalKills: this.endlessTotalKills,
        onlineBattleMode: this.onlineBattleMode,
        onlineBonusTroops: this.onlineBonusTroops,
      },
    };
  }

  public dispose(): void {
    clearColliderGroup('parked');
    this.clearEndlessAirportBases();
    this.clearOnlineExtraAllies();
    this.carRig.dispose();
    this.footRig.dispose();
    for (const sm of this.sectorMeshes) {
      sm.ring.geometry.dispose();
      (sm.ring.material as THREE.Material).dispose();
      sm.pillar.geometry.dispose();
      (sm.pillar.material as THREE.Material).dispose();
      sm.baseRig.dispose();
    }
    for (const u of this.units) {
      u.jetRig?.dispose();
      u.carRig?.dispose();
      u.soldierRig?.dispose();
    }
    this.tracerGeo.dispose();
    this.bulletGeo.dispose();
    this.missileGeo.dispose();
    this.bulletOgiveGeo.dispose();
    this.heavyOgiveGeo.dispose();
    this.tracerTailGeo.dispose();
    this.heavyTailGeo.dispose();
    this.pelletGeo.dispose();
    this.pelletTailGeo.dispose();
    this.railCoreGeo.dispose();
    this.railSleeveGeo.dispose();
    this.grenadeBodyGeo.dispose();
    this.grenadeTipGeo.dispose();
    this.finGeo.dispose();
    this.missileBodyGeo.dispose();
    this.missileNoseGeo.dispose();
    this.missileFinGeo.dispose();
    this.missilePlumeGeo.dispose();
    this.sparkCoreGeo.dispose();
    this.smokePuffGeo.dispose();
    this.copperJacketMat.dispose();
    this.brassApMat.dispose();
    this.leadPelletMat.dispose();
    this.grenadeBodyMat.dispose();
    this.grenadeTipMat.dispose();
    this.missileBodyMat.dispose();
    this.missileNoseMat.dispose();
    this.tracerHotMat.dispose();
    this.tracerAmberMat.dispose();
    this.tracerPelletMat.dispose();
    this.railCyanCoreMat.dispose();
    this.railCyanGlowMat.dispose();
    this.railGoldCoreMat.dispose();
    this.railGoldGlowMat.dispose();
    this.missilePlumeMat.dispose();
    this.allyTracerMat.dispose();
    this.enemyTracerMat.dispose();
    this.missileMat.dispose();
    this.expSphereGeo.dispose();
    this.expRingGeo.dispose();
    this.crateBodyGeo.dispose();
    this.crateLidGeo.dispose();
    this.crateStrapGeo.dispose();
    this.crateLatchGeo.dispose();
    this.crateRingGeo.dispose();
    this.cratePillarGeo.dispose();
    this.crateBodyMat.dispose();
    this.crateJackpotBodyMat.dispose();
    this.crateStrapMat.dispose();
    this.crateGoldMat.dispose();
    this.crateStdRingMat.dispose();
    this.crateJackpotRingMat.dispose();
    this.crateStdPillarMat.dispose();
    this.crateJackpotPillarMat.dispose();
    this.flareGeo.dispose();
    this.flareMat.dispose();
    this.objectiveBeamGeo.dispose();
    this.objectiveRingGeo.dispose();
    this.objectiveBeamMat.dispose();
    this.objectiveRingMat.dispose();
  }
}
