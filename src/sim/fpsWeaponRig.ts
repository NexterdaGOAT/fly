import * as THREE from 'three';

export interface FPSWeaponRig {
  root: THREE.Group;
  setColors: (bodyHex: number, accentHex: number) => void;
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
 * MW3-style First-Person Weapon Viewmodel attached directly to the camera.
 * Features receiver, rail, reflex optic w/ glowing red dot, magazine, foregrip,
 * gloved hands, ADS sight alignment, weapon sway, recoil kick, and muzzle flash.
 */
export function buildFPSWeaponRig(): FPSWeaponRig {
  const root = new THREE.Group();
  const gun = new THREE.Group();
  root.add(gun);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const bodyMat = track(new THREE.MeshStandardMaterial({ color: 0x2a313c, roughness: 0.42, metalness: 0.65 }));
  const accentMat = track(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35, metalness: 0.5 }));
  const steelMat = track(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.35, metalness: 0.85 }));
  const gloveMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85, metalness: 0.08 }));

  // Main upper/lower receiver
  const receiver = new THREE.Mesh(track(new THREE.BoxGeometry(0.068, 0.082, 0.44)), bodyMat);
  receiver.position.set(0, 0, -0.18);
  gun.add(receiver);

  // Colored tactical accent strip along receiver
  const stripe = new THREE.Mesh(track(new THREE.BoxGeometry(0.072, 0.016, 0.32)), accentMat);
  stripe.position.set(0, 0.01, -0.18);
  gun.add(stripe);

  // Handguard + Barrel + Suppressor tip
  const handguard = new THREE.Mesh(track(new THREE.BoxGeometry(0.058, 0.064, 0.24)), steelMat);
  handguard.position.set(0, 0.004, -0.46);
  gun.add(handguard);

  const barrel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.012, 0.014, 0.28, 8).rotateX(Math.PI / 2)), steelMat);
  barrel.position.set(0, 0.012, -0.68);
  gun.add(barrel);

  // Top Picatinny rail + Reflex Optic / Holographic sight housing
  const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.036, 0.012, 0.32)), steelMat);
  rail.position.set(0, 0.048, -0.2);
  gun.add(rail);

  const opticLeft = new THREE.Mesh(track(new THREE.BoxGeometry(0.006, 0.042, 0.06)), steelMat);
  opticLeft.position.set(-0.022, 0.072, -0.14);
  const opticRight = opticLeft.clone();
  opticRight.position.x = 0.022;
  const opticTop = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, 0.006, 0.06)), steelMat);
  opticTop.position.set(0, 0.094, -0.14);
  const opticDot = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.0042, 6, 6)),
    track(new THREE.MeshBasicMaterial({ color: 0xef4444 }))
  );
  opticDot.position.set(0, 0.072, -0.14);
  gun.add(opticLeft, opticRight, opticTop, opticDot);

  // Curved magazine & tactical foregrip
  const mag = new THREE.Mesh(track(new THREE.BoxGeometry(0.038, 0.14, 0.068)), steelMat);
  mag.position.set(0, -0.095, -0.22);
  mag.rotation.x = 0.18;
  gun.add(mag);

  const foregrip = new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 0.09, 0.034)), steelMat);
  foregrip.position.set(0, -0.062, -0.45);
  gun.add(foregrip);

  // Gloved support hand (left) and trigger hand (right)
  const leftHand = new THREE.Mesh(track(new THREE.BoxGeometry(0.075, 0.07, 0.12)), gloveMat);
  leftHand.position.set(-0.03, -0.055, -0.44);
  const rightHand = new THREE.Mesh(track(new THREE.BoxGeometry(0.072, 0.08, 0.1)), gloveMat);
  rightHand.position.set(0.015, -0.075, -0.06);
  gun.add(leftHand, rightHand);

  // Muzzle Flash Star Burst
  const flashMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const flash = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.085, 0)), flashMat);
  flash.position.set(0, 0.012, -0.85);
  gun.add(flash);

  // Animation state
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

    // MW3-style hip vs ADS alignment (red-dot optic locks to exact center of viewport)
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

    flashMat.opacity = flashTimer > 0 ? 0.92 : 0;
    flash.rotation.z = elapsed * 40;
    const fs = 0.75 + Math.random() * 0.6;
    flash.scale.set(fs, fs, fs * 1.4);
  };

  const setColors = (bodyHex: number, accentHex: number) => {
    bodyMat.color.setHex(bodyHex);
    accentMat.color.setHex(accentHex);
  };

  const dispose = () => {
    for (const d of disposables) d.dispose();
  };

  return { root, setColors, update, dispose };
}
