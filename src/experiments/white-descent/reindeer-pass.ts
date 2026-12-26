import type { Course } from "./courses";
import { gridCentre, type Grid } from "./grid";
import { mate, swing } from "./company";
import { monkeyAt } from "./monkeys";
import { pitField, smooth, type Bridge, type Reindeer, type Snowman } from "./traps";

// REINDEER PASS: the fourth hidden course. Rows of snowmen to be threaded,
// three rope bridges over deep gorges, and reindeer that come running up the
// hill the other way, on the second bridge too. The third has lost some of
// its planks. On the left, past all of it, there is always a wide and slower
// way round: the gorges end before it.
const LENGTH = 1280;
const HALF = 62;
/** The way round: its middle (x). */
export const passRound = -40;
const EDGE = -27;

const DECK = 4.5;
export const passBridges: Bridge[] = [
  { x: 0, half: DECK, start: 380, end: 450 },
  { x: 6, half: DECK, start: 850, end: 940 },
  { x: 0, half: DECK, start: 1050, end: 1120 },
];
// How far right of a bridge's middle the wide snow on the left ends.
const BANK = -21;
const DEEP = 42;
// Nobody stands on the very edge, where the snow already is a wall (m).
const SAFE = 0.02;

// The slope down the fall line at z, linear in between. A bridge hangs: down
// steeply at first, and nearly level at its far end.
const slopes = [
  [-100, 0.3],
  [0, 0.34],
  [60, 0.36],
  [300, 0.3],
  ...passBridges.flatMap(({ start, end }) => [
    [start - 10, 0.3],
    [start, 0.38],
    [end, 0.18],
    [end + 30, 0.32],
  ]),
  [LENGTH, 0.32],
  [LENGTH + 300, 0.3],
];
/** Metres dropped from z = -100 to z. */
export const passDrop = (z: number) => {
  let sum = 0;
  for (let i = 0; i + 1 < slopes.length; i++) {
    const [a, s] = slopes[i],
      [b, t] = slopes[i + 1],
      to = Math.min(z, b);
    if (to <= a) break;
    sum += s * (to - a) + ((t - s) / (b - a)) * ((to - a) ** 2 / 2);
  }
  return sum;
};

const span = (from: number, to: number, step: number) =>
  Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
const LIP = 1.5;
const rows = [
  ...new Set([
    ...span(-100, LENGTH + 300, 10),
    ...passBridges.flatMap(({ start, end }) => [
      ...span(start, end, 5),
      start + LIP,
      end - LIP,
    ]),
  ]),
].sort((a, b) => a - b);
// The mesh shifts sideways to lie under each bridge.
const under = (z: number) =>
  passBridges.reduce(
    (x, b) => x + b.x * smooth((z - b.start + 40) / 35) * smooth((b.end + 40 - z) / 35),
    0,
  );
const grid: Grid = {
  columns: [
    ...span(-400, -40, 10),
    -32, -26, BANK, BANK + 1.5, -12,
    -DECK - 0.3, -DECK, 0, DECK, DECK + 0.3,
    ...span(10, 400, 10),
  ],
  rows,
  centres: rows.map(under),
};
const within = (z: number) => passBridges.find((b) => z > b.start && z < b.end);
const snowline: NonNullable<Course["terrain"]> = (x, z, seed) => {
  const p = (seed % 1000) * 0.013;
  // Every row is level across a bridge and the snow before it.
  const calm = Math.max(
    0,
    ...passBridges.map((b) => smooth((z - b.start + 30) / 20) * smooth((b.end + 30 - z) / 20)),
  );
  return (
    2600 -
    passDrop(z) +
    (1 - calm) * (Math.sin(z * 0.012 + p) * 0.8 + Math.cos(x * 0.016 + z * 0.005 + p) * 1.2) +
    (Math.abs(x) / 80) ** 2 * 9 * (1 - 0.8 * calm)
  );
};
// How far down the gorge lies at u, across from the bridge's middle.
const gorge = (x: number, z: number, u: number) =>
  DEEP * smooth((u - BANK) / 1.5) + 2.5 * Math.sin(x * 0.11 + z * 0.23) * smooth((u - BANK) / 1.5);
/** The bottom of the gorges, under the bridges too: what is drawn there. */
export const passBed: NonNullable<Course["terrain"]> = (x, z, seed) => {
  const b = within(z);
  if (!b) return snowline(x, z, seed);
  const u = x - b.x;
  // A low bank keeps the way round from the edge. It rises gently from both
  // ends: as a step it would throw whoever crosses it into the air.
  const rise = smooth((z - b.start - LIP) / 20) * smooth((b.end - LIP - z) / 20),
    bank = 1.2 * rise * smooth((u + 27) / 5) * (u > BANK ? 0 : 1);
  return snowline(x, z, seed) + bank - gorge(x, z, u);
};
const terrain: NonNullable<Course["terrain"]> = (x, z, seed) => {
  const b = within(z);
  // The deck hangs level from side to side.
  return b && Math.abs(x - b.x) <= b.half + 1e-6 ? snowline(b.x, z, seed) : passBed(x, z, seed);
};

/** The gaps in the rows of snowmen: z, middle and half width. */
export const passRows = [
  { z: 120, x: -7, half: 4.6 },
  { z: 168, x: 7, half: 4.6 },
  { z: 216, x: -3.5, half: 4.6 },
  { z: 264, x: 6, half: 4.6 },
  // One before the crowd and one after it: no straight way leads through both.
  { z: 702, x: -7.5, half: 4.6 },
  { z: 822, x: 5, half: 4.6 },
];
/** The one way through the crowd of snowmen (x at z). It keeps off the strip
 *  that freezes at night (weather.ts), and swings across below it. */
export const passWay = (z: number) =>
  -7.5 + 2.6 * Math.sin(((z - 725) / 70) * 2 * Math.PI) * (1 - smooth((z - 755) / 20)) + 12 * smooth((z - 755) / 50);
const snowmen: Snowman[] = [
  ...passRows.flatMap(({ z, x, half }, row) => {
    const list: Snowman[] = [];
    for (const side of [-1, 1])
      for (let i = 0; ; i++) {
        const at = x + side * (half + 0.9 + i * 3.1);
        if (at < (row === 4 ? -16 : EDGE + 4) || at > 52) break;
        // The first few beside every other gap are children: a jump clears them.
        const child = row < 4 && row % 2 === 1 && side < 0 && i < 4;
        list.push({
          x: Math.round(at * 10) / 10,
          z: z + (i % 2) * 1.4,
          s: child ? 0.45 : Math.round((0.95 + 0.17 * Math.sin(row * 5.1 + i * 2.3)) * 100) / 100,
        });
      }
    return list;
  }),
  ...pitField({
    from: 715,
    to: 805,
    left: -20,
    right: 50,
    deep: 11,
    wide: 7.5,
    way: passWay,
    room: 1.3,
  }).map(({ x, z, r }) => ({ x, z, s: Math.round((r - 1.15) * 100) / 100 })),
];

/** The herd on the open slope, then two on the second bridge, then the last. */
export const passDeer: Reindeer[] = [
  { x: 0, z: 510, weave: 1.5 },
  { x: -8, z: 533, weave: 2 },
  { x: 8, z: 536, weave: 2 },
  { x: 1, z: 560, weave: 2.5 },
  { x: 13, z: 564, weave: 2 },
  { x: -10, z: 582, weave: 2 },
  { x: -2, z: 604, weave: 2 },
  { x: 7, z: 607, weave: 2 },
  { x: 8.5, z: 870 },
  { x: 3.5, z: 918 },
  { x: 0, z: 1162, weave: 1 },
  { x: -7, z: 1164, weave: 1 },
  { x: 7, z: 1164, weave: 1 },
];

/** Where planks are missing: from, to. */
export const passHoles = [1072, 1098].map((start) => ({ start, end: start + 3 }));

const firs: ReturnType<Course["obstacles"]> = [
  [28, 40], [42, 62], [-30, 60], [-52, 84], [36, 90], [50, 300],
  [30, 482], [44, 506], [33, 550], [48, 590], [-54, 500], [-56, 570],
  [29, 634], [45, 652], [-55, 650], [34, 975], [48, 995], [-56, 985],
  [30, 1150], [44, 1180], [-54, 1170], [36, 1208],
].map(([x, z], id) => ({ id, type: "tree" as const, x, z, radius: 0.48, height: 7 }));

const round = (from: number, to: number) => {
  const legs = Math.ceil((to - from) / 60);
  return Array.from({ length: legs + 1 }, (_, i) => ({
    x: passRound,
    z: from + ((to - from) * i) / legs,
  }));
};
const line = (points: [number, number][]) => points.map(([x, z]) => ({ x, z }));

export const reindeerPass: Course = {
  id: "reindeer-pass",
  name: "REINDEER PASS",
  label: "トナカイ峠",
  note: "雪だるまのそりとの競走、つり橋、走ってくるトナカイ、雪だるまの関所、雪玉を投げるサル",
  difficulty: "上級",
  secret: true,
  coords: "??° N / ??° E",
  length: LENGTH,
  half: HALF,
  terrain,
  bed: passBed,
  grid,
  bridges: passBridges,
  narrows: passBridges.map(({ x, half, start, end }) => ({
    // From the very first of the drop: skis that stood on the side of the deck
    // would be thrown up it.
    start,
    end,
    ledges: [
      { kind: "narrow" as const, left: () => x - half + SAFE, right: () => x + half - SAFE },
      { kind: "wide" as const, left: () => -HALF - 1, right: () => x + BANK - SAFE },
    ],
    back: [
      { x, z: start - 24 },
      { x: passRound, z: start - 24 },
      // Enough of it: past the gorge.
      { x: passRound, z: end + 8 },
    ],
  })),
  // The sleigh: off from the start with the skier, down the whole of the way
  // round, and back to race them to the finish.
  company: [
    mate(
      "sleigh",
      19,
      [[28, -5], [62, -6.5], [96, -21], [130, -42], ...swing(() => -45, 170, 1135, 1.2), [1166, -38], [1196, -21], [1226, -14], [1280, -12], [1312, -11]],
      LENGTH,
    ),
  ],
  // Before the first and the last bridge, and down to the finish.
  monkeys: [
    monkeyAt(30, 342),
    monkeyAt(30, 1016),
    monkeyAt(30, 1238),
    monkeyAt(-30, 1244, -4),
  ],
  obstacles: () => firs,
  snowmen,
  reindeer: passDeer,
  cracks: passHoles.map((h) => ({ ...h, left: -DECK, right: DECK })),
  gates: [
    { x: 0, z: 62, half: 9 },
    { x: -6, z: 320, half: 17 },
    { x: -10, z: 662, half: 13 },
    { x: -10, z: 995, half: 13 },
    { x: -10, z: 1212, half: 13 },
  ],
  medals: [
    ["gold", 57],
    ["silver", 68],
    ["bronze", 84],
  ],
  cap: { tuck: 28, glide: 22 },
  snow: (x) => (x < EDGE || x > 52 ? "powder" : "packed"),
  cliff: () => "rock",
  // Blue dusk at the bottom of the gorges.
  shade: (x, z) => {
    const b = within(z);
    return b && x - b.x > BANK + 1 ? 0.5 : 0;
  },
  // Nothing grows on the walls of a gorge.
  treeless: (z) => passBridges.some((b) => z > b.start - 6 && z < b.end + 6),
  kickers: [],
  foxes: [],
  routes: {
    safe: [
      ...round(112, 268),
      ...round(376, 610),
      ...round(710, 944),
      ...round(1046, 1166),
      // Straight again before the finish.
      ...line([[-20, 1190], [0, 1232]]),
    ],
    fast: [
      ...passRows.map(({ x, z }) => ({ x, z })),
      ...line([[0, 370], [0, 455], [4, 508], [4, 550], [5, 566], [3, 590]]),
      ...span(720, 804, 6).map((z) => ({ x: passWay(z), z })),
      ...line([[4, 840], [4, 874], [8, 900], [8, 922], [6, 944], [0, 1040], [0, 1125], [3.5, 1156], [3.5, 1168]]),
    ],
    jumps: passHoles.map((h) => h.start - 3.5),
  },
  sights: [
    { id: "rp-snowman", kind: "snowman", name: "雪だるまの親方", note: "ここの雪だるまは全部弟子", side: -1, z: 190 },
    { id: "rp-hut", kind: "hut", name: "橋守の小屋", note: "板は明日直すと言い続けている", side: -1, z: 690 },
    { id: "rp-bell", kind: "bell", name: "トナカイの鐘", note: "鳴ると群れが帰ってくる", side: -1, z: 1020 },
  ],
  stats: { km: "1.3", drop: 380, seconds: 60 },
};
/** The middle of the mesh (x at z), for checks. */
export const passCentre = (z: number) => gridCentre(grid, z);
