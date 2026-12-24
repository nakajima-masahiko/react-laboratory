// The joints of a brown bear standing on its hind legs, for the drawing.
// Bone lengths follow measured skeletons of Ursus arctos: a big male's
// humerus is about 0.44 m, radius 0.31, femur 0.51 and tibia 0.35. The shin
// is much shorter than the thigh, and the bear stands on the whole sole with
// its heel down, as we do. Metres; y up from the snow, -z toward the skier.
export type V = [number, number, number];
export const bearBones = { humerus: 0.44, forearm: 0.33, femur: 0.5, shin: 0.35 };
/** The ankle's height over the sole. */
export const ANKLE = 0.13;
const HIP = 0.2;
const SHOULDER: V = [0.36, 0.98, -0.04];

export type Limb = { root: V; bend: V; end: V };
export type BearPose = {
  // The hips, and how the trunk leans: back (+), and to a side.
  hips: V;
  lean: number;
  sway: number;
  arms: Limb[];
  legs: Limb[];
  // How far each wrist lets the paw hang, and each foot is turned up.
  wrist: number[];
  foot: number[];
  head: { nod: number; turn: number; tilt: number };
};
export type BearMood = {
  // A clock for breathing and waving (s).
  time: number;
  // How far it has walked sideways (rad of a step), and how much it does now.
  walk: number;
  moving: number;
  // 0 standing, 1 sitting on the snow.
  down: number;
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const along = (a: V, d: V, k: number): V => [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k];

// The joint between two bones, bent toward pole. An end out of reach is
// brought back within it, so no bone ever stretches.
export function limb(root: V, goal: V, a: number, b: number, pole: V): Limb {
  const way = sub(goal, root),
    far = Math.hypot(...way) || 1e-6,
    d = Math.max(Math.abs(a - b) + 0.02, Math.min(a + b - 0.005, far));
  const u: V = [way[0] / far, way[1] / far, way[2] / far];
  const side = along(pole, u, -dot(pole, u)),
    l = Math.hypot(...side) || 1;
  const p = (a * a - b * b + d * d) / (2 * d),
    out = Math.sqrt(Math.max(0, a * a - p * p));
  return {
    root,
    bend: along(along(root, u, p), side, out / l),
    end: along(root, u, d),
  };
}

export function bearPose({ time: t, walk, moving, down }: BearMood): BearPose {
  const breath = Math.sin(t * 1.6);
  const hips: V = [
    0.05 * Math.sin(t * 0.9) * (1 - down),
    mix(0.88 + 0.012 * breath, 0.3, down) - 0.03 * moving,
    mix(0.06, 0.3, down),
  ];
  const lean = mix(0.04, 0.2, down),
    sway = 0.05 * Math.sin(t * 0.9 + 0.6) * (1 - down) + 0.05 * moving * Math.sin(walk);
  // From the trunk's own axes to the bear's.
  const trunk = ([x, y, z]: V): V => {
    const yy = y * Math.cos(lean) - z * Math.sin(lean),
      zz = y * Math.sin(lean) + z * Math.cos(lean);
    return [
      hips[0] + x * Math.cos(sway) - yy * Math.sin(sway),
      hips[1] + x * Math.sin(sway) + yy * Math.cos(sway),
      hips[2] + zz,
    ];
  };
  const sides = [-1, 1];
  const legs = sides.map((side, k) => {
    // Sideways in short steps, one foot after the other; sitting, the soles
    // point at the skier.
    const step = walk + k * Math.PI;
    const ankle: V = [
      side * mix(0.27, 0.42, down) + 0.1 * moving * Math.sin(step),
      mix(ANKLE + 0.13 * moving * Math.max(0, Math.cos(step)), 0.22, down),
      mix(0.04, -0.4, down),
    ];
    const root: V = [hips[0] + side * HIP, hips[1], hips[2]];
    return limb(root, ankle, bearBones.femur, bearBones.shin, [side * 0.45, 0.25, -1]);
  });
  const arms = sides.map((side, k) => {
    const root = trunk([side * SHOULDER[0], SHOULDER[1], SHOULDER[2]]);
    const wave = Math.sin(t * 2.2 + k * 1.3);
    // Spread to bar the way, the elbows low and the paws up; sitting, they
    // rest on the belly.
    const paw = trunk([
      side * mix(0.93 + 0.03 * wave, 0.3, down),
      mix(1.12 + 0.13 * wave, 0.45, down),
      mix(-0.3, -0.52, down),
    ]);
    return limb(root, paw, bearBones.humerus, bearBones.forearm, [side * 0.5, -1, 0.35]);
  });
  return {
    hips,
    lean,
    sway,
    arms,
    legs,
    wrist: sides.map((_, k) => mix(0.35 + 0.2 * Math.sin(t * 2.2 + k * 1.3 - 0.7), 0.3, down)),
    foot: [mix(0, 1.25, down), mix(0, 1.25, down)],
    head: {
      nod: 0.06 * Math.sin(t * 1.1) + 0.12 * down,
      turn: 0.12 * Math.sin(t * 0.7),
      // Its head to one side: what was that?
      tilt: 0.09 * Math.sin(t * 0.8 + 1) + 0.24 * down,
    },
  };
}
