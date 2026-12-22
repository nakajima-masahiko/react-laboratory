// Courses of the full game (#153). Every course-dependent number the engine,
// the scene and the UI read lives here, so a new course is new data, not new
// code. NORTH RIDGE is the verification baseline: its entry only points at
// the constants the locked fixtures were recorded with, so it runs exactly
// as before.
import { courseObstacles, snowAt, type Settings } from "./carving";
import type { Weather } from "./weather";
import {
  cracks,
  gates,
  medalLimits,
  obstacles,
  type Crack,
  type Gate,
  type Medal,
} from "./trial";

/** Height of the mesh vertex at (x, z): the course's terrain. */
export type Terrain = (x: number, z: number, seed: number) => number;
export type CourseId =
  | "north-ridge"
  | "alpine-express"
  | "white-forest"
  | "snow-garden";
// A place to find beside the piste in Free Ride (#153 phase 6).
export type Sight = {
  // Kept in storage: never reuse one for another place.
  id: string;
  kind: "hut" | "lookout" | "bell" | "cairn" | "igloo" | "snowman";
  name: string;
  note: string;
  side: -1 | 1;
  z: number;
};
export type Course = {
  id: CourseId;
  // Shown on the title, the header and the result.
  name: string;
  label: string;
  note: string;
  difficulty: "初級" | "中級" | "上級";
  // The footer's coordinates (scenery).
  coords: string;
  // Metres from the start gate to the finish line.
  length: number;
  // Undefined: the engine's own vertexHeight (NORTH RIDGE, which the level
  // piste fixture of the harness replaces).
  terrain?: Terrain;
  obstacles: (seed: number) => ReturnType<typeof courseObstacles>;
  cracks: Crack[];
  gates: Gate[];
  medals: [Medal, number][];
  // Half the piste's width (m); 65 when absent.
  half?: number;
  // Speed limits (m/s) with and without the tuck.
  cap: { tuck: number; glide: number };
  snow: (x: number, z: number) => Exclude<Settings["snow"], "auto">;
  // Rows of the jump kickers, marked with flags beside the line (scenery).
  kickers: number[];
  // Rabbits and deer beside the piste (scenery only, never in the way).
  animals?: { kind: "rabbit" | "deer"; x: number; z: number }[];
  // Where the fox runs across ahead of the skier (scenery only).
  foxes: { z: number; sign: number }[];
  // The intended lines through the obstacles, as waypoints (#153). Absent
  // where steering for the gates is the line. jumps: where the fast line
  // takes off (z).
  routes?: {
    safe: { x: number; z: number }[];
    fast: { x: number; z: number }[];
    jumps: number[];
  };
  sights: Sight[];
  // The condition it is skied in (weather.ts); absent in clear weather.
  weather?: Weather;
  // The title's numbers: km, metres of drop, about how many seconds.
  stats: { km: string; drop: number; seconds: number };
};

export const northRidge: Course = {
  id: "north-ridge",
  name: "NORTH RIDGE",
  label: "ノースリッジ",
  note: "基本コース",
  difficulty: "中級",
  coords: "47° N / 08° E",
  length: 1800,
  obstacles: (seed) => obstacles(seed),
  cracks,
  gates,
  medals: medalLimits,
  cap: { tuck: 28, glide: 23 },
  snow: snowAt,
  kickers: [],
  foxes: [
    { z: 640, sign: 1 },
    { z: 1420, sign: -1 },
  ],
  sights: [
    { id: "nr-lookout", kind: "lookout", name: "天狗の展望台", note: "麓まで見わたせる", side: 1, z: 400 },
    { id: "nr-hut", kind: "hut", name: "尾根の山小屋", note: "窓に明かりがともっている", side: -1, z: 1000 },
    { id: "nr-bell", kind: "bell", name: "峠の鐘", note: "無事を願う金色の鐘", side: 1, z: 1500 },
  ],
  stats: { km: "1.8", drop: 520, seconds: 90 },
};

// ALPINE EXPRESS (#153 phase 1): the owner's steep, fast course. The fall
// line steepens from NORTH RIDGE's 0.30 to 0.45 over the first 300 m, holds
// it, and eases into a runout before the finish. Three kickers on the
// centre line throw a fast skier into the air; both sides of them stay
// smooth. Gates swing wider apart than on NORTH RIDGE, so a straight tuck
// misses them and the fast line has to carve hard at speed.
const ramp = (z: number, a: number, b: number) =>
  z < a ? 0 : z < b ? (z - a) ** 2 / (2 * (b - a)) : (b - a) / 2 + (z - b);
// Metres dropped from the start to z: the integral of the slope profile.
export const alpineDrop = (z: number) =>
  0.3 * z + 0.15 * ramp(z, 0, 300) - 0.2 * ramp(z, 2000, 2300);
export const alpineKickers = [460, 1060, 1660];
const alpineTerrain: Terrain = (x, z, seed) => {
  const p = (seed % 1000) * 0.013;
  // A kicker lifts one row of vertices on the centre, fading out by |x| 30.
  const kick = alpineKickers.includes(z)
    ? 1.6 * Math.max(0, Math.min(1, (30 - Math.abs(x)) / 20))
    : 0;
  return (
    2700 +
    kick -
    alpineDrop(z) +
    Math.sin(z * 0.0065 + p) * 4 +
    Math.cos(x * 0.016 + z * 0.005 + p) * 2.5 +
    Math.pow(Math.abs(x) / 80, 2) * 9
  );
};
export const alpineExpress: Course = {
  id: "alpine-express",
  name: "ALPINE EXPRESS",
  label: "アルパイン・エクスプレス",
  note: "急斜面の高速コース",
  difficulty: "上級",
  coords: "46° N / 09° E",
  length: 2200,
  terrain: alpineTerrain,
  obstacles: (seed) =>
    // Trees and rocks along both flanks, clear of the gate lines.
    Array.from({ length: 20 }, (_, i) => {
      const rock = i % 3 === 1;
      return {
        id: i,
        type: rock ? ("rock" as const) : ("tree" as const),
        x: (i % 2 ? -1 : 1) * (36 + ((seed * 7 + i * 11) % 20)),
        z: 180 + 98 * i,
        radius: rock ? 1.45 : 0.48,
        height: rock ? 1.55 : 7,
      };
    }),
  cracks: [],
  gates: [
    [-16, 220],
    [16, 370],
    [-16, 560],
    [16, 710],
    [-16, 860],
    [16, 1000],
    [-16, 1160],
    [16, 1310],
    [-16, 1460],
    [16, 1600],
    [-16, 1760],
    [16, 1910],
    [0, 2080],
  ].map(([x, z]) => ({ x, z, half: 6 })),
  // From artifacts/white-descent-courses (about 75 s tucked through the
  // gates, 95 s braking to 80 km/h).
  medals: [
    ["gold", 77],
    ["silver", 90],
    ["bronze", 100],
  ],
  cap: { tuck: 34, glide: 27 },
  snow: snowAt,
  kickers: alpineKickers,
  foxes: [{ z: 1240, sign: 1 }],
  sights: [
    { id: "ae-cairn", kind: "cairn", name: "登山者のケルン", note: "積まれた石が道をしめす", side: -1, z: 330 },
    { id: "ae-lookout", kind: "lookout", name: "絶壁の展望台", note: "ジャンプ台がよく見える", side: 1, z: 1290 },
    { id: "ae-hut", kind: "hut", name: "救助隊の小屋", note: "速すぎる人を見守っている", side: -1, z: 1760 },
  ],
  stats: { km: "2.2", drop: 950, seconds: 75 },
};
// WHITE FOREST (#153 phase 2): bands of firs cross the piste and close
// the fall line, so every band means a turn. Each band leaves a wide
// lane on alternate sides (the safe line) and, near the centre on the
// other side, a run of low rocks a jump clears (the fast line). Beyond the
// band, deep powder along the edge is open but slow. The firs stand in two
// staggered rows: no gap between two of them is wide enough to ski, and a
// skier who hits one is set down beside it clear of the next, so no strike
// can trap a skier.
export const forestBands = [220, 420, 620, 820, 1020, 1220, 1420, 1620, 1820];
const forestTerrain: Terrain = (x, z, seed) => {
  const p = (seed % 1000) * 0.013;
  return (
    2500 -
    z * 0.31 +
    Math.sin(z * 0.011 + p) * 3 +
    Math.cos(x * 0.02 + z * 0.006 + p) * 2 +
    Math.pow(Math.abs(x) / 80, 2) * 9
  );
};
// One band, laid out for a lane on the right (mirrored for the left):
// fir spans per row, and the low rocks of each row (first, last). The rows
// are 5 m apart and staggered, so each covers the other's gaps; within a
// row every neighbour stands far enough off that a skier set down beside
// one obstacle after a strike is clear of the next.
const forestBand = {
  firs: [
    [-50, -14.8],
    [-1.2, 14],
    [38, 52],
  ],
  low: [
    [-13.7, -3.8],
    [-12.5, -2.6],
  ],
  lane: 26,
};
const forestObstacles = () => {
  const list: ReturnType<typeof courseObstacles> = [];
  const add = (type: "tree" | "rock", x: number, z: number, side: number) =>
    list.push({
      id: list.length,
      type,
      x: side * (Math.round(x * 100) / 100),
      z,
      radius: type === "tree" ? 0.48 : 0.9,
      height: type === "tree" ? 7 : 0.6,
    });
  forestBands.forEach((z, k) => {
    const side = k % 2 ? -1 : 1;
    for (const row of [0, 1]) {
      for (const [a, b] of forestBand.firs)
        for (let x = a + row * 1.2; x <= b + 1e-9; x += 2.4)
          add("tree", x, z + row * 5, side);
      const [a, b] = forestBand.low[row];
      for (let x = a; x <= b + 1e-9; x += 3.2) add("rock", x, z + row * 5, side);
    }
  });
  return list;
};
const forestLayout = forestObstacles();
export const whiteForest: Course = {
  id: "white-forest",
  name: "WHITE FOREST",
  label: "ホワイトフォレスト",
  note: "林を縫って曲がる技巧コース",
  difficulty: "中級",
  coords: "47° N / 10° E",
  length: 2000,
  terrain: forestTerrain,
  obstacles: () => forestLayout,
  cracks: [],
  // Between the bands, where the lane and the jump lines cross.
  gates: forestBands.slice(1).map((z) => ({ x: 0, z: z - 100, half: 7 })),
  // From artifacts/white-descent-courses: about 80 s jumping the rocks,
  // 93-95 s round the lanes.
  medals: [
    ["gold", 81],
    ["silver", 96],
    ["bronze", 105],
  ],
  cap: { tuck: 28, glide: 23 },
  snow: (x) => (Math.abs(x) > 37 ? "powder" : "packed"),
  kickers: [],
  foxes: [{ z: 1120, sign: -1 }],
  routes: {
    safe: forestBands.flatMap((z, k) => {
      const x = (k % 2 ? -1 : 1) * forestBand.lane;
      return [
        { x, z: z - 12 },
        { x, z: z + 10 },
      ];
    }),
    fast: forestBands.flatMap((z, k) => {
      const x = (k % 2 ? 1 : -1) * 8.2;
      return [
        { x, z: z - 14 },
        { x, z: z + 10 },
      ];
    }),
    // A jump peaks about 14 m on at speed: take off 11 m short of the rocks.
    jumps: forestBands.map((z) => z - 11),
  },
  sights: [
    { id: "wf-igloo", kind: "igloo", name: "森のかまくら", note: "中はほんのり暖かい", side: -1, z: 368 },
    { id: "wf-hut", kind: "hut", name: "木こりの小屋", note: "薪のにおいがする", side: 1, z: 970 },
    { id: "wf-snowman", kind: "snowman", name: "森の番人", note: "大きな雪だるま", side: -1, z: 1570 },
  ],
  stats: { km: "2.0", drop: 620, seconds: 90 },
};
// SNOW GARDEN (#153 phase 3): the beginners' course. Half again as wide
// as the others and gentle (0.20), with three small groves of firs on the
// way. Each grove has a narrow alley straight through it (the fast line,
// to be threaded at speed) and wide open snow round it (the safe line).
// Rabbits, a deer and the fox live along the sides (scenery only).
export const gardenGroves = [380, 760, 1140];
const gardenTerrain: Terrain = (x, z, seed) => {
  const p = (seed % 1000) * 0.013;
  return (
    2300 -
    z * 0.2 +
    Math.sin(z * 0.008 + p) * 2.5 +
    Math.cos(x * 0.012 + z * 0.004 + p) * 2 +
    Math.pow(Math.abs(x) / 120, 2) * 10
  );
};
// The alley's centre in grove k: off the fall line, alternating sides.
const alley = (k: number) => (k % 2 ? -5 : 5);
const gardenObstacles = () => {
  const list: ReturnType<typeof courseObstacles> = [];
  const tree = (x: number, z: number) =>
    list.push({
      id: list.length,
      type: "tree",
      x: Math.round(x * 100) / 100,
      z,
      radius: 0.48,
      height: 7,
    });
  gardenGroves.forEach((z, k) => {
    const c = alley(k);
    // Two staggered rows; the alley is 4.8 m clear in the front row.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) tree(c + side * (3.3 + 2.4 * i), z);
      for (let i = 0; i < 5; i++) tree(c + side * (4.5 + 2.4 * i), z + 5);
    }
  });
  // Lone firs out on the wide snow, well off every line.
  [
    [-62, 120],
    [70, 300],
    [-74, 560],
    [58, 640],
    [-60, 980],
    [76, 1060],
    [-70, 1300],
    [64, 1400],
  ].forEach(([x, z]) => tree(x, z));
  return list;
};
const gardenLayout = gardenObstacles();
export const snowGarden: Course = {
  id: "snow-garden",
  name: "SNOW GARDEN",
  label: "スノーガーデン",
  note: "広くてゆるやかな初心者コース",
  difficulty: "初級",
  coords: "46° N / 07° E",
  length: 1500,
  half: 90,
  terrain: gardenTerrain,
  obstacles: () => gardenLayout,
  cracks: [],
  gates: [190, 570, 950, 1330].map((z) => ({ x: 0, z, half: 9 })),
  // From artifacts/white-descent-courses: about 71 s through the alleys,
  // 76 s round the groves.
  medals: [
    ["gold", 74],
    ["silver", 82],
    ["bronze", 95],
  ],
  cap: { tuck: 28, glide: 23 },
  snow: (x) => (Math.abs(x) > 70 ? "powder" : "packed"),
  kickers: [],
  foxes: [{ z: 660, sign: 1 }],
  // Close enough to the piste to be seen; deer in pairs.
  animals: [
    { kind: "rabbit", x: -20, z: 140 },
    { kind: "rabbit", x: -24, z: 480 },
    { kind: "deer", x: -22, z: 845 },
    { kind: "deer", x: -27, z: 852 },
    { kind: "rabbit", x: 20, z: 1010 },
    { kind: "deer", x: 22, z: 1235 },
    { kind: "deer", x: 27, z: 1228 },
    { kind: "rabbit", x: -20, z: 1440 },
  ],
  routes: {
    safe: gardenGroves.flatMap((z, k) => {
      const x = -Math.sign(alley(k)) * 26;
      return [
        { x, z: z - 12 },
        { x, z: z + 12 },
      ];
    }),
    fast: gardenGroves.flatMap((z, k) => [
      { x: alley(k), z: z - 24 },
      { x: alley(k), z: z + 8 },
    ]),
    jumps: [],
  },
  sights: [
    { id: "sg-snowman", kind: "snowman", name: "庭の雪だるま", note: "帽子がお気に入り", side: 1, z: 190 },
    { id: "sg-igloo", kind: "igloo", name: "うさぎのかまくら", note: "入口に小さな足あと", side: -1, z: 620 },
    { id: "sg-bell", kind: "bell", name: "春を呼ぶ鐘", note: "雪どけを知らせる", side: 1, z: 1270 },
  ],
  stats: { km: "1.5", drop: 300, seconds: 75 },
};
export const courses: Course[] = [
  northRidge,
  alpineExpress,
  whiteForest,
  snowGarden,
];
export const courseById = (id: unknown) =>
  courses.find((c) => c.id === id) ?? northRidge;
