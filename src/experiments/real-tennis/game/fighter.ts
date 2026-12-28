import type { StrokeId, Vec3 } from '../motion/types';
import type { MotionSet } from './contact';
import type { Side } from './score';

/** 立つ位置がこの距離 (m) までずれていても、踏み込んで腕を伸ばせば届く。描画の踏み込みと同じ範囲で、超えたら空振り */
export const REACH = 0.8;

export type ShotType = 'drive' | 'slice' | 'drop' | 'lob';

/** どこで・いつ・どの打ち方で打つか */
export interface HitPlan {
  stroke: StrokeId;
  /** 打点の時刻（試合時計、秒） */
  at: number;
  /** 打点（ワールド座標） */
  point: Vec3;
  /** そのために立つ位置 */
  x: number;
  z: number;
}

export interface Swing extends HitPlan {
  shot: ShotType;
  /** 0..1。タイミングのよさ */
  quality: number;
  /** 早い = 負, 遅い = 正（秒） */
  timing: number;
  done: boolean;
  /** 打点のずれ。描画で腕を伸ばす量に使う */
  hit: boolean;
  /** かんたん操作で、押さずに自動で返した */
  auto?: boolean;
  /** ためた力 0..1 */
  power?: number;
}

export interface Fighter {
  side: Side;
  /** +1 = 手前のコート, -1 = 奥のコート */
  sign: 1 | -1;
  x: number;
  z: number;
  vx: number;
  vz: number;
  maxSpeed: number;
  /** 加速と減速の鋭さ (m/s^2) */
  agility: number;
  motions: MotionSet;
  twoHandedBackhand: boolean;
  plan: HitPlan | null;
  swing: Swing | null;
  /** この時刻までは相手の球に反応できない */
  reactAt: number;
  /** 相手が打った時にいた場所。どれだけ走らされたかを測る */
  from: { x: number; z: number };
}

export function createFighter(side: Side, motions: MotionSet): Fighter {
  const sign = side === 0 ? 1 : -1;
  return {
    side, sign, x: 0, z: sign * 12.4, vx: 0, vz: 0, maxSpeed: 5.8, agility: 16, motions,
    twoHandedBackhand: true, plan: null, swing: null, reactAt: 0, from: { x: 0, z: 0 },
  };
}

/** 走らされて、どのくらい余裕がなくなったか。0 = 余裕、約 0.6 = 全力で走ってやっと届く */
export function rushed(f: Fighter, x: number, z: number, at: number): number {
  const run = Math.max(0, Math.hypot(x - f.from.x, z - f.from.z) - 0.3);
  return Math.max(0, Math.min(1.1, run / (f.maxSpeed * Math.max(0.2, at - f.reactAt))) - 0.4);
}

/** 目標速度へ加速する */
export function moveFighter(f: Fighter, wantX: number, wantZ: number, dt: number): void {
  const l = Math.hypot(wantX, wantZ);
  const k = l > f.maxSpeed ? f.maxSpeed / l : 1;
  const dx = wantX * k - f.vx;
  const dz = wantZ * k - f.vz;
  const d = Math.hypot(dx, dz);
  const step = Math.min(1, (f.agility * dt) / (d || 1));
  f.vx += dx * step;
  f.vz += dz * step;
  f.x += f.vx * dt;
  f.z += f.vz * dt;
  f.x = Math.max(-8.2, Math.min(8.2, f.x));
  f.z = f.sign * Math.max(1.1, Math.min(16.6, f.z * f.sign));
}

/** 指定した時刻に指定した場所へ着くように動く */
export function runTo(f: Fighter, x: number, z: number, dt: number, within = 0): void {
  const dx = x - f.x;
  const dz = z - f.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.02) {
    moveFighter(f, 0, 0, dt);
    return;
  }
  // 止まれる速さに抑える。時間に余裕があるときは走りすぎない
  const brake = Math.sqrt(2 * f.agility * 0.7 * d);
  const need = within > 0.05 ? (d / within) * 2.4 : f.maxSpeed;
  const speed = Math.min(f.maxSpeed, brake, Math.max(1.2, need));
  moveFighter(f, (dx / d) * speed, (dz / d) * speed, dt);
}
