import * as THREE from 'three';
import type { Faction } from './combatTypes';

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
      primary: 0x0284c7, // crisp Azure player cobalt
      secondary: 0x1e293b,
      accent: 0x38bdf8,
      glow: 0x38bdf8,
    };
  }
  if (faction === 'ally') {
    return {
      primary: 0x2563eb, // Azure Coalition blue
      secondary: 0x334155,
      accent: 0x60a5fa,
      glow: 0x38bdf8,
    };
  }
  return {
    primary: 0xb91c1c, // Crimson Dominion red
    secondary: 0x27272a,
    accent: 0xf97316,
    glow: 0xef4444,
  };
}

/**
 * Composite multi-part 3D Armored Tactical Car with spinning wheels, roof turret, cannon barrel, headlights, and armor plating.
 */
export function buildArmoredCarModel(faction: Faction, isPlayer = false): ArmoredCarRig {
  const root = new THREE.Group();
  const col = getFactionColors(faction, isPlayer);
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const hullMat = track(
    new THREE.MeshPhysicalMaterial({
      color: col.primary,
      roughness: 0.42,
      metalness: 0.45,
      clearcoat: 0.35,
    })
  );
  const darkMat = track(new THREE.MeshStandardMaterial({ color: col.secondary, roughness: 0.65, metalness: 0.4 }));
  const accentMat = track(new THREE.MeshStandardMaterial({ color: col.accent, roughness: 0.3, metalness: 0.5 }));
  const tireMat = track(new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.92, metalness: 0.05 }));
  const metalMat = track(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.85 }));
  const glassMat = track(new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.08, metalness: 0.35, clearcoat: 1 }));
  const headLightMat = track(new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));
  const tailLightMat = track(new THREE.MeshBasicMaterial({ color: 0xef4444 }));

  // Lower chassis tub (pivoted so wheels rest exactly on y = 0)
  const chassis = new THREE.Mesh(track(new THREE.BoxGeometry(2.65, 0.72, 5.4)), darkMat);
  chassis.position.set(0, 1.05, 0);
  chassis.castShadow = true;
  root.add(chassis);

  // Sloped upper armored body
  const body = new THREE.Mesh(track(new THREE.BoxGeometry(2.85, 0.78, 4.9)), hullMat);
  body.position.set(0, 1.62, 0.1);
  body.castShadow = true;
  root.add(body);

  // Armored sloped hood
  const hood = new THREE.Mesh(track(new THREE.BoxGeometry(2.55, 0.46, 1.75)), hullMat);
  hood.position.set(0, 1.48, -2.05);
  hood.rotation.x = 0.18;
  root.add(hood);

  // Reinforced cab greenhouse & ballistic windshield
  const cab = new THREE.Mesh(track(new THREE.BoxGeometry(2.42, 0.76, 2.3)), hullMat);
  cab.position.set(0, 2.28, 0.25);
  root.add(cab);

  const windshield = new THREE.Mesh(track(new THREE.BoxGeometry(2.15, 0.46, 0.18)), glassMat);
  windshield.position.set(0, 2.3, -0.88);
  windshield.rotation.x = -0.35;
  root.add(windshield);

  // Side accent armor skirts
  for (const s of [-1, 1]) {
    const skirt = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.42, 3.6)), accentMat);
    skirt.position.set(s * 1.48, 1.5, 0.1);
    root.add(skirt);

    // Front bumper headlights
    const hl = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.2, 0.14)), headLightMat);
    hl.position.set(s * 0.95, 1.32, -2.72);
    root.add(hl);

    // Rear tail lamps
    const tl = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.18, 0.14)), tailLightMat);
    tl.position.set(s * 0.95, 1.45, 2.66);
    root.add(tl);
  }

  // Front bullbar
  const bullbar = new THREE.Mesh(track(new THREE.BoxGeometry(2.5, 0.42, 0.35)), metalMat);
  bullbar.position.set(0, 1.05, -2.85);
  root.add(bullbar);

  // 4 Heavy off-road wheels
  const wheelGeo = track(new THREE.CylinderGeometry(0.68, 0.68, 0.56, 14));
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = track(new THREE.CylinderGeometry(0.36, 0.36, 0.59, 8));
  rimGeo.rotateZ(Math.PI / 2);

  const wheels: THREE.Mesh[] = [];
  const wheelOffsets: Array<[number, number]> = [
    [-1.48, -1.78],
    [1.48, -1.78],
    [-1.48, 1.72],
    [1.48, 1.72],
  ];
  for (const [wx, wz] of wheelOffsets) {
    const wheel = new THREE.Mesh(wheelGeo, tireMat);
    wheel.position.set(wx, 0.68, wz);
    const rim = new THREE.Mesh(rimGeo, metalMat);
    wheel.add(rim);
    wheel.castShadow = true;
    root.add(wheel);
    wheels.push(wheel);
  }

  // Rotating roof turret + heavy barrel
  const turretPivot = new THREE.Group();
  turretPivot.position.set(0, 2.72, 0.35);

  const turretBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.88, 1.05, 0.58, 10)), hullMat);
  turretBase.position.y = 0.25;
  turretPivot.add(turretBase);

  const turretStripe = new THREE.Mesh(track(new THREE.BoxGeometry(1.45, 0.2, 1.5)), accentMat);
  turretStripe.position.set(0, 0.55, 0.05);
  turretPivot.add(turretStripe);

  const barrelMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.16, 2.9, 10)), metalMat);
  barrelMesh.rotation.x = Math.PI / 2;
  barrelMesh.position.set(0, 0.3, -1.7);
  turretPivot.add(barrelMesh);

  root.add(turretPivot);

  // Subtle floating faction chevron above AI cars so player spots enemies fast from the air
  if (!isPlayer) {
    const marker = new THREE.Mesh(
      track(new THREE.OctahedronGeometry(0.9, 0)),
      track(new THREE.MeshBasicMaterial({ color: col.glow, wireframe: false }))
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
export function buildSoldierModel(faction: Faction, isPlayer = false): SoldierRig {
  const root = new THREE.Group();
  const col = getFactionColors(faction, isPlayer);
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const suitMat = track(new THREE.MeshStandardMaterial({ color: col.primary, roughness: 0.72, metalness: 0.15 }));
  const gearMat = track(new THREE.MeshStandardMaterial({ color: col.secondary, roughness: 0.58, metalness: 0.35 }));
  const accentMat = track(new THREE.MeshStandardMaterial({ color: col.accent, roughness: 0.35, metalness: 0.45 }));
  const visorMat = track(new THREE.MeshPhysicalMaterial({ color: col.glow, roughness: 0.1, metalness: 0.6, emissive: col.glow, emissiveIntensity: 0.35 }));
  const gunMat = track(new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.4, metalness: 0.8 }));

  // Torso group pivoted at waist (y = 0.92)
  const torso = new THREE.Group();
  torso.position.set(0, 0.95, 0);
  const chest = new THREE.Mesh(track(new THREE.BoxGeometry(0.56, 0.68, 0.34)), suitMat);
  chest.position.y = 0.34;
  chest.castShadow = true;
  torso.add(chest);

  const vest = new THREE.Mesh(track(new THREE.BoxGeometry(0.6, 0.46, 0.39)), gearMat);
  vest.position.y = 0.36;
  torso.add(vest);

  const pack = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.5, 0.24)), gearMat);
  pack.position.set(0, 0.38, 0.26);
  torso.add(pack);

  const shoulderStripe = new THREE.Mesh(track(new THREE.BoxGeometry(0.64, 0.12, 0.32)), accentMat);
  shoulderStripe.position.set(0, 0.6, 0);
  torso.add(shoulderStripe);
  root.add(torso);

  // Head + tactical helmet + visor
  const head = new THREE.Group();
  head.position.set(0, 0.72, 0);
  const helmet = new THREE.Mesh(track(new THREE.SphereGeometry(0.24, 12, 10)), gearMat);
  helmet.scale.set(1, 1.05, 1.08);
  helmet.position.y = 0.18;
  helmet.castShadow = true;
  head.add(helmet);

  const visor = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.13, 0.22)), visorMat);
  visor.position.set(0, 0.18, -0.14);
  head.add(visor);
  torso.add(head);

  // Legs
  const makeLeg = (side: number) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.17, 0.92, 0);
    const thigh = new THREE.Mesh(track(new THREE.BoxGeometry(0.21, 0.78, 0.23)), suitMat);
    thigh.position.y = -0.39;
    thigh.castShadow = true;
    leg.add(thigh);
    const boot = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.18, 0.32)), gearMat);
    boot.position.set(0, -0.83, -0.04);
    leg.add(boot);
    return leg;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  root.add(leftLeg, rightLeg);

  // Arms + Assault Rifle on right arm
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.37, 0.6, 0);
  const lMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.58, 0.18)), suitMat);
  lMesh.position.y = -0.26;
  leftArm.add(lMesh);
  leftArm.rotation.x = 0.55;
  leftArm.rotation.z = -0.18;
  torso.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.37, 0.6, 0);
  const rMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.58, 0.18)), suitMat);
  rMesh.position.y = -0.26;
  rightArm.add(rMesh);
  rightArm.rotation.x = 1.15;

  const rifle = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.16, 1.05)), gunMat);
  rifle.position.set(-0.08, -0.45, -0.38);
  rightArm.add(rifle);

  const muzzleFlash = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.18, 8, 8)),
    track(new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.9 }))
  );
  muzzleFlash.position.set(-0.08, -0.45, -0.98);
  muzzleFlash.visible = false;
  rightArm.add(muzzleFlash);

  torso.add(rightArm);

  // Subtle tactical pip above AI soldiers for air/car readability
  if (!isPlayer) {
    const pip = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.55, 0.55, 0.55)),
      track(new THREE.MeshBasicMaterial({ color: col.glow }))
    );
    pip.rotation.set(0.7, 0.7, 0);
    pip.position.set(0, 3.1, 0);
    root.add(pip);
  }

  const animateWalk = (speed: number, elapsed: number, firing: boolean) => {
    const moving = Math.min(1, speed / 9);
    const swing = Math.sin(elapsed * (6 + speed * 0.65)) * 0.72 * moving;
    leftLeg.rotation.x = swing;
    rightLeg.rotation.x = -swing;
    torso.position.y = 0.95 + Math.abs(Math.cos(elapsed * (6 + speed * 0.65))) * 0.06 * moving;
    leftArm.rotation.x = 0.55 - swing * 0.25;
    rightArm.rotation.x = 1.18 + (firing ? Math.sin(elapsed * 45) * 0.08 : 0);
    muzzleFlash.visible = firing;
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
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Sleek fast AI Fighter Jet model (Azure Allies vs Crimson Dominion) for aerial dogfights.
 */
export function buildCombatJetModel(faction: Faction): CombatJetRig {
  const root = new THREE.Group();
  const col = getFactionColors(faction, false);
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const hullMat = track(new THREE.MeshStandardMaterial({ color: col.primary, roughness: 0.38, metalness: 0.55 }));
  const darkMat = track(new THREE.MeshStandardMaterial({ color: col.secondary, roughness: 0.45, metalness: 0.62 }));
  const canopyMat = track(new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.05, metalness: 0.4, clearcoat: 1 }));
  const glowMat = track(new THREE.MeshBasicMaterial({ color: col.glow }));

  const fuse = new THREE.Mesh(track(new THREE.CylinderGeometry(0.6, 0.82, 8.6, 10)), hullMat);
  fuse.rotation.x = Math.PI / 2;
  fuse.scale.set(1.15, 1, 0.78);
  root.add(fuse);

  const nose = new THREE.Mesh(track(new THREE.ConeGeometry(0.6, 3.4, 10)), darkMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 0, -5.9);
  root.add(nose);

  const canopy = new THREE.Mesh(track(new THREE.SphereGeometry(0.62, 10, 8)), canopyMat);
  canopy.scale.set(0.88, 0.75, 2.8);
  canopy.position.set(0, 0.62, -2.0);
  root.add(canopy);

  // Swept delta wing
  const shape = new THREE.Shape();
  shape.moveTo(-5.4, 2.4);
  shape.lineTo(0, -1.8);
  shape.lineTo(5.4, 2.4);
  shape.lineTo(1.8, 3.2);
  shape.lineTo(-1.8, 3.2);
  shape.closePath();
  const wingGeo = track(new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: false }));
  wingGeo.rotateX(Math.PI / 2);
  const wings = new THREE.Mesh(wingGeo, hullMat);
  wings.position.set(0, 0.1, 0.35);
  root.add(wings);

  // Twin canted vertical tails
  for (const s of [-1, 1]) {
    const fin = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 2.1, 1.9)), darkMat);
    fin.position.set(s * 0.95, 1.15, 3.3);
    fin.rotation.z = s * -0.22;
    root.add(fin);

    // Wingtip glow light
    const tip = new THREE.Mesh(track(new THREE.SphereGeometry(0.32, 6, 6)), glowMat);
    tip.position.set(s * 5.2, 0.12, 2.5);
    root.add(tip);
  }

  // Afterburner cone
  const flameGeo = track(new THREE.ConeGeometry(0.55, 5.2, 10, 1, true));
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 2.6);
  const afterburner = new THREE.Mesh(
    flameGeo,
    track(
      new THREE.MeshBasicMaterial({
        color: faction === 'ally' ? 0x38bdf8 : 0xf97316,
        transparent: true,
        opacity: 0.78,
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
