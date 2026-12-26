import * as T from "three";
import { blob, join, rod, skin } from "./body-shapes";
import type { Descent } from "./engine";
import { cairns, TROLL } from "./fjord-run";
import { alpine as p } from "./palette";
import { heap, lerp, noise, plumes, type Heap, type P } from "./world-shapes";

// The middle of FJORD RUN (fjord-run.ts): the troll of stone that follows the
// skier with its eyes, the huts with goats on their roofs of turf, the church
// of tarred wood, and the stone men on the knife. To look at only, but for
// the feet of the troll and the stone men.
export function fjordValley(scene: T.Scene, r: Descent, materials: T.Material[], solid: T.Material) {
  const own = <M extends T.Material>(m: M) => (materials.push(m), m);
  const light = own(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
  const drawn: [T.Object3D, number, number][] = [];
  const show = (o: T.Object3D, from: number, to: number) => {
    o.frustumCulled = false;
    scene.add(o);
    drawn.push([o, from, to]);
  };
  const giant = heap(),
    still = heap(),
    lamps = heap();
  const Y = troll(giant, r);
  const smoke = [
    turfHut(still, lamps, r, -17.8, 792, Math.PI - 0.5, 1),
    turfHut(still, lamps, r, 18.2, 800, Math.PI + 0.45, 1.1),
    turfHut(still, lamps, r, -18.4, 826, Math.PI - 0.42, 1.15),
    turfHut(still, lamps, r, -17.8, 862, Math.PI - 0.5, 1),
    turfHut(still, lamps, r, 17.8, 884, Math.PI + 0.5, 0.95),
  ];
  church(still, lamps, r, 23, 846, Math.PI + 0.42);
  for (const [k, c] of cairns.entries()) cairn(still, r, c.x, c.z, k);
  show(new T.Mesh(giant.shape(), solid), 420, 740);
  show(new T.Mesh(still.shape(), solid), 520, 1080);
  show(new T.Mesh(lamps.shape(), light), 520, 920);
  const hearth = plumes(scene, r, smoke, materials, 0.8);

  // The eyes of the troll: amber, with pupils that follow, and lids.
  const eyes = [-1, 1].map((s) => {
    const g = new T.Group();
    g.position.set(s * 2.05, Y + 20.6, TROLL.z - 9.2);
    const ball = new T.Mesh(blob(new T.Color(p.lantern), [0, 0, 0], [1.15, 1.15, 0.8]), light),
      pupil = new T.Mesh(join([blob(new T.Color(p.plume), [0, 0, 0], [0.55, 0.62, 0.3]), blob(new T.Color(p.white), [0.18, 0.24, -0.24], [0.17, 0.18, 0.1])]), light),
      lid = new T.Mesh(blob(new T.Color(p.fjordRock), [0, 0, 0], [1.32, 1.32, 1]), solid);
    g.add(ball, pupil, lid);
    show(g, 420, 740);
    return { g, pupil, lid };
  });

  // The goats: some graze the turf, some look up at whoever comes.
  const { body, head } = goatShapes(),
    GOATS = [
      { hut: [-17.8, 792, Math.PI - 0.5, 1], along: -1.6, face: 1.9 }, { hut: [-17.8, 792, Math.PI - 0.5, 1], along: 1.7, face: 0.3 },
      { hut: [18.2, 800, Math.PI + 0.45, 1.1], along: 0.4, face: -1.4 }, { hut: [-18.4, 826, Math.PI - 0.42, 1.15], along: 0, face: 2.4 },
      { hut: [-17.8, 862, Math.PI - 0.5, 1], along: 1.2, face: 1.2 }, { hut: [17.8, 884, Math.PI + 0.5, 0.95], along: -0.6, face: -0.8 },
    ] as const;
  const bodies = new T.InstancedMesh(body, solid, GOATS.length),
    heads = new T.InstancedMesh(head, solid, GOATS.length);
  show(bodies, 560, 920);
  show(heads, 560, 920);
  const o = new T.Object3D(),
    trunk = new T.Matrix4(),
    joint = new T.Matrix4();
  return () => {
    for (const [m, from, to] of drawn) m.visible = r.z > from && r.z < to;
    if (r.z > 540 && r.z < 910) hearth();
    if (r.z < 420 || r.z > 920) return;
    const t = r.options.lowMotion ? 0 : r.time;
    const near = r.z > TROLL.z - 120 ? 1 : 0;
    for (const { g, pupil, lid } of eyes) {
      const dx = r.x - g.position.x,
        dy = r.y + 2 - g.position.y,
        dz = r.z - g.position.z,
        far = Math.hypot(dx, dy, dz) || 1;
      pupil.position.set((dx / far) * 0.62, Math.max(-0.6, (dy / far) * 0.75), -0.62);
      // Half asleep from afar, wide awake as one comes, a wink now and then.
      const blink = Math.max(0, 1 - Math.abs(((t + 0.6) % 3.1) - 0.2) * 7),
        open = Math.max(0, (near ? 1 : 0.35) - blink);
      lid.position.set(0, 0.25 + 1.15 * open, 0.1 - 0.1 * open);
    }
    GOATS.forEach(({ hut: [x, z, turn, size], along, face }, i) => {
      const hop = i % 3 === 1 ? Math.max(0, Math.sin(t * 5)) * 0.35 * Math.max(0, Math.sin(t * 0.9)) : 0,
        graze = i % 2 ? 0 : 0.5 + 0.5 * Math.sin(t * 0.7 + i * 2);
      o.position.set(x + along * Math.sin(turn), hutRidge(r, x, z, turn, size) + hop, z + along * Math.cos(turn));
      o.rotation.set(0, face + 0.15 * Math.sin(t * 0.6 + i), 0);
      o.scale.setScalar(2.1);
      o.updateMatrix();
      trunk.copy(o.matrix);
      bodies.setMatrixAt(i, trunk);
      o.position.set(0, 0.86, -0.36);
      o.rotation.set(-1.25 * graze * graze + 0.08 * Math.sin(t * 3 + i), 0.35 * Math.sin(t * 0.8 + i * 1.3) * (1 - graze), 0);
      o.scale.setScalar(1);
      o.updateMatrix();
      heads.setMatrixAt(i, joint.multiplyMatrices(trunk, o.matrix));
    });
    bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
  };
}

/** A lump of rock with snow on what faces up. */
function lump(h: Heap, [x, y, z]: P, [rx, ry, rz]: P, seed: number, colour: string = p.fjordRock, snow = 0.62) {
  const N = 10,
    M = 7,
    at = (i: number, j: number): P => {
      const a = ((i % N) * 2 * Math.PI) / N,
        v = -Math.PI / 2 + (j * Math.PI) / M,
        q = 0.9 + 0.2 * noise(j === 0 || j === M ? 0 : i % N, seed + j * 1.7);
      return [x + rx * q * Math.cos(v) * Math.cos(a), y + ry * q * Math.sin(v), z + rz * q * Math.cos(v) * Math.sin(a)];
    };
  for (let j = 0; j < M; j++)
    for (let i = 0; i < N; i++) {
      const up = Math.sin(-Math.PI / 2 + ((j + 0.5) * Math.PI) / M);
      h.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), up > snow ? p.white : colour, up > snow ? 1 : 0.78 + 0.3 * noise(i, j + seed));
    }
}
/** A limb of rock from a to b. */
function limb(h: Heap, a: P, b: P, wide: number, end: number, seed: number) {
  const n = 5;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1),
      w = lerp(wide, end, u) * (0.92 + 0.2 * noise(i, seed));
    lump(h, [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)], [w, w * 1.15, w], seed + i, p.fjordRock, 0.8);
  }
}
/** The troll: it crouches over the way, hands on its knees, and bends its
 *  great head to see who skis there. Returns the height of its ground. */
function troll(h: Heap, r: Descent) {
  const { z, leg } = TROLL,
    Y = r.ground(0, z);
  for (const s of [-1, 1]) {
    const foot = r.ground(s * leg, z - 3);
    lump(h, [s * leg, foot + 0.6, z - 3.4], [2.7, 1.7, 3.6], 3 + s, p.fjordRock, 0.5);
    for (let k = 0; k < 3; k++) lump(h, [s * leg + (k - 1) * 1.7, foot + 0.5, z - 6.6], [0.95, 0.9, 1.1], 40 + k + s, p.stone, 0.75);
    limb(h, [s * leg, foot + 1.8, z - 1.6], [s * (leg + 0.2), Y + 8.4, z - 2.6], 2.1, 2.3, 11 + s);
    limb(h, [s * (leg + 0.2), Y + 8.8, z - 2.4], [s * 5, Y + 13, z + 4], 2.3, 3, 17 + s);
    // The arms, out and down to the knees.
    limb(h, [s * 7.4, Y + 19, z + 1], [s * 13.6, Y + 14, z - 1.5], 2.5, 1.9, 23 + s);
    limb(h, [s * 13.6, Y + 14, z - 1.5], [s * 10.4, Y + 10.6, z - 4.4], 1.9, 1.7, 29 + s);
    lump(h, [s * 9.8, Y + 10.6, z - 4.8], [2.3, 1.2, 1.8], 50 + s, p.stone, 0.7);
  }
  lump(h, [0, Y + 17, z + 3.6], [8.6, 5.6, 6.2], 5, p.fjordRock, 0.55);
  // A loincloth of moss and icicles under the belly.
  for (let k = -5; k <= 5; k++) h.tri([k * 1.1 - 0.5, Y + 12.4, z + 0.2], [k * 1.1 + 0.5, Y + 12.4, z + 0.2], [k * 1.1, Y + 10.6 - 0.9 * noise(k, 3), z], k % 3 ? p.turf : p.frost, 0.9);
  // The head: brow, cheeks, a long nose that droops, a wide shy smile.
  const [hy, hz] = [Y + 19.6, z - 4.4];
  lump(h, [0, hy, hz], [5.2, 4.7, 4.4], 61, p.fjordRock, 0.72);
  lump(h, [0, hy - 2.8, hz - 1.6], [3.9, 2.2, 3.2], 67, p.stone, 2);
  for (const s of [-1, 1]) {
    lump(h, [s * 2.2, hy + 2.7, hz - 4.2], [1.9, 0.7, 1.1], 71 + s, p.stone, 0.45);
    lump(h, [s * 6, hy + 0.4, hz + 0.6], [1.9, 2.3, 0.7], 75 + s, p.stone, 0.75);
    lump(h, [s * 3.1, hy - 1.1, hz - 3.6], [1.3, 1.1, 1], 79 + s, p.stone, 2);
  }
  lump(h, [0, hy + 0.2, hz - 5.2], [1.1, 1.5, 1.5], 83, p.stone, 0.85);
  lump(h, [0, hy - 1.4, hz - 6.4], [1.45, 1.5, 1.7], 85, p.stone, 0.7);
  // Three hairs on the end of it, as a troll should have.
  for (const s of [-1, 0, 1]) h.beam([s * 0.4, hy - 0.4, hz - 7.4], [s * 0.9, hy + 0.8, hz - 8.2], 0.12, p.bark);
  for (let k = -4; k < 4; k++) {
    const mouth = (i: number): P => [i * 0.62, hy - 3.5 + 0.05 * i * i, hz - 4.75 + 0.05 * i * i];
    h.beam(mouth(k), mouth(k + 1), 0.4, p.plume);
  }
  for (const s of [-1, 1]) h.box([s * 1.5, hy - 3.1, hz - 4.95], [0.62, 0.75, 0.3], p.white);
  // Firs and tufts of turf grow in its hair.
  for (let k = 0; k < 9; k++) {
    const a = k * 0.72 - 0.4,
      [x, zz] = [3.6 * Math.cos(a), hz + 0.6 + 2.4 * Math.sin(a)],
      y = hy + 3.6,
      tall = 2.4 + 2.2 * noise(k, 9);
    for (let j = 0; j < 3; j++) {
      const [w, b] = [1.25 - 0.32 * j, y + tall * (0.12 + 0.27 * j)];
      for (let i = 0; i < 6; i++) {
        const [c, d] = [(i * Math.PI) / 3, ((i + 1) * Math.PI) / 3];
        h.tri([x + w * Math.cos(c), b, zz + w * Math.sin(c)], [x + w * Math.cos(d), b, zz + w * Math.sin(d)], [x, b + tall * 0.42, zz], (i + j) % 3 ? p.pine : p.white, 0.9);
      }
    }
  }
  return Y;
}

const hutFloor = (r: Descent, x: number, z: number, turn: number, size: number) => {
  const s = Math.sin(turn),
    k = Math.cos(turn);
  return Math.min(...[-3, 3].flatMap((a) => [-4, 4].map((b) => r.ground(x + (a * k + b * s) * size, z + (-a * s + b * k) * size)))) + 0.6;
};
const hutRidge = (r: Descent, x: number, z: number, turn: number, size: number) => hutFloor(r, x, z, turn, size) + 5.35 * size;
/** A hut of dark logs under a roof of turf, grass through its snow. Returns
 *  the top of its chimney. */
function turfHut(h: Heap, lit: Heap, r: Descent, x: number, z: number, turn: number, size: number): P {
  const y = hutFloor(r, x, z, turn, size),
    s = Math.sin(turn),
    k = Math.cos(turn),
    at = (a: number, up: number, b: number): P => [x + (a * k + b * s) * size, y + up * size, z + (-a * s + b * k) * size],
    put = (t: Heap, a: number, up: number, b: number, of: P, colour: string, tint = 1) => t.box(at(a, up, b), [of[0] * size, of[1] * size, of[2] * size], colour, turn, tint);
  put(h, 0, -1.2, 0, [6.2, 2.6, 8.2], p.stone, 0.85);
  for (let i = 0; i < 6; i++) put(h, 0, 0.35 + i * 0.5, 0, [6 + (i % 2) * 0.3, 0.46, 8 + ((i + 1) % 2) * 0.3], p.tar, 0.85 + 0.25 * (i % 2));
  for (const e of [-1, 1]) {
    h.tri(at(-3, 3.1, e * 4), at(3, 3.1, e * 4), at(0, 4.7, e * 4), p.tar);
    for (const a of [-1.5, 1.5]) {
      put(h, a, 1.8, e * 4.14, [1.35, 1.35, 0.1], p.white);
      put(lit, a, 1.8, e * 4.2, [1.05, 1.05, 0.1], p.lamplight);
    }
    put(h, 0, 1.4, e * 4.16, [1.1, 2.2, 0.12], p.cabin);
    // Turf, thick, white above.
    const slab = (low: number, high: number, colour: string, out: number) =>
      h.block([at(0, 4.75 + low, -out), at(0, 4.75 + low, out), at(e * 3.9, 2.75 + low, out), at(e * 3.9, 2.75 + low, -out), at(0, 4.75 + high, -out), at(0, 4.75 + high, out), at(e * 3.9, 2.75 + high, out), at(e * 3.9, 2.75 + high, -out)], colour);
    slab(0, 0.38, p.turf, 4.8);
    slab(0.38, 0.58, p.white, 4.6);
    for (let i = 0; i < 16; i++) {
      const u = noise(i, e + x),
        g = at(e * 3.7 * u, 5.3 - 2 * u, -4.4 + 8.8 * noise(i, e + z));
      for (const d of [-0.16, 0, 0.16]) h.tri([g[0] - 0.1, g[1], g[2]], [g[0] + 0.1, g[1], g[2]], [g[0] + d * 2, g[1] + 0.55 + 0.3 * noise(i, d), g[2] + d], p.turf, 1.1);
    }
  }
  put(h, 0.9, 5.4, 2.6, [0.8, 1.6, 0.8], p.stone);
  return at(0.9, 6.3, 2.6);
}
/** A church of tarred wood: roofs on roofs, dragons' heads on the gables. */
function church(h: Heap, lit: Heap, r: Descent, x: number, z: number, turn: number) {
  const s = Math.sin(turn),
    k = Math.cos(turn),
    at = (a: number, up: number, b: number): P => [x + a * k + b * s, y + up, z - a * s + b * k];
  const y = Math.min(...[-6, 6].flatMap((a) => [-7, 7].map((b) => r.ground(x + a * k + b * s, z - a * s + b * k)))) + 0.4;
  h.box(at(0, -1, 0), [12.6, 2.6, 15], p.stone, turn, 0.85, p.white);
  // Each tier: walls, then a steep roof with snow; [half wide, half long, foot, wall, rise].
  const tiers = [[5.6, 6.8, 0, 2.6, 2.3], [3.7, 5, 4.2, 2.6, 3.4], [1.7, 1.9, 10.2, 1.8, 2], [0.95, 1.05, 13.6, 1.2, 4.6]] as const;
  tiers.forEach(([w, d, foot, wall, rise], i) => {
    h.box(at(0, foot + wall / 2, 0), [w * 2, wall, d * 2], p.tar, turn);
    const top = foot + wall;
    if (i === 0 || i === 3) {
      // A skirt roof on four sides, or the spire.
      const e = i ? 1.35 : 1.16,
        n = i ? 0.02 : 0.62;
      const low: P[] = [at(-w * e, top - 0.3, -d * e), at(-w * e, top - 0.3, d * e), at(w * e, top - 0.3, d * e), at(w * e, top - 0.3, -d * e)],
        high: P[] = [at(-w * n, top + rise, -d * n), at(-w * n, top + rise, d * n), at(w * n, top + rise, d * n), at(w * n, top + rise, -d * n)];
      for (let j = 0; j < 4; j++) h.quad(low[j], low[(j + 1) % 4], high[(j + 1) % 4], high[j], j % 2 && i ? p.tar : p.white, 1);
      h.quad(low[0], low[1], low[2], low[3], p.tar);
    } else
      for (const e of [-1, 1]) {
        h.block([at(0, top + rise, -d - 0.8), at(0, top + rise, d + 0.8), at(e * (w + 0.9), top - 0.6, d + 0.8), at(e * (w + 0.9), top - 0.6, -d - 0.8), at(0, top + rise + 0.5, -d - 0.8), at(0, top + rise + 0.5, d + 0.8), at(e * (w + 0.9), top - 0.1, d + 0.8), at(e * (w + 0.9), top - 0.1, -d - 0.8)], p.white);
        h.tri(at(-w, top, e * d), at(w, top, e * d), at(0, top + rise, e * d), p.tar, 1.15);
        // The dragon rears off the end of the ridge.
        const a = at(0, top + rise + 0.2, e * (d + 0.7)),
          b = at(0, top + rise + 1.6, e * (d + 1.7)),
          c = at(0, top + rise + 1.5, e * (d + 2.7));
        h.beam(a, b, 0.34, p.tar);
        h.beam(b, c, 0.26, p.tar);
      }
    for (const e of [-1, 1])
      for (const a of i === 1 ? [-0.5, 0, 0.5] : i ? [0] : [-0.7, 0.7]) {
        const size = i === 3 ? 0.4 : 0.75;
        lit.box(at(a * w, foot + wall * 0.6, e * (d + 0.05)), [size, size * 1.6, 0.1], p.lamplight, turn);
      }
  });
  // The door under its own small gable, a cross on the spire.
  h.box(at(0, 1.5, 7), [2.4, 3, 0.9], p.tar, turn, 1.2);
  lit.box(at(0, 1.4, 7.5), [1.2, 2.2, 0.1], p.lantern, turn);
  for (const e of [-1, 1]) h.quad(at(0, 4.6, 6.6), at(0, 4.6, 8.2), at(e * 1.9, 2.8, 8.2), at(e * 1.9, 2.8, 6.6), p.white);
  h.beam(at(0, 19, 0), at(0, 21.2, 0), 0.18, p.gold);
  h.beam(at(-0.6, 20.5, 0), at(0.6, 20.5, 0), 0.18, p.gold);
}
/** A man of stacked stones with a cap of snow. */
function cairn(h: Heap, r: Descent, x: number, z: number, seed: number) {
  let y = r.ground(x, z) - 0.3;
  for (const [i, [w, t]] of ([[1.5, 0.9], [1.25, 0.75], [1.05, 0.7], [0.85, 0.65], [1.35, 0.4], [0.5, 0.7]] as const).entries()) {
    lump(h, [x + 0.15 * Math.sin(i * 2 + seed), y + t * 0.6, z], [w, t * 0.7, w * 0.9], seed * 9 + i, i % 2 ? p.stone : p.fjordRock, i === 5 ? 0.2 : 0.75);
    y += t;
  }
}
/** A small shaggy goat, its nose toward -z. */
function goatShapes() {
  // Brown before and white behind, so that it shows against snow and sky.
  const white = new T.Color(p.tanuki),
    cream = new T.Color(p.mooseDark),
    ink = new T.Color(p.plume),
    horn = new T.Color(p.mooseDark);
  const body = join([
    skin([[-0.5, 0, 0.66, 0.05, 0.07], [-0.42, 0, 0.66, 0.16, 0.18], [-0.1, 0, 0.62, 0.22, 0.24], [0.22, 0, 0.64, 0.21, 0.24], [0.4, 0, 0.68, 0.15, 0.19], [0.5, 0, 0.72, 0.06, 0.08]], (y, _x, up) => (y < -0.12 ? new T.Color(p.white) : up < -0.4 ? cream : white)).rotateX(-Math.PI / 2),
    ...[-1, 1].flatMap((s) => [-0.3, 0.3].flatMap((z) => [rod([s * 0.11, 0.56, z], [s * 0.12, 0.06, z], 0.075, 0.045, z > 0 ? cream : white), blob(ink, [s * 0.12, 0.04, z - 0.01], [0.05, 0.045, 0.06])])),
    rod([0, 0.8, 0.46], [0, 0.95, 0.56], 0.05, 0.02, white),
    rod([0, 0.68, -0.34], [0, 0.88, -0.44], 0.13, 0.1, white),
  ]);
  const head = join([
    blob(white, [0, 0.1, -0.12], [0.105, 0.115, 0.13]),
    blob(cream, [0, 0.03, -0.27], [0.07, 0.07, 0.11]),
    blob(ink, [0, 0.055, -0.37], [0.035, 0.022, 0.02]),
    rod([0, -0.02, -0.28], [0, -0.17, -0.26], 0.045, 0.01, white),
    ...[-1, 1].flatMap((s) => [
      blob(ink, [s * 0.088, 0.12, -0.2], [0.022, 0.03, 0.028]),
      rod([s * 0.08, 0.13, -0.06], [s * 0.24, 0.1, -0.03], 0.04, 0.012, cream),
      rod([s * 0.045, 0.19, -0.08], [s * 0.08, 0.36, 0.02], 0.035, 0.026, horn),
      rod([s * 0.08, 0.36, 0.02], [s * 0.12, 0.4, 0.16], 0.026, 0.008, horn),
    ]),
  ]);
  return { body, head };
}
