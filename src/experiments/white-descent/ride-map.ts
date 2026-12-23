import { sightAt } from "./free-ride";
import type { Course } from "./courses";
import type { Gate } from "./trial";
import type { Descent } from "./engine";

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
  // Rows (z), each across the middle.
  kickers: number[];
  sights: (Point & { id: string })[];
  // The floor of a winding course, every 20 m.
  floor: Point[];
};
export function courseMarks(race: Descent, course: Course): Marks {
  const { half, obstacles } = race;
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
    kickers: course.kickers,
    sights: course.sights.map((s) => ({ id: s.id, ...sightAt(s, half) })),
    floor: centre
      ? Array.from({ length: Math.floor(course.length / 20) + 1 }, (_, i) => ({
          x: centre(i * 20),
          z: i * 20,
        }))
      : [],
  };
}
