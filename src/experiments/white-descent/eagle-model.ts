import * as T from "three";
import type { V } from "./bear-pose";
import { blob, join, mix, rod, skin } from "./body-shapes";
import { eagleAt, type Eagle } from "./comers";
import type { Descent } from "./engine";
import { alpine as p } from "./palette";
import { smooth } from "./traps";

// The golden eagles of a course. Each wing bends at the wrist, and its tip
// ends in spread feathers. The shadow on the snow runs right below the bird:
// it shows where to steer when the height is hard to judge.
const SCALE = 1.65;
const ARM = 0.5;

/** A flat feathered blade: [out, front, back] for each rib, slightly arched. */
export function blade(ribs: [number, number, number][], side: number, tone: (out: number, back: boolean) => T.Color) {
  const at: number[] = [],
    tint: number[] = [],
    index: number[] = [];
  const THICK = 0.022;
  ribs.forEach(([x, front, back]) => {
    const mid = (front + back) / 2;
    for (const [z, y, b] of [
      [front, 0, false],
      [mid, THICK, false],
      [back, 0, true],
      [mid, -THICK, false],
    ] as const) {
      at.push(side * x, y, z);
      const c = tone(x, b);
      tint.push(c.r, c.g, c.b);
    }
  });
  const quad = (a: number, b: number, c: number, d: number) =>
    side > 0 ? index.push(a, c, b, b, c, d) : index.push(a, b, c, b, d, c);
  for (let i = 0; i + 1 < ribs.length; i++)
    for (let k = 0; k < 4; k++) quad(i * 4 + k, i * 4 + ((k + 1) % 4), i * 4 + 4 + k, i * 4 + 4 + ((k + 1) % 4));
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(at, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  g.deleteAttribute("uv");
  return g;
}

// Flying toward -z.
function shapes(sea = false) {
  const coat = new T.Color(p.eagle),
    dark = new T.Color(p.eagleDark),
    nape = new T.Color(p.eagleGold),
    beak = new T.Color(p.dark),
    yellow = new T.Color(p.gold),
    white = new T.Color(p.white),
    pale = new T.Color(p.serowPale),
    // The eagle of the sea has a white tail.
    tint = sea ? new T.Color(p.frost) : pale;
  const body = skin(
    [
      [-0.42, 0, 0, 0.05, 0.04],
      [-0.28, 0, 0, 0.095, 0.08],
      [-0.05, 0, 0, 0.135, 0.125],
      [0.16, 0, 0, 0.125, 0.12],
      [0.3, 0, 0.02, 0.09, 0.09],
      [0.4, 0, 0.035, 0.078, 0.08],
    ],
    (y, _x, up) => mix(mix(coat, dark, -up * 0.5), nape, (y - 0.18) * 4),
  );
  body.rotateX(-Math.PI / 2);
  const eye = (side: number) => [
    blob(yellow, [side * 0.062, 0.075, -0.475], [0.022, 0.024, 0.022]),
    blob(beak, [side * 0.07, 0.076, -0.487], [0.014, 0.016, 0.014]),
    // The brow that makes it look so stern.
    rod([side * 0.03, 0.108, -0.5], [side * 0.088, 0.105, -0.455], 0.012, 0.01, dark),
  ];
  const foot = (side: number) => [
    rod([side * 0.06, -0.09, 0.08], [side * 0.06, -0.13, 0.22], 0.045, 0.026, pale),
    blob(yellow, [side * 0.06, -0.135, 0.26], [0.03, 0.022, 0.05]),
  ];
  const fan: [number, number, number][] = sea ? [[0, 0.26, 0.95], [0.1, 0.27, 0.92], [0.22, 0.36, 0.84], [0.3, 0.5, 0.72]] : [[0, 0.3, 0.72], [0.07, 0.3, 0.75], [0.15, 0.36, 0.73], [0.2, 0.44, 0.68]],
    tail = blade(fan, 1, (_o, back) => (back && !sea ? dark : tint)),
    other = blade(fan, -1, (_o, back) => (back && !sea ? dark : tint));
  const arm = (side: number) =>
    blade(
      [[0, -0.2, 0.18], [0.16, -0.24, 0.2], [0.34, -0.27, 0.21], [ARM, -0.27, 0.2]],
      side,
      (out, back) => (back ? dark : mix(coat, nape, 0.35 - out * 0.5)),
    );
  // The hand: a blade, and five feathers spread like fingers.
  const hand = (side: number) =>
    join([
      blade([[0, -0.27, 0.2], [0.12, -0.25, 0.18], [0.26, -0.21, 0.12]], side, (out, back) => (back || out > 0.2 ? dark : coat)),
      ...[0, 1, 2, 3, 4].map((i) => {
        const z = -0.19 + i * 0.066,
          out = 0.6 - Math.abs(i - 1.2) * 0.055;
        return blade([[0.2, z - 0.035, z + 0.04], [0.42, z - 0.04 + i * 0.022, z + 0.03 + i * 0.022], [out, z - 0.006 + i * 0.04, z + 0.012 + i * 0.04]], side, () => dark);
      }),
    ]);
  return {
    body: join([
      body,
      blob(nape, [0, 0.055, -0.44], [0.08, 0.078, 0.095]),
      // A strong hooked beak, yellow at its root.
      rod([0, 0.045, -0.51], [0, 0.038, -0.56], 0.034, 0.03, yellow),
      rod([0, 0.038, -0.555], [0, 0.0, -0.625], 0.029, 0.006, beak),
      blob(white, [0.076, 0.084, -0.492], [0.005, 0.005, 0.005]),
      blob(white, [-0.076, 0.084, -0.492], [0.005, 0.005, 0.005]),
      ...eye(1), ...eye(-1), ...foot(1), ...foot(-1),
      tail, other,
    ]),
    arms: [arm(-1), arm(1)],
    hands: [hand(-1), hand(1)],
  };
}
/** The white-tailed eagle that flies ahead of the skier over the fjord. */
export function seaEagle(coat: T.Material) {
  const whole = new T.Group(),
    trunk = new T.Group(),
    shape = shapes(true);
  whole.scale.setScalar(2);
  whole.add(trunk);
  const part = (g: T.BufferGeometry, to: T.Object3D, at: [number, number, number]) => {
    const o = new T.Group();
    o.position.set(...at);
    o.add(new T.Mesh(g, coat));
    to.add(o);
    return o;
  };
  part(shape.body, trunk, [0, 0, 0]);
  const wings = [-1, 1].map((s, k) => {
    const arm = part(shape.arms[k], trunk, [s * 0.1, 0.05, -0.06]);
    return { s, arm, hand: part(shape.hands[k], arm, [s * ARM, 0, 0]) };
  });
  return {
    whole,
    pose({ i, time, run, lean, glad, calm }: { i: number; time: number; run: number; lean: number; glad: number; calm: boolean }) {
      const up = smooth(run * 1.6),
        t = calm ? 0 : time * 5 + i * 2,
        // Long glides, and beats as it takes off.
        beat = Math.max(1 - up, smooth(Math.sin(time * 0.8 + i) * 2.2 - 0.5)) * Math.min(1, run * 4),
        flap = Math.sin(t) * 0.55 * beat;
      // Its back is toward whoever follows; it banks deep in the turns.
      trunk.rotation.set(0.55 * up - 0.25 * (1 - up), 0, -lean * 1.7);
      for (const { s, arm, hand } of wings) {
        const fold = 1 - up;
        arm.rotation.set(0, -s * 1.2 * fold, s * (0.16 * up + flap), "ZYX");
        hand.rotation.set(0, 0, s * (-0.06 + flap * 0.75));
        hand.scale.setScalar(1 - 0.75 * fold);
      }
      return 0.32 + up * (3.9 + 0.5 * glad - (calm ? 0 : 0.12 * Math.sin(t) * beat));
    },
  };
}
/** The outline of the bird from above, for its shadow (m). */
function outline() {
  const half: [number, number][] = [
    [0, -0.6], [0.09, -0.45], [0.12, -0.25], [0.5, -0.3], [0.8, -0.24], [1.08, -0.1], [0.98, 0.1], [0.5, 0.2],
    [0.13, 0.2], [0.09, 0.36], [0.2, 0.7], [0, 0.74],
  ];
  const s = new T.Shape();
  half.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z)));
  [...half].reverse().forEach(([x, z]) => s.lineTo(-x, -z));
  const g = new T.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  return g;
}

export function eagleScenery(scene: T.Scene, r: Descent, eagles: readonly Eagle[], materials: T.Material[]) {
  const plumage = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide }),
    dusk = new T.MeshBasicMaterial({
      color: p.ink,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
  materials.push(plumage, dusk);
  const shape = shapes();
  const flock = (g: T.BufferGeometry, m: T.Material) => {
    const all = new T.InstancedMesh(g, m, eagles.length);
    all.frustumCulled = false;
    scene.add(all);
    return all;
  };
  const body = flock(shape.body, plumage),
    arms = shape.arms.map((g) => flock(g, plumage)),
    hands = shape.hands.map((g) => flock(g, plumage)),
    shadows = flock(outline(), dusk);
  const all = [body, ...arms, ...hands, shadows];
  const gone = new T.Matrix4().makeScale(0, 0, 0),
    bird = new T.Matrix4(),
    wing = new T.Matrix4(),
    local = new T.Matrix4(),
    q = new T.Quaternion(),
    e = new T.Euler(),
    one = new T.Vector3(1, 1, 1),
    v = new T.Vector3(),
    size = new T.Vector3();
  const joint = ([x, y, z]: V, roll: number) => local.compose(v.set(x, y, z), q.setFromEuler(e.set(0, 0, roll)), one);
  return () => {
    eagles.forEach((g, i) => {
      const come = r.come(g),
        here = eagleAt(g, come);
      if (come === null || here.z < r.z - 30) return all.forEach((m) => m.setMatrixAt(i, gone));
      // Touched, it beats its way up and out of reach.
      const since = r.since(g),
        flee = since === null ? 0 : smooth(since / 0.7),
        base = r.rim(here.x, here.z),
        slope = (r.rim(here.x, here.z - 1) - r.rim(here.x, here.z + 1)) / 2;
      const time = r.options.lowMotion ? 0 : r.time * (1 + flee) * 5.4 + i * 2;
      // Long glides, with a few beats in between; it beats as it climbs.
      const beat = Math.max(flee, smooth(Math.sin(r.time * 0.9 + i * 1.7) * 2.2 - 0.6), smooth(-here.ahead / 12)),
        flap = r.options.lowMotion ? 0 : Math.sin(time) * 0.55 * beat;
      const y = base + here.up + flee * 5,
        dive = Math.min(0.55, 0.012 * Math.max(0, here.up - g.up) * (here.ahead > 0 ? 1.6 : -1.6));
      e.set(Math.atan(slope) - dive, 0, 0.1 * Math.sin(r.time * 1.3 + i), "YXZ");
      bird.compose(v.set(here.x, y, here.z), q.setFromEuler(e), size.setScalar(SCALE));
      body.setMatrixAt(i, bird);
      [-1, 1].forEach((side, k) => {
        wing.multiplyMatrices(bird, joint([side * 0.1, 0.05, -0.06], side * (0.16 + flap)));
        arms[k].setMatrixAt(i, wing);
        wing.multiply(joint([side * ARM, 0, 0], side * (-0.06 + flap * 0.75)));
        hands[k].setMatrixAt(i, wing);
      });
      // Smaller and fainter shadows are for birds high up: it grows as one comes down.
      const near = 1.15 - 0.6 * smooth((y - base) / 22);
      e.set(Math.atan(slope), 0, 0);
      bird.compose(v.set(here.x, base + 0.09, here.z), q.setFromEuler(e), size.setScalar(SCALE * near));
      shadows.setMatrixAt(i, bird);
    });
    for (const m of all) m.instanceMatrix.needsUpdate = true;
  };
}
