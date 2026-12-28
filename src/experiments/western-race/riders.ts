/** 騎手の一覧。名前は仮。体格と衣装だけが違い、動きの仕組みは共通 */
import { build } from './motion/rider';
import type { Build } from './motion/rider';

export interface Look {
  skin: string; hair: string; lips: string; iris: string;
  shirt: string; vest: string; scarf: string; trousers: string; boots: string; hat: string; band: string; glove: string | null;
  /** すその広い乗馬ズボン */
  wideLegs: boolean;
  braid: boolean;
  moustache: boolean;
  /** 顔の骨格の細さ 0..1 */
  slender: number;
}
export interface Rider { id: 'clara' | 'elijah'; name: string; note: string; build: Build; look: Look }

export const RIDERS: readonly Rider[] = [
  {
    id: 'clara', name: 'クララ', note: '牧場主の娘', build: build(1.65, 0.315),
    look: {
      skin: '#d8a684', hair: '#6b3a1f', lips: '#b0605a', iris: '#4b6b57', shirt: '#eadfca', vest: '#7a3f2a', scarf: '#b3362c',
      trousers: '#4c5a4a', boots: '#4a2c1c', hat: '#b9996c', band: '#5a3522', glove: null, wideLegs: true, braid: true, moustache: false, slender: 1,
    },
  },
  {
    id: 'elijah', name: 'イライジャ', note: '元競走騎手', build: build(1.75, 0.375, 3),
    look: {
      skin: '#6b4430', hair: '#17110e', lips: '#6e3d35', iris: '#2c1a10', shirt: '#4f6f8f', vest: '#2d2623', scarf: '#d19a35',
      trousers: '#8a7355', boots: '#2b1c14', hat: '#3a302a', band: '#8c6a3a', glove: '#a5794a', wideLegs: false, braid: false, moustache: true, slender: 0,
    },
  },
];
