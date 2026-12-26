import * as T from "three";
import { twoBone, type V3 } from "./skier-pose";

// The skier on a snowboard: sideways, the left foot in front, the chest to the
// right. The board points along -z, up is +y. Like the skier's (skier-rig.ts)
// the limbs are solved joint to joint, so hands and feet meet what they hold.
export type BoarderPose = {
  // Legs: 0 standing, 1 folded up.
  crouch: number;
  // The front hand on the edge of the board.
  grab: number;
  // Arms out for balance, and up in joy.
  spread: number;
  cheer: number;
  // Shoulders ahead of the board in a turn, positive to the right.
  twist: number;
};
const THIGH = 0.46,
  SHIN = 0.44,
  UPPER = 0.3,
  FORE = 0.3;

export function boarderModel(m: {
  jacket: T.Material;
  dark: T.Material;
  trousers: T.Material;
  white: T.Material;
  board: T.Material;
}) {
  const root = new T.Group(),
    box = new T.BoxGeometry(1, 1, 1),
    ball = new T.IcosahedronGeometry(1, 2);
  const mesh = (geo: T.BufferGeometry, mat: T.Material, parent: T.Object3D, at: V3, size: V3) => {
    const o = new T.Mesh(geo, mat);
    o.position.set(...at);
    o.scale.set(...size);
    parent.add(o);
    return o;
  };
  mesh(box, m.board, root, [0, 0.05, 0], [0.29, 0.035, 1.24]);
  for (const side of [-1, 1]) {
    // Nose and tail turn up.
    mesh(box, m.board, root, [0, 0.095, side * 0.72], [0.26, 0.035, 0.28]).rotation.x = side * -0.36;
    mesh(box, m.white, root, [0, 0.07, side * 0.5], [0.292, 0.012, 0.09]);
    mesh(box, m.dark, root, [0.02, 0.15, side * 0.28], [0.32, 0.17, 0.16]);
  }
  const yAxis = new T.Vector3(),
    xAxis = new T.Vector3(),
    zAxis = new T.Vector3(),
    basis = new T.Matrix4();
  const limb = (mat: T.Material, w: number, d: number) => {
    const o = mesh(box, mat, root, [0, 0, 0], [w, 1, d]);
    return (from: V3, to: V3) => {
      yAxis.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
      const long = yAxis.length();
      yAxis.normalize();
      zAxis.set(Math.abs(yAxis.z) > 0.9 ? 1 : 0, 0, Math.abs(yAxis.z) > 0.9 ? 0 : 1);
      xAxis.crossVectors(yAxis, zAxis).normalize();
      zAxis.crossVectors(xAxis, yAxis);
      o.quaternion.setFromRotationMatrix(basis.makeBasis(xAxis, yAxis, zAxis));
      o.position.set((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
      o.scale.set(w, long + 0.09, d);
    };
  };
  const legs = [-1, 1].map((side) => ({
    side,
    thigh: limb(m.trousers, 0.22, 0.23),
    shin: limb(m.trousers, 0.19, 0.2),
    knee: mesh(ball, m.trousers, root, [0, 0, 0], [0.12, 0.12, 0.12]),
  }));
  const trunk = new T.Group();
  root.add(trunk);
  mesh(box, m.trousers, trunk, [0, 0.03, 0], [0.31, 0.22, 0.46]);
  const chest = new T.Group();
  chest.position.y = 0.1;
  trunk.add(chest);
  mesh(box, m.jacket, chest, [0, 0.14, 0], [0.36, 0.3, 0.52]);
  mesh(box, m.jacket, chest, [0, 0.38, 0], [0.4, 0.3, 0.6]);
  mesh(box, m.white, chest, [0, 0.33, 0], [0.41, 0.07, 0.61]);
  const head = new T.Group();
  head.position.y = 0.66;
  chest.add(head);
  mesh(ball, m.white, head, [0, 0.06, 0], [0.235, 0.25, 0.235]);
  mesh(box, m.dark, head, [0, 0.06, -0.17], [0.4, 0.13, 0.15]);
  const arms = [-1, 1].map((side) => ({
    side,
    upper: limb(m.jacket, 0.17, 0.18),
    fore: limb(m.jacket, 0.15, 0.16),
    glove: mesh(ball, m.dark, root, [0, 0, 0], [0.095, 0.095, 0.095]),
  }));
  const v = new T.Vector3();
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  function pose(p: BoarderPose) {
    const fold = Math.max(p.crouch, p.grab * 0.92);
    const hip: V3 = [mix(-0.03, -0.2, fold), mix(1.0, 0.56, fold), 0.02];
    for (const { side, thigh, shin, knee } of legs) {
      const joint: V3 = [hip[0], hip[1], side * 0.13],
        ankle: V3 = [0, 0.22, side * 0.28],
        bent = twoBone(joint, ankle, THIGH, SHIN, [1, 0.1, side * 0.35]);
      thigh(joint, bent);
      shin(bent, ankle);
      knee.position.set(...bent);
    }
    trunk.position.set(...hip);
    // Bent over the toes, turned a little to the way ahead.
    trunk.rotation.set(0, 0.3 - p.twist * 0.25, -mix(0.12, 0.62, fold) * (1 - p.cheer), "YXZ");
    chest.rotation.set(p.grab * -0.28, 0.12 - p.twist * 0.4, -fold * 0.22);
    head.rotation.set(0, -0.32 + p.twist * 0.2, mix(0.1, 0.5, fold) * (1 - p.cheer));
    root.updateWorldMatrix(true, true);
    const toRoot = basis.copy(root.matrixWorld).invert().multiply(chest.matrixWorld).clone();
    for (const { side, upper, fore, glove } of arms) {
      v.set(0, 0.44, side * 0.31).applyMatrix4(toRoot);
      const shoulder: V3 = [v.x, v.y, v.z];
      v.set(0.16, mix(-0.02, 0.4, p.spread), side * mix(0.62, 0.86, p.spread)).applyMatrix4(toRoot);
      let hand: V3 = [v.x, v.y, v.z];
      if (side < 0 && p.grab > 0) {
        const edge: V3 = [0.17, 0.1, -0.04];
        hand = [0, 1, 2].map((k) => mix(hand[k], edge[k], p.grab)) as V3;
      }
      if (p.cheer) {
        const high: V3 = [shoulder[0] + 0.05, shoulder[1] + 0.52, shoulder[2] + side * 0.24];
        hand = [0, 1, 2].map((k) => mix(hand[k], high[k], p.cheer)) as V3;
      }
      const reach = Math.hypot(hand[0] - shoulder[0], hand[1] - shoulder[1], hand[2] - shoulder[2]),
        most = (UPPER + FORE) * 0.98;
      if (reach > most) hand = [0, 1, 2].map((k) => shoulder[k] + ((hand[k] - shoulder[k]) * most) / reach) as V3;
      const elbow = twoBone(shoulder, hand, UPPER, FORE, [-0.3, -0.7, side * 0.5]);
      upper(shoulder, elbow);
      fore(elbow, hand);
      glove.position.set(...hand);
    }
  }
  pose({ crouch: 0.4, grab: 0, spread: 0.3, cheer: 0, twist: 0 });
  return {
    root,
    pose,
    dispose() {
      box.dispose();
      ball.dispose();
    },
  };
}
