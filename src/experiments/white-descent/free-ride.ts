import type { Sight } from "./courses";
import type { Descent, Input } from "./engine";
import { TrickJudge, type Landing } from "./tricks";

export type FreeView = {
  score: number;
  last: Landing | null;
  // Places reached in this run and the last of them.
  sight: Sight | null;
  sightAt: number;
  found: string[];
  // The place coming up: which side, how far on, its name once known. A
  // phone held upright does not see the edges.
  next: { side: -1 | 1; metres: number; name: string } | null;
};
/** From how far ahead a place is announced (m). */
export const AHEAD = 210;
/** How near counts as a visit (m): anywhere along the edge beside it. */
export const REACH = 30;
/** Where a sight stands: just outside the boundary, out of everyone's way. */
export const sightAt = (s: Sight, half: number) => ({
  x: s.side * (half + 9),
  z: s.z,
});

// Free Ride's own business (#153 phase 6): tricks and places to find. It
// follows the run from onStep and changes nothing in it.
export class FreeRide {
  on = false;
  readonly judge = new TrickJudge();
  // Every place ever found, from storage; grows as the run finds more.
  found: Set<string>;
  sight: Sight | null = null;
  sightAt = 0;
  // Told of a place found for the first time.
  onFind: (() => void) | null = null;
  private race: Descent;
  constructor(race: Descent, found: Iterable<string> = []) {
    this.race = race;
    this.found = new Set(found);
  }
  /** After every step of the run. */
  follow(input: Input) {
    const race = this.race;
    if (race.tick === 1) this.sight = null;
    if (!this.on) return;
    this.judge.step(race, input);
    for (const s of race.course.sights) {
      if (Math.abs(s.z - race.z) > REACH || this.sight === s) continue;
      const at = sightAt(s, race.half);
      if (Math.hypot(at.x - race.x, at.z - race.z) > REACH) continue;
      this.sight = s;
      this.sightAt = race.time;
      if (!this.found.has(s.id)) {
        this.found.add(s.id);
        this.onFind?.();
      }
    }
  }
  switch(on: boolean) {
    this.on = on;
    this.judge.reset();
    this.sight = null;
  }
  view(): FreeView {
    const { race } = this;
    const next = race.course.sights.find(
      (s) => s !== this.sight && s.z > race.z - 4 && s.z < race.z + AHEAD,
    );
    return {
      score: this.judge.score,
      last: this.judge.last,
      sight: this.sight,
      sightAt: this.sightAt,
      next: next
        ? {
            side: next.side,
            metres: Math.max(0, Math.round((next.z - race.z) / 10) * 10),
            name: this.found.has(next.id) ? next.name : "？",
          }
        : null,
      found: this.race.course.sights
        .filter((s) => this.found.has(s.id))
        .map((s) => s.id),
    };
  }
}
