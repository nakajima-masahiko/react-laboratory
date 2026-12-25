import type { Course } from "./courses";
import { family } from "./cubs";
import { monkeyAt } from "./monkeys";
import { pitField } from "./traps";

// BEAR HOLLOW: the second hidden course, a trial. Three kinds of trap, one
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
/** Mother bears with their cubs, between the jumps. Three of the families keep
 *  to one side of the stretch where one lands and runs up to the next lip. The
 *  fourth walks right across just behind a cleft: a jump goes over it. */
const families = [
  family({ x: 10, z: 727, across: 5, along: 2.8, offset: 3 }),
  family({ x: -10, z: 827, across: 5, along: 2.8, offset: 11 }),
  family({ x: 0, z: 901, across: 13, along: 1.6, offset: 21 }),
  family({ x: 10, z: 977, across: 5, along: 2.8, offset: 17 }),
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

const round = (from: number, to: number) => {
  const legs = Math.ceil((to - from) / 60);
  return Array.from({ length: legs + 1 }, (_, i) => ({
    x: hollowRound,
    z: from + ((to - from) * i) / legs,
  }));
};
export const bearHollow: Course = {
  id: "bear-hollow",
  name: "BEAR HOLLOW",
  label: "ベアホロウ",
  note: "クマの通せんぼ、落とし穴、連続ジャンプ、雪玉を投げるサル、親子グマ",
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
  obstacles: () => rocks,
  // Between the bears and the pits, before the jumps, and after them.
  monkeys: [
    monkeyAt(30, 344),
    monkeyAt(-30, 370),
    monkeyAt(30, 636),
    monkeyAt(-30, 660),
    monkeyAt(30, 1068),
    monkeyAt(-30, 1074, -4),
  ],
  bears,
  families,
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
    safe: [...round(122, 272), ...round(392, 564), ...round(682, 1002)],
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
