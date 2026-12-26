import * as T from "three";
import type { V } from "./bear-pose";
import { blob, bone, join, mix, rod, skin } from "./body-shapes";
import type { HoofedShapes } from "./hoofed";
import { alpine as p } from "./palette";
import { deerBones } from "./reindeer-pose";

// The horse of Iceland: small and sturdy, with a deep chest, a strong neck
// carried high, and a thick mane, forelock and tail that fly as it runs.
export function horseShapes(coatOf: string, maneOf: string): HoofedShapes {
  const coat = new T.Color(coatOf),
    mane = new T.Color(maneOf),
    dark = coat.clone().multiplyScalar(0.62),
    ink = new T.Color(p.plume),
    white = new T.Color(p.white),
    nose = mix(coat, ink, 0.45);
  const torso = skin(
    [
      [-0.64, 0, 0.94, 0.07, 0.1],
      [-0.56, 0, 0.94, 0.19, 0.22],
      [-0.36, 0, 0.91, 0.25, 0.27],
      [-0.08, 0, 0.87, 0.255, 0.27],
      [0.2, 0, 0.88, 0.245, 0.28],
      [0.44, 0, 0.93, 0.215, 0.27],
      [0.58, 0, 0.97, 0.16, 0.22],
      [0.68, 0, 1.0, 0.1, 0.14],
    ],
    (_y, _x, up) => mix(coat, dark, -up * 0.6),
  ).rotateX(-Math.PI / 2);
  // A tail that streams behind.
  const tail = [
    rod([0, 1.06, 0.6], [0, 1.03, 0.82], 0.05, 0.085, mane),
    rod([0, 1.03, 0.8], [0, 0.78, 1.18], 0.085, 0.1, mane),
    rod([0, 0.79, 1.16], [0, 0.52, 1.4], 0.1, 0.02, mane),
  ];
  // The neck goes up and forward from the shoulders.
  const TOP: V = [0, 0.5, -0.38];
  const neck = [rod([0, -0.02, 0.1], [0, 0.27, -0.2], 0.225, 0.155, coat), rod([0, 0.24, -0.17], TOP, 0.158, 0.11, coat)];
  // Locks of the mane, blown back and to both sides.
  const locks = Array.from({ length: 8 }, (_, i) => {
    const u = i / 7,
      at: V = [0, 0.18 + 0.42 * u, 0.0 - 0.33 * u],
      s = i % 2 ? 1 : -1;
    return rod(at, [s * (0.13 + 0.03 * (i % 3)), at[1] - 0.05 + 0.04 * (i % 3), at[2] + 0.36], 0.085, 0.02, mane);
  });
  const TILT = 0.72,
    on = (x: number, d: number, u: number): V => [x, u * Math.cos(TILT) - d * Math.sin(TILT), -d * Math.cos(TILT) - u * Math.sin(TILT)];
  const face = [
    skin(
      [[-0.12, 0, 0, 0.06, 0.08], [-0.03, 0, 0, 0.11, 0.13], [0.1, 0, -0.005, 0.108, 0.13], [0.24, 0, -0.01, 0.08, 0.095], [0.38, 0, -0.015, 0.072, 0.075], [0.46, 0, -0.02, 0.045, 0.05]],
      (y, x, up) => (y > 0.33 ? nose : up > 0.75 && Math.abs(x) < 0.6 ? white : coat),
    ).rotateX(-Math.PI / 2 - TILT),
    rod(on(0, -0.07, 0.1), on(0, 0.15, 0.15), 0.07, 0.02, mane),
    ...[-1, 1].flatMap((s) => [
      blob(ink, on(s * 0.1, 0.11, 0.05), [0.026, 0.038, 0.036]),
      blob(white, on(s * 0.121, 0.118, 0.066), [0.01, 0.011, 0.011]),
      blob(ink, on(s * 0.048, 0.43, 0.012), [0.016, 0.016, 0.02]),
      rod(on(s * 0.062, -0.07, 0.09), on(s * 0.078, -0.12, 0.23), 0.036, 0.008, coat),
    ]),
  ];
  for (const g of face) g.translate(...TOP);
  const { fore, hind } = deerBones,
    fur = () => coat,
    leg = (v: number) => mix(coat, dark, v),
    // Feathered over the hoof.
    cannon = (long: number) => join([bone(long, [[-0.08, 0.04, 0.045], [0, 0.056, 0.066], [0.5, 0.042, 0.047], [0.8, 0.055, 0.062], [0.95, 0.075, 0.085]], (v) => (v > 0.65 ? mane : dark)), blob(ink, [0, -long + 0.02, -0.02], [0.07, 0.045, 0.082])]);
  return {
    torso: join([torso, ...tail]),
    head: join([...neck, ...locks, ...face]),
    foreUpper: bone(fore.upper, [[-0.25, 0.09, 0.12], [0, 0.125, 0.17], [0.5, 0.11, 0.14], [1, 0.08, 0.09], [1.15, 0.03, 0.04]], fur),
    foreLower: bone(fore.lower, [[-0.1, 0.06, 0.07], [0.1, 0.085, 0.095], [0.6, 0.062, 0.07], [1, 0.055, 0.06], [1.1, 0.02, 0.02]], leg),
    foreCannon: cannon(fore.cannon),
    hindUpper: bone(hind.upper, [[-0.25, 0.11, 0.15], [0, 0.155, 0.23], [0.5, 0.135, 0.19], [1, 0.085, 0.115], [1.15, 0.03, 0.04]], fur),
    hindLower: bone(hind.lower, [[-0.1, 0.07, 0.09], [0.1, 0.09, 0.115], [0.6, 0.062, 0.076], [1, 0.052, 0.062], [1.1, 0.02, 0.02]], leg),
    hindCannon: cannon(hind.cannon),
  };
}
