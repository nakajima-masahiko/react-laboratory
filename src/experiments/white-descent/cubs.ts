// A mother bear with two cubs, wandering on all fours. Each family walks a
// figure of eight on the snow, now slower, now faster, by the clock of the
// run alone: a retry or a replay finds it where it was. Whoever runs into one
// of them is slowed and turned aside like at any bear (traps.ts). The one
// that was hit sits down with a bump, the others wait, and they walk on.
export type Family = {
  // The middle of its figure of eight, and how far it goes to each side
  // across the run and along it (m).
  x: number;
  z: number;
  across: number;
  along: number;
  // Seconds it is ahead of the clock.
  offset: number;
  // The way itself, at equal steps, and its length (m).
  way: readonly { x: number; z: number }[];
  long: number;
};
/** One of the family: 0 is the mother. */
export type Kin = {
  x: number;
  z: number;
  // Where its nose points, one metre long.
  to: { x: number; z: number };
  // How far it has walked (m), and how fast it does now (m/s).
  walked: number;
  pace: number;
};
/** How large each is drawn: 1 is a big male as measured. */
export const SIZE = { mother: 1.35, cub: 0.78 };
// What is touched: a line along the body (half its length), how near it a
// skier comes (m), and over which height a jump clears it.
const BODY = {
  mother: { half: 0.8, near: 1.15, tall: 1.5 },
  cub: { half: 0.4, near: 0.75, tall: 0.9 },
};
export const bodyOf = (i: number) => (i ? BODY.cub : BODY.mother);
/** Metres a second, all in all. */
export const STROLL = 1.35;
/** Seconds a family stands still once one of it was run into. */
export const HALT = 2.6;

const STEPS = 240;
export function family(o: Pick<Family, "x" | "z" | "across" | "along" | "offset">): Family {
  const at = (a: number) => ({ x: o.x + o.across * Math.sin(a), z: o.z + o.along * Math.sin(2 * a) });
  const fine = Array.from({ length: 2001 }, (_, i) => at((i / 2000) * 2 * Math.PI));
  const far = [0];
  for (let i = 1; i < fine.length; i++)
    far.push(far[i - 1] + Math.hypot(fine[i].x - fine[i - 1].x, fine[i].z - fine[i - 1].z));
  const long = far[far.length - 1];
  let k = 0;
  const way = Array.from({ length: STEPS }, (_, i) => {
    const s = (i / STEPS) * long;
    while (far[k + 1] < s) k++;
    const u = (s - far[k]) / (far[k + 1] - far[k]);
    return {
      x: fine[k].x + (fine[k + 1].x - fine[k].x) * u,
      z: fine[k].z + (fine[k + 1].z - fine[k].z) * u,
    };
  });
  return { ...o, way, long };
}
/** The place on the way after so many metres, round and round. */
export function stroll({ way, long }: Family, metres: number) {
  const s = (((metres / long) % 1) + 1) % 1,
    i = Math.floor(s * STEPS) % STEPS,
    u = s * STEPS - Math.floor(s * STEPS),
    a = way[i],
    b = way[(i + 1) % STEPS];
  return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u };
}
// Each cub trots after its mother, falls back and catches up, and strays to
// the side: metres behind her, to the right, and how much both change.
const TRAIL = [
  { back: 2.9, more: 0.5, side: 0.4, stray: 0.3, beat: 0.62, from: 0 },
  { back: 5.1, more: 0.55, side: -0.4, stray: 0.3, beat: 0.47, from: 2 },
];
// Now nearly standing, now quicker: how much, and how often.
const VARY = 0.7,
  BEAT = 0.45;
/** Mother and cubs at a time of the run (s). */
export function kinAt(f: Family, time: number): Kin[] {
  const t = time + f.offset,
    ahead = STROLL * (t - (VARY / BEAT) * Math.sin(BEAT * t)),
    pace = STROLL * (1 - VARY * Math.cos(BEAT * t));
  const one = (walked: number, speed: number, side: number): Kin => {
    const a = stroll(f, walked - 0.4),
      b = stroll(f, walked + 0.4),
      d = Math.hypot(b.x - a.x, b.z - a.z) || 1,
      to = { x: (b.x - a.x) / d, z: (b.z - a.z) / d },
      p = stroll(f, walked);
    return { x: p.x - to.z * side, z: p.z + to.x * side, to, walked, pace: speed };
  };
  return [
    one(ahead, pace, 0),
    ...TRAIL.map((c) => {
      const a = c.beat * t + c.from;
      return one(
        ahead - c.back - c.more * Math.sin(a),
        pace - c.more * c.beat * Math.cos(a),
        c.side + c.stray * Math.sin(1.7 * a),
      );
    }),
  ];
}
/** The point of its body nearest a skier at (x, z). */
export function nearest(k: Kin, i: number, x: number, z: number) {
  const { half } = bodyOf(i),
    u = Math.max(-half, Math.min(half, (x - k.x) * k.to.x + (z - k.z) * k.to.z));
  return { x: k.x + k.to.x * u, z: k.z + k.to.z * u };
}
/** Whom of the family a skier with the skis this high over the snow touches,
 *  or comes that near to (slack, m). */
export function touchedKin(kin: readonly Kin[], x: number, z: number, feet: number, slack = 0) {
  let who = -1,
    best = slack;
  kin.forEach((k, i) => {
    const b = bodyOf(i),
      n = nearest(k, i, x, z),
      gap = Math.hypot(n.x - x, n.z - z) - b.near;
    if (feet >= b.tall || gap >= best) return;
    who = i;
    best = gap;
  });
  return who;
}
/** Whether a skier at z can be near any of it at all. */
export const about = (f: Family, z: number) => Math.abs(z - f.z) < f.along + 4;
