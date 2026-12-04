import { useTheme, type RenderPalette } from "../theme";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RotateCcw, Box, Layers } from "lucide-react";
import { APU_COMPONENTS, ApuComponentId, TOKENS } from "../tokens";
import { ReplayWindowRow } from "../types";
import { formatNum } from "../utils";
import { DetectionBadge, OperatingStateBadge } from "./StatusBadges";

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
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext("webgl") || canvas.getContext("experimental-webgl"))
    );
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
  const studioPaletteRef = useRef(palette);
  const applyStudioThemeRef = useRef<((next: RenderPalette) => void) | null>(null);
  useEffect(() => {
    studioPaletteRef.current = palette;
    applyStudioThemeRef.current?.(palette);
  }, [palette]);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglAvailable] = useState<boolean>(() => isWebGLSupported());
  const [viewMode, setViewMode] = useState<"3d" | "2d">(() => (isWebGLSupported() ? "3d" : "2d"));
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

  const selectedSpec = APU_COMPONENTS.find((c) => c.id === selectedId) ?? APU_COMPONENTS[0];

  const triggerCameraFocus = (id: ApuComponentId) => {
    const spec = APU_COMPONENTS.find((c) => c.id === id) ?? APU_COMPONENTS[0];
    transitionRef.current = {
      active: true,
      targetPos: new THREE.Vector3(...spec.cameraPos),
      targetLook: new THREE.Vector3(...spec.cameraTarget),
    };
  };

  useEffect(() => {
    triggerCameraFocus(selectedId);
  }, [selectedId]);

  // Update status indicator color in 3D scene without resetting camera
  useEffect(() => {
    const ring = statusRingRef.current;
    if (!ring) return;
    const mat = ring.material as THREE.MeshStandardMaterial;
    const st = current?.detection_status ?? "unknown";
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
  }, [current?.detection_status]);

  // Highlight selected/hovered meshes
  useEffect(() => {
    meshesRef.current.forEach((meshes, id) => {
      const isSel = id === selectedId && id !== "train_body";
      const isHov = id === hoveredId && id !== "train_body";
      meshes.forEach((m) => {
        const mat = m.material as THREE.MeshStandardMaterial;
        if (isSel) {
          mat.emissive.set("#F5C400");
          mat.emissiveIntensity = 0.42;
        } else if (isHov) {
          mat.emissive.set("#00A9D6");
          mat.emissiveIntensity = 0.3;
        } else {
          mat.emissive.set("#000000");
          mat.emissiveIntensity = 0.0;
        }
      });
    });
  }, [selectedId, hoveredId]);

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
      setViewMode("2d");
      return;
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minDistance = 2.1;
    controls.maxDistance = 16;
    controls.target.set(0, 0.7, 0);
    controlsRef.current = controls;

    // Studio-style lighting (no cyberpunk neon)
    const ambientLight = new THREE.AmbientLight("#DCE4EA", studioPaletteRef.current.ambientIntensity);
    scene.add(ambientLight);
    const keyLight = new THREE.DirectionalLight("#FFFFFF", studioPaletteRef.current.keyIntensity);
    keyLight.position.set(6, 10, 8);
    keyLight.castShadow = true;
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

    // Silver-Yellow Metro Car Body (semi-transparent cutaway side so APU underfloor is inspectable)
    const silverMat = new THREE.MeshStandardMaterial({
      color: "#DCE4EA",
      metalness: 0.55,
      roughness: 0.32,
      transparent: true,
      opacity: 0.9,
    });
    const yellowMat = new THREE.MeshStandardMaterial({
      color: "#F5C400",
      metalness: 0.25,
      roughness: 0.35,
    });
    const darkGlassMat = new THREE.MeshStandardMaterial({
      color: "#1B364F",
      metalness: 0.35,
      roughness: 0.2,
    });

    const carUpper = new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.35, 1.85), silverMat.clone());
    carUpper.position.set(0, 1.5, 0);
    register("train_body", carUpper);

    const noseLeft = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.25, 1.8), yellowMat.clone());
    noseLeft.position.set(-4.45, 1.44, 0);
    register("train_body", noseLeft);

    const noseRight = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.25, 1.8), yellowMat.clone());
    noseRight.position.set(4.45, 1.44, 0);
    register("train_body", noseRight);

    const yellowStripe = new THREE.Mesh(new THREE.BoxGeometry(8.62, 0.22, 1.88), yellowMat.clone());
    yellowStripe.position.set(0, 1.0, 0);
    register("train_body", yellowStripe);

    const windowBand = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.48, 1.87), darkGlassMat);
    windowBand.position.set(0, 1.58, 0);
    register("train_body", windowBand);

    // Underfloor chassis frame & bogie wheels
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(8.4, 0.14, 1.75),
      new THREE.MeshStandardMaterial({ color: "#354654", metalness: 0.5, roughness: 0.5 })
    );
    chassis.position.set(0, 0.78, 0);
    scene.add(chassis);

    for (const wx of [-3.3, -2.7, 2.7, 3.3]) {
      for (const wz of [-0.52, 0.52]) {
        const wheel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.26, 0.26, 0.1, 20),
          new THREE.MeshStandardMaterial({ color: "#64748B", metalness: 0.7, roughness: 0.3 })
        );
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(wx, -0.02, wz);
        scene.add(wheel);
      }
    }

    // 6 Inspectable APU Modules inside the Underfloor Bay
    // 1. Motor Drive
    const motorMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.78, 24),
      new THREE.MeshStandardMaterial({ color: "#475569", metalness: 0.65, roughness: 0.3 })
    );
    motorMesh.rotation.z = Math.PI / 2;
    motorMesh.position.set(-1.7, 0.32, 0.22);
    register("motor_drive", motorMesh);

    // 2. Screw Compressor
    const compMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.52, 0.62),
      new THREE.MeshStandardMaterial({ color: "#64748B", metalness: 0.55, roughness: 0.35 })
    );
    compMesh.position.set(-0.6, 0.32, 0.22);
    register("compressor_unit", compMesh);

    // 3. Cyclonic Separator
    const sepMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.14, 0.64, 20),
      new THREE.MeshStandardMaterial({ color: "#007C82", metalness: 0.4, roughness: 0.4 })
    );
    sepMesh.position.set(0.25, 0.32, 0.22);
    register("cyclonic_separator", sepMesh);

    // 4. Twin Dryer Towers
    for (const tz of [-0.08, 0.36]) {
      const tower = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.16, 0.72, 20),
        new THREE.MeshStandardMaterial({ color: "#00A9D6", metalness: 0.35, roughness: 0.35 })
      );
      tower.position.set(1.05, 0.36, tz);
      register("dryer_towers", tower);
    }

    // 5. Downstream Air Reservoirs (two horizontal tanks)
    for (const rz of [-0.15, 0.28]) {
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.19, 0.19, 0.92, 22),
        new THREE.MeshStandardMaterial({ color: "#94A3B8", metalness: 0.6, roughness: 0.28 })
      );
      tank.rotation.z = Math.PI / 2;
      tank.position.set(1.95, 0.26, rz);
      register("reservoir_tanks", tank);
    }

    // 6. Pneumatic Panel + Live Detection Status Beacon
    const panelMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.54, 0.8),
      new THREE.MeshStandardMaterial({ color: "#354654", metalness: 0.45, roughness: 0.4 })
    );
    panelMesh.position.set(2.65, 0.34, 0);
    register("pneumatic_panel", panelMesh);

    const statusRing = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 16, 16),
      new THREE.MeshStandardMaterial({
        color: TOKENS.status.normal,
        emissive: TOKENS.status.normal,
        emissiveIntensity: 0.8,
      })
    );
    statusRing.position.set(2.65, 0.66, 0.35);
    scene.add(statusRing);
    statusRingRef.current = statusRing;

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
      const hits = raycaster.intersectObjects(allPickable, false);
      if (hits.length > 0) {
        return (hits[0].object.userData.componentId as ApuComponentId) ?? null;
      }
      return null;
    };

    const onPointerMove = (ev: PointerEvent) => {
      const hit = getHitComponent(ev);
      setHoveredId(hit);
      renderer.domElement.style.cursor = hit ? "pointer" : "grab";
    };

    let downPos = { x: 0, y: 0 };
    const onPointerDown = (ev: PointerEvent) => {
      downPos = { x: ev.clientX, y: ev.clientY };
      // Cancel auto-transition when user drags orbit manually
      transitionRef.current.active = false;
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
    };
    window.addEventListener("resize", onResize);

    let raf = 0;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      if (transitionRef.current.active) {
        camera.position.lerp(transitionRef.current.targetPos, 0.085);
        controls.target.lerp(transitionRef.current.targetLook, 0.085);
        if (camera.position.distanceTo(transitionRef.current.targetPos) < 0.04) {
          transitionRef.current.active = false;
        }
      }
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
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

  const formatMetric = (key: string, decimals: number): string => {
    if (!current) return "Unavailable";
    const val = (current as unknown as Record<string, unknown>)[key];
    if (typeof val !== "number" || !Number.isFinite(val)) return "Unavailable";
    return formatNum(val, decimals, "Unavailable");
  };

  return (
    <div className="card" data-testid="asset-inspector-card">
      <div className="card-title">
        <span>
          APU Asset Inspection (Illustrative 3D Rolling Stock · Synced to Replay Clock)
        </span>
        <div style={{ display: "flex", gap: 6 }}>
          <button
            className="btn"
            data-testid="toggle-3d-2d-btn"
            onClick={() => setViewMode((v) => (v === "3d" ? "2d" : "3d"))}
            title="Switch between interactive 3D and 2D APU schematic"
          >
            {viewMode === "3d" ? <Layers size={14} /> : <Box size={14} />}
            {viewMode === "3d" ? "2D Schematic" : "3D View"}
          </button>
          <button
            className="btn"
            data-testid="reset-camera-btn"
            onClick={() => {
              onSelectComponent("train_body");
              triggerCameraFocus("train_body");
            }}
          >
            <RotateCcw size={14} /> Reset Camera
          </button>
        </div>
      </div>

      {/* Component Selector Pills (selecting a component does NOT alter replay timestamp) */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
        {APU_COMPONENTS.map((comp) => {
          const active = comp.id === selectedId;
          return (
            <button
              key={comp.id}
              data-testid={`apu-pill-${comp.id}`}
              onClick={() => onSelectComponent(comp.id)}
              className="btn"
              style={{
                padding: "4px 9px",
                fontSize: 11,
                borderColor: active ? TOKENS.brand.metro_yellow : undefined,
                backgroundColor: active ? "rgba(245,196,0,0.16)" : undefined,
                color: active ? "var(--ui-accent-text)" : undefined,
              }}
            >
              {comp.name}
            </button>
          );
        })}
      </div>

      <div className={compact ? "" : "grid-asymmetric"} style={{ gap: 14 }}>
        {/* Viewport: 3D Three.js or 2D Schematic Fallback */}
        <div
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
                { id: "motor_drive" as ApuComponentId, x: 70, w: 95, label: "Motor Drive", col: "#475569" },
                { id: "compressor_unit" as ApuComponentId, x: 180, w: 100, label: "Compressor", col: "#64748B" },
                { id: "cyclonic_separator" as ApuComponentId, x: 295, w: 85, label: "Separator", col: "#007C82" },
                { id: "dryer_towers" as ApuComponentId, x: 395, w: 100, label: "Dryer Towers", col: "#00A9D6" },
                { id: "reservoir_tanks" as ApuComponentId, x: 510, w: 105, label: "Reservoirs", col: "#94A3B8" },
                { id: "pneumatic_panel" as ApuComponentId, x: 630, w: 85, label: "Panel / LPS", col: "#354654" },
              ].map((b) => {
                const active = selectedId === b.id;
                return (
                  <g
                    key={b.id}
                    onClick={() => onSelectComponent(b.id)}
                    style={{ cursor: "pointer" }}
                  >
                    <rect
                      x={b.x}
                      y={165}
                      width={b.w}
                      height={74}
                      rx={8}
                      fill={b.col}
                      fillOpacity={0.85}
                      stroke={active ? "var(--ui-accent-text)" : "var(--ui-muted)"}
                      strokeWidth={active ? 3 : 1}
                    />
                    <text x={b.x + b.w / 2} y={206} textAnchor="middle" fill={b.col === "#94A3B8" || b.col === "#00A9D6" ? "#102537" : "#F5F8FA"} fontSize="11" fontWeight="bold">
                      {b.label}
                    </text>
                  </g>
                );
              })}
              <line x1="165" y1="202" x2="630" y2="202" stroke="#00A9D6" strokeWidth="2" strokeDasharray="4 3" />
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
              ? "Drag to orbit · Scroll to zoom · Click APU module to focus"
              : "2D Fallback Mode (WebGL-independent) · Click module to inspect"}
          </div>
        </div>

        {/* Selected Component Sensor Inspector */}
        <div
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
            <div>
              <div style={{ fontSize: 11, color: "var(--ui-accent-text)", fontWeight: 700 }}>
                {selectedSpec.subsystem}
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, color: "var(--ui-text)" }}>{selectedSpec.name}</div>
            </div>
            {syncing || !current ? (
              <span className="badge" style={{ color: "var(--ui-muted)", backgroundColor: "var(--ui-control)" }}>
                SYNCING...
              </span>
            ) : (
              <OperatingStateBadge state={current.operating_state ?? current.window_state} />
            )}
          </div>

          {syncing || !current ? (
            <span className="badge" data-testid="detection-status-badge" data-sync-state="syncing" style={{ color: "var(--ui-cyan)", backgroundColor: "rgba(0,169,214,0.14)" }}>
              Synchronizing confirmed snapshot...
            </span>
          ) : (
            <DetectionBadge status={current.detection_status} />
          )}

          <div style={{ fontSize: 12, color: "var(--ui-soft)", lineHeight: 1.45 }}>{selectedSpec.description}</div>

          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {selectedSpec.sensors.map((s) => (
              <div
                key={s.key}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: "7px 10px",
                  borderRadius: 6,
                  background: "var(--ui-control)",
                  border: "1px solid rgba(220,228,234,0.08)",
                }}
              >
                <span style={{ fontSize: 12, color: "var(--ui-soft)" }}>{s.label}</span>
                <span className="font-mono-num" style={{ fontSize: 13, fontWeight: 600, color: "var(--ui-cyan)" }}>
                  {formatMetric(s.key, s.decimals)} {s.unit}
                </span>
              </div>
            ))}
          </div>

          <div style={{ fontSize: 11, color: "var(--ui-muted)", marginTop: "auto" }}>
            Replay Window End:{" "}
            <span className="font-mono-num" data-testid="inspector-window-end">
              {current?.window_end ?? "Syncing..."}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
