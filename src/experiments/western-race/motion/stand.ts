/**
 * 立っている人の姿勢。スタートの合図をする人と、ゴールの判定人に使う。
 * 騎手と同じ骨の並びで返すので、同じ仕組みで体と衣装を作れる。足もとが原点で、-z を向く
 */
import type { Build, RiderPose } from './rider';
import { BALL } from './rider';
import { D2R, add, at, boneFrame, cross, dot, mixV, norm, pitched, place, scale, sub, twoBone } from './vec';
import type { Frame, Vec3 } from './vec';

/** 腕の形。hand は肩から見た手首の位置を腕の長さで割ったもの（右、上、後ろ）、thumb は親指の向き */
export interface ArmPose { hand: Vec3; thumb: Vec3 }
export interface StandPose {
  /** 左右の腕 */
  arms: [ArmPose, ArmPose];
  /** 上体の前への傾きと、顔の上向き（度） */
  lean: number; chin: number;
  /** 息づかいによる胸の上下（m） */
  breath: number;
}
/** 力を抜いて下ろした腕 */
export const EASY = (side: number): ArmPose => ({ hand: [0.16 * side, -0.95, -0.1], thumb: [0, 0.1, -1] });
/** 形を起こすときの姿勢。わきを開けて、袖と胴がくっつかないようにする */
export const OPEN: StandPose = {
  arms: [{ hand: [-0.8, -0.5, -0.05], thumb: [0, 0.2, -1] }, { hand: [0.8, -0.5, -0.05], thumb: [0, 0.2, -1] }], lean: 0, chin: 0, breath: 0,
};
export const mixArm = (a: ArmPose, b: ArmPose, t: number): ArmPose => ({ hand: mixV(a.hand, b.hand, t), thumb: mixV(a.thumb, b.thumb, t) });

const both = <T,>(f: (side: number, i: 0 | 1) => T): [T, T] => [f(-1, 0), f(1, 1)];

export function standing(b: Build, { arms, lean, chin, breath }: StandPose): RiderPose {
  const sole = -BALL[1] + 0.012;
  const hip: Vec3 = [0, sole + (b.thigh + b.shin) * 0.992, 0];
  const pelvis = pitched(hip, 0);
  const waist = place(pelvis, at(0.005, b.belly));
  const belly = pitched(waist, -lean * 0.5 * D2R);
  const chest = pitched(place(belly, at(0, b.chest * 0.3 + breath)), -lean * D2R);
  const collar = place(chest, at(0, b.chest * 0.7));
  const neck = pitched(collar, (chin * 0.4 - lean * 0.5 - 4) * D2R);
  const crown = place(neck, at(0.012, b.neck));
  const head = pitched(crown, chin * D2R);

  const hipJoint = both((side) => place(pelvis, [b.hipWide * side, 0, 0]));
  const foot = both((side): Frame => {
    const out = 16 * D2R * side;
    const z: Vec3 = [-Math.sin(out), 0, Math.cos(out)];
    return { o: [(b.hipWide + 0.035) * side, sole, 0.02], x: norm(cross([0, 1, 0], z)), y: [0, 1, 0], z };
  });
  const legs = both((side, i) => twoBone(hipJoint[i], foot[i].o, b.thigh, b.shin, [0.2 * side, 0, -1]));
  const knee = both((_, i) => legs[i].mid);
  const ankle = both((_, i) => legs[i].end);

  const shoulder = both((side) => place(chest, [b.shoulderWide * side, b.chest * 0.56, 0.005]));
  const reach = b.upperArm + b.foreArm;
  const limb = both((side, i) => twoBone(shoulder[i], add(shoulder[i], scale(arms[i].hand, reach)), b.upperArm, b.foreArm, [0.5 * side, -0.5, 0.7]));
  const elbow = both((_, i) => limb[i].mid);
  const wrist = both((_, i) => limb[i].end);
  const hand = both((_, i): Frame => {
    const z = norm(sub(elbow[i], wrist[i]));
    const t = arms[i].thumb;
    const y = norm(sub(t, scale(z, dot(t, z))));
    return { o: add(wrist[i], scale(z, -0.078)), x: cross(y, z), y, z };
  });
  const pair = (a: [Vec3, Vec3], c: [Vec3, Vec3], side: Vec3) => both((_, i) => boneFrame(a[i], c[i], side));
  return {
    pelvis, belly, chest, neck, head,
    upperArm: pair(shoulder, elbow, chest.x), foreArm: pair(elbow, wrist, chest.x), hand,
    thigh: pair(hipJoint, knee, pelvis.x), shin: pair(knee, ankle, pelvis.x), foot,
    seat: hip, stirrup: foot, hanger: hipJoint,
    joints: { hip, waist, collar, crown, shoulder, elbow, wrist, hipJoint, knee, ankle },
  };
}
