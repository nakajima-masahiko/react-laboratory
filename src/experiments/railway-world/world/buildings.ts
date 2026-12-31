import { facilities, roads, river, type Point } from './city.ts';
import { segments, distance } from './routing.ts';
import { coast } from '../routeGeometry.ts';
export type Rect = { x: number; z: number; w: number; h: number };
export function overlaps(a: Rect, b: Rect, pad = 0) {
  return Math.abs(a.x - b.x) * 2 < a.w + b.w + 2 * pad && Math.abs(a.z - b.z) * 2 < a.h + b.h + 2 * pad;
}
export function touches(q: Rect, a: Point, b: Point, pad = 0) {
  const x = (a[0] + b[0]) / 2 - q.x,
    z = (a[1] + b[1]) / 2 - q.z;
  const u = (b[0] - a[0]) / 2,
    v = (b[1] - a[1]) / 2,
    w = q.w / 2 + pad,
    h = q.h / 2 + pad;
  return (
    Math.abs(x) <= w + Math.abs(u) &&
    Math.abs(z) <= h + Math.abs(v) &&
    Math.abs(x * v - z * u) <= w * Math.abs(v) + h * Math.abs(u)
  );
}
export const parcels = facilities.map((f) => ({
  x: f.point[0],
  z: f.point[1],
  w: 2 * (f.site[2][0] - f.point[0]),
  h: 2 * (f.point[1] - f.site[2][1]),
  f,
}));
type Building = Rect & { angle: number; height: number; role: string; owner?: string };
export function bounds(b: Building) {
  const c = Math.abs(Math.cos(b.angle)),
    s = Math.abs(Math.sin(b.angle));
  return { x: b.x, z: b.z, w: c * b.w + s * b.h, h: s * b.w + c * b.h };
}
export const edges = segments(roads);
export function generate() {
  let seed = 239;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const buildings: Building[] = [];
  // Index obstacles by 160 m east-west strips. A candidate only needs its centre strip.
  const strips = new Map<number, { lots: Rect[]; lines: typeof edges }>();
  function strip(i: number) {
    if (!strips.has(i)) strips.set(i, { lots: [], lines: [] });
    return strips.get(i)!;
  }
  function cover(a: number, b: number, visit: (s: ReturnType<typeof strip>) => void) {
    for (let i = Math.floor((a - 80) / 160); i <= Math.floor((b + 80) / 160); i++) visit(strip(i));
  }
  function reserve(q: Rect) {
    cover(q.x - q.w / 2, q.x + q.w / 2, (s) => s.lots.push(q));
  }
  for (const edge of edges)
    cover(Math.min(edge.a[0], edge.b[0]), Math.max(edge.a[0], edge.b[0]), (s) => s.lines.push(edge));
  parcels.forEach(reserve);
  for (let x = 0; x <= 10000; x += 2000) reserve({ x, z: -49, w: x === 0 ? 200 : 106, h: 59 });
  for (const { x, z, w, h, f } of parcels) {
    function place(role: string, dx: number, dz: number, width: number, depth: number, height: number) {
      buildings.push({ x: x + dx, z: z + dz, w: width, h: depth, height, role, owner: f.id, angle: 0 });
    }
    if (f.id === 'shrine') {
      place('社殿', 0, -18, 54, 28, 9);
      continue;
    }
    if (f.kind === '公園' || f.id === 'bus') continue;
    if (f.id === 'arcade' || f.id === 'shops') {
      for (let j = -4; j <= 4; j++) place('店', (j * w) / 10, -3, w / 11, h * 0.55, 7);
    } else if (f.kind === '教育') {
      place('校舎', 0, -h * 0.32, w * 0.68, h * 0.16, 14);
      place('体育館', -w * 0.32, 7, w * 0.19, h * 0.33, 11);
      if (f.id === 'college') place('研究棟', w * 0.32, 20, w * 0.22, 52, 18);
    } else if (f.kind === '住宅') {
      for (const a of [-1, 1])
        for (const b of [-1, 0, 1])
          place('住棟', a * w * 0.2, b * h * 0.27, w * 0.33, h * 0.12, f.id === 'estate' ? 18 : 7);
    } else {
      place(f.kind, 0, -h * 0.14, w * 0.73, h * 0.44, f.kind === '業務' ? 42 : 17);
      if (f.kind === '医療') place('外来', -w * 0.17, h * 0.24, w * 0.36, h * 0.16, 8);
    }
  }
  // Frontage follows the street tangent. Reserve even the corners of rotated roofs.
  for (const { a, b, road } of edges) {
    if (['橋', '駅口', '入口', '踏切', '堤防', '遊歩道', '緑道', '参道', '階段'].includes(road.kind))
      continue;
    const len = distance(a, b),
      angle = Math.atan2(b[1] - a[1], b[0] - a[0]),
      dx = Math.cos(angle),
      dz = Math.sin(angle);
    for (const side of [-1, 1]) {
      let along = 4;
      while (along < len) {
        const u = a[0] + along * dx,
          v = a[1] + along * dz;
        const core = Math.abs(u) < 720 && v > -860,
          shop = road.kind === '旧街道',
          yard = u > 5650 && u < 6950;
        const w = (core ? 53 : yard ? 55 : shop ? 10 : 18) * (0.76 + rand() * 0.62);
        const h = (core || yard ? 40 : shop ? 28 : 19) * (0.75 + rand() * 0.52);
        const offset = (road.width / 2 + h / 2 + 4 + Math.abs(dx * dz) * w) * side;
        const x = u + (dx * w) / 2 - dz * offset,
          z = v + (dz * w) / 2 + dx * offset;
        along += w + (shop ? 1 : 4);
        if (
          along > len ||
          (x > 9010 && rand() < 0.84) ||
          (x > 7080 && x < 9000 && rand() < 0.22) ||
          z > coast(x) - 48 ||
          Math.abs(x - river(z)) < 225
        )
          continue;
        const role = core ? '業務' : yard ? '倉庫' : shop ? '店' : rand() < 0.24 ? '瓦' : '住宅';
        const height = core ? 12 + 45 * (1 - Math.min(1, Math.hypot(x, z) / 1100)) : yard ? 12 : 7;
        const building = { x, z, w, h, angle, height, role };
        const rect = bounds(building);
        const { lots, lines } = strip(Math.floor(x / 160));
        if (
          lots.some((t) => overlaps(t, rect, 1)) ||
          lines.some((e) => touches(rect, e.a, e.b, e.road.width / 2 + 1))
        )
          continue;
        buildings.push(building);
        reserve(rect);
      }
    }
  }
  return buildings;
}
export const buildings = generate();

// Reserve the sports ground and courts as usable 3D footprints too.
export const campuses = parcels
  .filter((p) => p.f.kind === '教育')
  .map(({ x, z, w, h, f }) => {
    const college = f.id === 'college';
    const field = {
      x: x + (college ? 0 : 0.075) * w,
      z: z + 0.18 * h,
      w: w * (college ? 0.34 : 0.47),
      h: h * 0.38,
    };
    const courts = college
      ? []
      : [-0.12, 0.11].map((dz) => ({ x: x + w * 0.41, z: z + dz * h, w: 18, h: 32 }));
    return { owner: f.id, gate: f.entry, field, courts };
  });
