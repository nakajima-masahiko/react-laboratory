import type { Course } from "./courses";
import { mate } from "./company";
import type { Grid } from "./grid";
import { smooth } from "./traps";

// FJORD RUN: the third course of the world tour, in Norway, 1.3 km and
// about 55 seconds.
// Down a bare ridge between two arms of the sea, as if one were to dive into
// it: rocks to weave between, a frame hung with drying cod to pass under, a troll
// turned to stone who bends over the way, huts with goats on their roofs of
// turf, a ridge as narrow as a knife with the sea on both sides, and over the
// last jump the harbour with its red cabins, where a whale leaps.
const LENGTH = 1300;
/** How far the harbour lies below where the 30 s trial had it. */
export const LONGER = LENGTH - 760;
const HALF = 31;
const smoothly = (from: number, to: number, z: number) => smooth((z - from) / (to - from));
const hold = (v: number) => Math.max(0, Math.min(1, v));

// The slope down the fall line at z, linear in between.
const slopes = [
  [-100, 0.24],
  [0, 0.36],
  [150, 0.36],
  [320, 0.42],
  [560, 0.42],
  [650, 0.36],
  [760, 0.3],
  [900, 0.28],
  [940, 0.33],
  [1100, 0.4],
  [1170, 0.36],
  [1240, 0.2],
  [LENGTH, 0.13],
  [LENGTH + 40, 0.03],
  [LENGTH + 400, 0.03],
];
const drop = (z: number) => {
  let y = 0;
  for (let i = 0; i + 1 < slopes.length; i++) {
    const [a, s] = slopes[i],
      [b, t] = slopes[i + 1],
      to = Math.min(z, b);
    if (to <= a) break;
    y += s * (to - a) + ((t - s) / (b - a)) * ((to - a) ** 2 / 2);
  }
  return y;
};
/** Where the land ends below the finish (z), and how high the quay is there. */
export const QUAY = LENGTH + 74;
const HIGH = 3.2;
/** Height of the snow on the middle line; the sea lies at 0. */
export const fjordLine = (z: number) => HIGH + drop(QUAY) - drop(z);

export const fjordJump = 1130;
/** The troll that bends over the way: where it stands and how far apart its
 *  legs are. */
export const TROLL = { z: 690, leg: 9.5 };
/** The ridge as narrow as a knife, 1 along its length. */
const knife = (z: number) => smoothly(905, 940, z) * (1 - smoothly(1072, 1104, z));
/** The frame of drying fish across the way. */
export const RACK = { from: 418, to: 446, half: 7.5 };
/** How wide the ridge is on each side before it falls to the sea. */
const shore = (z: number) => 33 - 19.5 * knife(z) + 34 * smoothly(1150, 1240, z);
const terrain: NonNullable<Course["terrain"]> = (x, z, seed) => {
  const p = (seed % 1000) * 0.013,
    far = Math.abs(x),
    edge = shore(z) + 5 * Math.sin(z * 0.043 + (x > 0 ? 2 : 0)) * (1 - smoothly(1140, 1200, z)) * (1 - 0.9 * knife(z)),
    rough = 0.2 + 0.8 * smooth((far - 24) / 12);
  const y =
    fjordLine(z) +
    (z === fjordJump ? 2 * hold((16 - far) / 5) : 0) +
    rough * (1 - smoothly(1180, 1240, z)) * (1 - 0.7 * knife(z)) * (Math.sin(z * 0.021 + p) * 0.8 + Math.cos(x * 0.03 + z * 0.011 + p) * 1.1);
  // Cliffs first, then long flanks down into the water.
  const out = Math.max(0, far - edge),
    fall = 1.7 * Math.min(out, 16) + Math.max(0.85, y / 290) * Math.max(0, out - 16),
    end = Math.max(0, z - QUAY) * 3;
  return Math.max(-9, y - fall - end);
};
const span = (from: number, to: number, by = 10) => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => from + i * by);
const rows = [...span(-100, QUAY - 4), QUAY, QUAY + 4, ...span(QUAY + 16, LENGTH + 300)];
const grid: Grid = { columns: [...span(-400, -120, 20), ...span(-110, -60), ...span(-54, -30, 6), -24, -20, -16, -13, -10, -5, 0, 5, 10, 13, 16, 20, 24, ...span(30, 54, 6), ...span(60, 110), ...span(120, 400, 20)], rows, centres: rows.map(() => 0) };

/** How far to each side one can ski: the ropes along the cliffs. */
export const fjordLane = (z: number): [number, number] => {
  const half = 24 - (24 - RACK.half) * smoothly(372, 412, z) * (1 - smoothly(446, 482, z)) - 12 * smoothly(745, 780, z) * (1 - smoothly(1080, 1110, z)) - 2.6 * knife(z) - 7 * smoothly(1190, 1240, z);
  return [-half, half];
};

/** Stone men on the knife. */
export const cairns = [{ x: 3.6, z: 975 }, { x: -3.6, z: 1040 }];
const crags = (
  [
    [0, 142, 2, 3], [-1, 205, 2.1, 3.3], [1, 268, 2, 3], [-0.8, 330, 2.2, 3.4],
    [-17, 60, 1.8, 2.4], [18, 88, 2, 2.8], [-19, 112, 1.6, 2], [18, 160, 1.7, 2.2], [-18, 178, 2, 2.8], [19, 228, 1.8, 2.6],
    [-18, 250, 1.6, 2.2], [18, 296, 2, 3], [-19, 318, 1.8, 2.4], [-18, 372, 1.7, 2.3], [18, 366, 1.9, 2.7],
    [-19, 500, 1.8, 2.5], [19, 522, 2, 2.8], [0, 526, 1.9, 2.8],
    [-18, 596, 1.9, 2.7], [19, 622, 1.8, 2.5], [-3, 598, 2, 3],
  ] as const
).map(([x, z, radius, height], id) => ({ id, type: "rock" as const, x, z, radius, height }));

export const fjordRun: Course = {
  id: "fjord-run",
  name: "FJORD RUN",
  label: "海へ下るフィヨルド",
  note: "両側に青い海を見て尾根を下り、岩のトロルの足の間をくぐって、赤い漁師小屋の港へ",
  difficulty: "中級",
  coords: "68° N / 13° E",
  length: LENGTH,
  half: HALF,
  terrain,
  grid,
  cliff: () => "rock",
  lane: fjordLane,
  world: true,
  fjord: true,
  // The wind from the sea piles it up.
  drifts: 72,
  treeless: () => true,
  company: [
    mate("eagle", 17, [
      [14, 2], [50, 0], [80, 6], [110, 2], [140, -7.5], [172, -1], [205, 7.5], [236, 1], [268, -7], [299, -1], [330, 8], [370, 3],
      [410, 0], [455, 0], [490, -5], [526, -7.5], [560, -3], [598, 7], [640, 2], [690, 0], [740, 1], [800, -4], [850, 4], [900, 0], [975, -3.5], [1008, 0], [1040, 3.5], [1080, 0], [1140, 2], [1200, 3], [1250, 0], [LENGTH + 22, 4],
    ]),
    // An elk goes ahead from the troll to the harbour.
    mate("moose", 14, [
      [560, 3], [598, 6.5], [640, 1], [690, -1.5], [740, -4], [800, 4], [850, -4], [900, 0], [975, -2.6], [1008, 0], [1040, 2.6], [1080, 0], [1140, -4], [1200, -4], [1250, -3], [LENGTH + 20, -5],
    ]),
  ],
  obstacles: () => [
    ...crags,
    ...[-1, 1].map((s, i) => ({ id: 100 + i, type: "rock" as const, x: s * TROLL.leg, z: TROLL.z - 2, radius: 3.1, height: 8 })),
    ...cairns.map((c, i) => ({ id: 110 + i, type: "rock" as const, ...c, radius: 1.4, height: 3 })),
  ],
  cracks: [],
  gates: [
    { x: 7, z: 80, half: 5 },
    { x: -7.5, z: 142, half: 5 },
    { x: 7.5, z: 205, half: 5 },
    { x: -7.5, z: 268, half: 5 },
    { x: 7.5, z: 330, half: 5 },
    { x: 0, z: 432, half: 7 },
    { x: -7.5, z: 526, half: 5 },
    { x: 7.5, z: 598, half: 5 },
    { x: 0, z: TROLL.z, half: 5 },
    { x: -6, z: 800, half: 4.5 },
    { x: 6, z: 868, half: 4.5 },
    { x: -4, z: 975, half: 4 },
    { x: 4, z: 1040, half: 4 },
    { x: 0, z: 1224, half: 8 },
  ],
  medals: [
    ["gold", 56],
    ["silver", 65],
    ["bronze", 81],
  ],
  cap: { tuck: 28, glide: 24 },
  snow: () => "packed",
  kickers: [fjordJump],
  kickerHalf: 13,
  foxes: [],
  routes: {
    // Beside the jump.
    safe: [
      { x: -20, z: 1120 },
      { x: -20, z: 1138 },
    ],
    fast: [],
    jumps: [],
  },
  sights: [
    { id: "fr-lookout", kind: "lookout", name: "二つの海の見晴らし台", note: "右も左もフィヨルド", side: 1, z: 384 },
    { id: "fr-bell", kind: "bell", name: "木の教会の鐘", note: "千年前と同じ音がする", side: 1, z: 822 },
    { id: "fr-hut", kind: "hut", name: "漁師の番小屋", note: "干しダラのスープが温かい", side: -1, z: 1106 },
  ],
  stats: { km: "1.3", drop: 420, seconds: 53 },
};

/** How far a leap of the whale has come, 0..1, for a skier at z; it leaps
 *  as they come over the jump, and again close by on the last straight. */
export const whaleAt = (z: number) => hold(z < 1195 ? (z - fjordJump + 14) / 68 : (z - 1228) / 74);
