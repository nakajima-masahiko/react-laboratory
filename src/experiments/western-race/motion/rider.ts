/**
 * 騎手の全身の姿勢。鞍に腰、あぶみに足、手綱に手を置き、残りの関節で馬の動きを吸収する。
 *
 * 腰は鞍の面の上を少しすべるだけで、離れない。胸と頭は、馬が上下しても揺れが小さくなるように
 * 上体の傾きで受ける。手は、はみまでの手綱の長さを保つように頭の動きへついていく。
 */
import { GALLOP, TROT } from './gait';
import type { RunState } from './gait';
import type { HorsePose } from './horse';
import { HAND, HANGER, SEAT, TREAD_SIDE, seatHeight } from './tack';
import { D2R, add, at, boneFrame, cross, curve, dist, local, mix, mixV, norm, pitched, place, scale, smooth, sub, turn, twoBone } from './vec';
import type { Frame, Vec3 } from './vec';

/** 体格。単位は m */
export interface Build {
  hip: number; belly: number; chest: number; neck: number;
  hipWide: number; shoulderWide: number;
  thigh: number; shin: number; upperArm: number; foreArm: number;
  /** 上体の前傾の癖（度） */
  lean: number;
}
/** 身長と肩幅から、体格を決める */
export function build(height: number, shoulders: number, lean = 0): Build {
  const k = height / 1.72;
  return {
    hip: 0.076 * k, belly: 0.12 * k, chest: 0.37 * k, neck: 0.098 * k,
    hipWide: 0.09 * k, shoulderWide: shoulders / 2,
    thigh: 0.435 * k, shin: 0.425 * k, upperArm: 0.295 * k, foreArm: 0.262 * k, lean,
  };
}

/** 足首から見た、足裏の親指の付け根 */
export const BALL: Vec3 = at(0.125, -0.085);
/** 手首から握りの中心まで */
export const GRIP = 0.078;

export interface RiderPose {
  pelvis: Frame; belly: Frame; chest: Frame; neck: Frame; head: Frame;
  upperArm: [Frame, Frame]; foreArm: [Frame, Frame]; hand: [Frame, Frame];
  thigh: [Frame, Frame]; shin: [Frame, Frame]; foot: [Frame, Frame];
  /** 鞍の面の、座る所 */
  seat: Vec3;
  /** あぶみの枠。原点が踏み面 */
  stirrup: [Frame, Frame];
  hanger: [Vec3, Vec3];
  joints: Record<'hip' | 'waist' | 'collar' | 'crown', Vec3> & Record<'shoulder' | 'elbow' | 'wrist' | 'hipJoint' | 'knee' | 'ankle', [Vec3, Vec3]>;
}

const both = <T,>(f: (side: number, i: 0 | 1) => T): [T, T] => [f(-1, 0), f(1, 1)];

export function poseRider(b: Build, s: RunState, horse: HorsePose, calm: HorsePose): RiderPose {
  const { trunk } = horse;
  // 真ん中の姿勢からのずれ。胴の上下と傾き
  const rise = trunk.o[1] - calm.trunk.o[1];
  const pitch = Math.atan2(-trunk.z[1], trunk.z[2]);
  const fast = smooth(TROT, GALLOP, s.g);

  // --- 腰: 鞍の面に乗せたまま、わずかに前後へすべらせる ---
  const f = SEAT + 0.012 * fast - rise * 0.25;
  const seat = place(trunk, at(f, seatHeight(f)));
  const lean = curve([[1, 4], [2, 9], [3, 21], [4, 36]], s.g) + b.lean * mix(0.3, 1, fast) + s.mood * (s.mood > 0 ? 5 : 13);
  const hipTilt = -(lean * 0.36) * D2R + pitch * 0.55;
  const root = pitched(seat, hipTilt);
  const hip = place(root, at(0, b.hip));
  const pelvis = { ...pitched(hip, hipTilt, 0) };

  // --- 上体: 馬が持ち上がると深く、下がると起きて、肩の高さを保つ ---
  const give = rise * 4.2 + pitch * 0.9;
  const waist = place(pelvis, at(0.005, b.belly));
  const bellyTilt = -(lean * 0.8) * D2R - give * 0.45 + pitch * 0.25;
  const chestTilt = -lean * D2R - give;
  const belly = pitched(waist, bellyTilt);
  const chestAt = place(belly, at(0, b.chest * 0.3));
  const chest = pitched(chestAt, chestTilt);
  const collar = place(chest, at(0, b.chest * 0.7));
  // 首は胸の傾きを打ち消し、顔を前へ向ける
  const neckTilt = chestTilt * 0.55 + 3 * D2R;
  const neck = pitched(collar, neckTilt);
  const crown = place(neck, at(0.012, b.neck));
  const head = pitched(crown, (-3 - 5 * fast) * D2R + (chestTilt + lean * D2R) * 0.12);

  // --- 足: あぶみは鞍から下がり、足の親指の付け根が踏み面に乗る ---
  const hipJoint = both((side) => place(pelvis, [b.hipWide * side, 0, 0]));
  const reach = (b.thigh + b.shin) * mix(0.9, 0.865, fast);
  const hipRest = at(SEAT, seatHeight(SEAT) + b.hip);
  const swing = (1.5 * fast + 1) * D2R + rise * 0.7;
  const stirrup = both((side): Frame => {
    // あぶみ革の長さは体格に合わせる
    const side0 = TREAD_SIDE * side - b.hipWide * side;
    const ahead = 0.1;
    const drop = Math.sqrt(reach * reach - side0 * side0 - (ahead - 0.125) ** 2) + 0.085;
    const rest = add(hipRest, at(ahead, -drop));
    rest[0] = TREAD_SIDE * side;
    const hang = HANGER(side);
    const r = sub(rest, hang);
    const spun: Vec3 = [r[0], r[1] * Math.cos(swing) + r[2] * Math.sin(swing), -r[1] * Math.sin(swing) + r[2] * Math.cos(swing)];
    const o = place(trunk, add(hang, spun));
    const y = norm(sub(place(trunk, hang), o));
    const x = norm(sub(trunk.x, scale(y, y[0])));
    return { o, x, y, z: cross(x, y) };
  });
  const foot = both((side, i): Frame => {
    // かかとを下げ、つま先を少し外へ。馬が持ち上がるとかかとがさらに沈む
    const heel = (7 + 4 * fast) * D2R + rise * 2.2;
    const out = 13 * D2R * side;
    const fwd: Vec3 = [Math.sin(out) * Math.cos(heel), Math.sin(heel), -Math.cos(out) * Math.cos(heel)];
    const z = scale(fwd, -1);
    const x = norm(cross([0, 1, 0], z));
    const axes: Frame = { o: [0, 0, 0], x, y: cross(z, x), z };
    return { ...axes, o: sub(stirrup[i].o, turn(axes, BALL)) };
  });
  const leg = both((side, i) => twoBone(hipJoint[i], foot[i].o, b.thigh, b.shin, [0.42 * side, 0.25, -1]));
  const knee = both((_, i) => leg[i].mid);
  const ankle = both((_, i) => leg[i].end);

  // --- 手: はみまでの手綱の長さを保つ所へ手を運ぶ ---
  const shoulder = both((side) => place(chest, [b.shoulderWide * side, b.chest * 0.56, 0.005]));
  const elbows: [Vec3, Vec3] = [[0, 0, 0], [0, 0, 0]];
  const hand = both((side, i): Frame => {
    // 楽な位置は体格で決まる。短い腕の騎手は、手綱を長く持つ
    const calmHand = place(calm.trunk, restHand(b, side, fast));
    const rein = dist(calmHand, calm.bit[i]);
    const want = place(trunk, restHand(b, side, fast));
    const o = add(horse.bit[i], scale(norm(sub(want, horse.bit[i])), rein));
    // こぶしは手綱の向きにそろえ、親指を上にする
    const z = norm(sub(o, horse.bit[i]));
    const x = norm(cross(add([0.32 * -side, 1, 0], scale(z, 0)), z));
    const axes: Frame = { o, x, y: cross(z, x), z };
    // 手首は握りの後ろ。ひじの側へ少し寄せる
    const wrist = add(o, scale(norm(add(z, [0.12 * side, -0.1, 0])), GRIP));
    const arm = twoBone(shoulder[i], wrist, b.upperArm, b.foreArm, [0.55 * side, -0.75, 0.6]);
    elbows[i] = arm.mid;
    // 腕が届かなければ、手は手綱から離れる（ずれの測定で見つける）
    return { ...axes, o: add(arm.end, sub(o, wrist)) };
  });
  const wrist = both((side, i) => add(hand[i].o, scale(norm(add(hand[i].z, [0.12 * side, -0.1, 0])), GRIP)));

  const pair = (a: [Vec3, Vec3], c: [Vec3, Vec3], side: (i: number) => Vec3) => both((_, i) => boneFrame(a[i], c[i], side(i)));
  return {
    pelvis, belly, chest, neck, head,
    upperArm: pair(shoulder, elbows, () => chest.x), foreArm: pair(elbows, wrist, () => chest.x), hand,
    thigh: pair(hipJoint, knee, () => pelvis.x), shin: pair(knee, ankle, (i) => mixV(pelvis.x, foot[i].x, 0.6)), foot,
    seat, stirrup, hanger: both((side) => place(trunk, HANGER(side))),
    joints: { hip, waist, collar, crown, shoulder, elbow: elbows, wrist, hipJoint, knee, ankle },
  };
}

/** 腕の長さに合わせた、手の楽な位置（胴の枠） */
function restHand(b: Build, side: number, fast: number): Vec3 {
  const arm = b.upperArm + b.foreArm - 0.54;
  return add(HAND(side), at(arm * 0.7 - 0.13 * (1 - fast), 0.02 * (1 - fast)));
}

export interface Gaps {
  /** 腰と鞍、足とあぶみ、手と手綱のすき間（m） */
  seat: number; foot: number; hand: number;
}
/** 描く骨の置き場所から、つなぐ 3 か所のすき間を測る。組み立ての計算とは別に、逆向きに求める */
export function measure(b: Build, horse: HorsePose, rider: RiderPose, rein: [number, number]): Gaps {
  const under = local(horse.trunk, place(rider.pelvis, at(0, -b.hip)));
  const seat = Math.abs(under[1] - seatHeight(-under[2]));
  let foot = 0;
  let hand = 0;
  for (const i of [0, 1] as const) {
    // 足は、すねの骨の先につながった足首から測る
    const ankle = place(rider.shin[i], [0, -b.shin, 0]);
    const ball = add(ankle, turn(rider.foot[i], BALL));
    foot = Math.max(foot, dist(ball, rider.stirrup[i].o));
    const wrist = place(rider.foreArm[i], [0, -b.foreArm, 0]);
    const side = i === 0 ? -1 : 1;
    const grip = sub(wrist, scale(norm(add(rider.hand[i].z, [0.12 * side, -0.1, 0])), GRIP));
    hand = Math.max(hand, Math.abs(dist(grip, horse.bit[i]) - rein[i]));
  }
  return { seat, foot, hand };
}
/** 握っている手綱の長さ */
export function reinLength(b: Build, s: RunState, calm: HorsePose): [number, number] {
  const fast = smooth(TROT, GALLOP, s.g);
  return both((side, i) => dist(place(calm.trunk, restHand(b, side, fast)), calm.bit[i]));
}
