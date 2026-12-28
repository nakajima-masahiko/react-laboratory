import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { MathUtils, Vector3 } from "three";
import { tanks } from "./data";
import { useAquariumControls, type MovementKey } from "./control-store";
const keyMap: Partial<Record<string, MovementKey>> = {
  KeyW: "forward",
  ArrowUp: "forward",
  KeyS: "backward",
  ArrowDown: "backward",
  KeyA: "left",
  KeyD: "right",
  ArrowLeft: "turnLeft",
  ArrowRight: "turnRight",
};
export function PlayerController() {
  const { camera, gl } = useThree();
  const yaw = useRef(Math.PI / 2);
  const pitch = useRef(0);
  const sequence = useRef(-1);
  const direction = useRef(new Vector3());
  const right = useRef(new Vector3());
  useEffect(() => {
    camera.rotation.set(0, Math.PI / 2, 0, "YXZ");
    const keyboard = (event: KeyboardEvent, pressed: boolean) => {
      const control = keyMap[event.code];
      if (!control) return;
      if (
        pressed &&
        (!useAquariumControls.getState().active ||
          (event.target instanceof HTMLElement &&
            event.target.closest("button, input, select, textarea, a")))
      )
        return;
      event.preventDefault();
      useAquariumControls.getState().setPressed(control, pressed);
    };
    const down = (e: KeyboardEvent) => keyboard(e, true);
    const up = (e: KeyboardEvent) => keyboard(e, false);
    const move = (e: MouseEvent) => {
      if (document.pointerLockElement !== gl.domElement) return;
      yaw.current -= e.movementX * 0.0019;
      pitch.current = MathUtils.clamp(
        pitch.current - e.movementY * 0.0017,
        -0.7,
        0.7,
      );
    };
    const reset = () => useAquariumControls.getState().reset();
    document.addEventListener("keydown", down);
    document.addEventListener("keyup", up);
    document.addEventListener("mousemove", move);
    window.addEventListener("blur", reset);
    document.addEventListener("visibilitychange", reset);
    document.addEventListener("pointerlockchange", reset);
    return () => {
      document.removeEventListener("keydown", down);
      document.removeEventListener("keyup", up);
      document.removeEventListener("mousemove", move);
      window.removeEventListener("blur", reset);
      document.removeEventListener("visibilitychange", reset);
      document.removeEventListener("pointerlockchange", reset);
      reset();
    };
  }, [camera, gl]);
  useFrame((_, delta) => {
    const c = useAquariumControls.getState();
    if (sequence.current !== c.visitSequence) {
      const tank = tanks.find((t) => t.id === c.destination) ?? tanks[0];
      camera.position.set(0, 2.1, tank.z + 1.4);
      yaw.current = tank.side === -1 ? Math.PI / 2 : -Math.PI / 2;
      pitch.current = 0.03;
      sequence.current = c.visitSequence;
    }
    const dt = Math.min(delta, 0.05);
    if (c.active) {
      yaw.current +=
        (Number(c.pressed.turnLeft) - Number(c.pressed.turnRight)) * dt * 1.1;
      direction.current.set(-Math.sin(yaw.current), 0, -Math.cos(yaw.current));
      right.current.set(Math.cos(yaw.current), 0, -Math.sin(yaw.current));
      const forward = Number(c.pressed.forward) - Number(c.pressed.backward);
      const sideways = Number(c.pressed.right) - Number(c.pressed.left);
      const length = Math.max(1, Math.hypot(forward, sideways));
      camera.position.addScaledVector(
        direction.current,
        (forward / length) * dt * 3.4,
      );
      camera.position.addScaledVector(
        right.current,
        (sideways / length) * dt * 3.4,
      );
      camera.position.set(
        MathUtils.clamp(camera.position.x, -3.5, 3.5),
        2.1,
        MathUtils.clamp(camera.position.z, -24, 24),
      );
    }
    camera.rotation.set(pitch.current, yaw.current, 0);
    const facing = -Math.sin(yaw.current) < 0 ? -1 : 1;
    const nearest = tanks
      .filter((t) => t.side === facing)
      .reduce((best, t) =>
        Math.abs(camera.position.z - t.z) < Math.abs(camera.position.z - best.z)
          ? t
          : best,
      );
    if (c.currentTank !== nearest.id) c.setCurrentTank(nearest.id);
  });
  return null;
}
