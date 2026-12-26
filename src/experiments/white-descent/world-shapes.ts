import * as T from "three";
import type { Descent } from "./engine";
import { alpine as p } from "./palette";

// What the sceneries of the world tour are built from (alps-scene.ts,
// shrine-scene.ts).
export type P = [number, number, number];
export const noise = (i: number, k: number) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Painted triangles, gathered into one mesh. */
export function heap() {
  const at: number[] = [],
    tint: number[] = [];
  const paints = new Map<string, T.Color>();
  const paint = (s: string) => paints.get(s) ?? (paints.set(s, new T.Color(s)), paints.get(s)!);
  const tri = (a: P, b: P, d: P, colour: string | T.Color, light = 1) => {
    const k = typeof colour === "string" ? paint(colour) : colour;
    at.push(...a, ...b, ...d);
    for (let i = 0; i < 3; i++) tint.push(k.r * light, k.g * light, k.b * light);
  };
  const quad = (a: P, b: P, d: P, e: P, colour: string | T.Color, light = 1) => {
    tri(a, b, d, colour, light);
    tri(a, d, e, colour, light);
  };
  /** A hull over 8 corners: the four below, then the four above them, each
   *  lot anticlockwise seen from above. */
  const block = (v: P[], colour: string, light = 1, top = colour) => {
    const [a, b, d, e, f, g, h, i] = v;
    quad(a, b, g, f, colour, light);
    quad(b, d, h, g, colour, light);
    quad(d, e, i, h, colour, light);
    quad(e, a, f, i, colour, light);
    quad(f, g, h, i, top, light);
    quad(e, d, b, a, colour, light);
  };
  const box = ([x, y, z]: P, [w, h, d]: P, colour: string, turn = 0, light = 1, top = colour) => {
    const s = Math.sin(turn),
      k = Math.cos(turn),
      corner = (i: number, j: number, up: number): P => [x + (i * w * k + j * d * s) / 2, y + (up * h) / 2, z + (-i * w * s + j * d * k) / 2];
    // Anticlockwise from above: x to the left when z runs up the page.
    const round = [[-1, -1], [-1, 1], [1, 1], [1, -1]];
    block([-1, 1].flatMap((up) => round.map(([i, j]) => corner(i, j, up))), colour, light, top);
  };
  /** A square beam from a to b. */
  const beam = (a: P, b: P, thick: number, colour: string) => {
    const way = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(),
      side = new T.Vector3(0, 1, 0).cross(way);
    if (side.lengthSq() < 0.001) side.set(1, 0, 0);
    side.setLength(thick / 2);
    const up = way.clone().cross(side).setLength(thick / 2);
    const end = (o: P) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]): P => [o[0] + side.x * i + up.x * j, o[1] + side.y * i + up.y * j, o[2] + side.z * i + up.z * j]);
    const [m, n] = [end(a), end(b)];
    for (let i = 0; i < 4; i++) quad(m[i], m[(i + 1) % 4], n[(i + 1) % 4], n[i], colour);
  };
  const shape = () => {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(at, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
    g.computeVertexNormals();
    return g;
  };
  return { tri, quad, block, box, beam, shape };
}
export type Heap = ReturnType<typeof heap>;

/** Smoke or steam that rises from each of these places. */
export function plumes(scene: T.Scene, r: Descent, places: readonly P[], materials: T.Material[], size = 1) {
  const PUFFS = 6;
  const haze = new T.MeshLambertMaterial({ color: p.white, transparent: true, opacity: 0.55, depthWrite: false });
  materials.push(haze);
  const all = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), haze, places.length * PUFFS);
  all.frustumCulled = false;
  scene.add(all);
  const o = new T.Object3D();
  return () => {
    const t = r.options.lowMotion ? 0 : r.time;
    places.forEach(([x, y, z], i) => {
      for (let k = 0; k < PUFFS; k++) {
        const u = (((t * 0.16 + k / PUFFS + i * 0.37) % 1) + 1) % 1;
        o.position.set(x + size * (1.6 * u * u + 0.2 * Math.sin(u * 9 + i)), y + 4.6 * size * u, z);
        o.scale.setScalar(size * (0.25 + 0.75 * u) * Math.min(1, u * 6) * Math.min(1, (1 - u) * 3) + 0.001);
        o.updateMatrix();
        all.setMatrixAt(i * PUFFS + k, o.matrix);
      }
    });
    all.instanceMatrix.needsUpdate = true;
  };
}

/** A wooden fence along the left (0) or right (1) edge of what can be skied. */
export function fence(h: Heap, r: Descent, side: 0 | 1, from: number, to: number, wood: string = p.plank) {
  const at = (z: number, up: number): P => {
    const x = r.course.lane!(z)[side] + (side ? 0.7 : -0.7);
    return [x, r.ground(x, z) + up, z];
  };
  for (let z = from; z < to; z += 4) {
    h.beam(at(z, -0.3), at(z, 1.15), 0.16, wood);
    const on = Math.min(to, z + 4);
    for (const up of [0.5, 0.95]) h.beam(at(z, up), at(on, up), 0.1, wood);
    h.beam(at(z, 1.03), at(on, 1.03), 0.09, p.white);
  }
}

/** Far peaks, snow on every ledge, their feet below y = 0: [x, z, height, how
 *  wide]. Their haze is painted in, so they need no fog. The colours: in the
 *  sun, and in the shade. */
export function peaks(
  h: Heap,
  list: readonly (readonly [number, number, number, number])[],
  haze: T.Color,
  dim: number,
  paint: Record<"snow" | "rock", [string, string]>,
  // How much of them is white, and how thick the air is.
  white = 0,
  air = 1,
) {
  const tone = new T.Color(),
    [snow, rock] = [paint.snow, paint.rock].map((both) => both.map((s) => new T.Color(s)));
  list.forEach(([cx, cz, tall, wide], k) => {
    const N = 11,
      M = 18;
    const spot = (n: number, m: number): P => {
      const v = n / N,
        a = Math.PI + (Math.PI * 2 * m) / M,
        // Steep above, with arms of rock that run out into the sea.
        arm = 1 + 0.38 * Math.sin(m * 2.1 + k * 1.7) * v + 0.22 * (noise(m % M, k) - 0.5),
        w = wide * (0.07 * v + 0.93 * v ** 1.45) * arm;
      const y = tall * (1 - v) + (n && n < N ? 0.07 * tall * (noise(n * 7 + (m % M), k + 3) - 0.5) : 0);
      return [cx + w * Math.cos(a) + 0.12 * wide * (1 - v) * Math.sin(k * 3), n === N ? -4 : y, cz + 0.8 * w * Math.sin(a)];
    };
    const away = Math.min(0.6, 0.06 + Math.hypot(cx, cz - 380) / 2900);
    for (let n = 0; n < N; n++)
      for (let m = 0; m < M; m++) {
        const [a, b, d, e] = [spot(n, m), spot(n, m + 1), spot(n + 1, m + 1), spot(n + 1, m)];
        for (const [i, t] of [[0, [a, b, d]], [1, [a, d, e]]] as [number, P[]][]) {
          const y = (t[0][1] + t[1][1] + t[2][1]) / 3,
            mid = (t[0][0] + t[1][0] + t[2][0]) / 3 - cx,
            // The sun stands on the left.
            side = mid < 0.16 * wide * Math.sin(n * 1.3 + k) + 0.1 * wide * Math.sin(m * 2.3) ? 0 : 1;
          const bright = Math.sin(y * 0.075 + m * 1.3 + k) + (noise(n * 31 + m, k + i) - 0.5) * 1.6 > 0.15 - white - 0.4 * (1 - y / tall) || n === 0;
          tone.copy((bright ? snow : rock)[side]);
          tone.lerp(haze, Math.min(1, dim + (1 - dim) * (air * away + 0.2 * (1 - y / tall))));
          h.tri(t[0], t[1], t[2], tone);
        }
      }
  });
}

/** A wide sheet round the skier, deep blue close by and pale at the horizon. */
export function water(haze: T.Color, dim: number, view: number) {
  const g = new T.RingGeometry(1, 1580, 48, 40).rotateX(-Math.PI / 2),
    at = g.getAttribute("position"),
    tint: number[] = [];
  const deep = new T.Color(p.seaDeep),
    blue = new T.Color(p.sea),
    c = new T.Color();
  for (let i = 0; i < at.count; i++) {
    const out = Math.hypot(at.getX(i), at.getZ(i));
    c.copy(deep).lerp(blue, Math.min(1, out / 500));
    c.lerp(haze, Math.min(1, dim * 0.75 + (1 - dim * 0.75) * Math.min(1, out / view) ** 1.7 * 0.92));
    tint.push(c.r, c.g, c.b);
  }
  g.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
  return g;
}
