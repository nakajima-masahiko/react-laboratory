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

const CHOSEN = 'real-tennis:chosen-forms:v1';
/** 種目ごとに、試合で使うと決めたフォーム。消えたフォームの id が残っていても buildSet が標準に戻す */
export type ChosenForms = Partial<Record<StrokeId, string>>;
export function loadChosen(): ChosenForms {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(CHOSEN) ?? '{}');
    if (typeof v !== 'object' || v === null) return {};
    return Object.fromEntries(Object.entries(v).filter(([k, id]) => (STROKES as string[]).includes(k) && typeof id === 'string'));
  } catch {
    return {};
  }
}
export function saveChosen(chosen: ChosenForms): void {
  try {
    localStorage.setItem(CHOSEN, JSON.stringify(chosen));
  } catch {
    // 保存できなくても、この画面を開いている間は使える
  }
}

const PATH = 'real-tennis:show-path';
/** 球の軌道を表示するか。初めは表示する */
export function loadShowPath(): boolean {
  try {
    return localStorage.getItem(PATH) !== '0';
  } catch {
    return true;
  }
}
export function saveShowPath(show: boolean): void {
  try {
    localStorage.setItem(PATH, show ? '1' : '0');
  } catch {
    // 保存できなくても、この画面を開いている間は切り替わる
  }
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
