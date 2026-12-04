import * as THREE from "three";
import type { ApuComponentId } from "../../tokens";
import type { ReplayWindowRow } from "../../types";

export interface MotionGate {
  playing: boolean;
  reduced: boolean;
  syncing: boolean;
  current?: ReplayWindowRow;
  studioMode: "train" | "apu" | "component";
  selectedId: ApuComponentId;
  isolated: boolean;
}

/** Inferred state is not a measured motor speed or a measured airflow. */
export function motionGate(gate: MotionGate) {
  const state = gate.current?.operating_state ?? gate.current?.window_state;
  const confirmed = !gate.syncing && !!gate.current && gate.current.known !== false &&
    !!gate.current.detection_status && gate.current.detection_status !== "unknown" &&
    !gate.current.gap_before;
  const active = confirmed && gate.playing && !gate.reduced;
  const inspect = gate.studioMode !== "train";
  const motorVisible = inspect && (!gate.isolated || gate.selectedId === "motor_drive");
  const pipesVisible = inspect && !gate.isolated;
  return {
    motorVisible,
    motor: active && motorVisible && (state === "loaded" || state === "offloaded" || state === "starting"),
    flow: active && pipesVisible && state === "loaded",
  };
}

/** Schematic motion overlay. No RPM, flow rate, direction measurement or failure localization. */
export function createTelemetryMotion(scene: THREE.Scene, piping: THREE.Mesh[]) {
  const rotor = new THREE.Group();
  rotor.position.set(-2.14, 0.32, 0.22);
  const finish = new THREE.MeshStandardMaterial({ color: "#F5C400", roughness: 0.55, metalness: 0.2 });
  // Three radial marks on the exposed illustrative motor end cover.
  for (let i = 0; i < 3; i++) {
    const angle = i * Math.PI * 2 / 3;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.16, 0.045), finish.clone());
    blade.position.set(0, Math.cos(angle) * 0.10, Math.sin(angle) * 0.10);
    blade.rotation.x = angle;
    rotor.add(blade);
  }
  finish.dispose();
  rotor.visible = false;
  scene.add(rotor);

  const beads: Array<{ path: THREE.Curve<THREE.Vector3>; dot: THREE.Mesh; offset: number; tube: THREE.Mesh }> = [];
  for (const tube of piping) {
    if (!(tube.geometry instanceof THREE.TubeGeometry)) continue;
    const path = tube.geometry.parameters.path;
    for (let i = 0; i < 3; i++) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.033, 8, 6),
        new THREE.MeshBasicMaterial({ color: "#70E4F3" }));
      dot.visible = false;
      scene.add(dot);
      beads.push({ path, dot, offset: i / 3, tube });
    }
  }
  let phase = 0;
  return {
    update(delta: number, gate: MotionGate) {
      const enabled = motionGate(gate);
      rotor.visible = enabled.motorVisible;
      if (enabled.motor) rotor.rotation.x = (rotor.rotation.x + delta * 2.4) % (Math.PI * 2);
      if (enabled.flow) phase = (phase + delta * 0.45) % 1;
      for (const { path, dot, offset, tube } of beads) {
        dot.visible = enabled.flow && tube.visible;
        if (dot.visible) path.getPointAt((phase + offset) % 1, dot.position);
      }
    },
  };
}
