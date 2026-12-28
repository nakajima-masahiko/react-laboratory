/**
 * 鞍・あぶみ・手綱の、つなぐ位置の決まり。馬と騎手はこの決まりだけを通してつながるので、
 * どの騎手とどの馬を組み合わせても同じ仕組みで動く。位置は胴の枠から見たもの。
 */
import { at, curve } from './vec';
import type { Vec3 } from './vec';

/** 鞍の座る面の高さ。前は鞍の前橋、後ろは後橋へせり上がる */
export const seatHeight = (f: number): number =>
  curve([[-0.34, 0.46], [-0.26, 0.4], [-0.18, 0.352], [-0.1, 0.335], [-0.02, 0.338], [0.06, 0.36], [0.12, 0.39]], f, true);
export const SEAT = -0.1;
/** あぶみ革の付け根 */
export const HANGER = (side: number): Vec3 => at(0.03, 0.2, 0.235 * side);
/** あぶみの踏み面の、左右の位置 */
export const TREAD_SIDE = 0.375;
/** 手綱を持つ手の、いちばん楽な位置 */
export const HAND = (side: number): Vec3 => at(0.35, 0.56, 0.07 * side);
