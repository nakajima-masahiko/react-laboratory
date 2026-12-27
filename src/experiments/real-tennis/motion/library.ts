import type { MotionSet } from '../game/contact';
import { unpackMotion } from './pack';
import type { PackedMotion } from './pack';
import type { StrokeId, StrokeMotion } from './types';

export const STROKE_LABELS: Record<StrokeId, string> = {
  serve: 'サーブ',
  forehand: 'フォアハンド',
  backhand2: '両手バックハンド',
  backhand1: '片手バックハンド',
  slice: 'バックハンドスライス',
  volleyF: 'フォアボレー',
  volleyB: 'バックボレー',
  smash: 'スマッシュ',
};
export const STROKES = Object.keys(STROKE_LABELS) as StrokeId[];

/** 保存されたフォームデータを、種目 → フォームの表にする */
export function toMotionSet(packed: PackedMotion[]): MotionSet {
  const set = Object.fromEntries(packed.map((p) => [p.stroke, unpackMotion(p)])) as Record<string, StrokeMotion>;
  for (const s of STROKES) if (!set[s]) throw new Error(`motion for ${s} is missing`);
  return set as MotionSet;
}
