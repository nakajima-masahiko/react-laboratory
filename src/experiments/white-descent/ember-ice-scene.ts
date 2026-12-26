import * as T from "three";
import { mix } from "./body-shapes";
import type { Descent } from "./engine";
import { CAVE, DIAMONDS, emberLane, gems, pillars } from "./ember-run";
import { alpine as p } from "./palette";
import { sealFigure } from "./seal-model";
import { smooth } from "./traps";
import { heap, lerp, noise, type Heap, type P } from "./world-shapes";

// The middle of EMBER RUN (ember-run.ts): the cave of blue ice with daylight
// falling through its roof, and the black sand where clear pieces of ice lie
// like cut stones, with seals between them. To look at only, but for the
// pillars and the greatest pieces, which stand on the way.
export function emberIce(scene: T.Scene, r: Descent, materials: T.Material[], solid: T.Material) {
  const own = <M extends T.Material>(m: M) => (materials.push(m), m);
  const dim = { clear: 1, dusk: 0.8, night: 0.42, snowfall: 0.86 }[r.course.weather ?? "clear"],
    lit = own(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })),
    glass = own(new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.86, emissive: new T.Color(p.iceDeep).multiplyScalar(0.28 * dim) })),
    beam = own(new T.MeshBasicMaterial({ color: p.white, transparent: true, opacity: 0.17 * dim, side: T.DoubleSide, depthWrite: false }));
  const drawn: [T.Object3D, number, number][] = [];
  const show = (o: T.Object3D, from: number, to: number) => {
    o.frustumCulled = false;
    scene.add(o);
    drawn.push([o, from, to]);
  };
  const inside = heap(),
    over = heap(),
    clear = heap(),
    sand = heap(),
    shafts = heap();
  cave(inside, over, shafts, r, dim);
  beach(sand, clear, r);
  show(new T.Mesh(inside.shape(), lit), CAVE.from - 220, CAVE.to + 20);
  show(new T.Mesh(over.shape(), solid), CAVE.from - 220, CAVE.to + 20);
  show(new T.Mesh(shafts.shape(), beam), CAVE.from - 100, CAVE.to);
  show(new T.Mesh(sand.shape(), solid), DIAMONDS.from - 220, DIAMONDS.to + 20);
  show(new T.Mesh(clear.shape(), glass), DIAMONDS.from - 220, DIAMONDS.to + 20);

  // Seals in their first white fur rest on the sand; they look up and clap
  // as one comes by.
  const seals = ([[728, 13.2, -1.9], [737, -13.2, 1.2], [776, -13.2, 2.2], [789, 13.2, -1.1], [833, 13.2, -2.4], [846, -13.2, 0.7], [891, -13.2, 1.9], [900, 13.2, -1.5], [944, 13.2, -0.9]] as const).map(([z, x, yaw], i) => {
    const s = sealFigure(solid, true),
      up = r.ground(x, z + 1) - r.ground(x, z - 1);
    s.whole.rotation.order = "YXZ";
    s.whole.position.set(x, r.ground(x, z) + 0.05, z);
    s.whole.rotation.set(0, yaw, 0);
    // It lies along the slope.
    s.turned.rotation.set(Math.atan((-up / 2) * -Math.cos(yaw)) * -1, 0, 0);
    s.whole.scale.setScalar(i % 3 === 2 ? 1.7 : 2.3);
    show(s.whole, DIAMONDS.from - 100, z + 12);
    return { ...s, z, yaw, x };
  });
  // Points of light on the ice.
  const GLINTS = 60,
    glints = new T.InstancedMesh(new T.OctahedronGeometry(1, 0), own(new T.MeshBasicMaterial({ color: p.white })), GLINTS);
  show(glints, DIAMONDS.from - 120, DIAMONDS.to + 10);
  const o = new T.Object3D();
  return () => {
    for (const [m, from, to] of drawn) m.visible = r.z > from && r.z < to;
    if (r.z < DIAMONDS.from - 120 || r.z > DIAMONDS.to + 10) return;
    const t = r.options.lowMotion ? 0 : r.time;
    for (const [i, s] of seals.entries()) {
      const near = 1 - smooth((Math.abs(s.z - r.z - 16) - 14) / 16),
        to = Math.atan2(s.x - r.x, s.z - r.z);
      s.whole.rotation.y = s.yaw + near * 0.7 * Math.atan2(Math.sin(to - s.yaw), Math.cos(to - s.yaw));
      s.pose(t + i * 1.7, { lift: 0.15 + 0.85 * near, clap: i % 2 ? near : near * 0.3, wag: 0.25 + 0.5 * near });
    }
    for (let i = 0; i < GLINTS; i++) {
      const z = DIAMONDS.from + (DIAMONDS.to - DIAMONDS.from) * noise(i, 1),
        side = i % 2 ? 1 : -1,
        x = emberLane(z)[side < 0 ? 0 : 1] + side * (1 + 14 * noise(i, 2)),
        on = Math.max(0, Math.sin(t * (1.4 + noise(i, 3)) + i * 2.3)) ** 6;
      o.position.set(x, r.ground(x, z) + 0.7 + 2 * noise(i, 4), z);
      o.rotation.set(0, i, 0);
      o.scale.set(0.09 * on + 0.0001, 0.75 * on + 0.0001, 0.09 * on + 0.0001);
      o.updateMatrix();
      glints.setMatrixAt(i, o.matrix);
    }
    glints.instanceMatrix.needsUpdate = true;
  };
}

/** The vault, in scoops of blue; the snow over it; and the shafts of light. */
function cave(h: Heap, over: Heap, shafts: Heap, r: Descent, dim: number) {
  const { from, to, half, high, holes } = CAVE,
    N = 16,
    STEP = 3.6,
    M = Math.round((to - from) / STEP);
  const deep = new T.Color(p.iceDeep),
    blue = new T.Color(p.serac),
    pale = new T.Color(p.frost),
    ash = new T.Color(p.basaltDark),
    c = new T.Color();
  const at = (i: number, j: number, more = 0): P => {
    const a = (i / N) * Math.PI,
      z = lerp(from, to, j / M) + 0.7 * (noise(i, j) - 0.5) * (j > 0 && j < M ? 1 : 0),
      q = 1 + 0.09 * Math.sin(i * 2.1 + j * 0.8) + 0.05 * (noise(i + 5, j) - 0.5),
      floor = r.ground(0, z);
    return [(half + 1.1 + more) * Math.cos(a) * (i === 0 || i === N ? 1 : q), floor - 0.5 + (high + more) * Math.sin(a) ** 0.72 * q, z];
  };
  const open = (i: number, z: number) => holes.some((q) => Math.abs(z - q) < 6 - 0.9 * Math.abs(i + 0.5 - N / 2)) && Math.abs(i + 0.5 - N / 2) < 4;
  for (let j = 0; j < M; j++)
    for (let i = 0; i < N; i++) {
      const z = lerp(from, to, (j + 0.5) / M);
      if (open(i, z)) continue;
      const day = Math.max(0, 1 - Math.min(z - from, to - z, ...holes.map((q) => Math.abs(z - q) - 4)) / 24),
        up = Math.sin(((i + 0.5) / N) * Math.PI);
      c.copy(deep).lerp(blue, Math.min(1, 0.25 + 0.5 * noise(i, j + 3) + 0.35 * day)).lerp(pale, Math.min(0.85, 0.5 * day * up + 0.22 * noise(i + 9, j)));
      // Old ash of the volcano lies in the ice in thin bands.
      if ((i * 2 + Math.floor(j / 3)) % 13 === 0) c.lerp(ash, 0.4);
      c.multiplyScalar(dim * (0.72 + 0.28 * day + 0.12 * noise(i, j + 8)));
      h.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), c);
      over.quad(at(i, j, 1.8), at(i + 1, j, 1.8), at(i + 1, j + 1, 1.8), at(i, j + 1, 1.8), p.white, 0.95);
    }
  // The brow at each mouth, with icicles, and round the holes.
  for (const j of [0, M])
    for (let i = 0; i < N; i++) {
      over.quad(at(i, j), at(i + 1, j), at(i + 1, j, 1.8), at(i, j, 1.8), p.serac, 0.9 + 0.15 * (i % 2));
      if (i < 3 || i > N - 4) continue;
      for (const u of [0.25, 0.75]) {
        const a = at(i, j),
          b = at(i + 1, j),
          x = lerp(a[0], b[0], u),
          y = lerp(a[1], b[1], u) + 0.2,
          long = 0.8 + 1.7 * noise(i, u * 9 + j);
        h.tri([x - 0.2, y, a[2]], [x + 0.2, y, a[2]], [x, y - long, a[2]], p.white, dim);
      }
    }
  for (const q of holes) {
    const y = r.ground(0, q);
    for (let k = 0; k < 5; k++) {
      const a = k * 1.25,
        [dx, dz] = [1.6 * Math.cos(a), 2.2 * Math.sin(a)];
      shafts.quad([dx - 1, y + high + 2, q + dz], [dx + 1, y + high + 2, q + dz], [dx * 1.7 + 1.9, y, q + dz * 1.5 + 2], [dx * 1.7 - 1.9, y, q + dz * 1.5 + 2], p.white);
    }
  }
  // The pillars, narrow in the middle.
  for (const [k, { x, z }] of pillars.entries()) {
    const y = r.ground(x, z) - 0.4,
      ring = (v: number): P[] => Array.from({ length: 9 }, (_, i) => {
        const a = (i * 2 * Math.PI) / 9,
          w = (0.85 + 2.2 * Math.abs(v - 0.45) ** 1.7 * 2) * (0.9 + 0.2 * noise(i, k + 2));
        return [x + w * Math.cos(a), y + v * (high + 0.8), z + w * Math.sin(a)];
      });
    for (let j = 0; j < 7; j++) {
      const [a, b] = [ring(j / 7), ring((j + 1) / 7)];
      for (let i = 0; i < 9; i++) {
        c.copy(blue).lerp(pale, 0.35 + 0.5 * noise(i, j + k)).multiplyScalar(dim * (0.85 + 0.2 * (i % 2)));
        h.quad(a[i], a[(i + 1) % 9], b[(i + 1) % 9], b[i], c);
      }
    }
  }
}

/** Black sand that shows through the snow at both sides, and the ice on it. */
function beach(sand: Heap, h: Heap, r: Descent) {
  const S = 5;
  for (const s of [-1, 1])
    for (let z = DIAMONDS.from - 6; z < DIAMONDS.to + 8; z += S)
      for (let k = 0; k < 7; k++) {
        const edge = (zz: number, n: number): P => {
          const x = s * (Math.abs(emberLane(zz)[s < 0 ? 0 : 1]) - 1.2 + n * 3.4 + 1.6 * Math.sin(zz * 0.11 + n * 1.3));
          return [x, r.ground(x, zz) + 0.09, zz];
        };
        const ends = Math.min(z - DIAMONDS.from + 6, DIAMONDS.to + 8 - z) / 22;
        if (noise(k + (s > 0 ? 20 : 0), z) > ends + 0.25 - (k > 4 ? 0.25 * (k - 4) : 0)) continue;
        sand.quad(edge(z, k), edge(z + S, k), edge(z + S, k + 1), edge(z, k + 1), p.sand, 0.85 + 0.3 * noise(k, z + 1));
      }
  /** A piece of clear ice, cut by the sea. */
  const gem = (x: number, z: number, w: number, tall: number, seed: number) => {
    const y = r.ground(x, z) - 0.25,
      N = 7,
      tilt = [0.5 * (noise(seed, 1) - 0.5) * tall, 0.5 * (noise(seed, 2) - 0.5) * tall],
      ring = (v: number, q: number): P[] => Array.from({ length: N }, (_, i) => {
        const a = (i * 2 * Math.PI) / N + seed + v,
          d = w * q * (0.78 + 0.44 * noise(i, seed + Math.round(v * 9)));
        return [x + d * Math.cos(a) + tilt[0] * v, y + tall * v * (0.9 + 0.2 * noise(i, seed + 4)), z + d * Math.sin(a) + tilt[1] * v];
      });
    const rings = [ring(0, 0.8), ring(0.35, 1.05), ring(0.75, 0.72), ring(1, 0.25)],
      tone = (i: number, j: number) => mix(new T.Color(noise(i, seed + j) > 0.72 ? p.iceDeep : p.serac), new T.Color(p.white), 0.25 + 0.7 * noise(i + 3, seed + j));
    for (let j = 0; j < 3; j++) for (let i = 0; i < N; i++) h.quad(rings[j][i], rings[j][(i + 1) % N], rings[j + 1][(i + 1) % N], rings[j + 1][i], tone(i, j));
    const top = rings[3].reduce<P>((m, v) => [m[0] + v[0] / N, m[1] + v[1] / N, m[2] + v[2] / N], [0, 0.1, 0]);
    for (let i = 0; i < N; i++) h.tri(rings[3][i], rings[3][(i + 1) % N], top, p.white);
  };
  for (const [k, g] of gems.entries()) {
    gem(g.x, g.z, 2, 3.9, k + 1);
    gem(g.x + 1.5, g.z + 1, 0.8, 1.5, k + 11);
  }
  for (let i = 0; i < 96; i++) {
    const s = i % 2 ? 1 : -1,
      z = DIAMONDS.from + (DIAMONDS.to - DIAMONDS.from) * ((i + noise(i, 7)) / 96),
      big = noise(i, 8) ** 2.4,
      out = 1.2 + big * 2.4 + 16 * noise(i, 9) ** 1.5,
      x = emberLane(z)[s < 0 ? 0 : 1] + s * out;
    gem(x, z, 0.5 + 2.1 * big, 0.7 + 3.6 * big, i + 30);
  }
}
