import * as T from "three";
import { blob, join, mix, rod, skin } from "./body-shapes";
import { owlAt, type Owl } from "./comers";
import { blade } from "./eagle-model";
import type { Descent } from "./engine";
import { alpine as p } from "./palette";
import { smooth } from "./traps";

// The Ural owls of a birch wood: a round pale face with dark eyes on a
// streaked body. One sits upright on a branch and watches the skier come,
// then lies down on its broad wings and glides across the way.
const SCALE = 1.9;
const ARM = 0.42;

function shapes() {
  const coat = new T.Color(p.owl),
    pale = new T.Color(p.owlPale),
    dark = new T.Color(p.owlDark),
    eye = new T.Color(p.dark),
    beak = new T.Color(p.gold),
    white = new T.Color(p.white);
  // Upright, its face to -z: the breast pale, the back barred.
  const body = skin(
    [
      [-0.34, 0, 0.06, 0.05, 0.04],
      [-0.26, 0, 0.03, 0.13, 0.12],
      [-0.1, 0, 0, 0.19, 0.17],
      [0.08, 0, 0, 0.185, 0.165],
      [0.22, 0, 0, 0.14, 0.13],
      [0.27, 0, 0, 0.08, 0.08],
    ],
    (y, _x, back) => (back < -0.2 ? mix(pale, coat, Math.sin(y * 50) > 0.3 ? 0.45 : 0) : mix(coat, dark, Math.sin(y * 42) > 0.2 ? 0.45 : 0)),
  );
  const tail = [1, -1].map((side) => blade([[0, 0, 0.34], [0.07, 0, 0.36], [0.13, 0.04, 0.32]], side, (_o, back) => (back ? dark : coat)));
  // The tail hangs down behind.
  for (const g of tail) {
    g.rotateX(Math.PI / 2 - 0.25);
    g.translate(0, -0.2, 0.09);
  }
  const face: T.BufferGeometry[] = [
    blob(coat, [0, 0.1, 0.02], [0.185, 0.17, 0.16]),
    // The disc: a darker rim, and two pale hollows round the eyes.
    blob(dark, [0, 0.09, -0.085], [0.168, 0.152, 0.075]),
    blob(beak, [0, 0.055, -0.185], [0.018, 0.034, 0.026]),
  ];
  for (const side of [-1, 1])
    face.push(
      blob(pale, [side * 0.066, 0.095, -0.12], [0.084, 0.122, 0.055]),
      blob(eye, [side * 0.066, 0.108, -0.166], [0.031, 0.036, 0.02]),
      blob(white, [side * 0.066 + 0.01, 0.122, -0.183], [0.009, 0.01, 0.005]),
    );
  // A folded wing along the side.
  const folded = (side: number) => blob(mix(coat, dark, 0.35), [side * 0.165, -0.04, 0.045], [0.055, 0.235, 0.13]);
  const foot = (side: number) => blob(pale, [side * 0.06, -0.31, -0.03], [0.045, 0.06, 0.055]);
  const arm = (side: number) =>
    blade([[0, -0.15, 0.2], [0.16, -0.2, 0.24], [0.32, -0.22, 0.25], [ARM, -0.21, 0.24]], side, (out, back) => (back ? dark : mix(coat, pale, 0.4 - out * 0.4)));
  // Broad and round at the end.
  const hand = (side: number) =>
    blade([[0, -0.21, 0.24], [0.14, -0.2, 0.23], [0.28, -0.16, 0.18], [0.38, -0.08, 0.1]], side, (out, back) => (back || (out > 0.1 && out < 0.2) ? dark : coat));
  return {
    body: join([body, ...tail, foot(1), foot(-1)]),
    face: join(face),
    folded: join([folded(1), folded(-1)]),
    arms: [arm(-1), arm(1)],
    hands: [hand(-1), hand(1)],
    branch: rod([0, 0, 0.1], [0, 0.16, -1], 0.09, 0.045, new T.Color(p.birch)),
  };
}

export function owlScenery(scene: T.Scene, r: Descent, owls: readonly Owl[], materials: T.Material[]) {
  if (!owls.length) return () => {};
  const plumage = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide }),
    dusk = new T.MeshBasicMaterial({
      color: p.ink,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
  materials.push(plumage, dusk);
  const shape = shapes(),
    disc = new T.CircleGeometry(1, 18);
  disc.rotateX(-Math.PI / 2);
  const part = (to: T.Object3D, g: T.BufferGeometry, x = 0, y = 0, z = 0, m: T.Material = plumage) => {
    const o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    to.add(o);
    return o;
  };
  // A branch on the uphill side of each tree one sits in.
  for (const o of owls)
    for (const { x, z } of [o.from, o.to]) {
      const branch = part(scene, shape.branch, x, r.ground(x, z) + 4.75, z);
      branch.scale.setScalar(1.3);
    }
  const all = owls.map(() => {
    const whole = new T.Group(),
      // Leans from upright to level as it flies; the head stays up.
      trunk = new T.Group(),
      wings = new T.Group();
    whole.rotation.order = "YXZ";
    whole.scale.setScalar(SCALE);
    scene.add(whole);
    whole.add(trunk, wings);
    part(trunk, shape.body);
    return {
      whole,
      trunk,
      wings,
      head: part(trunk, shape.face, 0, 0.24, 0),
      folded: part(trunk, shape.folded),
      arms: [-1, 1].map((side, k) => {
        const arm = part(wings, shape.arms[k], side * 0.1, 0.06, -0.08);
        return { side, arm, hand: part(arm, shape.hands[k], side * ARM, 0, 0) };
      }),
      shadow: part(scene, disc, 0, 0, 0, dusk),
    };
  });
  return () =>
    owls.forEach((g, i) => {
      const o = all[i],
        come = r.come(g),
        here = owlAt(g, come);
      const near = here.z > r.z - 30 && here.z < r.z + 130;
      o.whole.visible = o.shadow.visible = near;
      if (!near) return;
      const still = r.options.lowMotion,
        base = r.rim(here.x, here.z),
        next = owlAt(g, (come ?? g.at) + 1),
        // Its branch is up the hill from the trunk.
        sit = 1 - here.fly,
        z = here.z - 1.05 * sit;
      // In its tree it watches the skier.
      const watch = Math.max(-0.9, Math.min(0.9, Math.atan2(here.x - r.x, Math.max(4, here.z - r.z)))),
        way = Math.atan2(here.x - next.x, here.z - next.z),
        turn = Math.atan2(Math.sin(way - watch), Math.cos(way - watch));
      const beat = still ? 0 : Math.sin(r.time * 11 + i) * 0.5 * (0.35 + 0.65 * smooth(Math.abs(here.t) * 2.2));
      o.whole.position.set(here.x, base + here.up, z);
      o.whole.rotation.set(0, here.fly > 0 && here.fly < 1 ? watch + turn * here.fly : here.fly ? way : watch, 0);
      o.trunk.rotation.x = -1.25 * here.fly;
      o.head.rotation.x = 1.1 * here.fly;
      // A look round now and then.
      o.head.rotation.y = still ? 0 : sit * 0.35 * Math.sin(r.time * 0.7 + i * 2);
      o.folded.visible = here.fly < 0.4;
      o.wings.visible = here.fly > 0.02;
      o.wings.scale.setScalar(0.35 + 0.65 * here.fly);
      for (const { side, arm, hand } of o.arms) {
        arm.rotation.z = side * (0.14 + beat);
        hand.rotation.z = side * (-0.04 + beat * 0.7);
      }
      const slope = (r.rim(here.x, z - 1) - r.rim(here.x, z + 1)) / 2;
      o.shadow.position.set(here.x, base + 0.08, z);
      o.shadow.rotation.x = Math.atan(slope);
      o.shadow.scale.set(0.35 + 0.8 * here.fly, 1, 0.35 + 0.15 * here.fly);
    });
}
