/** 馬ごとの性格。好きな所と苦手な所は、触れて反応を見ないと分からない。中身はすべて仮 */
import type { Zone } from './zones';

export interface Nature { likes: Zone; minds: Zone; note: string }

const NATURES: Record<string, Nature> = {
  'red-mesa': { likes: 'withers', minds: 'belly', note: 'まっすぐで、分かりやすい馬' },
  dusty: { likes: 'rump', minds: 'ears', note: 'のんびり屋で、人のそばが好き' },
  starfall: { likes: 'forehead', minds: 'flank', note: '物静かで、よく見ている馬' },
  'paint-sky': { likes: 'neck', minds: 'belly', note: '好奇心が強く、落ち着かない' },
  coyote: { likes: 'shoulder', minds: 'ears', note: '荒野で育ち、人に慣れるのが遅い' },
  midnight: { likes: 'cheek', minds: 'flank', note: '気位が高く、急がれるのがきらい' },
  honey: { likes: 'muzzle', minds: 'legs', note: 'だれにでもやさしい馬' },
  ironside: { likes: 'back', minds: 'belly', note: 'どっしりとして、めったに動じない' },
};
export const natureOf = (id: string): Nature => NATURES[id] ?? NATURES['red-mesa'];
