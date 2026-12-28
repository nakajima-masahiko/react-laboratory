/** この端末に残す、いちばん速い時計（秒） */
const KEY = 'western-race:best';

export function readBest(): number | null {
  try {
    const v = Number(localStorage.getItem(KEY));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}
export function saveBest(seconds: number): void {
  try {
    localStorage.setItem(KEY, seconds.toFixed(3));
  } catch {
    // 保存できない設定でも、走りには影響しない
  }
}
