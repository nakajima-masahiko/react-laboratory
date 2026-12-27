/** サーブのトス。左手の動きから、ボールを離す時刻と位置を決める */
import { indexAtTime, poseAt, solveSkeleton } from '../motion/skeleton';
import type { StrokeMotion, Vec3 } from '../motion/types';
import type { Fighter } from './fighter';

const releases = new WeakMap<StrokeMotion, number>();

/** 上がっていく左手が肩の高さを越えた時刻（インパクト = 0） */
export function releaseTime(motion: StrokeMotion): number {
  const saved = releases.get(motion);
  if (saved !== undefined) return saved;
  let found = -0.8;
  for (let t = -motion.swingTime - motion.prepTime; t < -0.4; t += 0.01) {
    const s = solveSkeleton(poseAt(motion, indexAtTime(motion, t)));
    if (s.handL[1] > s.shoulderL[1] + 0.12) {
      found = t;
      break;
    }
  }
  const t = Math.max(-1.05, Math.min(-0.6, found));
  releases.set(motion, t);
  return t;
}

export function tossStart(f: Fighter, t: number): { release: number; hold: Vec3 } {
  const motion = f.motions.serve;
  const release = releaseTime(motion);
  const s = solveSkeleton(poseAt(motion, indexAtTime(motion, Math.min(t, release))));
  return {
    release,
    hold: [f.x + s.handL[0] * f.sign, s.handL[1] + 0.05, f.z + s.handL[2] * f.sign],
  };
}
