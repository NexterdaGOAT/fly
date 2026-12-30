import * as THREE from 'three';
import { getSurfaceHeight } from './collision';
import { WATER_LEVEL } from './worldData';

const CITY_CX = -1250;
const CITY_CZ = -260;
const BLOCK_PITCH = 96;
const GRID_MIN = -7;
const GRID_MAX = 7;
const LANE_OFFSET = 4.6;
const MAX_CARS = 90;

interface TrafficCar {
  gx: number;
  gz: number;
  dir: number; // 0=+Z, 1=+X, 2=-Z, 3=-X
  t: number; // 0..1 progress between intersections
  speed: number; // blocks/sec
  laneSign: number;
  x: number;
  z: number;
  y: number;
  yaw: number;
  colorHex: number;
  lengthScale: number;
  respawnTimer: number;
  hitCooldown: number;
}

const DIR_DX = [0, 1, 0, -1];
const DIR_DZ = [1, 0, -1, 0];
const CAR_COLORS = [
  0xe2e8f0, // pearl white
  0x94a3b8, // silver
  0x334155, // charcoal
  0x1d4ed8, // royal blue
  0x0284c7, // sky metallic
  0xd97706, // amber
  0xb91c1c, // crimson
  0x0f766e, // teal
  0xfacc15, // city cab yellow
];

export interface TrafficHitInfo {
  index: number;
  x: number;
  y: number;
  z: number;
  dirX: number;
  dirZ: number;
  speedMps: number;
}

export interface CityTrafficHandles {
  group: THREE.Group;
  setDensity: (density: number) => void;
  update: (dt: number, isNight: boolean) => void;
  checkCollision: (
    px: number,
    py: number,
    pz: number,
    playerRadius: number,
    outHit: TrafficHitInfo,
    knockOutCar: boolean
  ) => boolean;
  dispose: () => void;
}

export function buildCityTraffic(): CityTrafficHandles {
  const group = new THREE.Group();
  const bodyGeo = new THREE.BoxGeometry(1.9, 0.72, 4.1);
  const cabinGeo = new THREE.BoxGeometry(1.62, 0.56, 2.0);
  const lightGeo = new THREE.BoxGeometry(1.56, 0.18, 0.22);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.38,
    metalness: 0.35,
  });
  const cabinMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.16,
    metalness: 0.55,
  });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  const bodyMesh = new THREE.InstancedMesh(bodyGeo, bodyMat, MAX_CARS);
  const cabinMesh = new THREE.InstancedMesh(cabinGeo, cabinMat, MAX_CARS);
  const headMesh = new THREE.InstancedMesh(lightGeo, headMat, MAX_CARS);
  const tailMesh = new THREE.InstancedMesh(lightGeo, tailMat, MAX_CARS);

  bodyMesh.frustumCulled = false;
  cabinMesh.frustumCulled = false;
  headMesh.frustumCulled = false;
  tailMesh.frustumCulled = false;

  group.add(bodyMesh, cabinMesh, headMesh, tailMesh);

  const cars: TrafficCar[] = [];
  const color = new THREE.Color();
  const nodeX = (gx: number) => CITY_CX + gx * BLOCK_PITCH;
  const nodeZ = (gz: number) => CITY_CZ + gz * BLOCK_PITCH;

  for (let i = 0; i < MAX_CARS; i++) {
    const gx = GRID_MIN + ((i * 5) % (GRID_MAX - GRID_MIN));
    const gz = GRID_MIN + ((i * 3) % (GRID_MAX - GRID_MIN));
    const dir = i % 4;
    const car: TrafficCar = {
      gx,
      gz,
      dir,
      t: (i * 0.37) % 1,
      speed: 0.16 + ((i * 19) % 10) * 0.014,
      laneSign: 1,
      x: nodeX(gx),
      z: nodeZ(gz),
      y: 0,
      yaw: 0,
      colorHex: CAR_COLORS[i % CAR_COLORS.length],
      lengthScale: 0.92 + ((i * 7) % 4) * 0.08,
      respawnTimer: 0,
      hitCooldown: 0,
    };
    cars.push(car);
    color.setHex(car.colorHex);
    bodyMesh.setColorAt(i, color);
  }
  if (bodyMesh.instanceColor) bodyMesh.instanceColor.needsUpdate = true;

  let activeCount = Math.round(MAX_CARS * 0.5);
  const dummy = new THREE.Object3D();

  const pickNextDir = (car: TrafficCar) => {
    const nx = car.gx + DIR_DX[car.dir];
    const nz = car.gz + DIR_DZ[car.dir];
    car.gx = nx;
    car.gz = nz;

    const candidates: number[] = [];
    for (let d = 0; d < 4; d++) {
      // Avoid immediate U-turn unless at corner dead-end
      if (d === (car.dir + 2) % 4) continue;
      const tx = car.gx + DIR_DX[d];
      const tz = car.gz + DIR_DZ[d];
      if (tx >= GRID_MIN && tx <= GRID_MAX && tz >= GRID_MIN && tz <= GRID_MAX) {
        candidates.push(d);
      }
    }
    if (candidates.length === 0) {
      car.dir = (car.dir + 2) % 4;
    } else if (candidates.includes(car.dir) && Math.random() < 0.62) {
      // Prefer going straight smoothly
    } else {
      car.dir = candidates[Math.floor(Math.random() * candidates.length)];
    }
  };

  const setDensity = (density: number) => {
    const clamped = Math.max(0, Math.min(1, density));
    activeCount = Math.round(MAX_CARS * clamped);
    bodyMesh.count = activeCount;
    cabinMesh.count = activeCount;
    headMesh.count = activeCount;
    tailMesh.count = activeCount;
    group.visible = activeCount > 0;
  };
  setDensity(0.5);

  const update = (dt: number, isNight: boolean) => {
    if (activeCount <= 0) return;
    headMesh.visible = true;
    headMat.color.setHex(isNight ? 0xfff8d6 : 0xdbeafe);
    tailMat.color.setHex(isNight ? 0xff2a2a : 0x991b1b);

    for (let i = 0; i < activeCount; i++) {
      const car = cars[i];
      if (car.hitCooldown > 0) car.hitCooldown = Math.max(0, car.hitCooldown - dt);
      if (car.respawnTimer > 0) {
        car.respawnTimer = Math.max(0, car.respawnTimer - dt);
        dummy.position.set(0, -1000, 0);
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        bodyMesh.setMatrixAt(i, dummy.matrix);
        cabinMesh.setMatrixAt(i, dummy.matrix);
        headMesh.setMatrixAt(i, dummy.matrix);
        tailMesh.setMatrixAt(i, dummy.matrix);
        continue;
      }

      car.t += car.speed * dt;
      if (car.t >= 1) {
        car.t -= 1;
        pickNextDir(car);
      }

      const dx = DIR_DX[car.dir];
      const dz = DIR_DZ[car.dir];
      // Right-hand lane perpendicular vector
      const px = -dz * LANE_OFFSET;
      const pz = dx * LANE_OFFSET;

      car.x = nodeX(car.gx) + dx * car.t * BLOCK_PITCH + px;
      car.z = nodeZ(car.gz) + dz * car.t * BLOCK_PITCH + pz;
      car.y = Math.max(WATER_LEVEL + 0.6, getSurfaceHeight(car.x, car.z)) + 0.24;
      car.yaw = Math.atan2(dx, dz);

      dummy.position.set(car.x, car.y + 0.54, car.z);
      dummy.rotation.set(0, car.yaw, 0);
      dummy.scale.set(1, 1, car.lengthScale);
      dummy.updateMatrix();
      bodyMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(car.x - dx * 0.25, car.y + 1.12, car.z - dz * 0.25);
      dummy.scale.set(1, 1, car.lengthScale);
      dummy.updateMatrix();
      cabinMesh.setMatrixAt(i, dummy.matrix);

      const frontDist = 2.02 * car.lengthScale;
      dummy.position.set(car.x + dx * frontDist, car.y + 0.58, car.z + dz * frontDist);
      dummy.scale.set(1, isNight ? 1.35 : 0.85, 1);
      dummy.updateMatrix();
      headMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(car.x - dx * frontDist, car.y + 0.58, car.z - dz * frontDist);
      dummy.scale.set(1, isNight ? 1.25 : 0.8, 1);
      dummy.updateMatrix();
      tailMesh.setMatrixAt(i, dummy.matrix);
    }

    bodyMesh.instanceMatrix.needsUpdate = true;
    cabinMesh.instanceMatrix.needsUpdate = true;
    headMesh.instanceMatrix.needsUpdate = true;
    tailMesh.instanceMatrix.needsUpdate = true;
  };

  const checkCollision = (
    px: number,
    py: number,
    pz: number,
    playerRadius: number,
    outHit: TrafficHitInfo,
    knockOutCar: boolean
  ): boolean => {
    if (activeCount <= 0) return false;
    // Fast city bounding-box reject before scanning cars
    if (px < CITY_CX - 760 || px > CITY_CX + 760 || pz < CITY_CZ - 760 || pz > CITY_CZ + 760) {
      return false;
    }
    for (let i = 0; i < activeCount; i++) {
      const car = cars[i];
      if (car.respawnTimer > 0 || car.hitCooldown > 0) continue;
      if (py < car.y - 1.2 || py > car.y + 2.6 + playerRadius * 0.45) continue;

      const dx = px - car.x;
      const dz = pz - car.z;
      if (dx * dx + dz * dz > (3.2 + playerRadius) * (3.2 + playerRadius)) continue;

      const dirX = DIR_DX[car.dir];
      const dirZ = DIR_DZ[car.dir];
      const along = Math.abs(dx * dirX + dz * dirZ);
      const across = Math.abs(-dx * dirZ + dz * dirX);
      const halfLen = 2.05 * car.lengthScale + playerRadius * 0.72;
      const halfWid = 0.98 + playerRadius * 0.72;
      if (along > halfLen || across > halfWid) continue;

      outHit.index = i;
      outHit.x = car.x;
      outHit.y = car.y + 0.75;
      outHit.z = car.z;
      outHit.dirX = dirX;
      outHit.dirZ = dirZ;
      outHit.speedMps = car.speed * BLOCK_PITCH;
      if (knockOutCar) {
        car.respawnTimer = 9.5;
      } else {
        car.hitCooldown = 1.1;
      }
      return true;
    }
    return false;
  };

  const dispose = () => {
    bodyGeo.dispose();
    cabinGeo.dispose();
    lightGeo.dispose();
    bodyMat.dispose();
    cabinMat.dispose();
    headMat.dispose();
    tailMat.dispose();
  };

  return { group, setDensity, update, checkCollision, dispose };
}
