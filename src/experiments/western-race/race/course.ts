/** 800m の直線コースの決まり。描画にも DOM にも依存しない */
import { smooth } from '../motion/vec';

export const LENGTH = 800;
/** 区間の境（m） */
export const RANCH = 250;
export const GATE = 500;
export const TOWN = 600;
/** ゴールの先で、止まるまでに使える道 */
export const RUNOUT = 170;

export type Zone = 'wild' | 'ranch' | 'gate' | 'street';
export const zoneAt = (x: number): Zone => (x < RANCH ? 'wild' : x < GATE ? 'ranch' : x < TOWN ? 'gate' : 'street');
export const ZONES: { id: Zone; name: string; from: number; to: number }[] = [
  { id: 'wild', name: '荒野', from: 0, to: RANCH },
  { id: 'ranch', name: '牧場', from: RANCH, to: GATE },
  { id: 'gate', name: '町の入口', from: GATE, to: TOWN },
  { id: 'street', name: '大通り', from: TOWN, to: LENGTH },
];

/** 町の門の所。ここがいちばん狭い */
export const POSTS = TOWN - 8;
/** 道の中央から柵までの幅（m）。町の門へ向けて狭まり、大通りで少し広がる */
export const halfWidth = (x: number): number => 11 - 6.6 * smooth(GATE - 30, POSTS - 4, x) + 1.1 * smooth(POSTS + 3, POSTS + 22, x);
/** 馬の胴の中心が、柵へ近づける限り */
export const MARGIN = 0.9;
