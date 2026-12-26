import { WATER_LEVEL, getTerrainHeight } from './worldData';

export type ColliderGroup = 'world' | 'airports' | 'city' | 'landmark' | 'base' | 'props' | 'parked';

interface ColliderBase {
  group: ColliderGroup;
  minY: number;
  maxY: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  label?: string;
  baseIdx?: number;
  isFloorSlab?: boolean;
  solidInExplore?: boolean;
}

export interface BoxCollider extends ColliderBase {
  kind: 'box';
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
  cos: number;
  sin: number;
  rampStartY?: number;
  rampEndY?: number;
}

export interface CylCollider extends ColliderBase {
  kind: 'cyl';
  cx: number;
  cz: number;
  radius: number;
}

export type WorldCollider = BoxCollider | CylCollider;

const colliders: WorldCollider[] = [];
const floorSlabs: BoxCollider[] = [];

// 2D spatial hash grids for O(1) collision & floor queries (lazily rebuilt after batch world edits)
const CELL_SIZE = 128;
const GRID_OFFSET = 2048;
const GRID_STRIDE = 4096;
let colliderGrid = new Map<number, number[]>();
let floorGrid = new Map<number, number[]>();
let gridDirty = true;
let colStamp = new Int32Array(0);
let colStampSeq = 1;

function cellKey(cx: number, cz: number): number {
  return (cx + GRID_OFFSET) * GRID_STRIDE + (cz + GRID_OFFSET);
}

function insertBoxIntoGrid(grid: Map<number, number[]>, idx: number, minX: number, maxX: number, minZ: number, maxZ: number): void {
  const x0 = Math.floor(minX / CELL_SIZE);
  const x1 = Math.floor(maxX / CELL_SIZE);
  const z0 = Math.floor(minZ / CELL_SIZE);
  const z1 = Math.floor(maxZ / CELL_SIZE);
  for (let cx = x0; cx <= x1; cx++) {
    for (let cz = z0; cz <= z1; cz++) {
      const k = cellKey(cx, cz);
      let bucket = grid.get(k);
      if (!bucket) {
        bucket = [];
        grid.set(k, bucket);
      }
      bucket.push(idx);
    }
  }
}

function ensureGrids(): void {
  if (!gridDirty) return;
  colliderGrid = new Map();
  floorGrid = new Map();
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    insertBoxIntoGrid(colliderGrid, i, c.minX, c.maxX, c.minZ, c.maxZ);
  }
  for (let i = 0; i < floorSlabs.length; i++) {
    const c = floorSlabs[i];
    insertBoxIntoGrid(floorGrid, i, c.minX, c.maxX, c.minZ, c.maxZ);
  }
  if (colStamp.length < colliders.length + 64) {
    colStamp = new Int32Array(colliders.length + 128);
  }
  gridDirty = false;
}

// Exact rendered terrain height grid (bilinear + diagonal triangle-matched to Three.js PlaneGeometry)
let gridWorldSize = 0;
let gridSegments = 0;
let gridHeights: Float32Array | null = null;

export function setTerrainHeightGrid(worldSize: number, segments: number, heights: Float32Array): void {
  gridWorldSize = worldSize;
  gridSegments = segments;
  gridHeights = heights;
}

/**
 * Samples the EXACT rendered terrain triangle surface height at (x, z).
 * Matches Three.js PlaneGeometry vertex positions and diagonal split exactly,
 * falling back to analytic getTerrainHeight() before world initialization.
 */
export function getSurfaceHeight(x: number, z: number): number {
  if (!gridHeights || gridSegments <= 0 || gridWorldSize <= 0) {
    return getTerrainHeight(x, z);
  }
  const half = gridWorldSize * 0.5;
  const gx = ((x + half) / gridWorldSize) * gridSegments;
  const gz = ((z + half) / gridWorldSize) * gridSegments;
  if (gx < 0 || gz < 0 || gx >= gridSegments || gz >= gridSegments) {
    return getTerrainHeight(x, z);
  }
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const fx = gx - ix;
  const fz = gz - iz;
  const stride = gridSegments + 1;

  const h00 = gridHeights[iz * stride + ix];
  const h10 = gridHeights[iz * stride + ix + 1];
  const h01 = gridHeights[(iz + 1) * stride + ix];
  const h11 = gridHeights[(iz + 1) * stride + ix + 1];

  // Three.js PlaneGeometry splits quad diagonally along (1,0) -> (0,1)
  if (fx + fz <= 1) {
    return h00 + fx * (h10 - h00) + fz * (h01 - h00);
  }
  return h11 + (1 - fx) * (h01 - h11) + (1 - fz) * (h10 - h11);
}

export function getGroundSurfaceY(x: number, z: number): number {
  return Math.max(WATER_LEVEL, getSurfaceHeight(x, z));
}

export function getSurfaceNormal(x: number, z: number, out: { x: number; y: number; z: number }): void {
  const e = 6;
  const hL = getSurfaceHeight(x - e, z);
  const hR = getSurfaceHeight(x + e, z);
  const hD = getSurfaceHeight(x, z - e);
  const hU = getSurfaceHeight(x, z + e);
  const nx = hL - hR;
  const ny = 2 * e;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  out.x = nx / len;
  out.y = ny / len;
  out.z = nz / len;
}

export function clearColliderGroup(group: ColliderGroup): void {
  for (let i = colliders.length - 1; i >= 0; i--) {
    if (colliders[i].group === group) colliders.splice(i, 1);
  }
  for (let i = floorSlabs.length - 1; i >= 0; i--) {
    if (floorSlabs[i].group === group) floorSlabs.splice(i, 1);
  }
  gridDirty = true;
}

function getSlabSurfaceY(c: BoxCollider, lz: number): number {
  if (c.rampStartY !== undefined && c.rampEndY !== undefined) {
    const t = Math.max(0, Math.min(1, (lz + c.halfD) / (2 * c.halfD || 1)));
    return c.rampStartY + t * (c.rampEndY - c.rampStartY);
  }
  return c.maxY;
}

/**
 * Returns the highest solid walkable/landable surface at (x, z), including terrain,
 * water level, solid base decks, multi-level skyscraper floors, and sloped staircase ramps.
 * Pass maxY to query the floor beneath a unit's current level instead of jumping to upper floors.
 */
export function getSolidSurfaceHeight(x: number, z: number, ignoreBases = false, maxY?: number): number {
  let best = Math.max(WATER_LEVEL, getSurfaceHeight(x, z));
  if (floorSlabs.length === 0) return best;
  ensureGrids();
  const bucket = floorGrid.get(cellKey(Math.floor(x / CELL_SIZE), Math.floor(z / CELL_SIZE)));
  if (!bucket) return best;
  for (let bi = 0; bi < bucket.length; bi++) {
    const c = floorSlabs[bucket[bi]];
    if (ignoreBases && c.group === 'base' && !c.solidInExplore) continue;
    if (x < c.minX || x > c.maxX || z < c.minZ || z > c.maxZ) continue;
    if (c.maxY <= best) continue;
    const dx = x - c.cx;
    const dz = z - c.cz;
    const lx = dx * c.cos - dz * c.sin;
    const lz = dx * c.sin + dz * c.cos;
    if (Math.abs(lx) <= c.halfW && Math.abs(lz) <= c.halfD) {
      const sy = getSlabSurfaceY(c, lz);
      if (maxY !== undefined && sy > maxY) continue;
      if (sy > best) best = sy;
    }
  }
  return best;
}

export interface BoxColliderOptions {
  isFloorSlab?: boolean;
  solidInExplore?: boolean;
  rampStartY?: number;
  rampEndY?: number;
}

export function addBoxCollider(
  group: ColliderGroup,
  cx: number,
  cz: number,
  minY: number,
  maxY: number,
  width: number,
  depth: number,
  rotY = 0,
  label?: string,
  baseIdx?: number,
  opts?: BoxColliderOptions
): void {
  const halfW = Math.max(0.25, width * 0.5);
  const halfD = Math.max(0.25, depth * 0.5);
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const extX = Math.abs(cos) * halfW + Math.abs(sin) * halfD;
  const extZ = Math.abs(sin) * halfW + Math.abs(cos) * halfD;
  const box: BoxCollider = {
    kind: 'box',
    group,
    cx,
    cz,
    minY,
    maxY,
    halfW,
    halfD,
    cos,
    sin,
    minX: cx - extX,
    maxX: cx + extX,
    minZ: cz - extZ,
    maxZ: cz + extZ,
    label,
    baseIdx,
    isFloorSlab: opts?.isFloorSlab,
    solidInExplore: opts?.solidInExplore,
    rampStartY: opts?.rampStartY,
    rampEndY: opts?.rampEndY,
  };
  colliders.push(box);
  if (box.isFloorSlab) {
    floorSlabs.push(box);
  }
  gridDirty = true;
}

export function addCylCollider(
  group: ColliderGroup,
  cx: number,
  cz: number,
  minY: number,
  maxY: number,
  radius: number,
  label?: string,
  baseIdx?: number
): void {
  const r = Math.max(0.25, radius);
  colliders.push({
    kind: 'cyl',
    group,
    cx,
    cz,
    minY,
    maxY,
    radius: r,
    minX: cx - r,
    maxX: cx + r,
    minZ: cz - r,
    maxZ: cz + r,
    label,
    baseIdx,
  });
  gridDirty = true;
}

export interface GroundCollisionResult {
  x: number;
  z: number;
  hit: boolean;
  label?: string;
  normalX: number;
  normalZ: number;
  topY: number; // highest walkable roof if player is above a low platform
}

/**
 * Resolves a ground unit (tank, car, soldier) against solid buildings, landmarks, and base walls.
 * Pushes cleanly outward along the minimum penetration axis so units slide smoothly along walls.
 */
export function resolveGroundCollision(
  x: number,
  footY: number,
  z: number,
  radius: number,
  height: number,
  ignoreBases = false
): GroundCollisionResult {
  let rx = x;
  let rz = z;
  let hit = false;
  let label: string | undefined;
  let normalX = 0;
  let normalZ = 0;
  let topY = -Infinity;

  const yBot = footY + 0.35;
  const yTop = footY + height;
  if (colliders.length === 0) {
    return { x: rx, z: rz, hit, label, normalX, normalZ, topY };
  }
  ensureGrids();

  for (let pass = 0; pass < 2; pass++) {
    const stamp = ++colStampSeq;
    if (colStampSeq > 2000000000) {
      colStamp.fill(0);
      colStampSeq = 1;
    }
    const cx0 = Math.floor((rx - radius) / CELL_SIZE);
    const cx1 = Math.floor((rx + radius) / CELL_SIZE);
    const cz0 = Math.floor((rz - radius) / CELL_SIZE);
    const cz1 = Math.floor((rz + radius) / CELL_SIZE);
    for (let gcx = cx0; gcx <= cx1; gcx++) {
      for (let gcz = cz0; gcz <= cz1; gcz++) {
        const bucket = colliderGrid.get(cellKey(gcx, gcz));
        if (!bucket) continue;
        for (let bi = 0; bi < bucket.length; bi++) {
          const i = bucket[bi];
          if (colStamp[i] === stamp) continue;
          colStamp[i] = stamp;
          const c = colliders[i];
          if (ignoreBases && c.group === 'base' && !c.solidInExplore) continue;
          if (rx + radius < c.minX || rx - radius > c.maxX || rz + radius < c.minZ || rz - radius > c.maxZ) {
            continue;
          }
      if (yTop < c.minY) continue;

      // Walkable sloped ramp / staircase slab (never pushes sideways, smoothly lifts/lowers units)
      if (c.kind === 'box' && c.rampStartY !== undefined && c.rampEndY !== undefined) {
        const dx = rx - c.cx;
        const dz = rz - c.cz;
        const lx = dx * c.cos - dz * c.sin;
        const lz = dx * c.sin + dz * c.cos;
        if (Math.abs(lx) <= c.halfW + radius * 0.5 && Math.abs(lz) <= c.halfD + radius * 0.5) {
          const surfY = getSlabSurfaceY(c, lz);
          if (yBot >= surfY - 1.45 && yBot <= surfY + 2.2) {
            if (surfY > topY) topY = surfY;
          }
        }
        continue;
      }

      // Support standing on top of low flat obstacles (e.g. platforms/bunkers/multi-level floors)
      if (yBot >= c.maxY - 0.9 && yBot <= c.maxY + 1.5) {
        if (containsXZ(c, rx, rz, radius * 0.45)) {
          if (c.maxY > topY) topY = c.maxY;
        }
        continue;
      }
      if (yBot >= c.maxY) continue;

      if (c.kind === 'cyl') {
        const dx = rx - c.cx;
        const dz = rz - c.cz;
        const distSq = dx * dx + dz * dz;
        const minDist = c.radius + radius;
        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq) || 0.001;
          const push = minDist - dist;
          const nx = dist > 0.002 ? dx / dist : 1;
          const nz = dist > 0.002 ? dz / dist : 0;
          rx += nx * push;
          rz += nz * push;
          hit = true;
          label = c.label;
          normalX = nx;
          normalZ = nz;
        }
      } else {
        // Transform into rotated box local frame (Three.js rotation.y: x' = dx*cos - dz*sin, z' = dx*sin + dz*cos)
        const dx = rx - c.cx;
        const dz = rz - c.cz;
        const lx = dx * c.cos - dz * c.sin;
        const lz = dx * c.sin + dz * c.cos;
        const hw = c.halfW + radius;
        const hd = c.halfD + radius;
        if (Math.abs(lx) < hw && Math.abs(lz) < hd) {
          const penX = hw - Math.abs(lx);
          const penZ = hd - Math.abs(lz);
          let pushLx = 0;
          let pushLz = 0;
          if (penX < penZ) {
            pushLx = lx >= 0 ? penX : -penX;
          } else {
            pushLz = lz >= 0 ? penZ : -penZ;
          }
          // Transform push back to world space
          const wx = pushLx * c.cos + pushLz * c.sin;
          const wz = -pushLx * c.sin + pushLz * c.cos;
          rx += wx;
          rz += wz;
          const len = Math.hypot(wx, wz) || 1;
          hit = true;
          label = c.label;
          normalX = wx / len;
          normalZ = wz / len;
        }
      }
        }
      }
    }
  }

  return { x: rx, z: rz, hit, label, normalX, normalZ, topY };
}

function containsXZ(c: WorldCollider, x: number, z: number, pad: number): boolean {
  if (c.kind === 'cyl') {
    const dx = x - c.cx;
    const dz = z - c.cz;
    const r = c.radius + pad;
    return dx * dx + dz * dz <= r * r;
  }
  const dx = x - c.cx;
  const dz = z - c.cz;
  const lx = dx * c.cos - dz * c.sin;
  const lz = dx * c.sin + dz * c.cos;
  return Math.abs(lx) <= c.halfW + pad && Math.abs(lz) <= c.halfD + pad;
}

export interface SphereHitResult {
  hit: boolean;
  nx: number;
  ny: number;
  nz: number;
  pushDist: number;
  label?: string;
  baseIdx?: number;
}

/**
 * Tests a sphere (aircraft fuselage/wings or projectile) against all solid world colliders.
 */
export function testSphereVsWorld(
  x: number,
  y: number,
  z: number,
  radius: number,
  ignoreBases = false,
  ignoreFloorTops = false
): SphereHitResult {
  if (colliders.length === 0) {
    return { hit: false, nx: 0, ny: 1, nz: 0, pushDist: 0 };
  }
  ensureGrids();
  const stamp = ++colStampSeq;
  if (colStampSeq > 2000000000) {
    colStamp.fill(0);
    colStampSeq = 1;
  }
  const cx0 = Math.floor((x - radius) / CELL_SIZE);
  const cx1 = Math.floor((x + radius) / CELL_SIZE);
  const cz0 = Math.floor((z - radius) / CELL_SIZE);
  const cz1 = Math.floor((z + radius) / CELL_SIZE);
  for (let gcx = cx0; gcx <= cx1; gcx++) {
    for (let gcz = cz0; gcz <= cz1; gcz++) {
      const bucket = colliderGrid.get(cellKey(gcx, gcz));
      if (!bucket) continue;
      for (let bi = 0; bi < bucket.length; bi++) {
        const i = bucket[bi];
        if (colStamp[i] === stamp) continue;
        colStamp[i] = stamp;
        const c = colliders[i];
        if (ignoreBases && c.group === 'base' && !c.solidInExplore) continue;
        if (ignoreFloorTops && c.isFloorSlab && y >= c.maxY - 0.5) continue;
        if (x + radius < c.minX || x - radius > c.maxX || z + radius < c.minZ || z - radius > c.maxZ) {
          continue;
        }
    if (y + radius < c.minY || y - radius > c.maxY) continue;

    if (c.kind === 'cyl') {
      const dx = x - c.cx;
      const dz = z - c.cz;
      const dist = Math.hypot(dx, dz);
      const minR = c.radius + radius;
      if (dist < minR) {
        const penSide = minR - dist;
        const penTop = c.maxY + radius - y;
        if (penTop < penSide && y > c.maxY - radius * 1.4) {
          return { hit: true, nx: 0, ny: 1, nz: 0, pushDist: penTop, label: c.label, baseIdx: c.baseIdx };
        }
        const inv = dist > 0.001 ? 1 / dist : 1;
        return {
          hit: true,
          nx: dist > 0.001 ? dx * inv : 1,
          ny: 0.12,
          nz: dist > 0.001 ? dz * inv : 0,
          pushDist: penSide,
          label: c.label,
          baseIdx: c.baseIdx,
        };
      }
    } else {
      const dx = x - c.cx;
      const dz = z - c.cz;
      const lx = dx * c.cos - dz * c.sin;
      const lz = dx * c.sin + dz * c.cos;
      const clx = Math.max(-c.halfW, Math.min(c.halfW, lx));
      const clz = Math.max(-c.halfD, Math.min(c.halfD, lz));
      const cly = Math.max(c.minY, Math.min(c.maxY, y));
      const ddx = lx - clx;
      const ddz = lz - clz;
      const ddy = y - cly;
      const dSq = ddx * ddx + ddy * ddy + ddz * ddz;
      if (dSq < radius * radius) {
        if (dSq > 0.0001) {
          const d = Math.sqrt(dSq);
          const lnx = ddx / d;
          const lnz = ddz / d;
          const wnx = lnx * c.cos + lnz * c.sin;
          const wnz = -lnx * c.sin + lnz * c.cos;
          return {
            hit: true,
            nx: wnx,
            ny: ddy / d,
            nz: wnz,
            pushDist: radius - d,
            label: c.label,
            baseIdx: c.baseIdx,
          };
        }
        // Center is inside box: push out toward nearest face (prefer top if close to roof)
        const penX = c.halfW + radius - Math.abs(lx);
        const penZ = c.halfD + radius - Math.abs(lz);
        const penY = c.maxY + radius - y;
        if (penY <= penX && penY <= penZ) {
          return { hit: true, nx: 0, ny: 1, nz: 0, pushDist: penY, label: c.label, baseIdx: c.baseIdx };
        }
        const pushLx = penX < penZ ? (lx >= 0 ? 1 : -1) : 0;
        const pushLz = penX < penZ ? 0 : (lz >= 0 ? 1 : -1);
        return {
          hit: true,
          nx: pushLx * c.cos + pushLz * c.sin,
          ny: 0,
          nz: -pushLx * c.sin + pushLz * c.cos,
          pushDist: Math.min(penX, penZ),
          label: c.label,
          baseIdx: c.baseIdx,
        };
      }
      }
      }
    }
  }
  return { hit: false, nx: 0, ny: 1, nz: 0, pushDist: 0 };
}

/**
 * Multi-sample swept check so fast jets & projectiles never tunnel through buildings or cliffs.
 */
export function sweepSphereVsWorld(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  radius: number,
  ignoreBases = false,
  ignoreFloorTops = false
): SphereHitResult & { hx: number; hy: number; hz: number; t: number } {
  const dist = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
  const stepSize = Math.max(4, radius * 0.9);
  const steps = Math.max(1, Math.min(12, Math.ceil(dist / stepSize)));
  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    const z = z0 + (z1 - z0) * t;
    const res = testSphereVsWorld(x, y, z, radius, ignoreBases, ignoreFloorTops);
    if (res.hit) {
      return { ...res, hx: x, hy: y, hz: z, t };
    }
  }
  return { hit: false, nx: 0, ny: 1, nz: 0, pushDist: 0, hx: x1, hy: y1, hz: z1, t: 1 };
}
