import * as T from "three";
import { blob, join, mix, rod } from "./body-shapes";
import type { Descent } from "./engine";
import { alpine as p } from "./palette";
import { CAMP, icicles, piles, ridgeLane, ridgeTurn, ridgeX, SERACS, WHEELS } from "./prayer-ridge";
import { smooth } from "./traps";
import { heap, lerp, noise, type Heap, type P } from "./world-shapes";
import { yetiFigure } from "./yeti-model";

// The middle of PRAYER RIDGE (prayer-ridge.ts): towers of blue ice with prints
// of large feet between them, and who left them; the camp with red pandas on
// its tents; and the lane of golden wheels that turn as the skier goes by. To
// look at only, but for the ice and the piles on the way.
export function himalCamp(scene: T.Scene, r: Descent, materials: T.Material[], solid: T.Material) {
  const own = <M extends T.Material>(m: M) => (materials.push(m), m);
  const light = own(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
  const drawn: [T.Object3D, number, number][] = [];
  const show = (o: T.Object3D, from: number, to: number) => {
    o.frustumCulled = false;
    scene.add(o);
    drawn.push([o, from, to]);
  };
  const ice = heap(),
    camp = heap(),
    frames = heap(),
    glow = heap();
  towers(ice, r);
  const seats = tents(camp, glow, r);
  const posts = wheelFrames(frames, r);
  show(new T.Mesh(ice.shape(), solid), SERACS.from - 230, SERACS.to + 20);
  show(new T.Mesh(camp.shape(), solid), CAMP.from - 230, CAMP.to + 30);
  show(new T.Mesh(glow.shape(), light), CAMP.from - 230, CAMP.to + 30);
  show(new T.Mesh(frames.shape(), solid), WHEELS.from - 230, WHEELS.to + 20);

  // The wheels: gold, with letters round them.
  const drum = heap();
  const ring = (up: number, w: number): P[] => Array.from({ length: 12 }, (_, i) => [w * Math.cos((i * Math.PI) / 6), up, w * Math.sin((i * Math.PI) / 6)]);
  const rims = [ring(-1.15, 0.5), ring(-1.05, 0.95), ring(-0.8, 0.95), ring(-0.72, 0.86), ring(0.72, 0.86), ring(0.8, 0.95), ring(1.05, 0.95), ring(1.15, 0.5)];
  for (let k = 0; k + 1 < rims.length; k++) for (let i = 0; i < 12; i++) drum.quad(rims[k][i], rims[k][(i + 1) % 12], rims[k + 1][(i + 1) % 12], rims[k + 1][i], k === 1 || k === 5 ? p.flagRed : k === 3 ? p.flagYellow : p.amber, 0.88 + 0.16 * (i % 2));
  for (let i = 0; i < 6; i++) {
    const a = ((i * 2 + 1) * Math.PI) / 6,
      [x, z] = [0.86 * Math.cos(a), 0.86 * Math.sin(a)],
      turn = Math.PI / 2 - a;
    drum.box([x, 0.4, z], [0.42, 0.13, 0.08], p.maroon, turn);
    drum.box([x, 0, z], [0.13, 0.75, 0.08], p.maroon, turn);
    drum.box([x, -0.25, z], [0.36, 0.12, 0.08], p.maroon, turn);
  }
  const wheels = new T.InstancedMesh(drum.shape(), solid, posts.length),
    turns = posts.map((_, i) => i * 0.7);
  show(wheels, WHEELS.from - 230, WHEELS.to + 20);

  const yeti = yetiFigure(solid);
  yeti.whole.scale.setScalar(1.75);
  show(yeti.whole, SERACS.from - 130, SERACS.to - 8);
  const { body, head, tail, arm } = pandaShapes(),
    pandas = [body, head, tail, arm, arm].map((g) => {
      const m = new T.InstancedMesh(g, solid, seats.length);
      show(m, CAMP.from - 160, CAMP.to + 20);
      return m;
    });
  const o = new T.Object3D();
  o.rotation.order = "YXZ";
  const trunk = new T.Matrix4(),
    joint = new T.Matrix4();
  let last = 0;
  return () => {
    for (const [m, from, to] of drawn) m.visible = r.z > from && r.z < to;
    const calm = r.options.lowMotion,
      t = calm ? 0 : r.time,
      dt = Math.max(0, Math.min(0.1, t - last));
    last = t;
    if (yeti.whole.visible) {
      // Behind the next tower ahead; out it comes for a look, and back.
      const k = icicles.findIndex((q) => q.z > r.z + 9),
        { x, z, radius } = icicles[k < 0 ? 2 : k],
        far = z - r.z,
        side = k === 1 ? 1 : -1,
        out = smooth((62 - far) / 14) * (1 - smooth((25 - far) / 9)),
        at = x + side * (0.4 + (radius + 1.35) * out),
        back = z + 2.6;
      yeti.whole.position.set(at, r.ground(at, back) + 0.12 * Math.abs(Math.sin(t * 7)) * out, back);
      yeti.whole.rotation.set(0, Math.atan2(at - r.x, back - r.z) , -side * 0.22 * out);
      yeti.pose(t, { sit: 0, wave: 0.9 * smooth((44 - far) / 8) * out, look: 0 });
    }
    if (wheels.visible) {
      posts.forEach(([x, y, z], i) => {
        // The wind of the skier sets them going.
        turns[i] += dt * (0.5 + 9 * Math.exp(-(((z - r.z - 6) / 24) ** 2)));
        o.position.set(x, y, z);
        o.rotation.set(0, turns[i], 0);
        o.scale.setScalar(1);
        o.updateMatrix();
        wheels.setMatrixAt(i, o.matrix);
      });
      wheels.instanceMatrix.needsUpdate = true;
    }
    if (!pandas[0].visible) return;
    seats.forEach(({ at, act }, i) => {
      const near = 1 - smooth((Math.abs(at[2] - r.z - 18) - 14) / 14),
        // One stands up with its paws in the air, one naps, one waves its tail.
        up = act === 0 ? near : act === 1 ? 0 : 0.5 * near * (0.5 + 0.5 * Math.sin(t * 2 + i));
      const yaw = Math.atan2(at[0] - r.x, at[2] - r.z);
      o.position.set(...at);
      o.rotation.set(0, yaw, act === 0 ? 0.07 * Math.sin(t * 6) * near : 0);
      o.scale.setScalar(2);
      o.updateMatrix();
      trunk.copy(o.matrix);
      const put = (n: number, x: number, y: number, z: number, rx: number, ry: number, rz: number) => {
        o.position.set(x, y, z);
        o.rotation.set(rx, ry, rz);
        o.scale.setScalar(1);
        o.updateMatrix();
        pandas[n].setMatrixAt(i, joint.multiplyMatrices(trunk, o.matrix));
      };
      // Sitting, or up on its hind legs.
      put(0, 0, 0.08 * up, 0, act === 1 ? -0.5 : -0.12 * (1 - up), 0, 0);
      put(1, 0, 0.62 + 0.12 * up - (act === 1 ? 0.16 : 0), act === 1 ? -0.26 : -0.05, act === 1 ? -0.35 : 0.05 * Math.sin(t * 2 + i), 0.3 * Math.sin(t * 0.9 + i * 2) * (1 - near), 0.12 * Math.sin(t * 1.3 + i));
      put(2, 0, 0.1, 0.18, 0.25, 0.8 * Math.sin(t * (act === 2 ? 3.2 : 1.1) + i), 0);
      for (const s of [-1, 1]) put(s < 0 ? 3 : 4, s * 0.17, 0.46 + 0.1 * up, -0.04, 0.5 * (1 - up), 0, s * (0.25 + 2.45 * up + 0.15 * up * Math.sin(t * 9 + s)));
    });
    for (const m of pandas) m.instanceMatrix.needsUpdate = true;
  };
}

/** A tower of ice: a leaning blade, blue at its foot, white at its tip. */
function tower(h: Heap, r: Descent, x: number, z: number, w: number, tall: number, seed: number) {
  const y = r.ground(x, z) - 0.8,
    N = 6,
    M = 4,
    lean = [(noise(seed, 1) - 0.5) * tall * 0.22, (noise(seed, 2) - 0.5) * tall * 0.16],
    foot = new T.Color(p.serac),
    tip = new T.Color(p.white);
  const at = (i: number, j: number): P => {
    const u = j / M,
      a = ((i % N) * 2 * Math.PI) / N + seed,
      q = w * (1 - u) ** 0.8 * (0.85 + 0.3 * noise(i % N, seed + j));
    return [x + q * Math.cos(a) + lean[0] * u * u, y + tall * u, z + q * Math.sin(a) * 0.85 + lean[1] * u * u];
  };
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) h.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), mix(foot, tip, Math.min(1, (j + 0.2) / M + 0.22 * noise(i, j + seed))), 0.86 + 0.2 * noise(i, seed));
}
function towers(h: Heap, r: Descent) {
  for (const [k, o] of icicles.entries()) {
    tower(h, r, o.x, o.z, o.radius * 1.25, 9.5, k + 1);
    tower(h, r, o.x + 1.3, o.z + 0.7, 1.1, 5, k + 11);
    tower(h, r, o.x - 1.4, o.z - 0.4, 1, 4, k + 21);
  }
  for (let i = 0; i < 74; i++) {
    const s = i % 2 ? 1 : -1,
      z = SERACS.from - 14 + (SERACS.to - SERACS.from + 28) * (i / 74),
      out = 1.7 + 4.2 * noise(i, 3) ** 1.4,
      x = ridgeLane(z)[s < 0 ? 0 : 1] + s * out;
    tower(h, r, x, z, 1.1 + 1.1 * noise(i, 4), 4.5 + 8.5 * noise(i, 5), i + 40);
  }
  // Prints of large feet, from one tower to the next, and on to the camp.
  const way: [number, number][] = [[528, 3], [556, -3.2], [580, 0], [606, 3.4], [640, 2], [672, -2], [700, 3], [712, 2]];
  let n = 0;
  for (let z = 528; z < 712; z += 2.3) {
    const k = Math.max(1, way.findIndex((q) => q[0] >= z)),
      [a, b] = [way[k - 1], way[k]],
      u = (z - a[0]) / (b[0] - a[0]),
      s = n++ % 2 ? 1 : -1,
      x = ridgeX(z) + lerp(a[1], b[1], smooth(u)) + s * 0.55,
      put = (dx: number, dz: number, w: number, d: number) => {
        const ring = Array.from({ length: 8 }, (_, i): P => {
          const [px, pz] = [x + dx + w * Math.cos((i * Math.PI) / 4), z + dz + d * Math.sin((i * Math.PI) / 4)];
          return [px, r.ground(px, pz) + 0.06, pz];
        });
        for (let i = 1; i < 7; i++) h.tri(ring[0], ring[i], ring[i + 1], p.print);
      };
    put(0, 0, 0.36, 0.6);
    for (const e of [-1, 0, 1]) put(e * 0.27, 0.78, 0.12, 0.14);
  }
}

/** Domes in orange and yellow, crates and barrels; returns where the pandas
 *  sit, and what each does. */
function tents(h: Heap, lit: Heap, r: Descent) {
  const seats: { at: P; act: number }[] = [];
  const tent = (z: number, side: number, w: number, colour: string, seed: number) => {
    const x = ridgeX(z) + side,
      y = Math.min(r.ground(x - w, z), r.ground(x + w, z), r.ground(x, z + w)) - 0.1,
      N = 12,
      M = 5,
      at = (i: number, j: number, k = 1): P => {
        const a = (i * 2 * Math.PI) / N + ridgeTurn(z),
          v = (j / M) * (Math.PI / 2);
        return [x + k * w * Math.cos(v) * Math.cos(a), y + k * w * 0.95 * Math.sin(v), z + k * w * Math.cos(v) * Math.sin(a)];
      };
    for (let i = 0; i < N; i++)
      for (let j = 0; j < M; j++) {
        // The side toward the skier has the door.
        const door = (i === 8 || i === 9) && j < 3;
        (door ? lit : h).quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), door ? p.lamplight : j > 3 || i % 4 === 0 ? p.white : colour, door ? 0.95 : 0.9 + 0.12 * (i % 2));
      }
    for (const i of [2, 6, 8, 10]) for (let j = 0; j < M; j++) h.beam(at(i, j, 1.02), at(i, j + 1, 1.02), 0.13, p.dark);
    seats.push({ at: [x, y + w * 0.95, z], act: seed % 3 });
  };
  ([[728, 14.6, 2.7, p.tent], [738, -15.4, 3, p.flagYellow], [756, 15.6, 3.1, p.flagRed], [768, -14.8, 2.7, p.tent], [784, 15, 2.8, p.flagYellow], [800, -15.6, 3.1, p.tent], [818, 15.4, 3, p.tent], [834, -15, 2.8, p.flagRed], [750, -22.5, 2.6, p.tent], [776, 22, 2.7, p.tent], [812, 22.5, 2.6, p.flagYellow]] as const).forEach(([z, side, w, colour], i) => tent(z, side, w, colour, i));
  // Barrels and crates under a net, with a seat on top.
  for (const [k, { x, z }] of piles.entries()) {
    const y = r.ground(x, z) - 0.2;
    for (const [i, [dx, dz, up]] of ([[-1, 0, 0], [0.2, -0.6, 0], [1.2, 0.1, 0], [0, 0.9, 0], [-0.4, 0, 1.5], [0.7, 0.1, 1.5]] as const).entries()) {
      const blue = (i + k) % 2,
        g: P = [x + dx, y + up + 0.8, z + dz];
      h.box(g, [1.25, 1.5, 1.25], blue ? p.flagBlue : p.plank, i * 0.4, 0.95, up ? p.white : undefined);
      h.box([g[0], g[1] + 0.35, g[2]], [1.32, 0.12, 1.32], blue ? p.white : p.dark, i * 0.4);
    }
    h.beam([x + 1.4, y, z + 1], [x + 1.4, y + 5.4, z + 1], 0.12, p.dark);
    h.tri([x + 1.4, y + 5.3, z + 1], [x + 1.4, y + 4.3, z + 1], [x - 0.3, y + 4.8, z + 1], p.flagRed);
    seats.push({ at: [x + 0.1, y + 3.1, z], act: k * 2 });
  }
  return seats;
}

/** The posts and small roofs over the wheels; returns their middles. */
function wheelFrames(h: Heap, r: Descent) {
  const out: P[] = [];
  for (const s of [-1, 1])
    for (let z = WHEELS.from; z <= WHEELS.to; z += 6) {
      const x = ridgeX(z) + s * WHEELS.off,
        y = r.ground(x, z),
        turn = ridgeTurn(z);
      const at = (a: number, up: number, b: number): P => [x + a * Math.cos(turn) + b * Math.sin(turn), y + up, z - a * Math.sin(turn) + b * Math.cos(turn)];
      h.box(at(0, 0.2, 0), [2.3, 1, 5.9], p.white, turn, 0.97);
      h.box(at(0, 0.74, 0), [2.4, 0.16, 5.9], p.maroon, turn);
      for (const b of [-2.7, 2.7]) h.beam(at(0, 0.7, b), at(0, 3.7, b), 0.34, p.flagRed);
      h.beam(at(0, 0.7, 0), at(0, 3.7, 0), 0.1, p.dark);
      h.box(at(0, 3.75, 0), [0.5, 0.3, 6], p.flagGreen, turn);
      const roof = [at(-1.45, 3.8, -3), at(-1.45, 3.8, 3), at(1.45, 3.8, 3), at(1.45, 3.8, -3), at(-0.2, 4.7, -3), at(-0.2, 4.7, 3), at(0.2, 4.7, 3), at(0.2, 4.7, -3)];
      h.block(roof, p.white);
      h.box(at(-s * 1.45, 3.78, 0), [0.14, 0.26, 6], p.flagYellow, turn);
      out.push(at(0, 2.2, 0));
    }
  return out;
}

/** A red panda that sits, its face toward -z: rust above, dark below, a pale
 *  mask, and a tail in rings. */
function pandaShapes() {
  const rust = new T.Color(p.panda),
    dark = new T.Color(p.pandaDark),
    pale = new T.Color(p.white),
    ink = new T.Color(p.plume),
    ringed = new T.Color(p.tent).lerp(new T.Color(p.white), 0.35);
  const body = join([
    blob(rust, [0, 0.27, 0.02], [0.22, 0.29, 0.2]),
    blob(dark, [0, 0.24, -0.07], [0.17, 0.24, 0.15]),
    ...[-1, 1].flatMap((s) => [blob(dark, [s * 0.15, 0.09, -0.12], [0.09, 0.09, 0.16]), blob(dark, [s * 0.16, 0.05, -0.27], [0.07, 0.05, 0.08])]),
  ]);
  const head = join([
    blob(rust, [0, 0.08, 0], [0.22, 0.185, 0.17]),
    blob(pale, [0, 0.03, -0.14], [0.085, 0.06, 0.07]),
    blob(ink, [0, 0.055, -0.208], [0.03, 0.022, 0.018]),
    ...[-1, 1].flatMap((s) => [
      blob(pale, [s * 0.14, 0.04, -0.085], [0.075, 0.065, 0.07]),
      blob(pale, [s * 0.075, 0.155, -0.12], [0.04, 0.026, 0.03]),
      blob(rust, [s * 0.085, 0.04, -0.13], [0.03, 0.07, 0.04]),
      blob(ink, [s * 0.08, 0.095, -0.15], [0.026, 0.032, 0.024]),
      blob(pale, [s * 0.08 + 0.008, 0.106, -0.17], [0.008, 0.009, 0.007]),
      blob(pale, [s * 0.17, 0.225, 0.01], [0.075, 0.085, 0.04]),
      blob(rust, [s * 0.165, 0.215, -0.018], [0.045, 0.055, 0.03]),
    ]),
  ]);
  const tail = join(Array.from({ length: 6 }, (_, i) => rod([0, 0.02 + 0.01 * i, i * 0.12], [0, 0.03 + 0.01 * i, (i + 1) * 0.12], 0.085 + 0.012 * Math.min(i, 2), i === 5 ? 0.03 : 0.09 + 0.01 * Math.min(i, 2), i % 2 ? ringed : rust)));
  const arm = join([rod([0, 0, 0], [0, -0.24, -0.02], 0.07, 0.055, dark), blob(dark, [0, -0.27, -0.03], [0.06, 0.05, 0.065])]);
  return { body, head, tail, arm };
}
