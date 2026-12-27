/** 時刻ごとの関節の角度と、働いている筋肉 */
import { jointsOf } from './joints';
import type { JointId, Joints } from './joints';
import { racketAt } from './racket';
import { indexAtTime, poseAt, timeAtIndex } from './skeleton';
import { FRAME_COUNT } from './types';
import type { StrokeMotion } from './types';

export const jointsAt = (motion: StrokeMotion, index: number): Joints =>
  jointsOf(poseAt(motion, index), racketAt(motion.stroke, index).shaft);

/** 角度が増える向き・減る向きに動かす筋肉。weight = 動かす部分の重さの目安 */
const MUSCLES: Partial<Record<JointId, { more: string; less: string; weight: number }>> = {
  twist: { more: '左の外腹斜筋・右の内腹斜筋', less: '右の外腹斜筋・左の内腹斜筋', weight: 1 },
  bend: { more: '腹直筋', less: '脊柱起立筋', weight: 1 },
  hipL: { more: '左の腸腰筋', less: '左の大臀筋・ハムストリングス', weight: 0.8 },
  hipR: { more: '右の腸腰筋', less: '右の大臀筋・ハムストリングス', weight: 0.8 },
  kneeL: { more: '左のハムストリングス', less: '左の大腿四頭筋', weight: 0.6 },
  kneeR: { more: '右のハムストリングス', less: '右の大腿四頭筋', weight: 0.6 },
  ankleL: { more: '左のふくらはぎ（腓腹筋・ヒラメ筋）', less: '左の前脛骨筋', weight: 0.4 },
  ankleR: { more: '右のふくらはぎ（腓腹筋・ヒラメ筋）', less: '右の前脛骨筋', weight: 0.4 },
  raiseR: { more: '右の三角筋・前鋸筋', less: '右の広背筋・大円筋', weight: 0.35 },
  crossR: { more: '右の大胸筋・三角筋前部', less: '右の三角筋後部・菱形筋', weight: 0.35 },
  rotateR: { more: '右の棘下筋・小円筋', less: '右の肩甲下筋・大胸筋', weight: 0.15 },
  elbowR: { more: '右の上腕二頭筋・上腕筋', less: '右の上腕三頭筋', weight: 0.15 },
  raiseL: { more: '左の三角筋・前鋸筋', less: '左の広背筋・大円筋', weight: 0.25 },
};

export interface MuscleUse { name: string; mode: '加速' | '減速'; level: number }

/**
 * いま主に働いている筋肉の推定。
 * 関節の回転を速めている、または止めている向きから選ぶ。重力や、ほかの関節から伝わる力は考えていない。
 */
export function musclesAt(motion: StrokeMotion, time: number, count = 4): MuscleUse[] {
  const h = 0.03;
  const last = timeAtIndex(motion, FRAME_COUNT - 1) - h;
  const t = Math.max(timeAtIndex(motion, 0) + h, Math.min(last, time));
  const [a, b, c] = [t - h, t, t + h].map((v) => jointsAt(motion, indexAtTime(motion, v)));
  const list = (Object.entries(MUSCLES) as [JointId, { more: string; less: string; weight: number }][]).map(([id, m]) => {
    const speed = (c[id] - a[id]) / (2 * h);
    const push = (c[id] - 2 * b[id] + a[id]) / (h * h);
    return {
      name: push > 0 ? m.more : m.less,
      mode: speed * push >= 0 ? ('加速' as const) : ('減速' as const),
      level: Math.abs(push) * m.weight,
    };
  });
  return list.filter((m) => m.level > 150).sort((x, y) => y.level - x.level).slice(0, count);
}
