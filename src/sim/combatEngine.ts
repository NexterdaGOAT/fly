import * as THREE from 'three';
import {
  BATTLE_SECTORS,
  type CombatTelemetry,
  type CombatUnitBlip,
  type Faction,
  type KillEvent,
  type PlayMode,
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
import { WATER_LEVEL, getTerrainHeight } from './worldData';
import type { ContinentDef } from './continents';
import { buildMilitaryBase, type MilitaryBaseRig } from './militaryBases';
import { BASE_REWARD_LABELS, computeGearStats, type GearStats } from './gearSystem';
import { getArmoryMultipliers, getStreakLabel, type ArmoryMultipliers } from './progression';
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
}

interface Projectile {
  mesh: THREE.Mesh;
  faction: Faction;
  fromPlayer: boolean;
  isMissile: boolean;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  damage: number;
  life: number;
  targetId: number | null;
}

interface ExplosionFX {
  group: THREE.Group;
  flash: THREE.Mesh;
  ring: THREE.Mesh;
  life: number;
  maxLife: number;
  scaleBase: number;
}

export interface CombatEvents {
  firedGun: boolean;
  firedMissile: boolean;
  explosion: boolean;
  explosionNear: boolean;
  hitConfirmed: boolean;
  sectorCaptured: boolean;
  allyBaseCaptured: boolean;
  playerHit: boolean;
  playerDied: boolean;
  killEvents: KillEvent[];
  shakeImpulse: number;
  fpsRecoilImpulse: number;
  raidStageCompleted: string | null;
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

export class CombatEngine {
  public readonly group = new THREE.Group();
  public mode: PlayMode = 'air';
  public playerHp = 100;
  public playerMaxHp = 100;
  public ammo = 60;
  public maxAmmo = 60;
  public kills = 0;
  public allyScore = 500;
  public enemyScore = 500;
  public allyMaxScore = 500;
  public enemyMaxScore = 500;
  public enemyDamageMult = 1.0;
  public battleResult: 'victory' | 'defeat' | null = null;
  public lastEvent: string | null = null;
  public lastEventTimer = 0;
  public hitMarkerTimer = 0;

  // Player Vehicle (Armored Car) state
  public carPos = new THREE.Vector3(0, 30, 120);
  public carVel = new THREE.Vector3();
  public carYaw = 0;
  public carSpeed = 0;
  public carRig: ArmoredCarRig;

  // Player Soldier (On Foot) state
  public footPos = new THREE.Vector3(18, 30, 110);
  public footVelY = 0;
  public footYaw = 0;
  public footGrounded = true;
  public footSpeed = 0;
  public footRig: SoldierRig;

  private units: AIUnit[] = [];
  private projectiles: Projectile[] = [];
  private explosions: ExplosionFX[] = [];
  private sectorMeshes: Array<{
    pillar: THREE.Mesh;
    ring: THREE.Mesh;
    baseRig: MilitaryBaseRig;
    state: SectorState;
    raidAirDone: boolean;
    raidCarDone: boolean;
    raidFootDone: boolean;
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
  private streakCount = 0;
  private streakTimer = 0;
  private comboLabel: string | null = null;
  private comboLabelTimer = 0;

  private primaryCooldown = 0;
  private missileCooldown = 0;
  private readonly missileCooldownMax = 2.8;
  private reloadTimer = 0;
  private ticketTimer = 0;
  private currentLockId: number | null = null;

  // Shared geometries & materials for projectiles/explosions
  private readonly tracerGeo = new THREE.CylinderGeometry(0.18, 0.18, 7.5, 5);
  private readonly bulletGeo = new THREE.SphereGeometry(0.32, 6, 6);
  private readonly missileGeo = new THREE.ConeGeometry(0.45, 3.8, 7);
  private readonly allyTracerMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  private readonly enemyTracerMat = new THREE.MeshBasicMaterial({ color: 0xff5a4f });
  private readonly missileMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  private readonly expSphereGeo = new THREE.SphereGeometry(1, 10, 8);
  private readonly expRingGeo = new THREE.RingGeometry(0.7, 1.0, 18);

  // Reusable math helpers
  private readonly _tmpVec = new THREE.Vector3();
  private readonly _tmpVec2 = new THREE.Vector3();
  private readonly _tmpVec3 = new THREE.Vector3();
  private readonly _tmpDir = new THREE.Vector3();
  private readonly _up = new THREE.Vector3(0, 1, 0);
  private readonly _quat = new THREE.Quaternion();
  private readonly _mat4 = new THREE.Matrix4();

  constructor(isSoftwareGl: boolean) {
    this.tracerGeo.rotateX(Math.PI / 2);
    this.missileGeo.rotateX(-Math.PI / 2);
    this.expRingGeo.rotateX(-Math.PI / 2);

    // Player Car & Soldier rigs
    this.carRig = buildArmoredCarModel('ally', true);
    this.carRig.root.visible = false;
    this.group.add(this.carRig.root);

    this.footRig = buildSoldierModel('ally', true);
    this.footRig.root.visible = false;
    this.group.add(this.footRig.root);

    // Sector Capture Beacon Pillars & Rings
    for (let i = 0; i < BATTLE_SECTORS.length; i++) {
      const def = BATTLE_SECTORS[i];
      const groundY = Math.max(WATER_LEVEL, getTerrainHeight(def.x, def.z));
      const initialOwner: Faction | 'neutral' = i === 0 ? 'ally' : i === 2 ? 'enemy' : 'neutral';
      const color = initialOwner === 'ally' ? 0x38bdf8 : initialOwner === 'enemy' ? 0xef4444 : 0xfbbf24;

      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(7, 7, 260, 14, 1, true),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      pillar.position.set(def.x, groundY + 130, def.z);
      this.group.add(pillar);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(def.radius - 10, def.radius, 36).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.32,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      ring.position.set(def.x, groundY + 2.2, def.z);
      this.group.add(ring);

      const baseRig = buildMilitaryBase(def.x, def.z, initialOwner);
      this.group.add(baseRig.group);

      this.sectorMeshes.push({
        pillar,
        ring,
        baseRig,
        raidAirDone: false,
        raidCarDone: false,
        raidFootDone: false,
        state: {
          id: def.id,
          code: def.code,
          name: def.name,
          reward: BASE_REWARD_LABELS[i] || 'Supply Upgrade',
          x: def.x,
          z: def.z,
          owner: initialOwner,
          progress: initialOwner === 'ally' ? 1 : initialOwner === 'enemy' ? -1 : 0,
        },
      });
    }

    // Spawn Allied & Enemy combined-arms forces across air, vehicles, and infantry
    const allyJets = isSoftwareGl ? 3 : 4;
    const enemyJets = isSoftwareGl ? 4 : 5;
    const allyCars = isSoftwareGl ? 3 : 4;
    const enemyCars = isSoftwareGl ? 4 : 5;
    const allyInf = isSoftwareGl ? 4 : 6;
    const enemyInf = isSoftwareGl ? 5 : 8;

    for (let i = 0; i < allyJets; i++) this.spawnAIUnit('ally', 'jet', i);
    for (let i = 0; i < enemyJets; i++) this.spawnAIUnit('enemy', 'jet', i);
    for (let i = 0; i < allyCars; i++) this.spawnAIUnit('ally', 'car', i);
    for (let i = 0; i < enemyCars; i++) this.spawnAIUnit('enemy', 'car', i);
    for (let i = 0; i < allyInf; i++) this.spawnAIUnit('ally', 'soldier', i);
    for (let i = 0; i < enemyInf; i++) this.spawnAIUnit('enemy', 'soldier', i);

    // Spawn 1 high-value Enemy Boss Ace fighter per theater
    this.spawnAIUnit('enemy', 'jet', 0, true);

    this.resetGroundPositionsNear(0, -140, 0);
  }

  private getHomeSector(faction: Faction) {
    return faction === 'ally' ? BATTLE_SECTORS[0] : BATTLE_SECTORS[2];
  }

  private spawnAIUnit(faction: Faction, kind: UnitKind, indexHint = 0, isBoss = false): void {
    const id = this.nextId++;
    const base = this.getHomeSector(faction);
    const spread = kind === 'jet' ? 950 : kind === 'car' ? 280 : 180;
    const angle = (id * 2.399) % (Math.PI * 2);
    const rad = isBoss ? 480 : 60 + ((id * 57) % spread);
    const x = base.x + Math.cos(angle) * rad;
    const z = base.z + Math.sin(angle) * rad;
    const groundY = Math.max(WATER_LEVEL, getTerrainHeight(x, z));
    const baseHp = kind === 'jet' ? (isBoss ? 255 : 85) : kind === 'car' ? 110 : 42;

    const unit: AIUnit = {
      id,
      faction,
      kind,
      isBoss,
      position: new THREE.Vector3(x, kind === 'jet' ? groundY + (isBoss ? 360 : 260 + (indexHint % 3) * 95) : groundY, z),
      velocity: new THREE.Vector3(),
      yaw: faction === 'ally' ? 0 : Math.PI,
      pitch: 0,
      roll: 0,
      hp: baseHp,
      maxHp: baseHp,
      alive: true,
      respawnTimer: 0,
      fireCooldown: 0.6 + Math.random() * 1.4,
      targetSectorIdx: indexHint % BATTLE_SECTORS.length,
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

  public setExploreMode(enabled: boolean): void {
    this.exploreMode = enabled;
    if (enabled) {
      this.battleResult = null;
      this.playerHp = this.playerMaxHp;
      this.lastEvent = 'Explore Mode — Free-roam landmarks & cities peacefully';
      this.lastEventTimer = 3.6;
    }
  }

  public setLoadout(weapon: WeaponDef, vehicle: VehicleDef, plane: PlaneDef, duty: DutyDef): void {
    this.eqWeapon = weapon;
    this.eqVehicle = vehicle;
    this.eqPlane = plane;
    this.eqDuty = duty;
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
    this.playerMaxHp = Math.max(60, modeHp + this.currentGear.maxHpBonus + this.armory.maxHpBonus + this.eqDuty.hpBonus);
    this.maxAmmo = modeAmmo + this.currentGear.ammoBonus;
    if (healBonus && this.playerMaxHp > prevMaxHp) {
      this.playerHp = Math.min(this.playerMaxHp, this.playerHp + (this.playerMaxHp - prevMaxHp));
    }
    if (this.currentGear.tier > prevTier) {
      this.ammo = this.maxAmmo;
      this.playerHp = this.playerMaxHp;
    }
  }

  public startContinentBattle(continent: ContinentDef): void {
    const tierTicketScale = 1 + (this.warTier - 1) * 0.22;
    const tierDmgScale = 1 + (this.warTier - 1) * 0.14;
    this.allyMaxScore = continent.allyTickets;
    this.enemyMaxScore = Math.round(continent.enemyTickets * tierTicketScale);
    this.allyScore = continent.allyTickets;
    this.enemyScore = this.enemyMaxScore;
    this.enemyDamageMult = continent.enemyDamageMult * tierDmgScale;
    this.kills = 0;
    this.streakCount = 0;
    this.streakTimer = 0;
    this.comboLabel = null;
    this.comboLabelTimer = 0;
    this.battleResult = null;
    this.missileCooldown = 0;
    this.lastEvent = `Invading ${continent.name} · War Tier ${this.warTier}`;
    this.lastEventTimer = 3.8;

    for (let i = 0; i < this.sectorMeshes.length; i++) {
      const sm = this.sectorMeshes[i];
      sm.state.name = continent.sectorNames[i] || sm.state.name;
      sm.state.owner = i === 0 ? 'ally' : i === 2 ? 'enemy' : 'neutral';
      sm.state.progress = i === 0 ? 1 : i === 2 ? -1 : 0;
      sm.raidAirDone = false;
      sm.raidCarDone = false;
      sm.raidFootDone = false;
      sm.baseRig.setOwnerVisual(sm.state.owner);
    }
    this.refreshGearStats(false);
    this.playerHp = this.playerMaxHp;
    this.ammo = this.maxAmmo;

    for (const p of this.projectiles) this.group.remove(p.mesh);
    this.projectiles.length = 0;
    for (const u of this.units) this.respawnUnit(u);
    this.resetGroundPositionsNear(0, -140, 0);
  }

  public resetBattle(): void {
    this.allyScore = this.allyMaxScore;
    this.enemyScore = this.enemyMaxScore;
    this.kills = 0;
    this.streakCount = 0;
    this.streakTimer = 0;
    this.comboLabel = null;
    this.comboLabelTimer = 0;
    this.battleResult = null;
    this.playerHp = this.playerMaxHp;
    this.ammo = this.maxAmmo;
    this.missileCooldown = 0;
    this.lastEvent = null;
    this.lastEventTimer = 0;

    // Reset sectors
    for (let i = 0; i < this.sectorMeshes.length; i++) {
      const s = this.sectorMeshes[i].state;
      s.owner = i === 0 ? 'ally' : i === 2 ? 'enemy' : 'neutral';
      s.progress = i === 0 ? 1 : i === 2 ? -1 : 0;
    }

    // Clear active projectiles
    for (const p of this.projectiles) this.group.remove(p.mesh);
    this.projectiles.length = 0;

    // Respawn all AI units cleanly
    for (const u of this.units) {
      this.respawnUnit(u);
    }
    this.resetGroundPositionsNear(0, -140, 0);
  }

  private respawnUnit(u: AIUnit): void {
    const base = this.getHomeSector(u.faction);
    const angle = Math.random() * Math.PI * 2;
    const rad = u.kind === 'jet' ? 280 + Math.random() * 600 : 80 + Math.random() * 200;
    const x = base.x + Math.cos(angle) * rad;
    const z = base.z + Math.sin(angle) * rad;
    const groundY = Math.max(WATER_LEVEL, getTerrainHeight(x, z));

    u.position.set(x, u.kind === 'jet' ? groundY + (u.isBoss ? 360 : 260 + Math.random() * 190) : groundY, z);
    const tierHpMult = u.faction === 'enemy' ? 1 + (this.warTier - 1) * 0.16 : 1;
    const baseHp = u.kind === 'jet' ? (u.isBoss ? 255 : 85) : u.kind === 'car' ? 110 : 42;
    u.maxHp = Math.round(baseHp * tierHpMult);
    u.hp = u.maxHp;
    u.alive = true;
    u.respawnTimer = 0;
    u.targetSectorIdx = Math.floor(Math.random() * BATTLE_SECTORS.length);
    const obj = u.jetRig?.root || u.carRig?.root || u.soldierRig?.root;
    if (obj) obj.visible = true;
  }

  public resetGroundPositionsNear(x: number, z: number, headingRad: number): void {
    // Snap safely onto dry land near Skyline Airbase if over water
    let sx = x;
    let sz = z;
    if (getTerrainHeight(sx, sz) < WATER_LEVEL + 4) {
      sx = BATTLE_SECTORS[0].x + (Math.random() - 0.5) * 140;
      sz = BATTLE_SECTORS[0].z + (Math.random() - 0.5) * 140;
    }
    const gy = Math.max(WATER_LEVEL, getTerrainHeight(sx, sz));
    this.carPos.set(sx, gy, sz);
    this.carVel.set(0, 0, 0);
    this.carYaw = headingRad;
    this.carSpeed = 0;

    this.footPos.set(sx + 6, gy, sz + 4);
    this.footVelY = 0;
    this.footYaw = headingRad;
    this.footGrounded = true;
    this.footSpeed = 0;
  }

  public setMode(nextMode: PlayMode, aircraftPos: THREE.Vector3, aircraftQuat: THREE.Quaternion): void {
    if (this.mode === nextMode) return;
    this.mode = nextMode;

    if (nextMode === 'car') {
      this._tmpDir.set(0, 0, -1).applyQuaternion(aircraftQuat);
      const yaw = Math.atan2(-this._tmpDir.x, -this._tmpDir.z);
      this.resetGroundPositionsNear(aircraftPos.x, aircraftPos.z, yaw);
    } else if (nextMode === 'foot') {
      const srcPos = this.carRig.root.visible ? this.carPos : aircraftPos;
      const yaw = this.carRig.root.visible ? this.carYaw : this.footYaw;
      this.resetGroundPositionsNear(srcPos.x, srcPos.z, yaw);
    }
    this.refreshGearStats(false);
    this.ammo = this.maxAmmo;
    this.playerHp = this.playerMaxHp;

    this.carRig.root.visible = nextMode === 'car';
    this.footRig.root.visible = nextMode === 'foot';
  }

  public getPlayerPosition(aircraftPos: THREE.Vector3): THREE.Vector3 {
    if (this.mode === 'car') return this.carPos;
    if (this.mode === 'foot') return this.footPos;
    return aircraftPos;
  }

  private fireProjectile(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    speed: number,
    faction: Faction,
    fromPlayer: boolean,
    isMissile: boolean,
    damage: number,
    targetId: number | null = null
  ): void {
    const mesh = new THREE.Mesh(
      isMissile ? this.missileGeo : fromPlayer || speed > 140 ? this.tracerGeo : this.bulletGeo,
      isMissile ? this.missileMat : faction === 'ally' ? this.allyTracerMat : this.enemyTracerMat
    );
    mesh.position.copy(origin);
    this._tmpVec.copy(origin).add(direction);
    mesh.lookAt(this._tmpVec);
    this.group.add(mesh);

    this.projectiles.push({
      mesh,
      faction,
      fromPlayer,
      isMissile,
      position: origin.clone(),
      velocity: direction.clone().normalize().multiplyScalar(speed),
      damage,
      life: isMissile ? 6.5 : 2.3,
      targetId,
    });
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
    });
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
      playerHit: false,
      playerDied: false,
      killEvents: [],
      shakeImpulse: 0,
      fpsRecoilImpulse: 0,
      raidStageCompleted: null,
    };

    const clampedDt = Math.min(dt, 0.05);
    this.primaryCooldown = Math.max(0, this.primaryCooldown - clampedDt);
    this.missileCooldown = Math.max(0, this.missileCooldown - clampedDt);
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - clampedDt);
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

    // Apply passive nano-armor repair from captured bases + Duty perk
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

    // 1. Update Player Ground Vehicle or On-Foot Soldier Physics
    if (active && this.mode === 'car') {
      const accel = (groundInput.sprint ? 48 : 30) * spdMult;
      if (groundInput.forward !== 0) {
        this.carSpeed += groundInput.forward * accel * clampedDt;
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

      this.carPos.x += -Math.sin(this.carYaw) * this.carSpeed * clampedDt;
      this.carPos.z += -Math.cos(this.carYaw) * this.carSpeed * clampedDt;
      this.carPos.x = THREE.MathUtils.clamp(this.carPos.x, -6500, 6500);
      this.carPos.z = THREE.MathUtils.clamp(this.carPos.z, -6500, 6500);

      const hC = Math.max(WATER_LEVEL + 0.3, getTerrainHeight(this.carPos.x, this.carPos.z));
      const hF = Math.max(WATER_LEVEL + 0.3, getTerrainHeight(this.carPos.x - Math.sin(this.carYaw) * 2.6, this.carPos.z - Math.cos(this.carYaw) * 2.6));
      const hR = Math.max(WATER_LEVEL + 0.3, getTerrainHeight(this.carPos.x + Math.cos(this.carYaw) * 1.8, this.carPos.z - Math.sin(this.carYaw) * 1.8));
      this.carPos.y = THREE.MathUtils.lerp(this.carPos.y, hC, 1 - Math.exp(-16 * clampedDt));

      this.carRig.root.position.copy(this.carPos);
      this.carRig.root.rotation.order = 'YXZ';
      this.carRig.root.rotation.y = this.carYaw;
      this.carRig.root.rotation.x = THREE.MathUtils.clamp((hF - hC) * 0.22, -0.35, 0.35);
      this.carRig.root.rotation.z = THREE.MathUtils.clamp((hC - hR) * 0.28, -0.35, 0.35);

      for (const w of this.carRig.wheels) {
        w.rotation.x -= this.carSpeed * clampedDt * 1.4;
      }
      this.carRig.turretPivot.rotation.y = groundInput.aimYaw - this.carYaw;

      if (groundInput.firePrimary && this.primaryCooldown <= 0 && this.ammo > 0 && !this.reloading) {
        this.primaryCooldown = 0.1 / rateMult;
        this.ammo--;
        this._tmpDir.set(
          -Math.sin(groundInput.aimYaw) * Math.cos(groundInput.aimPitch),
          Math.sin(groundInput.aimPitch),
          -Math.cos(groundInput.aimYaw) * Math.cos(groundInput.aimPitch)
        ).normalize();
        this._tmpVec.copy(this.carPos).add(new THREE.Vector3(0, 3.1, 0)).addScaledVector(this._tmpDir, 2.8);
        this.fireProjectile(this._tmpVec, this._tmpDir, 210, 'ally', true, false, 18 * dmgMult * this.eqVehicle.gunDmgMult);
        events.firedGun = true;
      }
      if (groundInput.fireSecondary && this.missileCooldown <= 0) {
        this.missileCooldown = effectiveMissileCd * 0.85;
        this._tmpDir.set(
          -Math.sin(groundInput.aimYaw) * Math.cos(groundInput.aimPitch),
          Math.sin(groundInput.aimPitch) + 0.04,
          -Math.cos(groundInput.aimYaw) * Math.cos(groundInput.aimPitch)
        ).normalize();
        this._tmpVec.copy(this.carPos).add(new THREE.Vector3(0, 3.2, 0)).addScaledVector(this._tmpDir, 3.2);
        this.fireProjectile(this._tmpVec, this._tmpDir, 155, 'ally', true, true, 65 * dmgMult * this.eqVehicle.shellDmgMult, this.currentLockId);
        events.firedMissile = true;
        events.shakeImpulse = Math.max(events.shakeImpulse, 0.35);
      }
    } else if (active && this.mode === 'foot') {
      const moveSpd = (groundInput.sprint ? 16 : 9.5) * spdMult;
      const fwdX = -Math.sin(groundInput.aimYaw);
      const fwdZ = -Math.cos(groundInput.aimYaw);
      const rightX = Math.cos(groundInput.aimYaw);
      const rightZ = -Math.sin(groundInput.aimYaw);

      const mx = fwdX * groundInput.forward + rightX * groundInput.strafe;
      const mz = fwdZ * groundInput.forward + rightZ * groundInput.strafe;
      const mLen = Math.hypot(mx, mz);
      if (mLen > 0.05) {
        this.footPos.x += (mx / mLen) * moveSpd * clampedDt;
        this.footPos.z += (mz / mLen) * moveSpd * clampedDt;
        this.footSpeed = moveSpd;
      } else {
        this.footSpeed = 0;
      }
      this.footYaw = groundInput.aimYaw;
      this.footPos.x = THREE.MathUtils.clamp(this.footPos.x, -6500, 6500);
      this.footPos.z = THREE.MathUtils.clamp(this.footPos.z, -6500, 6500);

      const groundY = Math.max(WATER_LEVEL + 0.1, getTerrainHeight(this.footPos.x, this.footPos.z));
      if (groundInput.jump && this.footGrounded) {
        this.footVelY = 10.5;
        this.footGrounded = false;
      }
      this.footVelY -= 24 * clampedDt;
      this.footPos.y += this.footVelY * clampedDt;
      if (this.footPos.y <= groundY) {
        this.footPos.y = groundY;
        this.footVelY = 0;
        this.footGrounded = true;
      }

      this.footRig.root.position.copy(this.footPos);
      this.footRig.root.rotation.y = this.footYaw;
      // Hide 3rd-person body while in MW3 1st-person mode so camera never clips inside helmet
      this.footRig.root.visible = false;

      if (groundInput.firePrimary && this.primaryCooldown <= 0 && this.ammo > 0 && !this.reloading) {
        this.primaryCooldown = this.eqWeapon.fireInterval / rateMult;
        this.ammo--;
        const spreadX = (Math.random() - 0.5) * this.eqWeapon.spread;
        const spreadY = (Math.random() - 0.5) * this.eqWeapon.spread;
        this._tmpDir.set(
          -Math.sin(groundInput.aimYaw + spreadX) * Math.cos(groundInput.aimPitch + spreadY),
          Math.sin(groundInput.aimPitch + spreadY),
          -Math.cos(groundInput.aimYaw + spreadX) * Math.cos(groundInput.aimPitch + spreadY)
        ).normalize();
        this._tmpVec.copy(this.footPos).add(new THREE.Vector3(0, 1.62, 0)).addScaledVector(this._tmpDir, 1.1);
        this.fireProjectile(this._tmpVec, this._tmpDir, 260, 'ally', true, false, this.eqWeapon.damage * dmgMult);
        events.firedGun = true;
        events.fpsRecoilImpulse = Math.max(events.fpsRecoilImpulse, this.eqWeapon.recoil * 3.0);
        events.shakeImpulse = Math.max(events.shakeImpulse, this.eqWeapon.recoil * 2.5);
      }
      if (groundInput.fireSecondary && this.missileCooldown <= 0) {
        this.missileCooldown = effectiveMissileCd;
        this._tmpDir.set(
          -Math.sin(groundInput.aimYaw) * Math.cos(groundInput.aimPitch),
          Math.sin(groundInput.aimPitch) + 0.06,
          -Math.cos(groundInput.aimYaw) * Math.cos(groundInput.aimPitch)
        ).normalize();
        this._tmpVec.copy(this.footPos).add(new THREE.Vector3(0, 1.65, 0)).addScaledVector(this._tmpDir, 1.5);
        this.fireProjectile(this._tmpVec, this._tmpDir, 145, 'ally', true, true, 82 * dmgMult, this.currentLockId);
        events.firedMissile = true;
        events.shakeImpulse = Math.max(events.shakeImpulse, 0.34);
      }
    } else if (active && this.mode === 'air') {
      if (airFirePrimary && this.primaryCooldown <= 0 && this.ammo > 0 && !this.reloading) {
        this.primaryCooldown = 0.075 / rateMult;
        this.ammo--;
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
        const wingX = this.ammo % 2 === 0 ? -2.2 : 2.2;
        this._tmpVec.set(wingX, 0, -3.5).applyQuaternion(aircraftQuat).add(aircraftPos);
        this.fireProjectile(this._tmpVec, this._tmpDir, 380, 'ally', true, false, 24 * dmgMult * this.eqPlane.gunDmgMult);
        events.firedGun = true;
      }
      if (airFireSecondary && this.missileCooldown <= 0) {
        this.missileCooldown = effectiveMissileCd;
        this._tmpDir.set(0, 0, -1).applyQuaternion(aircraftQuat).normalize();
        this._tmpVec.set(0, -1.2, -3.8).applyQuaternion(aircraftQuat).add(aircraftPos);
        this.fireProjectile(this._tmpVec, this._tmpDir, 220, 'ally', true, true, 88 * dmgMult * this.eqPlane.missileDmgMult, this.currentLockId);
        events.firedMissile = true;
        events.shakeImpulse = Math.max(events.shakeImpulse, 0.28);
      }
    }

    // 2. Step AI Units (Jets, Armored Cars, Soldiers)
    let allyCount = 1; // count player
    let enemyCount = 0;

    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (!u.alive) {
        u.respawnTimer -= clampedDt;
        if (u.respawnTimer <= 0 && !this.battleResult) {
          this.respawnUnit(u);
        }
        continue;
      }

      if (u.faction === 'ally') allyCount++;
      else enemyCount++;

      u.fireCooldown -= clampedDt;
      u.firingFlashTimer = Math.max(0, u.firingFlashTimer - clampedDt);

      // Pick nearest opposing unit (or player for enemy nation)
      let targetPos: THREE.Vector3 | null = null;
      let targetDist = Infinity;
      let targetIsPlayer = false;

      if (u.faction === 'enemy' && active) {
        const dp = u.position.distanceTo(playerPos);
        if (dp < (u.kind === 'jet' ? 1400 : 480)) {
          targetPos = playerPos;
          targetDist = dp;
          targetIsPlayer = true;
        }
      }
      for (let j = 0; j < this.units.length; j++) {
        const other = this.units[j];
        if (!other.alive || other.faction === u.faction) continue;
        // Prefer same layer, allow anti-air/strafing within range
        const d = u.position.distanceTo(other.position);
        const weight = other.kind === u.kind ? 0.72 : 1.0;
        if (d * weight < targetDist) {
          targetDist = d * weight;
          targetPos = other.position;
          targetIsPlayer = false;
        }
      }

      const sector = BATTLE_SECTORS[u.targetSectorIdx];

      if (u.kind === 'jet' && u.jetRig) {
        // AI Fighter Jet banking combat circle & pursuit
        const goalX = targetPos ? targetPos.x : sector.x + Math.cos(elapsed * 0.4 + u.orbitPhase) * 650;
        const goalZ = targetPos ? targetPos.z : sector.z + Math.sin(elapsed * 0.4 + u.orbitPhase) * 650;
        const terrainAt = Math.max(WATER_LEVEL, getTerrainHeight(u.position.x, u.position.z));
        const desiredAlt = Math.max(terrainAt + 140, targetPos ? Math.max(targetPos.y, 190) : 290 + Math.sin(elapsed + u.orbitPhase) * 70);

        const desiredYaw = Math.atan2(-(goalX - u.position.x), -(goalZ - u.position.z));
        let yawDiff = ((desiredYaw - u.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        u.yaw += THREE.MathUtils.clamp(yawDiff, -1.25 * clampedDt, 1.25 * clampedDt);
        u.roll = THREE.MathUtils.lerp(u.roll, THREE.MathUtils.clamp(-yawDiff * 1.4, -1.05, 1.05), 1 - Math.exp(-5 * clampedDt));
        const altErr = desiredAlt - u.position.y;
        u.pitch = THREE.MathUtils.lerp(u.pitch, THREE.MathUtils.clamp(altErr * 0.008, -0.4, 0.4), 1 - Math.exp(-4 * clampedDt));

        const spd = 76;
        u.position.x += -Math.sin(u.yaw) * Math.cos(u.pitch) * spd * clampedDt;
        u.position.z += -Math.cos(u.yaw) * Math.cos(u.pitch) * spd * clampedDt;
        u.position.y += Math.sin(u.pitch) * spd * clampedDt;
        if (u.position.y < terrainAt + 75) u.position.y = terrainAt + 75;

        u.jetRig.root.position.copy(u.position);
        u.jetRig.root.rotation.order = 'YXZ';
        u.jetRig.root.rotation.set(u.pitch, u.yaw, u.roll);
        u.jetRig.afterburner.scale.set(1, 1, 0.85 + Math.sin(elapsed * 42 + u.id) * 0.22);

        if (active && targetPos && targetDist < 980 && u.fireCooldown <= 0) {
          u.fireCooldown = targetIsPlayer ? 1.6 : 1.15;
          this._tmpDir.copy(targetPos).sub(u.position).normalize();
          this._tmpVec.copy(u.position).addScaledVector(this._tmpDir, 7);
          this.fireProjectile(this._tmpVec, this._tmpDir, 240, u.faction, false, false, targetIsPlayer ? 5 : 14);
        }
      } else if (u.kind === 'car' && u.carRig) {
        // AI Armored Car patrolling between sectors and dueling with roof turret
        const dSec = Math.hypot(sector.x - u.position.x, sector.z - u.position.z);
        if (dSec < 130) {
          u.targetSectorIdx = Math.floor(Math.random() * BATTLE_SECTORS.length);
        }
        const goalX = sector.x + Math.cos(elapsed * 0.2 + u.orbitPhase) * 140;
        const goalZ = sector.z + Math.sin(elapsed * 0.2 + u.orbitPhase) * 140;
        const desiredYaw = Math.atan2(-(goalX - u.position.x), -(goalZ - u.position.z));
        const yawDiff = ((desiredYaw - u.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        u.yaw += THREE.MathUtils.clamp(yawDiff, -1.1 * clampedDt, 1.1 * clampedDt);
        const spd = targetPos && targetDist < 120 ? 5 : 15;

        const nx = u.position.x - Math.sin(u.yaw) * spd * clampedDt;
        const nz = u.position.z - Math.cos(u.yaw) * spd * clampedDt;
        if (getTerrainHeight(nx, nz) > WATER_LEVEL + 2) {
          u.position.x = nx;
          u.position.z = nz;
        } else {
          u.yaw += 1.6 * clampedDt;
        }
        u.position.y = Math.max(WATER_LEVEL + 0.2, getTerrainHeight(u.position.x, u.position.z));
        u.carRig.root.position.copy(u.position);
        u.carRig.root.rotation.y = u.yaw;
        for (const w of u.carRig.wheels) w.rotation.x -= spd * clampedDt * 1.3;

        if (targetPos && targetDist < 420) {
          const tYaw = Math.atan2(-(targetPos.x - u.position.x), -(targetPos.z - u.position.z));
          u.carRig.turretPivot.rotation.y = tYaw - u.yaw;
          if (active && u.fireCooldown <= 0) {
            u.fireCooldown = targetIsPlayer ? 1.8 : 1.25;
            this._tmpDir.copy(targetPos).add(new THREE.Vector3(0, 1.5, 0)).sub(u.position).normalize();
            this._tmpVec.copy(u.position).add(new THREE.Vector3(0, 3.0, 0)).addScaledVector(this._tmpDir, 3);
            this.fireProjectile(this._tmpVec, this._tmpDir, 140, u.faction, false, false, targetIsPlayer ? 6 : 16);
          }
        }
      } else if (u.kind === 'soldier' && u.soldierRig) {
        // AI Infantry advancing & firing rifles
        const goalX = sector.x + Math.cos(u.orbitPhase) * 95;
        const goalZ = sector.z + Math.sin(u.orbitPhase) * 95;
        const dGoal = Math.hypot(goalX - u.position.x, goalZ - u.position.z);
        let spd = 0;
        if (dGoal > 18 && !(targetPos && targetDist < 85)) {
          const moveYaw = Math.atan2(-(goalX - u.position.x), -(goalZ - u.position.z));
          u.yaw = moveYaw;
          spd = 6.2;
          const nx = u.position.x - Math.sin(u.yaw) * spd * clampedDt;
          const nz = u.position.z - Math.cos(u.yaw) * spd * clampedDt;
          if (getTerrainHeight(nx, nz) > WATER_LEVEL + 1.2) {
            u.position.x = nx;
            u.position.z = nz;
          }
        } else if (targetPos) {
          u.yaw = Math.atan2(-(targetPos.x - u.position.x), -(targetPos.z - u.position.z));
        }
        u.position.y = Math.max(WATER_LEVEL + 0.1, getTerrainHeight(u.position.x, u.position.z));
        u.soldierRig.root.position.copy(u.position);
        u.soldierRig.root.rotation.y = u.yaw;
        u.soldierRig.animateWalk(spd, elapsed + u.id * 0.7, u.firingFlashTimer > 0);

        if (active && targetPos && targetDist < 260 && u.fireCooldown <= 0) {
          u.fireCooldown = targetIsPlayer ? 1.15 : 0.78 + Math.random() * 0.35;
          u.firingFlashTimer = 0.12;
          this._tmpDir.copy(targetPos).add(new THREE.Vector3(0, 1.3, 0)).sub(u.position).normalize();
          this._tmpVec.copy(u.position).add(new THREE.Vector3(0, 1.5, 0)).addScaledVector(this._tmpDir, 1.2);
          this.fireProjectile(this._tmpVec, this._tmpDir, 125, u.faction, false, false, targetIsPlayer ? 3 : 8);
        }
      }
    }

    // 3. Step Projectiles & Hit Detection
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= clampedDt;

      // Homing missile tracking curve
      if (p.isMissile && p.targetId !== null) {
        const tgt = this.units.find((u) => u.id === p.targetId && u.alive);
        if (tgt) {
          const speed = p.velocity.length();
          this._tmpVec.copy(tgt.position).sub(p.position).normalize();
          this._tmpDir.copy(p.velocity).normalize().lerp(this._tmpVec, 1 - Math.exp(-6.5 * clampedDt)).normalize();
          p.velocity.copy(this._tmpDir).multiplyScalar(speed);
        }
      }

      p.position.addScaledVector(p.velocity, clampedDt);
      p.mesh.position.copy(p.position);
      this._tmpVec.copy(p.position).add(p.velocity);
      p.mesh.lookAt(this._tmpVec);

      let remove = p.life <= 0 || p.position.y < Math.max(WATER_LEVEL, getTerrainHeight(p.position.x, p.position.z));

      // Check hits on AI units
      if (!remove) {
        for (let j = 0; j < this.units.length; j++) {
          const u = this.units[j];
          if (!u.alive || u.faction === p.faction) continue;
          const hitRad = u.kind === 'jet' ? (p.isMissile ? 19 : 13) : u.kind === 'car' ? (p.isMissile ? 12 : 7.5) : p.isMissile ? 9 : 4.2;
          if (p.position.distanceTo(u.position) < hitRad) {
            u.hp -= p.damage;
            remove = true;
            if (p.fromPlayer) {
              this.hitMarkerTimer = 0.22;
              events.hitConfirmed = true;
            }
            if (u.hp <= 0) {
              u.alive = false;
              u.respawnTimer = u.isBoss ? 26 : 8.5;
              const obj = u.jetRig?.root || u.carRig?.root || u.soldierRig?.root;
              if (obj) obj.visible = false;
              this.spawnExplosion(u.position, u.isBoss ? 3.0 : u.kind === 'jet' ? 1.8 : u.kind === 'car' ? 1.45 : 0.85);
              events.explosion = true;
              const expDist = p.position.distanceTo(playerPos);
              if (expDist < 420) {
                events.explosionNear = true;
                events.shakeImpulse = Math.max(events.shakeImpulse, u.isBoss ? 0.9 : 0.45 * (1 - expDist / 420));
              }

              if (u.faction === 'enemy') {
                const ticketLoss = u.isBoss ? 48 : u.kind === 'jet' ? 18 : u.kind === 'car' ? 14 : 7;
                this.enemyScore = Math.max(0, this.enemyScore - ticketLoss);
                if (p.fromPlayer) {
                  this.kills++;
                  this.streakCount++;
                  this.streakTimer = 12;
                  const lbl = u.isBoss ? 'BOSS ACE DESTROYED' : getStreakLabel(this.streakCount);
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
                  this.lastEvent = u.isBoss
                    ? 'Shot down Enemy Boss Ace!'
                    : `Destroyed enemy ${u.kind === 'jet' ? 'fighter' : u.kind === 'car' ? 'armored car' : 'trooper'}`;
                  this.lastEventTimer = 2.8;
                }
              } else {
                this.allyScore = Math.max(0, this.allyScore - (u.kind === 'jet' ? 18 : u.kind === 'car' ? 14 : 7));
              }
            } else if (p.isMissile) {
              this.spawnExplosion(p.position, 0.9);
              events.explosion = true;
            }
            break;
          }
        }
      }

      // Check hits on player (disabled in Explore Mode!)
      if (!remove && active && !this.exploreMode && p.faction === 'enemy') {
        const pHitRad = this.mode === 'air' ? 9.5 : this.mode === 'car' ? 4.2 : 1.9;
        if (p.position.distanceTo(playerPos) < pHitRad) {
          this.playerHp = Math.max(0, this.playerHp - p.damage * this.enemyDamageMult);
          events.playerHit = true;
          events.shakeImpulse = Math.max(events.shakeImpulse, 0.35);
          remove = true;
          if (this.playerHp <= 0) {
            this.spawnExplosion(playerPos, 1.9);
            this.streakCount = 0;
            this.streakTimer = 0;
            events.explosion = true;
            events.playerDied = true;
            events.shakeImpulse = 1.0;
            this.allyScore = Math.max(0, this.allyScore - 20);
          }
        }
      }

      if (remove) {
        if (p.isMissile) {
          this.spawnExplosion(p.position, 1.1);
          events.explosion = true;
        }
        this.group.remove(p.mesh);
        this.projectiles.splice(i, 1);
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
      const s = fx.scaleBase * (1 + t * 18);
      fx.flash.scale.setScalar(s * 0.65);
      (fx.flash.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.95;
      fx.ring.scale.setScalar(s * 1.15);
      (fx.ring.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.72;
    }

    // 5. Military Base Animations, Defense Turrets, Slow Capture & Gear Upgrades
    let allySectors = 0;
    let enemySectors = 0;
    let activeBase: CombatTelemetry['activeBase'] = null;

    for (let i = 0; i < this.sectorMeshes.length; i++) {
      const sm = this.sectorMeshes[i];
      const def = BATTLE_SECTORS[i];
      sm.baseRig.radarDish.rotation.y = elapsed * 0.9 + i;
      sm.baseRig.flagMesh.rotation.y = Math.sin(elapsed * 3.1 + i) * 0.16;

      let allyPower = 0;
      let enemyPower = 0;
      let playerInside = false;

      if (active && !this.exploreMode) {
        const dp = Math.hypot(playerPos.x - def.x, playerPos.z - def.z);
        if (dp < def.radius) {
          allyPower += 1.9;
          playerInside = true;
          // 3-Stage Multi-Domain Raid progression (Air Strike → Car Breach → Foot Assault!)
          if (sm.state.owner !== 'ally') {
            if (this.mode === 'air' && !sm.raidAirDone) {
              sm.raidAirDone = true;
              events.raidStageCompleted = 'Air Strike';
              this.lastEvent = `Base ${sm.state.code}: Air Strike complete! Switch to Car (2) to breach`;
              this.lastEventTimer = 4.0;
            } else if (this.mode === 'car' && !sm.raidCarDone) {
              sm.raidCarDone = true;
              events.raidStageCompleted = 'Car Breach';
              this.lastEvent = `Base ${sm.state.code}: Perimeter breached! Go On Foot (3) to secure`;
              this.lastEventTimer = 4.0;
            } else if (this.mode === 'foot' && !sm.raidFootDone) {
              sm.raidFootDone = true;
              events.raidStageCompleted = 'Foot Assault';
              this.lastEvent = `Base ${sm.state.code}: Bunker infiltrated — finish capture!`;
              this.lastEventTimer = 4.0;
            }
          }
          // Field repair & resupply when inside an allied base!
          if (sm.state.owner === 'ally') {
            this.playerHp = Math.min(this.playerMaxHp, this.playerHp + 8.5 * (this.armory.repairMult + this.eqDuty.repairBonus) * clampedDt);
          }
        }
      }
      for (const u of this.units) {
        if (!u.alive) continue;
        const d = Math.hypot(u.position.x - def.x, u.position.z - def.z);
        if (d < def.radius) {
          if (u.faction === 'ally') allyPower += u.kind === 'car' ? 1.15 : 0.75;
          else enemyPower += u.kind === 'car' ? 1.15 : 0.75;
        }
      }

      // Automated base defense turret fires at rival faction units! (silent in Explore Mode)
      if (active && !this.exploreMode && sm.state.owner !== 'neutral') {
        sm.baseRig.turretCooldown -= clampedDt;
        const tOwner = sm.state.owner;
        let tTarget: THREE.Vector3 | null = null;
        let tDist = 520;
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
            sm.baseRig.turretCooldown = 1.5;
            this._tmpDir.copy(tTarget).sub(sm.baseRig.turretWorldPos).normalize();
            this._tmpVec.copy(sm.baseRig.turretWorldPos).addScaledVector(this._tmpDir, 4.5);
            this.fireProjectile(this._tmpVec, this._tmpDir, 185, tOwner, false, false, tOwner === 'ally' ? 16 : 6);
          }
        }
      }

      // Slow tactical capture rate (~14 seconds sustained control solo, faster with allies; paused in Explore)
      const prevOwner = sm.state.owner;
      const delta = this.exploreMode ? 0 : (allyPower - enemyPower) * 0.044 * clampedDt;
      sm.state.progress = THREE.MathUtils.clamp(sm.state.progress + delta, -1, 1);
      if (sm.state.progress >= 0.98) sm.state.owner = 'ally';
      else if (sm.state.progress <= -0.98) sm.state.owner = 'enemy';
      else if (Math.abs(sm.state.progress) < 0.2) sm.state.owner = 'neutral';

      if (sm.state.owner !== prevOwner && sm.state.owner !== 'neutral') {
        events.sectorCaptured = true;
        sm.baseRig.setOwnerVisual(sm.state.owner);
        if (sm.state.owner === 'ally') {
          events.allyBaseCaptured = true;
          this.refreshGearStats(true);
          const allThree = sm.raidAirDone && sm.raidCarDone && sm.raidFootDone;
          this.lastEvent = allThree
            ? `3-STAGE RAID COMPLETE on Base ${sm.state.code}! Upgraded to ${this.currentGear.name}!`
            : `Base ${sm.state.code} captured — upgraded to ${this.currentGear.name}!`;
        } else {
          sm.raidAirDone = false;
          sm.raidCarDone = false;
          sm.raidFootDone = false;
          this.refreshGearStats(false);
          this.lastEvent = `Enemy captured Base ${sm.state.code}`;
        }
        this.lastEventTimer = 4.2;
      }

      if (playerInside) {
        activeBase = {
          code: sm.state.code,
          name: sm.state.name,
          reward: sm.state.reward,
          owner: sm.state.owner,
          progress: sm.state.progress,
          inRepairZone: sm.state.owner === 'ally',
          raidAirDone: sm.raidAirDone,
          raidCarDone: sm.raidCarDone,
          raidFootDone: sm.raidFootDone,
        };
      }

      const col = sm.state.owner === 'ally' ? 0x38bdf8 : sm.state.owner === 'enemy' ? 0xef4444 : 0xfbbf24;
      (sm.pillar.material as THREE.MeshBasicMaterial).color.setHex(col);
      (sm.ring.material as THREE.MeshBasicMaterial).color.setHex(col);

      if (sm.state.owner === 'ally') allySectors++;
      else if (sm.state.owner === 'enemy') enemySectors++;
    }

    if (active && !this.exploreMode && !this.battleResult) {
      this.ticketTimer += clampedDt;
      if (this.ticketTimer >= 1.5) {
        this.ticketTimer = 0;
        if (allySectors > enemySectors) this.enemyScore = Math.max(0, this.enemyScore - (allySectors - enemySectors) * 3);
        if (enemySectors > allySectors) this.allyScore = Math.max(0, this.allyScore - (enemySectors - allySectors) * 3);
      }
      if (this.enemyScore <= 0) {
        this.battleResult = 'victory';
      } else if (this.allyScore <= 0) {
        this.battleResult = 'defeat';
      }
    }

    // 6. Project In-View Enemy Target Brackets for HUD Lock-On
    const targets: TargetProjection[] = [];
    const blips: CombatUnitBlip[] = [];
    let bestLockId: number | null = null;
    let bestLockScore = Infinity;

    camera.updateMatrixWorld();
    this._mat4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);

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

      targets.push({
        id: u.id,
        kind: u.kind,
        screenX: sx,
        screenY: sy,
        distM: Math.round(dist),
        hpPct: Math.max(0, Math.round((u.hp / u.maxHp) * 100)),
        locked: false,
        isBoss: u.isBoss,
      });
    }

    this.currentLockId = bestLockId;
    for (const t of targets) {
      if (t.id === bestLockId) t.locked = true;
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
        allyScore: this.allyScore,
        enemyScore: this.enemyScore,
        allyMaxScore: this.allyMaxScore,
        enemyMaxScore: this.enemyMaxScore,
        allyCount,
        enemyCount,
        sectors: this.sectorMeshes.map((sm) => ({ ...sm.state })),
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
        basesHeld: allySectors,
        activeBase,
        streakCount: this.streakCount,
        streakTimer: this.streakTimer,
        comboLabel: this.comboLabel,
        reloading: this.reloading,
        exploreMode: this.exploreMode,
        raidBonusReady: Boolean(activeBase && activeBase.raidAirDone && activeBase.raidCarDone && activeBase.raidFootDone),
        nearestLandmark: null,
      },
    };
  }

  public dispose(): void {
    this.carRig.dispose();
    this.footRig.dispose();
    for (const sm of this.sectorMeshes) {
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
    this.allyTracerMat.dispose();
    this.enemyTracerMat.dispose();
    this.missileMat.dispose();
    this.expSphereGeo.dispose();
    this.expRingGeo.dispose();
  }
}
