/** この端末に残す、いちばん速い時計（秒）。1 頭で走る練習と、8 頭のレースは別に残す */
export type Mode = 'field' | 'solo';
const KEYS: Record<Mode, string> = { solo: 'western-race:best', field: 'western-race:best-field' };

export function readBest(mode: Mode): number | null {
  try {
    const v = Number(localStorage.getItem(KEYS[mode]));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}
export function saveBest(mode: Mode, seconds: number): void {
  try {
    localStorage.setItem(KEYS[mode], seconds.toFixed(3));
  } catch {
    // 保存できない設定でも、走りには影響しない
  }
}
