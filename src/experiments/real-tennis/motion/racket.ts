/** ラケットの向き。骨格推定はラケットを検出しないため、すべて手作りの値（handmade.ts）を使う */
import { handmadeRacket } from './handmade';
import type { RacketPose } from './handmade';
import { FRAME_COUNT } from './types';
import type { StrokeId, Vec3 } from './types';
import { cross, dot, lerp, norm, scale, sub } from './vec';

export type { RacketPose };

export const READY_RACKET: RacketPose = { shaft: [-0.25, 0.65, -0.72], face: [0.92, 0, -0.3] };

const tables = new Map<StrokeId, RacketPose[]>();

export function racketAt(stroke: StrokeId, index: number): RacketPose {
  let table = tables.get(stroke);
  if (!table) {
    table = Array.from({ length: FRAME_COUNT }, (_, i) => handmadeRacket(stroke, i));
    tables.set(stroke, table);
  }
  const c = Math.max(0, Math.min(FRAME_COUNT - 1, index));
  const i = Math.min(FRAME_COUNT - 2, Math.floor(c));
  return blendRacket(table[i], table[i + 1], c - i);
}

export function blendRacket(a: RacketPose, b: RacketPose, t: number): RacketPose {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const shaft = norm(lerp(a.shaft, b.shaft, t));
  const face = lerp(a.face, b.face, t);
  return { shaft, face: norm(sub(face, scale(shaft, dot(face, shaft)))) };
}

/** 打球面の横方向（描画用の第 3 軸） */
export const racketSide = (r: RacketPose): Vec3 => cross(r.shaft, r.face);
