/** 8 頭の馬の能力。名前も数値も仮。相手もプレイヤーも、同じ決まりで走る */

/** 脚質。逃げは前半から前へ、追込は終いまで脚をためる */
export type Style = 'lead' | 'stalk' | 'late' | 'close';
export const STYLES: Record<Style, string> = { lead: '逃げ', stalk: '先行', late: '差し', close: '追込' };

export interface Horse {
  id: string;
  name: string;
  /** 毛色と系統 */
  breed: string;
  /** 鞍の敷物の色。画面の印にも同じ色を使う */
  silk: string;
  style: Style;
  /** 最高速・瞬発力・持久力・気性（1〜5）。気性は大きいほど荒い */
  marks: readonly [speed: number, burst: number, stamina: number, temper: number];
  // --- ここから下は、上の値から決まる計算用の数 ---
  /** 速さに足す分（毎秒 m） */
  top: number;
  /** 加速の倍率と、追われたときの反応の倍率 */
  kick: number;
  answer: number;
  /** 体力の減り方の倍率 */
  thirst: number;
  /** 前をふさがれたときに、いら立って失う体力 */
  temper: number;
  /** 抑えたときに息が戻る速さの倍率 */
  settle: number;
  // --- 騎手の腕で決まる数。騎手ごとの値は pair.ts の mounted が入れる ---
  /** 出足（毎秒 11m まで）の加速の倍率 */
  launch: number;
  /** 横へ移る速さの倍率 */
  turn: number;
  /** 砂とぬかるみで受ける損の倍率 */
  slip: number;
  /** 馬に挟まれたときに失う速さ（毎秒 m） */
  flinch: number;
  /** 序盤の馬群で、さらに失う速さ（毎秒 m） */
  shy: number;
  /** 最後の 200m で、追われたときに足される速さ（毎秒 m） */
  surge: number;
}

/** 段階2のレッドメサ（4・5・2・3）を基準の 0 と 1 にそろえる。騎手の分は、ふつうの腕を入れておく */
function horse(id: string, name: string, breed: string, silk: string, style: Style, marks: Horse['marks']): Horse {
  const [speed, burst, stamina, temper] = marks;
  return {
    id, name, breed, silk, style, marks,
    top: 0.075 * (speed - 4), kick: 1 + 0.07 * (burst - 5), answer: 1 + 0.03 * (burst - 5) + 0.05 * (temper - 3),
    thirst: 1 - 0.04 * (stamina - 2), temper: 0.5 + 0.25 * (temper - 1), settle: 1 - 0.08 * (temper - 3),
    launch: 1, turn: 1, slip: 1, flinch: 0.14, shy: 0, surge: 0,
  };
}

export const HORSES: readonly Horse[] = [
  horse('red-mesa', 'レッドメサ', '栗毛・クォーターホース系', '#c23b2c', 'lead', [4, 5, 2, 3]),
  horse('dusty', 'ダスティ', '河原毛・クォーターホース系', '#e0a030', 'stalk', [3, 5, 3, 2]),
  horse('starfall', 'スターフォール', '斑点・アパルーサ系', '#3f78b5', 'late', [4, 3, 4, 3]),
  horse('paint-sky', 'ペイントスカイ', 'まだら・ペイント系', '#4a9a8c', 'stalk', [4, 4, 3, 4]),
  horse('coyote', 'コヨーテ', '鹿毛・マスタング', '#8a5aa0', 'close', [3, 3, 5, 5]),
  horse('midnight', 'ミッドナイト', '青毛・サラブレッド系', '#e8e2d4', 'close', [5, 2, 4, 4]),
  horse('honey', 'ハニー', '月毛', '#7fa848', 'late', [3, 4, 4, 1]),
  horse('ironside', 'アイアンサイド', '芦毛・マスタング', '#d9703a', 'lead', [4, 3, 5, 3]),
];
export const RED_MESA = HORSES[0];
