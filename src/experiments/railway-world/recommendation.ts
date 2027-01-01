import { hhmm, presets } from './day.ts';
import type { Report } from './benchmark';
import { levels } from './quality.ts';
export const itinerary = [
  ['ホーム', 259, 0],
  ['乗降', 275, 6],
  ['快速通過', 289, 0],
  ['海岸線', 322, 2],
  ['追従', 330, 1],
  ['俯瞰', 289, 3],
] as const;

export const cityTour = [
  ['星川オフィス街', 259, 14, 0],
  ['桜町商店街', 137, 20, 1],
  ['汐見の高台', 289, 7, 2],
  ['青葉川鉄道橋', 419, 25, 3],
  ['松ヶ丘団地', 590, 30, 4],
  ['海浜マリーナ', 720, 36, 5],
  ['地区境界', 358, 1, 2],
] as const;
export function recommendation({ rows, settings, periods, resized, city }: Report) {
  const scenes = city ? cityTour : itinerary;
  const retry = '測定が無効または不完全です。再測定してください';
  if (
    resized ||
    !settings.length ||
    !periods.length ||
    new Set(periods).size !== periods.length ||
    new Set(settings).size !== settings.length ||
    rows.length !== settings.length * periods.length * scenes.length
  )
    return retry;
  for (const quality of settings) {
    for (const minute of periods) {
      const period = presets.find(([m]) => m === minute)?.[1];
      const group = rows.filter(
        (r) => r.quality === quality && r.sceneryTime === hhmm(minute) && r.period === period,
      );
      if (!period || !scenes.every(([name]) => group.some((row) => row.name === name))) return retry;
    }
  }
  if (
    rows.some(
      (r) =>
        !Number.isFinite(r.fps) || !Number.isFinite(r.p95) || r.fps <= 0 || r.p95 <= 0 || !(r.frames > 0),
    )
  )
    return retry;
  const stable = (r: Report['rows'][number]) => r.fps >= 30 && r.p95 <= 50;
  if (settings.length === 1 && settings[0] === 'Auto') {
    if (rows.every((r) => r.fps >= 55 && r.p95 <= 20)) return 'Autoで快適に動作しています';
    return rows.every(stable) ? 'Autoで安定動作しています' : '画質をLowに変更して再測定してください';
  }
  const viable = levels
    .slice(1)
    .reverse()
    .find((q) => settings.includes(q) && rows.filter((r) => r.quality === q).every(stable));
  return (
    viable ?? (settings.includes('Low') ? 'Lowでも安定条件に未達' : '測定した固定画質では安定条件に未達')
  );
}
