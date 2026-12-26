import type { Course } from "./courses";
import type { Fork, Shaker } from "./bear-tricks";
import { family } from "./cubs";
import { dasher } from "./dash";
import { mate, swing } from "./company";
import { monkeyAt } from "./monkeys";
import { pitField } from "./traps";

// BEAR HOLLOW: the second hidden course. Three kinds of trap, one
// after the other: bears that bar the gaps between the rocks, a field of
// pits, and a row of clefts to be jumped in rhythm. On the left, past all of
// them, there is always a wide and slower way round.
const HALF = 62;
/** The way round: its middle (x), and where it ends toward the traps. */
export const hollowRound = -40;
const EDGE = -25;

/** The rows of rocks with a gap the bears hold: z, middle and half width. */
export const hollowBars = [
  { z: 130, x: 0, half: 12 },
  { z: 195, x: 8, half: 11.5 },
  { z: 265, x: 0, half: 15.5 },
];
const bears = [
  { x: 0, z: 130, reach: 4.2 },
  { x: 8, z: 195, reach: 4.2 },
  // Two side by side: they close in on the middle, and do not quite meet.
  { x: -8.3, z: 265, reach: 3.2 },
  { x: 8.3, z: 265, reach: 3.2 },
];

/** The one way through the pits (x at z). */
export const hollowWay = (z: number) => 8 * Math.sin(((z - 400) / 160) * 2 * Math.PI);
const pits = pitField({
  from: 400,
  to: 560,
  left: -17,
  right: 48,
  deep: 13,
  wide: 8,
  way: hollowWay,
  room: 2.1,
});

/** The lips of the jumps (z), each with a cleft behind it. */
export const hollowLips = Array.from({ length: 7 }, (_, k) => 690 + 50 * k);
const LANE = 19;
/** Mother bears with their cubs, between the jumps. One family keeps to one
 *  side of the stretch where one lands and runs up to the next lip. The other
 *  walks right across just behind a cleft: a jump goes over it. */
const families = [
  family({ x: -10, z: 827, across: 5, along: 2.8, offset: 11 }),
  family({ x: 0, z: 901, across: 13, along: 1.6, offset: 21 }),
];
/** And cubs that romp, their mother further down, so that one sees
 *  her come. */
const broods = [
  { x: 8.6, z: 726, seat: { x: 14.6, z: 734 }, offset: 2 },
  { x: 8.6, z: 976, seat: { x: 14.6, z: 984 }, offset: 7 },
];
const lift = (x: number, z: number) =>
  hollowLips.includes(z)
    ? (z === hollowLips.at(-1) ? 1 : 0.6) * Math.max(0, Math.min(1, (LANE + 9 - Math.abs(x)) / 8))
    : 0;

const rocks: ReturnType<Course["obstacles"]> = [];
for (const { z, x, half } of hollowBars)
  for (const side of [-1, 1])
    for (let i = 0; ; i++) {
      const at = x + side * (half + 1.4 + i * 4.4);
      if (at < EDGE || at > 50) break;
      rocks.push({
        id: rocks.length,
        type: "rock",
        x: Math.round(at * 10) / 10,
        z: z + (i % 2) * 5,
        radius: 1.5,
        height: 2.4 + (i % 3) * 0.7,
      });
    }

/** The fork: on the left a road that winds down through a wood, on the right
 *  the short way straight over the pits. */
export const hollowFork: Fork = {
  signs: 384,
  split: 392,
  join: 566,
  to: 604,
  between: -21,
  half: 8,
  road: (z) => -43 - 8 * Math.sin(((z - 392) / 174) * 3 * Math.PI),
};
/** The bears that shake a tree: one on the road, one before the jumps. Each
 *  has a partner across the run that scares the skier toward it. */
export const hollowShakers: Shaker[] = [
  { x: 15.5, z: 82, to: { x: 9.6, r: 5.2 }, scare: { x: -6, z: 77, from: -9 } },
  { x: hollowFork.road(482) + 9.4, z: 482, to: { x: hollowFork.road(482) + 5.4, r: 3.8 }, scare: { x: -42.3, z: 480, from: -44.8 } },
  { x: 12.4, z: 664, to: { x: 5.4, r: 6.2 }, scare: { x: -7.6, z: 658, from: -10 } },
];
// The wood: firs on both sides of the road, close enough to show its bends,
// and a belt of them between the road and the pits.
const wood: ReturnType<Course["obstacles"]> = [];
for (let row = 0, z = hollowFork.split; z <= hollowFork.join; row++, z += 7.5)
  for (let i = 0; i < 7; i++) {
    const x = -59 + i * 6 + (row % 2) * 3 + Math.sin(row * 5.3 + i * 9.1) * 0.9,
      at = z + Math.sin(row * 3.7 + i * 6.3) * 1.6;
    if (x > -22 || Math.abs(x - hollowFork.road(at)) < hollowFork.half + 1.6) continue;
    // The old way round, straight down, stays open as well.
    if (Math.abs(x - hollowRound) < 2.4) continue;
    // Clear of the cub that sits there.
    if (Math.hypot(x + 30, at - 400) < 5) continue;
    // And of the bear with a tree of its own.
    if (hollowShakers.some((s) => Math.hypot(x - s.x, at - s.z) < 5 || (s.scare && Math.hypot(x - s.scare.x, at - s.scare.z) < 5))) continue;
    wood.push({ id: rocks.length + wood.length, type: "tree", x: Math.round(x * 10) / 10, z: Math.round(at * 10) / 10, radius: 0.5, height: 5 });
  }

const round = (from: number, to: number) => {
  const legs = Math.ceil((to - from) / 60);
  return Array.from({ length: legs + 1 }, (_, i) => ({
    x: hollowRound,
    z: from + ((to - from) * i) / legs,
  }));
};
// Trees that are shaken stand in the way like any other.
const shaken = hollowShakers.map(({ x, z }, i) => ({
  id: rocks.length + wood.length + i,
  type: "tree" as const,
  x,
  z,
  radius: 0.6,
  height: 8,
}));
const hill = [...rocks, ...wood, ...shaken];
export const bearHollow: Course = {
  id: "bear-hollow",
  name: "BEAR HOLLOW",
  label: "ベアホロウ",
  note: "クマの通せんぼ、落とし穴、分かれ道、連続ジャンプ、眠る大グマのジャンプ台、木を揺するクマ、雪玉を投げる子グマ、親子グマ、じゃれ合う子グマ、走って横切るクマ",
  difficulty: "上級",
  secret: true,
  coords: "??° N / ??° E",
  length: 1110,
  half: HALF,
  terrain: (x, z, seed) => {
    const p = (seed % 1000) * 0.013;
    return (
      2800 -
      z * 0.3 +
      Math.sin(z * 0.012 + p) * 1.6 +
      Math.cos(x * 0.016 + z * 0.005 + p) * 1.2 +
      Math.pow(Math.abs(x) / 80, 2) * 9 +
      lift(x, z)
    );
  },
  obstacles: () => hill,
  // Between the bears and the pits, among the pits, before the jumps, and
  // after them. Whoever keeps to the bends of the way through the pits is
  // missed by a few metres, and nobody is hit on the road.
  throwers: "cubs",
  monkeys: [
    monkeyAt(30, 344),
    monkeyAt(-30, 370),
    monkeyAt(24, 436),
    monkeyAt(36, 464),
    monkeyAt(20, 544),
    monkeyAt(30, 636),
    monkeyAt(-30, 660),
    monkeyAt(30, 1068),
    monkeyAt(-30, 1074, -4),
  ],
  bears,
  families,
  broods,
  // Cubs that slide down on their bottoms: one beside the start, two past the
  // rocks on the way round, three in a row past the jumps.
  company: [
    mate("cub", 14, [[26, -4], [42, -5], [58, -7]]),
    ...[0, 1].map((i) => mate("cub", 13 + 5 * i, swing(() => hollowRound, 104 + 5 * i, 286 + 5 * i, 2.8, 2.4 * i))),
    ...[0, 1, 2].map((i) => mate("cub", 13 + 4.5 * i, swing(() => hollowRound, 684 + 5 * i, 1012 + 5 * i, 4, 2.1 * i))),
  ],
  // Between the jumps, where no family wanders.
  sleepers: [
    { x: 8.5, z: 777 },
    { x: -8.5, z: 877 },
  ],
  shakers: hollowShakers,
  // Two cross each other's way just before the finish.
  dashers: [
    dasher({ x: 0, z: 1082, across: 17, lane: 8, to: 1 }),
    dasher({ x: 0, z: 1094, across: 17, lane: -14.5, to: -1 }),
  ],
  // Beside the way through the pits, on both sides by turns.
  warnings: [
    { x: 5.5, z: 393 },
    { x: 0, z: 432 },
    { x: 8.5, z: 476 },
    { x: -1.5, z: 524 },
  ],
  fork: hollowFork,
  pits,
  cracks: hollowLips.map((z, k) => ({
    start: z + 1,
    end: z + (k === hollowLips.length - 1 ? 9 : 6),
    left: -LANE,
    right: LANE,
  })),
  gates: [
    { x: 0, z: 66, half: 8 },
    { x: -8, z: 345, half: 11 },
    { x: -8, z: 630, half: 11 },
    { x: -8, z: 1065, half: 11 },
  ],
  medals: [
    ["gold", 52],
    ["silver", 61],
    ["bronze", 72],
  ],
  cap: { tuck: 28, glide: 22 },
  snow: (x) => (x < EDGE - 3 || x > 50 ? "powder" : "packed"),
  kickers: hollowLips,
  kickerHalf: LANE + 1.5,
  foxes: [],
  routes: {
    safe: [...round(122, 272), ...Array.from({ length: 23 }, (_, i) => 392 + i * 8).map((z) => ({ x: hollowFork.road(z), z })), ...round(682, 1002)],
    fast: [
      { x: 10, z: 122 },
      { x: 10, z: 136 },
      { x: 0, z: 187 },
      { x: 0, z: 201 },
      { x: 0, z: 255 },
      { x: 0, z: 275 },
      ...Array.from({ length: 22 }, (_, i) => 395 + i * 8).map((z) => ({ x: hollowWay(z), z })),
      { x: 0, z: 680 },
      { x: 0, z: 1000 },
    ],
    jumps: hollowLips.map((z) => z - 3),
  },
  sights: [
    { id: "bh-hut", kind: "hut", name: "クマ番の小屋", note: "はちみつのにおいがする", side: -1, z: 300 },
    { id: "bh-snowman", kind: "snowman", name: "穴掘り名人", note: "落とし穴は全部このひとの仕業", side: -1, z: 480 },
    { id: "bh-lookout", kind: "lookout", name: "ジャンプ審判台", note: "採点はいつも甘い", side: -1, z: 840 },
  ],
  stats: { km: "1.1", drop: 330, seconds: 55 },
};
