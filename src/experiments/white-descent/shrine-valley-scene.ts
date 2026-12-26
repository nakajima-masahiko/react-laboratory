import * as T from "three";
import type { Descent } from "./engine";
import { macaqueShapes } from "./monkey-model";
import { alpine as p } from "./palette";
import { SORI, GROVE, huts, pools, shrineLane, toro } from "./snow-shrine";
import { fence, heap, lerp, noise, plumes, type Heap, type P } from "./world-shapes";

// The middle of SNOW SHRINE (snow-shrine.ts): the grove of bamboo bent under
// its snow, the red bridge over the stream, the monkeys in their hot springs,
// and the farms with roofs of thatch between persimmon trees and lit huts of
// snow. To look at only, but for the lanterns, rocks and huts on the way.
export function groveScenery(scene: T.Scene, r: Descent, materials: T.Material[]) {
  const own = <M extends T.Material>(m: M) => (materials.push(m), m);
  const night = r.course.weather === "night" || r.course.weather === "dusk";
  const solid = own(new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide })),
    light = own(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
  const still = heap(),
    lamps = heap();
  for (const o of toro) lantern(still, lamps, r, o.x, o.z);
  for (const o of huts) hut(still, lamps, r, o.x, o.z, 2.3, Math.PI);
  bridge(still, r);
  const steam = springs(still, lamps, r, night),
    smoke = farms(still, lamps, r);
  for (const side of [0, 1] as const) {
    fence(still, r, side, GROVE.from - 16, GROVE.to + 4, p.bambooPale);
    fence(still, r, side, 824, 1196, p.timber);
  }
  const drawn: [T.Object3D, number, number][] = [];
  const show = (o: T.Object3D, from: number, to: number) => {
    o.frustumCulled = false;
    scene.add(o);
    drawn.push([o, from, to]);
  };
  show(new T.Mesh(still.shape(), solid), 250, 1600);
  show(new T.Mesh(lamps.shape(), light), 250, 1600);
  const mist = plumes(scene, r, steam, materials, 1.6),
    hearth = plumes(scene, r, smoke, materials, 1);

  // The bamboo: stalks that lean in over the way, the taller the closer.
  const o = new T.Object3D(),
    stalks: { x: number; z: number; side: number; size: number }[] = [];
  for (let i = 0; i < 330; i++) {
    const side = i % 2 ? 1 : -1,
      z = GROVE.from - 14 + (GROVE.to - GROVE.from + 26) * noise(i, 1),
      out = 0.9 + 17 * noise(i, 2) ** 1.7;
    stalks.push({ x: shrineLane(z)[side > 0 ? 1 : 0] + side * out, z, side, size: 0.85 + 0.4 * noise(i, 3) });
  }
  // In four stretches, so that only those ahead are drawn.
  const kinds = [0, 1, 2].map(stalk),
    stretch = (GROVE.to - GROVE.from + 40) / 4;
  for (let n = 0; n < 12; n++) {
    const kind = n % 3,
      from = GROVE.from - 20 + stretch * Math.floor(n / 3),
      mine = stalks.filter((s, i) => i % 3 === kind && s.z >= from && s.z < from + stretch),
      all = new T.InstancedMesh(kinds[kind], solid, mine.length);
    mine.forEach((s, i) => {
      o.position.set(s.x, r.ground(s.x, s.z) - 0.3, s.z);
      // The shape bends toward +x: turn those on the right about.
      o.rotation.set(0, (s.side > 0 ? Math.PI : 0) + 0.9 * (noise(i, kind + 5) - 0.5), 0);
      o.scale.setScalar(s.size);
      o.updateMatrix();
      all.setMatrixAt(i, o.matrix);
    });
    show(all, from - 190, from + stretch + 14);
  }

  // The monkeys: up to the chest in warm water, a towel on the head.
  const shape = macaqueShapes(),
    SIZE = 2.9,
    towel = new T.BoxGeometry(0.2, 0.05, 0.15).translate(0, 0.255, 0.02);
  const bathers = pools.flatMap(([x, z, w, l], k) =>
    Array.from({ length: [5, 5, 3][k] }, (_, i, n = [5, 5, 3][k]) => {
      const a = (i / n) * 2 * Math.PI + k;
      return { x: x + 0.62 * w * Math.cos(a), z: z + 0.6 * l * Math.sin(a), size: i === 1 ? 0.62 : 0.92 + 0.16 * noise(i, k), k };
    }),
  );
  const cloth = own(new T.MeshLambertMaterial({ color: p.white, flatShading: true })),
    trunks = new T.InstancedMesh(shape.trunk, solid, bathers.length),
    heads = new T.InstancedMesh(shape.head, solid, bathers.length),
    towels = new T.InstancedMesh(towel, cloth, bathers.length),
    uppers = new T.InstancedMesh(shape.upper, solid, bathers.length * 2),
    lowers = new T.InstancedMesh(shape.lower, solid, bathers.length * 2);
  for (const m of [trunks, heads, towels, uppers, lowers]) show(m, 640, 1000);
  const drops = new T.InstancedMesh(new T.IcosahedronGeometry(0.13, 0), cloth, 36);
  show(drops, 640, 1000);
  const body = new T.Matrix4(),
    joint = new T.Matrix4(),
    level = pools.map((q) => poolLevel(r, q));
  const put = (m: T.InstancedMesh, i: number, on: T.Matrix4, x: number, y: number, z: number, rx: number, ry: number, rz: number) => {
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    o.scale.setScalar(1);
    o.updateMatrix();
    m.setMatrixAt(i, joint.multiplyMatrices(on, o.matrix));
    return joint;
  };
  return () => {
    for (const [m, from, to] of drawn) m.visible = r.z > from && r.z < to;
    if (r.z > 500 && r.z < 1010) mist();
    if (r.z > 700) hearth();
    if (r.z < 640 || r.z > 1000) return;
    const t = r.options.lowMotion ? 0 : r.time;
    bathers.forEach(({ x, z, size, k }, i) => {
      const near = Math.max(0, 1 - Math.abs(z - r.z - 16) / 26),
        // One in three waves both arms at whoever skis by; the small ones splash.
        young = size < 0.7,
        wave = (i % 3 === 0 || young ? 1 : 0) * near,
        to = Math.atan2(-(r.x - x), -(r.z - z)),
        face = Math.atan2(Math.sin(to), Math.cos(to));
      o.position.set(x, level[k] - 0.62 * size + 0.05 * Math.sin(t * 1.3 + i * 2) + (young ? 0.25 * wave * Math.abs(Math.sin(t * 7)) : 0), z);
      o.rotation.set(0, face, 0);
      o.scale.setScalar(SIZE * size);
      o.updateMatrix();
      body.copy(o.matrix);
      trunks.setMatrixAt(i, body);
      const nod = 0.07 * Math.sin(t * 0.8 + i * 1.7);
      heads.setMatrixAt(i, put(heads, i, body, 0, 0.47, -0.03, -0.12 + nod, 0.25 * Math.sin(t * 0.5 + i) * (1 - near), 0.1 * Math.sin(t * 0.6 + i)));
      put(towels, i, body, 0, 0.47 - (young ? 9 : 0), -0.03, -0.12 + nod, 0, 0.1 * Math.sin(t * 0.6 + i));
      for (const [e, s] of [-1, 1].entries()) {
        const beat = Math.sin(t * 9 + i + e * (young ? 2 : 0));
        const lift = 0.7 + wave * (1.9 + 0.35 * beat);
        const upper = put(uppers, i * 2 + e, body, s * 0.155, 0.4, -0.02, lift, 0, s * (0.15 + 0.45 * wave)).clone();
        put(lowers, i * 2 + e, upper, 0, -0.17, 0, 0.5 - 0.3 * wave, 0, 0);
      }
    });
    for (const m of [trunks, heads, towels, uppers, lowers]) m.instanceMatrix.needsUpdate = true;
    // The splashes of the small ones.
    const small = bathers.filter((b) => b.size < 0.7);
    for (let i = 0; i < 36; i++) {
      const b = small[i % small.length],
        near = Math.max(0, 1 - Math.abs(b.z - r.z - 16) / 26),
        u = (((t * 1.6 + noise(i, 1)) % 1) + 1) % 1,
        a = i * 2.4;
      o.position.set(b.x + Math.cos(a) * (0.7 + 1.3 * u), level[b.k] + 5 * u * (1 - u) * noise(i, 2), b.z + Math.sin(a) * (0.7 + 1.3 * u));
      o.rotation.set(0, 0, 0);
      o.scale.setScalar(near > 0.05 && t ? 1.2 - u * 0.6 : 0.0001);
      o.updateMatrix();
      drops.setMatrixAt(i, o.matrix);
    }
    drops.instanceMatrix.needsUpdate = true;
  };
}

/** A stalk that bends toward +x under its snow. */
function stalk(kind: number) {
  const h = heap(),
    tall = [11.5, 9.5, 13][kind],
    bow = [4.6, 2.6, 6.4][kind],
    N = 7,
    at = (u: number): P => [bow * u ** 2.6, tall * (u - 0.16 * u ** 4), 0.25 * Math.sin(u * 5 + kind)];
  for (let i = 0; i < N; i++) {
    const [a, b] = [at(i / N), at((i + 1) / N)];
    h.beam(a, b, 0.24 - 0.022 * i, (i + kind) % 3 === 0 ? p.bambooPale : p.bamboo);
    // The ring at each knot.
    if (i < 4) h.box(b, [0.3 - 0.022 * i, 0.07, 0.3 - 0.022 * i], p.bambooDark);
  }
  // Sprays of leaves that hang, each with its load of snow.
  for (let i = 0; i < 11; i++) {
    const u = 0.42 + 0.56 * (i / 10),
      [x, y, z] = at(u),
      a = i * 2.4 + kind,
      long = 1.3 + 0.9 * noise(i, kind),
      e: P = [x + Math.cos(a) * long + 0.4, y - 0.55 - 0.4 * noise(i, 4), z + Math.sin(a) * long],
      w = 0.34 + 0.2 * noise(i, 6),
      s: P = [-Math.sin(a) * w, 0, Math.cos(a) * w],
      m: P = [lerp(x, e[0], 0.55), lerp(y, e[1], 0.35), lerp(z, e[2], 0.55)];
    const [l, q]: P[] = [[m[0] + s[0], m[1] - 0.12, m[2] + s[2]], [m[0] - s[0], m[1] - 0.12, m[2] - s[2]]];
    h.tri([x, y, z], l, q, p.bambooDark);
    h.tri(l, e, q, p.bamboo, 0.9);
    const up = (v: P, d: number): P => [v[0], v[1] + d, v[2]];
    if (i % 4) {
      h.tri(up([x, y, z], 0.12), up(l, 0.2), up(q, 0.2), p.white);
      h.tri(up(l, 0.2), up(e, 0.1), up(q, 0.2), p.white, 0.95);
    }
  }
  return h.shape();
}
/** A great lantern of stone. */
function lantern(h: Heap, lit: Heap, r: Descent, x: number, z: number) {
  const y = r.ground(x, z) - 0.2;
  h.box([x, y + 0.3, z], [1.7, 0.7, 1.7], p.stone, 0, 1, p.white);
  h.box([x, y + 1.15, z], [0.7, 1.2, 0.7], p.stone, 0, 0.92);
  h.box([x, y + 1.85, z], [1.5, 0.28, 1.5], p.stone);
  h.box([x, y + 2.35, z], [0.95, 0.75, 0.95], p.stone, 0, 0.8);
  lit.box([x, y + 2.35, z], [1.0, 0.45, 0.55], p.lantern);
  lit.box([x, y + 2.35, z], [0.55, 0.45, 1.0], p.lantern);
  const roof: P[] = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([a, b]) => [x + a * 1.05, y + 2.72, z + b * 1.05]);
  for (let i = 0; i < 4; i++) h.tri(roof[i], roof[(i + 1) % 4], [x, y + 3.7, z], p.white, i % 2 ? 1 : 0.92);
  h.quad(roof[0], roof[1], roof[2], roof[3], p.stone);
}
/** A hut dug into a heap of snow, warm light inside; turn: where its door
 *  looks. */
function hut(h: Heap, lit: Heap, r: Descent, x: number, z: number, w: number, turn: number) {
  const y = r.ground(x, z) - 0.5,
    N = 14,
    M = 5,
    at = (i: number, j: number): P => {
      const a = (i * 2 * Math.PI) / N,
        v = (j / M) * (Math.PI / 2),
        q = w * Math.cos(v) ** 0.7;
      return [x + q * Math.cos(a), y + (w * 1.35 + 0.4) * Math.sin(v), z + q * Math.sin(a)];
    };
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) h.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), p.white, 0.93 + 0.07 * noise(i, j));
  // The door: an arch of light in a rim of snow, a red cloth, a small lamp.
  const s = Math.sin(turn),
    k = Math.cos(turn),
    on = (a: number, up: number, b: number): P => [x + a * k + b * s, y + up, z - a * s + b * k];
  const arch = (m: number, out: number) => Array.from({ length: 9 }, (_, i): P => {
    const a = (i / 8) * Math.PI;
    return on(-Math.cos(a) * m, 0.5 + Math.sin(a) * m * 1.75, out);
  });
  const door = arch(w * 0.42, w * 1.02),
    rim = arch(w * 0.56, w * 0.98);
  for (let i = 0; i < 8; i++) {
    lit.tri(on(0, 0.5, w * 1.02), door[i], door[i + 1], p.lantern, 0.95);
    h.quad(door[i], door[i + 1], rim[i + 1], rim[i], p.frost);
  }
  lit.box(on(0, 1, w * 1.05), [w * 0.3, 0.6, 0.08], p.lamplight, turn);
  h.box(on(0, 0.72, w * 1.12), [w * 0.42, 0.3, 0.3], p.vermilion, turn);
}

/** The bridge: rails and posts in red along its crown, and the stream. */
function bridge(h: Heap, r: Descent) {
  const { z: mid, half, water } = SORI,
    deck = (z: number) => r.ground(0, z),
    zs = Array.from({ length: 11 }, (_, i) => mid - 20 + i * 4);
  for (const s of [-1, 1]) {
    const x = s * (half - 0.55);
    zs.forEach((z, i) => {
      h.beam([x, deck(z) - 0.8, z], [x, deck(z) + 1.5, z], 0.36, p.vermilion);
      h.box([x, deck(z) + 1.68, z], [0.44, 0.34, 0.44], p.amber);
      if (i === zs.length - 1) return;
      const to = zs[i + 1];
      for (const [up, w] of [[1.25, 0.26], [0.65, 0.16]]) h.beam([x, deck(z) + up, z], [x, deck(to) + up, to], w, p.vermilion);
      h.beam([x, deck(z) + 1.42, z], [x, deck(to) + 1.42, to], 0.16, p.white);
      // The side of the deck.
      const e = s * (half + 0.35);
      h.quad([e, deck(z) + 0.05, z], [e, deck(to) + 0.05, to], [e, deck(to) - 0.9, to], [e, deck(z) - 0.9, z], p.vermilionDark);
    });
    for (const z of [mid - 4, mid + 4]) h.beam([s * (half + 0.2), deck(z) - 5, z], [s * (half + 0.2), deck(z) - 0.5, z], 0.6, p.vermilionDark);
    // Two tall posts at the near end.
    h.beam([s * (half + 0.2), deck(mid - 22) - 0.5, mid - 22], [s * (half + 0.2), deck(mid - 22) + 3.2, mid - 22], 0.5, p.vermilion);
    h.box([s * (half + 0.2), deck(mid - 22) + 3.4, mid - 22], [0.8, 0.3, 0.8], p.plume, 0, 1, p.white);
  }
  // The stream runs from the left to the right, stones with snow in it.
  for (const s of [-1, 1])
    for (let i = 0; i < 11; i++) {
      const [a, b] = [s * (half + 0.7 + i * 7), s * (half + 0.7 + (i + 1) * 7)],
        level = (x: number) => r.ground(x, mid) + 0.95,
        [y, w] = [level(a + s), level(b + s)];
      h.quad([a, y, mid - water], [a, y, mid + water], [b, w, mid + water], [b, w, mid - water], i % 2 ? p.troutBack : p.volcano, 0.9);
      h.quad([a, y + 0.04, mid - 1.6 + Math.sin(i)], [a, y + 0.04, mid - 0.9 + Math.sin(i)], [b, w + 0.04, mid - 0.9 + Math.sin(i + 1)], [b, w + 0.04, mid - 1.6 + Math.sin(i + 1)], p.frost);
      if (i % 2) h.box([lerp(a, b, 0.4), y + 0.15, mid + 3 * Math.sin(i * 3)], [1.6, 0.7, 1.3], p.stone, i, 0.9, p.white);
    }
}

/** The water stands level with the bank above, held by a wall below. */
const poolLevel = (r: Descent, [x, z, , l]: (typeof pools)[number]) => r.ground(x, z - l) - 0.15;
/** The pools between their rocks; returns where steam rises. */
function springs(h: Heap, lit: Heap, r: Descent, night: boolean) {
  const steam: P[] = [];
  pools.forEach((q, k) => {
    const [x, z, w, l] = q,
      y = poolLevel(r, q),
      N = 18,
      ring = (m: number, up: number) => Array.from({ length: N }, (_, i): P => [x + m * w * Math.cos((i * 2 * Math.PI) / N), y + up, z + m * l * Math.sin((i * 2 * Math.PI) / N)]);
    const [edge, mid] = [ring(1.02, 0), ring(0.55, 0)];
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N,
        a = (i * 2 * Math.PI) / N;
      lit.tri([x, y, z], mid[j], mid[i], p.bath, night ? 0.55 : 0.98);
      lit.quad(mid[i], mid[j], edge[j], edge[i], p.bath, night ? 0.45 : 0.86);
      const [rx, rz] = [x + 1.12 * w * Math.cos(a), z + 1.1 * l * Math.sin(a)],
        size = 1.3 + 0.6 * noise(i, k),
        foot = r.ground(rx, rz) - 0.4,
        head = Math.max(y, foot) + 0.35 + 0.35 * noise(i, k + 3);
      h.box([rx, (foot + head) / 2, rz], [size, head - foot, size * 1.1], p.stone, a + i, 0.75 + 0.3 * noise(i, k + 6), p.white);
    }
    steam.push([x - 1, y, z - l * 0.4], [x + 1, y, z + l * 0.1], [x - 0.5, y, z + l * 0.6]);
  });
  // A roof on four posts by the second pool, and a sign of three wisps.
  const [x, z] = [31, 888],
    y = r.ground(x, z);
  for (const a of [-3, 3]) for (const b of [-3, 3]) h.beam([x + a, y - 1, z + b], [x + a, y + 3.6, z + b], 0.34, p.timber);
  h.block([[x - 4.4, y + 3.4, z - 4.4], [x - 4.4, y + 3.4, z + 4.4], [x + 4.4, y + 3.4, z + 4.4], [x + 4.4, y + 3.4, z - 4.4], [x - 0.6, y + 5.6, z - 2.4], [x - 0.6, y + 5.6, z + 2.4], [x + 0.6, y + 5.6, z + 2.4], [x + 0.6, y + 5.6, z - 2.4]], p.white);
  return steam;
}

/** Farms under steep roofs of thatch, persimmon trees, and huts of snow;
 *  returns where their hearths smoke. */
function farms(h: Heap, lit: Heap, r: Descent) {
  const smoke: P[] = [];
  const farm = (x: number, z: number, turn: number, size: number, seed: number) => {
    const s = Math.sin(turn),
      k = Math.cos(turn),
      [w, d, wall, top] = [9 * size, 13 * size, 3.4 * size, 9.6 * size],
      y = Math.min(...[-1, 1].flatMap((i) => [-1, 1].map((j) => r.ground(x + (i * w) / 2, z + (j * d) / 2)))) - 0.1;
    const at = (a: number, up: number, b: number): P => [x + a * k + b * s, y + up, z - a * s + b * k];
    h.box(at(0, wall / 2, 0), [w, wall, d], p.timber, turn);
    for (const e of [-1, 1]) {
      const b = (e * d) / 2;
      // The gable: three floors of paper windows.
      h.tri(at(-w / 2 - 0.2, wall, b), at(w / 2 + 0.2, wall, b), at(0, top, b), p.gold, 0.86);
      h.beam(at(-w * 0.33, wall + (top - wall) * 0.34, b + e * 0.08), at(w * 0.33, wall + (top - wall) * 0.34, b + e * 0.08), 0.24, p.timber);
      h.beam(at(0, wall, b + e * 0.06), at(0, top, b + e * 0.06), 0.2, p.timber);
      for (const [a, up, ww, hh] of [[-0.27, 0.5, 1.7, 1.6], [0.27, 0.5, 1.7, 1.6], [0, 0.5, 1.7, 1.9], [-0.16, 1.32, 1.3, 1.2], [0.16, 1.32, 1.3, 1.2], [0, 2.02, 1.1, 0.9]] as const) {
        const upY = up * wall;
        h.box(at(a * w, upY, b + e * 0.06), [ww * size + 0.3, hh * size + 0.3, 0.14], p.timber, turn);
        lit.box(at(a * w, upY, b + e * 0.13), [ww * size, hh * size, 0.12], p.lamplight, turn, 0.8 + 0.2 * noise(a * 9 + up, seed));
        h.box(at(a * w, upY, b + e * 0.2), [0.08, hh * size, 0.1], p.timber, turn);
      }
      // The roof: thatch as thick as an arm is long, deep snow on it.
      const over = d / 2 + 0.9 * size,
        eave = e * (w / 2 + 1.1 * size),
        T_ = 0.7 * size;
      for (const [lift, colour, trim] of [[0, p.thatch, 0], [T_, p.white, 0.35]] as const)
        h.block(
          [at(0, top + lift, -over + trim), at(0, top + lift, over - trim), at(eave * (1 - trim * 0.12), wall - 0.7 * size + lift + trim, over - trim), at(eave * (1 - trim * 0.12), wall - 0.7 * size + lift + trim, -over + trim), at(0, top + lift + T_, -over + trim), at(0, top + lift + T_, over - trim), at(eave * (1 - trim * 0.12), wall - 0.7 * size + lift + T_ + trim, over - trim), at(eave * (1 - trim * 0.12), wall - 0.7 * size + lift + T_ + trim, -over + trim)],
          colour,
        );
    }
    smoke.push(at(0, top + 1.2 * size, -d * 0.2));
  };
  const UP = Math.PI;
  (
    [
      [23, 962, UP + 0.5, 1], [-23.5, 984, UP - 0.5, 1.05], [24, 1010, UP + 0.45, 1.1], [-23, 1036, UP - 0.45, 1], [23.5, 1062, UP + 0.5, 1.05], [-24, 1088, UP - 0.45, 1.1],
      [46, 986, UP + 0.6, 1], [-47, 1010, UP - 0.6, 1], [47, 1040, UP + 0.5, 1.1], [-48, 1064, UP - 0.5, 1.05], [28, 1112, UP + 0.4, 1], [46, 1090, UP + 0.5, 1],
    ] as const
  ).forEach(([x, z, turn, size], i) => farm(x, z, turn, size, i));
  // Small huts of snow beside the way.
  for (const [x, z, w, turn] of [[-13.6, 964, 1.5, UP - 0.7], [13.6, 988, 1.4, UP + 0.7], [-13.6, 1012, 1.6, UP - 0.7], [13.6, 1037, 1.5, UP + 0.7], [-13.6, 1062, 1.4, UP - 0.7], [13.8, 1088, 1.6, UP + 0.7]] as const) hut(h, lit, r, x, z, w, turn);
  // Persimmon trees: bare boughs, the last fruit, a line of snow on each.
  for (const [i, [x, z]] of ([[15.5, 944], [-14, 973], [14, 996], [-14, 1022], [14, 1048], [-14, 1073], [-15.5, 946]] as const).entries()) {
    const y = r.ground(x, z) - 0.3,
      bough = (a: P, way: number, long: number, thick: number, deep: number) => {
        const b: P = [a[0] + Math.cos(way) * long * 0.75, a[1] + long * (0.45 + 0.25 * noise(deep, way)), a[2] + Math.sin(way) * long * 0.75];
        h.beam(a, b, thick, p.thatchDark);
        h.beam([a[0], a[1] + thick * 0.6, a[2]], [b[0], b[1] + thick * 0.6, b[2]], thick * 0.6, p.white);
        if (deep) for (const e of [-0.75, 0.2, 0.9]) bough(b, way + e, long * 0.62, thick * 0.6, deep - 1);
        else {
          h.box([b[0], b[1] - 0.3, b[2]], [0.46, 0.4, 0.46], p.persimmon, way);
          h.box([b[0], b[1] - 0.07, b[2]], [0.34, 0.12, 0.34], p.white, way);
        }
      };
    h.beam([x, y, z], [x + 0.2, y + 2.4, z], 0.42, p.thatchDark);
    for (let k = 0; k < 4; k++) bough([x + 0.2, y + 2.3, z], k * 1.57 + i, 2.3, 0.26, 1);
  }
  return smoke;
}
