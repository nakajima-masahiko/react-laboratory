import { Euler, Quaternion, Vector3 } from "three";
import { limb, type V } from "./bear-pose";

// The joints of an animal that rides a board sideways, for the drawing. Both
// feet stay in the bindings; the knees set how high the hips are, the trunk
// bends and turns from the hips up through the loin to the chest, and each
// arm bends at the elbow, so no bone ever stretches. The ways of doing it
// (hips from the knee angle, the turn shared out along the spine, a smooth
// curve through key poses) follow https://github.com/na-bey/gait-motion
// (MIT licence); the numbers are made up for animals on boards.
// Metres before scaling; the breast toward -x, the way it goes toward -z.
export type Build = {
  thigh: number;
  shin: number;
  upper: number;
  fore: number;
  // From the hips: a hip joint, the loin; from the loin: the chest; from the
  // chest: a shoulder. Those on the hind side (+z).
  hip: V;
  loin: V;
  chest: V;
  shoulder: V;
  // How far the hips go back as the knees bend, and a shoulder up with its arm.
  back: number;
  shrug: number;
  // The hips of one that sits on the snow, and its hand behind it.
  seat: V;
  prop: V;
  // Where a hand takes hold of the board.
  hold: V;
};
// How much of the bend and of the turn between hips and chest each has.
const BEND = { hips: 0.4, loin: 0.3, chest: 0.3 };
const TURN = { hips: 0.15, loin: 0.3, chest: 0.55 };

export type BoardPose = {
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
  // The head to one side (rad).
  tilt?: number;
  // How each link of the tail and of the scarf swings to a side.
  tail: (link: number) => number;
  scarf: (link: number) => number;
};
export type BoardRide = {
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
export const DEG = Math.PI / 180;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const mixV = (a: V, b: V, t: number): V => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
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
export function boardJoints(build: Build, p: BoardPose): Joints {
  const { thigh, shin, upper, fore, hip, shoulder, seat } = build,
    // The hips sink straight from how far the knees bend, and go back over
    // the heels as the trunk comes forward: it stays in balance.
    reach = Math.sqrt(thigh ** 2 + shin ** 2 + 2 * thigh * shin * Math.cos(p.knee)),
    back = build.back * Math.sin(Math.min(Math.PI / 2, p.knee * 0.75)),
    apart = p.feet.wide - hip[2],
    stands = p.feet.high + Math.sqrt(Math.max(0.01, reach ** 2 - back ** 2 - apart ** 2)) - hip[1];
  const hips: V = [mix(back, seat[0], p.sit), mix(stands, seat[1], p.sit), p.shift];
  const part = (share: { bend: number; turn: number }) => q(-p.side * share.bend, p.twist * share.turn, p.fold * share.bend);
  const a = part({ bend: BEND.hips, turn: TURN.hips }),
    b = a.clone().multiply(part({ bend: BEND.loin, turn: TURN.loin })),
    c = b.clone().multiply(part({ bend: BEND.chest, turn: TURN.chest }));
  const from = (at: V, turn: Quaternion, v: V) => list(new Vector3(...v).applyQuaternion(turn).add(new Vector3(...at)));
  const loin = from(hips, a, build.loin),
    chest = from(loin, b, build.chest);
  const legs = [-1, 1].map((s) => {
    const root = from(hips, a, [hip[0], hip[1], s * hip[2]]);
    // The knees go forward over the toes and a little apart.
    return limb(root, [0, p.feet.high, s * p.feet.wide], thigh, shin, [-1, 0.25, s * 0.4]);
  });
  const arms = [-1, 1].map((s, k) => {
    const goal = p.hands[k],
      // The shoulder rises with the arm.
      root = from(chest, c, [shoulder[0], shoulder[1] + build.shrug * ramp(goal[1] - shoulder[1], 0, upper + fore), s * shoulder[2]]);
    let to = from(chest, c, goal);
    if (k) {
      to = mixV(to, build.hold, p.grab);
      to = mixV(to, build.prop, p.prop);
    }
    const pole = list(new Vector3(0.55, -0.7, s * 0.7).applyQuaternion(c));
    return limb(root, to, upper, fore, pole);
  });
  // The head stays level while the trunk works under it.
  const head = c.clone().invert().multiply(q((p.tilt ?? 0) - 0.15 * p.side, p.look, 0.12 * p.fold + p.nod));
  return { hips: { at: hips, turn: a }, loin: { at: loin, turn: b }, chest: { at: chest, turn: c }, head, legs, arms };
}
