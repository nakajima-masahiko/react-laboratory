import { frame, position, type Train } from '../engine';
import { rail } from '../routeGeometry';
import type { Mixer } from './mixer';
import type { Hits } from './impacts';
import { clamp, type Listener } from './spatial';

const axles = Array.from({ length: 16 }, (_, i) => 20 * Math.floor(i / 4) + [2.2, 4.2, 15.8, 17.8][i % 4]);
export function trainVoice(m: Mixer, hits: Hits, t: Train, start: number) {
  const { s } = t,
    dir = s.up ? -1 : 1;
  const tone = (wave: 'noise' | 'sine' | 'triangle' = 'sine') => m.source('train', wave, start);
  const motor = tone('triangle'),
    gear = tone(),
    drive = tone(),
    body = tone(),
    roll = tone('noise'),
    air = tone('noise'),
    brake = tone();
  const all = [motor, gear, drive, body, roll, air, brake];
  let ends: ReturnType<typeof tone>[] = [];
  let lastTravel = -1;
  function update(at: number, time: number, listener: Listener, rate: number, own: boolean) {
    const f = frame(t, time)!;
    const travel = f.x + f.v * (time % 1),
      front = position(s, travel);
    const source = (offset: number) => {
      const x = front - dir * offset,
        z = rail(s, x);
      return listener.at(x, z, dir * f.v, dir * f.v * (rail(s, x + 1) - z));
    };
    const center = source(40);
    const nearest = clamp(((front - listener.camera.position.x) * dir) / 80) * 80;
    const closest = source(nearest);
    const { d } = closest;
    const { doppler } = center;
    const pan = closest.pan * 0.72 + center.pan * 0.28;
    const inside = own && listener.mode === 2;
    const level =
      ((inside ? 0.74 : 1) / (1 + d / 24) ** 1.16) * clamp((670 - d) / 190) * (rate >= 5 ? 0.48 : 1);
    const cut = inside ? 980 : 420 + 6900 / (1 + d / 44);
    const v = f.v + ((frame(t, time + 1)?.v ?? f.v) - f.v) * (time % 1);
    const load = f.v - (frame(t, time - 1)?.v ?? 0);
    const speed = v / 30;
    const running = clamp(v / 2);
    const hz = (42 + v * (s.fast ? 10.6 : 9.6)) * doppler * (1 + 0.0028 * Math.sin(15 * time));
    const force = level * running * (load > 0 ? 1 : load < 0 ? 0.78 : 0.3);
    motor.set(at, hz, force * 0.068, pan, cut);
    drive.set(at, hz * (s.fast ? 3.01 : 2.01), force * (0.009 + 0.016 * clamp(1 - speed)), pan, cut);
    gear.set(at, 260 + hz * 2.62 + 32 * Math.sin(v * 0.6), force * (s.fast ? 0.014 : 0.011), pan, cut);
    body.set(at, (54 + v * 0.82) * doppler, level * (0.006 + 0.033 * speed), pan, 170);
    const pressure = 1 + 0.17 * Math.cos(((front - listener.camera.position.x) * Math.PI) / 10);
    roll.set(
      at,
      (0.65 + speed) * doppler,
      level * (0.035 + 0.47 * speed ** 0.72) * pressure,
      pan,
      Math.min(cut, 310 + speed * 2000),
    );
    air.set(
      at,
      1.07 * doppler,
      level * (0.027 + 0.23 * speed ** 2 + (!v && time % 27 < 2 ? 0.055 : 0)),
      pan,
      Math.min(cut, 810 + 2500 * speed),
    );
    const friction =
      load < 0 && v < 7
        ? clamp(v) * clamp((7 - v) / 4)
        : 0.24 * clamp(Math.abs(rail(s, front + 8) - rail(s, front)) * 1.3) * speed;
    brake.set(at, 1210 + hz * 0.8, level * 0.016 * friction, pan, cut);
    if (!ends.length && center.d < 97 && rate < 5) ends = [tone('noise'), tone('noise')];
    if (ends.length && (center.d > 120 || rate >= 5)) {
      ends.forEach((n) => n.stop(at));
      ends = [];
    }
    ends.forEach((n, i) => {
      const a = source(i ? 72 : 8);
      n.set(
        at,
        (i ? 0.81 : 1.18) * a.doppler,
        (0.39 * speed ** 2 * clamp((118 - center.d) / 44)) / (1 + a.d / 16),
        a.pan,
        Math.min(cut, 1350),
      );
    });
    if (rate < 5 && lastTravel >= 0 && travel > lastTravel && travel - lastTravel < 15 && d < 110) {
      for (const offset of axles) {
        const x = travel - offset,
          prev = lastTravel - offset;
        const joint = Math.floor(x / 25) * 25;
        if (joint <= prev) continue;
        const world = position(s, joint);
        const point = !s.up && [50, 3800, 3900, 4050, 4150].includes(world);
        // Welded stretches outside station approaches.
        if (!point && Math.abs(world - Math.round(world / 2000) * 2000) > 220 && joint % 200 !== 0) continue;
        const a = source(offset);
        if (a.d < 75)
          hits.play(
            point ? 'frog' : 'rail',
            'train',
            at,
            ((point ? 0.32 : 0.18) * clamp(v / 5)) / (1 + a.d / 12),
            a.pan,
            a.doppler * (inside ? 0.73 : 1),
          );
      }
    }
    lastTravel = travel;
  }
  return {
    update,
    stop(at: number) {
      for (const n of [...all, ...ends]) n.stop(at);
    },
  };
}
