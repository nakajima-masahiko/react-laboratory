/** ボールの物理: 重力・空気抵抗・回転による揚力（マグヌス効果）・バウンド */
import type { Vec3 } from '../motion/types';
import { BALL_RADIUS, netHeight } from './court';

export const GRAVITY = 9.81;
/** 0.5 * 空気密度 * 断面積 / 質量 */
const AIR = (0.5 * 1.21 * Math.PI * BALL_RADIUS ** 2) / 0.0577;
const DRAG = 0.55;
const RESTITUTION = 0.76;
const FRICTION = 0.6;
export const STEP = 1 / 120;

export interface BallState {
  p: Vec3;
  v: Vec3;
  /** 角速度 (rad/s) */
  w: Vec3;
}

export const cloneBall = (b: BallState): BallState => ({ p: [...b.p], v: [...b.v], w: [...b.w] });

/** 進行方向と回転量 (rad/s, 正 = トップスピン) から角速度ベクトルを作る */
export function spinVector(v: Vec3, topspin: number, side = 0): Vec3 {
  const h = Math.hypot(v[0], v[2]) || 1;
  // トップスピンの軸 = 上 × 進行方向
  return [(v[2] / h) * topspin, side, (-v[0] / h) * topspin];
}

export type BallEvent = 'none' | 'bounce' | 'net';

/** 1 刻み進める。地面に当たれば跳ね返す */
export function stepBall(b: BallState, dt = STEP): BallEvent {
  const speed = Math.hypot(...b.v);
  const spin = Math.hypot(...b.w);
  let ax = 0;
  let ay = -GRAVITY;
  let az = 0;
  if (speed > 0.01) {
    const drag = AIR * DRAG * speed;
    ax -= drag * b.v[0];
    ay -= drag * b.v[1];
    az -= drag * b.v[2];
    if (spin > 0.5) {
      const lift = (AIR * speed * speed) / (2 + speed / (spin * BALL_RADIUS));
      const k = lift / (spin * speed);
      ax += k * (b.w[1] * b.v[2] - b.w[2] * b.v[1]);
      ay += k * (b.w[2] * b.v[0] - b.w[0] * b.v[2]);
      az += k * (b.w[0] * b.v[1] - b.w[1] * b.v[0]);
    }
  }
  const z0 = b.p[2];
  const y0 = b.p[1];
  const x0 = b.p[0];
  b.v = [b.v[0] + ax * dt, b.v[1] + ay * dt, b.v[2] + az * dt];
  b.p = [b.p[0] + b.v[0] * dt, b.p[1] + b.v[1] * dt, b.p[2] + b.v[2] * dt];
  if (z0 * b.p[2] < 0) {
    const t = z0 / (z0 - b.p[2]);
    const y = y0 + (b.p[1] - y0) * t;
    const x = x0 + (b.p[0] - x0) * t;
    if (y < netHeight(x) + BALL_RADIUS && Math.abs(x) < 5.03) {
      // ネットに当たると勢いを失って手前に落ちる
      b.p = [x, Math.max(BALL_RADIUS, y), Math.sign(z0) * 0.06];
      b.v = [b.v[0] * 0.1, Math.min(0, b.v[1] * 0.1), -b.v[2] * 0.06];
      b.w = [0, 0, 0];
      return 'net';
    }
  }
  if (b.p[1] < BALL_RADIUS && b.v[1] < 0) {
    b.p[1] = BALL_RADIUS;
    bounce(b);
    return 'bounce';
  }
  return 'none';
}

/** コートとの摩擦で、回転と前進速度がやり取りされる */
function bounce(b: BallState): void {
  const vy = -b.v[1];
  // 接地点の滑り速度
  const sx = b.v[0] + b.w[2] * BALL_RADIUS;
  const sz = b.v[2] - b.w[0] * BALL_RADIUS;
  const slip = Math.hypot(sx, sz);
  // 中空の球: 滑りが止まるまでに必要な速度変化は slip * a/(1+a), a = 慣性係数 0.55
  const change = Math.min(FRICTION * (1 + RESTITUTION) * vy, slip * (0.55 / 1.55));
  if (slip > 1e-6) {
    const dx = (-sx / slip) * change;
    const dz = (-sz / slip) * change;
    b.v[0] += dx;
    b.v[2] += dz;
    const k = 1 / (0.55 * BALL_RADIUS);
    b.w = [b.w[0] - dz * k, b.w[1] * 0.8, b.w[2] + dx * k];
  }
  b.v[1] = vy < 0.35 ? 0 : vy * RESTITUTION;
}

export interface PathPoint { t: number; p: Vec3; v: Vec3; bounces: number }

/** 2 回目のバウンド（またはネット）までの軌道を先に計算する */
export function predictPath(ball: BallState, maxTime = 5): PathPoint[] {
  const b = cloneBall(ball);
  const out: PathPoint[] = [];
  let bounces = 0;
  for (let i = 0; i < maxTime / STEP; i++) {
    out.push({ t: i * STEP, p: [...b.p], v: [...b.v], bounces });
    const e = stepBall(b);
    if (e === 'net') break;
    if (e === 'bounce' && ++bounces >= 2) break;
  }
  return out;
}

interface Landing { z: number; x: number; clearance: number }

function flyToGround(ball: BallState): Landing {
  const b = cloneBall(ball);
  let clearance = Infinity;
  for (let i = 0; i < 600; i++) {
    const z0 = b.p[2];
    // ネットは無視して飛ばし、上を通った高さだけを測る
    const q = cloneBall(b);
    const e = stepBall(q);
    if (z0 * q.p[2] < 0 || e === 'net') {
      const y = b.p[1] + b.v[1] * (Math.abs(z0) / Math.max(1, Math.abs(b.v[2])));
      const x = b.p[0] + b.v[0] * (Math.abs(z0) / Math.max(1, Math.abs(b.v[2])));
      clearance = y - netHeight(x);
      if (e === 'net') {
        const jump = 0.12 / Math.max(1, Math.abs(b.v[2]));
        b.p = [b.p[0] + b.v[0] * jump, Math.max(0.05, b.p[1] + b.v[1] * jump), b.p[2] + b.v[2] * jump];
        continue;
      }
    }
    b.p = q.p; b.v = q.v; b.w = q.w;
    if (e === 'bounce') break;
  }
  return { x: b.p[0], z: b.p[2], clearance };
}

export interface ShotRequest {
  from: Vec3;
  /** 落としたい地点 */
  target: { x: number; z: number };
  /** 打ち出しの速さ (m/s) */
  speed: number;
  /** rad/s。正 = トップスピン */
  topspin: number;
  side?: number;
  /** ネットの上に最低限ほしい余裕 (m) */
  clearance: number;
  /** ロブなど、高い弾道を選ぶ */
  high?: boolean;
}

/**
 * 狙った場所に落ちる打ち出しを解く。
 * 速さが速すぎてネットを越せない場合は、越せる速さまで落とす。
 */
export function solveShot(req: ShotRequest): BallState {
  let speed = req.speed;
  let best: BallState | null = null;
  for (let attempt = 0; attempt < 14; attempt++) {
    let tx = req.target.x;
    const dz = req.target.z - req.from[2];
    const make = (elevation: number): BallState => {
      const dx = tx - req.from[0];
      const h = Math.hypot(dx, dz);
      const c = Math.cos(elevation) * speed;
      const v: Vec3 = [(dx / h) * c, Math.sin(elevation) * speed, (dz / h) * c];
      return { p: [...req.from], v, w: spinVector(v, req.topspin, req.side ?? 0) };
    };
    const want = Math.abs(dz);
    let ball = make(0);
    let land = { x: 0, z: 0, clearance: 0 };
    for (let aim = 0; aim < 2; aim++) {
      // 低い弾道では仰角が大きいほど遠くへ、高い弾道では近くへ落ちる
      let lo = req.high ? 0.72 : -0.35;
      let hi = req.high ? 1.35 : 0.72;
      for (let i = 0; i < 16; i++) {
        const m = (lo + hi) / 2;
        ball = make(m);
        land = flyToGround(ball);
        const far = Math.abs(land.z - req.from[2]) > want;
        if (far !== Boolean(req.high)) hi = m;
        else lo = m;
      }
      // 横回転で曲がる分だけ狙いをずらす
      tx += req.target.x - land.x;
    }
    best = ball;
    const reached = Math.abs(land.z - req.target.z) < 0.6;
    if (reached && land.clearance >= req.clearance) return ball;
    speed *= reached || !req.high ? 0.93 : 1.07;
    if (!reached && !req.high) speed /= 0.93 * 0.93;
  }
  return best as BallState;
}
