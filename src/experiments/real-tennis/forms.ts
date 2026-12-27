/** 使えるフォームの一覧と、種目ごとの選択。取り込んだフォームはこの端末の中だけに保存する */
import { STROKES, handmadeSet } from './motion/library';
import { packMotion, unpackMotion } from './motion/pack';
import type { PackedMotion } from './motion/pack';
import type { StrokeId, StrokeMotion } from './motion/types';
import type { MotionSet } from './game/contact';

export const STANDARD: MotionSet = handmadeSet();

export interface FormEntry {
  motion: StrokeMotion;
  name: string;
  source: 'standard' | 'custom';
}

const KEY = 'real-tennis:custom-forms:v1';

interface Stored { name: string; motion: PackedMotion }

function read(): Stored[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? (v as Stored[]) : [];
  } catch {
    return [];
  }
}

export function loadCustomForms(): FormEntry[] {
  return read().flatMap(({ name, motion }) => {
    try {
      return [{ name, motion: unpackMotion(motion), source: 'custom' as const }];
    } catch {
      return [];
    }
  });
}

/** 保存できたかどうかを返す（容量不足やプライベートモードでは失敗する） */
export function saveCustomForms(list: FormEntry[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.map((f) => ({ name: f.name, motion: packMotion(f.motion) }))));
    return true;
  } catch {
    return false;
  }
}

export const standardForms = (): FormEntry[] =>
  STROKES.map((s) => ({ motion: STANDARD[s], name: '標準フォーム（手作り）', source: 'standard' }));

/** 種目ごとに選んだフォームの組。選んでいない種目は標準フォーム */
export function buildSet(chosen: Partial<Record<StrokeId, string>>, forms: FormEntry[]): MotionSet {
  return Object.fromEntries(
    STROKES.map((s) => [s, forms.find((f) => f.motion.stroke === s && f.motion.id === chosen[s])?.motion ?? STANDARD[s]]),
  ) as MotionSet;
}

const LEARNED = 'real-tennis:learned';
/** その操作（タップだけ / ためて打ち分け）で一度でも遊び始めたか。最初の画面で「遊び方を体験」を目立たせるかどうかに使う */
const learnedKey = (skill: boolean) => (skill ? `${LEARNED}:skill` : LEARNED);
export function loadLearned(skill: boolean): boolean {
  try {
    return localStorage.getItem(learnedKey(skill)) === '1';
  } catch {
    return false;
  }
}
export function saveLearned(skill: boolean): void {
  try {
    localStorage.setItem(learnedKey(skill), '1');
  } catch {
    // 保存できなくても遊べる
  }
}
