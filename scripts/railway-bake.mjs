// A deterministic regional extract. The 3D viewer never runs the city-wide
// parcel generator, pathfinder or atlas on startup.
import { writeFileSync } from 'node:fs';
import { buildings, campuses, edges, parcels } from '../src/experiments/railway-world/world/buildings.ts';
import { journeys } from '../src/experiments/railway-world/world/journeys.ts';
import { stationPoint } from '../src/experiments/railway-world/world/city.ts';
export const path = new URL('../src/experiments/railway-world/world/shiomi.json', import.meta.url);
export const fileFor = (id) => new URL(id === 2 ? 'shiomi.json' : 'district' + id + '.json', path);
export function bake(id = 2) {
  const station = stationPoint(id),
    radius = 1000;
  const streets = edges
    .filter(
      ({ a, b }) =>
        Math.max(a[0], b[0]) >= station[0] - radius && Math.min(a[0], b[0]) <= station[0] + radius,
    )
    .map(({ a, b, road }) => ({ a, b, width: road.width, kind: road.kind, car: road.car }));
  const plots = parcels
    .filter((p) => p.f.station === id)
    .map(({ f, ...rect }) => ({
      ...rect,
      name: f.name,
      id: f.id,
      entry: f.entry,
      site: f.site,
      walk: f.walk,
    }));
  const routes = plots.map((p) => ({ id: p.id, points: p.walk }));
  if (id === 1) routes.push({ id: 'return', points: journeys.find((j) => j.stop).exit });
  const walks = routes.map(({ id, points }) => ({
    id,
    legs: points.slice(1).map((b, i) => {
      const a = points[i],
        x = (a[0] + b[0]) / 2,
        z = (a[1] + b[1]) / 2;
      const road = streets.find((s) => {
        const dx = s.b[0] - s.a[0],
          dz = s.b[1] - s.a[1],
          u = x - s.a[0],
          v = z - s.a[1];
        return (
          Math.abs(dx * v - dz * u) < 0.001 && u * dx + v * dz >= 0 && u * dx + v * dz <= dx * dx + dz * dz
        );
      });
      if (!road || road.kind === '踏切') throw Error('Unsafe walk ' + id + ' ' + a + ' ' + b);
      return { a, b, width: road.width, kind: road.kind, car: road.car };
    }),
  }));
  const campus = campuses.find((c) => plots.some((p) => p.id === c.owner)) ?? null;
  const path = plots.find((p) => p.id === 'school') ? parcels.find((p) => p.f.id === 'school').f.walk : [];
  const houses = buildings
    .filter((b) => Math.max(0, Math.min(5, Math.floor((b.x + 1000) / 2000))) === id)
    .map((b) => ({ ...b, id: Math.round(b.x * 100) * 1000000 + Math.round(-b.z * 100), district: id }));
  return (
    JSON.stringify({ id, station, radius, streets, walks, plots, campus, path, houses }, (_, v) =>
      typeof v === 'number' ? +v.toFixed(6) : v,
    ) + '\n'
  );
}
if (import.meta.main) for (let id = 0; id < 6; id++) writeFileSync(fileFor(id), bake(id));
if (import.meta.main)
  writeFileSync(
    new URL('terraces.json', path),
    JSON.stringify(parcels.filter((p) => p.f.id !== 'school').map(({ x, z, w, h }) => ({ x, z, w, h }))) +
      '\n',
  );
