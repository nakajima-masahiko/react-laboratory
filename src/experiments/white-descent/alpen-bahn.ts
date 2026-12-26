import type { Course } from "./courses";
import { mate, swing } from "./company";
import type { Grid } from "./grid";
import { smooth } from "./traps";

// ALPEN BAHN: the first course of the world tour, 1.3 km in Switzerland.
// Straight ahead stands a lone crooked peak. A red rack railway sets off
// together with the skier and runs beside the piste, climbs on to a stone
// viaduct and crosses overhead on an iron bridge. It goes into the mountain
// while the skier threads the street of a hamlet, comes out of the rock again
// high on a second viaduct, which one skis through by its great arch, and the
// two race down to the village with the church.
const LENGTH = 1300;
const HALF = 42;
const smoothly = (from: number, to: number, z: number) => smooth((z - from) / (to - from));
const hold = (v: number) => Math.max(0, Math.min(1, v));

// The slope down the fall line at z, linear in between.
const slopes = [
  [-100, 0.24],
  [0, 0.34],
  [140, 0.31],
  [380, 0.29],
  [500, 0.33],
  [560, 0.36],
  [650, 0.27],
  [860, 0.28],
  [1050, 0.32],
  [1110, 0.37],
  [1210, 0.27],
  [LENGTH, 0.2],
  [LENGTH + 60, 0.05],
  [LENGTH + 300, 0.05],
];
/** Height of the snow on the middle line. */
export const alpenLine = (z: number) => {
  let y = 2300;
  for (let i = 0; i + 1 < slopes.length; i++) {
    const [a, s] = slopes[i],
      [b, t] = slopes[i + 1],
      to = Math.min(z, b);
    if (to <= a) break;
    y -= s * (to - a) + ((t - s) / (b - a)) * ((to - a) ** 2 / 2);
  }
  return y;
};

/** The jumps: one down to the hamlet, the big one down to the village. */
export const alpenJumps = [
  { z: 550, kick: 1.9 },
  { z: 1080, kick: 2 },
];
/** The railway: where its middle runs, and how high over the snow. */
export const BRIDGE = { from: 428, to: 502, z: 465, half: 13 };
export const TUNNEL = { from: 616, to: 884 };
/** The second viaduct crosses here; one skis through its middle arch. */
export const ARCH = { from: 925, to: 1005, half: 11.5 };
export const railX = (z: number) =>
  15 -
  31 * smoothly(BRIDGE.from, BRIDGE.to, z) -
  7 * smoothly(502, 600, z) +
  39 * smoothly(ARCH.from, ARCH.to, z) +
  3.5 * smoothly(1160, 1250, z) +
  0.9 * Math.sin(z / 38) * (1 - smoothly(330, 400, z));
export const railUp = (z: number) =>
  0.45 + 9.8 * smoothly(185, 440, z) * (1 - smoothly(490, 622, z)) + 13 * smoothly(640, 870, z) * (1 - smoothly(1015, 1200, z));
export const railY = (z: number) => alpenLine(z) + railUp(z);
export const railEnd = LENGTH - 4;

// The rock that the tunnel runs through, along the left of the hamlet.
const rock = (x: number, z: number) =>
  (14 + railUp(z)) * hold((z - 618) / 2) * hold((882 - z) / 2) * smooth((-x - 13) / 6);
const terrain: NonNullable<Course["terrain"]> = (x, z, seed) => {
  const p = (seed % 1000) * 0.013,
    far = Math.abs(x),
    // Level beside the piste, where the railway runs.
    rough = 0.25 + 0.75 * smooth((far - 26) / 14);
  const jump = alpenJumps.find((j) => j.z === z);
  return (
    alpenLine(z) +
    (jump ? jump.kick * hold((20 - far) / 10) : 0) +
    rough * (Math.sin(z * 0.021 + p) * 0.9 + Math.cos(x * 0.03 + z * 0.011 + p) * 1.3) +
    (Math.max(0, far - 26) / 60) ** 2 * 10 +
    rock(x, z)
  );
};
const span = (from: number, to: number) => Array.from({ length: Math.round((to - from) / 10) + 1 }, (_, i) => from + i * 10);
const rows = [...span(-100, 610), 618, ...span(620, 880), 882, ...span(890, LENGTH + 300)];
// The usual 10 m, and closer where the rock stands up beside the piste.
const grid: Grid = { columns: [...span(-400, -30), -23, -19, -16, -13, ...span(-10, 400)], rows, centres: rows.map(() => 0) };

// Where the front of the train is for a skier at z: it waits for them, keeps
// beside them, lets them catch up so that they meet at the bridge, and is at
// the station first. From the skier's place alone, as all company is.
const fronts = [
  [-40, 72],
  [0, 73],
  [22, 84],
  [60, 134],
  [130, 208],
  [330, 384],
  [400, 438],
  [465, 494],
  [560, 622],
  [640, 716],
  [800, 872],
  [880, 938],
  [970, 1008],
  [1040, 1070],
  [1150, 1198],
  [1235, railEnd - 8],
  [1262, railEnd - 2],
  [LENGTH + 50, railEnd - 2],
];
const steep = fronts.slice(1).map(([z, f], i) => (f - fronts[i][1]) / (z - fronts[i][0]));
// Tangents that never overshoot (Fritsch-Carlson, by the harmonic mean).
const tangents = fronts.map((_, i) => {
  const a = steep[i - 1],
    b = steep[i];
  return a && b ? (2 * a * b) / (a + b) : 0;
});
export function trainFront(z: number) {
  const at = Math.max(fronts[0][0], Math.min(fronts[fronts.length - 1][0], z)),
    i = Math.max(0, fronts.findIndex(([k]) => k >= at) - 1),
    [a, f] = fronts[i],
    [b, g] = fronts[i + 1],
    h = b - a,
    u = (at - a) / h;
  return f * (1 + 2 * u) * (1 - u) ** 2 + tangents[i] * h * u * (1 - u) ** 2 + g * u * u * (3 - 2 * u) - tangents[i + 1] * h * u * u * (1 - u);
}

/** How far to each side one can ski: a fence keeps skiers off the railway,
 *  the rock and the houses, and leads them through the arch. */
export const alpenLane = (z: number): [number, number] => {
  const arch = 2.7 * smoothly(880, 935, z);
  return [
    -HALF + (HALF - 11) * smoothly(290, 440, z) + arch * (1 - smoothly(1000, 1030, z)) - (HALF - 11) * smoothly(1005, 1080, z),
    11 + 15 * smoothly(500, 545, z) * (1 - smoothly(575, 650, z)) - arch * (1 - smoothly(1000, 1030, z)),
  ];
};

const firs: ReturnType<Course["obstacles"]> = [
  [-17, 30], [-24, 52], [-15, 84], [-27, 98], [-19, 150], [-30, 165], [-16, 214],
  [-25, 232], [-18, 292], [-29, 305], [-20, 352],
  [-31, 1062], [-37, 1085], [-26, 1108], [-34, 1130], [-28, 1158], [-38, 1172], [-30, 1196],
].map(([x, z], id) => ({ id, type: "tree" as const, x, z, radius: 0.48, height: 7 }));
/** Crags at the edge of the piste, each with an ibex on it. */
const crags: typeof firs = [
  [-14.5, 122, 1.7, 1.7],
  [-15, 256, 1.9, 2],
  [-16, 322, 1.5, 1.4],
  [-15.5, 390, 1.8, 1.9],
  [-23, 1066, 1.8, 1.9],
].map(([x, z, radius, height], i) => ({ id: firs.length + i, type: "rock" as const, x, z, radius, height }));

export const alpenBahn: Course = {
  id: "alpen-bahn",
  name: "ALPEN BAHN",
  label: "アルプスの登山電車",
  note: "名峰を正面に、赤い登山電車と並走。鉄橋をくぐり、山里の通りと石橋の大アーチを抜けて、教会の村へ競走",
  difficulty: "中級",
  coords: "46° N / 7° E",
  length: LENGTH,
  half: HALF,
  terrain,
  grid,
  cliff: () => "rock",
  world: true,
  lane: alpenLane,
  railway: true,
  company: [
    mate("bernard", 13, [
      [20, -3], [60, 0], [120, -7], [180, 1], [240, -8], [300, -1], [370, 3], [430, 1], [500, -2], [540, 4], [600, 5], [660, 0],
      [720, -1], [780, 1], [850, 0], [920, 2], [985, 0], [1040, -5], [1100, -7], [1160, -8], [1220, -4], [LENGTH + 22, -4],
    ]),
    // Her two pups live in the hamlet, and see the skier through it.
    { ...mate("bernard", 9, swing(() => -3.5, 668, 900, 2.4)), size: 0.52 },
    { ...mate("bernard", 17, swing(() => 3.5, 676, 908, 2.4, 2)), size: 0.52 },
  ],
  obstacles: () => [...firs, ...crags],
  cracks: [],
  gates: [
    { x: 6, z: 75, half: 5 },
    { x: -6.5, z: 140, half: 5 },
    { x: 6, z: 205, half: 5 },
    { x: -6.5, z: 270, half: 5 },
    { x: 6, z: 340, half: 5 },
    { x: 0, z: 500, half: 8 },
    { x: -5.5, z: 680, half: 5 },
    { x: 5.5, z: 740, half: 5 },
    { x: -5.5, z: 800, half: 5 },
    { x: 5.5, z: 860, half: 5 },
    { x: 0, z: 966, half: 7 },
    { x: -9, z: 1050, half: 7 },
    { x: -8, z: 1145, half: 6 },
    { x: 1, z: 1212, half: 7 },
  ],
  medals: [
    ["gold", 61],
    ["silver", 70],
    ["bronze", 85],
  ],
  cap: { tuck: 27, glide: 23 },
  snow: (x) => (Math.abs(x) > 24 ? "powder" : "packed"),
  kickers: alpenJumps.map((j) => j.z),
  kickerHalf: 16,
  foxes: [],
  routes: {
    // Beside both jumps.
    safe: [
      { x: 21.5, z: 540 },
      { x: 21.5, z: 560 },
      { x: -22.5, z: 1072 },
      { x: -22.5, z: 1090 },
    ],
    fast: [],
    jumps: [],
  },
  sights: [
    { id: "ab-lookout", kind: "lookout", name: "名峰の展望台", note: "朝いちばんに山頂が赤く染まる", side: -1, z: 190 },
    { id: "ab-bell", kind: "bell", name: "山里の鐘", note: "電車の時刻を知らせる", side: 1, z: 570 },
    { id: "ab-hut", kind: "hut", name: "チーズ小屋", note: "とろける匂いがただよう", side: -1, z: 1120 },
  ],
  stats: { km: "1.3", drop: 378, seconds: 55 },
};
