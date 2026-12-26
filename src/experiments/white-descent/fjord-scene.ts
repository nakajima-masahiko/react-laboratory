import * as T from "three";
import { auroraSky } from "./aurora-scene";
import { blob, join, mix, skin } from "./body-shapes";
import { blade } from "./eagle-model";
import type { Descent } from "./engine";
import { QUAY, fjordLane, whaleAt, RACK } from "./fjord-run";
import { alpine as p } from "./palette";
import { smooth } from "./traps";
import { fence, heap, lerp, noise, plumes, type Heap, type P } from "./world-shapes";

// What stands and moves on FJORD RUN (fjord-run.ts): the sea with the peaks
// that rise out of it, the racks of drying cod, the harbour with its cabins,
// boats and lighthouse, and the whale. To look at only.
export function fjordScenery(scene: T.Scene, r: Descent, materials: T.Material[]) {
  const own = <M extends T.Material>(m: M) => (materials.push(m), m);
  const weather = r.course.weather ?? "clear";
  const solid = own(new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide })),
    // The harbour is to be seen from the very top, unless it snows.
    clear = own(new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide, fog: weather === "snowfall" })),
    light = own(new T.MeshBasicMaterial({ vertexColors: true, fog: weather === "snowfall", side: T.DoubleSide })),
    // Its own haze is painted in: it lies far beyond the fog.
    far = own(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false }));
  const haze = (scene.fog as T.Fog).color,
    dim = { clear: 0, dusk: 0.3, night: 0.72, snowfall: 0.55 }[weather];

  const sea = new T.Mesh(water(haze, dim, weather === "snowfall" ? 320 : 1500), far);
  sea.frustumCulled = false;
  scene.add(sea);
  const still = heap(),
    lamps = heap(),
    coast = heap();
  if (weather !== "snowfall") peaks(coast, haze, dim);
  racks(still, r);
  const smokes = harbour(still, lamps, r);
  for (const side of [0, 1] as const) fence(still, r, side, 6, QUAY - 34, p.cabin);
  for (const [h, m] of [[still, clear], [lamps, light], [coast, far]] as const) {
    const o = new T.Mesh(h.shape(), m);
    o.frustumCulled = false;
    scene.add(o);
  }
  const smoke = plumes(scene, r, smokes, materials),
    northern = weather === "night" ? auroraSky(scene, r, materials) : null;

  // Glints that come and go on the water.
  const GLINTS = 260,
    glint = own(new T.MeshBasicMaterial({ color: new T.Color(p.white).lerp(haze, 0.15 + dim * 0.6), transparent: true, opacity: 0.5, fog: false, depthWrite: false })),
    glints = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), glint, GLINTS);
  glints.frustumCulled = false;
  scene.add(glints);

  const whale = humpback(solid);
  scene.add(whale.whole);
  const foam = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), own(new T.MeshLambertMaterial({ color: p.white, flatShading: true })), 70);
  foam.frustumCulled = false;
  scene.add(foam);
  const o = new T.Object3D();
  let home = -1;
  return () => {
    sea.position.set(0, 0, r.z);
    northern?.(620 + r.z * 1.1, true);
    smoke();
    const t = r.options.lowMotion ? 0 : r.time;
    for (let i = 0; i < GLINTS; i++) {
      const x = (noise(i, 1) - 0.5) * 900,
        z = 60 + 1100 * noise(i, 2) ** 1.3,
        on = Math.max(0, Math.sin(t * (0.7 + noise(i, 3)) + i * 1.9)),
        size = 1 + z / 190;
      o.position.set(x, 0.12, r.z + z);
      o.rotation.set(0, 0, 0);
      o.scale.set(size * (1.5 + 3 * noise(i, 4)) * on + 0.001, 1, size * 0.55);
      o.updateMatrix();
      glints.setMatrixAt(i, o.matrix);
    }
    glints.instanceMatrix.needsUpdate = true;
    // One leap as the skier flies over the jump; past the finish it leaps on.
    if (r.phase !== "finished") home = -1;
    else if (home < 0) home = performance.now();
    const again = home < 0 || r.options.lowMotion ? 0 : ((performance.now() - home) / 1000 - 1.2) / 3.4,
      u = home < 0 ? whaleAt(r.z) : again < 0 ? 0 : (again % 2.2) / 1;
    leap(u > 1 ? 0 : u);
  };

  /** The whale at u, 0..1, of its leap: up, over on its back, and down. */
  function leap(u: number) {
    whale.whole.visible = u > 0 && u < 1;
    const a = 1.35 - 2.3 * smooth(u),
      high = -13 + 31 * Math.sin(Math.PI * Math.min(1, u * 1.04)) ** 0.8;
    whale.whole.position.set(WHALE.x + 22 * (u - 0.5), high, WHALE.z);
    whale.whole.scale.setScalar(1.45);
    whale.whole.rotation.set(0, -Math.PI / 2 - 0.35, 0);
    whale.whole.rotateX(a);
    whale.whole.rotateZ(-1.5 * smooth((u - 0.2) / 0.7));
    whale.fins.forEach((f, k) => (f.rotation.z = (k ? 1 : -1) * (0.5 + 0.7 * Math.sin(Math.PI * u))));
    for (let i = 0; i < 70; i++) {
      // Spray where it breaks the water, and more where it falls.
      const down = i > 26,
        age = down ? (u - 0.72) / 0.28 : u / 0.6,
        way = i * 2.4,
        out = (down ? 19 : 9) * (0.3 + noise(i, 5));
      const on = u > 0 && age > 0 && age < 1;
      o.position.set(
        WHALE.x + 22 * (down ? 0.4 : -0.35) + Math.cos(way) * out * age * (down ? 1.4 : 1),
        Math.max(0, (down ? 22 : 12) * (0.4 + noise(i, 6)) * 4 * age * (1 - age) * 0.8),
        WHALE.z + Math.sin(way) * out * age,
      );
      o.rotation.set(i, i * 2, 0);
      o.scale.setScalar(on ? (0.8 + 1.8 * noise(i, 7)) * (1 - age * 0.6) : 0.0001);
      o.updateMatrix();
      foam.setMatrixAt(i, o.matrix);
    }
    foam.instanceMatrix.needsUpdate = true;
  }
}
const WHALE = { x: -3, z: QUAY + 78 };

// -- the sea ----------------------------------------------------------------
/** A wide sheet round the skier, deep blue close by and pale at the horizon. */
function water(haze: T.Color, dim: number, view: number) {
  const g = new T.RingGeometry(1, 1580, 48, 40).rotateX(-Math.PI / 2),
    at = g.getAttribute("position"),
    tint: number[] = [];
  const deep = new T.Color(p.seaDeep),
    blue = new T.Color(p.sea),
    c = new T.Color();
  for (let i = 0; i < at.count; i++) {
    const out = Math.hypot(at.getX(i), at.getZ(i));
    c.copy(deep).lerp(blue, Math.min(1, out / 500));
    c.lerp(haze, Math.min(1, dim * 0.75 + (1 - dim * 0.75) * Math.min(1, out / view) ** 1.7 * 0.92));
    tint.push(c.r, c.g, c.b);
  }
  g.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
  return g;
}
/** Peaks that stand straight up out of the water, snow on every ledge. */
function peaks(h: Heap, haze: T.Color, dim: number) {
  const list: [number, number, number, number][] = [
    // x, z, height, how wide.
    [-215, 1330, 290, 185], [-400, 1400, 400, 230], [240, 1390, 350, 200], [430, 1330, 270, 220], [-640, 1250, 340, 300], [660, 1200, 380, 280], [30, 1560, 90, 130],
    [-420, 760, 250, 190], [450, 860, 290, 210], [-440, 240, 280, 220], [430, 330, 240, 200],
  ];
  const tone = new T.Color(),
    snow = [new T.Color(p.white), new T.Color("#8fb4de")],
    rock = [new T.Color("#7d8290"), new T.Color(p.fjordRock)];
  list.forEach(([cx, cz, tall, wide], k) => {
    const N = 11,
      M = 18;
    const spot = (n: number, m: number): P => {
      const v = n / N,
        a = Math.PI + (Math.PI * 2 * m) / M,
        // Steep above, with arms of rock that run out into the sea.
        arm = 1 + 0.38 * Math.sin(m * 2.1 + k * 1.7) * v + 0.22 * (noise(m % M, k) - 0.5),
        w = wide * (0.07 * v + 0.93 * v ** 1.45) * arm;
      const y = tall * (1 - v) + (n && n < N ? 0.07 * tall * (noise(n * 7 + (m % M), k + 3) - 0.5) : 0);
      return [cx + w * Math.cos(a) + 0.12 * wide * (1 - v) * Math.sin(k * 3), n === N ? -4 : y, cz + 0.8 * w * Math.sin(a)];
    };
    const away = Math.min(0.6, 0.06 + Math.hypot(cx, cz - 380) / 2900);
    for (let n = 0; n < N; n++)
      for (let m = 0; m < M; m++) {
        const [a, b, d, e] = [spot(n, m), spot(n, m + 1), spot(n + 1, m + 1), spot(n + 1, m)];
        for (const [i, t] of [[0, [a, b, d]], [1, [a, d, e]]] as [number, P[]][]) {
          const y = (t[0][1] + t[1][1] + t[2][1]) / 3,
            mid = (t[0][0] + t[1][0] + t[2][0]) / 3 - cx,
            // The sun stands on the left.
            side = mid < 0.16 * wide * Math.sin(n * 1.3 + k) + 0.1 * wide * Math.sin(m * 2.3) ? 0 : 1;
          const white = Math.sin(y * 0.075 + m * 1.3 + k) + (noise(n * 31 + m, k + i) - 0.5) * 1.6 > 0.15 - 0.4 * (1 - y / tall) || n === 0;
          tone.copy((white ? snow : rock)[side]);
          tone.lerp(haze, Math.min(1, dim + (1 - dim) * (away + 0.2 * (1 - y / tall))));
          h.tri(t[0], t[1], t[2], tone);
        }
      }
  });
}

// -- the racks --------------------------------------------------------------
/** Frames of poles hung with cod: one over the way, and long ones by the
 *  harbour. */
function racks(h: Heap, r: Descent) {
  const pole = (a: P, b: P, w = 0.22) => h.beam(a, b, w, p.plank);
  const cod = ([x, y, z]: P, i: number) => {
    // Two by two over the pole, tails up.
    for (const s of [-1, 1]) {
      const long = 0.95 + 0.35 * noise(i, s);
      h.tri([x - 0.16, y - long, z + s * 0.12], [x + 0.16, y - long, z + s * 0.12], [x, y + 0.02, z + s * 0.05], p.cod, 0.8 + 0.3 * noise(i, 3));
      h.tri([x - 0.16, y - long, z + s * 0.12], [x + 0.16, y - long, z + s * 0.12], [x, y - long - 0.2, z + s * 0.1], p.cod, 0.7);
    }
  };
  const { from, to, half } = RACK,
    w = half + 1.4,
    base = (x: number, z: number) => r.ground(x, z);
  for (let z = from; z <= to; z += 7) {
    const y = base(0, z);
    for (const s of [-1, 1]) {
      pole([s * (w + 2.6), base(s * (w + 2.6), z) - 0.3, z], [s * (w - 0.4), y + 8.4, z], 0.34);
      pole([s * w, base(s * w, z) - 0.3, z], [s * w, y + 7.4, z], 0.3);
    }
    pole([-w - 0.9, y + 7.2, z], [w + 0.9, y + 7.2, z], 0.3);
    h.beam([-w - 0.9, y + 7.42, z], [w + 0.9, y + 7.42, z], 0.16, p.white);
  }
  for (let k = 0; k <= 9; k++) {
    const x = -w + (2 * w * k) / 9;
    for (let z = from; z < to; z += 7) pole([x, base(0, z) + 7.35, z], [x, base(0, z + 7) + 7.35, z + 7], 0.14);
    if (k === 9) continue;
    for (let z = from + 0.9; z < to; z += 1.15) if (noise(k, z) > 0.12) cod([x + w / 9, lerp(base(0, from), base(0, to), (z - from) / (to - from)) + 7.25, z], k * 50 + z);
  }
  // By the harbour, along the way.
  for (const [x, z] of [[33, 640], [-34, 628], [44, 664]] as const)
    for (let i = 0; i < 4; i++) {
      const at = z + i * 5,
        y = base(x, at);
      for (const s of [-1, 1]) pole([x + s * 3, y - 0.4, at], [x - s * 0.4, y + 5, at], 0.2);
      if (i === 3) continue;
      for (const [d, up] of [[0, 4.5], [-1.1, 3.1], [1.1, 3.1]] as const) {
        pole([x + d, y + up, at], [x + d, base(x, at + 5) + up, at + 5], 0.12);
        for (let k = 0; k < 6; k++) cod([x + d, y + up - (0.1 + k * 0.8) * 0.16, at + 0.5 + k * 0.8], i * 40 + k + x);
      }
    }
}

// -- the harbour ------------------------------------------------------------
/** Red cabins on their stilts, jetties, boats and the lighthouse; returns
 *  where the chimneys end. */
function harbour(h: Heap, lit: Heap, r: Descent) {
  const smoke: P[] = [];
  const cabin = (x: number, z: number, turn: number, size: number, seed: number, floor?: number) => {
    const w = 5.6 * size,
      d = 8 * size,
      tall = 3.4 * size,
      rise = 2.3 * size;
    const y = floor ?? Math.max(...[-1, 1].flatMap((i) => [-1, 1].map((j) => r.ground(x + (i * w) / 2, z + (j * d) / 2)))) + 0.3;
    const s = Math.sin(turn),
      k = Math.cos(turn);
    const at = (a: number, up: number, b: number): P => [x + a * k + b * s, y + up, z - a * s + b * k];
    const put = (t: Heap, a: number, up: number, b: number, of: P, colour: string, tint = 1) => t.box(at(a, up, b), of, colour, turn, tint);
    const pick = noise(seed, 1),
      wall = pick < 0.74 ? p.cabin : pick < 0.88 ? p.gold : p.white,
      tone = 0.9 + 0.2 * noise(seed, 2);
    // The deck on its stilts.
    put(h, 0, -0.12, 0.5 * size, [w + 1.6 * size, 0.24, d + 2.6 * size], p.plank);
    for (const a of [-1, 1]) for (const b of [-1, 0, 1]) {
      const [px, , pz] = at((a * (w + 1)) / 2, 0, b * d * 0.55);
      h.beam([px, y, pz], [px, Math.min(y - 0.5, r.ground(px, pz) - 0.5), pz], 0.26, p.bark);
    }
    put(h, 0, tall / 2, 0, [w, tall, d], wall, tone);
    for (const e of [-1, 1]) h.tri(at(-w / 2, tall, (e * d) / 2), at(w / 2, tall, (e * d) / 2), at(0, tall + rise, (e * d) / 2), wall, tone * 0.95);
    for (const a of [-1, 1]) for (const b of [-1, 1]) put(h, (a * w) / 2, tall / 2, (b * d) / 2, [0.24, tall, 0.24], p.white);
    const OUT = 0.6 * size,
      fall = (rise * OUT) / (w / 2);
    for (const e of [-1, 1]) {
      const edge = e * (w / 2 + OUT),
        [f, g] = [d / 2 + OUT, -d / 2 - OUT],
        T_ = 0.34 * size;
      h.quad(at(0, tall + rise + 0.04, f), at(edge, tall - fall + 0.04, f), at(edge, tall - fall + 0.04, g), at(0, tall + rise + 0.04, g), p.dark);
      h.quad(at(0, tall + rise + T_, f), at(edge, tall - fall + T_, f), at(edge, tall - fall + T_, g), at(0, tall + rise + T_, g), p.white);
      for (const b of [f, g]) h.quad(at(0, tall + rise + 0.04, b), at(edge, tall - fall + 0.04, b), at(edge, tall - fall + T_, b), at(0, tall + rise + T_, b), p.white, 0.94);
      h.quad(at(edge, tall - fall + 0.04, f), at(edge, tall - fall + T_, f), at(edge, tall - fall + T_, g), at(edge, tall - fall + 0.04, g), p.white, 0.94);
    }
    const pane = (a: number, up: number, b: number, side: boolean) => {
      const [m, o] = side ? [0.1, 1.05 * size] : [1.05 * size, 0.1];
      put(h, a, up, b, [m + (side ? 0 : 0.3), 1.45 * size, o + (side ? 0.3 : 0)], p.white);
      put(lit, a, up, b, [m + (side ? 0.08 : 0), 1.1 * size, o + (side ? 0 : 0.08)], p.lamplight, 0.85 + 0.15 * noise(up, a + b));
    };
    for (const e of [-1, 1]) {
      for (const a of [-0.25, 0.25]) pane(a * w, 1.9 * size, (e * d) / 2, false);
      pane(0, tall + 0.7 * size, (e * d) / 2, false);
      for (const b of [-0.28, 0.05, 0.34]) pane((e * w) / 2, 1.9 * size, b * d, true);
    }
    put(h, w * 0.2, tall + rise, -d * 0.2, [0.6 * size, 1.7 * size, 0.6 * size], p.masonry);
    smoke.push(at(w * 0.2, tall + rise + 1 * size, -d * 0.2));
  };
  const UP = Math.PI;
  (
    [
      [31, 690, UP + 0.6, 1.1], [-32, 684, UP - 0.6, 1.1], [30, 712, UP + 0.5, 1.15], [-30, 708, UP - 0.5, 1.2], [43, 702, UP + 0.6, 1],
      [-44, 698, UP - 0.6, 1], [31, 738, UP + 0.45, 1.2], [-31, 734, UP - 0.45, 1.15], [46, 730, UP + 0.5, 1.1], [-46, 724, UP - 0.5, 1.05],
      [55, 716, UP + 0.6, 1], [-57, 712, UP - 0.6, 1.05], [33, 764, UP + 0.35, 1.2], [-33, 762, UP - 0.35, 1.2], [48, 760, UP + 0.4, 1.1], [-49, 754, UP - 0.4, 1.1],
      [35, 792, UP + 0.3, 1.25], [-36, 790, UP - 0.3, 1.2], [50, 790, UP + 0.35, 1.1], [-51, 784, UP - 0.35, 1.1],
    ] as [number, number, number, number][]
  ).forEach(([x, z, turn, size], i) => cabin(x, z, turn, size, i + 1));
  // Those that stand in the water, along two jetties.
  const deck = 2.6;
  for (const s of [-1, 1]) {
    const x = s * 27;
    h.box([x, deck - 0.15, QUAY + 30], [5, 0.3, 76], p.plank, 0, 1, p.white);
    for (let k = 0; k < 9; k++) for (const e of [-2, 2]) h.beam([x + e, deck, QUAY - 4 + k * 8.4], [x + e, -3, QUAY - 4 + k * 8.4], 0.36, p.bark);
    for (let k = 0; k < 4; k++) cabin(x + s * 8.5, QUAY + 8 + k * 17, UP - s * 0.12, 1.15, 40 + k + (s > 0 ? 9 : 0), deck + 0.1);
  }
  const boat = (x: number, z: number, turn: number, size: number, hull: string) => {
    const s = Math.sin(turn),
      k = Math.cos(turn),
      at = (a: number, up: number, b: number): P => [x + (a * k + b * s) * size, up * size, z + (-a * s + b * k) * size];
    const rib = (b: number, w: number, top: number) => [at(-w, top, b), at(-w * 0.55, -0.4, b), at(w * 0.55, -0.4, b), at(w, top, b)];
    const ribs = [rib(-4.4, 1.3, 1.5), rib(-1, 1.75, 1.3), rib(2.4, 1.45, 1.6), rib(5, 0.12, 2.4)];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) h.quad(ribs[i][j], ribs[i][j + 1], ribs[i + 1][j + 1], ribs[i + 1][j], hull);
    h.quad(ribs[0][0], ribs[0][1], ribs[0][2], ribs[0][3], hull);
    for (let i = 0; i < 3; i++) h.quad(ribs[i][0], ribs[i][3], ribs[i + 1][3], ribs[i + 1][0], p.plank);
    h.box(at(0, 2.2, -2.2), [2.1 * size, 2.2 * size, 2.6 * size], p.white, turn);
    h.box(at(0, 3.45, -2.2), [2.5 * size, 0.25 * size, 3 * size], hull, turn, 1, p.white);
    lit.box(at(0, 2.6, -2.2), [2.16 * size, 0.7 * size, 2.1 * size], p.lamplight, turn, 0.9);
    h.beam(at(0, 3.4, -1.4), at(0, 7, -1.4), 0.16, p.dark);
    h.beam(at(0, 6.6, -1.4), at(0, 2.4, 4.7), 0.05, p.dark);
  };
  boat(-15, QUAY + 24, 0.5, 1.25, p.cabin);
  boat(12, QUAY + 34, -0.7, 1.3, p.sea);
  boat(19, QUAY + 66, 0.2, 1.1, p.shutter);
  boat(48, QUAY + 96, 1.3, 1.5, p.cabin);
  // The lighthouse on its skerry.
  const [lx, lz] = [58, QUAY + 110];
  for (let k = 0; k < 7; k++) {
    const a = k * 0.9;
    h.box([lx + 5 * Math.cos(a), 0.6, lz + 5 * Math.sin(a)], [6, 4 + 2 * noise(k, 8), 6], p.fjordRock, a, 0.9 + 0.2 * noise(k, 2), p.white);
  }
  const ring = (y: number, w: number) => Array.from({ length: 8 }, (_, i): P => [lx + w * Math.cos((i * Math.PI) / 4), y, lz + w * Math.sin((i * Math.PI) / 4)]);
  for (let k = 0; k < 6; k++) {
    const [a, b] = [ring(3 + k * 3.4, 3.1 - k * 0.24), ring(6.4 + k * 3.4, 2.86 - k * 0.24)];
    for (let i = 0; i < 8; i++) h.quad(a[i], a[(i + 1) % 8], b[(i + 1) % 8], b[i], k % 2 ? p.white : p.cabin, 0.86 + 0.14 * Math.cos((i + 4) * 0.785));
  }
  h.box([lx, 23.7, lz], [5, 0.5, 5], p.dark, 0, 1, p.white);
  lit.box([lx, 25.2, lz], [2.4, 2.6, 2.4], p.lamplight);
  const [a, b] = [ring(26.6, 2.3), [lx, 28.8, lz] as P];
  for (let i = 0; i < 8; i++) h.tri(a[i], a[(i + 1) % 8], b, p.cabin);
  // The edge of the quay, open to the water.
  const [left, right] = fjordLane(QUAY);
  for (let x = left - 4; x <= right + 4; x += 4) h.beam([x, 4.2, QUAY - 1], [x, -2, QUAY + 1], 0.5, p.bark);
  h.box([0, 3.2, QUAY], [2 * right + 14, 0.7, 1.2], p.plank, 0, 1, p.white);
  return smoke;
}

// -- the whale --------------------------------------------------------------
/** A humpback, 17 m long: a dark back, a pale throat in pleats, a mild eye,
 *  long white flippers. Its nose is toward -z. */
function humpback(coat: T.Material) {
  const dark = new T.Color(p.whale),
    pale = new T.Color(p.frost),
    white = new T.Color(p.white),
    ink = new T.Color(p.plume);
  const whole = new T.Group();
  whole.rotation.order = "YXZ";
  const body = skin(
    [
      [-8, 0, 0.25, 0.25, 0.16],
      [-6, 0, 0.1, 0.62, 0.7],
      [-3.4, 0, 0, 1.15, 1.3],
      [-0.4, 0, 0, 1.75, 1.85],
      [2.8, 0, -0.05, 1.95, 1.9],
      [5.4, 0, -0.1, 1.6, 1.45],
      [7.4, 0, -0.05, 1.05, 0.8],
      [8.6, 0, 0.05, 0.35, 0.22],
    ],
    (y, x, up) => (up < -0.25 && y > -2.5 ? mix(pale, white, 0.5 + 0.5 * Math.sin(x * 26)) : mix(dark, pale, Math.max(0, -up) * 0.6)),
    20,
  ).rotateX(-Math.PI / 2);
  const fluke = [-1, 1].map((s) => blade([[0, 7.2, 8.7], [1.3, 7.6, 9], [2.6, 8.3, 9.3], [3.4, 9.1, 9.5]], s, (_o, back) => (back ? ink : dark)));
  const face = [-1, 1].flatMap((s) => [
    blob(white, [s * 1.63, -0.12, -5], [0.12, 0.2, 0.26]),
    blob(ink, [s * 1.72, -0.12, -5.05], [0.09, 0.15, 0.17]),
    // The long smile.
    ...[0, 1, 2, 3].map((k) => blob(ink, [s * (0.75 + 0.3 * k), 0.02 - 0.1 * k, -8.05 + 0.75 * k], [0.12, 0.05, 0.5])),
  ]);
  const bumps = Array.from({ length: 9 }, (_, i) => blob(dark, [((i % 3) - 1) * 0.5, 0.75 + 0.04 * i, -7.5 + 0.35 * i], [0.12, 0.1, 0.12]));
  whole.add(new T.Mesh(join([body, ...fluke, ...face, ...bumps, blob(dark, [0, 1.75, 2], [0.18, 0.5, 0.8])]), coat));
  const fins = [-1, 1].map((s) => {
    const f = new T.Group();
    f.position.set(s * 1.5, -0.7, -2.6);
    f.add(new T.Mesh(blade([[0, -0.6, 0.7], [1.6, -0.35, 0.95], [3.4, 0.2, 1.3], [4.9, 1, 1.4]], s, (_o, back) => (back ? pale : white)), coat));
    whole.add(f);
    return f;
  });
  return { whole, fins };
}
