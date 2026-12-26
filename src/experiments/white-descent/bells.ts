// Small bells hung along a quiet way, by turns on the left and on the right.
// Each sounds the next note of a tune as a skier swings by beneath it, so the
// turns make the music and their speed is its tempo. They change nothing
// about the run.
export type Bell = {
  // Where it hangs, and the trunk that holds it out over the way.
  x: number;
  z: number;
  trunk: number;
  // Its note (MIDI).
  note: number;
};
/** How near to one a skier passes to ring it (m, from side to side): on its
 *  own side, or up to a metre past the middle. */
export const RING = 7.7;
/** How far from the middle of the way a bell and its trunk are (m). */
export const HANG = 6.7;
export const TRUNK = 11.8;

// "Hidden bells", an original tune in D major to go with "Sunward" (music.ts):
// one phrase for each stretch of the wood, the last one home to D.
export const tune = [
  [74, 78, 81, 83, 81, 78, 76],
  [78, 81, 83, 86, 83, 81, 78],
  [81, 78, 76, 74, 76, 71, 74],
];
/** The bells passed between one place and the next. */
export const rungBetween = (
  bells: readonly Bell[],
  from: { x: number; z: number },
  to: { x: number; z: number },
) =>
  bells.filter((b) => {
    if (b.z <= from.z || b.z > to.z) return false;
    const t = (b.z - from.z) / (to.z - from.z);
    return Math.abs(from.x + (to.x - from.x) * t - b.x) < RING;
  });
