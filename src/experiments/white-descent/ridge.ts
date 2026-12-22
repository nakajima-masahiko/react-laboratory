import * as T from "three";
import { alpine as p } from "./palette";
import { height, type Descent } from "./engine";

// A continuous folded skyline. Each face shares the same edge as its neighbour.
export function backdrop(race: Descent, random: () => number) {
  type Point = [number, number, number];
  const positions: number[] = [],
    colors: number[] = [];
  function facet(a: Point, b: Point, c: Point, tone: string, shade: number) {
    positions.push(...a, ...b, ...c);
    const color = new T.Color(tone).lerp(new T.Color(p.shadow), shade);
    for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b);
  }
  const base = height(0, race.length, race.seed);
  for (let layer = 0; layer < 2; layer++) {
    const row = Array.from({ length: 55 }, (_, i) => {
      const x = (i - 27) * 31,
        z = 920 - layer * 234 + random() * 45;
      const peak =
        base +
        136 -
        96 * layer +
        random() * 52 +
        Math.cos(i * 0.9 + layer) * 43 +
        Math.sin(i * 0.35) * 31;
      return [
        [x, peak, z],
        [
          x + random() * 30 - 15,
          peak - 40 - random() * 30,
          z - 48 - random() * 55,
        ],
        [x + random() * 28 - 14, base - 330, z - 150 - random() * 55],
      ] as Point[];
    });
    for (let i = 1; i < row.length; i++) {
      const [a, b, c] = row[i - 1],
        [d, e, f] = row[i];
      const lit = a[1] > d[1];
      facet(a, b, d, lit ? p.snow : p.sky, random() * 0.3);
      facet(b, d, e, lit ? p.white : p.shadow, random() * 0.5);
      facet(b, c, e, lit ? p.sky : p.ink, 0.35 + random() * 0.5);
      facet(c, e, f, lit ? p.shadow : p.ink, 0.45 + random() * 0.4);
    }
  }
  // Contact shadows follow the snow instead of hovering above the fall line.
  for (const o of race.obstacles) {
    const point = (angle: number, scale: number): Point => {
      const x = o.x + scale * o.radius * Math.cos(angle) + 1.65 * scale;
      const z = o.z + scale * o.radius * Math.sin(angle) - 0.7 * scale;
      return [x, height(x, z, race.seed) + 0.09, z];
    };
    for (let i = 0; i < 10; i++)
      facet(
        point(0, 0),
        point((i * Math.PI) / 5, 1.2),
        point(((i + 1) * Math.PI) / 5, 1.2),
        p.sky,
        0.32,
      );
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  return new T.Mesh(
    g,
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
  );
}

// Full course (#150): the same folded skyline, built around the origin and
// carried with the skier so it stays at a constant distance on a 1.8 km run.
// It sits beyond the fog, so it takes no scene fog and instead blends toward
// the sky's fog colour by layer (aerial perspective).
// clear: how much of its own colour shows (less in the dusk and at night).
export function skyline(random: () => number, fog: string, clear = 1) {
  type Point = [number, number, number];
  const positions: number[] = [],
    colors: number[] = [];
  const haze = new T.Color(fog);
  function facet(
    a: Point,
    b: Point,
    c: Point,
    tone: string,
    shade: number,
    far: number,
  ) {
    positions.push(...a, ...b, ...c);
    const color = new T.Color(tone)
      .lerp(new T.Color(p.shadow), shade)
      .lerp(haze, far);
    for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b);
  }
  for (let layer = 0; layer < 3; layer++) {
    const far = 1 - clear * (1 - [0.78, 0.68, 0.56][layer]);
    const row = Array.from({ length: 61 }, (_, i) => {
      const x = (i - 30) * 34,
        z = 1420 - layer * 150 + random() * 45;
      const peak =
        78 -
        24 * layer +
        random() * 34 +
        Math.cos(i * 0.9 + layer) * 30 +
        Math.sin(i * 0.35) * 22;
      return [
        [x, peak, z],
        [
          x + random() * 30 - 15,
          peak - 40 - random() * 30,
          z - 48 - random() * 55,
        ],
        [x + random() * 28 - 14, -160, z - 120 - random() * 40],
      ] as Point[];
    });
    for (let i = 1; i < row.length; i++) {
      const [a, b, c] = row[i - 1],
        [d, e, f] = row[i];
      const lit = a[1] > d[1];
      facet(a, b, d, lit ? p.snow : p.sky, random() * 0.3, far);
      facet(b, d, e, lit ? p.white : p.shadow, random() * 0.5, far);
      facet(b, c, e, lit ? p.sky : p.ink, 0.35 + random() * 0.5, far);
      facet(c, e, f, lit ? p.shadow : p.ink, 0.45 + random() * 0.4, far);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const mesh = new T.Mesh(
    g,
    new T.MeshBasicMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      fog: false,
    }),
  );
  mesh.frustumCulled = false;
  return mesh;
}
