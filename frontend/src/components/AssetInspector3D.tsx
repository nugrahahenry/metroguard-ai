import { createFrameScheduler } from "./assetStudio/frameScheduler";
import { useExperience } from "../experience";
import { tr } from "../display";
import { useLayoutEffect } from "react";
import { useMotion, usePlaybackMotion } from "../motion";
import { createTelemetryMotion, motionGate, type MotionGate } from "./assetStudio/telemetryMotion";
import { buildRollingStock, buildApuAssembly } from "./assetStudio/geometry";
import "./assetStudio/assetStudio.css";
import { useTheme, type RenderPalette } from "../theme";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  Activity,
  AlertTriangle,
  Box,
  ChevronRight,
  Cog,
  Columns2,
  Droplets,
  Gauge,
  GitBranch,
  Layers,
  RotateCcw,
  TrainFront,
  Zap,
} from "lucide-react";
import { APU_COMPONENTS, ApuComponentId, TOKENS } from "../tokens";
import { ReplayWindowRow } from "../types";
import { formatNum } from "../utils";
import { DetectionBadge, OperatingStateBadge } from "./StatusBadges";

type StageImpactLevel = "high" | "watch";
type StageImpactMap = Partial<Record<ApuComponentId, { level: StageImpactLevel; cueEn: string; cueId: string }>>;

const COMPONENT_ICONS: Record<ApuComponentId, typeof TrainFront> = {
  train_body: TrainFront,
  motor_drive: Zap,
  compressor_unit: Cog,
  cyclonic_separator: Droplets,
  dryer_towers: Columns2,
  reservoir_tanks: Gauge,
  pneumatic_panel: GitBranch,
};

const APU_STAGE_ORDER: Array<{ id: ApuComponentId; shortEn: string; shortId: string }> = [
  { id: "motor_drive", shortEn: "Motor", shortId: "Motor" },
  { id: "compressor_unit", shortEn: "Compressor", shortId: "Kompresor" },
  { id: "cyclonic_separator", shortEn: "Separator", shortId: "Separator" },
  { id: "dryer_towers", shortEn: "Dryer", shortId: "Pengering" },
  { id: "reservoir_tanks", shortEn: "Reservoirs", shortId: "Tangki" },
  { id: "pneumatic_panel", shortEn: "Panel", shortId: "Panel" },
];

/**
 * Deterministic illustrative heuristic mapping active anomaly/warning signals to
 * candidate APU stages for operator inspection focus. Not physical damage diagnosis.
 */
function inferAffectedStages(current?: ReplayWindowRow, syncing = false): StageImpactMap {
  if (!current || syncing) return {};
  const st = current.detection_status;
  if (st !== "anomaly" && st !== "warning") return {};
  const result: StageImpactMap = {};
  const deficit = typeof current.active_recovery_deficit === "number" ? current.active_recovery_deficit : 0;
  const res = typeof current.Reservoirs_mean === "number" ? current.Reservoirs_mean : 9;
  const tp2 = typeof current.TP2_mean === "number" ? current.TP2_mean : 9;
  const tp3 = typeof current.TP3_mean === "number" ? current.TP3_mean : 9;
  const lps = typeof current.LPS_max === "number" ? current.LPS_max : 0;
  const dv = typeof current.DV_pressure_mean === "number" ? current.DV_pressure_mean : 0;
  const h1 = typeof current.H1_mean === "number" ? current.H1_mean : 0;
  const motorA = typeof current.Motor_current_mean === "number" ? current.Motor_current_mean : 0;
  const oilT = typeof current.Oil_temperature_mean === "number" ? current.Oil_temperature_mean : 70;
  const compVal = typeof current.COMP_mean === "number" ? current.COMP_mean : 0;

  if (deficit > 0.35 || res < 7.6) {
    result.reservoir_tanks = {
      level: st === "anomaly" ? "high" : "watch",
      cueEn: "Pressure recovery lags behind normal expectation",
      cueId: "Pemulihan tekanan tangki lebih lambat dari pola normal",
    };
  }
  if (lps >= 0.5 || tp3 < 7.6) {
    result.pneumatic_panel = {
      level: lps >= 0.5 ? "high" : "watch",
      cueEn: lps >= 0.5 ? "Low-pressure signal active (<7 bar)" : "Downstream panel pressure drop",
      cueId: lps >= 0.5 ? "Sinyal tekanan rendah aktif (<7 bar)" : "Penurunan tekanan pada jalur distribusi",
    };
  }
  if (dv > 1.2 || h1 > 1.2) {
    result.dryer_towers = {
      level: "watch",
      cueEn: "Elevated dryer / separator discharge drop",
      cueId: "Peningkatan beda tekanan regenerasi pengering",
    };
  }
  if (tp2 < 7.6 || (motorA > 5.0 && compVal > 0.8 && deficit > 0.25)) {
    result.compressor_unit = {
      level: st === "anomaly" ? "high" : "watch",
      cueEn: "Compression outlet pressure lagging load",
      cueId: "Tekanan keluaran kompresor belum mengimbangi beban",
    };
  }
  if (motorA >= 8.5 || oilT >= 86) {
    result.motor_drive = {
      level: "watch",
      cueEn: "High motor current draw or elevated oil temperature",
      cueId: "Arus motor tinggi atau suhu oli meningkat",
    };
  }
  if (Object.keys(result).length === 0) {
    result.reservoir_tanks = {
      level: st === "anomaly" ? "high" : "watch",
      cueEn: "Primary recovery monitoring target",
      cueId: "Target utama pemantauan pemulihan tekanan",
    };
    result.compressor_unit = {
      level: "watch",
      cueEn: "Upstream air supply stage",
      cueId: "Tahap suplai tekanan udara",
    };
  }
  return result;
}

interface AssetInspector3DProps {
  current?: ReplayWindowRow;
  selectedId: ApuComponentId;
  onSelectComponent: (id: ApuComponentId) => void;
  compact?: boolean;
  syncing?: boolean;
}

function isWebGLSupported(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("webgl2");
    if (!context) return false;
    context.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export function AssetInspector3D({
  current,
  selectedId,
  onSelectComponent,
  compact = false,
  syncing = false,
}: AssetInspector3DProps) {
  const { palette } = useTheme();
  const { locale, role } = useExperience();
  const requestRenderRef = useRef<(() => void) | null>(null);
  const studioPaletteRef = useRef(palette);
  const applyStudioThemeRef = useRef<((next: RenderPalette) => void) | null>(null);
  useEffect(() => {
    studioPaletteRef.current = palette;
    applyStudioThemeRef.current?.(palette);
    requestRenderRef.current?.();
  }, [palette]);
  const studioRef = useRef<HTMLDivElement | null>(null);
  const visibilityRef = useRef<((mode: "train" | "apu" | "component", id: ApuComponentId, isolate: boolean) => void) | null>(null);
  const [assemblyMode, setAssemblyMode] = useState(false);
  const [isolated, setIsolated] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [fullscreenNotice, setFullscreenNotice] = useState("");
  const studioMode = selectedId !== "train_body" ? "component" : assemblyMode ? "apu" : "train";
  const { reduced, quality } = useMotion();
  const playing = usePlaybackMotion();
  const gateRef = useRef<MotionGate>({ playing, reduced, syncing, current, studioMode, selectedId, isolated: isolated && studioMode === "component" });
  const qualityRef = useRef(quality);
  useLayoutEffect(() => {
    gateRef.current = { playing, reduced, syncing, current, studioMode, selectedId, isolated: isolated && studioMode === "component" };
    qualityRef.current = quality;
    requestRenderRef.current?.();
  }, [playing, reduced, syncing, current, studioMode, selectedId, isolated, quality]);

  useEffect(() => {
    const update = () => setExpanded(document.fullscreenElement === studioRef.current);
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);

  const toggleFullscreen = async () => {
    setFullscreenNotice("");
    try {
      if (document.fullscreenElement === studioRef.current) {
        await document.exitFullscreen();
      } else if (studioRef.current?.requestFullscreen) {
        await studioRef.current.requestFullscreen();
      } else {
        setFullscreenNotice("Fullscreen is unavailable in this browser.");
      }
    } catch {
      setFullscreenNotice("Fullscreen is unavailable in this browser.");
    }
  };

  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglAvailable, setWebglAvailable] = useState<boolean>(() => isWebGLSupported());
  const [viewMode, setViewMode] = useState<"3d" | "2d">(() => (webglAvailable ? "3d" : "2d"));
  const [hoveredId, setHoveredId] = useState<ApuComponentId | null>(null);

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const transitionRef = useRef<{
    active: boolean;
    targetPos: THREE.Vector3;
    targetLook: THREE.Vector3;
  }>({
    active: false,
    targetPos: new THREE.Vector3(7.6, 3.6, 8.8),
    targetLook: new THREE.Vector3(0, 0.7, 0),
  });
  const meshesRef = useRef<Map<ApuComponentId, THREE.Mesh[]>>(new Map());
  const statusRingRef = useRef<THREE.Mesh | null>(null);
  const affectedRef = useRef<StageImpactMap>({});

  const affectedStages = inferAffectedStages(current, syncing);
  affectedRef.current = affectedStages;
  const affectedKeys = Object.keys(affectedStages).sort().join(",");
  const activeOpState = (current?.operating_state ?? current?.window_state ?? "unknown").toLowerCase();
  const isAirflowRunning = !syncing && current && (activeOpState === "loaded" || activeOpState === "starting" || activeOpState === "offloaded");

  const selectedSpec = APU_COMPONENTS.find((c) => c.id === selectedId) ?? APU_COMPONENTS[0];
  const SelectedIcon = COMPONENT_ICONS[selectedSpec.id];

  const triggerCameraFocus = (id: ApuComponentId) => {
    const spec = APU_COMPONENTS.find((c) => c.id === id) ?? APU_COMPONENTS[0];
    transitionRef.current = {
      active: true,
      targetPos: new THREE.Vector3(...spec.cameraPos),
      targetLook: new THREE.Vector3(...spec.cameraTarget),
    };
    requestRenderRef.current?.();
  };

  useEffect(() => {
    if (viewMode !== "3d" || !webglAvailable) return;
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 340;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(studioPaletteRef.current.scene);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(7.6, 3.6, 8.8);
    cameraRef.current = camera;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    } catch {
      setWebglAvailable(false);
      setViewMode("2d");
      return;
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qualityRef.current === "low" ? 1 : 1.5));
    renderer.shadowMap.enabled = qualityRef.current !== "low";
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minDistance = 0.85;
    controls.maxDistance = 16;
    controls.target.set(0, 0.7, 0);
    controlsRef.current = controls;

    // Studio-style lighting (no cyberpunk neon)
    const ambientLight = new THREE.AmbientLight("#DCE4EA", studioPaletteRef.current.ambientIntensity);
    scene.add(ambientLight);
    const keyLight = new THREE.DirectionalLight("#FFFFFF", studioPaletteRef.current.keyIntensity);
    keyLight.position.set(6, 10, 8);
    keyLight.castShadow = qualityRef.current !== "low";
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -6;
    keyLight.shadow.camera.right = 6;
    keyLight.shadow.camera.top = 5;
    keyLight.shadow.camera.bottom = -5;
    keyLight.shadow.camera.far = 28;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight("#00A9D6", studioPaletteRef.current.rimIntensity);
    rimLight.position.set(-7, 4, -5);
    scene.add(rimLight);

    // Studio inspection plinth & subtle rail tracks
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 14),
      new THREE.MeshStandardMaterial({ color: studioPaletteRef.current.floor, roughness: 0.9, metalness: 0.1 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.35;
    floor.receiveShadow = true;
    scene.add(floor);

    let grid = new THREE.GridHelper(18, 18, studioPaletteRef.current.gridMajor, studioPaletteRef.current.gridMinor);
    grid.position.y = -0.34;
    scene.add(grid);
    const disposeGrid = (helper: THREE.GridHelper) => {
      helper.geometry.dispose();
      const materials = Array.isArray(helper.material) ? helper.material : [helper.material];
      materials.forEach((material) => material.dispose());
    };
    // Theme changes do not recreate the scene or change camera, selection or replay cursor.
    applyStudioThemeRef.current = (next) => {
      (scene.background as THREE.Color).set(next.scene);
      floor.material.color.set(next.floor);
      ambientLight.intensity = next.ambientIntensity;
      keyLight.intensity = next.keyIntensity;
      rimLight.intensity = next.rimIntensity;
      scene.remove(grid);
      disposeGrid(grid);
      grid = new THREE.GridHelper(18, 18, next.gridMajor, next.gridMinor);
      grid.position.y = -0.34;
      scene.add(grid);
    };

    for (const rz of [-0.52, 0.52]) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(11.5, 0.07, 0.07),
        new THREE.MeshStandardMaterial({ color: "#64748B", metalness: 0.75, roughness: 0.3 })
      );
      rail.position.set(0, -0.3, rz);
      scene.add(rail);
    }

    const meshMap = new Map<ApuComponentId, THREE.Mesh[]>();
    const register = (id: ApuComponentId, mesh: THREE.Mesh) => {
      mesh.userData.componentId = id;
      const arr = meshMap.get(id) ?? [];
      arr.push(mesh);
      meshMap.set(id, arr);
      scene.add(mesh);
    };

    // Original procedural asset geometry, with the existing sensor mappings.
    buildRollingStock(register);
    const piping = buildApuAssembly(register, scene);
    const telemetryMotion = createTelemetryMotion(scene, piping);

    // Neutral studio indicator: global model status, not a component diagnosis.
    const statusRing = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 16, 12),
      new THREE.MeshStandardMaterial({
        color: TOKENS.status.unknown,
        emissive: TOKENS.status.unknown,
        emissiveIntensity: 0.45,
      })
    );
    statusRing.position.set(3.8, 0.05, 1.25);
    scene.add(statusRing);
    statusRingRef.current = statusRing;

    visibilityRef.current = (mode, id, isolate) => {
      meshMap.forEach((meshes, componentId) => {
        const show = componentId === "train_body"
          ? mode === "train"
          : mode !== "component" || !isolate || componentId === id;
        meshes.forEach(mesh => { mesh.visible = show; });
      });
      piping.forEach(pipe => { pipe.visible = mode !== "component" || !isolate; });
    };

    meshesRef.current = meshMap;

    // Raycasting for hover & click component selection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const allPickable = Array.from(meshMap.values()).flat();

    const getHitComponent = (ev: PointerEvent): ApuComponentId | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(allPickable.filter(mesh => mesh.visible), false);
      if (hits.length > 0) {
        return (hits[0].object.userData.componentId as ApuComponentId) ?? null;
      }
      return null;
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (ev.buttons !== 0) scheduler.request();
      const hit = getHitComponent(ev);
      setHoveredId(hit);
      renderer.domElement.style.cursor = hit ? "pointer" : "grab";
    };

    let downPos = { x: 0, y: 0 };
    const onPointerDown = (ev: PointerEvent) => {
      downPos = { x: ev.clientX, y: ev.clientY };
      // Cancel auto-transition when user drags orbit manually
      transitionRef.current.active = false;
      scheduler.request();
    };
    const onPointerUp = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - downPos.x, ev.clientY - downPos.y);
      if (dist < 5) {
        const hit = getHitComponent(ev);
        if (hit) onSelectComponent(hit);
      }
    };

    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 340;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRenderRef.current?.();
    };
    window.addEventListener("resize", onResize);
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);
    const clearHover = () => setHoveredId(null);
    renderer.domElement.addEventListener("pointerleave", clearHover);

    let lastFrame = 0;
    let appliedQuality = qualityRef.current;
    const scheduler = createFrameScheduler({
      request: callback => requestAnimationFrame(callback),
      cancel: id => cancelAnimationFrame(id),
    }, now => {
      const low = qualityRef.current === "low";
      const motion = motionGate(gateRef.current);
      const moving = motion.motor || motion.flow || transitionRef.current.active;
      if (moving && lastFrame && low && now - lastFrame < 30 && appliedQuality === qualityRef.current) return true;
      const delta = lastFrame && now - lastFrame < 150 ? Math.min((now - lastFrame) / 1000, 0.05) : 0;
      lastFrame = now;
      if (appliedQuality !== qualityRef.current) {
        appliedQuality = qualityRef.current;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1 : 1.5));
        renderer.shadowMap.enabled = !low;
        keyLight.castShadow = !low;
        // Three.js selects the required shader variant; avoid invalidating every material.
      }
      telemetryMotion.update(delta, gateRef.current);
      if (!gateRef.current.reduced && (motion.motor || motion.flow)) {
        const pulse = 0.24 + 0.18 * Math.sin(now * 0.0055);
        meshesRef.current.forEach((meshes, id) => {
          const imp = affectedRef.current[id];
          if (imp && id !== selectedId && id !== hoveredId && id !== "train_body") {
            meshes.forEach((m) => {
              const mat = m.material as THREE.MeshStandardMaterial;
              mat.emissive.set(imp.level === "high" ? TOKENS.status.anomaly : TOKENS.status.warning);
              mat.emissiveIntensity = pulse;
            });
          }
        });
      }
      if (transitionRef.current.active && gateRef.current.reduced) {
        camera.position.copy(transitionRef.current.targetPos);
        controls.target.copy(transitionRef.current.targetLook);
        transitionRef.current.active = false;
      }
      if (transitionRef.current.active) {
        camera.position.lerp(transitionRef.current.targetPos, 0.085);
        controls.target.lerp(transitionRef.current.targetLook, 0.085);
        if (camera.position.distanceTo(transitionRef.current.targetPos) < 0.04 &&
            controls.target.distanceTo(transitionRef.current.targetLook) < 0.04) {
          camera.position.copy(transitionRef.current.targetPos);
          controls.target.copy(transitionRef.current.targetLook);
          transitionRef.current.active = false;
        }
      }
      controls.update();
      renderer.render(scene, camera);
      return motion.motor || motion.flow || transitionRef.current.active;
    });
    requestRenderRef.current = scheduler.request;
    // Wake idle scheduler when OrbitControls starts/wheels/drags, then continue through damping "change" tail.
    controls.addEventListener("start", scheduler.request);
    controls.addEventListener("change", scheduler.request);
    controls.addEventListener("end", scheduler.request);
    renderer.domElement.addEventListener("wheel", scheduler.request, { passive: true });
    const onVisibility = () => {
      lastFrame = 0;
      scheduler.setVisible(!document.hidden);
    };
    document.addEventListener("visibilitychange", onVisibility);
    onVisibility();

    return () => {
      requestRenderRef.current = null;
      controls.removeEventListener("start", scheduler.request);
      controls.removeEventListener("change", scheduler.request);
      controls.removeEventListener("end", scheduler.request);
      renderer.domElement.removeEventListener("wheel", scheduler.request);
      document.removeEventListener("visibilitychange", onVisibility);
      scheduler.dispose();
      window.removeEventListener("resize", onResize);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerleave", clearHover);
      visibilityRef.current = null;
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      applyStudioThemeRef.current = null;
      controls.dispose();
      // Dispose resources owned by the previous viewport (also covers StrictMode remounts).
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
      meshesRef.current.clear();
      statusRingRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [viewMode, webglAvailable, onSelectComponent]);

  // Update status indicator color in 3D scene without resetting camera
  useEffect(() => {
    const ring = statusRingRef.current;
    if (!ring) return;
    const mat = ring.material as THREE.MeshStandardMaterial;
    const st = syncing ? "unknown" : current?.detection_status ?? "unknown";
    const hex =
      st === "anomaly"
        ? TOKENS.status.anomaly
        : st === "warning"
        ? TOKENS.status.warning
        : st === "no_alarm"
        ? TOKENS.status.normal
        : TOKENS.status.unknown;
    mat.color.set(hex);
    mat.emissive.set(hex);
    requestRenderRef.current?.();
  }, [current?.detection_status, syncing, viewMode, webglAvailable, onSelectComponent]);

  // Highlight selected/hovered/affected meshes
  useEffect(() => {
    const impacted = affectedRef.current;
    meshesRef.current.forEach((meshes, id) => {
      const isSel = id === selectedId && id !== "train_body";
      const isHov = id === hoveredId && id !== "train_body";
      const imp = impacted[id];
      meshes.forEach((m) => {
        const mat = m.material as THREE.MeshStandardMaterial;
        if (isSel) {
          mat.emissive.set("#F5C400");
          mat.emissiveIntensity = 0.42;
        } else if (isHov) {
          mat.emissive.set("#00A9D6");
          mat.emissiveIntensity = 0.3;
        } else if (imp) {
          mat.emissive.set(imp.level === "high" ? TOKENS.status.anomaly : TOKENS.status.warning);
          mat.emissiveIntensity = imp.level === "high" ? 0.36 : 0.24;
        } else {
          mat.emissive.set("#000000");
          mat.emissiveIntensity = 0.0;
        }
      });
    });
    requestRenderRef.current?.();
  }, [selectedId, hoveredId, affectedKeys, viewMode, webglAvailable, onSelectComponent]);

  // Apply visibility and focus after construction; never change replay cursor.
  useEffect(() => {
    visibilityRef.current?.(studioMode, selectedId, isolated);
    requestRenderRef.current?.();
  }, [studioMode, selectedId, isolated, viewMode, webglAvailable, onSelectComponent]);

  useEffect(() => {
    if (studioMode === "apu") {
      transitionRef.current = {
        active: true,
        targetPos: new THREE.Vector3(4.0, 2.5, 5.4),
        targetLook: new THREE.Vector3(0.3, 0.30, 0.1),
      };
    } else {
      triggerCameraFocus(selectedId);
    }
    requestRenderRef.current?.();
  }, [studioMode, selectedId, viewMode, webglAvailable, onSelectComponent]);

  const formatMetric = (key: string, decimals: number): string => {
    if (!current) return "—";
    const val = (current as unknown as Record<string, unknown>)[key];
    if (typeof val !== "number" || !Number.isFinite(val)) return "Unavailable";
    return formatNum(val, decimals, "Unavailable");
  };

  return (
    <div ref={studioRef} className="card asset-studio-card" data-testid="asset-inspector-card" data-studio-mode={studioMode}>
      <div className="card-title">
        <span>
          {tr(locale, "Asset inspection studio · Historical replay", "Studio inspeksi aset · Replay historis")}
        </span>
        <div style={{ display: "flex", gap: 6 }}>
          <button
            className="btn"
            data-testid="toggle-3d-2d-btn"
            disabled={!webglAvailable}
            onClick={() => setViewMode((v) => (v === "3d" ? "2d" : "3d"))}
            title={tr(locale, "Switch between interactive 3D and 2D APU schematic", "Beralih antara skema APU 3D dan 2D")}
          >
            {viewMode === "3d" ? <Layers size={14} /> : <Box size={14} />}
            {!webglAvailable ? tr(locale, "2D schematic · WebGL unavailable", "Skema 2D · WebGL tidak tersedia") : viewMode === "3d" ? tr(locale, "2D Schematic", "Skema 2D") : tr(locale, "3D View", "Tampilan 3D")}
          </button>
          <button
            className="btn"
            data-testid="reset-camera-btn"
            onClick={() => {
              setAssemblyMode(false);
              setIsolated(false);
              onSelectComponent("train_body");
              triggerCameraFocus("train_body");
            }}
          >
            <RotateCcw size={14} /> {tr(locale, "Reset Camera", "Reset kamera")}
          </button>
        </div>
      </div>

      <div className="asset-studio-toolbar" aria-label="Asset inspection mode">
        <button type="button" className="btn" data-testid="studio-full-train"
          aria-pressed={studioMode === "train"}
          onClick={() => {
            setAssemblyMode(false);
            setIsolated(false);
            onSelectComponent("train_body");
            triggerCameraFocus("train_body");
          }}>
          <Box size={14} /> {tr(locale, "Full train", "Kereta utuh")}        </button>
        <button type="button" className="btn" data-testid="studio-apu-assembly"
          aria-pressed={studioMode === "apu"}
          onClick={() => {
            setAssemblyMode(true);
            setIsolated(false);
            onSelectComponent("train_body");
          }}>
          <Layers size={14} /> {tr(locale, "APU assembly", "Sistem APU")}        </button>
        <button type="button" className="btn" data-testid="studio-isolate-component"
          disabled={studioMode !== "component" || viewMode !== "3d" || !webglAvailable}
          aria-pressed={studioMode === "component" && isolated}
          onClick={() => setIsolated(value => !value)}>
          {isolated && studioMode === "component" ? tr(locale, "Show assembly", "Tampilkan sistem") : tr(locale, "Isolate component", "Isolasi komponen")}
        </button>
        <button type="button" className="btn" data-testid="studio-fullscreen"
          aria-pressed={expanded} onClick={() => void toggleFullscreen()}>
          {expanded ? tr(locale, "Exit fullscreen", "Keluar layar penuh") : tr(locale, "Fullscreen", "Layar penuh")}
        </button>
      </div>
      <div className="asset-studio-breadcrumb" data-testid="studio-breadcrumb" aria-label={tr(locale, "Inspection hierarchy", "Hierarki inspeksi")}>
        <button
          type="button"
          className={studioMode === "train" ? "" : "breadcrumb-link"}
          disabled={studioMode === "train"}
          style={studioMode === "train" ? { background: "transparent", border: "none", padding: 0, font: "inherit", fontWeight: 700, color: "var(--ui-text)" } : undefined}
          onClick={() => {
            setAssemblyMode(false);
            setIsolated(false);
            onSelectComponent("train_body");
            triggerCameraFocus("train_body");
          }}
        >
          {tr(locale, "Rolling stock (APU underfloor)", "Armada kereta (APU di bawah lantai)")}
        </button>
        {studioMode !== "train" && (
          <>
            <span aria-hidden="true">›</span>
            {studioMode === "component" ? (
              <button
                type="button"
                className="breadcrumb-link"
                onClick={() => {
                  setAssemblyMode(true);
                  setIsolated(false);
                  onSelectComponent("train_body");
                }}
              >
                {tr(locale, "Air Production Unit", "Unit produksi udara")}
              </button>
            ) : (
              <strong>{tr(locale, "Air Production Unit", "Unit produksi udara")}</strong>
            )}
          </>
        )}
        {studioMode === "component" && <><span aria-hidden="true">›</span><strong>{selectedSpec.name}</strong></>}
      </div>

      <div className={`asset-studio-grid ${compact ? "" : "grid-asymmetric"}`} style={{ gap: 14 }}>
        {/* Viewport: 3D Three.js or 2D Schematic Fallback */}
        <div
          className="asset-studio-viewport"
          style={{
            borderRadius: 8,
            overflow: "hidden",
            border: "1px solid var(--ui-border)",
            backgroundColor: "var(--ui-scene)",
            position: "relative",
          }}
        >
          {viewMode === "3d" && webglAvailable ? (
            <div
              ref={mountRef}
              data-testid="threejs-viewport"
              style={{ width: "100%", height: compact ? 260 : 340 }}
            />
          ) : (
            <svg
              data-testid="schematic-2d-fallback"
              viewBox="0 0 760 280"
              style={{ width: "100%", height: compact ? 260 : 340, display: "block" }}
            >
              <rect x="20" y="25" width="720" height="105" rx="14" fill="var(--ui-soft)" fillOpacity="0.10" stroke="var(--ui-muted)" strokeOpacity="0.55" />
              <rect x="20" y="96" width="720" height="16" fill="#F5C400" />
              <text x="36" y="65" fill="var(--ui-text)" fontSize="14" fontWeight="bold">
                PORTO METRO SILVER-YELLOW CONSIST (2D APU SCHEMATIC FALLBACK)
              </text>
              {[
                { id: "motor_drive" as ApuComponentId, x: 70, w: 95, label: tr(locale, "Motor Drive", "Motor"), col: "#475569" },
                { id: "compressor_unit" as ApuComponentId, x: 180, w: 100, label: tr(locale, "Compressor", "Kompresor"), col: "#64748B" },
                { id: "cyclonic_separator" as ApuComponentId, x: 295, w: 85, label: "Separator", col: "#007C82" },
                { id: "dryer_towers" as ApuComponentId, x: 395, w: 100, label: tr(locale, "Dryer Towers", "Pengering"), col: "#00A9D6" },
                { id: "reservoir_tanks" as ApuComponentId, x: 510, w: 105, label: tr(locale, "Reservoirs", "Tangki"), col: "#94A3B8" },
                { id: "pneumatic_panel" as ApuComponentId, x: 630, w: 85, label: tr(locale, "Panel / LPS", "Panel"), col: "#354654" },
              ].map((b) => {
                const active = selectedId === b.id;
                const impact = affectedStages[b.id];
                return (
                  <g
                    key={b.id}
                    onClick={() => onSelectComponent(b.id)}
                    style={{ cursor: "pointer" }}
                  >
                    <rect
                      className={impact ? "schematic-stage-affected" : undefined}
                      x={b.x}
                      y={165}
                      width={b.w}
                      height={74}
                      rx={8}
                      fill={b.col}
                      fillOpacity={0.85}
                      stroke={active ? "var(--ui-accent-text)" : impact ? (impact.level === "high" ? TOKENS.status.anomaly : TOKENS.status.warning) : "var(--ui-muted)"}
                      strokeWidth={active || impact ? 3 : 1}
                    />
                    <text x={b.x + b.w / 2} y={206} textAnchor="middle" fill={b.col === "#94A3B8" || b.col === "#00A9D6" ? "#102537" : "#F5F8FA"} fontSize="11" fontWeight="bold">
                      {b.label}
                    </text>
                  </g>
                );
              })}
              <line
                className={isAirflowRunning ? "schematic-flow-line" : undefined}
                x1="165"
                y1="202"
                x2="630"
                y2="202"
                stroke={Object.keys(affectedStages).length > 0 ? TOKENS.status.warning : "#00A9D6"}
                strokeWidth="2.4"
                strokeDasharray="6 4"
              />
            </svg>
          )}
          <div
            style={{
              position: "absolute",
              bottom: 8,
              left: 10,
              fontSize: 10,
              color: "var(--ui-muted)",
              background: "var(--ui-surface)",
              padding: "3px 8px",
              borderRadius: 5,
            }}
          >
            {viewMode === "3d"
              ? studioMode === "train"
                ? tr(locale, "APU mounted underneath train floor · Click APU assembly or drag to orbit · Scroll to zoom", "APU berada di bawah lantai kereta · Klik Sistem APU atau geser untuk orbit · Scroll untuk zoom")
                : tr(locale, "Drag to orbit · Scroll to zoom · Click APU module to focus", "Geser untuk orbit · Scroll untuk zoom · Klik modul APU untuk fokus")
              : tr(locale, "2D Fallback Mode (WebGL-independent) · Click module to inspect", "Mode fallback 2D (independen dari WebGL) · Klik modul untuk memeriksa")}
          </div>
        </div>

        {/* Selected Component Sensor Inspector */}
        <div
          className="asset-studio-inspector-panel"
          data-testid="component-sensor-panel"
          style={{
            background: "var(--ui-inset)",
            border: "1px solid rgba(220,228,234,0.12)",
            borderRadius: 8,
            padding: 12,
            display: "flex",
            flexDirection: "column",
            gap: 10,
            marginTop: compact ? 10 : 0,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
              <span className="apu-header-icon" aria-hidden="true">
                <SelectedIcon size={17} />
              </span>
              <div>
                <div style={{ fontSize: 11, color: "var(--ui-accent-text)", fontWeight: 700 }}>
                  {tr(locale, selectedSpec.subsystem, selectedSpec.subsystemId)}
                </div>
                <div style={{ fontSize: 15, fontWeight: 700, color: "var(--ui-text)" }}>
                  {studioMode === "apu"
                    ? tr(locale, "APU system overview", "Ringkasan sistem APU")
                    : tr(locale, selectedSpec.name, selectedSpec.nameId)}
                </div>
              </div>
            </div>
            {syncing && current ? (
              <span className="badge" style={{ color: "var(--ui-cyan)", backgroundColor: "rgba(0,169,214,0.14)" }}>
                {tr(locale, "LAST CONFIRMED", "TERAKHIR TERKONFIRMASI")}
              </span>
            ) : !current ? (
              <span className="badge" style={{ color: "var(--ui-muted)", backgroundColor: "var(--ui-control)" }}>
                {tr(locale, "WAITING", "MENUNGGU")}
              </span>
            ) : (
              <OperatingStateBadge state={current.operating_state ?? current.window_state} />
            )}
          </div>

          {syncing && current ? (
            <span className="badge" data-testid="detection-status-badge" data-sync-state="syncing" style={{ color: "var(--ui-cyan)", backgroundColor: "rgba(0,169,214,0.14)" }}>
              {tr(locale, "Last confirmed", "Terakhir terkonfirmasi")}: {current.detection_status ?? "unknown"} · {tr(locale, "pending update", "menunggu pembaruan")}
            </span>
          ) : !current ? (
            <span className="badge" data-testid="detection-status-badge" data-sync-state="syncing" style={{ color: "var(--ui-cyan)", backgroundColor: "rgba(0,169,214,0.14)" }}>
              {tr(locale, "Synchronizing confirmed snapshot...", "Menyelaraskan snapshot terkonfirmasi...")}
            </span>
          ) : (
            <DetectionBadge status={current.detection_status} />
          )}

          <div style={{ fontSize: 12, color: "var(--ui-soft)", lineHeight: 1.45 }}>
            {studioMode === "apu"
              ? tr(locale, "Select any component to inspect its associated historical sensor readings. Geometry and routing are illustrative.", "Pilih komponen untuk memeriksa bacaan sensor historis terkait. Geometri dan jalur bersifat ilustratif.")
              : tr(locale, selectedSpec.description, selectedSpec.descriptionId)}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {selectedSpec.sensors.map((s) => (
              <div
                key={s.key}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "7px 10px",
                  borderRadius: 6,
                  background: "var(--ui-control)",
                  border: "1px solid rgba(220,228,234,0.08)",
                }}
              >
                <span style={{ fontSize: 12, color: "var(--ui-soft)", display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <Activity size={12} color="var(--ui-cyan)" />
                  {role === "researcher" ? s.label : tr(locale, s.label, s.labelId)}
                </span>
                <span className="font-mono-num" style={{ fontSize: 13, fontWeight: 600, color: "var(--ui-cyan)" }}>
                  {formatMetric(s.key, s.decimals)} {s.unit}
                </span>
              </div>
            ))}
          </div>

          {/* Interactive Pneumatic Stage Flow & Assumed Impact Pulse */}
          <div className={`apu-impact-flow ${Object.keys(affectedStages).length > 0 ? "has-impact" : ""}`} data-testid="apu-impact-flow">
            <div className="apu-impact-head">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                {Object.keys(affectedStages).length > 0 ? (
                  <AlertTriangle size={12} className="apu-impact-icon" />
                ) : (
                  <Activity size={12} color="var(--ui-cyan)" />
                )}
                {Object.keys(affectedStages).length > 0
                  ? tr(locale, "Assumed affected stage(s) from model cues", "Indikasi komponen terdampak (asumsi engine)")
                  : tr(locale, "Pneumatic stage flow (normal expectation)", "Alur tahap pneumatik APU (normal)")}
              </span>
            </div>
            <div className="apu-flow-strip">
              {APU_STAGE_ORDER.map((st, idx) => {
                const StageIcon = COMPONENT_ICONS[st.id];
                const impact = affectedStages[st.id];
                const isSelected = selectedId === st.id;
                return (
                  <div key={st.id} className="apu-flow-step">
                    <button
                      type="button"
                      className={`apu-stage-node ${isSelected ? "is-selected" : ""} ${impact ? `is-affected-${impact.level}` : ""}`}
                      onClick={() => {
                        setAssemblyMode(false);
                        onSelectComponent(st.id);
                      }}
                      title={impact ? tr(locale, impact.cueEn, impact.cueId) : tr(locale, st.shortEn, st.shortId)}
                    >
                      <StageIcon size={13} />
                      <span>{tr(locale, st.shortEn, st.shortId)}</span>
                    </button>
                    {idx < APU_STAGE_ORDER.length - 1 && (
                      <ChevronRight
                        size={12}
                        className={`apu-flow-chevron ${isAirflowRunning ? "is-flowing" : ""}`}
                        aria-hidden="true"
                      />
                    )}
                  </div>
                );
              })}
            </div>
            {affectedStages[selectedId] ? (
              <div className="apu-impact-caption">
                <strong>{tr(locale, "Stage note:", "Catatan tahap:")}</strong>{" "}
                {tr(locale, affectedStages[selectedId]!.cueEn, affectedStages[selectedId]!.cueId)}{" "}
                <span style={{ opacity: 0.85 }}>
                  {tr(locale, "(illustrative inference only)", "(asumsi model, bukan diagnosis fisik)")}
                </span>
              </div>
            ) : Object.keys(affectedStages).length > 0 ? (
              <div className="apu-impact-caption">
                {tr(
                  locale,
                  "Highlighted stages pulse as illustrative model cues, not confirmed physical damage.",
                  "Tahap berkedip menandai area fokus asumsi model dari sensor, bukan kerusakan fisik terdiagnosis.",
                )}
              </div>
            ) : null}
          </div>

          <div style={{ fontSize: 11, color: "var(--ui-muted)", marginTop: "auto" }}>
            {tr(locale, "Replay Window End", "Akhir Window Replay")}:{" "}
            <span className="font-mono-num" data-testid="inspector-window-end">
              {current?.window_end ?? "—"}{syncing && current ? ` · ${tr(locale, "pending update", "menunggu pembaruan")}` : ""}
            </span>
          </div>
        </div>
      </div>

      {fullscreenNotice && <div className="asset-studio-note" role="status">{fullscreenNotice}</div>}
      <p className="asset-studio-note">
        {tr(locale, "Illustrative geometry and pipe routing, not verified installation drawings. Selection highlights identify inspected components, not diagnosed damage. The studio beacon indicates overall model status.", "Geometri dan jalur pipa bersifat ilustratif, bukan gambar instalasi terverifikasi. Sorotan seleksi menunjukkan komponen yang diperiksa, bukan kerusakan terdiagnosis. Beacon studio menunjukkan status model secara keseluruhan.")}
      </p>
      <p className="product-note studio-render-note"><strong>{tr(locale, "Adaptive rendering", "Render adaptif")}</strong>{tr(locale, "Idle scenes sleep automatically. Camera moves and active replay motion wake the viewport.", "Adegan diam berhenti dirender otomatis. Perubahan kamera dan gerak replay mengaktifkan kembali viewport.")}</p>
      <p className="motion-note" data-testid="asset-motion-note">
        {tr(locale, "Illustrative motor activity and schematic airflow · animation requires confirmed operating context and active replay. Not measured RPM, flow rate or pipe routing. Pause, unknown, gaps and reduced motion stop data-driven animation.", "Aktivitas motor dan aliran udara bersifat ilustratif · animasi memerlukan konteks operasi terkonfirmasi dan replay aktif. Bukan pengukuran RPM, laju aliran, atau jalur pipa. Pause, unknown, gap, dan mode gerak rendah menghentikan animasi berbasis data.")}
      </p>

      {/* Component Selector Pills (selecting a component does NOT alter replay timestamp) */}
      <div className="asset-studio-pills" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {APU_COMPONENTS.map((comp) => {
          const active = comp.id === selectedId && studioMode !== "apu";
          const PillIcon = COMPONENT_ICONS[comp.id];
          const impact = affectedStages[comp.id];
          return (
            <button
              key={comp.id}
              data-testid={`apu-pill-${comp.id}`}
              aria-pressed={active}
              onClick={() => {
                setAssemblyMode(false);
                if (comp.id === "train_body") setIsolated(false);
                onSelectComponent(comp.id);
              }}
              className={`btn apu-pill-btn ${impact ? `is-impacted-${impact.level}` : ""}`}
              style={{
                padding: "5px 10px",
                fontSize: 11,
                borderColor: active ? TOKENS.brand.metro_yellow : undefined,
                backgroundColor: active ? "rgba(245,196,0,0.16)" : undefined,
                color: active ? "var(--ui-accent-text)" : undefined,
              }}
            >
              <PillIcon size={13} />
              <span>{tr(locale, comp.name, comp.nameId)}</span>
              {impact && <span className={`apu-pill-impact-dot level-${impact.level}`} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
