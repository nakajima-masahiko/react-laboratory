// Courses of the full game (#153). Every course-dependent number the engine,
// the scene and the UI read lives here, so a new course is new data, not new
// code. NORTH RIDGE is the verification baseline: its entry only points at
// the constants the locked fixtures were recorded with, so it runs exactly
// as before.
import { courseObstacles, snowAt, type Settings } from "./carving";
import type { Weather } from "./weather";
import type { Pace } from "./pace";
import type { Grid } from "./grid";
import { secretValley } from "./secret-valley";
import { bearHollow } from "./bear-hollow";
import { mirrorLake } from "./mirror-lake";
import { reindeerPass } from "./reindeer-pass";
import { avalancheRun } from "./avalanche-run";
import { auroraCourse } from "./aurora-pipe";
import { alpenBahn } from "./alpen-bahn";
import { snowShrine } from "./snow-shrine";
import { fjordRun } from "./fjord-run";
import { prayerRidge } from "./prayer-ridge";
import { emberRun } from "./ember-run";
import type { Pipe } from "./festival";
import type { Comer } from "./comers";
import type { Fork, Shaker, Sleeper } from "./bear-tricks";
import type { Dasher } from "./dash";
import type { Brood } from "./brood";
import type { Family } from "./cubs";
import type { Lord, Pair, Skateway } from "./lake-life";
import type { Bell } from "./bells";
import type { Monkey } from "./monkeys";
import type { Fisher, Mate } from "./company";
import type { Bear, Bridge, Fish, Pit, Reindeer, Snowman } from "./traps";
import {
  cracks,
  gates,
  medalLimits,
  obstacles,
  type Crack,
  type Gate,
  type Medal,
} from "./trial";

/** Height of the mesh vertex at (x, z): the course's terrain. */
export type Terrain = (x: number, z: number, seed: number) => number;
export type CourseId =
  | "north-ridge"
  | "alpine-express"
  | "white-forest"
  | "snow-garden"
  | "frozen-canyon"
  | "heavens-edge"
  | "secret-valley"
  | "bear-hollow"
  | "mirror-lake"
  | "reindeer-pass"
  | "avalanche-run"
  | "aurora-pipe"
  | "alpen-bahn"
  | "snow-shrine"
  | "fjord-run"
  | "prayer-ridge"
  | "ember-run";
// A stretch where only the ledges can be stood on; beside them is a drop.
// Whoever goes over an edge is set back at the first place of back, and from
// the second time on at the next one, before the way round.
export type Ledge = {
  kind: "narrow" | "wide";
  left: (z: number) => number;
  right: (z: number) => number;
};
export type Narrows = {
  start: number;
  end: number;
  ledges: Ledge[];
  back: { x: number; z: number }[];
  // Instead of back: where to, from where one went over, and how often one
  // has already been set back here.
  rescue?: (x: number, z: number, times: number) => { x: number; z: number };
  // The drops as the map shows them, where they are not simply what lies
  // between one ledge and the next.
  holes?: { left: (z: number) => number; right: (z: number) => number; start: number; end: number }[];
};
// A place to find beside the piste in Free Ride (#153 phase 6).
export type Sight = {
  // Kept in storage: never reuse one for another place.
  id: string;
  kind: "hut" | "lookout" | "bell" | "cairn" | "igloo" | "snowman";
  name: string;
  note: string;
  side: -1 | 1;
  z: number;
};
/** Boards over the snow that name the ways past them. */
export type WaySign = {
  x: number;
  z: number;
  // The name, the side it points to (0: straight on), whether it is easy, and
  // a picture over the name (sign-pictures.ts).
  boards: { text: string; side: -1 | 0 | 1; calm?: boolean; picture?: "jump" | "round" | "owl" | "bell" }[];
  // The note on screen on the way there.
  hint: string;
};
export type Course = {
  id: CourseId;
  // Shown on the title, the header and the result.
  name: string;
  label: string;
  note: string;
  difficulty: "初級" | "中級" | "上級";
  // The footer's coordinates (scenery).
  coords: string;
  // Metres from the start gate to the finish line.
  length: number;
  // Undefined: the engine's own vertexHeight (NORTH RIDGE, which the level
  // piste fixture of the harness replaces).
  terrain?: Terrain;
  // Where the vertices of the mesh stand; absent: every 10 m.
  grid?: Grid;
  // Stretches with a drop beside them; absent: none.
  narrows?: Narrows[];
  // A hare that runs across: its place at a time of the run (s), or none.
  hare?: (time: number) => { x: number; z: number } | null;
  // Bears that bar the way, and pits to fall into (traps.ts); absent: none.
  bears?: Bear[];
  pits?: Pit[];
  // A half-pipe that keeps the skier between its walls, or outside them
  // (festival.ts); absent: none.
  pipe?: Pipe;
  // Whether (x, z) lies on a frozen lake: clear ice, and water in its pits.
  lake?: (x: number, z: number) => boolean;
  // Fish that leap out of the water (traps.ts); absent: none.
  fish?: Fish[];
  // Reindeer that come running the other way, and snowmen in the way.
  reindeer?: Reindeer[];
  snowmen?: Snowman[];
  // Rope bridges. terrain holds their decks, and bed what lies under them:
  // the snow is drawn from bed, the bridge over it (bridge-scene.ts).
  bridges?: Bridge[];
  bed?: Terrain;
  // The lord of a lake, and foxes that skate on it (lake-life.ts); absent: none.
  lords?: Lord[];
  pairs?: Pair[];
  // A frozen stream with foxes that race the skier; absent: none.
  skateway?: Skateway;
  // What comes at the skier from ahead (comers.ts); absent: nothing.
  comers?: Comer[];
  // Friends that run ahead of the skier, and foxes that fish (company.ts):
  // to look at only.
  company?: Mate[];
  fishers?: Fisher[];
  // Macaques that throw snowballs (monkeys.ts); absent: none.
  monkeys?: Monkey[];
  // Bells that ring as a skier passes (bells.ts), down the hill.
  bells?: Bell[];
  // Signs where a stretch begins.
  signs?: WaySign[];
  // Where the snow is the same in every weather.
  sheltered?: (x: number, z: number) => boolean;
  // How long each drift of new snow is, of every 90 m (weather.ts); absent: 50.
  drifts?: number;
  // Bear cubs sit in their places and throw instead.
  throwers?: "cubs";
  // Mother bears that wander about with their cubs (cubs.ts); absent: none.
  families?: Family[];
  // Bears asleep that one bounces off, bears that shake a tree, and where the
  // way divides (bear-tricks.ts).
  sleepers?: Sleeper[];
  // Cubs that romp under the eyes of their mother (brood.ts).
  broods?: Brood[];
  shakers?: Shaker[];
  // Bears that run to and fro across the run (dash.ts).
  dashers?: Dasher[];
  // Signs that warn of bears: to look at only.
  warnings?: { x: number; z: number }[];
  fork?: Fork;
  // A lip to leap from, right of left: a jump pressed from here on is kept
  // until the skis are at its edge (z).
  leap?: { from: number; z: number; left: number };
  // What a cliff is made of at (x, z) (colour only, with a grid).
  cliff?: (x: number, z: number) => "rock" | "ice";
  // What stands on the piste as a tree; absent: firs. rime: firs under a thick coat
  // of rime, with all else of the course in Japan (shrine-scene.ts).
  woods?: "birch" | "rime";
  // Rows (z) beside which no trees grow (scenery only).
  treeless?: (z: number) => boolean;
  // Set when a course has changed so much that its old bests and ghosts no
  // longer compare: new ones are kept beside them, under a name of their own.
  edition?: string;
  // How long it was before that (m): runs saved then can still be watched.
  once?: number;
  // The course before its last great change: runs saved then are watched on it.
  before?: Course;
  // Off the beaten track: marked 裏 on the course map.
  secret?: boolean;
  obstacles: (seed: number) => ReturnType<typeof courseObstacles>;
  cracks: Crack[];
  gates: Gate[];
  medals: [Medal, number][];
  // Half the piste's width (m); 65 when absent.
  half?: number;
  // How far to the left and right one can ski at z, where that is less than
  // half: a fence stands there.
  lane?: (z: number) => [number, number];
  // The red railway of the Alps and all that belongs to it (alps-scene.ts).
  railway?: boolean;
  // The sea and the harbour of Norway (fjord-scene.ts).
  fjord?: boolean;
  // The flags and the monastery of the Himalayas (himal-scene.ts).
  himal?: boolean;
  // The lava, the geysers and the horses of Iceland (ember-scene.ts).
  ember?: boolean;
  // One of the world tour: on a map of its own (WorldTour.tsx).
  world?: boolean;
  // Speed limits (m/s) with and without the tuck.
  cap: { tuck: number; glide: number };
  snow: (x: number, z: number) => Exclude<Settings["snow"], "auto">;
  // Where the snow does more than usual: over, how much faster than cap one
  // may get (m/s), and hold, its extra drag for each m/s.
  going?: (x: number, z: number, snow: Exclude<Settings["snow"], "auto">) => { over: number; hold: number } | null;
  // Where the middle of the piste runs (x at z), when it is not straight.
  centre?: (z: number) => number;
  // How much of a wall of ice stands at (x, z), 0..1 (colour only).
  ice?: (x: number, z: number) => number;
  // How deep in shade the snow lies at (x, z), 0..1 (colour only).
  shade?: (x: number, z: number) => number;
  // The mountain falls away into a sea of clouds this far out (m): no woods,
  // and cloud where the slopes would be (drawing only, past the boundary).
  clouds?: number;
  // Rows of the jump kickers, marked with flags beside the line (scenery).
  kickers: number[];
  // How far to each side of the middle a kicker reaches (m); 30 when absent.
  kickerHalf?: number;
  // Small ramps on a way of their own, each across its whole width.
  ramps?: { x: number; z: number; half: number }[];
  // Rabbits and deer beside the piste (scenery only, never in the way).
  animals?: { kind: "rabbit" | "deer"; x: number; z: number }[];
  // Where the fox runs across ahead of the skier (scenery only).
  foxes: { z: number; sign: number }[];
  // The intended lines through the obstacles, as waypoints (#153). Absent
  // where steering for the gates is the line. jumps: where the fast line
  // takes off (z).
  routes?: {
    safe: { x: number; z: number }[];
    fast: { x: number; z: number }[];
    jumps: number[];
  };
  sights: Sight[];
  // The light it is always drawn in, whatever the weather does to its snow.
  hour?: Weather;
  // The condition it is skied in (weather.ts); absent in clear weather.
  weather?: Weather;
  // How fast it is skied (pace.ts); absent at the standard pace.
  pace?: Pace;
  // The title's numbers: km, metres of drop, about how many seconds.
  stats: { km: string; drop: number; seconds: number };
};

export const northRidge: Course = {
  id: "north-ridge",
  name: "NORTH RIDGE",
  label: "ノースリッジ",
  note: "基本コース",
  difficulty: "中級",
  coords: "47° N / 08° E",
  length: 1800,
  obstacles: (seed) => obstacles(seed),
  cracks,
  gates,
  medals: medalLimits,
  cap: { tuck: 28, glide: 23 },
  snow: snowAt,
  kickers: [],
  foxes: [
    { z: 640, sign: 1 },
    { z: 1420, sign: -1 },
  ],
  sights: [
    { id: "nr-lookout", kind: "lookout", name: "天狗の展望台", note: "麓まで見わたせる", side: 1, z: 400 },
    { id: "nr-hut", kind: "hut", name: "尾根の山小屋", note: "窓に明かりがともっている", side: -1, z: 1000 },
    { id: "nr-bell", kind: "bell", name: "峠の鐘", note: "無事を願う金色の鐘", side: 1, z: 1500 },
  ],
  stats: { km: "1.8", drop: 520, seconds: 90 },
};

// ALPINE EXPRESS (#153 phase 1): the owner's steep, fast course. The fall
// line steepens from NORTH RIDGE's 0.30 to 0.45 over the first 300 m, holds
// it, and eases into a runout before the finish. Three kickers on the
// centre line throw a fast skier into the air; both sides of them stay
// smooth. Gates swing wider apart than on NORTH RIDGE, so a straight tuck
// misses them and the fast line has to carve hard at speed.
const ramp = (z: number, a: number, b: number) =>
  z < a ? 0 : z < b ? (z - a) ** 2 / (2 * (b - a)) : (b - a) / 2 + (z - b);
// Metres dropped from the start to z: the integral of the slope profile.
export const alpineDrop = (z: number) =>
  0.3 * z + 0.15 * ramp(z, 0, 300) - 0.2 * ramp(z, 2000, 2300);
export const alpineKickers = [460, 1060, 1660];
const alpineTerrain: Terrain = (x, z, seed) => {
  const p = (seed % 1000) * 0.013;
  // A kicker lifts one row of vertices on the centre, fading out by |x| 30.
  const kick = alpineKickers.includes(z)
    ? 1.6 * Math.max(0, Math.min(1, (30 - Math.abs(x)) / 20))
    : 0;
  return (
    2700 +
    kick -
    alpineDrop(z) +
    Math.sin(z * 0.0065 + p) * 4 +
    Math.cos(x * 0.016 + z * 0.005 + p) * 2.5 +
    Math.pow(Math.abs(x) / 80, 2) * 9
  );
};
export const alpineExpress: Course = {
  id: "alpine-express",
  name: "ALPINE EXPRESS",
  label: "アルパイン・エクスプレス",
  note: "急斜面の高速コース",
  difficulty: "上級",
  coords: "46° N / 09° E",
  length: 2200,
  terrain: alpineTerrain,
  obstacles: (seed) =>
    // Trees and rocks along both flanks, clear of the gate lines.
    Array.from({ length: 20 }, (_, i) => {
      const rock = i % 3 === 1;
      return {
        id: i,
        type: rock ? ("rock" as const) : ("tree" as const),
        x: (i % 2 ? -1 : 1) * (36 + ((seed * 7 + i * 11) % 20)),
        z: 180 + 98 * i,
        radius: rock ? 1.45 : 0.48,
        height: rock ? 1.55 : 7,
      };
    }),
  cracks: [],
  gates: [
    [-16, 220],
    [16, 370],
    [-16, 560],
    [16, 710],
    [-16, 860],
    [16, 1000],
    [-16, 1160],
    [16, 1310],
    [-16, 1460],
    [16, 1600],
    [-16, 1760],
    [16, 1910],
    [0, 2080],
  ].map(([x, z]) => ({ x, z, half: 6 })),
  // From artifacts/white-descent-courses (about 75 s tucked through the
  // gates, 95 s braking to 80 km/h).
  medals: [
    ["gold", 77],
    ["silver", 90],
    ["bronze", 100],
  ],
  cap: { tuck: 34, glide: 27 },
  snow: snowAt,
  kickers: alpineKickers,
  foxes: [{ z: 1240, sign: 1 }],
  sights: [
    { id: "ae-cairn", kind: "cairn", name: "登山者のケルン", note: "積まれた石が道をしめす", side: -1, z: 330 },
    { id: "ae-lookout", kind: "lookout", name: "絶壁の展望台", note: "ジャンプ台がよく見える", side: 1, z: 1290 },
    { id: "ae-hut", kind: "hut", name: "救助隊の小屋", note: "速すぎる人を見守っている", side: -1, z: 1760 },
  ],
  stats: { km: "2.2", drop: 950, seconds: 75 },
};
// WHITE FOREST (#153 phase 2): bands of firs cross the piste and close
// the fall line, so every band means a turn. Each band leaves a wide
// lane on alternate sides (the safe line) and, near the centre on the
// other side, a run of low rocks a jump clears (the fast line). Beyond the
// band, deep powder along the edge is open but slow. The firs stand in two
// staggered rows: no gap between two of them is wide enough to ski, and a
// skier who hits one is set down beside it clear of the next, so no strike
// can trap a skier.
export const forestBands = [220, 420, 620, 820, 1020, 1220, 1420, 1620, 1820];
const forestTerrain: Terrain = (x, z, seed) => {
  const p = (seed % 1000) * 0.013;
  return (
    2500 -
    z * 0.31 +
    Math.sin(z * 0.011 + p) * 3 +
    Math.cos(x * 0.02 + z * 0.006 + p) * 2 +
    Math.pow(Math.abs(x) / 80, 2) * 9
  );
};
// One band, laid out for a lane on the right (mirrored for the left):
// fir spans per row, and the low rocks of each row (first, last). The rows
// are 5 m apart and staggered, so each covers the other's gaps; within a
// row every neighbour stands far enough off that a skier set down beside
// one obstacle after a strike is clear of the next.
const forestBand = {
  firs: [
    [-50, -14.8],
    [-1.2, 14],
    [38, 52],
  ],
  low: [
    [-13.7, -3.8],
    [-12.5, -2.6],
  ],
  lane: 26,
};
const forestObstacles = () => {
  const list: ReturnType<typeof courseObstacles> = [];
  const add = (type: "tree" | "rock", x: number, z: number, side: number) =>
    list.push({
      id: list.length,
      type,
      x: side * (Math.round(x * 100) / 100),
      z,
      radius: type === "tree" ? 0.48 : 0.9,
      height: type === "tree" ? 7 : 0.6,
    });
  forestBands.forEach((z, k) => {
    const side = k % 2 ? -1 : 1;
    for (const row of [0, 1]) {
      for (const [a, b] of forestBand.firs)
        for (let x = a + row * 1.2; x <= b + 1e-9; x += 2.4)
          add("tree", x, z + row * 5, side);
      const [a, b] = forestBand.low[row];
      for (let x = a; x <= b + 1e-9; x += 3.2) add("rock", x, z + row * 5, side);
    }
  });
  return list;
};
const forestLayout = forestObstacles();
export const whiteForest: Course = {
  id: "white-forest",
  name: "WHITE FOREST",
  label: "ホワイトフォレスト",
  note: "林を縫って曲がる技巧コース",
  difficulty: "中級",
  coords: "47° N / 10° E",
  length: 2000,
  terrain: forestTerrain,
  obstacles: () => forestLayout,
  cracks: [],
  // Between the bands, where the lane and the jump lines cross.
  gates: forestBands.slice(1).map((z) => ({ x: 0, z: z - 100, half: 7 })),
  // From artifacts/white-descent-courses: about 80 s jumping the rocks,
  // 93-95 s round the lanes.
  medals: [
    ["gold", 81],
    ["silver", 96],
    ["bronze", 105],
  ],
  cap: { tuck: 28, glide: 23 },
  snow: (x) => (Math.abs(x) > 37 ? "powder" : "packed"),
  kickers: [],
  foxes: [{ z: 1120, sign: -1 }],
  routes: {
    safe: forestBands.flatMap((z, k) => {
      const x = (k % 2 ? -1 : 1) * forestBand.lane;
      return [
        { x, z: z - 12 },
        { x, z: z + 10 },
      ];
    }),
    fast: forestBands.flatMap((z, k) => {
      const x = (k % 2 ? 1 : -1) * 8.2;
      return [
        { x, z: z - 14 },
        { x, z: z + 10 },
      ];
    }),
    // A jump peaks about 14 m on at speed: take off 11 m short of the rocks.
    jumps: forestBands.map((z) => z - 11),
  },
  sights: [
    { id: "wf-igloo", kind: "igloo", name: "森のかまくら", note: "中はほんのり暖かい", side: -1, z: 368 },
    { id: "wf-hut", kind: "hut", name: "木こりの小屋", note: "薪のにおいがする", side: 1, z: 970 },
    { id: "wf-snowman", kind: "snowman", name: "森の番人", note: "大きな雪だるま", side: -1, z: 1570 },
  ],
  stats: { km: "2.0", drop: 620, seconds: 90 },
};
// SNOW GARDEN (#153 phase 3): the beginners' course. Half again as wide
// as the others and gentle (0.20), with three small groves of firs on the
// way. Each grove has a narrow alley straight through it (the fast line,
// to be threaded at speed) and wide open snow round it (the safe line).
// Rabbits, a deer and the fox live along the sides (scenery only).
export const gardenGroves = [380, 760, 1140];
const gardenTerrain: Terrain = (x, z, seed) => {
  const p = (seed % 1000) * 0.013;
  return (
    2300 -
    z * 0.2 +
    Math.sin(z * 0.008 + p) * 2.5 +
    Math.cos(x * 0.012 + z * 0.004 + p) * 2 +
    Math.pow(Math.abs(x) / 120, 2) * 10
  );
};
// The alley's centre in grove k: off the fall line, alternating sides.
const alley = (k: number) => (k % 2 ? -5 : 5);
const gardenObstacles = () => {
  const list: ReturnType<typeof courseObstacles> = [];
  const tree = (x: number, z: number) =>
    list.push({
      id: list.length,
      type: "tree",
      x: Math.round(x * 100) / 100,
      z,
      radius: 0.48,
      height: 7,
    });
  gardenGroves.forEach((z, k) => {
    const c = alley(k);
    // Two staggered rows; the alley is 4.8 m clear in the front row.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) tree(c + side * (3.3 + 2.4 * i), z);
      for (let i = 0; i < 5; i++) tree(c + side * (4.5 + 2.4 * i), z + 5);
    }
  });
  // Lone firs out on the wide snow, well off every line.
  [
    [-62, 120],
    [70, 300],
    [-74, 560],
    [58, 640],
    [-60, 980],
    [76, 1060],
    [-70, 1300],
    [64, 1400],
  ].forEach(([x, z]) => tree(x, z));
  return list;
};
const gardenLayout = gardenObstacles();
export const snowGarden: Course = {
  id: "snow-garden",
  name: "SNOW GARDEN",
  label: "スノーガーデン",
  note: "広くてゆるやかな初心者コース",
  difficulty: "初級",
  coords: "46° N / 07° E",
  length: 1500,
  half: 90,
  terrain: gardenTerrain,
  obstacles: () => gardenLayout,
  cracks: [],
  gates: [190, 570, 950, 1330].map((z) => ({ x: 0, z, half: 9 })),
  // From artifacts/white-descent-courses: about 71 s through the alleys,
  // 76 s round the groves.
  medals: [
    ["gold", 74],
    ["silver", 82],
    ["bronze", 95],
  ],
  cap: { tuck: 28, glide: 23 },
  snow: (x) => (Math.abs(x) > 70 ? "powder" : "packed"),
  kickers: [],
  foxes: [{ z: 660, sign: 1 }],
  // Close enough to the piste to be seen; deer in pairs.
  animals: [
    { kind: "rabbit", x: -20, z: 140 },
    { kind: "rabbit", x: -24, z: 480 },
    { kind: "deer", x: -22, z: 845 },
    { kind: "deer", x: -27, z: 852 },
    { kind: "rabbit", x: 20, z: 1010 },
    { kind: "deer", x: 22, z: 1235 },
    { kind: "deer", x: 27, z: 1228 },
    { kind: "rabbit", x: -20, z: 1440 },
  ],
  routes: {
    safe: gardenGroves.flatMap((z, k) => {
      const x = -Math.sign(alley(k)) * 26;
      return [
        { x, z: z - 12 },
        { x, z: z + 12 },
      ];
    }),
    fast: gardenGroves.flatMap((z, k) => [
      { x: alley(k), z: z - 24 },
      { x: alley(k), z: z + 8 },
    ]),
    jumps: [],
  },
  sights: [
    { id: "sg-snowman", kind: "snowman", name: "庭の雪だるま", note: "帽子がお気に入り", side: 1, z: 190 },
    { id: "sg-igloo", kind: "igloo", name: "うさぎのかまくら", note: "入口に小さな足あと", side: -1, z: 620 },
    { id: "sg-bell", kind: "bell", name: "春を呼ぶ鐘", note: "雪どけを知らせる", side: 1, z: 1270 },
  ],
  stats: { km: "1.5", drop: 300, seconds: 75 },
};
// FROZEN CANYON (#153 phase 6): a gorge that winds between walls of ice.
// The ground itself is the course: its floor swings from side to side, one
// bend every 230 m, and the walls bank up on both sides of it. At each bend
// pillars close the inside, a crevasse cuts the inner half of the floor (the
// fast line jumps it, off ice) and the outer half is the wide way round.
// The walls can be skied up. They are never steeper across the way down
// than the way down itself, so a skier who stops on one starts again.
const BEND = 230;
const canyonStart = 160;
const swing = [20, 24, 26, 22, 26, 24, 20];
/** z of each bend's apex; its side alternates, right first. */
export const canyonBends = swing.map((_, k) => canyonStart + BEND * (k + 0.5));
export const canyonCentre = (z: number) => {
  const k = Math.floor((z - canyonStart) / BEND);
  return k < 0 || k >= swing.length
    ? 0
    : (k % 2 ? -1 : 1) * swing[k] * Math.sin((Math.PI * (z - canyonStart - k * BEND)) / BEND);
};
const smooth = (v: number) => {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
};
const FLOOR = 17;
// Half the floor's width: open at the start and before the finish.
const canyonFloor = (z: number) =>
  FLOOR + 14 * (1 - smooth((z - 40) / 130)) + 18 * smooth((z - 1780) / 110);
// 0 on the floor, 1 on top of the wall.
const canyonWall = (x: number, z: number) =>
  smooth((Math.abs(x - canyonCentre(z)) - canyonFloor(z)) / 34);
const canyonTerrain: Terrain = (x, z, seed) => {
  const p = (seed % 1000) * 0.013;
  return (
    2600 -
    z * 0.38 +
    Math.sin(z * 0.012 + p) +
    canyonWall(x, z) * 19 +
    Math.pow(Math.max(0, Math.abs(x) - 70) / 80, 2) * 9
  );
};
// Two staggered rows of ice pillars on the inside of each bend, from the
// edge of the crevasse back up the wall. Each row covers the other's gaps,
// and within a row there is room to get going again after a strike.
const canyonObstacles = () => {
  const list: ReturnType<typeof courseObstacles> = [];
  canyonBends.forEach((z, k) => {
    const side = k % 2 ? -1 : 1,
      edge = swing[k] - FLOOR;
    for (let i = 0; i < 9; i++)
      list.push({
        id: list.length,
        type: "rock",
        x: side * (Math.round((edge - 1 - i * 2.5) * 100) / 100),
        z: z + (i % 2) * 8,
        radius: 1.2,
        height: 4 + ((k + i) % 3) * 1.1,
      });
  });
  return list;
};
const canyonLayout = canyonObstacles();
const canyonCracks: Crack[] = canyonBends.map((z, k) => {
  const a = swing[k] - FLOOR + 1.5,
    b = swing[k] - 2;
  return { start: z, end: z + 4.5, left: k % 2 ? -b : a, right: k % 2 ? -a : b };
});
export const frozenCanyon: Course = {
  id: "frozen-canyon",
  name: "FROZEN CANYON",
  label: "フローズンキャニオン",
  note: "氷の谷をうねりながら下る技術コース",
  difficulty: "上級",
  coords: "46° N / 08° E",
  length: 1950,
  terrain: canyonTerrain,
  obstacles: () => canyonLayout,
  cracks: canyonCracks,
  // Between the bends, where the two lines cross.
  gates: swing.map((_, k) => ({ x: 0, z: canyonStart + BEND * (k + 1), half: 7 })),
  // From artifacts/white-descent-courses: about 70 s over the crevasses,
  // 82-85 s round them.
  medals: [
    ["gold", 74],
    ["silver", 87],
    ["bronze", 98],
  ],
  cap: { tuck: 32, glide: 25 },
  snow: (x, z) => {
    const d = x - canyonCentre(z);
    // A drift of powder at the foot of each wall, and above it bare ice.
    const up = Math.abs(d) - canyonFloor(z);
    if (up > 0) return up > 9 && up < 34 ? "ice" : "powder";
    // The shade on the inside of a bend is ice.
    const k = Math.floor((z - canyonStart) / BEND);
    const near = Math.abs(z - (canyonBends[k] ?? -999)) < 45;
    return near && d * (k % 2 ? -1 : 1) < -2 ? "ice" : "packed";
  },
  centre: canyonCentre,
  ice: canyonWall,
  kickers: [],
  // Where the walls open, before the finish.
  foxes: [{ z: 1850, sign: 1 }],
  routes: {
    safe: canyonBends.flatMap((z, k) => {
      const x = (k % 2 ? -1 : 1) * (swing[k] + 6);
      return [
        { x, z: z - 10 },
        { x, z: z + 14 },
      ];
    }),
    fast: canyonBends.flatMap((z, k) => {
      const x = (k % 2 ? -1 : 1) * (swing[k] - 9);
      return [
        { x, z: z - 35 },
        { x, z: z + 14 },
      ];
    }),
    jumps: canyonBends.map((z) => z - 9),
  },
  // On the rim, outside the bends: seen from the way round.
  sights: [
    { id: "fc-cairn", kind: "cairn", name: "氷壁のケルン", note: "谷の入口をしめす石積み", side: -1, z: 505 },
    { id: "fc-igloo", kind: "igloo", name: "氷の観測所", note: "氷の厚さをはかっている", side: 1, z: 1195 },
    { id: "fc-lookout", kind: "lookout", name: "谷見の櫓", note: "うねる谷を上から見わたす", side: -1, z: 1425 },
  ],
  stats: { km: "1.95", drop: 740, seconds: 80 },
};
// HEAVEN'S EDGE (#153 phase 6): down a ridge above the clouds, the other way
// round from the canyon. Six stretches of 300 m join at level saddles, where
// the gates stand. Between two saddles the snow falls away and leaves two
// crests: a broad one that swings wide (the safe line) and a narrow one
// straight on (the fast line), cut by a gap with a kicker before it. Whoever
// slips off a crest skis on in the hollow beside it, which rises to meet the
// next saddle: nobody is lost, only late.
const STRETCH = 300;
const edgeStart = 160;
const EDGES = 6;
const NODE = 18;
/** z of each saddle, the first before the first stretch. */
export const edgeSaddles = Array.from({ length: EDGES + 1 }, (_, k) => edgeStart + STRETCH * k);
const stretch = (z: number) => {
  const k = Math.floor((z - edgeStart) / STRETCH);
  return k < 0 || k >= EDGES
    ? null
    : { k, side: k % 2 ? -1 : 1, t: (z - edgeStart) / STRETCH - k };
};
/** The middle of the narrow crest and of the broad one at z. */
export const edgeCrests = (z: number) => {
  const s = stretch(z);
  if (!s) {
    const x = z < edgeStart ? NODE * smooth(z / edgeStart) : NODE * smooth((edgeStart + STRETCH * EDGES + 130 - z) / 130);
    return { narrow: x, broad: x };
  }
  const narrow = s.side * NODE * (1 - 2 * s.t);
  return { narrow, broad: narrow + s.side * 32 * Math.sin(Math.PI * s.t) };
};
const DEEP = 13;
// 1 on a crest, 0 in the open hollow.
const crest = (x: number, z: number) => {
  const { narrow, broad } = edgeCrests(z);
  return Math.max(
    1 - smooth((Math.abs(x - narrow) - 7) / 24),
    1 - smooth((Math.abs(x - broad) - 11) / 24),
  );
};
export const edgeKickers = Array.from({ length: EDGES }, (_, k) => edgeStart + STRETCH * k + 130);
// 0 on a crest and at the saddles, 1 at the bottom of the deepest hollow.
const hollow = (x: number, z: number) => {
  const s = stretch(z);
  return s ? Math.sin(Math.PI * s.t) ** 2 * (1 - crest(x, z)) : 0;
};
const edgeTerrain: Terrain = (x, z, seed) => {
  const p = (seed % 1000) * 0.013;
  const kick = edgeKickers.includes(z) ? Math.max(0, Math.min(1, (22 - Math.abs(x)) / 10)) : 0;
  return (
    3400 -
    z * 0.42 +
    Math.sin(z * 0.01 + p) +
    kick -
    DEEP * hollow(x, z) -
    // Past the boundary, down into the clouds.
    26 * smooth((Math.abs(x) - 86) / 44) +
    (Math.abs(x) > 130 ? 6 * Math.sin(x * 0.05 + z * 0.021) * Math.cos(z * 0.033 - x * 0.017) : 0)
  );
};
// Rocks on both flanks of the narrow crest, beside the gap: two staggered
// rows each, so going round the gap means going round the rocks.
const edgeObstacles = () => {
  const list: ReturnType<typeof courseObstacles> = [];
  edgeKickers.forEach((z, k) => {
    for (const side of [-1, 1])
      for (let i = 0; i < 4; i++)
        list.push({
          id: list.length,
          type: "rock",
          x: side * (13.5 + i * 2.5),
          z: z + 6 + (i % 2) * 8,
          radius: 1.2,
          height: 2.6 + ((k + i) % 3) * 0.7,
        });
  });
  // One summit rock in the middle of each saddle, between the gates' sides:
  // straight down is no way through.
  for (const [k, z] of edgeSaddles.entries())
    list.push({ id: list.length, type: "rock", x: k % 2 ? 0.8 : -0.8, z, radius: 1.6, height: 3.6 });
  return list;
};
const edgeLayout = edgeObstacles();
export const heavensEdge: Course = {
  id: "heavens-edge",
  name: "HEAVEN'S EDGE",
  label: "ヘブンズエッジ",
  note: "雲の上の尾根と大ジャンプ",
  difficulty: "上級",
  coords: "45° N / 07° E",
  length: 2150,
  half: 80,
  terrain: edgeTerrain,
  obstacles: () => edgeLayout,
  cracks: edgeKickers.map((z) => ({ start: z + 8, end: z + 20, left: -12, right: 12 })),
  gates: edgeSaddles.map((z, k) => ({ x: k % 2 ? -NODE : NODE, z, half: 8 })),
  medals: [
    ["gold", 78],
    ["silver", 95],
    ["bronze", 97],
  ],
  cap: { tuck: 33, glide: 26 },
  snow: (x, z) => {
    const s = stretch(z);
    if (Math.abs(x) > 72) return "powder";
    return s && s.t > 0.12 && s.t < 0.88 && crest(x, z) < 0.6 ? "powder" : "packed";
  },
  clouds: 90,
  shade: hollow,
  kickers: edgeKickers,
  kickerHalf: 13,
  foxes: [{ z: 2060, sign: -1 }],
  routes: {
    safe: edgeKickers.flatMap((z) =>
      [-90, -50, -10, 30, 70, 110, 140].map((d) => ({ x: edgeCrests(z + d).broad, z: z + d })),
    ),
    fast: edgeKickers.flatMap((z) => [
      { x: edgeCrests(z - 20).narrow, z: z - 20 },
      { x: edgeCrests(z + 40).narrow, z: z + 40 },
    ]),
    jumps: edgeKickers.map((z) => z - 1),
  },
  sights: [
    { id: "he-lookout", kind: "lookout", name: "雲海の展望台", note: "雲の向こうに峰が浮かぶ", side: 1, z: 310 },
    { id: "he-bell", kind: "bell", name: "天空の鐘", note: "雲の上まで音がとどく", side: -1, z: 1210 },
    { id: "he-hut", kind: "hut", name: "雲上の小屋", note: "いちばん空に近い宿", side: 1, z: 1510 },
  ],
  stats: { km: "2.15", drop: 900, seconds: 85 },
};
export const courses: Course[] = [
  northRidge,
  alpineExpress,
  whiteForest,
  snowGarden,
  frozenCanyon,
  heavensEdge,
  secretValley,
  bearHollow,
  mirrorLake,
  reindeerPass,
  avalancheRun,
  auroraCourse,
  alpenBahn,
  snowShrine,
  fjordRun,
  prayerRidge,
  emberRun,
];
export * from "./secret-valley";
export * from "./bear-hollow";
export * from "./mirror-lake";
export * from "./reindeer-pass";
export * from "./avalanche-run";
export * from "./aurora-pipe";
export * from "./alpen-bahn";
export * from "./snow-shrine";
export * from "./fjord-run";
export * from "./prayer-ridge";
export * from "./ember-run";
export const courseById = (id: unknown) =>
  courses.find((c) => c.id === id) ?? northRidge;
