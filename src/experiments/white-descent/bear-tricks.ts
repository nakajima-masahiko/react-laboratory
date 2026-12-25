import { CREEP } from "./comers";

// Two more bears of BEAR HOLLOW, and the fork in its way. One bear is fast
// asleep on the run: its back throws whoever skis onto it high into the air.
// Another shakes a tree beside the run, and the snow on the boughs comes down.
/** The bear asleep: it lies across the run, its middle at (x, z). */
export type Sleeper = { x: number; z: number };
/** Half its length across the run, half its depth along it, and how high its
 *  back is (m): whoever comes over it lower than that lands on it. */
export const BACK = { half: 2.9, deep: 1.7, tall: 1.9 };
/** How fast it throws a skier up from the snow (m/s). A jump does 4.95. */
export const BOUNCE = 9.6;
/** The hardest landing after it that is no fall (m/s): the usual one is 9. */
export const SOFT = 14;
/** Whether skis this high over the snow (feet) come down on its back. */
export const onBack = (s: Sleeper, x: number, z: number, feet: number) =>
  feet < BACK.tall && Math.hypot((x - s.x) / BACK.half, (z - s.z) / BACK.deep) < 1;

/** A bear that shakes a tree: where the tree stands, and the round spot on
 *  the run where its snow comes down. */
export type Shaker = {
  x: number;
  z: number;
  to: { x: number; r: number };
};
/** Metres before the tree at which the shaking begins: 2.5 s at 28 m/s. */
export const SHAKE = 72;
/** And at which the snow lets go of the boughs. */
export const LOOSE = 18;
/** How near the bear itself a skier comes (m). */
export const HUG = 1.1;
/** Where the bear stands: up the hill from the trunk and a little outside, in
 *  plain sight of whoever comes. */
export const shakerBear = (s: Shaker) => ({ x: s.x + Math.sign(s.x - s.to.x) * 0.9, z: s.z - 0.95 });
/** How far down the hill (z) the shaking has come, dt seconds on, with the
 *  skier at z; null before it begins. Like the snow of comers.ts it goes with
 *  the skier's own way, and on at CREEP for one who stops. */
export function shake(s: Shaker, come: number | null, z: number, dt: number) {
  if (come !== null) return Math.max(z, come + CREEP * dt);
  return z >= s.z - SHAKE && z < s.z ? z : null;
}
/** The snow then: how much the tree sways (0..1), and how far it has fallen (0..1). */
export function snowfall(s: Shaker, come: number | null) {
  if (come === null) return { sway: 0, down: 0 };
  const left = s.z - come,
    u = Math.max(0, Math.min(1, (LOOSE - left) / LOOSE));
  return {
    sway: Math.max(0, Math.min(1, (SHAKE - left) / 6)) * Math.max(0, Math.min(1, (left + 4) / 4)),
    down: u * u,
  };
}
/** Whether the snow comes down on a skier here. */
export function buried(s: Shaker, come: number | null, x: number, z: number) {
  if (come === null) return false;
  const left = s.z - come;
  return left < 2 && left > -s.to.r && Math.hypot(x - s.to.x, z - s.z) < s.to.r;
}

/** Where a course divides: a road on the left, a short cut on the right. */
export type Fork = {
  // The signs, the first firs between the two ways, the last ones, and where
  // both are one again (z).
  signs: number;
  split: number;
  join: number;
  to: number;
  // Between the two ways (x), and the middle of the road (x at z) and half its width.
  between: number;
  road: (z: number) => number;
  half: number;
};
