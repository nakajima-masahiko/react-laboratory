import district from './shiomi.json' with { type: 'json' };
import { elevation } from './streets.ts';
export { district };
export type House = (typeof district.houses)[number];
export const school = district.plots.find((p) => p.id === 'school')!;
const [gx, gz] = district.campus.gate;
const datum = elevation([district.station[0], 0]) + 2.3;
export const terrace = elevation([gx, gz]) - datum;
export function ground(x: number, z: number) {
  const rise = elevation([x, z]) - datum;
  const distance = Math.max(0, Math.abs(x - school.x) - school.w / 2, Math.abs(z - school.z) - school.h / 2);
  return terrace + (rise - terrace) * Math.min(1, Math.max(0, distance - 9) / 23);
}
export function foundation(b: House) {
  const c = Math.cos(b.angle),
    s = Math.sin(b.angle);
  // The bend at the edge of the school terrace can lie between corners.
  const heights = [];
  for (let i = -4; i <= 4; i++)
    for (let j = -4; j <= 4; j++) {
      const u = (i * b.w) / 8,
        v = (j * b.h) / 8;
      heights.push(ground(b.x + u * c - v * s, b.z + u * s + v * c));
    }
  return { top: Math.max(...heights) + 0.14, bottom: Math.min(...heights) - 0.4 };
}
export function openGround(x: number, z: number, r: number) {
  for (const p of district.plots)
    if (Math.abs(x - p.x) < p.w / 2 + r && Math.abs(z - p.z) < p.h / 2 + r) return false;
  for (const b of district.houses) {
    const dx = x - b.x,
      dz = z - b.z;
    if (Math.abs(dx) > 45 || Math.abs(dz) > 45) continue;
    const c = Math.cos(b.angle),
      s = Math.sin(b.angle);
    if (Math.abs(dx * c + dz * s) < b.w / 2 + r && Math.abs(dz * c - dx * s) < b.h / 2 + r) return false;
  }
  for (const { a, b, width } of district.streets) {
    const u = b[0] - a[0],
      v = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / (u * u + v * v)));
    if ((x - a[0] - t * u) ** 2 + (z - a[1] - t * v) ** 2 < (r + width / 2) ** 2) return false;
  }
  return true;
}
