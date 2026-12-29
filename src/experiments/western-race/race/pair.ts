/**
 * 騎手と馬の組。48 通りを個別に書かず、騎手の技術と馬の特性から能力と相性を計算する。
 * 人が乗る組も、相手の組も、同じ計算を通る。
 */
import { clamp } from '../motion/vec';
import { HORSES } from './horses';
import type { Horse } from './horses';
import { JOCKEYS, LOCALS } from './jockeys';
import type { Jockey, JockeyId, Skill } from './jockeys';

export interface Pair { jockey: Jockey; horse: Horse }

/** 馬の気性に、騎手のなだめる腕が足りない分。0 以下なら落ち着く */
const pull = (horse: Horse, skill: Skill): number => horse.marks[3] - skill.calm;

/** 騎手が乗ったときの馬の能力。ふつうの腕（すべて 3）で落ち着いて走る馬なら、元のまま */
export function mounted(horse: Horse, s: Skill): Horse {
  const worry = Math.max(0, pull(horse, s));
  const calm = s.calm - 3;
  return {
    ...horse,
    answer: horse.answer * (1 + 0.035 * (s.push - 3)),
    thirst: horse.thirst * (1 + 0.05 * worry) * (1 - 0.016 * (s.pace - 3)),
    temper: Math.max(0.1, horse.temper - 0.25 * calm),
    settle: horse.settle * (1 + 0.08 * calm),
    launch: 1 + 0.04 * (s.start - 3),
    turn: 1 + 0.12 * (s.steer - 3),
    slip: 1 - 0.3 * (s.soil - 3),
    flinch: 0.07 * (5 - s.gap),
    shy: 0.12 * (3 - s.crowd),
    surge: 0.12 * (s.close - 3),
  };
}

/** 調整の仕上がり 0..1 の分だけ、少し疲れにくく、追われたときの反応がよくなる。0 なら元のまま */
export const tuned = (horse: Horse, form: number): Horse => (form <= 0 ? horse : { ...horse, thirst: horse.thirst * (1 - 0.05 * form), answer: horse.answer * (1 + 0.02 * form) });

const find = <T extends { id: string }>(all: readonly T[], id: string): T => {
  const hit = all.find((a) => a.id === id);
  if (!hit) throw new Error(`一覧にない: ${id}`);
  return hit;
};
export const pairOf = (jockey: JockeyId, horse: string): Pair => ({ jockey: find([...JOCKEYS, ...LOCALS], jockey), horse: find(HORSES, horse) });
export const FIRST_PAIR: Pair = pairOf('clara', 'red-mesa');

/** 馬の様子。0 がいちばん落ち着き、3 がいちばん荒い */
export type Mood = 0 | 1 | 2 | 3;
export const moodOf = ({ jockey, horse }: Pair): Mood => (clamp(pull(horse, jockey.skill) + 1, 0, 3)) as Mood;
const MOODS: Record<Mood, string> = { 0: 'すっかり落ち着いている', 1: '落ち着いている', 2: '少しかかり気味', 3: 'かかり気味で、首を振っている' };

/** 選ぶ画面で見せる、組の様子。数字は出さない */
export function describe(pair: Pair): { mood: string; note: string } {
  const { skill: s } = pair.jockey;
  const [speed, burst, stamina, temper] = pair.horse.marks;
  const mood = moodOf(pair);
  const good = s.calm >= 5 && temper >= 4 ? 'ほかの騎手なら暴れる馬が、おとなしく従う。'
    : s.start >= 4 && burst >= 4 ? '号砲と同時に、前へ飛び出せる。'
    : s.close >= 4 && (stamina >= 4 || speed >= 5) ? '脚をためれば、大通りで鋭く伸びる。'
    : s.pace >= 4 && stamina >= 4 ? '長く脚を使い、速さを保てる。'
    : s.soil >= 4 ? '荒れた路面でも、足取りが乱れない。'
    : s.gap >= 4 ? '馬群の中でも、ひるまず進む。'
    : s.steer >= 4 ? '手綱に合わせて、すっと向きを変える。'
    : s.start >= 4 ? '馬の出足は並でも、騎手がうまく出す。'
    : s.close >= 4 ? '最後のひと伸びは、騎手が引き出す。'
    : '息を合わせて、すなおに走る。';
  const care = mood === 3 ? '体力を失いやすいので、早めに抑えたい。'
    : s.pace <= 2 && stamina <= 2 ? '体力が切れやすいので、追いすぎに注意。'
    : s.start <= 2 && burst <= 3 ? '出足は遅いので、前半はあわてずに。'
    : s.crowd <= 1 ? '序盤は馬群の外を走りたい。'
    : s.steer <= 1 ? '進路は早めに決めたい。'
    : s.push <= 2 && burst <= 3 ? '伸びはゆっくりなので、早めに追い始めたい。'
    : stamina <= 2 ? '途中で息を入れたい。'
    : '';
  return { mood: MOODS[mood], note: good + care };
}
