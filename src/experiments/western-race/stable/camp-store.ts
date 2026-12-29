/** この端末に残す、馬ごとの調整の途中経過 */
import { DAYS, arrive } from './condition';
import type { Camp } from './condition';

const KEY = 'western-race:camp';

function readAll(): Record<string, Partial<Camp> | null | undefined> {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return typeof all === 'object' && all !== null ? (all as Record<string, Partial<Camp> | null | undefined>) : {};
  } catch {
    return {};
  }
}
const within = (v: unknown): v is number => typeof v === 'number' && v >= -1 && v <= 1;

/** まだ調整を始めていなければ null */
export function readCamp(id: string): Camp | null {
  const c = readAll()[id];
  if (!c || !within(c.spirit) || !within(c.flesh)) return null;
  const { spirit, flesh, day } = c;
  return typeof day === 'number' && Number.isInteger(day) && day >= 0 && day <= DAYS ? { spirit, flesh, day } : null;
}
export function saveCamp(id: string, camp: Camp | null): void {
  try {
    const all = readAll();
    if (camp) all[id] = camp; else delete all[id];
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // 保存できない設定でも、走りには影響しない
  }
}
/** 調整の続き。なければ、新しい体調で始める */
export function openCamp(id: string): Camp {
  const known = readCamp(id);
  if (known) return known;
  const fresh = arrive(Math.random);
  saveCamp(id, fresh);
  return fresh;
}
