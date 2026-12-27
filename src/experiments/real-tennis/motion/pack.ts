/** フォームデータの保存形式。向きを 1/1000 の整数にして JSON を小さくする */
import { BONES, FRAME_COUNT } from './types';
import type { BoneName, Pose, StrokeMotion, Vec3 } from './types';
import { norm } from './vec';

export interface PackedMotion extends Omit<StrokeMotion, 'poses'> {
  /** コマ × 骨 × xyz を 1 列に並べたもの */
  dirs: number[];
  /** 地面から離れた高さ (mm) */
  lift: number[];
}

export function packMotion({ poses, ...meta }: StrokeMotion): PackedMotion {
  return {
    ...meta,
    prepTime: +meta.prepTime.toFixed(3),
    swingTime: +meta.swingTime.toFixed(3),
    followTime: +meta.followTime.toFixed(3),
    dirs: poses.flatMap((p) => BONES.flatMap((b) => p.dirs[b].map((v) => Math.round(v * 1000)))),
    lift: poses.map((p) => Math.round(p.lift * 1000)),
  };
}

export function unpackMotion({ dirs, lift, ...meta }: PackedMotion): StrokeMotion {
  if (dirs.length !== FRAME_COUNT * BONES.length * 3 || lift.length !== FRAME_COUNT) {
    throw new Error(`motion ${meta.id}: unexpected length`);
  }
  const poses = lift.map((mm, i): Pose => {
    const pairs = BONES.map((b, k) => {
      const o = (i * BONES.length + k) * 3;
      return [b, norm([dirs[o], dirs[o + 1], dirs[o + 2]])] as [BoneName, Vec3];
    });
    return { dirs: Object.fromEntries(pairs) as Record<BoneName, Vec3>, lift: mm / 1000 };
  });
  return { ...meta, poses };
}
