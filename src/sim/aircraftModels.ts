import * as THREE from 'three';
import type { AircraftId } from './types';
import { createAirlinerHullTexture, createGlowSpriteTexture } from './textures';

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

export function buildAircraftModel(id: AircraftId, anisotropy: number): AircraftRig {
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
  const darkMetalMat = track(new THREE.MeshStandardMaterial({ color: 0x2a313b, roughness: 0.42, metalness: 0.78 }));

  // Helper to attach red/green nav lights + white strobes at wingtips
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

  if (id === 'skyhawk') {
    // High-wing touring propeller plane (Cessna 172 style)
    const hullMat = track(
      new THREE.MeshPhysicalMaterial({ color: 0xf4f6f8, roughness: 0.28, metalness: 0.12, clearcoat: 0.75, clearcoatRoughness: 0.15 })
    );
    const navyMat = track(new THREE.MeshPhysicalMaterial({ color: 0x102a4c, roughness: 0.32, metalness: 0.18, clearcoat: 0.6 }));
    const goldMat = track(new THREE.MeshStandardMaterial({ color: 0xdca12a, roughness: 0.35, metalness: 0.55 }));
    liveryMat = goldMat;
    const glassMat = track(
      new THREE.MeshPhysicalMaterial({ color: 0x1a334e, roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.52, clearcoat: 1.0 })
    );

    // Main cabin fuselage
    const cabin = new THREE.Mesh(track(new THREE.BoxGeometry(1.42, 1.38, 3.1)), hullMat);
    cabin.position.set(0, 0.35, -0.35);
    cabin.castShadow = true;
    bodyGroup.add(cabin);

    // Rounded engine cowling nose
    const nose = new THREE.Mesh(track(new THREE.BoxGeometry(1.24, 0.92, 1.7)), hullMat);
    nose.position.set(0, 0.1, -2.55);
    nose.castShadow = true;
    bodyGroup.add(nose);

    const cowlLip = new THREE.Mesh(track(new THREE.CylinderGeometry(0.45, 0.58, 0.35, 14)), navyMat);
    cowlLip.rotation.x = Math.PI / 2;
    cowlLip.position.set(0, 0.08, -3.45);
    bodyGroup.add(cowlLip);

    // Tapered rear tail boom
    const tailBoom = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.68, 4.3, 12)), hullMat);
    tailBoom.rotation.x = Math.PI / 2;
    tailBoom.position.set(0, 0.28, 3.1);
    tailBoom.castShadow = true;
    bodyGroup.add(tailBoom);

    // Racing cheatline stripe along fuselage
    const stripe = new THREE.Mesh(track(new THREE.BoxGeometry(1.46, 0.14, 5.4)), goldMat);
    stripe.position.set(0, 0.18, 0.3);
    bodyGroup.add(stripe);
    const stripe2 = new THREE.Mesh(track(new THREE.BoxGeometry(1.46, 0.24, 5.6)), navyMat);
    stripe2.position.set(0, -0.02, 0.25);
    bodyGroup.add(stripe2);

    // Windshield & side windows
    const windshield = new THREE.Mesh(track(new THREE.BoxGeometry(1.36, 0.72, 1.05)), glassMat);
    windshield.position.set(0, 0.72, -1.65);
    windshield.rotation.x = 0.58;
    bodyGroup.add(windshield);

    const rearWindow = new THREE.Mesh(track(new THREE.BoxGeometry(1.44, 0.48, 1.85)), glassMat);
    rearWindow.position.set(0, 0.68, -0.1);
    bodyGroup.add(rearWindow);

    // High wing
    const wingGeo = track(new THREE.BoxGeometry(11.4, 0.18, 1.75));
    const wing = new THREE.Mesh(wingGeo, hullMat);
    wing.position.set(0, 1.12, -0.5);
    wing.castShadow = true;
    bodyGroup.add(wing);

    const wingTipL = new THREE.Mesh(track(new THREE.BoxGeometry(0.7, 0.14, 1.62)), navyMat);
    wingTipL.position.set(-5.95, 1.12, -0.45);
    const wingTipR = wingTipL.clone();
    wingTipR.position.x = 5.95;
    bodyGroup.add(wingTipL, wingTipR);

    // Diagonal wing struts
    const strutGeo = track(new THREE.CylinderGeometry(0.04, 0.04, 3.25, 6));
    for (const side of [-1, 1]) {
      const strut = new THREE.Mesh(strutGeo, chromeMat);
      strut.position.set(side * 1.95, 0.42, -0.45);
      strut.rotation.z = side * -1.04;
      bodyGroup.add(strut);
    }

    // Animated flaps & ailerons
    const flapGeo = track(new THREE.BoxGeometry(1.9, 0.08, 0.42));
    flapLeft = new THREE.Mesh(flapGeo, navyMat);
    flapLeft.position.set(-1.95, 1.07, 0.5);
    flapRight = new THREE.Mesh(flapGeo, navyMat);
    flapRight.position.set(1.95, 1.07, 0.5);
    bodyGroup.add(flapLeft, flapRight);

    const ailGeo = track(new THREE.BoxGeometry(2.0, 0.08, 0.38));
    aileronLeft = new THREE.Mesh(ailGeo, goldMat);
    aileronLeft.position.set(-4.35, 1.08, 0.48);
    aileronRight = new THREE.Mesh(ailGeo, goldMat);
    aileronRight.position.set(4.35, 1.08, 0.48);
    bodyGroup.add(aileronLeft, aileronRight);

    // Horizontal stabilizer + animated elevator
    const hStab = new THREE.Mesh(track(new THREE.BoxGeometry(3.8, 0.12, 1.05)), hullMat);
    hStab.position.set(0, 0.38, 4.9);
    hStab.castShadow = true;
    bodyGroup.add(hStab);
    elevator = new THREE.Mesh(track(new THREE.BoxGeometry(3.6, 0.08, 0.38)), goldMat);
    elevator.position.set(0, 0.38, 5.5);
    bodyGroup.add(elevator);

    // Swept vertical tail fin + rudder
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(1.75, 0);
    finShape.lineTo(1.25, 1.85);
    finShape.lineTo(0.65, 1.85);
    finShape.closePath();
    const finGeo = track(new THREE.ExtrudeGeometry(finShape, { depth: 0.14, bevelEnabled: false }));
    finGeo.rotateY(Math.PI / 2);
    const fin = new THREE.Mesh(finGeo, navyMat);
    fin.position.set(-0.07, 0.35, 5.25);
    fin.castShadow = true;
    bodyGroup.add(fin);

    rudder = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 1.65, 0.42)), goldMat);
    rudder.position.set(0, 1.25, 5.45);
    bodyGroup.add(rudder);

    // Spinning propeller + spinner cone + translucent motion disc
    propGroup = new THREE.Group();
    propGroup.position.set(0, 0.08, -3.72);
    const spinner = new THREE.Mesh(track(new THREE.ConeGeometry(0.24, 0.56, 12)), chromeMat);
    spinner.rotation.x = -Math.PI / 2;
    spinner.position.z = -0.18;
    propGroup.add(spinner);

    const bladeGeo = track(new THREE.BoxGeometry(2.15, 0.18, 0.05));
    const blade = new THREE.Mesh(bladeGeo, darkMetalMat);
    blade.position.z = -0.02;
    propGroup.add(blade);
    const tipL = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.18, 0.06)), goldMat);
    tipL.position.set(-1.02, 0, -0.02);
    const tipR = tipL.clone();
    tipR.position.x = 1.02;
    propGroup.add(tipL, tipR);
    bodyGroup.add(propGroup);

    propDisc = new THREE.Mesh(
      track(new THREE.CircleGeometry(1.12, 24)),
      track(new THREE.MeshBasicMaterial({ color: 0xdbe4ee, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false }))
    );
    propDisc.position.set(0, 0.08, -3.75);
    bodyGroup.add(propDisc);

    // Fixed tricycle landing gear with wheel pants
    const legGeo = track(new THREE.CylinderGeometry(0.05, 0.05, 1.45, 6));
    const noseLeg = new THREE.Mesh(legGeo, chromeMat);
    noseLeg.position.set(0, -0.82, -2.55);
    gearGroup.add(noseLeg);
    const wheelGeo = track(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 12));
    wheelGeo.rotateZ(Math.PI / 2);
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
      const pant = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.34, 0.85)), hullMat);
      pant.position.set(side * 1.52, -1.25, -0.12);
      gearGroup.add(pant);
    }

    // Minimalist cockpit glareshield visible from cockpit cam
    const dash = new THREE.Mesh(track(new THREE.BoxGeometry(1.3, 0.35, 0.5)), darkMetalMat);
    dash.position.set(0, 0.32, -1.15);
    bodyGroup.add(dash);

    addNavLights(6.2, 1.12, -0.45);
  } else if (id === 'falcon') {
    // Sleek supersonic delta/swept jet fighter (F-16 style)
    const bodyMat = track(new THREE.MeshStandardMaterial({ color: 0x627082, roughness: 0.48, metalness: 0.52 }));
    const darkMat = track(new THREE.MeshStandardMaterial({ color: 0x364152, roughness: 0.45, metalness: 0.65 }));
    const accentMat = track(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3, metalness: 0.6 }));
    liveryMat = accentMat;
    const canopyMat = track(
      new THREE.MeshPhysicalMaterial({ color: 0x1e293b, roughness: 0.05, metalness: 0.35, clearcoat: 1.0, transparent: true, opacity: 0.68 })
    );

    // Tapered fuselage
    const fuse = new THREE.Mesh(track(new THREE.CylinderGeometry(0.65, 0.85, 8.8, 12)), bodyMat);
    fuse.rotation.x = Math.PI / 2;
    fuse.scale.set(1.15, 1, 0.82);
    fuse.castShadow = true;
    bodyGroup.add(fuse);

    // Sharp radome nose cone
    const nose = new THREE.Mesh(track(new THREE.ConeGeometry(0.62, 3.3, 12)), darkMat);
    nose.rotation.x = -Math.PI / 2;
    nose.position.set(0, 0, -6.05);
    nose.scale.set(1.08, 1, 0.8);
    nose.castShadow = true;
    bodyGroup.add(nose);

    // Ventral air intake
    const intake = new THREE.Mesh(track(new THREE.BoxGeometry(1.12, 0.62, 3.2)), darkMat);
    intake.position.set(0, -0.58, -2.1);
    bodyGroup.add(intake);

    // Bubble canopy
    const canopy = new THREE.Mesh(track(new THREE.SphereGeometry(0.66, 16, 12)), canopyMat);
    canopy.scale.set(0.92, 0.85, 3.15);
    canopy.position.set(0, 0.68, -2.1);
    bodyGroup.add(canopy);

    // Swept main wings (ExtrudeGeometry)
    const rightShape = makeWingShape(4.8, 4.1, 1.0, 2.3);
    const wingExtrude = track(new THREE.ExtrudeGeometry(rightShape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.06, bevelSegments: 2 }));
    wingExtrude.rotateX(Math.PI / 2);
    const rWing = new THREE.Mesh(wingExtrude, bodyMat);
    rWing.position.set(0.65, 0.08, 0.6);
    rWing.castShadow = true;
    bodyGroup.add(rWing);

    const lWing = rWing.clone();
    lWing.scale.x = -1;
    lWing.position.x = -0.65;
    bodyGroup.add(lWing);

    // Wingtip rails & accent stripes
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.08, 2.6, 8)), darkMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(side * 5.45, 0.02, 1.9);
      bodyGroup.add(rail);
      const stripe = new THREE.Mesh(track(new THREE.BoxGeometry(0.55, 0.18, 2.0)), accentMat);
      stripe.position.set(side * 4.2, 0.08, 1.9);
      bodyGroup.add(stripe);
    }

    // Animated flaperons & elevators
    const ailGeo = track(new THREE.BoxGeometry(2.1, 0.1, 0.45));
    aileronLeft = new THREE.Mesh(ailGeo, darkMat);
    aileronLeft.position.set(-2.9, 0.04, 2.55);
    aileronRight = new THREE.Mesh(ailGeo, darkMat);
    aileronRight.position.set(2.9, 0.04, 2.55);
    flapLeft = new THREE.Mesh(track(new THREE.BoxGeometry(1.3, 0.1, 0.45)), darkMat);
    flapLeft.position.set(-1.3, 0.04, 2.35);
    flapRight = flapLeft.clone();
    flapRight.position.x = 1.3;
    bodyGroup.add(aileronLeft, aileronRight, flapLeft, flapRight);

    // Rear horizontal stabilators
    const stabShape = makeWingShape(2.4, 2.0, 0.55, 1.15);
    const stabGeo = track(new THREE.ExtrudeGeometry(stabShape, { depth: 0.1, bevelEnabled: false }));
    stabGeo.rotateX(Math.PI / 2);
    const rStab = new THREE.Mesh(stabGeo, darkMat);
    rStab.position.set(0.55, 0, 3.8);
    const lStab = rStab.clone();
    lStab.scale.x = -1;
    lStab.position.x = -0.55;
    elevator = new THREE.Group();
    elevator.position.set(0, 0, 4.1);
    rStab.position.z = -0.3;
    lStab.position.z = -0.3;
    elevator.add(rStab, lStab);
    bodyGroup.add(elevator);

    // Tall swept vertical tail fin
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(2.9, 0);
    finShape.lineTo(1.7, 2.75);
    finShape.lineTo(0.85, 2.75);
    finShape.closePath();
    const finGeo = track(new THREE.ExtrudeGeometry(finShape, { depth: 0.16, bevelEnabled: false }));
    finGeo.rotateY(Math.PI / 2);
    const fin = new THREE.Mesh(finGeo, bodyMat);
    fin.position.set(-0.08, 0.55, 4.9);
    fin.castShadow = true;
    bodyGroup.add(fin);
    rudder = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 2.1, 0.52)), accentMat);
    rudder.position.set(0, 1.75, 5.15);
    bodyGroup.add(rudder);

    // Exhaust nozzle & dynamic glowing afterburner plume
    const nozzle = new THREE.Mesh(track(new THREE.CylinderGeometry(0.56, 0.72, 1.1, 14)), darkMetalMat);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(0, 0, 4.85);
    bodyGroup.add(nozzle);

    const flameGeo = track(new THREE.ConeGeometry(0.48, 4.8, 12, 1, true));
    flameGeo.rotateX(Math.PI / 2);
    flameGeo.translate(0, 0, 2.4);
    afterburnerMesh = new THREE.Mesh(
      flameGeo,
      track(new THREE.MeshBasicMaterial({ color: 0xffa042, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }))
    );
    afterburnerMesh.position.set(0, 0, 5.3);
    bodyGroup.add(afterburnerMesh);

    // Retractable landing gear
    const legGeo = track(new THREE.CylinderGeometry(0.06, 0.06, 1.55, 6));
    const wheelGeo = track(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12));
    wheelGeo.rotateZ(Math.PI / 2);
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

    addNavLights(5.55, 0.05, 1.9);
  } else {
    // Commercial twin-engine narrowbody airliner (Horizon 737 style)
    const hullTex = track(createAirlinerHullTexture(anisotropy));
    const hullMat = track(
      new THREE.MeshPhysicalMaterial({ map: hullTex, roughness: 0.24, metalness: 0.14, clearcoat: 0.85, clearcoatRoughness: 0.12 })
    );
    const whiteMat = track(
      new THREE.MeshPhysicalMaterial({ color: 0xf4f6f9, roughness: 0.26, metalness: 0.12, clearcoat: 0.8 })
    );
    const wingMat = track(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.38, metalness: 0.32 }));
    const tailMat = track(new THREE.MeshPhysicalMaterial({ color: 0x0f2947, roughness: 0.28, metalness: 0.22, clearcoat: 0.7 }));
    const accentMat = track(new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.32, metalness: 0.35 }));
    liveryMat = accentMat;
    const glassMat = track(
      new THREE.MeshPhysicalMaterial({ color: 0x0d1b2a, roughness: 0.06, metalness: 0.35, clearcoat: 1.0 })
    );

    // Long pressurized cylinder fuselage
    const fuse = new THREE.Mesh(track(new THREE.CylinderGeometry(1.65, 1.65, 18.2, 22)), hullMat);
    fuse.rotation.x = Math.PI / 2;
    fuse.rotation.y = Math.PI / 2;
    fuse.castShadow = true;
    bodyGroup.add(fuse);

    // Rounded aerodynamic nose radome
    const nose = new THREE.Mesh(track(new THREE.SphereGeometry(1.65, 18, 14)), whiteMat);
    nose.scale.set(1, 0.94, 2.15);
    nose.position.set(0, -0.05, -9.1);
    bodyGroup.add(nose);

    // Cockpit wrap-around windows
    const cockpitWin = new THREE.Mesh(track(new THREE.BoxGeometry(2.0, 0.65, 1.15)), glassMat);
    cockpitWin.position.set(0, 0.72, -9.55);
    cockpitWin.rotation.x = 0.38;
    bodyGroup.add(cockpitWin);

    // Tapered tail cone
    const tailCone = new THREE.Mesh(track(new THREE.ConeGeometry(1.65, 6.2, 18)), whiteMat);
    tailCone.rotation.x = Math.PI / 2;
    tailCone.position.set(0, 0.22, 12.2);
    bodyGroup.add(tailCone);

    // Swept main wings with upturned winglets
    const wingShape = makeWingShape(13.2, 4.9, 1.4, 5.2);
    const wingGeo = track(new THREE.ExtrudeGeometry(wingShape, { depth: 0.32, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.1, bevelSegments: 2 }));
    wingGeo.rotateX(Math.PI / 2);
    const rWing = new THREE.Mesh(wingGeo, wingMat);
    rWing.position.set(1.1, -0.45, -0.5);
    rWing.rotation.z = 0.06;
    rWing.castShadow = true;
    bodyGroup.add(rWing);

    const lWing = rWing.clone();
    lWing.scale.x = -1;
    lWing.position.x = -1.1;
    lWing.rotation.z = -0.06;
    bodyGroup.add(lWing);

    for (const side of [-1, 1]) {
      const winglet = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 2.1, 1.2)), accentMat);
      winglet.position.set(side * 14.3, 1.18, 4.8);
      winglet.rotation.z = side * -0.18;
      bodyGroup.add(winglet);
    }

    // Twin underwing turbofan engines with spinning fan blades
    for (const side of [-1, 1]) {
      const eng = new THREE.Group();
      const cowl = new THREE.Mesh(track(new THREE.CylinderGeometry(1.08, 0.96, 3.6, 18)), whiteMat);
      cowl.rotation.x = Math.PI / 2;
      eng.add(cowl);
      const lip = new THREE.Mesh(track(new THREE.TorusGeometry(1.04, 0.12, 10, 20)), chromeMat);
      lip.position.z = -1.78;
      eng.add(lip);
      const pylon = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 1.1, 2.2)), wingMat);
      pylon.position.set(0, 0.95, 0.4);
      eng.add(pylon);

      const fan = new THREE.Group();
      fan.position.z = -1.52;
      const hub = new THREE.Mesh(track(new THREE.ConeGeometry(0.32, 0.6, 12)), darkMetalMat);
      hub.rotation.x = -Math.PI / 2;
      fan.add(hub);
      for (let b = 0; b < 8; b++) {
        const blade = new THREE.Mesh(track(new THREE.BoxGeometry(1.85, 0.14, 0.06)), darkMetalMat);
        blade.rotation.z = (b / 8) * Math.PI;
        fan.add(blade);
      }
      eng.add(fan);
      fanGroups.push(fan);

      eng.position.set(side * 5.2, -1.55, -0.8);
      bodyGroup.add(eng);
    }

    // Flaps & ailerons
    flapLeft = new THREE.Mesh(track(new THREE.BoxGeometry(4.6, 0.16, 0.72)), accentMat);
    flapLeft.position.set(-4.2, -0.45, 2.35);
    flapRight = flapLeft.clone();
    flapRight.position.x = 4.2;
    aileronLeft = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 0.14, 0.6)), whiteMat);
    aileronLeft.position.set(-10.5, 0.05, 4.1);
    aileronRight = aileronLeft.clone();
    aileronRight.position.x = 10.5;
    bodyGroup.add(flapLeft, flapRight, aileronLeft, aileronRight);

    // Horizontal stabilizer + elevator
    const hShape = makeWingShape(5.4, 2.5, 0.9, 2.2);
    const hGeo = track(new THREE.ExtrudeGeometry(hShape, { depth: 0.18, bevelEnabled: false }));
    hGeo.rotateX(Math.PI / 2);
    const rh = new THREE.Mesh(hGeo, wingMat);
    rh.position.set(0.6, 0.35, 10.6);
    const lh = rh.clone();
    lh.scale.x = -1;
    lh.position.x = -0.6;
    elevator = new THREE.Group();
    elevator.position.set(0, 0.35, 11.4);
    rh.position.z = -0.8;
    lh.position.z = -0.8;
    elevator.add(rh, lh);
    bodyGroup.add(elevator);

    // Tall navy vertical tail fin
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

    // Heavy retractable tricycle gear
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

    addNavLights(14.35, 1.95, 4.8);
  }

  let gearAnim = 1; // 1 = extended, 0 = retracted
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
    // Hide exterior hull clutter when seated in cockpit camera for clean forward visibility
    bodyGroup.visible = !isCockpitCam || id === 'skyhawk';

    // Spinning prop / turbofan blades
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

    // Dynamic afterburner plume
    if (afterburnerMesh) {
      const ab = THREE.MathUtils.clamp((throttle - 0.35) / 0.65, 0, 1);
      afterburnerMesh.visible = ab > 0.02;
      const flicker = 0.88 + Math.sin(elapsed * 58) * 0.14;
      afterburnerMesh.scale.set(0.75 + ab * 0.35, 0.75 + ab * 0.35, (0.25 + ab * 1.15) * flicker);
      const abMat = afterburnerMesh.material as THREE.MeshBasicMaterial;
      abMat.opacity = 0.25 + ab * 0.68;
      abMat.color.setHex(ab > 0.72 ? 0x60a5fa : 0xffa042);
    }

    // Smoothly articulate control surfaces
    const damp = 1 - Math.exp(-12 * dt);
    aileronLeft.rotation.x = THREE.MathUtils.lerp(aileronLeft.rotation.x, rollInput * 0.42, damp);
    aileronRight.rotation.x = THREE.MathUtils.lerp(aileronRight.rotation.x, -rollInput * 0.42, damp);
    elevator.rotation.x = THREE.MathUtils.lerp(elevator.rotation.x, pitchInput * 0.38, damp);
    rudder.rotation.y = THREE.MathUtils.lerp(rudder.rotation.y, yawInput * 0.42, damp);

    const flapTarget = flaps * 0.28;
    flapLeft.rotation.x = THREE.MathUtils.lerp(flapLeft.rotation.x, flapTarget, 1 - Math.exp(-4 * dt));
    flapRight.rotation.x = THREE.MathUtils.lerp(flapRight.rotation.x, flapTarget, 1 - Math.exp(-4 * dt));

    // Smooth landing gear retraction
    if (id !== 'skyhawk') {
      gearAnim = THREE.MathUtils.lerp(gearAnim, gearDown ? 1 : 0, 1 - Math.exp(-3.5 * dt));
      gearGroup.scale.set(1, Math.max(0.01, gearAnim), 1);
      gearGroup.visible = gearAnim > 0.08;
    }

    // Double-flash aviation wingtip strobes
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
