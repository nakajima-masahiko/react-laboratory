export const labels = {
  master: 'マスター音量',
  train: '鉄道車両',
  station: '駅・ホーム',
  environment: '自然環境',
  traffic: '街・交通',
  announcement: '駅放送',
};
export type Channel = keyof typeof labels;
export type Levels = Record<Channel, number>;
export type Bus = Exclude<Channel, 'master'>;
export const keys = Object.keys(labels) as Channel[];
const defaults = { master: 75, train: 80, station: 72, environment: 76, traffic: 60, announcement: 70 };
export const presets: Record<string, Levels> = {
  標準: defaults,
  鉄道ファン: { ...defaults, train: 100, environment: 48, traffic: 35 },
  海辺の駅: { ...defaults, train: 46, environment: 100, traffic: 38 },
  静かな夜: { ...defaults, master: 56, train: 52, station: 45, traffic: 36 },
  環境音のみ: { ...defaults, train: 0, station: 0, announcement: 0, traffic: 0 },
};
export const storage = 'shiomi-sound-05';
export function loadSettings() {
  try {
    const data = JSON.parse(localStorage.getItem(storage) ?? 'null');
    if (data && keys.every((k) => Number.isFinite(data[k]) && data[k] >= 0 && data[k] <= 100))
      return data as Levels;
  } catch {
    /* Private browsing */
  }
  return defaults;
}
