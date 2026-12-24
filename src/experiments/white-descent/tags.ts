// Name tags of skiers close together on the screen: the nearest keeps its
// place over the head and the ones behind move up until all can be read.
export type Tag = {
  // Centre and size on the screen, y upwards, in any one unit.
  x: number;
  y: number;
  width: number;
  height: number;
  // Distance from the camera.
  far: number;
};
const GAP = 0.12; // of a tag's height

/** How far each tag has to go up, in the same order. */
export function liftTags(tags: readonly Tag[]): number[] {
  const lifts = tags.map(() => 0);
  const placed: { x: number; y: number; width: number; height: number }[] = [];
  const order = tags.map((_, i) => i).sort((a, b) => tags[a].far - tags[b].far || a - b);
  for (const i of order) {
    const t = tags[i];
    let y = t.y;
    // Going up past one tag can meet the next, so from the lowest upwards.
    for (const p of [...placed].sort((a, b) => a.y - b.y)) {
      const room = ((p.height + t.height) / 2) * (1 + GAP);
      if (Math.abs(p.x - t.x) < (p.width + t.width) / 2 && Math.abs(p.y - y) < room)
        y = p.y + room;
    }
    lifts[i] = y - t.y;
    placed.push({ ...t, y });
  }
  return lifts;
}
