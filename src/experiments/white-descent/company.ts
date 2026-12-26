import { smooth } from "./traps";

// Company on the way down: animals in red scarves that run, slide or drive
// ahead of the skier. They fill the stretches where nothing else happens, the
// start and the ways round above all. They are friends: they give way, nobody
// runs into them, and they change nothing about a run or its time. Where each
// is follows from the skier's place alone, so a retry or a replay meets them
// where they were.
type Spot = { x: number; z: number };
export type Mate = {
  kind: "hare" | "cub" | "sled" | "skater" | "sleigh" | "serow" | "ball" | "penguin" | "bernard" | "crane" | "eagle" | "yak" | "horse" | "tanuki" | "moose" | "yeti" | "seal";
  // Its way down (x at z), from where it waits to where it stays behind.
  way: Spot[];
  // Metres it keeps ahead of the skier.
  lead: number;
  // It races the skier to this finish (z), and the faster one wins.
  goal?: number;
  // How big it is; absent: grown up.
  size?: number;
};
/** A fox that sits by its hole in the ice and pulls out a trout. */
export type Fisher = Spot;

/** Metres over which one sets off, and over which it comes to rest. */
const EASE = 12;
/** 0 before -EASE, v after +EASE, and a smooth start in between. */
const soft = (v: number) => (v <= -EASE ? 0 : v >= EASE ? v : (v + EASE) ** 2 / (4 * EASE));
/** The way of a mate through these points: [z, x]. */
export const mate = (kind: Mate["kind"], lead: number, points: readonly (readonly [number, number])[], goal?: number): Mate => ({
  kind,
  lead,
  way: points.map(([z, x]) => ({ x, z })),
  ...(goal ? { goal } : {}),
});
/** Points for it along x(z), swinging this far to both sides. */
export const swing = (x: (z: number) => number, from: number, to: number, wide = 0, late = 0): [number, number][] => {
  const n = Math.max(1, Math.round((to - from) / 14));
  return Array.from({ length: n + 1 }, (_, i) => {
    const z = from + ((to - from) * i) / n;
    return [z, x(z) + wide * Math.sin(z / 15 + late)];
  });
};
/** Where it runs (x at z): a smooth curve through its points. */
export function wayAt({ way }: Mate, z: number) {
  if (z <= way[0].z) return way[0].x;
  const i = way.findIndex((p) => p.z >= z);
  if (i < 0) return way[way.length - 1].x;
  const [a, b] = [way[i - 1], way[i]],
    tangent = (k: number) => {
      const p = way[Math.max(0, k - 1)],
        q = way[Math.min(way.length - 1, k + 1)];
      return (q.x - p.x) / (q.z - p.z);
    },
    h = b.z - a.z,
    u = (z - a.z) / h;
  return (
    a.x * (1 + 2 * u) * (1 - u) ** 2 +
    tangent(i - 1) * h * u * (1 - u) ** 2 +
    b.x * u * u * (3 - 2 * u) -
    tangent(i) * h * u * u * (1 - u)
  );
}
/** A skier this fast (m/s) comes in side by side with one that races. */
export const EVEN = 24;
/** How far ahead it is of a skier at z and this fast. */
export const leadAt = (m: Mate, z: number, speed: number) =>
  m.goal === undefined
    ? m.lead
    : m.lead + (Math.max(-6, Math.min(8, (EVEN - speed) * 1.6)) - m.lead) * smooth((z - m.goal + 72) / 66);
/** How far it has come (z) for a skier at z, this far ahead of them. */
export function mateAt(m: Mate, z: number, lead = m.lead) {
  const from = m.way[0].z,
    long = m.way[m.way.length - 1].z - from,
    gone = long - soft(long - soft(z + lead - from));
  return from + Math.max(0, gone);
}
/** Its x there: out of the way of a skier close by, and further ahead not
 *  hidden behind them. */
export function clearOf(x: number, z: number, skier: Spot) {
  const far = Math.abs(z - skier.z),
    off = x - skier.x,
    room = 1.8 * (smooth((13 - far) / 6) + smooth((30 - far) / 10));
  return Math.abs(off) >= room ? x : skier.x + (off < 0 ? -room : room);
}
/** How a catch goes, 0..1, for a skier at z: a tug, up it comes, held high. */
export const catchAt = (f: Fisher, z: number) => Math.max(0, Math.min(1, (z - f.z + 46) / 40));
