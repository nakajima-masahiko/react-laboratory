import * as T from "three";
import type { V } from "./bear-pose";
import { blob, bone, join, mix, rod, skin } from "./body-shapes";
import { serowAt, type Serow } from "./comers";
import type { Descent } from "./engine";
import { hoofed, type HoofedShapes } from "./hoofed";
import { alpine as p } from "./palette";
import { deerBones, deerPose, STRIDE } from "./reindeer-pose";

// The Japanese serow: a stocky goat of the steep woods, with a deep woolly
// coat, short legs in dark stockings, pale whiskered cheeks, and two short
// horns that lean back between broad ears. It stands and stares, and then it
// is gone: where one bolts, a snowball is on its way.
const SCALE = 1.45;

export function serowShapes(): HoofedShapes {
  const coat = new T.Color(p.serow),
    pale = new T.Color(p.serowPale),
    dark = new T.Color(p.serowDark),
    white = new T.Color(p.white),
    horn = new T.Color(p.dark);
  // The trunk, built upright and laid down: [forward, across, up, w, h].
  const torso = skin(
    [
      [-0.64, 0, 0.86, 0.08, 0.1],
      [-0.56, 0, 0.84, 0.2, 0.22],
      [-0.36, 0, 0.8, 0.27, 0.3],
      [-0.08, 0, 0.77, 0.29, 0.32],
      [0.2, 0, 0.78, 0.28, 0.32],
      [0.42, 0, 0.84, 0.25, 0.3],
      [0.58, 0, 0.92, 0.19, 0.24],
      [0.68, 0, 0.97, 0.12, 0.16],
    ],
    (y, _x, up) => mix(mix(coat, dark, up * 0.5), pale, Math.max(-up * 0.5 - 0.15, (y - 0.5) * 2)),
  );
  torso.rotateX(-Math.PI / 2);
  const tail = blob(coat, [0, 0.84, 0.66], [0.055, 0.1, 0.06]);
  // A short thick neck in a ruff.
  const neck = skin(
    [
      [-0.14, 0, 0, 0.17, 0.21],
      [0.08, 0, 0, 0.18, 0.21],
      [0.22, 0, 0.01, 0.165, 0.185],
      [0.34, 0, 0.02, 0.12, 0.13],
    ],
    (y, _x, back) => mix(pale, coat, back * 0.8 + 0.35 - y),
  );
  neck.rotateX(-0.62);
  const crown: V = [0, 0.33, -0.28],
    TILT = 0.34;
  const skull = skin(
    [
      [-0.1, 0, 0, 0.07, 0.08],
      [-0.02, 0, 0, 0.125, 0.13],
      [0.09, 0, 0, 0.125, 0.128],
      [0.19, 0, -0.012, 0.09, 0.095],
      [0.28, 0, -0.024, 0.07, 0.07],
      [0.34, 0, -0.028, 0.05, 0.048],
    ],
    (y, _x, up) => mix(mix(coat, dark, up * 0.3 + (y > 0.2 ? 0.3 : 0)), pale, -up * 0.9),
  );
  skull.rotateX(-Math.PI / 2 - TILT);
  // Along the head: d forward from the crown, u up from its middle line.
  const on = (x: number, d: number, u: number): V => [
    x,
    u * Math.cos(TILT) - d * Math.sin(TILT),
    -d * Math.cos(TILT) - u * Math.sin(TILT),
  ];
  const face = [skull, blob(horn, on(0, 0.345, -0.015), [0.045, 0.034, 0.028])];
  for (const side of [-1, 1])
    face.push(
      blob(horn, on(side * 0.104, 0.115, 0.035), [0.03, 0.036, 0.034]),
      blob(white, on(side * 0.123, 0.13, 0.052), [0.01, 0.01, 0.01]),
      // The whiskers that make its face so round.
      blob(pale, on(side * 0.09, 0.035, -0.07), [0.055, 0.105, 0.08], side * 0.35),
      blob(coat, on(side * 0.165, -0.045, 0.07), [0.085, 0.042, 0.03], side * 0.45),
      blob(pale, on(side * 0.172, -0.025, 0.07), [0.055, 0.024, 0.02], side * 0.45),
      rod(on(side * 0.05, -0.02, 0.1), on(side * 0.062, -0.07, 0.18), 0.026, 0.019, horn),
      rod(on(side * 0.062, -0.07, 0.18), on(side * 0.066, -0.14, 0.22), 0.019, 0.006, horn),
    );
  for (const g of face) g.translate(...crown);
  const { fore, hind } = deerBones;
  const shade = (from: number, to: number) => (v: number) => mix(coat, dark, from + (to - from) * v);
  const cannon = (long: number) =>
    join([
      bone(long, [[-0.08, 0.04, 0.04], [0, 0.058, 0.064], [0.4, 0.047, 0.052], [0.9, 0.05, 0.056]], () => dark),
      ...[-1, 1].map((side) => blob(horn, [side * 0.028, -long + 0.02, -0.025], [0.032, 0.045, 0.06])),
    ]);
  return {
    torso: join([torso, tail]),
    head: join([neck, ...face]),
    foreUpper: bone(fore.upper, [[-0.25, 0.09, 0.12], [0, 0.125, 0.17], [0.5, 0.11, 0.14], [1, 0.08, 0.095], [1.15, 0.03, 0.04]], shade(0, 0.3)),
    foreLower: bone(fore.lower, [[-0.1, 0.06, 0.08], [0.1, 0.085, 0.1], [0.6, 0.064, 0.07], [1, 0.054, 0.06], [1.1, 0.02, 0.02]], shade(0.3, 1)),
    foreCannon: cannon(fore.cannon),
    hindUpper: bone(hind.upper, [[-0.25, 0.11, 0.15], [0, 0.15, 0.23], [0.5, 0.135, 0.19], [1, 0.09, 0.12], [1.15, 0.03, 0.04]], shade(0, 0.25)),
    hindLower: bone(hind.lower, [[-0.1, 0.07, 0.09], [0.1, 0.09, 0.12], [0.6, 0.062, 0.075], [1, 0.052, 0.062], [1.1, 0.02, 0.02]], shade(0.25, 1)),
    hindCannon: cannon(hind.cannon),
  };
}

export function serowScenery(scene: T.Scene, r: Descent, serows: readonly Serow[], materials: T.Material[]) {
  const coat = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  materials.push(coat);
  const { put, hide, done } = hoofed(scene, serowShapes(), serows.length, coat);
  return () => {
    serows.forEach((s, i) => {
      if (s.z < r.z - 80 || s.z > r.z + 230) return hide(i);
      const come = r.come(s),
        here = serowAt(s, come),
        ran = here.z - s.z;
      // It stands across the slope with its face to the skier, and turns
      // down the hill to run.
      const watch = Math.atan2(here.x - r.x, Math.max(6, here.z - r.z)),
        slope = (r.ground(here.x, here.z + 1) - r.ground(here.x, here.z - 1)) / 2,
        yaw = watch * 0.4 + (Math.PI + 0.1 - watch * 0.4) * Math.min(1, ran / 1.6);
      const facing = -Math.cos(yaw);
      put(i, {
        at: [here.x, r.ground(here.x, here.z), here.z],
        pitch: Math.atan(slope) * facing,
        yaw,
        scale: SCALE,
        pose: deerPose(ran / (STRIDE * SCALE), r.options.lowMotion ? 0 : here.run),
        look: ran > 0 ? 0 : Math.max(-0.8, Math.min(0.8, watch * 0.6)),
      });
    });
    done();
  };
}
