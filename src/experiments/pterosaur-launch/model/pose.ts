/** 離陸の動作モデル。描画に依存しない純粋な計算だけを置く */
import { add, curve, DEG, hermite, mad, mix, mul, slerp, smooth, solveJoint, sub, unit, vec } from './vec';
import type { Vec } from './vec';

/** 再生範囲(秒)。0 が沈み込みの開始 */
export const START = -0.4;
export const END = 3.4;

/** モデルに使う骨の長さ(m)。出典は README を参照 */
export const BONE = {
  hu: 0.255,
  ul: 0.432,
  mc: 0.256,
  ph: [0.554, 0.482, 0.375, 0.238],
  fe: 0.234,
  ti: 0.286,
  mt: 0.12,
  trunk: 0.36,
  neck: 0.52,
};
export const SKULL = 0.617;

/** 最初の打ち下ろしの時刻、羽ばたきの周期、打ち下ろしが占める割合 */
export const FIRST_STROKE = 1.26;
const PERIOD = 0.46,
  DOWN = 0.56;
/** 羽ばたきの進み。0-1が打ち下ろし、1-2が打ち上げ。2つ目は何回目か */
export const strokeAt = (t: number): [number, number] => {
  const s = (t - FIRST_STROKE) / PERIOD;
  if (s < 0) return [0, 0];
  const k = Math.floor(s),
    f = s - k;
  return f < DOWN ? [f / DOWN, k] : [1 + (f - DOWN) / (1 - DOWN), k];
};
/** 翼の上下角(度) */
const flap = (t: number) => {
  const [s, k] = strokeAt(t),
    top = k ? 40 : 52,
    nt = 40,
    bot = -20;
  return s < 1
    ? bot + (top - bot) * (0.5 + 0.5 * Math.cos(Math.PI * s))
    : bot + (nt - bot) * (0.5 - 0.5 * Math.cos(Math.PI * (s - 1)));
};
/** 接地中の肩の位置 [時刻, x, y, 速度x, 速度y] */
const GROUND_PATH = [
  [-0.6, 0, 0.66, 0, 0],
  [0, 0, 0.66, 0, 0],
  [0.5, -0.2, 0.44, 0, 0],
  [0.78, 0.05, 0.5, 1.7, 0.5],
  [1, 0.52, 0.83, 3.2, 3],
];
/** 離地後の軌道。重力・揚力・推力を5ms刻みで積分する */
const flight: number[][] = [];
{
  let x = 0.52,
    y = 0.83,
    vx = 3.2,
    vy = 3;
  const h = 0.005;
  for (let t = 1; t < END + 0.02; t += h) {
    flight.push([x, y, vx, vy]);
    let L = 0,
      F = 0;
    if (t >= FIRST_STROKE) {
      const [s] = strokeAt(t),
        big = 1 - smooth(1.9, 2.7, t);
      L = s < 1 ? (2.45 + 0.45 * big) * Math.sin(Math.PI * s) : 0.35;
      F = s < 1 ? 6.5 * Math.sin(Math.PI * s) : -0.8;
    }
    vx += F * h;
    vy += (L - 1) * 9.81 * h;
    x += vx * h;
    y += vy * h;
  }
}
/** 肩の位置と速度 [x, y, vx, vy] */
export const trajectoryAt = (t: number): number[] => {
  if (t >= 1) {
    const f = (t - 1) / 0.005,
      i = Math.min(flight.length - 2, Math.floor(f)),
      k = Math.min(1, f - i);
    return flight[i].map((a, j) => a + (flight[i + 1][j] - a) * k);
  }
  let i = 0;
  while (i < GROUND_PATH.length - 2 && t > GROUND_PATH[i + 1][0]) i++;
  const a = GROUND_PATH[i],
    b = GROUND_PATH[i + 1],
    h = b[0] - a[0],
    u = (t - a[0]) / h,
    g = (u: number) => [hermite(a[1], b[1], a[3], b[3], h, u), hermite(a[2], b[2], a[4], b[4], h, u)],
    p = g(u),
    e = 1e-3,
    q = g(u + e);
  return [p[0], p[1], (q[0] - p[0]) / e / h, (q[1] - p[1]) / e / h];
};
const pitch = (t: number) =>
  curve(
    [
      [0, 38],
      [0.5, 23],
      [0.78, -13],
      [1, 20],
      [1.3, 17],
      [1.9, 11],
      [3.4, 8],
    ],
    t,
  ) * DEG;
/** 手をつく位置 */
const HAND_X = 0.12;
/** 胴体。S 両肩の中点、H 両股関節の中点、f 前方、u 背側、p 仰角 */
interface Trunk {
  S: Vec;
  f: Vec;
  u: Vec;
  H: Vec;
  p: number;
}
const trunkAt = (t: number): Trunk => {
  const [x, y] = trajectoryAt(t),
    p = pitch(t),
    f = vec(Math.cos(p), Math.sin(p), 0),
    u = vec(-Math.sin(p), Math.cos(p), 0),
    S = vec(x, y, 0);
  return { S, f, u, H: mad(S, f, -BONE.trunk), p };
};
/** 接地中の腕。手を固定し、肩との間を逆運動学で解く */
const groundArm = (t: number, b: Trunk, s: number) => {
  const S = add(b.S, vec(0, 0, 0.115 * s)),
    K = vec(HAND_X, 0.028, 0.27 * s),
    a =
      curve(
        [
          [0, 94],
          [0.5, 112],
          [0.78, 88],
          [1, 64],
        ],
        t,
      ) * DEG,
    m = unit(vec(Math.cos(a), Math.sin(a), -0.1 * s)),
    W = mad(K, m, BONE.mc),
    E = solveJoint(S, W, BONE.hu, BONE.ul, vec(-0.85, 0.3, 0.55 * s));
  const bk = vec(-m[1], m[0], 0);
  const F = BONE.ph.map((_, i) => {
    const A = (30 + 3 * i) * DEG;
    return unit(add(add(mul(m, Math.cos(A)), mul(bk, Math.sin(A))), vec(0, 0, (0.14 - 0.03 * i) * s)));
  });
  return { S, d: [unit(sub(E, S)), unit(sub(W, E)), unit(sub(K, W)), ...F] };
};
/** 飛行中の腕。各節の後退角と、先端ほど遅れる羽ばたき */
const flightArm = (t: number, b: Trunk, s: number): Vec[] => {
  const [st] = strokeAt(t),
    fold = st > 1 ? Math.sin(Math.PI * (st - 1)) : 0;
  return [
    [-16 - 14 * fold, 0],
    [20 + 10 * fold, 0.0],
    [10 - 4 * fold, 0.01],
    [-10 - 20 * fold, 0.025],
    [-18 - 24 * fold, 0.035],
    [-28 - 26 * fold, 0.045],
    [-38 - 28 * fold, 0.055],
  ].map(([a, lag]) => {
    const q = flap(t - lag) * DEG,
      o = add(vec(0, 0, Math.cos(q) * s), mul(b.u, Math.sin(q)));
    return unit(add(mul(o, Math.cos(a * DEG)), mul(b.f, Math.sin(a * DEG))));
  });
};
const releaseArm: Record<number, Vec[]> = {};
for (const s of [1, -1]) releaseArm[s] = groundArm(1, trunkAt(1), s).d;
const toe = (s: number) => vec(-0.17, 0.012, 0.165 * s);
const groundAnkle = (t: number, s: number) => {
  const a =
    curve(
      [
        [0, 13],
        [0.5, 10],
        [0.78, 62],
      ],
      t,
    ) * DEG;
  return add(toe(s), vec(-Math.cos(a) * BONE.mt, Math.sin(a) * BONE.mt, 0));
};
const releaseAnkle: Record<number, Vec> = {};
for (const s of [1, -1]) releaseAnkle[s] = sub(groundAnkle(0.78, s), trunkAt(0.78).H);

/**
 * ある時刻の全関節。arm は肩から翼端まで8点、leg は股・膝・足首・つま先。
 * キーの 1 と -1 は左右、open は翼の開き具合、hf と hu は頭の前方と上方。
 */
export interface Pose extends Trunk {
  t: number;
  open: number;
  arm: Record<number, Vec[]>;
  leg: Record<number, Vec[]>;
  neck: Vec[];
  hf: Vec;
  hu: Vec;
}
export function poseAt(t: number): Pose {
  const b = trunkAt(t),
    o: Pose = { t, ...b, arm: {}, leg: {}, neck: [], hf: b.f, hu: b.u, open: smooth(1.03, 1.29, t) };
  for (const s of [1, -1]) {
    let S: Vec, d: Vec[];
    if (t <= 1) {
      ({ S, d } = groundArm(t, b, s));
    } else {
      S = add(b.S, mul(vec(0, 0, 0.115), s));
      const f = flightArm(t, b, s);
      d = f.map((q, i) =>
        t > 1.27 ? q : slerp(releaseArm[s][i], q, smooth(i < 3 ? 1 : 1.02, i < 3 ? 1.22 : 1.27, t)),
      );
    }
    const L = [BONE.hu, BONE.ul, BONE.mc, ...BONE.ph],
      P: Vec[] = [S];
    for (let i = 0; i < 7; i++) P.push(mad(P[i], d[i], L[i]));
    o.arm[s] = P;
    const hip = add(b.H, vec(0, -0.01, 0.065 * s));
    let A: Vec, tp: Vec;
    if (t <= 0.78) {
      A = groundAnkle(t, s);
      tp = toe(s);
    } else {
      const w = smooth(0.78, 1.18, t),
        fr = add(add(mul(b.f, -0.44), mul(b.u, -0.05)), vec(0, 0, 0.2 * s));
      A = add(b.H, mix(releaseAnkle[s], fr, w));
      const td = unit(mix(unit(sub(toe(s), groundAnkle(0.78, s))), unit(add(mul(b.f, -1), vec(0, -0.15, 0.1 * s))), w));
      tp = mad(A, td, BONE.mt);
    }
    const K = solveJoint(hip, A, BONE.fe, BONE.ti, add(mul(b.f, 0.75), add(mul(b.u, 0.25), vec(0, 0, 0.6 * s))));
    o.leg[s] = [hip, K, A, tp];
  }
  const g = (a: number[][]) => curve(a, t) * DEG,
    n1 = g([
      [0, 68],
      [0.5, 44],
      [0.78, 30],
      [1, 44],
      [1.4, 24],
      [2, 14],
    ]),
    n2 = g([
      [0, 34],
      [0.5, 16],
      [0.78, 8],
      [1, 16],
      [1.4, 4],
      [2, 2],
    ]),
    hd = g([
      [0, -14],
      [0.5, -6],
      [0.78, -4],
      [1, 8],
      [1.4, 0],
      [2, -5],
    ]);
  let q = add(mad(b.S, b.f, 0.1), mul(b.u, 0.015));
  o.neck = [q];
  for (let i = 0; i < 10; i++) {
    const k = (i + 0.5) / 10,
      a = k < 0.25 ? b.p + ((n1 - b.p) * k) / 0.25 : n1 + ((n2 - n1) * (k - 0.25)) / 0.75;
    q = mad(q, vec(Math.cos(a), Math.sin(a), 0), BONE.neck / 10);
    o.neck.push(q);
  }
  o.hf = vec(Math.cos(hd), Math.sin(hd), 0);
  o.hu = vec(-Math.sin(hd), Math.cos(hd), 0);
  return o;
}
