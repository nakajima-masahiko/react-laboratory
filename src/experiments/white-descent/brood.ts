import { bodyOf, type Kin } from "./cubs";
import { smooth } from "./traps";

// Two cubs that romp while their mother sits by and watches. They wrestle on
// their hind legs, one topples over, the other is upon it, and they start
// again the other way round. Whoever runs into a cub brings her over in a
// hurry: she looks after it, eyes the skier, and goes back to her place. All
// of it follows the clock of the run and the moment of the bump alone.
export type Brood = {
  // Where the cubs romp, and where their mother sits.
  x: number;
  z: number;
  seat: { x: number; z: number };
  // Seconds the romp is ahead of the clock.
  offset: number;
};
/** Seconds after a bump: she sets off, is there, leaves, and sits again. */
export const RUSH = { off: 0.1, there: 1.6, leaves: 5, back: 9.4 };
/** When the cubs are at it again. */
const AGAIN = 5.6;
/** How far from the cubs' middle she stops (m). */
const BESIDE = 2.7;
const ROUND = 9;

/** What each is up to, for the drawing. */
export type Romp = {
  // A cub: 0 on its hind legs, 1 rolled on its back; upon the other, 0..1.
  down: number[];
  upon: number[];
  // How much they are at it: 0 while they have stopped.
  play: number;
  // The mother: 1 sitting.
  sits: number;
};
/** Mother and cubs at a time of the run, with whom was run into and when. */
export function broodAt(b: Brood, time: number, met: { who: number; time: number } | null): { kin: Kin[]; romp: Romp } {
  const since = met ? time - met.time : -1,
    // The romp stops for a while where it was.
    held = since < 0 ? 0 : Math.min(since, AGAIN),
    t = time - held + b.offset,
    turn = Math.floor(t / ROUND),
    v = t - turn * ROUND,
    fall = smooth((v - 4.6) / 0.35) * (1 - smooth((v - 7.6) / 0.7)),
    loser = ((turn % 2) + 2) % 2;
  const a = 0.3 * t + 0.35 * Math.sin(0.9 * t) + b.offset,
    out = 0.64 + 0.1 * Math.sin(3.1 * t) * (1 - fall);
  const cubs = [0, 1].map((i): Kin => {
    const side = i ? 1 : -1;
    return {
      x: b.x + side * out * Math.cos(a),
      z: b.z + side * out * Math.sin(a),
      to: { x: -side * Math.cos(a), z: -side * Math.sin(a) },
      walked: 0,
      pace: 0,
    };
  });
  // The mother: straight to them, and back the same way.
  const dx = b.x - b.seat.x,
    dz = b.z - b.seat.z,
    far = Math.hypot(dx, dz),
    way = far - BESIDE,
    rush = met && met.who > 0 ? since : -1,
    go = smooth((rush - RUSH.off) / (RUSH.there - RUSH.off)),
    home = smooth((rush - RUSH.leaves - 0.4) / (RUSH.back - RUSH.leaves - 0.4)),
    // About she turns, and about again once she is there.
    spin = Math.PI * (smooth((rush - RUSH.leaves) / 0.7) + smooth((rush - RUSH.back) / 0.7)),
    c = Math.cos(spin),
    s = Math.sin(spin),
    ux = dx / far,
    uz = dz / far;
  const slope = (u: number, long: number) => (u > 0 && u < 1 ? (6 * u * (1 - u) * way) / long : 0);
  const mother: Kin = {
    x: b.seat.x + ux * way * (go - home),
    z: b.seat.z + uz * way * (go - home),
    to: { x: ux * c - uz * s, z: uz * c + ux * s },
    walked: way * (go + home),
    pace:
      slope((rush - RUSH.off) / (RUSH.there - RUSH.off), RUSH.there - RUSH.off) +
      slope((rush - RUSH.leaves - 0.4) / (RUSH.back - RUSH.leaves - 0.4), RUSH.back - RUSH.leaves - 0.4),
  };
  return {
    kin: [mother, ...cubs],
    romp: {
      down: [0, 1].map((i) => (i === loser ? fall : 0)),
      upon: [0, 1].map((i) => (i === loser ? 0 : fall)),
      play: since < 0 ? 1 : 1 - smooth(since / 0.2) * (1 - smooth((since - AGAIN + 0.4) / 0.4)),
      sits: rush < 0 ? 1 : 1 - smooth(rush / 0.3) * (1 - smooth((rush - RUSH.back - 0.5) / 0.8)),
    },
  };
}
/** Whether a skier at z can be near any of them at all. */
export const aboutBrood = (b: Brood, z: number) => Math.abs(z - b.z) < 9 + bodyOf(0).half;
