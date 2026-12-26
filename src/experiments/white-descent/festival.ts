// The half-pipe of a snow festival, and the animals that ride it from wall to
// wall. The skier bursts through the middle of them. Like all that comes at
// the skier (comers.ts) they go by how far the skier has come, so everyone
// meets them at the same place and can learn their rhythm, and they go on at
// CREEP for one who stops.
export type Pipe = {
  start: number;
  end: number;
  // Metres over which the walls rise at the top and sink away at the end.
  rise: number;
  // How high the walls stand at z (m), where they stand in full.
  tall: (z: number) => number;
  // Where they sink away and rise again, for a crossing on open snow.
  gap?: { from: number; to: number };
};
/** Half the flat floor, and where the lips stand (x). */
export const PIPE_FLOOR = 7;
export const PIPE_LIP = 17;
/** How far up the walls a skier can ride, and how near one outside may come (x). */
export const PIPE_REACH = 14.6;
export const PIPE_FENCE = 27;
// The angle at which a wall ends.
const BEND = 1.15;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};

/** How much of the walls stands at z, 0..1. */
export const pipeShare = (p: Pipe, z: number) =>
  smooth((z - p.start) / p.rise) * smooth((p.end - z) / p.rise) * (p.gap ? 1 - smooth((z - p.gap.from) / p.rise) * smooth((p.gap.to - z) / p.rise) : 1);
/** The height of the pipe over the slope it stands on. */
export function pipeUp(p: Pipe, x: number, z: number) {
  const out = Math.abs(x),
    high = p.tall(z) * pipeShare(p, z);
  // Beyond the lip a bank with room for those who watch, and down again.
  if (out >= PIPE_LIP) return high * smooth((34 - out) / 12);
  const t = clamp((out - PIPE_FLOOR) / (PIPE_LIP - PIPE_FLOOR));
  return (high * (1 - Math.sqrt(1 - (t * Math.sin(BEND)) ** 2))) / (1 - Math.cos(BEND));
}
/** Where a skier at (x, z) is kept: inside the walls, outside them, or
 *  neither. push: how hard the wall turns the skis back, 0..1, toward side. */
export function pipeHold(p: Pipe, x: number, z: number) {
  if (pipeShare(p, z) < 0.5) return null;
  const out = Math.abs(x),
    side = Math.sign(x) || 1;
  if (out < (PIPE_LIP + PIPE_FENCE) / 2) return { side: -side, push: clamp((out - 9) / (PIPE_REACH - 9)), x: side * Math.min(out, PIPE_REACH) };
  return { side, push: clamp((PIPE_FENCE + 6 - out) / 6), x: side * Math.max(out, PIPE_FENCE) };
}

export type Who = "rabbit" | "penguin" | "leopard";
/** How a penguin plays: in a line behind another, round in a ring on its
 *  feet, in leaps with a somersault, spinning on its back, or on its feet on
 *  another's belly. */
export type Play = "train" | "ring" | "leap" | "spin" | "surf";
export type Boarder = {
  kind: "boarder";
  who: Who;
  // Where it is as the skier comes level with it (z).
  z: number;
  // The skier's z when it sets off, and the metres the skier comes in the
  // time it takes from wall to wall.
  at: number;
  leg: number;
  // Where in its swing it is then: 0 in the middle on its way to the right,
  // 1 the same to the left.
  beat: number;
  // How far it goes along the snow from the middle; past the lip it flies.
  reach: number;
  // Metres it comes down the pipe for every one of the skier.
  down: number;
  // Metres between its way there and its way back.
  loop: number;
  // Penguins only.
  play?: Play;
  // Its place in a ring, in turns.
  place?: number;
  // The one it stands on: they go, and are run into, as one.
  on?: Boarder;
  chick?: boolean;
  // On open snow: it weaves down beside this line (x) instead.
  mid?: number;
};
// Along the snow from the middle to the lip.
const WALL = 12.6;
export const PIPE_EDGE = PIPE_FLOOR + WALL;
const across = (s: number) =>
  Math.sign(s) * (Math.min(Math.abs(s), PIPE_FLOOR) + ((PIPE_LIP - PIPE_FLOOR) * Math.sin(BEND * clamp((Math.abs(s) - PIPE_FLOOR) / WALL))) / Math.sin(BEND));
/** How high the champion flies over the lips (m). */
export const CHAMPION = 3;
/** Where it leaves the wall and comes down on it (x). */
export const FLIGHT_EDGE = PIPE_LIP - 0.6;
/** The share of its beat the champion spends in the air. */
const ALOFT = 0.72;

export type Riding = {
  x: number;
  z: number;
  // Height over the snow, or, for one that flies from wall to wall, over the
  // lips: over is set then.
  up: number;
  over: boolean;
  // How far through its flight (0..1), or -1 on the snow.
  air: number;
  // Which way it goes across (-1 or 1), and how fast: 0 as it turns.
  way: number;
  pace: number;
  // How many times it has gone across, for the turns it makes in the air.
  count: number;
  // The champion on the snow: from where it lands (0) to where it takes off
  // (1). The others: from the top of one wall to that of the other.
  swing?: number;
  // Turns about itself as it slides, and head over heels.
  spin?: number;
  flip?: number;
  // Which way one on its feet faces (yaw).
  face?: number;
};
/** Half as wide as a ring of penguins (m), and its turns from wall to wall. */
const RING = 1.9,
  ROUND = 1.3;
/** A leaper's leaps from wall to wall, and how high (m). */
const LEAPS = 3,
  LEAP = 1.5;
/** How high the back of one is that another stands on (m). */
const PERCH = 0.72;
/** Where it is for a skier who has come as far as p. */
export function boarderAt(b: Boarder, p: number | null): Riding {
  const come = p ?? b.at,
    beat = b.beat + (come - b.z) / b.leg,
    z = b.z + b.down * (come - b.z);
  if (b.who === "leopard" && b.mid === undefined) {
    // Up one wall, off its lip, right across over the pipe, and down the other.
    const count = Math.floor(beat + 0.5),
      u = beat + 0.5 - count,
      way = count % 2 ? -1 : 1,
      from = (1 - ALOFT) / 2,
      air = (u - from) / ALOFT;
    if (air >= 0 && air <= 1)
      return { x: way * FLIGHT_EDGE * (2 * air - 1), z, up: CHAMPION * 4 * air * (1 - air), over: true, air, way, pace: 1, count };
    // On the wall: down it, round, and up it again for the next flight.
    const late = u > 0.5,
      swing = late ? (u - 1 + from) / from / 2 : 0.5 + u / from / 2,
      deep = Math.sin(Math.PI * swing);
    return {
      x: (late ? way : -way) * (FLIGHT_EDGE - 7.4 * deep),
      z,
      up: 0,
      over: false,
      air: -1,
      way: -way,
      pace: Math.abs(Math.cos(Math.PI * swing)),
      swing,
      count,
    };
  }
  const a = beat * Math.PI,
    s = b.reach * Math.sin(a),
    over = Math.max(0, Math.abs(s) - PIPE_EDGE);
  const plain: Riding = {
    x: b.mid === undefined ? across(s) - Math.sign(s) * Math.min(0.5, over) : b.mid + s,
    z: z - (b.loop / 2) * Math.cos(a),
    up: over,
    over: false,
    air: over ? 0.5 : -1,
    way: Math.cos(a) < 0 ? -1 : 1,
    pace: Math.abs(Math.cos(a)),
    count: Math.floor(beat + 0.5),
    swing: beat + 0.5 - Math.floor(beat + 0.5),
  };
  if (b.play === "ring") {
    const turn = 2 * Math.PI * ((b.place ?? 0) + beat * ROUND);
    return { ...plain, x: plain.x + RING * Math.cos(turn), z: plain.z + RING * Math.sin(turn), face: Math.atan2(Math.cos(turn), Math.sin(turn)) };
  }
  if (b.play === "leap") {
    // The leap over the middle is the one with the somersault.
    const n = (beat + 0.5) * LEAPS,
      u = n - Math.floor(n),
      middle = ((Math.floor(n) % LEAPS) + LEAPS) % LEAPS === 1;
    return { ...plain, up: LEAP * 4 * u * (1 - u), air: u, flip: middle ? smooth(u) : 0 };
  }
  if (b.play === "spin") return { ...plain, spin: beat * 2 };
  if (b.play === "surf") return { ...plain, up: PERCH };
  return plain;
}
/** How near a skier may pass, and over how much a jump must go (m). */
export const BOARDER: Record<Who, { near: number; tall: number }> = {
  rabbit: { near: 1.15, tall: 1.5 },
  penguin: { near: 1.15, tall: 0.75 },
  leopard: { near: 1.3, tall: 2.4 },
};
/** Whether a skier with the skis this high over the snow runs into it. */
export function bumpsInto(b: Boarder, p: number, x: number, z: number, feet: number, slack = 0) {
  const at = boarderAt(b, p),
    { near } = BOARDER[b.who],
    tall = b.play === "ring" ? 1.6 : BOARDER[b.who].tall;
  // It is the one underneath that is run into.
  if (b.on) return false;
  // Whoever flies from wall to wall is over every head.
  return !at.over && feet < at.up + tall && at.up < feet + 2 && Math.hypot(at.x - x, at.z - z) < near + slack;
}

/** A rabbit at x as the skier comes level with it, on its way to that side. */
export function rabbitAt(z: number, x: number, to: -1 | 1): Boarder {
  const reach = PIPE_EDGE + 1.1,
    a = Math.asin(clamp(x / reach, -1, 1)) / Math.PI;
  return { kind: "boarder", who: "rabbit", z, at: z - 150, leg: 56, beat: to > 0 ? a : 1 - a, reach, down: 0.3, loop: 3 };
}
/** A penguin at x as the skier comes level with it, on its way to that side. */
export function penguinAt(z: number, x: number, to: -1 | 1, play: Play, reach = 15, leg = 80): Boarder {
  const a = Math.asin(clamp(x / reach, -1, 1)) / Math.PI;
  return { kind: "boarder", who: "penguin", z, at: z - 170, leg, beat: to > 0 ? a : 1 - a, reach, down: 0.12, loop: 7, play };
}
/** Penguins one behind the other, the last of them a chick. */
export const train = (z: number, x: number, to: -1 | 1, many: number): Boarder[] =>
  Array.from({ length: many }, (_, i) => {
    const b = penguinAt(z, x, to, "train");
    return { ...b, beat: b.beat - i * 0.065, chick: i === many - 1 };
  });
/** Penguins that dance in a ring, flipper in flipper, across the floor. */
export const ring = (z: number, x: number, to: -1 | 1, many: number): Boarder[] =>
  Array.from({ length: many }, (_, i) => ({ ...penguinAt(z, x, to, "ring", 6, 95), loop: 3, place: i / many }));
/** One on its belly, and a chick on its feet on top. */
export function surfers(z: number, x: number, to: -1 | 1): Boarder[] {
  const under = penguinAt(z, x, to, "train", 17, 70);
  return [under, { ...under, play: "surf", chick: true, on: under }];
}
/** The champion: over the skier's head as the skier comes to z. */
export const championAt = (z: number, ahead = 175): Boarder => ({
  kind: "boarder",
  who: "leopard",
  z,
  at: z - ahead,
  leg: 70,
  // At the top of a flight a little before that, where one still sees it.
  beat: 0.4,
  reach: PIPE_EDGE,
  down: 0.5,
  loop: 0,
});
/** One that comes along down to the finish, weaving beside the line at mid. */
export const besideAt = (who: Who, z: number, mid: number, beat: number, play?: Play): Boarder => ({
  kind: "boarder",
  who,
  z,
  at: z - 270,
  leg: play === "leap" ? 95 : 60,
  beat,
  reach: 1.8,
  down: 0.6,
  loop: 0,
  mid,
  play,
});
