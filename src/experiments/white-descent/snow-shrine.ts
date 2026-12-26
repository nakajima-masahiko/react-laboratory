import type { Course } from "./courses";
import { mate } from "./company";
import type { Grid } from "./grid";
import { smooth } from "./traps";

// SNOW SHRINE: the second course of the world tour, in Japan, 1.3 km
// and about 55 seconds. A great even volcano stands straight ahead. Firs under thick rime,
// the "snow monsters", crowd round the piste; then it dives into an avenue of
// red torii that winds down the hill. Bamboo bends over the way under its snow,
// a red bridge throws one over a stream, monkeys sit in their hot springs, and
// between farms with roofs of thatch and huts of snow the way leads to a jump
// into the steaming street of the inns.
const LENGTH = 1300;
const HALF = 32;
const smoothly = (from: number, to: number, z: number) => smooth((z - from) / (to - from));
const hold = (v: number) => Math.max(0, Math.min(1, v));

// The slope down the fall line at z, linear in between.
const slopes = [
  [-100, 0.24],
  [0, 0.34],
  [140, 0.31],
  [320, 0.29],
  [500, 0.32],
  [740, 0.31],
  [800, 0.33],
  [840, 0.3],
  [940, 0.28],
  [1100, 0.31],
  [1166, 0.36],
  [1240, 0.24],
  [LENGTH, 0.2],
  [LENGTH + 60, 0.05],
  [LENGTH + 300, 0.05],
];
/** Height of the snow on the middle line. */
export const shrineLine = (z: number) => {
  let y = 1600;
  for (let i = 0; i + 1 < slopes.length; i++) {
    const [a, s] = slopes[i],
      [b, t] = slopes[i + 1],
      to = Math.min(z, b);
    if (to <= a) break;
    y -= s * (to - a) + ((t - s) / (b - a)) * ((to - a) ** 2 / 2);
  }
  return y;
};

/** The avenue of torii: from the great one at its head to the last. */
export const AVENUE = { from: 322, to: 494 };
/** Where the middle of the avenue runs. */
export const avenueX = (z: number) => {
  const u = hold((z - AVENUE.from) / (AVENUE.to - AVENUE.from));
  return 5.5 * Math.sin(u * 2 * Math.PI) * smooth(u * 5) * smooth((1 - u) * 5);
};
/** The way it heads there (rad). */
export const avenueTurn = (z: number) => Math.atan2(avenueX(z + 0.5) - avenueX(z - 0.5), 1);
/** The torii of the avenue, down the hill. */
export const torii = Array.from({ length: 32 }, (_, i) => AVENUE.from + 14 + i * 5);

/** The grove of bamboo, and where its middle runs. */
export const GROVE = { from: 572, to: 738 };
const groveX = (z: number) => {
  const u = hold((z - GROVE.from) / (GROVE.to - GROVE.from));
  return 9 * Math.sin(u * 2 * Math.PI) * smooth(u * 5) * smooth((1 - u) * 5);
};
/** Where the middle of the way runs. */
export const shrineWay = (z: number) => avenueX(z) + groveX(z);
/** The red bridge over the stream: its crown throws one into the air. */
export const SORI = { z: 790, half: 6.6, water: 7 };
/** The pools of the monkeys: [x, z, how wide, how long]. The first lies in
 *  the middle of the way, with room on both sides of it. */
export const pools = [[0, 886, 4.2, 4.6], [-19.5, 860, 4, 5], [19.5, 912, 4, 5]] as const;

export const shrineJump = 1160;
const KICK = 1.9;
const terrain: NonNullable<Course["terrain"]> = (x, z, seed) => {
  const p = (seed % 1000) * 0.013,
    far = Math.abs(x),
    rough = 0.2 + 0.8 * smooth((far - 26) / 14);
  // The bed of the stream, but for the way over it.
  const stream = 3.4 * smooth((far - SORI.half) / 1.6) * (1 - smooth((Math.abs(z - SORI.z) - 5) / 5)) * (1 - smooth((far - 90) / 30));
  return (
    shrineLine(z) -
    stream +
    (z === SORI.z ? 1.8 * hold((SORI.half + 0.6 - far) / 0.6) : 0) +
    (z === shrineJump ? KICK * hold((12 - far) / 4) : 0) +
    rough * (Math.sin(z * 0.021 + p) * 0.9 + Math.cos(x * 0.03 + z * 0.011 + p) * 1.3) +
    (Math.max(0, far - 26) / 60) ** 2 * 10
  );
};

const span = (from: number, to: number, by = 10) => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => from + i * by);
const rows = [...span(-100, 770), 780, SORI.z, SORI.z + 2.5, 796, 800, ...span(810, LENGTH + 300)];
const grid: Grid = {
  columns: [...span(-300, -60, 20), ...span(-50, -30), -26, -23, -20, -17, -14, -11, -8.2, -6.6, -3, 0, 3, 6.6, 8.2, 11, 14, 17, 20, 23, 26, ...span(30, 50), ...span(60, 300, 20)],
  rows,
  centres: rows.map(() => 0),
};

// [z, how wide on each side]. It closes gently: a fence that comes in faster than
// one can ski sideways would push the skier along.
const room = [
  [236, HALF], [330, 5.6], [490, 5.6], [522, 18], [576, 7.4], [734, 7.4], [752, 8.5], [780, 5.4], [800, 5.4],
  [830, 14], [930, 14], [955, 10.6], [1094, 10.6], [1118, 13], [1196, 13], [1212, 15],
] as const;
/** How far to each side one can ski: the fences of the avenue, the bamboo,
 *  the rails of the bridge, and the street. */
export const shrineLane = (z: number): [number, number] => {
  const i = room.findIndex(([at]) => at > z),
    [from, wide] = room.at(i < 0 ? -1 : Math.max(0, i - 1))!,
    [to, next] = i < 0 ? [from + 1, wide] : room[i],
    half = wide + (next - wide) * smoothly(from, to, z);
  return [shrineWay(z) - half, shrineWay(z) + half];
};

/** Lanterns of stone in the grove, and huts of snow with a light in them. */
export const toro = [636, 700].map((z) => ({ x: groveX(z), z }));
export const huts = [{ x: 0, z: 972 }, { x: 1, z: 1026 }, { x: -1, z: 1082 }];
// The firs in their coats of rime: [x, z, size]. Those in the middle stand
// each inside a gate, and can be seen from the last one.
const coats: [number, number, number][] = [
  [0, 140, 1.15], [-0.5, 203, 1.2], [0.5, 262, 1.15],
  [-15, 34, 1.1], [16, 40, 1.2], [-13, 62, 0.95], [21, 66, 1.05], [-22, 78, 1.25], [15, 92, 1.1], [-17, 100, 1.1],
  [25, 108, 1.3], [-13, 118, 0.95], [17, 124, 1], [-24, 136, 1.2], [15, 152, 1.15], [-15, 160, 1.1], [23, 170, 1.25],
  [-21, 180, 1.05], [14, 186, 0.95], [-14, 200, 1.1], [24, 204, 1.1], [-25, 216, 1.3], [15, 226, 1.2], [-14, 236, 1],
  [20, 246, 1.05], [-19, 258, 1.2], [14, 270, 1.05], [-13, 280, 1.1], [22, 286, 1.25], [-22, 296, 1.1], [16, 304, 1.15], [-15, 310, 1.2],
];
const rime: ReturnType<Course["obstacles"]> = [
  ...coats.map(([x, z, size], id) => ({ id, type: "tree" as const, x, z, radius: 1.35 * size, height: 5.4 * size })),
  ...toro.map((o, i) => ({ id: 100 + i, type: "rock" as const, ...o, radius: 0.9, height: 3.2 })),
  { id: 110, type: "rock", x: pools[0][0], z: pools[0][1], radius: 4.9, height: 2.4 },
  ...huts.map((o, i) => ({ id: 120 + i, type: "rock" as const, ...o, radius: 2.3, height: 2.9 })),
];

export const snowShrine: Course = {
  id: "snow-shrine",
  name: "SNOW SHRINE",
  label: "樹氷と鳥居と温泉の里",
  note: "樹氷を縫って鳥居の参道をくぐり、竹林と朱色の橋を越え、サルの露天風呂の先の温泉街へ",
  difficulty: "中級",
  coords: "38° N / 140° E",
  length: LENGTH,
  half: HALF,
  terrain,
  grid,
  lane: shrineLane,
  world: true,
  woods: "rime",
  treeless: () => true,
  company: [
    mate("crane", 15, [
      [14, -2], [45, 1], [75, 5], [105, 3], [138, -6], [170, -3], [200, 6], [232, 3], [262, -5], [296, -1],
      ...Array.from({ length: 13 }, (_, i): [number, number] => [320 + i * 15, avenueX(320 + i * 15)]),
      [530, 1], [552, 3],
    ]),
    mate("crane", 23, [[20, 3], [50, -3], [90, 8], [138, -9], [168, -6], [202, 8.5], [235, 6], [262, -8.5], [290, -6]]),
    // Two raccoon dogs take over at the grove and see one to the bridge. They
    // do not jump, so two more wait beyond it.
    ...[0, 1].map((k) =>
      mate("tanuki", 12 + 5 * k, [
        ...[566, 600, 636, 668, 700, 732].map((z, i): [number, number] => [z + k, shrineWay(z) + [1.5, 0, -3.8, 0, 3.8, 0][i] + (i % 2 ? 1.2 * (k - 0.5) : 0)]),
        [768, 5 - 10 * k],
      ]),
    ),
    ...[0, 1].map((k) =>
      mate("tanuki", 12 + 5 * k, [
        [808 + 2 * k, 2.4 - 4.8 * k], [830, 2 - 3 * k], [858, -5 - k], [886, -8 - 1.8 * k], [914, -3 - k], [940, 3], [972, 6 + 1.6 * k], [1000, 1], [1026, -5.2 - 1.6 * k], [1054, 0], [1082, 5.2 + 1.6 * k], [1120, 2 - 4 * k], [1170, 3 - 6 * k], [1230, 2 - 5 * k], [LENGTH + 20 + 3 * k, 3 - 7 * k],
      ]),
    ),
  ],
  obstacles: () => rime,
  cracks: [],
  gates: [
    { x: 6, z: 80, half: 5 },
    { x: -7, z: 140, half: 5 },
    { x: 7, z: 203, half: 5 },
    { x: -7, z: 262, half: 5 },
    { x: 0, z: AVENUE.from, half: 6 },
    { x: 0, z: 520, half: 8 },
    { x: shrineWay(636) - 3.8, z: 636, half: 3 },
    { x: shrineWay(700) + 3.8, z: 700, half: 3 },
    { x: 0, z: SORI.z, half: 5.2 },
    { x: -9.3, z: 886, half: 3.6 },
    { x: 6.4, z: 972, half: 3.6 },
    { x: -5.6, z: 1026, half: 3.6 },
    { x: 5.4, z: 1082, half: 3.6 },
    { x: 0, z: 1232, half: 8 },
  ],
  medals: [
    ["gold", 58],
    ["silver", 67],
    ["bronze", 83],
  ],
  cap: { tuck: 27, glide: 23 },
  snow: () => "packed",
  kickers: [SORI.z, shrineJump],
  kickerHalf: 6,
  foxes: [],
  routes: {
    // Beside the jump.
    safe: [
      { x: -12.4, z: 1148 },
      { x: -12.4, z: 1166 },
    ],
    fast: [],
    jumps: [],
  },
  sights: [
    { id: "ss-lookout", kind: "lookout", name: "火山の見晴らし台", note: "樹氷の向こうに、いちばん大きく見える", side: 1, z: 236 },
    { id: "ss-bell", kind: "bell", name: "里の釣り鐘", note: "サルたちの湯の時間を知らせる", side: 1, z: 842 },
    { id: "ss-hut", kind: "hut", name: "いろりの茶屋", note: "おしるこの匂いがする", side: -1, z: 1122 },
  ],
  stats: { km: "1.3", drop: 390, seconds: 55 },
};
