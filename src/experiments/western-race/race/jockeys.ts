/**
 * 騎手の腕前。名前も数値も仮。描画には依存しない（姿は riders.ts）。
 * 能力は、性別や出自ではなく、経歴と技術で決める。
 */

/** 腕前 1〜5。3 がふつう */
export interface Skill {
  /** 折り合い。気の荒い馬をなだめる */
  calm: number;
  /** 追う力。拍に合わせたときの伸び */
  push: number;
  /** スタートの出足 */
  start: number;
  /** ペース配分。体力の減りにくさ */
  pace: number;
  /** 進路変更の速さ */
  steer: number;
  /** 馬に挟まれても、ひるまない */
  gap: number;
  /** 序盤の馬群での落ち着き */
  crowd: number;
  /** 路面を読む。砂とぬかるみで損をしない */
  soil: number;
  /** 終盤の追い込み */
  close: number;
}
export const PLAIN: Skill = { calm: 3, push: 3, start: 3, pace: 3, steer: 3, gap: 3, crowd: 3, soil: 3, close: 3 };

export type JockeyId = 'clara' | 'ruth' | 'belle' | 'elijah' | 'mateo' | 'sam' | 'local-a' | 'local-b';
export interface Jockey {
  id: JockeyId;
  name: string;
  /** 経歴 */
  past: string;
  strong: string;
  weak: string;
  skill: Skill;
}

/** 選べる 6 人 */
export const JOCKEYS: readonly Jockey[] = [
  { id: 'clara', name: 'クララ', past: '牧場主の娘', strong: '気の荒い馬をなだめる', weak: '追う力は控えめ', skill: { ...PLAIN, calm: 5, push: 2 } },
  { id: 'ruth', name: 'ルース', past: '流れ者のカウボーイ', strong: '砂とぬかるみに強い', weak: 'スタートが遅め', skill: { ...PLAIN, soil: 5, start: 2 } },
  { id: 'belle', name: 'ベル', past: '曲乗りの花形', strong: '狭い隙間でもひるまない', weak: '体力の配分が荒い', skill: { ...PLAIN, gap: 5, crowd: 5, steer: 4, pace: 2 } },
  { id: 'elijah', name: 'イライジャ', past: '元競走騎手', strong: '終盤の追い込み', weak: '混み合う序盤が苦手', skill: { ...PLAIN, close: 5, crowd: 1 } },
  { id: 'mateo', name: 'マテオ', past: '牧童（バケーロ）', strong: '進路変更が速く、消耗が少ない', weak: '最後の伸びは並', skill: { ...PLAIN, calm: 4, steer: 5, pace: 4, close: 2 } },
  { id: 'sam', name: 'サム', past: '元・早馬便の乗り手', strong: 'スタートとペース維持', weak: '細かい進路変更が苦手', skill: { ...PLAIN, start: 5, pace: 4, steer: 1 } },
];
/** 6 人では 8 頭に足りないので、残りの馬に乗る。腕前はどれもふつう */
export const LOCALS: readonly Jockey[] = [
  { id: 'local-a', name: '町の若者', past: '地元の乗り手', strong: '', weak: '', skill: PLAIN },
  { id: 'local-b', name: '町の娘', past: '地元の乗り手', strong: '', weak: '', skill: PLAIN },
];
