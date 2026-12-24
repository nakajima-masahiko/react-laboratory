import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { blob, skin } from "./body-shapes";
import type { V } from "./bear-pose";
import type { Descent } from "./engine";
import { alpine as p } from "./palette";
import { deerBones, deerPose, STRIDE, type DeerLeg } from "./reindeer-pose";
import { deerAt, smooth, type Reindeer } from "./traps";

// The reindeer of a course: one instanced mesh for each part of the body, so
// a whole herd costs a few draw calls. The joints are in reindeer-pose.ts.
const SCALE = 1.55;
const NECK: V = [0, 1.02, -0.56];

function shapes() {
  const coat = new T.Color(p.deer),
    pale = new T.Color(p.deerPale),
    dark = new T.Color(p.deerDark),
    horn = new T.Color(p.antler),
    red = new T.Color(p.coral),
    gold = new T.Color(p.gold),
    white = new T.Color(p.white);
  const mix = (a: T.Color, b: T.Color, t: number) => a.clone().lerp(b, Math.max(0, Math.min(1, t)));
  const join = (parts: T.BufferGeometry[]) => {
    const g = mergeGeometries(parts, false)!;
    parts.forEach((o) => o.dispose());
    return g;
  };
  // A tapering rod from a to b.
  const rod = (a: V, b: V, from: number, to: number, c: T.Color) => {
    const way = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const g = skin([[0, 0, 0, from, from], [way.length(), 0, 0, to, to]], () => c);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), way.normalize()));
    g.translate(...a);
    return g;
  };
  // The trunk, built upright and laid down: [forward, across, up, w, h].
  const torso = skin(
    [
      [-0.62, 0, 0.93, 0.07, 0.09],
      [-0.55, 0, 0.92, 0.17, 0.18],
      [-0.38, 0, 0.9, 0.225, 0.235],
      [-0.1, 0, 0.87, 0.245, 0.26],
      [0.18, 0, 0.87, 0.24, 0.27],
      [0.4, 0, 0.91, 0.215, 0.27],
      [0.56, 0, 0.95, 0.165, 0.22],
      [0.68, 0, 0.98, 0.1, 0.14],
    ],
    // Brown above, pale under the belly and on the chest, white behind.
    (y, _x, up) =>
      y < -0.5 ? white : mix(mix(coat, dark, up * 0.35), pale, Math.max(-up * 0.9 - 0.3, (y - 0.42) * 3.2)),
  );
  torso.rotateX(-Math.PI / 2);
  const tail = blob(white, [0, 0.98, 0.64], [0.05, 0.1, 0.05]);

  // Neck and head round the neck's root, the pale mane hanging below.
  const neck = skin(
    [
      [-0.12, 0, 0, 0.15, 0.2],
      [0.1, 0, 0, 0.13, 0.18],
      [0.3, 0, 0.01, 0.105, 0.14],
      [0.46, 0, 0.02, 0.085, 0.1],
    ],
    (_y, _x, back) => mix(pale, coat, back * 0.8 - 0.1),
  );
  const collar = skin(
    [
      [0.03, 0, 0, 0.145, 0.195],
      [0.1, 0, 0, 0.142, 0.192],
    ],
    () => red,
  );
  for (const g of [neck, collar]) g.rotateX(-0.72);
  const bell = blob(gold, [0, -0.09, -0.21], [0.05, 0.055, 0.05]);
  const crown: V = [0, 0.4, -0.36];
  const skull = skin(
    [
      [-0.1, 0, 0, 0.06, 0.07],
      [-0.03, 0, 0, 0.105, 0.115],
      [0.09, 0, 0, 0.105, 0.115],
      [0.2, 0, -0.012, 0.078, 0.088],
      [0.32, 0, -0.025, 0.066, 0.068],
      [0.4, 0, -0.03, 0.062, 0.058],
      [0.44, 0, -0.03, 0.035, 0.035],
    ],
    (y, _x, up) => mix(mix(coat, dark, up * 0.4), pale, Math.max((y - 0.3) * 6, -up * 0.8)),
  );
  skull.rotateX(-Math.PI / 2 - 0.42);
  const face = [skull];
  // Along the head: d forward from the crown, u up from its middle line.
  const on = (x: number, d: number, u: number): V => [
    x,
    u * Math.cos(0.42) - d * Math.sin(0.42),
    -d * Math.cos(0.42) - u * Math.sin(0.42),
  ];
  for (const side of [-1, 1]) {
    face.push(
      blob(dark, on(side * 0.088, 0.11, 0.045), [0.026, 0.032, 0.03]),
      blob(white, on(side * 0.104, 0.125, 0.06), [0.009, 0.009, 0.009]),
      blob(coat, on(side * 0.16, -0.05, 0.05), [0.085, 0.036, 0.03], side * 0.25),
    );
    // An antler: a beam that sweeps back, out, up and forward again, with a
    // brow tine over the face and three points at the top.
    const beam: V[] = [
      [0.05, 0.08, 0.02],
      [0.13, 0.24, 0.13],
      [0.27, 0.46, 0.2],
      [0.33, 0.7, 0.12],
      [0.26, 0.9, -0.03],
    ];
    const s = ([x, y, z]: V): V => [side * x, y, z];
    for (let i = 0; i + 1 < beam.length; i++)
      face.push(rod(s(beam[i]), s(beam[i + 1]), 0.028 - i * 0.004, 0.024 - i * 0.004, horn));
    for (const [a, b] of [
      [[0.07, 0.13, 0.05], [0.06, 0.24, -0.16]],
      [[0.06, 0.24, -0.16], [0.05, 0.36, -0.21]],
      [[0.2, 0.36, 0.17], [0.22, 0.44, -0.03]],
      [[0.33, 0.68, 0.13], [0.4, 0.84, 0.2]],
      [[0.31, 0.78, 0.06], [0.4, 0.94, 0.05]],
    ] as [V, V][])
      face.push(rod(s(a), s(b), 0.018, 0.009, horn));
  }
  for (const g of face) g.translate(...crown);
  const muzzle: V = [crown[0], crown[1] + on(0, 0.445, -0.015)[1], crown[2] + on(0, 0.445, -0.015)[2]];
  const { fore, hind } = deerBones;
  // Each bone hangs from its joint along -y.
  const bone = (long: number, rings: [number, number, number][], tone: (v: number) => T.Color) =>
    skin(
      rings.map(([v, w, d]) => [-v * long, 0, 0, w, d]),
      (y) => tone(-y / long),
    );
  const shade = (from: number, to: number) => (v: number) => mix(coat, dark, from + (to - from) * v);
  // The cannon, a pale cuff over broad dark hooves that spread on the snow.
  const cannon = (long: number) =>
    join([
      bone(long, [[-0.08, 0.03, 0.03], [0, 0.045, 0.05], [0.3, 0.033, 0.036], [0.75, 0.034, 0.038], [0.9, 0.045, 0.05]], (v) =>
        v > 0.72 ? pale : dark,
      ),
      ...[-1, 1].map((side) => blob(dark, [side * 0.032, -long + 0.02, -0.03], [0.034, 0.045, 0.075])),
    ]);
  return {
    torso: join([torso, tail]),
    head: join([neck, collar, bell, ...face]),
    nose: blob(red, muzzle, [0.062, 0.056, 0.05]),
    foreUpper: bone(fore.upper, [[-0.25, 0.07, 0.09], [0, 0.1, 0.14], [0.5, 0.085, 0.11], [1, 0.062, 0.075], [1.15, 0.03, 0.04]], shade(0, 0.3)),
    foreLower: bone(fore.lower, [[-0.1, 0.05, 0.06], [0.1, 0.066, 0.08], [0.6, 0.045, 0.05], [1, 0.044, 0.048], [1.1, 0.02, 0.02]], shade(0.3, 0.9)),
    foreCannon: cannon(fore.cannon),
    hindUpper: bone(hind.upper, [[-0.25, 0.09, 0.13], [0, 0.125, 0.2], [0.5, 0.115, 0.17], [1, 0.075, 0.1], [1.15, 0.03, 0.04]], shade(0, 0.2)),
    hindLower: bone(hind.lower, [[-0.1, 0.06, 0.08], [0.1, 0.075, 0.1], [0.6, 0.045, 0.06], [1, 0.04, 0.052], [1.1, 0.02, 0.02]], shade(0.2, 0.9)),
    hindCannon: cannon(hind.cannon),
  };
}

export function deerScenery(scene: T.Scene, r: Descent, herd: readonly Reindeer[], materials: T.Material[]) {
  const coat = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  materials.push(coat);
  const shape = shapes();
  const part = (name: keyof typeof shape, count: number) => {
    const m = new T.InstancedMesh(shape[name], coat, count);
    m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  const n = herd.length,
    body = part("torso", n),
    head = part("head", n),
    // One of them is known for its nose: it leads the way over the bridge.
    famous = herd.findIndex((d) => !d.weave),
    nose = part("nose", 1);
  const legs = (["fore", "hind"] as const).map((kind) => ({
    kind,
    upper: part(`${kind}Upper`, 2 * n),
    lower: part(`${kind}Lower`, 2 * n),
    cannon: part(`${kind}Cannon`, 2 * n),
  }));
  const all = [body, head, nose, ...legs.flatMap((l) => [l.upper, l.lower, l.cannon])];
  const gone = new T.Matrix4().makeScale(0, 0, 0);
  const deer = new T.Matrix4(),
    trunk = new T.Matrix4(),
    local = new T.Matrix4(),
    turn = new T.Euler(),
    q = new T.Quaternion(),
    at = new T.Vector3(),
    size = new T.Vector3(),
    one = new T.Vector3(1, 1, 1),
    x = new T.Vector3(),
    y = new T.Vector3(),
    z = new T.Vector3();
  const state = herd.map((_, i) => ({ ran: i * 0.37, run: 0, z: 0 }));
  const put = (m: T.InstancedMesh, i: number, a: V, b: V) => {
    // From a down to b, its front as near as may be to where it is going.
    y.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]).normalize();
    x.set(1, 0, 0).addScaledVector(y, -y.x).normalize();
    z.crossVectors(x, y);
    m.setMatrixAt(i, local.makeBasis(x, y, z).setPosition(...a).premultiply(deer));
  };
  return () => {
    herd.forEach((d, i) => {
      const s = state[i],
        here = deerAt(d, r.z),
        next = deerAt(d, r.z + 0.5);
      if (here.z < r.z - 25 || here.z > r.z + 210) {
        s.z = here.z;
        s.run = 0;
        for (const m of [body, head]) m.setMatrixAt(i, gone);
        for (const l of legs)
          for (const m of [l.upper, l.lower, l.cannon])
            for (const k of [0, 1]) m.setMatrixAt(2 * i + k, gone);
        if (i === famous) nose.setMatrixAt(0, gone);
        return;
      }
      // Its legs move as far as it runs; it stops when the skier does.
      const moved = Math.abs(here.z - s.z);
      s.z = here.z;
      if (moved < 5) {
        s.ran += moved / (STRIDE * SCALE);
        s.run += (Math.min(1, moved * 12) - s.run) * 0.15;
      }
      const pose = deerPose(s.ran, r.options.lowMotion ? 0 : s.run);
      const slope = (r.ground(here.x, here.z - 1.2) - r.ground(here.x, here.z + 1.2)) / 2.4;
      // Touched, it leaps over the skier and runs on.
      const since = r.since(d),
        u = since === null ? 1 : Math.min(1, since / 0.8),
        leap = 3.4 * Math.sqrt(u) * (1 - u) * 1.9;
      at.set(here.x, r.ground(here.x, here.z) + leap, here.z);
      const ahead = Math.max(0.05, here.z - next.z);
      turn.set(Math.atan(slope) + 0.5 * smooth(u * 6) * (0.5 - u) * (u < 1 ? 1 : 0), Math.atan2(here.x - next.x, ahead), 0, "YXZ");
      deer.compose(at, q.setFromEuler(turn), size.setScalar(SCALE));
      // The trunk rocks about its middle.
      turn.set(pose.rock, 0, 0);
      trunk.compose(at.set(0, pose.up, 0), q.setFromEuler(turn), one).premultiply(deer);
      body.setMatrixAt(i, trunk);
      const look = Math.max(-0.5, Math.min(0.5, Math.atan2(here.x - r.x, Math.max(6, here.z - r.z))));
      turn.set(-pose.nod, look * (1 - s.run * 0.6), 0, "YXZ");
      local.compose(at.set(...NECK), q.setFromEuler(turn), one).premultiply(trunk);
      head.setMatrixAt(i, local);
      if (i === famous) nose.setMatrixAt(0, local);
      for (const l of legs)
        pose[l.kind].forEach((leg: DeerLeg, k) => {
          put(l.upper, 2 * i + k, leg.root, leg.bend);
          put(l.lower, 2 * i + k, leg.bend, leg.heel);
          put(l.cannon, 2 * i + k, leg.heel, leg.hoof);
        });
    });
    for (const m of all) m.instanceMatrix.needsUpdate = true;
  };
}
