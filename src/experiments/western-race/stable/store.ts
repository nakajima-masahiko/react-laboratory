/** この端末に残す、馬ごとの手入れの具合となつき具合。走りの速さには影響しない */
export interface Care {
  /** 毛づや 0..1 */
  shine: number;
  /** なつき 0..1 */
  trust: number;
  /** お気に入りの所を見つけたか */
  found: boolean;
}
const KEY = 'western-race:care';
export const NEW_CARE: Care = { shine: 0.3, trust: 0, found: false };

const unit = (v: unknown, other: number): number => (typeof v === 'number' && v >= 0 && v <= 1 ? v : other);

function readAll(): Record<string, Partial<Care> | undefined> {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return typeof all === 'object' && all !== null ? (all as Record<string, Partial<Care> | undefined>) : {};
  } catch {
    return {};
  }
}
export function readCare(id: string): Care {
  const c = readAll()[id];
  return { shine: unit(c?.shine, NEW_CARE.shine), trust: unit(c?.trust, NEW_CARE.trust), found: c?.found === true };
}
export function saveCare(id: string, { shine, trust, found }: Care): void {
  const tidy = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000;
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [id]: { shine: tidy(shine), trust: tidy(trust), found } }));
  } catch {
    // 保存できない設定でも、触れ合いには影響しない
  }
}
/** 走った後は、汗と砂でつやが落ちる。なつきは変わらない */
export function soil(id: string): void {
  const c = readCare(id);
  saveCare(id, { ...c, shine: Math.min(c.shine, 0.12 + c.shine * 0.45) });
}
