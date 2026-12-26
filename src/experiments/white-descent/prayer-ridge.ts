import type { Course } from "./courses";
import { mate } from "./company";
import type { Grid } from "./grid";
import { smooth } from "./traps";

// PRAYER RIDGE: the fourth course of the world tour, in the Himalayas, 1.3 km
// and about 55 seconds. A crest that winds high over a sea of clouds, from one line of
// prayer flags to the next: past yaks that climb the other way, on the left of
// a white stupa, as one ought to, through towers of ice where somebody with
// large feet looks out, a camp where red pandas sit on the tents, and a lane of
// golden wheels that turn as one goes by, and over a jump to the monastery.
const LENGTH = 1300;
/** How much further down the monastery lies than in the 30 s trial. */
export const FURTHER = LENGTH - 780;
const HALF = 42;
const smoothly = (from: number, to: number, z: number) => smooth((z - from) / (to - from));
const hold = (v: number) => Math.max(0, Math.min(1, v));

// The slope down the fall line at z, linear in between.
const slopes = [
  [-100, 0.24],
  [0, 0.35],
  [220, 0.34],
  [420, 0.36],
  [560, 0.36],
  [700, 0.33],
  [860, 0.3],
  [1010, 0.34],
  [1120, 0.38],
  [1180, 0.32],
  [1250, 0.2],
  [LENGTH, 0.13],
  [LENGTH + 40, 0.02],
  [LENGTH + 400, 0.02],
];
const drop = (z: number) => {
  let y = 0;
  for (let i = 0; i + 1 < slopes.length; i++) {
    const [a, s] = slopes[i],
      [b, t] = slopes[i + 1],
      to = Math.min(z, b);
    if (to <= a) break;
    y += s * (to - a) + ((t - s) / (b - a)) * ((to - a) ** 2 / 2);
  }
  return y;
};
/** Height of the snow on the crest; the clouds lie about 0. */
export const ridgeLine = (z: number) => 62 + drop(LENGTH) - drop(z);
/** Where the crest runs. */
export const ridgeX = (z: number) => 19 * Math.sin(((z - 60) * 2 * Math.PI) / 290) * smoothly(50, 150, z) * (1 - smoothly(1020, 1160, z));
/** The way it heads there (rad). */
export const ridgeTurn = (z: number) => Math.atan2(ridgeX(z + 0.5) - ridgeX(z - 0.5), 1);

export const ridgeJump = 1132;
/** The stupa stands on the crest here; one passes on its left. */
export const STUPA = { z: 372, off: 9 };
/** The yaks climb on this side of the rope, and meet the skier about here. */
export const CARAVAN = { z: 176, off: -10.6 };

/** The towers of ice, the camp and the lane of wheels, from and to. */
export const SERACS = { from: 536, to: 704 };
export const CAMP = { from: 724, to: 852 };
export const WHEELS = { from: 880, to: 1012, off: 11 };
const between = ({ from, to }: { from: number; to: number }, z: number, ease = 24) => smoothly(from - ease, from, z) * (1 - smoothly(to, to + ease, z));

/** How wide the crest is on each side before it falls to the clouds. */
const crest = (z: number) => 17 + 5 * smoothly(330, 360, z) * (1 - smoothly(384, 414, z)) + 11 * between(CAMP, z) + 46 * smoothly(1150, 1250, z);
const terrain: NonNullable<Course["terrain"]> = (x, z, seed) => {
  const p = (seed % 1000) * 0.013,
    side = x - ridgeX(z),
    far = Math.abs(side),
    edge = crest(z) + 3 * Math.sin(z * 0.06 + (side > 0 ? 2 : 0)) * (1 - smoothly(1140, 1200, z)),
    rough = 0.1 + 0.9 * smooth((far - 13) / 8),
    out = Math.max(0, far - edge);
  return Math.max(
    -30,
    ridgeLine(z) +
      (z === ridgeJump ? 2 * hold((9 - far) / 3) : 0) +
      rough * (1 - smoothly(1180, 1240, z)) * (Math.sin(z * 0.023 + p) * 0.5 + Math.cos(x * 0.05 + z * 0.013 + p) * 0.8) -
      1.75 * Math.min(out, 18) -
      Math.max(0.95, ridgeLine(z) / 270) * Math.max(0, out - 18) -
      Math.max(0, z - LENGTH - 150) * 1.2,
  );
};
const span = (from: number, to: number, by = 10) => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => from + i * by);
const rows = [...span(-100, 1120), ridgeJump, ridgeJump + 2.5, ...span(1140, LENGTH + 300)];
const grid: Grid = { columns: [...span(-420, -100, 20), ...span(-90, -40), -32, -27, -22, -18, -14, -9, -4, 0, 4, 9, 14, 18, 22, 27, 32, ...span(40, 90), ...span(100, 420, 20)], rows, centres: rows.map(ridgeX) };

/** How far to each side one can ski: the ropes along the crest. */
export const ridgeLane = (z: number): [number, number] => {
  const past = smoothly(338, 362, z) * (1 - smoothly(382, 406, z)),
    yaks = smoothly(96, 124, z) * (1 - smoothly(226, 254, z)),
    wide = 4 * smoothly(1160, 1220, z) - 2.5 * between(SERACS, z) - 1.5 * between(CAMP, z) - 4.6 * between(WHEELS, z);
  return [ridgeX(z) - 13 - wide + 5 * yaks, ridgeX(z) + 13 + wide - 9.4 * past];
};

const on = (z: number, side: number) => ({ x: ridgeX(z) + side, z });
/** Towers of ice on the way, and what the camp has piled up there. */
export const icicles = [[556, 0.5, 2.1], [606, -1, 2.2], [672, 3, 2.1]].map(([z, side, radius]) => ({ ...on(z, side), radius }));
export const piles = [[742, 0, 1.9], [796, 0.5, 1.9]].map(([z, side, radius]) => ({ ...on(z, side), radius }));
// Mounds of carved stones, each with a way round on both sides.
const stones = (
  [
    [92, 0, 1.7, 2.3], [262, 0.5, 1.9, 2.6], [312, -1, 1.8, 2.4], [452, 0, 2, 2.8], [506, 1, 1.9, 2.6],
    [292, 16, 1.4, 1.8], [428, -16, 1.5, 2], [480, 16, 1.5, 2], 
  ] as const
).map(([z, side, radius, height], id) => ({ id, type: "rock" as const, ...on(z, side), radius, height }));

const gates: [number, number, number][] = [
  [92, 6, 4], [176, 0, 5], [262, 6, 4], [312, -6, 4], [STUPA.z, -4.5, 6], [452, -6, 4], [506, 6, 4], [556, 6.2, 3.8], [606, -6.4, 3.8], [672, -4.5, 5], [742, -6.4, 4], [796, 6.6, 4], [892, -4, 4], [962, -3.6, 4], [1032, 0, 6], [1226, 0, 8],
];

export const prayerRidge: Course = {
  id: "prayer-ridge",
  name: "PRAYER RIDGE",
  label: "雲の上の祈りの尾根",
  note: "五色の旗がはためく雲の上の尾根を、ヤクとすれ違い、氷の塔とイエティの足あとを抜けて僧院へ",
  difficulty: "中級",
  coords: "28° N / 87° E",
  length: LENGTH,
  half: HALF,
  terrain,
  grid,
  cliff: () => "rock",
  lane: ridgeLane,
  world: true,
  himal: true,
  centre: ridgeX,
  drifts: 84,
  treeless: () => true,
  company: [
    {
      ...mate("yak", 13, [
        ...([[14, 1.5], [50, -2], [92, 6.5], [130, 3], [176, 1], [220, 3], [262, 6.5], [288, 0], [312, -6.5], [342, -5], [372, -4.5], [410, -4], [452, -6.5], [480, 0], [506, 6.5], [540, 4], [556, 5.5], [606, -6], [640, -3]] as const).map(([z, side]): [number, number] => [z, ridgeX(z) + side]),
      ]),
      size: 0.95,
    },
    // Whoever left those prints slides on from here on the seat of its fur.
    mate("yeti", 15, [
      ...([[704, 3], [742, -5.6], [770, 0], [796, 6], [840, 3], [892, -3], [930, 2], [962, -3], [1000, 2], [1032, -2], [1080, 2]] as const).map(([z, side]): [number, number] => [z, ridgeX(z) + side]),
      // It does not jump: past the end of the lip.
      [ridgeJump, ridgeX(ridgeJump) - 10.5], [1165, -6], [1200, 3], [1260, -2], [LENGTH + 20, -5],
    ]),
  ],
  obstacles: () => [
    ...stones,
    ...icicles.map((o, i) => ({ id: 100 + i, type: "rock" as const, ...o, height: 6 })),
    ...piles.map((o, i) => ({ id: 110 + i, type: "rock" as const, ...o, height: 2 })),
  ],
  cracks: [],
  gates: gates.map(([z, side, half]) => ({ ...on(z, side), half })),
  medals: [
    ["gold", 60],
    ["silver", 69],
    ["bronze", 85],
  ],
  cap: { tuck: 27, glide: 23 },
  snow: () => "packed",
  kickers: [ridgeJump],
  kickerHalf: 7,
  foxes: [],
  routes: {
    // Beside the jump.
    safe: [on(1120, -10.5), on(1140, -10.5)],
    fast: [],
    jumps: [],
  },
  sights: [
    { id: "pr-lookout", kind: "lookout", name: "雲海の見晴らし台", note: "いちばん高い山が正面に見える", side: 1, z: 440 },
    { id: "pr-bell", kind: "bell", name: "峠の鐘", note: "鳴らすと雲の下までひびく", side: -1, z: 878 },
    { id: "pr-hut", kind: "hut", name: "バター茶の小屋", note: "しょっぱくて、よく温まる", side: 1, z: 1030 },
  ],
  stats: { km: "1.3", drop: 420, seconds: 57 },
};
