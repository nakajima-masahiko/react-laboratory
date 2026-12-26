// Skier pose for the full course (#153, skeleton and IK). A joint chain is
// solved from the snow up: the skis and boots are placed first, then the
// pelvis height from a target knee angle, then each leg by two-bone IK
// with the knee bending forward over its own ski. The trunk turns in stages
// from the pelvis through the lumbar spine and thorax to the head.
//
// The numbers are drawing settings for this blocky skier, not human norms;
// nothing here models muscle force, ground reaction or joint loads, and
// nothing here touches the physics. Pure maths, so the harness can measure
// it (harness/white-descent/pose-tests.mjs).

export type V3 = [number, number, number];
type M3 = [number, number, number, number, number, number, number, number, number];

// Segment lengths, joint to joint, in metres. Fixed: the IK never stretches
// or shortens a bone.
export const BONES = {
  thigh: 0.46,
  shin: 0.44,
  upperArm: 0.3,
  forearm: 0.29,
  // Elbow height or so, long enough to touch the snow from a tall stance.
  pole: 1.3,
  // Ankle above the ski's base, in the boot.
  ankle: 0.25,
  // Hip joint centres either side of the pelvis midpoint (the femoral
  // heads, not the outer hip): the legs turn about these.
  hipHalf: 0.16,
  stance: 0.245,
  // Trunk chain offsets: pelvis to lumbar, lumbar to thorax, thorax to head.
  lumbar: 0.06,
  thorax: 0.24,
  head: 0.4,
  shoulder: [0.33, 0.32, 0] as V3,
} as const;

export type PoseInput = {
  // Edge-scaled lean, positive towards the skier's local +x (inside).
  lean: number;
  // Knee and hip bend from the turn, the air and the landing: about -0.1
  // standing tall at an edge change to 0.65.
  flex: number;
  // Tuck amount, 0 to 1 (smoothed by the caller).
  tuck: number;
  // In the air, 0 to 1: hands and poles lift.
  aloft: number;
  brake: number;
  // Side-slope roll of the snow under the skis.
  camber: number;
  // Pole plant 0..1 for the left (-1) and right (+1) pole.
  plant: [number, number];
  // Turn of the chest against the skis, positive towards local +x.
  twist: number;
  // Finish celebration: arms up, 0..1. Undefined while skiing.
  cheer?: number;
  // One fist (+x) held out to the side instead, 0..1, with cheer only.
  fist?: number;
};

export type Pose = {
  ski: { roll: number; yaw: [number, number] };
  pelvis: { at: V3; pitch: number; yaw: number; roll: number };
  lumbar: { pitch: number; yaw: number; roll: number };
  thorax: { pitch: number; yaw: number; roll: number };
  head: { pitch: number; yaw: number; roll: number };
  legs: { hip: V3; knee: V3; ankle: V3; forward: V3; up: V3 }[];
  arms: { shoulder: V3; elbow: V3; hand: V3; tip: V3; out: V3 }[];
  // Measured from the solved joints, for the tests.
  angles: {
    knee: [number, number];
    hip: [number, number];
    shin: [number, number];
    trunkPitch: number;
    trunkRoll: number;
    legIncline: number;
    headPitch: number;
    // Where the chest and the face point, against the skis.
    chestYaw: number;
    headYaw: number;
  };
};

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a: V3) => Math.sqrt(dot(a, a));
const unit = (a: V3): V3 => scale(a, 1 / (len(a) || 1));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// Rotation matrices in three.js's sense, composed like its default "XYZ"
// Euler order (matrix = Rx · Ry · Rz), so the groups in the scene match.
const rx = (a: number): M3 => {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [1, 0, 0, 0, c, -s, 0, s, c];
};
const ry = (a: number): M3 => {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [c, 0, s, 0, 1, 0, -s, 0, c];
};
const rz = (a: number): M3 => {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [c, -s, 0, s, c, 0, 0, 0, 1];
};
const mul = (a: M3, b: M3): M3 => {
  const o = new Array(9).fill(0) as M3;
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 3; k++) o[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j];
  return o;
};
const apply = (m: M3, v: V3): V3 => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
  m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
];
const euler = (x: number, y: number, z: number) => mul(mul(rx(x), ry(y)), rz(z));

// Two-bone IK: the joint between root and end, a from the root and b from
// the end, on the side the hint points to. The reach is clamped short of
// straight so the joint never snaps through.
export function twoBone(root: V3, end: V3, a: number, b: number, hint: V3) {
  const span = sub(end, root);
  const d = clamp(len(span), Math.abs(a - b) + 1e-4, (a + b) * 0.999);
  const u = unit(span);
  const along = (a * a - b * b + d * d) / (2 * d);
  const off = Math.sqrt(Math.max(0, a * a - along * along));
  const side = unit(sub(hint, scale(u, dot(hint, u))));
  return add(add(root, scale(u, along)), scale(side, off));
}

// Angle between two directions, in radians.
const between = (a: V3, b: V3) => Math.acos(clamp(dot(unit(a), unit(b)), -1, 1));

export function solvePose(p: PoseInput): Pose {
  const { thigh: a, shin: b } = BONES;
  const cheer = p.cheer;
  const tuck = cheer === undefined ? p.tuck : 0;
  const lean = cheer === undefined ? p.lean : 0;
  const flex = cheer === undefined ? p.flex : 0;
  // Skis: edged with the lean, laid on the side slope, tips together in a
  // snowplough. The boots and ankles ride on them.
  const roll = -lean * 0.66 + p.camber;
  const yaw: [number, number] = [-1, 1].map((s) => p.brake * -s * BONES.stance * 0.95) as [
    number,
    number,
  ];
  const ankles = [-1, 1].map((s, i) =>
    add([s * BONES.stance, 0, 0], apply(mul(ry(yaw[i]), rz(roll)), [0, BONES.ankle, -0.02])),
  );
  const forward = yaw.map((y) => apply(ry(y), [0, 0, 1]));
  const up = yaw.map((y) => apply(mul(ry(y), rz(roll)), [0, 1, 0]));
  // Pelvis height from the target knee angle and the boot's forward lean,
  // on a mean leg in the side view: ankle, then knee, then hip.
  // Capped: at most a little past a right angle at the knee, and as far
  // forward as a boot flexes.
  const kneeGoal = Math.min(1.85, 0.6 + flex * 1.4 + tuck * 0.8 + p.brake * 0.25);
  const shinGoal = Math.min(0.68, 0.3 + flex * 0.4 + tuck * 0.25 + p.brake * 0.08);
  const kneeY = BONES.ankle + b * Math.cos(shinGoal),
    kneeZ = b * Math.sin(shinGoal);
  const back = kneeGoal - shinGoal;
  let hipY = kneeY + a * Math.cos(back);
  const hipZ = kneeZ - a * Math.sin(back) - 0.02;
  // Inclination: the legs lean into the turn over the skis (pelvis shifted
  // inside); the pelvis drops on the inside so the inside leg bends more.
  const meanX = (ankles[0][0] + ankles[1][0]) / 2;
  const incline = lean * 0.45;
  const pelvisX = meanX + Math.sin(incline) * (hipY - BONES.ankle) * 0.85;
  const pelvisRoll = -lean * 0.16;
  // The pelvis tilts forward with the hips; the lumbar spine and thorax
  // take the rest of the trunk's bend in stages, and the head comes back up
  // so the eyes look down the hill, not at the skis.
  const trunk = 0.25 + flex * 0.6 + tuck * 0.75 + p.brake * 0.1;
  const pelvisPitch = trunk * 0.5;
  // Angulation: the trunk leans in less than the legs.
  const trunkRoll = -lean * 0.22;
  const spineRoll = trunkRoll - pelvisRoll;
  // Separation: the skis turn under a chest that stays facing down the
  // hill. A little at the hips, more through the lumbar spine and thorax.
  const twist = cheer === undefined ? p.twist : 0;
  const mPelvis = euler(pelvisPitch, twist * 0.2, pelvisRoll);
  const hips = () =>
    [-1, 1].map((s) =>
      add([pelvisX, hipY, hipZ], apply(mPelvis, [s * BONES.hipHalf, 0, 0])),
    );
  // Never ask a leg for more than it has: lower the pelvis if a hip is out
  // of reach of its ankle.
  for (let pass = 0; pass < 4; pass++) {
    const worst = Math.max(
      ...hips().map((h, i) => len(sub(h, ankles[i])) - (a + b) * 0.97),
    );
    if (worst <= 0) break;
    hipY -= worst + 0.002;
  }
  const solveLegs = () =>
    hips().map((hip, i) => {
      const ankle = ankles[i];
      // The knee bends over its own ski, drawn in with the edge.
      const hint = add(forward[i], [-Math.sin(roll) * 0.8, 0, 0]);
      const knee = twoBone(hip, ankle, a, b, hint);
      return { hip, knee, ankle, forward: forward[i], up: up[i] };
    });
  const shinTilt = (l: { knee: V3; ankle: V3; forward: V3; up: V3 }) => {
    const t = sub(l.knee, l.ankle);
    return Math.atan2(dot(t, l.forward), dot(t, l.up));
  };
  // The boot holds the shin forward: on a hard edge the long outside leg
  // would stand its shin up, so the pelvis sinks until it leans again.
  let legs = solveLegs();
  for (let pass = 0; pass < 8; pass++) {
    const short = 0.16 - Math.min(...legs.map(shinTilt));
    if (short <= 0) break;
    hipY -= short * 0.5;
    legs = solveLegs();
  }
  const pelvisAt: V3 = [pelvisX, hipY, hipZ];
  const lumbar = { pitch: trunk * 0.28, yaw: twist * 0.35, roll: spineRoll * 0.6 };
  const thorax = { pitch: trunk * 0.22, yaw: twist * 0.45, roll: spineRoll * 0.4 };
  // The eyes lead back towards where the skis are going.
  const head = { pitch: -trunk * 0.62, yaw: -twist * 0.3, roll: -trunkRoll * 0.5 };
  const mLumbar = mul(mPelvis, euler(lumbar.pitch, lumbar.yaw, lumbar.roll));
  const mThorax = mul(mLumbar, euler(thorax.pitch, thorax.yaw, thorax.roll));
  const thoraxAt = add(
    add(pelvisAt, apply(mPelvis, [0, BONES.lumbar, 0])),
    apply(mLumbar, [0, BONES.thorax, 0]),
  );
  // Arms: shoulder, elbow, hand. Hands ride in front of the body, low and
  // wide when skiing, together in front of the knees in a tuck, up for the
  // finish. Elbows point out and back.
  const arms = [-1, 1].map((s, i) => {
    const [sx, sy, sz] = BONES.shoulder;
    const shoulder = add(thoraxAt, apply(mThorax, [s * sx, sy, sz]));
    let hand: V3;
    let pole: V3;
    if (cheer !== undefined) {
      hand = add(shoulder, [s * (0.12 + 0.3 * cheer), lerp(-0.4, 0.48, cheer), 0.12]);
      if (s > 0 && p.fist) {
        const out = add(shoulder, [0.5, -0.16, 0.2]);
        hand = [0, 1, 2].map((k) => lerp(hand[k], out[k], p.fist!)) as V3;
      }
      pole = unit([s * lerp(0.12, 0.45, cheer), lerp(-0.72, 0.85, cheer), lerp(-0.68, -0.25, cheer)]);
    } else {
      const plant = p.plant[i];
      // The planting hand goes forward and a little down to the touch.
      const ski: V3 = add(shoulder, [
        s * 0.1,
        lerp(-0.4, -0.3, p.aloft) - plant * 0.06,
        0.32 + plant * 0.02,
      ]);
      const low: V3 = [pelvisX + s * 0.19, hipY + 0.02, Math.max(legs[i].knee[2], hipZ) + 0.2];
      hand = [lerp(ski[0], low[0], tuck), lerp(ski[1], low[1], tuck), lerp(ski[2], low[2], tuck)];
            const drag: V3 = [
        s * lerp(0.12, 0.22, p.aloft),
        lerp(-0.72, -0.5, p.aloft),
        lerp(-0.68, -0.85, p.aloft),
      ];
      const planted: V3 = [s * 0.12, -0.92, 0.36];
      const tucked: V3 = [s * 0.04, -0.14, -1];
      pole = unit(
        [0, 1, 2].map((k) => lerp(lerp(drag[k], planted[k], plant), tucked[k], tuck)) as V3,
      );
    }
    // Keep the hand within reach of the shoulder.
    const reach = sub(hand, shoulder);
    const most = (BONES.upperArm + BONES.forearm) * 0.97;
    if (len(reach) > most) hand = add(shoulder, scale(unit(reach), most));
    const elbow = twoBone(
      shoulder,
      hand,
      BONES.upperArm,
      BONES.forearm,
      [s * 0.7, -0.3, -0.65],
    );
    // A pole tip never goes into the snow (ankle height marks the snow at
    // the boots, 0 is the ski base).
    let tip = add(hand, scale(pole, BONES.pole));
    if (tip[1] < 0.03) {
      const flat = Math.hypot(pole[0], pole[2]) || 1;
      const dy = (0.03 - hand[1]) / BONES.pole;
      const k = Math.sqrt(Math.max(0, 1 - dy * dy)) / flat;
      tip = add(hand, scale([pole[0] * k, dy, pole[2] * k], BONES.pole));
    }
    return { shoulder, elbow, hand, tip, out: [s, 0, 0] as V3 };
  });
  const sideKnee = (i: number) => between(sub(legs[i].knee, legs[i].hip), sub(legs[i].ankle, legs[i].knee));
  const pelvisDown = apply(mPelvis, [0, -1, 0]),
    pelvisFwd = apply(mPelvis, [0, 0, 1]);
  const hipFlex = (i: number) => {
    const t = sub(legs[i].knee, legs[i].hip);
    return Math.atan2(dot(t, pelvisFwd), dot(t, pelvisDown));
  };
  const mHead = mul(mThorax, euler(head.pitch, head.yaw, head.roll));
  const thoraxUp = apply(mThorax, [0, 1, 0]);
  const headUp = apply(mHead, [0, 1, 0]);
  // Across the shoulders and the eyes, seen from above.
  const facing = (m: M3) => {
    const across = apply(m, [1, 0, 0]);
    return Math.atan2(-across[2], across[0]);
  };
  return {
    ski: { roll, yaw },
    pelvis: { at: pelvisAt, pitch: pelvisPitch, yaw: twist * 0.2, roll: pelvisRoll },
    lumbar,
    thorax,
    head,
    legs,
    arms,
    angles: {
      knee: [sideKnee(0), sideKnee(1)],
      hip: [hipFlex(0), hipFlex(1)],
      shin: [shinTilt(legs[0]), shinTilt(legs[1])],
      trunkPitch: Math.atan2(thoraxUp[2], thoraxUp[1]),
      trunkRoll: Math.atan2(thoraxUp[0], thoraxUp[1]),
      legIncline: Math.atan2(pelvisX - meanX, hipY - BONES.ankle),
      headPitch: Math.atan2(headUp[2], headUp[1]),
      chestYaw: facing(mThorax),
      headYaw: facing(mHead),
    },
  };
}
