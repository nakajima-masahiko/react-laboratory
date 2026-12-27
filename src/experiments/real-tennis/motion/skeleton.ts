/** 骨の向き (Pose) ⇔ 関節位置の変換、姿勢の補間、腕の微調整 (IK) */
import { BONES, FRAME_COUNT, IMPACT_INDEX, PREP, SWING } from './types';
import type { BoneName, Pose, StrokeMotion, Vec3 } from './types';
import { add, dot, len, lerp, norm, scale, sub } from './vec';

/** 身長 1.86m の選手の骨の長さ (m) */
export const BODY = {
  spine: 0.5,
  shoulderHalf: 0.19,
  hipHalf: 0.1,
  neck: 0.21,
  upperArm: 0.305,
  foreArm: 0.27,
  hand: 0.09,
  thigh: 0.45,
  shin: 0.445,
  ankle: 0.085,
  foot: 0.2,
  /** 手のひらの中心からスイートスポットまで */
  racket: 0.52,
} as const;

export interface Skeleton {
  pelvis: Vec3; neck: Vec3; head: Vec3;
  shoulderL: Vec3; elbowL: Vec3; wristL: Vec3; handL: Vec3;
  shoulderR: Vec3; elbowR: Vec3; wristR: Vec3; handR: Vec3;
  hipL: Vec3; kneeL: Vec3; ankleL: Vec3;
  hipR: Vec3; kneeR: Vec3; ankleR: Vec3;
}

/** 足の裏のいちばん低い点が地面（+ lift）に来るように全体の高さを決める */
export function solveSkeleton({ dirs: d, lift }: Pose): Skeleton {
  const at = (from: Vec3, dir: Vec3, l: number) => add(from, scale(dir, l));
  const pelvis: Vec3 = [0, 0, 0];
  const neck = at(pelvis, d.spine, BODY.spine);
  const s: Skeleton = {
    pelvis,
    neck,
    head: at(neck, d.head, BODY.neck),
    shoulderL: at(neck, d.shoulders, -BODY.shoulderHalf),
    shoulderR: at(neck, d.shoulders, BODY.shoulderHalf),
    hipL: at(pelvis, d.hips, -BODY.hipHalf),
    hipR: at(pelvis, d.hips, BODY.hipHalf),
    elbowL: pelvis, wristL: pelvis, handL: pelvis, elbowR: pelvis, wristR: pelvis, handR: pelvis,
    kneeL: pelvis, ankleL: pelvis, kneeR: pelvis, ankleR: pelvis,
  };
  for (const k of ['L', 'R'] as const) {
    s[`elbow${k}`] = at(s[`shoulder${k}`], d[`upperArm${k}`], BODY.upperArm);
    s[`wrist${k}`] = at(s[`elbow${k}`], d[`foreArm${k}`], BODY.foreArm);
    s[`hand${k}`] = at(s[`wrist${k}`], d[`hand${k}`], BODY.hand);
    s[`knee${k}`] = at(s[`hip${k}`], d[`thigh${k}`], BODY.thigh);
    s[`ankle${k}`] = at(s[`knee${k}`], d[`shin${k}`], BODY.shin);
  }
  // かかとが上がっているときは、つま先が支える
  const sole = (k: 'L' | 'R') => {
    const f = d[`foot${k}`];
    const flat = Math.sqrt(Math.max(0, 1 - f[1] * f[1]));
    return s[`ankle${k}`][1] - BODY.ankle * flat + Math.min(0, f[1]) * BODY.foot * 0.62;
  };
  const up = lift - Math.min(sole('L'), sole('R'));
  for (const key of Object.keys(s) as (keyof Skeleton)[]) s[key] = [s[key][0], s[key][1] + up, s[key][2]];
  return s;
}

export function blendPose(a: Pose, b: Pose, t: number, only?: (bone: BoneName) => number): Pose {
  const dirs = Object.fromEntries(
    BONES.map((bone) => {
      const w = only ? t * only(bone) : t;
      if (w <= 0) return [bone, a.dirs[bone]];
      if (w >= 1) return [bone, b.dirs[bone]];
      return [bone, norm(lerp(a.dirs[bone], b.dirs[bone], w))];
    }),
  ) as Record<BoneName, Vec3>;
  return { dirs, lift: a.lift + (b.lift - a.lift) * t };
}

/** コマ番号（小数）の姿勢 */
export function poseAt(motion: StrokeMotion, index: number): Pose {
  const c = Math.max(0, Math.min(FRAME_COUNT - 1, index));
  const i = Math.min(FRAME_COUNT - 2, Math.floor(c));
  return blendPose(motion.poses[i], motion.poses[i + 1], c - i);
}

/** インパクトを 0 とした実時間（秒）→ コマ番号 */
export function indexAtTime(motion: StrokeMotion, t: number): number {
  if (t >= 0) return IMPACT_INDEX + (t / motion.followTime) * (FRAME_COUNT - 1 - IMPACT_INDEX);
  if (t >= -motion.swingTime) return IMPACT_INDEX + (t / motion.swingTime) * SWING;
  return PREP + ((t + motion.swingTime) / motion.prepTime) * PREP;
}
/** コマ番号 → インパクトを 0 とした実時間（秒） */
export function timeAtIndex(motion: Pick<StrokeMotion, 'prepTime' | 'swingTime' | 'followTime'>, i: number): number {
  if (i >= IMPACT_INDEX) return ((i - IMPACT_INDEX) / (FRAME_COUNT - 1 - IMPACT_INDEX)) * motion.followTime;
  if (i >= PREP) return ((i - IMPACT_INDEX) / SWING) * motion.swingTime;
  return -motion.swingTime + ((i - PREP) / PREP) * motion.prepTime;
}

/** 肩（腰）と目標を結ぶ 2 本の骨の向き。hint 側へ関節が曲がる */
export function twoBone(root: Vec3, target: Vec3, a: number, b: number, hint: Vec3): [Vec3, Vec3] {
  const to = sub(target, root);
  const d = Math.max(Math.abs(a - b) + 0.01, Math.min(a + b - 0.002, len(to)));
  const dir = norm(to);
  const side = norm(sub(hint, scale(dir, dot(hint, dir))));
  const cos = (a * a + d * d - b * b) / (2 * a * d);
  const elbow = add(scale(dir, a * cos), scale(side, a * Math.sqrt(Math.max(0, 1 - cos * cos))));
  return [norm(elbow), norm(sub(scale(dir, d), elbow))];
}
