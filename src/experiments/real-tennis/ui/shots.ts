import type { ShotType } from '../game/fighter';

/** 打ち方の名前と、何が起きるかの短い説明 */
export const SHOTS: Record<ShotType, { name: string; note: string; key: string }> = {
  drive: { name: 'ドライブ', note: '強く深く打つ基本の球', key: 'SPACE' },
  slice: { name: 'スライス', note: '低く滑る球', key: 'X' },
  drop: { name: 'ドロップ', note: 'ネット際に短く落とす', key: 'V' },
  lob: { name: 'ロブ', note: '相手の頭上を高く越す', key: 'C' },
};
