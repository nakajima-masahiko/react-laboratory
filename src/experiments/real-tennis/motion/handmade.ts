/**
 * 手作りのフォーム。
 *
 * どの種目も、要所の姿勢を「腰の高さ・体のひねり・手と足の位置」で手で決め、間を滑らかにつなぐ。
 * 決め方の柱は 2 つ。関節の可動域に収めること（joints.ts）と、脚・腰・胸・腕・ラケットの順に
 * 大きな筋肉から小さな筋肉へ動きを伝えること。
 * 選手の計測データや動画、テニスの動作を測った論文の値は使っていない。
 *
 * 位置は選手基準の m。+X が選手の右、-Z がネット、Y は地面からの高さ、腰の真下が原点。
 * 角度は度。turn は 0 = ネットに正対、90 = 右を向いて右肩が後ろ、-90 = 左を向いて左肩が後ろ。
 */
import { BODY, timeAtIndex, twoBone } from './skeleton';
import { excess, jointsOf } from './joints';
import type { JointId } from './joints';
import { FRAME_COUNT } from './types';
import type { Pose, StrokeId, StrokeMotion, Vec3 } from './types';
import { add, cross, dot, lerp, norm, scale, sub } from './vec';

/** 要所の姿勢。1 つ目以外は、前の要所から変わる所だけを書く */
interface Key {
  /** インパクトを 0 とした時刻（秒） */
  t: number;
  /** 腰の高さ */
  hip: number;
  /** 腰と肩の向き */
  hips: number;
  chest: number;
  /** 上体の傾き。前（ネット側）と右 */
  lean: number;
  side: number;
  /** 右肩が左肩より上がる角度 */
  roll: number;
  /** 手のひらの位置 */
  R: Vec3;
  L: Vec3;
  /** 左手をラケットに添える割合 */
  hold: number;
  /** 肘が張り出す向き。胸から見た [右, 上, 後ろ] */
  elbowR: Vec3;
  elbowL: Vec3;
  /** ラケット。shaft = 手からヘッド、face = 打球面の向き */
  shaft: Vec3;
  face: Vec3;
  /** 足首の位置。Y は地面からかかとが浮いた高さ */
  footL: Vec3;
  footR: Vec3;
  /** つま先の向き */
  toeL: number;
  toeR: number;
  /** 跳んで両足が浮いた高さ */
  lift: number;
}
type Step = Partial<Key> & { t: number };
interface Track { prep: number; swing: number; follow: number; keys: Step[] }

const START: Key = {
  t: -1, hip: 0.9, hips: 8, chest: 15, lean: 14, side: 0, roll: 0,
  R: [0.16, 1.05, -0.42], L: [-0.05, 1.2, -0.5], hold: 1,
  elbowR: [0.5, -0.85, 0.1], elbowL: [-0.5, -0.85, 0.1],
  shaft: [-0.2, 0.7, -0.68], face: [0.95, 0, -0.2],
  footL: [-0.27, 0, -0.08], footR: [0.27, 0, 0.05], toeL: -8, toeR: 25, lift: 0,
};

const TRACKS: Record<StrokeId, Track> = {
  // 横を向いて引き、腰から先に回して前でとらえ、左肩の上へ振り抜く
  forehand: {
    prep: 0.6, swing: 0.4, follow: 0.55,
    keys: [
      { t: -1 },
      { t: -0.72, hip: 0.88, hips: 38, chest: 62, lean: 10, R: [0.4, 1.22, -0.02], L: [0.2, 1.3, -0.25], hold: 0.8, shaft: [0.05, 0.95, 0.1], face: [0.9, -0.1, -0.4], footL: [-0.22, 0, -0.3], footR: [0.26, 0, 0.18], toeL: 20, toeR: 55 },
      { t: -0.4, hip: 0.83, hips: 55, chest: 96, lean: 8, side: 4, R: [0.44, 1.24, 0.5], L: [0.42, 1.28, -0.4], hold: 0, shaft: [0.3, 0.6, 0.72], face: [0.75, -0.55, 0.1] },
      { t: -0.15, hip: 0.84, hips: 28, chest: 66, R: [0.54, 0.92, 0.36], L: [0.28, 1.2, -0.42], shaft: [0.3, -0.3, 0.9], face: [0.7, -0.6, -0.4] },
      { t: -0.05, hip: 0.87, hips: 4, chest: 33, R: [0.6, 0.9, 0], L: [0, 1.2, -0.42], shaft: [0.62, -0.3, 0.7], face: [0.5, -0.25, -0.8], toeR: 46, footR: [0.26, 0.04, 0.18] },
      { t: 0, hip: 0.9, hips: -8, chest: 10, lean: 7, R: [0.5, 1.02, -0.4], L: [-0.22, 1.22, -0.32], shaft: [0.97, -0.05, -0.12], face: [0, -0.03, -1], toeR: 40, footR: [0.26, 0.07, 0.16] },
      { t: 0.06, hips: -18, chest: -10, R: [0.26, 1.27, -0.58], L: [-0.32, 1.25, -0.22], shaft: [0.35, 0.45, -0.82], face: [-0.9, -0.2, -0.45], toeR: 25, footR: [0.25, 0.1, 0.14] },
      { t: 0.2, elbowR: [0.7, 0.1, -0.6], hip: 0.92, hips: -28, chest: -42, R: [-0.16, 1.5, -0.42], L: [-0.36, 1.32, -0.2], shaft: [-0.75, 0.45, 0.15], face: [-0.2, -0.6, 0.75], toeL: 8, toeR: 10 },
      { t: 0.55, elbowR: [0.5, 0.2, -0.8], hips: -30, chest: -55, lean: 9, R: [-0.3, 1.46, -0.22], L: [-0.34, 1.32, -0.2], shaft: [-0.35, -0.25, 0.9], face: [-0.75, 0.6, -0.1] },
    ],
  },
  // 右肩越しに球を見るまで回り、両手で前へ押し出して右肩の上へ
  backhand2: {
    prep: 0.6, swing: 0.38, follow: 0.55,
    keys: [
      { t: -0.98 },
      { t: -0.7, hip: 0.88, hips: -40, chest: -62, lean: 10, R: [-0.24, 1.15, -0.12], shaft: [-0.2, 0.94, 0.15], face: [-0.9, -0.1, -0.4], footL: [-0.24, 0, 0.24], footR: [0, 0, -0.34], toeL: -60, toeR: -35 },
      { t: -0.38, hip: 0.83, hips: -62, chest: -100, lean: 9, R: [-0.36, 1.08, 0.08], shaft: [-0.3, 0.45, 0.84], face: [-0.8, -0.5, 0] },
      { t: -0.14, hip: 0.84, hips: -30, chest: -72, R: [-0.4, 0.88, 0.02], shaft: [-0.4, -0.35, 0.84], face: [-0.8, -0.35, -0.5] },
      { t: -0.045, hip: 0.86, hips: -11, chest: -50, R: [-0.38, 0.87, -0.24], shaft: [-0.72, -0.3, 0.62], face: [-0.55, -0.2, -0.8] },
      { t: 0, hip: 0.89, hips: -5, chest: -29, lean: 8, R: [-0.24, 1, -0.46], shaft: [-0.97, -0.05, -0.14], face: [0, -0.03, -1], footL: [-0.24, 0.05, 0.22], toeL: -45 },
      { t: 0.06, hips: 4, chest: -10, R: [0, 1.22, -0.58], shaft: [-0.3, 0.42, -0.85], face: [0.9, -0.2, -0.4], footL: [-0.23, 0.09, 0.2], toeL: -30 },
      { t: 0.22, elbowR: [0.8, -0.2, -0.2], elbowL: [-0.4, 0, -0.8], hip: 0.91, hips: 18, chest: 32, R: [0.28, 1.48, -0.36], shaft: [0.72, 0.5, 0.2], face: [0.25, -0.6, 0.75], toeL: -12, toeR: -24 },
      { t: 0.55, hips: 18, chest: 40, R: [0.32, 1.52, -0.26], shaft: [0.5, 0.2, 0.84], face: [0.75, 0.6, -0.1] },
    ],
  },
  // 深く横を向き、体を開かずに腕を伸ばして前でとらえる。左手は後ろに残す
  backhand1: {
    prep: 0.6, swing: 0.4, follow: 0.55,
    keys: [
      { t: -1 },
      { t: -0.72, hip: 0.88, hips: -48, chest: -70, lean: 10, R: [-0.24, 1.18, -0.08], shaft: [-0.2, 0.92, 0.25], face: [-0.9, -0.1, -0.35], footL: [-0.2, 0, 0.28], footR: [-0.04, 0, -0.38], toeL: -75, toeR: -45 },
      { t: -0.4, hip: 0.83, hips: -75, chest: -112, lean: 8, R: [-0.38, 1.14, 0.12], shaft: [-0.2, 0.66, 0.72], face: [-0.85, -0.4, 0.1] },
      { t: -0.14, hip: 0.84, hips: -61, chest: -98, R: [-0.4, 0.88, 0.06], L: [-0.36, 1.05, 0.2], hold: 0.3, shaft: [-0.45, -0.3, 0.84], face: [-0.75, -0.3, -0.55] },
      { t: -0.045, hip: 0.86, hips: -54, chest: -80, R: [-0.36, 0.88, -0.26], L: [-0.42, 1.05, 0.3], hold: 0, shaft: [-0.8, -0.24, 0.5], face: [-0.45, -0.15, -0.88] },
      { t: 0, hip: 0.89, hips: -51, chest: -62, lean: 9, R: [-0.16, 1.04, -0.56], L: [-0.46, 1.06, 0.36], shaft: [-0.96, 0.02, -0.25], face: [0.1, -0.03, -1] },
      { t: 0.065, hips: -46, chest: -46, R: [0.12, 1.32, -0.7], L: [-0.52, 1.1, 0.36], shaft: [-0.3, 0.78, -0.55], face: [0.8, -0.3, -0.45], footL: [-0.2, 0.05, 0.27] },
      { t: 0.26, hip: 0.92, hips: -36, chest: -22, lean: 4, R: [0.52, 1.66, -0.44], L: [-0.6, 1.1, 0.26], shaft: [0.5, 0.84, 0.1], face: [0.6, -0.4, 0.6], footL: [-0.2, 0.1, 0.26] },
      { t: 0.55, hips: -32, chest: -14, R: [0.58, 1.62, -0.32], L: [-0.6, 1.08, 0.2], shaft: [0.42, 0.8, 0.42], face: [0.7, -0.6, 0.3] },
    ],
  },
  // 肩の高さに構え、面を少し上へ向けたまま、斜め下へ長く押す
  slice: {
    prep: 0.6, swing: 0.36, follow: 0.55,
    keys: [
      { t: -0.96 },
      { t: -0.68, hip: 0.89, hips: -46, chest: -68, lean: 9, R: [-0.22, 1.32, -0.1], shaft: [-0.2, 0.92, 0.25], face: [-0.7, 0.2, -0.6], footL: [-0.2, 0, 0.28], footR: [-0.02, 0, -0.38], toeL: -75, toeR: -42 },
      { t: -0.36, hip: 0.86, hips: -66, chest: -98, lean: 7, R: [-0.3, 1.47, 0.08], shaft: [-0.05, 0.92, 0.38], face: [-0.6, 0.5, -0.5] },
      { t: -0.12, hip: 0.84, hips: -60, chest: -86, R: [-0.36, 1.28, -0.12], L: [-0.4, 1.25, 0.2], hold: 0.2, shaft: [-0.6, 0.5, 0.6], face: [-0.45, 0.4, -0.8] },
      { t: 0, hip: 0.83, hips: -56, chest: -70, lean: 11, R: [-0.2, 1.06, -0.5], L: [-0.46, 1.15, 0.34], hold: 0, shaft: [-0.94, 0.2, -0.22], face: [0.05, 0.22, -1] },
      { t: 0.14, hips: -52, chest: -56, R: [0.04, 0.9, -0.7], L: [-0.52, 1.1, 0.36], shaft: [-0.5, 0.1, -0.86], face: [0.25, 0.8, -0.5] },
      { t: 0.34, hip: 0.87, hips: -46, chest: -42, lean: 9, R: [0.26, 1.08, -0.7], L: [-0.56, 1.08, 0.3], shaft: [0.1, 0.42, -0.9], face: [0.3, 0.85, 0.35], footL: [-0.2, 0.06, 0.27] },
      { t: 0.55, R: [0.3, 1.14, -0.64], shaft: [0.2, 0.5, -0.84] },
    ],
  },
  // 肩より上に構え、面を少し上へ向けて斜め下へ切り、そのまま前へ長く送る。体は正面まで開かない
  sliceF: {
    prep: 0.6, swing: 0.36, follow: 0.5,
    keys: [
      { t: -0.96 },
      { t: -0.68, hip: 0.89, hips: 40, chest: 60, lean: 9, R: [0.42, 1.36, -0.02], L: [0.16, 1.3, -0.35], hold: 0.5, shaft: [0.15, 0.95, 0.15], face: [0.5, 0.25, -0.8], footL: [-0.2, 0, -0.32], footR: [0.26, 0, 0.18], toeL: 20, toeR: 60 },
      { t: -0.36, hip: 0.86, hips: 50, chest: 80, lean: 7, R: [0.46, 1.52, 0.28], L: [0.3, 1.3, -0.42], hold: 0, shaft: [0.2, 0.88, 0.42], face: [0.5, 0.5, -0.6] },
      { t: -0.12, hip: 0.84, hips: 36, chest: 58, R: [0.55, 1.32, 0.12], L: [0.2, 1.25, -0.42], shaft: [0.6, 0.5, 0.6], face: [0.35, 0.45, -0.8] },
      { t: 0, hip: 0.83, hips: 20, chest: 32, lean: 11, R: [0.5, 1.06, -0.36], L: [0, 1.22, -0.4], shaft: [0.94, 0.14, -0.18], face: [-0.03, 0.24, -1] },
      { t: 0.14, hips: 10, chest: 14, R: [0.34, 0.92, -0.62], L: [-0.16, 1.2, -0.36], shaft: [0.6, 0.12, -0.8], face: [-0.2, 0.8, -0.5], footR: [0.26, 0.05, 0.17], toeR: 45 },
      { t: 0.34, hip: 0.87, hips: 2, chest: 0, lean: 9, R: [0.08, 1.06, -0.66], L: [-0.24, 1.2, -0.3], shaft: [0.05, 0.45, -0.9], face: [-0.25, 0.85, 0.4] },
      { t: 0.5, R: [0.04, 1.12, -0.6], shaft: [-0.1, 0.5, -0.85] },
    ],
  },
  // スライスと同じ構えを小さく取り、膝を沈めて面で球の下をなで、すぐ止めて勢いを消す
  dropF: {
    prep: 0.5, swing: 0.3, follow: 0.4,
    keys: [
      { t: -0.8 },
      { t: -0.55, hip: 0.88, hips: 34, chest: 52, lean: 10, R: [0.42, 1.3, -0.08], L: [0.14, 1.28, -0.38], hold: 0.4, shaft: [0.2, 0.93, 0.1], face: [0.4, 0.25, -0.85], footL: [-0.2, 0, -0.34], footR: [0.26, 0, 0.18], toeL: 18, toeR: 55 },
      { t: -0.3, hip: 0.86, hips: 38, chest: 60, lean: 9, R: [0.46, 1.4, 0.12], L: [0.18, 1.26, -0.4], hold: 0, shaft: [0.3, 0.88, 0.3], face: [0.35, 0.45, -0.8] },
      { t: -0.1, hip: 0.82, hips: 28, chest: 42, R: [0.54, 1.2, -0.1], L: [0.08, 1.24, -0.42], shaft: [0.72, 0.5, 0.3], face: [0.2, 0.5, -0.85] },
      { t: 0, hip: 0.8, hips: 22, chest: 32, lean: 13, R: [0.5, 1.02, -0.34], L: [0, 1.22, -0.4], shaft: [0.93, 0.2, -0.15], face: [-0.02, 0.42, -0.95] },
      { t: 0.1, R: [0.43, 0.94, -0.48], shaft: [0.82, 0.18, -0.5], face: [-0.1, 0.88, -0.45] },
      { t: 0.24, hip: 0.84, hips: 16, chest: 22, lean: 10, R: [0.36, 1, -0.54], shaft: [0.62, 0.35, -0.7], face: [-0.1, 0.9, 0.35] },
      { t: 0.4, hip: 0.86, R: [0.34, 1.06, -0.5], shaft: [0.55, 0.45, -0.7] },
    ],
  },
  // 面を作って横を向き、一歩踏み込みながら短く押す
  volleyF: {
    prep: 0.4, swing: 0.2, follow: 0.4,
    keys: [
      { t: -0.6, hip: 0.86, lean: 16 },
      { t: -0.38, hips: 16, chest: 30, R: [0.36, 1.24, -0.28], L: [0.08, 1.25, -0.42], hold: 0.4, shaft: [0.3, 0.88, -0.2], face: [0.1, 0.1, -1] },
      { t: -0.2, hips: 24, chest: 44, R: [0.44, 1.26, -0.2], L: [0.08, 1.25, -0.44], hold: 0, shaft: [0.5, 0.84, 0.12], face: [0, 0.14, -1], footL: [-0.16, 0.05, -0.2], toeL: 5 },
      { t: 0, hip: 0.86, hips: 16, chest: 26, R: [0.42, 1.16, -0.48], L: [-0.1, 1.25, -0.42], shaft: [0.74, 0.64, -0.14], face: [-0.02, 0.14, -1], footL: [-0.1, 0, -0.42], footR: [0.28, 0.04, 0.2] },
      { t: 0.12, hips: 10, chest: 16, R: [0.36, 1.08, -0.6], shaft: [0.68, 0.62, -0.36], face: [-0.15, 0.3, -0.95] },
      { t: 0.4, hips: 6, chest: 10, R: [0.26, 1.08, -0.55], L: [-0.1, 1.2, -0.45], shaft: [0.35, 0.72, -0.58], face: [-0.2, 0.3, -0.9] },
    ],
  },
  volleyB: {
    prep: 0.4, swing: 0.2, follow: 0.4,
    keys: [
      { t: -0.6, hip: 0.86, lean: 16 },
      { t: -0.38, hips: -20, chest: -36, R: [-0.08, 1.24, -0.38], shaft: [-0.35, 0.86, 0], face: [-0.2, 0.1, -1], elbowR: [0.4, -0.7, -0.5] },
      { t: -0.2, hips: -34, chest: -58, R: [-0.2, 1.3, -0.24], shaft: [-0.5, 0.82, 0.22], face: [-0.1, 0.16, -1], footR: [0.16, 0.05, -0.2], toeR: -5 },
      { t: 0, hip: 0.86, hips: -32, chest: -46, R: [-0.14, 1.17, -0.56], L: [-0.44, 1.22, 0.05], hold: 0, shaft: [-0.76, 0.62, -0.14], face: [0.02, 0.14, -1], footR: [0.06, 0, -0.42], footL: [-0.26, 0.04, 0.18], toeL: -35 },
      { t: 0.12, chest: -40, R: [-0.06, 1.1, -0.66], L: [-0.48, 1.2, 0.1], shaft: [-0.68, 0.62, -0.36], face: [0.15, 0.3, -0.95] },
      { t: 0.4, hips: -24, chest: -30, R: [0, 1.1, -0.6], L: [-0.44, 1.15, 0], shaft: [-0.35, 0.72, -0.58], face: [0.2, 0.3, -0.9] },
    ],
  },
  // 横向きで構え、トスの手を高く残して膝を曲げ、地面を蹴って高い所でとらえる
  serve: {
    prep: 1.1, swing: 0.45, follow: 0.7,
    keys: [
      { t: -1.55, hip: 0.95, hips: 68, chest: 76, lean: 6, R: [0.26, 1.08, -0.3], L: [0.28, 1.14, -0.42], hold: 0, shaft: [-0.05, 0.25, -0.96], face: [0.95, 0.1, 0], footL: [0.02, 0, -0.26], footR: [0.02, 0, 0.26], toeL: 48, toeR: 88 },
      { t: -1.18, hip: 0.94, hips: 70, chest: 82, R: [0.32, 0.8, 0], L: [0.36, 0.98, -0.36], shaft: [0.4, -0.6, 0.7], face: [0.9, 0.3, -0.2] },
      { t: -0.88, hip: 0.9, hips: 74, chest: 94, lean: 2, R: [0.36, 1.08, 0.46], L: [0.26, 1.7, -0.5], shaft: [0.3, 0.05, 0.95], face: [0.85, -0.4, -0.2] },
      { t: -0.45, hip: 0.82, hips: 72, chest: 96, lean: -9, side: 5, roll: -24, R: [0.3, 1.45, 0.4], L: [0.1, 2.04, -0.28], shaft: [-0.12, 0.96, -0.2], face: [0.7, 0, -0.7], footL: [0.02, 0.05, -0.26], footR: [0.06, 0.09, 0.1], toeR: 85 },
      { t: -0.22, elbowR: [0.9, 0, 0.3], hip: 0.88, hips: 46, chest: 84, lean: -6, side: -4, roll: -4, R: [0.24, 1.6, 0.26], L: [0.12, 1.72, -0.42], shaft: [0.1, 0.1, 0.96], face: [0.9, 0.2, 0], lift: 0 },
      { t: -0.115, elbowR: [0.9, 0.35, 0.1], hip: 1, hips: 22, chest: 50, lean: 0, side: -12, roll: 16, R: [0.28, 1.56, 0.24], L: [-0.04, 1.36, -0.36], shaft: [0.42, -0.75, 0.5], face: [0.95, 0.2, 0], footL: [0.02, 0.12, -0.2], footR: [0.1, 0.13, 0.12], toeL: 30, toeR: 50, lift: 0.06 },
      { t: -0.04, hip: 1.04, hips: 12, chest: 28, lean: 5, side: -18, roll: 26, R: [0.16, 2.08, 0.02], L: [-0.12, 1.25, -0.28], shaft: [0.5, 0.2, 0.84], face: [0.75, -0.2, -0.6], lift: 0.12 },
      { t: 0, hip: 1.06, hips: 4, chest: 14, lean: 10, side: -20, roll: 32, R: [0.08, 2.34, -0.22], L: [-0.14, 1.2, -0.24], shaft: [-0.2, 0.94, -0.26], face: [0, -0.16, -1], footL: [0, 0.13, -0.12], footR: [0.12, 0.14, 0.22], toeL: 15, toeR: 25, lift: 0.15 },
      { t: 0.07, elbowR: [0.8, -0.3, 0], hip: 1.02, hips: -8, chest: 0, lean: 20, side: -16, roll: 14, R: [0.14, 1.92, -0.62], shaft: [0, 0.05, -1], face: [-0.8, -0.5, 0], footR: [0.14, 0.2, 0.36], lift: 0.12 },
      { t: 0.2, elbowR: [0.6, 0, -0.6], hip: 0.9, hips: -22, chest: -34, lean: 34, side: -8, roll: -8, R: [-0.12, 1.08, -0.62], L: [-0.2, 1.12, -0.3], shaft: [-0.35, -0.86, -0.25], face: [-0.8, 0.3, 0.3], footL: [-0.02, 0, -0.16], footR: [0.16, 0.38, 0.52], toeL: 5, toeR: 10, lift: 0 },
      { t: 0.4, hip: 0.86, hips: -28, chest: -48, lean: 36, side: -4, roll: -14, R: [-0.38, 0.88, -0.24], L: [-0.26, 1.12, -0.26], shaft: [-0.65, -0.45, 0.6], face: [-0.5, 0.2, 0.7], footR: [0.16, 0.44, 0.52] },
      { t: 0.7, hip: 0.87, hips: -22, chest: -36, lean: 28, R: [-0.36, 0.92, -0.26], L: [-0.24, 1.12, -0.3], footR: [0.2, 0.2, 0.4] },
    ],
  },
  // サーブの後半を小さくまとめた形。左手で球を指し、担いでから真上で打つ
  smash: {
    prep: 0.75, swing: 0.38, follow: 0.6,
    keys: [
      { t: -1.13 },
      { t: -0.8, hip: 0.9, hips: 48, chest: 66, lean: 4, R: [0.34, 1.35, 0.05], L: [0.2, 1.5, -0.4], hold: 0, shaft: [0.05, 0.96, 0.05], face: [0.8, 0, -0.5], footL: [-0.08, 0, -0.26], footR: [0.14, 0, 0.26], toeL: 30, toeR: 75 },
      { t: -0.38, hip: 0.84, hips: 58, chest: 86, lean: -5, side: 3, roll: -16, R: [0.32, 1.52, 0.3], L: [0.12, 1.96, -0.36], shaft: [-0.05, 0.96, 0.05], face: [0.7, 0, -0.7] },
      { t: -0.2, elbowR: [0.9, 0, 0.3], hip: 0.89, hips: 38, chest: 70, side: -3, roll: 0, R: [0.26, 1.6, 0.24], L: [0.1, 1.68, -0.42], shaft: [0.1, 0.05, 0.97], face: [0.9, 0.2, 0] },
      { t: -0.1, elbowR: [0.9, 0.35, 0.1], hip: 0.94, hips: 20, chest: 44, lean: 1, side: -10, roll: 14, R: [0.3, 1.6, 0.2], L: [-0.04, 1.38, -0.38], shaft: [0.6, -0.4, 0.7], face: [0.95, 0.2, 0], toeR: 52, footR: [0.14, 0.08, 0.24] },
      { t: -0.04, hips: 12, chest: 25, lean: 5, side: -14, roll: 22, R: [0.18, 1.98, 0], L: [-0.12, 1.26, -0.3], shaft: [0.5, 0.2, 0.84], face: [0.75, -0.2, -0.6], lift: 0.02 },
      { t: 0, hip: 1, hips: 6, chest: 14, lean: 9, side: -15, roll: 26, R: [0.14, 2.2, -0.26], L: [-0.16, 1.2, -0.26], shaft: [-0.18, 0.92, -0.34], face: [0, -0.26, -0.97], footL: [-0.06, 0.05, -0.24], footR: [0.16, 0.12, 0.22], toeR: 40, lift: 0.04 },
      { t: 0.08, elbowR: [0.8, -0.3, 0], hips: -6, chest: 0, lean: 17, side: -10, roll: 8, R: [0.14, 1.74, -0.64], shaft: [0, -0.05, -1], face: [-0.7, -0.6, 0], lift: 0.02 },
      { t: 0.24, elbowR: [0.6, 0, -0.6], hip: 0.9, hips: -18, chest: -30, lean: 24, side: -4, roll: -6, R: [-0.1, 1.08, -0.56], L: [-0.22, 1.16, -0.3], shaft: [-0.4, -0.85, -0.1], face: [-0.75, 0.3, 0.4], footL: [-0.06, 0, -0.24], footR: [0.2, 0.08, 0.1], toeL: 18, toeR: 15, lift: 0 },
      { t: 0.6, hip: 0.89, hips: -12, chest: -22, lean: 18, R: [-0.22, 1, -0.4], shaft: [-0.5, -0.4, -0.6], face: [-0.7, 0.4, 0.3] },
    ],
  },
};

const NUMBERS = ['hip', 'hips', 'chest', 'lean', 'side', 'roll', 'hold', 'toeL', 'toeR', 'lift'] as const;
const VECTORS = ['R', 'L', 'elbowR', 'elbowL', 'shaft', 'face', 'footL', 'footR'] as const;

const full = new Map<StrokeId, Key[]>();
function keysOf(stroke: StrokeId): Key[] {
  let keys = full.get(stroke);
  if (!keys) {
    keys = [];
    for (const step of TRACKS[stroke].keys) keys.push({ ...(keys.at(-1) ?? START), ...step });
    full.set(stroke, keys);
  }
  return keys;
}

/** 要所を通る滑らかな曲線。前後の要所より行き過ぎない（Fritsch–Carlson の単調 3 次補間） */
function curve(ts: number[], vs: number[], k: number, t: number): number {
  const slope = (i: number) => (vs[i + 1] - vs[i]) / (ts[i + 1] - ts[i]);
  const tangent = (i: number) => {
    if (i === 0 || i === ts.length - 1) return 0;
    const [a, b] = [slope(i - 1), slope(i)];
    if (a * b <= 0) return 0;
    const [p, q] = [ts[i] - ts[i - 1], ts[i + 1] - ts[i]];
    return (3 * (p + q)) / ((2 * q + p) / a + (q + 2 * p) / b);
  };
  const h = ts[k + 1] - ts[k];
  const u = (t - ts[k]) / h;
  const [u2, u3] = [u * u, u * u * u];
  return (
    (2 * u3 - 3 * u2 + 1) * vs[k] + (u3 - 2 * u2 + u) * h * tangent(k) +
    (3 * u2 - 2 * u3) * vs[k + 1] + (u3 - u2) * h * tangent(k + 1)
  );
}

function keyAt(stroke: StrokeId, time: number): Key {
  const keys = keysOf(stroke);
  const ts = keys.map((k) => k.t);
  const t = Math.max(ts[0], Math.min(ts[ts.length - 1], time));
  let k = 0;
  while (k < ts.length - 2 && ts[k + 1] <= t) k++;
  const out = { ...keys[k], t };
  for (const n of NUMBERS) out[n] = curve(ts, keys.map((v) => v[n]), k, t);
  for (const n of VECTORS) out[n] = [0, 1, 2].map((a) => curve(ts, keys.map((v) => v[n][a]), k, t)) as Vec3;
  return out;
}

const rad = (d: number) => (d * Math.PI) / 180;
const across = (turn: number, roll: number): Vec3 =>
  [Math.cos(rad(turn)) * Math.cos(rad(roll)), Math.sin(rad(roll)), Math.sin(rad(turn)) * Math.cos(rad(roll))];

function orthogonal(shaft: Vec3, face: Vec3): RacketPose {
  const s = norm(shaft);
  return { shaft: s, face: norm(sub(face, scale(s, dot(face, s)))) };
}

export interface RacketPose { shaft: Vec3; face: Vec3 }

function armTo(shoulder: Vec3, palm: Vec3, hint: Vec3, along: Vec3 | null): [Vec3, Vec3, Vec3] {
  // 手は前腕の先に続き、ラケットを握る手はシャフトの側へ少し折れる
  let hand = norm(sub(palm, shoulder));
  let bones: [Vec3, Vec3] = [hand, hand];
  for (let i = 0; i < 4; i++) {
    bones = twoBone(shoulder, sub(palm, scale(hand, BODY.hand)), BODY.upperArm, BODY.foreArm, hint);
    hand = along ? norm(lerp(bones[1], along, 0.35)) : bones[1];
  }
  return [...bones, hand];
}

/** 肘の位置の補正。肩と手を結ぶ線のまわりに回す角度（度） */
interface Swivel { L: number; R: number }

function around(v: Vec3, axis: Vec3, degrees: number): Vec3 {
  const [c, s] = [Math.cos(rad(degrees)), Math.sin(rad(degrees))];
  return add(add(scale(v, c), scale(cross(axis, v), s)), scale(axis, dot(axis, v) * (1 - c)));
}

function poseOf(k: Key, ball: Vec3, swivel: Swivel): Pose {
  const { sin, cos } = Math;
  const spine = norm([sin(rad(k.side)), cos(rad(k.lean)) * cos(rad(k.side)), -sin(rad(k.lean))]);
  const shoulders = across(k.chest, k.roll);
  const hips = across(k.hips, 0);
  const pelvis: Vec3 = [0, k.hip, 0];
  const neck = add(pelvis, scale(spine, BODY.spine));
  const head = norm(lerp(spine, [0, 1, -0.08], 0.55));
  const { shaft } = orthogonal(k.shaft, k.face);
  const arm = (side: 1 | -1, palm: Vec3, [x, y, z]: Vec3, turn: number, along: Vec3 | null) => {
    const shoulder = add(neck, scale(shoulders, side * BODY.shoulderHalf));
    const [c, s] = [cos(rad(k.chest)), sin(rad(k.chest))];
    const hint: Vec3 = [x * c - z * s, y, x * s + z * c];
    return armTo(shoulder, palm, around(hint, norm(sub(palm, shoulder)), turn), along);
  };
  const [upperArmR, foreArmR, handR] = arm(1, k.R, k.elbowR, swivel.R, shaft);
  const [upperArmL, foreArmL, handL] = arm(-1, lerp(k.L, add(k.R, scale(shaft, 0.2)), k.hold), k.elbowL, swivel.L, null);
  const leg = (side: 1 | -1, foot: Vec3, toe: number): [Vec3, Vec3, Vec3] => {
    // かかとが浮いた分だけ、つま先を下へ向ける
    const point = norm([sin(rad(toe)), -Math.min(1.2, foot[1] * 4), -cos(rad(toe))]);
    const ankle: Vec3 = [foot[0], foot[1] + BODY.ankle, foot[2]];
    const knee = norm([sin(rad(toe)), 0, -cos(rad(toe))]);
    const [thigh, shin] = twoBone(add(pelvis, scale(hips, side * BODY.hipHalf)), ankle, BODY.thigh, BODY.shin, knee);
    // すねに対して足首が曲がる限界。宙に浮いた足は、力が抜けてつま先が下がる
    const least = rad(64 + 46 * Math.min(1, foot[1] / 0.3));
    const back = -dot(shin, point);
    const free = back <= cos(least) ? point : add(scale(shin, -cos(least)), scale(norm(add(point, scale(shin, back))), sin(least)));
    return [thigh, shin, free];
  };
  const [thighL, shinL, footL] = leg(-1, k.footL, k.toeL);
  const [thighR, shinR, footR] = leg(1, k.footR, k.toeR);
  // 打つまでは打点を見つめ、打った後にゆっくり相手のコートへ目を移す
  const look = norm(sub(ball, add(neck, scale(head, BODY.neck))));
  const aim = norm(lerp(look, [0, -0.12, -1], Math.max(0, Math.min(1, (k.t - 0.05) / 0.3))));
  // 首が回る範囲を超えて横は見られない
  const side = Math.atan2(aim[0], -aim[2]) / rad(1) - k.chest;
  const turned = rad(k.chest + Math.max(-NECK, Math.min(NECK, ((side + 540) % 360) - 180)));
  const flat = Math.hypot(aim[0], aim[2]);
  const gaze: Vec3 = [flat * sin(turned), aim[1], -flat * cos(turned)];
  return {
    lift: k.lift,
    dirs: {
      spine, shoulders, hips, head, gaze, upperArmL, foreArmL, handL, upperArmR, foreArmR, handR,
      thighL, shinL, footL, thighR, shinR, footR,
    },
  };
}

/** 首を左右に回す角度の上限。可動域より少し手前で止める */
const NECK = 75;

const ARM: Record<'L' | 'R', JointId[]> = {
  L: ['raiseL', 'crossL', 'rotateL'],
  R: ['raiseR', 'crossR', 'rotateR', 'grip'],
};
const TURNS = Array.from({ length: 37 }, (_, i) => (i - 18) * 7);

/**
 * 肩の可動域に収まる肘の位置を、全コマを通して決める。
 * 手の位置が同じでも、肘は肩と手を結ぶ線のまわりに動ける。可動域を超えず、決めた向きに近く、
 * 前のコマから急に動かない組み合わせを、動的計画法で選ぶ。
 */
function solveElbows(keys: Key[], ball: Vec3): Swivel[] {
  const out = keys.map((): Swivel => ({ L: 0, R: 0 }));
  for (const side of ['L', 'R'] as const) {
    const cost = keys.map((k) => TURNS.map((turn) => {
      const joints = jointsOf(poseOf(k, ball, { L: 0, R: 0, [side]: turn }), norm(k.shaft));
      // 限界ちょうどまでは使わず、5 度の余裕を残す
      const over = ARM[side].reduce((sum, id) => sum + Math.max(0, excess(id, joints[id]) + 5) ** 2, 0);
      return over + turn * turn * 0.004;
    }));
    const best: number[][] = [cost[0]];
    const from: number[][] = [];
    for (let i = 1; i < keys.length; i++) {
      const pick = TURNS.map((turn) => {
        let k = 0;
        const value = (j: number) => best[i - 1][j] + (turn - TURNS[j]) ** 2 * 0.25;
        for (let j = 1; j < TURNS.length; j++) if (value(j) < value(k)) k = j;
        return [k, value(k)];
      });
      from.push(pick.map((p) => p[0]));
      best.push(pick.map((p, j) => p[1] + cost[i][j]));
    }
    let at = best[keys.length - 1].reduce((k, v, j, all) => (v < all[k] ? j : k), 0);
    let line = keys.map(() => 0);
    for (let i = keys.length - 1; i >= 0; i--) {
      line[i] = TURNS[at];
      if (i > 0) at = from[i - 1][at];
    }
    for (let pass = 0; pass < 3; pass++) {
      line = line.map((v, i) => (line[Math.max(0, i - 1)] + 2 * v + line[Math.min(line.length - 1, i + 1)]) / 4);
    }
    line.forEach((v, i) => { out[i][side] = v; });
  }
  return out;
}

export function handmadeMotion(stroke: StrokeId): StrokeMotion {
  const { prep, swing, follow } = TRACKS[stroke];
  const motion: StrokeMotion = {
    id: `handmade-${stroke}`, stroke, poses: [], prepTime: prep, swingTime: swing, followTime: follow, clips: 0, players: 0,
  };
  const hit = keyAt(stroke, 0);
  const ball = add(hit.R, scale(norm(hit.shaft), BODY.racket));
  const keys = Array.from({ length: FRAME_COUNT }, (_, i) => keyAt(stroke, timeAtIndex(motion, i)));
  const elbows = solveElbows(keys, ball);
  motion.poses = keys.map((k, i) => poseOf(k, ball, elbows[i]));
  return motion;
}

/** ラケットの向き。動画から取り込んだフォームにも、同じ種目の手作りの向きを使う */
export function handmadeRacket(stroke: StrokeId, index: number): RacketPose {
  const { prep, swing, follow } = TRACKS[stroke];
  const k = keyAt(stroke, timeAtIndex({ prepTime: prep, swingTime: swing, followTime: follow }, index));
  return orthogonal(k.shaft, k.face);
}
