import { DEG, mix, mixV, through, type BoardPose, type BoardRide, type Build } from "./board-pose";

// The mountain hare that rides the half-pipe: short legs, a big head and
// long ears (board-pose.ts). It springs more than the leopard, and holds its
// head to one side.
export const RABBIT: Build = {
  thigh: 0.2,
  shin: 0.19,
  upper: 0.165,
  fore: 0.16,
  hip: [0, -0.01, 0.075],
  loin: [0, 0.09, 0],
  chest: [0, 0.12, 0],
  shoulder: [0, 0.075, 0.12],
  back: 0.09,
  shrug: 0.03,
  seat: [0.27, 0.15, 0],
  prop: [0.42, 0.06, 0.2],
  hold: [-0.13, 0.09, 0.02],
};
export const RABBIT_BINDING = { wide: 0.25, high: 0.125 };
/** The share of a crossing from the lip to where it is on the snow again. */
export const RABBIT_HOP = 0.104;

// One crossing, from the top of the hop over one lip (0) to that over the
// other (1). Degrees: knees, fold, side, twist; then hands up (0..1), and how
// much of a hop it is, for what it does with its hands there.
const CROSSING = [
  [0, 104, 44, 0, -16, 0.5, 1],
  // Legs out for the snow, and give.
  [0.1, 34, 16, 0, -10, 0.85, 0.1],
  [0.18, 100, 46, 6, 2, 0.15, 0],
  [0.3, 50, 22, 9, -18, 0.3, 0],
  // A little spring in the middle, just for fun.
  [0.42, 84, 34, 2, -8, 0.1, 0],
  [0.52, 30, 12, -3, -20, 0.55, 0],
  // Down again, wound up for the lip.
  [0.7, 98, 42, 0, 20, 0, 0],
  [0.89, 18, 8, -7, -4, 0.95, 0.1],
  [1, 104, 44, 0, -16, 0.5, 1],
] as const;

/** Its pose as it rides. star: both paws up in a hop, not one on the board. */
export function rabbitRide({ crossing, carve = 0, time, sit, greet, look, star, late: own = 0 }: BoardRide & { star?: boolean; late?: number }) {
  const deep = Math.abs(carve);
  const at = (late: number) =>
    crossing === undefined ? [36 + 56 * deep, 16 + 20 * deep, 14 * carve, -14 + 18 * carve, 0.35 * (1 - deep), 0] : through(CROSSING, crossing - late, 1);
  const [knee, fold, side, twist, lift, hop] = at(0),
    air = hop * (1 - sit),
    hold = star ? 0 : air,
    up = greet * (1 - hold),
    wave = Math.sin(time * 11 + own),
    sway = 0.03 * Math.sin(time * 6 + own);
  const high = star ? mix(lift, 1, air) : lift;
  const front = mixV([-0.15, 0.01 + sway, -0.29], [-0.03, 0.27, -0.39], high),
    hind = mixV([-0.08, 0.03 - sway, 0.28], [-0.03, 0.27, 0.39], high);
  // What hangs from it follows a moment late: to a side, and up and down.
  const drag = (link: number) => {
      const [, , leans, turns] = at(0.022 * (link + 1));
      return 0.3 * Math.tanh((turns - twist + leans - side) * DEG);
    },
    sink = (link: number) => 0.4 * Math.tanh((knee - at(0.022 * (link + 1))[0]) * DEG);
  const pose: BoardPose & { ears: (ear: number, link: number) => number } = {
    knee: knee * DEG,
    fold: mix(fold * DEG, -0.25, sit),
    side: side * DEG * (1 - sit),
    twist: twist * DEG * (1 - 0.6 * sit),
    shift: 0.03 * Math.sin(twist * DEG) * (1 - sit),
    sit,
    feet: RABBIT_BINDING,
    hands: [mixV(mixV(front, [0.07, 0.24, -0.39], hold), [-0.05, 0.3, -0.36 + 0.06 * wave], up), hind],
    grab: hold,
    prop: sit,
    look,
    nod: 0.08 * hold,
    tilt: (0.09 * Math.sin(time * 2.3 + own) + 0.2 * greet) * (1 - air),
    tail: () => 0,
    scarf: (k) => 0.16 * Math.sin(time * 9 + own - k * 1.1) + drag(k),
    // Blown back; up as it sinks and flat as it springs, the tips last.
    ears: (ear, k) => (k ? 0.22 : 0.3 + 0.1 * ear) * (1 - 0.6 * air) - sink(k) * (k ? 1 : 0.7) + drag(k) + (k ? 0.1 : 0.05) * Math.sin(time * 10 + own + ear * 0.8 - k),
  };
  return pose;
}
export type RabbitPose = ReturnType<typeof rabbitRide>;
