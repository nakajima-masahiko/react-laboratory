import type { Point } from './city.ts';
import { elevation, street, type Street } from './streets.ts';
export const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const lengthOf = (p: Point[]) => p.reduce((sum, a, i) => (i ? sum + distance(p[i - 1], a) : 0), 0);
export function segments(roads: Street[]) {
  return roads.flatMap((road, id) =>
    road.points.slice(1).map((b, i) => ({ a: road.points[i], b, road, id })),
  );
}
export function approach(entry: Point, roads: Street[], name: string) {
  const [x, z] = entry;
  let y = Infinity;
  for (const { a, b } of segments(roads)) {
    if (a[0] === b[0]) continue;
    const t = (x - a[0]) / (b[0] - a[0]),
      v = a[1] + t * (b[1] - a[1]);
    if (t >= 0 && t <= 1 && v > z && v < y) y = v;
  }
  if (!Number.isFinite(y) || y - z > 200) throw Error('接道なし ' + name);
  return street('入口', name, [entry, [x, y]]);
}
const key = (p: Point) => p.map((n) => Math.round(n * 1000)).join(',');
type Link = { to: string; road: number; distance: number; cost: number };
export function graph(roads: Street[]) {
  const nodes = new Map<string, { point: Point; links: Link[] }>();
  const pieces = segments(roads.filter((r) => r.walk));
  const cuts = pieces.map(({ a, b }) => [a, b]);
  // Split at-grade crossings only, including T junctions.
  pieces.forEach(({ a, b, road }, i) => {
    const dx = b[0] - a[0],
      dz = b[1] - a[1];
    for (let j = 0; j < i; j++) {
      const { a: c, b: d, road: other } = pieces[j];
      if (road.level !== other.level) continue;
      const u = d[0] - c[0],
        v = d[1] - c[1],
        det = dx * v - dz * u;
      if (!det) continue;
      const t = ((c[0] - a[0]) * v - (c[1] - a[1]) * u) / det,
        r = ((c[0] - a[0]) * dz - (c[1] - a[1]) * dx) / det;
      if (Math.min(t, r) < -1e-8 || Math.max(t, r) > 1.00000001) continue;
      const p: Point = [a[0] + dx * t, a[1] + dz * t];
      cuts[i].push(p);
      cuts[j].push(p);
    }
  });
  cuts.forEach((points, i) => {
    const { a, road, id } = pieces[i];
    points.sort((p, q) => distance(p, a) - distance(q, a));
    const node = (p: Point) => road.level + '/' + key(p);
    points.forEach((p, j) => {
      const k = node(p);
      if (!nodes.has(k)) nodes.set(k, { point: p, links: [] });
      if (!j) return;
      const q = points[j - 1],
        l = node(q);
      if (l === k) return;
      const metres = distance(q, p);
      const cost =
        metres * (road.kind === '階段' ? 1.2 : 1) +
        Math.abs(elevation(p) - elevation(q)) * 1.5 +
        (road.kind === '踏切' ? 12 : 0);
      const link = { road: id, distance: metres, cost };
      nodes.get(k)!.links.push({ ...link, to: l });
      nodes.get(l)!.links.push({ ...link, to: k });
    });
  });
  return nodes;
}
export function shortest(nodes: ReturnType<typeof graph>, a: Point, b: Point): Point[] {
  const start = '0/' + key(a),
    end = '0/' + key(b);
  const pending = new Set([start]),
    cost = new Map([[start, 0]]),
    prev = new Map<string, string>();
  while (pending.size && nodes.has(start)) {
    let id = start,
      min = Infinity;
    for (const k of pending)
      if (cost.get(k)! < min) {
        min = cost.get(k)!;
        id = k;
      }
    if (id === end) {
      const result = [nodes.get(id)!.point];
      while (id !== start) {
        id = prev.get(id)!;
        result.push(nodes.get(id)!.point);
      }
      return result.reverse();
    }
    pending.delete(id);
    for (const edge of nodes.get(id)!.links) {
      const candidate = min + edge.cost;
      if (candidate >= (cost.get(edge.to) ?? Infinity)) continue;
      cost.set(edge.to, candidate);
      prev.set(edge.to, id);
      pending.add(edge.to);
    }
  }
  throw Error('徒歩接続なし ' + start + ' → ' + end);
}
