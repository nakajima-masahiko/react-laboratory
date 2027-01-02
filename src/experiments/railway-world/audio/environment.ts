import { coast } from '../routeGeometry';
import { roadX } from '../travel';
import type { Mixer } from './mixer';
import { clamp, type Listener } from './spatial';

// minute, swell, breeze, seabirds, traffic, insects
const weather = [
  [0, 0.43, 0.23, 0, 0.09, 0.46],
  [300, 0.65, 0.38, 0.38, 0.26, 0.07],
  [420, 0.86, 0.58, 1, 0.92, 0],
  [720, 0.96, 1, 0.49, 1, 0],
  [990, 0.89, 0.62, 0.32, 0.65, 0],
  [1065, 1, 0.58, 0.26, 0.88, 0.09],
  [1110, 0.84, 0.39, 0.07, 0.55, 0.38],
  [1260, 0.63, 0.34, 0, 0.26, 1],
  [1440, 0.43, 0.23, 0, 0.09, 0.46],
];
export function environment(m: Mixer) {
  const make = (pan: number, kind: 'sine' | 'noise' = 'noise') => m.source('environment', kind, 0, pan);
  const wave = make(0.16),
    wash = make(-0.26),
    wind = make(-0.11),
    leaves = make(-0.6),
    gull = make(0.35, 'sine'),
    bird = make(-0.47, 'sine'),
    insects = make(0.22, 'sine'),
    boat = make(0, 'sine');
  const road = m.source('traffic', 'noise', 0),
    engine = m.source('traffic', 'triangle', 0),
    town = m.source('traffic', 'noise', 0);
  return (at: number, time: number, minute: number, l: Listener, roadTime = time) => {
    const i = weather.findIndex((row) => row[0] > minute);
    const a = weather[i - 1],
      b = weather[i];
    const k = (minute - a[0]) / (b[0] - a[0]);
    const blend = (j: number) => a[j] + (b[j] - a[j]) * k;
    const { z } = l.camera.position;
    const far = l.mode === 3;
    const outside = l.mode === 2 ? 0.29 : 1;
    const sea = (outside * blend(1)) / (1 + Math.abs(90 - z) / 115);
    const side = l.forward.x * 0.4;
    const swell = 0.5 + 0.29 * Math.sin(at * 0.84) + 0.21 * Math.sin(at * 1.31 + 2);
    wave.set(at, 0.8, sea * (0.12 + 0.39 * swell), side, 300 + 690 * swell, 0.21);
    wash.set(at, 1.2, sea * (0.06 + 0.19 * (1 - swell) ** 2), side, 1800, 0.28);
    wind.set(
      at,
      0.72,
      blend(2) * outside * (far ? 0.39 : 0.17) * (1 + 0.22 * Math.sin(at * 1.7)),
      0,
      380,
      0.32,
    );
    leaves.set(at, 1.5, blend(2) * outside * (0.014 + 0.013 * Math.sin(at * 2.7)), 0, 3900, 0.23);
    const call = (at + 10) % 13,
      chirp = (at + 4) % 8.9;
    gull.set(
      at,
      850 + 300 * Math.sin(3 * call) + 32 * Math.sin(at * 42),
      0.023 * blend(3) * outside * clamp(Math.sin(call * 3)) * Number(call < 1.1),
      side,
      2000,
      0.12,
    );
    bird.set(
      at,
      1920 + 420 * Math.sin(at * 21),
      0.009 * blend(3) * outside * (chirp < 1.1 ? clamp(Math.sin(chirp * 17)) : 0),
      0,
      3400,
      0.065,
    );
    insects.set(
      at,
      3230 + 60 * Math.sin(50 * at),
      0.004 * blend(5) * outside * clamp(Math.sin(2 * at)) * clamp(Math.cos(37 * at)),
      0,
      4500,
      0.07,
    );
    const ship = l.at(4000 + ((time * 1.4) % 1550) - 290, 112, 1.4);
    boat.set(at, 87 + 1.4 * Math.sin(6 * at), (0.011 * sea) / (1 + ship.d / 180), ship.pan, 200, 0.27);
    let nearest = Infinity,
      pan = 0,
      kind = 0;
    for (let j = 0; j < 6; j++) {
      const rx = roadX(j, roadTime),
        p = l.at(rx, coast(rx) - (j === 5 ? 20.77 : 24 + (j % 2 ? -2 : 2)));
      if (p.d < nearest) {
        nearest = p.d;
        pan = p.pan;
        kind = j;
      }
    }
    const traffic = outside * blend(4);
    town.set(at, 0.95, traffic * (far ? 0.24 : 0.096), -side, 490, 0.32);
    road.set(at, 1.2, (traffic * 0.18) / (1 + nearest / 20), pan, kind === 5 ? 3400 : 1340, 0.19);
    engine.set(
      at,
      kind === 0 ? 76 : 107,
      kind === 5 ? 0 : (traffic * 0.046) / (1 + nearest / 20),
      pan,
      380,
      0.15,
    );
  };
}
