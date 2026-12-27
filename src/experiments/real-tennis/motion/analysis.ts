/** フォームの関節角度。論文の値と見比べられるよう、同じ定義で計算する */
import { poseAt } from './skeleton';
import type { StrokeMotion, Vec3 } from './types';
import { angleDeg } from './vec';

export interface Angles {
  /** 上体の傾き（鉛直からの角度） */
  trunk: number;
  /** 膝の曲がり。0 = まっすぐ */
  kneeL: number;
  kneeR: number;
  /** 利き腕の肘の曲がり。0 = まっすぐ */
  elbow: number;
  /** 利き腕の上がり（体側からの角度） */
  shoulder: number;
  /** 肩の回転。0 = ネットに正対、90 = 横向き */
  shoulderTurn: number;
  /** 肩と腰のひねりの差 */
  separation: number;
}

const flip = (v: Vec3): Vec3 => [-v[0], -v[1], -v[2]];
const yaw = (v: Vec3): number => (Math.atan2(v[2], v[0]) * 180) / Math.PI;
const wrap = (a: number): number => ((a + 540) % 360) - 180;

export function anglesAt(motion: StrokeMotion, index: number): Angles {
  const { dirs: d } = poseAt(motion, index);
  return {
    trunk: angleDeg(d.spine, [0, 1, 0]),
    kneeL: angleDeg(d.thighL, d.shinL),
    kneeR: angleDeg(d.thighR, d.shinR),
    elbow: angleDeg(d.upperArmR, d.foreArmR),
    shoulder: angleDeg(flip(d.spine), d.upperArmR),
    shoulderTurn: Math.abs(yaw(d.shoulders)),
    separation: Math.abs(wrap(yaw(d.shoulders) - yaw(d.hips))),
  };
}
