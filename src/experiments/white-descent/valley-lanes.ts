import type { Ledge, Narrows } from "./courses";

// The lattice of SECRET VALLEY: four lanes side by side on the ridge, a drop
// between each and the next, and rungs of snow across the drops, like the
// ladder of an amidakuji. The snow of a lane changes from rung to rung: ice
// runs fast and holds badly, new snow is slow. Whoever reads the snow ahead
// and changes lanes at the right rungs has ice under the skis all the way.
type Snow = "ice" | "packed" | "powder";

/** From, to, and half the width of a lane. */
export const valleyPath = { start: 180, end: 640, half: 5.5 };
/** The middles of the lanes, from the middle of the lattice (m). */
export const lanes = [-6, 11, 28, 45];
/** Where snow lies across the drop right of lane `from`, as far as z b. */
export const rungs = [
  { from: 2, a: 226, b: 274 },
  { from: 0, a: 236, b: 284 },
  { from: 1, a: 296, b: 344 },
  { from: 2, a: 350, b: 398 },
  { from: 0, a: 362, b: 410 },
  { from: 1, a: 420, b: 468 },
  { from: 2, a: 478, b: 526 },
  { from: 0, a: 486, b: 534 },
  { from: 1, a: 546, b: 594 },
];
// The snow of each lane, up to a z.
const covers: [number, Snow][][] = [
  [[257, "packed"], [383, "powder"], [507, "packed"], [999, "ice"]],
  [[257, "packed"], [317, "ice"], [441, "powder"], [507, "ice"], [567, "powder"], [999, "packed"]],
  [[247, "ice"], [317, "powder"], [371, "packed"], [441, "ice"], [499, "powder"], [567, "packed"], [999, "powder"]],
  [[247, "powder"], [371, "ice"], [499, "packed"], [999, "powder"]],
];
const { start, end, half } = valleyPath;
/** The near edge of the broad way round, left of the lanes. */
export const wideEdge = -22;
const ROUND = -36;
const last = lanes.length - 1;

/** The lane nearest to u, a place across the lattice. */
export const laneAt = (u: number) =>
  lanes.reduce((best, x, i) => (Math.abs(x - u) < Math.abs(lanes[best] - u) ? i : best), 0);
const rungAt = (from: number, z: number) => rungs.find((r) => r.from === from && z >= r.a && z <= r.b);
/** The snow at u and z. Between the lanes the rungs are groomed. */
export const laneSnow = (u: number, z: number): Snow => {
  const i = laneAt(u);
  return Math.abs(u - lanes[i]) > half ? "packed" : covers[i].find(([to]) => z < to)![1];
};

/** How far the snow has gone at u and z, 0..1: 0 on the lanes and the rungs. */
export function laneDrop(u: number, z: number) {
  const i = laneAt(u),
    off = Math.abs(u - lanes[i]) - half;
  if (off <= 0) return 0;
  if (rungAt(u > lanes[i] ? i : i - 1, z)) return 0;
  const t = Math.min(1, off / 1.5);
  return t * t * (3 - 2 * t);
}
/** Columns of the mesh: the middle and the edges of every lane, and the foot of its cliffs. */
export const laneColumns = lanes.flatMap((x) => [-half - 1.5, -half, 0, half, half + 1.5].map((d) => x + d));
/** Rows of the mesh: both ends of every rung, and where the drop begins beside it. */
export const laneRows = rungs.flatMap((r) => [r.a - 1, r.a, r.b, r.b + 1]);

/** Everything that can be stood on, with the lattice's middle at centre(z). */
export function lattice(centre: (z: number) => number, edge: number): Narrows {
  const nowhere = { left: Infinity, right: -Infinity };
  const strip = (kind: Ledge["kind"], left: number, right: number): Ledge => ({
    kind,
    left: (z) => centre(z) + left,
    right: (z) => centre(z) + right,
  });
  const bridges = rungs.map(({ from, a, b }): Ledge => {
    const s = strip("narrow", lanes[from] - half, lanes[from + 1] + half),
      on = (z: number) => z >= a && z <= b;
    return {
      kind: "narrow",
      left: (z) => (on(z) ? s.left(z) : nowhere.left),
      right: (z) => (on(z) ? s.right(z) : nowhere.right),
    };
  });
  const holes = lanes.slice(0, -1).flatMap((x, from) => {
    const across = rungs.filter((r) => r.from === from).sort((a, b) => a.a - b.a);
    return [...across, null].map((r, i) => ({
      left: (z: number) => centre(z) + x + half,
      right: (z: number) => centre(z) + lanes[from + 1] - half,
      start: across[i - 1]?.b ?? start,
      end: r?.a ?? end,
    }));
  });
  return {
    start: start + 1,
    end,
    // Rungs first: on one, both its lanes are one ledge.
    ledges: [
      ...bridges,
      ...lanes.map((x) => strip("narrow", x - half, x + half)),
      { ...strip("wide", 0, wideEdge), left: () => edge },
    ],
    holes: [
      ...holes,
      { left: (z) => centre(z) + wideEdge, right: (z) => centre(z) + lanes[0] - half, start, end },
      { left: (z) => centre(z) + lanes[last] + half, right: () => -edge, start, end },
    ],
    back: [
      { x: 0, z: 158 },
      { x: ROUND, z: 158 },
    ],
    // Twice back onto the lane one fell from, a little higher up; from then
    // on beside it, on the way round.
    rescue: (x, z, times) => {
      const at = Math.max(158, z - 22),
        wide = times > 1;
      if (at < start) return { x: wide ? ROUND : 0, z: 158 };
      return { x: centre(at) + (wide ? ROUND : lanes[laneAt(x - centre(z))]), z: at };
    },
  };
}
/** The middle of the way round (x) at z. */
export const roundWay = (centre: (z: number) => number) => (z: number) => centre(z) + ROUND;
// The rungs of the fast line, and the lane each leads to.
const turns = [
  { a: 226, b: 274, to: 3 },
  { a: 350, b: 398, to: 2 },
  { a: 420, b: 468, to: 1 },
  { a: 486, b: 534, to: 0 },
];
/** The fast line: from ice to ice. */
export const fastLane = (centre: (z: number) => number) =>
  Array.from({ length: (end - start) / 10 + 1 }, (_, i) => start + i * 10)
    // Between two lanes the rung is crossed on a slant.
    .filter((z) => !turns.some(({ a, b }) => z > a && z < b - 16))
    .map((z) => ({ x: centre(z) + lanes[turns.filter(({ b }) => z >= b - 16).at(-1)?.to ?? 2], z }));
/** How a lane runs: ice carries one past the usual speed, deep snow holds. */
export const laneGoing = (snow: Snow) => (snow === "ice" ? { over: 3, hold: 0 } : { over: 0, hold: snow === "powder" ? 0.05 : 0 });
