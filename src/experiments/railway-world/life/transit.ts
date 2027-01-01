import type { District } from '../world/grade.ts';
import { travel } from '../travel.ts';
const clamp = (n: number) => Math.max(0, Math.min(1, n));
export const vehicles = ['kei', 'sedan', 'van', 'taxi', 'delivery', 'truck', 'bus'] as const;
export type Vehicle = (typeof vehicles)[number];
export function busAt(seconds: number) {
  const t = seconds % 32;
  const offset = t < 8 ? 42 * (1 - t / 8) ** 2 : t < 19 ? 0 : -42 * clamp((t - 19) / 8) ** 2;
  const door = clamp(t - 8) * clamp(18 - t);
  return {
    offset,
    door,
    braking: t >= 3 && t < 19,
    visible: t < 27,
    phase:
      t < 8
        ? 'approach'
        : t < 9
          ? 'open'
          : t < 17
            ? 'board'
            : t < 18
              ? 'close'
              : t < 19
                ? 'ready'
                : t < 27
                  ? 'depart'
                  : 'away',
    queue: Array.from({ length: 5 }, (_, i) => {
      const distance = travel(t - 9.1 - i * 0.39, i * 0.98 + 2.54, 1.34);
      const ahead = Math.max(0, i * 0.98 - distance);
      const inside = Math.max(0, distance - i * 0.98);
      return { ahead, inside, distance, boarded: inside >= 2.53 };
    }),
  };
}
// A moving lattice keeps a fixed headway across district boundaries. Only
// sample the through boulevard, never the rail crossings or pedestrian graph.
export function lanes(data: District) {
  return data.streets.filter(
    (e) =>
      e.car &&
      e.width >= 14 &&
      e.a[0] < e.b[0] &&
      (e.kind === '幹線' || e.kind === '橋') &&
      Math.min(e.a[1], e.b[1]) >= -115 &&
      Math.max(e.a[1], e.b[1]) <= -76,
  );
}
export function roadTraffic(edges: ReturnType<typeof lanes>, focus: number, t: number, amount: number) {
  const result = [];
  for (const dir of [-1, 1])
    for (const bike of [false, true]) {
      const speed = bike ? 4.3 : 8.2,
        spacing = bike ? 115 : 86;
      const shift = dir * speed * t + (bike ? 223 : 161) + (dir < 0 ? 49 : 0);
      for (let i = Math.floor((focus - shift - 215) / spacing); i <= (focus - shift + 215) / spacing; i++) {
        const x = i * spacing + shift;
        const seed = Math.abs(i * 37 + dir * 9);
        if ((seed % 13) / 13 >= amount) continue;
        const edge = edges.find((e) => x >= e.a[0] && x < e.b[0]);
        if (!edge) continue;
        const { a, b } = edge,
          slope = (b[1] - a[1]) / (b[0] - a[0]);
        const z = a[1] + (x - a[0]) * slope - dir * (bike ? 5.13 : 2.13);
        result.push({
          x,
          z,
          bike,
          dir,
          seed,
          yaw: -Math.atan(slope) + (dir === 1 ? 0 : Math.PI),
          distance: speed * t,
          kind: vehicles[seed % 6],
        });
      }
    }
  return result;
}
