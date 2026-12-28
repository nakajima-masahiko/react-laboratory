/**
 * 馬の気持ち。触れ方に応じて動き、耳・目・首・くちびる・尾に表れる。
 * 画面には数字を出さず、しぐさと、その読み方だけを見せる。描画にも DOM にも依存しない。
 */
import type { Carriage, EarSet } from '../motion/horse';
import { clamp, mix, smooth } from '../motion/vec';
import type { Horse } from '../race/horses';
import { natureOf } from './nature';
import { ZONE_NAMES, onFace } from './zones';
import type { Zone } from './zones';

export type Tool = 'brush' | 'hand';
/** 触れている所。speed は手を動かす速さ（毎秒 m）、side は馬の左が -1、右が 1 */
export interface Touch { tool: Tool; zone: Zone; speed: number; side: number }

export interface Mind {
  t: number;
  /** くつろぎ、いやがる気持ち、こちらへの注意、うっとり。どれも 0..1 */
  ease: number; irk: number; heed: number; bliss: number;
  trust: number;
  found: boolean;
  /** 呼ばれて顔を寄せている残りの秒 */
  come: number;
  /** お気に入りの所に触れている長さ（秒） */
  fond: number;
  /** 触れられている側。離れると 0 へ戻る */
  side: number;
  /** 最後に触れられてからの秒 */
  alone: number;
  /** 手を動かす速さをならしたもの */
  pace: number;
}
export const meet = (trust: number, found: boolean): Mind => ({
  // なついた馬は、入って来た人の方をすぐに見る
  t: 0, ease: 0.15 + 0.25 * trust, irk: 0, heed: 0.6 + 0.4 * trust, bliss: 0, trust, found, come: 1.5 + 3.5 * trust, fond: 0, side: 0, alone: 9, pace: 0,
});

/** これより速いと、せわしない。気の荒い馬ほど、ゆっくりを好む */
export const hurry = (horse: Horse): number => 1.75 - 0.14 * horse.marks[3];
/** その触れ方がどれだけうれしいか -1..1 */
export function liking(horse: Horse, m: Pick<Mind, 'trust' | 'pace'>, { tool, zone }: Touch): number {
  const { likes, minds } = natureOf(horse.id);
  if (m.pace > hurry(horse)) return -0.6;
  if (zone === minds) return mix(-0.9, -0.35, m.trust);
  // ブラシは顔には固い
  if (tool === 'brush' && onFace(zone)) return zone === likes ? -0.15 : -0.45;
  if (zone === likes) return 1;
  if (zone === 'ears' || zone === 'belly' || zone === 'legs') return mix(0.05, 0.4, m.trust);
  return mix(0.5, 0.65, m.trust);
}

const toward = (v: number, to: number, rate: number, dt: number) => v + (to - v) * (1 - Math.exp(-rate * dt));

export function feel(m: Mind, horse: Horse, touch: Touch | null, dt: number): Mind {
  const t = m.t + dt;
  const come = Math.max(0, m.come - dt);
  if (!touch) {
    const alone = m.alone + dt;
    return {
      ...m, t, come, alone, fond: 0, pace: 0,
      ease: toward(m.ease, 0.15 + 0.3 * m.trust, 0.16, dt), irk: toward(m.irk, 0, 0.9, dt), bliss: toward(m.bliss, 0, 0.7, dt),
      // しばらくさわられないと「もうおしまい?」とこちらを見る。その後は、ときどき見る
      heed: toward(m.heed, come > 0 || (alone > 2.5 && alone < 6) || Math.sin(t * 0.37) > 0.55 ? 1 : 0.12, 2, dt), side: toward(m.side, 0, 0.8, dt),
    };
  }
  const pace = toward(m.pace, touch.speed, 5, dt);
  const like = liking(horse, { trust: m.trust, pace }, touch);
  // 手を止めていても、触れているだけで少しは落ち着く
  const moving = mix(0.35, 1, smooth(0.02, 0.16, pace));
  const fond = like >= 1 ? m.fond + dt * moving : Math.max(0, m.fond - 2 * dt);
  const calm = 1 - 0.09 * (horse.marks[3] - 3);
  return {
    // さわり始めたら、呼ばれたことよりも手の方へ気持ちが移る
    t, come: like < 0 ? 0 : Math.max(0, come - 4 * dt), alone: 0, pace, fond,
    ease: toward(m.ease, like > 0 ? mix(0.45, 1, like) : 0.05, (like > 0 ? 0.42 * moving * calm : 1.4), dt),
    irk: toward(m.irk, like < 0 ? -like : 0, like < 0 ? 1.7 / calm : 2.4, dt),
    bliss: toward(m.bliss, like >= 1 ? smooth(0.8, 2.6, fond) : 0, 1.3, dt),
    heed: toward(m.heed, come > 0 ? 1 : like < -0.3 ? 0.8 : 0.08, 1.6, dt),
    trust: clamp(m.trust + dt * moving * (like > 0 ? 0.011 * like * calm : 0.006 * like), 0, 1),
    found: m.found || fond > 2.2,
    side: toward(m.side, touch.side, 2.2, dt),
  };
}
/** 呼ぶ。いやな思いの後や、なついていない馬は、すぐには寄らない */
export const call = (m: Mind): Mind => ({ ...m, come: m.irk > 0.45 ? 1.2 : 5 + 4 * m.trust });

/** しぐさと、その意味 */
export interface Sign { id: string; seen: string; means: string }
export function signOf(m: Mind, horse: Horse, touch: Touch | null): Sign {
  const { likes, minds } = natureOf(horse.id);
  if (touch && m.irk > 0.3) {
    if (m.pace > hurry(horse) * 0.85) return { id: 'hurry', seen: '耳を後ろへ伏せて、頭を上げた。', means: '手が速すぎるみたい。もっとゆっくり。' };
    if (touch.zone === minds) return { id: 'minds', seen: '耳を伏せて、しっぽを振った。', means: `${ZONE_NAMES[minds]}はさわられたくないみたい。` };
    if (touch.tool === 'brush' && onFace(touch.zone)) return { id: 'hard', seen: '顔をそむけた。', means: 'ブラシは固いみたい。顔は手でなでよう。' };
  }
  if (!touch && m.irk > 0.3) return { id: 'upset', seen: '耳がまだ後ろを向いている。', means: '少し待って、好きそうな所からやり直そう。' };
  if (m.bliss > 0.5) return { id: 'bliss', seen: '目を細めて、くちびるをもぐもぐさせている。', means: `${ZONE_NAMES[likes]}がいちばん好きなんだ。` };
  if (touch && m.ease > 0.62 && m.heed < 0.35) return { id: 'calm', seen: '頭が下がって、耳が横にたれた。', means: 'すっかり安心している。' };
  if (touch) return m.ease > 0.36
    ? { id: 'soft', seen: '耳の片方が、さわった方を向いている。', means: '気持ちよさそう。そのままゆっくり。' }
    : { id: 'wait', seen: 'じっとして、手の動きを確かめている。', means: 'ゆっくり続けて、安心させよう。' };
  if (m.come > 0 && m.heed > 0.5) return m.trust > 0.25
    ? { id: 'come', seen: '耳を立てて、顔を寄せてきた。', means: 'あなたが来てうれしいみたい。' }
    : { id: 'sniff', seen: '耳を立てて、こちらを見ている。', means: 'だれだろう、とたしかめている。' };
  if (m.ease > 0.5) return { id: 'rest', seen: '目を細めて、ゆっくり息をしている。', means: 'くつろいでいる。' };
  if (m.heed > 0.6 && m.alone < 9) return { id: 'more', seen: 'こちらを見ている。', means: 'もうおしまい？と聞いているみたい。' };
  return { id: 'quiet', seen: '静かに立っている。', means: 'さわって、喜ぶ所をさがしてみよう。' };
}

/** まばたき 0..1。間はまちまち */
export function blink(t: number): number {
  const beat = t / 3.7 + 0.35 * Math.sin(t * 0.61);
  const u = (beat - Math.floor(beat)) * 3.7;
  return u < 0.32 ? Math.sin((Math.PI * u) / 0.32) ** 2 : 0;
}

export interface Look extends Carriage {
  /** まぶたの閉じ具合 0..1 */
  lid: number;
  /** さわられた方へ体を預ける（m、右が正） */
  lean: number;
  swish: number;
}
/** 気持ちを姿に直す。camera は、馬から見てこちらのいる向き（右が正のラジアン）、close は顔のそばにいるか */
export function lookOf(m: Mind, camera: number, close: boolean): Look {
  const { t, ease, irk, heed, bliss, trust, side } = m;
  const slow = Math.sin(t * 0.43) * 0.6 + Math.sin(t * 0.27 + 1) * 0.4;
  const near = heed * smooth(0, 0.6, m.come) * mix(0.45, 1, trust) * (1 - irk);
  // 真後ろにいるときは、振り向ききれない
  // 馬の目は横にあるので、正面からではなく、少しななめから片目で見る
  const eye = clamp(camera - 0.5 * Math.sign(camera), -1.1, 1.1) * (Math.abs(camera) > 2.5 ? 0.6 : 1);
  const gaze = mix(0.05 * slow, eye, clamp(heed * (close ? 1 : 0.8) + 0.12 * irk, 0, 1)) + 0.1 * side * bliss;
  // 耳は、ときどき片方だけがぴくりと動く
  const flick = (k: number) => Math.max(0, Math.sin(t * (1.31 + 0.23 * k) + k * 2) - 0.93) * 6 * (1 - irk);
  const ear = (k: number): EarSet => {
    // さわられている側の耳は、そちらを向く
    const mine = m.alone < 0.5 && k === Math.sign(side) ? 1 - bliss : 0;
    const loose = ease * (1 - heed) * (1 - irk);
    return {
      back: 1.45 * irk + 0.42 * mine * (1 - irk) + 0.34 * loose - 0.16 * heed + 0.3 * flick(k),
      out: 0.62 * loose * (0.8 + 0.4 * bliss) + 0.12 * mine - 0.2 * irk,
      turn: 0.55 * loose + 1.1 * mine * (1 - irk) - 0.15 * heed + 0.8 * flick(k),
    };
  };
  const nibble = bliss * (0.5 + 0.5 * Math.sin(t * 7.5)) * (0.6 + 0.4 * Math.sin(t * 1.9));
  return {
    rise: 47 - 17 * ease * (1 - irk) * (1 - 0.5 * heed) + 7 * irk + 5 * heed * (1 - ease) - 15 * near + 1.4 * slow,
    nose: 57 + 5 * ease - 9 * near - 5 * irk - 5 * bliss + 1.2 * Math.sin(t * 0.7),
    yaw: gaze,
    tilt: 0.16 * bliss * (side || 1) + 0.05 * slow * heed,
    ears: [ear(-1), ear(1)],
    upper: clamp(nibble * 1.5 + 0.35 * near * Math.max(0, Math.sin(t * 5)), 0, 1.5),
    lower: clamp(0.9 * ease * (1 - heed) + 0.5 * nibble, 0, 1.2) * (1 - irk),
    lid: clamp(Math.max(blink(t) * (1 - 0.3 * irk), 0.56 * smooth(0.35, 0.95, ease) * (1 - 0.8 * heed) + 0.16 * bliss), 0, 1),
    lean: 0.03 * side * smooth(0.4, 1, ease) * (1 - irk) - 0.028 * side * irk + 0.006 * Math.sin(t * 0.5),
    swish: clamp(irk * 1.2 - 0.2, 0, 1),
  };
}
/** 毛づやの言葉 */
export function shineWord(shine: number): string {
  if (shine < 0.35) return 'ほこりをかぶっている';
  if (shine < 0.6) return 'つやが戻ってきた';
  return shine < 0.88 ? 'つやつやしている' : '夕日に輝いている';
}
