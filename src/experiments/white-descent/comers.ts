// What comes at the skier from ahead: great snowballs that roll down from the
// side and cross the run, avalanches that pour onto it, golden eagles that
// fly up the hill, mountain hares that bound across, and the serows that bolt
// before a snowball does. Like the
// bears and reindeer of traps.ts they are where they are for a skier at a
// given place, so everyone meets them at the same spot and can learn it. But
// a rolling ball does not stop for a skier who does: once under way each
// comes on at CREEP at least. The engine keeps that one number for each, "how
// far it has come", written as the z of a skier who never slowed down.
import { bumpsInto, type Boarder } from "./festival";

type Spot = { x: number; z: number };
/** at: the skier's z when it gets going. */
export type Roller = {
  kind: "ball";
  from: Spot;
  to: Spot;
  // Where it meets the skier, and its radius (m).
  meet: Spot;
  r: number;
  at: number;
  // When it is at the end of its way, and what becomes of it there.
  by: number;
  end: "burst" | "fall";
};
/** An avalanche out of the slope on one side. It stops at x and lies there. */
export type Slide = {
  kind: "slide";
  side: -1 | 1;
  start: number;
  x: number;
  z: number;
  // Half its width along the run (m).
  half: number;
  at: number;
  by: number;
};
export type Eagle = {
  kind: "eagle";
  // Where the two meet, and how high over the snow it flies there (m).
  x: number;
  z: number;
  up: number;
  at: number;
};
/** A serow that stands by the way of a snowball and runs before it comes. */
export type Serow = { kind: "serow"; x: number; z: number; at: number };
/** A mountain hare that sits beside the run and bounds across it. One with a
 *  leg goes on, back and forth between the two places, and turns at each:
 *  leg is how far the skier comes (m) in the time of one way across. */
export type Hare = Pick<Roller, "from" | "to" | "meet" | "at" | "by"> & { kind: "hare"; leg?: number };
/** An owl that waits in a tree and swoops across the way to another. */
export type Owl = {
  kind: "owl";
  // Where the two meet, the tree it waits in, and the one it flies to.
  x: number;
  z: number;
  from: { x: number; z: number };
  to: { x: number; z: number };
  at: number;
};
export type Comer = Roller | Slide | Eagle | Serow | Hare | Owl | Boarder;

/** The least pace at which one that is under way comes on (m/s). */
export const CREEP = 14;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
// A ball gathers speed over the first quarter of its time, then keeps it.
const GATHER = 0.25;
const rolled = (u: number) =>
  (u < GATHER ? (u * u) / (2 * GATHER) : u - GATHER / 2) / (1 - GATHER / 2);
const rolledBack = (share: number) => {
  const d = share * (1 - GATHER / 2);
  return d < GATHER / 2 ? Math.sqrt(2 * GATHER * d) : d + GATHER / 2;
};

/** A ball that meets the skier at (x, z), having set off `lead` metres before. */
export function rollerTo(o: {
  x: number;
  z: number;
  r: number;
  // Where it lies at first and where it ends (x).
  start: number;
  stop: number;
  lead: number;
  // Metres down the run for every metre across it.
  skew?: number;
  end?: Roller["end"];
}): Roller {
  const skew = o.skew ?? 0.36,
    run = Math.abs(o.x - o.start),
    rest = Math.abs(o.stop - o.x),
    at = o.z - o.lead;
  return {
    kind: "ball",
    from: { x: o.start, z: o.z - skew * run },
    to: { x: o.stop, z: o.z + skew * rest },
    meet: { x: o.x, z: o.z },
    r: o.r,
    at,
    by: at + o.lead / rolledBack(run / (run + rest)),
    end: o.end ?? "burst",
  };
}
/** A hare that crosses the skier's way at (x, z), having set off `lead` metres before. */
export function hareTo(o: { x: number; z: number; start: number; stop: number; lead: number }): Hare {
  const { from, to, meet, at, by } = rollerTo({ ...o, r: 0, skew: 0.15 });
  return { kind: "hare", from, to, meet, at, by };
}
/** The share of a leg that a hare takes to turn round. */
const TURN = 0.16;
/** A hare that bounds from side to side of a lane, `wide` to either side of x
 *  at z. As the skier gets there it is `share` of the way over from `side`. */
export function hareRound(o: { x: number; z: number; wide: number; side: number; share: number; leg: number; legs: number }): Hare {
  const at = o.z - (o.legs + TURN + o.share * (1 - TURN)) * o.leg,
    // It starts on the side from which it comes at the last.
    first = o.legs % 2 ? -o.side : o.side;
  return {
    kind: "hare",
    from: { x: o.x + first * o.wide, z: o.z - 0.8 },
    to: { x: o.x - first * o.wide, z: o.z + 0.8 },
    meet: { x: o.x + o.side * o.wide * (1 - 2 * o.share), z: o.z },
    at,
    by: at + o.leg,
    leg: o.leg,
  };
}
/** Where a hare is. u: its share of the way across, 0 or 1 while it sits;
 *  way: how far it has bounded on this one (m); back: whether it is on the
 *  way back; turn: how far it has turned round (0..1). */
export function hareAt(h: Hare, p: number | null) {
  if (!h.leg) return { ...rollerAt(h, p), back: false, turn: 1 };
  const legs = Math.max(0, ((p ?? h.at) - h.at) / h.leg),
    n = Math.floor(legs),
    u = clamp((legs - n - TURN) / (1 - TURN)),
    back = n % 2 === 1,
    s = back ? 1 - u : u,
    dx = h.to.x - h.from.x,
    dz = h.to.z - h.from.z;
  return {
    x: h.from.x + dx * s,
    z: h.from.z + dz * s,
    u,
    way: Math.hypot(dx, dz) * u,
    back,
    turn: n ? clamp((legs - n) / TURN) : 1,
  };
}
/** Where a ball or a hare is for a skier who has come as far as p, or waits (null). */
export function rollerAt(b: Pick<Roller, "from" | "to" | "at" | "by">, p: number | null) {
  const u = p === null ? 0 : clamp((p - b.at) / (b.by - b.at)),
    s = rolled(u),
    dx = b.to.x - b.from.x,
    dz = b.to.z - b.from.z;
  // way: how far it has rolled (m).
  return { x: b.from.x + dx * s, z: b.from.z + dz * s, u, way: Math.hypot(dx, dz) * s };
}
/** How far an avalanche has come: 0 up on the slope, 1 at rest. */
export const slideShare = (s: Slide, p: number | null) =>
  p === null ? 0 : smooth((p - s.at) / (s.by - s.at));
/** Its front (x) at a place along the run: a tongue, longest in the middle. */
export const slideFront = (s: Slide, share: number, z: number) =>
  s.start + (s.x - s.start) * share + s.side * 6 * ((z - s.z) / s.half) ** 2;
/** Metres an eagle flies for every metre the skier comes nearer. */
export const EAGLE_PACE = 0.5;
/** Where an eagle is, its height over the snow (up), and how far off (ahead). */
export function eagleAt(e: Eagle, p: number | null) {
  const ahead = e.z - (p ?? e.at);
  return {
    x: e.x,
    z: e.z + EAGLE_PACE * ahead,
    // Down out of the sky, level as it meets the skier, and up again.
    up: e.up + 24 * smooth((ahead - 40) / 80) + 14 * smooth((-ahead - 4) / 50),
    ahead,
  };
}
/** Metres before they meet that an owl leaves its tree: over 2.5 s. */
export const SWOOP = 64;
/** How high in its tree it sits, and how low it passes (m). */
const PERCH = 5.4;
const LOW = 0.75;
export const owlTo = (o: Pick<Owl, "x" | "z" | "from" | "to">): Owl => ({ kind: "owl", ...o, at: o.z - SWOOP });
/** Where an owl is and its height over the snow (up); fly: 0 in a tree, 1 on
 *  the wing; t: -1 before it sets off, 0 as it meets the skier, 1 when it has
 *  settled in the other tree. */
export function owlAt(o: Owl, p: number | null) {
  const ahead = o.z - (p ?? o.at),
    t = Math.max(-1, Math.min(1, ahead > 0 ? -ahead / SWOOP : -ahead / 34)),
    out = smooth(Math.abs(t)),
    tree = t < 0 ? o.from : o.to;
  return {
    x: o.x + (tree.x - o.x) * out,
    z: o.z + (tree.z - o.z) * out,
    up: LOW + (PERCH - LOW) * smooth(Math.abs(t) * 1.15),
    fly: smooth((1 - Math.abs(t)) * 7),
    t,
  };
}
/** Where a serow is; run: 0 standing, 1 in full flight. */
export function serowAt(s: Serow, p: number | null) {
  const u = p === null ? 0 : clamp((p - s.at) / 70);
  return { x: s.x + 5 * smooth(u), z: s.z + 52 * rolled(u) * (1 - 0.12 * u), run: u > 0 && u < 1 ? smooth(u * 8) * smooth((1 - u) * 5) : 0 };
}
/** Whether a skier with the skis this high over the snow (feet) touches it;
 *  slack: or comes that near to a ball or a hare (m). */
export function strikes(o: Comer, p: number | null, x: number, z: number, feet: number, slack = 0) {
  if (p === null || o.kind === "serow") return false;
  if (o.kind === "boarder") return bumpsInto(o, p, x, z, feet, slack);
  if (o.kind === "ball") {
    const b = rollerAt(o, p);
    return b.u > 0 && b.u < 1 && feet < 1.7 * o.r && Math.hypot(b.x - x, b.z - z) < o.r + 0.35 + slack;
  }
  if (o.kind === "hare") {
    const h = hareAt(o, p);
    return (o.leg || (h.u > 0 && h.u < 1)) && feet < 0.85 && Math.hypot(h.x - x, h.z - z) < 1.2 + slack;
  }
  if (o.kind === "slide") {
    const share = slideShare(o, p);
    if (!share || Math.abs(z - o.z) >= o.half || feet > 2.2) return false;
    return (x - slideFront(o, share, z)) * o.side > 0 && (o.start - x) * o.side > 0;
  }
  if (o.kind === "owl") {
    const w = owlAt(o, p);
    return w.fly > 0 && Math.abs(w.x - x) < 1.3 && Math.abs(w.z - z) < 1.1 && w.up > feet - 0.4 && w.up < feet + 2;
  }
  const e = eagleAt(o, p);
  // From below the skis to over the head, between the tips of its wings.
  return Math.abs(e.x - x) < 1.8 && Math.abs(e.z - z) < 1.2 && e.up > feet - 0.4 && e.up < feet + 2;
}
