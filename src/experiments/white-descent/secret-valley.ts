import type { Course, Terrain } from "./courses";
import { monkeyAt, weave } from "./monkeys";
import { gridCentre, type Grid } from "./grid";

// SECRET VALLEY: the hidden course, 1.3 km. A slope of 32-35 degrees, a
// white hare across the run, a path 11 m wide between two cliffs, a crevasse
// in the glacier, a birch wood and a great open snowfield down to the
// finish. Past everything hard there is a wide way round: left of the path
// and the crevasse, and a broad ride that swings through the wood, where the
// short cut goes straight between the trees.
const smooth = (v: number) => {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
};
const LENGTH = 1300;
// The slope down the fall line at z, linear in between.
const slopes = [
  [-100, 0.3],
  [-10, 0.3],
  [0, 0.63],
  [85, 0.7],
  [120, 0.13],
  [180, 0.12],
  [340, 0.11],
  [360, 0.17],
  [420, 0.2],
  [480, 0.38],
  [930, 0.38],
  [980, 0.45],
  [1230, 0.45],
  [1300, 0.3],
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

/** The narrow path: from, to, and half its width. */
export const valleyPath = { start: 180, end: 340, half: 5.5 };
/** The crevasse: open snow bridges it on the left. */
export const valleyCrevasse = { start: 386, end: 392, left: -12, right: 61 };
// One long S, level with the fall line at both ends.
const winding = (z: number) => {
  const t = (z - valleyPath.start) / (valleyPath.end - valleyPath.start);
  return t <= 0 || t >= 1 ? 0 : 10 * Math.sin(2 * Math.PI * t) * Math.sin(Math.PI * t);
};
const HALF = 60;

/** The two halves of the birch wood, with a clearing between them. */
export const birchWoods = [
  { start: 480, end: 690, side: -1 },
  { start: 730, end: 940, side: 1 },
];
const wood = (z: number) => {
  const w = birchWoods.find((w) => z > w.start && z < w.end);
  return w ? { side: w.side, t: (z - w.start) / (w.end - w.start) } : null;
};
/** The middle of the broad ride through the wood (x at z), and of the short cut. */
export const birchRide = (z: number) => {
  const w = wood(z);
  return w ? w.side * 24 * Math.sin(Math.PI * w.t) ** 2 : 0;
};
export const birchCut = (z: number) => {
  const w = wood(z);
  return w ? -w.side * (4 * Math.sin(Math.PI * w.t) + 3 * Math.sin(2 * Math.PI * w.t)) : 0;
};
const RIDE = 11;
const CUT = 4;
// The great snowfield: from nothing at the edge of the wood to all of it.
const openness = (z: number) => smooth((z - 940) / 70);
/** Where the wind has packed the snowfield (the middle, x at z). */
export const windLine = (z: number) => -8 * Math.sin((z - 960) / 48) * openness(z);
export const valleyKicker = 1130;
const span = (from: number, to: number, step: number) =>
  Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
const lip = 1;
const rows = [
  ...new Set([
    ...span(-100, LENGTH + 300, 10),
    ...span(valleyPath.start, valleyPath.end, 5),
    valleyCrevasse.start,
    valleyCrevasse.start + lip,
    valleyCrevasse.end - lip,
    valleyCrevasse.end,
  ]),
].sort((a, b) => a - b);
const { half } = valleyPath;
const grid: Grid = {
  // The path's edges and the foot of its cliffs, the bank of the way round,
  // the end of the crevasse; plain 10 m cells everywhere else.
  columns: [
    ...span(-400, -50, 10),
    -44, -36, -28, -21, -16, -14.5,
    valleyCrevasse.left, valleyCrevasse.left + 1.5, -half - 1.5,
    -half, 0, half,
    half + 1.5, 14,
    ...span(20, 400, 10),
  ],
  rows,
  centres: rows.map(winding),
};
/** The middle of the narrow path (x at z). */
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
  const wall = Math.max(0, -44 - u) * 0.45,
    berm = 1.8 * smooth((u + 21) / 5);
  const cliff =
    u > -half
      ? GORGE * smooth((u - half) / 1.5) + Math.max(0, u - 14) * 0.15
      : 30 * smooth((-half - u) / 1.5) * smooth((u + 16) / 1.5);
  const ledge = u > -half ? 0 : wall + berm * smooth((-half - u) / 1.5);
  // The crevasse, down in the ice.
  const c = valleyCrevasse;
  const deep =
    z > c.start && z < c.end && x > c.left ? 16 * smooth((x - c.left) / 1.5) : 0;
  return line + swell + kick + bank * (1 - open) + (ledge - cliff) * open - deep;
};

// Half-way across the way round, beside the path.
const ROUND = -30;
const along = (from: number, to: number, x: (z: number) => number) =>
  span(from, to, 10).map((z) => ({ x: x(z), z }));

export const secretValley: Course = {
  id: "secret-valley",
  name: "SECRET VALLEY",
  label: "シークレットバレー",
  note: "断崖の道、氷河、白樺の森、サルのいる大雪原",
  difficulty: "上級",
  secret: true,
  // The first stage was 450 m long.
  edition: "1300",
  once: 450,
  coords: "??° N / ??° E",
  length: LENGTH,
  half: HALF,
  terrain,
  grid,
  centre: valleyCentre,
  narrows: [
    {
      start: valleyPath.start + 1,
      end: valleyPath.end,
      ledges: [
        {
          kind: "narrow",
          left: (z) => valleyCentre(z) - half,
          right: (z) => valleyCentre(z) + half,
        },
        { kind: "wide", left: () => -HALF - 1, right: (z) => valleyCentre(z) - 16 },
      ],
      back: [
        { x: 0, z: 158 },
        { x: ROUND, z: 158 },
      ],
    },
    {
      start: valleyCrevasse.start,
      end: valleyCrevasse.end,
      ledges: [{ kind: "wide", left: () => -HALF - 1, right: () => valleyCrevasse.left }],
      back: [
        { x: 0, z: 342 },
        { x: -26, z: 342 },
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
  // On the snowfield, on both sides of the kicker.
  monkeys: [
    monkeyAt(30, 1012),
    monkeyAt(-30, 1048),
    monkeyAt(30, 1056, 4),
    monkeyAt(-30, 1090),
    monkeyAt(30, 1214),
    monkeyAt(-30, 1240),
    monkeyAt(30, 1246, -4),
  ],
  obstacles: () => layout,
  cracks: [valleyCrevasse],
  gates: [
    { x: 0, z: 70, half: 8 },
    { x: -8, z: 370, half: 10 },
    { x: 0, z: 440, half: 9 },
    { x: 0, z: 710, half: 9 },
    { x: 0, z: 955, half: 10 },
    { x: -12, z: 1070, half: 9 },
    { x: -8, z: 1225, half: 10 },
  ],
  medals: [
    ["gold", 63],
    ["silver", 71],
    ["bronze", 86],
  ],
  cap: { tuck: 23, glide: 21.5 },
  snow: (x, z) => {
    if (Math.abs(x) > 46) return "powder";
    // Deep snow between the birches; the snowfield is packed by the wind in
    // one winding band.
    const w = wood(z);
    if (w && Math.abs(x - birchRide(z)) > RIDE && Math.abs(x - birchCut(z)) > CUT + 1)
      return "powder";
    if (z > 990 && z < LENGTH - 30) return Math.abs(x - windLine(z)) > 15 ? "powder" : "packed";
    // New snow lies on the way round: easy, and slower.
    return z > valleyPath.start && z < valleyPath.end && x < valleyCentre(z) - 14
      ? "powder"
      : "packed";
  },
  cliff: (_x, z) => (z > valleyPath.end ? "ice" : "rock"),
  kickers: [valleyKicker],
  kickerHalf: 19,
  woods: "birch",
  // Nothing grows on the snowfield.
  treeless: (z) => z > 960,
  foxes: [],
  routes: {
    safe: [
      { x: -22, z: 150 },
      ...along(170, 330, (z) => ROUND + valleyCentre(z)),
      { x: -20, z: 383 },
      { x: -20, z: 396 },
      ...birchWoods.flatMap((w) => along(w.start + 10, w.end - 10, birchRide)),
      // Round the kicker, on the side of the gate before it.
      { x: -21, z: valleyKicker - 12 },
      { x: -21, z: valleyKicker + 10 },
    ],
    fast: [
      ...along(170, 340, valleyCentre),
      ...birchWoods.flatMap((w) => along(w.start + 10, w.end - 10, birchCut)),
      ...weave({ x: 0, z: 962 }, { x: -9, z: 1106 }, -0.5, 4),
      ...weave({ x: -8, z: 1142 }, { x: -4, z: 1286 }, 1),
    ],
    jumps: [valleyCrevasse.start - 4],
  },
  sights: [
    { id: "sv-cairn", kind: "cairn", name: "忘れられたケルン", note: "谷への入口をしめす石積み", side: -1, z: 70 },
    { id: "sv-igloo", kind: "igloo", name: "白ウサギの隠れ家", note: "小さな足あとが続いている", side: -1, z: 150 },
    { id: "sv-bell", kind: "bell", name: "秘密の鐘", note: "谷を越えた人だけが鳴らせる", side: -1, z: 420 },
    { id: "sv-hut", kind: "hut", name: "白樺の番小屋", note: "森の切れ間で火をたいている", side: -1, z: 728 },
    { id: "sv-lookout", kind: "lookout", name: "大雪原の見張り台", note: "雪のほかには何もない", side: -1, z: 1120 },
  ],
  stats: { km: "1.3", drop: 460, seconds: 65 },
};
// Rocks beside the steep slope, and one at the fork, between the two ways.
const layout: ReturnType<Course["obstacles"]> = (
  [
  [30, 34, 1.6, 2.4],
  [36, 62, 1.8, 2.8],
  [38, 110, 1.6, 2.2],
  [-11, 172, 1.8, 3.4],
  ] as const
).map(([x, z, radius, height], id) => ({ id, type: "rock", x, z, radius, height }));
// The birches: staggered rows, each tree a little off its place, everywhere
// but on the two ways. Two trees never stand so close that a skier set down
// beside one touches the next.
for (const w of birchWoods)
  for (let z = w.start + 14, row = 0; z <= w.end - 14; z += 9, row++)
    for (let x = -57 + (row % 2) * 4.5; x <= 57; x += 9) {
      const n = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453,
        a = n - Math.floor(n),
        at = Math.round((x + (a - 0.5) * 3) * 100) / 100,
        down = Math.round((z + ((a * 7) % 1) * 3) * 100) / 100;
      if (Math.abs(at - birchRide(down)) < RIDE + 0.5 || Math.abs(at - birchCut(down)) < CUT) continue;
      layout.push({ id: layout.length, type: "tree", x: at, z: down, radius: 0.42, height: 8 });
    }
