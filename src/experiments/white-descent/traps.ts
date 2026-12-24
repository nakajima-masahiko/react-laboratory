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

/** A fish that leaps out of the water at from and dives back in at to. */
export type Fish = {
  from: { x: number; z: number };
  to: { x: number; z: number };
  // How high it leaps (m), how often, and how long after the start (s).
  high: number;
  every: number;
  offset: number;
};
/** How near a fish comes before it is touched (m). */
export const FISH = 1.3;
/** Seconds a fish is out of the water. */
export const leapTime = (f: Fish) => 2 * Math.sqrt((2 * f.high) / 9.81);
/** Seconds into the present leap, or since the last one ended and more. */
export const leapAt = (f: Fish, time: number) => {
  const t = (time + f.offset) % f.every;
  return t < 0 ? t + f.every : t;
};
/** Where a fish is at a time of the run (s), up over the ice; null under it. */
export const fishAt = (f: Fish, time: number) => {
  const u = leapAt(f, time) / leapTime(f);
  if (u >= 1) return null;
  return {
    x: f.from.x + (f.to.x - f.from.x) * u,
    z: f.from.z + (f.to.z - f.from.z) * u,
    up: 4 * f.high * u * (1 - u),
    u,
  };
};
/**
 * Fish for a field of holes: where the way runs between two holes one leaps
 * across it, and every third of the others has one that hops to the next.
 */
export const fishIn = (pits: readonly Pit[], way: (z: number) => number): Fish[] =>
  pits.flatMap((p, i) => {
    const next = pits
      .filter((q) => q.x > p.x + 4 && q.x < p.x + 21 && Math.abs(q.z - p.z) < 4)
      .sort((a, b) => a.x - b.x)[0];
    const across = next && p.x < way(p.z) && next.x > way(next.z);
    if (i % 3 && !across) return [];
    const [a, b] = next
      ? [p, next]
      : [
          { x: p.x - p.r * 0.5, z: p.z },
          { x: p.x + p.r * 0.5, z: p.z },
        ];
    return [
      {
        from: { x: a.x, z: a.z },
        to: { x: b.x, z: b.z },
        high: 2.3 + 0.3 * (i % 4),
        every: 3 + 0.35 * (i % 5),
        offset: (i * 1.37) % 3,
      },
    ];
  });

/** A reindeer that comes running up the hill toward the skier. */
export type Reindeer = {
  // Where the two pass each other.
  x: number;
  z: number;
  // How far it weaves to each side on the way there (m); absent: not at all.
  weave?: number;
};
/** How near the middle of a reindeer a skier touches it, across and along (m). */
export const DEER = { across: 1.25, along: 1.9 };
/** Over this height a jump clears a reindeer (m). */
export const DEER_TALL = 2.6;
/** Metres it runs for every metre the skier comes nearer. */
export const DEER_PACE = 0.6;
// It stands until the skier is this near, and gets going over the next metres.
const DEER_SEES = 120;
const DEER_START = 30;
/** Where a reindeer is for a skier at z. It meets everyone at the same place. */
export const deerAt = (d: Reindeer, z: number) => {
  const ahead = clamp(d.z - z, -60, DEER_SEES),
    late = Math.max(0, ahead - DEER_SEES + DEER_START),
    off = DEER_PACE * (ahead - late ** 2 / (2 * DEER_START));
  return { x: d.x + (d.weave ?? 0) * Math.sin(off / 9), z: d.z + off };
};

/** A snowman in the way: s is its size, 1 for one as tall as a grown-up. */
export type Snowman = { x: number; z: number; s: number };
export const snowmanSize = ({ s }: Snowman) => ({ radius: 0.85 * s, height: 2.15 * s });

/** A rope bridge over a gorge: its middle (x) and half its width. */
export type Bridge = { x: number; half: number; start: number; end: number };
