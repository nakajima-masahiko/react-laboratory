/** 騎手の姿。名前と腕前は race/jockeys.ts。体格と衣装だけが違い、動きの仕組みは共通 */
import { build } from './motion/rider';
import type { Build } from './motion/rider';
import { JOCKEYS, LOCALS } from './race/jockeys';
import type { Jockey, JockeyId } from './race/jockeys';

export interface Look {
  skin: string; hair: string; lips: string; iris: string;
  shirt: string; vest: string; scarf: string; trousers: string; boots: string; hat: string; band: string; glove: string | null;
  /** すその広い乗馬ズボン */
  wideLegs: boolean;
  braid: boolean;
  moustache: boolean;
  /** 顔の骨格の細さ 0..1 */
  slender: number;
  /** 帽子の形。山の高さとつばの広さの倍率、つばのわきの反り */
  crown?: number; brim?: number; curl?: number;
  /** 年を重ねた顔の、ほほと目もとの影 0..1 */
  worn?: number;
}
export interface Rider extends Jockey { build: Build; look: Look }

const BODY: Record<JockeyId, { build: Build; look: Look }> = {
  clara: {
    build: build(1.65, 0.315),
    look: {
      skin: '#d8a684', hair: '#6b3a1f', lips: '#b0605a', iris: '#4b6b57', shirt: '#eadfca', vest: '#7a3f2a', scarf: '#b3362c',
      trousers: '#4c5a4a', boots: '#4a2c1c', hat: '#b9996c', band: '#5a3522', glove: null, wideLegs: true, braid: true, moustache: false, slender: 1,
    },
  },
  // 長旅の身なり: 日に焼け、丈夫な革の手袋、つばの広い帽子
  ruth: {
    build: build(1.71, 0.345, 1),
    look: {
      skin: '#b98258', hair: '#2e2019', lips: '#8f5146', iris: '#4a3a22', shirt: '#7f8a6a', vest: '#4a382a', scarf: '#c9a24a',
      trousers: '#6f5c46', boots: '#3a2517', hat: '#6b523a', band: '#2c1c12', glove: '#96703f', wideLegs: false, braid: false, moustache: false, slender: 0.8,
      brim: 1.12, crown: 0.94, curl: 0.6, worn: 0.35,
    },
  },
  // 曲乗りの舞台衣装: 明るい色と、反りの強い白い帽子
  belle: {
    build: build(1.63, 0.308),
    look: {
      skin: '#e2b595', hair: '#a3481f', lips: '#b8454a', iris: '#3f6a7c', shirt: '#2f7f86', vest: '#efe0c0', scarf: '#d8432f',
      trousers: '#7c2f3a', boots: '#e6d6b8', hat: '#efe4cc', band: '#c23b2c', glove: '#f0e2c6', wideLegs: true, braid: true, moustache: false, slender: 1,
      crown: 1.06, curl: 1.9,
    },
  },
  elijah: {
    build: build(1.75, 0.375, 3),
    look: {
      skin: '#6b4430', hair: '#17110e', lips: '#6e3d35', iris: '#2c1a10', shirt: '#4f6f8f', vest: '#2d2623', scarf: '#d19a35',
      trousers: '#8a7355', boots: '#2b1c14', hat: '#3a302a', band: '#8c6a3a', glove: '#a5794a', wideLegs: false, braid: false, moustache: true, slender: 0,
    },
  },
  // 牧童の身なり: 短い上着、すその広いズボン、つばの広く山の低い帽子
  mateo: {
    build: build(1.69, 0.365, 1),
    look: {
      skin: '#b57f58', hair: '#19120e', lips: '#8a4f43', iris: '#2a1a10', shirt: '#efe6d2', vest: '#33415c', scarf: '#a5352a',
      trousers: '#3b2f2a', boots: '#5a3520', hat: '#8a6a44', band: '#33415c', glove: null, wideLegs: true, braid: false, moustache: false, slender: 0.35,
      brim: 1.2, crown: 0.86, curl: 0.35,
    },
  },
  // 早馬便の頃のままの軽い身なり。小柄で、よく前へ乗り出す
  sam: {
    build: build(1.67, 0.35, 3),
    look: {
      skin: '#d4a07c', hair: '#a9793f', lips: '#a0625a', iris: '#5a7688', shirt: '#b2533a', vest: '#6a5a3e', scarf: '#3f5f7a',
      trousers: '#8d8064', boots: '#33221a', hat: '#4f4a42', band: '#1f1a17', glove: '#7a5636', wideLegs: false, braid: false, moustache: true, slender: 0.15,
      brim: 0.88, curl: 0.8, worn: 0.8,
    },
  },
  'local-a': {
    build: build(1.74, 0.37, 2),
    look: {
      skin: '#c99a78', hair: '#2a1c14', lips: '#93594c', iris: '#2c2016', shirt: '#7a7f86', vest: '#3a2c24', scarf: '#8a857e',
      trousers: '#6b5a45', boots: '#2b1c14', hat: '#5b4636', band: '#2a1c14', glove: '#7a5636', wideLegs: false, braid: false, moustache: false, slender: 0,
    },
  },
  'local-b': {
    build: build(1.64, 0.315),
    look: {
      skin: '#8a5a40', hair: '#1a120e', lips: '#7d463d', iris: '#2c1a10', shirt: '#cfd8a8', vest: '#5a4636', scarf: '#e8d9b4',
      trousers: '#5a5348', boots: '#3f281b', hat: '#a88a60', band: '#4a2f20', glove: '#8a6340', wideLegs: false, braid: false, moustache: false, slender: 1,
    },
  },
};
const dress = (j: Jockey): Rider => ({ ...j, ...BODY[j.id] });
/** 選べる 6 人 */
export const RIDERS: readonly Rider[] = JOCKEYS.map(dress);
/** 相手にだけ出る人も含めた全員 */
export const EVERYONE: readonly Rider[] = [...RIDERS, ...LOCALS.map(dress)];
export const riderOf = (id: JockeyId): Rider => EVERYONE.find((r) => r.id === id) ?? RIDERS[0];
