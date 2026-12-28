/** 8 頭の馬の能力。名前も数値も仮。相手もプレイヤーも、同じ決まりで走る */

/** 脚質。逃げは前半から前へ、追込は終いまで脚をためる */
export type Style = 'lead' | 'stalk' | 'late' | 'close';
export const STYLES: Record<Style, string> = { lead: '逃げ', stalk: '先行', late: '差し', close: '追込' };

export interface Horse {
  id: string;
  name: string;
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
}

/** 段階2のレッドメサ（4・5・2・3）を基準の 0 と 1 にそろえる */
function horse(id: string, name: string, style: Style, marks: Horse['marks']): Horse {
  const [speed, burst, stamina, temper] = marks;
  return {
    id, name, style, marks,
    top: 0.1 * (speed - 4), kick: 1 + 0.07 * (burst - 5), answer: 1 + 0.03 * (burst - 5),
    thirst: 1 - 0.03 * (stamina - 2), temper: 0.5 + 0.25 * (temper - 1), settle: 1 - 0.08 * (temper - 3),
  };
}

export const HORSES: readonly Horse[] = [
  horse('red-mesa', 'レッドメサ', 'lead', [4, 5, 2, 3]),
  horse('dusty', 'ダスティ', 'stalk', [3, 5, 3, 2]),
  horse('starfall', 'スターフォール', 'late', [4, 3, 4, 3]),
  horse('paint-sky', 'ペイントスカイ', 'stalk', [4, 4, 3, 4]),
  horse('coyote', 'コヨーテ', 'close', [3, 3, 5, 5]),
  horse('midnight', 'ミッドナイト', 'close', [5, 2, 4, 4]),
  horse('honey', 'ハニー', 'late', [3, 4, 4, 1]),
  horse('ironside', 'アイアンサイド', 'lead', [4, 3, 5, 3]),
];
export const RED_MESA = HORSES[0];
