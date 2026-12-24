import * as THREE from 'three';
import type { ContinentId } from './continents';
import { WATER_LEVEL } from './worldData';
import { addBoxCollider, addCylCollider, clearColliderGroup, getSurfaceHeight } from './collision';

export interface LandmarkInfo {
  name: string;
  x: number;
  z: number;
}

export interface LandmarkRig {
  group: THREE.Group;
  landmarks: LandmarkInfo[];
  dispose: () => void;
}

export function buildContinentLandmarks(continentId: ContinentId): LandmarkRig {
  clearColliderGroup('landmark');
  const group = new THREE.Group();
  const landmarks: LandmarkInfo[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };
  const mat = (color: number, roughness = 0.7, metalness = 0.1) =>
    track(new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  const groundY = (x: number, z: number) => Math.max(WATER_LEVEL, getSurfaceHeight(x, z));

  const place = (obj: THREE.Object3D, name: string, x: number, z: number, yOffset = -0.2) => {
    obj.position.set(x, groundY(x, z) + yOffset, z);
    group.add(obj);
    landmarks.push({ name, x, z });
  };

  /** Builds a hollow enterable monument base chamber with foundation skirt & split wall colliders. */
  const buildEnterableChamber = (
    target: THREE.Group,
    cx: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    doorW: number,
    wallMat: THREE.Material,
    label: string,
    yBase = 0
  ) => {
    const t = Math.max(1.2, Math.min(w, d) * 0.08);
    const sideW = Math.max(1.5, (w - doorW) * 0.5);
    const doorH = Math.min(h - 2, 7.5);
    const lintelH = Math.max(1, h - doorH);
    const gy = groundY(cx, cz) + yBase;

    const found = new THREE.Mesh(track(new THREE.BoxGeometry(w + 1, 5.2, d + 1)), wallMat);
    found.position.y = yBase - 2.6;
    target.add(found);
    const sideGeo = track(new THREE.BoxGeometry(t, h, d));
    const leftW = new THREE.Mesh(sideGeo, wallMat);
    leftW.position.set(-w * 0.5 + t * 0.5, yBase + h * 0.5, 0);
    const rightW = new THREE.Mesh(sideGeo, wallMat);
    rightW.position.set(w * 0.5 - t * 0.5, yBase + h * 0.5, 0);
    const backW = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, t)), wallMat);
    backW.position.set(0, yBase + h * 0.5, -d * 0.5 + t * 0.5);
    const endGeo = track(new THREE.BoxGeometry(sideW, h, t));
    const fL = new THREE.Mesh(endGeo, wallMat);
    fL.position.set(-(doorW * 0.5 + sideW * 0.5), yBase + h * 0.5, d * 0.5 - t * 0.5);
    const fR = new THREE.Mesh(endGeo, wallMat);
    fR.position.set(doorW * 0.5 + sideW * 0.5, yBase + h * 0.5, d * 0.5 - t * 0.5);
    const lintel = new THREE.Mesh(track(new THREE.BoxGeometry(doorW + 0.2, lintelH, t)), wallMat);
    lintel.position.set(0, yBase + doorH + lintelH * 0.5, d * 0.5 - t * 0.5);
    const roof = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.4, 1.4, d + 0.4)), wallMat);
    roof.position.set(0, yBase + h + 0.7, 0);
    const light = new THREE.Mesh(track(new THREE.BoxGeometry(Math.min(w * 0.5, 8), 0.25, Math.min(d * 0.4, 5))), track(new THREE.MeshBasicMaterial({ color: 0xfef3c7 })));
    light.position.set(0, yBase + h - 0.2, 0);
    target.add(leftW, rightW, backW, fL, fR, lintel, roof, light);

    addBoxCollider('landmark', cx - (w * 0.5 - t * 0.5), cz, gy - 2, gy + h + 1, t, d, 0, label);
    addBoxCollider('landmark', cx + (w * 0.5 - t * 0.5), cz, gy - 2, gy + h + 1, t, d, 0, label);
    addBoxCollider('landmark', cx, cz - (d * 0.5 - t * 0.5), gy - 2, gy + h + 1, w, t, 0, label);
    addBoxCollider('landmark', cx - (doorW * 0.5 + sideW * 0.5), cz + (d * 0.5 - t * 0.5), gy - 2, gy + h + 1, sideW, t, 0, label);
    addBoxCollider('landmark', cx + (doorW * 0.5 + sideW * 0.5), cz + (d * 0.5 - t * 0.5), gy - 2, gy + h + 1, sideW, t, 0, label);
    addBoxCollider('landmark', cx, cz, gy + h - 0.2, gy + h + 1.5, w, d, 0, label);
  };

  if (continentId === 'north_america') {
    // Statue of Liberty (enterable pedestal base chamber!)
    const sol = new THREE.Group();
    const stone = mat(0xd6d3d1, 0.85);
    const copper = mat(0x5eead4, 0.55, 0.25);
    buildEnterableChamber(sol, -780, -420, 26, 26, 26, 6.5, stone, 'Statue of Liberty');
    const ped = new THREE.Mesh(track(new THREE.BoxGeometry(16, 26, 16)), stone);
    ped.position.y = 40;
    const robe = new THREE.Mesh(track(new THREE.ConeGeometry(8, 38, 10)), copper);
    robe.position.y = 70;
    const head = new THREE.Mesh(track(new THREE.SphereGeometry(4.2, 10, 8)), copper);
    head.position.y = 92;
    const arm = new THREE.Mesh(track(new THREE.CylinderGeometry(1.4, 1.8, 22, 8)), copper);
    arm.position.set(6, 86, 0);
    arm.rotation.z = -0.35;
    const flame = new THREE.Mesh(track(new THREE.ConeGeometry(2.8, 7, 8)), track(new THREE.MeshBasicMaterial({ color: 0xfde047 })));
    flame.position.set(10.5, 98, 0);
    sol.add(ped, robe, head, arm, flame);
    place(sol, 'Statue of Liberty', -780, -420, 0);
    addBoxCollider('landmark', -780, -420, groundY(-780, -420) + 27, groundY(-780, -420) + 96, 16, 16, 0, 'Statue of Liberty');

    // Golden Gate Bridge
    const ggb = new THREE.Group();
    const orange = mat(0xc2410c, 0.55, 0.35);
    const deck = new THREE.Mesh(track(new THREE.BoxGeometry(290, 5, 18)), orange);
    deck.position.y = 42;
    ggb.add(deck);
    for (const side of [-1, 1]) {
      const tL = new THREE.Mesh(track(new THREE.BoxGeometry(8, 118, 8)), orange);
      tL.position.set(side * 86, 59, -7);
      const tR = tL.clone();
      tR.position.z = 7;
      const cross1 = new THREE.Mesh(track(new THREE.BoxGeometry(9, 6, 16)), orange);
      cross1.position.set(side * 86, 82, 0);
      const cross2 = cross1.clone();
      cross2.position.y = 108;
      ggb.add(tL, tR, cross1, cross2);
    }
    place(ggb, 'Golden Gate Bridge', -1380, 220, 0);
    {
      const gy = groundY(-1380, 220);
      addBoxCollider('landmark', -1380, 220, gy + 39, gy + 45, 290, 18, 0, 'Golden Gate Deck');
      addBoxCollider('landmark', -1380 - 86, 220, gy, gy + 118, 10, 22, 0, 'Golden Gate Tower');
      addBoxCollider('landmark', -1380 + 86, 220, gy, gy + 118, 10, 22, 0, 'Golden Gate Tower');
    }

    // Washington Monument
    const wm = new THREE.Group();
    const white = mat(0xf1f5f9, 0.72);
    const shaft = new THREE.Mesh(track(new THREE.CylinderGeometry(4.8, 9.5, 110, 4)), white);
    shaft.position.y = 55;
    shaft.rotation.y = Math.PI / 4;
    const tip = new THREE.Mesh(track(new THREE.ConeGeometry(4.8, 14, 4)), white);
    tip.position.y = 117;
    tip.rotation.y = Math.PI / 4;
    wm.add(shaft, tip);
    place(wm, 'Washington Monument', 620, -460);
    addBoxCollider('landmark', 620, -460, groundY(620, -460) - 2, groundY(620, -460) + 122, 16, 16, 0, 'Washington Monument');

    // CN Tower
    const cn = new THREE.Group();
    const gray = mat(0xcbd5e1, 0.45, 0.4);
    const cnShaft = new THREE.Mesh(track(new THREE.CylinderGeometry(3.2, 8.5, 130, 8)), gray);
    cnShaft.position.y = 65;
    const pod = new THREE.Mesh(track(new THREE.CylinderGeometry(16, 12, 11, 16)), gray);
    pod.position.y = 108;
    const spire = new THREE.Mesh(track(new THREE.CylinderGeometry(0.6, 2.2, 42, 8)), gray);
    spire.position.y = 148;
    cn.add(cnShaft, pod, spire);
    place(cn, 'CN Tower', 940, 120);
    addCylCollider('landmark', 940, 120, groundY(940, 120) - 2, groundY(940, 120) + 166, 12, 'CN Tower');
  } else if (continentId === 'south_america') {
    // Christ the Redeemer
    const ctr = new THREE.Group();
    const marble = mat(0xe7e5e4, 0.78);
    const ped = new THREE.Mesh(track(new THREE.CylinderGeometry(12, 18, 30, 8)), mat(0x57534e, 0.9));
    ped.position.y = 15;
    const body = new THREE.Mesh(track(new THREE.CylinderGeometry(5, 8, 62, 10)), marble);
    body.position.y = 60;
    const arms = new THREE.Mesh(track(new THREE.BoxGeometry(62, 6.5, 6)), marble);
    arms.position.y = 82;
    const head = new THREE.Mesh(track(new THREE.SphereGeometry(5.5, 10, 8)), marble);
    head.position.y = 96;
    ctr.add(ped, body, arms, head);
    place(ctr, 'Christ the Redeemer', 680, -340);
    addCylCollider('landmark', 680, -340, groundY(680, -340) - 2, groundY(680, -340) + 100, 18, 'Christ the Redeemer');

    // Inca Step Pyramid
    const pyr = new THREE.Group();
    const sand = mat(0xa89f91, 0.9);
    for (let i = 0; i < 6; i++) {
      const s = 92 - i * 13;
      const tier = new THREE.Mesh(track(new THREE.BoxGeometry(s, 9, s)), sand);
      tier.position.y = i * 9 + 4.5;
      pyr.add(tier);
    }
    const temple = new THREE.Mesh(track(new THREE.BoxGeometry(16, 12, 16)), mat(0x78716c, 0.85));
    temple.position.y = 60;
    pyr.add(temple);
    place(pyr, 'Sun Step Pyramid', -760, -290);
    addBoxCollider('landmark', -760, -290, groundY(-760, -290) - 2, groundY(-760, -290) + 56, 82, 82, 0, 'Sun Step Pyramid');

    // Sugarloaf Monolith
    const sugar = new THREE.Mesh(track(new THREE.ConeGeometry(85, 165, 12)), mat(0x525c53, 0.92));
    sugar.scale.set(1.2, 1, 0.85);
    place(sugar, 'Sugarloaf Peak', -420, 480, -10);
    addCylCollider('landmark', -420, 480, groundY(-420, 480) - 10, groundY(-420, 480) + 145, 68, 'Sugarloaf Peak');
  } else if (continentId === 'europe') {
    // Eiffel Tower
    const eif = new THREE.Group();
    const iron = mat(0x78716c, 0.52, 0.65);
    const l1 = new THREE.Mesh(track(new THREE.CylinderGeometry(18, 42, 62, 4, 1, true)), iron);
    l1.position.y = 31;
    l1.rotation.y = Math.PI / 4;
    const d1 = new THREE.Mesh(track(new THREE.BoxGeometry(34, 4, 34)), iron);
    d1.position.y = 62;
    const l2 = new THREE.Mesh(track(new THREE.CylinderGeometry(8, 17, 56, 4)), iron);
    l2.position.y = 90;
    l2.rotation.y = Math.PI / 4;
    const spire = new THREE.Mesh(track(new THREE.CylinderGeometry(1.0, 5.5, 58, 8)), iron);
    spire.position.y = 146;
    eif.add(l1, d1, l2, spire);
    place(eif, 'Eiffel Tower', -640, -320);
    addCylCollider('landmark', -640, -320, groundY(-640, -320) - 2, groundY(-640, -320) + 170, 26, 'Eiffel Tower');

    // Colosseum
    const col = new THREE.Group();
    const trav = mat(0xd6cbb8, 0.88);
    const outer = new THREE.Mesh(track(new THREE.CylinderGeometry(58, 60, 32, 24, 1, true)), trav);
    outer.position.y = 16;
    const rim = new THREE.Mesh(track(new THREE.TorusGeometry(58, 4.5, 8, 28).rotateX(Math.PI / 2)), trav);
    rim.position.y = 32;
    col.add(outer, rim);
    place(col, 'Roman Colosseum', 740, -360);
    addCylCollider('landmark', 740, -360, groundY(740, -360) - 2, groundY(740, -360) + 34, 60, 'Roman Colosseum');

    // Big Ben (enterable tower base!)
    const ben = new THREE.Group();
    const gold = mat(0xd4b483, 0.72);
    buildEnterableChamber(ben, 180, -680, 18, 12, 18, 5.2, gold, 'Big Ben Tower');
    const shaft = new THREE.Mesh(track(new THREE.BoxGeometry(18, 78, 18)), gold);
    shaft.position.y = 52;
    const clock = new THREE.Mesh(track(new THREE.BoxGeometry(20, 14, 20)), track(new THREE.MeshBasicMaterial({ color: 0xfef3c7 })));
    clock.position.y = 82;
    const roof = new THREE.Mesh(track(new THREE.ConeGeometry(13.5, 28, 4)), mat(0x1e293b, 0.55));
    roof.position.y = 106;
    roof.rotation.y = Math.PI / 4;
    ben.add(shaft, clock, roof);
    place(ben, 'Big Ben Tower', 180, -680, 0);
    addBoxCollider('landmark', 180, -680, groundY(180, -680) + 12, groundY(180, -680) + 118, 20, 20, 0, 'Big Ben Tower');

    // Leaning Tower of Pisa
    const pisa = new THREE.Mesh(track(new THREE.CylinderGeometry(11, 13, 72, 16)), mat(0xf1f5f9, 0.65));
    pisa.rotation.z = 0.14;
    place(pisa, 'Tower of Pisa', 480, 360, 32);
    addCylCollider('landmark', 480, 360, groundY(480, 360) - 2, groundY(480, 360) + 70, 13, 'Tower of Pisa');
  } else if (continentId === 'africa') {
    // Great Pyramids of Giza
    const sand = mat(0xd4b077, 0.92);
    const specs = [
      { name: 'Great Pyramid of Giza', x: -640, z: -360, s: 112, h: 98 },
      { name: 'Pyramid of Khafre', x: -460, z: -260, s: 94, h: 86 },
      { name: 'Pyramid of Menkaure', x: -320, z: -180, s: 62, h: 56 },
    ];
    for (const p of specs) {
      const m = new THREE.Mesh(track(new THREE.ConeGeometry(p.s * 0.72, p.h, 4)), sand);
      m.rotation.y = Math.PI / 4;
      place(m, p.name, p.x, p.z, p.h * 0.48);
      addCylCollider('landmark', p.x, p.z, groundY(p.x, p.z) - 2, groundY(p.x, p.z) + p.h * 0.9, p.s * 0.52, p.name);
    }

    // Great Sphinx
    const sphinx = new THREE.Group();
    const sBody = new THREE.Mesh(track(new THREE.BoxGeometry(22, 18, 52)), sand);
    sBody.position.y = 9;
    const sHead = new THREE.Mesh(track(new THREE.SphereGeometry(10, 10, 8)), sand);
    sHead.position.set(0, 24, -16);
    sphinx.add(sBody, sHead);
    place(sphinx, 'Great Sphinx', -520, -490);
    addBoxCollider('landmark', -520, -490, groundY(-520, -490) - 2, groundY(-520, -490) + 32, 24, 52, 0, 'Great Sphinx');

    // Table Mountain Plateau
    const table = new THREE.Mesh(track(new THREE.CylinderGeometry(180, 230, 120, 10)), mat(0x6b6052, 0.92));
    table.scale.set(1.5, 1, 0.75);
    place(table, 'Table Mountain', 840, -180, 48);
    addBoxCollider('landmark', 840, -180, groundY(840, -180) - 10, groundY(840, -180) + 108, 420, 240, 0, 'Table Mountain');
  } else if (continentId === 'asia') {
    // Taj Mahal (enterable marble mausoleum chamber!)
    const taj = new THREE.Group();
    const white = mat(0xf8fafc, 0.55, 0.08);
    const plat = new THREE.Mesh(track(new THREE.BoxGeometry(92, 5.2, 92)), white);
    plat.position.y = -2.4;
    taj.add(plat);
    buildEnterableChamber(taj, -740, -280, 52, 28, 52, 10, white, 'Taj Mahal');
    const dome = new THREE.Mesh(track(new THREE.SphereGeometry(20, 16, 12)), white);
    dome.position.y = 46;
    taj.add(dome);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const min = new THREE.Mesh(track(new THREE.CylinderGeometry(2.6, 3.8, 54, 10)), white);
        min.position.set(sx * 38, 26, sz * 38);
        taj.add(min);
      }
    }
    place(taj, 'Taj Mahal', -740, -280, 0);

    // Tokyo Tower / Burj Spire
    const burj = new THREE.Group();
    const glass = mat(0x94a3b8, 0.25, 0.75);
    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Mesh(track(new THREE.CylinderGeometry(24 - i * 3.4, 28 - i * 3.4, 30, 6)), glass);
      seg.position.y = i * 28 + 15;
      burj.add(seg);
    }
    const tip = new THREE.Mesh(track(new THREE.CylinderGeometry(0.8, 3.6, 48, 8)), mat(0xe2e8f0, 0.3, 0.8));
    tip.position.y = 190;
    burj.add(tip);
    place(burj, 'Sky Spire Tower', 760, -410);
    addCylCollider('landmark', 760, -410, groundY(760, -410) - 2, groundY(760, -410) + 210, 24, 'Sky Spire Tower');

    // Great Wall Segment
    const wall = new THREE.Group();
    const stone = mat(0xa8a29e, 0.9);
    const bar = new THREE.Mesh(track(new THREE.BoxGeometry(280, 16, 10)), stone);
    bar.position.y = 8;
    wall.add(bar);
    for (let x = -120; x <= 120; x += 60) {
      const tw = new THREE.Mesh(track(new THREE.BoxGeometry(16, 26, 16)), stone);
      tw.position.set(x, 13, 0);
      wall.add(tw);
    }
    place(wall, 'Great Wall Rampart', 420, 260);
    addBoxCollider('landmark', 420, 260, groundY(420, 260) - 2, groundY(420, 260) + 24, 282, 16, 0, 'Great Wall Rampart');
  } else if (continentId === 'oceania') {
    // Sydney Opera House (enterable grand foyer!)
    const op = new THREE.Group();
    const shell = mat(0xf8fafc, 0.48, 0.08);
    const opBaseMat = mat(0xd6d3d1, 0.82);
    buildEnterableChamber(op, -680, -340, 108, 12, 62, 14, opBaseMat, 'Sydney Opera House');
    for (let i = 0; i < 5; i++) {
      const sail = new THREE.Mesh(track(new THREE.ConeGeometry(22, 52 - i * 4, 8)), shell);
      sail.position.set(-34 + i * 17, 28 - i * 1.5, i % 2 === 0 ? -6 : 6);
      sail.rotation.z = -0.35;
      sail.scale.set(0.65, 1, 1.1);
      op.add(sail);
    }
    place(op, 'Sydney Opera House', -680, -340, 0);

    // Sydney Harbour Arch Bridge
    const br = new THREE.Group();
    const steel = mat(0x64748b, 0.55, 0.5);
    const arch = new THREE.Mesh(track(new THREE.TorusGeometry(95, 6.5, 8, 28, Math.PI)), steel);
    arch.position.y = 14;
    const deck = new THREE.Mesh(track(new THREE.BoxGeometry(220, 5, 18)), steel);
    deck.position.y = 26;
    br.add(arch, deck);
    place(br, 'Harbour Arch Bridge', -980, -140);
    addBoxCollider('landmark', -980, -140, groundY(-980, -140) + 23, groundY(-980, -140) + 30, 220, 18, 0, 'Harbour Arch Bridge');

    // Uluru Red Monolith
    const uluru = new THREE.Mesh(track(new THREE.BoxGeometry(240, 68, 120)), mat(0xb45309, 0.94));
    place(uluru, 'Uluru Monolith', 820, -320, 26);
    addBoxCollider('landmark', 820, -320, groundY(820, -320) - 8, groundY(820, -320) + 60, 240, 120, 0, 'Uluru Monolith');
  } else {
    // Antarctica: Enterable Polar Research Dome with open airlock doorway
    const dome = new THREE.Group();
    const domeShellMat = track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.35, side: THREE.DoubleSide }));
    const dMesh = new THREE.Mesh(track(new THREE.SphereGeometry(42, 18, 12, Math.PI * 0.12, Math.PI * 1.76, 0, Math.PI * 0.5)), domeShellMat);
    const band = new THREE.Mesh(track(new THREE.CylinderGeometry(42.5, 42.5, 5, 18, 1, true, Math.PI * 0.12, Math.PI * 1.76)), mat(0xf97316, 0.5));
    band.position.y = 2.5;
    const dFloor = new THREE.Mesh(track(new THREE.CylinderGeometry(42.8, 44.5, 5.2, 18)), mat(0x475569, 0.85));
    dFloor.position.y = -2.5;
    const dLight = new THREE.Mesh(track(new THREE.SphereGeometry(3.2, 10, 8)), track(new THREE.MeshBasicMaterial({ color: 0xfef3c7 })));
    dLight.position.y = 32;
    dome.add(dMesh, band, dFloor, dLight);
    place(dome, 'Polar Research Dome', -580, -320, 0);
    {
      const dy = groundY(-580, -320);
      for (let s = 1; s < 10; s++) {
        const ang = (s / 10) * Math.PI * 2;
        addBoxCollider('landmark', -580 + Math.cos(ang) * 40.5, -320 + Math.sin(ang) * 40.5, dy - 2, dy + 32, 3.6, 22, -ang, 'Polar Research Dome');
      }
    }

    // South Pole Obelisk
    const ob = new THREE.Group();
    const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(2.8, 3.8, 52, 8)), mat(0xdc2626, 0.45, 0.35));
    pole.position.y = 26;
    const globe = new THREE.Mesh(track(new THREE.SphereGeometry(6.5, 12, 10)), mat(0xe2e8f0, 0.15, 0.9));
    globe.position.y = 55;
    ob.add(pole, globe);
    place(ob, 'South Pole Marker', 520, -280);
    addCylCollider('landmark', 520, -280, groundY(520, -280) - 2, groundY(520, -280) + 62, 6.5, 'South Pole Marker');

    // Glacial Iceberg Spires
    const iceMat = mat(0xbae6fd, 0.25, 0.1);
    for (let i = 0; i < 4; i++) {
      const sx = 860 + i * 65;
      const sz = 180 - i * 45;
      const spire = new THREE.Mesh(track(new THREE.ConeGeometry(42 + i * 8, 120 + i * 18, 6)), iceMat);
      place(spire, i === 0 ? 'Glacier Spire Field' : '', sx, sz, 40);
      addCylCollider('landmark', sx, sz, groundY(sx, sz) - 2, groundY(sx, sz) + 100 + i * 14, 34 + i * 6, 'Glacier Spire');
    }
    landmarks.splice(landmarks.findIndex((l) => l.name === ''), 3);
  }

  const dispose = () => {
    for (const d of disposables) d.dispose();
  };

  return { group, landmarks, dispose };
}
