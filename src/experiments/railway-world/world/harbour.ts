import type { Point } from './city.ts';
export const ports = [
  { station: 2, x: 3710 },
  { station: 5, x: 9550 },
];
export function harbour(x: number, shore: (x: number) => number) {
  const z = shore(x);
  const walls: Point[][] = [
    [
      [x, z],
      [x, z + 258],
      [x + 380, z + 258],
    ],
    [
      [x + 520, shore(x + 520)],
      [x + 520, z + 160],
      [x + 462, z + 160],
    ],
  ];
  const piers = Array.from({ length: 4 }, (_, i) => {
    const u = x + (i + 1) * 82;
    return {
      x: u,
      start: shore(u),
      end: z + 123,
      boats: [0, 1, 2].map((l) => ({ x: u + 18, z: z + 48 + l * 27 })),
    };
  });
  return { walls, piers };
}
