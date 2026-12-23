import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, ArrowUpRight, Box, RotateCcw, Upload, X } from 'lucide-react';
import * as THREE from 'three';
import { NEGOCIO } from '../data/kreaData';
import { openInstagramDM } from '../lib/instagramDm';
import {
  computeFitCameraDistance,
  disposeObjectGeometries,
  MAX_3D_FILE_BYTES,
  parse3MFToModel,
  parseSTLToModel,
  type LoadedPart,
} from '../lib/modelLoader3D';
import { cn, EDITORIAL_EASE } from '../lib/utils';
import { FilamentColorPicker, KREA_DEFAULT_HEX } from './FilamentColorPicker';

type MaterialType = 'PLA' | 'PETG';

interface PlateSummary {
  id: string;
  label: string;
}

const MATERIAL_FINISH: Record<MaterialType, { roughness: number; metalness: number }> = {
  PLA: { roughness: 0.76, metalness: 0.05 },
  PETG: { roughness: 0.3, metalness: 0.16 },
};

/** Exact extruded 3D KREA wordmark geometry from CATALOGO-KREA (reversed k, r, e, Λ) */
function buildKreaLogo3D(material: THREE.MeshStandardMaterial): THREE.Group {
  const logoGroup = new THREE.Group();
  const extrudeOpts: THREE.ExtrudeGeometryOptions = {
    depth: 38,
    bevelEnabled: true,
    bevelThickness: 3.5,
    bevelSize: 2.4,
    bevelSegments: 3,
    curveSegments: 32,
  };

  // 1) Reversed K
  const kShape = new THREE.Shape();
  kShape.moveTo(100, 0);
  kShape.lineTo(136, 0);
  kShape.lineTo(136, 158);
  kShape.lineTo(100, 158);
  kShape.lineTo(100, 96);
  kShape.lineTo(36, 158);
  kShape.lineTo(0, 158);
  kShape.lineTo(74, 79);
  kShape.lineTo(0, 0);
  kShape.lineTo(36, 0);
  kShape.lineTo(100, 62);
  kShape.closePath();

  // 2) Geometric r
  const rShape = new THREE.Shape();
  rShape.moveTo(146, 0);
  rShape.lineTo(174, 0);
  rShape.lineTo(174, 96);
  rShape.quadraticCurveTo(174, 130, 214, 130);
  rShape.lineTo(214, 158);
  rShape.quadraticCurveTo(186, 158, 174, 138);
  rShape.lineTo(174, 158);
  rShape.lineTo(146, 158);
  rShape.closePath();

  // 3) Geometric e with lower-right opening + upper counter hole
  const eShape = new THREE.Shape();
  const cx = 282;
  const cy = 79;
  const rx = 74;
  const ry = 79;
  const irx = 51;
  const iry = 56;
  const aGap = -0.62;
  eShape.absellipse(cx, cy, rx, ry, 0, Math.PI * 2 + aGap, false, 0);
  const ixEnd = cx + Math.cos(aGap) * irx;
  const iyEnd = cy + Math.sin(aGap) * iry;
  eShape.lineTo(ixEnd, iyEnd);
  eShape.absellipse(cx, cy, irx, iry, Math.PI * 2 + aGap, Math.PI, true, 0);
  eShape.lineTo(cx + rx, cy);
  eShape.closePath();

  const eHole = new THREE.Path();
  eHole.moveTo(cx + irx, cy + 12);
  eHole.absellipse(cx, cy, irx, iry, 0.22, Math.PI - 0.22, false, 0);
  eHole.lineTo(cx + irx, cy + 12);
  eHole.closePath();
  eShape.holes.push(eHole);

  // 4) Λ (A without crossbar)
  const aShape = new THREE.Shape();
  aShape.moveTo(352, 0);
  aShape.lineTo(380, 0);
  aShape.lineTo(418, 108);
  aShape.lineTo(456, 0);
  aShape.lineTo(484, 0);
  aShape.lineTo(432, 158);
  aShape.lineTo(404, 158);
  aShape.closePath();

  const scale = 2.7 / 484;
  [kShape, rShape, eShape, aShape].forEach((shape) => {
    const geo = new THREE.ExtrudeGeometry(shape, extrudeOpts);
    geo.translate(-242, -79, -19);
    geo.scale(scale, scale, scale);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    logoGroup.add(mesh);
  });

  return logoGroup;
}

export function Prototype3DSection() {
  const [material, setMaterial] = useState<MaterialType>('PLA');
  const [filamentHex, setFilamentHex] = useState<string>(KREA_DEFAULT_HEX);
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [plates, setPlates] = useState<PlateSummary[]>([]);
  const [activePlateIndex, setActivePlateIndex] = useState<number | null>(null); // null = Todas
  const [fileError, setFileError] = useState<string>('');
  const [isDragOver, setIsDragOver] = useState(false);

  const canvasHostRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const prefersReduced = useReducedMotion();

  const liveTargetsRef = useRef({
    hex: KREA_DEFAULT_HEX,
    roughness: MATERIAL_FINISH.PLA.roughness,
    metalness: MATERIAL_FINISH.PLA.metalness,
  });

  const sceneApiRef = useRef<{
    loadBuffer: ((buf: ArrayBuffer, ext: 'stl' | '3mf') => PlateSummary[]) | null;
    selectPlate: ((index: number | null) => void) | null;
    resetToLogo: (() => void) | null;
    centerView: (() => void) | null;
    applyColorImmediate: ((hex: string) => void) | null;
  }>({
    loadBuffer: null,
    selectPlate: null,
    resetToLogo: null,
    centerView: null,
    applyColorImmediate: null,
  });

  const handleColorChange = useCallback((nextHex: string) => {
    const normalized = nextHex.toUpperCase();
    setFilamentHex(normalized);
    liveTargetsRef.current.hex = normalized;
    sceneApiRef.current.applyColorImmediate?.(normalized);
  }, []);

  useEffect(() => {
    const finish = MATERIAL_FINISH[material];
    liveTargetsRef.current.roughness = finish.roughness;
    liveTargetsRef.current.metalness = finish.metalness;
  }, [material]);

  // Initialize Three.js Studio Viewport
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const wInit = host.clientWidth || 560;
    const hInit = host.clientHeight || 420;
    const getLogoDist = (w: number, h: number) => {
      const aspect = w / Math.max(1, h);
      return aspect < 1.25 ? Math.min(8.2, 6.9 / Math.max(0.82, aspect)) : 4.8;
    };

    const scene = new THREE.Scene();
    const pivot = new THREE.Vector3(0, 0.45, 0);
    const baseCamDir = new THREE.Vector3(0.62, 0.72, 4.8).normalize();
    let defaultDist = getLogoDist(wInit, hInit);
    let camDist = defaultDist;
    let targetCamDist = defaultDist;

    const camera = new THREE.PerspectiveCamera(35, wInit / hInit, 0.1, 100);
    camera.position.copy(pivot).addScaledVector(baseCamDir, camDist);
    camera.lookAt(pivot);
    camera.updateMatrixWorld();

    const camRight = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    const camUp = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1).normalize();
    const axisWorldY = new THREE.Vector3(0, 1, 0);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(wInit, hInit);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    host.appendChild(renderer.domElement);

    // Studio Lighting
    scene.add(new THREE.HemisphereLight(0xf6f4f0, 0x1d1c1a, 0.85));

    const keyLight = new THREE.DirectionalLight(0xfff6ee, 1.35);
    keyLight.position.set(4.5, 7, 5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 512;
    keyLight.shadow.mapSize.height = 512;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdbe7ff, 0.72);
    rimLight.position.set(-4.5, 2.5, -4);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xffece2, 0.4);
    fillLight.position.set(0, -3, 3.5);
    scene.add(fillLight);

    // Subtle Spline-inspired architectural floor grid + faint X/Z axes
    const grid = new THREE.GridHelper(16, 28, 0x2f2f33, 0x1e1e22);
    grid.position.y = -0.68;
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    gridMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.55;
    });
    scene.add(grid);

    const xAxisGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-8, -0.675, 0),
      new THREE.Vector3(8, -0.675, 0),
    ]);
    const xAxisMat = new THREE.LineBasicMaterial({
      color: 0xd8522e,
      transparent: true,
      opacity: 0.45,
    });
    scene.add(new THREE.Line(xAxisGeo, xAxisMat));

    const zAxisGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -0.675, -8),
      new THREE.Vector3(0, -0.675, 8),
    ]);
    const zAxisMat = new THREE.LineBasicMaterial({
      color: 0x3b82f6,
      transparent: true,
      opacity: 0.35,
    });
    scene.add(new THREE.Line(zAxisGeo, zAxisMat));

    const shadowPlaneGeo = new THREE.PlaneGeometry(14, 14);
    const shadowPlaneMat = new THREE.ShadowMaterial({ opacity: 0.28 });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.67;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    const pieceMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(liveTargetsRef.current.hex),
      roughness: liveTargetsRef.current.roughness,
      metalness: liveTargetsRef.current.metalness,
    });

    const group = new THREE.Group();
    group.position.copy(pivot);
    const kreaLogoMesh = buildKreaLogo3D(pieceMat);
    group.add(kreaLogoMesh);
    scene.add(group);

    const initialQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.05, 0.22, 0));
    group.quaternion.copy(initialQuat);

    let customModelRoot: THREE.Group | null = null;
    let loadedParts: LoadedPart[] = [];
    let currentPlateIndex: number | null = null;
    const targetModelOffset = new THREE.Vector3(0, 0, 0);
    let centering = false;

    const fitCameraToVisibleModel = (animateCenter = true) => {
      if (!customModelRoot || loadedParts.length === 0) {
        defaultDist = getLogoDist(host.clientWidth || wInit, host.clientHeight || hInit);
        targetCamDist = defaultDist;
        targetModelOffset.set(0, 0, 0);
        if (animateCenter) centering = true;
        return;
      }

      // Compute bounding box of currently visible part(s) in root-local coordinates
      const savedPos = customModelRoot.position.clone();
      const savedQuat = group.quaternion.clone();
      customModelRoot.position.set(0, 0, 0);
      group.quaternion.identity();
      group.updateMatrixWorld(true);

      const visibleBox = new THREE.Box3();
      loadedParts.forEach((part, idx) => {
        const shouldShow = currentPlateIndex === null || currentPlateIndex === idx;
        part.group.visible = shouldShow;
        if (shouldShow) {
          visibleBox.expandByObject(part.group);
        }
      });

      const localCenter = new THREE.Vector3();
      if (!visibleBox.isEmpty()) {
        visibleBox.getCenter(localCenter);
        // Convert world center back to group-local offset (group is at pivot)
        localCenter.sub(pivot);
      }

      // Restore current transform and set smooth lerp targets
      customModelRoot.position.copy(savedPos);
      group.quaternion.copy(savedQuat);
      group.updateMatrixWorld(true);

      targetModelOffset.copy(localCenter).negate();
      defaultDist = visibleBox.isEmpty()
        ? getLogoDist(host.clientWidth || wInit, host.clientHeight || hInit)
        : computeFitCameraDistance(visibleBox, camera, 1.45);
      targetCamDist = defaultDist;
      if (animateCenter) centering = true;
    };

    sceneApiRef.current.applyColorImmediate = (hex: string) => {
      pieceMat.color.set(hex);
    };

    sceneApiRef.current.loadBuffer = (buffer: ArrayBuffer, ext: 'stl' | '3mf') => {
      const result =
        ext === '3mf'
          ? parse3MFToModel(buffer, pieceMat)
          : parseSTLToModel(buffer, pieceMat);

      if (customModelRoot) {
        group.remove(customModelRoot);
        disposeObjectGeometries(customModelRoot);
      }
      kreaLogoMesh.visible = false;

      customModelRoot = result.root;
      loadedParts = result.parts;
      currentPlateIndex = null;
      customModelRoot.position.set(0, 0, 0);
      targetModelOffset.set(0, 0, 0);
      group.add(customModelRoot);

      fitCameraToVisibleModel(true);

      return loadedParts.map((p) => ({ id: p.id, label: p.label }));
    };

    sceneApiRef.current.selectPlate = (index: number | null) => {
      if (!customModelRoot || loadedParts.length === 0) return;
      currentPlateIndex = index;
      fitCameraToVisibleModel(true);
    };

    sceneApiRef.current.resetToLogo = () => {
      if (customModelRoot) {
        group.remove(customModelRoot);
        disposeObjectGeometries(customModelRoot);
        customModelRoot = null;
      }
      loadedParts = [];
      currentPlateIndex = null;
      targetModelOffset.set(0, 0, 0);
      kreaLogoMesh.visible = true;
      fitCameraToVisibleModel(true);
    };

    // Trackball 360° with quaternions + smooth inertia + wheel/pinch zoom
    const pointers = new Map<number, { x: number; y: number }>();
    let velX = 0;
    let velY = 0;
    let prevPinchDist = 0;
    const qDeltaY = new THREE.Quaternion();
    const qDeltaX = new THREE.Quaternion();
    const qAuto = new THREE.Quaternion();

    const applyTrackball = (rx: number, ry: number) => {
      qDeltaY.setFromAxisAngle(camUp, rx);
      qDeltaX.setFromAxisAngle(camRight, ry);
      group.quaternion.premultiply(qDeltaY).premultiply(qDeltaX).normalize();
    };

    const pinchDistance = () => {
      const pts = Array.from(pointers.values());
      return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    };

    sceneApiRef.current.centerView = () => {
      velX = 0;
      velY = 0;
      fitCameraToVisibleModel(true);
    };

    const onPointerDown = (e: PointerEvent) => {
      centering = false;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (e.pointerType !== 'touch') {
        try {
          host.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }
      if (pointers.size === 2) {
        prevPinchDist = pinchDistance();
        velX = 0;
        velY = 0;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pointers.size === 1) {
        velX = dx * 0.0085;
        velY = dy * 0.0085;
        applyTrackball(velX, velY);
      } else if (pointers.size === 2) {
        const dist = pinchDistance();
        if (prevPinchDist > 0) {
          targetCamDist = Math.max(
            2.1,
            Math.min(10.5, targetCamDist + (prevPinchDist - dist) * 0.015)
          );
        }
        prevPinchDist = dist;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) prevPinchDist = 0;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      centering = false;
      targetCamDist = Math.max(2.1, Math.min(10.5, targetCamDist + e.deltaY * 0.0032));
    };

    host.addEventListener('pointerdown', onPointerDown);
    host.addEventListener('pointermove', onPointerMove);
    host.addEventListener('pointerup', onPointerUp);
    host.addEventListener('pointercancel', onPointerUp);
    host.addEventListener('wheel', onWheel, { passive: false });

    const resize = () => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      fitCameraToVisibleModel(false);
    };

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(host);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const targets = liveTargetsRef.current;

      if (centering) {
        group.quaternion.slerp(initialQuat, 0.14);
        if (group.quaternion.angleTo(initialQuat) < 0.01) {
          group.quaternion.copy(initialQuat);
          centering = false;
        }
      } else if (pointers.size === 0) {
        if (Math.abs(velX) + Math.abs(velY) > 0.00025) {
          applyTrackball(velX, velY);
          velX *= 0.92;
          velY *= 0.92;
        } else {
          velX = 0;
          velY = 0;
          if (!prefersReduced) {
            qAuto.setFromAxisAngle(axisWorldY, 0.0035);
            group.quaternion.premultiply(qAuto).normalize();
          }
        }
      }

      if (customModelRoot) {
        customModelRoot.position.lerp(targetModelOffset, 0.14);
      }

      camDist += (targetCamDist - camDist) * 0.14;
      camera.position.copy(pivot).addScaledVector(baseCamDir, camDist);
      camera.lookAt(pivot);

      pieceMat.roughness += (targets.roughness - pieceMat.roughness) * 0.16;
      pieceMat.metalness += (targets.metalness - pieceMat.metalness) * 0.16;

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      host.removeEventListener('pointerdown', onPointerDown);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerup', onPointerUp);
      host.removeEventListener('pointercancel', onPointerUp);
      host.removeEventListener('wheel', onWheel);
      sceneApiRef.current = {
        loadBuffer: null,
        selectPlate: null,
        resetToLogo: null,
        centerView: null,
        applyColorImmediate: null,
      };
      if (customModelRoot) {
        disposeObjectGeometries(customModelRoot);
      }
      disposeObjectGeometries(kreaLogoMesh);
      grid.geometry.dispose();
      gridMats.forEach((m) => m.dispose());
      xAxisGeo.dispose();
      xAxisMat.dispose();
      zAxisGeo.dispose();
      zAxisMat.dispose();
      shadowPlaneGeo.dispose();
      shadowPlaneMat.dispose();
      pieceMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [prefersReduced]);

  const handle3DFile = useCallback((file: File | undefined) => {
    if (!file) return;
    const lower = file.name.toLowerCase();
    const is3mf = lower.endsWith('.3mf');
    const isStl = lower.endsWith('.stl');

    if (!is3mf && !isStl) {
      setFileError('Formato no soportado. Subí un archivo .STL o .3MF válido.');
      return;
    }

    if (file.size > MAX_3D_FILE_BYTES) {
      setFileError('El archivo supera el tamaño máximo permitido de 25 MB.');
      return;
    }

    setFileError('');
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const buf = reader.result as ArrayBuffer;
        const loadedPlates = sceneApiRef.current.loadBuffer?.(buf, is3mf ? '3mf' : 'stl') ?? [];
        setUploadedFileName(file.name);
        setPlates(loadedPlates);
        setActivePlateIndex(null);
      } catch {
        setFileError(
          'No pudimos leer ese archivo 3D. Verificá que sea un .STL o .3MF válido y sin daños.'
        );
      }
    };
    reader.onerror = () => {
      setFileError('Hubo un problema al leer el archivo. Intentá nuevamente.');
    };
    reader.readAsArrayBuffer(file);
  }, []);

  const handleSelectPlate = (idx: number | null) => {
    setActivePlateIndex(idx);
    sceneApiRef.current.selectPlate?.(idx);
  };

  const handleResetFile = () => {
    sceneApiRef.current.resetToLogo?.();
    setUploadedFileName('');
    setPlates([]);
    setActivePlateIndex(null);
    setFileError('');
  };

  const showPlateSelector = plates.length >= 2;

  return (
    <section id="prototipo-3d" className="relative overflow-visible bg-white pt-24 pb-24 sm:pt-32 sm:pb-24">
      <div className="mx-auto max-w-[1320px] px-5 sm:px-8 lg:px-12">
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.55, ease: EDITORIAL_EASE }}
          className="mb-10 max-w-4xl"
        >
          <h2 className="font-display text-[clamp(2rem,4.2vw,3.35rem)] font-light leading-[1.08] tracking-[-0.04em] text-krea-tinta md:whitespace-nowrap">
            Probá tu pieza en <span className="font-medium">tiempo real</span>
          </h2>
          <p className="mt-3 max-w-[640px] text-[15.5px] font-light leading-[1.6] text-krea-suave">
            Girá el modelo, compará materiales y elegí cualquier color de filamento, o arrastrá tu
            propio archivo .STL o .3MF para previsualizarlo antes de imprimir.
          </p>
        </motion.div>

        {/* Spline / Framer inspired dark studio window + integrated controls */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.6, delay: 0.06, ease: EDITORIAL_EASE }}
          className="rounded-xl shadow-[0_28px_70px_-14px_rgba(0,0,0,0.42),0_12px_28px_-8px_rgba(0,0,0,0.28),0_2px_6px_rgba(0,0,0,0.14)]"
        >
          <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#111113] text-white">
          {/* Minimal studio window top bar */}
          <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#161618] px-4 py-3 sm:px-5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
              </div>
              <span className="truncate text-[12.5px] font-light text-white/60">
                {uploadedFileName ? uploadedFileName : 'krea-logo.3d'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => sceneApiRef.current.centerView?.()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 text-[12px] font-light text-white/80 transition-colors hover:border-white/25 hover:bg-white/10 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Centrar</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* 3D Interactive Canvas */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragOver(false);
                handle3DFile(e.dataTransfer.files?.[0]);
              }}
              className={cn(
                'relative lg:col-span-7 xl:col-span-8 min-h-[300px] sm:min-h-[440px] lg:min-h-[520px] bg-[#0D0D0F] transition-colors',
                isDragOver && 'ring-2 ring-inset ring-krea-accent/70 bg-[#151211]'
              )}
            >
              <div
                ref={canvasHostRef}
                data-lenis-prevent
                aria-label="Visor 3D interactivo de KREA"
                className="h-full w-full cursor-grab active:cursor-grabbing touch-pan-y md:touch-none"
              />

              {/* Minimalist Floating Plate Selector (ONLY visible when file has >= 2 plates/objects) */}
              {showPlateSelector && (
                <div
                  role="tablist"
                  aria-label="Selector de planchas 3D"
                  className="mobile-touch-scroll no-scrollbar absolute bottom-3.5 left-1/2 z-20 flex max-w-[calc(100%-16px)] -translate-x-1/2 items-center gap-0.5 sm:gap-1 overflow-x-auto rounded-full border border-white/12 bg-[#161618]/88 p-1 shadow-lg backdrop-blur-md"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activePlateIndex === null}
                    onClick={() => handleSelectPlate(null)}
                    className={cn(
                      'shrink-0 rounded-full px-2.5 sm:px-3 py-1 text-[11px] sm:text-[12px] transition-colors duration-150',
                      activePlateIndex === null
                        ? 'bg-krea-accent text-white font-normal'
                        : 'text-white/65 font-light hover:text-white'
                    )}
                  >
                    Todas
                  </button>
                  {plates.map((plate, idx) => {
                    const isActive = activePlateIndex === idx;
                    return (
                      <button
                        key={plate.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => handleSelectPlate(idx)}
                        className={cn(
                          'shrink-0 rounded-full px-2.5 sm:px-3 py-1 text-[11px] sm:text-[12px] transition-colors duration-150',
                          isActive
                            ? 'bg-krea-accent text-white font-normal'
                            : 'text-white/65 font-light hover:text-white'
                        )}
                      >
                        {plate.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Minimal XYZ axis gizmo (hidden on very narrow mobile when plate selector is shown) */}
              <div
                aria-hidden="true"
                className={cn(
                  'pointer-events-none absolute bottom-3.5 right-4 h-10 w-10 items-center justify-center rounded-lg border border-white/[0.08] bg-black/45 backdrop-blur-sm',
                  showPlateSelector ? 'hidden sm:flex' : 'flex'
                )}
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                  <path d="M12 12L12 4" stroke="#22C55E" strokeWidth="1.6" strokeLinecap="round" />
                  <path d="M12 12L20 15" stroke="#D8522E" strokeWidth="1.6" strokeLinecap="round" />
                  <path d="M12 12L5 16" stroke="#3B82F6" strokeWidth="1.6" strokeLinecap="round" />
                  <circle cx="12" cy="12" r="2" fill="#FFFFFF" />
                </svg>
              </div>
            </div>

            {/* Integrated Controls Sidebar */}
            <div className="lg:col-span-5 xl:col-span-4 flex flex-col justify-between gap-6 border-t lg:border-t-0 lg:border-l border-white/[0.08] bg-[#151517] p-6 sm:p-7">
              <div className="flex flex-col gap-6">
                {/* Material */}
                <div>
                  <span className="block text-[12.5px] font-light text-white/55 mb-2.5">
                    Material
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {(['PLA', 'PETG'] as const).map((mat) => {
                      const active = material === mat;
                      return (
                        <button
                          key={mat}
                          type="button"
                          onClick={() => setMaterial(mat)}
                          className={cn(
                            'rounded-lg border px-4 py-2.5 text-[13.5px] transition-all duration-150',
                            active
                              ? 'border-krea-accent bg-krea-accent text-white font-normal'
                              : 'border-white/12 bg-white/[0.03] text-white/75 font-light hover:border-white/25 hover:text-white'
                          )}
                        >
                          {mat}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Free Color Picker (2D Spectrum Map + Hue + Synced HEX & RGB) */}
                <FilamentColorPicker value={filamentHex} onChange={handleColorChange} />

                {/* Compact .STL / .3MF uploader */}
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".stl,.3mf"
                    hidden
                    onChange={(e) => {
                      handle3DFile(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />

                  {uploadedFileName ? (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-krea-accent/40 bg-krea-accent/10 px-3.5 py-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <Box className="h-4 w-4 shrink-0 text-krea-accent" />
                        <span className="truncate text-[13px] font-normal text-white">
                          {uploadedFileName}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleResetFile}
                        aria-label="Volver al logo de KREA"
                        className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[12px] font-light text-white/75 hover:bg-white/10 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Logo KREA</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDragOver(true);
                      }}
                      onDragLeave={() => setIsDragOver(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDragOver(false);
                        handle3DFile(e.dataTransfer.files?.[0]);
                      }}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-lg border px-3.5 py-3 text-left transition-colors',
                        isDragOver
                          ? 'border-krea-accent/60 bg-krea-accent/10'
                          : 'border-white/10 bg-white/[0.04] hover:border-white/25 hover:bg-white/[0.07]'
                      )}
                    >
                      <Upload className="h-4 w-4 shrink-0 text-krea-accent" />
                      <span className="text-[13px] font-light leading-snug text-white/80">
                        Subir archivo <span className="font-normal text-white">.STL</span> o{' '}
                        <span className="font-normal text-white">.3MF</span>
                      </span>
                    </button>
                  )}

                  {fileError && (
                    <div
                      role="alert"
                      className="mt-2.5 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] font-light text-red-200"
                    >
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
                      <span>{fileError}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Primary CTA */}
              <a
                href={NEGOCIO.link}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => openInstagramDM(e)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-krea-accent px-5 py-3.5 text-[14.5px] font-normal text-white transition-colors duration-200 hover:bg-krea-accent-dark"
              >
                <span>Consultá tu pedido</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
