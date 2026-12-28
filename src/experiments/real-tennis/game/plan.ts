import type { PathPoint } from './ball';
import { contactOffset } from './contact';
import type { Fighter, HitPlan, ShotType } from './fighter';
import type { StrokeId } from '../motion/types';

/** 体から見た打点。コートのどちら側に立つかを反映する */
export function offsetFor(f: Fighter, stroke: StrokeId): { x: number; y: number; z: number } {
  const [x, y, z] = contactOffset(f.motions[stroke]);
  return { x: x * f.sign, y, z: z * f.sign };
}

/** 地面で弾んだ球を打つ種目の、体のどちら側で打つか。それ以外の種目は null */
export function groundSide(stroke: StrokeId): 'fore' | 'back' | null {
  if (stroke === 'forehand' || stroke === 'sliceF' || stroke === 'dropF') return 'fore';
  return stroke === 'backhand1' || stroke === 'backhand2' || stroke === 'slice' ? 'back' : null;
}
const sameSide = (a: StrokeId, b: StrokeId) => a === b || (groundSide(a) !== null && groundSide(a) === groundSide(b));

export function groundStrokes(f: Fighter, shot: ShotType): [StrokeId, StrokeId] {
  const fore = shot === 'slice' ? 'sliceF' : shot === 'drop' ? 'dropF' : 'forehand';
  return [fore, shot === 'slice' || shot === 'drop' ? 'slice' : f.twoHandedBackhand ? 'backhand2' : 'backhand1'];
}

/**
 * これから飛んでくる軌道のうち、いちばん打ちやすい点を選ぶ。
 * 走る距離・打点の高さ・間に合うかどうかを比べる。
 */
export function planHit(
  f: Fighter,
  path: PathPoint[],
  pathStart: number,
  now: number,
  shot: ShotType,
  mustBounce: boolean,
  /** 早く打ちたい強さ。大きいほど、前に出て相手の時間を奪う */
  hurry = 0.35,
): HitPlan | null {
  let best: HitPlan | null = null;
  let bestCost = Infinity;
  for (let i = 0; i < path.length; i += 3) {
    const p = path[i];
    const at = pathStart + p.t;
    const left = at - now;
    if (left < 0.05 || p.p[2] * f.sign < 0.5) continue;
    if (p.bounces === 0 && mustBounce) continue;
    if (p.bounces === 0 && p.p[2] * f.sign > 7.5) continue;
    if (p.bounces > 1) break;
    const y = p.p[1];
    const strokes: StrokeId[] =
      y > 1.95 ? ['smash'] : p.bounces === 0 ? ['volleyF', 'volleyB'] : groundStrokes(f, shot);
    if (y > 2.75 || y < 0.25) continue;
    for (const stroke of strokes) {
      const o = offsetFor(f, stroke);
      const x = p.p[0] - o.x;
      const z = p.p[2] - o.z;
      if (z * f.sign < 1.1) continue;
      const run = Math.hypot(x - f.x, z - f.z);
      const short = Math.max(0, run - 0.35 - f.maxSpeed * Math.max(0, left - 0.18));
      const cost =
        Math.abs(y - o.y) * (stroke === 'smash' ? 0.8 : 1.6) +
        run * 0.28 +
        short * 12 +
        left * hurry +
        (groundSide(stroke) === 'fore' ? -0.12 : 0) +
        // 一度決めた打ち方を小刻みに変えない
        (f.plan && !sameSide(f.plan.stroke, stroke) ? 0.35 : 0);
      if (cost < bestCost) {
        bestCost = cost;
        best = { stroke, at, point: [...p.p], x, z };
      }
    }
  }
  return best;
}
