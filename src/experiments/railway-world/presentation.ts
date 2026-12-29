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
