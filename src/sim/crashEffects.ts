import * as THREE from 'three';
import { getSolidSurfaceHeight, getSurfaceHeight, getSurfaceNormal, testSphereVsWorld } from './collision';
import { buildDownedTrooperModel } from './combatModels';
import { WATER_LEVEL } from './worldData';

export type CrashSurface = 'ground' | 'water' | 'building';
export type CrashKind = 'aircraft' | 'vehicle' | 'trooper';

export interface CrashInfo {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  quaternion?: THREE.Quaternion;
  surface: CrashSurface;
  kind: CrashKind;
  scale: number;
  hullHex: number;
  secondaryHex: number;
  liveryHex: number;
  impactSpeedMps: number;
}

interface DebrisBody {
  mesh: THREE.Object3D;
  vel: THREE.Vector3;
  angVel: THREE.Vector3;
  radius: number;
  restitution: number;
  bounces: number;
  settled: boolean;
  sinking: boolean;
  burning: boolean;
  burnLife: number;
  isPrimary: boolean;
}

interface ShardBody {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  angVel: THREE.Vector3;
  scale: number;
  settled: boolean;
  sinking: boolean;
  bounces: number;
}

interface PuffParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
  kind: 'smoke' | 'fire' | 'splash';
}

interface SparkParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  isSplash: boolean;
}

interface BlastSphere {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  offset: THREE.Vector3;
  delay: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  baseOpacity: number;
}

// Module-scope zero-GC scratch objects
const _dummy = new THREE.Object3D();
const _norm = { x: 0, y: 1, z: 0 };
const _qStep = new THREE.Quaternion();
const _axis = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export interface CrashEngineOptions {
  useOwnLight?: boolean;
  autoExpireSec?: number | null;
}

/**
 * Multi-stage crash physics, structural debris scatter, fireball/smoke/water-splash FX,
 * glowing embers, and persistent burning wreck site for Air, Armored, and Foot losses.
 */
export class CrashEffectsEngine {
  public readonly group = new THREE.Group();
  public active = false;
  public elapsed = 0;
  public surface: CrashSurface = 'ground';
  public readonly orbitCenter = new THREE.Vector3();
  public readonly fireLightState = { position: new THREE.Vector3(), intensity: 0, color: 0xff7a1a };

  private readonly isSoftwareGl: boolean;
  private readonly useOwnLight: boolean;
  private readonly autoExpireSec: number | null;
  private readonly shardCount: number;
  private readonly smokeCount: number;
  private readonly sparkCount: number;

  private readonly blastGroup = new THREE.Group();
  private readonly debrisGroup = new THREE.Group();
  private readonly fireLight = new THREE.PointLight(0xff8c2b, 0, 140, 1.4);

  private blastSpheres: BlastSphere[] = [];
  private shockRing: THREE.Mesh;
  private shockRingMat: THREE.MeshBasicMaterial;
  private secondaryRing: THREE.Mesh;
  private secondaryRingMat: THREE.MeshBasicMaterial;
  private scorchDecal: THREE.Mesh;
  private scorchMat: THREE.MeshBasicMaterial;

  private debris: DebrisBody[] = [];
  private primaryDebris: DebrisBody | null = null;
  private crashScale = 1;
  private isTrooper = false;
  private smokeEmitTimer = 0;
  private fireEmitTimer = 0;
  private emberEmitTimer = 0;

  private readonly shards: ShardBody[] = [];
  private readonly shardMesh: THREE.InstancedMesh;
  private readonly shardGeo: THREE.BufferGeometry;
  private readonly shardMat: THREE.MeshStandardMaterial;

  private readonly puffs: PuffParticle[] = [];
  private readonly puffMesh: THREE.InstancedMesh;
  private readonly puffGeo: THREE.BufferGeometry;
  private readonly puffMat: THREE.MeshBasicMaterial;

  private readonly sparks: SparkParticle[] = [];
  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly sparkGeo: THREE.BufferGeometry;
  private readonly sparkMat: THREE.MeshBasicMaterial;

  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];
  private readonly cleanupCallbacks: Array<() => void> = [];

  private readonly blastGeo: THREE.SphereGeometry;
  private readonly ringGeo: THREE.RingGeometry;
  private readonly scorchGeo: THREE.CircleGeometry;

  private readonly colorSmokeDark = new THREE.Color(0x1e222a);
  private readonly colorSmokeMid = new THREE.Color(0x3a404c);
  private readonly colorFireCore = new THREE.Color(0xfff1b8);
  private readonly colorFireMid = new THREE.Color(0xff7b1a);
  private readonly colorFireRed = new THREE.Color(0xb91c1c);
  private readonly colorSplash = new THREE.Color(0xdbf3ff);
  private readonly colorSplashFoam = new THREE.Color(0x7dd3fc);
  private readonly colorEmber = new THREE.Color(0xffb347);
  private readonly colorHotSpark = new THREE.Color(0xfff3b0);
  private readonly colorScratch = new THREE.Color();

  constructor(isSoftwareGl: boolean, options?: CrashEngineOptions) {
    this.isSoftwareGl = isSoftwareGl;
    this.useOwnLight = options?.useOwnLight ?? true;
    this.autoExpireSec = options?.autoExpireSec ?? null;
    const isPooledAi = this.autoExpireSec !== null;
    this.shardCount = isSoftwareGl ? (isPooledAi ? 12 : 18) : (isPooledAi ? 22 : 38);
    this.smokeCount = isSoftwareGl ? (isPooledAi ? 16 : 24) : (isPooledAi ? 28 : 46);
    this.sparkCount = isSoftwareGl ? (isPooledAi ? 20 : 32) : (isPooledAi ? 36 : 68);

    this.group.visible = false;
    this.group.add(this.blastGroup, this.debrisGroup);
    if (this.useOwnLight) {
      this.group.add(this.fireLight);
    }

    this.blastGeo = new THREE.SphereGeometry(1, isSoftwareGl ? 10 : 14, isSoftwareGl ? 8 : 12);
    this.ringGeo = new THREE.RingGeometry(0.62, 1.0, isSoftwareGl ? 20 : 32).rotateX(-Math.PI / 2);
    this.scorchGeo = new THREE.CircleGeometry(1, isSoftwareGl ? 18 : 28).rotateX(-Math.PI / 2);

    this.shockRingMat = new THREE.MeshBasicMaterial({
      color: 0xffe49e,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.shockRing = new THREE.Mesh(this.ringGeo, this.shockRingMat);
    this.blastGroup.add(this.shockRing);

    this.secondaryRingMat = new THREE.MeshBasicMaterial({
      color: 0xff8b2e,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.secondaryRing = new THREE.Mesh(this.ringGeo, this.secondaryRingMat);
    this.blastGroup.add(this.secondaryRing);

    this.scorchMat = new THREE.MeshBasicMaterial({
      color: 0x0b0d10,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.scorchDecal = new THREE.Mesh(this.scorchGeo, this.scorchMat);
    this.blastGroup.add(this.scorchDecal);

    // Instanced jagged metal scrap shards
    this.shardGeo = new THREE.BoxGeometry(1.15, 0.14, 0.72);
    this.shardMat = new THREE.MeshStandardMaterial({
      color: 0x8f99a8,
      metalness: 0.78,
      roughness: 0.42,
    });
    this.shardMesh = new THREE.InstancedMesh(this.shardGeo, this.shardMat, this.shardCount);
    this.shardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shardMesh.frustumCulled = false;
    this.group.add(this.shardMesh);
    for (let i = 0; i < this.shardCount; i++) {
      this.shards.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        angVel: new THREE.Vector3(),
        scale: 1,
        settled: false,
        sinking: false,
        bounces: 0,
      });
      this.shardMesh.setColorAt(i, new THREE.Color(i % 3 === 0 ? 0x3b424d : i % 3 === 1 ? 0x9aa4b2 : 0x5c3d2e));
    }

    // Instanced billowing smoke / fire / water-splash puffs
    this.puffGeo = new THREE.DodecahedronGeometry(1, isSoftwareGl ? 0 : 1);
    this.puffMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    this.puffMesh = new THREE.InstancedMesh(this.puffGeo, this.puffMat, this.smokeCount);
    this.puffMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.puffMesh.frustumCulled = false;
    this.group.add(this.puffMesh);
    for (let i = 0; i < this.smokeCount; i++) {
      this.puffs.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        maxAge: 1,
        startScale: 1,
        endScale: 3,
        kind: 'smoke',
      });
      this.puffMesh.setColorAt(i, this.colorSmokeDark);
    }

    // Instanced sparks / glowing embers / splash droplets
    this.sparkGeo = new THREE.BoxGeometry(0.28, 0.28, 0.9);
    this.sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(this.sparkGeo, this.sparkMat, this.sparkCount);
    this.sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sparkMesh.frustumCulled = false;
    this.group.add(this.sparkMesh);
    for (let i = 0; i < this.sparkCount; i++) {
      this.sparks.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        maxAge: 1,
        isSplash: false,
      });
      this.sparkMesh.setColorAt(i, this.colorEmber);
    }

    this.hideAllInstances();
  }

  private hideAllInstances(): void {
    _dummy.position.set(0, -99999, 0);
    _dummy.scale.setScalar(0.0001);
    _dummy.updateMatrix();
    for (let i = 0; i < this.shardCount; i++) this.shardMesh.setMatrixAt(i, _dummy.matrix);
    for (let i = 0; i < this.smokeCount; i++) this.puffMesh.setMatrixAt(i, _dummy.matrix);
    for (let i = 0; i < this.sparkCount; i++) this.sparkMesh.setMatrixAt(i, _dummy.matrix);
    this.shardMesh.instanceMatrix.needsUpdate = true;
    this.puffMesh.instanceMatrix.needsUpdate = true;
    this.sparkMesh.instanceMatrix.needsUpdate = true;
  }

  public clear(): void {
    this.active = false;
    this.elapsed = 0;
    this.isTrooper = false;
    this.primaryDebris = null;
    this.group.visible = false;
    this.fireLight.intensity = 0;
    this.fireLightState.intensity = 0;

    for (const bs of this.blastSpheres) {
      this.blastGroup.remove(bs.mesh);
      bs.mat.dispose();
    }
    this.blastSpheres = [];

    while (this.debrisGroup.children.length > 0) {
      this.debrisGroup.remove(this.debrisGroup.children[0]);
    }
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
    for (const fn of this.cleanupCallbacks) fn();
    this.disposableGeos.length = 0;
    this.disposableMats.length = 0;
    this.cleanupCallbacks.length = 0;
    this.debris = [];

    for (const s of this.shards) s.active = false;
    for (const p of this.puffs) p.active = false;
    for (const sp of this.sparks) sp.active = false;

    this.shockRingMat.opacity = 0;
    this.secondaryRingMat.opacity = 0;
    this.scorchMat.opacity = 0;
    this.hideAllInstances();
  }

  public trigger(info: CrashInfo): void {
    this.clear();

    this.active = true;
    this.elapsed = 0;
    this.surface = info.surface;
    this.isTrooper = info.kind === 'trooper';
    const speedFactor = THREE.MathUtils.clamp(info.impactSpeedMps / 75, 0.75, 1.85);
    this.crashScale = this.isTrooper ? 1.0 : info.scale * (0.85 + speedFactor * 0.35);

    const origin = info.position.clone();
    const groundY = getSolidSurfaceHeight(origin.x, origin.z, false);
    if (origin.y < groundY + (this.isTrooper ? 0.25 : 1.2)) {
      origin.y = groundY + (this.isTrooper ? 0.25 : 1.2);
    }
    this.orbitCenter.copy(origin);
    this.group.visible = true;

    const isWater = info.surface === 'water';

    if (this.isTrooper) {
      // Tasteful non-gory downed trooper sequence: no huge fireball, scorch, or metal shrapnel
      this.shockRingMat.opacity = 0;
      this.secondaryRingMat.opacity = 0;
      this.scorchMat.opacity = 0;
      this.scorchDecal.visible = false;
      this.fireLight.intensity = 0;

      this.spawnStructuralDebris(info, origin, isWater);

      const puffCount = isWater ? 8 : 5;
      for (let i = 0; i < puffCount; i++) {
        this.spawnPuff(
          origin.x + randRange(-0.9, 0.9),
          groundY + 0.35,
          origin.z + randRange(-0.9, 0.9),
          isWater ? 'splash' : 'smoke',
          isWater ? 0.5 : 0.45,
          isWater ? 2.1 : 1.9,
          isWater ? 1.2 : 1.4,
          isWater ? randRange(3.5, 8.0) : randRange(1.2, 3.0)
        );
      }
      return;
    }

    // 1. Shockwave rings & ground scorch decal (airburst keeps rings at blast altitude, skips ground scorch)
    const isAirburst = !isWater && origin.y - groundY > 18;
    const ringY = isAirburst ? origin.y : Math.max(groundY + 0.35, origin.y * 0.2 + groundY * 0.8);
    this.shockRing.position.set(origin.x, ringY, origin.z);
    this.shockRingMat.color.setHex(isWater ? 0xe0f2fe : 0xfff0b3);
    this.shockRingMat.opacity = 0.92;
    this.shockRing.scale.setScalar(1);

    this.secondaryRing.position.copy(this.shockRing.position);
    this.secondaryRing.position.y += 0.15;
    this.secondaryRingMat.color.setHex(isWater ? 0x38bdf8 : 0xff7b1a);
    this.secondaryRingMat.opacity = 0.78;
    this.secondaryRing.scale.setScalar(0.8);

    this.scorchDecal.position.set(origin.x, groundY + 0.14, origin.z);
    if (!isWater && !isAirburst) {
      this.scorchMat.color.setHex(0x0b0d10);
      this.scorchMat.opacity = 0.72;
      this.scorchDecal.scale.setScalar(7.5 * this.crashScale);
      this.scorchDecal.visible = true;
    } else {
      this.scorchMat.opacity = 0;
      this.scorchDecal.visible = false;
    }

    // 2. Multi-stage fireball blooms (or steam/spray core on water)
    const bloomCount = this.isSoftwareGl ? 4 : 7;
    for (let i = 0; i < bloomCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: isWater
          ? i === 0
            ? 0xf0f9ff
            : i % 2 === 0
              ? 0xffa94d
              : 0xbae6fd
          : i === 0
            ? 0xfffbe0
            : i < 3
              ? 0xff9d2e
              : 0xd9381e,
        transparent: true,
        opacity: i === 0 ? 0.98 : 0.86,
        blending: isWater && i > 1 ? THREE.NormalBlending : THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.blastGeo, mat);
      const offset =
        i === 0
          ? new THREE.Vector3(0, 1.2 * this.crashScale, 0)
          : new THREE.Vector3(
              randRange(-3.2, 3.2) * this.crashScale,
              randRange(0.8, 5.4) * this.crashScale,
              randRange(-3.2, 3.2) * this.crashScale
            );
      mesh.position.copy(origin).add(offset);
      this.blastGroup.add(mesh);
      this.blastSpheres.push({
        mesh,
        mat,
        offset,
        delay: i === 0 ? 0 : randRange(0.03, 0.22),
        maxLife: i === 0 ? 0.65 : randRange(0.85, 1.45),
        startScale: (i === 0 ? 1.8 : randRange(1.2, 2.4)) * this.crashScale,
        endScale: (i === 0 ? 11.5 : randRange(6.5, 12.0)) * this.crashScale,
        baseOpacity: i === 0 ? 0.98 : 0.82,
      });
    }

    // Dynamic firelight illuminating nearby wreckage
    const lightCol = isWater ? 0xffb36b : 0xff7a1a;
    const lightIntensity = 160 * this.crashScale;
    this.fireLight.color.setHex(lightCol);
    this.fireLight.position.set(origin.x, origin.y + 4.5, origin.z);
    this.fireLight.intensity = lightIntensity;
    this.fireLightState.color = lightCol;
    this.fireLightState.position.copy(this.fireLight.position);
    this.fireLightState.intensity = lightIntensity;

    // 3. Structural aircraft / vehicle debris chunks
    this.spawnStructuralDebris(info, origin, isWater);

    // 4. Instanced tumbling scrap metal shards
    const carryVel = info.velocity.clone().multiplyScalar(0.38);
    if (carryVel.length() > 38) carryVel.setLength(38);
    for (let i = 0; i < this.shardCount; i++) {
      const s = this.shards[i];
      s.active = true;
      s.settled = false;
      s.sinking = false;
      s.bounces = 0;
      s.scale = randRange(0.55, 1.85) * Math.min(1.5, info.scale);
      s.pos.set(
        origin.x + randRange(-2.5, 2.5),
        origin.y + randRange(0.3, 2.8),
        origin.z + randRange(-2.5, 2.5)
      );
      const angle = Math.random() * Math.PI * 2;
      const horiz = randRange(10, 36) * (0.8 + speedFactor * 0.3);
      s.vel.set(
        Math.cos(angle) * horiz + carryVel.x,
        randRange(10, 32) + Math.max(0, carryVel.y * 0.2),
        Math.sin(angle) * horiz + carryVel.z
      );
      s.rot.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      s.angVel.set(randRange(-11, 11), randRange(-11, 11), randRange(-11, 11));
    }

    // 5. Initial smoke & water splash puff burst
    const initialPuffs = isWater ? 18 : 14;
    for (let i = 0; i < initialPuffs; i++) {
      this.spawnPuff(
        origin.x + randRange(-3.8, 3.8) * this.crashScale,
        origin.y + randRange(0.6, 4.2) * this.crashScale,
        origin.z + randRange(-3.8, 3.8) * this.crashScale,
        isWater ? 'splash' : i < 5 ? 'fire' : 'smoke',
        isWater ? randRange(1.8, 3.8) * this.crashScale : randRange(2.0, 4.5) * this.crashScale,
        isWater ? randRange(6.5, 11.5) * this.crashScale : randRange(7.5, 14.5) * this.crashScale,
        randRange(1.4, 3.4),
        isWater ? randRange(12, 26) : randRange(5, 13)
      );
    }

    // 6. Sparks / embers (or water spray droplets)
    for (let i = 0; i < this.sparkCount; i++) {
      const sp = this.sparks[i];
      sp.active = true;
      sp.isSplash = isWater;
      sp.age = 0;
      sp.maxAge = randRange(0.65, isWater ? 1.55 : 2.1);
      sp.pos.set(origin.x + randRange(-1.8, 1.8), origin.y + randRange(0.5, 2.5), origin.z + randRange(-1.8, 1.8));
      const a = Math.random() * Math.PI * 2;
      const spd = isWater ? randRange(8, 28) : randRange(14, 46);
      sp.vel.set(
        Math.cos(a) * spd + carryVel.x * 0.45,
        isWater ? randRange(14, 34) : randRange(8, 30),
        Math.sin(a) * spd + carryVel.z * 0.45
      );
      this.sparkMesh.setColorAt(
        i,
        isWater ? (i % 2 === 0 ? this.colorSplash : this.colorSplashFoam) : i % 3 === 0 ? this.colorHotSpark : this.colorEmber
      );
    }
    this.sparkMat.blending = isWater ? THREE.NormalBlending : THREE.AdditiveBlending;
    this.sparkMat.needsUpdate = true;
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
  }

  private spawnStructuralDebris(info: CrashInfo, origin: THREE.Vector3, isWater: boolean): void {
    const hullMat = new THREE.MeshStandardMaterial({
      color: info.hullHex,
      roughness: 0.42,
      metalness: 0.52,
    });
    const secMat = new THREE.MeshStandardMaterial({
      color: info.secondaryHex,
      roughness: 0.65,
      metalness: 0.35,
    });
    const liveryMat = new THREE.MeshStandardMaterial({
      color: info.liveryHex,
      roughness: 0.38,
      metalness: 0.55,
    });
    const charMat = new THREE.MeshStandardMaterial({
      color: 0x20232a,
      roughness: 0.92,
      metalness: 0.18,
    });
    this.disposableMats.push(hullMat, secMat, liveryMat, charMat);

    const sc = info.scale;
    const carry = info.velocity.clone().multiplyScalar(0.32);
    if (carry.length() > 34) carry.setLength(34);

    if (info.quaternion) {
      _fwd.set(0, 0, -1).applyQuaternion(info.quaternion);
      _right.set(1, 0, 0).applyQuaternion(info.quaternion);
    } else {
      _fwd.set(0, 0, -1);
      _right.set(1, 0, 0);
    }

    const addPart = (
      obj: THREE.Object3D,
      localOffX: number,
      localOffY: number,
      localOffZ: number,
      ejectVel: THREE.Vector3,
      radius: number,
      burning: boolean,
      isPrimary = false
    ) => {
      obj.position.set(
        origin.x + _right.x * localOffX + _fwd.x * localOffZ,
        origin.y + localOffY + 0.8,
        origin.z + _right.z * localOffX + _fwd.z * localOffZ
      );
      if (info.quaternion) obj.quaternion.copy(info.quaternion);
      obj.castShadow = !this.isSoftwareGl;
      this.debrisGroup.add(obj);

      const body: DebrisBody = {
        mesh: obj,
        vel: ejectVel.add(carry),
        angVel: new THREE.Vector3(
          randRange(-4.8, 4.8) * (isPrimary ? 0.5 : 1),
          randRange(-4.2, 4.2) * (isPrimary ? 0.45 : 1),
          randRange(-5.6, 5.6) * (isPrimary ? 0.55 : 1)
        ),
        radius: radius * sc,
        restitution: isPrimary ? 0.24 : 0.34,
        bounces: 0,
        settled: false,
        sinking: false,
        burning: burning && !isWater,
        burnLife: isPrimary ? 999 : randRange(3.2, 6.2),
        isPrimary,
      };
      this.debris.push(body);
      if (isPrimary) this.primaryDebris = body;
    };

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.disposableGeos.push(g);
      return g;
    };

    if (info.kind === 'vehicle') {
      // Armored tank breakup: hull, turret + barrel, 4 wheels
      const hull = new THREE.Group();
      const bodyMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6 * sc, 0.9 * sc, 4.1 * sc)), secMat);
      const scorchTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2 * sc, 0.25 * sc, 3.0 * sc)), charMat);
      scorchTop.position.y = 0.5 * sc;
      hull.add(bodyMesh, scorchTop);
      addPart(hull, 0, 0.4, 0, new THREE.Vector3(randRange(-3, 3), 6, randRange(-3, 3)), 1.0, true, true);

      const turret = new THREE.Group();
      const tHead = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.6 * sc, 0.72 * sc, 1.9 * sc)), hullMat);
      const barrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12 * sc, 0.14 * sc, 3.2 * sc, 8).rotateX(Math.PI / 2)), charMat);
      barrel.position.set(0, 0.08 * sc, -1.9 * sc);
      turret.add(tHead, barrel);
      addPart(turret, 0, 1.4, 0, new THREE.Vector3(randRange(-9, 9), randRange(16, 26), randRange(-9, 9)), 0.95, true);

      const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.55 * sc, 0.55 * sc, 0.42 * sc, 10).rotateZ(Math.PI / 2));
      for (const sx of [-1.4, 1.4]) {
        for (const sz of [-1.2, 1.2]) {
          const w = new THREE.Mesh(wheelGeo, charMat);
          addPart(w, sx * sc, 0.2, sz * sc, new THREE.Vector3(sx * randRange(8, 16), randRange(9, 17), sz * randRange(7, 15)), 0.5, false);
        }
      }
      return;
    }

    if (info.kind === 'trooper') {
      // Shared detailed tactical operator lying flat + detached detailed carbine
      const downed = buildDownedTrooperModel({
        suitHex: info.hullHex,
        gearHex: info.secondaryHex,
        accentHex: info.liveryHex,
      });
      this.cleanupCallbacks.push(downed.dispose);

      const { body, rifle } = downed;
      body.rotation.y = Math.random() * Math.PI * 2;
      body.position.set(origin.x, origin.y + 0.24, origin.z);
      this.debrisGroup.add(body);

      const trooperBody: DebrisBody = {
        mesh: body,
        vel: new THREE.Vector3(randRange(-1.2, 1.2), 1.4, randRange(-1.2, 1.2)),
        angVel: new THREE.Vector3(randRange(-0.9, 0.9), randRange(-0.6, 0.6), randRange(-0.6, 0.6)),
        radius: 0.26,
        restitution: 0.1,
        bounces: 0,
        settled: false,
        sinking: false,
        burning: false,
        burnLife: 0,
        isPrimary: true,
      };
      this.debris.push(trooperBody);
      this.primaryDebris = trooperBody;

      rifle.position.set(origin.x + randRange(-0.7, 0.7), origin.y + 0.55, origin.z + randRange(-0.7, 0.7));
      rifle.rotation.set(0, Math.random() * Math.PI * 2, Math.PI / 2);
      this.debrisGroup.add(rifle);
      this.debris.push({
        mesh: rifle,
        vel: new THREE.Vector3(randRange(-2.8, 2.8), 3.4, randRange(-2.8, 2.8)),
        angVel: new THREE.Vector3(randRange(-4.5, 4.5), randRange(-4.5, 4.5), randRange(-3.5, 3.5)),
        radius: 0.1,
        restitution: 0.28,
        bounces: 0,
        settled: false,
        sinking: false,
        burning: false,
        burnLife: 0,
        isPrimary: false,
      });
      return;
    }

    // Aircraft breakup: 9 distinct recognizable structural sections tinted to active aircraft livery
    // 1. Primary charred forward fuselage + canopy nose
    const nose = new THREE.Group();
    const fuselageBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.75 * sc, 0.95 * sc, 4.4 * sc, 10).rotateX(Math.PI / 2)), hullMat);
    const noseCone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.75 * sc, 2.2 * sc, 10).rotateX(-Math.PI / 2)), liveryMat);
    noseCone.position.z = -3.3 * sc;
    const charredBreak = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.92 * sc, 0.88 * sc, 0.65 * sc, 9).rotateX(Math.PI / 2)), charMat);
    charredBreak.position.z = 2.1 * sc;
    nose.add(fuselageBody, noseCone, charredBreak);
    addPart(
      nose,
      0,
      0.5,
      -1.8 * sc,
      new THREE.Vector3(randRange(-5, 5), randRange(6, 11), randRange(-6, 4)),
      1.15,
      true,
      true
    );

    // 2. Aft tail section with vertical fin
    const tail = new THREE.Group();
    const tailCone = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.88 * sc, 0.36 * sc, 4.6 * sc, 10).rotateX(-Math.PI / 2)), hullMat);
    const fin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22 * sc, 2.35 * sc, 1.85 * sc)), liveryMat);
    fin.position.set(0, 1.35 * sc, 1.35 * sc);
    tail.add(tailCone, fin);
    addPart(
      tail,
      0,
      0.6,
      2.6 * sc,
      new THREE.Vector3(randRange(-11, 11), randRange(12, 20), randRange(8, 17)),
      1.05,
      true
    );

    // 3. Left & Right Wings with livery stripes
    const wingGeo = trackGeo(new THREE.BoxGeometry(4.8 * sc, 0.24 * sc, 1.85 * sc));
    const stripeGeo = trackGeo(new THREE.BoxGeometry(1.1 * sc, 0.28 * sc, 1.88 * sc));
    for (const side of [-1, 1]) {
      const wing = new THREE.Group();
      const slab = new THREE.Mesh(wingGeo, hullMat);
      const stripe = new THREE.Mesh(stripeGeo, liveryMat);
      stripe.position.x = side * 1.45 * sc;
      const tipScorch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95 * sc, 0.3 * sc, 1.65 * sc)), charMat);
      tipScorch.position.x = -side * 2.0 * sc;
      wing.add(slab, stripe, tipScorch);
      addPart(
        wing,
        side * 3.1 * sc,
        0.5,
        0.2 * sc,
        new THREE.Vector3(side * randRange(14, 24), randRange(11, 22), randRange(-8, 12)),
        0.85,
        true
      );
    }

    // 4. Left & Right Horizontal Stabilizers
    const stabGeo = trackGeo(new THREE.BoxGeometry(2.1 * sc, 0.16 * sc, 0.95 * sc));
    for (const side of [-1, 1]) {
      const stab = new THREE.Mesh(stabGeo, secMat);
      addPart(
        stab,
        side * 1.4 * sc,
        0.9,
        3.6 * sc,
        new THREE.Vector3(side * randRange(10, 20), randRange(13, 24), randRange(6, 16)),
        0.55,
        false
      );
    }

    // 5. Twin Engine Pods / Nacelles
    const podGeo = trackGeo(new THREE.CylinderGeometry(0.48 * sc, 0.44 * sc, 2.0 * sc, 10).rotateX(Math.PI / 2));
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(podGeo, charMat);
      addPart(
        pod,
        side * 2.3 * sc,
        0.1,
        -0.5 * sc,
        new THREE.Vector3(side * randRange(11, 21), randRange(8, 18), randRange(-14, -4)),
        0.65,
        true
      );
    }

    // 6. Landing gear strut & wheel
    const gear = new THREE.Group();
    const strut = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1 * sc, 0.1 * sc, 1.3 * sc, 6)), secMat);
    const wheel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.4 * sc, 0.4 * sc, 0.28 * sc, 10).rotateZ(Math.PI / 2)), charMat);
    wheel.position.y = -0.65 * sc;
    gear.add(strut, wheel);
    addPart(
      gear,
      randRange(-1, 1) * sc,
      -0.2,
      -1.0 * sc,
      new THREE.Vector3(randRange(-14, 14), randRange(14, 26), randRange(-12, 12)),
      0.45,
      false
    );
  }

  private spawnPuff(
    x: number,
    y: number,
    z: number,
    kind: 'smoke' | 'fire' | 'splash',
    startScale: number,
    endScale: number,
    maxAge: number,
    riseSpeed: number
  ): void {
    // Reuse oldest or inactive puff slot
    let slot = this.puffs.find((p) => !p.active);
    if (!slot) {
      let oldest = this.puffs[0];
      for (const p of this.puffs) {
        if (p.age / p.maxAge > oldest.age / oldest.maxAge) oldest = p;
      }
      slot = oldest;
    }
    slot.active = true;
    slot.kind = kind;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.pos.set(x, y, z);
    slot.vel.set(randRange(-3.2, 3.2), riseSpeed, randRange(-3.2, 3.2));
  }

  private spawnEmber(x: number, y: number, z: number): void {
    let slot = this.sparks.find((s) => !s.active);
    if (!slot) return;
    slot.active = true;
    slot.isSplash = false;
    slot.age = 0;
    slot.maxAge = randRange(0.7, 1.5);
    slot.pos.set(x + randRange(-1.4, 1.4), y + randRange(0.3, 1.6), z + randRange(-1.4, 1.4));
    const a = Math.random() * Math.PI * 2;
    slot.vel.set(Math.cos(a) * randRange(2.5, 8.5), randRange(6.5, 16.0), Math.sin(a) * randRange(2.5, 8.5));
  }

  public step(dt: number): void {
    if (!this.active) return;
    const cdt = Math.min(dt, 0.05);
    this.elapsed += cdt;
    const isWater = this.surface === 'water';

    // 1. Update shockwave rings (skipped for downed troopers)
    if (!this.isTrooper) {
      const ringT = Math.min(1, this.elapsed / 1.15);
      const ringEase = 1 - Math.pow(1 - ringT, 3);
      this.shockRing.scale.setScalar((1.5 + ringEase * 54) * this.crashScale);
      this.shockRingMat.opacity = Math.max(0, (1 - ringT) * 0.85);

      const ring2T = Math.min(1, this.elapsed / 1.65);
      const ring2Ease = 1 - Math.pow(1 - ring2T, 2.5);
      this.secondaryRing.scale.setScalar((1.0 + ring2Ease * 40) * this.crashScale);
      this.secondaryRingMat.opacity = Math.max(0, (1 - ring2T) * 0.65);
    }

    // 2. Update multi-stage fireball blooms
    for (const bs of this.blastSpheres) {
      const localT = (this.elapsed - bs.delay) / bs.maxLife;
      if (localT < 0) {
        bs.mesh.visible = false;
        continue;
      }
      if (localT >= 1) {
        bs.mesh.visible = false;
        continue;
      }
      bs.mesh.visible = true;
      const ease = 1 - Math.pow(1 - localT, 3);
      bs.mesh.scale.setScalar(THREE.MathUtils.lerp(bs.startScale, bs.endScale, ease));
      bs.mesh.position.y += cdt * (isWater ? 11 : 6.5);
      bs.mat.opacity = Math.max(0, (1 - localT * localT) * bs.baseOpacity);
    }

    // Auto-expire pooled enemy wrecks cleanly after smoke & debris play out
    if (this.autoExpireSec !== null && this.elapsed >= this.autoExpireSec) {
      this.clear();
      return;
    }
    const expireFade =
      this.autoExpireSec !== null && this.elapsed > this.autoExpireSec - 3.0
        ? Math.max(0, (this.autoExpireSec - this.elapsed) / 3.0)
        : 1;
    const stopEmitting = this.autoExpireSec !== null && this.elapsed > this.autoExpireSec - 3.5;

    // 3. Dynamic fire light flicker at wreck site (disabled for downed troopers)
    if (this.isTrooper) {
      this.fireLight.intensity = 0;
      this.fireLightState.intensity = 0;
    } else {
      const wreck = this.primaryDebris ? this.primaryDebris.mesh.position : this.orbitCenter;
      const lx = wreck.x;
      const ly = Math.max(WATER_LEVEL + 2.5, wreck.y + 3.8);
      const lz = wreck.z;
      let nextInt = 0;
      if (isWater) {
        nextInt = Math.max(0, 140 * this.crashScale * (1 - this.elapsed / 1.4));
      } else {
        const blastDecay = Math.max(0, 1 - this.elapsed / 1.1) * 180 * this.crashScale;
        const flicker = 0.78 + Math.sin(this.elapsed * 23) * 0.14 + Math.cos(this.elapsed * 37) * 0.12;
        nextInt = (blastDecay + 24 * this.crashScale * flicker) * expireFade;
      }
      this.fireLight.position.set(lx, ly, lz);
      this.fireLight.intensity = nextInt;
      this.fireLightState.position.set(lx, ly, lz);
      this.fireLightState.intensity = nextInt;
      this.fireLightState.color = isWater ? 0xffb36b : 0xff7a1a;
    }
    if (this.autoExpireSec !== null && this.scorchDecal.visible && expireFade < 1) {
      this.scorchMat.opacity = 0.72 * expireFade;
    }

    // 4. Update structural debris bodies (gravity, terrain bounce, friction, water splash/sink)
    const gravity = 24.5;
    for (const d of this.debris) {
      if (d.settled) continue;

      const gx = d.mesh.position.x;
      const gz = d.mesh.position.z;
      const rawGround = getSurfaceHeight(gx, gz);
      const solidFloor = getSolidSurfaceHeight(gx, gz, false);
      const onFloorDeck = solidFloor > Math.max(WATER_LEVEL, rawGround) + 0.05;
      const overWater = !onFloorDeck && rawGround < WATER_LEVEL;
      const surfY = solidFloor + d.radius;

      if (!d.sinking) {
        d.vel.y -= gravity * cdt;
        d.vel.multiplyScalar(Math.pow(0.992, cdt * 60));
        d.mesh.position.addScaledVector(d.vel, cdt);

        // Deflect debris off vertical base retaining walls under the floor & solid building walls
        const wallHit = testSphereVsWorld(d.mesh.position.x, d.mesh.position.y, d.mesh.position.z, d.radius, false, true);
        if (wallHit.hit) {
          d.mesh.position.x += wallHit.nx * (wallHit.pushDist + 0.05);
          d.mesh.position.y += wallHit.ny * (wallHit.pushDist + 0.05);
          d.mesh.position.z += wallHit.nz * (wallHit.pushDist + 0.05);
          const vnWall = d.vel.x * wallHit.nx + d.vel.y * wallHit.ny + d.vel.z * wallHit.nz;
          if (vnWall < 0) {
            d.vel.x -= wallHit.nx * vnWall * (1 + d.restitution);
            d.vel.y -= wallHit.ny * vnWall * (1 + d.restitution);
            d.vel.z -= wallHit.nz * vnWall * (1 + d.restitution);
            d.vel.multiplyScalar(0.72);
          }
        }

        const angSpeed = d.angVel.length();
        if (angSpeed > 0.01) {
          _axis.copy(d.angVel).divideScalar(angSpeed);
          _qStep.setFromAxisAngle(_axis, angSpeed * cdt);
          d.mesh.quaternion.premultiply(_qStep).normalize();
        }

        if (d.mesh.position.y <= surfY) {
          d.mesh.position.y = surfY;
          if (overWater) {
            if (Math.abs(d.vel.y) > 4.5) {
              this.spawnPuff(
                d.mesh.position.x,
                WATER_LEVEL + 0.8,
                d.mesh.position.z,
                'splash',
                1.2 * this.crashScale,
                4.2 * this.crashScale,
                1.1,
                randRange(6, 14)
              );
            }
            d.vel.multiplyScalar(0.28);
            d.angVel.multiplyScalar(0.35);
            d.sinking = true;
          } else {
            if (onFloorDeck) {
              _norm.x = 0;
              _norm.y = 1;
              _norm.z = 0;
            } else {
              getSurfaceNormal(gx, gz, _norm);
            }
            const vn = d.vel.x * _norm.x + d.vel.y * _norm.y + d.vel.z * _norm.z;
            if (vn < -1.2 && d.bounces < 4) {
              d.vel.x -= _norm.x * vn * (1 + d.restitution);
              d.vel.y -= _norm.y * vn * (1 + d.restitution);
              d.vel.z -= _norm.z * vn * (1 + d.restitution);
              d.vel.x *= 0.68;
              d.vel.z *= 0.68;
              d.angVel.multiplyScalar(0.58);
              d.bounces++;
              // Kick up a puff of dust/smoke on hard debris bounce
              this.spawnPuff(
                d.mesh.position.x,
                surfY,
                d.mesh.position.z,
                'smoke',
                0.9 * this.crashScale,
                2.8 * this.crashScale,
                1.3,
                randRange(2.5, 5.5)
              );
            } else {
              d.vel.set(0, 0, 0);
              d.angVel.set(0, 0, 0);
              d.settled = true;
            }
          }
        }
      } else {
        // Gentle sink beneath ocean surface
        d.mesh.position.y -= (d.isPrimary ? 0.35 : 0.75) * cdt;
        d.vel.multiplyScalar(Math.pow(0.92, cdt * 60));
        d.mesh.position.x += d.vel.x * cdt;
        d.mesh.position.z += d.vel.z * cdt;
        if (d.mesh.position.y < WATER_LEVEL - 8) {
          d.settled = true;
        }
      }

      if (d.burning && !d.sinking && d.burnLife > 0) {
        d.burnLife -= cdt;
        if (Math.random() < (d.isPrimary ? 0.38 : 0.14)) {
          this.spawnPuff(
            d.mesh.position.x + randRange(-0.8, 0.8),
            d.mesh.position.y + 0.6,
            d.mesh.position.z + randRange(-0.8, 0.8),
            Math.random() < 0.3 ? 'fire' : 'smoke',
            0.85 * this.crashScale,
            (d.isPrimary ? 4.8 : 2.6) * this.crashScale,
            d.isPrimary ? 2.8 : 1.8,
            randRange(4.0, 9.5)
          );
        }
      }
    }

    // Smoothly track orbit focus onto the primary wreck / downed trooper
    if (this.primaryDebris) {
      const tx = this.primaryDebris.mesh.position.x;
      const ty = Math.max(WATER_LEVEL + (this.isTrooper ? 0.45 : 1.2), this.primaryDebris.mesh.position.y + (this.isTrooper ? 0.3 : 0.8));
      const tz = this.primaryDebris.mesh.position.z;
      const follow = 1 - Math.exp(-5.5 * cdt);
      this.orbitCenter.x = THREE.MathUtils.lerp(this.orbitCenter.x, tx, follow);
      this.orbitCenter.y = THREE.MathUtils.lerp(this.orbitCenter.y, ty, follow);
      this.orbitCenter.z = THREE.MathUtils.lerp(this.orbitCenter.z, tz, follow);
    }

    // 5. Continuous burning wreck smoke/flame/ember emission (skipped for downed troopers & expiring pools)
    if (!isWater && !this.isTrooper && !stopEmitting) {
      this.smokeEmitTimer += cdt;
      if (this.smokeEmitTimer > 0.11) {
        this.smokeEmitTimer = 0;
        this.spawnPuff(
          this.orbitCenter.x + randRange(-1.8, 1.8) * this.crashScale,
          this.orbitCenter.y + randRange(0.2, 1.4),
          this.orbitCenter.z + randRange(-1.8, 1.8) * this.crashScale,
          'smoke',
          1.4 * this.crashScale,
          6.8 * this.crashScale,
          randRange(2.4, 4.0),
          randRange(5.5, 11.5)
        );
      }
      this.fireEmitTimer += cdt;
      if (this.fireEmitTimer > 0.09) {
        this.fireEmitTimer = 0;
        this.spawnPuff(
          this.orbitCenter.x + randRange(-1.6, 1.6) * this.crashScale,
          this.orbitCenter.y + randRange(0.0, 0.9),
          this.orbitCenter.z + randRange(-1.6, 1.6) * this.crashScale,
          'fire',
          1.1 * this.crashScale,
          2.6 * this.crashScale,
          randRange(0.45, 0.82),
          randRange(6.0, 12.0)
        );
      }
      this.emberEmitTimer += cdt;
      if (this.emberEmitTimer > 0.07) {
        this.emberEmitTimer = 0;
        this.spawnEmber(this.orbitCenter.x, this.orbitCenter.y, this.orbitCenter.z);
      }
    } else if (this.elapsed < 6.0) {
      // Gentle rising steam/foam plume after ocean impact
      this.smokeEmitTimer += cdt;
      if (this.smokeEmitTimer > 0.24) {
        this.smokeEmitTimer = 0;
        this.spawnPuff(
          this.orbitCenter.x + randRange(-2.2, 2.2),
          WATER_LEVEL + 0.6,
          this.orbitCenter.z + randRange(-2.2, 2.2),
          'splash',
          1.2 * this.crashScale,
          4.6 * this.crashScale,
          1.8,
          randRange(3.5, 7.0)
        );
      }
    }

    // 6. Step instanced metal scrap shards
    let shardsDirty = false;
    for (let i = 0; i < this.shardCount; i++) {
      const s = this.shards[i];
      if (!s.active) continue;
      shardsDirty = true;
      if (!s.settled) {
        const rawG = getSurfaceHeight(s.pos.x, s.pos.z);
        const solidG = getSolidSurfaceHeight(s.pos.x, s.pos.z, false);
        const ow = solidG <= Math.max(WATER_LEVEL, rawG) + 0.05 && rawG < WATER_LEVEL;
        const floorY = solidG + 0.16;
        if (!s.sinking) {
          s.vel.y -= gravity * cdt;
          s.pos.addScaledVector(s.vel, cdt);
          const sw = testSphereVsWorld(s.pos.x, s.pos.y, s.pos.z, 0.25, false, true);
          if (sw.hit) {
            s.pos.x += sw.nx * (sw.pushDist + 0.04);
            s.pos.z += sw.nz * (sw.pushDist + 0.04);
            const vnW = s.vel.x * sw.nx + s.vel.z * sw.nz;
            if (vnW < 0) {
              s.vel.x -= sw.nx * vnW * 1.35;
              s.vel.z -= sw.nz * vnW * 1.35;
            }
          }
          s.rot.x += s.angVel.x * cdt;
          s.rot.y += s.angVel.y * cdt;
          s.rot.z += s.angVel.z * cdt;
          if (s.pos.y <= floorY) {
            s.pos.y = floorY;
            if (ow) {
              s.sinking = true;
              s.vel.multiplyScalar(0.2);
            } else if (Math.abs(s.vel.y) > 2.2 && s.bounces < 3) {
              s.vel.y = Math.abs(s.vel.y) * 0.36;
              s.vel.x *= 0.6;
              s.vel.z *= 0.6;
              s.angVel.multiplyScalar(0.55);
              s.bounces++;
            } else {
              s.settled = true;
              s.vel.set(0, 0, 0);
            }
          }
        } else {
          s.pos.y -= 0.9 * cdt;
          if (s.pos.y < WATER_LEVEL - 5) s.settled = true;
        }
      }
      _dummy.position.copy(s.pos);
      _dummy.rotation.copy(s.rot);
      _dummy.scale.setScalar(s.scale);
      _dummy.updateMatrix();
      this.shardMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (shardsDirty) this.shardMesh.instanceMatrix.needsUpdate = true;

    // 7. Step instanced smoke, fire & splash puffs
    let puffsColorDirty = false;
    for (let i = 0; i < this.smokeCount; i++) {
      const p = this.puffs[i];
      if (!p.active) {
        _dummy.position.set(0, -99999, 0);
        _dummy.scale.setScalar(0.0001);
        _dummy.updateMatrix();
        this.puffMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.age += cdt;
      const t = p.age / p.maxAge;
      if (t >= 1) {
        p.active = false;
        _dummy.position.set(0, -99999, 0);
        _dummy.scale.setScalar(0.0001);
        _dummy.updateMatrix();
        this.puffMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.pos.addScaledVector(p.vel, cdt);
      if (p.kind === 'splash') {
        p.vel.y -= 13.5 * cdt;
        if (p.pos.y < WATER_LEVEL + 0.3) {
          p.pos.y = WATER_LEVEL + 0.3;
          p.vel.y = 0;
        }
      } else {
        // Gentle wind drift
        p.vel.x += 0.9 * cdt;
        p.vel.z += 0.45 * cdt;
      }
      const scale = THREE.MathUtils.lerp(p.startScale, p.endScale, Math.pow(t, 0.7)) * (t > 0.75 ? 1 - (t - 0.75) * 2.2 : 1);
      _dummy.position.copy(p.pos);
      _dummy.rotation.set(t * 1.4 + i, i * 0.7 + t * 0.9, t * 0.5);
      _dummy.scale.setScalar(Math.max(0.01, scale));
      _dummy.updateMatrix();
      this.puffMesh.setMatrixAt(i, _dummy.matrix);

      if (p.kind === 'fire') {
        if (t < 0.35) this.colorScratch.lerpColors(this.colorFireCore, this.colorFireMid, t / 0.35);
        else this.colorScratch.lerpColors(this.colorFireMid, this.colorFireRed, (t - 0.35) / 0.65);
      } else if (p.kind === 'splash') {
        this.colorScratch.lerpColors(this.colorSplash, this.colorSplashFoam, t);
      } else {
        this.colorScratch.lerpColors(this.colorSmokeDark, this.colorSmokeMid, Math.min(1, t * 1.4));
      }
      this.puffMesh.setColorAt(i, this.colorScratch);
      puffsColorDirty = true;
    }
    this.puffMesh.instanceMatrix.needsUpdate = true;
    if (puffsColorDirty && this.puffMesh.instanceColor) this.puffMesh.instanceColor.needsUpdate = true;

    // 8. Step instanced embers / water spray droplets
    for (let i = 0; i < this.sparkCount; i++) {
      const sp = this.sparks[i];
      if (!sp.active) {
        _dummy.position.set(0, -99999, 0);
        _dummy.scale.setScalar(0.0001);
        _dummy.updateMatrix();
        this.sparkMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      sp.age += cdt;
      const t = sp.age / sp.maxAge;
      if (t >= 1) {
        sp.active = false;
        _dummy.position.set(0, -99999, 0);
        _dummy.scale.setScalar(0.0001);
        _dummy.updateMatrix();
        this.sparkMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      sp.vel.y -= (sp.isSplash ? 26 : 19) * cdt;
      sp.pos.addScaledVector(sp.vel, cdt);
      const fade = Math.max(0.01, 1 - t);
      _dummy.position.copy(sp.pos);
      _dummy.lookAt(sp.pos.x + sp.vel.x, sp.pos.y + sp.vel.y, sp.pos.z + sp.vel.z);
      _dummy.scale.set(fade * (sp.isSplash ? 1.15 : 0.8), fade * (sp.isSplash ? 1.15 : 0.8), fade * (sp.isSplash ? 1.6 : 1.9));
      _dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.clear();
    this.blastGeo.dispose();
    this.ringGeo.dispose();
    this.scorchGeo.dispose();
    this.shockRingMat.dispose();
    this.secondaryRingMat.dispose();
    this.scorchMat.dispose();
    this.shardGeo.dispose();
    this.shardMat.dispose();
    this.puffGeo.dispose();
    this.puffMat.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
  }
}

/**
 * Reusable pool of full CrashEffectsEngine instances for enemy & allied AI aircraft/vehicle kills.
 * Shares a single dynamic PointLight across all active AI explosions to preserve frame rate
 * while delivering identical multi-stage fireballs, debris scatter, smoke, embers, and shockwaves.
 */
export class EnemyExplosionPool {
  public readonly group = new THREE.Group();
  private readonly slots: CrashEffectsEngine[] = [];
  private readonly sharedLight = new THREE.PointLight(0xff7a1a, 0, 180, 1.35);

  constructor(isSoftwareGl: boolean) {
    const poolSize = isSoftwareGl ? 2 : 4;
    for (let i = 0; i < poolSize; i++) {
      const fx = new CrashEffectsEngine(isSoftwareGl, {
        useOwnLight: false,
        autoExpireSec: 11.5,
      });
      this.slots.push(fx);
      this.group.add(fx.group);
    }
    this.group.add(this.sharedLight);
  }

  public trigger(info: CrashInfo): void {
    // Prefer an inactive slot; otherwise recycle the oldest active wreck
    let slot = this.slots.find((s) => !s.active);
    if (!slot) {
      slot = this.slots[0];
      for (let i = 1; i < this.slots.length; i++) {
        if (this.slots[i].elapsed > slot.elapsed) slot = this.slots[i];
      }
    }
    slot.trigger(info);
  }

  public step(dt: number): void {
    let bestInt = 0;
    let bestSlot: CrashEffectsEngine | null = null;
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      s.step(dt);
      if (s.active && s.fireLightState.intensity > bestInt) {
        bestInt = s.fireLightState.intensity;
        bestSlot = s;
      }
    }
    if (bestSlot) {
      this.sharedLight.position.copy(bestSlot.fireLightState.position);
      this.sharedLight.color.setHex(bestSlot.fireLightState.color);
      this.sharedLight.intensity = bestInt;
    } else {
      this.sharedLight.intensity = 0;
    }
  }

  public clear(): void {
    for (const s of this.slots) s.clear();
    this.sharedLight.intensity = 0;
  }

  public dispose(): void {
    for (const s of this.slots) s.dispose();
    this.sharedLight.intensity = 0;
  }
}
