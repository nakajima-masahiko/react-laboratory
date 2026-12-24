// Things in the way that a course can be furnished with: bears that bar it
// and pits under a lid of snow. A course lists them as data (bears, pits);
// the engine, the drawing and the maps read them from there. Where a bear
// stands and whether a lid has fallen in depend on where the skier is and on
// nothing else, so a retry, a replay or another skier needs no extra state.
// Nobody is hurt: a bear is walked round, a pit is hopped out of.
export type Bear = {
  // Where it stands with nobody about.
  x: number;
  z: number;
  // How far to each side it follows the skier (m).
  reach: number;
};
export type Pit = { x: number; z: number; r: number };

/** How near the middle of a bear a skier comes before touching it (m). */
export const BEAR = 1.9;
/** Over this height a jump clears a bear (m). */
export const BEAR_TALL = 3.6;
/** How deep a pit is (m). */
export const PIT_DEEP = 4;
/** Ticks spent dropping into a pit, and hopping out of it. */
export const PIT_IN = 54;
export const PIT_OUT = 60;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const smooth = (v: number) => {
  const t = clamp(v, 0, 1);
  return t * t * (3 - 2 * t);
};
/** Where a bear stands across the run (x) for a skier at (x, z). */
export const bearAt = (b: Bear, x: number, z: number) =>
  b.x + clamp(x - b.x, -b.reach, b.reach) * smooth((75 - Math.abs(b.z - z)) / 45);
/** How far the lid of a pit has fallen in for a skier at z, 0..1. */
export const pitOpen = (p: Pit, z: number) => smooth((95 - (p.z - z)) / 30);
/** The pit under (x, z), if there is one. */
export const pitAt = (pits: readonly Pit[], x: number, z: number) =>
  pits.find((p) => Math.abs(p.z - z) < p.r && Math.hypot(p.x - x, p.z - z) < p.r) ?? null;
/** Where the skier stands again after a pit: beside it, clear of the others. */
export const beside = (pits: readonly Pit[], p: Pit, x: number) => {
  const near = x < p.x ? -1 : 1;
  const at = [near, -near].map((side) => ({ x: p.x + side * (p.r + 1), z: p.z + 0.5 }));
  return at.find((s) => !pitAt(pits, s.x, s.z)) ?? at[0];
};

/**
 * A field of pits from z = from to z = to, in staggered rows, with one way
 * through it: nothing lies within room of the line way(z).
 */
export function pitField(o: {
  from: number;
  to: number;
  left: number;
  right: number;
  // Between two rows, and between two pits of a row (m).
  deep: number;
  wide: number;
  way: (z: number) => number;
  room: number;
}): Pit[] {
  const pits: Pit[] = [];
  for (let row = 0, z = o.from; z <= o.to; row++, z += o.deep)
    for (let i = 0, x = o.left + (row % 2) * (o.wide / 2); x <= o.right; i++, x += o.wide) {
      // Uneven, but the same on every run.
      const a = Math.sin(row * 12.9 + i * 78.2),
        p = {
          x: Math.round((x + a * 0.7) * 10) / 10,
          z: Math.round((z + Math.sin(row * 4.1 + i * 2.7) * 1.5) * 10) / 10,
          r: Math.round((2.1 + 0.35 * Math.sin(row * 7.7 + i * 3.1)) * 100) / 100,
        };
      if (Math.abs(p.x - o.way(p.z)) > p.r + o.room) pits.push(p);
    }
  return pits;
}
