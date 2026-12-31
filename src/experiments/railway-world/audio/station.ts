import type { Run } from '../engine';
import { travel } from '../travel';
import type { Mixer } from './mixer';
import type { Hits } from './impacts';
import type { Listener } from './spatial';

export type Announcement = { text: string; at: number; output: GainNode };
export function station(
  m: Mixer,
  hits: Hits,
  run: Run,
  hum: ReturnType<Mixer['source']>,
  announce?: (message: Announcement) => void,
) {
  const arrival = run.events.find((e) => e.station === 2 && e.id === '101' && e.kind === '着')!.time;
  const events = run.events.filter((e) => e.station === 2);

  return (at: number, prev: number, time: number, l: Listener, rate: number) => {
    const vending = l.at(3933, -6);
    hum.set(at, 98, vending.d > 180 ? 0 : 0.008 / (1 + vending.d / 5), vending.pan, 180);
    if (!rate || rate >= 5 || prev === time || vending.d > 180) return;
    const passes = (v: number) => prev < v && time >= v;
    for (const e of events) {
      const text =
        e.kind === '通' && passes(e.time - 11)
          ? 'まもなく快速列車が通過します。黄色い線の内側までお下がりください。'
          : e.kind === '発' && passes(e.time - 6)
            ? 'ドアが閉まります。ご注意ください。'
            : e.kind === '着' && passes(e.time + 1)
              ? 'ご乗車ありがとうございます。'
              : '';
      if (text && vending.d < 85) {
        announce?.({ text, at, output: m.buses.announcement });
        hits.play('beep', 'announcement', at, 0.045 / (1 + vending.d / 24), vending.pan, 0.72);
      }
    }
    function step(i: number, d: number, old: number, x: number, size: number) {
      const stride = 0.56 * size;
      if (Math.floor(d / stride) <= Math.floor(old / stride)) return;
      const p = l.at(x, -7);
      if (p.d <= 28) {
        hits.play(i === 4 ? 'heel' : 'shoe', 'station', at, 0.16 / (1 + p.d / 4), p.pan, 1 + (i - 4) * 0.13);
        hits.play('hiss', 'station', at, 0.021 / (1 + p.d / 4), p.pan, 2);
      }
    }
    const loop = (time + 4) % 104,
      walk = loop % 52,
      dist = travel(walk, 61, 1.21);
    step(3, dist, travel(walk - (time - prev), 61, 1.21), 3919 + (loop < 52 ? dist : 61 - dist), 1.02);
    for (const boarding of [false, true]) {
      const elapsed = time - arrival - (boarding ? 6.6 : 1.15);
      const onward = (t: number) => (boarding ? 0 : travel(t - 3.48, 63.2, 1.31));
      const distance = (t: number) => travel(t, 3.42, 1.16) + onward(t);
      step(
        boarding ? 5 : 4,
        distance(elapsed),
        distance(elapsed - time + prev),
        3936 + onward(elapsed),
        boarding ? 0.96 : 0.93,
      );
    }
  };
}
