import * as THREE from 'three';
import type { OnlineSquadmate } from './endlessOnline';
import type { PlayMode } from './combatTypes';
import {
  buildArmoredCarModel,
  buildCombatJetModel,
  buildSoldierModel,
  type ArmoredCarRig,
  type CombatJetRig,
  type SoldierRig,
} from './combatModels';
import { darkenHex, lightenHex } from './liveryColors';

interface RemotePlate {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  material: THREE.SpriteMaterial;
  sprite: THREE.Sprite;
  lastName: string;
  lastHp: number;
  lastAlive: boolean;
  lastRival: boolean;
  lastDistLabel: string;
}

interface RemoteBeacon {
  group: THREE.Group;
  column: THREE.Mesh;
  ring: THREE.Mesh;
  colMat: THREE.MeshBasicMaterial;
  ringMat: THREE.MeshBasicMaterial;
}

interface RemoteEntry {
  uid: string;
  root: THREE.Group;
  isRival: boolean;
  paintHex: number | undefined;
  jetRig: CombatJetRig;
  carRig: ArmoredCarRig;
  footRig: SoldierRig;
  plate: RemotePlate;
  beacon: RemoteBeacon;
  // Snapshot & dead-reckoning extrapolation state
  snapX: number;
  snapY: number;
  snapZ: number;
  snapYaw: number;
  vx: number;
  vy: number;
  vz: number;
  lastSnapTime: number;
  hasSnap: boolean;
  renderX: number;
  renderY: number;
  renderZ: number;
  renderYaw: number;
  lastMode: PlayMode;
}

const PLATE_W = 256;
const PLATE_H = 68;
const MAX_EXTRAP_SECONDS = 1.6;
const MAX_REMOTE_SPEED = 420;

function shortestAngleDelta(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function createNameplate(): RemotePlate {
  const canvas = document.createElement('canvas');
  canvas.width = PLATE_W;
  canvas.height = PLATE_H;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(22, 5.8, 1);
  sprite.renderOrder = 25;

  return {
    canvas,
    ctx,
    texture,
    material,
    sprite,
    lastName: '',
    lastHp: -1,
    lastAlive: true,
    lastRival: false,
    lastDistLabel: '',
  };
}

function paintNameplate(
  plate: RemotePlate,
  name: string,
  hpPct: number,
  alive: boolean,
  isRival: boolean,
  distLabel: string
): void {
  const roundedHp = Math.max(0, Math.min(100, Math.round(hpPct)));
  if (
    plate.lastName === name &&
    plate.lastHp === roundedHp &&
    plate.lastAlive === alive &&
    plate.lastRival === isRival &&
    plate.lastDistLabel === distLabel
  ) {
    return;
  }
  plate.lastName = name;
  plate.lastHp = roundedHp;
  plate.lastAlive = alive;
  plate.lastRival = isRival;
  plate.lastDistLabel = distLabel;

  const { ctx } = plate;
  ctx.clearRect(0, 0, PLATE_W, PLATE_H);

  // Clean dark rounded plate (high contrast over sky and terrain)
  ctx.fillStyle = alive
    ? isRival
      ? 'rgba(30, 12, 42, 0.84)'
      : 'rgba(10, 22, 34, 0.84)'
    : 'rgba(69, 10, 10, 0.92)';
  ctx.strokeStyle = alive
    ? isRival
      ? 'rgba(192, 132, 252, 0.9)'
      : 'rgba(56, 189, 248, 0.9)'
    : 'rgba(251, 191, 36, 0.95)';
  ctx.lineWidth = 3;

  const rx = 6;
  const ry = 4;
  const rw = PLATE_W - 12;
  const rh = PLATE_H - 8;
  const rad = 10;
  ctx.beginPath();
  ctx.moveTo(rx + rad, ry);
  ctx.lineTo(rx + rw - rad, ry);
  ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rad);
  ctx.lineTo(rx + rw, ry + rh - rad);
  ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rad, ry + rh);
  ctx.lineTo(rx + rad, ry + rh);
  ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rad);
  ctx.lineTo(rx, ry + rad);
  ctx.quadraticCurveTo(rx, ry, rx + rad, ry);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Role tag + callsign
  const tag = alive ? (isRival ? 'RIVAL' : 'ALLY') : distLabel ? `DOWNED · ${distLabel}` : 'DOWNED';
  ctx.font = 'bold 18px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = alive ? (isRival ? '#d8b4fe' : '#7dd3fc') : '#fde047';
  ctx.textAlign = 'left';
  ctx.fillText(tag, 18, 25);

  ctx.font = 'bold 18px sans-serif';
  ctx.fillStyle = '#f8fafc';
  const maxNameChars = alive ? 12 : 8;
  const shortName = name.length > maxNameChars ? `${name.slice(0, maxNameChars - 1)}…` : name;
  ctx.textAlign = 'right';
  ctx.fillText(shortName, PLATE_W - 18, 25);

  // Health bar track
  const barX = 18;
  const barY = 43;
  const barW = PLATE_W - 36;
  const barH = 12;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.fillRect(barX, barY, barW, barH);

  const frac = alive ? roundedHp / 100 : 1;
  ctx.fillStyle = alive
    ? isRival
      ? '#c084fc'
      : roundedHp > 45
        ? '#38bdf8'
        : roundedHp > 20
          ? '#facc15'
          : '#f87171'
    : '#f59e0b';
  ctx.fillRect(barX, barY, Math.max(2, barW * frac), barH);

  plate.texture.needsUpdate = true;
}

function createReviveBeacon(
  sharedColGeo: THREE.CylinderGeometry,
  sharedRingGeo: THREE.RingGeometry
): RemoteBeacon {
  const group = new THREE.Group();
  const colMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const column = new THREE.Mesh(sharedColGeo, colMat);
  column.position.y = 72;
  const ring = new THREE.Mesh(sharedRingGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.8;

  group.add(column, ring);
  group.visible = false;
  return { group, column, ring, colMat, ringMat };
}

/**
 * Renders live multiplayer players with composite 3D jet/tank/soldier rigs,
 * smooth velocity extrapolation (dead reckoning), floating callsigns + HP bars,
 * and glowing revive beacons for downed Co-op / Endless teammates.
 */
export class RemotePlayerRenderer {
  private readonly parent: THREE.Group;
  private readonly entries = new Map<string, RemoteEntry>();
  private readonly beaconColGeo: THREE.CylinderGeometry;
  private readonly beaconRingGeo: THREE.RingGeometry;
  private readonly seenIds = new Set<string>();

  constructor(parent: THREE.Group) {
    this.parent = parent;
    this.beaconColGeo = new THREE.CylinderGeometry(1.1, 3.2, 144, 12, 1, true);
    this.beaconRingGeo = new THREE.RingGeometry(4.2, 6.4, 24);
  }

  private createEntry(uid: string, isRival: boolean, paintHex: number | undefined): RemoteEntry {
    const root = new THREE.Group();
    const faction = isRival ? 'enemy' : 'ally';
    const hasPaint = typeof paintHex === 'number' && Number.isFinite(paintHex);
    const primary = hasPaint ? paintHex : isRival ? 0x6b21a8 : 0x0284c7;
    const secondary = darkenHex(primary, 0.48);
    const glow = hasPaint ? lightenHex(primary, 0.45) : isRival ? 0xe879f9 : 0x38bdf8;

    const jetRig = buildCombatJetModel(
      faction,
      {
        hullHex: primary,
        secondaryHex: secondary,
        glowHex: glow,
        wingSpan: 5.8,
        twinTail: true,
        stealthChine: false,
      }
    );
    jetRig.root.scale.setScalar(1.15);

    const carRig = buildArmoredCarModel(
      faction,
      !isRival,
      {
        chassisStyle: 'mbt',
        paintHex: primary,
        secondaryHex: secondary,
        accentHex: glow,
      }
    );
    carRig.root.scale.setScalar(1.12);

    const footRig = buildSoldierModel(
      faction,
      !isRival,
      {
        suitHex: primary,
        gearHex: secondary,
        accentHex: glow,
        glowHex: lightenHex(glow, 0.25),
        gunHex: 0x1e293b,
      }
    );
    footRig.root.scale.setScalar(1.25);

    const plate = createNameplate();
    const beacon = createReviveBeacon(this.beaconColGeo, this.beaconRingGeo);

    root.add(jetRig.root, carRig.root, footRig.root, plate.sprite, beacon.group);
    this.parent.add(root);

    return {
      uid,
      root,
      isRival,
      paintHex,
      jetRig,
      carRig,
      footRig,
      plate,
      beacon,
      snapX: 0,
      snapY: 0,
      snapZ: 0,
      snapYaw: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      lastSnapTime: 0,
      hasSnap: false,
      renderX: 0,
      renderY: 0,
      renderZ: 0,
      renderYaw: 0,
      lastMode: 'air',
    };
  }

  private disposeEntry(entry: RemoteEntry): void {
    this.parent.remove(entry.root);
    entry.jetRig.dispose();
    entry.carRig.dispose();
    entry.footRig.dispose();
    entry.plate.texture.dispose();
    entry.plate.material.dispose();
    entry.beacon.colMat.dispose();
    entry.beacon.ringMat.dispose();
  }

  public update(
    remotes: readonly OnlineSquadmate[],
    dt: number,
    elapsed: number,
    isRival: boolean,
    playerPos?: THREE.Vector3
  ): void {
    this.seenIds.clear();

    for (let i = 0; i < remotes.length; i++) {
      const rm = remotes[i];
      this.seenIds.add(rm.uid);

      let entry = this.entries.get(rm.uid);
      if (entry && (entry.isRival !== isRival || entry.paintHex !== rm.paintHex)) {
        this.disposeEntry(entry);
        this.entries.delete(rm.uid);
        entry = undefined;
      }
      if (!entry) {
        entry = this.createEntry(rm.uid, isRival, rm.paintHex);
        this.entries.set(rm.uid, entry);
      }

      // Estimate velocity whenever a new snapshot coordinate arrives
      if (!entry.hasSnap) {
        entry.snapX = rm.x;
        entry.snapY = rm.y;
        entry.snapZ = rm.z;
        entry.snapYaw = rm.yaw;
        entry.renderX = rm.x;
        entry.renderY = rm.y;
        entry.renderZ = rm.z;
        entry.renderYaw = rm.yaw;
        entry.vx = 0;
        entry.vy = 0;
        entry.vz = 0;
        entry.lastSnapTime = elapsed;
        entry.hasSnap = true;
      } else {
        const dx = rm.x - entry.snapX;
        const dy = rm.y - entry.snapY;
        const dz = rm.z - entry.snapZ;
        const movedSq = dx * dx + dy * dy + dz * dz;
        if (movedSq > 0.04 || Math.abs(shortestAngleDelta(entry.snapYaw, rm.yaw)) > 0.01) {
          const snapDt = Math.max(0.08, Math.min(2.5, elapsed - entry.lastSnapTime));
          if (movedSq > 260 * 260) {
            // Teleport / respawn — snap directly without wild streak
            entry.vx = 0;
            entry.vy = 0;
            entry.vz = 0;
            entry.renderX = rm.x;
            entry.renderY = rm.y;
            entry.renderZ = rm.z;
          } else {
            const rawVx = dx / snapDt;
            const rawVy = dy / snapDt;
            const rawVz = dz / snapDt;
            const speed = Math.hypot(rawVx, rawVy, rawVz);
            const scale = speed > MAX_REMOTE_SPEED ? MAX_REMOTE_SPEED / speed : 1;
            entry.vx = entry.vx * 0.35 + rawVx * scale * 0.65;
            entry.vy = entry.vy * 0.35 + rawVy * scale * 0.65;
            entry.vz = entry.vz * 0.35 + rawVz * scale * 0.65;
          }
          entry.snapX = rm.x;
          entry.snapY = rm.y;
          entry.snapZ = rm.z;
          entry.snapYaw = rm.yaw;
          entry.lastSnapTime = elapsed;
        }
      }

      // Dead-reckoning prediction between throttled Firestore writes
      const age = Math.min(MAX_EXTRAP_SECONDS, Math.max(0, elapsed - entry.lastSnapTime));
      const extrapFactor = rm.alive ? age * (1 - 0.18 * (age / MAX_EXTRAP_SECONDS)) : 0;
      const targetX = entry.snapX + entry.vx * extrapFactor;
      const targetY = entry.snapY + entry.vy * extrapFactor;
      const targetZ = entry.snapZ + entry.vz * extrapFactor;

      const damp = 1 - Math.exp(-8.5 * dt);
      entry.renderX += (targetX - entry.renderX) * damp;
      entry.renderY += (targetY - entry.renderY) * damp;
      entry.renderZ += (targetZ - entry.renderZ) * damp;
      entry.renderYaw += shortestAngleDelta(entry.renderYaw, entry.snapYaw) * damp;

      entry.root.position.set(entry.renderX, entry.renderY, entry.renderZ);
      entry.root.rotation.set(0, entry.renderYaw, 0);

      // Hide dead rivals completely; keep downed allies visible with glowing revive beacon
      const showUnit = rm.alive || !isRival;
      entry.root.visible = showUnit;
      if (!showUnit) continue;

      const isJet = rm.mode === 'air';
      const isTank = rm.mode === 'car';
      const isFoot = rm.mode === 'foot';
      entry.jetRig.root.visible = rm.alive && isJet;
      entry.carRig.root.visible = rm.alive && isTank;
      entry.footRig.root.visible = rm.alive && isFoot;
      entry.lastMode = rm.mode;

      // Subtle bank/bob for livelier presence
      if (rm.alive && isJet) {
        const yawDelta = shortestAngleDelta(entry.renderYaw, entry.snapYaw);
        entry.jetRig.root.rotation.z = THREE.MathUtils.clamp(yawDelta * 1.4, -0.55, 0.55);
      } else if (rm.alive && isFoot) {
        const moving = Math.hypot(entry.vx, entry.vz) > 1.2;
        entry.footRig.root.position.y = moving ? Math.abs(Math.sin(elapsed * 9)) * 0.25 : 0;
      }

      // Nameplate height adapts to current mode / downed state
      if (!rm.alive) {
        entry.plate.sprite.position.set(0, 12 + Math.sin(elapsed * 3.5) * 1.2, 0);
        entry.plate.sprite.scale.set(28, 7.4, 1);
      } else if (isJet) {
        entry.plate.sprite.position.set(0, 10.5, 0);
        entry.plate.sprite.scale.set(26, 6.9, 1);
      } else if (isTank) {
        entry.plate.sprite.position.set(0, 8.2, 0);
        entry.plate.sprite.scale.set(21, 5.6, 1);
      } else {
        entry.plate.sprite.position.set(0, 6.2, 0);
        entry.plate.sprite.scale.set(17, 4.5, 1);
      }
      let distLabel = '';
      if (!rm.alive && playerPos) {
        const d = Math.hypot(entry.renderX - playerPos.x, entry.renderZ - playerPos.z);
        distLabel = d >= 1000 ? `${(d / 1000).toFixed(1)}km` : `${Math.round(d)}m`;
      }
      paintNameplate(entry.plate, rm.displayName, rm.hpPct, rm.alive, isRival, distLabel);

      // Revive beacon for downed allies in Team Co-op / Endless
      const showBeacon = !rm.alive && !isRival;
      entry.beacon.group.visible = showBeacon;
      if (showBeacon) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.5);
        entry.beacon.colMat.opacity = 0.22 + pulse * 0.24;
        entry.beacon.ringMat.opacity = 0.5 + pulse * 0.4;
        const ringScale = 0.9 + pulse * 0.55;
        entry.beacon.ring.scale.set(ringScale, ringScale, 1);
      }
    }

    for (const [uid, entry] of this.entries.entries()) {
      if (!this.seenIds.has(uid)) {
        this.disposeEntry(entry);
        this.entries.delete(uid);
      }
    }
  }

  public getTrackedTransform(uid: string, outPos: THREE.Vector3): { found: boolean; yaw: number; mode: PlayMode } {
    const entry = this.entries.get(uid);
    if (!entry) return { found: false, yaw: 0, mode: 'air' };
    outPos.set(entry.renderX, entry.renderY, entry.renderZ);
    return { found: true, yaw: entry.renderYaw, mode: entry.lastMode };
  }

  public dispose(): void {
    for (const entry of this.entries.values()) {
      this.disposeEntry(entry);
    }
    this.entries.clear();
    this.beaconColGeo.dispose();
    this.beaconRingGeo.dispose();
  }
}
