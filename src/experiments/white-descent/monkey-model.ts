import * as T from "three";
import { blob, join, mix, rod, skin } from "./body-shapes";
import { bearModel } from "./bear-model";
import type { Descent } from "./engine";
import { aim, BALL, ballAt, DOWN, seat, THROW, type Monkey } from "./monkeys";
import { alpine as p } from "./palette";
import { smooth } from "./traps";

// The Japanese macaque in its winter coat: thick grey-brown fur, pale below,
// a bare red face and seat, a stump of a tail. It sits on its haunches with
// its knees up, raises a snowball over its head, throws it, and is pleased
// with itself when it hits. In BEAR HOLLOW bear cubs do the same. The balls and their marks on the snow are here too.
const SCALE = 3.5;
// A cub in its place: larger than those that walk, to be seen from as far.
const CUB = 1.3;
const PUFFS = 90;
const dims = { clear: 1, snowfall: 0.92, dusk: 0.72, night: 0.42 };
const UPPER = 0.17;

/** The body of a macaque that sits: its trunk, head and arms. */
export function macaqueShapes() {
  const fur = new T.Color(p.macaque),
    pale = new T.Color(p.macaquePale),
    deep = new T.Color(p.macaqueDark),
    bare = new T.Color(p.macaqueFace),
    dark = new T.Color(p.bearPad),
    white = new T.Color(p.white);
  const trunk = [
    skin(
      [
        [0, 0, 0.05, 0.11, 0.1],
        [0.05, 0, 0.05, 0.19, 0.18],
        [0.16, 0, 0.04, 0.205, 0.185],
        [0.3, 0, 0.01, 0.18, 0.155],
        [0.41, 0, -0.01, 0.155, 0.13],
        [0.49, 0, -0.02, 0.09, 0.09],
      ],
      (y, _x, z) => (z < -0.45 ? mix(fur, pale, 0.8) : mix(fur, deep, z * 0.5 + 0.25 - y * 0.4)),
    ),
    blob(bare, [0, 0.06, 0.215], [0.08, 0.06, 0.03]),
    blob(fur, [0, 0.14, 0.235], [0.03, 0.055, 0.035]),
  ];
  for (const side of [-1, 1])
    trunk.push(
      rod([side * 0.12, 0.09, 0], [side * 0.185, 0.25, -0.19], 0.09, 0.062, fur),
      blob(fur, [side * 0.185, 0.25, -0.19], [0.066, 0.066, 0.066]),
      rod([side * 0.185, 0.25, -0.19], [side * 0.15, 0.04, -0.23], 0.058, 0.036, mix(fur, deep, 0.4)),
      blob(deep, [side * 0.15, 0.025, -0.28], [0.042, 0.026, 0.085]),
    );
  // The head about its neck, its face to -z.
  const head = [
    blob(fur, [0, 0.1, 0.015], [0.135, 0.135, 0.125]),
    blob(bare, [0, 0.09, -0.082], [0.088, 0.09, 0.052]),
    blob(mix(bare, pale, 0.3), [0, 0.05, -0.125], [0.052, 0.042, 0.042]),
    // The brow and the tuft over it, the nostrils and a small smile.
    blob(mix(bare, deep, 0.25), [0, 0.135, -0.118], [0.068, 0.014, 0.018]),
    blob(fur, [0, 0.19, -0.07], [0.085, 0.045, 0.06]),
    blob(dark, [0, 0.066, -0.166], [0.014, 0.007, 0.006]),
    blob(dark, [0, 0.032, -0.162], [0.026, 0.005, 0.007]),
  ];
  for (const side of [-1, 1])
    head.push(
      blob(pale, [side * 0.1, 0.055, -0.045], [0.05, 0.075, 0.05], side * 0.25),
      blob(bare, [side * 0.134, 0.11, 0.0], [0.018, 0.034, 0.026]),
      blob(dark, [side * 0.036, 0.105, -0.128], [0.017, 0.021, 0.013]),
      blob(white, [side * 0.036 + 0.006, 0.113, -0.14], [0.005, 0.006, 0.004]),
    );
  return {
    trunk: join(trunk),
    head: join(head),
    upper: join([blob(fur, [0, 0, 0], [0.062, 0.062, 0.062]), rod([0, 0, 0], [0, -UPPER, 0], 0.06, 0.044, fur)]),
    lower: join([
      blob(fur, [0, 0, 0], [0.045, 0.045, 0.045]),
      rod([0, 0, 0], [0, -0.16, 0], 0.046, 0.03, mix(fur, deep, 0.35)),
      blob(deep, [0, -0.185, 0], [0.032, 0.042, 0.026]),
    ]),
  };
}

export function monkeyScenery(scene: T.Scene, r: Descent, monkeys: readonly Monkey[], materials: T.Material[]) {
  const dim = dims[r.course.weather ?? "clear"];
  const coat = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    // Bluer than the snow behind it, so that it is seen against it.
    snow = new T.MeshLambertMaterial({ color: p.frost, emissive: p.cerulean, emissiveIntensity: 0.12 * dim, flatShading: true }),
    powder = new T.MeshLambertMaterial({ color: p.white, emissive: p.sky, emissiveIntensity: 0.28 * dim, flatShading: true });
  const flat = (opacity: number) =>
    new T.MeshBasicMaterial({
      color: p.ink,
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
  const dusk = flat(0.34);
  materials.push(coat, snow, powder, dusk);
  // Lighter than a grown bear, like the cubs of cubs-scene.ts.
  const cubs = r.course.throwers === "cubs";
  if (cubs) coat.color.setRGB(1.22, 1.16, 1.08);
  const cub = cubs ? bearModel(coat) : null;
  const shape = cubs ? null : macaqueShapes(),
    disc = new T.CircleGeometry(1, 20),
    hoop = new T.RingGeometry(0.78, 1, 28),
    round = new T.IcosahedronGeometry(1, 2);
  for (const g of [disc, hoop]) g.rotateX(-Math.PI / 2);
  const part = (to: T.Object3D, g: T.BufferGeometry, x: number, y: number, z: number, m: T.Material = coat) => {
    const o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    to.add(o);
    return o;
  };
  const puffs = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), powder, PUFFS);
  puffs.frustumCulled = false;
  scene.add(puffs);
  const still = new T.Object3D();
  let used = 0;
  const puff = (x: number, y: number, z: number, size: number) => {
    if (used >= PUFFS || size < 0.02) return;
    still.position.set(x, y, z);
    still.rotation.set(used, used * 2, 0);
    still.scale.setScalar(size);
    still.updateMatrix();
    puffs.setMatrixAt(used++, still.matrix);
  };
  const lay = (o: T.Object3D, x: number, z: number, size: number) => {
    o.position.set(x, r.rim(x, z) + 0.16, z);
    o.rotation.set(Math.atan((r.rim(x, z - 1) - r.rim(x, z + 1)) / 2), 0, Math.atan((r.rim(x + 1, z) - r.rim(x - 1, z)) / 2));
    o.scale.setScalar(size);
  };
  // look: how far a monkey up in a tree turns its head to the skier.
  type Mood = { i: number; raise: number; swing: number; rest: number; glad: number; look?: number };
  // Whoever throws: its body, the ball it holds, and how it moves.
  const macaque = (shape: ReturnType<typeof macaqueShapes>) => {
    const whole = new T.Group();
    whole.scale.setScalar(SCALE);
    const arms = [-1, 1].map((side) => {
      const upper = part(whole, shape.upper, side * 0.155, 0.4, -0.02),
        lower = part(upper, shape.lower, 0, -UPPER, 0);
      return { side, upper, lower };
    });
    part(whole, shape.trunk, 0, 0, 0);
    const held = part(arms[1].lower, round, 0, -0.26, 0, snow);
    held.scale.setScalar(BALL / SCALE);
    const head = part(whole, shape.head, 0, 0.47, -0.03);
    const move = ({ i, raise, swing, rest, glad, look }: Mood) => {
      if (look !== undefined) {
        // Its knees and one arm about the trunk; the other arm throws sideways.
        const up = raise * (1 - rest);
        head.rotation.set(0, look, 0);
        arms[1].upper.rotation.set(0.35, 0, 0.35 + up * (2.35 * (1 - swing) + 0.75 * swing) + glad * 2);
        arms[1].lower.rotation.set(0.2, 0, up * 0.5 * (1 - swing));
        arms[0].upper.rotation.set(1.3, 0, 0.12);
        arms[0].lower.rotation.set(0.5, 0, 0.2);
        return;
      }
      head.rotation.set(-0.06 - 0.1 * raise * (1 - rest), 0, r.options.lowMotion ? 0 : 0.1 * Math.sin(r.time * 1.3 + i * 2));
      // Right arm: from the knee up behind the head, over, and down again.
      const up = raise * (1 - rest);
      arms[1].upper.rotation.x = 0.75 + up * (2.75 * (1 - swing) + 0.7 * swing) + glad * 2.2;
      arms[1].lower.rotation.x = 0.35 + up * (0.55 * (1 - swing) - 0.25 * swing);
      arms[0].upper.rotation.x = 0.75 + 0.5 * up + glad * 2.2;
      arms[0].lower.rotation.x = 0.35;
      for (const a of arms) a.upper.rotation.z = a.side * (0.1 + 0.3 * glad);
    };
    return { whole, held, move };
  };
  const young = (make: ReturnType<typeof bearModel>) => {
    const { group: whole, pitch, face } = make();
    whole.scale.setScalar(CUB);
    face.scale.setScalar(1.3);
    const held = part(whole, round, 0, 0, 0, snow);
    held.scale.setScalar(BALL / CUB);
    const move = ({ i, ...mood }: Mood) => {
      held.position.set(...pitch({ ...mood, time: r.options.lowMotion ? 0 : r.time + i * 2 }));
    };
    return { whole, held, move };
  };
  const all = monkeys.map(() => {
    const mark = flat(0),
      body = cub ? young(cub) : macaque(shape!);
    materials.push(mark);
    scene.add(body.whole);
    return {
      ...body,
      mark,
      shadow: part(scene, disc, 0, 0, 0, dusk),
      ball: part(scene, round, 0, 0, 0, snow),
      below: part(scene, disc, 0, 0, 0, dusk),
      ring: part(scene, hoop, 0, 0, 0, mark),
    };
  });
  return () => {
    const calm = r.options.lowMotion;
    used = 0;
    monkeys.forEach((m, i) => {
      const o = all[i],
        near = m.z > r.z - 30 && m.z < r.z + 260;
      o.whole.visible = o.shadow.visible = near;
      o.ball.visible = o.below.visible = o.ring.visible = false;
      if (!near) return;
      const t = r.thrown(m),
        hit = r.sincePelt(m),
        b = t && ballAt(t),
        u = b ? b.u : 0;
      // It lifts the ball in good time, throws, and lets the arm swing out.
      const raise = t ? 1 : r.friendly ? 0 : smooth((r.z - aim(m, r.x).z + THROW + 45) / 38),
        swing = t ? smooth(u / 0.07) : 0,
        rest = t ? smooth((u - 0.3) / 0.2) : 0,
        glad = hit !== null && hit < 3 && !calm ? 1 - smooth((hit - 2.2) / 0.8) : 0;
      const x = seat(m, r.x, r.z),
        run = Math.min(1, Math.abs(x - m.x) / 1.5),
        beat = calm ? 0 : Math.abs(Math.sin(r.time * 9 + i));
      const hop = beat * (0.45 * glad + 0.4 * run) + 0.25 * swing * (1 - rest);
      const turn = Math.atan2(x - r.x, Math.max(5, m.z - r.z));
      if (m.up) {
        // Its belly to the trunk, beyond it as seen from the run; the arm that
        // throws is the one up the hill.
        const side = Math.sign(m.x),
          facing = (-side * Math.PI) / 2;
        o.whole.position.set(x, r.rim(x, m.z) + m.up + 0.12 * hop, m.z);
        o.whole.rotation.y = facing;
        o.whole.scale.x = -side * SCALE;
        o.shadow.visible = false;
        o.move({ i, raise, swing, rest, glad, look: -side * Math.max(-1.75, Math.min(1.75, turn - facing)) });
      } else {
        o.whole.position.set(x, r.rim(x, m.z) + hop, m.z);
        o.whole.rotation.y = turn * 0.9;
        lay(o.shadow, x, m.z, 0.85 - hop * 0.25);
        o.move({ i, raise, swing, rest, glad });
      }
      o.held.visible = !t && !r.friendly;
      if (t && b && b.u < DOWN && hit === null) {
        const y = r.rim(b.x, b.z) + b.up;
        o.ball.visible = o.below.visible = o.ring.visible = true;
        o.ball.position.set(b.x, y, b.z);
        o.ball.rotation.set(u * 14, u * 9, 0);
        o.ball.scale.setScalar(BALL);
        lay(o.below, b.x, b.z, BALL * 1.2);
        // Where it will come down: a ring that closes and darkens.
        o.mark.opacity = 0.2 + 0.5 * Math.min(1, u);
        lay(o.ring, t.to.x, t.to.z, 1.9 - 0.9 * Math.min(1, u));
        if (!calm)
          for (let k = 1; k < 8; k++) {
            const past = ballAt({ ...t, p: t.p - k * 1.3 });
            if (t.p - k * 1.3 > t.at) puff(past.x, r.rim(past.x, past.z) + past.up, past.z, BALL * 0.5 * (1 - k / 8));
          }
      }
      // It bursts, on the skier or in the snow.
      const after = hit !== null ? hit : t && b && b.u >= DOWN ? (t.p - t.at - DOWN * (t.to.z - t.at)) / 24 : -1;
      if (!t || after < 0 || after > 0.7) return;
      const at = hit !== null ? { x: r.x, y: r.y + 1.1, z: r.z + 0.5 } : { ...t.to, y: r.rim(t.to.x, t.to.z) + 0.2 };
      for (let k = 0; k < (calm ? 6 : 22); k++) {
        const a = k * 2.4,
          out = 0.3 + (1.4 + (k % 5) * 0.5) * after;
        puff(
          at.x + Math.cos(a) * out,
          at.y + (1.5 + (k % 4)) * after - 4.9 * after * after,
          at.z + Math.sin(a) * out,
          (0.13 + (k % 3) * 0.05) * (1 - after / 0.7),
        );
      }
    });
    puffs.count = used;
    puffs.instanceMatrix.needsUpdate = true;
  };
}
