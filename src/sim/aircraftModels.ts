import * as THREE from 'three';
import type { AircraftId } from './types';
import type { PlaneVisualId } from './arsenal';
import { createGlowSpriteTexture } from './textures';

export interface PlaneVisualStyle {
  visualId: PlaneVisualId;
  hullHex: number;
  secondaryHex: number;
  liveryHex: number;
  canopyHex: number;
}

export interface AircraftRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  propGroup?: THREE.Group;
  propDisc?: THREE.Mesh;
  fanGroups: THREE.Group[];
  aileronLeft: THREE.Object3D;
  aileronRight: THREE.Object3D;
  elevator: THREE.Object3D;
  rudder: THREE.Object3D;
  flapLeft: THREE.Object3D;
  flapRight: THREE.Object3D;
  gearGroup: THREE.Group;
  afterburnerMesh?: THREE.Mesh;
  strobeSprites: THREE.Sprite[];
  landingLight?: THREE.SpotLight;
  updateVisuals: (params: {
    dt: number;
    elapsed: number;
    throttle: number;
    pitchInput: number;
    rollInput: number;
    yawInput: number;
    flaps: number;
    gearDown: boolean;
    airspeedKts: number;
    isNight: boolean;
    isCockpitCam: boolean;
  }) => void;
  setAccentColor: (hex: number) => void;
  dispose: () => void;
}

function makeWingShape(span: number, rootChord: number, tipChord: number, sweep: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, -rootChord * 0.5);
  s.lineTo(span, -tipChord * 0.5 + sweep);
  s.lineTo(span, tipChord * 0.5 + sweep);
  s.lineTo(0, rootChord * 0.5);
  s.closePath();
  return s;
}

function defaultStyleForAirframe(id: AircraftId): PlaneVisualStyle {
  if (id === 'skyhawk') {
    return {
      visualId: 'skyhawk172',
      hullHex: 0xf4f6f8,
      secondaryHex: 0x102a4c,
      liveryHex: 0xdca12a,
      canopyHex: 0x1a334e,
    };
  }
  if (id === 'falcon') {
    return {
      visualId: 'f16_falcon',
      hullHex: 0x64748b,
      secondaryHex: 0x334155,
      liveryHex: 0x38bdf8,
      canopyHex: 0x1e293b,
    };
  }
  return {
    visualId: 'horizon_737',
    hullHex: 0xf1f5f9,
    secondaryHex: 0x0f2947,
    liveryHex: 0x0ea5e9,
    canopyHex: 0x0d1b2a,
  };
}

export function buildAircraftModel(
  id: AircraftId,
  anisotropy: number,
  styleOverride?: PlaneVisualStyle
): AircraftRig {
  const style = styleOverride || defaultStyleForAirframe(id);
  const v = style.visualId;

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  const glowTex = track(createGlowSpriteTexture());
  const strobeSprites: THREE.Sprite[] = [];
  const fanGroups: THREE.Group[] = [];
  const extraAfterburners: THREE.Mesh[] = [];

  const gearGroup = new THREE.Group();
  bodyGroup.add(gearGroup);

  let aileronLeft: THREE.Object3D = new THREE.Object3D();
  let aileronRight: THREE.Object3D = new THREE.Object3D();
  let elevator: THREE.Object3D = new THREE.Object3D();
  let rudder: THREE.Object3D = new THREE.Object3D();
  let flapLeft: THREE.Object3D = new THREE.Object3D();
  let flapRight: THREE.Object3D = new THREE.Object3D();
  let propGroup: THREE.Group | undefined;
  let propDisc: THREE.Mesh | undefined;
  let afterburnerMesh: THREE.Mesh | undefined;
  let liveryMat: THREE.MeshStandardMaterial | undefined;

  const rubberMat = track(new THREE.MeshStandardMaterial({ color: 0x181a1f, roughness: 0.92, metalness: 0.05 }));
  const chromeMat = track(new THREE.MeshStandardMaterial({ color: 0xd4dbe2, roughness: 0.18, metalness: 0.92 }));
  const darkMetalMat = track(new THREE.MeshStandardMaterial({ color: 0x262c36, roughness: 0.44, metalness: 0.78 }));

  const addNavLights = (spanX: number, y: number, z: number) => {
    const redNav = new THREE.Sprite(
      track(new THREE.SpriteMaterial({ map: glowTex, color: 0xef4444, transparent: true, depthWrite: false }))
    );
    redNav.position.set(-spanX, y, z);
    redNav.scale.set(2.2, 2.2, 1);
    bodyGroup.add(redNav);

    const greenNav = new THREE.Sprite(
      track(new THREE.SpriteMaterial({ map: glowTex, color: 0x22c55e, transparent: true, depthWrite: false }))
    );
    greenNav.position.set(spanX, y, z);
    greenNav.scale.set(2.2, 2.2, 1);
    bodyGroup.add(greenNav);

    for (const side of [-1, 1]) {
      const strobe = new THREE.Sprite(
        track(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, depthWrite: false, opacity: 0 }))
      );
      strobe.position.set(side * spanX, y, z + 0.15);
      strobe.scale.set(3.8, 3.8, 1);
      bodyGroup.add(strobe);
      strobeSprites.push(strobe);
    }
  };

  if (v === 'a10_warthog') {
    // Thunderbolt A-10: wide straight armored wing, twin dorsal rear turbofans, twin vertical tails, GAU-8 nose cannon
    const hullMat = track(new THREE.MeshStandardMaterial({ color: style.hullHex, roughness: 0.65, metalness: 0.34 }));
    const secMat = track(new THREE.MeshStandardMaterial({ color: style.secondaryHex, roughness: 0.58, metalness: 0.45 }));
    const accentMat = track(new THREE.MeshStandardMaterial({ color: style.liveryHex, roughness: 0.36, metalness: 0.5 }));
    liveryMat = accentMat;
    const glassMat = track(
      new THREE.MeshPhysicalMaterial({ color: style.canopyHex, roughness: 0.08, metalness: 0.35, clearcoat: 1.0, transparent: true, opacity: 0.68 })
    );

    const fuse = new THREE.Mesh(track(new THREE.BoxGeometry(1.58, 1.32, 9.2)), hullMat);
    fuse.position.set(0, 0.12, 0);
    fuse.castShadow = true;
    bodyGroup.add(fuse);

    const nose = new THREE.Mesh(track(new THREE.BoxGeometry(1.26, 1.05, 2.2)), secMat);
    nose.position.set(0, 0.05, -5.5);
    bodyGroup.add(nose);

    // Iconic GAU-8 rotary cannon protruding under nose
    const cannon = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.2, 2.1, 10).rotateX(Math.PI / 2)), darkMetalMat);
    cannon.position.set(0.14, -0.35, -6.9);
    bodyGroup.add(cannon);

    // Bubble armored canopy
    const canopy = new THREE.Mesh(track(new THREE.SphereGeometry(0.7, 14, 10)), glassMat);
    canopy.scale.set(0.88, 0.85, 2.5);
    canopy.position.set(0, 0.95, -2.5);
    bodyGroup.add(canopy);

    // Wide straight armored wing
    const wing = new THREE.Mesh(track(new THREE.BoxGeometry(15.2, 0.28, 2.5)), hullMat);
    wing.position.set(0, -0.1, -0.2);
    wing.castShadow = true;
    bodyGroup.add(wing);

    const band = new THREE.Mesh(track(new THREE.BoxGeometry(1.62, 0.18, 6.2)), accentMat);
    band.position.set(0, 0.24, 0.5);
    bodyGroup.add(band);

    // Underwing ordnance pods
    for (const sx of [-5.8, -3.9, 3.9, 5.8]) {
      const pod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.24, 2.8, 8).rotateX(Math.PI / 2)), secMat);
      pod.position.set(sx, -0.62, -0.35);
      bodyGroup.add(pod);
      const cap = new THREE.Mesh(track(new THREE.ConeGeometry(0.24, 0.55, 8).rotateX(-Math.PI / 2)), accentMat);
      cap.position.set(sx, -0.62, -2.02);
      bodyGroup.add(cap);
    }

    // Flaps & ailerons
    flapLeft = new THREE.Mesh(track(new THREE.BoxGeometry(2.8, 0.14, 0.55)), secMat);
    flapLeft.position.set(-2.5, -0.1, 1.25);
    flapRight = flapLeft.clone();
    flapRight.position.x = 2.5;
    aileronLeft = new THREE.Mesh(track(new THREE.BoxGeometry(2.4, 0.14, 0.45)), accentMat);
    aileronLeft.position.set(-5.9, -0.1, 1.25);
    aileronRight = aileronLeft.clone();
    aileronRight.position.x = 5.9;
    bodyGroup.add(flapLeft, flapRight, aileronLeft, aileronRight);

    // Twin high-mounted dorsal rear turbofans
    for (const side of [-1, 1]) {
      const nac = new THREE.Mesh(track(new THREE.CylinderGeometry(0.72, 0.65, 3.3, 14).rotateX(Math.PI / 2)), secMat);
      nac.position.set(side * 1.45, 0.92, 2.9);
      nac.castShadow = true;
      bodyGroup.add(nac);

      const pylon = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 0.26, 1.4)), hullMat);
      pylon.position.set(side * 0.95, 0.65, 2.8);
      bodyGroup.add(pylon);

      const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.68, 0.08, 8, 16)), chromeMat);
      ring.position.set(side * 1.45, 0.92, 1.25);
      bodyGroup.add(ring);

      const flameGeo = track(new THREE.ConeGeometry(0.45, 3.2, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, 1.6));
      const ab = new THREE.Mesh(
        flameGeo,
        track(new THREE.MeshBasicMaterial({ color: 0xffa042, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false }))
      );
      ab.position.set(side * 1.45, 0.92, 4.55);
      bodyGroup.add(ab);
      if (side === -1) afterburnerMesh = ab;
      else extraAfterburners.push(ab);
    }

    // Wide horizontal stabilizer + twin vertical fins at wingtips of tail
    const hStab = new THREE.Mesh(track(new THREE.BoxGeometry(5.8, 0.16, 1.4)), hullMat);
    hStab.position.set(0, 0.22, 4.65);
    bodyGroup.add(hStab);
    elevator = new THREE.Mesh(track(new THREE.BoxGeometry(5.2, 0.12, 0.45)), accentMat);
    elevator.position.set(0, 0.22, 5.42);
    bodyGroup.add(elevator);

    rudder = new THREE.Group();
    rudder.position.set(0, 1.2, 4.95);
    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 2.5, 1.75)), secMat);
      fin.position.set(side * 2.85, 0.2, -0.15);
      bodyGroup.add(fin);
      const rTab = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 2.1, 0.42)), accentMat);
      rTab.position.set(side * 2.85, 0.1, 0.6);
      rudder.add(rTab);
    }
    bodyGroup.add(rudder);

    // Tricycle landing gear
    const nLeg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.08, 1.5, 6)), chromeMat);
    nLeg.position.set(0, -0.9, -4.1);
    const nWheel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.32, 0.26, 12)).rotateZ(Math.PI / 2), rubberMat);
    nWheel.position.set(0, -1.55, -4.1);
    gearGroup.add(nLeg, nWheel);
    for (const side of [-1, 1]) {
      const mLeg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.09, 0.09, 1.55, 6)), chromeMat);
      mLeg.position.set(side * 2.2, -0.9, -0.25);
      const mWheel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.36, 0.36, 0.3, 12)).rotateZ(Math.PI / 2), rubberMat);
      mWheel.position.set(side * 2.2, -1.55, -0.25);
      gearGroup.add(mLeg, mWheel);
    }

    addNavLights(7.65, -0.05, -0.2);
  } else if (id === 'skyhawk') {
    // High-wing Skyhawk 172 OR low-wing armed Texan II CAS
    const isTexan = v === 'texan_cas';
    const hullMat = track(
      new THREE.MeshPhysicalMaterial({ color: style.hullHex, roughness: isTexan ? 0.56 : 0.28, metalness: isTexan ? 0.24 : 0.12, clearcoat: isTexan ? 0.25 : 0.75, clearcoatRoughness: 0.15 })
    );
    const secMat = track(new THREE.MeshPhysicalMaterial({ color: style.secondaryHex, roughness: 0.38, metalness: 0.22, clearcoat: 0.5 }));
    const accentMat = track(new THREE.MeshStandardMaterial({ color: style.liveryHex, roughness: 0.35, metalness: 0.55 }));
    liveryMat = accentMat;
    const glassMat = track(
      new THREE.MeshPhysicalMaterial({ color: style.canopyHex, roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.56, clearcoat: 1.0 })
    );

    const cabin = new THREE.Mesh(track(new THREE.BoxGeometry(isTexan ? 1.24 : 1.42, isTexan ? 1.15 : 1.38, isTexan ? 3.5 : 3.1)), hullMat);
    cabin.position.set(0, isTexan ? 0.15 : 0.35, -0.35);
    cabin.castShadow = true;
    bodyGroup.add(cabin);

    const nose = new THREE.Mesh(track(new THREE.BoxGeometry(1.18, 0.92, 1.9)), hullMat);
    nose.position.set(0, 0.08, -2.65);
    nose.castShadow = true;
    bodyGroup.add(nose);

    const cowlLip = new THREE.Mesh(track(new THREE.CylinderGeometry(0.45, 0.58, 0.38, 14)).rotateX(Math.PI / 2), secMat);
    cowlLip.position.set(0, 0.08, -3.55);
    bodyGroup.add(cowlLip);

    const tailBoom = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.68, 4.4, 12)).rotateX(Math.PI / 2), hullMat);
    tailBoom.position.set(0, 0.25, 3.15);
    tailBoom.castShadow = true;
    bodyGroup.add(tailBoom);

    const stripe = new THREE.Mesh(track(new THREE.BoxGeometry(isTexan ? 1.28 : 1.46, 0.14, 5.4)), accentMat);
    stripe.position.set(0, 0.18, 0.3);
    bodyGroup.add(stripe);
    const stripe2 = new THREE.Mesh(track(new THREE.BoxGeometry(isTexan ? 1.28 : 1.46, 0.24, 5.6)), secMat);
    stripe2.position.set(0, -0.02, 0.25);
    bodyGroup.add(stripe2);

    if (isTexan) {
      // Tandem fighter-style bubble canopy
      const canopy = new THREE.Mesh(track(new THREE.SphereGeometry(0.62, 14, 10)), glassMat);
      canopy.scale.set(0.92, 0.85, 2.8);
      canopy.position.set(0, 0.82, -0.45);
      bodyGroup.add(canopy);
    } else {
      const windshield = new THREE.Mesh(track(new THREE.BoxGeometry(1.36, 0.72, 1.05)), glassMat);
      windshield.position.set(0, 0.72, -1.65);
      windshield.rotation.x = 0.58;
      bodyGroup.add(windshield);
      const rearWindow = new THREE.Mesh(track(new THREE.BoxGeometry(1.44, 0.48, 1.85)), glassMat);
      rearWindow.position.set(0, 0.68, -0.1);
      bodyGroup.add(rearWindow);
    }

    const wingY = isTexan ? -0.18 : 1.12;
    const wingSpan = isTexan ? 10.6 : 11.4;
    const wing = new THREE.Mesh(track(new THREE.BoxGeometry(wingSpan, 0.18, 1.75)), hullMat);
    wing.position.set(0, wingY, -0.5);
    wing.castShadow = true;
    bodyGroup.add(wing);

    const wingTipL = new THREE.Mesh(track(new THREE.BoxGeometry(0.7, 0.14, 1.62)), isTexan ? accentMat : secMat);
    wingTipL.position.set(-(wingSpan * 0.5 + 0.25), wingY, -0.45);
    const wingTipR = wingTipL.clone();
    wingTipR.position.x = wingSpan * 0.5 + 0.25;
    bodyGroup.add(wingTipL, wingTipR);

    if (isTexan) {
      // Underwing CAS rocket pods & gun pods
      for (const sx of [-3.4, 3.4]) {
        const pod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.2, 0.2, 2.1, 8).rotateX(Math.PI / 2)), secMat);
        pod.position.set(sx, wingY - 0.36, -0.55);
        bodyGroup.add(pod);
        const noseCap = new THREE.Mesh(track(new THREE.ConeGeometry(0.2, 0.42, 8).rotateX(-Math.PI / 2)), accentMat);
        noseCap.position.set(sx, wingY - 0.36, -1.81);
        bodyGroup.add(noseCap);
      }
    } else {
      const strutGeo = track(new THREE.CylinderGeometry(0.04, 0.04, 3.25, 6));
      for (const side of [-1, 1]) {
        const strut = new THREE.Mesh(strutGeo, chromeMat);
        strut.position.set(side * 1.95, 0.42, -0.45);
        strut.rotation.z = side * -1.04;
        bodyGroup.add(strut);
      }
    }

    const flapGeo = track(new THREE.BoxGeometry(1.9, 0.08, 0.42));
    flapLeft = new THREE.Mesh(flapGeo, secMat);
    flapLeft.position.set(-1.95, wingY - 0.04, 0.5);
    flapRight = new THREE.Mesh(flapGeo, secMat);
    flapRight.position.set(1.95, wingY - 0.04, 0.5);
    bodyGroup.add(flapLeft, flapRight);

    const ailGeo = track(new THREE.BoxGeometry(2.0, 0.08, 0.38));
    aileronLeft = new THREE.Mesh(ailGeo, accentMat);
    aileronLeft.position.set(-4.1, wingY - 0.03, 0.48);
    aileronRight = new THREE.Mesh(ailGeo, accentMat);
    aileronRight.position.set(4.1, wingY - 0.03, 0.48);
    bodyGroup.add(aileronLeft, aileronRight);

    const hStab = new THREE.Mesh(track(new THREE.BoxGeometry(3.8, 0.12, 1.05)), hullMat);
    hStab.position.set(0, 0.38, 4.9);
    hStab.castShadow = true;
    bodyGroup.add(hStab);
    elevator = new THREE.Mesh(track(new THREE.BoxGeometry(3.6, 0.08, 0.38)), accentMat);
    elevator.position.set(0, 0.38, 5.5);
    bodyGroup.add(elevator);

    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(1.75, 0);
    finShape.lineTo(1.25, isTexan ? 2.15 : 1.85);
    finShape.lineTo(0.65, isTexan ? 2.15 : 1.85);
    finShape.closePath();
    const finGeo = track(new THREE.ExtrudeGeometry(finShape, { depth: 0.14, bevelEnabled: false }));
    finGeo.rotateY(Math.PI / 2);
    const fin = new THREE.Mesh(finGeo, secMat);
    fin.position.set(-0.07, 0.35, 5.25);
    fin.castShadow = true;
    bodyGroup.add(fin);

    rudder = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, isTexan ? 1.9 : 1.65, 0.42)), accentMat);
    rudder.position.set(0, isTexan ? 1.35 : 1.25, 5.45);
    bodyGroup.add(rudder);

    propGroup = new THREE.Group();
    propGroup.position.set(0, 0.08, -3.78);
    const spinner = new THREE.Mesh(track(new THREE.ConeGeometry(0.24, 0.56, 12)).rotateX(-Math.PI / 2), isTexan ? accentMat : chromeMat);
    spinner.position.z = -0.18;
    propGroup.add(spinner);

    const bladeCount = isTexan ? 2 : 1; // 4-blade look for Texan II
    for (let b = 0; b < bladeCount; b++) {
      const blade = new THREE.Mesh(track(new THREE.BoxGeometry(2.18, 0.17, 0.05)), darkMetalMat);
      blade.rotation.z = (b / bladeCount) * (Math.PI / 2);
      blade.position.z = -0.02;
      propGroup.add(blade);
    }
    const tipL = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.18, 0.06)), accentMat);
    tipL.position.set(-1.02, 0, -0.02);
    const tipR = tipL.clone();
    tipR.position.x = 1.02;
    propGroup.add(tipL, tipR);
    bodyGroup.add(propGroup);

    propDisc = new THREE.Mesh(
      track(new THREE.CircleGeometry(1.14, 24)),
      track(new THREE.MeshBasicMaterial({ color: 0xdbe4ee, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false }))
    );
    propDisc.position.set(0, 0.08, -3.82);
    bodyGroup.add(propDisc);

    // Fixed tricycle landing gear
    const legGeo = track(new THREE.CylinderGeometry(0.05, 0.05, 1.45, 6));
    const noseLeg = new THREE.Mesh(legGeo, chromeMat);
    noseLeg.position.set(0, -0.82, -2.55);
    gearGroup.add(noseLeg);
    const wheelGeo = track(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 12).rotateZ(Math.PI / 2));
    const noseWheel = new THREE.Mesh(wheelGeo, rubberMat);
    noseWheel.position.set(0, -1.37, -2.55);
    gearGroup.add(noseWheel);

    for (const side of [-1, 1]) {
      const mLeg = new THREE.Mesh(legGeo, chromeMat);
      mLeg.position.set(side * 1.15, -0.78, -0.15);
      mLeg.rotation.z = side * 0.42;
      gearGroup.add(mLeg);
      const mWheel = new THREE.Mesh(wheelGeo, rubberMat);
      mWheel.position.set(side * 1.52, -1.36, -0.15);
      gearGroup.add(mWheel);
      if (!isTexan) {
        const pant = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.34, 0.85)), hullMat);
        pant.position.set(side * 1.52, -1.25, -0.12);
        gearGroup.add(pant);
      }
    }

    const dash = new THREE.Mesh(track(new THREE.BoxGeometry(1.22, 0.32, 0.5)), darkMetalMat);
    dash.position.set(0, 0.32, -1.15);
    bodyGroup.add(dash);

    addNavLights(wingSpan * 0.5 + 0.5, wingY, -0.45);
  } else if (v === 'b2_spirit') {
    // Wide matte-obsidian flying-wing stealth bomber with serrated trailing edge
    const hullMat = track(new THREE.MeshStandardMaterial({ color: style.hullHex, roughness: 0.72, metalness: 0.45 }));
    const secMat = track(new THREE.MeshStandardMaterial({ color: style.secondaryHex, roughness: 0.62, metalness: 0.55 }));
    const accentMat = track(new THREE.MeshStandardMaterial({ color: style.liveryHex, roughness: 0.4, metalness: 0.65 }));
    liveryMat = accentMat;
    const glassMat = track(new THREE.MeshPhysicalMaterial({ color: style.canopyHex, roughness: 0.06, metalness: 0.5, clearcoat: 1 }));

    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, -5.2);
    wingShape.lineTo(14.5, 4.8);
    wingShape.lineTo(10.5, 6.2);
    wingShape.lineTo(7.2, 4.2);
    wingShape.lineTo(3.8, 6.0);
    wingShape.lineTo(0, 3.8);
    wingShape.lineTo(-3.8, 6.0);
    wingShape.lineTo(-7.2, 4.2);
    wingShape.lineTo(-10.5, 6.2);
    wingShape.lineTo(-14.5, 4.8);
    wingShape.closePath();

    const wingGeo = track(new THREE.ExtrudeGeometry(wingShape, { depth: 0.68, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.12, bevelSegments: 2 }));
    wingGeo.rotateX(Math.PI / 2);
    const body = new THREE.Mesh(wingGeo, hullMat);
    body.position.set(0, 0.35, 0);
    body.castShadow = true;
    bodyGroup.add(body);

    // Raised stealth cockpit hump
    const hump = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 1.05, 5.2)), secMat);
    hump.position.set(0, 0.85, -1.3);
    bodyGroup.add(hump);

    const visor = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 0.36, 1.4)), glassMat);
    visor.position.set(0, 1.05, -3.45);
    visor.rotation.x = 0.45;
    bodyGroup.add(visor);

    // Flush dorsal engine intakes & trim lines
    for (const side of [-1, 1]) {
      const intake = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 0.55, 3.4)), secMat);
      intake.position.set(side * 3.1, 0.72, -0.6);
      intake.rotation.y = side * -0.18;
      bodyGroup.add(intake);

      const stripe = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.12, 4.5)), accentMat);
      stripe.position.set(side * 6.8, 0.46, 2.2);
      stripe.rotation.y = side * 0.42;
      bodyGroup.add(stripe);
    }

    // Subtle recessed glowing exhaust slits
    const flameGeo = track(new THREE.ConeGeometry(0.65, 3.8, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, 1.9));
    afterburnerMesh = new THREE.Mesh(
      flameGeo,
      track(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }))
    );
    afterburnerMesh.position.set(-3.1, 0.28, 4.4);
    bodyGroup.add(afterburnerMesh);
    const abR = afterburnerMesh.clone();
    abR.position.x = 3.1;
    bodyGroup.add(abR);
    extraAfterburners.push(abR);

    aileronLeft = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 0.14, 0.6)), secMat);
    aileronLeft.position.set(-10.5, 0.15, 5.2);
    aileronRight = aileronLeft.clone();
    aileronRight.position.x = 10.5;
    flapLeft = new THREE.Mesh(track(new THREE.BoxGeometry(2.4, 0.12, 0.5)), accentMat);
    flapLeft.position.set(-5.2, 0.15, 4.8);
    flapRight = flapLeft.clone();
    flapRight.position.x = 5.2;
    elevator = new THREE.Object3D();
    rudder = new THREE.Object3D();
    bodyGroup.add(aileronLeft, aileronRight, flapLeft, flapRight);

    // Gear
    const nLeg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.12, 0.12, 2.2, 8)), chromeMat);
    nLeg.position.set(0, -1.35, -3.2);
    const nWheel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.42, 0.42, 0.48, 12)).rotateZ(Math.PI / 2), rubberMat);
    nWheel.position.set(0, -2.35, -3.2);
    gearGroup.add(nLeg, nWheel);
    for (const side of [-1, 1]) {
      const mLeg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.15, 0.15, 2.2, 8)), chromeMat);
      mLeg.position.set(side * 3.8, -1.35, 1.4);
      const mWheel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.55, 0.55, 0.72, 12)).rotateZ(Math.PI / 2), rubberMat);
      mWheel.position.set(side * 3.8, -2.35, 1.4);
      gearGroup.add(mLeg, mWheel);
    }

    addNavLights(14.3, 0.32, 4.8);
  } else if (id === 'falcon') {
    // 10 distinct jet fighter / stealth silhouettes!
    const isTwinTail = v === 'su35_flanker' || v === 'f15_eagle' || v === 'f35_lightning' || v === 'f22_raptor' || v === 'apex_valkyrie';
    const hasCanards = v === 'gripen_e' || v === 'rafale_m' || v === 'typhoon' || v === 'apex_valkyrie';
    const isForwardSwept = v === 'apex_valkyrie';
    const isDarkstar = v === 'sr72_darkstar';
    const isTwinEngine = isTwinTail || v === 'rafale_m' || v === 'typhoon' || isDarkstar;
    const isStealth = v === 'f35_lightning' || v === 'f22_raptor' || isDarkstar || v === 'apex_valkyrie';

    const bodyMat = track(
      new THREE.MeshStandardMaterial({ color: style.hullHex, roughness: isStealth ? 0.58 : 0.44, metalness: isStealth ? 0.62 : 0.52 })
    );
    const darkMat = track(new THREE.MeshStandardMaterial({ color: style.secondaryHex, roughness: 0.45, metalness: 0.68 }));
    const accentMat = track(new THREE.MeshStandardMaterial({ color: style.liveryHex, roughness: 0.28, metalness: 0.55 }));
    liveryMat = accentMat;
    const canopyMat = track(
      new THREE.MeshPhysicalMaterial({ color: style.canopyHex, roughness: 0.05, metalness: 0.45, clearcoat: 1.0, transparent: true, opacity: 0.72 })
    );

    const fuseLen = isDarkstar ? 11.4 : v === 'f15_eagle' ? 9.6 : 8.8;
    const fuseW = isDarkstar ? 1.45 : isTwinEngine ? 1.38 : 1.15;
    // Note: rotateX(+PI/2) maps +Y -> +Z (tail) and -Y -> -Z (nose), so radiusTop=tail, radiusBottom=nose
    const fuse = new THREE.Mesh(
      track(new THREE.CylinderGeometry(isTwinEngine ? 0.96 : 0.84, 0.62, fuseLen, isStealth ? 8 : 12)).rotateX(Math.PI / 2),
      bodyMat
    );
    fuse.scale.set(fuseW, 0.78, 1);
    fuse.castShadow = true;
    bodyGroup.add(fuse);

    const noseLen = isDarkstar ? 4.8 : 3.4;
    const nose = new THREE.Mesh(track(new THREE.ConeGeometry(0.62, noseLen, isStealth ? 6 : 12)).rotateX(-Math.PI / 2), darkMat);
    nose.position.set(0, 0, -fuseLen * 0.5 - noseLen * 0.46);
    nose.scale.set(fuseW, 0.78, 1);
    nose.castShadow = true;
    bodyGroup.add(nose);

    // Intakes
    if (v === 'f15_eagle' || v === 'f22_raptor' || v === 'f35_lightning' || isDarkstar) {
      for (const side of [-1, 1]) {
        const intake = new THREE.Mesh(track(new THREE.BoxGeometry(isDarkstar ? 1.05 : 0.76, isDarkstar ? 0.55 : 0.62, isDarkstar ? 6.8 : 3.8)), darkMat);
        intake.position.set(side * (isDarkstar ? 1.55 : 1.08), -0.15, isDarkstar ? 0.8 : -1.55);
        bodyGroup.add(intake);
      }
    } else {
      const intake = new THREE.Mesh(track(new THREE.BoxGeometry(v === 'typhoon' ? 1.35 : 1.12, 0.62, 3.2)), darkMat);
      intake.position.set(0, -0.58, -2.1);
      bodyGroup.add(intake);
    }

    // Bubble or chined stealth canopy
    const canopy = new THREE.Mesh(track(new THREE.SphereGeometry(0.66, 16, 12)), canopyMat);
    canopy.scale.set(isDarkstar ? 0.78 : 0.92, isDarkstar ? 0.62 : 0.84, isDarkstar ? 2.6 : 3.15);
    canopy.position.set(0, isDarkstar ? 0.55 : 0.68, isDarkstar ? -2.9 : -2.1);
    bodyGroup.add(canopy);

    // Main wings (distinct planforms!)
    let rightShape: THREE.Shape;
    if (isForwardSwept) {
      rightShape = makeWingShape(5.3, 3.5, 1.0, -2.1);
    } else if (isDarkstar) {
      rightShape = makeWingShape(5.6, 7.2, 0.6, 3.6);
    } else if (v === 'f22_raptor' || v === 'f35_lightning') {
      rightShape = makeWingShape(5.4, 4.9, 1.25, 1.9);
    } else if (v === 'gripen_e' || v === 'rafale_m' || v === 'typhoon') {
      rightShape = makeWingShape(4.9, 5.2, 0.85, 2.2);
    } else {
      rightShape = makeWingShape(4.8, 4.1, 1.0, 2.3);
    }

    const wingExtrude = track(new THREE.ExtrudeGeometry(rightShape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.06, bevelSegments: 2 }));
    wingExtrude.rotateX(Math.PI / 2);
    const rWing = new THREE.Mesh(wingExtrude, bodyMat);
    rWing.position.set(0.65, 0.08, isDarkstar ? 1.4 : 0.6);
    rWing.castShadow = true;
    bodyGroup.add(rWing);

    const lWing = rWing.clone();
    lWing.scale.x = -1;
    lWing.position.x = -0.65;
    bodyGroup.add(lWing);

    // Forward canards for Gripen / Rafale / Typhoon / Apex Valkyrie
    if (hasCanards) {
      const cShape = makeWingShape(2.0, 1.4, 0.42, 0.85);
      const cGeo = track(new THREE.ExtrudeGeometry(cShape, { depth: 0.09, bevelEnabled: false }));
      cGeo.rotateX(Math.PI / 2);
      for (const side of [-1, 1]) {
        const can = new THREE.Mesh(cGeo, accentMat);
        can.position.set(side * 0.72, 0.14, -2.95);
        can.scale.x = side;
        bodyGroup.add(can);
      }
    }

    // Wingtip rails & livery stripes
    const tipX = isDarkstar ? 6.1 : isForwardSwept ? 5.9 : 5.45;
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.08, 2.5, 8)).rotateX(Math.PI / 2), darkMat);
      rail.position.set(side * tipX, 0.04, isForwardSwept ? -1.4 : 1.9);
      bodyGroup.add(rail);
      const stripe = new THREE.Mesh(track(new THREE.BoxGeometry(0.65, 0.18, 2.2)), accentMat);
      stripe.position.set(side * (tipX - 1.25), 0.08, isForwardSwept ? -1.0 : 1.75);
      bodyGroup.add(stripe);
    }

    // Flaperons & stabilators
    const ailGeo = track(new THREE.BoxGeometry(2.1, 0.1, 0.45));
    aileronLeft = new THREE.Mesh(ailGeo, darkMat);
    aileronLeft.position.set(-2.9, 0.04, isForwardSwept ? -0.4 : 2.55);
    aileronRight = new THREE.Mesh(ailGeo, darkMat);
    aileronRight.position.set(2.9, 0.04, isForwardSwept ? -0.4 : 2.55);
    flapLeft = new THREE.Mesh(track(new THREE.BoxGeometry(1.3, 0.1, 0.45)), darkMat);
    flapLeft.position.set(-1.3, 0.04, 2.35);
    flapRight = flapLeft.clone();
    flapRight.position.x = 1.3;
    bodyGroup.add(aileronLeft, aileronRight, flapLeft, flapRight);

    const stabShape = makeWingShape(2.6, 2.0, 0.55, 1.15);
    const stabGeo = track(new THREE.ExtrudeGeometry(stabShape, { depth: 0.1, bevelEnabled: false }));
    stabGeo.rotateX(Math.PI / 2);
    const rStab = new THREE.Mesh(stabGeo, darkMat);
    rStab.position.set(0.58, 0, -0.3);
    const lStab = rStab.clone();
    lStab.scale.x = -1;
    lStab.position.x = -0.58;
    elevator = new THREE.Group();
    elevator.position.set(0, 0, isDarkstar ? 5.2 : 4.1);
    elevator.add(rStab, lStab);
    bodyGroup.add(elevator);

    // Single or Twin Vertical Tail Fins
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(2.9, 0);
    finShape.lineTo(1.7, isDarkstar ? 2.15 : 2.75);
    finShape.lineTo(0.85, isDarkstar ? 2.15 : 2.75);
    finShape.closePath();
    const finGeo = track(new THREE.ExtrudeGeometry(finShape, { depth: 0.16, bevelEnabled: false }));
    finGeo.rotateY(Math.PI / 2);

    if (isTwinTail || isDarkstar) {
      rudder = new THREE.Group();
      rudder.position.set(0, 1.5, 4.9);
      const cant = v === 'f22_raptor' || v === 'f35_lightning' ? 0.36 : v === 'apex_valkyrie' ? 0.48 : 0.08;
      const spreadX = v === 'su35_flanker' || v === 'f15_eagle' ? 1.25 : 1.05;
      for (const side of [-1, 1]) {
        const fin = new THREE.Mesh(finGeo, bodyMat);
        fin.position.set(side * spreadX - 0.08, 0.48, isDarkstar ? 5.8 : 4.9);
        fin.rotation.z = side * -cant;
        fin.castShadow = true;
        bodyGroup.add(fin);
        const rTab = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 1.9, 0.48)), accentMat);
        rTab.position.set(side * (spreadX + 0.32), 0.18, isDarkstar ? 1.05 : 0.25);
        rTab.rotation.z = side * -cant;
        rudder.add(rTab);
      }
      bodyGroup.add(rudder);
    } else {
      const fin = new THREE.Mesh(finGeo, bodyMat);
      fin.position.set(-0.08, 0.55, 4.9);
      fin.castShadow = true;
      bodyGroup.add(fin);
      rudder = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 2.1, 0.52)), accentMat);
      rudder.position.set(0, 1.75, 5.15);
      bodyGroup.add(rudder);
    }

    // Single or Twin Exhaust Nozzles + glowing afterburners
    const nozzleOffsets = isTwinEngine ? [-0.68, 0.68] : [0];
    const burnerColor = v === 'apex_valkyrie' || v === 'sr72_darkstar' ? 0x38bdf8 : 0xffa042;
    const nozzleZ = fuseLen * 0.5 + 0.45;
    nozzleOffsets.forEach((nx, idx) => {
      const nozzle = new THREE.Mesh(track(new THREE.CylinderGeometry(isTwinEngine ? 0.44 : 0.56, isTwinEngine ? 0.56 : 0.72, 1.15, 12)).rotateX(Math.PI / 2), darkMetalMat);
      nozzle.position.set(nx, 0, nozzleZ);
      bodyGroup.add(nozzle);

      const flameGeo = track(new THREE.ConeGeometry(isTwinEngine ? 0.38 : 0.48, isDarkstar ? 6.2 : 4.8, 12, 1, true).rotateX(Math.PI / 2).translate(0, 0, isDarkstar ? 3.1 : 2.4));
      const ab = new THREE.Mesh(
        flameGeo,
        track(new THREE.MeshBasicMaterial({ color: burnerColor, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }))
      );
      ab.position.set(nx, 0, nozzleZ + 0.5);
      bodyGroup.add(ab);
      if (idx === 0) afterburnerMesh = ab;
      else extraAfterburners.push(ab);
    });

    // Retractable landing gear
    const legGeo = track(new THREE.CylinderGeometry(0.06, 0.06, 1.55, 6));
    const wheelGeo = track(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12).rotateZ(Math.PI / 2));
    const nLeg = new THREE.Mesh(legGeo, chromeMat);
    nLeg.position.set(0, -1.0, -3.3);
    const nWheel = new THREE.Mesh(wheelGeo, rubberMat);
    nWheel.position.set(0, -1.55, -3.3);
    gearGroup.add(nLeg, nWheel);
    for (const side of [-1, 1]) {
      const mLeg = new THREE.Mesh(legGeo, chromeMat);
      mLeg.position.set(side * 1.45, -0.95, 1.25);
      const mWheel = new THREE.Mesh(wheelGeo, rubberMat);
      mWheel.position.set(side * 1.45, -1.55, 1.25);
      gearGroup.add(mLeg, mWheel);
    }

    addNavLights(tipX + 0.1, 0.05, isForwardSwept ? -1.4 : 1.9);
  } else {
    // Horizon 737 airliner, Turkish Voyager (Airbus A350), OR AC-130 Spectre heavy gunship
    const isGunship = v === 'ac130_spectre';
    const isTurkishA350 = v === 'a350_turkish';
    const hullMat = track(
      new THREE.MeshPhysicalMaterial({
        color: style.hullHex,
        roughness: isGunship ? 0.66 : isTurkishA350 ? 0.18 : 0.24,
        metalness: isGunship ? 0.32 : 0.14,
        clearcoat: isGunship ? 0.2 : 0.92,
        clearcoatRoughness: 0.1,
      })
    );
    const whiteMat = hullMat;
    const wingMat = track(new THREE.MeshStandardMaterial({ color: isGunship ? style.secondaryHex : 0xdbe3ec, roughness: 0.38, metalness: 0.32 }));
    const tailMat = track(new THREE.MeshPhysicalMaterial({ color: style.secondaryHex, roughness: 0.28, metalness: 0.22, clearcoat: 0.72 }));
    const accentMat = track(new THREE.MeshStandardMaterial({ color: style.liveryHex, roughness: 0.28, metalness: 0.3 }));
    liveryMat = accentMat;

    // Fuselage aligned straight front-to-back along Z (NO rotateY!)
    const fuseRadius = isTurkishA350 ? 1.74 : 1.65;
    const fuseLen = isTurkishA350 ? 19.6 : 18.2;
    const fuse = new THREE.Mesh(track(new THREE.CylinderGeometry(fuseRadius, fuseRadius, fuseLen, 24)).rotateX(Math.PI / 2), hullMat);
    fuse.castShadow = true;
    bodyGroup.add(fuse);

    // Side cheatline stripes, fuselage livery & upright cabin windows
    let turkishLogoTex: THREE.CanvasTexture | null = null;
    if (isTurkishA350) {
      const bellyMat = track(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.24, metalness: 0.14 }));
      const belly = new THREE.Mesh(
        track(new THREE.CylinderGeometry(fuseRadius + 0.01, fuseRadius + 0.01, fuseLen - 0.1, 20, 1, true, -Math.PI * 0.34, Math.PI * 0.68)).rotateX(Math.PI / 2),
        bellyMat
      );
      bodyGroup.add(belly);

      const winGeo = track(new THREE.BoxGeometry(0.08, 0.27, 0.19));
      const winMat = track(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.55 }));

      // Load the attached Turkish Airlines wild goose PNG emblem onto a crisp circular canvas texture
      const logoCanvas = document.createElement('canvas');
      logoCanvas.width = 512;
      logoCanvas.height = 512;
      const lCtx = logoCanvas.getContext('2d');
      const paintRing = (ctx: CanvasRenderingContext2D) => {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 24;
        ctx.beginPath();
        ctx.arc(256, 256, 224, 0, Math.PI * 2);
        ctx.stroke();
      };
      if (lCtx) {
        lCtx.clearRect(0, 0, 512, 512);
        lCtx.fillStyle = '#e30a17';
        lCtx.beginPath();
        lCtx.arc(256, 256, 226, 0, Math.PI * 2);
        lCtx.fill();
        paintRing(lCtx);
      }
      turkishLogoTex = new THREE.CanvasTexture(logoCanvas);
      turkishLogoTex.colorSpace = THREE.SRGBColorSpace;
      turkishLogoTex.anisotropy = Math.min(4, anisotropy);
      disposables.push(turkishLogoTex);

      const logoRef = turkishLogoTex;
      const gooseImg = new Image();
      gooseImg.crossOrigin = 'anonymous';
      gooseImg.onload = () => {
        if (!lCtx || gooseImg.width <= 0 || gooseImg.height <= 0) return;
        // Auto-crop tightly to the red circular emblem inside the white PNG background
        const tmp = document.createElement('canvas');
        tmp.width = gooseImg.width;
        tmp.height = gooseImg.height;
        const t2 = tmp.getContext('2d', { willReadFrequently: true });
        let sx = 0;
        let sy = 0;
        let sw = gooseImg.width;
        let sh = gooseImg.height;
        if (t2) {
          t2.drawImage(gooseImg, 0, 0);
          try {
            const imgData = t2.getImageData(0, 0, tmp.width, tmp.height).data;
            let minX = tmp.width;
            let minY = tmp.height;
            let maxX = -1;
            let maxY = -1;
            for (let y = 0; y < tmp.height; y += 2) {
              for (let x = 0; x < tmp.width; x += 2) {
                const i = (y * tmp.width + x) * 4;
                if (imgData[i + 3] > 128 && (imgData[i] < 235 || imgData[i + 1] < 180 || imgData[i + 2] < 180)) {
                  if (x < minX) minX = x;
                  if (x > maxX) maxX = x;
                  if (y < minY) minY = y;
                  if (y > maxY) maxY = y;
                }
              }
            }
            if (maxX > minX && maxY > minY) {
              const cx = (minX + maxX) * 0.5;
              const cy = (minY + maxY) * 0.5;
              const size = Math.max(maxX - minX, maxY - minY) + 4;
              sx = cx - size * 0.5;
              sy = cy - size * 0.5;
              sw = size;
              sh = size;
            }
          } catch {
            // Keep full image fallback if pixel inspection is blocked
          }
        }
        lCtx.clearRect(0, 0, 512, 512);
        lCtx.save();
        lCtx.beginPath();
        lCtx.arc(256, 256, 224, 0, Math.PI * 2);
        lCtx.clip();
        lCtx.fillStyle = '#e30a17';
        lCtx.fillRect(0, 0, 512, 512);
        lCtx.drawImage(gooseImg, sx, sy, sw, sh, 28, 28, 456, 456);
        lCtx.restore();
        paintRing(lCtx);
        logoRef.needsUpdate = true;
      };
      gooseImg.src = './assets/aistudio/Wild_goose_18bb6c07.png';

      // Navy "TURKISH VOYAGER" fuselage title (no red underline, matching north star livery style)
      const titleCanvas = document.createElement('canvas');
      titleCanvas.width = 512;
      titleCanvas.height = 96;
      const tCtx = titleCanvas.getContext('2d');
      if (tCtx) {
        tCtx.clearRect(0, 0, 512, 96);
        tCtx.fillStyle = '#182b68';
        tCtx.font = 'italic bold 46px Arial, sans-serif';
        tCtx.textAlign = 'center';
        tCtx.textBaseline = 'middle';
        tCtx.fillText('TURKISH VOYAGER', 256, 52, 488);
      }
      const titleTex = new THREE.CanvasTexture(titleCanvas);
      titleTex.colorSpace = THREE.SRGBColorSpace;
      titleTex.anisotropy = Math.min(4, anisotropy);
      disposables.push(titleTex);
      const titleMat = track(new THREE.MeshBasicMaterial({ map: titleTex, transparent: true, depthWrite: false }));
      const titleGeo = track(new THREE.PlaneGeometry(7.2, 1.2));

      // Subtle grey stylized tulip graphic across the aft fuselage behind the wing
      const tulipCanvas = document.createElement('canvas');
      tulipCanvas.width = 512;
      tulipCanvas.height = 256;
      const tpCtx = tulipCanvas.getContext('2d');
      if (tpCtx) {
        tpCtx.clearRect(0, 0, 512, 256);
        tpCtx.strokeStyle = 'rgba(148, 163, 184, 0.58)';
        tpCtx.lineWidth = 20;
        tpCtx.lineCap = 'round';
        tpCtx.beginPath();
        tpCtx.moveTo(40, 210);
        tpCtx.bezierCurveTo(140, 120, 270, 90, 440, 128);
        tpCtx.stroke();
        tpCtx.beginPath();
        tpCtx.moveTo(150, 232);
        tpCtx.bezierCurveTo(220, 150, 320, 124, 468, 164);
        tpCtx.stroke();
        tpCtx.fillStyle = 'rgba(148, 163, 184, 0.34)';
        tpCtx.beginPath();
        tpCtx.moveTo(190, 178);
        tpCtx.quadraticCurveTo(295, 52, 412, 92);
        tpCtx.quadraticCurveTo(320, 124, 240, 198);
        tpCtx.closePath();
        tpCtx.fill();
      }
      const tulipTex = new THREE.CanvasTexture(tulipCanvas);
      tulipTex.anisotropy = Math.min(4, anisotropy);
      disposables.push(tulipTex);
      const tulipMat = track(new THREE.MeshBasicMaterial({ map: tulipTex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      const tulipGeo = track(new THREE.PlaneGeometry(6.8, 2.3));

      // Small Turkish flag decal above rear windows
      const flagCanvas = document.createElement('canvas');
      flagCanvas.width = 128;
      flagCanvas.height = 84;
      const fCtx = flagCanvas.getContext('2d');
      if (fCtx) {
        fCtx.fillStyle = '#e30a17';
        fCtx.fillRect(0, 0, 128, 84);
        fCtx.fillStyle = '#ffffff';
        fCtx.beginPath();
        fCtx.arc(46, 42, 20, 0, Math.PI * 2);
        fCtx.fill();
        fCtx.fillStyle = '#e30a17';
        fCtx.beginPath();
        fCtx.arc(52, 42, 16, 0, Math.PI * 2);
        fCtx.fill();
        fCtx.fillStyle = '#ffffff';
        fCtx.beginPath();
        fCtx.arc(76, 42, 6, 0, Math.PI * 2);
        fCtx.fill();
      }
      const flagTex = new THREE.CanvasTexture(flagCanvas);
      flagTex.anisotropy = Math.min(4, anisotropy);
      disposables.push(flagTex);
      const flagMat = track(new THREE.MeshBasicMaterial({ map: flagTex, side: THREE.DoubleSide }));
      const flagGeo = track(new THREE.PlaneGeometry(0.42, 0.28));

      // Crisp A350 passenger door texture (rounded frame, seam, window porthole, handle & warning placard)
      const doorCanvas = document.createElement('canvas');
      doorCanvas.width = 128;
      doorCanvas.height = 256;
      const dCtx = doorCanvas.getContext('2d');
      if (dCtx) {
        dCtx.clearRect(0, 0, 128, 256);
        // Subtle door panel fill
        dCtx.fillStyle = '#f8fafc';
        dCtx.strokeStyle = '#64748b';
        dCtx.lineWidth = 6;
        dCtx.beginPath();
        dCtx.roundRect(14, 14, 100, 228, 22);
        dCtx.fill();
        dCtx.stroke();
        // Inner vertical trim seam
        dCtx.strokeStyle = '#94a3b8';
        dCtx.lineWidth = 2;
        dCtx.beginPath();
        dCtx.roundRect(22, 22, 84, 212, 16);
        dCtx.stroke();
        // Dark porthole window near top
        dCtx.fillStyle = '#0f172a';
        dCtx.beginPath();
        dCtx.roundRect(44, 52, 40, 50, 10);
        dCtx.fill();
        dCtx.strokeStyle = '#cbd5e1';
        dCtx.lineWidth = 3;
        dCtx.stroke();
        // Door handle recess & lever
        dCtx.fillStyle = '#475569';
        dCtx.fillRect(76, 128, 22, 12);
        dCtx.fillStyle = '#e2e8f0';
        dCtx.fillRect(80, 132, 14, 4);
        // Tiny red/white emergency slide placard at lower edge
        dCtx.fillStyle = '#e30a17';
        dCtx.fillRect(36, 206, 56, 8);
      }
      const doorTex = new THREE.CanvasTexture(doorCanvas);
      doorTex.anisotropy = Math.min(4, anisotropy);
      disposables.push(doorTex);
      const doorMat = track(new THREE.MeshBasicMaterial({ map: doorTex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      const doorGeo = track(new THREE.PlaneGeometry(0.68, 1.28));

      // 4 doors per side matching the real Airbus A350-900 layout (L1-L4 & R1-R4), kept clear of wing root
      const doorZs = [-7.85, -2.35, 4.55, 8.15];

      for (const side of [-1, 1]) {
        // Title decal aligned right-side-up above forward cabin windows between Door 1 and Door 2
        const decal = new THREE.Mesh(titleGeo, titleMat);
        decal.position.set(side * (fuseRadius + 0.045), 1.0, -4.6);
        decal.rotation.y = side * (Math.PI / 2);
        bodyGroup.add(decal);

        // Aft tulip watermark sweeping toward tail
        const tulip = new THREE.Mesh(tulipGeo, tulipMat);
        tulip.position.set(side * (fuseRadius + 0.03), -0.18, 5.75);
        tulip.rotation.y = side * (Math.PI / 2);
        bodyGroup.add(tulip);

        // Small Turkish flag near rear wing windows
        const flag = new THREE.Mesh(flagGeo, flagMat);
        flag.position.set(side * (fuseRadius + 0.045), 0.72, 1.45);
        flag.rotation.y = side * (Math.PI / 2);
        bodyGroup.add(flag);

        // Render all 4 passenger doors on this side
        for (const dz of doorZs) {
          const door = new THREE.Mesh(doorGeo, doorMat);
          door.position.set(side * (fuseRadius + 0.045), 0.24, dz);
          door.rotation.y = side * (Math.PI / 2);
          bodyGroup.add(door);
        }

        // Cabin windows (skip gaps around the 4 doors so doors read cleanly)
        for (let wz = -7.05; wz <= 7.35; wz += 0.62) {
          if (doorZs.some((dz) => Math.abs(wz - dz) < 0.54)) continue;
          const w = new THREE.Mesh(winGeo, winMat);
          w.position.set(side * (fuseRadius - 0.02), 0.34, wz);
          bodyGroup.add(w);
        }
      }
    } else if (!isGunship) {
      const belly = new THREE.Mesh(
        track(new THREE.CylinderGeometry(1.66, 1.66, 18.1, 18, 1, true, -Math.PI * 0.36, Math.PI * 0.72)).rotateX(Math.PI / 2),
        tailMat
      );
      bodyGroup.add(belly);

      const stripeGeo = track(new THREE.BoxGeometry(0.1, 0.22, 17.8));
      const winGeo = track(new THREE.BoxGeometry(0.08, 0.28, 0.22));
      const winMat = track(new THREE.MeshStandardMaterial({ color: 0x0f2035, roughness: 0.15, metalness: 0.5 }));
      for (const side of [-1, 1]) {
        const stripe = new THREE.Mesh(stripeGeo, accentMat);
        stripe.position.set(side * 1.64, -0.05, 0);
        bodyGroup.add(stripe);
        for (let wz = -6.8; wz <= 6.8; wz += 0.85) {
          const w = new THREE.Mesh(winGeo, winMat);
          w.position.set(side * 1.62, 0.42, wz);
          bodyGroup.add(w);
        }
      }
    } else {
      const stripeGeo = track(new THREE.BoxGeometry(0.12, 0.22, 17.6));
      for (const side of [-1, 1]) {
        const stripe = new THREE.Mesh(stripeGeo, accentMat);
        stripe.position.set(side * 1.64, 0.05, 0);
        bodyGroup.add(stripe);
      }
    }

    // Seamless sculpted airliner nose loft joining cleanly with the fuselage cylinder (zero step)
    const noseZ = -fuseLen * 0.5;
    const noseLen = isTurkishA350 ? 4.65 : isGunship ? 3.55 : 4.1;
    const noseTipDroop = isTurkishA350 ? -0.28 : isGunship ? -0.12 : -0.2;
    const segT = 28;
    const segA = 44;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let it = 0; it <= segT; it++) {
      const t = it / segT;
      const zLocal = -t * noseLen;
      const rNorm = Math.pow(Math.max(0, 1 - Math.pow(t, 2.05)), 0.56);
      const r = Math.max(0.006, rNorm * fuseRadius);
      const ry = r * (1 - 0.04 * t);
      const cy = noseTipDroop * Math.pow(t, 1.55);
      for (let ia = 0; ia <= segA; ia++) {
        const a = (ia / segA) * Math.PI * 2;
        const x = r * Math.sin(a);
        const y = cy + ry * Math.cos(a);
        positions.push(x, y, zLocal);
        // Normalized cylindrical projection around the nose keeps cockpit panes level & proportionate
        const nYaw = Math.atan2(x / fuseRadius, t);
        const u = THREE.MathUtils.clamp(0.5 + nYaw / Math.PI, 0, 1);
        const vCoord = THREE.MathUtils.clamp(0.5 + y / (2 * fuseRadius), 0, 1);
        uvs.push(u, vCoord);
      }
    }

    const row = segA + 1;
    for (let it = 0; it < segT; it++) {
      for (let ia = 0; ia < segA; ia++) {
        const i0 = it * row + ia;
        const i1 = i0 + 1;
        const i2 = i0 + row;
        const i3 = i2 + 1;
        indices.push(i0, i1, i2, i2, i1, i3);
      }
    }

    const noseGeo = track(new THREE.BufferGeometry());
    noseGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    noseGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    noseGeo.setIndex(indices);
    noseGeo.computeVertexNormals();

    // Paint the hull color, matte A350 raccoon mask, and 6 crisp glass cockpit panes directly onto the nose
    const ckW = 1024;
    const ckH = 512;
    const ckCanvas = document.createElement('canvas');
    ckCanvas.width = ckW;
    ckCanvas.height = ckH;
    const ckCtx = ckCanvas.getContext('2d');

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = ckW;
    roughCanvas.height = ckH;
    const rCtx = roughCanvas.getContext('2d');

    const hullCss = `#${style.hullHex.toString(16).padStart(6, '0')}`;
    const hullRoughByte = Math.round((isGunship ? 0.66 : isTurkishA350 ? 0.18 : 0.24) * 255);
    const toPx = (deg: number) => ckW * (0.5 + deg / 180);
    const toPy = (yVal: number) => ckH * (0.5 - yVal / (2 * fuseRadius));

    const tracePoly = (ctx: CanvasRenderingContext2D, pts: Array<[number, number]>, radius: number) => {
      const n = pts.length;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const prev = pts[(i - 1 + n) % n];
        const curr = pts[i];
        const next = pts[(i + 1) % n];
        const v1x = prev[0] - curr[0];
        const v1y = prev[1] - curr[1];
        const v2x = next[0] - curr[0];
        const v2y = next[1] - curr[1];
        const l1 = Math.hypot(v1x, v1y) || 1;
        const l2 = Math.hypot(v2x, v2y) || 1;
        const cr = Math.min(radius, l1 * 0.32, l2 * 0.32);
        const sX = curr[0] + (v1x / l1) * cr;
        const sY = curr[1] + (v1y / l1) * cr;
        const eX = curr[0] + (v2x / l2) * cr;
        const eY = curr[1] + (v2y / l2) * cr;
        if (i === 0) ctx.moveTo(sX, sY);
        else ctx.lineTo(sX, sY);
        ctx.quadraticCurveTo(curr[0], curr[1], eX, eY);
      }
      ctx.closePath();
    };

    const traceMask = (ctx: CanvasRenderingContext2D) => {
      const cx = toPx(0);
      const topMid = toPy(1.13);
      const topSide = toPy(1.11);
      const tipX = toPx(81);
      const tipTopY = toPy(0.95);
      const tipMidY = toPy(0.76);
      const tipBotY = toPy(0.61);
      const botSide = toPy(0.49);
      const botMid = toPy(0.5);
      const lTipX = toPx(-81);

      ctx.beginPath();
      ctx.moveTo(cx, topMid);
      ctx.bezierCurveTo(toPx(26), topMid - 2, toPx(54), topSide, toPx(69), toPy(1.06));
      ctx.quadraticCurveTo(tipX, tipTopY, tipX, tipMidY);
      ctx.quadraticCurveTo(tipX, tipBotY, toPx(64), botSide + 2);
      ctx.bezierCurveTo(toPx(44), botSide, toPx(22), botMid, cx, botMid + 4);
      ctx.bezierCurveTo(toPx(-22), botMid, toPx(-44), botSide, toPx(-64), botSide + 2);
      ctx.quadraticCurveTo(lTipX, tipBotY, lTipX, tipMidY);
      ctx.quadraticCurveTo(lTipX, tipTopY, toPx(-69), toPy(1.06));
      ctx.bezierCurveTo(toPx(-54), topSide, toPx(-26), topMid - 2, cx, topMid);
      ctx.closePath();
    };

    // Cockpit window panes in (deg, y) coordinates — level bottom sill & swept rear corner
    const rightPanesDeg: Array<Array<[number, number]>> = isTurkishA350
      ? [
          // Front main windshield
          [[2.4, 1.04], [28.5, 1.05], [27.5, 0.57], [2.4, 0.59]],
          // Mid cockpit side window
          [[32.8, 1.04], [55.0, 1.02], [54.6, 0.58], [32.0, 0.57]],
          // Rear swept eyebrow window
          [[59.0, 1.0], [74.5, 0.89], [74.0, 0.69], [58.8, 0.59]],
        ]
      : [
          // Classic Boeing 737 / AC-130 6-pane cockpit windscreen
          [[2.6, 1.02], [27.5, 1.03], [26.5, 0.56], [2.6, 0.57]],
          [[31.8, 1.02], [53.5, 1.0], [53.0, 0.58], [30.8, 0.56]],
          [[57.6, 0.99], [72.5, 0.91], [72.0, 0.68], [57.2, 0.6]],
        ];

    if (ckCtx && rCtx) {
      // Base fuselage paint & matching roughness across entire nose
      ckCtx.fillStyle = hullCss;
      ckCtx.fillRect(0, 0, ckW, ckH);
      rCtx.fillStyle = `rgb(${hullRoughByte},${hullRoughByte},${hullRoughByte})`;
      rCtx.fillRect(0, 0, ckW, ckH);

      if (isTurkishA350) {
        // Authentic Airbus A350 matte black rounded wraparound "raccoon" mask
        traceMask(ckCtx);
        ckCtx.fillStyle = '#090d14';
        ckCtx.fill();
        traceMask(rCtx);
        rCtx.fillStyle = 'rgb(112,112,112)';
        rCtx.fill();
      }

      // Glossy aviation glass gradient (upper sky reflection -> deep tinted cockpit interior)
      const glassGrad = ckCtx.createLinearGradient(0, toPy(1.06), 0, toPy(0.55));
      glassGrad.addColorStop(0, '#78b0de');
      glassGrad.addColorStop(0.24, '#36608c');
      glassGrad.addColorStop(0.52, '#10243d');
      glassGrad.addColorStop(0.84, '#08111e');
      glassGrad.addColorStop(1, '#0d1a2c');

      const drawPane = (ptsDeg: Array<[number, number]>) => {
        const ptsPx: Array<[number, number]> = ptsDeg.map(([d, y]) => [toPx(d), toPy(y)]);
        tracePoly(ckCtx, ptsPx, 9);
        ckCtx.fillStyle = glassGrad;
        ckCtx.fill();
        ckCtx.lineWidth = isTurkishA350 ? 5 : 8;
        ckCtx.strokeStyle = isTurkishA350 ? '#04060a' : '#1e293b';
        ckCtx.lineJoin = 'round';
        ckCtx.stroke();

        // Crisp subtle diagonal sky reflection glint across upper half of each pane
        ckCtx.save();
        tracePoly(ckCtx, ptsPx, 9);
        ckCtx.clip();
        const refl = ckCtx.createLinearGradient(ptsPx[0][0], ptsPx[0][1], ptsPx[2][0], ptsPx[2][1]);
        refl.addColorStop(0, 'rgba(255,255,255,0.28)');
        refl.addColorStop(0.32, 'rgba(186,230,253,0.16)');
        refl.addColorStop(0.55, 'rgba(255,255,255,0)');
        refl.addColorStop(1, 'rgba(255,255,255,0)');
        ckCtx.fillStyle = refl;
        ckCtx.fillRect(0, toPy(1.12), ckW, toPy(0.5) - toPy(1.12));
        // Subtle inner upper rim highlight
        ckCtx.strokeStyle = 'rgba(224,242,254,0.35)';
        ckCtx.lineWidth = 2;
        ckCtx.beginPath();
        ckCtx.moveTo(ptsPx[0][0] + 4, ptsPx[0][1] + 4);
        ckCtx.lineTo(ptsPx[1][0] - 4, ptsPx[1][1] + 4);
        ckCtx.stroke();
        ckCtx.restore();

        // Mirror-smooth roughness only on glass panes
        tracePoly(rCtx, ptsPx, 9);
        rCtx.fillStyle = 'rgb(12,12,12)';
        rCtx.fill();
      };

      for (const pane of rightPanesDeg) {
        drawPane(pane);
        drawPane(pane.map(([d, y]) => [-d, y]));
      }

      if (isTurkishA350) {
        // Subtle radome seam ring & crisp tiny pitot markers just ahead of the cockpit
        ckCtx.strokeStyle = 'rgba(148,163,184,0.28)';
        ckCtx.lineWidth = 2;
        ckCtx.beginPath();
        ckCtx.moveTo(toPx(-88), toPy(-0.22));
        ckCtx.quadraticCurveTo(toPx(0), toPy(0.18), toPx(88), toPy(-0.22));
        ckCtx.stroke();
      }
    }

    const noseTex = new THREE.CanvasTexture(ckCanvas);
    noseTex.colorSpace = THREE.SRGBColorSpace;
    noseTex.wrapS = THREE.ClampToEdgeWrapping;
    noseTex.wrapT = THREE.ClampToEdgeWrapping;
    noseTex.anisotropy = Math.min(4, anisotropy);
    disposables.push(noseTex);

    const noseRoughTex = new THREE.CanvasTexture(roughCanvas);
    noseRoughTex.wrapS = THREE.ClampToEdgeWrapping;
    noseRoughTex.wrapT = THREE.ClampToEdgeWrapping;
    noseRoughTex.anisotropy = Math.min(4, anisotropy);
    disposables.push(noseRoughTex);

    const noseMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: noseTex,
        roughness: 1.0,
        roughnessMap: noseRoughTex,
        metalness: isGunship ? 0.25 : 0.14,
        clearcoat: isGunship ? 0.2 : 0.58,
        clearcoatRoughness: 0.08,
      })
    );

    const nose = new THREE.Mesh(noseGeo, noseMat);
    nose.position.set(0, 0, noseZ);
    nose.castShadow = true;
    bodyGroup.add(nose);

    // Seamless sculpted airliner tail cone joining flush with the rear fuselage cylinder (zero step)
    const tailJoinZ = fuseLen * 0.5;
    const tailLen = isTurkishA350 ? 6.5 : 5.9;
    const tailTipTop = isTurkishA350 ? 0.72 : 0.66;
    const tailTipBot = isTurkishA350 ? 0.3 : 0.24;
    const tailTipY = (tailTipTop + tailTipBot) * 0.5;
    const tailSegT = 22;
    const tailSegA = 32;
    const tPos: number[] = [];
    const tIdx: number[] = [];

    for (let it = 0; it <= tailSegT; it++) {
      const t = it / tailSegT;
      const zLocal = t * tailLen;
      const wNorm = Math.max(0.14, Math.pow(Math.max(0, 1 - Math.pow(t, 1.95)), 0.62));
      const rx = fuseRadius * wNorm;
      const topEase = Math.pow(t, 1.35);
      const botEase = Math.pow(t, 1.15);
      const topY = THREE.MathUtils.lerp(fuseRadius, tailTipTop, topEase);
      const botY = THREE.MathUtils.lerp(-fuseRadius, tailTipBot, botEase);
      const cy = (topY + botY) * 0.5;
      const ry = Math.max(0.18, (topY - botY) * 0.5);
      for (let ia = 0; ia <= tailSegA; ia++) {
        const a = (ia / tailSegA) * Math.PI * 2;
        tPos.push(rx * Math.sin(a), cy + ry * Math.cos(a), zLocal);
      }
    }

    const tRow = tailSegA + 1;
    for (let it = 0; it < tailSegT; it++) {
      for (let ia = 0; ia < tailSegA; ia++) {
        const i0 = it * tRow + ia;
        const i1 = i0 + 1;
        const i2 = i0 + tRow;
        const i3 = i2 + 1;
        tIdx.push(i0, i2, i1, i1, i2, i3);
      }
    }

    const tailGeo = track(new THREE.BufferGeometry());
    tailGeo.setAttribute('position', new THREE.Float32BufferAttribute(tPos, 3));
    tailGeo.setIndex(tIdx);
    tailGeo.computeVertexNormals();

    const tailCone = new THREE.Mesh(tailGeo, whiteMat);
    tailCone.position.set(0, 0, tailJoinZ);
    tailCone.castShadow = true;
    bodyGroup.add(tailCone);

    // Metallic APU exhaust cone tucked cleanly into the tail tip
    const apuNozzle = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.16, 0.24, 0.58, 16)).rotateX(Math.PI / 2),
      darkMetalMat
    );
    apuNozzle.position.set(0, tailTipY, tailJoinZ + tailLen + 0.14);
    bodyGroup.add(apuNozzle);
    const apuHole = new THREE.Mesh(
      track(new THREE.CircleGeometry(0.13, 14)),
      track(new THREE.MeshBasicMaterial({ color: 0x05070c }))
    );
    apuHole.position.set(0, tailTipY, tailJoinZ + tailLen + 0.44);
    bodyGroup.add(apuHole);

    const wingSpan = isTurkishA350 ? 14.6 : 13.2;
    const wingSweep = isGunship ? 1.8 : isTurkishA350 ? 5.9 : 5.2;
    const wingShape = makeWingShape(wingSpan, isTurkishA350 ? 5.4 : 4.9, 1.35, wingSweep);
    const wingGeo = track(new THREE.ExtrudeGeometry(wingShape, { depth: 0.32, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.1, bevelSegments: 2 }));
    wingGeo.rotateX(Math.PI / 2);
    const rWing = new THREE.Mesh(wingGeo, wingMat);
    rWing.position.set(1.15, isGunship ? 1.25 : -0.45, -0.5);
    rWing.rotation.z = isGunship ? 0 : isTurkishA350 ? 0.08 : 0.06;
    rWing.castShadow = true;
    bodyGroup.add(rWing);

    const lWing = rWing.clone();
    lWing.scale.x = -1;
    lWing.position.x = -1.15;
    lWing.rotation.z = isGunship ? 0 : isTurkishA350 ? -0.08 : -0.06;
    bodyGroup.add(lWing);

    if (isGunship) {
      for (const gz of [-2.2, 0.6, 3.2]) {
        const gun = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.18, 2.2, 8).rotateZ(Math.PI / 2)), darkMetalMat);
        gun.position.set(-2.35, -0.35, gz);
        bodyGroup.add(gun);
      }
      const radome = new THREE.Mesh(track(new THREE.SphereGeometry(0.68, 12, 10)), accentMat);
      radome.position.set(0, -1.75, -5.2);
      bodyGroup.add(radome);
    } else if (isTurkishA350) {
      // Airbus A350 blended scimitar winglets: completely crimson red with the wild goose logo on both faces
      const wlLogoMat = turkishLogoTex
        ? track(new THREE.MeshBasicMaterial({ map: turkishLogoTex, transparent: true, depthWrite: false, side: THREE.DoubleSide }))
        : null;
      const wlLogoGeo = track(new THREE.PlaneGeometry(0.92, 0.92));
      for (const side of [-1, 1]) {
        const lowerBend = new THREE.Mesh(track(new THREE.BoxGeometry(0.2, 1.45, 1.38)), accentMat);
        lowerBend.position.set(side * 15.85, 1.3, 5.25);
        lowerBend.rotation.z = side * -0.42;
        lowerBend.rotation.x = 0.2;
        bodyGroup.add(lowerBend);

        const upperGroup = new THREE.Group();
        upperGroup.position.set(side * 16.38, 2.78, 5.75);
        upperGroup.rotation.z = side * -0.18;
        upperGroup.rotation.x = 0.28;

        const upperTip = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 1.95, 1.04)), accentMat);
        upperGroup.add(upperTip);

        if (wlLogoMat) {
          // Wild goose emblem on BOTH outer and inner faces of the red winglet blade
          for (const face of [-1, 1]) {
            const wLogo = new THREE.Mesh(wlLogoGeo, wlLogoMat);
            wLogo.position.set(face * 0.1, 0.05, 0);
            wLogo.rotation.y = face * (Math.PI / 2);
            wLogo.scale.x = face === -1 ? -1 : 1;
            upperGroup.add(wLogo);
          }
        }
        bodyGroup.add(upperGroup);
      }
    } else {
      for (const side of [-1, 1]) {
        const winglet = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 2.1, 1.2)), accentMat);
        winglet.position.set(side * 14.3, 1.18, 4.8);
        winglet.rotation.z = side * -0.18;
        bodyGroup.add(winglet);
      }
    }

    const engOffsets = isGunship ? [-9.2, -5.2, 5.2, 9.2] : isTurkishA350 ? [-5.5, 5.5] : [-5.2, 5.2];
    if (isGunship) {
      for (const ex of engOffsets) {
        const eng = new THREE.Group();
        const cowl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.6, 0.65, 3.2, 18)).rotateX(Math.PI / 2), whiteMat);
        eng.add(cowl);
        const lip = new THREE.Mesh(track(new THREE.TorusGeometry(0.58, 0.09, 8, 18)), chromeMat);
        lip.position.z = -1.56;
        eng.add(lip);
        const pylon = new THREE.Mesh(track(new THREE.BoxGeometry(0.34, 1.1, 2.3)), wingMat);
        pylon.position.set(0, 0.52, 0.35);
        eng.add(pylon);
        const fan = new THREE.Group();
        fan.position.z = -1.35;
        for (let b = 0; b < 6; b++) {
          const blade = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 0.14, 0.06)), darkMetalMat);
          blade.rotation.z = (b / 6) * Math.PI;
          fan.add(blade);
        }
        eng.add(fan);
        fanGroups.push(fan);
        eng.position.set(ex, 0.55, -1.6);
        bodyGroup.add(eng);
      }
    } else {
      // Sculpted high-bypass turbofans (Trent XWB on Turkish Voyager / LEAP-1B on Horizon 737)
      const engLen = isTurkishA350 ? 4.35 : 3.72;
      const halfL = engLen * 0.5;
      const rIntake = isTurkishA350 ? 1.12 : 0.94;
      const rMax = isTurkishA350 ? 1.26 : 1.07;
      const rExit = isTurkishA350 ? 0.94 : 0.8;

      const intakeMat = track(new THREE.MeshStandardMaterial({ color: 0x161b24, roughness: 0.82, metalness: 0.25, side: THREE.DoubleSide }));
      const coreNozzleMat = track(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.32, metalness: 0.82 }));
      const bladeMat = track(new THREE.MeshStandardMaterial({ color: 0x222938, roughness: 0.28, metalness: 0.72 }));

      // Iconic white spiral decal on the glossy black conical spinner hub
      const spinCanvas = document.createElement('canvas');
      spinCanvas.width = 256;
      spinCanvas.height = 256;
      const sCtx = spinCanvas.getContext('2d');
      if (sCtx) {
        sCtx.fillStyle = '#0d1117';
        sCtx.fillRect(0, 0, 256, 256);
        sCtx.strokeStyle = '#f8fafc';
        sCtx.lineWidth = 22;
        sCtx.lineCap = 'round';
        sCtx.beginPath();
        for (let i = 0; i <= 48; i++) {
          const frac = i / 48;
          const ang = frac * Math.PI * 2.5;
          const rad = 12 + frac * 98;
          const px = 128 + Math.cos(ang) * rad;
          const py = 128 + Math.sin(ang) * rad;
          if (i === 0) sCtx.moveTo(px, py);
          else sCtx.lineTo(px, py);
        }
        sCtx.stroke();
      }
      const spinTex = new THREE.CanvasTexture(spinCanvas);
      spinTex.colorSpace = THREE.SRGBColorSpace;
      spinTex.anisotropy = Math.min(4, anisotropy);
      disposables.push(spinTex);
      const spinnerMat = track(new THREE.MeshStandardMaterial({ map: spinTex, roughness: 0.22, metalness: 0.35 }));

      // Outer contoured nacelle cowl (smooth barrel tapering aft)
      const cowlPts = [
        new THREE.Vector2(rIntake * 1.01, -halfL + 0.14),
        new THREE.Vector2(rMax * 0.96, -halfL + 0.32),
        new THREE.Vector2(rMax, -halfL * 0.38),
        new THREE.Vector2(rMax * 0.99, halfL * 0.18),
        new THREE.Vector2(rMax * 0.91, halfL * 0.62),
        new THREE.Vector2(rExit, halfL),
      ];
      const cowlGeo = track(new THREE.LatheGeometry(cowlPts, 32)).rotateX(Math.PI / 2);

      // Brushed titanium rounded leading-edge intake lip
      const lipPts = [
        new THREE.Vector2(rIntake * 0.87, -halfL + 0.22),
        new THREE.Vector2(rIntake * 0.91, -halfL + 0.04),
        new THREE.Vector2(rIntake * 0.965, -halfL - 0.025),
        new THREE.Vector2(rIntake * 1.022, -halfL + 0.035),
        new THREE.Vector2(rIntake * 1.038, -halfL + 0.22),
      ];
      const lipGeo = track(new THREE.LatheGeometry(lipPts, 32)).rotateX(Math.PI / 2);

      // Deep dark acoustic intake barrel & bulkhead behind fan blades
      const throatLen = engLen * 0.44;
      const throatGeo = track(new THREE.CylinderGeometry(rIntake * 0.88, rIntake * 0.86, throatLen, 28, 1, true)).rotateX(Math.PI / 2);
      const bulkheadGeo = track(new THREE.CircleGeometry(rIntake * 0.88, 28));

      // Subtle thrust-reverser seam ring around the mid-aft cowl
      const seamGeo = track(new THREE.TorusGeometry(rMax * 0.985, 0.024, 6, 32));

      // Optional Horizon 737 navy nacelle livery band (Turkish Voyager stays crisp clean white)
      const bandGeo = !isTurkishA350
        ? track(new THREE.CylinderGeometry(rMax * 1.006, rMax * 1.002, 0.46, 32, 1, true)).rotateX(Math.PI / 2)
        : null;

      // Tapered rear metallic core exhaust nozzle & pointed exhaust plug cone
      const coreLen = isTurkishA350 ? 1.08 : 0.94;
      const coreGeo = track(new THREE.CylinderGeometry(rExit * 0.68, rExit * 0.5, coreLen, 28)).rotateX(Math.PI / 2);
      const coreDarkGeo = track(new THREE.CircleGeometry(rExit * 0.44, 24));
      const plugLen = isTurkishA350 ? 1.02 : 0.88;
      const plugGeo = track(new THREE.ConeGeometry(rExit * 0.28, plugLen, 22)).rotateX(Math.PI / 2);

      // Scalloped acoustic chevron teeth around the fan cowl exit
      const chevCount = 12;
      const chevGeo = track(new THREE.ConeGeometry(isTurkishA350 ? 0.22 : 0.19, isTurkishA350 ? 0.34 : 0.29, 4)).rotateX(Math.PI / 2);

      // Swept sculpted airfoil pylon tying the nacelle cleanly up into the wing
      const pylonShape = new THREE.Shape();
      pylonShape.moveTo(-halfL * 0.55, 0.65);
      pylonShape.lineTo(-halfL * 0.38, 1.48);
      pylonShape.quadraticCurveTo(0.2, 1.85, halfL * 0.95, 1.68);
      pylonShape.lineTo(halfL * 0.85, 0.62);
      pylonShape.closePath();
      const pylonGeo = track(
        new THREE.ExtrudeGeometry(pylonShape, { depth: isTurkishA350 ? 0.3 : 0.26, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2 })
      );
      pylonGeo.center();
      pylonGeo.rotateY(Math.PI / 2);

      // Single wide-chord twisted fan blade geometry shared by all 18 blades
      const bladeCount = 18;
      const bladeLen = rIntake * 0.72;
      const bladeGeo = track(new THREE.BoxGeometry(isTurkishA350 ? 0.22 : 0.19, bladeLen, 0.036));
      bladeGeo.translate(0, bladeLen * 0.5 + rIntake * 0.19, 0);
      const spinnerGeo = track(new THREE.ConeGeometry(rIntake * 0.25, isTurkishA350 ? 0.68 : 0.58, 22)).rotateX(-Math.PI / 2);

      for (const ex of engOffsets) {
        const eng = new THREE.Group();

        const cowl = new THREE.Mesh(cowlGeo, whiteMat);
        cowl.castShadow = true;
        eng.add(cowl);

        const lip = new THREE.Mesh(lipGeo, chromeMat);
        eng.add(lip);

        const throat = new THREE.Mesh(throatGeo, intakeMat);
        throat.position.z = -halfL + throatLen * 0.5 + 0.12;
        eng.add(throat);

        const bulkhead = new THREE.Mesh(bulkheadGeo, intakeMat);
        bulkhead.position.z = -halfL + throatLen;
        eng.add(bulkhead);

        const seam = new THREE.Mesh(seamGeo, darkMetalMat);
        seam.position.z = halfL * 0.22;
        eng.add(seam);

        if (bandGeo) {
          const band = new THREE.Mesh(bandGeo, tailMat);
          band.position.z = -halfL * 0.28;
          eng.add(band);
        }

        // Rear metallic core exhaust + deep exhaust aperture + center plug
        const core = new THREE.Mesh(coreGeo, coreNozzleMat);
        core.position.z = halfL + coreLen * 0.38;
        eng.add(core);

        const coreDark = new THREE.Mesh(coreDarkGeo, intakeMat);
        coreDark.position.z = halfL + coreLen * 0.89;
        eng.add(coreDark);

        const plug = new THREE.Mesh(plugGeo, coreNozzleMat);
        plug.position.z = halfL + coreLen * 0.88 + plugLen * 0.36;
        eng.add(plug);

        // Acoustic chevrons around exit rim
        for (let c = 0; c < chevCount; c++) {
          const ang = (c / chevCount) * Math.PI * 2;
          const tooth = new THREE.Mesh(chevGeo, whiteMat);
          tooth.position.set(Math.cos(ang) * (rExit - 0.03), Math.sin(ang) * (rExit - 0.03), halfL + 0.11);
          tooth.rotation.z = ang;
          tooth.scale.set(0.32, 1.0, 1.0);
          eng.add(tooth);
        }

        // Sleek tapered wing pylon
        const pylon = new THREE.Mesh(pylonGeo, wingMat);
        pylon.position.set(0, isTurkishA350 ? 1.24 : 1.12, 0.38);
        eng.add(pylon);

        // Spinning 18-blade wide-chord fan assembly + spiral spinner cone
        const fan = new THREE.Group();
        fan.position.z = -halfL + 0.62;
        for (let b = 0; b < bladeCount; b++) {
          const bHolder = new THREE.Group();
          bHolder.rotation.z = (b / bladeCount) * Math.PI * 2;
          const blade = new THREE.Mesh(bladeGeo, bladeMat);
          blade.rotation.y = 0.42;
          bHolder.add(blade);
          fan.add(bHolder);
        }
        const spinner = new THREE.Mesh(spinnerGeo, spinnerMat);
        spinner.position.z = -0.18;
        fan.add(spinner);
        eng.add(fan);
        fanGroups.push(fan);

        eng.position.set(ex, isTurkishA350 ? -1.62 : -1.52, isTurkishA350 ? -1.15 : -0.95);
        bodyGroup.add(eng);
      }
    }

    flapLeft = new THREE.Mesh(track(new THREE.BoxGeometry(4.8, 0.16, 0.72)), isTurkishA350 ? wingMat : accentMat);
    flapLeft.position.set(-4.3, isGunship ? 1.15 : -0.45, 2.45);
    flapRight = flapLeft.clone();
    flapRight.position.x = 4.3;
    aileronLeft = new THREE.Mesh(track(new THREE.BoxGeometry(3.4, 0.14, 0.6)), whiteMat);
    aileronLeft.position.set(isTurkishA350 ? -11.4 : -10.5, isGunship ? 1.15 : 0.12, isGunship ? 1.8 : 4.4);
    aileronRight = aileronLeft.clone();
    aileronRight.position.x = isTurkishA350 ? 11.4 : 10.5;
    bodyGroup.add(flapLeft, flapRight, aileronLeft, aileronRight);

    const hShape = makeWingShape(isTurkishA350 ? 5.9 : 5.4, 2.6, 0.9, 2.4);
    const hGeo = track(new THREE.ExtrudeGeometry(hShape, { depth: 0.18, bevelEnabled: false }));
    hGeo.rotateX(Math.PI / 2);
    const rh = new THREE.Mesh(hGeo, wingMat);
    rh.position.set(0.65, 0.35, -0.8);
    const lh = rh.clone();
    lh.scale.x = -1;
    lh.position.x = -0.65;
    elevator = new THREE.Group();
    elevator.position.set(0, 0.35, isTurkishA350 ? 12.1 : 11.4);
    elevator.add(rh, lh);
    bodyGroup.add(elevator);

    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(isTurkishA350 ? 6.1 : 5.6, 0);
    finShape.lineTo(isTurkishA350 ? 2.5 : 2.4, isTurkishA350 ? 5.85 : 5.2);
    finShape.lineTo(0.85, isTurkishA350 ? 5.85 : 5.2);
    finShape.closePath();
    const finGeo = track(new THREE.ExtrudeGeometry(finShape, { depth: 0.32, bevelEnabled: false }));
    finGeo.rotateY(Math.PI / 2);
    const finZ = isTurkishA350 ? 14.3 : 13.5;
    const fin = new THREE.Mesh(finGeo, tailMat);
    fin.position.set(-0.16, 1.05, finZ);
    fin.castShadow = true;
    bodyGroup.add(fin);

    if (isTurkishA350 && turkishLogoTex) {
      // Wild goose emblem on both sides of the crimson vertical tail fin (soaring forward on both sides)
      const logoMat = track(new THREE.MeshBasicMaterial({ map: turkishLogoTex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      const logoGeo = track(new THREE.PlaneGeometry(3.65, 3.65));
      for (const side of [-1, 1]) {
        const logo = new THREE.Mesh(logoGeo, logoMat);
        logo.position.set(side * 0.19, 3.55, finZ - 2.35);
        logo.rotation.y = side * (Math.PI / 2);
        logo.scale.x = side === -1 ? -1 : 1;
        bodyGroup.add(logo);
      }
    }

    rudder = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, isTurkishA350 ? 4.8 : 4.2, 0.9)), isTurkishA350 ? tailMat : accentMat);
    rudder.position.set(0, isTurkishA350 ? 3.85 : 3.6, isTurkishA350 ? 14.6 : 13.8);
    bodyGroup.add(rudder);

    const nLeg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.14, 2.1, 8)), chromeMat);
    nLeg.position.set(0, -1.75, -7.8);
    const nWheel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.45, 0.45, 0.65, 14)).rotateZ(Math.PI / 2), rubberMat);
    nWheel.position.set(0, -2.55, -7.8);
    gearGroup.add(nLeg, nWheel);
    for (const side of [-1, 1]) {
      const mLeg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.18, 2.15, 8)), chromeMat);
      mLeg.position.set(side * 2.55, -1.75, 1.2);
      const mWheel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.62, 0.62, 0.95, 14)).rotateZ(Math.PI / 2), rubberMat);
      mWheel.position.set(side * 2.55, -2.5, 1.2);
      gearGroup.add(mLeg, mWheel);
    }

    addNavLights(14.35, isGunship ? 1.25 : 1.95, isGunship ? 1.8 : 4.8);
  }

  let gearAnim = 1;
  const updateVisuals: AircraftRig['updateVisuals'] = ({
    dt,
    elapsed,
    throttle,
    pitchInput,
    rollInput,
    yawInput,
    flaps,
    gearDown,
    airspeedKts,
    isNight,
    isCockpitCam,
  }) => {
    bodyGroup.visible = !isCockpitCam || id === 'skyhawk';

    if (propGroup) {
      propGroup.rotation.z += dt * (8 + throttle * 46 + airspeedKts * 0.12);
    }
    if (propDisc) {
      const mat = propDisc.material as THREE.MeshBasicMaterial;
      mat.opacity = THREE.MathUtils.clamp(throttle * 0.35 + (airspeedKts > 20 ? 0.12 : 0), 0, 0.42);
    }
    for (let i = 0; i < fanGroups.length; i++) {
      fanGroups[i].rotation.z += dt * (6 + throttle * 42);
    }

    const updateBurner = (mesh: THREE.Mesh | undefined) => {
      if (!mesh) return;
      const ab = THREE.MathUtils.clamp((throttle - 0.35) / 0.65, 0, 1);
      mesh.visible = ab > 0.02;
      const flicker = 0.88 + Math.sin(elapsed * 58) * 0.14;
      mesh.scale.set(0.75 + ab * 0.35, 0.75 + ab * 0.35, (0.25 + ab * 1.15) * flicker);
      const abMat = mesh.material as THREE.MeshBasicMaterial;
      abMat.opacity = 0.25 + ab * 0.68;
      if (v !== 'apex_valkyrie' && v !== 'sr72_darkstar' && v !== 'b2_spirit') {
        abMat.color.setHex(ab > 0.72 ? 0x60a5fa : 0xffa042);
      }
    };
    updateBurner(afterburnerMesh);
    for (const extra of extraAfterburners) updateBurner(extra);

    const damp = 1 - Math.exp(-12 * dt);
    aileronLeft.rotation.x = THREE.MathUtils.lerp(aileronLeft.rotation.x, rollInput * 0.42, damp);
    aileronRight.rotation.x = THREE.MathUtils.lerp(aileronRight.rotation.x, -rollInput * 0.42, damp);
    elevator.rotation.x = THREE.MathUtils.lerp(elevator.rotation.x, pitchInput * 0.38, damp);
    rudder.rotation.y = THREE.MathUtils.lerp(rudder.rotation.y, yawInput * 0.42, damp);

    const flapTarget = flaps * 0.28;
    flapLeft.rotation.x = THREE.MathUtils.lerp(flapLeft.rotation.x, flapTarget, 1 - Math.exp(-4 * dt));
    flapRight.rotation.x = THREE.MathUtils.lerp(flapRight.rotation.x, flapTarget, 1 - Math.exp(-4 * dt));

    if (id !== 'skyhawk' || v === 'a10_warthog') {
      gearAnim = THREE.MathUtils.lerp(gearAnim, gearDown ? 1 : 0, 1 - Math.exp(-3.5 * dt));
      gearGroup.scale.set(1, Math.max(0.01, gearAnim), 1);
      gearGroup.visible = gearAnim > 0.08;
    }

    const phase = elapsed % 1.45;
    const flash = phase < 0.06 || (phase > 0.14 && phase < 0.2);
    for (let i = 0; i < strobeSprites.length; i++) {
      const mat = strobeSprites[i].material as THREE.SpriteMaterial;
      mat.opacity = flash ? (isNight ? 0.98 : 0.72) : 0;
    }
  };

  const setAccentColor = (hex: number) => {
    if (liveryMat) liveryMat.color.setHex(hex);
  };

  const dispose = () => {
    for (const d of disposables) d.dispose();
  };

  return {
    root,
    bodyGroup,
    propGroup,
    propDisc,
    fanGroups,
    aileronLeft,
    aileronRight,
    elevator,
    rudder,
    flapLeft,
    flapRight,
    gearGroup,
    afterburnerMesh,
    strobeSprites,
    updateVisuals,
    setAccentColor,
    dispose,
  };
}
