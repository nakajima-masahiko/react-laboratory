import { bearBones, bearPose, limb, type BearPose, type V } from "./bear-pose";
import { WRIST, type WalkPose } from "./bear-walk";

// The same skeleton twice more: flat on its belly, fast asleep with the chin
// on its paws, and upright with both forepaws against a tree. Metres; y up
// from the snow, -z where it faces.
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const HIP = 0.2;
const sides = [-1, 1];

/** Asleep; up lifts its head (0..1) as it stirs. */
export function napPose({ time: t, up }: { time: number; up: number }): WalkPose {
  const breath = Math.sin(t * 1.3),
    hips: V = [0, 0.4 + 0.015 * breath, 0.6],
    lean = -Math.PI / 2 - 0.02 - 0.012 * breath;
  const trunk = ([x, y, z]: V): V => [
    hips[0] + x,
    hips[1] + y * Math.cos(lean) - z * Math.sin(lean),
    hips[2] + y * Math.sin(lean) + z * Math.cos(lean),
  ];
  // Hind legs folded beside the belly, the soles on the snow.
  const legs = sides.map((side) =>
    limb([side * HIP, hips[1], hips[2]], [side * 0.52, 0.13, 0.42], bearBones.femur, bearBones.shin, [side * 0.7, 0.25, -1]),
  );
  // The forelegs stretched ahead, elbows out, the paws side by side.
  const arms = sides.map((side) =>
    limb(trunk([side * 0.3, 0.94, -0.06]), [side * 0.2, WRIST, -1.02], bearBones.humerus, bearBones.forearm, [side * 0.8, 0.1, 0.5]),
  );
  return {
    hips,
    lean,
    sway: 0,
    arms,
    legs,
    wrist: [0, 0],
    foot: [0, 0],
    flat: 1,
    paws: [Math.PI / 2, Math.PI / 2],
    neck: [0, 1.42, mix(-0.03, 0.2, up)],
    head: { nod: mix(0.06 + 0.02 * breath, -0.25, up), turn: mix(0.42, 0.1, up), tilt: mix(0.2, 0, up) },
  };
}

/** Against a tree: push goes from -1, leaning back, to 1, its weight on it. */
export function shovePose({ time, push, look }: { time: number; push: number; look: number }): BearPose {
  const s = bearPose({ time, walk: 0, moving: 0, down: 0 }),
    lean = -0.1 - 0.11 * push,
    hips: V = [0, 0.86 - 0.02 * Math.abs(push), 0.1 - 0.06 * push];
  const trunk = ([x, y, z]: V): V => [
    hips[0] + x,
    hips[1] + y * Math.cos(lean) - z * Math.sin(lean),
    hips[2] + y * Math.sin(lean) + z * Math.cos(lean),
  ];
  return {
    ...s,
    hips,
    lean,
    sway: 0,
    legs: sides.map((side) =>
      limb([side * HIP, hips[1], hips[2]], [side * 0.29, 0.13, side * 0.12 + 0.08], bearBones.femur, bearBones.shin, [side * 0.45, 0.25, -1]),
    ),
    // The paws stay on the bark whatever the body does.
    arms: sides.map((side) =>
      limb(trunk([side * 0.34, 0.98, -0.04]), [side * 0.17, 1.78 + side * 0.08, -0.52], bearBones.humerus, bearBones.forearm, [side * 0.7, -1, 0.2]),
    ),
    wrist: [-0.5, -0.5],
    head: { nod: 0.05 + 0.05 * push, turn: look, tilt: 0.08 * push },
  };
}
