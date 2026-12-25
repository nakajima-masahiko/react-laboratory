import * as T from "three";
import type { V } from "./bear-pose";
import type { DeerPose } from "./reindeer-pose";

// Hoofed animals on the joints of reindeer-pose.ts: one instanced mesh for
// each part of the body, so that a whole herd costs a few draw calls. The
// reindeer and the serow differ only in their shapes and their size.
const parts = [
  "torso", "head",
  "foreUpper", "foreLower", "foreCannon",
  "hindUpper", "hindLower", "hindCannon",
] as const;
export type HoofedShapes = Record<(typeof parts)[number], T.BufferGeometry>;
/** Where the neck hangs from the trunk. */
const NECK: V = [0, 1.02, -0.56];
export type Stand = {
  at: V;
  // Nose up (+), and to the side.
  pitch: number;
  yaw: number;
  scale: number;
  pose: DeerPose;
  // The turn of its head.
  look: number;
};

export function hoofed(scene: T.Scene, shape: HoofedShapes, count: number, coat: T.Material) {
  const mesh = Object.fromEntries(
    parts.map((name) => {
      const m = new T.InstancedMesh(shape[name], coat, name === "torso" || name === "head" ? count : 2 * count);
      m.frustumCulled = false;
      scene.add(m);
      return [name, m];
    }),
  ) as Record<(typeof parts)[number], T.InstancedMesh>;
  const gone = new T.Matrix4().makeScale(0, 0, 0);
  const animal = new T.Matrix4(),
    trunk = new T.Matrix4(),
    neck = new T.Matrix4(),
    local = new T.Matrix4(),
    turn = new T.Euler(),
    q = new T.Quaternion(),
    at = new T.Vector3(),
    size = new T.Vector3(),
    one = new T.Vector3(1, 1, 1),
    x = new T.Vector3(),
    y = new T.Vector3(),
    z = new T.Vector3();
  const limb = (m: T.InstancedMesh, i: number, a: V, b: V) => {
    // From a down to b, its front as near as may be to where it is going.
    y.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]).normalize();
    x.set(1, 0, 0).addScaledVector(y, -y.x).normalize();
    z.crossVectors(x, y);
    m.setMatrixAt(i, local.makeBasis(x, y, z).setPosition(...a).premultiply(animal));
  };
  return {
    hide(i: number) {
      for (const name of parts) {
        const m = mesh[name];
        if (m.count === count) m.setMatrixAt(i, gone);
        else for (const k of [0, 1]) m.setMatrixAt(2 * i + k, gone);
      }
    },
    /** Returns where its head is. */
    put(i: number, s: Stand) {
      turn.set(s.pitch, s.yaw, 0, "YXZ");
      animal.compose(at.set(...s.at), q.setFromEuler(turn), size.setScalar(s.scale));
      // The trunk rocks about its middle.
      turn.set(s.pose.rock, 0, 0);
      trunk.compose(at.set(0, s.pose.up, 0), q.setFromEuler(turn), one).premultiply(animal);
      mesh.torso.setMatrixAt(i, trunk);
      turn.set(-s.pose.nod, s.look, 0, "YXZ");
      neck.compose(at.set(...NECK), q.setFromEuler(turn), one).premultiply(trunk);
      mesh.head.setMatrixAt(i, neck);
      for (const kind of ["fore", "hind"] as const)
        s.pose[kind].forEach((leg, k) => {
          limb(mesh[`${kind}Upper`], 2 * i + k, leg.root, leg.bend);
          limb(mesh[`${kind}Lower`], 2 * i + k, leg.bend, leg.heel);
          limb(mesh[`${kind}Cannon`], 2 * i + k, leg.heel, leg.hoof);
        });
      return neck;
    },
    done() {
      for (const name of parts) mesh[name].instanceMatrix.needsUpdate = true;
    },
  };
}
