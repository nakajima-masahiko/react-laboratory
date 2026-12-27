/** フォームのデータから、打点（体に対するスイートスポットの位置）を求める */
import { racketAt } from '../motion/racket';
import { BODY, poseAt, solveSkeleton } from '../motion/skeleton';
import { IMPACT_INDEX } from '../motion/types';
import type { StrokeId, StrokeMotion, Vec3 } from '../motion/types';
import { add, scale } from '../motion/vec';

export type MotionSet = Record<StrokeId, StrokeMotion>;

const cache = new WeakMap<StrokeMotion, Vec3>();

export function contactOffset(motion: StrokeMotion): Vec3 {
  const hit = cache.get(motion);
  if (hit) return hit;
  const s = solveSkeleton(poseAt(motion, IMPACT_INDEX));
  const offset = add(s.handR, scale(racketAt(motion.stroke, IMPACT_INDEX).shaft, BODY.racket));
  cache.set(motion, offset);
  return offset;
}
