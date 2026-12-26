import type { Course } from "./courses";
import { mate } from "./company";
import type { Grid } from "./grid";
import { smooth } from "./traps";

// FJORD RUN: the third course of the world tour, in Norway, about 30 seconds.
// Down a bare ridge between two arms of the sea, as if one were to dive into
// it: rocks to weave between, a frame hung with drying cod to pass under, and
// over the last jump the harbour with its red cabins, where a whale leaps.
const LENGTH = 760;
const HALF = 42;
const smoothly = (from: number, to: number, z: number) => smooth((z - from) / (to - from));
const hold = (v: number) => Math.max(0, Math.min(1, v));

// The slope down the fall line at z, linear in between.
const slopes = [
  [-100, 0.24],
  [0, 0.36],
  [150, 0.36],
  [320, 0.42],
  [560, 0.42],
  [630, 0.36],
  [700, 0.2],
  [LENGTH, 0.13],
  [LENGTH + 40, 0.03],
  [LENGTH + 400, 0.03],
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
/** Where the land ends below the finish (z), and how high the quay is there. */
export const QUAY = LENGTH + 74;
const HIGH = 3.2;
/** Height of the snow on the middle line; the sea lies at 0. */
export const fjordLine = (z: number) => HIGH + drop(QUAY) - drop(z);

export const fjordJump = 590;
/** The frame of drying fish across the way. */
export const RACK = { from: 418, to: 446, half: 7.5 };
/** How wide the ridge is on each side before it falls to the sea. */
const shore = (z: number) => 33 + 34 * smoothly(610, 700, z);
const terrain: NonNullable<Course["terrain"]> = (x, z, seed) => {
  const p = (seed % 1000) * 0.013,
    far = Math.abs(x),
    edge = shore(z) + 5 * Math.sin(z * 0.043 + (x > 0 ? 2 : 0)) * (1 - smoothly(600, 660, z)),
    rough = 0.2 + 0.8 * smooth((far - 24) / 12);
  const y =
    fjordLine(z) +
    (z === fjordJump ? 2 * hold((16 - far) / 5) : 0) +
    rough * (1 - smoothly(640, 700, z)) * (Math.sin(z * 0.021 + p) * 0.8 + Math.cos(x * 0.03 + z * 0.011 + p) * 1.1);
  // Cliffs first, then long flanks down into the water.
  const out = Math.max(0, far - edge),
    fall = 1.7 * Math.min(out, 16) + 0.85 * Math.max(0, out - 16),
    end = Math.max(0, z - QUAY) * 3;
  return Math.max(-9, y - fall - end);
};
const span = (from: number, to: number, by = 10) => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => from + i * by);
const rows = [...span(-100, QUAY - 4), QUAY, QUAY + 4, ...span(QUAY + 16, LENGTH + 300)];
const grid: Grid = { columns: [...span(-400, -120, 20), ...span(-110, -60), ...span(-54, -30, 6), -20, -10, 0, 10, 20, ...span(30, 54, 6), ...span(60, 110), ...span(120, 400, 20)], rows, centres: rows.map(() => 0) };

/** How far to each side one can ski: the ropes along the cliffs. */
export const fjordLane = (z: number): [number, number] => {
  const half = 24 - (24 - RACK.half) * smoothly(372, 412, z) * (1 - smoothly(446, 482, z)) - 7 * smoothly(650, 700, z);
  return [-half, half];
};

const crags = (
  [
    [0, 142, 2, 3], [-1, 205, 2.1, 3.3], [1, 268, 2, 3], [0, 330, 2.2, 3.4],
    [-17, 60, 1.8, 2.4], [18, 88, 2, 2.8], [-19, 112, 1.6, 2], [18, 160, 1.7, 2.2], [-18, 178, 2, 2.8], [19, 228, 1.8, 2.6],
    [-18, 250, 1.6, 2.2], [18, 296, 2, 3], [-19, 318, 1.8, 2.4], [-18, 372, 1.7, 2.3], [18, 366, 1.9, 2.7],
    [-19, 500, 1.8, 2.5], [19, 522, 2, 2.8], [0, 526, 1.9, 2.8],
  ] as const
).map(([x, z, radius, height], id) => ({ id, type: "rock" as const, x, z, radius, height }));

export const fjordRun: Course = {
  id: "fjord-run",
  name: "FJORD RUN",
  label: "海へ下るフィヨルド",
  note: "両側に青い海を見て、尾根を海へ飛び込むように下り、赤い漁師小屋の港へ",
  difficulty: "中級",
  coords: "68° N / 13° E",
  length: LENGTH,
  half: HALF,
  terrain,
  grid,
  cliff: () => "rock",
  lane: fjordLane,
  world: true,
  fjord: true,
  treeless: () => true,
  company: [
    mate("eagle", 17, [
      [14, 2], [50, 0], [80, 6], [110, 2], [140, -7.5], [172, -1], [205, 7.5], [236, 1], [268, -7], [299, -1], [330, 8], [370, 3],
      [410, 0], [455, 0], [490, -5], [526, -7.5], [560, -3], [600, 2], [660, 3], [710, 0], [LENGTH + 22, 4],
    ]),
  ],
  obstacles: () => crags,
  cracks: [],
  gates: [
    { x: 7, z: 80, half: 5 },
    { x: -7.5, z: 142, half: 5 },
    { x: 7.5, z: 205, half: 5 },
    { x: -7.5, z: 268, half: 5 },
    { x: 8, z: 330, half: 5 },
    { x: 0, z: 432, half: 7 },
    { x: -7.5, z: 526, half: 5 },
    { x: 0, z: 684, half: 8 },
  ],
  medals: [
    ["gold", 35],
    ["silver", 41],
    ["bronze", 52],
  ],
  cap: { tuck: 28, glide: 24 },
  snow: () => "packed",
  kickers: [fjordJump],
  kickerHalf: 13,
  foxes: [],
  routes: {
    // Beside the jump.
    safe: [
      { x: -20, z: 580 },
      { x: -20, z: 598 },
    ],
    fast: [],
    jumps: [],
  },
  sights: [],
  stats: { km: "0.8", drop: 260, seconds: 33 },
};

/** How far a leap of the whale has come, 0..1, for a skier at z; it leaps
 *  as they come over the jump, and again close by on the last straight. */
export const whaleAt = (z: number) => hold(z < 655 ? (z - fjordJump + 14) / 68 : (z - 688) / 74);
