import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { alpine as p } from "./palette";
import { bearBones, bearPose, type BearMood, type Limb, type V } from "./bear-pose";

// A brown bear, built round its bones (bear-pose.ts): one mesh a bone, each
// a skin of rings, so it bends at the joints and nowhere else.
// A ring: where along the axis, its middle off the axis (x, z), half its
// width and half its depth.
type Ring = [number, number, number, number, number];
const ROUND = 14;

function skin(rings: Ring[], paint: (at: number, x: number, z: number) => T.Color) {
  const at: number[] = [],
    tint: number[] = [],
    index: number[] = [];
  const put = (x: number, y: number, z: number, c: T.Color) => {
    at.push(x, y, z);
    tint.push(c.r, c.g, c.b);
  };
  rings.forEach(([y, x, z, w, d], j) => {
    for (let k = 0; k < ROUND; k++) {
      const a = ((k + (j % 2) / 2) / ROUND) * 2 * Math.PI,
        cx = Math.cos(a),
        cz = Math.sin(a);
      put(x + cx * w, y, z + cz * d, paint(y, cx, cz));
    }
  });
  for (let j = 0; j + 1 < rings.length; j++)
    for (let k = 0; k < ROUND; k++) {
      const n = (k + 1) % ROUND,
        a = j * ROUND,
        b = a + ROUND;
      if (j % 2) index.push(a + k, b + n, a + n, a + k, b + k, b + n);
      else index.push(a + k, b + k, a + n, a + n, b + k, b + n);
    }
  for (const [ring, flip] of [
    [0, false],
    [rings.length - 1, true],
  ] as const) {
    const [y, x, z] = rings[ring],
      mid = at.length / 3;
    put(x, y, z, paint(y, 0, 0));
    for (let k = 0; k < ROUND; k++) {
      const a = ring * ROUND + k,
        b = ring * ROUND + ((k + 1) % ROUND);
      index.push(mid, flip ? b : a, flip ? a : b);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(at, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
  g.setIndex(index);
  // Rings listed from the top down come out inside out.
  if (rings[0][0] > rings.at(-1)![0]) {
    for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
    g.setIndex(index);
  }
  g.computeVertexNormals();
  return g;
}
function blob(color: T.Color, [x, y, z]: V, [a, b, c]: V, turn = 0) {
  const g = new T.SphereGeometry(1, 12, 9);
  g.deleteAttribute("uv");
  g.scale(a, b, c);
  g.rotateZ(turn);
  g.translate(x, y, z);
  const n = g.getAttribute("position").count;
  g.setAttribute(
    "color",
    new T.Float32BufferAttribute(Array.from({ length: n }, () => [color.r, color.g, color.b]).flat(), 3),
  );
  return g;
}

export function bearModel(material: T.Material) {
  const fur = new T.Color(p.bear),
    gold = new T.Color(p.bearLight),
    legs = new T.Color(p.bearDark),
    pale = new T.Color(p.muzzle),
    pad = new T.Color(p.bearPad),
    claw = new T.Color(p.claw),
    white = new T.Color(p.white);
  const join = (parts: T.BufferGeometry[]) => {
    const g = mergeGeometries(parts, false)!;
    parts.forEach((o) => o.dispose());
    return g;
  };
  const shade = (a: T.Color, b: T.Color, t: number) => a.clone().lerp(b, Math.max(0, Math.min(1, t)));

  // The trunk from the seat to the neck: heavy below, a deep chest, and the
  // hump of muscle over the shoulder blades. Its back is +z.
  const torso = join([
    skin(
      [
        [-0.24, 0, 0.03, 0.2, 0.18],
        [-0.16, 0, 0.02, 0.37, 0.33],
        [0, 0, -0.02, 0.46, 0.43],
        [0.2, 0, -0.06, 0.49, 0.47],
        [0.42, 0, -0.05, 0.47, 0.45],
        [0.64, 0, -0.01, 0.43, 0.41],
        [0.84, 0, 0.05, 0.42, 0.4],
        [1, 0, 0.09, 0.4, 0.37],
        [1.14, 0, 0.08, 0.31, 0.32],
        [1.28, 0, 0.03, 0.23, 0.26],
      ],
      (y, x, z) => {
        // Sun-bleached over the hump, darker below; the pale collar that
        // many young bears wear shows on the chest.
        const c = shade(shade(fur, legs, (0.15 - y) * 1.2), gold, z * (y - 0.45) * 1.3);
        return z < -0.55 && y > 0.8 && y < 1.05 && Math.abs(x) < 0.75 ? shade(c, pale, 0.75) : c;
      },
    ),
    // The tail: hardly there.
    blob(fur, [0, -0.06, 0.45], [0.08, 0.09, 0.08]),
  ]);

  // The skull along -z: a broad brow, wide cheeks, a clear step down to a
  // long muzzle. The rings run along y, so it is built upright and laid down.
  const skull = skin(
    [
      [-0.24, 0, 0, 0.14, 0.13],
      [-0.17, 0, 0, 0.25, 0.23],
      [-0.05, 0, 0, 0.31, 0.27],
      [0.07, 0, 0, 0.31, 0.26],
      [0.17, 0, -0.025, 0.255, 0.215],
      [0.24, 0, -0.055, 0.17, 0.145],
      [0.34, 0, -0.065, 0.135, 0.115],
      [0.43, 0, -0.065, 0.115, 0.095],
      [0.47, 0, -0.06, 0.075, 0.06],
    ],
    (y, _x, z) => shade(shade(fur, gold, -z * 0.5), pale, (y - 0.16) * 7),
  );
  skull.rotateX(-Math.PI / 2);
  const ear = (side: number) => [
    blob(fur, [side * 0.235, 0.255, 0.03], [0.115, 0.12, 0.06], -side * 0.35),
    blob(pale, [side * 0.235, 0.25, -0.022], [0.066, 0.072, 0.03], -side * 0.35),
  ];
  const eye = (side: number) => [
    blob(pad, [side * 0.125, 0.075, -0.215], [0.04, 0.045, 0.034]),
    blob(white, [side * 0.125 + 0.012, 0.094, -0.244], [0.011, 0.011, 0.008]),
  ];
  const head = join([
    skull,
    ...ear(-1),
    ...ear(1),
    ...eye(-1),
    ...eye(1),
    blob(pad, [0, -0.015, -0.462], [0.068, 0.046, 0.04]),
    // The mouth: a line under the nose and its two corners.
    blob(pad, [0, -0.075, -0.476], [0.007, 0.034, 0.012]),
    blob(pad, [-0.036, -0.108, -0.458], [0.04, 0.007, 0.014], 0.35),
    blob(pad, [0.036, -0.108, -0.458], [0.04, 0.007, 0.014], -0.35),
  ]);

  // Each bone hangs from its joint along -y; its front is -z.
  const { humerus, forearm, femur, shin } = bearBones;
  const upper = skin(
    [
      [0.17, 0, 0.02, 0.1, 0.1],
      [0.1, 0, 0.02, 0.19, 0.2],
      [-0.05, 0, 0, 0.21, 0.21],
      [-0.22, 0, 0, 0.175, 0.18],
      [-humerus, 0, 0, 0.145, 0.15],
      [-humerus - 0.09, 0, 0, 0.09, 0.09],
    ],
    (y) => shade(fur, legs, -y * 0.9),
  );
  const lower = skin(
    [
      [0.1, 0, 0.01, 0.08, 0.09],
      [0.03, 0, 0.01, 0.145, 0.155],
      [-0.12, 0, 0, 0.145, 0.145],
      [-forearm, 0, 0, 0.115, 0.105],
      [-forearm - 0.07, 0, 0, 0.07, 0.06],
    ],
    (y) => shade(fur, legs, 0.4 - y * 2),
  );
  const thigh = skin(
    [
      [0.2, 0, 0.02, 0.13, 0.15],
      [0.1, 0, 0.02, 0.24, 0.27],
      [-0.1, 0, 0, 0.25, 0.28],
      [-0.3, 0, 0, 0.205, 0.215],
      [-femur, 0, 0, 0.17, 0.18],
      [-femur - 0.09, 0, 0, 0.09, 0.09],
    ],
    (y) => shade(fur, legs, 0.15 - y),
  );
  const calf = skin(
    [
      [0.1, 0, 0, 0.09, 0.09],
      [0.03, 0, 0, 0.145, 0.15],
      [-0.12, 0, 0.02, 0.155, 0.165],
      [-shin, 0, 0, 0.12, 0.125],
      [-shin - 0.06, 0, 0, 0.09, 0.09],
    ],
    (y) => shade(fur, legs, 0.6 - y * 2),
  );
  const toes = [-2, -1, 0, 1, 2];
  // The forepaw: broad, five toes in a row, five long claws, bare pads on
  // the side it shows.
  const paw = join([
    blob(legs, [0, -0.1, 0], [0.145, 0.14, 0.085]),
    blob(pad, [0, -0.1, -0.055], [0.095, 0.06, 0.045]),
    ...toes.flatMap((i) => {
      const x = i * 0.056,
        y = -0.215 + 0.012 * i * i;
      return [
        blob(legs, [x, y, -0.01], [0.038, 0.05, 0.052]),
        blob(pad, [x, y, -0.052], [0.022, 0.026, 0.018]),
        blob(claw, [x, y - 0.06, -0.035], [0.011, 0.042, 0.014]),
      ];
    }),
  ]);
  // The hind foot: a whole sole, heel and all, under the ankle.
  const sole = join([
    blob(legs, [0, -0.05, -0.08], [0.135, 0.085, 0.24]),
    blob(legs, [0, -0.04, 0.09], [0.105, 0.09, 0.1]),
    blob(pad, [0, -0.115, -0.1], [0.1, 0.022, 0.17]),
    ...toes.flatMap((i) => {
      const x = i * 0.05,
        z = -0.3 + 0.012 * i * i;
      return [
        blob(legs, [x, -0.075, z], [0.036, 0.048, 0.052]),
        blob(claw, [x, -0.09, z - 0.06], [0.01, 0.013, 0.036]),
      ];
    }),
  ]);
  sole.scale(1.12, 1, 1.12);
  const shapes = { torso, head, upper, lower, thigh, calf, paw, sole };

  return () => {
    const group = new T.Group();
    const add = (name: keyof typeof shapes) => {
      const m = new T.Mesh(shapes[name], material);
      group.add(m);
      return m;
    };
    const body = add("torso"),
      face = add("head");
    const arms = [0, 1].map(() => [add("upper"), add("lower"), add("paw")]),
      feet = [0, 1].map(() => [add("thigh"), add("calf"), add("sole")]);
    const x = new T.Vector3(),
      y = new T.Vector3(),
      z = new T.Vector3(),
      turn = new T.Matrix4(),
      bend = new T.Quaternion(),
      right = new T.Vector3(1, 0, 0);
    // A bone from a to b, its front turned as near as may be to `front`.
    const bone = (m: T.Mesh, a: V, b: V, front: V) => {
      m.position.set(...a);
      y.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]).normalize();
      z.set(-front[0], -front[1], -front[2]);
      x.crossVectors(y, z).normalize();
      z.crossVectors(x, y);
      m.quaternion.setFromRotationMatrix(turn.makeBasis(x, y, z));
    };
    const pose = (mood: BearMood) => {
      const s = bearPose(mood);
      body.position.set(...s.hips);
      body.rotation.set(s.lean, 0, s.sway, "ZXY");
      // The head keeps level whatever the trunk does.
      face.position.set(0, 1.4, -0.07).applyQuaternion(body.quaternion).add(body.position);
      face.rotation.set(-s.head.nod, s.head.turn, s.head.tilt, "YXZ");
      const hang = ([a, b, end]: T.Mesh[], l: Limb, front: V, tip: number) => {
        bone(a, l.root, l.bend, front);
        bone(b, l.bend, l.end, front);
        end.position.set(...l.end);
        end.quaternion.copy(b.quaternion).multiply(bend.setFromAxisAngle(right, tip));
      };
      s.arms.forEach((l, k) => hang(arms[k], l, [0, 0, -1], s.wrist[k]));
      s.legs.forEach((l, k) => {
        hang(feet[k], l, [0, 0.3, -1], 0);
        // Flat on the snow whatever the shin does, the toes a little out.
        feet[k][2].rotation.set(s.foot[k], (k ? -1 : 1) * 0.22, 0, "YXZ");
      });
    };
    return { group, pose };
  };
}
