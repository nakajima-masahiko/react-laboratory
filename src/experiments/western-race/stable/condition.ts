/**
 * 馬の体調と、レースまでの数日の調整。描画にも DOM にも依存しない。
 *
 * 体調は「元気」と「体つき」の 2 つで、どちらも 0 がちょうどよい。画面には数字を出さず、
 * 目・耳・毛づや・歩き方に表す。言葉と馬の姿は、同じ値から決める。
 */
import type { EarSet } from '../motion/horse';
import { clamp, mix, smooth } from '../motion/vec';
import type { Horse } from '../race/horses';
import { blink } from './mind';
import type { Look } from './mind';

/** spirit は疲れ -1 から元気の余り 1、flesh はやせすぎ -1 から太りすぎ 1 */
export interface Shape { spirit: number; flesh: number }
/** day は済ませた日数。DAYS になったらレースの日 */
export interface Camp extends Shape { day: number }
export const DAYS = 3;

export type Work = 'rest' | 'light' | 'hard';
export type Feed = 'hay' | 'mixed' | 'oats';
export const WORKS: readonly [Work, string][] = [['rest', '休ませる'], ['light', '軽い運動'], ['hard', '強い運動']];
export const FEEDS: readonly [Feed, string][] = [['hay', '干し草だけ'], ['mixed', 'いつもの量'], ['oats', '麦を多め']];

/** 運動はおもに元気を、飼い葉はおもに体つきを動かす */
const BY_WORK: Record<Work, Shape> = { rest: { spirit: 0.32, flesh: 0.08 }, light: { spirit: -0.12, flesh: -0.04 }, hard: { spirit: -0.46, flesh: -0.14 } };
const BY_FEED: Record<Feed, Shape> = { hay: { spirit: -0.06, flesh: -0.3 }, mixed: { spirit: 0, flesh: 0 }, oats: { spirit: 0.12, flesh: 0.34 } };

/** 1 日を過ごす。気の荒い馬は休むと元気が余りやすく、持久力のある馬は疲れにくい */
export function spend<T extends Shape>(shape: T, work: Work, feed: Feed, { marks }: Horse): T {
  const own = work === 'rest' ? 1 + 0.08 * (marks[3] - 3) : 1 - 0.06 * (marks[2] - 3);
  return {
    ...shape,
    spirit: clamp(shape.spirit + BY_WORK[work].spirit * own + BY_FEED[feed].spirit, -1, 1),
    flesh: clamp(shape.flesh + BY_WORK[work].flesh + BY_FEED[feed].flesh, -1, 1),
  };
}

/** 調整の始まりの体調。どちらかが、見て分かるほど外れている。r は 0..1 の乱数 */
const STARTS: readonly Shape[] = [
  { spirit: -0.6, flesh: 0 }, { spirit: 0.65, flesh: 0 }, { spirit: 0, flesh: -0.6 }, { spirit: 0, flesh: 0.65 },
  { spirit: -0.55, flesh: -0.5 }, { spirit: 0.55, flesh: 0.55 }, { spirit: 0.55, flesh: -0.5 }, { spirit: -0.55, flesh: 0.5 },
];
export function arrive(r: () => number): Camp {
  const { spirit, flesh } = STARTS[Math.min(STARTS.length - 1, Math.floor(r() * STARTS.length))];
  const near = (v: number) => v + (r() - 0.5) * 0.2;
  return { spirit: near(spirit), flesh: near(flesh), day: 0 };
}

/** 仕上がり 0..1 */
export const polish = ({ spirit, flesh }: Shape): number => smooth(0.68, 0.18, Math.hypot(spirit, flesh));
/** レースに効く仕上がり。調整を終えていなければ 0 で、いつもどおりに走る */
export const formOf = (camp: Camp | null): number => (camp && camp.day >= DAYS ? polish(camp) : 0);

/** 見て分かる度合い。0 はちょうどよく、1 は少し、2 ははっきり */
const grade = (v: number): 0 | 1 | 2 => (Math.abs(v) < 0.22 ? 0 : Math.abs(v) < 0.5 ? 1 : 2);
const pick = (v: number, low: [string, string], good: string, high: [string, string]): string => {
  const g = grade(v);
  return g === 0 ? good : (v < 0 ? low : high)[g - 1];
};
export interface Signs { eyes: string; ears: string; coat: string; walk: string }
export function signsOf({ spirit, flesh }: Shape): Signs {
  return {
    eyes: pick(spirit, ['少しぼんやりしている', 'まぶたが重く、力がない'], '澄んで、よく光っている', ['よく動き、落ち着かない', '見開いて、あちこちを見る']),
    ears: pick(spirit, ['動きがにぶい', '力なく横にたれている'], '前を向いて、静かに立っている', ['ときどき、くるくる動く', 'せわしなく動き続ける']),
    coat: pick(flesh, ['つやがうすく、少し細い', 'つやがなく、あばらが浮く'], 'つやがあり、腹が引きしまる', ['お腹に少し丸みがある', 'お腹が重そうに丸い']),
    walk: pick(spirit, ['歩みが少しゆっくり', '頭を下げ、足取りが重い'], '首でゆったり拍を取り、軽い', ['足取りが少し急いでいる', '首を高くして、急ぎ足になる']),
  };
}

/** 1 日を過ごした後の、昨日との違い */
export function changeOf(before: Shape, after: Shape): string {
  const [s, f] = [after.spirit - before.spirit, after.flesh - before.flesh];
  const spirit = s > 0.2 ? '昨日より元気が出た。' : s < -0.2 ? '昨日より落ち着いた。' : '';
  const flesh = f > 0.2 ? '体に厚みが出てきた。' : f < -0.2 ? 'お腹がすっきりしてきた。' : '';
  return spirit + flesh || '昨日とあまり変わらない。';
}

/** レースの日の仕上がり。何が残ったかも伝え、次の調整に生かせるようにする */
export function verdictOf(shape: Shape): { title: string; note: string } {
  const p = polish(shape);
  const { spirit, flesh } = shape;
  const left = Math.abs(spirit) >= Math.abs(flesh)
    ? (spirit < 0 ? '疲れが残った。もっと休ませてもよかった。' : '元気が余った。もう少し運動させてもよかった。')
    : (flesh < 0 ? '体が少し細い。麦を多めにしてもよかった。' : '体が少し重い。干し草だけの日があってもよかった。');
  if (p > 0.85) return { title: '最高の仕上がり', note: '目も毛も輝いている。最後まで脚が持ちそうだ。' };
  if (p > 0.35) return { title: 'よい仕上がり', note: left };
  return { title: '本調子の一歩手前', note: `${left}走りは、いつもどおり。` };
}

/** 歩かせたときの速さ（毎秒 m）。どの体調でも常歩のまま */
export const walkSpeed = ({ spirit }: Shape): number => 1.65 + 0.45 * spirit;

/** 離れて見守るときの馬の姿。さわられていないので、体調だけが表れる */
export function bearing({ spirit }: Shape, t: number): Look {
  const [weary, fizzy] = [smooth(0.12, 0.75, -spirit), smooth(0.12, 0.75, spirit)];
  const well = 1 - Math.max(weary, fizzy);
  // 元気が余ると、首を振り向けては戻す
  const glance = Math.sin(t * 0.9) > 0.35 ? 1 : Math.sin(t * 0.9) < -0.45 ? -0.8 : 0;
  const ear = (k: number): EarSet => {
    const busy = fizzy * (0.5 + 0.5 * Math.sin(t * 3.4 + k * 1.9));
    const flick = Math.max(0, Math.sin(t * (1.31 + 0.23 * k) + k * 2) - 0.93) * 6 * well;
    return { back: 0.42 * weary + 0.75 * busy - 0.14 * well + 0.3 * flick, out: 0.72 * weary, turn: 0.5 * weary + 1.2 * busy + 0.8 * flick };
  };
  return {
    rise: 46 - 17 * weary + 8 * fizzy + 1.2 * Math.sin(t * 0.43),
    nose: 57 + 3 * weary - 6 * fizzy + 1.2 * Math.sin(t * 0.7),
    yaw: 0.05 * Math.sin(t * 0.4) + 0.42 * fizzy * glance,
    tilt: 0,
    ears: [ear(-1), ear(1)],
    upper: 0,
    lower: 0.85 * weary,
    lid: clamp(Math.max(blink(t) * mix(1, 0.7, fizzy), 0.52 * weary), 0, 1),
    lean: 0.012 * weary * Math.sin(t * 0.35),
    swish: 0.45 * fizzy * (Math.sin(t * 0.7) > 0.2 ? 1 : 0),
  };
}
