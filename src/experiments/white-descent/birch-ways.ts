import { HANG, TRUNK, tune, type Bell } from "./bells";
import { owlTo, type Owl } from "./comers";
import type { Course } from "./courses";

// The birch wood of SECRET VALLEY, in three stretches. The first is a run of
// ramps, each with birches lying behind it to fly over; a slow way in new
// snow goes round them. In the second the way divides and joins twice, and
// owls swoop from tree to tree across it. The last is quiet: one clear way
// hung with bells (bells.ts).
export const birchWoods = [
  { start: 680, end: 890 },
  { start: 895, end: 1095 },
  { start: 1110, end: 1350 },
] as const;
const [leaps, owlWood, bellWood] = birchWoods;
const shareOf = (w: (typeof birchWoods)[number], z: number) => (z - w.start) / (w.end - w.start);
export const woodAt = (z: number) => birchWoods.find((w) => z > w.start && z < w.end);

const smooth = (v: number) => {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
};
type Way = { wood: (typeof birchWoods)[number]; half: number; at: (t: number) => number };
/** Every way: its stretch, half its width (m), and its middle (x) at a share
 *  of the stretch. All but the way round, on the side where the crevasse is
 *  bridged, begin and end in the middle of the run. */
export const birchWays = {
  leaps: { wood: leaps, half: 8, at: (t) => 4 * Math.sin(Math.PI * t) },
  round: { wood: leaps, half: 9, at: (t) => (t < 0.5 ? -14 - 8 * smooth(t / 0.4) : -6 - 16 * smooth((1 - t) / 0.33)) },
  left: { wood: owlWood, half: 8, at: (t) => -11 * Math.sin(2 * Math.PI * t) ** 2 },
  right: { wood: owlWood, half: 8, at: (t) => 11 * Math.sin(2 * Math.PI * t) ** 2 },
  bells: { wood: bellWood, half: 12, at: (t) => 9 * Math.sin(2 * Math.PI * t) },
} satisfies Record<string, Way>;
export type WayName = keyof typeof birchWays;
/** The middle of a way (x at z); 0 outside its stretch. */
export const birchWay = (name: WayName, z: number) => {
  const { wood, at } = birchWays[name];
  return z > wood.start && z < wood.end ? at(shareOf(wood, z)) : 0;
};
const names = Object.keys(birchWays) as WayName[];
const within = (name: WayName, x: number, z: number, beside: number) => {
  const { wood, half } = birchWays[name];
  return z > wood.start && z < wood.end && Math.abs(x - birchWay(name, z)) < half + beside;
};
/** Whether (x, z) lies on one of the ways, or this much beside it. */
export const onWay = (x: number, z: number, beside = 0) => names.some((name) => within(name, x, z, beside));
/** New snow lies on the way round the ramps. */
export const deepWay = (x: number, z: number) => within("round", x, z, 0) && !within("leaps", x, z, 0);
/** The way between the bells: the same in every weather. */
export const quietWay = (x: number, z: number) => within("bells", x, z, 0);

// The ramps, on rows of the mesh, and the birches a little way behind each.
export const ramps = [700, 750, 800, 850].map((z) => ({ x: birchWay("leaps", z), z, half: birchWays.leaps.half }));
const BEHIND = 9;
const LIFT = 1.7;
/** How much snow a ramp piles up at (x, z). */
export const rampLift = (x: number, z: number) => {
  const r = ramps.find((r) => r.z === z);
  return r ? LIFT * Math.max(0, Math.min(1, (r.half + 2.5 - Math.abs(x - r.x)) / 2.5)) : 0;
};
/** The rows of birches that lie behind the ramps (z). */
export const logRows = ramps.map((r) => r.z + BEHIND);

/** The nearest place beside the ways for an owl's tree. */
const beside = (x: number, z: number, side: -1 | 1) => {
  while (onWay(x, z, 1.4)) x += side * 0.5;
  return { x, z };
};
/** The owls. Each swoops over one of the ways, a little to one side of its
 *  middle, and leaves room to pass on the other. */
export const birchOwls: Owl[] = (
  [
    // z, way, the side it leaves free
    [925, "left", 1],
    [937, "right", -1],
    [958, "right", 1],
    [972, "left", -1],
    [996, "left", -1],
    [1020, "right", -1],
    [1034, "left", 1],
    [1052, "right", 1],
    [1066, "left", -1],
    [1078, "left", -1],
  ] as const
).map(([z, way, free]) => {
  const x = birchWay(way, z) - free * 1.6;
  // It comes up the hill, out of a tree a little farther on.
  return owlTo({ x, z, from: beside(x, z + 9, free === 1 ? -1 : 1), to: beside(x, z, free) });
});

/** The bells along the last way. */
export const birchBells: Bell[] = tune.map((note, k) => {
  const z = bellWood.start + 24 + 24 * k,
    side = k % 2 ? 1 : -1,
    x = birchWay("bells", z);
  return { x: x + side * HANG, z, trunk: x + side * TRUNK, note };
});

/** What stands and lies in the wood. */
export function birches(first: number) {
  const list: ReturnType<Course["obstacles"]> = [];
  // Behind the ramps, end to end, low enough to leap over. The gaps
  // between them let someone who has come to a stop slip through.
  for (const z of logRows)
    for (const d of [-6.4, -3.2, 0, 3.2, 6.4])
      list.push({ id: first + list.length, type: "tree", x: birchWay("leaps", z) + d, z, radius: 0.9, height: 0.45 });
  for (const b of birchBells) list.push({ id: first + list.length, type: "tree", x: b.trunk, z: b.z, radius: 0.42, height: 8 });
  // The trees the owls sit in.
  for (const { from, to } of birchOwls)
    for (const { x, z } of [from, to])
      if (!list.some((o) => Math.hypot(o.x - x, o.z - z) < 2.5)) list.push({ id: first + list.length, type: "tree", x, z, radius: 0.42, height: 8 });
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
        // A clearing where the two ways of the owls meet.
        if (Math.hypot(at, down - (owlWood.start + owlWood.end) / 2) < 15) continue;
        if (list.slice(0, alone).some((o) => Math.hypot(o.x - at, o.z - down) < 4)) continue;
        list.push({ id: first + list.length, type: "tree", x: at, z: down, radius: 0.42, height: 8 });
      }
  return list;
}
