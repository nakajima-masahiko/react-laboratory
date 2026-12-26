import { CREEP } from "./comers";
import { bodyOf, family, stroll, nearest, type Family, type Kin } from "./cubs";

// Bears that run to and fro across the run on all fours. Like the snow of
// comers.ts they go with the skier's own way down, so that everyone meets
// them at the same place: each crosses right ahead and is just off the lane
// as the skier gets there. On at CREEP for one who stops.
export type Dasher = {
  // The long flat eight it runs, and how far along it is (m) as the skier
  // comes level with it.
  way: Family;
  at: number;
};
/** Metres before it at which a bear sets off. */
export const DASH = 150;
/** Metres it runs for each one the skier comes down. */
export const HASTE = 0.55;

/** One that crosses at z, across metres to each side of x, and is at lane (x)
 *  on its way to that side (-1 or 1) as the skier comes level with it. */
export function dasher(o: { x: number; z: number; across: number; lane: number; to: -1 | 1 }): Dasher {
  const way = family({ x: o.x, z: o.z, across: o.across, along: 2.2, offset: 0 });
  let at = 0,
    best = Infinity;
  for (let s = 0; s < way.long; s += 0.1) {
    const a = stroll(way, s),
      b = stroll(way, s + 0.2);
    if ((b.x - a.x) * o.to <= 0 || Math.abs(a.x - o.lane) >= best) continue;
    best = Math.abs(a.x - o.lane);
    at = s;
  }
  return { way, at };
}
/** How far down (z) the skier has come for it, dt seconds on, with the skier
 *  at z; null before it sets off. */
export function rush(d: Dasher, come: number | null, z: number, dt: number) {
  if (come !== null) return Math.max(z, come + CREEP * dt);
  return z >= d.way.z - DASH && z < d.way.z ? z : null;
}
/** Where it is then, nose first. */
export function dashAt(d: Dasher, come: number | null): Kin {
  const walked = d.at + HASTE * ((come ?? d.way.z - DASH) - d.way.z),
    p = stroll(d.way, walked),
    a = stroll(d.way, walked - 0.5),
    b = stroll(d.way, walked + 0.5),
    far = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return { ...p, to: { x: (b.x - a.x) / far, z: (b.z - a.z) / far }, walked, pace: come === null ? 0 : 1 };
}
/** Whether a skier with the skis this high over the snow runs into it. */
export function runInto(k: Kin, x: number, z: number, feet: number) {
  const b = bodyOf(0),
    n = nearest(k, 0, x, z);
  return feet < b.tall && Math.hypot(n.x - x, n.z - z) < b.near;
}
