import type { Course } from "./courses";
import { mate } from "./company";
import { smooth } from "./traps";

// ALPEN BAHN: the first trial course of the world tour, about 30 seconds.
// Straight ahead stands a lone crooked peak. A red rack railway sets off
// together with the skier and runs beside the piste, climbs on to a stone
// viaduct, crosses overhead on an iron bridge, and comes down on the other
// side to the station of the village where the course ends.
const LENGTH = 700;
const HALF = 42;
const smoothly = (from: number, to: number, z: number) => smooth((z - from) / (to - from));

// The slope down the fall line at z, linear in between.
const slopes = [
  [-100, 0.24],
  [0, 0.34],
  [140, 0.31],
  [380, 0.29],
  [500, 0.33],
  [560, 0.36],
  [640, 0.24],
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

/** The only jump: over it the village comes into view. */
export const alpenJump = 550;
const KICK = 1.9;
const terrain: NonNullable<Course["terrain"]> = (x, z, seed) => {
  const p = (seed % 1000) * 0.013,
    far = Math.abs(x),
    // Level beside the piste, where the railway runs.
    rough = 0.25 + 0.75 * smooth((far - 26) / 14);
  return (
    alpenLine(z) +
    (z === alpenJump ? KICK * Math.max(0, Math.min(1, (20 - far) / 10)) : 0) +
    rough * (Math.sin(z * 0.021 + p) * 0.9 + Math.cos(x * 0.03 + z * 0.011 + p) * 1.3) +
    (Math.max(0, far - 26) / 60) ** 2 * 10
  );
};

/** The railway: where its middle runs, and how high over the snow. */
export const BRIDGE = { from: 428, to: 502, z: 465, half: 13 };
export const railX = (z: number) =>
  15 - 31 * smoothly(BRIDGE.from, BRIDGE.to, z) - 3.5 * smoothly(560, 650, z) + 0.9 * Math.sin(z / 38) * (1 - smoothly(330, 400, z));
export const railUp = (z: number) => 0.45 + 9.8 * smoothly(185, 440, z) * (1 - smoothly(490, 652, z));
export const railY = (z: number) => alpenLine(z) + railUp(z);
export const railEnd = LENGTH - 4;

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
  [560, 616],
  [625, 684],
  [660, railEnd - 2],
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

/** How far to each side one can ski: a fence keeps skiers off the railway. */
export const alpenLane = (z: number): [number, number] => [
  -HALF + (HALF - 11) * smoothly(290, 440, z),
  11 + (HALF - 11) * smoothly(500, 560, z),
];

const firs: ReturnType<Course["obstacles"]> = [
  [-17, 30], [-24, 52], [-15, 84], [-27, 98], [-19, 150], [-30, 165], [-16, 214],
  [-25, 232], [-18, 292], [-29, 305], [-20, 352], [27, 566], [34, 584], [22, 592],
].map(([x, z], id) => ({ id, type: "tree" as const, x, z, radius: 0.48, height: 7 }));
/** Crags at the edge of the piste, each with an ibex on it. */
const crags: typeof firs = [
  [-14.5, 122, 1.7, 1.7],
  [-15, 256, 1.9, 2],
  [-17.5, 263, 1.5, 1.4],
  [-15.5, 390, 1.8, 1.9],
].map(([x, z, radius, height], i) => ({ id: firs.length + i, type: "rock" as const, x, z, radius, height }));

export const alpenBahn: Course = {
  id: "alpen-bahn",
  name: "ALPEN BAHN",
  label: "アルプスの登山電車",
  note: "名峰を正面に、赤い登山電車と並んで滑り、鉄橋をくぐって山の村へ",
  difficulty: "初級",
  coords: "46° N / 7° E",
  length: LENGTH,
  half: HALF,
  terrain,
  lane: alpenLane,
  railway: true,
  company: [
    mate("bernard", 13, [[20, -3], [60, 0], [120, -7], [180, 1], [240, -8], [300, -1], [370, 3], [430, 1], [500, -2], [540, -8], [600, -7], [650, -4], [722, -4]]),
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
    { x: 0, z: 628, half: 8 },
  ],
  medals: [
    ["gold", 34],
    ["silver", 40],
    ["bronze", 50],
  ],
  cap: { tuck: 27, glide: 23 },
  snow: (x) => (Math.abs(x) > 24 ? "powder" : "packed"),
  kickers: [alpenJump],
  kickerHalf: 16,
  foxes: [],
  routes: {
    safe: [{ x: -24, z: alpenJump - 8 }, { x: -24, z: alpenJump + 10 }],
    fast: [],
    jumps: [],
  },
  sights: [],
  stats: { km: "0.7", drop: 212, seconds: 32 },
};
