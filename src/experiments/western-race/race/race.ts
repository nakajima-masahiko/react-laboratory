/**
 * 1 頭で走るレースの計算。描画にも DOM にも依存しない。
 *
 * 状態は書き換えず、決まった刻みで次の状態を返す。同じ操作なら、いつも同じ結果になる。
 */
import { advance, frequency, standing, touch } from '../motion/gait';
import type { RunState } from '../motion/gait';
import { clamp, mix, smooth } from '../motion/vec';
import { LENGTH, MARGIN, halfWidth } from './course';

export const STEP = 1 / 120;
/** 体の中心から鼻先まで。着順と時計は鼻先で決める */
export const NOSE = 1.75;
export const COUNTDOWN = 3;
export const SPURS = 3;
const SPUR_TIME = 2.6;

/** 押し続ける操作 */
export interface Hold { steer: number; rein: boolean }
/** 一度だけの操作 */
export type Act = 'push' | 'spur';

export type Hit = 'just' | 'good' | 'early' | 'late' | 'hasty';
export interface Tap { t: number; hit: Hit; /** 拍とのずれ（秒）。早いと負 */ error: number }

export interface RaceState {
  /** 号砲からの秒。負の間は待つ */
  t: number;
  run: RunState;
  stamina: number;
  /** 追われて伸びている度合い 0..1 */
  drive: number;
  spurs: number;
  spurLeft: number;
  /** 体力が尽きて、息が戻るのを待っている */
  spent: boolean;
  tap: Tap | null;
  /** 最後に数えた拍の番号 */
  beat: number;
  taps: Record<Hit, number>;
  /** 柵に寄りすぎて、馬が自分でよけている */
  crowded: boolean;
  /** ゴールした時計。まだなら null */
  finish: number | null;
}

export function gateIn(): RaceState {
  return {
    t: -COUNTDOWN, run: standing(-NOSE), stamina: 100, drive: 0, spurs: SPURS, spurLeft: 0, spent: false,
    tap: null, beat: -1, taps: { just: 0, good: 0, early: 0, late: 0, hasty: 0 }, crowded: false, finish: null,
  };
}

/** 鼻先が進んだ距離 */
export const progress = (s: RaceState): number => s.run.x + NOSE;

// --- 拍: 2 完歩に 1 回、最後の前脚が着くとき ---
/** 拍の通し番号。整数になる瞬間に押すと合う */
export const beatAt = (run: RunState): number => (run.phase - touch(3, run.g)) / 2;
export const beatTime = (run: RunState): number => 2 / frequency(run.v);
/** 走りが拍を刻み始めているか */
export const inRhythm = (s: RaceState): boolean => s.t > 0 && s.run.v > 6.5 && s.finish === null;

const JUST = 0.085;
const GOOD = 0.17;
const GAIN: Record<Hit, number> = { just: 0.36, good: 0.27, early: 0.1, late: 0.1, hasty: 0 };
const COST: Record<Hit, number> = { just: 0.45, good: 0.75, early: 1.5, late: 1.5, hasty: 1.2 };

function push(s: RaceState): RaceState {
  if (!inRhythm(s)) return s;
  const now = beatAt(s.run);
  const beat = Math.round(now);
  const error = (now - beat) * beatTime(s.run);
  const off = Math.abs(error);
  const hit: Hit = beat === s.beat ? 'hasty' : off < JUST ? 'just' : off < GOOD ? 'good' : error < 0 ? 'early' : 'late';
  return {
    ...s, beat, tap: { t: s.t, hit, error }, taps: { ...s.taps, [hit]: s.taps[hit] + 1 },
    drive: Math.min(1, s.drive + GAIN[hit] * (s.spent ? 0.4 : 1)), stamina: Math.max(0, s.stamina - COST[hit]),
  };
}
function spur(s: RaceState): RaceState {
  if (s.spurs <= 0 || s.spurLeft > 0 || s.spent || !inRhythm(s)) return s;
  return { ...s, spurs: s.spurs - 1, spurLeft: SPUR_TIME, stamina: Math.max(0, s.stamina - 5), drive: Math.max(s.drive, 0.6) };
}
/** 押した瞬間の操作を受け取る */
export const act = (s: RaceState, a: Act): RaceState => (a === 'push' ? push(s) : spur(s));

/** 馬が保とうとする速さ */
function wanted(s: RaceState, rein: boolean): number {
  if (s.finish !== null) return s.t - s.finish > 1.2 ? 0 : 12;
  if (rein) return 12.2;
  const fresh = 14.2 + 3.1 * s.drive + (s.spurLeft > 0 ? 1.3 : 0);
  const tired = 11.8 + 1.2 * s.drive;
  return s.spent ? tired : mix(tired, fresh, smooth(0, 14, s.stamina));
}
/** 1 秒に減る体力 */
export function drain(v: number, rein: boolean): number {
  if (rein && v < 13) return -3.2;
  return 0.5 + 0.043 * Math.max(0, v - 13.2) ** 3;
}

/** 1 刻み進める */
export function step(s: RaceState, hold: Hold): RaceState {
  const t = s.t + STEP;
  const { run } = s;
  if (t < 0) return { ...s, t, run: advance(run, STEP, 0) };
  const going = s.finish === null;
  const rein = hold.rein && going;

  // --- 速さ ---
  const gap = wanted(s, rein) - run.v;
  const eager = s.spurLeft > 0 ? 1.6 : 0.85;
  const most = going ? 2.4 : 2.7;
  const gain = !going && s.t - (s.finish ?? 0) > 1.2 ? -most : clamp(gap * (run.v < 11 ? 3 : eager), -most, 3.5);
  const target = Math.max(0, run.v + gain * STEP);

  // --- 進路: 柵の手前では、馬が自分で内へ戻る ---
  const room = Math.min(halfWidth(run.x), halfWidth(run.x + run.v * 0.9)) - MARGIN;
  const soon = run.y + run.v * Math.sin(run.heading) * 0.28;
  const near = Math.max(0, Math.abs(soon) - (room - 1.1));
  const inward = -Math.sign(soon);
  const steer = going ? clamp(hold.steer, -1, 1) : 0;
  let side = steer * 3.1 * smooth(2, 11, run.v);
  if (near > 0) {
    const limit = 1.6 * (1 - near / 1.1) * (near < 1.1 ? 1 : 1.6);
    if (side * inward < -limit) side = -limit * inward;
  }
  const aim = Math.asin(clamp(side / Math.max(4, run.v), -0.26, 0.26));
  const sharp = 4.6 / Math.max(6, run.v);
  const turn = run.v < 0.3 ? 0 : clamp((aim - run.heading) * 4.5, -sharp, sharp);
  const crowded = near > 0.75 && going;

  // --- 気分: 追った直後に首が伸びる ---
  const pulse = s.tap && s.tap.hit !== 'hasty' ? Math.max(0, 1 - (t - s.tap.t) / 0.38) : 0;
  const mood = !going ? -0.3 : rein ? -1 : s.spent ? -0.35 : Math.min(1, 0.35 * s.drive + 0.65 * pulse + (s.spurLeft > 0 ? 0.4 : 0));

  const next = advance(run, STEP, target, { turn, mood });
  const nose = next.x + NOSE;
  const finish = s.finish ?? (nose >= LENGTH ? t - (nose - LENGTH) / Math.max(1, next.v) : null);
  const stamina = going ? clamp(s.stamina - (drain(next.v, rein) * (s.spurLeft > 0 ? 0.55 : 1) + (crowded ? 0.8 : 0)) * STEP, 0, 100) : s.stamina;
  return {
    ...s, t, run: next, stamina, crowded, finish,
    drive: s.drive * Math.exp(-STEP * (rein ? 2.2 : 0.46)),
    spurLeft: Math.max(0, s.spurLeft - STEP),
    spent: s.spent ? stamina < 18 : stamina <= 0,
  };
}

/** 走り終えて止まったか */
export const stopped = (s: RaceState): boolean => s.finish !== null && s.run.v < 0.05;
