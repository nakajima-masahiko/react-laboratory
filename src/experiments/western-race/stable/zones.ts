/** 馬の体の場所。形を作る姿勢の点から決める */
import type { Vec3 } from '../motion/vec';

export type Zone = 'ears' | 'forehead' | 'cheek' | 'muzzle' | 'neck' | 'withers' | 'shoulder' | 'chest' | 'back' | 'side' | 'flank' | 'belly' | 'rump' | 'legs';

export const ZONE_NAMES: Record<Zone, string> = {
  ears: '耳', forehead: '額', cheek: 'ほお', muzzle: '鼻先', neck: '首', withers: '首のつけ根', shoulder: '肩', chest: '胸',
  back: '背中', side: '胴', flank: 'わき腹', belly: 'お腹', rump: 'お尻', legs: '脚',
};
const FACE: readonly Zone[] = ['ears', 'forehead', 'cheek', 'muzzle'];
export const onFace = (z: Zone): boolean => FACE.includes(z);

/** head は頭の枠で見た位置。u は頭頂から鼻先へ、w は額の側へ */
export function zoneOf([, y, z]: Vec3, { u, w }: { u: number; w: number }): Zone {
  const f = -z;
  if (f > 0.8 && w > -0.2) {
    if (u < 0.01 && w > 0.035) return 'ears';
    if (u > 0.44) return 'muzzle';
    if (u > 0.03) return w > 0.012 ? 'forehead' : 'cheek';
  }
  if (y < 0.76) return 'legs';
  if (f > 0.4) return y > 1.18 ? 'neck' : 'chest';
  if (f > -0.06 && y > 1.36) return 'withers';
  if (f > 0.1) return 'shoulder';
  if (f < -0.5) return 'rump';
  if (y > 1.3) return 'back';
  if (y < 0.94) return 'belly';
  return f < -0.24 ? 'flank' : 'side';
}
