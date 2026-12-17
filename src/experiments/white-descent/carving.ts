export type Settings = {
  model: "sidecut" | "relaxation";
  assistance: "beginner" | "expert";
  snow: "auto" | "ice" | "packed" | "powder";
  lowMotion: boolean;
  sensitivity: number;
};
export const defaults: Settings = {
  model: "sidecut",
  assistance: "beginner",
  snow: "auto",
  lowMotion: false,
  sensitivity: 1,
};
export const snowpack = {
  packed: { resistance: 0.19, brake: 10, grip: 1 },
  powder: { resistance: 0.64, brake: 12, grip: 0.83 },
  ice: { resistance: 0.07, brake: 5.6, grip: 0.49 },
};
export function snowAt(x: number, z: number) {
  if (Math.abs(x) > 37) return "powder";
  return z % 600 > 290 && z % 600 < 370 ? "ice" : "packed";
}
export function courseObstacles(seed: number) {
  return Array.from({ length: 24 }, (_, i) => {
    const rock = i % 4 === 1 || i % 4 === 2;
    return {
      id: i,
      type: rock ? ("rock" as const) : ("tree" as const),
      x: (i % 2 ? -1 : 1) * (18 + ((seed * 13 + i * 17) % 37)),
      z: 155 + 66 * i,
      radius: rock ? 1.45 : 0.48,
      height: rock ? 1.55 : 7,
    };
  });
}
type Point = { x: number; y: number; z: number };
export type Obstacle = ReturnType<typeof courseObstacles>[number] & {
  base: number;
};
// Intersect travel segment with the expanded cylinder AND its vertical interval.
// Endpoints can both be outside. Return earliest impact fraction, including tangency.
export function impact(a: Point, b: Point, o: Obstacle) {
  const radius = o.radius + 0.42;
  if (a.z > o.z + radius || b.z < o.z - radius) return null;
  const dx = b.x - a.x,
    dz = b.z - a.z,
    dy = b.y - a.y;
  const x = a.x - o.x,
    z = a.z - o.z;
  const qa = dx * dx + dz * dz,
    qb = x * dx + z * dz,
    qc = x * x + z * z - radius * radius;
  const disc = qb * qb - qa * qc;
  if (disc < 0 || (!qa && qc > 0)) return null;
  const root = Math.sqrt(disc);
  let lo = qa ? Math.max(0, (-qb - root) / qa) : 0,
    hi = qa ? Math.min(1, (-qb + root) / qa) : 1;
  const top = o.base + o.height;
  if (dy > 0) hi = Math.min(hi, (top - a.y) / dy);
  else if (dy < 0) lo = Math.max(lo, (top - a.y) / dy);
  else if (a.y > top) return null;
  return lo <= hi ? lo : null;
}
export const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));
export function turnRate(
  model: Settings["model"],
  speed: number,
  edge: number,
  slip: number,
  grip: number,
) {
  // Sidecut converts edge inclination to curvature. Feather pressure as the
  // skis align with the requested line. Limit lateral acceleration on ice.
  const limit = (grip * 16) / Math.max(6, speed);
  const rate =
    model === "sidecut"
      ? grip *
        (((speed * Math.sin(Math.abs(edge))) / 15) * Math.tanh(slip * 9) +
          slip * 2.9)
      : grip * (1.65 + Math.abs(edge) * 1.45) * Math.sin(slip);
  return clamp(rate, -limit, limit);
}
