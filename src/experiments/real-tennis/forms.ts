/** 使えるフォームの一覧と、種目ごとの選択。取り込んだフォームはこの端末の中だけに保存する */
import expertData from './motion/expert-motions.json';
import { STROKES, toMotionSet } from './motion/library';
import { packMotion, unpackMotion } from './motion/pack';
import type { PackedMotion } from './motion/pack';
import type { StrokeId, StrokeMotion } from './motion/types';
import type { MotionSet } from './game/contact';

export const EXPERT: MotionSet = toMotionSet(expertData as PackedMotion[]);

export interface FormEntry {
  motion: StrokeMotion;
  name: string;
  source: 'expert' | 'custom';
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

export const expertForms = (): FormEntry[] =>
  STROKES.map((s) => ({ motion: EXPERT[s], name: '上級者の標準フォーム', source: 'expert' }));

/** 種目ごとに選んだフォームの組。選んでいない種目は標準フォーム */
export function buildSet(chosen: Partial<Record<StrokeId, string>>, forms: FormEntry[]): MotionSet {
  return Object.fromEntries(
    STROKES.map((s) => [s, forms.find((f) => f.motion.stroke === s && f.motion.id === chosen[s])?.motion ?? EXPERT[s]]),
  ) as MotionSet;
}
