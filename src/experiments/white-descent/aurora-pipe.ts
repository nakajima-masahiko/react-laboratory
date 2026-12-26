import type { Course } from "./courses";
import type { Grid } from "./grid";
import { championAt, penguinAt, pipeShare, pipeUp, rabbitAt, ring, surfers, train, type Boarder, type Pipe } from "./festival";

// AURORA PIPE: the sixth hidden course, its first 30 seconds. At night a snow
// festival is on: animals ride a half-pipe from wall to wall, and the skier
// bursts through the middle of them. On the left, past the stalls, there is
// always a quiet and slower way round.
const LENGTH = 660;
const HALF = 62;
const SLOPE = 0.3;
/** The way round: its middle (x). */
export const pipeRound = -42;
const smooth = (v: number) => {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
};
/** Low walls for the rabbits, high ones for the champion. */
export const auroraPipe: Pipe = {
  start: 78,
  end: 562,
  rise: 45,
  tall: (z) => 3.4 + 2.8 * smooth((z - 250) / 130),
};
const span = (from: number, to: number, step: number) =>
  Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
const wall = [7, 9, 11, 12.75, 14.25, 15.4, 16.3, 17, 19, 22, 26, 30, 34];
const rows = span(-100, LENGTH + 300, 10);
const grid: Grid = {
  columns: [...span(-400, -40, 10), ...wall.map((x) => -x).reverse(), -3.5, 0, 3.5, ...wall, ...span(40, 400, 10)],
  rows,
  centres: rows.map(() => 0),
};
const terrain: NonNullable<Course["terrain"]> = (x, z, seed) => {
  const p = (seed % 1000) * 0.013,
    even = 1 - 0.8 * pipeShare(auroraPipe, z);
  return (
    2500 -
    z * SLOPE +
    even * (Math.sin(z * 0.012 + p) * 0.8 + Math.cos(x * 0.016 + z * 0.005 + p) * 1) +
    (Math.max(0, Math.abs(x) - 34) / 60) ** 2 * 9 +
    pipeUp(auroraPipe, x, z)
  );
};

/** Rabbits: where each is as the skier comes level with it. */
export const pipeRabbits: Boarder[] = (
  [
    [150, 5, -1],
    [166, -4, 1],
    [184, 1, 1],
    [200, 9, -1],
    [222, -1, -1],
    [238, 6, 1],
    // Among the penguins' last row and under the champion.
    [436, -7, 1],
    [452, 6, -1],
    [486, -1, 1],
    [500, 8, -1],
  ] as const
).map(([z, x, to]) => rabbitAt(z, x, to));
/** Penguins, each lot at a play of its own. */
export const pipeParades = [
  train(296, 2, 1, 4),
  ring(328, 1, -1, 4),
  [penguinAt(352, 0, 1, "leap"), penguinAt(362, 7, -1, "leap", 17, 74)],
  surfers(384, 1, -1),
  [penguinAt(402, -1, 1, "spin", 17, 72), penguinAt(414, 5, -1, "spin", 15, 86)],
  [...train(526, 1, -1, 3), penguinAt(534, 6, 1, "leap"), penguinAt(542, -1, 1, "spin", 17, 76)],
];
export const pipeChampion = championAt(480);
const boarders = [...pipeRabbits, ...pipeParades.flat(), pipeChampion];

const firs: ReturnType<Course["obstacles"]> = [
  [-24, 30], [26, 26], [-34, 52], [36, 58], [-55, 96], [52, 110], [-56, 170], [54, 210], [-55, 250],
  [52, 300], [-56, 330], [54, 390], [-55, 420], [52, 470], [-56, 505], [54, 560],
].map(([x, z], id) => ({ id, type: "tree" as const, x, z, radius: 0.48, height: 7 }));

/** A way through the gaps: [z, x]. */
export const pipeWay: [number, number][] = [
  [100, -0.1], [110, 0], [120, 0], [130, 0], [140, 0], [150, 0], [160, 0], [170, 1.8], [180, 4.3], [190, 4.3],
  [200, 1.8], [210, 2.6], [220, 5.7], [230, 8.6], [240, 9.8], [250, 8], [260, 7.1], [270, 6.3], [280, 6], [290, 6],
  [300, 6], [310, 6], [320, 6], [330, 6.4], [340, 4], [350, 2.4], [360, 0.4], [370, -0.4], [380, 2], [390, 2.3],
  [400, 1.1], [410, 0], [420, -1.5], [430, -1.7], [440, -1.7], [450, -3.5], [460, -6], [470, -8.5], [480, -10.4], [490, -8.2],
  [500, -6.1], [510, -6], [520, -6], [530, -7.5], [540, -7.7], [550, -6], [560, -6], [570, -6],
];

export const auroraCourse: Course = {
  id: "aurora-pipe",
  name: "AURORA PIPE",
  label: "オーロラパイプ",
  note: "夜の雪まつり。ハーフパイプで遊ぶユキウサギ、ペンギン、ユキヒョウの間を突き抜ける",
  difficulty: "中級",
  secret: true,
  hour: "night",
  coords: "??° N / ??° E",
  length: LENGTH,
  half: HALF,
  terrain,
  grid,
  pipe: auroraPipe,
  comers: boarders,
  obstacles: () => firs,
  cracks: [],
  signs: [
    {
      x: -12,
      z: 66,
      // No board: the way round has nothing to see, so none points to it.
      boards: [],
      hint: "雪まつり会場 · まん中を突き抜けよう",
    },
  ],
  // Both beside the middle, where the two ways part and where they meet.
  gates: [
    { x: -10, z: 58, half: 6 },
    { x: -9, z: 590, half: 7 },
  ],
  medals: [
    ["gold", 32],
    ["silver", 38],
    ["bronze", 48],
  ],
  cap: { tuck: 27, glide: 23 },
  snow: (x) => (Math.abs(x) > 34 ? "powder" : "packed"),
  // Trodden soft by all who stroll past the stalls: the way round is slower.
  // New snow in the pipe holds the skis as well.
  going: (x, z, snow) =>
    x < -30 && z > 130 && z < 520 ? { over: 0, hold: 0.055 } : snow === "powder" ? { over: 0, hold: 0.03 } : null,
  kickers: [],
  foxes: [],
  routes: {
    safe: span(120, 510, 65).map((z) => ({ x: pipeRound, z })),
    fast: pipeWay.map(([z, x]) => ({ x, z })),
    jumps: [],
  },
  sights: [
    { id: "ap-hut", kind: "hut", name: "甘酒の屋台", note: "湯気の向こうでキツネが手をふる", side: -1, z: 210 },
    { id: "ap-snowman", kind: "snowman", name: "雪像コンクール", note: "優勝はペンギンの自画像", side: -1, z: 350 },
    { id: "ap-lookout", kind: "lookout", name: "ユキヒョウの練習台", note: "だれよりも早く来て練習している", side: -1, z: 480 },
  ],
  stats: { km: "0.7", drop: 195, seconds: 30 },
};
