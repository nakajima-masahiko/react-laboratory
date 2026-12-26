import * as T from "three";
import type { V } from "./bear-pose";
import { blob, bone, join, mix, rod, skin } from "./body-shapes";
import type { HoofedShapes } from "./hoofed";
import { alpine as p } from "./palette";
import { deerBones } from "./reindeer-pose";

// The yak: a high hump over the shoulders, a low broad head with horns that
// curve out and up, a skirt of long hair down to its knees, and the tail of a
// horse. A calf is woollier, with buds for horns and a red tassel at each ear;
// the grown ones may carry a load under a woven blanket.
export function yakShapes(calf: boolean, load?: string): HoofedShapes {
  const coat = new T.Color(calf ? p.yakLight : p.yak),
    dark = new T.Color(p.yak).multiplyScalar(0.7),
    tip = new T.Color(p.yakLight),
    white = new T.Color(p.white),
    muzzle = new T.Color(p.serowPale),
    ink = new T.Color(p.plume),
    horn = new T.Color(p.antler),
    red = new T.Color(p.flagRed);
  // The trunk, built upright and laid down: [along, across, up, w, h].
  const torso = [
    skin(
      [
        [-0.68, 0, 0.88, 0.1, 0.12],
        [-0.58, 0, 0.87, 0.25, 0.26],
        [-0.34, 0, 0.84, 0.32, 0.32],
        [-0.04, 0, 0.84, 0.34, 0.34],
        [0.24, 0, 0.92, 0.33, 0.38],
        [0.44, 0, 0.95, 0.28, 0.36],
        [0.6, 0, 0.92, 0.2, 0.26],
        [0.7, 0, 0.92, 0.11, 0.15],
      ],
      (_y, _x, up) => mix(coat, dark, up * 0.6),
    ).rotateX(-Math.PI / 2),
  ];
  // The skirt: locks that hang all round, uneven at the hem.
  const locks: number[] = [],
    tint: number[] = [];
  for (const s of [-1, 1])
    for (let i = 0; i < 9; i++) {
      const z = -0.6 + i * 0.145,
        low = (calf ? 0.42 : 0.27) + 0.07 * ((i * 7) % 3),
        out = 0.27 + 0.07 * Math.sin((Math.PI * (i + 0.5)) / 9);
      const [a, b, d, e]: V[] = [[s * out, 0.86, z - 0.02], [s * out, 0.86, z + 0.17], [s * (out + 0.035), low, z + 0.11], [s * (out + 0.05), low + 0.1, z - 0.02]];
      for (const v of s > 0 ? [a, b, d, a, d, e] : [b, a, d, d, a, e]) {
        locks.push(...v);
        const k = v[1] < 0.8 ? mix(coat, tip, calf ? 0.1 : 0.6) : coat;
        tint.push(k.r, k.g, k.b);
      }
    }
  const n = locks.length / 3,
    skirt = new T.BufferGeometry();
  skirt.setAttribute("position", new T.Float32BufferAttribute(locks, 3));
  skirt.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
  skirt.setIndex(Array.from({ length: n }, (_, i) => i));
  skirt.computeVertexNormals();
  torso.push(skirt, rod([0, 1.0, 0.66], [0, 0.62, 0.82], 0.05, 0.09, coat), blob(calf ? tip : dark, [0, 0.52, 0.83], [0.11, 0.2, 0.1]));
  if (load) {
    const cloth = new T.Color(load),
      gold = new T.Color(p.flagYellow);
    torso.push(blob(cloth, [0, 1.12, 0.08], [0.36, 0.14, 0.34]), blob(gold, [0, 1.13, 0.08], [0.365, 0.12, 0.06]));
    for (const s of [-1, 1]) torso.push(blob(new T.Color(p.cod), [s * 0.44, 0.93, 0.08], [0.17, 0.22, 0.3]), blob(cloth, [s * 0.46, 0.98, 0.08], [0.17, 0.19, 0.1]));
  }
  // The head hangs low before the hump.
  const crown: V = [0, 0.06, -0.33],
    TILT = 0.75,
    on = (x: number, d: number, u: number): V => [x, u * Math.cos(TILT) - d * Math.sin(TILT), -d * Math.cos(TILT) - u * Math.sin(TILT)];
  const neck = skin([[-0.16, 0, 0, 0.2, 0.26], [0.08, 0, 0, 0.2, 0.26], [0.26, 0, 0, 0.16, 0.19], [0.36, 0, 0, 0.09, 0.1]], (_y, _x, back) => mix(coat, dark, back)).rotateX(-1.35);
  const face = [
    skin(
      [[-0.12, 0, 0, 0.08, 0.08], [-0.02, 0, 0, 0.15, 0.14], [0.12, 0, 0, 0.14, 0.13], [0.26, 0, -0.01, 0.105, 0.1], [0.36, 0, -0.015, 0.11, 0.085], [0.42, 0, -0.015, 0.07, 0.055]],
      (y, x, up) => (y > 0.24 ? muzzle : up > 0.5 && Math.abs(x) < 0.75 && calf ? white : mix(coat, dark, up * 0.4)),
    ).rotateX(-Math.PI / 2 - TILT),
    // The fringe.
    blob(calf ? tip : dark, on(0, 0.01, 0.13), [0.12, 0.07, 0.1]),
  ];
  for (const s of [-1, 1]) {
    face.push(
      blob(ink, on(s * 0.137, 0.12, 0.05), [0.03, 0.042, 0.038]),
      blob(white, on(s * 0.158, 0.125, 0.068), [0.011, 0.012, 0.012]),
      blob(ink, on(s * 0.045, 0.415, 0.015), [0.018, 0.014, 0.018]),
      blob(coat, on(s * 0.22, -0.03, 0.02), [0.11, 0.045, 0.035], -s * 0.25),
    );
    if (calf) face.push(rod(on(s * 0.1, -0.03, 0.1), on(s * 0.13, -0.06, 0.18), 0.03, 0.015, horn), blob(red, on(s * 0.29, -0.02, -0.06), [0.035, 0.09, 0.035]));
    else
      face.push(
        rod(on(s * 0.1, -0.03, 0.07), on(s * 0.32, -0.04, 0.09), 0.045, 0.038, horn),
        rod(on(s * 0.31, -0.04, 0.085), on(s * 0.43, -0.08, 0.22), 0.038, 0.027, horn),
        rod(on(s * 0.43, -0.08, 0.215), on(s * 0.41, -0.16, 0.37), 0.027, 0.006, ink),
      );
  }
  for (const g of face) g.translate(...crown);
  // A bell on a red band.
  const bell = [blob(red, [0, -0.17, -0.1], [0.19, 0.05, 0.12]), blob(new T.Color(p.amber), [0, -0.27, -0.14], [0.06, 0.07, 0.06])];
  const { fore, hind } = deerBones,
    fur = () => coat,
    cannon = (long: number) => join([bone(long, [[-0.08, 0.05, 0.05], [0, 0.07, 0.08], [0.5, 0.06, 0.065], [0.92, 0.065, 0.07]], fur), blob(ink, [0, -long + 0.03, -0.02], [0.075, 0.05, 0.085])]);
  return {
    torso: join(torso),
    head: join([neck, ...face, ...bell]),
    foreUpper: bone(fore.upper, [[-0.25, 0.1, 0.13], [0, 0.14, 0.18], [0.5, 0.125, 0.15], [1, 0.09, 0.1], [1.15, 0.03, 0.04]], fur),
    foreLower: bone(fore.lower, [[-0.1, 0.07, 0.08], [0.1, 0.1, 0.11], [0.6, 0.08, 0.085], [1, 0.07, 0.075], [1.1, 0.02, 0.02]], fur),
    foreCannon: cannon(fore.cannon),
    hindUpper: bone(hind.upper, [[-0.25, 0.12, 0.16], [0, 0.17, 0.24], [0.5, 0.15, 0.2], [1, 0.1, 0.13], [1.15, 0.03, 0.04]], fur),
    hindLower: bone(hind.lower, [[-0.1, 0.08, 0.1], [0.1, 0.11, 0.13], [0.6, 0.075, 0.09], [1, 0.065, 0.075], [1.1, 0.02, 0.02]], fur),
    hindCannon: cannon(hind.cannon),
  };
}
