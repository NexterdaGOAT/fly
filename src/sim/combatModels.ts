import * as THREE from 'three';
import type { Faction } from './combatTypes';
import type { VehicleChassisStyle } from './arsenal';

export interface VehicleVisualStyle {
  chassisStyle: VehicleChassisStyle;
  paintHex: number;
  secondaryHex: number;
  accentHex: number;
}

export interface ArmoredCarRig {
  root: THREE.Group;
  turretPivot: THREE.Group;
  barrelMesh: THREE.Mesh;
  wheels: THREE.Mesh[];
  muzzlePos: THREE.Vector3;
  dispose: () => void;
}

export interface SoldierRig {
  root: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  muzzleFlash: THREE.Mesh;
  animateWalk: (speed: number, elapsed: number, firing: boolean) => void;
  setDowned?: (downed: boolean) => void;
  dispose: () => void;
}

export interface CombatJetRig {
  root: THREE.Group;
  afterburner: THREE.Mesh;
  dispose: () => void;
}

function getFactionColors(faction: Faction, isPlayer = false) {
  if (isPlayer) {
    return {
      primary: 0x0284c7,
      secondary: 0x1e293b,
      accent: 0x38bdf8,
      glow: 0x38bdf8,
    };
  }
  if (faction === 'ally') {
    return {
      primary: 0x2563eb,
      secondary: 0x334155,
      accent: 0x60a5fa,
      glow: 0x38bdf8,
    };
  }
  return {
    primary: 0xb91c1c,
    secondary: 0x27272a,
    accent: 0xf97316,
    glow: 0xef4444,
  };
}

/**
 * Composite multi-part 3D Ground Vehicle supporting 12 distinct chassis silhouettes
 * (4x4 Scout, Dune Buggy, Viper Interceptor, 6x6 MRAP, Bradley IFV, Gepard AA Flak,
 * Aegis SAM, HIMARS Rocket Truck, Paladin Siege, Scorpion Light, Composite MBT, Apex Mammoth).
 */
export function buildArmoredCarModel(
  faction: Faction,
  isPlayer = false,
  styleOverride?: VehicleVisualStyle
): ArmoredCarRig {
  const root = new THREE.Group();
  const style: VehicleVisualStyle = styleOverride || {
    chassisStyle: isPlayer ? 'scout4x4' : 'mbt',
    paintHex: isPlayer ? 0x3b6ea5 : faction === 'ally' ? 0x475e70 : 0x5c3631,
    secondaryHex: isPlayer ? 0x1e293b : faction === 'ally' ? 0x27323b : 0x262120,
    accentHex: isPlayer ? 0x38bdf8 : faction === 'ally' ? 0x7aa5c7 : 0xd9573b,
  };
  const ch = style.chassisStyle;
  const glowHex = isPlayer || faction === 'ally' ? 0x38bdf8 : 0xef4444;

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const armorMat = track(new THREE.MeshStandardMaterial({ color: style.paintHex, roughness: 0.62, metalness: 0.36 }));
  const darkMat = track(new THREE.MeshStandardMaterial({ color: style.secondaryHex, roughness: 0.78, metalness: 0.44 }));
  const accentMat = track(new THREE.MeshStandardMaterial({ color: style.accentHex, roughness: 0.38, metalness: 0.48 }));
  const trackMat = track(new THREE.MeshStandardMaterial({ color: 0x181a1d, roughness: 0.94, metalness: 0.16 }));
  const steelMat = track(new THREE.MeshStandardMaterial({ color: 0x859099, roughness: 0.3, metalness: 0.84 }));
  const glassMat = track(new THREE.MeshPhysicalMaterial({ color: 0x0b1622, roughness: 0.08, metalness: 0.4, clearcoat: 1 }));
  const headLightMat = track(new THREE.MeshBasicMaterial({ color: 0xfff1c1 }));
  const tailLightMat = track(new THREE.MeshBasicMaterial({ color: 0xef4444 }));

  const wheels: THREE.Mesh[] = [];
  const isWheeled = ch === 'scout4x4' || ch === 'buggy' || ch === 'interceptor' || ch === 'mrap' || ch === 'rocket';
  const turretPivot = new THREE.Group();
  let barrelMesh: THREE.Mesh;

  const addWheelSet = (zPositions: number[], xSpan: number, radius: number, width: number) => {
    const wGeo = track(new THREE.CylinderGeometry(radius, radius, width, 12).rotateZ(Math.PI / 2));
    const hGeo = track(new THREE.CylinderGeometry(radius * 0.48, radius * 0.48, width + 0.05, 8).rotateZ(Math.PI / 2));
    for (const s of [-1, 1]) {
      for (const wz of zPositions) {
        const w = new THREE.Mesh(wGeo, trackMat);
        w.position.set(s * xSpan, radius, wz);
        const hub = new THREE.Mesh(hGeo, steelMat);
        w.add(hub);
        w.castShadow = true;
        root.add(w);
        wheels.push(w);
      }
    }
  };

  if (isWheeled) {
    const is6x6 = ch === 'mrap' || ch === 'rocket';
    const isBuggy = ch === 'buggy';
    const isInt = ch === 'interceptor';

    // Chassis tub
    const hullW = isBuggy ? 2.15 : isInt ? 2.65 : is6x6 ? 2.75 : 2.5;
    const hullH = isBuggy ? 0.52 : isInt ? 0.66 : ch === 'mrap' ? 1.52 : 1.08;
    const hullL = is6x6 ? 6.4 : isBuggy ? 4.4 : 4.95;
    const baseH = isBuggy ? 0.85 : isInt ? 0.72 : ch === 'mrap' ? 1.48 : 1.08;

    const body = new THREE.Mesh(track(new THREE.BoxGeometry(hullW, hullH, hullL)), armorMat);
    body.position.set(0, baseH, 0);
    body.castShadow = true;
    root.add(body);

    const trim = new THREE.Mesh(track(new THREE.BoxGeometry(hullW + 0.06, 0.14, hullL * 0.68)), accentMat);
    trim.position.set(0, baseH + hullH * 0.18, -0.2);
    root.add(trim);

    if (isBuggy) {
      // Open tubular roll cage
      for (const s of [-1, 1]) {
        const bar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6).rotateX(Math.PI / 2)), darkMat);
        bar.position.set(s * 0.82, 1.92, 0.15);
        root.add(bar);
        for (const pz of [-0.95, 1.15]) {
          const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.055, 0.95, 6)), darkMat);
          post.position.set(s * 0.82, 1.48, pz);
          root.add(post);
        }
      }
      addWheelSet([-1.55, 1.55], 1.38, 0.62, 0.52);
      turretPivot.position.set(0, 1.95, 0.25);
    } else if (isInt) {
      // Sleek armored cabin + rear wing spoiler
      const cab = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 0.55, 2.4)), glassMat);
      cab.position.set(0, 1.24, -0.15);
      root.add(cab);
      const wing = new THREE.Mesh(track(new THREE.BoxGeometry(2.75, 0.1, 0.55)), accentMat);
      wing.position.set(0, 1.56, 2.15);
      root.add(wing);
      addWheelSet([-1.65, 1.65], 1.42, 0.54, 0.5);
      turretPivot.position.set(0, 1.52, -0.15);
    } else if (ch === 'mrap') {
      // Armored V-hull troop carrier
      const nose = new THREE.Mesh(track(new THREE.BoxGeometry(2.35, 0.95, 1.4)), darkMat);
      nose.position.set(0, 1.22, -3.15);
      nose.rotation.x = 0.22;
      root.add(nose);
      const win = new THREE.Mesh(track(new THREE.BoxGeometry(2.2, 0.42, 0.22)), glassMat);
      win.position.set(0, 1.88, -2.35);
      root.add(win);
      addWheelSet([-2.2, 0, 2.2], 1.52, 0.66, 0.56);
      turretPivot.position.set(0, 2.26, -0.2);
    } else if (ch === 'rocket') {
      // HIMARS armored cab + rear angled missile rack
      const cab = new THREE.Mesh(track(new THREE.BoxGeometry(2.65, 1.42, 2.3)), armorMat);
      cab.position.set(0, 1.65, -2.05);
      root.add(cab);
      const win = new THREE.Mesh(track(new THREE.BoxGeometry(2.35, 0.5, 0.2)), glassMat);
      win.position.set(0, 1.9, -3.15);
      root.add(win);
      addWheelSet([-2.25, 0.55, 2.15], 1.52, 0.62, 0.54);
      turretPivot.position.set(0, 1.85, 1.2);
    } else {
      // Atlas 4x4 / Kodiak Armored truck
      const cab = new THREE.Mesh(track(new THREE.BoxGeometry(2.15, 0.72, 2.65)), armorMat);
      cab.position.set(0, 1.88, -0.1);
      root.add(cab);
      const win = new THREE.Mesh(track(new THREE.BoxGeometry(1.95, 0.42, 0.22)), glassMat);
      win.position.set(0, 1.88, -1.4);
      root.add(win);
      addWheelSet([-1.65, 1.65], 1.38, 0.58, 0.48);
      turretPivot.position.set(0, 2.24, 0.15);
    }

    // Headlights & taillights
    for (const s of [-1, 1]) {
      const hl = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.16, 0.14)), headLightMat);
      hl.position.set(s * (hullW * 0.36), baseH + 0.1, -hullL * 0.5 - 0.04);
      root.add(hl);
      const tl = new THREE.Mesh(track(new THREE.BoxGeometry(0.3, 0.14, 0.12)), tailLightMat);
      tl.position.set(s * (hullW * 0.38), baseH + 0.1, hullL * 0.5 + 0.04);
      root.add(tl);
    }

    if (ch === 'rocket') {
      const pod = new THREE.Mesh(track(new THREE.BoxGeometry(1.9, 1.05, 3.1)), darkMat);
      pod.position.set(0, 0.9, -0.3);
      pod.rotation.x = 0.48;
      turretPivot.add(pod);
      const face = new THREE.Mesh(track(new THREE.BoxGeometry(1.72, 0.85, 0.12)), accentMat);
      face.position.set(0, 1.65, -1.42);
      face.rotation.x = 0.48;
      turretPivot.add(face);
      barrelMesh = pod;
    } else {
      const tBase = new THREE.Mesh(track(new THREE.BoxGeometry(1.15, 0.48, 1.35)), darkMat);
      tBase.position.set(0, 0.24, 0);
      turretPivot.add(tBase);
      const cap = new THREE.Mesh(track(new THREE.BoxGeometry(1.18, 0.1, 0.9)), accentMat);
      cap.position.set(0, 0.5, 0);
      turretPivot.add(cap);
      barrelMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.11, 2.8, 8).rotateX(Math.PI / 2)), steelMat);
      barrelMesh.position.set(0, 0.28, -1.75);
      turretPivot.add(barrelMesh);
    }
    root.add(turretPivot);
  } else {
    // Tracked chassis family: IFV, AA Flak, AA SAM, Artillery, Light Tank, MBT, Apex Mammoth
    const isMammoth = ch === 'mammoth';
    const isLight = ch === 'light_tank';
    const isArty = ch === 'artillery';
    const scaleW = isMammoth ? 1.24 : isLight ? 0.86 : 1.0;
    const scaleL = isMammoth ? 1.16 : isLight ? 0.88 : 1.0;

    const lowerHull = new THREE.Mesh(track(new THREE.BoxGeometry(2.6 * scaleW, 0.78, 5.9 * scaleL)), darkMat);
    lowerHull.position.set(0, 0.95, 0);
    lowerHull.castShadow = true;
    root.add(lowerHull);

    const upperHull = new THREE.Mesh(track(new THREE.BoxGeometry(3.15 * scaleW, 0.62, 5.65 * scaleL)), armorMat);
    upperHull.position.set(0, 1.48, 0.08);
    upperHull.castShadow = true;
    root.add(upperHull);

    const glacis = new THREE.Mesh(track(new THREE.BoxGeometry(3.08 * scaleW, 0.24, 1.65)), armorMat);
    glacis.position.set(0, 1.32, -2.55 * scaleL);
    glacis.rotation.x = 0.44;
    root.add(glacis);

    const engineDeck = new THREE.Mesh(track(new THREE.BoxGeometry(2.1 * scaleW, 0.16, 1.55)), darkMat);
    engineDeck.position.set(0, 1.84, 1.95 * scaleL);
    root.add(engineDeck);

    const trackGeo = track(new THREE.BoxGeometry(isMammoth ? 0.96 : 0.68, 0.92, 6.2 * scaleL));
    for (const s of [-1, 1]) {
      const belt = new THREE.Mesh(trackGeo, trackMat);
      belt.position.set(s * 1.56 * scaleW, 0.56, 0);
      belt.castShadow = true;
      root.add(belt);

      const skirt = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.56, 5.7 * scaleL)), armorMat);
      skirt.position.set(s * 1.92 * scaleW, 1.18, 0.05);
      root.add(skirt);

      const stripe = new THREE.Mesh(track(new THREE.BoxGeometry(0.21, 0.14, 2.5)), accentMat);
      stripe.position.set(s * 1.94 * scaleW, 1.36, -0.5);
      root.add(stripe);

      const hl = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.18, 0.16)), headLightMat);
      hl.position.set(s * 1.16 * scaleW, 1.62, -2.92 * scaleL);
      root.add(hl);
      const tl = new THREE.Mesh(track(new THREE.BoxGeometry(0.34, 0.14, 0.12)), tailLightMat);
      tl.position.set(s * 1.24 * scaleW, 1.58, 2.94 * scaleL);
      root.add(tl);
    }
    addWheelSet([-2.25 * scaleL, -0.75 * scaleL, 0.75 * scaleL, 2.25 * scaleL], 1.56 * scaleW, 0.46, isMammoth ? 0.98 : 0.72);

    turretPivot.position.set(0, 1.82, -0.15);

    if (ch === 'aa_flak' || ch === 'aa_sam') {
      const tBox = new THREE.Mesh(track(new THREE.BoxGeometry(2.55, 0.98, 2.5)), armorMat);
      tBox.position.set(0, 0.5, 0.15);
      tBox.castShadow = true;
      turretPivot.add(tBox);

      // Rotating search radar bar
      const radar = new THREE.Mesh(track(new THREE.BoxGeometry(1.9, 0.28, 0.35)), accentMat);
      radar.position.set(0, 1.45, 0.55);
      turretPivot.add(radar);
      const mast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.1, 0.55, 6)), darkMat);
      mast.position.set(0, 1.12, 0.55);
      turretPivot.add(mast);

      if (ch === 'aa_flak') {
        const leftGun = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.1, 3.6, 8).rotateX(Math.PI / 2)), steelMat);
        leftGun.position.set(-1.32, 0.55, -1.65);
        const rightGun = leftGun.clone();
        rightGun.position.x = 1.32;
        turretPivot.add(leftGun, rightGun);
        barrelMesh = leftGun;
      } else {
        for (const s of [-1, 1]) {
          const rack = new THREE.Mesh(track(new THREE.BoxGeometry(0.55, 0.95, 2.1)), darkMat);
          rack.position.set(s * 1.48, 0.65, -0.35);
          rack.rotation.x = 0.25;
          turretPivot.add(rack);
          const cap = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.42, 0.12)), accentMat);
          cap.position.set(s * 1.48, 0.85, -1.42);
          turretPivot.add(cap);
        }
        barrelMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.09, 0.11, 2.8, 8).rotateX(Math.PI / 2)), steelMat);
        barrelMesh.position.set(0, 0.5, -2.0);
        turretPivot.add(barrelMesh);
      }
    } else if (isArty) {
      const tBox = new THREE.Mesh(track(new THREE.BoxGeometry(2.65, 1.45, 3.2)), armorMat);
      tBox.position.set(0, 0.72, 0.45);
      tBox.castShadow = true;
      turretPivot.add(tBox);
      const idBand = new THREE.Mesh(track(new THREE.BoxGeometry(2.7, 0.18, 1.6)), accentMat);
      idBand.position.set(0, 0.95, 0.45);
      turretPivot.add(idBand);
      barrelMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.22, 6.2, 12).rotateX(Math.PI / 2)), steelMat);
      barrelMesh.position.set(0, 0.85, -3.55);
      turretPivot.add(barrelMesh);
      const brake = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.36, 0.52)), darkMat);
      brake.position.set(0, 0.85, -6.65);
      turretPivot.add(brake);
    } else if (ch === 'ifv') {
      const tCore = new THREE.Mesh(track(new THREE.BoxGeometry(1.95, 0.68, 2.25)), armorMat);
      tCore.position.set(0, 0.36, 0.1);
      tCore.castShadow = true;
      turretPivot.add(tCore);
      const towBox = new THREE.Mesh(track(new THREE.BoxGeometry(0.48, 0.52, 1.25)), accentMat);
      towBox.position.set(-1.18, 0.48, 0.1);
      turretPivot.add(towBox);
      barrelMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.065, 0.09, 3.4, 8).rotateX(Math.PI / 2)), steelMat);
      barrelMesh.position.set(0, 0.38, -2.2);
      turretPivot.add(barrelMesh);
    } else {
      // Composite MBT / Light Tank / Twin-Barrel Apex Mammoth
      const tw = isMammoth ? 1.26 : isLight ? 0.82 : 1.0;
      const turretCore = new THREE.Mesh(track(new THREE.BoxGeometry(2.38 * tw, 0.74 * tw, 2.9 * tw)), armorMat);
      turretCore.position.set(0, 0.4 * tw, 0.25);
      turretCore.castShadow = true;
      turretPivot.add(turretCore);

      const cheekL = new THREE.Mesh(track(new THREE.BoxGeometry(1.1 * tw, 0.62 * tw, 1.45)), armorMat);
      cheekL.position.set(-0.72 * tw, 0.36 * tw, -0.92 * tw);
      cheekL.rotation.y = 0.48;
      const cheekR = cheekL.clone();
      cheekR.position.x = 0.72 * tw;
      cheekR.rotation.y = -0.48;
      turretPivot.add(cheekL, cheekR);

      const idBand = new THREE.Mesh(track(new THREE.BoxGeometry(2.44 * tw, 0.14, 1.5)), accentMat);
      idBand.position.set(0, 0.58 * tw, 0.25);
      turretPivot.add(idBand);

      const cupola = new THREE.Mesh(track(new THREE.CylinderGeometry(0.38, 0.42, 0.28, 10)), darkMat);
      cupola.position.set(0.55 * tw, 0.88 * tw, 0.35);
      turretPivot.add(cupola);

      if (isMammoth) {
        // Twin oversized boss rail-cannons!
        const bL = new THREE.Mesh(track(new THREE.CylinderGeometry(0.13, 0.17, 5.4, 10).rotateX(Math.PI / 2)), steelMat);
        bL.position.set(-0.48, 0.48, -3.7);
        const bR = bL.clone();
        bR.position.x = 0.48;
        turretPivot.add(bL, bR);
        barrelMesh = bL;
      } else {
        barrelMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.095, 0.135, isLight ? 3.8 : 4.7, 10).rotateX(Math.PI / 2)), steelMat);
        barrelMesh.position.set(0, 0.38, isLight ? -2.95 : -3.55);
        turretPivot.add(barrelMesh);
        const evac = new THREE.Mesh(track(new THREE.CylinderGeometry(0.165, 0.165, 0.72, 10).rotateX(Math.PI / 2)), darkMat);
        evac.position.set(0, 0.38, -2.65);
        turretPivot.add(evac);
      }
    }
    root.add(turretPivot);
  }

  if (!isPlayer) {
    const marker = new THREE.Mesh(
      track(new THREE.OctahedronGeometry(0.9, 0)),
      track(new THREE.MeshBasicMaterial({ color: glowHex }))
    );
    marker.position.set(0, 5.2, 0);
    root.add(marker);
  }

  return {
    root,
    turretPivot,
    barrelMesh,
    wheels,
    muzzlePos: new THREE.Vector3(),
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Articulated composite 3D Soldier / Infantry Avatar with swinging legs/arms, helmet visor, vest, backpack, and rifle.
 */
export interface SoldierVisualStyle {
  suitHex: number;
  gearHex: number;
  accentHex: number;
  glowHex: number;
  gunHex?: number;
}

export interface JetVisualStyle {
  hullHex: number;
  secondaryHex: number;
  glowHex: number;
  wingSpan?: number;
  twinTail?: boolean;
  stealthChine?: boolean;
}

function buildDetailedRifle(
  track: <T extends { dispose: () => void }>(d: T) => T,
  gunMat: THREE.Material,
  trimMat: THREE.Material,
  accentMat: THREE.Material
): { rifleGroup: THREE.Group; muzzleFlash: THREE.Mesh } {
  const rifleGroup = new THREE.Group();

  // Lower & upper receiver
  const receiver = new THREE.Mesh(track(new THREE.BoxGeometry(0.085, 0.14, 0.44)), gunMat);
  // Handguard rail shroud
  const shroud = new THREE.Mesh(track(new THREE.BoxGeometry(0.072, 0.088, 0.36)), trimMat);
  shroud.position.set(0, 0.025, -0.34);
  // Barrel + flash hider
  const barrel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.02, 0.02, 0.28, 8).rotateX(Math.PI / 2)), gunMat);
  barrel.position.set(0, 0.03, -0.6);
  const muzzle = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.026, 0.09, 8).rotateX(Math.PI / 2)), trimMat);
  muzzle.position.set(0, 0.03, -0.74);
  // Curved magazine
  const mag = new THREE.Mesh(track(new THREE.BoxGeometry(0.048, 0.18, 0.075)), trimMat);
  mag.position.set(0, -0.13, -0.12);
  mag.rotation.x = 0.22;
  // Pistol grip & angled foregrip
  const grip = new THREE.Mesh(track(new THREE.BoxGeometry(0.048, 0.13, 0.065)), trimMat);
  grip.position.set(0, -0.1, 0.08);
  grip.rotation.x = -0.32;
  const foregrip = new THREE.Mesh(track(new THREE.BoxGeometry(0.042, 0.095, 0.05)), trimMat);
  foregrip.position.set(0, -0.055, -0.35);
  // Buttstock
  const stockTube = new THREE.Mesh(track(new THREE.CylinderGeometry(0.024, 0.024, 0.22, 6).rotateX(Math.PI / 2)), gunMat);
  stockTube.position.set(0, 0.025, 0.31);
  const stockPad = new THREE.Mesh(track(new THREE.BoxGeometry(0.065, 0.15, 0.11)), trimMat);
  stockPad.position.set(0, -0.015, 0.42);
  // Top holographic red-dot optic
  const opticBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.058, 0.055, 0.11)), trimMat);
  opticBase.position.set(0, 0.098, -0.02);
  const opticGlow = new THREE.Mesh(track(new THREE.BoxGeometry(0.042, 0.032, 0.02)), accentMat);
  opticGlow.position.set(0, 0.105, -0.02);

  const muzzleFlash = new THREE.Mesh(
    track(new THREE.OctahedronGeometry(0.16, 0)),
    track(new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.92 }))
  );
  muzzleFlash.scale.set(0.75, 0.75, 1.55);
  muzzleFlash.position.set(0, 0.03, -0.9);
  muzzleFlash.visible = false;

  rifleGroup.add(receiver, shroud, barrel, muzzle, mag, grip, foregrip, stockTube, stockPad, opticBase, opticGlow, muzzleFlash);
  return { rifleGroup, muzzleFlash };
}

export function buildSoldierModel(faction: Faction, isPlayer = false, styleOverride?: SoldierVisualStyle): SoldierRig {
  const root = new THREE.Group();
  const col = getFactionColors(faction, isPlayer);
  const sCol = styleOverride || {
    suitHex: col.primary,
    gearHex: col.secondary,
    accentHex: col.accent,
    glowHex: col.glow,
    gunHex: 0x252b35,
  };
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  // Distinct PBR roughness/metalness contrast between cloth, kevlar armor, nylon gear, visor glass, and steel
  const suitMat = track(new THREE.MeshStandardMaterial({ color: sCol.suitHex, roughness: 0.88, metalness: 0.04 }));
  const gearMat = track(new THREE.MeshStandardMaterial({ color: sCol.gearHex, roughness: 0.52, metalness: 0.24 }));
  const trimMat = track(new THREE.MeshStandardMaterial({ color: 0x1e2229, roughness: 0.78, metalness: 0.12 }));
  const skinMat = track(new THREE.MeshStandardMaterial({ color: 0x3a3f46, roughness: 0.82, metalness: 0.04 })); // balaclava cloth
  const accentMat = track(new THREE.MeshStandardMaterial({ color: sCol.accentHex, roughness: 0.36, metalness: 0.48 }));
  const visorMat = track(
    new THREE.MeshPhysicalMaterial({
      color: sCol.glowHex,
      roughness: 0.08,
      metalness: 0.7,
      clearcoat: 1.0,
      emissive: sCol.glowHex,
      emissiveIntensity: 0.36,
    })
  );
  const gunMat = track(new THREE.MeshStandardMaterial({ color: sCol.gunHex ?? 0x252b35, roughness: 0.3, metalness: 0.86 }));

  // --- Torso, Plate Carrier, Tactical Belt, Backpack & Antenna ---
  const torso = new THREE.Group();
  torso.position.set(0, 0.94, 0);

  // Pelvis & tactical utility belt
  const pelvis = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.2, 0.22, 10)), suitMat);
  pelvis.scale.set(1.18, 1, 0.78);
  pelvis.position.y = 0.05;
  torso.add(pelvis);

  const belt = new THREE.Mesh(track(new THREE.BoxGeometry(0.54, 0.09, 0.34)), trimMat);
  belt.position.y = 0.11;
  torso.add(belt);
  const buckle = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.095, 0.05)), gunMat);
  buckle.position.set(0, 0.11, -0.17);
  torso.add(buckle);

  for (const side of [-1, 1]) {
    const hipPouch = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.15, 0.16)), gearMat);
    hipPouch.position.set(side * 0.27, 0.1, 0.02);
    torso.add(hipPouch);
  }

  // Athletic tapered upper torso
  const chest = new THREE.Mesh(track(new THREE.CylinderGeometry(0.27, 0.21, 0.56, 12)), suitMat);
  chest.scale.set(1.12, 1, 0.72);
  chest.position.y = 0.4;
  chest.castShadow = true;
  torso.add(chest);

  // Sculpted front & back ballistic plate carrier
  const frontPlate = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.42, 0.09)), gearMat);
  frontPlate.position.set(0, 0.42, -0.19);
  const backPlate = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.42, 0.09)), gearMat);
  backPlate.position.set(0, 0.42, 0.18);
  torso.add(frontPlate, backPlate);

  // Triple chest mag pouches
  for (const mx of [-0.14, 0, 0.14]) {
    const magPouch = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.15, 0.065)), trimMat);
    magPouch.position.set(mx, 0.31, -0.245);
    torso.add(magPouch);
  }
  // Upper chest patch / ID accent
  const chestBadge = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.06, 0.02)), accentMat);
  chestBadge.position.set(0, 0.52, -0.24);
  torso.add(chestBadge);

  // Angled shoulder pauldrons & tactical collar/shemagh
  const collar = new THREE.Mesh(track(new THREE.TorusGeometry(0.15, 0.055, 8, 14).rotateX(Math.PI / 2)), trimMat);
  collar.position.set(0, 0.67, 0);
  torso.add(collar);
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Mesh(track(new THREE.SphereGeometry(0.135, 10, 8)), gearMat);
    shoulder.scale.set(0.95, 0.85, 1.05);
    shoulder.position.set(side * 0.31, 0.58, 0);
    const patch = new THREE.Mesh(track(new THREE.BoxGeometry(0.035, 0.09, 0.13)), accentMat);
    patch.position.set(side * 0.4, 0.57, 0);
    torso.add(shoulder, patch);
  }

  // Tactical assault pack + radio whip antenna
  const pack = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.4, 0.19)), gearMat);
  pack.position.set(0, 0.42, 0.28);
  pack.castShadow = true;
  const packRoll = new THREE.Mesh(track(new THREE.CylinderGeometry(0.065, 0.065, 0.32, 8).rotateZ(Math.PI / 2)), trimMat);
  packRoll.position.set(0, 0.19, 0.31);
  const antenna = new THREE.Mesh(track(new THREE.CylinderGeometry(0.008, 0.014, 0.52, 5)), gunMat);
  antenna.position.set(-0.14, 0.72, 0.3);
  antenna.rotation.x = 0.08;
  torso.add(pack, packRoll, antenna);
  root.add(torso);

  // --- Head, Balaclava, FAST Helmet, Comms Headset, NVG Mount & Panoramic Visor ---
  const head = new THREE.Group();
  head.position.set(0, 0.72, 0);

  const neck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.095, 0.11, 0.12, 10)), skinMat);
  neck.position.y = 0.02;
  const skull = new THREE.Mesh(track(new THREE.SphereGeometry(0.185, 14, 12)), skinMat);
  skull.scale.set(0.92, 1.06, 1.0);
  skull.position.y = 0.18;
  skull.castShadow = true;

  // High-cut ballistic FAST helmet dome
  const helmet = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.218, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58)),
    gearMat
  );
  helmet.scale.set(1.02, 1.0, 1.1);
  helmet.position.set(0, 0.205, 0.015);
  helmet.rotation.x = -0.06;
  helmet.castShadow = true;

  const helmetBand = new THREE.Mesh(track(new THREE.TorusGeometry(0.21, 0.02, 6, 18).rotateX(Math.PI / 2)), trimMat);
  helmetBand.scale.set(1.02, 1.1, 1);
  helmetBand.position.set(0, 0.205, 0.015);

  // Front NVG bracket
  const nvgMount = new THREE.Mesh(track(new THREE.BoxGeometry(0.075, 0.075, 0.05)), gunMat);
  nvgMount.position.set(0, 0.275, -0.215);

  // Glossy curved panoramic tactical goggles
  const gogglesFrame = new THREE.Mesh(track(new THREE.BoxGeometry(0.295, 0.115, 0.08)), trimMat);
  gogglesFrame.position.set(0, 0.19, -0.155);
  const visor = new THREE.Mesh(track(new THREE.BoxGeometry(0.265, 0.088, 0.065)), visorMat);
  visor.position.set(0, 0.19, -0.175);

  // Side comms headset ear cups + accent strip
  const earGeo = track(new THREE.CylinderGeometry(0.068, 0.068, 0.055, 10).rotateZ(Math.PI / 2));
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, trimMat);
    ear.position.set(side * 0.195, 0.16, 0.01);
    const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 0.04, 0.16)), accentMat);
    rail.position.set(side * 0.212, 0.22, -0.02);
    head.add(ear, rail);
  }
  const mic = new THREE.Mesh(track(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 5).rotateX(Math.PI / 2)), trimMat);
  mic.position.set(-0.15, 0.12, -0.09);
  mic.rotation.y = 0.35;

  head.add(neck, skull, helmet, helmetBand, nvgMount, gogglesFrame, visor, mic);
  torso.add(head);

  // --- Sculpted Athletic Legs, Knee Pads, Drop-Leg Holster & Combat Boots (feet flush at y = 0) ---
  const thighGeo = track(new THREE.CapsuleGeometry(0.095, 0.28, 4, 10));
  const shinGeo = track(new THREE.CapsuleGeometry(0.082, 0.28, 4, 10));
  const kneeGeo = track(new THREE.SphereGeometry(0.075, 10, 8));
  const bootAnkleGeo = track(new THREE.CylinderGeometry(0.076, 0.084, 0.14, 10));
  const bootFootGeo = track(new THREE.BoxGeometry(0.16, 0.1, 0.28));
  const soleGeo = track(new THREE.BoxGeometry(0.172, 0.032, 0.3));

  const makeLeg = (side: number) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.155, 0.94, 0);

    const thigh = new THREE.Mesh(thighGeo, suitMat);
    thigh.position.set(0, -0.22, 0);
    thigh.castShadow = true;

    const knee = new THREE.Mesh(kneeGeo, gearMat);
    knee.scale.set(1.05, 1.0, 0.72);
    knee.position.set(0, -0.45, -0.065);

    const shin = new THREE.Mesh(shinGeo, suitMat);
    shin.position.set(0, -0.66, 0.01);
    shin.castShadow = true;

    // Right thigh drop-leg sidearm holster
    if (side === 1) {
      const holster = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.21, 0.12)), trimMat);
      holster.position.set(0.1, -0.24, 0.0);
      leg.add(holster);
    }

    // Combat boot grounded precisely at y = -0.94 (world y = 0)
    const bootAnkle = new THREE.Mesh(bootAnkleGeo, gearMat);
    bootAnkle.position.set(0, -0.84, 0.01);
    const bootFoot = new THREE.Mesh(bootFootGeo, gearMat);
    bootFoot.position.set(0, -0.875, -0.055);
    const sole = new THREE.Mesh(soleGeo, trimMat);
    sole.position.set(0, -0.924, -0.055);

    leg.add(thigh, knee, shin, bootAnkle, bootFoot, sole);
    return leg;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  root.add(leftLeg, rightLeg);

  // --- Sculpted Arms, Gloves & Detailed Multi-Part Carbine ---
  const upperArmGeo = track(new THREE.CapsuleGeometry(0.072, 0.22, 4, 8));
  const forearmGeo = track(new THREE.CapsuleGeometry(0.06, 0.22, 4, 8));
  const gloveGeo = track(new THREE.SphereGeometry(0.062, 8, 8));

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.33, 0.56, 0);
  const lUpper = new THREE.Mesh(upperArmGeo, suitMat);
  lUpper.position.set(0, -0.14, 0);
  lUpper.castShadow = true;
  const lFore = new THREE.Mesh(forearmGeo, suitMat);
  lFore.position.set(0.05, -0.34, -0.11);
  lFore.rotation.x = 0.72;
  lFore.rotation.z = 0.22;
  const lGlove = new THREE.Mesh(gloveGeo, trimMat);
  lGlove.position.set(0.09, -0.44, -0.22);
  leftArm.add(lUpper, lFore, lGlove);
  leftArm.rotation.set(0.58, 0, -0.16);
  torso.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.33, 0.56, 0);
  const rUpper = new THREE.Mesh(upperArmGeo, suitMat);
  rUpper.position.set(0, -0.14, 0);
  rUpper.castShadow = true;
  const rFore = new THREE.Mesh(forearmGeo, suitMat);
  rFore.position.set(-0.02, -0.31, -0.12);
  rFore.rotation.x = 0.85;
  const rGlove = new THREE.Mesh(gloveGeo, trimMat);
  rGlove.position.set(-0.04, -0.39, -0.24);
  rightArm.rotation.x = 1.05;

  const { rifleGroup, muzzleFlash } = buildDetailedRifle(track, gunMat, trimMat, accentMat);
  rifleGroup.position.set(-0.06, -0.4, -0.36);
  rifleGroup.rotation.x = -1.05;
  rightArm.add(rUpper, rFore, rGlove, rifleGroup);
  torso.add(rightArm);

  let pip: THREE.Mesh | null = null;
  if (!isPlayer) {
    pip = new THREE.Mesh(
      track(new THREE.OctahedronGeometry(0.28, 0)),
      track(new THREE.MeshBasicMaterial({ color: col.glow }))
    );
    pip.scale.set(0.85, 1.15, 0.85);
    pip.position.set(0, 2.55, 0);
    root.add(pip);
  }

  const animateWalk = (speed: number, elapsed: number, firing: boolean) => {
    const moving = Math.min(1, speed / 9);
    const phase = elapsed * (6.2 + speed * 0.65);
    const swing = Math.sin(phase) * 0.72 * moving;
    leftLeg.rotation.x = swing;
    rightLeg.rotation.x = -swing;
    torso.position.y = 0.94 + Math.abs(Math.cos(phase)) * 0.055 * moving;
    torso.rotation.x = 0.1 * moving; // athletic forward combat lean
    torso.rotation.y = Math.sin(phase) * 0.06 * moving;
    leftArm.rotation.x = 0.58 - swing * 0.28;
    rightArm.rotation.x = 1.05 + (firing ? Math.sin(elapsed * 45) * 0.075 : -0.04 * moving);
    muzzleFlash.visible = firing;
  };

  const setDowned = (downed: boolean) => {
    if (pip) pip.visible = !downed;
    muzzleFlash.visible = false;
    visorMat.emissiveIntensity = downed ? 0.04 : 0.36;
    if (downed) {
      torso.position.y = 0.94;
      torso.rotation.set(0, 0, 0);
      leftLeg.rotation.set(0.16, 0, -0.24);
      rightLeg.rotation.set(-0.09, 0, 0.3);
      leftArm.rotation.set(0.32, 0, -0.92);
      rightArm.rotation.set(0.48, 0, 0.78);
      head.rotation.set(0.12, 0.36, 0.2);
    } else {
      torso.rotation.set(0, 0, 0);
      leftLeg.rotation.set(0, 0, 0);
      rightLeg.rotation.set(0, 0, 0);
      leftArm.rotation.set(0.58, 0, -0.16);
      rightArm.rotation.set(1.05, 0, 0);
      head.rotation.set(0, 0, 0);
    }
  };

  return {
    root,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    torso,
    head,
    muzzleFlash,
    animateWalk,
    setDowned,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Shared detailed downed operator + detached carbine for player on-foot eliminations.
 */
export function buildDownedTrooperModel(colors: {
  suitHex: number;
  gearHex: number;
  accentHex: number;
}): { body: THREE.Group; rifle: THREE.Group; dispose: () => void } {
  const rig = buildSoldierModel('ally', true, {
    suitHex: colors.suitHex,
    gearHex: colors.gearHex,
    accentHex: colors.accentHex,
    glowHex: colors.accentHex,
    gunHex: 0x252b35,
  });
  rig.setDowned?.(true);

  const body = new THREE.Group();
  // Rotate lying flat on back facing skyward with slight relaxed head tilt
  rig.root.rotation.set(-Math.PI / 2, 0, 0);
  rig.root.position.set(0, 0.08, 0.94);
  body.add(rig.root);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };
  const gunMat = track(new THREE.MeshStandardMaterial({ color: 0x252b35, roughness: 0.3, metalness: 0.86 }));
  const trimMat = track(new THREE.MeshStandardMaterial({ color: 0x1e2229, roughness: 0.78, metalness: 0.12 }));
  const accentMat = track(new THREE.MeshStandardMaterial({ color: colors.accentHex, roughness: 0.36, metalness: 0.48 }));
  const { rifleGroup } = buildDetailedRifle(track, gunMat, trimMat, accentMat);

  return {
    body,
    rifle: rifleGroup,
    dispose: () => {
      rig.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Sleek fast AI Fighter Jet model (Azure Allies vs Crimson Dominion) for aerial dogfights.
 */
export function buildCombatJetModel(faction: Faction, styleOverride?: JetVisualStyle): CombatJetRig {
  const root = new THREE.Group();
  const col = getFactionColors(faction, false);
  const jCol = styleOverride || {
    hullHex: col.primary,
    secondaryHex: col.secondary,
    glowHex: col.glow,
    wingSpan: 5.4,
    twinTail: true,
    stealthChine: false,
  };
  const wingSpan = jCol.wingSpan ?? 5.4;
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const hullMat = track(new THREE.MeshStandardMaterial({ color: jCol.hullHex, roughness: jCol.stealthChine ? 0.52 : 0.36, metalness: jCol.stealthChine ? 0.35 : 0.55 }));
  const darkMat = track(new THREE.MeshStandardMaterial({ color: jCol.secondaryHex, roughness: 0.44, metalness: 0.62 }));
  const canopyMat = track(new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.05, metalness: 0.45, clearcoat: 1 }));
  const glowMat = track(new THREE.MeshBasicMaterial({ color: jCol.glowHex }));

  const fuse = new THREE.Mesh(track(new THREE.CylinderGeometry(0.82, 0.6, 8.6, 10)).rotateX(Math.PI / 2), hullMat);
  fuse.scale.set(jCol.stealthChine ? 1.55 : 1.15, jCol.stealthChine ? 0.62 : 0.78, 1);
  root.add(fuse);

  const nose = new THREE.Mesh(track(new THREE.ConeGeometry(0.6, 3.6, 10)).rotateX(-Math.PI / 2), darkMat);
  nose.scale.set(jCol.stealthChine ? 1.45 : 1.15, jCol.stealthChine ? 0.6 : 0.78, 1);
  nose.position.set(0, 0, -6.0);
  root.add(nose);

  const canopy = new THREE.Mesh(track(new THREE.SphereGeometry(0.62, 10, 8)), canopyMat);
  canopy.scale.set(0.88, 0.75, 2.8);
  canopy.position.set(0, 0.62, -2.0);
  root.add(canopy);

  const shape = new THREE.Shape();
  shape.moveTo(-wingSpan, 2.4);
  shape.lineTo(0, -1.8);
  shape.lineTo(wingSpan, 2.4);
  shape.lineTo(1.8, 3.2);
  shape.lineTo(-1.8, 3.2);
  shape.closePath();
  const wingGeo = track(new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: false }));
  wingGeo.rotateX(Math.PI / 2);
  const wings = new THREE.Mesh(wingGeo, hullMat);
  wings.position.set(0, 0.1, 0.35);
  root.add(wings);

  if (jCol.twinTail === false) {
    const fin = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 2.25, 2.0)), darkMat);
    fin.position.set(0, 1.25, 3.3);
    root.add(fin);
  } else {
    for (const s of [-1, 1]) {
      const fin = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 2.2, 2.0)), darkMat);
      fin.position.set(s * 1.1, 1.18, 3.3);
      fin.rotation.z = s * (jCol.stealthChine ? -0.42 : -0.22);
      root.add(fin);
    }
  }

  for (const s of [-1, 1]) {
    const tip = new THREE.Mesh(track(new THREE.SphereGeometry(0.32, 6, 6)), glowMat);
    tip.position.set(s * (wingSpan - 0.2), 0.12, 2.5);
    root.add(tip);
  }

  const flameGeo = track(new THREE.ConeGeometry(0.55, 5.2, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, 2.6));
  const afterburner = new THREE.Mesh(
    flameGeo,
    track(
      new THREE.MeshBasicMaterial({
        color: faction === 'ally' ? 0x38bdf8 : jCol.glowHex,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    )
  );
  afterburner.position.set(0, 0, 4.4);
  root.add(afterburner);

  return {
    root,
    afterburner,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
