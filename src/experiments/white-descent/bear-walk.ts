import { ANKLE, bearBones, bearPose, limb, type BearPose, type V } from "./bear-pose";

// The same skeleton on all fours, for the mothers and their cubs. A bear
// walks on its whole soles, hind and fore, and moves the two legs of a side
// one just after the other; its head hangs level with the back or lower.
// Metres; y up from the snow, -z where it is going.

/** One stride of a big male (m): shorter by the size of a smaller bear. */
export const BEAR_STRIDE = 1.05;
/** The wrist's height over the snow with the forepaw flat. */
export const WRIST = 0.11;
// The share of a stride that a foot is on the snow, and when each one lands:
// left hind, right hind, left fore, right fore.
const STANCE = 0.64;
const LANDS = { legs: [0, 0.5], arms: [0.22, 0.72] };
const HIP = 0.2;
const SHOULDER: V = [0.27, 0.98, 0.02];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const between = (a: V, b: V, t: number): V => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

export type Walk = {
  // A clock for breathing (s), how many strides it has walked, and how much
  // it walks now: 0 standing, 1 under way.
  time: number;
  stride: number;
  moving: number;
  // 0 on its feet, 1 sitting on the snow.
  down: number;
  // The turn of its head to a side, and how far it lowers it to sniff.
  look: number;
  sniff: number;
};
/** One bound of a big male at a run (m). */
export const BEAR_BOUND = 2.5;
export type Gallop = Pick<Walk, "time" | "look"> & {
  // How many bounds it has run, and how much it runs: 0 standing still.
  bound: number;
  moving: number;
};
/** A bear's pose, and how far each forepaw lies flat (1) or hangs (0). */
export type WalkPose = BearPose & { flat: number; paws: number[]; neck: V };

export function walkPose({ time: t, stride, moving, down, look, sniff }: Walk): WalkPose {
  const beat = stride * 2 * Math.PI,
    sit = bearPose({ time: t, walk: 0, moving: 0, down: 1 });
  const hips = between(
    [0.03 * moving * Math.sin(beat), 0.81 + 0.012 * moving * Math.sin(2 * beat) + 0.006 * Math.sin(t * 1.6), 0.6],
    sit.hips,
    down,
  );
  const lean = mix(-Math.PI / 2 - 0.03, sit.lean, down),
    sway = mix(0.035 * moving * Math.sin(beat + 0.6), sit.sway, down);
  // From the trunk's own axes to the bear's, as in bearPose.
  const trunk = ([x, y, z]: V): V => {
    const yy = y * Math.cos(lean) - z * Math.sin(lean),
      zz = y * Math.sin(lean) + z * Math.cos(lean);
    return [
      hips[0] + x * Math.cos(sway) - yy * Math.sin(sway),
      hips[1] + x * Math.sin(sway) + yy * Math.cos(sway),
      hips[2] + zz,
    ];
  };
  // How far a foot is before (-) or behind its place, and how high it is
  // lifted: back with the snow while it stands, forward again through the air.
  const step = (lands: number) => {
    const at = (((stride - lands) % 1) + 1) % 1,
      reach = (BEAR_STRIDE * STANCE) / 2;
    if (at < STANCE) return { z: reach * (2 * (at / STANCE) - 1), up: 0 };
    const u = (at - STANCE) / (1 - STANCE);
    return { z: reach * (1 - 2 * u * u * (3 - 2 * u)), up: Math.sin(Math.PI * u) * moving };
  };
  const sides = [-1, 1];
  const legs = sides.map((side, k) => {
    const s = step(LANDS.legs[k]);
    return limb(
      [hips[0] + side * HIP, hips[1], hips[2]],
      between([side * 0.21, ANKLE + 0.1 * s.up, 0.62 + s.z], sit.legs[k].end, down),
      bearBones.femur,
      bearBones.shin,
      [side * 0.3, 0.1, -1],
    );
  });
  const fore = sides.map((_, k) => step(LANDS.arms[k]));
  const arms = sides.map((side, k) =>
    limb(
      trunk([side * mix(SHOULDER[0], 0.36, down), SHOULDER[1], mix(SHOULDER[2], -0.04, down)]),
      between([side * 0.19, WRIST + 0.13 * fore[k].up, -0.4 + fore[k].z], sit.arms[k].end, down),
      bearBones.humerus,
      bearBones.forearm,
      [side * mix(0.15, 0.5, down), -0.6 * down, 1],
    ),
  );
  const low = sniff * (1 - down);
  return {
    hips,
    lean,
    sway,
    arms,
    legs,
    wrist: sit.wrist,
    foot: legs.map((_, k) => mix(-0.3 * step(LANDS.legs[k]).up, sit.foot[k], down)),
    flat: 1 - down,
    // Toes down as it leaves the snow.
    paws: fore.map((s) => Math.PI / 2 - 0.9 * s.up),
    neck: between([0, 1.42, mix(0.12, -0.2, low)], [0, 1.4, -0.07], down),
    head: {
      nod: mix(0.12 + 0.5 * low + 0.04 * moving * Math.sin(2 * beat), sit.head.nod, down),
      turn: look,
      tilt: mix(0.04 * moving * Math.sin(beat), sit.head.tilt, down),
    },
  };
}

// At a run both hind feet push off nearly as one, then both forefeet take the
// weight: the back goes up and down like a rocking horse.
const PUSH = 0.3;
const BOUNDS = { legs: [0, 0.08], arms: [0.46, 0.56] };
/** The same bear galloping. */
export function gallopPose({ time, bound, moving, look }: Gallop): WalkPose {
  const s = walkPose({ time, stride: 0, moving: 0, down: 0, look, sniff: 0 }),
    beat = 2 * Math.PI * bound,
    // Down in front as the forefeet land, up as the hind ones do.
    rock = -Math.cos(beat - 0.9),
    hips: V = [0, mix(s.hips[1], 0.79 + 0.05 * Math.sin(2 * beat), moving), 0.6],
    lean = -Math.PI / 2 - 0.03 - 0.13 * rock * moving;
  const trunk = ([x, y, z]: V): V => [
    x,
    hips[1] + y * Math.cos(lean) - z * Math.sin(lean),
    hips[2] + y * Math.sin(lean) + z * Math.cos(lean),
  ];
  const step = (lands: number) => {
    const at = (((bound - lands) % 1) + 1) % 1,
      reach = (BEAR_BOUND * PUSH) / 2;
    if (at < PUSH) return { z: reach * (2 * (at / PUSH) - 1) * moving, up: 0 };
    const u = (at - PUSH) / (1 - PUSH);
    return { z: reach * (1 - 2 * u * u * (3 - 2 * u)) * moving, up: Math.sin(Math.PI * u) * moving };
  };
  const sides = [-1, 1],
    hind = BOUNDS.legs.map(step),
    fore = BOUNDS.arms.map(step);
  return {
    ...s,
    hips,
    lean,
    sway: 0,
    legs: sides.map((side, k) =>
      limb([side * HIP, hips[1], hips[2]], [side * 0.21, ANKLE + 0.24 * hind[k].up, 0.55 + hind[k].z], bearBones.femur, bearBones.shin, [side * 0.3, 0.1, -1]),
    ),
    arms: sides.map((side, k) =>
      limb(trunk(SHOULDER.map((v, i) => (i ? v : v * side)) as V), [side * 0.18, WRIST + 0.26 * fore[k].up, -0.42 + fore[k].z], bearBones.humerus, bearBones.forearm, [side * 0.15, 0, 1]),
    ),
    foot: hind.map((h) => -0.7 * h.up),
    paws: fore.map((f) => Math.PI / 2 - 1.1 * f.up),
    head: { nod: 0.02 - 0.1 * rock * moving, turn: look, tilt: 0 },
  };
}
