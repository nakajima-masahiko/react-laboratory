import { bearBones, bearPose, limb, type BearPose, type V } from "./bear-pose";
import { WRIST, type WalkPose } from "./bear-walk";

// The same skeleton four times more: flat on its belly, fast asleep with the
// chin on its paws; upright with its back against a tree; a cub that sits
// on the snow and throws a snowball; and one that romps with its brother. Metres; y up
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

/** Its back against a tree: push goes from -1, off it, to 1, bumping it. */
export function rubPose({ time, push, look }: { time: number; push: number; look: number }): BearPose {
  const s = bearPose({ time, walk: 0, moving: 0, down: 0 }),
    lean = 0.04 + 0.1 * push,
    hips: V = [0, 0.82 - 0.05 * push, 0.02 + 0.1 * push];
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
    // The feet stay where they are, a little ahead of it.
    legs: sides.map((side) =>
      limb([side * HIP, hips[1], hips[2]], [side * 0.3, 0.13, -0.12], bearBones.femur, bearBones.shin, [side * 0.45, 0.25, -1]),
    ),
    // Elbows out, the paws before the chest, below the chin.
    arms: sides.map((side) =>
      limb(trunk([side * 0.36, 0.98, -0.04]), trunk([side * (0.5 + 0.06 * push), 0.86 + 0.07 * push, -0.46]), bearBones.humerus, bearBones.forearm, [side, -0.6, 0.2]),
    ),
    wrist: [0.7 - 0.2 * push, 0.7 - 0.2 * push],
    head: { nod: -0.04 - 0.06 * push, turn: look, tilt: 0.1 * push },
  };
}

/** Up out of the snow with both paws high; up goes from 0 to 1. */
export function startlePose({ time, walk, moving, up }: { time: number; walk: number; moving: number; up: number }): BearPose {
  const s = bearPose({ time, walk, moving, down: 0 }),
    wave = Math.sin(time * 7) * up;
  return {
    ...s,
    arms: s.arms.map((l, k) => {
      const side = sides[k];
      const paw: V = [l.root[0] + side * mix(0.12, 0.34, up), l.root[1] + mix(-0.5, 0.58 + 0.07 * side * wave, up), l.root[2] - 0.24];
      return limb(l.root, paw, bearBones.humerus, bearBones.forearm, [side, -0.2, 0.2]);
    }),
    wrist: [0.55 + 0.25 * wave, 0.55 - 0.25 * wave],
    head: { nod: -0.1 * up, turn: 0, tilt: 0.1 * wave },
  };
}

export type Pitch = {
  time: number;
  // The ball lifted behind the head, the arm swung over, and down again.
  raise: number;
  swing: number;
  rest: number;
  // Both paws up: it has hit.
  glad: number;
};
/** Sitting, the right paw (+x) with the ball. */
export function pitchPose({ time, raise, swing, rest, glad }: Pitch): BearPose {
  const s = bearPose({ time, walk: 0, moving: 0, down: 1 }),
    up = raise * (1 - rest);
  const to = (a: V, b: V, t: number): V => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  const arms = s.arms.map((l, k) => {
    const side = sides[k];
    // The other paw points where the ball will go.
    const aim: V = k ? to([0.62, 1.82, 0.72], [0.36, 1.5, -0.5], swing) : [-0.42, 1.42, -0.5];
    const paw = to(to(l.end, aim, up), [side * 0.62, 1.9, 0], glad);
    return limb(l.root, paw, bearBones.humerus, bearBones.forearm, [side * 0.8, mix(-0.2, 0.1, up), 0.5]);
  });
  return {
    ...s,
    arms,
    wrist: s.wrist.map((w) => mix(w, 0, Math.max(up, glad))),
    head: { nod: mix(s.head.nod, -0.12, Math.max(up, glad)), turn: 0, tilt: mix(s.head.tilt, 0, up) },
  };
}

/** Down the hill on its bottom, arms up for joy (glad: 0..1), seen from behind. */
export function slidePose({ time: t, lean, glad }: { time: number; lean: number; glad: number }): BearPose {
  const s = bearPose({ time: t, walk: 0, moving: 0, down: 1 });
  const arms = s.arms.map((l, k) => {
    const side = sides[k],
      wave = Math.sin(t * 7 + k * 1.4) * glad;
    // Paws out to steer, up to wave.
    const paw: V = [side * mix(0.78, 0.62, glad) + 0.08 * wave, l.root[1] + mix(-0.16, 0.52, glad) + side * lean * 0.4, l.root[2] - 0.12 - 0.08 * wave];
    return limb(l.root, paw, bearBones.humerus, bearBones.forearm, [side * 0.6, -0.8, 0.3]);
  });
  const legs = s.legs.map((l, k) =>
    limb(l.root, [l.end[0], l.end[1] + 0.05 * Math.sin(t * 9 + k * 2), l.end[2]], bearBones.femur, bearBones.shin, [sides[k] * 0.45, 0.25, -1]),
  );
  return { ...s, arms, legs, wrist: [0.1, 0.1], head: { nod: 0.05 * Math.sin(t * 5), turn: -lean * 0.8, tilt: lean * 0.7 } };
}

export type Tussle = {
  time: number;
  // 0 up on its hind legs, 1 on its seat, to be rolled on its back.
  down: number;
  // How much it is at it, and how far it bends over the other one.
  play: number;
  upon: number;
};
/** A cub romping with the one in front of it. */
export function tusslePose({ time: t, down, play, upon }: Tussle): BearPose {
  const s = bearPose({ time: t, walk: t * 5, moving: 0.7 * play * (1 - down), down }),
    // Bent toward the other one.
    bend = (0.12 + 0.1 * Math.sin(t * 3.1) * play + 0.28 * upon) * (1 - down);
  const over = ([x, y, z]: V): V => {
    const [, hy, hz] = s.hips;
    return [x, hy + (y - hy) * Math.cos(bend) + (z - hz) * Math.sin(bend), hz + (z - hz) * Math.cos(bend) - (y - hy) * Math.sin(bend)];
  };
  const arms = s.arms.map((l, k) => {
    const side = sides[k],
      beat = Math.sin(t * 6.3 + k * Math.PI) * play,
      root = over(l.root);
    // Paws on the other's shoulders, slapping by turns; on its back, all in the air.
    const paw: V = [
      side * mix(0.24, 0.42, down),
      root[1] + mix(0.1 + 0.2 * beat - 0.45 * upon, 0.34 + 0.16 * beat, down),
      root[2] - mix(0.62 + 0.08 * beat, 0.46 - 0.16 * beat, down),
    ];
    return limb(root, paw, bearBones.humerus, bearBones.forearm, [side * 0.8, -0.5, 0.3]);
  });
  const legs = s.legs.map((l, k) => {
    const kick = Math.sin(t * 6.3 + k * Math.PI + 1) * play * down;
    return limb(l.root, [l.end[0], l.end[1] + 0.12 * kick, l.end[2]], bearBones.femur, bearBones.shin, [sides[k] * 0.45, 0.25, -1]);
  });
  return {
    ...s,
    lean: s.lean - bend,
    arms,
    legs,
    wrist: [0.2, 0.2],
    head: { nod: 0.1 * Math.sin(t * 3.1) * play + 0.3 * upon, turn: 0.2 * Math.sin(t * 2.3) * play, tilt: 0.16 * Math.sin(t * 2.9) * play },
  };
}
