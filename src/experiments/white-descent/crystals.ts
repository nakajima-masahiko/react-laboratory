import type { CourseId } from "./courses";
import { crystalPlaces } from "./crystal-places";

// Snow crystals to pick up on the way. They hang in strings along a line that
// can really be skied, so whoever follows them learns the course. They change
// nothing about the run: neither its physics nor its time.
export type Crystal = {
  x: number;
  z: number;
  // Height of the feet of a skier who passes there (m over the snow).
  up: number;
  string: number;
  // Its place in its string, and whether it is the last one there.
  step: number;
  last: boolean;
};
/** How near one has to pass (m), from side to side and in height. */
export const PICK = { across: 1.9, high: 1.7 };

const made = new Map<CourseId, readonly Crystal[]>();
/** All of a course, from the start line down. */
export function crystalsOf(id: CourseId): readonly Crystal[] {
  let list = made.get(id);
  if (!list) {
    list = crystalPlaces[id].flatMap((places, string) =>
      places.map(([x, z, up], step) => ({ x, z, up, string, step, last: step === places.length - 1 })),
    );
    made.set(id, list);
  }
  return list;
}
