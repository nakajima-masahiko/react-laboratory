import { frame, type Train } from './engine.ts';
import type { compare } from './compare';
export type Options = ReturnType<typeof compare>;
export type Case = 'normal' | 'hold' | 'first';
export const names = { normal: 'A 平常運転', hold: 'B 待避維持', first: 'C 普通先発' };
export function clock(time: number) {
  return new Date((25200 + Math.floor(time)) * 1000).toISOString().slice(11, 19);
}
export const label = (t: Train) => (t.s.up ? '↑' : '↓') + (t.s.fast ? '快速 ' : '普通 ') + t.s.id;
export function late(t: Train, plan: Train, time: number) {
  const f = frame(t, time);
  if (!f) return 0;
  const match = plan.frames.findLastIndex((a) => a.x <= f.x);
  return Math.max(0, Math.floor(time) - plan.begin - match);
}
export function status(t: Train, time: number) {
  const f = frame(t, time);
  if (!f) return time < t.begin ? '入線前 ' + clock(t.s.start) + ' 発' : '留置線へ退出済み';
  return (
    (f.door && f.reason !== '閉扉中' ? '開扉 ・ ' : '') +
    (f.reason || (f.next < 0 ? '留置線へ' : f.v > 0 ? '走行中' : '停車中'))
  );
}

// Explicit operating constraints take precedence over an open door.
export function serviceState(t: Train, time: number) {
  const f = frame(t, time);
  if (!f) return time < t.begin ? '入線前' : '運行終了';
  if (f.reason.startsWith('始発抑止')) return '始発抑止';
  if (f.reason.startsWith('快速の通過待ち')) return '快速通過待ち';
  if (/^(合流進路|先行列車)/.test(f.reason)) return '信号待ち';
  if (/^(閉扉中|扉閉)/.test(f.reason)) return '発車準備';
  if (f.reason === '所定発車時刻まで') return '停車中';
  if (f.door) return '乗降中';
  return f.v > 0 ? '走行中' : '停車中';
}
