import * as THREE from 'three';
import type { WeaponModelStyle } from './arsenal';

export interface FPSWeaponRig {
  root: THREE.Group;
  setColors: (bodyHex: number, accentHex: number) => void;
  setWeaponStyle: (style: WeaponModelStyle, bodyHex: number, accentHex: number) => void;
  update: (params: {
    dt: number;
    elapsed: number;
    visible: boolean;
    ads: boolean;
    moveSpeed: number;
    firing: boolean;
    reloading: boolean;
    recoilImpulse: number;
  }) => void;
  dispose: () => void;
}

/**
 * MW3-style First-Person Weapon Viewmodel supporting 10 distinct silhouettes across all 16 guns:
 * rifle, smg, p90 (top mag), shotgun (pump), auto_shotgun (drum), lmg (box belt),
 * marksman (scope), sniper (long Barrett + brake), launcher (thick XM25 tube), rail (twin glowing coils).
 */
export function buildFPSWeaponRig(): FPSWeaponRig {
  const root = new THREE.Group();
  const gun = new THREE.Group();
  root.add(gun);

  const sharedDisposables: Array<{ dispose: () => void }> = [];
  const geoDisposables: Array<{ dispose: () => void }> = [];

  const trackMat = <T extends { dispose: () => void }>(o: T): T => {
    sharedDisposables.push(o);
    return o;
  };
  const trackGeo = <T extends { dispose: () => void }>(o: T): T => {
    geoDisposables.push(o);
    return o;
  };

  const bodyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2c3440, roughness: 0.42, metalness: 0.65 }));
  const accentMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.32, metalness: 0.52 }));
  const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.35, metalness: 0.85 }));
  const gloveMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85, metalness: 0.08 }));
  const glowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  const flashMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  let flash = new THREE.Mesh();
  let currentStyle: WeaponModelStyle | null = null;

  const rebuildGeometry = (style: WeaponModelStyle) => {
    while (gun.children.length > 0) {
      gun.remove(gun.children[0]);
    }
    for (const g of geoDisposables) g.dispose();
    geoDisposables.length = 0;

    glowMat.color.copy(accentMat.color);

    const isShort = style === 'smg' || style === 'p90';
    const isLong = style === 'marksman' || style === 'sniper';
    const isRail = style === 'rail';
    const isLauncher = style === 'launcher';
    const isHeavy = style === 'lmg' || style === 'auto_shotgun' || isLauncher;

    const recW = isLauncher ? 0.11 : isHeavy ? 0.086 : 0.068;
    const recH = isLauncher ? 0.115 : style === 'p90' ? 0.095 : 0.082;
    const recL = isShort ? 0.34 : isLong ? 0.52 : 0.44;
    const barrelLen = style === 'sniper' ? 0.54 : style === 'marksman' ? 0.42 : isShort ? 0.14 : isRail ? 0.44 : 0.28;
    const barrelZ = -recL * 0.5 - (isShort ? 0.14 : 0.22) - barrelLen * 0.5;

    // Main receiver
    const receiver = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(recW, recH, recL)), bodyMat);
    receiver.position.set(0, 0, -0.18);
    gun.add(receiver);

    // Tactical accent strip
    const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(recW + 0.005, 0.016, recL * 0.72)), isRail ? glowMat : accentMat);
    stripe.position.set(0, 0.012, -0.18);
    gun.add(stripe);

    // Handguard / Shroud
    const hg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(recW * 0.85, recH * 0.78, isShort ? 0.14 : 0.26)), steelMat);
    hg.position.set(0, 0.004, -0.18 - recL * 0.5 - (isShort ? 0.05 : 0.11));
    gun.add(hg);

    if (isRail) {
      // Twin glowing electromagnetic rail barrels + capacitor fins
      for (const s of [-1, 1]) {
        const railBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.016, 0.022, barrelLen)), steelMat);
        railBar.position.set(s * 0.026, 0.012, barrelZ);
        gun.add(railBar);
        const coil = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.008, 0.012, barrelLen * 0.82)), glowMat);
        coil.position.set(s * 0.016, 0.012, barrelZ);
        gun.add(coil);
      }
    } else if (isLauncher) {
      const tube = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.044, 0.048, 0.34, 12).rotateX(Math.PI / 2)), steelMat);
      tube.position.set(0, 0.01, -0.52);
      gun.add(tube);
    } else {
      const r = style === 'shotgun' || style === 'auto_shotgun' ? 0.02 : style === 'sniper' ? 0.016 : 0.012;
      const barrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(r, r * 1.15, barrelLen, 8).rotateX(Math.PI / 2)), steelMat);
      barrel.position.set(0, 0.012, barrelZ);
      gun.add(barrel);

      if (style === 'sniper') {
        const brake = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.044, 0.032, 0.075)), steelMat);
        brake.position.set(0, 0.012, barrelZ - barrelLen * 0.5);
        gun.add(brake);
      }
    }

    // Magazine archetype
    if (style === 'p90') {
      const topMag = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.056, 0.026, 0.28)), accentMat);
      topMag.position.set(0, 0.058, -0.2);
      gun.add(topMag);
    } else if (style === 'auto_shotgun') {
      const drum = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.052, 12).rotateX(Math.PI / 2)), steelMat);
      drum.position.set(0, -0.075, -0.22);
      gun.add(drum);
    } else if (style === 'lmg') {
      const box = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.11, 0.12)), accentMat);
      box.position.set(-0.02, -0.088, -0.22);
      gun.add(box);
    } else if (style === 'shotgun') {
      const pump = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.048, 0.16)), accentMat);
      pump.position.set(0, -0.032, -0.46);
      gun.add(pump);
    } else {
      const magW = style === 'sniper' ? 0.052 : 0.038;
      const mag = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(magW, 0.135, 0.066)), steelMat);
      mag.position.set(0, -0.095, -0.22);
      mag.rotation.x = 0.18;
      gun.add(mag);
    }

    // Optic: Scope tube for marksman/sniper, tall digital block for launcher, crisp red-dot reflex otherwise
    if (isLong) {
      const scope = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.024, 0.22, 10).rotateX(Math.PI / 2)), steelMat);
      scope.position.set(0, 0.074, -0.18);
      gun.add(scope);
      const lens = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.018, 10)), glowMat);
      lens.position.set(0, 0.074, -0.068);
      gun.add(lens);
    } else {
      const opticLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.006, 0.042, 0.06)), steelMat);
      opticLeft.position.set(-0.022, 0.072, -0.14);
      const opticRight = opticLeft.clone();
      opticRight.position.x = 0.022;
      const opticTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.006, 0.06)), steelMat);
      opticTop.position.set(0, 0.094, -0.14);
      const opticDot = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.0044, 6, 6)),
        trackGeo(new THREE.MeshBasicMaterial({ color: isRail ? 0x38bdf8 : 0xef4444 }))
      );
      opticDot.position.set(0, 0.072, -0.14);
      gun.add(opticLeft, opticRight, opticTop, opticDot);
    }

    // Gloved hands
    const leftHand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.075, 0.07, 0.12)), gloveMat);
    leftHand.position.set(-0.03, -0.055, isShort ? -0.34 : -0.44);
    const rightHand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.072, 0.08, 0.1)), gloveMat);
    rightHand.position.set(0.015, -0.075, -0.06);
    gun.add(leftHand, rightHand);

    // Muzzle flash star
    flash = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(isRail || isLauncher ? 0.11 : 0.085, 0)), flashMat);
    flash.position.set(0, 0.012, barrelZ - barrelLen * 0.52);
    gun.add(flash);

    currentStyle = style;
  };

  rebuildGeometry('rifle');

  let recoilKick = 0;
  let flashTimer = 0;
  let adsBlend = 0;
  let reloadBlend = 0;

  const update: FPSWeaponRig['update'] = ({
    dt,
    elapsed,
    visible,
    ads,
    moveSpeed,
    firing,
    reloading,
    recoilImpulse,
  }) => {
    root.visible = visible;
    if (!visible) return;

    const clampedDt = Math.min(dt, 0.05);
    adsBlend = THREE.MathUtils.lerp(adsBlend, ads && !reloading ? 1 : 0, 1 - Math.exp(-15 * clampedDt));
    reloadBlend = THREE.MathUtils.lerp(reloadBlend, reloading ? 1 : 0, 1 - Math.exp(-10 * clampedDt));

    if (recoilImpulse > 0) {
      recoilKick = Math.min(0.14, recoilKick + recoilImpulse * 1.4);
      flashTimer = 0.055;
    } else if (firing && flashTimer <= 0) {
      flashTimer = 0.04;
    }
    recoilKick *= Math.pow(0.76, clampedDt * 60);
    flashTimer = Math.max(0, flashTimer - clampedDt);

    const hipX = 0.21;
    const hipY = -0.22;
    const hipZ = -0.24;
    const adsX = 0.0;
    const adsY = -0.072;
    const adsZ = -0.14;

    const bobAmp = adsBlend > 0.5 ? 0.004 : moveSpeed > 1 ? 0.018 : 0.003;
    const bobRate = moveSpeed > 11 ? 13 : moveSpeed > 1 ? 9 : 2.2;
    const bobX = Math.cos(elapsed * bobRate * 0.5) * bobAmp;
    const bobY = Math.abs(Math.sin(elapsed * bobRate)) * bobAmp * 0.85;

    gun.position.set(
      THREE.MathUtils.lerp(hipX, adsX, adsBlend) + bobX,
      THREE.MathUtils.lerp(hipY, adsY, adsBlend) - bobY - reloadBlend * 0.14,
      THREE.MathUtils.lerp(hipZ, adsZ, adsBlend) + recoilKick * 0.72
    );
    gun.rotation.set(
      recoilKick * 1.15 - reloadBlend * 0.65,
      THREE.MathUtils.lerp(-0.04, 0, adsBlend) + reloadBlend * 0.22,
      reloadBlend * 0.35 + bobX * 1.8
    );

    flashMat.color.setHex(currentStyle === 'rail' ? 0x38bdf8 : 0xfde047);
    flashMat.opacity = flashTimer > 0 ? 0.92 : 0;
    flash.rotation.z = elapsed * 40;
    const fs = 0.75 + Math.random() * 0.6;
    flash.scale.set(fs, fs, fs * 1.4);
  };

  const setColors = (bodyHex: number, accentHex: number) => {
    bodyMat.color.setHex(bodyHex);
    accentMat.color.setHex(accentHex);
    glowMat.color.setHex(accentHex);
  };

  const setWeaponStyle = (style: WeaponModelStyle, bodyHex: number, accentHex: number) => {
    setColors(bodyHex, accentHex);
    if (style !== currentStyle) {
      rebuildGeometry(style);
    }
  };

  const dispose = () => {
    for (const g of geoDisposables) g.dispose();
    for (const m of sharedDisposables) m.dispose();
  };

  return { root, setColors, setWeaponStyle, update, dispose };
}
