import type { Course } from "./courses";
import { lordAt } from "./lake-life";
import { mate, swing } from "./company";
import { monkeyAt } from "./monkeys";
import { fishIn, pitField, smooth, type Fish } from "./traps";

// MIRROR LAKE: the third hidden course. Down a snow slope onto a
// small frozen lake, over its frozen outfall onto a large one, and out by the
// shore. The ice is broken in places, trout leap from hole to hole, and where
// the sheets have pushed against each other a ridge stands with open water
// behind it, to be jumped. On the left snow lies on the ice: always a wide,
// whole and slower way round.
const HALF = 62;
const LENGTH = 1120;
/** The way round: its middle (x), and where its snow gives way to clear ice. */
export const lakeRound = -40;
const EDGE = -31;

// The slope down the fall line at z, linear in between. A lake is tilted just
// enough that whoever stops on it gets going again, and a little more behind the
// ridges, where a jump comes down.
const slopes = [
  [-100, 0.3],
  [0, 0.36],
  [40, 0.44],
  [130, 0.44],
  [170, 0.17],
  [335, 0.17],
  [350, 0.22],
  [410, 0.22],
  [440, 0.48],
  [530, 0.48],
  [580, 0.17],
  [785, 0.17],
  [800, 0.22],
  [940, 0.22],
  [970, 0.34],
  [LENGTH, 0.34],
  [LENGTH + 300, 0.3],
];
/** Metres dropped from z = -100 to z. */
export const lakeDrop = (z: number) => {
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

/** The two sheets of ice. */
export const lakes = [
  { start: 165, end: 415 },
  { start: 575, end: 945 },
];
// 0 off the lakes, 1 on them, by the row alone.
const level = (z: number) =>
  Math.max(...lakes.map((l) => smooth((z - l.start + 15) / 25) * smooth((l.end + 10 - z) / 25)));
/** How far out the shore lies on both sides (m). */
const shore = (z: number) => 90 + 7 * Math.sin(z / 31);
/** Whether (x, z) lies on a lake. */
export const onLake = (x: number, z: number) =>
  Math.abs(x) < shore(z) && lakes.some((l) => z >= l.start && z <= l.end);

/** The one way between the holes of each lake (x at z). */
const way1 = (z: number) => 4 * Math.sin(((z - 205) / 180) * 2 * Math.PI);
const way2 = (z: number) => 5 * Math.sin(((z - 605) / 200) * 2 * Math.PI);
export const lakeWay = (z: number) => (z < 500 ? way1(z) : way2(z));
const holes = [
  pitField({ from: 225, to: 325, left: -16, right: 60, deep: 16, wide: 9.5, way: way1, room: 2.7 }),
  pitField({ from: 625, to: 765, left: -16, right: 60, deep: 14, wide: 9.5, way: way2, room: 3 }),
];
export const lakeHoles = holes.map((h) => ({ from: h[0].z - 5, to: h[h.length - 1].z + 5 }));

/** The ridges (z), each with open water behind it. */
export const lakeRidges = [360, 810, 860, 910];
const LANE = 22;
const lift = (x: number, z: number) =>
  lakeRidges.includes(z) ? 0.7 * Math.max(0, Math.min(1, (x + LANE + 8) / 8)) : 0;

// From hole to hole and, beside the way, along the open water.
const fish: Fish[] = [
  ...fishIn(holes[0], way1),
  ...fishIn(holes[1], way2),
  ...lakeRidges.flatMap((z, k) =>
    [-9, 10, 24].map((x, i) => ({
      from: { x: x - 2.5, z: z + 3.5 },
      to: { x: x + 2.5, z: z + 3.5 },
      high: 2.6 + 0.4 * i,
      every: 2.9 + 0.3 * i,
      offset: k * 1.3 + i * 0.9,
    })),
  ),
];

// Firs beside the two slopes, clear of both ways.
const firs: ReturnType<Course["obstacles"]> = [
  [27, 48], [40, 66], [-30, 72], [31, 98], [-44, 104], [46, 122], [-53, 60],
  [30, 462], [44, 478], [34, 508], [49, 530], [-56, 470], [-54, 520],
  [28, 992], [42, 1012], [-50, 1000], [33, 1050], [-44, 1062], [47, 1084],
].map(([x, z], id) => ({ id, type: "tree" as const, x, z, radius: 0.48, height: 7 }));

const round = (from: number, to: number) => {
  const legs = Math.ceil((to - from) / 60);
  return Array.from({ length: legs + 1 }, (_, i) => ({
    x: lakeRound,
    z: from + ((to - from) * i) / legs,
  }));
};
const along = (way: (z: number) => number, from: number, to: number) =>
  Array.from({ length: Math.floor((to - from) / 8) + 1 }, (_, i) => from + i * 8).map((z) => ({
    x: way(z),
    z,
  }));

// The stream that leaves the lake, beside the line through the last gate.
const stream = [
  [935, 6],
  [985, 5.8],
  [1060, -2.4],
  [LENGTH, 0.4],
  [LENGTH + 40, 0.4],
];
const bed = (z: number) => {
  const i = Math.max(1, stream.findIndex((p) => p[0] >= z)),
    [a, b] = [stream[i - 1], stream[i]];
  return a[1] + (b[1] - a[1]) * smooth((z - a[0]) / (b[0] - a[0]));
};

export const mirrorLake: Course = {
  id: "mirror-lake",
  name: "MIRROR LAKE",
  label: "ミラーレイク",
  note: "凍った湖、氷の割れ目、はねる魚、湖の主、キツネのスケートと競走、雪玉を投げるサル",
  difficulty: "上級",
  secret: true,
  coords: "??° N / ??° E",
  length: LENGTH,
  half: HALF,
  terrain: (x, z, seed) => {
    const p = (seed % 1000) * 0.013,
      ice = level(z),
      out = Math.abs(x);
    const rough = Math.sin(z * 0.012 + p) * 0.8 + Math.cos(x * 0.016 + z * 0.005 + p) * 1.2;
    // Level from shore to shore, then up into the woods.
    const flat = ice * (1 - smooth((out - shore(z)) / 60));
    return 2650 - lakeDrop(z) + rough * (1 - flat) + (out / 80) ** 2 * 9 * (1 - flat) + lift(x, z);
  },
  lake: onLake,
  // On the slope between the lakes, and on the last one.
  monkeys: [
    monkeyAt(30, 458),
    monkeyAt(-30, 482),
    monkeyAt(30, 512, -4),
    monkeyAt(30, 554),
    monkeyAt(-30, 554, -4),
    monkeyAt(30, 1026),
    monkeyAt(-30, 1032, -4),
  ],
  // Two foxes on a sled, down to the first lake and again to the second; on
  // the snow over the ice one skates ahead, past others that fish.
  company: [
    mate("sled", 15, [[27, 6], [70, 2], [104, 3], [140, -4], [174, -13]]),
    mate("skater", 14, swing(() => lakeRound, 208, 402, 3)),
    mate("sled", 15, [[424, 8], [466, 3], [506, -4], [560, -15]]),
    mate("skater", 14, swing(() => lakeRound, 596, 930, 3)),
  ],
  fishers: [252, 330, 648, 742, 838].map((z, i) => ({ x: lakeRound + (i % 2 ? 7.4 : -8), z })),
  // On open ice each: the foxes before the holes begin, the lord behind them,
  // before the ridges. It leaps over the way, which passes under it.
  pairs: [
    { x: 9, z: 196, round: 9, every: 8, offset: 1.5 },
    { x: 8, z: 600, round: 9, every: 8, offset: 1.75 },
  ],
  lords: [lordAt(225, 341, -9, 9), lordAt(640, 787, 6, -13)],
  skateway: { from: 935, to: LENGTH + 40, way: bed, half: 2.2, wait: 958, goal: LENGTH },
  obstacles: () => firs,
  pits: holes.flat(),
  fish,
  cracks: lakeRidges.map((z) => ({ start: z + 1, end: z + 6, left: -LANE, right: HALF })),
  gates: [
    { x: 0, z: 100, half: 9 },
    { x: -8, z: 505, half: 11 },
    { x: -8, z: 1060, half: 11 },
  ],
  medals: [
    ["gold", 53],
    ["silver", 61],
    ["bronze", 75],
  ],
  cap: { tuck: 28, glide: 22 },
  snow: (x, z) => (onLake(x, z) ? (x > EDGE ? "ice" : "packed") : x > 52 ? "powder" : "packed"),
  kickers: lakeRidges,
  kickerHalf: LANE + 1.5,
  foxes: [],
  routes: {
    safe: [...round(200, 400), ...round(605, 935)],
    fast: [
      ...along(way1, 190, 334),
      { x: 0, z: 345 },
      { x: 0, z: 400 },
      ...along(way2, 595, 772),
      { x: -3.5, z: 790 },
      { x: 0, z: 805 },
      { x: 0, z: 930 },
      // Aside, once the monkeys have thrown.
      { x: 3, z: 984 },
    ],
    jumps: lakeRidges.map((z) => z - 3),
  },
  sights: [
    { id: "ml-igloo", kind: "igloo", name: "氷上の釣り小屋", note: "ワカサギがよく釣れる", side: -1, z: 290 },
    { id: "ml-bell", kind: "bell", name: "湖の鐘", note: "鳴らすと魚がはねるらしい", side: -1, z: 690 },
    { id: "ml-snowman", kind: "snowman", name: "湖の番人", note: "氷の厚さは保証しない", side: -1, z: 860 },
  ],
  stats: { km: "1.1", drop: 310, seconds: 50 },
};
