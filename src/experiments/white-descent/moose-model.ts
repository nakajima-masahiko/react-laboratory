import * as T from "three";
import type { V } from "./bear-pose";
import { blob, bone, join, mix, rod, skin } from "./body-shapes";
import type { HoofedShapes } from "./hoofed";
import { alpine as p } from "./palette";
import { deerBones } from "./reindeer-pose";

// The elk of Norway, a bull: the hump over its shoulders is its highest
// point, the head hangs low on a short neck with a long soft muzzle and a
// beard below, broad antlers like open hands, pale stockings on long legs.
export function mooseShapes(): HoofedShapes {
  const coat = new T.Color(p.moose),
    dark = new T.Color(p.mooseDark),
    pale = new T.Color(p.moosePale),
    horn = new T.Color(p.antler),
    ink = new T.Color(p.plume),
    white = new T.Color(p.white);
  const torso = skin(
    [
      [-0.68, 0, 0.92, 0.05, 0.08],
      [-0.6, 0, 0.94, 0.17, 0.21],
      [-0.4, 0, 0.93, 0.23, 0.26],
      [-0.1, 0, 0.92, 0.25, 0.28],
      [0.2, 0, 0.96, 0.25, 0.33],
      [0.42, 0, 1.02, 0.22, 0.36],
      [0.58, 0, 1.03, 0.17, 0.27],
      [0.7, 0, 1.02, 0.1, 0.16],
    ],
    (_y, _x, up) => mix(coat, dark, Math.max(0, -up) * 0.7),
  ).rotateX(-Math.PI / 2);
  const TOP: V = [0, 0.2, -0.42];
  const neck = [
    rod([0, 0.04, 0.12], [0, 0.18, -0.36], 0.23, 0.14, coat),
    // The beard under its throat.
    rod([0, 0.04, -0.44], [0, -0.24, -0.46], 0.055, 0.02, dark),
  ];
  const TILT = 0.62,
    on = (x: number, d: number, u: number): V => [x, u * Math.cos(TILT) - d * Math.sin(TILT), -d * Math.cos(TILT) - u * Math.sin(TILT)];
  const antler = (s: number) => {
    const at = (x: number, y: number, z: number): V => [s * x, y, z];
    const plate = new T.BufferGeometry(),
      v: number[] = [];
    // The palm, bent up like a cupped hand, and the points along its rim.
    const root = at(0.34, 0.2, 0.05),
      rim: V[] = [at(0.42, 0.24, -0.2), at(0.62, 0.36, -0.2), at(0.8, 0.5, -0.06), at(0.86, 0.56, 0.14), at(0.78, 0.5, 0.33), at(0.56, 0.36, 0.38)];
    const mid = at(0.6, 0.27, 0.1);
    for (const d of [0, 0.045])
      for (let i = 0; i < rim.length; i++) {
        const [a, b] = [rim[i], i + 1 < rim.length ? rim[i + 1] : root];
        for (const q of d ? [mid, b, a] : [mid, a, b]) v.push(q[0], q[1] - d, q[2]);
        if (!i) for (const q of d ? [mid, a, root] : [mid, root, a]) v.push(q[0], q[1] - d, q[2]);
      }
    plate.setAttribute("position", new T.Float32BufferAttribute(v, 3));
    plate.setAttribute("color", new T.Float32BufferAttribute(v.flatMap((_, i) => (i % 3 ? [] : [horn.r, horn.g, horn.b])), 3));
    plate.setIndex(v.flatMap((_, i) => (i % 3 ? [] : [i / 3])));
    plate.computeVertexNormals();
    return [
      plate,
      rod(at(0.07, 0.1, 0.04), root, 0.04, 0.042, horn),
      ...rim.slice(0, 5).map((e, i) => rod(e, [e[0] + s * (0.03 + 0.03 * i), e[1] + 0.17, e[2] + (i - 2) * 0.05], 0.034, 0.008, horn)),
    ];
  };
  const face = [
    skin(
      [[-0.12, 0, 0.01, 0.06, 0.08], [-0.02, 0, 0.01, 0.115, 0.125], [0.12, 0, 0, 0.1, 0.12], [0.28, 0, 0.0, 0.08, 0.1], [0.44, 0, 0.01, 0.092, 0.115], [0.56, 0, -0.02, 0.09, 0.105], [0.63, 0, -0.05, 0.05, 0.06]],
      (y, _x, up) => (y > 0.45 ? mix(coat, pale, 0.35 + 0.25 * -up) : mix(coat, dark, Math.max(0, up) * 0.35)),
    ).rotateX(-Math.PI / 2 - TILT),
    ...[-1, 1].flatMap((s) => [
      blob(ink, on(s * 0.1, 0.1, 0.055), [0.028, 0.04, 0.036]),
      blob(white, on(s * 0.122, 0.108, 0.07), [0.01, 0.011, 0.011]),
      blob(ink, on(s * 0.062, 0.6, 0.01), [0.024, 0.02, 0.026]),
      rod([s * 0.09, 0.06, 0.08], [s * 0.27, 0.1, 0.2], 0.06, 0.012, coat),
      ...antler(s),
    ]),
  ];
  for (const g of face) g.translate(...TOP);
  const { fore, hind } = deerBones,
    fur = (v: number) => mix(coat, dark, v * 0.4),
    leg = (v: number) => mix(dark, pale, Math.min(1, v * 1.6)),
    cannon = (long: number) => join([bone(long, [[-0.08, 0.045, 0.05], [0, 0.06, 0.07], [0.5, 0.045, 0.05], [0.9, 0.055, 0.062]], () => pale), blob(ink, [0, -long + 0.02, -0.02], [0.07, 0.045, 0.09])]);
  return {
    torso,
    head: join([...neck, ...face]),
    foreUpper: bone(fore.upper, [[-0.25, 0.1, 0.13], [0, 0.13, 0.18], [0.5, 0.11, 0.14], [1, 0.08, 0.09], [1.15, 0.03, 0.04]], fur),
    foreLower: bone(fore.lower, [[-0.1, 0.06, 0.07], [0.1, 0.085, 0.095], [0.6, 0.064, 0.07], [1, 0.058, 0.062], [1.1, 0.02, 0.02]], leg),
    foreCannon: cannon(fore.cannon),
    hindUpper: bone(hind.upper, [[-0.25, 0.11, 0.15], [0, 0.15, 0.22], [0.5, 0.13, 0.18], [1, 0.085, 0.11], [1.15, 0.03, 0.04]], fur),
    hindLower: bone(hind.lower, [[-0.1, 0.07, 0.09], [0.1, 0.09, 0.11], [0.6, 0.064, 0.076], [1, 0.054, 0.062], [1.1, 0.02, 0.02]], leg),
    hindCannon: cannon(hind.cannon),
  };
}
