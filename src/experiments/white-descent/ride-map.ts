import { dashAt } from "./dash";
import { sightAt } from "./free-ride";
import type { Fork } from "./bear-tricks";
import type { Course, Narrows } from "./courses";
import type { Gate } from "./trial";
import { snowmanSize, type Bridge } from "./traps";
import type { Descent } from "./engine";
import { slideFront } from "./comers";

// The maps of a run: a small one while riding and the whole course on the
// pause card. Both read the run and change nothing in it.
/** What the small map shows of the course, behind and ahead of the skier (m). */
export const MAP_BEHIND = 40;
export const MAP_AHEAD = 300;
/** Past the boundary, so the places to find beside it are on the map (m). */
export const MARGIN = 14;

export type GateState = "passed" | "missed" | "next" | "later";
export const gateState = (i: number, gate: number, missed: readonly number[]): GateState =>
  i > gate ? "later" : i === gate ? "next" : missed.includes(i) ? "missed" : "passed";

export type Point = { x: number; z: number };
export type Marks = {
  half: number;
  length: number;
  gates: readonly Gate[];
  rocks: (Point & { r: number })[];
  trees: Point[];
  cracks: { left: number; right: number; start: number; end: number }[];
  // Pits to steer round, and the bears that bar the way.
  pits: (Point & { r: number })[];
  bears: Point[];
  monkeys: Point[];
  // Whether cubs throw in their place.
  cubs: boolean;
  // Mother bears with cubs: the middle of where they wander.
  families: Point[];
  // Bears asleep, and those that shake a tree with their partners.
  sleepers: Point[];
  shakers: Point[];
  // Where the bears that run across are as the skier comes.
  dashers: Point[];
  // The forest road of a fork, and half its width.
  road: Point[];
  roadHalf: number;
  // Pairs of foxes on the ice: the middle of their circle.
  pairs: Point[];
  // Snowmen in the way, and the rope bridges.
  snowmen: (Point & { r: number })[];
  bridges: readonly Bridge[];
  // The ways of the snowballs, and what an avalanche will cover.
  furrows: { from: Point; to: Point; r: number }[];
  slides: Point[][];
  // Rows (z), each across the middle.
  kickers: number[];
  sights: (Point & { id: string })[];
  // Drops beside the way, each an outline (m).
  drops: Point[][];
  // The floor of a winding course, every 20 m.
  floor: Point[];
};
const along = ({ split, join, road }: Fork) =>
  Array.from({ length: Math.ceil((join - split) / 6) + 1 }, (_, i) => Math.min(join, split + i * 6)).map((z) => ({ x: road(z), z }));
export function courseMarks(race: Descent, course: Course): Marks {
  const { half, obstacles } = race;
  const hole = (h: NonNullable<Narrows["holes"]>[number]) => {
    const rows = Array.from({ length: Math.ceil((h.end - h.start) / 8) + 1 }, (_, i) => Math.min(h.end, h.start + i * 8));
    const edge = (at: (z: number) => number) => rows.map((z) => ({ x: Math.max(-half, Math.min(half, at(z))), z }));
    return [...edge(h.left), ...edge(h.right).reverse()];
  };
  const inside = obstacles.filter((o) => Math.abs(o.x) <= half + MARGIN);
  const { centre } = course;
  return {
    half,
    length: course.length,
    gates: course.gates,
    rocks: inside.filter((o) => o.type === "rock").map(({ x, z, radius }) => ({ x, z, r: radius })),
    trees: inside.filter((o) => o.type !== "rock").map(({ x, z }) => ({ x, z })),
    cracks: course.cracks.map(({ left, right, start, end }) => ({
      left: Math.max(left, -half),
      right: Math.min(right, half),
      start,
      end,
    })),
    pits: [...(course.pits ?? [])],
    bears: (course.bears ?? []).map(({ x, z }) => ({ x, z })),
    cubs: course.throwers === "cubs",
    monkeys: (course.monkeys ?? []).map(({ x, z }) => ({ x, z })),
    families: [...(course.families ?? []), ...(course.broods ?? [])].map(({ x, z }) => ({ x, z })),
    sleepers: (course.sleepers ?? []).map(({ x, z }) => ({ x, z })),
    shakers: (course.shakers ?? []).flatMap(({ x, z, scare }) => [{ x, z }, ...(scare ? [{ x: scare.x, z: scare.z }] : [])]),
    dashers: (course.dashers ?? []).map((d) => ({ x: dashAt(d, d.way.z).x, z: d.way.z })),
    road: course.fork ? along(course.fork) : [],
    roadHalf: course.fork?.half ?? 0,
    pairs: (course.pairs ?? []).map(({ x, z }) => ({ x, z })),
    snowmen: (course.snowmen ?? []).map((s) => ({ x: s.x, z: s.z, r: snowmanSize(s).radius })),
    bridges: course.bridges ?? [],
    furrows: (course.comers ?? []).filter((o) => o.kind === "ball"),
    slides: (course.comers ?? [])
      .filter((o) => o.kind === "slide")
      .map((s) => {
        const ends = [-1, -0.5, 0, 0.5, 1].map((v) => s.z + v * s.half);
        return [
          ...ends.map((z) => ({ x: slideFront(s, 1, z), z })),
          { x: s.start, z: ends[4] },
          { x: s.start, z: ends[0] },
        ];
      }),
    kickers: course.kickers,
    sights: course.sights.map((s) => ({ id: s.id, ...sightAt(s, half) })),
    drops: (course.narrows ?? []).flatMap((n) => {
      if (n.holes) return n.holes.map(hole);
      const rows = Array.from({ length: Math.ceil((n.end - n.start) / 8) + 1 }, (_, i) =>
        Math.min(n.end, n.start + i * 8),
      );
      const edge = (at: (z: number) => number) =>
        rows.map((z) => ({ x: Math.max(-half, Math.min(half, at(z))), z }));
      // Between one ledge and the next, and out to both sides.
      const ledges = [...n.ledges].sort((a, b) => a.left(n.start) - b.left(n.start));
      return [...ledges, null].map((l, i) => [
        ...edge(ledges[i - 1]?.right ?? (() => -half)),
        ...edge(l?.left ?? (() => half)).reverse(),
      ]);
    }),
    // Beside drops the edges show the way.
    floor: centre && !course.narrows
      ? Array.from({ length: Math.floor(course.length / 20) + 1 }, (_, i) => ({
          x: centre(i * 20),
          z: i * 20,
        }))
      : [],
  };
}
