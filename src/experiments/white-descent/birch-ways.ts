import { HANG, TRUNK, tune, type Bell } from "./bells";
import type { Course } from "./courses";

// The birch wood of SECRET VALLEY: three stretches with a clearing after
// each. In every one the way divides in three and comes together again. The
// broad ride swings out to one side: always clear, and hung with bells
// (bells.ts). On the other side a
// narrower way leads over ramps. Between them the short cut winds from the
// one to the other, meets each of them once, and has birches lying across it.
export type Way = "ride" | "cut" | "hops";
export const birchWoods = [
  { start: 800, end: 1030, side: -1, logs: [0.5], ramps: [0.5] },
  { start: 1065, end: 1295, side: 1, logs: [0.36, 0.64], ramps: [0.35, 0.6] },
  { start: 1330, end: 1560, side: -1, logs: [0.36, 0.5, 0.64], ramps: [0.3, 0.5, 0.7] },
];
type Wood = (typeof birchWoods)[number];
export const woodAt = (z: number) => birchWoods.find((w) => z > w.start && z < w.end);
/** Half the width of each way (m). */
export const wayHalf: Record<Way, number> = { ride: 12, cut: 4.6, hops: 6 };
const shapes: Record<Way, (t: number) => number> = {
  ride: (t) => 26 * Math.sin(Math.PI * t) ** 2,
  cut: (t) => 5 * Math.sin(2 * Math.PI * t),
  hops: (t) => -25 * Math.sin(Math.PI * t) ** 2,
};
const ways = Object.keys(shapes) as Way[];
/** The middle of a way (x at z); 0 outside the wood, where they are one. */
export const birchWay = (way: Way, z: number) => {
  const w = woodAt(z);
  return w ? w.side * shapes[way]((z - w.start) / (w.end - w.start)) : 0;
};
/** Whether (x, z) lies on one of the ways, or this much beside it. */
export const onWay = (x: number, z: number, beside = 0) =>
  ways.some((way) => Math.abs(x - birchWay(way, z)) < wayHalf[way] + beside);

// On a row of the mesh.
const rowAt = (w: Wood, t: number) => Math.round((w.start + (w.end - w.start) * t) / 10) * 10;
export const ramps = birchWoods.flatMap((w) =>
  w.ramps.map((t) => {
    const z = rowAt(w, t);
    return { x: birchWay("hops", z), z, half: wayHalf.hops };
  }),
);
const LIFT = 1.5;
/** How much snow a ramp piles up at (x, z). */
export const rampLift = (x: number, z: number) => {
  const r = ramps.find((r) => r.z === z);
  return r ? LIFT * Math.max(0, Math.min(1, (r.half + 3 - Math.abs(x - r.x)) / 3)) : 0;
};
/** The rows of birches that lie across the short cut (z). */
export const logRows = birchWoods.flatMap((w) => w.logs.map((t) => rowAt(w, t) - 1));

/** The bells along the ride, 24 m apart, the first on its outer side: where
 *  the ways are too near for a trunk between them, there is none. */
export const birchBells: Bell[] = birchWoods.flatMap((w, i) =>
  tune[i].map((note, k) => {
    const z = w.start + 58 + 24 * k,
      side = k % 2 ? -w.side : w.side,
      x = birchWay("ride", z);
    return { x: x + side * HANG, z, trunk: x + side * TRUNK, note };
  }),
);

/** What stands and lies in the wood. */
export function birches(first: number) {
  const list: ReturnType<Course["obstacles"]> = [];
  // Across the short cut, end to end, low enough to leap over.
  for (const z of logRows)
    for (const d of [-3.2, 0, 3.2])
      list.push({ id: first + list.length, type: "tree", x: birchWay("cut", z) + d, z, radius: 0.9, height: 0.45 });
  for (const b of birchBells) list.push({ id: first + list.length, type: "tree", x: b.trunk, z: b.z, radius: 0.42, height: 8 });
  const alone = list.length;
  // Staggered rows, each tree a little off its place, everywhere but on the
  // ways. Two trees never stand so close that a skier set down beside one
  // touches the next.
  for (const w of birchWoods)
    for (let z = w.start + 14, row = 0; z <= w.end - 12; z += 9, row++)
      for (let x = -57 + (row % 2) * 4.5; x <= 57; x += 9) {
        const n = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453,
          a = n - Math.floor(n),
          at = Math.round((x + (a - 0.5) * 3) * 100) / 100,
          down = Math.round((z + ((a * 7) % 1) * 3) * 100) / 100;
        if (onWay(at, down, 0.5)) continue;
        if (list.slice(0, alone).some((o) => Math.hypot(o.x - at, o.z - down) < 4)) continue;
        list.push({ id: first + list.length, type: "tree", x: at, z: down, radius: 0.42, height: 8 });
      }
  return list;
}
