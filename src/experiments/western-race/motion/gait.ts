/**
 * 歩き方の決まりと、走る馬の状態。描画にも DOM にも依存しない。
 *
 * 接地した蹄は、着いた地面の位置をそのまま持ち続ける。体が先へ進んでも蹄は動かないので、
 * 速さを変えている途中でも滑らない。
 */
import { clamp, curve, frac, mix, smooth } from './vec';
import type { Curve } from './vec';

/** 左後・右後・左前・右前。襲歩ではこの順に着く（右手前） */
export const LEGS = ['LH', 'RH', 'LF', 'RF'] as const;
export type Leg = 0 | 1 | 2 | 3;
export const isFore = (leg: number): boolean => leg >= 2;
export const sideOf = (leg: number): number => (leg % 2 === 0 ? -1 : 1);

export const MAX_SPEED = 18;

/** 歩様の番号。間の値は、移り変わりの途中 */
export const WALK = 1;
export const TROT = 2;
export const CANTER = 3;
export const GALLOP = 4;

/** 1 完歩の中で、それぞれの蹄が着く時機。1 は 0 と同じ */
const TOUCH: readonly (readonly number[])[] = [
  [0, 0.5, 0.25, 0.75], // 常歩: 左後 → 左前 → 右後 → 右前
  [0, 0.5, 0.5, 1], // 速歩: 斜めの 2 本ずつ
  [0, 0.27, 0.3, 0.53], // 駈歩: 後ろ 1 本 → 斜めの 2 本 → 前 1 本
  [0, 0.14, 0.33, 0.53], // 襲歩: 後ろ 2 本 → 前 2 本 → 四肢が浮く
];
/** 毎秒の完歩数 */
const FREQUENCY: Curve = [[0, 0.72], [1.7, 0.98], [2.6, 1.24], [3.8, 1.4], [5, 1.58], [6, 1.72], [9, 2.02], [17, 2.41], [18, 2.45]];
/** 1 完歩のうち、蹄が着いている割合 */
const DUTY_HIND: Curve = [[0, 0.7], [1.7, 0.63], [2.2, 0.6], [2.8, 0.49], [3.8, 0.44], [5, 0.39], [6, 0.355], [9, 0.29], [17, 0.22], [18, 0.215]];
const DUTY_FORE: Curve = [[0, 0.7], [1.7, 0.62], [2.2, 0.59], [2.8, 0.48], [3.8, 0.42], [5, 0.365], [6, 0.33], [9, 0.27], [17, 0.18], [18, 0.175]];

export const frequency = (v: number): number => curve(FREQUENCY, v);
export const strideLength = (v: number): number => v / frequency(v);
export const duty = (leg: number, v: number): number => curve(isFore(leg) ? DUTY_FORE : DUTY_HIND, v);

/** その速さで馬が選ぶ歩様 */
export function gaitFor(v: number): number {
  return WALK + smooth(2.2, 2.7, v) + smooth(4.8, 5.6, v) + smooth(7.5, 11, v);
}
export function touch(leg: number, g: number): number {
  const i = clamp(Math.floor(g) - 1, 0, 2);
  return mix(TOUCH[i][leg], TOUCH[i + 1][leg], clamp(g - 1 - i, 0, 1));
}
export function gaitName(v: number, g: number): string {
  if (v < 0.05) return '停止';
  return ['常歩（なみあし）', '速歩（はやあし）', '駈歩（かけあし）', '襲歩（ギャロップ）'][clamp(Math.round(g) - 1, 0, 3)];
}

/** 体の中心から見た、立っているときの蹄先の前後の位置 */
export const HOME = { fore: 0.38, hind: -0.77 } as const;
/** 蹄の左右の位置。速いほど中心線に寄る */
export const track = (leg: number, g: number): number => sideOf(leg) * curve(isFore(leg) ? [[1, 0.135], [2, 0.115], [4, 0.065]] : [[1, 0.13], [2, 0.12], [4, 0.085]], g);

/** 蹄が着く所と離れる所（体の中心から見た前後の位置） */
export function reach(leg: number, v: number, g: number): { on: number; off: number } {
  const span = (v * duty(leg, v)) / frequency(v);
  // 立つと後ろ脚は尻の真下へ下がり、走ると腹の下へ踏み込む
  const under = 0.13 * smooth(0, 1.5, v) + 0.07 * smooth(WALK, CANTER, g);
  return isFore(leg)
    ? { on: HOME.fore + span * 0.51, off: HOME.fore - span * 0.49 }
    : { on: HOME.hind + under + span * 0.5, off: HOME.hind + under - span * 0.5 };
}

/** 着いている脚の進み 0..1。体から見た蹄先の位置 rel で決まる */
export function stanceAt(leg: number, v: number, g: number, rel: number): number {
  const { on, off } = reach(leg, v, g);
  return clamp((on - rel) / Math.max(0.12, on - off), 0, 1);
}

export interface Hoof {
  planted: boolean;
  /** 着いている間の蹄先の、地面の上の位置（コースに沿った向きと、右への位置） */
  ground: number;
  side: number;
  /** 浮いている間の進み 0..1 と、離れたときの体から見た位置 */
  swing: number;
  from: number;
  fromSide: number;
  /** 離れたときの接地の進み */
  lift: number;
  /** 離れたときと、次に着くときの、この脚の完歩の通し番号 */
  since: number;
  until: number;
}
/** 蹄が着いた跡。砂ぼこりと足跡に使う */
export interface Print { leg: number; ground: number; side: number; t: number; v: number }

export interface RunState {
  t: number;
  /** コースに沿って進んだ距離、右へ寄った距離、速さ */
  x: number;
  y: number;
  v: number;
  /** 体の向き（ラジアン。右が正）と、曲がるときの体の傾き */
  heading: number;
  lean: number;
  /** 気分。1 は追われて首を伸ばし、-1 は抑えられて首を上げる */
  mood: number;
  /** 歩様の番号と、完歩の通し番号（小数部が 1 完歩の中の時機） */
  g: number;
  phase: number;
  hooves: readonly Hoof[];
  prints: readonly Print[];
}

/** 手綱と体での合図。turn は向きを変える速さ（ラジアン毎秒） */
export interface Aids { turn: number; mood: number }
const LOOSE: Aids = { turn: 0, mood: 0 };

/** 地面の上の位置を、馬の体から見た前後と左右に直す */
export function fromBody(s: Pick<RunState, 'x' | 'y' | 'heading'>, ground: number, side: number): { f: number; side: number } {
  const [dx, dy, c, n] = [ground - s.x, side - s.y, Math.cos(s.heading), Math.sin(s.heading)];
  return { f: dx * c + dy * n, side: dy * c - dx * n };
}
/** 馬の体から見た位置を、地面の上の位置に直す */
export function toGround(s: Pick<RunState, 'x' | 'y' | 'heading'>, f: number, side: number): { ground: number; side: number } {
  const [c, n] = [Math.cos(s.heading), Math.sin(s.heading)];
  return { ground: s.x + f * c - side * n, side: s.y + f * n + side * c };
}

const PRINTS = 44;
const TICK = 1 / 240;

/** コースの x、右へ y の所に、四本の脚をそろえて立つ */
export function standing(x = 0, y = 0): RunState {
  return {
    t: 0, x, y, v: 0, heading: 0, lean: 0, mood: 0, g: WALK, phase: 0.1, prints: [],
    hooves: LEGS.map((_, i) => ({
      planted: true, ground: x + (isFore(i) ? HOME.fore : HOME.hind), side: y + track(i, WALK), swing: 0, from: 0, fromSide: 0, lift: 1, since: 0, until: 0,
    })),
  };
}

function tick(s: RunState, dt: number, target: number, aids: Aids): RunState {
  const v = s.v + clamp(target - s.v, -4.5 * dt, 3.6 * dt);
  // 体はいつも向いている方へ進む。横へすべらないので、脚は体の下でまっすぐ動く
  const heading = s.heading + aids.turn * dt;
  const [go, way] = [((s.v + v) / 2) * dt, (s.heading + heading) / 2];
  const x = s.x + go * Math.cos(way);
  const y = s.y + go * Math.sin(way);
  const body = { x, y, heading };
  const lean = s.lean + (Math.atan((aids.turn * v) / 9.8) * 0.2 - s.lean) * Math.min(1, dt * 6);
  const mood = s.mood + (clamp(aids.mood, -1, 1) - s.mood) * Math.min(1, dt * 7);
  const g = s.g + clamp(gaitFor(v) - s.g, -1.5 * dt, 1.5 * dt);
  const t = s.t + dt;
  // 止まったら、四本の脚をそろえ終えるまで足踏みする
  const home = (h: Hoof, i: number) => h.planted && Math.abs(fromBody(body, h.ground, h.side).f - (isFore(i) ? HOME.fore : HOME.hind)) < 0.03;
  const halt = v < 0.01 && target === 0;
  const rest = halt && s.hooves.every(home);
  const phase = s.phase + (rest ? 0 : frequency(v) * dt);
  let prints = s.prints;
  const hooves = s.hooves.map((h, i): Hoof => {
    const now = phase - touch(i, g);
    if (h.planted) {
      // 体が蹄を追い越し、離れる所まで来たら離す。止まりぎわの足踏みでは、拍で離す
      const { f: behind, side: beside } = fromBody(body, h.ground, h.side);
      const lift = stanceAt(i, v, g, behind);
      const due = v < 0.5 ? !(halt && home(h, i)) && frac(now) >= duty(i, v) : lift >= 1;
      if (due) return { ...h, planted: false, swing: 0, from: behind, fromSide: beside, lift, since: now, until: Math.ceil(now + 0.25) };
      return h;
    }
    if (now >= h.until) {
      // 計算の刻みの途中で着いた分を戻す
      const on = reach(i, v, g).on - (v * (now - h.until)) / frequency(v);
      const spot = toGround(body, on, track(i, g));
      prints = [...prints.slice(1 - PRINTS), { leg: i, ...spot, t, v }];
      return { ...h, planted: true, ...spot };
    }
    return { ...h, swing: clamp((now - h.since) / (h.until - h.since), h.swing, 1) };
  });
  return { t, x, y, v, heading, lean, mood, g, phase, hooves, prints };
}

/** dt 秒だけ進める。元の状態は書き換えないので、並べて取っておけば巻き戻せる */
export function advance(s: RunState, dt: number, target: number, aids: Aids = LOOSE): RunState {
  const n = Math.max(1, Math.ceil(dt / TICK - 1e-6));
  let out = s;
  for (let i = 0; i < n; i++) out = tick(out, dt / n, clamp(target, 0, MAX_SPEED), aids);
  return out;
}

/** その速さで走り慣れた状態 */
export function settled(v: number): RunState {
  return advance({ ...standing(), v, g: gaitFor(v) }, 4, v);
}
