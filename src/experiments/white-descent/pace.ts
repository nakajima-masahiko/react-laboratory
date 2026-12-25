import type { Course } from "./courses";
import type { Medal } from "./trial";

// How fast the run is skied, picked on the course map. A faster pace runs the
// same physics steps in less time, which is the same as a run where everyone
// skis faster and gravity is stronger to match. Every line, jump, pit and
// animal therefore stays just where it was, and all that shrinks is the time
// to react. The engine goes on counting its own seconds; whatever a player
// reads or the device keeps (times, speeds, bests) is real, on the clock.
export type Pace = "standard" | "fast" | "extreme";
export const paces: Record<Pace, { label: string; rate: number; note: string }> = {
  standard: { label: "標準", rate: 1, note: "基本の速さ" },
  fast: { label: "高速", rate: 1.25, note: "1.25倍の速さ。判断も早めに" },
  extreme: { label: "超高速", rate: 1.5, note: "1.5倍の速さ。コースを覚えた人向け" },
};
export const paceOrder = Object.keys(paces) as Pace[];
/** Seconds of the engine per second on the clock. */
export const rateOf = (course: Pick<Course, "pace">) => paces[course.pace ?? "standard"].rate;

const made = new WeakMap<Course, Map<Pace, Course>>();
/** The course at a pace. The standard one is the very same object, so its
 *  bests and the locked baseline are untouched. */
export function paced(course: Course, pace: Pace): Course {
  if (pace === "standard") return course;
  let own = made.get(course);
  if (!own) made.set(course, (own = new Map()));
  let c = own.get(pace);
  if (!c) {
    const { rate } = paces[pace];
    c = {
      ...course,
      pace,
      stats: { ...course.stats, seconds: Math.round(course.stats.seconds / rate) },
      medals: course.medals.map(([m, t]): [Medal, number] => [m, Math.round((t / rate) * 10) / 10]),
    };
    own.set(pace, c);
  }
  return c;
}
