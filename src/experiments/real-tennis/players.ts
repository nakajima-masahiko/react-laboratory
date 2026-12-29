/** 選べる選手の見た目。能力には影響しない。選んだ内容はこの端末の中だけに保存する */
import type { RivalStyle } from './game/rival';

/** origin = はじめからある手作りの顔。a〜k = faces.bin の並び順 */
export const FACE_IDS = ['origin', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k'] as const;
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

export type HairStyle = 'swept' | 'straight' | 'curly' | 'afro' | 'buzz' | 'bald' | 'tail' | 'bun' | 'puff' | 'bob' | 'long';
export interface Features {
  skin: string; hair: string; iris: string;
  style: HairStyle;
  /** 額の生え際を上げ下げする量 (m)。正 = 額が広い、負 = 前髪 */
  hairline: number;
  /** 無精ひげの濃さ 0..1 */
  stubble: number;
  beard: 'none' | 'mustache' | 'goatee' | 'full';
  /** 眉の太さの倍率 */
  brow: number;
  headband: boolean;
}
export const FEATURES: Record<Exclude<FaceId, 'origin'>, Features> = {
  a: { skin: '#e6b594', hair: '#c79a55', iris: '#5b86a8', style: 'swept', hairline: 0, stubble: 0.15, beard: 'none', brow: 1.05, headband: false },
  b: { skin: '#6b4330', hair: '#14100e', iris: '#2c1a11', style: 'afro', hairline: 0, stubble: 0.3, beard: 'goatee', brow: 1.2, headband: true },
  c: { skin: '#dcab84', hair: '#14110f', iris: '#33211a', style: 'straight', hairline: -0.014, stubble: 0, beard: 'none', brow: 1, headband: false },
  d: { skin: '#c08a62', hair: '#1d1411', iris: '#4a2f1c', style: 'swept', hairline: 0.004, stubble: 0.5, beard: 'full', brow: 1.5, headband: false },
  e: { skin: '#efc3a6', hair: '#a8481f', iris: '#5f8a5c', style: 'tail', hairline: 0, stubble: 0, beard: 'none', brow: 0.75, headband: false },
  f: { skin: '#81523a', hair: '#17110e', iris: '#2f1c13', style: 'puff', hairline: 0, stubble: 0, beard: 'none', brow: 0.9, headband: true },
  g: { skin: '#e3b48f', hair: '#1a1413', iris: '#33211a', style: 'bob', hairline: -0.012, stubble: 0, beard: 'none', brow: 0.8, headband: false },
  h: { skin: '#c9946c', hair: '#3a2217', iris: '#6b4a26', style: 'long', hairline: 0, stubble: 0, beard: 'none', brow: 1, headband: true },
  i: { skin: '#dba386', hair: '#a9a6a1', iris: '#7391a3', style: 'swept', hairline: 0.011, stubble: 0.1, beard: 'mustache', brow: 1.2, headband: false },
  j: { skin: '#503022', hair: '#100d0c', iris: '#23150e', style: 'bald', hairline: 0, stubble: 0.5, beard: 'none', brow: 1.1, headband: false },
  k: { skin: '#a06f4c', hair: '#120e0d', iris: '#38220f', style: 'curly', hairline: 0, stubble: 0.7, beard: 'none', brow: 1.4, headband: false },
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
