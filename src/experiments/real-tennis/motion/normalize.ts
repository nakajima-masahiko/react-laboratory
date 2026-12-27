/**
 * 骨格推定の結果 1 本 → 時間と利き手をそろえた StrokeMotion。
 *
 * オフラインの集計スクリプト (scripts/tennis-motion) と、ブラウザでの「自分の動画」取り込みの
 * 両方がこのファイルを使う。DOM にも three.js にも依存しない。
 */
import { BONES, FOLLOW, PREP, SWING } from './types';
import type { BoneName, LandmarkClip, LandmarkFrame, Pose, StrokeId, StrokeMotion, Vec3 } from './types';
import { add, angleDeg, dot, len, lerp, mid, norm, scale, sub } from './vec';

/** MediaPipe Pose の点番号 */
const LM = {
  nose: 0, earL: 7, earR: 8, shL: 11, shR: 12, elL: 13, elR: 14, wrL: 15, wrR: 16,
  pinkyL: 17, pinkyR: 18, indexL: 19, indexR: 20, hipL: 23, hipR: 24, knL: 25, knR: 26,
  anL: 27, anR: 28, heelL: 29, heelR: 30, toeL: 31, toeR: 32,
} as const;
type JointName = keyof typeof LM;
type Joints = Record<JointName, Vec3>;
const JOINTS = Object.keys(LM) as JointName[];

/** 撮影した向き。front = ネット側から選手を写した動画、back = 選手の後ろから写した動画 */
export type CameraSide = 'front' | 'back' | 'right' | 'left';

const isOverhead = (s: StrokeId) => s === 'serve' || s === 'smash';
const isVolley = (s: StrokeId) => s === 'volleyF' || s === 'volleyB';
const isBackhand = (s: StrokeId) =>
  s === 'backhand1' || s === 'backhand2' || s === 'slice';

/** 準備とフォロースルーとして切り出す長さ（秒） */
export function windowOf(stroke: StrokeId): { prep: number; follow: number } {
  if (stroke === 'serve') return { prep: 1.1, follow: 0.75 };
  if (stroke === 'smash') return { prep: 0.8, follow: 0.6 };
  if (isVolley(stroke)) return { prep: 0.45, follow: 0.45 };
  return { prep: 0.65, follow: 0.6 };
}

function toPlayerSpace(p: number[], side: CameraSide): Vec3 {
  // MediaPipe: x = 画像の右, y = 下, z = カメラから遠ざかる向き
  const [x, y, z] = p;
  if (side === 'front') return [-x, -y, z];
  if (side === 'back') return [x, -y, -z];
  if (side === 'right') return [-z, -y, -x];
  return [z, -y, x];
}

const median = (v: number[]): number => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? 0;

interface Track {
  fps: number;
  frames: Joints[];
  lift: number[];
}

/** 欠けたコマを補間し、1 コマだけ飛ぶ推定ミスを中央値で取り除く */
function buildTrack(clip: LandmarkClip, side: CameraSide, fov: number): Track | null {
  const n = clip.frames.length;
  const valid = clip.frames.flatMap((f, i) => (f ? [i] : []));
  if (valid.length < Math.max(8, n * 0.6)) return null;
  const at = (i: number): Joints => {
    const f = clip.frames[i];
    if (!f) throw new Error('missing frame');
    const straight = fov > 0 ? undoPerspective(f, fov) : f.w;
    return Object.fromEntries(JOINTS.map((j) => [j, toPlayerSpace(straight[LM[j]], side)])) as Joints;
  };
  const raw: Joints[] = [];
  for (let i = 0; i < n; i++) {
    if (clip.frames[i]) {
      raw.push(at(i));
      continue;
    }
    const before = [...valid].reverse().find((v) => v < i);
    const after = valid.find((v) => v > i);
    const a = at(before ?? after ?? valid[0]);
    const b = at(after ?? before ?? valid[0]);
    const t = before !== undefined && after !== undefined ? (i - before) / (after - before) : 0;
    raw.push(Object.fromEntries(JOINTS.map((j) => [j, lerp(a[j], b[j], t)])) as Joints);
  }
  const med = (a: number, b: number, c: number) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));
  // 奥行きは画像から直接見えず揺れやすいので、奥行きだけ平滑化を強める
  const depth = side === 'front' || side === 'back' ? 2 : 0;
  const fast = clip.fps >= 45;
  const frames = raw.map((cur, i) => {
    const p = raw[Math.max(0, i - 1)];
    const q = raw[Math.min(n - 1, i + 1)];
    return Object.fromEntries(
      JOINTS.map((j) => [
        j,
        cur[j].map((v, k) => {
          const m = med(p[j][k], v, q[j][k]);
          if (k === depth) return 0.5 * m + 0.25 * (p[j][k] + q[j][k]);
          return fast ? (p[j][k] + 2 * m + q[j][k]) / 4 : 0.75 * v + 0.25 * m;
        }) as Vec3,
      ]),
    ) as Joints;
  });
  return { fps: clip.fps, frames: levelToGravity(frames), lift: liftFromImage(clip) };
}

/** 関節の親子。[子, 親...] 親が 2 つなら中点から測る */
const CHAIN: [number, ...number[]][] = [
  [11, 23, 24], [12, 23, 24], [0, 11, 12], [7, 11, 12], [8, 11, 12],
  [13, 11], [14, 12], [15, 13], [16, 14], [17, 15], [18, 16], [19, 15], [20, 16],
  [25, 23], [26, 24], [27, 25], [28, 26], [29, 27], [30, 28], [31, 27], [32, 28],
];

/**
 * 近くから広い画角で撮った動画のゆがみを直す。
 *
 * 骨格推定は、体の各部をカメラの正面にあるかのように見積もる。実際には足は見下ろし、頭は見上げて
 * いるので、そのままだと後ろの足が宙に浮く。骨ごとに、画面上の位置から視線の傾きを求めて回す。
 */
function undoPerspective(f: LandmarkFrame, fov: number): number[][] {
  const focal = 0.5 / Math.tan((fov * Math.PI) / 360);
  const out = f.w.map((p) => [...p]);
  const centre = (list: number[][], ids: number[]) =>
    [0, 1, 2].map((k) => ids.reduce((sum, i) => sum + (list[i][k] ?? 0), 0) / ids.length);
  const turn = (v: number[], y: number) => {
    const a = Math.atan2(y - 0.5, focal);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return [v[0], v[1] * c + v[2] * s, v[2] * c - v[1] * s];
  };
  const hip = centre(f.w, [23, 24]);
  const hipY = (f.i[23][1] + f.i[24][1]) / 2;
  for (const i of [23, 24]) turn([0, 1, 2].map((k) => f.w[i][k] - hip[k]), hipY).forEach((v, k) => { out[i][k] = v; });
  for (const [child, ...parents] of CHAIN) {
    const from = centre(f.w, parents);
    const y = (f.i[child][1] + centre(f.i, parents)[1]) / 2;
    const v = turn([0, 1, 2].map((k) => f.w[child][k] - from[k]), y);
    centre(out, parents).forEach((p, k) => { out[child][k] = p + v[k]; });
  }
  return out;
}

/**
 * カメラの上下の傾きを取り除く。
 * 前後に開いた両足はどちらも地面にあるので、両足首を結ぶ線が水平になるように回す。
 */
function levelToGravity(frames: Joints[]): Joints[] {
  const slopes = frames.flatMap((f) => {
    const d = sub(f.anL, f.anR);
    return Math.abs(d[2]) > 0.18 ? [Math.atan(d[1] / d[2])] : [];
  });
  if (slopes.length < Math.max(5, frames.length * 0.2)) return frames;
  const limit = (12 * Math.PI) / 180;
  const pitch = Math.max(-limit, Math.min(limit, median(slopes)));
  const c = Math.cos(pitch);
  const s = Math.sin(pitch);
  return frames.map(
    (f) =>
      Object.fromEntries(JOINTS.map((j) => [j, [f[j][0], f[j][1] * c - f[j][2] * s, f[j][2] * c + f[j][1] * s]])) as Joints,
  );
}

/** 画像上の足の高さから、地面を離れた高さを求める（固定カメラの動画が前提） */
function liftFromImage(clip: LandmarkClip): number[] {
  const feet: (number | null)[] = clip.frames.map((f) =>
    f ? Math.max(f.i[31][1], f.i[32][1], f.i[29][1], f.i[30][1]) : null,
  );
  const size = clip.frames.flatMap((f) => {
    if (!f) return [];
    const shoulder = (f.i[11][1] + f.i[12][1]) / 2;
    const hip = (f.i[23][1] + f.i[24][1]) / 2;
    const w = Math.abs((f.w[11][1] + f.w[12][1]) / 2 - (f.w[23][1] + f.w[24][1]) / 2);
    return hip - shoulder > 0.02 ? [w / (hip - shoulder)] : [];
  });
  const metres = median(size);
  return feet.map((y, i) => {
    if (y === null) return 0;
    // 前後 0.4 秒でいちばん低い足位置を地面とみなす
    const r = Math.max(3, Math.round(clip.fps * 0.4));
    const near = feet.slice(Math.max(0, i - r), i + r + 1).filter((v): v is number => v !== null);
    near.sort((a, b) => b - a);
    const ground = near[Math.min(1, near.length - 1)];
    return Math.max(0, Math.min(0.5, (ground - y) * metres));
  });
}

const SWAP: Partial<Record<JointName, JointName>> = {};
for (const j of JOINTS) {
  if (j.endsWith('L')) SWAP[j] = (j.slice(0, -1) + 'R') as JointName;
  else if (j.endsWith('R')) SWAP[j] = (j.slice(0, -1) + 'L') as JointName;
}
const mirrorJoints = (f: Joints): Joints =>
  Object.fromEntries(
    JOINTS.map((j) => {
      const s = f[SWAP[j] ?? j];
      return [j, [-s[0], s[1], s[2]]];
    }),
  ) as Joints;

/** 位置の列を時刻（コマ、小数可）で引く。Catmull-Rom 補間 */
function sampleJoints(frames: Joints[], t: number): Joints {
  const n = frames.length;
  const i = Math.floor(t);
  const f = t - i;
  const g = (k: number) => frames[Math.max(0, Math.min(n - 1, k))];
  const [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
  return Object.fromEntries(
    JOINTS.map((j) => [
      j,
      [0, 1, 2].map((k) => {
        const [p0, p1, p2, p3] = [a[j][k], b[j][k], c[j][k], d[j][k]];
        return (
          0.5 *
          (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f)
        );
      }) as Vec3,
    ]),
  ) as Joints;
}

function toPose(j: Joints, lift: number): Pose {
  const hip = mid(j.hipL, j.hipR);
  const neck = mid(j.shL, j.shR);
  const ears = mid(j.earL, j.earR);
  const hand = (w: Vec3, a: Vec3, b: Vec3) => norm(sub(mid(a, b), w));
  // 足首より先は奥行きの誤差が大きく、つま先が下がって見えやすいので、上下の傾きを弱める
  const foot = (toe: Vec3, heel: Vec3): Vec3 => {
    const v = norm(sub(toe, heel));
    return norm([v[0], Math.min(0, v[1] * 0.55), v[2]]);
  };
  const dirs: Record<BoneName, Vec3> = {
    spine: norm(sub(neck, hip)),
    shoulders: norm(sub(j.shR, j.shL)),
    hips: norm(sub(j.hipR, j.hipL)),
    head: norm(sub(ears, neck)),
    gaze: norm(sub(j.nose, ears)),
    upperArmL: norm(sub(j.elL, j.shL)),
    foreArmL: norm(sub(j.wrL, j.elL)),
    handL: hand(j.wrL, j.indexL, j.pinkyL),
    upperArmR: norm(sub(j.elR, j.shR)),
    foreArmR: norm(sub(j.wrR, j.elR)),
    handR: hand(j.wrR, j.indexR, j.pinkyR),
    thighL: norm(sub(j.knL, j.hipL)),
    shinL: norm(sub(j.anL, j.knL)),
    footL: foot(j.toeL, j.heelL),
    thighR: norm(sub(j.knR, j.hipR)),
    shinR: norm(sub(j.anR, j.knR)),
    footR: foot(j.toeR, j.heelR),
  };
  return { dirs, lift };
}

/** 素振りで、打点から手が最速になるまでの時間（秒） */
const SHADOW_SWING_LAG = 0.025;

const argBest = (from: number, to: number, f: (i: number) => number): number => {
  let best = from;
  for (let i = from; i <= to; i++) if (f(i) > f(best)) best = i;
  return best;
};

/** 山の頂点を放物線で補間し、コマの間の時刻まで求める */
function refinePeak(i: number, f: (i: number) => number, last: number): number {
  if (i <= 0 || i >= last) return i;
  const [a, b, c] = [f(i - 1), f(i), f(i + 1)];
  const d = a - 2 * b + c;
  return Math.abs(d) < 1e-9 ? i : i + Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / d));
}

export interface SwingEvents {
  mirrored: boolean;
  /** コマ番号（小数） */
  takeback: number;
  impact: number;
}

export interface NormalizeResult {
  motion: StrokeMotion;
  events: SwingEvents;
}

export interface NormalizeOptions {
  side?: CameraSide;
  /** 利き手が分かっている場合に指定する。true = 左右を反転して右利きにそろえる */
  mirror?: boolean;
  /** 動画の縦の画角（度）。0 = 望遠とみなして補正しない */
  fov?: number;
}

/** スイングが 1 回写った動画から、準備・テイクバック完了・インパクトを検出して時間をそろえる */
export function normalizeClip(
  clip: LandmarkClip,
  stroke: StrokeId,
  id: string,
  { side = 'front', mirror, fov = 0 }: NormalizeOptions = {},
): NormalizeResult | null {
  const track = buildTrack(clip, side, fov);
  if (!track) return null;
  let { frames } = track;
  const n = frames.length;
  const last = n - 1;
  const { fps } = track;
  const vel = (fr: Joints[], j: JointName, i: number): Vec3 =>
    scale(sub(fr[Math.min(last, i + 1)][j], fr[Math.max(0, i - 1)][j]), fps / 2);
  const margin = Math.max(1, Math.round(fps * 0.2));
  const from = Math.min(last, Math.round(fps * 0.35));
  const to = Math.max(from, last - margin);

  // --- 利き手 ---
  let mirrored: boolean;
  let impact: number;
  if (isOverhead(stroke)) {
    const speedPeak = (j: 'wrL' | 'wrR') =>
      Math.max(...frames.slice(from, to).map((f, k) => (f[j][1] > f.nose[1] ? len(vel(frames, j, from + k)) : 0)));
    mirrored = speedPeak('wrL') > speedPeak('wrR');
  } else if (isVolley(stroke)) {
    // ボレーは振りが小さく、手の進む向きでは決められない。確実ではないが、よく動いた側の手をラケットの手とみなす
    const travel = (j: 'wrL' | 'wrR') =>
      frames.slice(1).reduce((sum, f, i) => sum + len(sub(sub(f[j], mid(f.shL, f.shR)), sub(frames[i][j], mid(frames[i].shL, frames[i].shR)))), 0);
    mirrored = travel('wrL') > travel('wrR');
  } else {
    const peak = argBest(from, to, (i) => len(vel(frames, 'wrR', i)) + len(vel(frames, 'wrL', i)));
    const vx = vel(frames, 'wrR', peak)[0] + vel(frames, 'wrL', peak)[0];
    mirrored = isBackhand(stroke) ? vx < 0 : vx > 0;
  }
  mirrored = mirror ?? mirrored;
  if (mirrored) frames = frames.map(mirrorJoints);

  // --- インパクト ---
  const speed = (i: number) => len(vel(frames, 'wrR', i));
  if (isOverhead(stroke)) {
    // 手首がいちばん速い瞬間の近くで、手首がいちばん高い時刻
    const fastest = argBest(from, to, (i) => speed(i) + (frames[i].wrR[1] > frames[i].nose[1] ? 4 : 0));
    const r = Math.max(1, Math.round(fps * 0.15));
    const height = (i: number) => frames[i].wrR[1];
    const top = argBest(Math.max(0, fastest - r), Math.min(last, fastest + r), height);
    impact = refinePeak(top, height, last);
  } else if (isVolley(stroke)) {
    // 前（ネット方向）へ出る速さが最大の時刻
    const forward = (i: number) => -vel(frames, 'wrR', i)[2];
    impact = refinePeak(argBest(from, to, forward), forward, last);
  } else {
    // 球を打たない素振りでは、手は打点を過ぎてもまだ加速する。最速の時刻から少し戻した所を打点とする
    impact = refinePeak(argBest(from, to, speed), speed, last) - SHADOW_SWING_LAG * fps;
  }

  // --- テイクバック完了（サーブはトロフィーポーズ） ---
  const im = Math.round(impact);
  const near = Math.max(0, im - Math.max(2, Math.round(fps * 0.14)));
  const far = Math.max(0, im - Math.round(fps * (stroke === 'serve' ? 1.0 : isVolley(stroke) ? 0.45 : 0.8)));
  let takeback: number;
  if (isOverhead(stroke)) {
    const flex = (i: number) => {
      const f = frames[i];
      return angleDeg(sub(f.knL, f.hipL), sub(f.anL, f.knL)) + angleDeg(sub(f.knR, f.hipR), sub(f.anR, f.knR));
    };
    takeback = refinePeak(argBest(far, near, flex), flex, last);
  } else {
    const dir = norm(vel(frames, 'wrR', im));
    const at = sampleJoints(frames, impact).wrR;
    const back = (i: number) => -dot(sub(frames[i].wrR, at), dir);
    takeback = refinePeak(argBest(far, near, back), back, last);
  }

  const win = windowOf(stroke);
  const swing = impact - takeback;
  if (swing < 1.2) return null;
  const poses: Pose[] = [];
  const push = (t: number) => {
    const c = Math.max(0, Math.min(last, t));
    const i = Math.floor(c);
    const raw = track.lift[i] + (track.lift[Math.min(last, i + 1)] - track.lift[i]) * (c - i);
    // 数 cm の揺れは推定の誤差とみなす。跳んで打つのはサーブとスマッシュだけなので、他は小さく抑える
    const lift = Math.min(isOverhead(stroke) ? 0.4 : 0.05, Math.max(0, raw - 0.04));
    poses.push(toPose(sampleJoints(frames, c), lift));
  };
  for (let k = 0; k < PREP; k++) push(takeback - win.prep * fps * (1 - k / PREP));
  for (let k = 0; k < SWING; k++) push(takeback + (swing * k) / SWING);
  for (let k = 0; k <= FOLLOW; k++) push(impact + (win.follow * fps * k) / FOLLOW);
  return {
    motion: {
      id, stroke, poses, prepTime: win.prep, swingTime: swing / fps, followTime: win.follow, clips: 1, players: 1,
    },
    events: { mirrored, takeback, impact },
  };
}

/** 2 つのフォームの差（骨の向きの平均角度差・度）。両腕と体幹を重く見る */
export function motionDistance(a: StrokeMotion, b: StrokeMotion): number {
  let sum = 0;
  let w = 0;
  a.poses.forEach((p, i) => {
    for (const bone of BONES) {
      const weight = bone === 'handL' || bone === 'handR' || bone === 'gaze' ? 0.2 : bone.includes('Arm') ? 1.5 : 1;
      sum += weight * angleDeg(p.dirs[bone], b.poses[i].dirs[bone]);
      w += weight;
    }
  });
  return sum / w;
}

/** 似たフォームどうしを平均する。骨の向きの平均なので手足の長さは変わらない */
export function averageMotions(list: StrokeMotion[], id: string, players: number): StrokeMotion {
  const poses = list[0].poses.map((_, i): Pose => {
    const dirs = Object.fromEntries(
      BONES.map((b) => [b, norm(list.reduce<Vec3>((s, m) => add(s, m.poses[i].dirs[b]), [0, 0, 0]))]),
    ) as Record<BoneName, Vec3>;
    return { dirs, lift: median(list.map((m) => m.poses[i].lift)) };
  });
  return {
    id,
    stroke: list[0].stroke,
    poses,
    prepTime: median(list.map((m) => m.prepTime)),
    swingTime: median(list.map((m) => m.swingTime)),
    followTime: median(list.map((m) => m.followTime)),
    clips: list.length,
    players,
  };
}
