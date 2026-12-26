import * as T from "three";
import { alpenLane, alpenLine, BRIDGE, railEnd, railUp, railX, railY, trainFront } from "./alpen-bahn";
import { ibexShapes } from "./alps-animals";
import type { Descent } from "./engine";
import { hoofed } from "./hoofed";
import { alpine as p } from "./palette";
import { deerPose } from "./reindeer-pose";

// What stands and moves on ALPEN BAHN (alpen-bahn.ts): the lone peak, the
// railway with its viaduct, its iron bridge and its red train, the village
// below, and the ibex on their rocks. To look at only: a fence keeps the
// skier off the line, and what can be run into is an obstacle of the course.
type P = [number, number, number];
const noise = (i: number, k: number) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Painted triangles, gathered into one mesh. */
function heap() {
  const at: number[] = [],
    tint: number[] = [];
  const paints = new Map<string, T.Color>();
  const paint = (s: string) => paints.get(s) ?? (paints.set(s, new T.Color(s)), paints.get(s)!);
  const tri = (a: P, b: P, d: P, colour: string | T.Color, light = 1) => {
    const k = typeof colour === "string" ? paint(colour) : colour;
    at.push(...a, ...b, ...d);
    for (let i = 0; i < 3; i++) tint.push(k.r * light, k.g * light, k.b * light);
  };
  const quad = (a: P, b: P, d: P, e: P, colour: string | T.Color, light = 1) => {
    tri(a, b, d, colour, light);
    tri(a, d, e, colour, light);
  };
  /** A hull over 8 corners: the four below, then the four above them, each
   *  lot anticlockwise seen from above. */
  const block = (v: P[], colour: string, light = 1, top = colour) => {
    const [a, b, d, e, f, g, h, i] = v;
    quad(a, b, g, f, colour, light);
    quad(b, d, h, g, colour, light);
    quad(d, e, i, h, colour, light);
    quad(e, a, f, i, colour, light);
    quad(f, g, h, i, top, light);
    quad(e, d, b, a, colour, light);
  };
  const box = ([x, y, z]: P, [w, h, d]: P, colour: string, turn = 0, light = 1, top = colour) => {
    const s = Math.sin(turn),
      k = Math.cos(turn),
      corner = (i: number, j: number, up: number): P => [x + (i * w * k + j * d * s) / 2, y + (up * h) / 2, z + (-i * w * s + j * d * k) / 2];
    // Anticlockwise from above: x to the left when z runs up the page.
    const round = [[-1, -1], [-1, 1], [1, 1], [1, -1]];
    block([-1, 1].flatMap((up) => round.map(([i, j]) => corner(i, j, up))), colour, light, top);
  };
  /** A square beam from a to b. */
  const beam = (a: P, b: P, thick: number, colour: string) => {
    const way = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(),
      side = new T.Vector3(0, 1, 0).cross(way);
    if (side.lengthSq() < 0.001) side.set(1, 0, 0);
    side.setLength(thick / 2);
    const up = way.clone().cross(side).setLength(thick / 2);
    const end = (o: P) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]): P => [o[0] + side.x * i + up.x * j, o[1] + side.y * i + up.y * j, o[2] + side.z * i + up.z * j]);
    const [m, n] = [end(a), end(b)];
    for (let i = 0; i < 4; i++) quad(m[i], m[(i + 1) % 4], n[(i + 1) % 4], n[i], colour);
  };
  const shape = () => {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(at, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
    g.computeVertexNormals();
    return g;
  };
  return { tri, quad, block, box, beam, shape };
}
type Heap = ReturnType<typeof heap>;

/** The way of the rails at z, and a place beside them: side is square to it. */
const heading = (z: number) => Math.atan2(railX(z + 0.5) - railX(z - 0.5), 1);
const beside = (z: number, side: number, up = 0): P => {
  const a = heading(z);
  return [railX(z) + side * Math.cos(a), railY(z) + up, z - side * Math.sin(a)];
};

export function alpsScenery(scene: T.Scene, r: Descent, materials: T.Material[]) {
  const own = <M extends T.Material>(m: M) => (materials.push(m), m);
  const solid = own(new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide })),
    light = own(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
  const show = (h: Heap, m: T.Material, to: T.Object3D = scene) => {
    const o = new T.Mesh(h.shape(), m);
    to.add(o);
    return o;
  };
  const still = heap(),
    lamps = heap();
  const peak = lonePeak();
  scene.add(peak);
  materials.push(peak.material as T.Material);
  railway(still, r);
  fences(still, r);
  const chimneys = village(still, lamps, r);
  const land = show(still, solid);
  land.frustumCulled = false;
  show(lamps, light).frustumCulled = false;

  const cars = [0, 1, 2].map((i) => {
    const body = heap(),
      lit = heap();
    carriage(body, lit, i);
    const car = new T.Group();
    show(body, solid, car);
    show(lit, light, car);
    scene.add(car);
    return car;
  });

  // Smoke from the chimneys.
  const PUFFS = 6;
  const haze = own(new T.MeshLambertMaterial({ color: p.white, transparent: true, opacity: 0.55, depthWrite: false }));
  const smoke = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), haze, chimneys.length * PUFFS);
  smoke.frustumCulled = false;
  scene.add(smoke);
  const o = new T.Object3D();

  // The ibex, each on a rock of the course.
  const rocks = r.obstacles.filter((k) => k.type === "rock" && k.height > 1);
  const herd = hoofed(scene, ibexShapes(), Math.max(1, rocks.length), solid);

  // Along the rails, metre by metre, so that every car has its true length.
  const FROM = -60,
    miles = [0];
  for (let z = FROM; z < railEnd + 5; z++) miles.push(miles[miles.length - 1] + Math.hypot(1, railX(z + 1) - railX(z), railY(z + 1) - railY(z)));
  const mile = (z: number) => {
    const i = Math.max(0, Math.min(miles.length - 2, Math.floor(z - FROM)));
    return lerp(miles[i], miles[i + 1], z - FROM - i);
  };
  const placeOf = (s: number) => {
    let i = miles.findIndex((m) => m > s) - 1;
    if (i < 0) i = 0;
    return FROM + i + (s - miles[i]) / (miles[i + 1] - miles[i]);
  };
  const a = new T.Vector3(),
    b = new T.Vector3();
  return () => {
    peak.position.set(0, alpenLine(r.z) - LOW, r.z);
    const front = mile(trainFront(r.z));
    cars.forEach((car, i) => {
      const middle = front - LONG / 2 - i * (LONG + 0.9),
        [f, k] = [placeOf(middle + LONG * 0.33), placeOf(middle - LONG * 0.33)];
      a.set(...beside(f, 0, RAIL));
      b.set(...beside(k, 0, RAIL));
      car.position.copy(a).add(b).multiplyScalar(0.5);
      // Its nose is +z.
      car.lookAt(a);
    });
    const t = r.options.lowMotion ? 0 : r.time;
    chimneys.forEach(([x, y, z], i) => {
      for (let k = 0; k < PUFFS; k++) {
        const u = (((t * 0.16 + k / PUFFS + i * 0.37) % 1) + 1) % 1;
        o.position.set(x + 1.6 * u * u + 0.2 * Math.sin(u * 9 + i), y + 4.6 * u, z);
        o.scale.setScalar((0.25 + 0.75 * u) * Math.min(1, u * 6) * Math.min(1, (1 - u) * 3) + 0.001);
        o.updateMatrix();
        smoke.setMatrixAt(i * PUFFS + k, o.matrix);
      }
    });
    smoke.instanceMatrix.needsUpdate = true;
    rocks.forEach((k, i) => {
      if (k.z < r.z - 25 || k.z > r.z + 200) return herd.hide(i);
      // It stands across the hill and turns its head after the skier.
      const to = Math.atan2(k.x - r.x, k.z - r.z),
        yaw = Math.sign(k.x) * 0.95;
      const turn = Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw));
      herd.put(i, { at: [k.x, k.base + k.height * 0.98, k.z], pitch: 0, yaw, scale: 1.3, pose: deerPose(0, 0), look: Math.max(-1.1, Math.min(1.1, turn)) });
    });
    if (rocks.length) herd.done();
  };
}

// -- the peak ---------------------------------------------------------------
const AWAY = 1180;
/** So far down that its top shows under the numbers on a phone (m). */
const LOW = 238;
/** One crooked tooth of rock: a lit face and a shaded one that meet in a
 *  ridge toward the skier. Carried along beyond the fog, like the skyline. */
function lonePeak() {
  // From the top down: height, the left edge, the ridge, the right edge.
  const rows: [number, number, number, number][] = [
    [318, -3, 0, 4],
    [306, -20, -2, 13],
    [286, -34, 6, 24],
    [258, -50, 4, 34],
    [226, -66, 14, 52],
    [196, -90, 8, 72],
    [178, -112, 16, 80],
    [140, -138, 12, 104],
    [100, -178, 26, 140],
    [58, -236, 20, 196],
    [10, -320, 40, 280],
    [-60, -420, 46, 400],
    [-190, -560, 60, 560],
  ];
  const h = heap(),
    haze = new T.Color(p.fog),
    SPLIT = 3,
    ACROSS = 7;
  const line = (v: number, k: number) => {
    const i = Math.min(rows.length - 2, Math.floor(v));
    return lerp(rows[i][k], rows[i + 1][k], v - i);
  };
  const steps = (rows.length - 1) * SPLIT;
  const spot = (n: number, m: number): P => {
    // m: -ACROSS the left edge, 0 the ridge, ACROSS the right edge.
    const v = n / SPLIT,
      y = line(v, 0),
      ridge = line(v, 2),
      edge = line(v, m < 0 ? 1 : 3),
      u = Math.abs(m) / ACROSS,
      rough = n && u < 1 ? Math.min(1, n / 6) : 0;
    const wide = line(v, 3) - line(v, 1);
    return [
      // The sun stands on the left (-x).
      -(lerp(ridge, edge, u) + rough * (noise(n, m + 20) - 0.5) * wide * 0.055),
      y + rough * (noise(n, m + 50) - 0.5) * 13,
      // The ridge stands out toward the skier.
      AWAY - (1 - u) * wide * 0.42 + rough * (noise(n, m + 80) - 0.5) * wide * 0.07,
    ];
  };
  const tone = new T.Color(),
    snow = { sun: new T.Color(p.white), shade: new T.Color("#a9c4e2") },
    rock = { sun: new T.Color("#a58f86"), shade: new T.Color(p.cragDark) };
  for (let n = 0; n < steps; n++)
    for (let m = -ACROSS; m < ACROSS; m++) {
      const [a, b, d, e] = [spot(n, m), spot(n, m + 1), spot(n + 1, m + 1), spot(n + 1, m)];
      const side = m < 0 ? "shade" : "sun";
      for (const [k, t] of [[0, [a, b, d]], [1, [a, d, e]]] as [number, P[]][]) {
        const y = (t[0][1] + t[1][1] + t[2][1]) / 3;
        // Snow lies in slanting bands on the ledges, and over all of the foot.
        const band = Math.sin(y * 0.115 + m * 0.9 * (m < 0 ? -1 : 1)) + (noise(n * 31 + m, k) - 0.5) * 1.5;
        const white = band > 0.35 + Math.min(0.5, (y - 90) / 260) || y < 34 + 40 * noise(m, 7);
        tone.copy((white ? snow : rock)[side]);
        // Farther down the air is thicker.
        const thick = Math.min(1, 0.08 + 0.92 * Math.max(0, (200 - y) / 150) ** 1.3);
        tone.lerp(haze, thick);
        h.tri(t[0], t[1], t[2], tone, 1 + 0.12 * (noise(n + k * 9, m + 3) - 0.5) * (1 - thick));
      }
    }
  const mesh = new T.Mesh(h.shape(), new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false }));
  mesh.frustumCulled = false;
  return mesh;
}

// -- the railway ------------------------------------------------------------
/** The top of the rails over the line (m). */
const RAIL = 0.34;
const FIRST = -40;
/** Where the iron span stands between its two pillars. */
const reach = (x: number) => {
  let z = BRIDGE.from;
  while (railX(z) > x) z += 0.25;
  return z;
};
function railway(h: Heap, r: Descent) {
  const from = reach(BRIDGE.half),
    to = reach(-BRIDGE.half);
  const iron = (z: number) => z > from && z < to;
  // The bed: a bank of snow, then masonry with a parapet, then iron.
  for (let z = FIRST; z < railEnd; z += 2) {
    const on = Math.min(railEnd, z + 2),
      up = railUp(z);
    const stone = up > 1.6;
    const w = 1.9;
    h.quad(beside(z, -w), beside(z, w), beside(on, w), beside(on, -w), stone ? p.masonry : p.shadow);
    if (iron(z + 1)) continue;
    for (const s of [-1, 1]) {
      if (stone) {
        h.quad(beside(z, s * w, 0.45), beside(on, s * w, 0.45), beside(on, s * w, -0.9), beside(z, s * w, -0.9), p.masonry);
        h.quad(beside(z, s * w, 0.47), beside(on, s * w, 0.47), beside(on, s * (w + 0.35), 0.47), beside(z, s * (w + 0.35), 0.47), p.white);
        h.quad(beside(z, s * (w + 0.35), 0.47), beside(on, s * (w + 0.35), 0.47), beside(on, s * (w + 0.35), 0.1), beside(z, s * (w + 0.35), 0.1), p.masonry);
      } else {
        const foot = (k: number): P => {
          const [x, , at] = beside(k, s * (w + 1 + railUp(k) * 1.2));
          return [x, r.ground(x, at) - 0.25, at];
        };
        h.quad(beside(z, s * w), beside(on, s * w), foot(on), foot(z), p.snow);
      }
    }
  }
  for (let z = FIRST; z < railEnd; z += 1.3) {
    const [x, y, at] = beside(z, 0, 0.08);
    h.box([x, y, at], [2.3, 0.14, 0.28], p.bark, heading(z));
  }
  for (let z = FIRST; z < railEnd; z += 3) {
    const on = Math.min(railEnd, z + 3);
    for (const s of [-0.62, 0.62]) h.beam(beside(z, s, 0.24), beside(on, s, 0.24), 0.11, p.dark);
    h.beam(beside(z, 0, 0.22), beside(on, 0, 0.22), 0.16, p.iron);
  }
  // Masts and the wire, on the side away from the piste.
  for (let z = FIRST; z < railEnd - 20; z += 24) {
    const side = z < BRIDGE.z ? 1 : -1;
    const foot = beside(z, side * 2.1, -0.4),
      top = beside(z, side * 2.1, 6.1);
    h.beam(foot, top, 0.18, p.iron);
    h.beam(beside(z, side * 2.1, 5.7), beside(z, 0, 5.5), 0.1, p.iron);
    for (let k = 0; k < 4; k++) h.beam(beside(z + 6 * k, 0, 5.3), beside(z + 6 * (k + 1), 0, 5.3), 0.045, p.dark);
  }
  // The viaduct: piers and round arches, wherever it is high enough.
  const BAY = 11;
  const arches = (a: number, b: number) => {
    const n = Math.max(1, Math.round((b - a) / BAY)),
      long = (b - a) / n;
    const W = 1.75;
    const low = (k: number) => {
      const [x, , at] = beside(k, 0);
      return r.ground(x, at) - 1.2 - railY(k);
    };
    for (let i = 0; i <= n; i++) {
      const z = a + i * long,
        turn = heading(z),
        [x, y, at] = beside(z, 0);
      const deep = -low(z);
      if (deep > 1.4) {
        h.box([x, y - 0.9 - (deep - 0.9) / 2, at], [2 * W, deep - 0.9, 1.7], p.masonry, turn, 0.97);
        // Its foot and a course of darker stone under the arches.
        h.box([x, y - deep + 1.3, at], [2 * W + 0.7, 1.4, 2.3], p.masonryDark, turn, 1, p.white);
        if (deep > 5) h.box([x, y - 4.4, at], [2 * W + 0.4, 0.35, 2.05], p.masonryDark, turn, 1, p.white);
      }
      if (i === n) continue;
      const STEP = 9,
        under = (u: number) => {
          const k = z + u * long;
          return Math.max(low(k), -0.95 - 3.4 * (1 - Math.sqrt(Math.max(0, 1 - Math.min(1, Math.abs(2 * u - 1) * 1.16) ** 2))));
        };
      for (let k = 0; k < STEP; k++) {
        const [u, v] = [k / STEP, (k + 1) / STEP],
          [m, o] = [z + u * long, z + v * long];
        for (const s of [-W, W]) h.quad(beside(m, s, -0.85), beside(o, s, -0.85), beside(o, s, under(v)), beside(m, s, under(u)), p.masonry, 0.93 + 0.1 * noise(i, k));
        h.quad(beside(m, -W, under(u)), beside(m, W, under(u)), beside(o, W, under(v)), beside(o, -W, under(v)), p.masonryDark, 0.85);
      }
    }
  };
  arches(252, from - 1.5);
  arches(to + 1.5, 606);
  // Two great pillars, and between them the iron: an arched lattice.
  for (const z of [from, to]) {
    const [x, y, at] = beside(z, 0),
      turn = heading(z),
      deep = y - r.ground(x, at) + 1.5;
    h.box([x, y - deep / 2 + 0.6, at], [4.9, deep + 1.2, 3.2], p.masonry, turn);
    h.box([x, y - deep + 1.9, at], [5.9, 2, 4.2], p.masonryDark, turn, 1, p.white);
    for (const s of [-1, 1]) {
      const [a, , b] = beside(z, s * 2.35);
      h.box([a, y + 1.3, b], [0.9, 1.6, 3.4], p.masonryDark, turn, 1, p.white);
      // A flag of the country over each.
      const [m, , o] = beside(z, s * 2.35);
      h.beam([m, y + 2, o], [m, y + 5.6, o], 0.1, p.dark);
      flag(h, [m, y + 4.9, o]);
    }
  }
  const N = 10,
    chord = (i: number) => {
      const u = (2 * i) / N - 1;
      return -1.3 - 2.9 * u * u;
    },
    zAt = (i: number) => from + ((to - from) * i) / N;
  for (const s of [-1.9, 1.9]) {
    for (let i = 0; i < N; i++) {
      const [m, o] = [zAt(i), zAt(i + 1)];
      h.beam(beside(m, s, -0.15), beside(o, s, -0.15), 0.42, p.railRed);
      h.beam(beside(m, s, chord(i)), beside(o, s, chord(i + 1)), 0.4, p.railRed);
      h.beam(beside(m, s, i % 2 ? -0.15 : chord(i)), beside(o, s, i % 2 ? chord(i + 1) : -0.15), 0.2, p.railRed);
      h.beam(beside(o, s, -0.15), beside(o, s, chord(i + 1)), 0.2, p.railRed);
      // A light rail for whoever walks across.
      h.beam(beside(m, s, 1), beside(o, s, 1), 0.08, p.iron);
      h.beam(beside(m, s, 0), beside(m, s, 1), 0.08, p.iron);
    }
  }
  for (let i = 0; i <= N; i++) h.beam(beside(zAt(i), -1.9, chord(i)), beside(zAt(i), 1.9, chord(i)), 0.2, p.railRed);
}
/** White cross on red, on both sides. */
function flag(h: Heap, [x, y, z]: P) {
  h.box([x + 0.75, y, z], [1.3, 1.3, 0.04], p.railRed);
  for (const [w, t] of [[0.8, 0.25], [0.25, 0.8]]) h.box([x + 0.75, y, z], [w, t, 0.08], p.white);
}
function fences(h: Heap, r: Descent) {
  const run = (side: 0 | 1, from: number, to: number) => {
    const at = (z: number, up: number): P => {
      const x = alpenLane(z)[side] + (side ? 0.7 : -0.7);
      return [x, r.ground(x, z) + up, z];
    };
    for (let z = from; z < to; z += 4) {
      h.beam(at(z, -0.3), at(z, 1.15), 0.16, p.plank);
      const on = Math.min(to, z + 4);
      for (const up of [0.5, 0.95]) h.beam(at(z, up), at(on, up), 0.1, p.plank);
      h.beam(at(z, 1.03), at(on, 1.03), 0.09, p.white);
    }
  };
  run(1, 4, 512);
  run(0, 312, railEnd);
}

// -- the train --------------------------------------------------------------
const LONG = 14.6;
/** A car round its middle, nose to +z: the first with a cab, the last too. */
function carriage(h: Heap, lit: Heap, i: number) {
  const W = 2.7,
    half = LONG / 2,
    ends: [number, number] = [i === 2 ? -half + 1.3 : -half, i === 0 ? half - 1.3 : half];
  const mid = (ends[0] + ends[1]) / 2,
    long = ends[1] - ends[0];
  h.box([0, 0.62, 0], [2.2, 0.5, LONG - 2], p.dark);
  for (const z of [-half * 0.66, half * 0.66]) {
    h.box([0, 0.36, z], [1.9, 0.55, 2.6], p.glass);
    for (const d of [-0.8, 0.8]) h.box([0, 0.3, z + d], [1.6, 0.6, 0.6], p.iron);
  }
  h.box([0, 1.45, mid], [W, 1.25, long], p.railRed);
  h.box([0, 2.05, mid], [W + 0.03, 0.12, long], p.white);
  h.box([0, 2.62, mid], [W - 0.06, 1.05, long], p.railRed);
  h.box([0, 3.28, mid], [W, 0.3, long], p.railRed);
  h.box([0, 3.53, mid], [W - 0.5, 0.24, long - 0.2], p.railRoof, 0, 1, p.white);
  // Windows, warm inside, between red posts; doors at both ends.
  const n = 6;
  for (const s of [-1, 1]) {
    for (let k = 0; k < n; k++) {
      const z = ends[0] + 2.2 + ((long - 4.4) * (k + 0.5)) / n;
      h.box([s * (W / 2 - 0.02), 2.64, z], [0.06, 0.94, (long - 4.4) / n - 0.24], p.glass);
      lit.box([s * (W / 2 + 0.005), 2.6, z], [0.04, 0.72, (long - 4.4) / n - 0.44], p.lamplight, 0, 0.82 + 0.18 * noise(k, i + s));
    }
    for (const z of [ends[0] + 1.25, ends[1] - 1.25]) {
      h.box([s * (W / 2), 1.95, z], [0.05, 2.1, 1.15], p.white, 0, 0.92);
      h.box([s * (W / 2 + 0.02), 2.6, z], [0.05, 0.7, 0.75], p.glass);
    }
    // The cross of the country.
    if (i !== 1) for (const [a, b] of [[0.7, 0.22], [0.22, 0.7]]) h.box([s * (W / 2 + 0.01), 1.45, mid], [0.05, a, b], p.white);
  }
  for (const [z, end] of [[ends[1], 1], [ends[0], -1]]) {
    if ((end > 0 && i !== 0) || (end < 0 && i !== 2)) {
      h.box([0, 1.9, z + end * 0.35], [1.5, 2.3, 0.75], p.glass);
      continue;
    }
    // The cab: a nose that leans back, a wide pane, lamps.
    const at = (x: number, y: number, d: number): P => [x, y, z + end * d];
    const w = W / 2;
    for (const [low, high, dl, dh, tone] of [
      [0.85, 2.05, 1.3, 1.25, p.railRed],
      [2.05, 3.15, 1.25, 0.55, p.glass],
      [3.15, 3.43, 0.55, 0.3, p.railRed],
    ] as [number, number, number, number, string][]) {
      const n = w * 0.86;
      h.quad(at(-n, low, dl), at(n, low, dl), at(n, high, dh), at(-n, high, dh), tone);
      for (const s of [-1, 1]) h.quad(at(s * w, low, 0), at(s * n, low, dl), at(s * n, high, dh), at(s * w, high, 0), tone === p.glass ? p.railRed : tone, 0.92);
    }
    h.quad(at(-w, 3.43, 0), at(w, 3.43, 0), at(w * 0.86, 3.43, 0.3), at(-w * 0.86, 3.43, 0.3), p.white);
    h.quad(at(-w * 0.86, 1.98, 1.28), at(w * 0.86, 1.98, 1.28), at(w * 0.86, 2.1, 1.27), at(-w * 0.86, 2.1, 1.27), p.white);
    for (const x of [-0.8, 0.8]) lit.box(at(x, 1.35, 1.32), [0.34, 0.26, 0.1], end > 0 ? p.white : p.coral);
    lit.box(at(0, 3.3, 0.45), [0.3, 0.2, 0.2], end > 0 ? p.white : p.coral);
    h.box(at(0, 0.6, 1.2), [2.3, 0.6, 0.3], p.dark);
  }
  if (i === 1) {
    // The pantograph, up to the wire.
    for (const s of [-0.5, 0.5]) {
      h.beam([s, 3.6, -0.9], [s, 4.3, 0.4], 0.07, p.dark);
      h.beam([s, 4.3, 0.4], [s, 4.92, -0.5], 0.07, p.dark);
    }
    h.beam([-0.8, 4.93, -0.5], [0.8, 4.93, -0.5], 0.09, p.dark);
  }
}

// -- the village ------------------------------------------------------------
/** Chalets, a church and the station; returns where the chimneys end. */
function village(h: Heap, lit: Heap, r: Descent) {
  const smoke: P[] = [];
  /** A house whose gable, and its balcony, look along turn. */
  const chalet = (x: number, z: number, turn: number, size: number, seed: number) => {
    const w = 7.6 * size,
      d = 8.6 * size,
      tall = 4.6 * size,
      rise = 2.7 * size;
    const y = Math.min(...[-1, 1].flatMap((i) => [-1, 1].map((j) => r.ground(x + (i * w) / 2, z + (j * d) / 2))));
    const s = Math.sin(turn),
      k = Math.cos(turn);
    // Local: a across, b out of the gable.
    const at = (a: number, up: number, b: number): P => [x + a * k + b * s, y + up, z - a * s + b * k];
    const put = (t: Heap, a: number, up: number, b: number, size: P, colour: string, tint = 1) => t.box(at(a, up, b), size, colour, turn, tint);
    const wood = noise(seed, 1) < 0.5 ? p.chalet : p.chaletDark;
    const BASE = 1.5 * size + 0.6;
    put(h, 0, BASE / 2 - 0.4, 0, [w, BASE + 0.8, d], p.white);
    put(h, 0, (BASE + tall) / 2, 0, [w + 0.1, tall - BASE, d + 0.1], wood);
    for (const e of [-1, 1]) h.tri(at(-w / 2, tall, (e * d) / 2), at(w / 2, tall, (e * d) / 2), at(0, tall + rise, (e * d) / 2), wood, 0.93);
    // The roof: wide eaves, wood below, thick snow above.
    const OUT = 1.15 * size,
      drop = (rise * OUT) / (w / 2);
    for (const e of [-1, 1]) {
      const edge = e * (w / 2 + OUT),
        [f, g] = [d / 2 + OUT * 1.2, -d / 2 - OUT];
      const low = tall - drop;
      h.quad(at(0, tall + rise + 0.05, f), at(edge, low + 0.05, f), at(edge, low + 0.05, g), at(0, tall + rise + 0.05, g), p.chaletDark);
      const T_ = 0.5 * size;
      h.quad(at(0, tall + rise + T_, f), at(edge, low + T_, f), at(edge, low + T_, g), at(0, tall + rise + T_, g), p.white);
      h.quad(at(edge, low + 0.05, f), at(edge, low + T_, f), at(edge, low + T_, g), at(edge, low + 0.05, g), p.snow);
      for (const b of [f, g]) h.quad(at(0, tall + rise + 0.05, b), at(edge, low + 0.05, b), at(edge, low + T_, b), at(0, tall + rise + T_, b), p.snow);
    }
    // Windows on the gables and the sides, with green or red shutters.
    const shutter = noise(seed, 2) < 0.55 ? p.shutter : p.railRed;
    const window = (a: number, up: number, b: number, side: boolean) => {
      const [m, o] = side ? [0.1, 0.95 * size] : [0.95 * size, 0.1];
      put(lit, a, up, b, [m + (side ? 0.06 : 0), 1.05 * size, o + (side ? 0 : 0.06)], p.lamplight, 0.85 + 0.15 * noise(up, a + b));
      for (const e of [-1, 1]) put(h, a + (side ? 0 : e * 0.75 * size), up, b + (side ? e * 0.75 * size : 0), side ? [0.2, 1.15 * size, 0.42 * size] : [0.42 * size, 1.15 * size, 0.2], shutter);
    };
    for (const e of [-1, 1]) {
      for (const a of [-0.29, 0.29]) window(a * w, BASE + 1.25 * size, (e * d) / 2 + e * 0.08, false);
      window(0, tall + 0.75 * size, (e * d) / 2 + e * 0.02, false);
      for (const b of [-0.27, 0.27]) window(e * (w / 2 + 0.08), BASE + 1.2 * size, b * d, true);
    }
    // The balcony, with red flowers all year round.
    const B = BASE + 0.35 * size;
    put(h, 0, B, d / 2 + 0.55 * size, [w * 0.96, 0.14, 1.1 * size], p.chaletDark);
    put(h, 0, B + 0.42 * size, d / 2 + 1.08 * size, [w * 0.96, 0.62 * size, 0.1], p.plank);
    put(h, 0, B + 0.8 * size, d / 2 + 1.1 * size, [w * 0.9, 0.2 * size, 0.26], p.coral);
    // The chimney.
    const [cx, cb] = [w * 0.2, -d * 0.2],
      top = tall + rise + 0.9 * size;
    put(h, cx, top - 1.2 * size, cb, [0.8 * size, 2.4 * size, 0.8 * size], p.masonry);
    put(h, cx, top + 0.1, cb, [1.05 * size, 0.2, 1.05 * size], p.white);
    smoke.push(at(cx, top + 0.3, cb));
  };
  // By the railway at the top; then the village, thicker toward its church.
  const UP = Math.PI;
  chalet(23.5, 52, -UP / 2 - 0.2, 0.85, 1);
  (
    [
      [27, 590, UP + 0.6, 0.95], [38, 612, UP + 0.4, 1.1], [24, 636, UP + 0.5, 1], [36, 652, UP + 0.7, 0.9],
      [23, 676, UP + 0.6, 1.05], [40, 690, UP + 0.3, 1.1],
      [-37, 612, UP - 0.5, 1], [-35, 640, UP - 0.4, 1.1], [-43, 668, UP - 0.6, 0.95],
      [-20, 738, UP - 0.3, 1.1], [24, 736, UP + 0.35, 1.15], [-9, 770, UP - 0.1, 1], [27, 768, UP + 0.2, 1],
      [-34, 762, UP - 0.4, 1.1], [44, 748, UP + 0.4, 1.1], [-22, 796, UP, 1.15], [17, 802, UP + 0.1, 1.1], [40, 796, UP, 1],
    ] as [number, number, number, number][]
  ).forEach(([x, z, turn, size], i) => chalet(x, z, turn, size, i + 2));
  // The church, with a pointed spire, straight behind the finish.
  {
    const x = 6,
      z = 752,
      y = r.ground(x, z);
    h.box([x, y + 2.6, z + 9], [7.4, 6.4, 14], p.white, 0, 1.15);
    for (const e of [-1, 1]) {
      h.quad([x, y + 9.6, z + 1], [x + e * 4.6, y + 5.2, z + 1], [x + e * 4.6, y + 5.2, z + 17], [x, y + 9.6, z + 17], p.white);
      for (const b of [4, 8, 12]) lit.box([x + e * 3.72, y + 3.6, z + b + 1], [0.08, 2, 0.8], p.lamplight);
    }
    h.box([x, y + 6.4, z], [4.6, 13.8, 4.6], p.white, 0, 1.2);
    const foot = y + 13.3,
      tip: P = [x, y + 25.5, z],
      base: P[] = [[-2.9, -2.9], [2.9, -2.9], [2.9, 2.9], [-2.9, 2.9]].map(([a, b]): P => [x + a, foot, z + b]);
    base.forEach((a, i) => h.tri(a, base[(i + 1) % 4], tip, i % 2 ? p.masonryDark : p.iron));
    h.beam(tip, [x, y + 27.6, z], 0.16, p.amber);
    h.beam([x - 0.6, y + 26.9, z], [x + 0.6, y + 26.9, z], 0.16, p.amber);
    // The clock and the belfry, toward the skier.
    lit.box([x, y + 9.2, z - 2.34], [2, 2, 0.08], p.white);
    h.beam([x, y + 9.2, z - 2.42], [x, y + 9.95, z - 2.42], 0.13, p.dark);
    h.beam([x, y + 9.2, z - 2.42], [x + 0.5, y + 9.2, z - 2.42], 0.13, p.dark);
    h.box([x, y + 11.7, z - 2.33], [1.5, 1.9, 0.1], p.glass);
    h.box([x, y + 1.3, z - 2.34], [1.6, 2.9, 0.1], p.chaletDark);
  }
  // The station: a platform beside the rails, a long low house, flags.
  {
    const [x, , z] = beside(668, -4.6),
      y = railY(668),
      turn = 0;
    for (let k = 640; k < railEnd; k += 4) {
      const [a, b, c] = beside(k + 2, -3.4, 0.35);
      h.box([a, b - 0.7, c], [3, 1.5, 4.1], p.masonry, turn, 1, p.snow);
    }
    chalet(x - 5, z + 6, Math.PI / 2, 1.05, 40);
    for (const k of [646, 660, 688]) {
      const [a, b, c] = beside(k, -4.4, 0.3);
      h.beam([a, b, c], [a, b + 5.6, c], 0.12, p.dark);
      flag(h, [a, b + 4.8, c]);
    }
    h.box([railX(railEnd), y - 0.2 + railY(railEnd) - y + 0.8, railEnd + 0.4], [2.6, 1.1, 0.6], p.railRed, 0, 1, p.white);
  }
  return smoke;
}
