import * as T from "three";
import type { V } from "./bear-pose";
import { blob, bone, join, mix, skin } from "./body-shapes";
import type { HoofedShapes } from "./hoofed";
import { alpine as p } from "./palette";
import { deerBones } from "./reindeer-pose";

// The raccoon dog of Japan in its winter coat: a round ball of fur on short
// dark legs, a dark mask round the eyes, small round ears, and a thick tail
// that ends in black. It runs on the joints of reindeer-pose.ts.
export function tanukiShapes(): HoofedShapes {
  const coat = new T.Color(p.tanuki),
    dark = new T.Color(p.tanukiDark),
    pale = new T.Color(p.tanukiPale),
    white = new T.Color(p.white),
    ink = new T.Color(p.plume),
    red = new T.Color(p.coral);
  const torso = [
    skin(
      [
        [-0.66, 0, 0.66, 0.12, 0.13],
        [-0.56, 0, 0.66, 0.3, 0.31],
        [-0.3, 0, 0.66, 0.41, 0.4],
        [0.02, 0, 0.67, 0.43, 0.41],
        [0.32, 0, 0.71, 0.38, 0.37],
        [0.54, 0, 0.76, 0.28, 0.29],
        [0.66, 0, 0.78, 0.14, 0.16],
      ],
      (y, _x, up) => mix(mix(coat, dark, up * 0.55 + (y > 0.3 ? 0.25 : 0)), pale, -up * 0.55),
    ).rotateX(-Math.PI / 2),
    skin([[0, 0, 0, 0.08, 0.08], [0.14, 0, 0, 0.18, 0.18], [0.36, 0, 0, 0.2, 0.2], [0.54, 0, 0, 0.15, 0.15], [0.68, 0, 0, 0.04, 0.04]], (y) => (y > 0.38 ? dark : coat), 10).rotateX(Math.PI / 2 - 0.35).translate(0, 0.76, 0.58),
  ];
  const at: V = [0, 0.02, -0.22],
    face = [
      blob(coat, [0, 0, 0], [0.27, 0.235, 0.22]),
      // Pale cheeks and brow round the mask.
      ...[-1, 1].flatMap((s) => [
        blob(pale, [s * 0.17, -0.06, -0.08], [0.13, 0.12, 0.12]),
        blob(dark, [s * 0.115, 0.01, -0.165], [0.088, 0.068, 0.05], s * 0.5),
        blob(ink, [s * 0.1, 0.022, -0.212], [0.03, 0.035, 0.02]),
        blob(white, [s * 0.1 + 0.01, 0.036, -0.23], [0.01, 0.011, 0.007]),
        blob(pale, [s * 0.085, 0.115, -0.14], [0.07, 0.04, 0.06], s * 0.3),
        blob(dark, [s * 0.19, 0.2, 0.02], [0.075, 0.08, 0.045]),
        blob(pale, [s * 0.188, 0.195, -0.022], [0.042, 0.048, 0.02]),
      ]),
      blob(pale, [0, -0.06, -0.225], [0.085, 0.062, 0.1]),
      blob(ink, [0, -0.028, -0.325], [0.036, 0.027, 0.024]),
    ];
  for (const g of face) g.scale(1.12, 1.12, 1.12).translate(...at);
  const ruff = [blob(coat, [0, -0.14, 0.02], [0.29, 0.26, 0.24]), blob(red, [0, -0.13, -0.1], [0.255, 0.075, 0.2])];
  const { fore, hind } = deerBones,
    fur = (v: number) => mix(coat, dark, 0.4 + v * 0.6),
    sock = () => dark,
    cannon = (long: number) => join([bone(long, [[-0.08, 0.06, 0.06], [0, 0.085, 0.09], [0.9, 0.08, 0.085]], sock), blob(dark, [0, -long + 0.03, -0.04], [0.09, 0.05, 0.12])]);
  return {
    torso: join(torso),
    head: join([...ruff, ...face]),
    foreUpper: bone(fore.upper, [[-0.1, 0.1, 0.12], [0, 0.13, 0.15], [1, 0.1, 0.11], [1.15, 0.03, 0.04]], fur),
    foreLower: bone(fore.lower, [[-0.1, 0.07, 0.08], [0.1, 0.1, 0.11], [1, 0.085, 0.09], [1.1, 0.02, 0.02]], sock),
    foreCannon: cannon(fore.cannon),
    hindUpper: bone(hind.upper, [[-0.1, 0.11, 0.14], [0, 0.15, 0.19], [1, 0.11, 0.13], [1.15, 0.03, 0.04]], fur),
    hindLower: bone(hind.lower, [[-0.1, 0.08, 0.09], [0.1, 0.11, 0.12], [1, 0.085, 0.09], [1.1, 0.02, 0.02]], sock),
    hindCannon: cannon(hind.cannon),
  };
}
