import { smooth, type Pit } from "./traps";

// Who lives on a frozen lake besides the trout: its lord, a giant huchen that
// swims along under the ice and breaks out of it ahead, and foxes that skate
// hand in hand. The shadow under the ice belongs to a place on the run, the
// leap to the moment the skier got there, the foxes to the clock of the run
// alone: a retry or a replay finds all of them where they were.
type Spot = { x: number; z: number };
export type Lord = {
  // The skier's z from which on its shadow swims ahead, and at which it leaps.
  from: number;
  at: number;
  // Where it breaks out and where it goes in again, and how high it goes (m).
  out: Spot;
  in: Spot;
  high: number;
};
/** Nose to tail, and the holes it leaves (m). */
export const LORD = { long: 9, hole: 3.2 };
/** Metres before its hole the skier is when it breaks out. */
const LEAD = 30;
/** A leap from x to `to`, across the run at z. */
export const lordAt = (from: number, z: number, x: number, to: number, high = 5.6): Lord => ({
  from,
  at: z - LEAD,
  out: { x, z },
  in: { x: to, z: z + 2 },
  high,
});
/** Seconds it is in the air. */
export const breachTime = (l: Lord) => 2 * Math.sqrt((2 * l.high) / 9.81);
/** The middle of its body t seconds into the leap, and where its nose points
 *  (a unit vector: x, up, z). None before and after. */
export function breachAt(l: Lord, t: number | null) {
  const long = breachTime(l);
  if (t === null || t < 0 || t > long) return null;
  const u = t / long,
    dx = l.in.x - l.out.x,
    dz = l.in.z - l.out.z,
    rise = 4 * l.high * (1 - 2 * u),
    d = Math.hypot(dx, rise, dz);
  return {
    x: l.out.x + dx * u,
    z: l.out.z + dz * u,
    up: 4 * l.high * u * (1 - u),
    to: { x: dx / d, up: rise / d, z: dz / d },
    u,
  };
}
/** Its shadow under the ice, for a skier at z: beside the way, then turning to
 *  where it will break out. near: 0 deep down, 1 right under the ice. */
export function shadowAt(l: Lord, z: number) {
  const u = (z - l.from) / (l.at - l.from);
  if (u < 0 || u > 1) return null;
  const side = Math.sign(l.out.x - l.in.x),
    at = (v: number) => ({
      x: l.out.x + side * (1.4 * Math.sin(v * 9) - 3.4) * (1 - smooth((v - 0.55) / 0.45)),
      // Beside the skier for long, then it dashes ahead.
      z: l.from + (l.at - l.from) * v + 14 + (LEAD - 14) * smooth((v - 0.4) / 0.6),
    });
  const a = at(u - 0.01),
    b = at(u + 0.01),
    ahead = Math.atan2(b.x - a.x, b.z - a.z),
    leap = Math.atan2(l.in.x - l.out.x, l.in.z - l.out.z);
  return { ...at(u), heading: ahead + (leap - ahead) * smooth((u - 0.72) / 0.26), near: smooth(u / 0.12) };
}
/** The holes it has broken, t seconds after it leapt. */
export function lordHoles(l: Lord, t: number | null): Pit[] {
  if (t === null) return [];
  const holes = [{ ...l.out, r: LORD.hole }];
  if (t >= breachTime(l)) holes.push({ ...l.in, r: LORD.hole });
  return holes;
}
/** Whether it brushes a skier with the skis this high over the ice (feet). */
export function lordHits(l: Lord, t: number | null, x: number, z: number, feet: number) {
  const b = breachAt(l, t);
  if (!b) return false;
  return [-3.4, -1.7, 0, 1.7, 3.2].some((s) => {
    const up = b.up + s * b.to.up;
    return (
      up > feet - 0.8 &&
      up < feet + 2.6 &&
      Math.hypot(b.x + s * b.to.x - x, b.z + s * b.to.z - z) < 1.1
    );
  });
}

/** Two foxes that hold each other's paws and turn, round a wide circle. */
export type Pair = Spot & {
  // The circle their middle goes round (m), and once round it (s).
  round: number;
  every: number;
  // Seconds they are ahead of the clock.
  offset: number;
};
/** From their middle to each of them (m), and one turn about it (s). */
export const PAIR = { arm: 0.66, turn: 2.6, near: 1, tall: 1.6 };
/** Seconds they sit on the ice once somebody ran into them. */
export const SIT = 2.8;
/** Their middle, and the two, each looking at the other, at a time (s). */
export function pairAt(p: Pair, time: number) {
  const t = time + p.offset,
    a = (t / p.every) * 2 * Math.PI,
    s = (t / PAIR.turn) * 2 * Math.PI,
    x = p.x + p.round * Math.cos(a),
    z = p.z + p.round * Math.sin(a);
  return {
    x,
    z,
    foxes: [1, -1].map((k) => ({
      x: x + k * PAIR.arm * Math.cos(s),
      z: z + k * PAIR.arm * Math.sin(s),
      to: { x: -k * Math.cos(s), z: -k * Math.sin(s) },
    })),
  };
}
/** Whether a skier here runs into one of them, or between their paws. */
export function pairHit(p: Pair, time: number, x: number, z: number, feet: number, slack = 0) {
  if (feet >= PAIR.tall || Math.abs(z - p.z) > p.round + 4) return false;
  const [a, b] = pairAt(p, time).foxes,
    dx = b.x - a.x,
    dz = b.z - a.z,
    u = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(a.x + dx * u - x, a.z + dz * u - z) < PAIR.near + slack;
}

/** A frozen stream out of the lake, down to the finish: a strip of ice, and
 *  two foxes that race the skier on it, side by side. They are company only:
 *  they give way, and nobody runs into them. */
export type Skateway = {
  // Where it begins and ends (z), its middle (x at z) and half its width (m).
  from: number;
  to: number;
  way: (z: number) => number;
  half: number;
  // Where the foxes wait for the skier (z), and the finish they race for.
  wait: number;
  goal: number;
};
export const onSkateway = (s: Skateway, x: number, z: number) =>
  z >= s.from && z <= s.to && Math.abs(x - s.way(z)) < s.half;
/** What a course is covered with here, its frozen stream included. */
export const snowAt = <S>(c: { snow: (x: number, z: number) => S; skateway?: Skateway }, x: number, z: number) =>
  c.skateway && onSkateway(c.skateway, x, z) ? "ice" : c.snow(x, z);
/** Where the first of the two is (z) for a skier at z and this fast (m/s).
 *  They take turns in the lead, and at the end the faster ones win: whoever
 *  comes down in a tuck beats them, whoever stands up does not. */
export function racerAt(s: Skateway, z: number, speed: number) {
  const u = (z - s.wait) / (s.goal - s.wait),
    near = 9.5 + 1.6 * Math.sin(u * 14),
    end = Math.max(-5, Math.min(7, (FOXES - speed) * 1.6)),
    last = smooth((u - 0.68) / 0.3);
  // They set off as the skier comes up, already gliding.
  return Math.max(s.wait, z + 26 * (1 - smooth((z - s.wait + 34) / 44)) + near + (end - near) * last);
}
/** How fast the foxes come over the finish (m/s). */
export const FOXES = 24;
