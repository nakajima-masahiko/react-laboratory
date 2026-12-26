import type { Course } from "./courses";
import { mate } from "./company";
import type { Grid } from "./grid";
import { smooth } from "./traps";

// PRAYER RIDGE: the fourth course of the world tour, in the Himalayas, about
// 30 seconds. A crest that winds high over a sea of clouds, from one line of
// prayer flags to the next: past yaks that climb the other way, on the left of
// a white stupa, as one ought to, and over a jump down to the monastery.
const LENGTH = 780;
const HALF = 42;
const smoothly = (from: number, to: number, z: number) => smooth((z - from) / (to - from));
const hold = (v: number) => Math.max(0, Math.min(1, v));

// The slope down the fall line at z, linear in between.
const slopes = [
  [-100, 0.24],
  [0, 0.35],
  [220, 0.34],
  [420, 0.36],
  [600, 0.38],
  [660, 0.32],
  [730, 0.2],
  [LENGTH, 0.13],
  [LENGTH + 40, 0.02],
  [LENGTH + 400, 0.02],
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
/** Height of the snow on the crest; the clouds lie about 0. */
export const ridgeLine = (z: number) => 62 + drop(LENGTH) - drop(z);
/** Where the crest runs. */
export const ridgeX = (z: number) => 19 * Math.sin(((z - 60) * 2 * Math.PI) / 290) * smoothly(50, 150, z) * (1 - smoothly(500, 640, z));
/** The way it heads there (rad). */
export const ridgeTurn = (z: number) => Math.atan2(ridgeX(z + 0.5) - ridgeX(z - 0.5), 1);

export const ridgeJump = 612;
/** The stupa stands on the crest here; one passes on its left. */
export const STUPA = { z: 372, off: 9 };
/** The yaks climb on this side of the rope, and meet the skier about here. */
export const CARAVAN = { z: 176, off: -10.6 };

/** How wide the crest is on each side before it falls to the clouds. */
const crest = (z: number) => 17 + 5 * smoothly(330, 360, z) * (1 - smoothly(384, 414, z)) + 46 * smoothly(630, 730, z);
const terrain: NonNullable<Course["terrain"]> = (x, z, seed) => {
  const p = (seed % 1000) * 0.013,
    side = x - ridgeX(z),
    far = Math.abs(side),
    edge = crest(z) + 3 * Math.sin(z * 0.06 + (side > 0 ? 2 : 0)) * (1 - smoothly(620, 680, z)),
    rough = 0.1 + 0.9 * smooth((far - 13) / 8),
    out = Math.max(0, far - edge);
  return Math.max(
    -30,
    ridgeLine(z) +
      (z === ridgeJump ? 2 * hold((9 - far) / 3) : 0) +
      rough * (1 - smoothly(660, 720, z)) * (Math.sin(z * 0.023 + p) * 0.5 + Math.cos(x * 0.05 + z * 0.013 + p) * 0.8) -
      1.75 * Math.min(out, 18) -
      0.95 * Math.max(0, out - 18) -
      Math.max(0, z - LENGTH - 150) * 1.2,
  );
};
const span = (from: number, to: number, by = 10) => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => from + i * by);
const rows = [...span(-100, 600), ridgeJump, ridgeJump + 1, ...span(620, LENGTH + 300)];
const grid: Grid = { columns: [...span(-420, -100, 20), ...span(-90, -40), -32, -27, -22, -18, -14, -9, -4, 0, 4, 9, 14, 18, 22, 27, 32, ...span(40, 90), ...span(100, 420, 20)], rows, centres: rows.map(ridgeX) };

/** How far to each side one can ski: the ropes along the crest. */
export const ridgeLane = (z: number): [number, number] => {
  const past = smoothly(338, 362, z) * (1 - smoothly(382, 406, z)),
    yaks = smoothly(96, 124, z) * (1 - smoothly(226, 254, z)),
    wide = 4 * smoothly(640, 700, z);
  return [ridgeX(z) - 13 - wide + 5 * yaks, ridgeX(z) + 13 + wide - 9.4 * past];
};

const on = (z: number, side: number) => ({ x: ridgeX(z) + side, z });
// Mounds of carved stones, each with a way round on both sides.
const stones = (
  [
    [92, 0, 1.7, 2.3], [262, 0.5, 1.9, 2.6], [312, -1, 1.8, 2.4], [452, 0, 2, 2.8], [506, 1, 1.9, 2.6],
    [292, 16, 1.4, 1.8], [428, -16, 1.5, 2], [480, 16, 1.5, 2], [548, -16, 1.6, 2.2],
  ] as const
).map(([z, side, radius, height], id) => ({ id, type: "rock" as const, ...on(z, side), radius, height }));

const gates: [number, number, number][] = [
  [92, 6, 4], [176, 0, 5], [262, 6, 4], [312, -6, 4], [STUPA.z, -4.5, 6], [452, -6, 4], [506, 6, 4], [706, 0, 8],
];

export const prayerRidge: Course = {
  id: "prayer-ridge",
  name: "PRAYER RIDGE",
  label: "雲の上の祈りの尾根",
  note: "五色の旗がはためく雲の上の尾根を、ヤクとすれ違い、仏塔をまわって僧院へ",
  difficulty: "中級",
  coords: "28° N / 87° E",
  length: LENGTH,
  half: HALF,
  terrain,
  grid,
  cliff: () => "rock",
  lane: ridgeLane,
  world: true,
  himal: true,
  treeless: () => true,
  company: [
    {
      ...mate("yak", 13, [
        ...([[14, 1.5], [50, -2], [92, 6.5], [130, 3], [176, 1], [220, 3], [262, 6.5], [288, 0], [312, -6.5], [342, -5], [372, -4.5], [410, -4], [452, -6.5], [480, 0], [506, 6.5], [540, 3], [580, 2]] as const).map(([z, side]): [number, number] => [z, ridgeX(z) + side]),
        [630, 3], [680, -3], [740, 2], [LENGTH + 20, 4],
      ]),
      size: 0.95,
    },
  ],
  obstacles: () => stones,
  cracks: [],
  gates: gates.map(([z, side, half]) => ({ ...on(z, side), half })),
  medals: [
    ["gold", 36],
    ["silver", 42],
    ["bronze", 53],
  ],
  cap: { tuck: 27, glide: 23 },
  snow: () => "packed",
  kickers: [ridgeJump],
  kickerHalf: 7,
  foxes: [],
  routes: {
    // Beside the jump.
    safe: [on(600, -10.5), on(620, -10.5)],
    fast: [],
    jumps: [],
  },
  sights: [],
  stats: { km: "0.8", drop: 250, seconds: 34 },
};
