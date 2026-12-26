import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { V } from "./bear-pose";

// The shapes the animals' bodies are built from (bear-model.ts,
// reindeer-model.ts), with their colours in the vertices.
// A ring: where along the axis, its middle off the axis (x, z), half its
// width and half its depth.
type Ring = [number, number, number, number, number];
const ROUND = 14;

/** A closed skin over rings, painted by its place along and round them. */
export function skin(rings: Ring[], paint: (at: number, x: number, z: number) => T.Color, round = ROUND) {
  const at: number[] = [],
    tint: number[] = [],
    index: number[] = [];
  const put = (x: number, y: number, z: number, c: T.Color) => {
    at.push(x, y, z);
    tint.push(c.r, c.g, c.b);
  };
  rings.forEach(([y, x, z, w, d], j) => {
    for (let k = 0; k < round; k++) {
      const a = ((k + (j % 2) / 2) / round) * 2 * Math.PI,
        cx = Math.cos(a),
        cz = Math.sin(a);
      put(x + cx * w, y, z + cz * d, paint(y, cx, cz));
    }
  });
  for (let j = 0; j + 1 < rings.length; j++)
    for (let k = 0; k < round; k++) {
      const n = (k + 1) % round,
        a = j * round,
        b = a + round;
      if (j % 2) index.push(a + k, b + n, a + n, a + k, b + k, b + n);
      else index.push(a + k, b + k, a + n, a + n, b + k, b + n);
    }
  for (const [ring, flip] of [
    [0, false],
    [rings.length - 1, true],
  ] as const) {
    const [y, x, z] = rings[ring],
      mid = at.length / 3;
    put(x, y, z, paint(y, 0, 0));
    for (let k = 0; k < round; k++) {
      const a = ring * round + k,
        b = ring * round + ((k + 1) % round);
      index.push(mid, flip ? b : a, flip ? a : b);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(at, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
  g.setIndex(index);
  // Rings listed from the top down come out inside out.
  if (rings[0][0] > rings.at(-1)![0]) {
    for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
    g.setIndex(index);
  }
  g.computeVertexNormals();
  return g;
}
/** An egg of one colour. */
export function blob(color: T.Color, [x, y, z]: V, [a, b, c]: V, turn = 0, round: [number, number] = [12, 9]) {
  const g = new T.SphereGeometry(1, ...round);
  g.deleteAttribute("uv");
  g.scale(a, b, c);
  g.rotateZ(turn);
  g.translate(x, y, z);
  const n = g.getAttribute("position").count;
  g.setAttribute(
    "color",
    new T.Float32BufferAttribute(Array.from({ length: n }, () => [color.r, color.g, color.b]).flat(), 3),
  );
  return g;
}
/** Between two colours, t of the way from a to b. */
export const mix = (a: T.Color, b: T.Color, t: number) => a.clone().lerp(b, Math.max(0, Math.min(1, t)));
/** Parts made into one. */
export const join = (parts: T.BufferGeometry[]) => {
  const g = mergeGeometries(parts, false)!;
  parts.forEach((o) => o.dispose());
  return g;
};
/** A tapering rod from a to b. */
export const rod = (a: V, b: V, from: number, to: number, c: T.Color) => {
  const way = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const g = skin([[0, 0, 0, from, from], [way.length(), 0, 0, to, to]], () => c);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), way.normalize()));
  g.translate(...a);
  return g;
};
/** A bone that hangs from its joint along -y: [along it (0..1), half its
 *  width, half its depth] for each ring, and its colour along it. */
export const bone = (long: number, rings: [number, number, number][], tone: (v: number) => T.Color) =>
  skin(
    rings.map(([v, w, d]) => [-v * long, 0, 0, w, d]),
    (y) => tone(-y / long),
  );
