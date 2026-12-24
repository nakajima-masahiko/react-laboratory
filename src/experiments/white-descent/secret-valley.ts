import type { Course, Terrain } from "./courses";
import { gridCentre, type Grid } from "./grid";

// SECRET VALLEY: the hidden course, stage 1. A trial of about 30 seconds:
// a slope of 32-35 degrees, a white hare across the run, a path 11 m wide
// between two cliffs, and a crevasse in the glacier before the finish. Past
// the path and the crevasse there is a wide way round, on the left.
const smooth = (v: number) => {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
};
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
  [750, 0.17],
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
const span = (from: number, to: number, step: number) =>
  Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
const lip = 1;
const rows = [
  ...new Set([
    ...span(-100, 750, 10),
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
  const bank = (Math.abs(x) / 80) ** 2 * 9;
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
  return line + bank * (1 - open) + (ledge - cliff) * open - deep;
};

// Half-way across the way round, beside the path.
const ROUND = -30;
const along = (from: number, to: number, x: (z: number) => number) =>
  span(from, to, 10).map((z) => ({ x: x(z), z }));

export const secretValley: Course = {
  id: "secret-valley",
  name: "SECRET VALLEY",
  label: "シークレットバレー",
  note: "断崖の細い道と氷河の裂け目（試作・30秒）",
  difficulty: "上級",
  secret: true,
  coords: "??° N / ??° E",
  length: 450,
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
    const t = time - 7;
    return t < 0 || t > 4.2
      ? null
      : { x: -36 + 18.5 * t + 1.6 * Math.sin(t * 4), z: 142 + 8 * t };
  },
  obstacles: () => layout,
  cracks: [valleyCrevasse],
  gates: [
    { x: 0, z: 70, half: 8 },
    { x: -8, z: 370, half: 10 },
    { x: 0, z: 432, half: 9 },
  ],
  medals: [
    ["gold", 27],
    ["silver", 34],
    ["bronze", 42],
  ],
  cap: { tuck: 23, glide: 20 },
  snow: (x, z) => {
    if (Math.abs(x) > 46) return "powder";
    // New snow lies on the way round: easy, and slower.
    return z > valleyPath.start && z < valleyPath.end && x < valleyCentre(z) - 14
      ? "powder"
      : "packed";
  },
  cliff: (_x, z) => (z > valleyPath.end ? "ice" : "rock"),
  kickers: [],
  foxes: [],
  routes: {
    safe: [
      { x: -22, z: 150 },
      ...along(170, 330, (z) => ROUND + valleyCentre(z)),
      { x: -20, z: 383 },
      { x: -20, z: 396 },
    ],
    fast: along(170, 340, valleyCentre),
    jumps: [valleyCrevasse.start - 4],
  },
  sights: [
    { id: "sv-cairn", kind: "cairn", name: "忘れられたケルン", note: "谷への入口をしめす石積み", side: -1, z: 70 },
    { id: "sv-igloo", kind: "igloo", name: "白ウサギの隠れ家", note: "小さな足あとが続いている", side: -1, z: 150 },
    { id: "sv-bell", kind: "bell", name: "秘密の鐘", note: "谷を越えた人だけが鳴らせる", side: -1, z: 420 },
  ],
  stats: { km: "0.45", drop: 115, seconds: 30 },
};
// Rocks beside the steep slope, and one at the fork, between the two ways.
const layout: ReturnType<Course["obstacles"]> = [
  [30, 34, 1.6, 2.4],
  [36, 62, 1.8, 2.8],
  [38, 110, 1.6, 2.2],
  [-11, 172, 1.8, 3.4],
].map(([x, z, radius, height], id) => ({ id, type: "rock" as const, x, z, radius, height }));
