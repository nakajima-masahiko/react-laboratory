import * as T from "three";
import type { V } from "./bear-pose";
import { blob, bone, join, mix, rod, skin } from "./body-shapes";
import type { HoofedShapes } from "./hoofed";
import { alpine as p } from "./palette";
import { deerBones } from "./reindeer-pose";

// Two animals of the Alps on the joints of reindeer-pose.ts: the Saint
// Bernard that shows the way, and the ibex that looks on from its rock.
const c = (s: string) => new T.Color(s);

/** Broad and shaggy: white, with a rust saddle, a dark mask, and the little
 *  barrel at its collar. Its nose toward -z, like all of them. */
export function bernardShapes(): HoofedShapes {
  const rust = c(p.bernard),
    white = c(p.white),
    dark = c(p.bernardDark);
  const torso = skin(
    [
      [-0.66, 0, 0.9, 0.09, 0.1],
      [-0.56, 0, 0.88, 0.22, 0.23],
      [-0.3, 0, 0.84, 0.27, 0.28],
      [0, 0, 0.82, 0.29, 0.31],
      [0.3, 0, 0.83, 0.31, 0.35],
      [0.52, 0, 0.88, 0.27, 0.31],
      [0.68, 0, 0.96, 0.15, 0.18],
    ],
    (y, _x, up) => (y > 0.5 || up < -0.35 ? white : mix(rust, dark, up * 0.35)),
  );
  torso.rotateX(-Math.PI / 2);
  // The tail in a plume, carried high.
  const tail = join([
    rod([0, 0.98, 0.6], [0, 1.2, 0.86], 0.07, 0.1, rust),
    rod([0, 1.2, 0.86], [0, 1.45, 0.9], 0.1, 0.06, rust),
    blob(white, [0, 1.48, 0.89], [0.065, 0.09, 0.065]),
  ]);
  const neck = skin(
    [
      [-0.12, 0, 0, 0.19, 0.2],
      [0.1, 0, 0, 0.19, 0.2],
      [0.28, 0, 0.01, 0.16, 0.17],
    ],
    (_y, _x, back) => (back > -0.1 ? rust : white),
  );
  neck.rotateX(-0.7);
  const at = (x: number, y: number, z: number): V => [x, 0.32 + y, -0.32 + z];
  const head = [
    blob(rust, at(0, 0.04, 0), [0.19, 0.18, 0.2]),
    // The blaze up the brow, the deep white muzzle, and the nose.
    blob(white, at(0, 0.08, -0.06), [0.06, 0.155, 0.17]),
    blob(white, at(0, -0.04, -0.2), [0.12, 0.11, 0.15]),
    blob(dark, at(0, 0.01, -0.345), [0.05, 0.038, 0.035]),
    blob(c(p.blossom), at(0, -0.15, -0.25), [0.045, 0.06, 0.03]),
  ];
  for (const s of [-1, 1])
    head.push(
      blob(dark, at(s * 0.19, 0.0, 0.03), [0.045, 0.15, 0.1], s * 0.16),
      blob(dark, at(s * 0.1, 0.06, -0.14), [0.065, 0.05, 0.05]),
      blob(c(p.lens), at(s * 0.1, 0.07, -0.175), [0.028, 0.032, 0.025]),
      blob(white, at(s * 0.106, 0.085, -0.195), [0.009, 0.009, 0.009]),
      blob(white, at(s * 0.07, -0.1, -0.2), [0.06, 0.09, 0.1]),
    );
  const collar = new T.TorusGeometry(0.19, 0.035, 7, 16);
  collar.rotateX(Math.PI / 2 - 0.75);
  collar.translate(0, 0.12, -0.11);
  collar.deleteAttribute("uv");
  collar.setAttribute("color", new T.Float32BufferAttribute(Array.from({ length: collar.getAttribute("position").count }, () => c(p.railRed).toArray()).flat(), 3));
  const wood = c(p.plank),
    hoop = c(p.amber);
  const barrel = [
    rod([-0.15, -0.1, -0.3], [0.15, -0.1, -0.3], 0.095, 0.095, wood),
    ...[-0.12, 0.08].map((x) => rod([x, -0.1, -0.3], [x + 0.04, -0.1, -0.3], 0.105, 0.105, hoop)),
  ];
  const { fore, hind } = deerBones;
  const paw = (long: number) =>
    join([bone(long, [[-0.08, 0.06, 0.06], [0, 0.075, 0.08], [0.5, 0.07, 0.075], [0.95, 0.075, 0.08]], () => white), blob(white, [0, -long + 0.04, -0.05], [0.085, 0.06, 0.115])]);
  const upper = (long: number, wide: number) => bone(long, [[-0.25, wide * 0.8, wide], [0, wide, wide * 1.35], [0.6, wide * 0.85, wide * 1.05], [1.1, wide * 0.5, wide * 0.5]], (v) => mix(rust, white, v * 1.4 - 0.5));
  const lower = (long: number) => bone(long, [[-0.1, 0.08, 0.09], [0.1, 0.1, 0.115], [0.7, 0.08, 0.085], [1.1, 0.04, 0.04]], () => white);
  return {
    torso: join([torso, tail]),
    head: join([neck, ...head, collar, ...barrel]),
    foreUpper: upper(fore.upper, 0.13),
    foreLower: lower(fore.lower),
    foreCannon: paw(fore.cannon),
    hindUpper: upper(hind.upper, 0.15),
    hindLower: lower(hind.lower),
    hindCannon: paw(hind.cannon),
  };
}

/** A stocky buck with great ribbed horns that sweep back over its shoulders. */
export function ibexShapes(): HoofedShapes {
  const coat = c(p.ibex),
    dark = c(p.ibexDark),
    pale = c(p.deerPale),
    horn = c(p.ibexHorn);
  const torso = skin(
    [
      [-0.64, 0, 0.9, 0.08, 0.1],
      [-0.54, 0, 0.88, 0.2, 0.22],
      [-0.25, 0, 0.82, 0.25, 0.27],
      [0.1, 0, 0.8, 0.26, 0.29],
      [0.42, 0, 0.86, 0.25, 0.31],
      [0.6, 0, 0.94, 0.17, 0.22],
      [0.68, 0, 0.98, 0.1, 0.13],
    ],
    (_y, _x, up) => (up < -0.55 ? pale : mix(coat, dark, up * 0.45)),
  );
  torso.rotateX(-Math.PI / 2);
  const neck = skin(
    [
      [-0.14, 0, 0, 0.15, 0.2],
      [0.12, 0, 0, 0.14, 0.17],
      [0.36, 0, 0.02, 0.1, 0.11],
    ],
    (y) => mix(coat, dark, 0.3 - y * 0.4),
  );
  neck.rotateX(-0.5);
  const at = (x: number, y: number, z: number): V => [x, 0.38 + y, -0.24 + z];
  const head = [
    blob(coat, at(0, 0, 0), [0.1, 0.11, 0.13]),
    blob(mix(coat, dark, 0.35), at(0, -0.07, -0.15), [0.07, 0.075, 0.13]),
    blob(dark, at(0, -0.09, -0.27), [0.045, 0.04, 0.03]),
    // The beard.
    rod(at(0, -0.12, -0.17), at(0, -0.28, -0.13), 0.035, 0.008, dark),
  ];
  for (const s of [-1, 1]) {
    head.push(blob(c(p.lens), at(s * 0.088, 0.02, -0.07), [0.02, 0.026, 0.026]), blob(coat, at(s * 0.14, 0.03, 0.05), [0.08, 0.035, 0.03], s * 0.3));
    // Along an arc: up, back and a little apart, thick with ridges.
    const arc = (u: number): V => at(s * (0.05 + 0.2 * u), 0.08 + 0.72 * Math.sin(u * 2.3), 0.02 + 0.46 * (1 - Math.cos(u * 2.3)));
    for (let i = 0; i < 9; i++) {
      const thick = 0.062 - 0.05 * (i / 9);
      head.push(rod(arc(i / 9), arc((i + 1) / 9), thick * 1.15, thick * 0.86, horn));
    }
  }
  const { fore, hind } = deerBones;
  const leg = (long: number, wide: number, tone: T.Color) => bone(long, [[-0.2, wide * 0.7, wide * 0.8], [0, wide, wide * 1.3], [0.6, wide * 0.75, wide * 0.9], [1.1, wide * 0.4, wide * 0.4]], (v) => mix(tone, dark, v * 0.6));
  const shank = (long: number) => join([bone(long, [[-0.08, 0.04, 0.04], [0, 0.05, 0.055], [0.95, 0.045, 0.05]], () => dark), blob(c(p.dark), [0, -long + 0.02, -0.02], [0.055, 0.04, 0.06])]);
  return {
    torso,
    head: join([neck, ...head]),
    foreUpper: leg(fore.upper, 0.11, coat),
    foreLower: leg(fore.lower, 0.075, coat),
    foreCannon: shank(fore.cannon),
    hindUpper: leg(hind.upper, 0.135, coat),
    hindLower: leg(hind.lower, 0.08, coat),
    hindCannon: shank(hind.cannon),
  };
}
