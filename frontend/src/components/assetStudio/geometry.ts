import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { ApuComponentId } from "../../tokens";

/**
 * Original, illustrative rolling-stock and pneumatic asset geometry.
 * Not official Metro do Porto CAD. Positions, dimensions and pipe routing
 * are schematic; none of these meshes encodes an inferred fault location.
 */
type XYZ = [number, number, number];
type Register = (id: ApuComponentId, mesh: THREE.Mesh) => void;
type Finish = { color: string; metalness: number; roughness: number };

const FINISH = {
  silver: { color: "#DCE4EA", metalness: 0.46, roughness: 0.36 },
  yellow: { color: "#F5C400", metalness: 0.18, roughness: 0.40 },
  glass: { color: "#1D3549", metalness: 0.35, roughness: 0.18 },
  frame: { color: "#344450", metalness: 0.42, roughness: 0.48 },
  rubber: { color: "#252A30", metalness: 0.03, roughness: 0.80 },
  steel: { color: "#889AA7", metalness: 0.58, roughness: 0.40 },
  graphite: { color: "#52616D", metalness: 0.40, roughness: 0.46 },
  teal: { color: "#087C86", metalness: 0.30, roughness: 0.42 },
  blue: { color: "#208EAD", metalness: 0.25, roughness: 0.40 },
  white: { color: "#F1F5F7", metalness: 0.05, roughness: 0.38 },
} satisfies Record<string, Finish>;

function meshOf(geometry: THREE.BufferGeometry, finish: Finish, position: XYZ, rotation?: XYZ) {
  // Each selectable mesh owns its material: selection emissive highlights
  // never leak to unrelated components.
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial(finish));
  mesh.position.set(...position);
  if (rotation) mesh.rotation.set(...rotation);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeBuilder(register: Register) {
  function box(id: ApuComponentId, size: XYZ, pos: XYZ, finish: Finish, radius = 0, rotation?: XYZ) {
    const geometry = radius > 0
      ? new RoundedBoxGeometry(...size, 2, Math.min(radius, ...size.map(v => v / 2)))
      : new THREE.BoxGeometry(...size);
    const mesh = meshOf(geometry, finish, pos, rotation);
    register(id, mesh);
    return mesh;
  }

  function cylinder(id: ApuComponentId, radius: number, length: number, pos: XYZ, finish: Finish, axis: "x" | "y" | "z" = "y", segments = 20, bottomRadius = radius) {
    const rotation: XYZ = axis === "x" ? [0, 0, Math.PI / 2] : axis === "z" ? [Math.PI / 2, 0, 0] : [0, 0, 0];
    const mesh = meshOf(new THREE.CylinderGeometry(radius, bottomRadius, length, segments), finish, pos, rotation);
    register(id, mesh);
    return mesh;
  }

  function sphere(id: ApuComponentId, radius: number, pos: XYZ, finish: Finish, scale: XYZ = [1, 1, 1]) {
    const mesh = meshOf(new THREE.SphereGeometry(radius, 16, 10), finish, pos);
    mesh.scale.set(...scale);
    register(id, mesh);
    return mesh;
  }

  return { box, cylinder, sphere };
}

export function buildRollingStock(register: Register): void {
  const { box, cylinder } = makeBuilder(register);
  const id = "train_body";

  // Ballast sleeper ties along the rail corridor for ground depth.
  for (let sx = -5.4; sx <= 5.4; sx += 0.6) {
    box(id, [0.16, 0.045, 1.56], [sx, -0.34, 0], FINISH.graphite, 0.01);
  }

  // Two articulated sections with roof-mounted APU deck aligned to MetroPT layout (DOI 10.1038/s41597-022-01877-3).
  for (const side of [-1, 1]) {
    const cx = side * 2.14;
    box(id, [3.94, 1.36, 1.86], [cx, 1.49, 0], FINISH.silver, 0.16);
    box(id, [3.88, 0.22, 1.80], [cx, 2.19, 0], FINISH.silver, 0.10);
    box(id, [3.92, 0.16, 1.72], [cx, 0.79, 0], FINISH.frame, 0.04);
    // Neutral underframe electrical/battery bays (non-APU equipment).
    box(id, [1.28, 0.28, 1.24], [cx, 0.56, 0], FINISH.graphite, 0.04);
    box(id, [1.14, 0.07, 1.12], [cx, 0.40, 0], FINISH.frame, 0.02);
    // Cab shell and slightly inset windshield, independently modeled.
    box(id, [0.82, 1.28, 1.83], [side * 4.14, 1.43, 0], FINISH.yellow, 0.22);
    box(id, [0.08, 0.59, 1.37], [side * 4.54, 1.67, 0], FINISH.glass, 0.038);
    box(id, [0.07, 0.13, 0.92], [side * 4.54, 2.04, 0], FINISH.frame, 0.02);
    box(id, [0.14, 0.15, 1.30], [side * 4.53, 0.93, 0], FINISH.frame, 0.035);
    for (const z of [-0.59, 0.59]) {
      box(id, [0.09, 0.15, 0.23], [side * 4.54, 1.16, z], FINISH.white, 0.025);
    }
    for (const zsign of [-1, 1]) {
      const z = zsign * 0.932;
      box(id, [3.93, 0.17, 0.026], [cx, 1.02, z], FINISH.yellow, 0.009);
      // Passenger glazing and paired door panels; no painted-on windows.
      for (const offset of [-1.37, 0, 1.37]) {
        box(id, [0.78, 0.53, 0.046], [cx + offset, 1.68, z], FINISH.frame, 0.022);
        box(id, [0.69, 0.45, 0.053], [cx + offset, 1.68, z + zsign * 0.012], FINISH.glass, 0.018);
      }
      for (const offset of [-0.69, 0.69]) {
        box(id, [0.53, 1.03, 0.042], [cx + offset, 1.41, z], FINISH.frame, 0.016);
        for (const half of [-1, 1]) {
          box(id, [0.235, 0.97, 0.056], [cx + offset + half * 0.128, 1.41, z + zsign * 0.013], FINISH.silver, 0.012);
          box(id, [0.16, 0.43, 0.063], [cx + offset + half * 0.128, 1.64, z + zsign * 0.022], FINISH.glass, 0.009);
        }
      }
      box(id, [0.36, 0.49, 0.052], [side * 4.12, 1.70, z * 0.965], FINISH.glass, 0.018);
    }
    // End-bay low-profile HVAC pods, keeping the central roof unobstructed for the APU deck.
    box(id, [0.84, 0.15, 1.14], [cx + side * 1.25, 2.36, 0], FINISH.graphite, 0.05);
    for (let i = 0; i < 4; i++) {
      box(id, [0.09, 0.018, 0.86], [cx + side * 1.25 - 0.27 + i * 0.18, 2.445, 0], FINISH.frame);
    }
    // Roof safety parapet rails flanking the central deck.
    for (const sz of [-0.82, 0.82]) {
      box(id, [3.84, 0.075, 0.055], [cx, 2.33, sz], FINISH.frame, 0.015);
    }
  }
  // Roof-mounted APU structural skid frame across the articulated center roof.
  for (const sz of [-0.46, 0.56]) {
    box(id, [5.12, 0.055, 0.075], [0.35, 2.33, sz], FINISH.frame, 0.015);
  }
  for (const rx of [-2.05, -0.95, 0.05, 1.05, 2.05, 2.85]) {
    box(id, [0.07, 0.04, 1.08], [rx, 2.325, 0.05], FINISH.graphite, 0.01);
  }
  for (let i = 0; i < 5; i++) {
    box(id, [0.055, 1.22, 1.64], [-0.12 + i * 0.06, 1.49, 0], i % 2 ? FINISH.graphite : FINISH.rubber, 0.024);
  }
  for (const bx of [-3.10, 3.10]) {
    box(id, [0.98, 0.19, 1.44], [bx, 0.33, 0], FINISH.frame, 0.035);
    for (const ax of [-0.32, 0.32]) {
      cylinder(id, 0.065, 1.30, [bx + ax, -0.01, 0], FINISH.steel, "z", 12);
      for (const z of [-0.55, 0.55]) {
        cylinder(id, 0.26, 0.13, [bx + ax, -0.01, z], FINISH.graphite, "z", 24);
        cylinder(id, 0.22, 0.15, [bx + ax, -0.01, z], FINISH.steel, "z", 24);
        cylinder(id, 0.095, 0.17, [bx + ax, -0.01, z], FINISH.frame, "z", 16);
      }
    }
    for (const z of [-0.54, 0.54]) {
      box(id, [0.77, 0.11, 0.18], [bx, 0.18, z], FINISH.graphite, 0.025);
    }
  }
}

export function buildApuAssembly(register: Register, scene: THREE.Scene): THREE.Mesh[] {
  const { box, cylinder, sphere } = makeBuilder(register);
  const motor = "motor_drive", compressor = "compressor_unit", separator = "cyclonic_separator";
  const dryer = "dryer_towers", reservoir = "reservoir_tanks", panel = "pneumatic_panel";
  // Illustrative roof-mounted elevation over the metro carbody roof deck (DY = +2.36).
  const DY = 2.36;
  // Electric drive: finned motor, end covers, terminal housing, shaft.
  cylinder(motor, 0.235, 0.68, [-1.70, 0.32 + DY, 0.22], FINISH.graphite, "x");
  for (let i = 0; i < 9; i++) cylinder(motor, 0.27, 0.033, [-2.00 + i * 0.072, 0.32 + DY, 0.22], FINISH.steel, "x", 18);
  for (const x of [-2.08, -1.32]) cylinder(motor, 0.265, 0.09, [x, 0.32 + DY, 0.22], FINISH.frame, "x");
  cylinder(motor, 0.075, 0.22, [-1.23, 0.32 + DY, 0.22], FINISH.steel, "x");
  box(motor, [0.32, 0.14, 0.27], [-1.74, 0.62 + DY, 0.22], FINISH.frame, 0.035);
  box(motor, [0.72, 0.07, 0.53], [-1.70, 0.06 + DY, 0.22], FINISH.frame, 0.018);
  // Compressor: split housing, bolted covers, ribbed intake block and ports.
  box(compressor, [0.70, 0.43, 0.58], [-0.60, 0.31 + DY, 0.22], FINISH.steel, 0.085);
  box(compressor, [0.63, 0.11, 0.49], [-0.60, 0.57 + DY, 0.22], FINISH.graphite, 0.026);
  for (const z of [-0.07, 0.51]) {
    box(compressor, [0.56, 0.31, 0.045], [-0.60, 0.32 + DY, z], FINISH.frame, 0.018);
    for (const x of [-0.81, -0.39]) for (const y of [0.22, 0.43]) {
      cylinder(compressor, 0.028, 0.055, [x, y + DY, z], FINISH.steel, "z", 10);
    }
  }
  cylinder(compressor, 0.10, 0.19, [-0.37, 0.64 + DY, 0.22], FINISH.frame);
  cylinder(compressor, 0.07, 0.12, [-0.21, 0.42 + DY, 0.22], FINISH.steel, "x");
  // Separator: vessel, cap, bowl, retaining band and fittings.
  cylinder(separator, 0.20, 0.42, [0.25, 0.34 + DY, 0.22], FINISH.teal);
  cylinder(separator, 0.20, 0.14, [0.25, 0.08 + DY, 0.22], FINISH.graphite, "y", 20, 0.11);
  cylinder(separator, 0.23, 0.065, [0.25, 0.56 + DY, 0.22], FINISH.steel);
  cylinder(separator, 0.22, 0.045, [0.25, 0.20 + DY, 0.22], FINISH.frame);
  cylinder(separator, 0.065, 0.12, [0.25, 0.64 + DY, 0.22], FINISH.steel);
  // Dryer towers: domed ends, collars and paired manifold.
  for (const z of [-0.08, 0.36]) {
    cylinder(dryer, 0.152, 0.53, [1.05, 0.36 + DY, z], FINISH.blue);
    sphere(dryer, 0.152, [1.05, 0.625 + DY, z], FINISH.blue, [1, 0.44, 1]);
    sphere(dryer, 0.152, [1.05, 0.095 + DY, z], FINISH.blue, [1, 0.44, 1]);
    for (const y of [0.17, 0.55]) cylinder(dryer, 0.167, 0.036, [1.05, y + DY, z], FINISH.steel);
    cylinder(dryer, 0.045, 0.12, [1.05, 0.70 + DY, z], FINISH.frame);
  }
  box(dryer, [0.32, 0.075, 0.66], [1.05, 0.035 + DY, 0.14], FINISH.frame, 0.015);
  // Reservoirs: horizontal cylinders, domed pressure-vessel ends, mounting straps & roof cradle.
  for (const z of [-0.15, 0.28]) {
    cylinder(reservoir, 0.182, 0.70, [1.95, 0.25 + DY, z], FINISH.silver, "x", 24);
    for (const x of [1.60, 2.30]) sphere(reservoir, 0.182, [x, 0.25 + DY, z], FINISH.silver, [0.48, 1, 1]);
    for (const x of [1.72, 2.18]) cylinder(reservoir, 0.195, 0.045, [x, 0.25 + DY, z], FINISH.frame, "x");
    cylinder(reservoir, 0.042, 0.13, [1.95, 0.49 + DY, z], FINISH.steel);
  }
  box(reservoir, [0.76, 0.05, 0.64], [1.95, 0.04 + DY, 0.06], FINISH.frame, 0.015);
  // Distribution panel: body, discrete fittings, schematic dial & roof feed conduit.
  box(panel, [0.43, 0.52, 0.74], [2.65, 0.33 + DY, 0], FINISH.frame, 0.047);
  box(panel, [0.38, 0.43, 0.035], [2.65, 0.33 + DY, 0.38], FINISH.steel, 0.012);
  cylinder(panel, 0.092, 0.045, [2.65, 0.45 + DY, 0.407], FINISH.frame, "z");
  cylinder(panel, 0.071, 0.048, [2.65, 0.45 + DY, 0.432], FINISH.white, "z");
  for (const x of [2.54, 2.76]) {
    cylinder(panel, 0.043, 0.11, [x, 0.17 + DY, 0.43], FINISH.teal, "z", 12);
    cylinder(panel, 0.038, 0.10, [x, 0.63 + DY, 0], FINISH.steel, "y", 12);
  }

  // Schematic connecting routes, not calibrated flow or installation drawings.
  const piping: THREE.Mesh[] = [];
  const route = (points: XYZ[]) => {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    const tube = meshOf(new THREE.TubeGeometry(curve, 20, 0.024, 8, false), FINISH.teal, [0, 0, 0]);
    scene.add(tube);
    piping.push(tube);
  };
  route([[-0.37, 0.70 + DY, 0.22], [-0.37, 0.80 + DY, 0.22], [0.25, 0.80 + DY, 0.22], [0.25, 0.70 + DY, 0.22]]);
  route([[0.25, 0.63 + DY, 0.22], [0.25, 0.65 + DY, -0.35], [1.05, 0.65 + DY, -0.35], [1.05, 0.73 + DY, -0.08]]);
  route([[1.05, 0.73 + DY, 0.36], [1.05, 0.78 + DY, 0.36], [1.95, 0.66 + DY, 0.36], [1.95, 0.52 + DY, 0.28]]);
  route([[1.95, 0.52 + DY, -0.15], [1.95, 0.59 + DY, -0.15], [2.65, 0.70 + DY, -0.15], [2.65, 0.68 + DY, 0]]);
  route([[2.86, 0.32 + DY, 0], [3.08, 0.24 + DY, 0], [3.14, -0.05 + DY, 0]]);
  return piping;
}
