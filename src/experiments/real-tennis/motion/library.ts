import type { MotionSet } from '../game/contact';
import { handmadeMotion } from './handmade';
import type { StrokeId } from './types';

export const STROKE_LABELS: Record<StrokeId, string> = {
  serve: 'サーブ',
  forehand: 'フォアハンド',
  backhand2: '両手バックハンド',
  backhand1: '片手バックハンド',
  sliceF: 'フォアハンドスライス',
  dropF: 'フォアハンドドロップ',
  slice: 'バックハンドスライス',
  volleyF: 'フォアボレー',
  volleyB: 'バックボレー',
  smash: 'スマッシュ',
};
export const STROKES = Object.keys(STROKE_LABELS) as StrokeId[];

/** 標準のフォーム。すべて手作り */
export const handmadeSet = (): MotionSet =>
  Object.fromEntries(STROKES.map((s) => [s, handmadeMotion(s)])) as MotionSet;
