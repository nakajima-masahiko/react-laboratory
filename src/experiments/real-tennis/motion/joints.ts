/**
 * 関節の角度と、その可動域。
 *
 * 手作りのフォームが、人の体で無理なくできる動きになるように使う。
 * 値は、一般知識による健康な成人の目安。選手やテニスの動作を測った値ではない。
 */
import type { Pose, Vec3 } from './types';
import { angleDeg, cross, dot, norm, scale, sub } from './vec';

const DEG = 180 / Math.PI;
const wrap = (a: number): number => ((a + 540) % 360) - 180;
const flip = (v: Vec3): Vec3 => scale(v, -1);
/** 左右の軸がどれだけ回ったか。0 = ネットに正対、90 = 右を向く */
const turn = (v: Vec3): number => Math.atan2(v[2], v[0]) * DEG;

/** 関節の角度（度）。0 = 気をつけの姿勢。正負の向きは RANGE の説明を参照 */
export interface Joints {
  twist: number; bend: number; sideBend: number; neck: number;
  hipL: number; hipR: number; hipTurnL: number; hipTurnR: number;
  kneeL: number; kneeR: number; ankleL: number; ankleR: number;
  raiseL: number; raiseR: number; crossL: number; crossR: number; rotateL: number; rotateR: number;
  elbowL: number; elbowR: number; grip: number;
}
export type JointId = keyof Joints;

/** 可動域 [負の限界, 正の限界] */
export const RANGE: Record<JointId, [number, number]> = {
  /** 背骨のひねり（肩と腰の向きの差） */
  twist: [-45, 45],
  /** 背骨を前へ曲げる。負 = 反らす */
  bend: [-35, 90],
  sideBend: [-45, 45],
  neck: [-80, 80],
  /** 太ももを前へ上げる。負 = 後ろへ引く */
  hipL: [-30, 125], hipR: [-30, 125],
  /** 股関節から先を外へひねる。負 = 内へ */
  hipTurnL: [-45, 50], hipTurnR: [-45, 50],
  kneeL: [0, 150], kneeR: [0, 150],
  /** つま先を下げる。負 = すねを前へ倒す */
  ankleL: [-30, 50], ankleR: [-30, 50],
  /** 腕を体の横から上げる。肩甲骨の動きを含む */
  raiseL: [0, 180], raiseR: [0, 180],
  /** 腕を胸の前へ寄せる。負 = 後ろへ引く。0 = 真横 */
  crossL: [-45, 135], crossR: [-45, 135],
  /** 上腕を外へひねる。負 = 内へ */
  rotateL: [-90, 90], rotateR: [-90, 90],
  elbowL: [0, 150], elbowR: [0, 150],
  /** 前腕の線とラケットの線の角度。手首をいちばん伸ばしても 20 度ほど残る */
  grip: [15, 140],
};

export const JOINT_LABELS: Record<JointId, string> = {
  twist: '背骨のひねり', bend: '上体の曲げ', sideBend: '上体の横の傾き', neck: '首の回転',
  hipL: '左股関節の曲がり', hipR: '右股関節の曲がり', hipTurnL: '左股関節のひねり', hipTurnR: '右股関節のひねり',
  kneeL: '左膝の曲がり', kneeR: '右膝の曲がり', ankleL: '左足首', ankleR: '右足首',
  raiseL: '左腕の上がり', raiseR: '右腕の上がり', crossL: '左腕の前後', crossR: '右腕の前後',
  rotateL: '左肩のひねり', rotateR: '右肩のひねり', elbowL: '左肘の曲がり', elbowR: '右肘の曲がり', grip: '手首とラケット',
};

/** from を to へ最短で回す回転を v にかける */
function carry(v: Vec3, from: Vec3, to: Vec3): Vec3 {
  const axis = cross(from, to);
  const c = dot(from, to);
  if (c < -0.9999) return v;
  const k = 1 / (1 + c);
  const t = cross(axis, v);
  const u = cross(axis, t);
  return [v[0] + t[0] + u[0] * k, v[1] + t[1] + u[1] * k, v[2] + t[2] + u[2] * k];
}

export function jointsOf({ dirs: d }: Pose, shaft: Vec3): Joints {
  const chestUp = d.spine;
  const right = norm(sub(d.shoulders, scale(chestUp, dot(d.shoulders, chestUp))));
  const ahead = cross(chestUp, right);
  // 骨盤は、背骨の傾きの半分だけ一緒に傾くとみなす
  const hipRight = norm(d.hips);
  const pelvisUp = norm([d.spine[0] * 0.5, (1 + d.spine[1]) / 2, d.spine[2] * 0.5]);
  const hipAhead = norm(cross(pelvisUp, hipRight));
  const lean = (axis: Vec3) => Math.asin(Math.max(-1, Math.min(1, dot(d.spine, axis)))) * DEG;
  const faceTurn = turn(d.hips);
  const toe = (v: Vec3) => Math.atan2(v[0], -v[2]) * DEG;
  // 後ろへ蹴り上げた足は、つま先の向きから股関節のひねりを測れない
  const planted = (foot: Vec3) => dot(foot, hipAhead) > 0.5;
  const hipAngle = (thigh: Vec3) => Math.atan2(dot(thigh, hipAhead), -dot(thigh, pelvisUp)) * DEG;
  const ankle = (shin: Vec3, foot: Vec3) => 90 - angleDeg(flip(shin), foot);
  const arm = (side: 1 | -1, upper: Vec3, fore: Vec3) => {
    const out = dot(upper, right) * side;
    const front = dot(upper, ahead);
    const down = flip(chestUp);
    // 体の横に下ろした腕を、ひねらずに今の向きまで上げたときの「前」
    const zero = carry(ahead, down, upper);
    const bent = sub(fore, scale(upper, dot(fore, upper)));
    const strong = Math.hypot(...bent) > 0.35;
    const ref = cross(upper, zero);
    const rotate = strong ? Math.atan2(dot(bent, ref), dot(bent, zero)) * DEG * side : 0;
    return {
      raise: angleDeg(down, upper),
      // 真下や真上に近い腕では、前後の向きが決まらない
      cross: Math.hypot(out, front) > 0.4 ? Math.atan2(front, out) * DEG : 45,
      rotate,
    };
  };
  const L = arm(-1, d.upperArmL, d.foreArmL);
  const R = arm(1, d.upperArmR, d.foreArmR);
  return {
    twist: wrap(turn(d.shoulders) - faceTurn),
    bend: lean(norm(cross([0, 1, 0], right))),
    sideBend: lean(norm([right[0], 0, right[2]])),
    neck: wrap(toe(d.gaze) - turn(d.shoulders)),
    hipL: hipAngle(d.thighL), hipR: hipAngle(d.thighR),
    hipTurnL: planted(d.footL) ? wrap(faceTurn - toe(d.footL)) : 0, hipTurnR: planted(d.footR) ? wrap(toe(d.footR) - faceTurn) : 0,
    kneeL: angleDeg(d.thighL, d.shinL), kneeR: angleDeg(d.thighR, d.shinR),
    ankleL: ankle(d.shinL, d.footL) * -1, ankleR: ankle(d.shinR, d.footR) * -1,
    raiseL: L.raise, raiseR: R.raise, crossL: L.cross, crossR: R.cross, rotateL: L.rotate, rotateR: R.rotate,
    elbowL: angleDeg(d.upperArmL, d.foreArmL), elbowR: angleDeg(d.upperArmR, d.foreArmR),
    grip: angleDeg(d.foreArmR, shaft),
  };
}

/** 可動域を超えた量（度）。0 以下なら範囲内 */
export const excess = (id: JointId, value: number): number => Math.max(RANGE[id][0] - value, value - RANGE[id][1]);
