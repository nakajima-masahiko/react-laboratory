/**
 * 馬の全身の姿勢。走る状態から、骨の位置と向きを決める。
 *
 * 前脚は、着いている間は腕節（前膝）を伸ばした 1 本の柱になり、肩と球節で衝撃を吸う。
 * 後ろ脚は、膝と飛節がいっしょに曲がり伸びする（馬の相反装置）。
 */
import { CANTER, GALLOP, duty, frequency, fromBody, isFore, reach, sideOf, stanceAt, standing, toGround, track } from './gait';
import type { Hoof, RunState } from './gait';
import { D2R, TAU, add, at, boneFrame, clamp, curve, dist, mix, norm, pitched, place, scale, smooth, spun, turn } from './vec';
import type { Curve, Frame, Vec3 } from './vec';

export const BONE = {
  scapula: 0.36, humerus: 0.27, radius: 0.455, cannon: 0.285,
  femur: 0.392, tibia: 0.41, hindCannon: 0.33,
  pastern: 0.11, neck: [0.27, 0.25, 0.22], head: 0.6,
} as const;
/** 蹄の先から見た、蹄の上の中心（後ろへ、上へ） */
export const CORONET = { back: 0.055, up: 0.07 } as const;

/** 胴の枠から見た位置（前へ、上へ、横へ）。胴の枠の原点は、立つと高さ 1.2m */
export const TRUNK_HEIGHT = 1.2;
const LUMBAR: Vec3 = at(-0.18, 0.13);
const PELVIS: Vec3 = at(-0.24, 0.01);
const HIP = (side: number): Vec3 => at(-0.14, -0.225, 0.16 * side);
const SCAPULA = (side: number): Vec3 => at(0.28, 0.2, 0.15 * side);
const NECK: Vec3 = at(0.48, 0.09);
/** 頭の枠（根元が頭頂、-y が鼻先、-z が額の側）から見た、はみの端 */
export const BIT = (side: number): Vec3 => [0.05 * side, -0.47, 0.045];

export interface LegPose {
  /** 根元から順の関節。前脚は 肩甲骨の上端・肩・肘・腕節・球節・蹄の上、後ろ脚は 股・膝・飛節・球節・蹄の上 */
  joints: Vec3[];
  /** 根元から順の骨。最後は蹄 */
  bones: Frame[];
  toe: Vec3;
  planted: boolean;
  /** 肩が筋肉のつりの中で動いた長さ */
  sling: number;
  /** 腕節または飛節の曲がり（ラジアン） */
  flex: number;
}
export interface HorsePose {
  trunk: Frame; lumbar: Frame; pelvis: Frame;
  neck: Frame[]; head: Frame;
  /** 頭の上で動く所。左の耳、右の耳、上くちびる、下くちびる */
  face: Frame[];
  legs: LegPose[];
  /** はみの左右の端 */
  bit: [Vec3, Vec3];
}

// --- 前後（f）と高さ（h）の平面での計算 ---
type P2 = [number, number];
const go = (p: P2, a: number, l: number): P2 => [p[0] + Math.sin(a) * l, p[1] - Math.cos(a) * l];
const angleOf = (a: P2, b: P2): number => Math.atan2(b[0] - a[0], a[1] - b[1]);
const far = (a: P2, b: P2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const flat = (v: Vec3): P2 => [-v[2], v[1]];
const cosLaw = (a: number, b: number, c: number): number => Math.acos(clamp((a * a + b * b - c * c) / (2 * a * b), -1, 1));

interface Foot { fetlock: P2; coronet: P2; toe: P2; /** 蹄のかかとが上がる角度 */ roll: number }

/** 着いている蹄。q は接地の進み 0..1 */
function stanceFoot(fore: boolean, toe: number, q: number, v: number): Foot {
  const soft = curve(fore ? [[0, 0], [1.7, 9], [4, 20], [9, 30], [17, 38]] : [[0, 0], [1.7, 7], [4, 16], [9, 26], [17, 33]], v);
  const quick = smooth(0.2, 3, v);
  const load = Math.sin(Math.PI * clamp(q * 1.08, 0, 1)) ** 0.85;
  const roll = (mix(8, 40, quick) + 1.1 * v) * smooth(0.72, 1, q) * smooth(0, 0.6, v) * D2R;
  const lean = (36 - 6 * quick * (1 - q) - 14 * quick * smooth(0.6, 1, q) + soft * load) * D2R;
  const spin = (f: number, h: number): P2 => [toe + f * Math.cos(roll) + h * Math.sin(roll), -f * Math.sin(roll) + h * Math.cos(roll)];
  return {
    toe: [toe, 0], roll,
    coronet: spin(-CORONET.back, CORONET.up),
    fetlock: spin(-CORONET.back - BONE.pastern * Math.sin(lean), CORONET.up + BONE.pastern * Math.cos(lean)),
  };
}

const LIFT_FORE: Curve = [[0, 0], [0.2, 0.55], [0.42, 1], [0.64, 0.86], [0.84, 0.3], [1, 0]];
const LIFT_HIND: Curve = [[0, 0], [0.2, 0.6], [0.4, 1], [0.65, 0.72], [0.86, 0.22], [1, 0]];
/** 折れ線の角をなくす。両端の値は変えない */
const round = (c: Curve, u: number): number => {
  const w = Math.min(0.04, u / 2, (1 - u) / 2);
  return (curve(c, u - 2 * w) + 2 * curve(c, u - w) + 3 * curve(c, u) + 2 * curve(c, u + w) + curve(c, u + 2 * w)) / 9;
};

/** 浮いている脚の球節の位置 */
function swingFetlock(leg: number, u: number, { from, lift }: Hoof, s: RunState): { p: P2; start: Foot; end: Foot } {
  const { v, g } = s;
  const fore = isFore(leg);
  const start = stanceFoot(fore, from, lift, v);
  const end = stanceFoot(fore, reach(leg, v, g).on, 0, v);
  const T = (1 - duty(leg, v)) / frequency(v);
  // 離れた勢いで少し後ろへ流れ、着く前に少し引き戻す
  const m = -v * T * (fore ? 0.24 : 0.12);
  const [a, b] = [u * u * u, u * u];
  // 地面と同じ速さから、短い間に体に付いてくる速さへ変わる。着く前はその逆
  const ease = (t: number, w: number) => (t < w ? t * (1 - t / w) ** 2 : 0);
  const slip = -v * T;
  const f = (2 * a - 3 * b + 1) * start.fetlock[0] + (a - 2 * b + u) * m + (3 * b - 2 * a) * end.fetlock[0] + (a - b) * m * 0.8
    + (slip - m) * ease(u, fore ? 0.095 : 0.1) - (slip - m * 0.8) * 0.75 * ease(1 - u, 0.12);
  const high = curve(fore ? [[0, 0.05], [1.7, 0.065], [3.8, 0.19], [9, 0.32], [17, 0.4]] : [[0, 0.05], [1.7, 0.06], [3.8, 0.16], [9, 0.23], [17, 0.275]], v);
  const h = mix(start.fetlock[1], end.fetlock[1], smooth(0, 1, u)) + high * round(fore ? LIFT_FORE : LIFT_HIND, u);
  return { p: [f, h], start, end };
}

/** 球節から先を、管骨の向きに合わせて垂らす。離れる瞬間と着く瞬間は、着いている蹄の形につなぐ */
function swingFoot(fetlock: P2, cannon: number, u: number, fore: boolean, v: number, start: Foot, end: Foot): Foot {
  const quick = smooth(0, 5, v);
  const curl = (fore ? 62 : 46) * mix(0.45, 1, quick) * D2R * round([[0, 0.5], [0.3, 1], [0.6, 0.65], [0.85, -0.1], [1, -0.4]], u);
  const [a0, a1] = [angleOf(start.fetlock, start.coronet), angleOf(end.fetlock, end.coronet)];
  const [w0, w1] = [1 - smooth(0, 0.22, u), smooth(0.74, 1, u)];
  const free = cannon - curl;
  const a = mix(mix(free, a0, w0), a1, w1);
  const roll = mix(mix(curl * 0.45 - a + 36 * D2R, start.roll, w0), end.roll, w1);
  const c = go(fetlock, a, BONE.pastern);
  const toe: P2 = [c[0] + CORONET.back * Math.cos(roll) - CORONET.up * Math.sin(roll), c[1] - CORONET.back * Math.sin(roll) - CORONET.up * Math.cos(roll)];
  return { fetlock, coronet: c, toe, roll };
}

interface Chain { p: P2[]; sling: number; flex: number }

/** 上限 most へなめらかに近づき、超えない */
const nearLimit = (l: number, most: number, soft: number): number => {
  const x = l - (most - soft);
  if (x <= 0) return l;
  return x < 2 * soft ? l - (x * x) / (4 * soft) : most;
};
/** 肩のつりを give まで使って届く、肩甲骨の上端から球節までの長さ */
const foreReach = (top: P2, fetlock: P2, give: number): number => {
  const blade = SCAPULA_REST + 0.52 * (angleOf(top, fetlock) - 1.5 * D2R);
  const d = BONE.humerus + BONE.radius + BONE.cannon + give;
  const a = angleOf(top, fetlock) - blade;
  return BONE.scapula * Math.cos(a) + Math.sqrt(Math.max(0, d * d - (BONE.scapula * Math.sin(a)) ** 2));
};

const SCAPULA_REST = 34 * D2R;
function foreChain(top: P2, fetlock: P2, strut: number, v: number, u: number): Chain {
  const { scapula, humerus, radius, cannon } = BONE;
  const swing = angleOf(top, fetlock);
  const blade = SCAPULA_REST + 0.52 * (swing - 1.5 * D2R);
  let shoulder = go(top, blade, scapula);
  // 肩甲骨は胴と骨でつながっていないので、足りない分は筋肉のつりの中で動く
  const most = humerus + (radius + cannon) * 0.999;
  // 伸びきる手前から少しずつ動かし、肘が急に跳ねないようにする
  const over = Math.max(0, far(shoulder, fetlock) - most * 0.965);
  const sling = over < 0.04 ? over ** 2 / 0.08 : over - 0.02;
  if (sling > 0) shoulder = go(shoulder, angleOf(shoulder, fetlock), sling);
  // 着いている間: 肘から球節までがまっすぐになる肘の位置
  const l = far(shoulder, fetlock);
  const toward = angleOf(shoulder, fetlock);
  const open = cosLaw(humerus, l, (radius + cannon) * 0.999);
  const pillar = toward - open;
  // 浮いている間: 前へ振るほど肘が前へ出る
  const quick = smooth(0, 6, v);
  const free = blade - mix(80, curve([[0, 72], [0.35, 92], [0.7, 66], [1, 60]], u, true), quick) * D2R;
  // 肘から下が届く範囲を超えないようにする
  const arm = mix(free, pillar, strut);
  // 伸びきる所へは、ゆっくり近づける
  const k = 0.35 * (1 - strut) + 1e-4;
  const near = Math.max(0, k - Math.abs(arm - pillar)) / k;
  const elbow = go(shoulder, Math.min(Math.max(arm, pillar) + (near * near * k) / 4, toward + open), humerus);
  const d = clamp(far(elbow, fetlock), 0.2, (radius + cannon) * 0.9995);
  const knee = go(elbow, angleOf(elbow, fetlock) + cosLaw(radius, d, cannon), radius);
  return { p: [top, shoulder, elbow, knee, fetlock], sling, flex: Math.PI - cosLaw(radius, cannon, d) };
}

/** 膝の曲がり s に対する飛節の曲がり */
const hockOf = (s: number): number => 0.86 * s - 7 * D2R;
function hindChain(hip: P2, fetlock: P2): Chain {
  const { femur, tibia, hindCannon } = BONE;
  const end = (s: number): P2[] => {
    const a = go(hip, 0, femur);
    const b = go(a, -s, tibia);
    return [hip, a, b, go(b, -s + hockOf(s), hindCannon)];
  };
  const d = far(hip, fetlock);
  let [lo, hi] = [8.2 * D2R, 128 * D2R];
  for (let i = 0; i < 26; i++) {
    const m = (lo + hi) / 2;
    if (far(hip, end(m)[3]) > d) lo = m; else hi = m;
  }
  const chain = end(lo);
  const spin = angleOf(hip, fetlock) - angleOf(hip, chain[3]);
  const [c, s] = [Math.cos(spin), Math.sin(spin)];
  const p = chain.map(([f, h]): P2 => [hip[0] + (f - hip[0]) * c - (h - hip[1]) * s, hip[1] + (f - hip[0]) * s + (h - hip[1]) * c]);
  return { p, sling: 0, flex: hockOf(lo) };
}

function solveLeg(s: RunState, leg: number, root: Vec3): LegPose {
  const fore = isFore(leg);
  const hoof = s.hooves[leg];
  // 脚は、根元と蹄を通る少し内へ傾いた平面の中で動く。傾きの分だけ高さを伸ばして、平面の中の長さにそろえる
  const under = fromBody(s, hoof.ground, hoof.side);
  const sideAt = hoof.planted ? under.side : mix(hoof.fromSide, track(leg, s.g), smooth(0, 1, hoof.swing));
  const tilt = (root[0] - sideAt) / (root[1] - CORONET.up);
  const tall = Math.hypot(1, tilt);
  const raise = (p: P2): P2 => [p[0], p[1] * tall];
  const top = raise(flat(root));
  let foot: Foot;
  let chain: Chain;
  if (hoof.planted) {
    const still = s.v < 0.02;
    const q = still ? 0 : stanceAt(leg, s.v, s.g, under.f);
    foot = stanceFoot(fore, under.f, q, s.v);
    chain = fore ? foreChain(top, foot.fetlock, 1, s.v, 0) : hindChain(top, foot.fetlock);
  } else {
    const u = hoof.swing;
    const { p, start, end } = swingFetlock(leg, u, hoof, s);
    // 後ろへ流れる脚は、関節が伸びきる手前で引き戻す
    const most = fore ? foreReach(top, p, mix(0.068, 0.045, smooth(0, 0.12, u))) : (BONE.femur + BONE.tibia + BONE.hindCannon) * mix(0.9955, 0.986, smooth(0, 0.12, u));
    const l = far(top, p);
    const k = nearLimit(l, most, fore ? 0.012 : 0.03) / l;
    p[0] = top[0] + (p[0] - top[0]) * k;
    p[1] = top[1] + (p[1] - top[1]) * k;
    const strut = Math.max(1 - smooth(0, 0.24, u), smooth(0.76, 1, u));
    const solve = (f: P2) => (fore ? foreChain(top, f, strut, s.v, u) : hindChain(top, f));
    chain = solve(p);
    const n = chain.p.length;
    foot = swingFoot(p, angleOf(chain.p[n - 2], chain.p[n - 1]), u, fore, s.v, start, end);
    // 蹄が地面をこすらない高さまで引き上げる
    const low = Math.min(foot.toe[1], foot.toe[1] + 0.12 * Math.sin(foot.roll));
    const need = 0.012 * smooth(0, 0.06, u) * smooth(1, 0.94, u) - low;
    if (need > 0) {
      p[1] += need;
      chain = solve(p);
      foot = swingFoot(p, angleOf(chain.p[n - 2], chain.p[n - 1]), u, fore, s.v, start, end);
    }
  }
  const n = chain.p.length;
  const width = (h: number) => sideAt + (h - CORONET.up) * tilt;
  const joints = chain.p.map((p) => at(p[0], p[1] / tall, width(p[1] / tall)));
  // 蹄は蹄先から置く。着いている間、蹄先は地面の同じ所から動かない
  const toe = at(foot.toe[0], foot.toe[1] / tall, sideAt);
  const hoofFrame = pitched(toe, -foot.roll);
  hoofFrame.o = place(hoofFrame, at(-CORONET.back, CORONET.up));
  joints.push(hoofFrame.o);
  const x: Vec3 = [1, 0, 0];
  const bones = joints.slice(0, n).map((j, i) => boneFrame(j, joints[i + 1], x));
  bones.push(hoofFrame);
  return { joints, bones, toe, planted: hoof.planted, sling: chain.sling, flex: chain.flex };
}

/** 歩様ごとの体の揺れ: [大きさ, いちばん大きくなる時機]。順に 常歩・速歩・駈歩・襲歩 */
interface Sway { bob1: Wave; bob2: Wave; pitch: Wave; tuck: Wave; neck1: Wave; neck2: Wave; head: Wave; roll: Wave }
type Wave = readonly (readonly [number, number])[];
const SWAY: Sway = {
  bob1: [[0, 0.86], [0, 0.86], [0.045, 0.86], [0.05, 0.86]],
  bob2: [[0.012, 0.12], [0.03, 0.47], [0, 0.47], [0, 0.47]],
  pitch: [[0, 0.08], [0, 0.08], [4.6, 0.1], [3.6, 0.08]],
  tuck: [[0, 0.93], [0, 0.93], [6, 0.95], [11, 0.95]],
  neck1: [[0, 0.02], [0, 0.02], [6, 0.02], [7.5, 0.0]],
  neck2: [[3.4, 0.06], [1, 0.47], [0, 0.47], [0, 0.47]],
  head: [[0, 0.3], [0, 0.3], [3.5, 0.36], [4.5, 0.34]],
  roll: [[1.6, 0.25], [1, 0.2], [1.2, 0.2], [1.4, 0.2]],
};
function wave(w: Wave, s: RunState, times = 1): number {
  const i = clamp(Math.floor(s.g) - 1, 0, 2);
  const k = clamp(s.g - 1 - i, 0, 1);
  const one = ([a, p]: readonly [number, number]) => a * Math.cos(TAU * times * (s.phase - p));
  return mix(one(w[i]), one(w[i + 1]), k);
}

/** 耳の動き（ラジアン）。back は後ろへ伏せる、out は横へたれる、turn は耳の穴を外へ向ける */
export interface EarSet { back: number; out: number; turn: number }
/** 首から先の持ち方。rise と nose は度、ほかはラジアン */
export interface Carriage {
  /** 首の上がりと、鼻先の下がり */
  rise: number; nose: number;
  /** 右を向く角度と、頭をかしげる角度 */
  yaw: number; tilt: number;
  ears: readonly [left: EarSet, right: EarSet];
  /** くちびるの動き 0..1。upper は上くちびるを伸ばす、lower は下くちびるをゆるめる */
  upper: number; lower: number;
}
const STILL: EarSet = { back: 0, out: 0, turn: 0 };
const PLAIN = { yaw: 0, tilt: 0, ears: [STILL, STILL], upper: 0, lower: 0 } as const;
/** 頭の枠の中での、耳の根元と、耳の伸びる向き */
const EAR = (side: number): Vec3 => [0.047 * side, 0.004, -0.055];
const EAR_WAY: Vec3 = norm([0, 0.135, -0.105]);

function earFrame(head: Frame, side: number, e: EarSet): Frame {
  const axis = (v: Vec3): Vec3 => {
    let r = spun(v, EAR_WAY, -side * e.turn);
    r = spun(r, [1, 0, 0], e.back);
    return turn(head, spun(r, [0, 0, 1], -side * e.out));
  };
  return { o: place(head, EAR(side)), x: axis([1, 0, 0]), y: axis([0, 1, 0]), z: axis([0, 0, 1]) };
}

type Front = Pick<HorsePose, 'neck' | 'head' | 'face' | 'bit'>;
/** 頭と首だけを、胴の枠と角度から求める */
function headAndNeck(trunk: Frame, rise: number, nose: number, c: Omit<Carriage, 'rise' | 'nose'> = PLAIN): Front {
  const up: Vec3 = [0, -1, 0];
  // 首は根元から少しずつ曲がり、頭でいちばん横を向く
  const link = (from: Vec3, a: number, l: number, share: number): { end: Vec3; x: Vec3 } => {
    const way = c.yaw * share;
    return { end: add(from, scale(spun([0, Math.sin(a), -Math.cos(a)], up, way), l)), x: way === 0 ? trunk.x : spun(trunk.x, up, way) };
  };
  let p = place(trunk, NECK);
  const neck: Frame[] = [];
  BONE.neck.forEach((l, i) => {
    const { end, x } = link(p, (rise + [-9, 3, 5][i]) * D2R, l, [0.28, 0.58, 0.84][i]);
    neck.push(boneFrame(p, end, x));
    p = end;
  });
  const { end, x } = link(p, -nose * D2R, 1, 1);
  let head = boneFrame(p, end, x);
  if (c.tilt !== 0) head = { o: head.o, x: spun(head.x, head.y, c.tilt), y: head.y, z: spun(head.z, head.y, c.tilt) };
  const lip = (move: Vec3): Frame => ({ ...head, o: place(head, move) });
  const face = [earFrame(head, -1, c.ears[0]), earFrame(head, 1, c.ears[1]), lip([0, -0.014 * c.upper, 0.004 * c.upper]), lip([0, -0.004 * c.lower, 0.013 * c.lower])];
  return { neck, head, face, bit: [place(head, BIT(-1)), place(head, BIT(1))] };
}
/** 体はそのままで、首から先だけを持ちかえる */
export const carry = (p: HorsePose, c: Carriage): HorsePose => ({ ...p, ...headAndNeck(p.trunk, c.rise, c.nose, c) });

const RISE: Curve = [[1, 50], [2, 47], [3, 38], [4, 25]];
const NOSE: Curve = [[1, 58], [2, 56], [3, 48], [4, 38]];

/** その走りでの、首の上がりと鼻先の下がり（度） */
export function headOf(s: RunState, still = false): { rise: number; nose: number } {
  const k = still ? 0 : smooth(0, 1.4, s.v);
  const breath = still ? 0 : Math.sin(s.t * 1.5) * (1 - smooth(0, 1, s.v));
  return {
    rise: curve(RISE, s.g) + k * (wave(SWAY.neck1, s) + wave(SWAY.neck2, s, 2)) + breath * 0.8 + s.mood * (s.mood > 0 ? -3.5 : -8),
    nose: curve(NOSE, s.g) + k * wave(SWAY.head, s) + breath * 0.6 + s.mood * (s.mood > 0 ? -5 : -6),
  };
}

/** still にすると、体の揺れを止めた真ん中の姿勢を返す */
export function poseHorse(s: RunState, still = false): HorsePose {
  const k = still ? 0 : smooth(0, 1.4, s.v);
  const quick = smooth(CANTER, GALLOP, s.g) * 0.4 + smooth(2, CANTER, s.g) * 0.6;
  const breath = still ? 0 : Math.sin(s.t * 1.5) * (1 - smooth(0, 1, s.v));
  const bob = k * (wave(SWAY.bob1, s) + wave(SWAY.bob2, s, 2));
  const pitch = k * wave(SWAY.pitch, s) * D2R;
  const tuck = (k * wave(SWAY.tuck, s) + 2 * quick) * D2R;
  const trunk = pitched([0, TRUNK_HEIGHT + 0.022 - 0.036 * smooth(0.3, 1.5, s.v) - 0.036 * quick * smooth(2, 6, s.v) + bob + breath * 0.002, 0], pitch, k * wave(SWAY.roll, s) * D2R + s.lean);
  const lumbarAt = place(trunk, LUMBAR);
  // 腰を丸めると、骨盤の下が前へ出る
  const lumbar = pitched(lumbarAt, pitch + tuck * 0.4);
  const pelvis = pitched(place(lumbar, PELVIS), pitch + tuck);
  const { rise, nose } = headOf(s, still);
  const legs = [0, 1, 2, 3].map((i) => solveLeg(s, i, isFore(i) ? place(trunk, SCAPULA(sideOf(i))) : place(pelvis, HIP(sideOf(i)))));
  return { trunk, lumbar, pelvis, ...headAndNeck(trunk, rise, nose), legs };
}

/** 骨の先と次の骨の根元のすき間。0 なら関節が外れていない */
export function jointGap(leg: LegPose, index: number): number {
  const fore = isFore(index);
  const l = fore ? [BONE.scapula, BONE.humerus, BONE.radius, BONE.cannon, BONE.pastern] : [BONE.femur, BONE.tibia, BONE.hindCannon, BONE.pastern];
  let worst = 0;
  l.forEach((size, i) => {
    const slack = fore && i === 0 ? leg.sling : 0;
    worst = Math.max(worst, Math.abs(dist(leg.joints[i], leg.joints[i + 1]) - size) - slack);
  });
  return worst;
}

/** 着いている蹄先の、地面の上の位置（描く骨から逆に求める） */
export function toeOnGround(s: RunState, leg: LegPose): Vec3 {
  const hoof = leg.bones[leg.bones.length - 1];
  const toe = place(hoof, at(CORONET.back, -CORONET.up));
  const spot = toGround(s, -toe[2], toe[0]);
  return [spot.side, toe[1], -spot.ground];
}

/** 骨の束の並び。胴・腰・骨盤・首 3 本・頭、つづいて脚が LEGS の順、終わりに顔 */
export const bonesOf = (p: HorsePose): Frame[] => [p.trunk, p.lumbar, p.pelvis, ...p.neck, p.head, ...p.legs.flatMap((l) => l.bones), ...p.face];
export const HEAD_BONE = 6;
/** 顔の最初の骨。左の耳、右の耳、上くちびる、下くちびると続く */
export const FACE_BONE = 29;
/** 形を作るときの基準の姿勢。立って、首を中ほどの高さに置く */
export function bindHorse(): HorsePose {
  const p = poseHorse(standing(), true);
  return { ...p, ...headAndNeck(p.trunk, 37, 48) };
}
