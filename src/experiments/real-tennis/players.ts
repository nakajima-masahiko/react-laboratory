/** 選べる選手の見た目。能力には影響しない。選んだ内容はこの端末の中だけに保存する */
import type { RivalStyle } from './game/rival';

/** origin = はじめからある手作りの顔。a〜g = faces.bin の並び順 */
export const FACE_IDS = ['origin', 'a', 'b', 'c', 'd', 'e', 'f', 'g'] as const;
export type FaceId = (typeof FACE_IDS)[number];
export const BUILD_IDS = ['standard', 'large', 'slim', 'small'] as const;
export type BuildId = (typeof BUILD_IDS)[number];

export interface Look { face: FaceId; build: BuildId }

/** 体つき。太さは標準に対する倍率、height は背丈の倍率 */
export interface Build { arm: number; leg: number; chest: number; waist: number; hip: number; neck: number; height: number }
export const BUILDS: Record<BuildId, Build> = {
  standard: { height: 1, arm: 1, leg: 1, chest: 1, waist: 1, hip: 1, neck: 1 },
  large: { height: 1.05, arm: 1.2, leg: 1.13, chest: 1.1, waist: 1.12, hip: 1.06, neck: 1.1 },
  slim: { height: 1, arm: 0.84, leg: 0.9, chest: 0.9, waist: 0.86, hip: 0.95, neck: 0.9 },
  small: { height: 0.95, arm: 0.88, leg: 0.96, chest: 0.9, waist: 0.88, hip: 0.98, neck: 0.9 },
};

export interface Features {
  skin: string; hair: string;
  /** 無精ひげの濃さ 0..1 */
  stubble: number;
  style: 'short' | 'crop' | 'tail' | 'bun';
  /** 頭の上の髪の厚み 0..1 */
  bulk: number;
  headband: boolean;
}
export const FEATURES: Record<Exclude<FaceId, 'origin'>, Features> = {
  a: { skin: '#d9a27c', hair: '#4a2f1d', stubble: 0.4, style: 'short', bulk: 0.9, headband: false },
  b: { skin: '#8a5a3f', hair: '#15100e', stubble: 0.5, style: 'crop', bulk: 0.1, headband: true },
  c: { skin: '#d6a47d', hair: '#17120f', stubble: 0.1, style: 'short', bulk: 1, headband: false },
  d: { skin: '#b98058', hair: '#2a1c14', stubble: 0.8, style: 'short', bulk: 0.6, headband: true },
  e: { skin: '#dfae8d', hair: '#8a5a32', stubble: 0, style: 'tail', bulk: 0.4, headband: false },
  f: { skin: '#94634a', hair: '#17110e', stubble: 0, style: 'bun', bulk: 0.2, headband: true },
  g: { skin: '#dcaa84', hair: '#1c1513', stubble: 0, style: 'tail', bulk: 0.4, headband: true },
};

const RIVALS: Record<RivalStyle, { build: BuildId; faces: [FaceId, FaceId] }> = {
  power: { build: 'large', faces: ['d', 'b'] },
  counter: { build: 'small', faces: ['g', 'c'] },
};
/** 相手の見た目。タイプの体格に合わせ、自分と同じ顔は避ける */
export function rivalLook(style: RivalStyle, mine: FaceId): Look {
  const { build, faces } = RIVALS[style];
  return { build, face: faces[0] === mine ? faces[1] : faces[0] };
}

const KEY = 'real-tennis:player:v1';
const DEFAULT: Look = { face: 'origin', build: 'standard' };
export function loadLook(): Look {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Look> | null;
    return {
      face: FACE_IDS.find((f) => f === v?.face) ?? DEFAULT.face,
      build: BUILD_IDS.find((b) => b === v?.build) ?? DEFAULT.build,
    };
  } catch {
    return DEFAULT;
  }
}
export function saveLook(look: Look): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(look));
  } catch {
    // 保存できなくても、この画面を開いている間は使える
  }
}
