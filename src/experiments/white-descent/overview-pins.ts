// Where the name pins of the 3D map stand on the screen. Skiers are often
// a few metres apart, which is nothing on a map of the whole course, so the
// pins fan out round them: each takes the nearest place that covers neither
// another pin nor the spot where anybody is.
export type Spot = {
  id: string;
  // The skier on the screen, and the size of the pin (px).
  x: number;
  y: number;
  w: number;
  h: number;
};
export type Box = { left: number; top: number; w: number; h: number };

const GAP = 3;
const STEM = 14;
/** One box per spot, in the order given: the first one chooses first.
 *  blocked: what else lies over the map. */
export function placePins(
  spots: readonly Spot[],
  width: number,
  height: number,
  blocked: readonly Box[] = [],
): Box[] {
  const taken = [...blocked];
  const clamp = (v: number, max: number) => Math.max(0, Math.min(Math.max(0, max), v));
  return spots.map(({ x, y, w, h }) => {
    let best: Box = { left: 0, top: 0, w, h },
      least = Infinity;
    for (let row = 0; row < 5; row++)
      for (const side of [-1, 1])
        for (const slide of [0, -0.6, 0.6, -1.1, 1.1, -1.7, 1.7, -2.3, 2.3]) {
          const rise = STEM + row * (h + GAP);
          const left = clamp(x - w / 2 + slide * w, width - w),
            top = clamp(side < 0 ? y - rise - h : y + rise, height - h);
          let cost = Math.hypot(left + w / 2 - x, top + h / 2 - y) + (side > 0 ? 12 : 0);
          for (const t of taken) {
            const across = Math.min(left + w, t.left + t.w) - Math.max(left, t.left) + GAP,
              down = Math.min(top + h, t.top + t.h) - Math.max(top, t.top) + GAP;
            if (across > 0 && down > 0) cost += 1000 + across * down;
          }
          for (const s of spots)
            if (s.x > left - 5 && s.x < left + w + 5 && s.y > top - 5 && s.y < top + h + 5)
              cost += 200;
          if (cost < least) {
            least = cost;
            best = { left, top, w, h };
          }
        }
    taken.push(best);
    return best;
  });
}
