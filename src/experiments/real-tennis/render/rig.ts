/**
 * 選手 1 人の、いまこの瞬間の全身の姿勢を作る。
 *
 * 打つ動きはフォームをそのまま実時間で再生し、走る足だけを手続き的に足す。
 * 打点の前後では、ラケットの中心が実際のボールに当たるように腕と膝をわずかに調整する。
 */
import { contactOffset } from '../game/contact';
import { REACH } from '../game/fighter';
import type { Fighter } from '../game/fighter';
import { tossStart } from '../game/toss';
import type { Phase } from '../game/engine';
import { READY_RACKET, blendRacket, racketAt } from '../motion/racket';
import type { RacketPose } from '../motion/racket';
import { BODY, blendPose, indexAtTime, poseAt, solveSkeleton, twoBone } from '../motion/skeleton';
import type { Skeleton } from '../motion/skeleton';
import { BONES } from '../motion/types';
import type { BoneName, Pose, StrokeMotion, Vec3 } from '../motion/types';
import { add, cross, dot, len, lerp, norm, scale, sub } from '../motion/vec';

export interface RigFrame {
  s: Skeleton;
  footL: Vec3;
  footR: Vec3;
  gaze: Vec3;
  racket: RacketPose;
}

const n = (x: number, y: number, z: number): Vec3 => norm([x, y, z]);

/** 相手の球を待つ構え */
const READY: Pose = {
  lift: 0,
  dirs: {
    spine: n(0, 0.95, -0.32), shoulders: n(1, 0, 0), hips: n(1, 0, 0), head: n(0, 0.97, -0.2), gaze: n(0, -0.05, -1),
    upperArmL: n(-0.3, -0.9, -0.3), foreArmL: n(0.45, 0.05, -0.9), handL: n(0.3, 0.1, -0.9),
    upperArmR: n(0.3, -0.92, -0.2), foreArmR: n(-0.35, -0.02, -0.93), handR: n(-0.2, 0.1, -0.95),
    thighL: n(-0.32, -0.85, -0.42), shinL: n(-0.05, -0.93, 0.36), footL: n(-0.3, -0.05, -0.95),
    thighR: n(0.32, -0.85, -0.42), shinR: n(0.05, -0.93, 0.36), footR: n(0.3, -0.05, -0.95),
  },
};

const LEG = new Set<BoneName>(['thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']);
const smooth = (a: number, b: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const yawed = (v: Vec3, a: number): Vec3 => [
  v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], v[2] * Math.cos(a) - v[0] * Math.sin(a),
];

function moveArm(s: Skeleton, k: 'L' | 'R', wrist: Vec3): Skeleton {
  const shoulder = s[`shoulder${k}`];
  const line = norm(sub(s[`wrist${k}`], shoulder));
  const bend = sub(s[`elbow${k}`], shoulder);
  let hint = sub(bend, scale(line, dot(bend, line)));
  if (len(hint) < 0.02) hint = cross(line, [k === 'R' ? 1 : -1, 0, 0]);
  const [upper, fore] = twoBone(shoulder, wrist, BODY.upperArm, BODY.foreArm, hint);
  const elbow = add(shoulder, scale(upper, BODY.upperArm));
  const end = add(elbow, scale(fore, BODY.foreArm));
  const hand = add(end, sub(s[`hand${k}`], s[`wrist${k}`]));
  return { ...s, [`elbow${k}`]: elbow, [`wrist${k}`]: end, [`hand${k}`]: hand };
}

function placeFoot(s: Skeleton, k: 'L' | 'R', ankle: Vec3, foot: Vec3): Skeleton {
  const hip = s[`hip${k}`];
  const bend = sub(s[`knee${k}`], lerp(hip, s[`ankle${k}`], 0.5));
  const hint = add(scale(foot, 0.25), len(bend) > 0.01 ? bend : foot);
  const [thigh, shin] = twoBone(hip, ankle, BODY.thigh, BODY.shin, hint);
  const knee = add(hip, scale(thigh, BODY.thigh));
  return { ...s, [`knee${k}`]: knee, [`ankle${k}`]: add(knee, scale(shin, BODY.shin)) };
}

/** 上半身と腰だけを上下に動かし、足は地面に残す */
function shiftBody(s: Skeleton, dy: number): Skeleton {
  if (Math.abs(dy) < 1e-4) return s;
  const out = { ...s };
  for (const key of Object.keys(s) as (keyof Skeleton)[]) {
    if (!key.startsWith('ankle') && !key.startsWith('knee')) out[key] = [s[key][0], s[key][1] + dy, s[key][2]];
  }
  return out;
}

/** 伸びて打つ時も、腰はこの高さ (m) より下げない */
const LOW_HIP = 0.62;
/** 上体を傾ける限り（ラジアン） */
const MAX_LEAN = 0.7;

/** 上半身を、腰を中心に by の向きへ傾ける */
function leanTrunk(s: Skeleton, by: Vec3, angle: number): Skeleton {
  const dir = norm([by[0], 0, by[2]]);
  const [c, n] = [Math.cos(angle), Math.sin(angle)];
  const out = { ...s };
  for (const key of Object.keys(s) as (keyof Skeleton)[]) {
    if (/^(pelvis|hip|knee|ankle)/.test(key)) continue;
    const r = sub(s[key], s.pelvis);
    const along = dot(r, dir);
    out[key] = add(add(s.pelvis, sub(r, add(scale(dir, along), [0, r[1], 0]))), add(scale(dir, along * c + r[1] * n), [0, r[1] * c - along * n, 0]));
  }
  return out;
}

/** 進む側の足を踏み出し、腰を寄せて落とす。もう一方の足は残す */
function stepOut(s: Skeleton, by: Vec3, footL: Vec3, footR: Vec3): Skeleton {
  const flat: Vec3 = [by[0], 0, by[2]];
  const y = Math.min(0, Math.max(LOW_HIP - s.pelvis[1], Math.min(by[1], 0) - len(flat) * 0.15));
  const out = { ...s };
  for (const key of Object.keys(s) as (keyof Skeleton)[]) {
    if (!key.startsWith('ankle') && !key.startsWith('knee')) out[key] = add(s[key], [by[0], y, by[2]]);
  }
  const ahead = (k: 'L' | 'R') => dot(s[`ankle${k}`], flat);
  const lead = ahead('L') > ahead('R') ? 'L' : 'R';
  const foot = (k: 'L' | 'R') => add(s[`ankle${k}`], scale(flat, k === lead ? 1.25 : 0.35));
  return placeFoot(placeFoot(out, 'L', foot('L'), footL), 'R', foot('R'), footR);
}

/** 腕だけで届かない分を、上体の傾きと踏み込みで補う。wrist は手首を運びたい所 */
function stretchTo(s: Skeleton, wrist: Vec3, footL: Vec3, footR: Vec3): Skeleton {
  let out = s;
  for (let i = 0; i < 3; i++) {
    const short = sub(wrist, moveArm(out, 'R', wrist).wristR);
    const far = len(short);
    if (far < 0.02) break;
    const by = scale(short, Math.min(1, REACH / far));
    if (i === 0) out = leanTrunk(out, sub(wrist, s.pelvis), Math.min(MAX_LEAN, far * 0.9));
    else out = stepOut(out, by, footL, footR);
  }
  return moveArm(out, 'R', wrist);
}

export class Rig {
  private gait = 0;
  private stride = 0;
  private yaw = 0;
  private hop = 1;
  /** 背丈の倍率。描画で全身に掛けるので、ここでは試合の座標を割って、骨格の大きさにそろえる */
  height = 1;

  /** 相手が打った瞬間の小さなジャンプ */
  splitStep(): void {
    this.hop = 0;
  }

  /** フォームをそのまま見せる（フォーム研究用） */
  static fromMotion(motion: StrokeMotion, index: number): RigFrame {
    const pose = poseAt(motion, index);
    let s = solveSkeleton(pose);
    const racket = racketAt(motion.stroke, index);
    if (motion.stroke === 'backhand2') s = Rig.secondHand(s, racket, 1, 0.1);
    return { s, footL: pose.dirs.footL, footR: pose.dirs.footR, gaze: pose.dirs.gaze, racket };
  }

  private static secondHand(s: Skeleton, racket: RacketPose, w: number, along: number): Skeleton {
    if (w <= 0) return s;
    const grip = add(s.handR, scale(racket.shaft, along));
    const wrist = add(grip, sub(s.wristL, s.handL));
    const moved = moveArm(s, 'L', lerp(s.wristL, wrist, w));
    return moved;
  }

  /** トスで離すまで、左手を試合の球の位置に合わせる */
  private holdBall(s: Skeleton, f: Fighter, t: number): Skeleton {
    const { release, hold } = tossStart(f, t);
    const w = 1 - smooth(release, release + 0.2, t);
    if (w <= 0) return s;
    const hand: Vec3 = [((hold[0] - f.x) * f.sign) / this.height, (hold[1] - 0.05) / this.height, ((hold[2] - f.z) * f.sign) / this.height];
    return moveArm(s, 'L', add(s.wristL, scale(sub(hand, s.handL), w)));
  }

  update(f: Fighter, time: number, dt: number, phase: Phase, serve: { at: number } | null): RigFrame {
    const vx = f.vx * f.sign;
    const vz = f.vz * f.sign;
    const speed = Math.hypot(vx, vz);
    // --- 打つ動き ---
    const target = f.swing ?? f.plan;
    let motion: StrokeMotion | null = null;
    let t = 0;
    let weight = 0;
    if (serve) {
      motion = f.motions.serve;
      t = time - serve.at;
      weight = 1 - smooth(motion.followTime * 0.75, motion.followTime + 0.25, t);
    } else if (target) {
      motion = f.motions[target.stroke];
      t = time - target.at;
      const lead = motion.swingTime + motion.prepTime * 0.75;
      weight = smooth(-lead - 0.12, -lead + 0.22, t) * (1 - smooth(motion.followTime * 0.7, motion.followTime + 0.2, t));
      // 押さなかったら振り始める直前で止まる
      if (!f.swing) weight *= 1 - smooth(-0.2, -0.05, t);
    }
    const running = smooth(0.4, 3, speed);
    const wantYaw = Math.max(-1, Math.min(1, -vx * 0.16)) * (1 - weight) * running;
    this.yaw += (wantYaw - this.yaw) * Math.min(1, dt * 9);
    const base: Pose = {
      ...READY,
      dirs: Object.fromEntries(
        BONES.map((b) => [b, b === 'gaze' ? READY.dirs[b] : yawed(READY.dirs[b], b === 'shoulders' ? this.yaw * 0.7 : this.yaw)]),
      ) as Record<BoneName, Vec3>,
    };
    let pose = base;
    let racket = READY_RACKET;
    let twoHands = 1;
    let along = 0.2;
    if (motion && weight > 0) {
      const index = indexAtTime(motion, t);
      const legs = 1 - running * 0.9;
      pose = blendPose(base, poseAt(motion, index), weight, (b) => (LEG.has(b) ? legs : 1));
      racket = blendRacket(READY_RACKET, racketAt(motion.stroke, index), weight);
      const both = motion.stroke === 'backhand2' ? 1 : 0;
      twoHands = 1 - weight + weight * both;
      along = 0.2 + (0.1 - 0.2) * weight;
    }
    let s = solveSkeleton(pose);
    let footL = pose.dirs.footL;
    let footR = pose.dirs.footR;

    // --- 走る足 ---
    this.stride += (speed - this.stride) * Math.min(1, dt * 10);
    const reach = Math.min(0.42, 0.1 + this.stride * 0.062);
    // 接地している足が滑らない歩調
    this.gait += (dt * Math.PI * this.stride) / (2 * reach * this.height);
    const run = smooth(0.35, 1.4, this.stride);
    if (run > 0.01) {
      const dir: Vec3 = speed > 0.05 ? [vx / speed, 0, vz / speed] : [0, 0, -1];
      s = shiftBody(s, -0.03 * run + Math.abs(Math.sin(this.gait)) * 0.035 * run);
      for (const [k, side, ph] of [['L', -1, 0], ['R', 1, Math.PI]] as const) {
        const a = this.gait + ph;
        const swing = Math.sin(a);
        const forward = Math.cos(a) * reach;
        const base = yawed([side * 0.14, 0, 0], this.yaw);
        const lift = Math.max(0, swing) * (0.1 + 0.03 * this.stride);
        const ankle: Vec3 = [
          s.pelvis[0] + base[0] - dir[0] * forward,
          BODY.ankle + lift + 0.02,
          s.pelvis[2] + base[2] - dir[2] * forward,
        ];
        s = placeFoot(s, k, lerp(s[`ankle${k}`], ankle, run), k === 'L' ? footL : footR);
        const pointed = norm(add(yawed([side * 0.15, -0.1 - Math.max(0, swing) * 0.5, -1], this.yaw), scale(dir, 0.7)));
        if (k === 'L') footL = norm(lerp(footL, pointed, run));
        else footR = norm(lerp(footR, pointed, run));
      }
    }

    // --- スプリットステップ ---
    this.hop = Math.min(1, this.hop + dt / 0.34);
    const hop = phase === 'rally' ? Math.sin(this.hop * Math.PI) * 0.07 * (1 - weight) * (1 - run) : 0;
    if (hop > 0.001) for (const key of Object.keys(s) as (keyof Skeleton)[]) s[key] = [s[key][0], s[key][1] + hop, s[key][2]];

    // --- 打点合わせ ---
    // サーブの打点は標準の背丈で決まるので、背丈が違うときだけ合わせる
    const point = serve ? (this.height === 1 || !motion ? null : ((o) => [f.x + o[0] * f.sign, o[1], f.z + o[2] * f.sign])(contactOffset(motion))) : target?.point;
    if (motion && point && weight > 0.2) {
      const g = t < 0 ? smooth(-0.24, 0, t) : 1 - smooth(0.02, 0.3, t);
      if (g > 0) {
        const o = contactOffset(motion);
        const side = (point[0] - f.x) * f.sign;
        const ahead = (point[2] - f.z) * f.sign;
        const need: Vec3 = [side / this.height - o[0], point[1] / this.height - o[1], ahead / this.height - o[2]];
        // 高さの差の半分は膝の曲げ伸ばしで吸収する
        const body = Math.max(-0.3, Math.min(0.12, need[1] * 0.5)) * g;
        const feet = [s.ankleL, s.ankleR] as const;
        s = shiftBody(s, body);
        s = placeFoot(placeFoot(s, 'L', feet[0], footL), 'R', feet[1], footR);
        // 届く範囲までは球に合わせ、それより遠ければ無理をせず、はっきり空を切る
        // 届くかどうかは試合の判定と同じく、背丈によらず決める
        const l = Math.hypot(side - o[0], ahead - o[2]);
        const k = l > REACH ? Math.max(0.45, REACH - (l - REACH) * 1.2) / l : 1;
        s = stretchTo(s, add(s.wristR, [need[0] * k * g, need[1] * g - body, need[2] * k * g]), footL, footR);
      }
    }
    s = Rig.secondHand(s, racket, twoHands, along);
    if (serve && this.height !== 1) s = this.holdBall(s, f, t);
    return { s, footL, footR, gaze: pose.dirs.gaze, racket };
  }
}
