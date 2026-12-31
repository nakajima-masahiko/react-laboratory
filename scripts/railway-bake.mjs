// A deterministic regional extract. The 3D viewer never runs the city-wide
// parcel generator, pathfinder or atlas on startup.
import { writeFileSync } from 'node:fs';
import { buildings, campuses, edges, parcels } from '../src/experiments/railway-world/world/buildings.ts';
import { stationPoint } from '../src/experiments/railway-world/world/city.ts';
export const path = new URL('../src/experiments/railway-world/world/shiomi.json', import.meta.url);
export function bake() {
  const station = stationPoint(2),
    radius = 800;
  const streets = edges
    .filter(
      ({ a, b }) =>
        Math.max(a[0], b[0]) >= station[0] - radius && Math.min(a[0], b[0]) <= station[0] + radius,
    )
    .map(({ a, b, road }) => ({ a, b, width: road.width, kind: road.kind }));
  const plots = parcels
    .filter((p) => p.f.station === 2)
    .map(({ f, ...rect }) => ({ ...rect, id: f.id, entry: f.entry, site: f.site }));
  const campus = campuses.find((c) => c.owner === 'school');
  const path = parcels.find((p) => p.f.id === 'school').f.walk;
  const houses = buildings.filter((b) => Math.abs(b.x - station[0]) < radius);
  return (
    JSON.stringify({ station, radius, streets, plots, campus, path, houses }, (_, v) =>
      typeof v === 'number' ? +v.toFixed(6) : v,
    ) + '\n'
  );
}
if (import.meta.main) writeFileSync(path, bake());
