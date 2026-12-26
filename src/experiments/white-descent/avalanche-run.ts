import type { Course } from "./courses";
import { hareTo, rollerTo, type Comer, type Roller, type Serow, type Slide } from "./comers";
import { mate, swing } from "./company";
import type { Grid } from "./grid";
import { smooth } from "./traps";

// AVALANCHE RUN: the fifth hidden course. Everything comes from ahead and can
// be seen in time: snowballs that roll down from the side and grow bigger all
// the way down, avalanches that close half of the run, golden eagles that fly
// up it, and at the end a leap over a gorge into which the greatest ball of
// all has just fallen. On the left, behind a ridge that stops the snow, there
// is always a wide and slower way round.
const LENGTH = 1270;
const HALF = 62;
/** The way round: its middle (x). */
export const runRound = -40;
/** The ridge between the two ways: its crest, and where the snow stops. */
export const runRidge = -25;
const STOP = -18;

/** The gorge, right of bank only. */
export const runGorge = { start: 1050, end: 1082, bank: -21 };
const DEEP = 42;
const SAFE = 0.02;
const { start: LIP, end: FAR, bank: BANK } = runGorge;
/** Where a press of the jump is kept for the lip. */
export const runLeap = { from: LIP - 45, z: LIP, left: BANK };

// The slope down the fall line at z, linear in between. It is steep before
// the lip, and past the gorge it falls away as a skier in the air does.
const slopes = [
  [-100, 0.3],
  [0, 0.34],
  [60, 0.33],
  [340, 0.27],
  [380, 0.26],
  [620, 0.26],
  [LIP - 130, 0.36],
  [LIP - 90, 0.42],
  [LIP - 22, 0.42],
  [LIP - 12, 0.1],
  [LIP, 0.1],
  [FAR, 0.43],
  [FAR + 10, 0.48],
  [FAR + 60, 0.48],
  [FAR + 110, 0.3],
  [LENGTH + 300, 0.3],
];
/** Metres dropped from z = -100 to z. */
export const runDrop = (z: number) => {
  let sum = 0;
  for (let i = 0; i + 1 < slopes.length; i++) {
    const [a, s] = slopes[i],
      [b, t] = slopes[i + 1],
      to = Math.min(z, b);
    if (to <= a) break;
    sum += s * (to - a) + ((t - s) / (b - a)) * ((to - a) ** 2 / 2);
  }
  return sum;
};
const span = (from: number, to: number, step: number) =>
  Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
const EDGE = 1.5;
const rows = [
  ...new Set([
    ...span(-100, LENGTH + 300, 10),
    ...span(LIP - 30, FAR + 40, 5).filter((z) => z < FAR - 5 || z > FAR + 5),
    LIP + EDGE,
    FAR - EDGE,
    FAR,
  ]),
].sort((a, b) => a - b);
const grid: Grid = {
  columns: [...span(-400, -40, 10), -34, -29, runRidge, BANK, BANK + EDGE, -12, ...span(-6, 24, 6), ...span(30, 400, 10)],
  rows,
  centres: rows.map(() => 0),
};
/** The stretches of the ridge; between them the two ways meet. */
export const runRidges = [
  [105, 325],
  [385, 625],
  [690, 935],
];
const ridge = (z: number) =>
  Math.max(0, ...runRidges.map(([a, b]) => smooth((z - a) / 25) * smooth((b - z) / 25)));
const snowline: NonNullable<Course["terrain"]> = (x, z, seed) => {
  const p = (seed % 1000) * 0.013;
  // Level from side to side where one takes off, flies and lands.
  const calm = smooth((z - LIP + 100) / 70) * smooth((FAR + 110 - z) / 40),
    bank = 1 - smooth((z - LIP + 150) / 120) * smooth((FAR + 170 - z) / 90);
  return (
    2700 -
    runDrop(z) +
    (1 - calm) * (Math.sin(z * 0.012 + p) * 0.8 + Math.cos(x * 0.016 + z * 0.005 + p) * 1.2) +
    (Math.abs(x) / 80) ** 2 * 9 * (1 - calm) +
    // The slope on the right, down which the snow comes.
    bank * 0.42 * Math.min(45, Math.max(0, x - 24)) +
    3 * ridge(z) * Math.max(0, 1 - Math.abs(x - runRidge) / 7)
  );
};
const terrain: NonNullable<Course["terrain"]> = (x, z, seed) =>
  snowline(x, z, seed) -
  (z > LIP && z < FAR ? (DEEP + 2.5 * Math.sin(x * 0.11 + z * 0.23)) * smooth((x - BANK) / EDGE) : 0);

// From the slope on the right, down to the ridge; or off the ridge, away to
// the foot of that slope.
const right = (x: number, z: number, r: number) => rollerTo({ x, z, r, start: 50, stop: STOP + r * 0.6, lead: 95 });
const left = (x: number, z: number, r: number) => rollerTo({ x, z, r, start: runRidge + 1, stop: 36, lead: 72 });
/** The snowballs, small ones first. The last one falls into the gorge. */
export const runBalls: Roller[] = [
  right(3, 150, 1.9),
  right(-7, 198, 2.2),
  left(5, 244, 1.9),
  right(9, 292, 2.4),
  right(-9, 298, 2.4),
  right(-5, 722, 3.4),
  right(6, 768, 3.8),
  left(-4, 804, 3),
  right(7, 900, 4.2),
  right(-11, 908, 3.6),
  rollerTo({ x: 13, z: LIP - 2, r: 6, start: 50, stop: 6, lead: 128, skew: 0.75, end: "fall" }),
].map((b) => (b.end === "fall" ? { ...b, by: LIP - 38, to: { x: 6, z: LIP + 8 } } : b));

const slide = (side: -1 | 1, x: number, z: number, half: number): Slide => ({
  kind: "slide",
  side,
  start: side > 0 ? 58 : BANK,
  x,
  z,
  half,
  at: z - half - 105,
  by: z - half - 16,
});
/** The avalanches: right, left, right. */
export const runSlides = [slide(1, -1.5, 420, 13), slide(-1, 2.5, 500, 12), slide(1, -1.5, 594, 14)];

/** The eagles: low ones to go round, high ones not to jump into. */
export const runEagles = (
  [
    [0, 342, 1.2],
    [6, 460, 1.2],
    [-1, 540, 1.3],
    [-8, 664, 1.2],
    [4, 672, 1.2],
    // Over the crack: jump it beside the bird.
    [5, 860, 2.7],
    [-1, 962, 1.2],
    // Past the gorge, where one comes down.
    [3, FAR + 6, 4.6],
    [-3, 1196, 1.2],
  ] as const
).map(([x, z, up]) => ({ kind: "eagle" as const, x, z, up, at: z - 130 }));
/** The one crack: every ball and the run-up aside, the only press. */
export const runCrack = { start: 852, end: 855, left: STOP, right: 30 };

// One serow by the way of each ball from the right, but where two come together.
export const runSerows: Serow[] = runBalls
  .filter((b) => b.from.x > 40 && b.meet.x !== 9 && b.meet.x !== 7)
  .map((b) => ({ kind: "serow", x: b.from.x - 14, z: b.from.z + 7, at: b.at - 14 }));
/** The mountain hares: each bounds across in a quiet stretch, clear of the
 *  balls and of the run-up to the leap. */
export const runHares = [
  hareTo({ x: -5, z: 112, start: 32, stop: -20, lead: 84 }),
  hareTo({ x: 5, z: 636, start: -20, stop: 32, lead: 84 }),
  hareTo({ x: 8, z: 1234, start: -30, stop: 32, lead: 84 }),
];
const comers: Comer[] = [...runBalls, ...runSlides, ...runEagles, ...runSerows, ...runHares];

const firs: ReturnType<Course["obstacles"]> = [
  [44, 40], [-54, 60], [52, 84], [-56, 150], [-54, 260], [48, 340], [-55, 360],
  [50, 640], [40, 655], [-55, 470], [-56, 600], [-54, 760], [-56, 880], [46, 960],
  [-55, 990], [48, 1190], [-54, 1185], [40, 1225],
].map(([x, z], id) => ({ id, type: "tree" as const, x, z, radius: 0.48, height: 7 }));

// The quick way between everything: where it swings to, and smoothly on.
const turns = [
  [110, 3], [150, 9], [198, 2.5], [244, -5], [295, 0], [342, -6], [420, -8.5], [500, 9.5], [540, 6], [590, -8.5],
  [668, -2], [722, 3], [768, -2], [804, 4], [850, -4], [866, -4], [900, -0.5], [962, -7], [1050, -4], [1130, -4],
  [1196, -8],
];
/** The middle of that way (x at z). */
export const runWay = (z: number) => {
  const i = Math.max(1, turns.findIndex(([at]) => at >= z)),
    [a, x] = turns[i - 1],
    [b, y] = turns[i];
  return x + (y - x) * smooth((z - a) / (b - a));
};
const round = (from: number, to: number) => {
  const legs = Math.ceil((to - from) / 60);
  return Array.from({ length: legs + 1 }, (_, i) => ({ x: runRound, z: from + ((to - from) * i) / legs }));
};
const line = (points: [number, number][]) => points.map(([x, z]) => ({ x, z }));

export const avalancheRun: Course = {
  id: "avalanche-run",
  name: "AVALANCHE RUN",
  label: "雪崩の谷",
  note: "横から転がる巨大雪玉、雪崩、向かってくるイヌワシ、跳ねるユキウサギ、谷越え",
  difficulty: "上級",
  secret: true,
  coords: "??° N / ??° E",
  length: LENGTH,
  half: HALF,
  terrain,
  grid,
  narrows: [
    {
      start: LIP,
      end: FAR,
      ledges: [{ kind: "wide", left: () => -HALF - 1, right: () => BANK - SAFE }],
      back: [
        // With room to gather speed again.
        { x: 0, z: LIP - 130 },
        { x: runRound, z: LIP - 24 },
        { x: runRound, z: FAR + 8 },
      ],
    },
  ],
  leap: runLeap,
  // The mountain wakes: a ball that grows beside the start, serows that make
  // for the safe side of the ridge, and two last balls that
  // burst on both sides of the finish.
  company: [
    mate("ball", 20, [[24, 5.5], [62, 6], [90, 8], [112, 12]]),
    ...[0, 1, 2].map((i) =>
      mate("serow", 14 + 4.5 * i, [
        [27 + 5 * i, -7 + 1.4 * i], [66, -7.4 + 1.2 * i], [100, -24 - i], [128, -37 - 3 * i], [200, -37 - 3 * i], [300 + 5 * i, -36 - 4 * i],
      ]),
    ),
    ...[0, 1].map((i) => mate("serow", 14 + 5 * i, swing(() => runRound, 392 + 5 * i, 606 + 5 * i, 2.6, 2 * i))),
    mate("ball", 17, swing(() => runRound - 4, 700, 922, 1.5)),
    mate("ball", 32, [[1104, 14], [1160, 4], [1210, 3], [1262, 3]]),
    mate("ball", 29, [[1104, -34], [1160, -26], [1210, -20], [1262, -18]]),
  ],
  comers,
  obstacles: () => firs,
  cracks: [runCrack],
  gates: [
    { x: 0, z: 62, half: 9 },
    { x: -6, z: 356, half: 20 },
    { x: -3.5, z: 654, half: 22 },
    { x: -6.5, z: 975, half: 20 },
    { x: -8, z: 1200, half: 16 },
  ],
  medals: [
    ["gold", 57],
    ["silver", 68],
    ["bronze", 84],
  ],
  cap: { tuck: 27, glide: 24 },
  snow: (x) => (x < runRidge - 3 || x > 46 ? "powder" : "packed"),
  cliff: () => "rock",
  shade: (x, z) => (z > LIP && z < FAR && x > BANK + 1 ? 0.5 : 0),
  // The snow has swept the slope bare where it comes down.
  treeless: (z) => z > LIP - 6 && z < FAR + 6,
  // Marks the lip.
  kickers: [LIP - 3],
  kickerHalf: 17,
  foxes: [],
  routes: {
    safe: [
      ...round(112, 318),
      ...round(392, 620),
      ...round(700, 925),
      ...round(1020, 1130),
      ...line([[-20, 1180], [0, 1236]]),
    ],
    fast: span(114, 1194, 24).map((z) => ({ x: runWay(z), z })),
    jumps: [runCrack.start - 4, LIP - 30],
  },
  sights: [
    { id: "ar-lookout", kind: "lookout", name: "雪崩の見張り台", note: "見張り番はいつも昼寝をしている", side: -1, z: 200 },
    { id: "ar-cairn", kind: "cairn", name: "カモシカの石積み", note: "だれが積んだのか、カモシカは知っている", side: -1, z: 640 },
    { id: "ar-bell", kind: "bell", name: "谷越えの鐘", note: "鳴らすとイヌワシが返事をする", side: -1, z: 1000 },
  ],
  stats: { km: "1.3", drop: 400, seconds: 60 },
};
