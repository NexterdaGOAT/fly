import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RotateCw } from 'lucide-react';
import type { PlaneDef, VehicleDef, WeaponDef } from '../sim/arsenal';
import { buildAircraftModel } from '../sim/aircraftModels';
import { buildArmoredCarModel } from '../sim/combatModels';
import { buildFPSWeaponRig } from '../sim/fpsWeaponRig';
import { toCssHex } from '../sim/liveryColors';

export type HangarPreviewItem =
  | { kind: 'plane'; def: PlaneDef }
  | { kind: 'vehicle'; def: VehicleDef }
  | { kind: 'weapon'; def: WeaponDef };

interface HangarPreview3DProps {
  item: HangarPreviewItem;
  liveryAccentHex?: number;
}

export function HangarPreview3D({ item, liveryAccentHex }: HangarPreview3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);

  const key = `${item.kind}:${item.def.id}:${liveryAccentHex ?? 'def'}`;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      setFallback(true);
      return;
    }

    setFallback(false);
    const width = Math.max(200, container.clientWidth);
    const height = Math.max(150, container.clientHeight);
    renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 160);

    // Three-point studio hangar lighting
    const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x1e293b, 0.85);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.0);
    keyLight.position.set(10, 14, 12);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.15);
    rimLight.position.set(-12, 6, -10);
    scene.add(rimLight);

    // Turntable pedestal ring
    const ringGeo = new THREE.RingGeometry(4.2, 4.45, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -1.6;
    scene.add(ring);

    const stage = new THREE.Group();
    scene.add(stage);

    let disposeModel = () => {};
    let dist = 12;

    if (item.kind === 'plane') {
      const p = item.def;
      const rig = buildAircraftModel(p.airframe, 1, {
        visualId: p.visualId,
        hullHex: p.hullHex,
        secondaryHex: p.secondaryHex,
        liveryHex: liveryAccentHex ?? p.liveryHex,
        canopyHex: p.canopyHex,
      });
      stage.add(rig.root);
      const box = new THREE.Box3().setFromObject(rig.root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const maxDim = Math.max(size.x, size.y, size.z, 1);
      const scale = 8.4 / maxDim;
      rig.root.scale.setScalar(scale);
      rig.root.position.set(-center.x * scale, -center.y * scale + 0.1, -center.z * scale);
      dist = 11.2;
      ring.visible = true;
      disposeModel = () => rig.dispose();
    } else if (item.kind === 'vehicle') {
      const v = item.def;
      const rig = buildArmoredCarModel('ally', true, {
        chassisStyle: v.chassisStyle,
        paintHex: v.paintHex,
        secondaryHex: v.secondaryHex,
        accentHex: liveryAccentHex ?? v.accentHex,
      });
      stage.add(rig.root);
      const box = new THREE.Box3().setFromObject(rig.root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const maxDim = Math.max(size.x, size.y, size.z, 1);
      const scale = 6.2 / maxDim;
      rig.root.scale.setScalar(scale);
      rig.root.position.set(-center.x * scale, -box.min.y * scale - 1.5, -center.z * scale);
      dist = 9.2;
      ring.visible = true;
      disposeModel = () => rig.dispose();
    } else {
      const w = item.def;
      const rig = buildFPSWeaponRig();
      rig.setWeaponStyle(w.modelStyle, w.bodyHex, w.accentHex);
      rig.root.scale.setScalar(3.2);
      rig.root.rotation.y = Math.PI * 0.48;
      stage.add(rig.root);
      const box = new THREE.Box3().setFromObject(rig.root);
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      box.getCenter(center);
      box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z, 0.5);
      const normScale = 7.4 / maxDim;
      rig.root.scale.setScalar(3.2 * normScale);
      box.setFromObject(rig.root);
      box.getCenter(center);
      rig.root.position.sub(center);
      dist = 8.4;
      ring.visible = false;
      disposeModel = () => rig.dispose();
    }

    let yaw = item.kind === 'weapon' ? 0.25 : 0.65;
    let pitch = item.kind === 'weapon' ? 0.14 : 0.28;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let idleTime = 0;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      idleTime = 0;
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      yaw -= (e.clientX - lastX) * 0.011;
      pitch = THREE.MathUtils.clamp(pitch + (e.clientY - lastY) * 0.009, -0.35, 1.15);
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onUp = () => {
      dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      dist = THREE.MathUtils.clamp(dist + e.deltaY * 0.006, 4.5, 18);
    };
    const onResize = () => {
      const w = Math.max(200, container.clientWidth);
      const h = Math.max(150, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    renderer.domElement.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('resize', onResize);

    let raf = 0;
    let disposed = false;
    let lastT = performance.now();

    const animate = (now: number) => {
      if (disposed) return;
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      if (!dragging) {
        idleTime += dt;
        if (idleTime > 0.8) yaw += dt * 0.38;
      }
      camera.position.set(
        Math.sin(yaw) * Math.cos(pitch) * dist,
        Math.sin(pitch) * dist,
        Math.cos(yaw) * Math.cos(pitch) * dist
      );
      camera.lookAt(0, item.kind === 'vehicle' ? -0.4 : 0, 0);
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      disposeModel();
      ringGeo.dispose();
      ringMat.dispose();
      envTex.dispose();
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const accent =
    liveryAccentHex ??
    (item.kind === 'plane'
      ? item.def.liveryHex
      : item.kind === 'vehicle'
        ? item.def.accentHex
        : item.def.accentHex);

  return (
    <div
      className="relative w-full h-36 sm:h-52 rounded-xl border border-white/10 overflow-hidden mb-2 sm:mb-3 shrink-0"
      style={{
        background: `radial-gradient(circle at 50% 62%, ${toCssHex(accent)}26 0%, rgba(12, 20, 32, 0.96) 72%)`,
      }}
    >
      {fallback ? (
        <div className="w-full h-full flex items-center justify-center text-slate-300 text-xs">
          {item.def.name}
        </div>
      ) : (
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
      )}
      <div className="pointer-events-none absolute top-2.5 left-3 flex flex-col">
        <span className="text-[11px] font-semibold text-slate-400">
          {item.def.category}
        </span>
        <span className="font-display text-sm sm:text-base font-bold text-white leading-tight">
          {item.def.name}
        </span>
      </div>
      <div className="pointer-events-none absolute bottom-2 right-3 flex items-center gap-1 text-[10px] text-slate-400">
        <RotateCw className="w-3 h-3" /> Drag to spin
      </div>
    </div>
  );
}
