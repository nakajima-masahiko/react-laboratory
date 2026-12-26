import type { Course, Terrain } from "./courses";
import { birchBells, birches, birchOwls, birchWay, birchWoods, deepWay, onWay, quietWay, rampLift, ramps, woodAt } from "./birch-ways";
import { mate, swing } from "./company";
import { monkeyAt } from "./monkeys";
import { gridCentre, type Grid } from "./grid";
import { valley1300 } from "./secret-valley-1300";
import { fastLane, laneColumns, laneDrop, laneGoing, laneHares, laneRows, laneSnow, lanes, lattice, roundWay, valleyPath, wideEdge } from "./valley-lanes";

export { birchBells, birchOwls, birchWay, birchWays, birchWoods, logRows, onWay, ramps } from "./birch-ways";
export { lanes, laneSnow, rungs, valleyPath, wideEdge } from "./valley-lanes";

// SECRET VALLEY: the hidden course, 1.7 km. A slope of 32-35 degrees, four
// lanes between cliffs with rungs of snow from one to the next and hares on
// them (valley-lanes.ts), a crevasse in the glacier, a birch wood with ramps,
// owls and bells (birch-ways.ts), and an avenue of birches with monkeys down
// to the finish. Past the lanes, the crevasse and the ramps there is a wide
// or slow way round.
const smooth = (v: number) => {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
};
const LENGTH = 1650;
// The slope down the fall line at z, linear in between.
const slopes = [
  [-100, 0.3],
  [-10, 0.3],
  [0, 0.63],
  [85, 0.7],
  [125, 0.25],
  [600, 0.25],
  [620, 0.24],
  [680, 0.3],
  [710, 0.38],
  [1350, 0.4],
  [1400, 0.45],
  [1590, 0.45],
  [LENGTH, 0.3],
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
export const valleyCrevasse = { start: 652, end: 658, left: -12, right: 61 };
// Two long bends, level with the fall line at both ends.
const winding = (z: number) => {
  const t = (z - valleyPath.start) / (valleyPath.end - valleyPath.start);
  return t <= 0 || t >= 1 ? 0 : 6 * Math.sin(4 * Math.PI * t) * Math.min(1, 4 * t, 4 * (1 - t));
};
const HALF = 60;

// The great snowfield: from nothing at the edge of the wood to all of it.
const openness = (z: number) => smooth((z - 1350) / 50);
/** Where the wind has packed the snowfield (the middle, x at z). */
export const windLine = (z: number) => -8 * Math.sin((z - 1370) / 48) * openness(z);
export const valleyKicker = 1410;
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
  // Gentler in the avenue, so that its logs can be leapt from far and near.
  const swell = field * (1.3 - 0.95 * smooth((z - 1420) / 30)) * Math.sin(z / 13.5 + x * 0.012 + p);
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
const perches = span(1471, 1603, 22).map((z, i) => ({
  ...monkeyAt((i % 2 ? -1 : 1) * (AVENUE - 1), z),
  up: 4.2,
}));
const avenue = [-AVENUE, AVENUE].flatMap((x) => span(1474, 1639, 11).map((z) => ({ x, z })));

// Fallen birches across half of it, by turns on the right and on the left: to
// leap over or to go round.
export const avenueLogs = [1470, 1516, 1562, 1608].map((z, i) => ({ x: i % 2 ? -8.8 : 8.8, z }));

const along = (from: number, to: number, x: (z: number) => number) =>
  span(from, to, 10).map((z) => ({ x: x(z), z }));

// Past the open end of each row of logs in the avenue.
const slalom = avenueLogs.flatMap(({ x, z }) => [z - 12, z - 1].map((z) => ({ x: -Math.sign(x) * 2.6, z })));
// Through the owls' wood on the left way, past each on the side it leaves free.
const dodge = (z: number) => {
  const near = birchOwls.filter((o) => Math.abs(o.z - z) < 13 && Math.abs(o.x - birchWay("left", o.z)) < 3)[0];
  // The turn begins a little before the way bends.
  return birchWay("left", z + 9) + (near ? 1.6 * Math.sign(birchWay("left", near.z) - near.x) : 0);
};

export const secretValley: Course = {
  id: "secret-valley",
  name: "SECRET VALLEY",
  label: "シークレットバレー",
  note: "ウサギのいるあみだの断崖、フクロウと鐘の白樺の森、サルの並木道",
  difficulty: "上級",
  secret: true,
  edition: "1650",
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
        { x: 0, z: 616 },
        { x: -26, z: 616 },
      ],
    },
  ],
  // Hares on the lanes and owls in the wood.
  comers: [...laneHares(valleyCentre), ...birchOwls],
  // On the snowfield they sit on both sides of the kicker; past it they cling
  // to the birches of the avenue.
  monkeys: [
    monkeyAt(30, 1417),
    monkeyAt(-30, 1424),
    monkeyAt(30, 1433),
    monkeyAt(-30, 1444),
    ...perches,
  ],
  // A white hare shows the way into the valley. Three more play along the way
  // round the lanes, one round the ramps, and one leads out of the wood.
  company: [
    mate("hare", 15, [[27, 5], [60, 2], [100, -3], [132, -5]]),
    ...[0, 1, 2].map((i) => mate("hare", 13 + 4 * i, swing(roundWay(valleyCentre), 146 + 5 * i, 598 + 5 * i, 2.6, 2.1 * i))),
    mate("hare", 14, swing((z) => birchWay("round", z), 694, 874, 1.2)),
    mate("hare", 15, [[1334, 3], [1360, -1], [1384, 4], [1408, 12]]),
  ],
  bells: birchBells,
  sheltered: quietWay,
  signs: [
    {
      x: 0,
      z: birchWoods[0].start,
      boards: [
        { text: "EASY WAY", side: -1, calm: true, picture: "round" },
        { text: "BIG JUMPS", side: 1, picture: "jump" },
      ],
      hint: "← まわり道 ／ 連続ジャンプ ↑",
    },
    { x: 0, z: birchWoods[1].start, boards: [{ text: "OWL FOREST", side: 0, picture: "owl" }], hint: "フクロウの森 · よけて進もう" },
    { x: 0, z: birchWoods[2].start, boards: [{ text: "BELL TRAIL", side: 0, calm: true, picture: "bell" }], hint: "鐘の道 · 左右の鐘を順番に ♪" },
  ],
  obstacles: () => layout,
  cracks: [valleyCrevasse],
  gates: [
    { x: 0, z: 55, half: 8 },
    { x: -14, z: 625, half: 16 },
    { x: 0, z: 892, half: 11 },
    { x: 0, z: 1102, half: 9 },
    { x: 0, z: 1356, half: 11 },
    { x: 0, z: 1494, half: 12 },
    { x: 0, z: 1626, half: 13 },
  ],
  medals: [
    ["gold", 77.4],
    ["silver", 90],
    ["bronze", 112],
  ],
  cap: { tuck: 23, glide: 21.5 },
  snow: (x, z) => {
    // On the lanes each has its own snow, and the way round them new snow.
    const u = x - valleyCentre(z);
    if (z > valleyPath.start && z < valleyPath.end) return u < wideEdge + 4 ? "powder" : laneSnow(u, z);
    if (Math.abs(x) > 46) return "powder";
    // Deep snow between the birches; the snowfield is packed by the wind in
    // one winding band.
    if (woodAt(z) && (!onWay(x, z, 1) || deepWay(x, z))) return "powder";
    if (z > 1390 && z < LENGTH - 30) return Math.abs(x - windLine(z)) > 15 ? "powder" : "packed";
    return "packed";
  },
  // On the lanes the snow makes the pace, as the weather has left it; that on
  // the way round the ramps holds the skis back.
  going: (x, z, snow) =>
    (z > valleyPath.start && z < valleyPath.end && x > valleyCentre(z) + wideEdge) || deepWay(x, z) ? laneGoing(snow) : null,
  cliff: (_x, z) => (z > valleyPath.end ? "ice" : "rock"),
  kickers: [valleyKicker],
  kickerHalf: 19,
  ramps,
  woods: "birch",
  // Nothing grows on the snowfield but the avenue.
  treeless: (z) => z > 1370,
  foxes: [],
  routes: {
    safe: [
      { x: -14, z: 90 },
      { x: -30, z: 125 },
      ...along(150, 600, roundWay(valleyCentre)),
      { x: -21, z: 648 },
      { x: -20, z: 660 },
      ...along(690, 880, (z) => birchWay("round", z + 6)),
      ...along(900, 1080, dodge),
      ...along(1120, 1340, (z) => birchWay("bells", z)),
      // Round the kicker.
      { x: -21, z: valleyKicker - 12 },
      { x: -21, z: valleyKicker + 10 },
      ...slalom,
    ],
    fast: [
      { x: 12, z: 90 },
      { x: 24, z: 125 },
      ...fastLane(valleyCentre),
      ...along(690, 880, (z) => birchWay("leaps", z)),
      ...along(900, 1080, dodge),
      ...along(1120, 1340, (z) => birchWay("bells", z) * 0.5),
      { x: 0, z: valleyKicker + 20 },
      ...slalom,
    ],
    jumps: [valleyCrevasse.start - 4, ramps[0].z - 1.5],
  },
  sights: [
    { id: "sv-cairn", kind: "cairn", name: "忘れられたケルン", note: "谷への入口をしめす石積み", side: -1, z: 70 },
    { id: "sv-igloo", kind: "igloo", name: "白ウサギの隠れ家", note: "小さな足あとが続いている", side: -1, z: 118 },
    { id: "sv-bell", kind: "bell", name: "秘密の鐘", note: "谷を越えた人だけが鳴らせる", side: -1, z: 672 },
    { id: "sv-hut", kind: "hut", name: "白樺の番小屋", note: "森を抜けた先で火をたいている", side: -1, z: 1364 },
    { id: "sv-lookout", kind: "lookout", name: "大雪原の見張り台", note: "雪のほかには何もない", side: -1, z: 1412 },
  ],
  stats: { km: "1.7", drop: 604, seconds: 80 },
};
// Rocks beside the steep slope, and one at the fork, between the two ways.
const layout: ReturnType<Course["obstacles"]> = (
  [
    [34, 34, 1.6, 2.4],
    [40, 62, 1.8, 2.8],
    [-15, 142, 1.8, 3.4],
  ] as const
).map(([x, z, radius, height], id) => ({ id, type: "rock", x, z, radius, height }));
layout.push(...birches(layout.length));
for (const at of avenue) layout.push({ id: layout.length, type: "tree", ...at, radius: 0.42, height: 11 });
for (const { x, z } of avenueLogs)
  for (const d of [-4.8, -1.6, 1.6, 4.8]) layout.push({ id: layout.length, type: "tree", x: x + d, z, radius: 0.9, height: 0.45 });
