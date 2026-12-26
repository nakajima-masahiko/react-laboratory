import { Euler, Quaternion, Vector3 } from "three";
import { limb, type V } from "./bear-pose";

// The joints of the snow leopard that rides the half-pipe, for the drawing.
// Both feet stay in the bindings; the knees set how high the hips are, the
// trunk bends and turns from the hips up through the loin to the chest, and
// each arm bends at the elbow, so no bone ever stretches. Its moves are
// tables of joint angles along one crossing of the pipe. The ways of doing
// it (hips from the knee angle, the turn shared out along the spine, a smooth
// curve through key poses) follow https://github.com/na-bey/gait-motion
// (MIT licence); the numbers are made up for a leopard on a board.
// Metres before scaling; the breast toward -x, the way it goes toward -z.
export const LEOPARD = { thigh: 0.38, shin: 0.36, upper: 0.29, fore: 0.28 };
/** Half the distance of its feet on the board, and how high its ankles are. */
export const BINDING = { wide: 0.3, high: 0.17 };
const HIP: V = [0, -0.02, 0.1];
export const LOIN: V = [0, 0.13, 0];
export const CHEST: V = [0, 0.19, 0];
const SHOULDER: V = [0, 0.25, 0.165];
// How much of the bend and of the turn between hips and chest each has.
const BEND = { hips: 0.4, loin: 0.3, chest: 0.3 };
const TURN = { hips: 0.15, loin: 0.3, chest: 0.55 };
export const TAIL = 6;
export const SCARF = 4;

export type LeopardPose = {
  // How far the knees are bent (rad), and the trunk forward over them, to
  // its front foot (+), and round toward the tail of the board (+).
  knee: number;
  fold: number;
  side: number;
  twist: number;
  // The hips along the board; 1: down on the snow behind it.
  shift: number;
  sit: number;
  feet: { wide: number; high: number };
  // Where the hands go, from the chest: the front one, the hind one.
  hands: [V, V];
  // How far the hind hand has hold of the board, or of the snow behind.
  grab: number;
  prop: number;
  // Where the face points, against the board, and down.
  look: number;
  nod: number;
  // How each link of the tail and of the scarf swings to a side.
  tail: (link: number) => number;
  scarf: (link: number) => number;
};
const DEG = Math.PI / 180;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixV = (a: V, b: V, t: number): V => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const ramp = (t: number, a: number, b: number) => {
  const u = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/** A smooth curve through rows of [when, ...values] that come round again
 *  after `round`: level where a value turns back, so it never overshoots. */
export function through(rows: readonly (readonly number[])[], when: number, round: number) {
  const t = ((when % round) + round) % round,
    many = rows.length - 1;
  let i = 0;
  while (i < many - 1 && rows[i + 1][0] < t) i++;
  const a = rows[i],
    b = rows[i + 1],
    h = b[0] - a[0],
    s = (t - a[0]) / h;
  const slope = (j: number, k: number) => {
    const q = rows[j % many],
      p = j % many ? rows[(j % many) - 1] : rows[many - 1],
      r = rows[(j % many) + 1],
      u = (q[k] - p[k]) / (j % many ? q[0] - p[0] : round - p[0]),
      v = (r[k] - q[k]) / (r[0] - q[0]);
    return u * v > 0 ? (2 * u * v) / (u + v) : 0;
  };
  return a.slice(1).map((v, n) => {
    const k = n + 1;
    return mix(v, b[k], s * s * (3 - 2 * s)) + h * s * (1 - s) * ((1 - s) * slope(i, k) - s * slope(i + 1, k));
  });
}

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

export type LeopardRide = {
  // How far across: 0..1 on the snow, 1..2 in the air; or, for one that
  // weaves over open snow, how far it leans into its turn (-1..1).
  crossing?: number;
  carve?: number;
  time: number;
  // Run into and sitting (0..1); glad to see the skier (0..1).
  sit: number;
  greet: number;
  look: number;
};
/** Its pose as it rides. */
export function leopardRide({ crossing, carve = 0, time, sit, greet, look }: LeopardRide): LeopardPose {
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

const q = (x: number, y: number, z: number) => new Quaternion().setFromEuler(new Euler(x, y, z, "YXZ"));
const list = (v: Vector3): V => [v.x, v.y, v.z];
export type Joints = {
  hips: { at: V; turn: Quaternion };
  loin: { at: V; turn: Quaternion };
  chest: { at: V; turn: Quaternion };
  // Against the chest.
  head: Quaternion;
  legs: { root: V; bend: V; end: V }[];
  arms: { root: V; bend: V; end: V }[];
};
/** Where every joint is, over the middle of the board. Front limbs first. */
export function leopardJoints(p: LeopardPose): Joints {
  const { thigh, shin, upper, fore } = LEOPARD,
    // The hips sink straight from how far the knees bend, and go back over
    // the heels as the trunk comes forward: it stays in balance.
    reach = Math.sqrt(thigh ** 2 + shin ** 2 + 2 * thigh * shin * Math.cos(p.knee)),
    back = 0.17 * Math.sin(Math.min(Math.PI / 2, p.knee * 0.75)),
    apart = p.feet.wide - HIP[2],
    stands = p.feet.high + Math.sqrt(Math.max(0.02, reach ** 2 - back ** 2 - apart ** 2)) - HIP[1];
  const hips: V = [mix(back, 0.38, p.sit), mix(stands, 0.2, p.sit), p.shift];
  const part = (share: { bend: number; turn: number }) => q(-p.side * share.bend, p.twist * share.turn, p.fold * share.bend);
  const a = part({ bend: BEND.hips, turn: TURN.hips }),
    b = a.clone().multiply(part({ bend: BEND.loin, turn: TURN.loin })),
    c = b.clone().multiply(part({ bend: BEND.chest, turn: TURN.chest }));
  const from = (at: V, turn: Quaternion, v: V) => list(new Vector3(...v).applyQuaternion(turn).add(new Vector3(...at)));
  const loin = from(hips, a, LOIN),
    chest = from(loin, b, CHEST);
  const legs = [-1, 1].map((s) => {
    const root = from(hips, a, [HIP[0], HIP[1], s * HIP[2]]);
    // The knees go forward over the toes and a little apart.
    return limb(root, [0, p.feet.high, s * p.feet.wide], thigh, shin, [-1, 0.25, s * 0.4]);
  });
  const arms = [-1, 1].map((s, k) => {
    const goal = p.hands[k],
      // The shoulder rises with the arm.
      root = from(chest, c, [SHOULDER[0], SHOULDER[1] + 0.05 * ramp(goal[1], 0.2, 0.7), s * SHOULDER[2]]);
    let to = from(chest, c, goal);
    if (k) {
      to = mixV(to, [-0.18, 0.1, 0.02], p.grab);
      to = mixV(to, [0.62, 0.07, 0.3], p.prop);
    }
    const pole = list(new Vector3(0.55, -0.7, s * 0.7).applyQuaternion(c));
    return limb(root, to, upper, fore, pole);
  });
  // The head stays level while the trunk works under it.
  const head = c.clone().invert().multiply(q(-0.15 * p.side, p.look, 0.12 * p.fold + p.nod));
  return { hips: { at: hips, turn: a }, loin: { at: loin, turn: b }, chest: { at: chest, turn: c }, head, legs, arms };
}
