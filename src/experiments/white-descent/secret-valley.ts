import type { Course, Terrain } from "./courses";
import { birchBells, birches, birchWay, birchWoods, logRows, onWay, rampLift, ramps, wayHalf, woodAt } from "./birch-ways";
import { monkeyAt, weave } from "./monkeys";
import { gridCentre, type Grid } from "./grid";
import { valley1300 } from "./secret-valley-1300";
import { fastLane, laneColumns, laneDrop, laneGoing, laneRows, laneSnow, lanes, lattice, roundWay, valleyPath, wideEdge } from "./valley-lanes";

export { birchBells, birchWay, birchWoods, logRows, onWay, ramps, wayHalf } from "./birch-ways";
export { lanes, laneSnow, rungs, valleyPath, wideEdge } from "./valley-lanes";

// SECRET VALLEY: the hidden course, 2 km. A slope of 32-35 degrees, a
// white hare across the run, four lanes between cliffs with rungs of snow
// from one to the next (valley-lanes.ts), a crevasse in the glacier, a birch
// wood where the way divides and joins (birch-ways.ts) and a great open
// snowfield, and an avenue of birches down to the finish. Past everything hard there is a wide way
// round: left of the lanes and the crevasse, and a broad ride that swings
// through the wood.
const smooth = (v: number) => {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
};
const LENGTH = 1990;
// The slope down the fall line at z, linear in between.
const slopes = [
  [-100, 0.3],
  [-10, 0.3],
  [0, 0.63],
  [85, 0.7],
  [120, 0.13],
  [180, 0.24],
  [630, 0.24],
  [660, 0.14],
  [740, 0.2],
  [800, 0.38],
  [1550, 0.38],
  [1600, 0.45],
  [1920, 0.45],
  [1990, 0.3],
  [LENGTH + 300, 0.3],
];
/** Metres dropped from the start to z. */
export const valleyDrop = (z: number) => {
  let sum = 0;
  for (let i = 0; i + 1 < slopes.length; i++) {
    const [a, s] = slopes[i],
      [b, t] = slopes[i + 1];
    const to = i + 2 === slopes.length ? z : Math.min(z, b);
    if (to <= a) break;
    const k = (t - s) / (b - a);
    sum += s * (to - a) + (k * (to - a) ** 2) / 2;
  }
  return sum - 31.65; // what lies above the start
};

/** The crevasse: open snow bridges it on the left. */
export const valleyCrevasse = { start: 706, end: 712, left: -12, right: 61 };
// Two long bends, level with the fall line at both ends.
const winding = (z: number) => {
  const t = (z - valleyPath.start) / (valleyPath.end - valleyPath.start);
  return t <= 0 || t >= 1 ? 0 : 6 * Math.sin(4 * Math.PI * t) * Math.min(1, 4 * t, 4 * (1 - t));
};
const HALF = 60;

// The great snowfield: from nothing at the edge of the wood to all of it.
const openness = (z: number) => smooth((z - 1560) / 70);
/** Where the wind has packed the snowfield (the middle, x at z). */
export const windLine = (z: number) => -8 * Math.sin((z - 1580) / 48) * openness(z);
export const valleyKicker = 1750;
const span = (from: number, to: number, step: number) =>
  Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
const lip = 1;
const rows = [
  ...new Set([
    ...span(-100, LENGTH + 300, 10),
    ...span(valleyPath.start, valleyPath.end, 5),
    ...laneRows,
    valleyCrevasse.start,
    valleyCrevasse.start + lip,
    valleyCrevasse.end - lip,
    valleyCrevasse.end,
  ]),
].sort((a, b) => a - b);
const grid: Grid = {
  // The edges of the lanes and the foot of their cliffs, the bank of the way
  // round, the end of the crevasse; plain 10 m cells everywhere else.
  columns: [
    ...new Set([
      ...span(-400, -50, 10),
      -44, -36, -28, wideEdge, wideEdge + 1.5,
      valleyCrevasse.left, valleyCrevasse.left + 1.5,
      ...laneColumns,
      ...span(60, 400, 10),
    ]),
  ].sort((a, b) => a - b),
  rows,
  centres: rows.map(winding),
};
/** The middle the lanes are measured from (x at z). */
export const valleyCentre = (z: number) => gridCentre(grid, z);

const GORGE = 45;
const terrain: Terrain = (x, z, seed) => {
  const p = (seed % 1000) * 0.013,
    u = x - valleyCentre(z);
  const line = 3000 - valleyDrop(z) + Math.sin(z * 0.012 + p) * 0.8;
  const field = openness(z);
  // The snowfield lies almost flat from side to side, in long low swells.
  const bank = (Math.abs(x) / 80) ** 2 * 9 * (1 - 0.8 * field);
  const swell = field * 1.3 * Math.sin(z / 13.5 + x * 0.012 + p);
  const kick =
    z === valleyKicker ? 1.1 * Math.max(0, Math.min(1, (18 - Math.abs(x)) / 8)) : 0;
  // How far the cliffs have opened.
  const open =
    smooth((z - valleyPath.start) / 15) * (1 - smooth((z - valleyPath.end + 15) / 15));
  // Past the last lane the mountain falls away; the others have a gap between.
  const right = lanes[lanes.length - 1] + valleyPath.half,
    left = lanes[0] - valleyPath.half;
  const deepest = u > right ? GORGE : 30;
  const cliff =
    u > left
      ? deepest * laneDrop(u, z) + Math.max(0, u - right - 1.5) * 0.15
      : 30 * smooth((left - u) / 1.5) * smooth((u - wideEdge) / 1.5);
  const ledge =
    u > left ? 0 : Math.max(0, -50 - u) * 0.45 + 1.8 * smooth((u - wideEdge + 6) / 6) * smooth((left - u) / 1.5);
  // The crevasse, down in the ice.
  const c = valleyCrevasse;
  const deep =
    z > c.start && z < c.end && x > c.left ? 16 * smooth((x - c.left) / 1.5) : 0;
  return line + swell + kick + rampLift(x, z) + bank * (1 - open) + (ledge - cliff) * open - deep;
};

// The last of the run: birches on both sides down to the finish, some with a
// monkey half-way up.
const AVENUE = 26;
const perches = span(1796, 1950, 22).map((z, i) => ({
  ...monkeyAt((i % 2 ? -1 : 1) * (AVENUE - 1), z),
  up: 4.2,
}));
const avenue = [-AVENUE, AVENUE].flatMap((x) => span(1810, 1975, 11).map((z) => ({ x, z })));

const along = (from: number, to: number, x: (z: number) => number) =>
  span(from, to, 10).map((z) => ({ x: x(z), z }));

export const secretValley: Course = {
  id: "secret-valley",
  name: "SECRET VALLEY",
  label: "シークレットバレー",
  note: "あみだの断崖、氷河、鐘の鳴る白樺の森、サルの並木道",
  difficulty: "上級",
  secret: true,
  edition: "1990",
  before: valley1300,
  coords: "??° N / ??° E",
  length: LENGTH,
  half: HALF,
  terrain,
  grid,
  centre: valleyCentre,
  narrows: [
    lattice(valleyCentre, -HALF - 1),
    {
      start: valleyCrevasse.start,
      end: valleyCrevasse.end,
      ledges: [{ kind: "wide", left: () => -HALF - 1, right: () => valleyCrevasse.left }],
      back: [
        { x: 0, z: 662 },
        { x: -26, z: 662 },
      ],
    },
  ],
  // Across the run ahead of the skier. Its place depends on the clock of the
  // run and on nothing else.
  hare: (time) => {
    // In sight for more than two seconds before it reaches the middle.
    const t = time - 7;
    return t < -0.5 || t > 4.2
      ? null
      : { x: -36 + 18.5 * t + 1.6 * Math.sin(t * 4), z: 142 + 8 * t };
  },
  // On the snowfield before the kicker they sit on both sides; past it they
  // cling to the birches of the avenue.
  monkeys: [
    monkeyAt(30, 1632),
    monkeyAt(-30, 1652),
    monkeyAt(-30, 1668, 4),
    monkeyAt(30, 1676, 4),
    monkeyAt(30, 1694),
    monkeyAt(-30, 1710),
    ...perches,
  ],
  bells: birchBells,
  // The quiet way between the bells.
  sheltered: (x, z) => Boolean(woodAt(z)) && Math.abs(x - birchWay("ride", z)) < wayHalf.ride,
  signs: birchWoods.map(({ start, side }) =>
    side < 0
      ? { x: 0, z: start, left: "鐘の道", right: "ジャンプ", calm: "left" }
      : { x: 0, z: start, left: "ジャンプ", right: "鐘の道", calm: "right" },
  ),
  obstacles: () => layout,
  cracks: [valleyCrevasse],
  gates: [
    { x: 0, z: 70, half: 8 },
    { x: 0, z: 765, half: 10 },
    { x: 0, z: 1047, half: 11 },
    { x: 0, z: 1312, half: 11 },
    { x: 0, z: 1575, half: 10 },
    { x: -12, z: 1690, half: 10 },
    { x: -8, z: 1845, half: 10 },
    { x: 3, z: 1930, half: 12 },
  ],
  medals: [
    ["gold", 94],
    ["silver", 104],
    ["bronze", 126],
  ],
  cap: { tuck: 23, glide: 21.5 },
  snow: (x, z) => {
    if (Math.abs(x) > 46) return "powder";
    // Deep snow between the birches; the snowfield is packed by the wind in
    // one winding band.
    if (woodAt(z) && !onWay(x, z, 1)) return "powder";
    if (z > 1610 && z < LENGTH - 30) return Math.abs(x - windLine(z)) > 15 ? "powder" : "packed";
    if (z <= valleyPath.start || z >= valleyPath.end) return "packed";
    // New snow lies on the way round: easy, and slower.
    const u = x - valleyCentre(z);
    return u < wideEdge + 4 ? "powder" : laneSnow(u, z);
  },
  going: (x, z) =>
    z > valleyPath.start && z < valleyPath.end && x > valleyCentre(z) + wideEdge
      ? laneGoing(laneSnow(x - valleyCentre(z), z))
      : null,
  cliff: (_x, z) => (z > valleyPath.end ? "ice" : "rock"),
  kickers: [valleyKicker],
  kickerHalf: 19,
  ramps,
  woods: "birch",
  // Nothing grows on the snowfield but the avenue.
  treeless: (z) => z > 1580,
  foxes: [],
  routes: {
    safe: [
      { x: -12, z: 110 },
      { x: -26, z: 150 },
      ...along(180, 630, roundWay(valleyCentre)),
      { x: -20, z: 703 },
      { x: -20, z: 716 },
      ...birchWoods.flatMap((w) => along(w.start + 10, w.end - 10, (z) => birchWay("ride", z))),
      // Round the kicker, on the side of the gate before it.
      { x: -21, z: valleyKicker - 12 },
      { x: -21, z: valleyKicker + 10 },
    ],
    fast: [
      { x: 16, z: 120 },
      { x: 26, z: 155 },
      ...fastLane(valleyCentre),
      ...birchWoods.flatMap((w) => along(w.start + 10, w.end - 10, (z) => birchWay("cut", z))),
      ...weave({ x: 0, z: 1582 }, { x: -9, z: 1726 }, -0.5, 4),
      ...weave({ x: -8, z: 1762 }, { x: 0, z: 1978 }, 1.5),
    ],
    jumps: [valleyCrevasse.start - 4, ...logRows.map((z) => z - 9)],
  },
  sights: [
    { id: "sv-cairn", kind: "cairn", name: "忘れられたケルン", note: "谷への入口をしめす石積み", side: -1, z: 70 },
    { id: "sv-igloo", kind: "igloo", name: "白ウサギの隠れ家", note: "小さな足あとが続いている", side: -1, z: 150 },
    { id: "sv-bell", kind: "bell", name: "秘密の鐘", note: "谷を越えた人だけが鳴らせる", side: -1, z: 740 },
    { id: "sv-hut", kind: "hut", name: "白樺の番小屋", note: "森を抜けた先で火をたいている", side: -1, z: 1640 },
    { id: "sv-lookout", kind: "lookout", name: "大雪原の見張り台", note: "雪のほかには何もない", side: -1, z: 1740 },
  ],
  stats: { km: "2.0", drop: 700, seconds: 95 },
};
// Rocks beside the steep slope, and one at the fork, between the two ways.
const layout: ReturnType<Course["obstacles"]> = (
  [
    [34, 34, 1.6, 2.4],
    [40, 62, 1.8, 2.8],
    [-17, 172, 1.8, 3.4],
  ] as const
).map(([x, z, radius, height], id) => ({ id, type: "rock", x, z, radius, height }));
layout.push(...birches(layout.length));
for (const at of avenue) layout.push({ id: layout.length, type: "tree", ...at, radius: 0.42, height: 11 });
