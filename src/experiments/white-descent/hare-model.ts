import * as T from "three";
import { blob, join, mix, rod, skin } from "./body-shapes";
import { hareAt, type Hare } from "./comers";
import type { Descent } from "./engine";
import { alpine as p } from "./palette";

// The mountain hare in its winter coat: white but for the black tips of its
// ears, round behind, with long hind feet that swing past the fore ones at
// every bound. It sits up and listens beside the run, crosses it in long
// leaps with its ears laid back, and sits up again on the other side.
const SCALE = 2.3;
/** Metres in one bound, and how high it goes. */
const BOUND = 3.4;
const RISE = 0.75;

function shapes() {
  const white = new T.Color(p.white),
    shade = new T.Color(p.trail),
    dark = new T.Color(p.dark),
    blush = new T.Color(p.troutBlush);
  // Lit from above, blue in its own shadow, so that it stands out on snow.
  const fur = (up: number) => mix(shade, white, 0.62 + up * 0.55);
  // Built upright and laid down, nose to -z: [forward, across, up, w, h].
  const body = skin(
    [
      [-0.3, 0, 0.2, 0.05, 0.06],
      [-0.25, 0, 0.21, 0.125, 0.14],
      [-0.12, 0, 0.22, 0.165, 0.185],
      [0.03, 0, 0.21, 0.145, 0.16],
      [0.17, 0, 0.21, 0.115, 0.13],
      [0.27, 0, 0.24, 0.085, 0.1],
      [0.33, 0, 0.27, 0.04, 0.05],
    ],
    (_y, _x, up) => fur(up),
  );
  body.rotateX(-Math.PI / 2);
  const parts = [body, blob(white, [0, 0.27, 0.31], [0.06, 0.07, 0.055])];
  for (const side of [-1, 1]) parts.push(blob(white, [side * 0.1, 0.18, 0.14], [0.075, 0.13, 0.14]));
  // The head about its nape: a round skull, full cheeks, eyes at the sides.
  const face = [
    blob(white, [0, 0.03, -0.06], [0.088, 0.092, 0.11]),
    blob(white, [0, 0, -0.145], [0.056, 0.052, 0.06]),
    blob(blush, [0, 0.018, -0.203], [0.016, 0.012, 0.01]),
  ];
  for (const side of [-1, 1])
    face.push(
      blob(white, [side * 0.05, -0.01, -0.09], [0.045, 0.05, 0.06]),
      blob(dark, [side * 0.078, 0.05, -0.095], [0.016, 0.026, 0.024]),
      blob(white, [side * 0.09, 0.06, -0.103], [0.006, 0.007, 0.007]),
    );
  const ear = skin(
    [
      [0, 0, 0, 0.022, 0.018],
      [0.07, 0, 0, 0.04, 0.02],
      [0.17, 0, 0, 0.042, 0.018],
      [0.215, 0, 0, 0.034, 0.016],
      [0.22, 0, 0, 0.033, 0.016],
      [0.28, 0, 0, 0.008, 0.008],
    ],
    // A pink hollow in front, black at the tip.
    (y, x, back) => (y > 0.216 ? dark : back < -0.3 && Math.abs(x) < 0.8 ? mix(white, blush, 0.55) : white),
  );
  return {
    trunk: join(parts),
    head: join(face),
    ear,
    fore: join([rod([0, 0.03, 0], [0, -0.17, 0], 0.04, 0.026, white), blob(white, [0, -0.18, -0.02], [0.03, 0.022, 0.045])]),
    hind: join([
      rod([0, 0, 0], [0, -0.11, 0.05], 0.06, 0.032, white),
      blob(white, [0, -0.125, -0.03], [0.036, 0.026, 0.115]),
    ]),
  };
}

/** Makes hares in the scene, with their joints. */
export function hareFigures(scene: T.Scene, coat: T.Material, dusk: T.Material) {
  const shape = shapes(),
    disc = new T.CircleGeometry(1, 18);
  disc.rotateX(-Math.PI / 2);
  const part = (to: T.Object3D, g: T.BufferGeometry, x: number, y: number, z: number, m: T.Material = coat) => {
    const o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    to.add(o);
    return o;
  };
  return () => {
    const whole = new T.Group(),
      shadow = part(scene, disc, 0, 0, 0, dusk),
      // The trunk turns about its haunches.
      trunk = new T.Group();
    whole.rotation.order = "YXZ";
    whole.scale.setScalar(SCALE);
    trunk.position.set(0, 0.17, 0.14);
    scene.add(whole);
    whole.add(trunk);
    part(trunk, shape.trunk, 0, -0.17, -0.14);
    const head = part(trunk, shape.head, 0, 0.13, -0.44);
    return {
      whole,
      shadow,
      trunk,
      head,
      ears: [-1, 1].map((side) => part(head, shape.ear, side * 0.036, 0.1, -0.03)),
      fore: [-1, 1].map((side) => part(trunk, shape.fore, side * 0.06, 0.02, -0.34)),
      hind: [-1, 1].map((side) => part(whole, shape.hind, side * 0.105, 0.15, 0.13)),
    };
  };
}
type HareFigure = ReturnType<ReturnType<typeof hareFigures>>;
/** Puts its limbs where they are in a bound (swing: 1 stretched out, -1 drawn
 *  together) or, not running, sitting up. */
export function bendHare(o: HareFigure, run: boolean, swing: number, twitch: (k: number) => number) {
  o.trunk.rotation.x = run ? 0.28 * swing : 0.5;
  o.head.rotation.x = run ? -0.2 * swing : -0.45;
  o.ears.forEach((e, k) => e.rotation.set(run ? 1.15 + 0.15 * swing : 0.18 + twitch(k), 0, k ? -0.16 : 0.16));
  for (const f of o.fore) {
    f.rotation.x = run ? 0.9 * swing : -0.5;
    f.scale.y = run ? 1 : 1.55;
  }
  for (const f of o.hind) f.rotation.x = run ? -1.0 * swing : 0;
}

export function hareScenery(scene: T.Scene, r: Descent, hares: readonly Hare[], materials: T.Material[]) {
  const coat = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    dusk = new T.MeshBasicMaterial({
      color: p.ink,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
  materials.push(coat, dusk);
  const all = hares.map(hareFigures(scene, coat, dusk));
  // Where there are many, those far off, no more than a dot, are left out.
  const sight = hares.length > 6 ? 130 : 230;
  return () =>
    hares.forEach((h, i) => {
      const o = all[i],
        here = hareAt(h, r.come(h)),
        near = here.z > r.z - 40 && here.z < r.z + sight;
      o.whole.visible = o.shadow.visible = near;
      if (!near) return;
      const run = here.u > 0 && here.u < 1,
        // Whole bounds from end to end, so that it lands where it stops.
        long = Math.hypot(h.to.x - h.from.x, h.to.z - h.from.z),
        beat = (here.way / long) * Math.round(long / BOUND) * 2 * Math.PI,
        up = run ? RISE * (1 - Math.cos(beat)) * 0.5 : 0,
        swing = run && !r.options.lowMotion ? Math.sin(beat) : 0,
        base = r.ground(here.x, here.z);
      // On its way it looks where it goes; sitting, across the run and uphill.
      const across = Math.sign(h.to.x - h.from.x) * (here.u < 1 ? 1 : -1),
        ahead = Math.atan2(h.from.x - h.to.x, h.from.z - h.to.z),
        // One that goes to and fro turns on the spot, by way of looking uphill.
        yaw = h.leg
          ? ahead + (here.back ? 1 : 0) * Math.PI + (here.back === ahead > 0 ? 1 : -1) * (1 - here.turn) * Math.PI
          : run
            ? ahead
            : Math.atan2(-across, 0.7);
      o.whole.position.set(here.x, base + up, here.z);
      o.whole.rotation.set(0, yaw, 0);
      const slope = (r.ground(here.x + 1, here.z) - r.ground(here.x - 1, here.z)) / 2;
      o.shadow.position.set(here.x, base + 0.05, here.z);
      o.shadow.rotation.set(Math.atan((r.ground(here.x, here.z - 1) - r.ground(here.x, here.z + 1)) / 2), 0, Math.atan(slope));
      o.shadow.scale.setScalar(0.62 - 0.2 * up);
      // Stretched out as it springs, drawn together as it comes down.
      bendHare(o, run, swing, (k) => (r.options.lowMotion ? 0 : 0.12 * Math.max(0, Math.sin(r.time * 2.3 + i + k * 2) - 0.7)));
    });
}
