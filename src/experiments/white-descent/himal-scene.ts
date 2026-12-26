import * as T from "three";
import { blob, join, skin } from "./body-shapes";
import { blade } from "./eagle-model";
import type { Descent } from "./engine";
import { hoofed } from "./hoofed";
import { alpine as p } from "./palette";
import { himalCamp } from "./himal-camp-scene";
import { CARAVAN, FURTHER, ridgeLane, ridgeLine, ridgeTurn, ridgeX, STUPA } from "./prayer-ridge";
import { deerPose, STRIDE } from "./reindeer-pose";
import { heap, lerp, noise, peaks, plumes, type Heap, type P } from "./world-shapes";
import { yakShapes } from "./yak-model";

// What stands and moves on PRAYER RIDGE (prayer-ridge.ts): the sea of clouds
// with the highest peaks above it, lines of flags in the wind, the stupa, yaks
// with their loads, geese that cross the mountains, and the monastery. To look
// at only.
export function himalScenery(scene: T.Scene, r: Descent, materials: T.Material[]) {
  const own = <M extends T.Material>(m: M) => (materials.push(m), m);
  const weather = r.course.weather ?? "clear",
    snowing = weather === "snowfall",
    haze = (scene.fog as T.Fog).color,
    dim = { clear: 0, dusk: 0.3, night: 0.72, snowfall: 0.55 }[weather];
  const solid = own(new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide })),
    // The monastery is to be seen from far up the ridge, unless it snows.
    clear = own(new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide, fog: snowing })),
    light = own(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: snowing })),
    far = own(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false }));

  const still = heap(),
    lamps = heap(),
    range = heap();
  if (!snowing) {
    peaks(range, GIANTS, haze, dim, { snow: ["#fffaf0", "#9db5dd"], rock: ["#8b7d7a", "#5d6280"] }, 0.12, 0.8);
    // The highest is dark: the wind blows it bare.
    peaks(range, [[30, 1530 + FURTHER, 530, 470]], haze, dim, { snow: ["#fff3dc", "#9db5dd"], rock: ["#66575c", "#3d4262"] }, -0.5, 0.3);
    banner(range, haze, dim);
  }
  clouds(range, haze, dim, snowing ? 0.9 : 0);
  const camp = himalCamp(scene, r, materials, solid);
  stupa(still, r);
  const fires = monastery(still, lamps, r);
  ropes(still, r);
  const lines = strings(r);
  for (const { posts, cords } of lines) {
    for (const [a, b] of posts) still.beam(a, b, 0.2, p.maroon);
    for (let i = 0; i + 1 < cords.length; i++) still.beam(cords[i], cords[i + 1], 0.05, p.rope);
  }
  for (const [h, m] of [[still, clear], [lamps, light], [range, far]] as const) {
    const o = new T.Mesh(h.shape(), m);
    o.frustumCulled = false;
    scene.add(o);
  }
  const smoke = plumes(scene, r, fires, materials, 1.5);

  // The flags: blue, white, red, green and yellow, for the sky, the air, the
  // fire, the water and the earth, always in this order.
  const flags = lines.flatMap(({ cords }) => {
    const out: { at: P; yaw: number; k: number }[] = [];
    for (let i = 0; i < FLAGS; i++) {
      const u = ((i + 0.5) / FLAGS) * (cords.length - 1),
        n = Math.min(cords.length - 2, Math.floor(u)),
        [a, b] = [cords[n], cords[n + 1]];
      out.push({ at: [lerp(a[0], b[0], u - n), lerp(a[1], b[1], u - n), lerp(a[2], b[2], u - n)], yaw: Math.atan2(-(b[2] - a[2]), b[0] - a[0]), k: i % 5 });
    }
    return out;
  });
  const cloth = new T.InstancedMesh(new T.PlaneGeometry(0.94, 0.86, 2, 2).translate(0, -0.43, 0), own(new T.MeshLambertMaterial({ side: T.DoubleSide })), flags.length);
  cloth.frustumCulled = false;
  const five = [p.flagBlue, p.white, p.flagRed, p.flagGreen, p.flagYellow].map((s) => new T.Color(s));
  flags.forEach((f, i) => cloth.setColorAt(i, five[f.k]));
  scene.add(cloth);

  const loads = [p.flagRed, p.flagBlue, p.flagYellow],
    yaks = loads.map((k) => hoofed(scene, yakShapes(false, k), 2, solid)),
    SIZE = 1.75;
  const geese = flight(scene, solid);
  const o = new T.Object3D();
  o.rotation.order = "YXZ";
  return () => {
    smoke();
    camp();
    const calm = r.options.lowMotion,
      t = calm ? 0 : r.time;
    flags.forEach(({ at, yaw }, i) => {
      // The wind runs along the lines.
      const gust = 0.55 + 0.35 * Math.sin(t * 1.3 + at[2] * 0.05) + 0.25 * Math.sin(t * 7 + i * 0.9);
      o.position.set(...at);
      o.rotation.set(-gust, yaw, 0.12 * Math.sin(t * 5 + i * 1.7));
      o.scale.setScalar(1);
      o.updateMatrix();
      cloth.setMatrixAt(i, o.matrix);
    });
    cloth.instanceMatrix.needsUpdate = true;
    // Six yaks plod up the hill, and meet the skier as they come by.
    for (let i = 0; i < 6; i++) {
      const near = Math.max(-1, Math.min(1.4, (CARAVAN.z - r.z) / 90)),
        z = CARAVAN.z - 14 + i * 6.4 + 11 * near + 0.5 * Math.sin(i * 5),
        x = ridgeX(z) + CARAVAN.off - 0.5 * noise(i, 4),
        up = r.ground(x, z - 1) - r.ground(x, z + 1),
        walked = -z;
      yaks[i % 3].put(i >> 1, {
        at: [x, r.ground(x, z), z],
        pitch: Math.atan(up / 2),
        yaw: ridgeTurn(z),
        scale: SIZE * (0.94 + 0.12 * noise(i, 6)),
        pose: deerPose(walked / (STRIDE * SIZE * 0.42) + i * 0.37, calm ? 0 : 0.36),
        look: 0.35 + 0.2 * Math.sin(t * 0.7 + i * 2),
      });
    }
    yaks.forEach((y) => y.done());
    geese(r, t);
  };
}
const FLAGS = 25;
/** The peaks round the highest one. */
const GIANTS = [
  ...([[-150, 1470, 380, 210], [215, 1400, 440, 200], [-360, 1330, 500, 260], [430, 1270, 390, 290], [-720, 1200, 430, 330], [760, 1120, 440, 330]] as const).map(
    ([x, z, high, wide]): [number, number, number, number] => [x, z + FURTHER, high, wide],
  ),
  [-660, 1000, 300, 260], [690, 1080, 330, 270], [-640, 500, 300, 250], [680, 560, 330, 260], [-700, -20, 340, 290], [700, 60, 320, 270],
] as [number, number, number, number][];

/** Snow that the wind tears off the highest peak. */
function banner(h: Heap, haze: T.Color, dim: number) {
  const c = new T.Color(p.white).lerp(haze, 0.35 + 0.6 * dim),
    [x, z, y] = [30, 1515 + FURTHER, 527];
  for (let i = 0; i < 7; i++) {
    const a = i * 34,
      b = a + 34,
      w = (u: number) => 6 + 30 * Math.sin((Math.PI * u) / 250) * (0.8 + 0.2 * Math.sin(u));
    const m = (u: number) => y + 4 + u * 0.09 + 5 * Math.sin(u * 0.05);
    h.quad([x + a, m(a) - w(a) / 2, z], [x + b, m(b) - w(b) / 2, z], [x + b, m(b) + w(b) / 2, z], [x + a, m(a) + w(a) / 2, z], c);
  }
}
/** The clouds that fill the valleys: billows, white on top, blue between. */
function clouds(h: Heap, haze: T.Color, dim: number, thick: number) {
  const top = new T.Color(p.white),
    fold = new T.Color("#a8c1e2"),
    c = new T.Color();
  const N = 46,
    M = 50,
    at = (i: number, j: number): P => {
      // Finer near the way.
      const u = (i / N) * 2 - 1,
        x = 1500 * Math.sign(u) * Math.abs(u) ** 1.7 + 14 * (noise(i, j) - 0.5),
        z = -120 + 2240 * (j / M) ** 1.25;
      const y = 15 * Math.sin(x * 0.021 + z * 0.013) + 12 * Math.sin(z * 0.034 - x * 0.012) + 17 * noise(i + 3, j + 7) - 14;
      return [x, y, z];
    };
  for (let i = 0; i < N; i++)
    for (let j = 0; j < M; j++) {
      const v = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)];
      for (const t of [[v[0], v[1], v[2]], [v[0], v[2], v[3]]]) {
        const y = (t[0][1] + t[1][1] + t[2][1]) / 3,
          away = Math.hypot(t[0][0], t[0][2] - 300) / 1500;
        c.copy(fold).lerp(top, Math.max(0, Math.min(1, (y + 24) / 38)));
        c.lerp(haze, Math.min(1, Math.max(thick, dim * 0.85 + (1 - dim) * 0.6 * Math.min(1, away) ** 1.5)));
        h.tri(t[0], t[1], t[2], c);
      }
    }
}

/** Ropes along the crest, on red posts. */
function ropes(h: Heap, r: Descent) {
  for (const side of [0, 1] as const) {
    const at = (z: number, up: number): P => {
      const x = ridgeLane(z)[side] + (side ? 0.6 : -0.6);
      return [x, r.ground(x, z) + up, z];
    };
    for (let z = 4; z < r.length + 6; z += 6) {
      h.beam(at(z, -0.3), at(z, 1.25), 0.17, p.maroon);
      for (const up of [0.6, 1.1]) {
        const a = at(z, up),
          b = at(z + 6, up),
          m: P = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.16, (a[2] + b[2]) / 2];
        h.beam(a, m, 0.07, p.flagYellow);
        h.beam(m, b, 0.07, p.flagYellow);
      }
    }
  }
}

/** The lines of flags: over the way from post to post, and out from the top
 *  of the stupa. */
function strings(r: Descent) {
  const cord = (a: P, b: P, sag: number) => Array.from({ length: 9 }, (_, i): P => {
    const u = i / 8;
    return [lerp(a[0], b[0], u), lerp(a[1], b[1], u) - sag * 4 * u * (1 - u), lerp(a[2], b[2], u)];
  });
  const out: { posts: [P, P][]; cords: P[] }[] = [];
  const across = (z: number, skew: number, high = 8.6) => {
    const ends = ([-1, 1] as const).map((s): [P, P] => {
      const zz = z + s * skew,
        x = ridgeLane(zz)[s < 0 ? 0 : 1] + s * 2.2,
        y = r.ground(x, zz);
      return [[x, y - 0.6, zz], [x, y + high, zz]];
    });
    out.push({ posts: ends, cords: cord(ends[0][1], ends[1][1], 1.9) });
  };
  for (const [z, skew] of [[34, 5], [44, -4], [128, 6], [232, -6], [286, 4], [294, -5], [430, 6], [528, -6], [716, 4], [764, -5], [772, 5], [826, 5], [856, -4], [872, 4], [910, 3], [936, -3], [975, 3], [1012, -4], [1020, 4], [1084, 5], [1092, -5], [1100, 5], [1188, 6], [1210, -6]] as const) across(z, skew);
  const [x, z] = [ridgeX(STUPA.z) + STUPA.off, STUPA.z],
    tip: P = [x, r.ground(x, z) + 12.4, z];
  for (const [dx, dz] of [[-19, -26], [-19, 24], [5, -34], [5, 34], [-20, -4]] as const) {
    const zz = z + dz,
      xx = ridgeX(zz) + STUPA.off + dx,
      y = r.ground(xx, zz);
    out.push({ posts: [[[xx, y - 0.6, zz], [xx, y + 5.6, zz]]], cords: cord(tip, [xx, y + 5.6, zz], 1.2) });
  }
  return out;
}

/** The white stupa: three steps, a dome, the tower with the eyes that look
 *  each way, and a spire of gold rings. */
function stupa(h: Heap, r: Descent) {
  const x = ridgeX(STUPA.z) + STUPA.off,
    z = STUPA.z,
    turn = ridgeTurn(z),
    y = Math.min(r.ground(x, z - 4), r.ground(x, z + 4)) - 0.4;
  for (const [k, w] of [9, 7.6, 6.3].entries()) h.box([x, y + 0.9 + k * 1.05, z], [w, k ? 1.05 : 2, w], p.white, turn, 0.96, p.white);
  h.box([x, y + 3.75, z], [6.4, 0.34, 6.4], p.maroon, turn);
  const ring = (up: number, w: number, n = 14) => Array.from({ length: n }, (_, i): P => [x + w * Math.cos((i * 2 * Math.PI) / n), y + up, z + w * Math.sin((i * 2 * Math.PI) / n)]);
  const dome = [[3.9, 2.75], [4.9, 2.85], [5.9, 2.5], [6.7, 1.75], [7.05, 1.0]].map(([up, w]) => ring(up, w));
  for (let k = 0; k + 1 < dome.length; k++) for (let i = 0; i < 14; i++) h.quad(dome[k][i], dome[k][(i + 1) % 14], dome[k + 1][(i + 1) % 14], dome[k + 1][i], p.white);
  h.box([x, y + 7.75, z], [1.9, 1.5, 1.9], p.flagYellow, turn);
  h.box([x, y + 8.6, z], [2.3, 0.24, 2.3], p.maroon, turn);
  // The eyes, and the curl between them.
  for (let f = 0; f < 4; f++) {
    const a = turn + (f * Math.PI) / 2,
      s = Math.sin(a),
      k = Math.cos(a),
      put = (m: number, up: number, w: number, tall: number, colour: string, out = 0.97) => h.box([x + m * k + out * s, y + up, z - m * s + out * k], [w, tall, 0.06], colour, a);
    for (const e of [-1, 1]) {
      put(e * 0.43, 7.82, 0.62, 0.3, p.white);
      put(e * 0.43, 7.8, 0.24, 0.26, p.flagBlue, 1.01);
      put(e * 0.43, 8.06, 0.74, 0.11, p.plume, 1.01);
    }
    put(0, 7.52, 0.1, 0.34, p.maroon, 1.0);
  }
  for (let k = 0; k < 8; k++) {
    const [a, b] = [ring(8.7 + k * 0.38, 0.92 - k * 0.095, 8), ring(9.02 + k * 0.38, 0.84 - k * 0.095, 8)];
    for (let i = 0; i < 8; i++) h.quad(a[i], a[(i + 1) % 8], b[(i + 1) % 8], b[i], k % 2 ? p.amber : p.flagYellow);
  }
  h.box([x, y + 11.95, z], [1.1, 0.14, 1.1], p.amber, turn);
  h.beam([x, y + 11.9, z], [x, y + 13, z], 0.2, p.amber);
}

/** The monastery: white houses with leaning walls and dark frames round the
 *  windows on both sides of the last slope, and beyond the finish the great
 *  halls, one above the other, under roofs of gold. Returns where juniper
 *  burns. */
function monastery(h: Heap, lit: Heap, r: Descent): P[] {
  const hall = (x: number, y: number, z: number, [w, tall, d]: P, turn: number, wall: string, band: string, gold: boolean) => {
    const s = Math.sin(turn),
      k = Math.cos(turn),
      at = (a: number, up: number, b: number): P => [x + a * k + b * s, y + up, z - a * s + b * k],
      lean = 0.06 * tall,
      ring = (up: number, more = 0): P[] => {
        const i = lean * (1 - up / tall) + more;
        return [at(-w / 2 - i, up, -d / 2 - i), at(-w / 2 - i, up, d / 2 + i), at(w / 2 + i, up, d / 2 + i), at(w / 2 + i, up, -d / 2 - i)];
      };
    const under = -9;
    h.block([...ring(under), ...ring(tall * 0.8)], wall);
    // The band of brushwood below the roof, and the snow on it.
    h.block([...ring(tall * 0.8, 0.12), ...ring(tall, 0.12)], band, 1, p.white);
    h.block([...ring(tall * 0.79, 0.3), ...ring(tall * 0.815, 0.3)], p.white);
    h.block([...ring(tall, 0.4), ...ring(tall + 0.4, 0.4)], p.white);
    const floors = Math.max(1, Math.round(tall / 4.4)),
      n = Math.max(2, Math.round(w / 3.6));
    for (const f of [-1, 1])
      for (let j = 0; j < floors; j++)
        for (let i = 0; i < n; i++) {
          const up = ((j + 0.5) * tall * 0.76) / floors,
            out = f * (d / 2 + lean * (1 - up / tall)),
            a = (((i + 0.5) / n - 0.5) * w) * 0.92;
          // Frames that are wider below.
          h.block([at(a - 0.95, up - 1.15, out - 0.1), at(a - 0.95, up - 1.15, out + 0.1), at(a + 0.95, up - 1.15, out + 0.1), at(a + 0.95, up - 1.15, out - 0.1), at(a - 0.75, up + 1.1, out - 0.1), at(a - 0.75, up + 1.1, out + 0.1), at(a + 0.75, up + 1.1, out + 0.1), at(a + 0.75, up + 1.1, out - 0.1)], p.dark);
          lit.box(at(a, up - 0.05, out), [1.05, 1.6, 0.3], noise(i + j * 7, tall) > 0.25 ? p.lamplight : p.lantern, turn, 0.85 + 0.15 * noise(i, j));
          h.box(at(a, up + 1.3, out + f * 0.2), [2.1, 0.28, 0.6], j % 2 ? p.flagYellow : p.maroon, turn, 1, p.white);
        }
    for (const e of [-1, 1]) for (let j = 0; j < floors; j++) for (const b of [-0.25, 0.25]) h.box(at(e * (w / 2 + lean * 0.6), ((j + 0.5) * tall * 0.76) / floors, b * d), [0.7, 2, 1.5], p.dark, turn);
    if (gold) {
      // A roof whose corners turn up, and the finial.
      const eave = (m: number, up: number) => [at(-w * m, up, -d * m), at(-w * m, up, d * m), at(w * m, up, d * m), at(w * m, up, -d * m)],
        [a, b, c] = [eave(0.46, tall + 2.5), eave(0.3, tall + 3.6), eave(0.1, tall + 6.4)];
      h.block([...eave(0.3, tall + 0.3), ...eave(0.3, tall + 2.8)], p.maroon);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4,
          mid: P = [(a[i][0] + a[j][0]) / 2, a[i][1] - 0.5, (a[i][2] + a[j][2]) / 2];
        h.tri(a[i], mid, b[i], p.amber);
        h.tri(mid, b[j], b[i], p.flagYellow);
        h.tri(mid, a[j], b[j], p.amber);
        h.quad(b[i], b[j], c[j], c[i], i % 2 ? p.flagYellow : p.amber);
      }
      h.quad(c[0], c[1], c[2], c[3], p.amber);
      h.beam(at(0, tall + 6.3, 0), at(0, tall + 8.6, 0), 0.5, p.amber);
    }
  };
  // Beside the way.
  (
    [
      [27, 676, 0.5, 8, 5], [-28, 690, -0.45, 8.5, 5.5], [28, 706, 0.35, 9, 6.5], [-29, 720, -0.35, 9, 6], [29, 738, 0.3, 9, 7], [-31, 750, -0.25, 10, 7.5],
      [44, 722, 0.4, 9, 6], [-46, 734, -0.4, 9, 6.5], [31, 770, 0.2, 10, 8], [-33, 782, -0.2, 10, 8.5], [47, 756, 0.3, 9.5, 8], [-50, 768, -0.3, 10, 8.5],
    ] as const
  ).forEach(([x, z, turn, w, tall], i) => hall(x, r.ground(x, z + FURTHER), z + FURTHER, [w, tall, w * 0.8], Math.PI + turn, i % 5 === 3 ? p.flagYellow : p.white, p.maroon, false));
  // The great halls behind the court.
  const base = r.ground(0, r.length + 60);
  for (const [x, z, w, tall, lift, wall, gold] of [
    [0, 74, 46, 11, 0, p.white, 0], [-24, 84, 20, 17, 3, p.white, 0], [25, 86, 22, 15, 3, p.white, 0],
    [0, 92, 30, 13, 9, p.maroon, 0], [0, 104, 17, 11, 21, p.maroon, 1], [-24, 98, 13, 6, 19, p.flagYellow, 1], [25, 100, 13, 6, 17, p.white, 1],
    [-45, 92, 17, 11, 1, p.white, 0], [47, 94, 17, 10, 1, p.white, 0],
  ] as const)
    hall(x, base + lift, r.length + z, [w, tall, w > 40 ? 12 : 13], 0, wall, wall === p.maroon ? p.dark : p.maroon, !!gold);
  // The gate of the court, and two great horns laid out on their stands.
  const fires: P[] = [];
  for (const s of [-1, 1]) {
    const x = s * 14.5,
      z = r.length + 36,
      y = r.ground(x, z);
    h.box([x, y + 1, z], [2.4, 2.4, 2.4], p.white, 0, 1, p.maroon);
    h.block([[x - 1.1, y + 2.2, z - 1.1], [x - 1.1, y + 2.2, z + 1.1], [x + 1.1, y + 2.2, z + 1.1], [x + 1.1, y + 2.2, z - 1.1], [x - 0.4, y + 3.6, z - 0.4], [x - 0.4, y + 3.6, z + 0.4], [x + 0.4, y + 3.6, z + 0.4], [x + 0.4, y + 3.6, z - 0.4]], p.white, 0.97);
    fires.push([x, y + 3.5, z]);
    // Tall banners on their poles.
    for (const [k, zz] of [r.length + 12, r.length + 24].entries()) {
      const bx = s * 19.5,
        by = r.ground(bx, zz);
      h.beam([bx, by - 0.5, zz], [bx, by + 12, zz], 0.24, p.timber);
      const colour = [p.flagBlue, p.flagYellow][k];
      h.quad([bx, by + 11.6, zz], [bx, by + 2.4, zz], [bx - s * 1.5, by + 2.4, zz], [bx - s * 1.5, by + 11.6, zz], colour);
      h.box([bx, by + 12.1, zz], [0.5, 0.5, 0.5], p.amber);
    }
  }
  return fires;
}

/** Bar-headed geese: they cross the highest mountains there are. */
function flight(scene: T.Scene, coat: T.Material) {
  const N = 9,
    grey = new T.Color(p.goose),
    white = new T.Color(p.white),
    ink = new T.Color(p.plume),
    bill = new T.Color(p.flagYellow);
  const body = join([
    skin([[-0.5, 0, 0, 0.03, 0.03], [-0.3, 0, 0, 0.16, 0.14], [0.05, 0, 0, 0.21, 0.19], [0.35, 0, 0, 0.13, 0.12], [0.6, 0, 0.03, 0.055, 0.055], [1.0, 0, 0.06, 0.045, 0.05]], (y, _x, up) => (y > 0.5 ? (up > 0 ? ink : white) : up < -0.4 ? white : grey), 8).rotateX(-Math.PI / 2),
    blob(white, [0, 0.08, -1.08], [0.075, 0.08, 0.13], 0, [8, 6]),
    blob(ink, [0, 0.14, -1.03], [0.078, 0.03, 0.03], 0, [8, 6]),
    blob(bill, [0, 0.06, -1.24], [0.035, 0.03, 0.08], 0, [6, 5]),
  ]);
  const wing = (s: number) => blade([[0.1, -0.3, 0.2], [0.7, -0.38, 0.12], [1.25, -0.2, 0.12], [1.6, 0, 0.12]], s, (out) => (out > 0.9 ? ink : grey));
  const meshes = [body, wing(-1), wing(1)].map((g) => {
    const m = new T.InstancedMesh(g, coat, N);
    m.frustumCulled = false;
    scene.add(m);
    return m;
  });
  const o = new T.Object3D();
  o.rotation.order = "YXZ";
  return (r: Descent, t: number) => {
    // They come over from the left as the skier rounds the stupa.
    const u = (r.z - 395) / 190,
      on = u > 0 && u < 1;
    for (let i = 0; i < N; i++) {
      const rank = Math.ceil(i / 2),
        s = i % 2 ? -1 : 1;
      const x = lerp(-62, 66, u) - rank * 3.1,
        z = r.z + 72 + s * rank * 2.6,
        y = ridgeLine(r.z + 72) + 19 - 3 * u + 0.5 * Math.sin(t * 1.5 + i);
      const flap = Math.sin(t * 7 - rank * 0.8) * 0.55;
      meshes.forEach((m, k) => {
        o.position.set(x, y + (k ? 0 : -0.1 * Math.sin(t * 7 - rank * 0.8)), z);
        o.rotation.set(0, -Math.PI / 2, k ? (k === 1 ? -1 : 1) * flap : 0);
        o.scale.setScalar(on ? 1.7 : 0.0001);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      });
    }
    for (const m of meshes) m.instanceMatrix.needsUpdate = true;
  };
}
