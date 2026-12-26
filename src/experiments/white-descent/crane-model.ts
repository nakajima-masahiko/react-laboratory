import * as T from "three";
import { blob, join, mix, rod, skin } from "./body-shapes";
import { blade } from "./eagle-model";
import { alpine as p } from "./palette";
import { smooth } from "./traps";

// The red-crowned crane, which flies ahead with its neck stretched out and
// its legs behind, and stands on them where it waits. White all over, but for
// the black neck and the black feathers of the arm, that lie over its tail
// when the wings are folded. The nose is toward -z.
const SCALE = 1.9;
const HIGH = 2.7;

export function craneFigure(coat: T.Material) {
  const white = new T.Color(p.white),
    shade = new T.Color(p.rimeShade),
    black = new T.Color(p.plume),
    red = new T.Color(p.crown),
    bill = new T.Color(p.antler);
  const whole = new T.Group();
  whole.scale.setScalar(SCALE);
  const part = (g: T.BufferGeometry, to: T.Object3D, at: [number, number, number] = [0, 0, 0]) => {
    const o = new T.Group();
    o.position.set(...at);
    o.add(new T.Mesh(g, coat));
    to.add(o);
    return o;
  };
  const trunk = new T.Group();
  whole.add(trunk);
  // The breast in front, the tail behind.
  const body = skin(
    [
      [-0.4, 0, 0.02, 0.03, 0.02],
      [-0.26, 0, 0, 0.1, 0.075],
      [-0.05, 0, 0, 0.15, 0.14],
      [0.16, 0, 0, 0.13, 0.13],
      [0.3, 0, 0.03, 0.06, 0.065],
    ],
    (_y, _x, up) => mix(white, shade, -up * 0.7),
  ).rotateX(-Math.PI / 2);
  part(body, trunk);
  // The neck, black below its white nape; the head with its red crown.
  const neck = part(
    join([
      rod([0, 0, 0], [0, 0.015, -0.22], 0.058, 0.04, white),
      rod([0, 0.015, -0.2], [0, 0.02, -0.52], 0.042, 0.03, black),
      blob(white, [0, 0.055, -0.5], [0.032, 0.026, 0.1]),
      blob(black, [0, 0.03, -0.58], [0.046, 0.046, 0.075]),
      blob(red, [0, 0.066, -0.585], [0.03, 0.022, 0.045]),
      rod([0, 0.028, -0.64], [0, 0.012, -0.82], 0.02, 0.006, bill),
      ...[-1, 1].map((s) => blob(white, [s * 0.043, 0.042, -0.605], [0.008, 0.01, 0.01])),
    ]),
    trunk,
    [0, 0.03, -0.27],
  );
  const legs = [-1, 1].map((s) =>
    part(join([rod([0, 0, 0], [0, 0, 0.32], 0.026, 0.014, black), rod([0, 0, 0.32], [0, 0, 0.66], 0.013, 0.011, black), rod([0, 0, 0.66], [0, -0.09, 0.7], 0.012, 0.006, black)]), trunk, [s * 0.055, -0.07, 0.14]),
  );
  // The arm carries the black feathers, the hand white fingers.
  const ARM = 0.52;
  const wings = [-1, 1].map((s) => {
    const arm = part(
      join([
        blade([[0, -0.17, 0.2], [0.2, -0.2, 0.22], [0.4, -0.2, 0.2], [ARM, -0.18, 0.18]], s, () => white),
        blade([[0, 0.12, 0.38], [0.2, 0.13, 0.42], [0.4, 0.12, 0.38], [ARM, 0.12, 0.3]], s, () => black),
      ]),
      trunk,
      [s * 0.08, 0.06, -0.06],
    );
    const hand = part(
      join([
        blade([[0, -0.18, 0.22], [0.2, -0.15, 0.18], [0.36, -0.1, 0.1]], s, () => white),
        ...[0, 1, 2, 3].map((i) => {
          const z = -0.11 + i * 0.075,
            out = 0.68 - Math.abs(i - 0.8) * 0.07;
          return blade([[0.26, z - 0.035, z + 0.045], [0.5, z - 0.03 + i * 0.02, z + 0.035 + i * 0.02], [out, z + i * 0.04, z + 0.014 + i * 0.04]], s, () => (i ? white : shade));
        }),
      ]),
      arm,
      [s * ARM, 0, 0],
    );
    return { arm, hand, s };
  });
  return {
    whole,
    pose({ i, time, run, lean, glad, calm }: { i: number; time: number; run: number; lean: number; glad: number; calm: boolean }) {
      // Off the ground as soon as it moves.
      const up = smooth(run * 1.6),
        t = calm ? 0 : time * 4.6 + i * 1.9,
        // Beats, with a glide now and then.
        beat = up * (0.35 + 0.65 * smooth(Math.sin(time * 0.7 + i * 2) * 2 + 1)),
        flap = Math.sin(t) * 0.62 * beat,
        // Alight, it bows and lifts its wings a little: its dance.
        dance = (1 - up) * (calm ? 0 : Math.max(0, Math.sin(time * 1.3 + i * 2)));
      // In flight it climbs a little: its back is toward whoever follows.
      trunk.rotation.set(0.32 * up - 0.5 * (1 - up), 0, -lean * 1.1);
      neck.rotation.x = (1 - up) * (1.55 - 0.9 * dance) + (0.05 * Math.sin(t + 1) - 0.14) * up;
      legs.forEach((l, k) => (l.rotation.x = (1 - up) * (Math.PI / 2 + 0.5) + 0.05 * Math.sin(t + k) * up));
      for (const { arm, hand, s } of wings) {
        // Folded: back along the body, the hand under the arm.
        const fold = (1 - up) * (1 - 0.6 * dance);
        arm.rotation.set(0, -s * 1.25 * fold, s * (up * (0.14 + flap) + (1 - up) * 0.7 * dance), "ZYX");
        hand.rotation.set(0, -s * 1.7 * fold * 0.2, s * (up * (-0.05 + Math.sin(t - 0.8) * 0.5 * beat)));
        hand.scale.setScalar(1 - 0.75 * fold);
      }
      const stand = 0.72 * SCALE * (1 - up);
      return stand + up * (HIGH + 0.5 * glad - (calm ? 0 : 0.14 * Math.sin(t) * beat));
    },
  };
}

/** A long-tailed tit of the north: a ball of white down with a stub of a bill
 *  and black eyes. It looks toward -z. */
export function titShape() {
  const white = new T.Color(p.white),
    black = new T.Color(p.plume),
    rose = new T.Color(p.macaqueFace);
  return join([
    blob(white, [0, 0.1, 0], [0.105, 0.105, 0.11]),
    blob(white, [0, 0.19, -0.035], [0.085, 0.078, 0.082]),
    ...[-1, 1].flatMap((s) => [
      blob(black, [s * 0.036, 0.197, -0.109], [0.011, 0.013, 0.01], 0, [6, 5]),
      blob(black, [s * 0.088, 0.115, 0.045], [0.03, 0.055, 0.08], 0, [6, 5]),
      blob(rose, [s * 0.092, 0.145, 0.03], [0.018, 0.022, 0.035], 0, [6, 5]),
      rod([s * 0.03, 0.02, -0.02], [s * 0.034, -0.02, -0.05], 0.007, 0.005, black),
    ]),
    rod([0, 0.183, -0.112], [0, 0.178, -0.136], 0.011, 0.003, black),
    rod([0, 0.1, 0.09], [0, 0.17, 0.32], 0.022, 0.014, black),
  ]);
}
