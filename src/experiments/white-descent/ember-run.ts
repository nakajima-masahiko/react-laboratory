import type { Course } from "./courses";
import { mate } from "./company";
import type { Grid } from "./grid";
import { smooth } from "./traps";

// EMBER RUN: the fifth course of the world tour, in Iceland, about 30 seconds.
// Fire and ice: down beside a river of lava and over it on a bridge of snow,
// between geysers that go up one after the other, through a gorge of basalt
// columns past a waterfall, and over a jump to the horses by the black beach.
const LENGTH = 780;
const HALF = 42;
const smoothly = (from: number, to: number, z: number) => smooth((z - from) / (to - from));
const hold = (v: number) => Math.max(0, Math.min(1, v));

// The slope down the fall line at z, linear in between.
const slopes = [
  [-100, 0.24],
  [0, 0.35],
  [240, 0.33],
  [330, 0.29],
  [470, 0.31],
  [500, 0.36],
  [650, 0.36],
  [710, 0.22],
  [LENGTH, 0.13],
  [LENGTH + 40, 0.05],
  [LENGTH + 400, 0.05],
];
const drop = (z: number) => {
  let y = 0;
  for (let i = 0; i + 1 < slopes.length; i++) {
    const [a, s] = slopes[i],
      [b, t] = slopes[i + 1],
      to = Math.min(z, b);
    if (to <= a) break;
    y += s * (to - a) + ((t - s) / (b - a)) * ((to - a) ** 2 / 2);
  }
  return y;
};
/** Where the beach meets the sea (z); the sea lies at 0. */
export const SHORE = LENGTH + 130;
/** Height of the snow on the middle line. */
export const emberLine = (z: number) => drop(SHORE) - drop(z);

/** The river of lava, down the hill: [x, z]. Between its two parts it runs
 *  under the bridge of snow; it ends in a lake of fire. */
export const lava: [number, number][][] = [
  [[-21, 24], [-18.5, 60], [-20.5, 105], [-18, 150], [-20, 200], [-17.5, 236], [-14, 262], [-11.5, 274]],
  [[11.5, 284], [15, 296], [24, 312], [36, 334], [44, 362], [46, 384]],
];
export const LAKE = { x: 47, z: 392, r: 13 };
/** How far (x, z) is from the middle of the lava. */
const toLava = (x: number, z: number) => {
  let near = Math.max(0, Math.hypot(x - LAKE.x, z - LAKE.z) - LAKE.r + 4);
  if (z > 420) return near;
  for (const part of lava)
    for (let i = 0; i + 1 < part.length; i++) {
      const [ax, az] = part[i],
        [bx, bz] = part[i + 1],
        u = hold(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2));
      near = Math.min(near, Math.hypot(x - ax - u * (bx - ax), z - az - u * (bz - az)));
    }
  return near;
};

/** The gorge of basalt columns, and where the waterfall comes over its edge. */
export const GORGE = { from: 498, to: 628, half: 9.5, fall: 566 };
/** Where the middle of the gorge runs. */
export const gorgeX = (z: number) => 6 * Math.sin(((z - GORGE.from) * 2 * Math.PI) / (GORGE.to - GORGE.from)) * smoothly(GORGE.from - 20, GORGE.from + 20, z) * (1 - smoothly(GORGE.to - 20, GORGE.to + 10, z));
const inGorge = (z: number) => smoothly(GORGE.from - 6, GORGE.from + 12, z) * (1 - smoothly(GORGE.to - 12, GORGE.to + 4, z));

export const emberJump = 646;
const terrain: NonNullable<Course["terrain"]> = (x, z, seed) => {
  const p = (seed % 1000) * 0.013,
    far = Math.abs(x),
    wall = Math.abs(x - gorgeX(z)),
    rough = 0.1 + 0.9 * smooth((far - 26) / 16);
  let y =
    emberLine(z) +
    (z === emberJump ? 2 * hold((12 - far) / 4) : 0) +
    rough * (1 - smoothly(LENGTH + 40, LENGTH + 90, z)) * (Math.sin(z * 0.021 + p) * 0.8 + Math.cos(x * 0.03 + z * 0.011 + p) * 1.2) +
    Math.min(26, (Math.max(0, far - 30) / 60) ** 2 * 9) * (1 - smoothly(640, 780, z));
  if (z < 420 && far > 7) y -= 2.4 * (1 - smooth((toLava(x, z) - 3) / 3.2));
  // The land on both sides of the gorge.
  y += 12 * inGorge(z) * smooth((wall - GORGE.half - 1.6) / 1.6) * (1 - smooth((wall - 40) / 40));
  return Math.max(-9, y - Math.max(0, z - SHORE) * 0.3);
};
const span = (from: number, to: number, by = 10) => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => from + i * by);
const rows = [...span(-100, 480), ...span(485, 635, 5), emberJump, emberJump + 1, ...span(655, LENGTH + 325)];
const grid: Grid = { columns: [...span(-300, -60, 20), ...span(-51, -15, 3), -12.7, -11.1, -9, -5, 0, 5, 9, 11.1, 12.7, ...span(15, 51, 3), ...span(60, 300, 20)], rows, centres: rows.map(gorgeX) };

/** How far to each side one can ski. */
export const emberLane = (z: number): [number, number] => {
  const gorge = smoothly(468, 500, z) * (1 - smoothly(626, 652, z)),
    bridge = smoothly(236, 260, z) * (1 - smoothly(292, 312, z)),
    end = smoothly(690, 730, z),
    half = 13.5 - 5 * gorge - 4 * bridge - 2 * end;
  return [gorgeX(z) - half, gorgeX(z) + half];
};
/** The geysers: they go up as the skier comes near. */
export const geysers = [
  { x: -17.5, z: 352, high: 17 },
  { x: 17.5, z: 386, high: 21 },
  { x: -18, z: 420, high: 19 },
  { x: 18, z: 452, high: 24 },
];
/** How far one has got, 0..1, for a skier at z. */
export const geyserAt = (g: { z: number }, z: number) => hold((z - g.z + 78) / 84);

const crags = (
  [
    [0, 92, 1.8, 3.2], [-1, 146, 1.9, 3.4], [1, 200, 1.9, 3.2], [0, 346, 2, 3.4], [0, 398, 1.9, 3.4], [0, 450, 2, 3.4],
  ] as const
).map(([x, z, radius, height], id) => ({ id, type: "rock" as const, x, z, radius, height }));

export const emberRun: Course = {
  id: "ember-run",
  name: "EMBER RUN",
  label: "火と氷の谷",
  note: "溶岩の川のとなりを滑り、間欠泉の間を抜け、柱状の岩の谷から黒い浜の馬たちのもとへ",
  difficulty: "中級",
  coords: "64° N / 19° W",
  length: LENGTH,
  half: HALF,
  terrain,
  grid,
  cliff: () => "rock",
  lane: emberLane,
  world: true,
  ember: true,
  treeless: () => true,
  company: [
    mate("horse", 15, [
      [14, -1.5], [50, 2], [92, 7], [120, 0], [146, -7], [174, 0], [200, 7], [232, 2], [272, 0], [310, -2], [346, -6.5], [372, 0], [398, 6.5], [424, 0], [450, -6.5], [480, -2],
      ...Array.from({ length: 10 }, (_, i): [number, number] => [502 + i * 14, gorgeX(502 + i * 14) + 2]),
      [650, 3], [690, -3], [740, 2], [LENGTH + 24, -4],
    ]),
  ],
  obstacles: () => crags,
  cracks: [],
  gates: [
    { x: 6, z: 92, half: 4 },
    { x: -6.5, z: 146, half: 4 },
    { x: 6.5, z: 200, half: 4 },
    { x: 0, z: 278, half: 6 },
    { x: -6, z: 346, half: 4 },
    { x: 6, z: 398, half: 4 },
    { x: -6, z: 450, half: 4 },
    { x: gorgeX(GORGE.fall), z: GORGE.fall, half: 6 },
    { x: 0, z: 708, half: 8 },
  ],
  medals: [
    ["gold", 36],
    ["silver", 42],
    ["bronze", 53],
  ],
  cap: { tuck: 27, glide: 23 },
  snow: () => "packed",
  kickers: [emberJump],
  kickerHalf: 9,
  foxes: [],
  routes: { safe: [], fast: [], jumps: [] },
  sights: [],
  stats: { km: "0.8", drop: 230, seconds: 34 },
};
