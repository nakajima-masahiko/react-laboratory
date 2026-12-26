import { boardJoints, DEG, mix, mixV, through, type BoardPose, type BoardRide, type Build } from "./board-pose";

// The snow leopard that flies over the half-pipe: its bones and its moves
// (board-pose.ts), a table of joint angles along one crossing of the pipe.
export const LEOPARD: Build = {
  thigh: 0.38,
  shin: 0.36,
  upper: 0.29,
  fore: 0.28,
  hip: [0, -0.02, 0.1],
  loin: [0, 0.13, 0],
  chest: [0, 0.19, 0],
  shoulder: [0, 0.25, 0.165],
  back: 0.17,
  shrug: 0.05,
  seat: [0.38, 0.2, 0],
  prop: [0.62, 0.07, 0.3],
  hold: [-0.18, 0.1, 0.02],
};
/** Half the distance of its feet on the board, and how high its ankles are. */
export const BINDING = { wide: 0.3, high: 0.17 };
export const TAIL = 6;
export const SCARF = 4;

// One crossing: 0 it comes down on the wall, 1 it leaves the other lip, 2 it
// is down again. Degrees: knees, fold, side, twist; then hands up, and hold
// of the board (0..1).
const CROSSING = [
  // The legs reach for the snow, then give.
  [0, 34, 20, 0, -14, 0.7, 0],
  [0.17, 104, 50, 5, -4, 0.2, 0],
  [0.36, 66, 34, 9, -22, 0.1, 0],
  // Low through the bottom, shoulders wound up against the turn to come.
  [0.56, 96, 46, 2, 26, 0.05, 0],
  [0.8, 60, 28, -6, 24, 0.45, 0],
  // Off the lip: straight as a spring, the arms first.
  [1, 14, 6, -8, -10, 0.95, 0],
  [1.07, 12, 4, -4, -34, 1, 0],
  // Knees to the chest, a hand on the board.
  [1.26, 108, 56, 4, -30, 0.6, 0.75],
  [1.38, 124, 68, 7, -24, 0.5, 1],
  [1.58, 120, 66, 5, -20, 0.5, 1],
  // It lets go, opens and looks for its landing.
  [1.78, 62, 30, 0, -10, 0.8, 0],
  [1.92, 26, 14, -2, -14, 0.9, 0],
  [2, 34, 20, 0, -14, 0.7, 0],
] as const;

/** Its pose as it rides. */
export function leopardRide({ crossing, carve = 0, time, sit, greet, look }: BoardRide): BoardPose {
  const deep = Math.abs(carve);
  const at = (late: number) =>
    crossing === undefined
      ? // Low in the middle of a turn, up as it goes over to the next.
        [38 + 52 * deep, 20 + 20 * deep, 13 * carve, -16 + 20 * carve, 0.12 * (1 - deep), 0]
      : through(CROSSING, crossing - late, 2);
  const [knee, fold, side, twist, lift, grab] = at(0),
    hold = grab * (1 - sit),
    up = greet * (1 - hold),
    wave = Math.sin(time * 9);
  const sway = Math.sin(time * 5) * 0.05;
  const front = mixV([-0.27, 0.06 + sway, -0.42], [-0.12, 0.76, -0.46], lift),
    hind = mixV([-0.12, 0.08 - sway, 0.46], [-0.12, 0.74, 0.46], lift);
  // What hangs behind follows a moment late, each link later than the last.
  const drag = (link: number) => {
    const [, , leans, turns] = at(0.03 * (link + 1));
    return 0.3 * Math.tanh((turns - twist + leans - side) * DEG);
  };
  return {
    knee: knee * DEG,
    fold: mix(fold * DEG, -0.3, sit),
    side: side * DEG * (1 - sit),
    twist: twist * DEG * (1 - 0.6 * sit),
    shift: 0.05 * Math.sin(twist * DEG) * (1 - sit),
    sit,
    feet: BINDING,
    hands: [
      mixV(mixV(front, [0.2, 0.42, -0.5], hold), [-0.12, 0.74, -0.3 + 0.1 * wave], up),
      hind,
    ],
    grab: hold,
    prop: sit,
    look,
    nod: 0.1 * hold,
    tail: (k) => 0.14 * Math.sin(time * 3.2 - k * 0.75) - drag(k),
    scarf: (k) => 0.17 * Math.sin(time * 9 - k * 1.15) + drag(k),
  };
}
export const leopardJoints = (p: BoardPose) => boardJoints(LEOPARD, p);
