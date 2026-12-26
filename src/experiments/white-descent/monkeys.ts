// Japanese macaques that sit beside the plain stretches of a course and throw
// snowballs at whoever comes down. A ball flies up the hill at 45 degrees to
// the fall line and comes down where the skier will be on going straight on:
// whoever turns once it is thrown, or jumps as it comes, is clear of it. Like the snow
// of comers.ts it comes with the skier's own way down, so it is thrown at the
// same distance whatever the speed, and flies on at CREEP for one who stops.
import { CREEP } from "./comers";

export type Monkey = {
  // Where it sits.
  x: number;
  z: number;
  // How far beside the skier's lane it aims: two at once leave one way out.
  off: number;
  // How far up a tree it clings (m); absent: it sits on the snow.
  up?: number;
};
/** A ball in the air: from whom to where, and how far the skier has come. */
export type Throw = {
  from: { x: number; z: number; up?: number };
  to: { x: number; z: number };
  // The skier's z as it was thrown, and by now.
  at: number;
  p: number;
};
/** Metres before they meet that a ball is thrown: over 2.5 s at 28 m/s. */
export const THROW = 72;
/** The least and the most a monkey throws across the run (m). */
export const NEAR = 12;
export const FAR = 46;
/** The ball, drawn and felt (m). */
export const BALL = 0.42;
/** How far below the hand it ends, and how high it flies (m). */
const HAND = 1.7;
const HIT = 0.5;
const ARC = 6;
/** Where it is down in the snow, as a share of its way. */
export const DOWN = 1.02;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Easy turns past the monkeys: a way (x at z) every 24 m that swings to both
 *  sides of the line between two points, back on it at both ends. */
export function weave(a: { x: number; z: number }, b: { x: number; z: number }, turns: number, wide = 3.5) {
  const n = Math.round((b.z - a.z) / 24);
  return Array.from({ length: n + 1 }, (_, i) => ({
    x: a.x + ((b.x - a.x) * i) / n + wide * Math.sin((2 * Math.PI * turns * i) / n),
    z: a.z + ((b.z - a.z) * i) / n,
  }));
}
/** One that throws at a skier in the middle of the run as they come to z. */
export const monkeyAt = (x: number, z: number, off = 0): Monkey => ({ x, z: z + Math.abs(x), off });

/** Where a ball for a skier who will be in this lane (x) comes down. */
export function aim(m: Monkey, x: number) {
  const to = x + m.off;
  return { x: to, z: m.z - Math.abs(m.x - to) };
}
/** The ball a monkey throws at a skier at z bound for x, if this is the moment. */
export function throwAt(m: Monkey, x: number, z: number): Throw | null {
  const to = aim(m, x),
    across = Math.abs(m.x - to.x),
    late = z - (to.z - THROW);
  if (late < 0 || late > 2 || across < NEAR || across > FAR) return null;
  return { from: { x: m.x, z: m.z, ...(m.up ? { up: m.up } : {}) }, to, at: z, p: z };
}
// Metres of the way down from which a monkey reads where the skier is going.
const READ = 10;
/** The last metres skied: what a monkey sees of the skier. */
export class Way {
  private past: { x: number; z: number }[] = [];
  clear() {
    this.past = [];
  }
  add(x: number, z: number) {
    const last = this.past.at(-1);
    // Set back, or on past something: a new way.
    if (last && (z < last.z - 0.5 || z > last.z + 5)) this.clear();
    if (this.past.length && z < this.past.at(-1)!.z + 1) return;
    this.past.push({ x, z });
    if (this.past.length > READ + 1) this.past.shift();
  }
  /** The lane (x) the skier will be in this many metres further down. */
  ahead(metres: number) {
    const a = this.past[0],
      b = this.past.at(-1);
    if (!a || !b) return 0;
    const drift = b.z > a.z ? clamp((b.x - a.x) / (b.z - a.z), -0.3, 0.3) : 0;
    return b.x + drift * metres;
  }
}
/** The ball dt seconds later, with the skier at z. */
export const fly = (t: Throw, z: number, dt: number): Throw => ({ ...t, p: Math.max(z, t.p + CREEP * dt) });
/** Where a ball is, its height over the snow (up) and its share of the way (u). */
export function ballAt(t: Throw) {
  const u = Math.max(0, (t.p - t.at) / (t.to.z - t.at)),
    hand = HAND + (t.from.up ?? 0);
  return {
    x: t.from.x + (t.to.x - t.from.x) * u,
    z: t.from.z + (t.to.z - t.from.z) * u,
    up: Math.max(0, hand + (HIT - hand) * u + 4 * ARC * u * (1 - u)),
    u,
  };
}
/** Whether it hits a skier whose skis are this high over the snow (feet): from
 *  the shins up, so that a small hop is enough. */
export function hits(t: Throw, x: number, z: number, feet: number) {
  const b = ballAt(t);
  return b.u < DOWN && Math.hypot(b.x - x, b.z - z) < 1 && b.up > feet + 0.35 && b.up < feet + 2;
}
/** Where a monkey sits (x) with a skier at (x, z): it scampers out of the way,
 *  unless it is up in a tree. */
export function seat(m: Monkey, x: number, z: number) {
  if (m.up) return m.x;
  const side = Math.sign(m.x) || 1,
    t = clamp((22 - Math.abs(m.z - z)) / 14, 0, 1);
  return side * Math.max(Math.abs(m.x), side * x + 5 * t * t * (3 - 2 * t));
}
