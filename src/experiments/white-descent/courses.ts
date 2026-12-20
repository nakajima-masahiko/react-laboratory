// Courses of the full game (#153). Every course-dependent number the engine,
// the scene and the UI read lives here, so a new course is new data, not new
// code. NORTH RIDGE is the verification baseline: its entry only points at
// the constants the locked fixtures were recorded with, so it runs exactly
// as before.
import { courseObstacles, snowAt, type Settings } from "./carving";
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
export type CourseId = "north-ridge" | "alpine-express";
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
  // Speed limits (m/s) with and without the tuck.
  cap: { tuck: number; glide: number };
  snow: (x: number, z: number) => Exclude<Settings["snow"], "auto">;
  // Rows of the jump kickers, marked with flags beside the line (scenery).
  kickers: number[];
  // Where the fox runs across ahead of the skier (scenery only).
  foxes: { z: number; sign: number }[];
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
  stats: { km: "2.2", drop: 950, seconds: 75 },
};
export const courses: Course[] = [northRidge, alpineExpress];
export const courseById = (id: unknown) =>
  courses.find((c) => c.id === id) ?? northRidge;
