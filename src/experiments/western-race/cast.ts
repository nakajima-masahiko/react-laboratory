/**
 * 相手の馬に乗る騎手の、仮の姿。能力は持たない。
 * 名前のある 6 人の騎手を作る段階で置き換える。
 */
import { build } from './motion/rider';
import type { Build } from './motion/rider';
import type { Look } from './riders';

export interface Extra {
  /** 鞍の敷物の色。画面の印にも同じ色を使う */
  silk: string;
  build: Build;
  look: Look;
}

const woman = (look: Partial<Look>): { build: Build; look: Look } => ({
  build: build(1.66, 0.32),
  look: { skin: '#d8a684', hair: '#5a3520', lips: '#a85f58', iris: '#3f3a2a', shirt: '#e6dcc8', vest: '#5a4636', scarf: '#8a5a2c', trousers: '#5a5348', boots: '#3f281b', hat: '#a88a60', band: '#4a2f20', glove: '#8a6340', wideLegs: false, braid: false, moustache: false, slender: 1, ...look },
});
const man = (look: Partial<Look>): { build: Build; look: Look } => ({
  build: build(1.75, 0.375, 2),
  look: { skin: '#c99a78', hair: '#2a1c14', lips: '#93594c', iris: '#2c2016', shirt: '#7a7f86', vest: '#3a2c24', scarf: '#a3402e', trousers: '#6b5a45', boots: '#2b1c14', hat: '#5b4636', band: '#2a1c14', glove: '#7a5636', wideLegs: false, braid: false, moustache: true, slender: 0, ...look },
});

/** 人が乗る馬の色 */
export const OWN_SILK = '#c23b2c';
/** 馬の id ごとの、相手の騎手 */
export const EXTRAS: Record<string, Extra> = {
  'red-mesa': { silk: OWN_SILK, ...man({}) },
  dusty: { silk: '#e0a030', ...man({ shirt: '#d9cdb4', vest: '#6b4a2c', scarf: '#e0a030', hat: '#c9ac7a' }) },
  starfall: { silk: '#3f78b5', ...woman({ skin: '#8a5a40', hair: '#1a120e', shirt: '#6f93b8', vest: '#2f3b4a', scarf: '#e8d9b4', hat: '#6b4e38' }) },
  'paint-sky': { silk: '#4a9a8c', ...woman({ hair: '#8c4a24', shirt: '#4a9a8c', vest: '#3d2a20', scarf: '#efdcae', hat: '#e2d3b2' }) },
  coyote: { silk: '#8a5aa0', ...man({ skin: '#a87450', shirt: '#8a4a3a', vest: '#2a2320', scarf: '#8a5aa0', hat: '#2f2722' }) },
  midnight: { silk: '#e8e2d4', ...man({ skin: '#6b4430', hair: '#120d0b', shirt: '#e8e2d4', vest: '#2c2f38', scarf: '#2c2f38', hat: '#1f1c1d', moustache: false }) },
  honey: { silk: '#7fa848', ...woman({ hair: '#c79a55', shirt: '#cfd8a8', vest: '#6a7a3c', scarf: '#7fa848', hat: '#b9996c', glove: null }) },
  ironside: { silk: '#d9703a', ...man({ hair: '#8a857e', shirt: '#4a5560', vest: '#7a6a58', scarf: '#d9703a', hat: '#857868' }) },
};
