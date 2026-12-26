import * as T from "three";
import { blob, join, mix, rod, skin } from "./body-shapes";
import { alpine as p } from "./palette";

// A young harbour seal: a spindle of spotted grey fur, pale below, that rests
// on its belly with its head up, great dark eyes, whiskers, and small flippers
// before and behind. Its nose is toward -z.
export type SealPose = {
  // How high it holds its head, 0..1; how much it claps, and beats its tail.
  lift: number;
  clap: number;
  wag: number;
};
/** pup: still in its white fur. */
export function sealFigure(coat: T.Material, pup = false) {
  const grey = new T.Color(pup ? p.white : p.seal),
    pale = new T.Color(p.sealPale),
    dark = new T.Color(p.basalt),
    ink = new T.Color(p.plume),
    white = new T.Color(p.white);
  const whole = new T.Group(),
    turned = new T.Group(),
    head = new T.Group(),
    part = (g: T.BufferGeometry, to: T.Object3D, x: number, y: number, z: number) => {
      const m = new T.Mesh(g, coat);
      m.position.set(x, y, z);
      to.add(m);
      return m;
    };
  whole.add(turned);
  const spots = Array.from({ length: 11 }, (_, i) => {
    const y = -0.35 + 0.085 * i,
      a = 0.9 + 1.35 * ((i * 0.618) % 1);
    return blob(mix(grey, dark, pup ? 0.06 : 0.45), [0.3 * Math.cos(a) * (1 - 0.6 * Math.abs(y)), 0.34 + 0.235 * Math.sin(a) * (1 - 0.5 * Math.abs(y)), y], [0.055, 0.025, 0.07], 0, [6, 5]);
  });
  part(
    join([
      skin(
        [[-0.95, 0, 0.16, 0.06, 0.05], [-0.7, 0, 0.2, 0.15, 0.14], [-0.35, 0, 0.29, 0.29, 0.27], [0, 0, 0.33, 0.34, 0.31], [0.35, 0, 0.36, 0.29, 0.28], [0.6, 0, 0.42, 0.21, 0.22], [0.72, 0, 0.46, 0.12, 0.14]],
        (_y, _x, up) => mix(grey, pale, Math.max(0, -up * 1.3 + 0.1)),
      ).rotateX(-Math.PI / 2),
      ...spots,
    ]),
    turned,
    0,
    0,
    0,
  );
  head.position.set(0, 0.47, -0.62);
  turned.add(head);
  part(
    join([
      blob(grey, [0, 0.1, -0.08], [0.2, 0.19, 0.2]),
      blob(pale, [0, 0.04, -0.23], [0.125, 0.09, 0.11]),
      blob(ink, [0, 0.085, -0.335], [0.04, 0.028, 0.02]),
      ...[-1, 1].flatMap((s) => [
        blob(ink, [s * 0.1, 0.145, -0.225], [0.05, 0.06, 0.04]),
        blob(white, [s * 0.1 + 0.014, 0.17, -0.262], [0.015, 0.017, 0.01]),
        ...[0, 1, 2].map((k) => rod([s * 0.07, 0.05 - 0.012 * k, -0.31], [s * 0.24, 0.07 - 0.05 * k, -0.33], 0.007, 0.004, dark)),
      ]),
    ]),
    head,
    0,
    0,
    0,
  );
  const flipper = (s: number) => join([blob(mix(grey, dark, 0.25), [s * 0.16, 0, 0.05], [0.18, 0.035, 0.09], 0, [8, 5]), blob(dark, [s * 0.31, 0, 0.07], [0.05, 0.03, 0.07], 0, [6, 5])]);
  const fore = [-1, 1].map((s) => part(flipper(s), turned, s * 0.26, 0.2, -0.32)),
    hind = [-1, 1].map((s) => part(blob(mix(grey, dark, 0.25), [s * 0.1, 0, 0.2], [0.13, 0.04, 0.26], 0, [8, 5]), turned, s * 0.05, 0.17, 0.9));
  return {
    whole,
    turned,
    pose(t: number, { lift, clap, wag }: SealPose) {
      head.rotation.set(0.45 * lift, 0.22 * Math.sin(t * 1.1), 0.1 * Math.sin(t * 1.7));
      fore.forEach((m, k) => {
        const s = k ? 1 : -1;
        m.rotation.set(0, s * (0.4 - 0.5 * clap), s * (-0.35 + 0.8 * clap * (0.5 + 0.5 * Math.sin(t * 11))));
      });
      hind.forEach((m, k) => m.rotation.set(0.15, (k ? 1 : -1) * 0.22 + 0.4 * wag * Math.sin(t * 7), 0));
    },
  };
}
