// A finer mesh for one course. The usual piste is a square grid of 10 m
// cells: too coarse for a path 11 m wide with a cliff on each side. A course
// with a grid of its own says where its columns and rows of vertices stand,
// and how far each row is shifted sideways, so a column can run along the
// very edge of a winding path. Between two rows the shift is linear, which
// keeps every triangle a plane: the drawing and the skier share one surface.
export type Grid = {
  // Ascending. Columns are measured from the row's centre.
  columns: number[];
  rows: number[];
  // The centre of each row (x), one per row.
  centres: number[];
};
type Vertex = (x: number, z: number, seed: number) => number;

// The interval of an ascending list that holds v; the end ones reach on.
const slot = (list: number[], v: number) => {
  let lo = 0,
    hi = list.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (list[mid] <= v) lo = mid;
    else hi = mid;
  }
  return lo;
};
/** The centre between the rows: x at z. */
export function gridCentre({ rows, centres }: Omit<Grid, "columns">, z: number) {
  const j = slot(rows, z),
    v = Math.max(0, Math.min(1, (z - rows[j]) / (rows[j + 1] - rows[j])));
  return centres[j] + (centres[j + 1] - centres[j]) * v;
}
/** Height and exact normal of the triangle under (x, z). */
export function gridSurface(grid: Grid, terrain: Vertex, x: number, z: number, seed: number) {
  const { columns, rows, centres } = grid;
  const j = slot(rows, z),
    deep = rows[j + 1] - rows[j],
    v = (z - rows[j]) / deep,
    shift = centres[j + 1] - centres[j],
    at = x - centres[j] - shift * v,
    i = slot(columns, at),
    wide = columns[i + 1] - columns[i],
    u = (at - columns[i]) / wide;
  const corner = (m: number, n: number) => terrain(columns[m] + centres[n], rows[n], seed);
  // b and c lie on the diagonal, as in the 10 m grid.
  const b = corner(i + 1, j),
    c = corner(i, j + 1),
    lower = u + v <= 1,
    a = lower ? corner(i, j) : corner(i + 1, j + 1);
  const height = lower
    ? a + (b - a) * u + (c - a) * v
    : a + (c - a) * (1 - u) + (b - a) * (1 - v);
  const dx = (lower ? b - a : a - c) / wide;
  const dz = (lower ? c - a : a - b) / deep - (dx * shift) / deep;
  const length = Math.hypot(dx, 1, dz);
  return { height, normal: { x: -dx / length, y: 1 / length, z: -dz / length } };
}
/** The corners a, b, c, d of every cell, for the mesh. */
export function* gridCells({ columns, rows, centres }: Grid) {
  for (let j = 0; j + 1 < rows.length; j++)
    for (let i = 0; i + 1 < columns.length; i++)
      yield [
        [columns[i] + centres[j], rows[j]],
        [columns[i + 1] + centres[j], rows[j]],
        [columns[i] + centres[j + 1], rows[j + 1]],
        [columns[i + 1] + centres[j + 1], rows[j + 1]],
      ] as const;
}
