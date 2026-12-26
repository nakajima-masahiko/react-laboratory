import type { Course } from "./courses";
import { mate, swing } from "./company";
import type { Grid } from "./grid";
import { besideAt, championAt, penguinAt, pipeShare, pipeUp, rabbitAt, ring, surfers, train, type Boarder, type Pipe } from "./festival";

// AURORA PIPE: the sixth hidden course, 1.5 km. At night a snow festival is
// on: through a wood hung with lanterns to a half-pipe that hares and penguins
// ride from wall to wall, over an open square into a deeper one where the
// champion flies overhead, then everyone rides along, over the last big jump
// to the finish. The skier bursts through the middle of them; on the left,
// past the stalls, there is always a quiet and slower way round.
const LENGTH = 1500;
const HALF = 62;
const SLOPE = 0.3;
/** The way round: its middle (x). */
export const pipeRound = -42;
/** The last big jump, and how high it throws (m). */
export const auroraJump = 1300;
const KICK = 2.2;
const smooth = (v: number) => {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
};
/** Low walls for the rabbits, high ones for the champion. */
export const auroraPipe: Pipe = {
  start: 205,
  end: 1200,
  rise: 45,
  tall: (z) => 3.4 + 2.8 * smooth((z - 780) / 130),
  gap: { from: 590, to: 760 },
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
    // Past the finish it levels out, where everyone meets.
    Math.min(z, LENGTH + 10) * SLOPE -
    Math.max(0, z - LENGTH - 10) * 0.05 -
    // Steeper where the last jump lands.
    7 * smooth((z - auroraJump) / 110) +
    (z === auroraJump ? KICK * Math.max(0, Math.min(1, (14 - Math.abs(x)) / 5)) : 0) +
    even * (Math.sin(z * 0.012 + p) * 0.8 + Math.cos(x * 0.016 + z * 0.005 + p) * 1) +
    (Math.max(0, Math.abs(x) - 34) / 60) ** 2 * 9 +
    pipeUp(auroraPipe, x, z)
  );
};

/** Rabbits: where each is as the skier comes level with it. */
export const pipeRabbits: Boarder[] = (
  [
    [292, 5, -1],
    [310, -4, 1],
    [330, 1, 1],
    [346, 9, -1],
    [368, -1, -1],
    [386, 6, 1],
    [408, -6, 1],
    [424, 2, -1],
    // Under the champion.
    [930, -7, 1],
    [952, 5, -1],
    [984, -1, 1],
    [1006, 8, -1],
    [1040, 2, 1],
    [1062, -6, -1],
    [1110, 1, -1],
    [1130, -8, 1],
  ] as const
).map(([z, x, to]) => rabbitAt(z, x, to));
/** Penguins, each lot at a play of its own. */
export const pipeParades = [
  train(462, 2, 1, 4),
  ring(498, 1, -1, 4),
  [penguinAt(526, 0, 1, "leap"), penguinAt(538, 7, -1, "leap", 17, 74)],
  surfers(566, 1, -1),
  [penguinAt(806, -1, 1, "spin", 17, 72), penguinAt(820, 5, -1, "spin", 15, 86)],
  [...train(850, 1, -1, 3), penguinAt(868, 6, 1, "leap"), ...surfers(890, -3, 1)],
];
export const pipeChampion = championAt(1085, 260);
/** Everyone, down the last slope to the finish. */
export const pipeFriends = [
  besideAt("rabbit", 1398, -8.5, 0.2),
  besideAt("penguin", 1408, 8.5, 0.8, "leap"),
  besideAt("leopard", 1432, 10.5, 0.5),
  besideAt("penguin", 1440, -11, 0.1, "spin"),
  besideAt("rabbit", 1462, 8, 0.9),
  besideAt("penguin", 1470, -7.5, 0.4, "train"),
];
const boarders = [...pipeRabbits, ...pipeParades.flat(), pipeChampion, ...pipeFriends];

// The wood stands close on both sides at the top; past it a few firs far out.
const firs: ReturnType<Course["obstacles"]> = [
  ...span(16, 186, 10).flatMap((z, i) => [
    [-16.5 - 2.5 * ((i * 2) % 3), z],
    [16.5 + 2.5 * ((i * 2 + 1) % 3), z + 5],
    [-27 - 4 * (i % 3), z + 6],
    [27 + 4 * ((i + 1) % 3), z + 1],
  ]),
  ...span(230, 1190, 48).map((z, i) => [i % 2 ? -56 : 53, z]),
  ...span(1220, 1470, 28).flatMap((z, i) => [[-38 - 6 * (i % 3), z], [37 + 6 * ((i + 1) % 3), z + 12]]),
]
  // The way round leaves the wood on the left.
  .filter(([x, z]) => z < 146 || z > 200 || x > 0)
  .map(([x, z], id) => ({ id, type: "tree" as const, x, z, radius: 0.48, height: 7 }));

/** A way through the gaps: [z, x]. */
export const pipeWay: [number, number][] = [
  [220, -2.7], [230, -2.7], [240, -2.7], [250, -2.7], [260, -2.7], [270, -2.7], [280, -2.7], [290, -2.7], [300, -2], [310, 0.5],
  [320, 2.3], [330, 4.3], [340, 2.3], [350, -0.2], [360, 0], [370, 0.9], [380, -1.3], [390, -0.1], [400, 2], [410, 4.5],
  [420, 6.9], [430, 6], [440, 6], [450, 6], [460, 6], [470, 6], [480, 6], [490, 6], [500, 6.4], [510, 4],
  [520, 2.5], [530, 1.3], [540, -0.1], [550, -1.7], [560, -4.2], [570, -6.7], [580, -6], [590, -6], [600, -6], [610, -6],
  [620, -6], [630, -6], [640, -6], [650, -6.6], [660, -7], [670, -7], [680, -7], [690, -7], [700, -6.6], [710, -6],
  [720, -6], [730, -6], [740, -6], [750, -6], [760, -6], [770, -6], [780, -6], [790, -6.5], [800, -8.6], [810, -6.5],
  [820, -6], [830, -6], [840, -6], [850, -6], [860, -5.2], [870, -2.7], [880, -0.6], [890, -0.5], [900, -0.5], [910, -0.5],
  [920, -0.5], [930, -0.5], [940, -0.5], [950, -1.2], [960, -2], [970, 0.3], [980, 2.8], [990, 3.5], [1000, 1], [1010, 0],
  [1020, 1.8], [1030, 4.3], [1040, 6.7], [1050, 6], [1060, 6], [1070, 6], [1080, 6], [1090, 6], [1100, 6], [1110, 5.7],
  [1120, 3.3], [1130, 0.8], [1140, 0], [1150, 0], [1160, 0], [1170, 0], [1180, 0], [1190, 0],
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
  // A penguin late for the festival, and some that slide about by the stalls.
  company: [
    mate("penguin", 14, [[27, 1], [56, -5], [108, 5], [150, -8], [184, -12]]),
    ...[0, 1].map((i) => mate("penguin", 13 + 4 * i, swing(() => pipeRound, 262 + 5 * i, 556 + 5 * i, 2.6, 2.2 * i))),
    ...[0, 1].map((i) => mate("penguin", 13 + 4 * i, swing(() => pipeRound, 786 + 5 * i, 1140 + 5 * i, 2.6, 1 + 2.2 * i))),
  ],
  obstacles: () => firs,
  cracks: [],
  signs: [
    {
      x: -12,
      z: 186,
      // No board: the way round has nothing to see, so none points to it.
      boards: [],
      hint: "雪まつり会場 · まん中を突き抜けよう",
    },
  ],
  // Through the wood from side to side; then where the two ways part and meet.
  gates: [
    { x: -6, z: 54, half: 6 },
    { x: 5, z: 108, half: 6 },
    { x: -13, z: 164, half: 6 },
    { x: -13, z: 675, half: 8 },
    { x: -9, z: 1232, half: 7 },
    { x: 4, z: 1425, half: 7 },
  ],
  medals: [
    ["gold", 68],
    ["silver", 82],
    ["bronze", 100],
  ],
  cap: { tuck: 27, glide: 23 },
  snow: (x) => (Math.abs(x) > 34 ? "powder" : "packed"),
  // Trodden soft by all who stroll past the stalls: the way round is slower.
  // New snow in the pipe holds the skis as well.
  going: (x, z, snow) =>
    x < -30 && z > 250 && z < 1160 ? { over: 0, hold: 0.055 } : snow === "powder" ? { over: 0, hold: 0.03 } : null,
  kickers: [auroraJump],
  kickerHalf: 14,
  foxes: [],
  routes: {
    safe: [
      { x: -31, z: 212 },
      ...[...span(250, 580, 55), ...span(765, 1150, 55)].map((z) => ({ x: pipeRound, z })),
      // Round the jump.
      { x: -21, z: auroraJump - 12 },
      { x: -21, z: auroraJump + 12 },
      { x: 0, z: auroraJump + 72 },
    ],
    fast: [...pipeWay.map(([z, x]) => ({ x, z })), { x: 0, z: auroraJump + 20 }],
    jumps: [],
  },
  sights: [
    { id: "ap-hut", kind: "hut", name: "甘酒の屋台", note: "湯気の向こうでキツネが手をふる", side: -1, z: 340 },
    { id: "ap-snowman", kind: "snowman", name: "雪像コンクール", note: "優勝はペンギンの自画像", side: -1, z: 640 },
    { id: "ap-lookout", kind: "lookout", name: "ユキヒョウの練習台", note: "だれよりも早く来て練習している", side: -1, z: 1000 },
  ],
  stats: { km: "1.5", drop: 457, seconds: 70 },
};
