/** ふり返りの結果を、次の走りで試せる言葉にする */
import type { Lever, Review } from '../race/review';
import { WORTH } from '../race/review';
import { LENGTH } from '../race/course';

export interface Lesson {
  lever: Lever;
  title: string;
  /** 今回どうだったか */
  what: string;
  /** 次にどうするか */
  how: string;
  /** 次のレースの間、画面に出す目標 */
  goal: string;
  /** 図で光らせる範囲（m） */
  focus: [number, number];
}
/** 次のレースに持ち越す目標 */
export interface Aim { lever: Lever; goal: string; gain: number }
export interface Mark { lever: Lever; name: string; fact: string; gain: number; grade: 'good' | 'near' | 'fix' }

/** 「気合い」で得をする目安。race.ts の数値で、残り 200m の体力を変えて走らせて決めた */
export const SPUR_STAMINA = 50;
const RICH = `残り 200m で体力 ${SPUR_STAMINA} 以上`;

export const secs = (t: number): string => t.toFixed(1);
const tens = (t: number): string => t.toFixed(2);
const five = (n: number): number => Math.round(n / 5) * 5;

const beatLesson = (r: Review): Omit<Lesson, 'lever' | 'focus'> => {
  const { hasty, early, late } = r.taps;
  if (hasty > r.dots.length * 0.25) return {
    title: '「追う」は、輪 1 つに 1 回だけ',
    what: `同じ輪に続けて押した分が ${hasty} 回ありました。馬は伸びず、体力だけが減ります。`,
    how: '輪がボタンの縁に重なる瞬間に 1 回だけ押し、次の輪が来るまで待ちましょう。',
    goal: '輪 1 つに「追う」は 1 回だけ',
  };
  if (Math.abs(r.lean) < 0.05) return {
    title: '「追う」を輪にそろえる',
    what: `早すぎが ${early} 回、遅すぎが ${late} 回と、押す瞬間がばらつきました。`,
    how: '輪がボタンの縁に重なる瞬間だけをねらいます。迷った輪は見送ってかまいません。',
    goal: '輪が縁に重なる瞬間に「追う」',
  };
  const soon = r.lean < 0;
  return {
    title: soon ? '「追う」を、もうひと呼吸待って押す' : '「追う」を、ほんの少し早く押す',
    what: `平均 ${tens(Math.abs(r.lean))} 秒${soon ? '早く' : '遅く'}押していて、「${soon ? '早い' : '遅い'}」が ${soon ? early : late} 回ありました。外れると伸びが小さく、体力も余分に減ります。`,
    how: soon ? '輪が縮みきって、ボタンの縁にぴったり重なるまで待ちましょう。' : '輪が縁に重なってからでは遅れます。重なる直前に指を動かし始めましょう。',
    goal: soon ? '輪が縁に重なるまで待って「追う」' : '輪が重なる直前に指を動かす',
  };
};

const paceLesson = (r: Review): Omit<Lesson, 'lever'> => {
  const [wild, ranch, gate, street] = r.zones;
  const early = { own: wild.own + ranch.own, model: wild.model + ranch.model };
  const late = { own: gate.own + street.own, model: gate.model + street.model };
  const [first, last]: [number, number][] = [[0, ranch.to], [gate.from, LENGTH]];
  const save = `町の入口で体力 ${five(r.atGate.model)} くらい`;
  if (r.pace === 'idle') return {
    title: '「追う」をもっと使う', focus: last,
    what: `追ったのは ${r.dots.length} 回で、体力が ${Math.round(r.leftover)} 残ったままゴールしました。`,
    how: '光の輪がボタンの縁に重なる瞬間に「追う」を押すと伸びます。牧場までは輪 3 つに 2 回、大通りでは毎回が目安です。',
    goal: '輪に合わせて「追う」。大通りでは毎回',
  };
  if (r.pace === 'burnt') return {
    title: '前半の「追う」を減らし、脚をためる', focus: first,
    what: `牧場までに ${early.own} 回追いました（手本は ${early.model} 回）。${r.spentAt !== null && r.spentAt < LENGTH - 30 ? `残り ${Math.round(LENGTH - r.spentAt)}m で体力が尽き、勝負どころで伸びませんでした。` : `町の入口で、体力が ${Math.round(r.atGate.own)} まで減っていました。`}`,
    how: '牧場までは、輪 3 つのうち 1 つを見送って休みましょう。町の入口からは、輪のたびに毎回「追う」。',
    goal: `${save}残す`,
  };
  const short = early.model - early.own > late.model - late.own;
  if (r.pace === 'left') {
    const held = r.reins.reduce((sum, [a, b]) => sum + b - a, 0);
    return {
      title: short ? '前半から、体力を少しずつ使う' : '大通りで、体力を使い切る', focus: short ? first : last,
      what: `体力が ${Math.round(r.leftover)} 残ったままゴールしました。${held > 80 ? `「抑える」で ${Math.round(held)}m 走っています。` : short ? `牧場までに追ったのは ${early.own} 回（手本は ${early.model} 回）です。` : `町の入口から追ったのは ${late.own} 回（手本は ${late.model} 回）です。`}`,
      how: short ? `荒野と牧場でも、輪 3 つに 2 回は「追う」。${save}になる使い方が目安です。` : '町の入口を過ぎたら、輪のたびに毎回「追う」。ゴールで体力が 0 になるのが理想です。',
      goal: short ? '牧場まで、輪 3 つに 2 回「追う」' : '大通りでは、輪のたびに毎回「追う」',
    };
  }
  const worst = [...r.zones].sort((a, b) => Math.abs(b.own - b.model) - Math.abs(a.own - a.model))[0];
  const over = worst.own > worst.model;
  return {
    title: `${worst.name}の「追う」を${over ? '減らす' : '増やす'}`, focus: [worst.from, worst.to],
    what: `${worst.name}で追ったのは ${worst.own} 回、手本は ${worst.model} 回です。${r.spurs.at.some((x) => x < gate.from) ? '「気合い」も、早くに使って体力を減らしています。' : ''}`,
    how: `${over ? '伸びが残っている間は、輪を見送って休みましょう。' : '輪を見送りすぎています。あと少し押しましょう。'}${save}が目安です。`,
    goal: `${worst.name}で「追う」を${over ? '控えめに' : '多めに'}`,
  };
};

const spurLesson = (r: Review): Omit<Lesson, 'lever' | 'focus'> => {
  const { at, best } = r.spurs;
  return at.length < best ? {
    title: '余った体力で「気合い」を使う',
    what: `体力が ${Math.round(r.leftover)} 残っていて、「気合い」は ${at.length} 回だけでした。`,
    how: `${RICH}なら、「気合い」を続けて使うと速くなります。`,
    goal: `${RICH}なら「気合い」`,
  } : {
    title: at.length > best ? '「気合い」は、体力が余ったときだけ' : '「気合い」は、大通りまで取っておく',
    what: `「気合い」を ${at.length} 回使いました。1 回ごとに体力が 5 減るので、余りがないと最後に脚が止まります。`,
    how: `目安は、${RICH}のときです。足りなければ「追う」だけで走る方が速くなります。`,
    goal: `「気合い」は、${RICH}のときだけ`,
  };
};

const laneLesson = ({ lane }: Review): Omit<Lesson, 'lever' | 'focus'> => ({
  soil: {
    title: '砂とぬかるみをよける',
    what: `砂とぬかるみの上を、合わせて ${secs(lane.slow)} 秒走りました。遅くなり、体力も余分に減ります。`,
    how: 'スタート前の地図で、明るい色の砂と灰色のぬかるみの場所を見て、早めに左右へずらしましょう。',
    goal: '砂とぬかるみを早めによける',
  },
  jam: {
    title: '前がふさがる前に、横へ出る',
    what: `前の馬につかえた間が ${secs(lane.blocked)} 秒ありました。追っても伸びず、馬もいら立ちます。`,
    how: '大きな矢印が出たら、その側へすぐ「進路」をずらしましょう。町の入口は狭いので、その前に抜けるのがこつです。',
    goal: '前がつまったら、矢印の側へすぐ出る',
  },
  edge: {
    title: '道の端に寄りすぎない',
    what: `柵のすぐ近くを ${secs(lane.edge)} 秒走りました。馬が柵をよけるのに体力を使います。`,
    how: lane.edge > 12 ? '「進路」を押し続けず、柵が近づいたら反対へ少し戻しましょう。' : '町の入口で道が狭くなります。その前に、道の中ほどへ寄っておきましょう。',
    goal: lane.edge > 12 ? '柵から離れて走る' : '町の入口の前に、道の中ほどへ',
  },
})[lane.fault];

/** 次に直すこと。いちばん時計が縮むものを 1 つだけ */
export function lessonOf(r: Review): Lesson | null {
  const whole: [number, number] = [0, LENGTH];
  switch (r.top) {
    case 'beat': return { lever: 'beat', focus: whole, ...beatLesson(r) };
    case 'pace': return { lever: 'pace', ...paceLesson(r) };
    case 'spur': return { lever: 'spur', focus: [r.zones[3].from, LENGTH], ...spurLesson(r) };
    case 'lane': return { lever: 'lane', focus: r.lane.fault === 'edge' && r.lane.edge <= 12 ? [r.zones[2].from, r.zones[2].to] : whole, ...laneLesson(r) };
    default: return null;
  }
}

/** 操作ごとの採点 */
export function marksOf(r: Review): Mark[] {
  const { taps, dots, lane, spurs } = r;
  const hit = taps.just + taps.good;
  const facts: Record<Lever, [string, string]> = {
    beat: ['「追う」の押しどき', dots.length === 0 ? '一度も押していません' : `${dots.length} 回のうち ${hit} 回が合った（早い ${taps.early}・遅い ${taps.late}・連打 ${taps.hasty}）`],
    pace: ['「追う」の配分', `町の入口で体力 ${Math.round(r.atGate.own)}（手本 ${Math.round(r.atGate.model)}）、ゴールで ${Math.round(r.leftover)}`],
    spur: ['「気合い」', spurs.at.length === 0 ? '使わなかった' : `残り ${spurs.at.map((x) => Math.round(LENGTH - x)).join('・')}m で使った`],
    lane: ['「進路」', [lane.slow && `砂とぬかるみ ${secs(lane.slow)} 秒`, lane.blocked && `前がつかえた ${secs(lane.blocked)} 秒`, lane.edge && `道の端 ${secs(lane.edge)} 秒`].filter(Boolean).join('、') || 'むだなく走れた'],
  };
  return (['beat', 'pace', 'spur', 'lane'] as const).map((lever) => {
    const gain = r.gain[lever];
    // 押していないのに「よい」とは言わない
    const none = lever === 'beat' && dots.length === 0;
    return { lever, name: facts[lever][0], fact: facts[lever][1], gain, grade: none ? 'fix' : gain < WORTH ? 'good' : gain < 0.7 ? 'near' : 'fix' };
  });
}

/** 前のレースの目標が、できたかどうか */
export function followUp(before: Aim, now: Review): string {
  const gain = now.gain[before.lever];
  if (gain < WORTH || gain < before.gain * 0.35) return 'できました！';
  return gain < before.gain - 0.1 ? 'よくなっています。あと少し' : 'もう一度ねらいましょう';
}
