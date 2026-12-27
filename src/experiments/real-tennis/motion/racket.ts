/**
 * ラケットの向き。
 *
 * 骨格推定はラケットを検出しないため、ここだけは動画から直接は得られない。
 * 種目ごとに要所（構え・テイクバック・ラグ・インパクト・振り抜き）の向きを決め、間を補間する。
 * shaft = グリップ → ヘッド、face = 打球面の向き。座標は選手基準（右利き、-Z がネット）。
 */
import { FRAME_COUNT, IMPACT_INDEX, PREP } from './types';
import type { StrokeId, Vec3 } from './types';
import { cross, dot, lerp, norm, scale, sub } from './vec';

interface Key { i: number; shaft: Vec3; face: Vec3 }
export interface RacketPose { shaft: Vec3; face: Vec3 }

const LAST = FRAME_COUNT - 1;
const I = IMPACT_INDEX;

const KEYS: Record<StrokeId, Key[]> = {
  forehand: [
    { i: 0, shaft: [0.15, 0.9, -0.2], face: [0.9, 0, 0.3] },
    { i: 9, shaft: [0.35, 0.75, 0.55], face: [0.8, -0.2, -0.3] },
    { i: PREP, shaft: [0.45, -0.25, 0.85], face: [0.75, -0.55, -0.35] },
    { i: I - 6, shaft: [0.6, -0.4, 0.7], face: [0.6, -0.35, -0.7] },
    { i: I, shaft: [0.95, -0.12, -0.2], face: [-0.12, -0.03, -1] },
    { i: I + 3, shaft: [0.25, 0.55, -0.8], face: [-0.85, -0.45, -0.4] },
    { i: I + 8, shaft: [-0.75, 0.5, -0.1], face: [-0.2, -0.75, 0.6] },
    { i: LAST, shaft: [-0.35, -0.1, 0.92], face: [-0.7, 0.6, -0.1] },
  ],
  backhand2: [
    { i: 0, shaft: [-0.2, 0.92, 0.1], face: [-0.8, 0, -0.4] },
    { i: 9, shaft: [-0.35, 0.65, 0.65], face: [-0.8, -0.2, -0.3] },
    { i: PREP, shaft: [-0.35, -0.35, 0.87], face: [-0.85, -0.3, -0.45] },
    { i: I - 6, shaft: [-0.6, -0.45, 0.6], face: [-0.6, -0.2, -0.75] },
    { i: I, shaft: [-0.95, -0.15, -0.2], face: [0.12, -0.03, -1] },
    { i: I + 3, shaft: [-0.2, 0.5, -0.85], face: [0.85, -0.4, -0.35] },
    { i: I + 8, shaft: [0.7, 0.6, 0.05], face: [0.3, -0.6, 0.7] },
    { i: LAST, shaft: [0.35, -0.05, 0.92], face: [0.7, 0.6, -0.1] },
  ],
  backhand1: [
    { i: 0, shaft: [-0.2, 0.92, 0.1], face: [-0.8, 0, -0.4] },
    { i: 9, shaft: [-0.3, 0.75, 0.6], face: [-0.8, -0.2, -0.3] },
    { i: PREP, shaft: [-0.4, -0.2, 0.88], face: [-0.8, -0.35, -0.45] },
    { i: I - 6, shaft: [-0.7, -0.35, 0.6], face: [-0.55, -0.2, -0.8] },
    { i: I, shaft: [-0.95, -0.05, -0.3], face: [0.2, -0.03, -1] },
    { i: I + 4, shaft: [-0.1, 0.65, -0.75], face: [0.75, -0.35, -0.5] },
    { i: LAST, shaft: [0.75, 0.6, 0.25], face: [0.5, -0.2, -0.8] },
  ],
  slice: [
    { i: 0, shaft: [-0.2, 0.92, 0.1], face: [-0.7, 0.2, -0.5] },
    { i: PREP, shaft: [-0.25, 0.75, 0.6], face: [-0.6, 0.45, -0.6] },
    { i: I - 5, shaft: [-0.7, 0.45, 0.5], face: [-0.4, 0.5, -0.8] },
    { i: I, shaft: [-0.93, 0.15, -0.3], face: [0.1, 0.22, -1] },
    { i: I + 6, shaft: [-0.35, 0.05, -0.93], face: [0.4, 0.85, -0.2] },
    { i: LAST, shaft: [0.35, 0.35, -0.85], face: [0.3, 0.8, 0.3] },
  ],
  serve: [
    { i: 0, shaft: [-0.05, 0.25, -0.95], face: [0.95, 0.1, 0] },
    { i: 8, shaft: [0.3, -0.6, 0.75], face: [0.9, 0.2, -0.2] },
    { i: 14, shaft: [0.2, 0.55, 0.8], face: [0.8, -0.3, -0.2] },
    { i: PREP, shaft: [-0.1, 0.96, -0.1], face: [0.7, 0, -0.7] },
    { i: PREP + 5, shaft: [-0.3, 0.3, 0.75], face: [0.8, 0.2, 0.1] },
    { i: I - 5, shaft: [0.2, -0.85, 0.5], face: [0.95, 0.2, 0] },
    { i: I - 2, shaft: [0.45, 0.45, 0.75], face: [0.8, -0.2, -0.5] },
    { i: I, shaft: [0.08, 0.98, -0.12], face: [0.02, -0.14, -1] },
    { i: I + 3, shaft: [0.05, 0.25, -0.97], face: [-0.6, -0.7, -0.2] },
    { i: I + 7, shaft: [-0.25, -0.85, -0.3], face: [-0.8, 0.2, 0.3] },
    { i: LAST, shaft: [-0.6, -0.55, 0.55], face: [-0.5, 0.2, 0.7] },
  ],
  smash: [
    { i: 0, shaft: [0.1, 0.9, -0.2], face: [0.9, 0, 0] },
    { i: PREP, shaft: [-0.05, 0.95, 0.1], face: [0.7, 0, -0.7] },
    { i: I - 5, shaft: [0.2, -0.8, 0.55], face: [0.95, 0.2, 0] },
    { i: I - 2, shaft: [0.45, 0.45, 0.75], face: [0.8, -0.2, -0.5] },
    { i: I, shaft: [0.08, 0.96, -0.2], face: [0.02, -0.25, -1] },
    { i: I + 4, shaft: [0.05, 0, -1], face: [-0.5, -0.8, 0] },
    { i: LAST, shaft: [-0.5, -0.7, 0.3], face: [-0.6, 0.2, 0.6] },
  ],
  volleyF: [
    { i: 0, shaft: [0.2, 0.9, -0.3], face: [0.2, 0, -1] },
    { i: PREP, shaft: [0.55, 0.8, 0.15], face: [0, 0.15, -1] },
    { i: I, shaft: [0.75, 0.6, -0.2], face: [-0.1, 0.15, -1] },
    { i: LAST, shaft: [0.45, 0.6, -0.6], face: [-0.3, 0.3, -1] },
  ],
  volleyB: [
    { i: 0, shaft: [-0.1, 0.92, -0.3], face: [-0.2, 0, -1] },
    { i: PREP, shaft: [-0.5, 0.8, 0.25], face: [0, 0.15, -1] },
    { i: I, shaft: [-0.75, 0.6, -0.2], face: [0.1, 0.15, -1] },
    { i: LAST, shaft: [-0.35, 0.6, -0.65], face: [0.3, 0.3, -1] },
  ],
};

export const READY_RACKET: RacketPose = { shaft: [-0.25, 0.65, -0.72], face: [0.92, 0, -0.3] };

function orthogonal(shaft: Vec3, face: Vec3): RacketPose {
  const s = norm(shaft);
  const f = norm(sub(face, scale(s, dot(face, s))));
  return { shaft: s, face: f };
}

export function racketAt(stroke: StrokeId, index: number): RacketPose {
  const keys = KEYS[stroke];
  const c = Math.max(0, Math.min(LAST, index));
  let k = 0;
  while (k < keys.length - 2 && keys[k + 1].i <= c) k++;
  const [a, b] = [keys[k], keys[k + 1]];
  const u = Math.max(0, Math.min(1, (c - a.i) / (b.i - a.i)));
  // 端で速度が 0 にならないよう、弱めのイーズだけをかける
  const t = u + 0.35 * (u * u * (3 - 2 * u) - u);
  return orthogonal(lerp(a.shaft, b.shaft, t), lerp(a.face, b.face, t));
}

export function blendRacket(a: RacketPose, b: RacketPose, t: number): RacketPose {
  if (t <= 0) return a;
  if (t >= 1) return b;
  return orthogonal(lerp(a.shaft, b.shaft, t), lerp(a.face, b.face, t));
}

/** 打球面の横方向（描画用の第 3 軸） */
export const racketSide = (r: RacketPose): Vec3 => cross(r.shaft, r.face);
