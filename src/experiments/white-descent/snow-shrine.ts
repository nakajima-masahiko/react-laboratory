import type { Course } from "./courses";
import { mate } from "./company";
import { smooth } from "./traps";

// SNOW SHRINE: the second course of the world tour, in Japan, about 30
// seconds. A great even volcano stands straight ahead. Firs under thick rime,
// the "snow monsters", crowd round the piste; then it dives into an avenue of
// red torii that winds down the hill, and over a jump the steaming village of
// the hot springs comes into view.
const LENGTH = 700;
const HALF = 42;
const smoothly = (from: number, to: number, z: number) => smooth((z - from) / (to - from));
const hold = (v: number) => Math.max(0, Math.min(1, v));

// The slope down the fall line at z, linear in between.
const slopes = [
  [-100, 0.24],
  [0, 0.34],
  [140, 0.31],
  [320, 0.29],
  [500, 0.32],
  [566, 0.36],
  [640, 0.24],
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

export const shrineJump = 560;
const KICK = 1.9;
const terrain: NonNullable<Course["terrain"]> = (x, z, seed) => {
  const p = (seed % 1000) * 0.013,
    far = Math.abs(x),
    rough = 0.2 + 0.8 * smooth((far - 26) / 14);
  return (
    shrineLine(z) +
    (z === shrineJump ? KICK * hold((12 - far) / 4) : 0) +
    rough * (Math.sin(z * 0.021 + p) * 0.9 + Math.cos(x * 0.03 + z * 0.011 + p) * 1.3) +
    (Math.max(0, far - 26) / 60) ** 2 * 10
  );
};

/** How far to each side one can ski: the fences of the avenue and the street. */
export const shrineLane = (z: number): [number, number] => {
  const narrow = smoothly(292, 330, z) * (1 - smoothly(490, 522, z)),
    street = smoothly(585, 625, z),
    half = HALF - (HALF - 5.6) * narrow - (HALF - 15) * street;
  return [avenueX(z) - half, avenueX(z) + half];
};

// The firs in their coats of rime: [x, z, size]. Those in the middle stand
// each inside a gate, and can be seen from the last one.
const coats: [number, number, number][] = [
  [0, 140, 1.15], [-0.5, 203, 1.2], [0.5, 262, 1.15],
  [-15, 34, 1.1], [16, 40, 1.2], [-13, 62, 0.95], [21, 66, 1.05], [-22, 78, 1.25], [15, 92, 1.1], [-17, 100, 1.1],
  [25, 108, 1.3], [-13, 118, 0.95], [17, 124, 1], [-24, 136, 1.2], [15, 152, 1.15], [-15, 160, 1.1], [23, 170, 1.25],
  [-21, 180, 1.05], [14, 186, 0.95], [-14, 200, 1.1], [24, 204, 1.1], [-25, 216, 1.3], [15, 226, 1.2], [-14, 236, 1],
  [20, 246, 1.05], [-19, 258, 1.2], [14, 270, 1.05], [-13, 280, 1.1], [22, 286, 1.25], [-22, 296, 1.1], [16, 304, 1.15], [-15, 310, 1.2],
];
const rime: ReturnType<Course["obstacles"]> = coats.map(([x, z, size], id) => ({ id, type: "tree" as const, x, z, radius: 1.35 * size, height: 5.4 * size }));

export const snowShrine: Course = {
  id: "snow-shrine",
  name: "SNOW SHRINE",
  label: "樹氷と鳥居の参道",
  note: "樹氷の間を縫い、朱色の鳥居の参道をくぐって、湯けむりの温泉街へ",
  difficulty: "中級",
  coords: "38° N / 140° E",
  length: LENGTH,
  half: HALF,
  terrain,
  lane: shrineLane,
  world: true,
  woods: "rime",
  treeless: () => true,
  company: [
    mate("crane", 15, [
      [14, -2], [45, 1], [75, 5], [105, 3], [138, -6], [170, -3], [200, 6], [232, 3], [262, -5], [296, -1],
      ...Array.from({ length: 13 }, (_, i): [number, number] => [320 + i * 15, avenueX(320 + i * 15)]),
      [530, 1], [580, -3], [640, 2], [LENGTH + 22, 3],
    ]),
    mate("crane", 23, [[20, 3], [50, -3], [90, 8], [138, -9], [168, -6], [202, 8.5], [235, 6], [262, -8.5], [290, -6]]),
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
    { x: 0, z: 632, half: 8 },
  ],
  medals: [
    ["gold", 34],
    ["silver", 40],
    ["bronze", 50],
  ],
  cap: { tuck: 27, glide: 23 },
  snow: () => "packed",
  kickers: [shrineJump],
  kickerHalf: 10,
  foxes: [],
  routes: {
    // Beside the jump.
    safe: [
      { x: -15, z: 548 },
      { x: -15, z: 566 },
    ],
    fast: [],
    jumps: [],
  },
  sights: [],
  stats: { km: "0.7", drop: 210, seconds: 32 },
};
