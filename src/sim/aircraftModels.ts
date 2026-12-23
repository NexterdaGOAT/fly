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
    // Horizon 737 airliner OR AC-130 Spectre heavy gunship
    const isGunship = v === 'ac130_spectre';
    const hullMat = track(
      new THREE.MeshPhysicalMaterial({
        color: style.hullHex,
        roughness: isGunship ? 0.66 : 0.24,
        metalness: isGunship ? 0.32 : 0.14,
        clearcoat: isGunship ? 0.2 : 0.85,
        clearcoatRoughness: 0.12,
      })
    );
    const whiteMat = hullMat;
    const wingMat = track(new THREE.MeshStandardMaterial({ color: isGunship ? style.secondaryHex : 0xcbd5e1, roughness: 0.42, metalness: 0.34 }));
    const tailMat = track(new THREE.MeshPhysicalMaterial({ color: style.secondaryHex, roughness: 0.32, metalness: 0.25, clearcoat: 0.6 }));
    const accentMat = track(new THREE.MeshStandardMaterial({ color: style.liveryHex, roughness: 0.32, metalness: 0.35 }));
    liveryMat = accentMat;
    const glassMat = track(new THREE.MeshPhysicalMaterial({ color: style.canopyHex, roughness: 0.06, metalness: 0.35, clearcoat: 1.0 }));

    // Fuselage aligned straight front-to-back along Z (NO rotateY!)
    const fuse = new THREE.Mesh(track(new THREE.CylinderGeometry(1.65, 1.65, 18.2, 22)).rotateX(Math.PI / 2), hullMat);
    fuse.castShadow = true;
    bodyGroup.add(fuse);

    // Side cheatline stripes & upright cabin windows on airliner (or dark belly band on gunship)
    if (!isGunship) {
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

    const nose = new THREE.Mesh(track(new THREE.SphereGeometry(1.65, 18, 14)), whiteMat);
    nose.scale.set(1, 0.94, 2.15);
    nose.position.set(0, -0.05, -9.1);
    bodyGroup.add(nose);

    const cockpitWin = new THREE.Mesh(track(new THREE.BoxGeometry(2.0, 0.65, 1.15)), glassMat);
    cockpitWin.position.set(0, 0.72, -9.55);
    cockpitWin.rotation.x = 0.38;
    bodyGroup.add(cockpitWin);

    const tailCone = new THREE.Mesh(track(new THREE.ConeGeometry(1.65, 6.2, 18)).rotateX(Math.PI / 2), whiteMat);
    tailCone.position.set(0, 0.22, 12.2);
    bodyGroup.add(tailCone);

    const wingShape = makeWingShape(13.2, 4.9, 1.4, isGunship ? 1.8 : 5.2);
    const wingGeo = track(new THREE.ExtrudeGeometry(wingShape, { depth: 0.32, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.1, bevelSegments: 2 }));
    wingGeo.rotateX(Math.PI / 2);
    const rWing = new THREE.Mesh(wingGeo, wingMat);
    rWing.position.set(1.1, isGunship ? 1.25 : -0.45, -0.5);
    rWing.rotation.z = isGunship ? 0 : 0.06;
    rWing.castShadow = true;
    bodyGroup.add(rWing);

    const lWing = rWing.clone();
    lWing.scale.x = -1;
    lWing.position.x = -1.1;
    lWing.rotation.z = isGunship ? 0 : -0.06;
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
    } else {
      for (const side of [-1, 1]) {
        const winglet = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 2.1, 1.2)), accentMat);
        winglet.position.set(side * 14.3, 1.18, 4.8);
        winglet.rotation.z = side * -0.18;
        bodyGroup.add(winglet);
      }
    }

    const engOffsets = isGunship ? [-9.2, -5.2, 5.2, 9.2] : [-5.2, 5.2];
    for (const ex of engOffsets) {
      const eng = new THREE.Group();
      // Wide intake faces forward (-Z), narrower exhaust faces rear (+Z)
      const cowl = new THREE.Mesh(track(new THREE.CylinderGeometry(isGunship ? 0.6 : 0.96, isGunship ? 0.65 : 1.08, isGunship ? 3.2 : 3.6, 16)).rotateX(Math.PI / 2), whiteMat);
      eng.add(cowl);
      const lip = new THREE.Mesh(track(new THREE.TorusGeometry(isGunship ? 0.62 : 1.04, 0.1, 8, 16)), chromeMat);
      lip.position.z = isGunship ? -1.58 : -1.78;
      eng.add(lip);
      const pylon = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 1.05, 2.2)), wingMat);
      pylon.position.set(0, isGunship ? 0.52 : 0.95, 0.35);
      eng.add(pylon);
      const fan = new THREE.Group();
      fan.position.z = isGunship ? -1.35 : -1.52;
      for (let b = 0; b < 6; b++) {
        const blade = new THREE.Mesh(track(new THREE.BoxGeometry(isGunship ? 1.1 : 1.85, 0.14, 0.06)), darkMetalMat);
        blade.rotation.z = (b / 6) * Math.PI;
        fan.add(blade);
      }
      eng.add(fan);
      fanGroups.push(fan);
      eng.position.set(ex, isGunship ? 0.55 : -1.55, isGunship ? -1.6 : -0.8);
      bodyGroup.add(eng);
    }

    flapLeft = new THREE.Mesh(track(new THREE.BoxGeometry(4.6, 0.16, 0.72)), accentMat);
    flapLeft.position.set(-4.2, isGunship ? 1.15 : -0.45, 2.35);
    flapRight = flapLeft.clone();
    flapRight.position.x = 4.2;
    aileronLeft = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 0.14, 0.6)), whiteMat);
    aileronLeft.position.set(-10.5, isGunship ? 1.15 : 0.05, isGunship ? 1.8 : 4.1);
    aileronRight = aileronLeft.clone();
    aileronRight.position.x = 10.5;
    bodyGroup.add(flapLeft, flapRight, aileronLeft, aileronRight);

    const hShape = makeWingShape(5.4, 2.5, 0.9, 2.2);
    const hGeo = track(new THREE.ExtrudeGeometry(hShape, { depth: 0.18, bevelEnabled: false }));
    hGeo.rotateX(Math.PI / 2);
    const rh = new THREE.Mesh(hGeo, wingMat);
    rh.position.set(0.6, 0.35, -0.8);
    const lh = rh.clone();
    lh.scale.x = -1;
    lh.position.x = -0.6;
    elevator = new THREE.Group();
    elevator.position.set(0, 0.35, 11.4);
    elevator.add(rh, lh);
    bodyGroup.add(elevator);

    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(5.6, 0);
    finShape.lineTo(2.4, 5.2);
    finShape.lineTo(0.8, 5.2);
    finShape.closePath();
    const finGeo = track(new THREE.ExtrudeGeometry(finShape, { depth: 0.32, bevelEnabled: false }));
    finGeo.rotateY(Math.PI / 2);
    const fin = new THREE.Mesh(finGeo, tailMat);
    fin.position.set(-0.16, 1.05, 13.5);
    fin.castShadow = true;
    bodyGroup.add(fin);
    rudder = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 4.2, 0.9)), accentMat);
    rudder.position.set(0, 3.6, 13.8);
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
