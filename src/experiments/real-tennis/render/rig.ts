/**
 * 選手 1 人の、いまこの瞬間の全身の姿勢を作る。
 *
 * 打つ動きは動画から得たフォームをそのまま実時間で再生し、走る足だけを手続き的に足す。
 * 打点の前後では、ラケットの中心が実際のボールに当たるように腕と膝をわずかに調整する。
 */
import { contactOffset } from '../game/contact';
import type { Fighter } from '../game/fighter';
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

export class Rig {
  private gait = 0;
  private stride = 0;
  private yaw = 0;
  private hop = 1;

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
    this.gait += (dt * Math.PI * this.stride) / (2 * reach);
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
    if (motion && target && weight > 0.2) {
      const g = t < 0 ? smooth(-0.24, 0, t) : 1 - smooth(0.02, 0.3, t);
      if (g > 0) {
        const o = contactOffset(motion);
        const need: Vec3 = [
          (target.point[0] - f.x) * f.sign - o[0],
          target.point[1] - o[1],
          (target.point[2] - f.z) * f.sign - o[2],
        ];
        // 高さの差の半分は膝の曲げ伸ばしで吸収する
        const body = Math.max(-0.3, Math.min(0.12, need[1] * 0.5)) * g;
        const feet = [s.ankleL, s.ankleR] as const;
        s = shiftBody(s, body);
        s = placeFoot(placeFoot(s, 'L', feet[0], footL), 'R', feet[1], footR);
        const l = Math.hypot(need[0], need[2]);
        const k = l > 0.45 ? 0.45 / l : 1;
        s = moveArm(s, 'R', add(s.wristR, [need[0] * k * g, need[1] * g - body, need[2] * k * g]));
      }
    }
    s = Rig.secondHand(s, racket, twoHands, along);
    return { s, footL, footR, gaze: pose.dirs.gaze, racket };
  }
}
