import type * as T from "three";
import type { Sight } from "./courses";

// The places to find (#153 phase 6), built from the scenery's own boxes and
// cones so they join its batches. They stand outside the boundary: nobody
// can ski into one. x points out from the piste, z down the hill.
type Part = "wood" | "dark" | "red" | "snow" | "gold" | "stone";
type Shape = "box" | "cone" | "ball" | "rock";
// shape, colour, centre x y z, size x y z, turn about z
type Piece = [Shape, Part, number, number, number, number, number, number, number?];
const plans: Record<Sight["kind"], Piece[]> = {
  hut: [
    ["box", "stone", 0, -0.6, 0, 6.4, 3, 7.4],
    ["box", "wood", 0, 2.2, 0, 5.6, 3, 6.6],
    ["box", "dark", -2.85, 1.9, 1.4, 0.12, 2, 1.2],
    ["box", "gold", -2.85, 2.5, -1.2, 0.12, 1, 1.3],
    ["box", "snow", -1.75, 4.75, 0, 4.4, 0.55, 7.8, 0.62],
    ["box", "snow", 1.75, 4.75, 0, 4.4, 0.55, 7.8, -0.62],
    ["box", "stone", 1.3, 5.6, 1.8, 0.9, 2, 0.9],
    ["box", "snow", 1.3, 6.7, 1.8, 1.1, 0.25, 1.1],
  ],
  lookout: [
    ...[-1.7, 1.7].flatMap((x) =>
      [-1.7, 1.7].map((z): Piece => ["box", "wood", x, 1.6, z, 0.35, 8, 0.35]),
    ),
    ["box", "wood", 0, 5.4, 0, 5, 0.3, 5],
    ["box", "red", -2.4, 6.5, 0, 0.16, 0.2, 5],
    ["box", "red", 0, 6.5, -2.4, 5, 0.2, 0.16],
    ["box", "red", 0, 6.5, 2.4, 5, 0.2, 0.16],
    ...[-1.7, 1.7].map((z): Piece => ["box", "wood", 1.7, 7.2, z, 0.25, 3.4, 0.25]),
    ["cone", "snow", 0, 9.6, 0, 3.9, 2, 3.9],
    ["box", "dark", -1.9, 6.6, 0, 1.1, 0.3, 0.3, 0.25],
  ],
  bell: [
    ["box", "stone", 0, -0.2, 0, 4, 2.2, 4],
    ["box", "wood", 0, 3.2, -1.5, 0.4, 5.4, 0.4],
    ["box", "wood", 0, 3.2, 1.5, 0.4, 5.4, 0.4],
    ["box", "wood", 0, 5.8, 0, 0.45, 0.4, 4.4],
    ["box", "snow", 0, 6.2, 0, 1.5, 0.35, 5],
    ["cone", "gold", 0, 4.6, 0, 1, 1.7, 1],
    ["ball", "dark", 0, 3.7, 0, 0.25, 0.25, 0.25],
  ],
  cairn: [
    ["rock", "stone", 0, 0.3, 0, 2.3, 1.3, 2.2],
    ["rock", "stone", 0.2, 1.9, 0.1, 1.7, 1, 1.6],
    ["rock", "stone", -0.1, 3.1, 0, 1.25, 0.8, 1.2],
    ["rock", "stone", 0.1, 4.1, 0, 0.85, 0.6, 0.8],
    ["ball", "snow", 0.1, 4.7, 0, 0.6, 0.25, 0.6],
    ["box", "wood", 1.6, 3, 1.2, 0.12, 6, 0.12],
    ["box", "red", 1.6, 5.5, 0.4, 0.05, 0.9, 1.5],
  ],
  igloo: [
    ["ball", "snow", 0, 0.3, 0, 3.4, 3.3, 3.4],
    ["ball", "snow", -2.7, 0.3, 0, 1.5, 2.1, 1.6],
    ["ball", "dark", -3.7, 0.4, 0, 0.62, 1.35, 1],
    ["ball", "gold", -4.15, 0.8, 0, 0.3, 0.4, 0.3],
  ],
  snowman: [
    ["ball", "snow", 0, 1, 0, 1.9, 1.8, 1.9],
    ["ball", "snow", 0, 3.6, 0, 1.4, 1.35, 1.4],
    ["box", "red", 0, 2.75, 0, 2.1, 0.4, 2.1],
    ["ball", "dark", -1.28, 4, -0.45, 0.16, 0.2, 0.16],
    ["ball", "dark", -1.28, 4, 0.45, 0.16, 0.2, 0.16],
    ["box", "red", -1.7, 3.6, 0, 0.9, 0.22, 0.22],
    ["box", "dark", 0, 4.95, 0, 2.3, 0.16, 2.3],
    ["box", "dark", 0, 5.5, 0, 1.5, 1.1, 1.5],
    ["box", "wood", 0, 2.9, 2.1, 0.14, 0.14, 1.9],
    ["box", "wood", 0, 2.9, -2.1, 0.14, 0.14, 1.9],
  ],
};
export function buildSight(
  s: Sight,
  at: { x: number; y: number; z: number },
  mesh: (
    g: T.BufferGeometry,
    m: T.Material,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
  ) => T.Object3D,
  shapes: Record<Shape, T.BufferGeometry>,
  colours: Record<Part, T.Material>,
) {
  for (const [shape, part, x, y, z, sx, sy, sz, turn] of plans[s.kind])
    mesh(
      shapes[shape],
      colours[part],
      at.x + x * s.side,
      at.y + y,
      at.z + z,
      sx,
      sy,
      sz,
    ).rotation.z = (turn ?? 0) * s.side;
}
