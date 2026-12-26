import * as T from "three";
import { blob, join, mix, rod } from "./body-shapes";
import { alpine as p } from "./palette";

// The one with the large feet: a great soft heap of white fur, a face of blue
// skin with wide eyes, two small teeth and a shy smile. Its face is toward -z.
export type YetiPose = {
  // 0 stands, 1 sits on its seat with its feet ahead of it.
  sit: number;
  // How much it waves both arms, and how far it turns its head (rad).
  wave: number;
  look: number;
};
export function yetiFigure(coat: T.Material) {
  const fur = new T.Color(p.yeti),
    shade = new T.Color(p.yetiShade),
    hide = new T.Color(p.yetiSkin),
    white = new T.Color(p.white),
    ink = new T.Color(p.plume),
    red = new T.Color(p.coral);
  /** Tufts of fur that hang from a lump of it. */
  const shag = ([x, y, z]: number[], [a, b, d]: number[], rows: number, n: number, long: number) =>
    Array.from({ length: rows * n }, (_, i) => {
      const row = Math.floor(i / n),
        v = 0.75 - (1.5 * row) / Math.max(1, rows - 1),
        w = ((i % n) + (row % 2) / 2) * ((2 * Math.PI) / n),
        q = Math.sqrt(1 - v * v * 0.8),
        at = [x + a * q * Math.cos(w), y + b * v, z + d * q * Math.sin(w)] as [number, number, number];
      return rod(at, [at[0] + 0.14 * long * Math.cos(w), at[1] - long, at[2] + 0.14 * long * Math.sin(w)], long * 0.5, 0.02, mix(fur, shade, (i % 3) * 0.28));
    });
  const whole = new T.Group(),
    turned = new T.Group(),
    head = new T.Group(),
    part = (g: T.BufferGeometry, to: T.Object3D, at: [number, number, number]) => {
      const m = new T.Mesh(g, coat);
      m.position.set(...at);
      to.add(m);
      return m;
    };
  whole.add(turned);
  part(
    join([
      blob(fur, [0, 0, 0], [0.6, 0.66, 0.5]),
      blob(mix(fur, white, 0.6), [0, -0.08, -0.12], [0.42, 0.48, 0.42]),
      ...shag([0, 0, 0], [0.58, 0.62, 0.48], 4, 10, 0.34),
      // A scarf that somebody lost.
      blob(red, [0, 0.56, -0.04], [0.42, 0.11, 0.38]),
      rod([0.2, 0.55, 0.28], [0.42, 0.4, 0.95], 0.1, 0.13, red),
    ]),
    turned,
    [0, 0.98, 0],
  );
  head.position.set(0, 1.62, -0.06);
  turned.add(head);
  const face = [
    blob(fur, [0, 0.14, 0], [0.42, 0.42, 0.38]),
    ...shag([0, 0.14, 0.05], [0.4, 0.4, 0.34], 3, 9, 0.27),
    blob(hide, [0, 0.1, -0.24], [0.3, 0.27, 0.19]),
    blob(mix(hide, white, 0.25), [0, 0.0, -0.36], [0.17, 0.12, 0.12]),
    blob(ink, [0, 0.075, -0.475], [0.06, 0.04, 0.03]),
    blob(ink, [0, -0.055, -0.45], [0.105, 0.032, 0.03]),
    ...[-1, 1].flatMap((s) => [
      blob(white, [s * 0.125, 0.19, -0.375], [0.088, 0.1, 0.07]),
      blob(ink, [s * 0.115, 0.185, -0.435], [0.045, 0.056, 0.03]),
      blob(white, [s * 0.115 + 0.018, 0.208, -0.46], [0.015, 0.017, 0.01]),
      blob(white, [s * 0.055, -0.065, -0.47], [0.02, 0.032, 0.016]),
      blob(shade, [s * 0.14, 0.32, -0.34], [0.12, 0.035, 0.06], -s * 0.25),
      blob(hide, [s * 0.42, 0.14, 0], [0.08, 0.1, 0.05]),
    ]),
    // A tuft that stands up.
    ...[-1, 0, 1].map((s) => rod([s * 0.05, 0.5, 0], [s * 0.14, 0.78, 0.04], 0.07, 0.01, fur)),
  ];
  part(join(face), head, [0, 0, 0]);
  const limb = (long: number, thick: number, end: T.BufferGeometry[]) => join([rod([0, 0, 0], [0, -long, 0], thick * 1.15, thick * 0.85, fur), ...shag([0, -long * 0.5, 0], [thick, long * 0.5, thick], 3, 6, 0.17), ...end]);
  const arms = [-1, 1].map((s) => part(limb(0.78, 0.17, [blob(hide, [0, -0.86, -0.02], [0.13, 0.16, 0.09]), blob(hide, [-s * 0.12, -0.8, -0.03], [0.05, 0.08, 0.05])]), turned, [s * 0.52, 1.38, 0]));
  const legs = [-1, 1].map((s) => part(limb(0.44, 0.2, [blob(hide, [0, -0.5, -0.16], [0.2, 0.1, 0.36]), ...[-1, 0, 1].map((k) => blob(mix(hide, white, 0.2), [k * 0.12, -0.5, -0.5], [0.065, 0.07, 0.07]))]), turned, [s * 0.27, 0.56, 0]));
  return {
    whole,
    turned,
    pose(t: number, { sit, wave, look }: YetiPose) {
      turned.position.y = -0.36 * sit;
      legs.forEach((m, k) => m.rotation.set(1.42 * sit, 0, (k ? 1 : -1) * (0.08 + 0.18 * sit)));
      arms.forEach((m, k) => {
        const s = k ? 1 : -1;
        m.rotation.set(0.35 * sit * (1 - wave), 0, s * (0.22 + 2.35 * wave + 0.28 * wave * Math.sin(t * 8 + k)));
      });
      head.rotation.set(0.05 * Math.sin(t * 2.1), look, 0.08 * Math.sin(t * 1.4));
    },
  };
}
