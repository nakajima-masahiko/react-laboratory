import * as T from "three";
import { blob, join, skin } from "./body-shapes";
import { titShape } from "./crane-model";
import type { Descent } from "./engine";
import { alpine as p } from "./palette";
import { groveScenery } from "./shrine-valley-scene";
import { AVENUE, avenueTurn, avenueX, shrineLane, shrineLine, torii } from "./snow-shrine";
import { fence, heap, lerp, noise, plumes, type Heap, type P } from "./world-shapes";

// What stands and moves on SNOW SHRINE (snow-shrine.ts): the volcano, the firs
// in their coats of rime with small white birds on them, the avenue of torii
// between stone lanterns, and the village of the hot springs. To look at only,
// but for the firs on the piste, which are obstacles of the course.
export function shrineScenery(scene: T.Scene, r: Descent, materials: T.Material[]) {
  const own = <M extends T.Material>(m: M) => (materials.push(m), m);
  const solid = own(new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide })),
    light = own(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
  const weather = r.course.weather ?? "clear",
    peak = volcano((scene.fog as T.Fog).color, { clear: 0, dusk: 0.3, night: 0.7, snowfall: 1 }[weather]);
  peak.visible = weather !== "snowfall";
  scene.add(peak);
  materials.push(peak.material as T.Material);

  const still = heap(),
    lamps = heap();
  gates(still, lamps, r);
  const springs = village(still, lamps, r);
  for (const side of [0, 1] as const) {
    fence(still, r, side, AVENUE.from - 24, AVENUE.to + 22, p.vermilion);
    fence(still, r, side, 1196, r.length + 8, p.timber);
  }
  for (const [h, m] of [[still, solid], [lamps, light]] as const) {
    const o = new T.Mesh(h.shape(), m);
    o.frustumCulled = false;
    scene.add(o);
  }
  const steam = plumes(scene, r, springs, materials, 1.7);

  // The rime: that of the course, and a wood of it out to both sides.
  const o = new T.Object3D(),
    coats: { x: number; z: number; size: number }[] = r.obstacles.filter((t) => t.type === "tree").map((t) => ({ x: t.x, z: t.z, size: t.height / 5.4 }));
  for (let i = 0; i < 200; i++) {
    const side = i % 2 ? 1 : -1,
      z = -30 + 620 * noise(i, 1),
      near = z < 330 ? 32 : 24,
      x = side * (near + 90 * noise(i, 2) ** 1.5);
    if (z > 540) continue;
    if (coats.every((c) => Math.hypot(c.x - x, c.z - z) > 4.2)) coats.push({ x, z, size: 0.8 + 0.65 * noise(i, 3) });
  }
  // Firs stand far out beside the rest of the way too.
  for (let i = 0; i < 110; i++) coats.push({ x: (i % 2 ? 1 : -1) * (62 + 70 * noise(i, 12)), z: 560 + 760 * noise(i, 11), size: 1 + 0.7 * noise(i, 13) });
  const COURSE = r.obstacles.filter((t) => t.type === "tree").length;
  // The small birds sit by twos and threes on the rime, and on the lanterns.
  const perches: P[] = [];
  // Those one skis among are drawn in full, the wood round them more simply.
  for (const near of [true, false])
    LEAN.forEach((lean, k) => {
      const mine = coats.map((c, n) => ({ ...c, n })).filter(({ n }) => n % 4 === k && n < COURSE === near),
        all = new T.InstancedMesh(rime(k, near), solid, mine.length);
      mine.forEach((c, i) => {
        o.position.set(c.x, r.ground(c.x, c.z) - 0.25, c.z);
        // All lean the same way: the wind has built them.
        o.rotation.set(0, 0.5 * (noise(i, k + 9) - 0.5), 0);
        o.scale.set(c.size * 1.05, c.size, c.size * 1.05);
        o.updateMatrix();
        all.setMatrixAt(i, o.matrix);
        if (!near || c.n % 3 === 1) return;
        for (const [x, y] of [[2.1 * lean, 5.45], [2.1 * lean - 0.42, 5.2], [2.1 * lean + 0.4, 5.12]].slice(0, 2 + (c.n % 2)))
          perches.push(new T.Vector3(x, y, -0.1).applyMatrix4(o.matrix).toArray());
      });
      all.frustumCulled = false;
      scene.add(all);
    });
  for (const z of lanternRows) for (const s of [-1, 1]) if (noise(z, s) > 0.35) perches.push([avenueX(z) + s * LANTERN, r.ground(avenueX(z) + s * LANTERN, z) + 2.28, z]);
  const tits = new T.InstancedMesh(titShape(), solid, perches.length);
  tits.frustumCulled = false;
  scene.add(tits);
  const grove = groveScenery(scene, r, materials);
  return () => {
    grove();
    peak.position.set(0, shrineLine(r.z) - LOW, r.z);
    steam();
    const t = r.options.lowMotion ? 0 : r.time;
    perches.forEach(([x, y, z], i) => {
      const seen = z > r.z - 12 && z < r.z + 90,
        ahead = z - r.z,
        // It hops on its place, the more so as somebody comes near.
        eager = Math.max(0, 1 - Math.abs(ahead - 14) / 16),
        hop = Math.max(0, Math.sin(t * (5 + eager * 5) + i * 2.1)) * (0.05 + 0.3 * eager);
      const to = Math.atan2(x - r.x, z - r.z);
      o.position.set(x, y + hop, z);
      o.rotation.set(0, Math.max(-1.2, Math.min(1.2, to)) + 0.5 * Math.sin(t * 0.9 + i * 1.7) * (1 - eager), 0.12 * Math.sin(t * 2.2 + i));
      o.scale.setScalar(seen ? 1.75 : 0.0001);
      o.updateMatrix();
      tits.setMatrixAt(i, o.matrix);
    });
    tits.instanceMatrix.needsUpdate = true;
  };
}

// -- the volcano ------------------------------------------------------------
const AWAY = 1180;
const LOW = 226;
/** An even cone with a flat, notched top, white down to a ragged edge. */
function volcano(haze: T.Color, dim: number) {
  const h = heap(),
    N = 26,
    M = 44;
  const wide = (y: number) => 30 + 0.62 * (300 - y) + 0.0021 * (300 - y) ** 2;
  const spot = (n: number, m: number): P => {
    const v = n / N,
      a = Math.PI * (m / M),
      y = 300 - 480 * v ** 1.15,
      ribs = 1 + (0.05 * (noise(m, 2) - 0.5) + 0.03 * (noise(n, m) - 0.5)) * Math.min(1, n / 5),
      w = wide(y) * ribs;
    const notch = n ? 0 : 3 * Math.sin(m * 0.55 + 1) - 3 * noise(m, 5);
    return [-w * Math.cos(a), y + notch, AWAY - 0.55 * w * Math.sin(a)];
  };
  const tone = new T.Color(),
    white = new T.Color(p.white),
    shade = new T.Color("#aac2e4"),
    bare = new T.Color(p.volcano);
  for (let n = 0; n < N; n++)
    for (let m = 0; m < M; m++) {
      const [a, b, d, e] = [spot(n, m), spot(n, m + 1), spot(n + 1, m + 1), spot(n + 1, m)];
      for (const [k, t] of [[0, [a, b, d]], [1, [a, d, e]]] as [number, P[]][]) {
        const y = (t[0][1] + t[1][1] + t[2][1]) / 3,
          // The sun stands on the left.
          lit = Math.max(0, Math.min(1, 0.95 - (m + 0.5) / M + 0.35 * (noise(m, 2) - 0.5)));
        // Tongues of snow run down between ribs of bare rock.
        const edge = 118 + 26 * Math.sin(m * 0.8) + 70 * (noise(m, 6) - 0.5) + 30 * (noise(n, m + 40) - 0.5);
        tone.copy(shade).lerp(white, lit);
        if (y < edge) tone.lerp(bare, Math.min(0.8, (edge - y) / 34));
        const thick = Math.min(1, dim + 0.06 + (0.94 - dim) * Math.max(0, (205 - y) / (dim ? 90 : 118)) ** 1.3);
        tone.lerp(haze, thick);
        h.tri(t[0], t[1], t[2], tone, 1 + 0.05 * (noise(n + k * 9, m + 3) - 0.5) * (1 - thick));
      }
    }
  const mesh = new T.Mesh(h.shape(), new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false }));
  mesh.frustumCulled = false;
  return mesh;
}

// -- the rime ---------------------------------------------------------------
/** How far each kind stoops. */
const LEAN = [0.35, -0.3, 0.5, 0.15];
/** A fir under so much rime that none of it shows: heaped, stooping, with
 *  tails of ice that grow into the wind. Some seem to have a face. */
function rime(k: number, near: boolean) {
  const white = new T.Color(p.rime),
    low = new T.Color(p.rimeShade),
    lean = LEAN[k];
  const body = skin(
    [
      [0, 0, 0, 1.15, 1.1],
      [0.7, 0, 0, 1.4, 1.35],
      [1.5, 0.05 * lean, 0, 1.25, 1.2],
      [2.1, 0.2 * lean, 0, 1.38, 1.3],
      [2.9, 0.4 * lean, 0, 1.08, 1.05],
      [3.5, 0.7 * lean, 0, 1.12, 1.05],
      [4.3, 1.1 * lean, 0, 0.8, 0.76],
      [4.9, 1.5 * lean, 0, 0.72, 0.66],
      [5.45, 2.1 * lean, 0, 0.3, 0.28],
    ],
    (y, x) => low.clone().lerp(white, Math.min(1, 0.35 + y / 6 - x * 0.25)),
    near ? 12 : 8,
  );
  const LUMPS = near ? 26 : 8,
    round: [number, number] = near ? [8, 6] : [6, 4];
  const lumps = Array.from({ length: LUMPS }, (_, i) => {
    const y = 0.35 + 4.4 * (i / LUMPS) + 0.3 * noise(i, k),
      a = i * 2.4 + k,
      w = 1.32 - 0.13 * y;
    return blob(low.clone().lerp(white, 0.55 + 0.45 * noise(i, k + 4)), [Math.cos(a) * w * 0.74 + lean * 0.05 * y * y, y, Math.sin(a) * w * 0.74], [0.46 + 0.16 * noise(i, 7), 0.3 + 0.16 * noise(i, 8), 0.48 + 0.2 * noise(i, 9)], -0.5 * Math.cos(a), round);
  });
  const parts = [body, ...lumps];
  if (k === 2) {
    // Two hollows and a third below them.
    const dark = new T.Color(p.volcano);
    parts.push(
      ...[-0.3, 0.27].map((x) => blob(dark, [lean * 1.15 + x, 4.35, -0.86], [0.12, 0.17, 0.1])),
      blob(dark, [lean * 0.95, 3.7, -1.16], [0.2, 0.26, 0.12]),
    );
  }
  return join(parts);
}

// -- the avenue -------------------------------------------------------------
const LANTERN = 7.3;
const lanternRows = Array.from({ length: 11 }, (_, i) => AVENUE.from + 9 + i * 15);
/** The torii, the stone lanterns between them, and the two foxes of stone. */
function gates(h: Heap, lit: Heap, r: Descent) {
  const torii_ = (z: number, half: number, tall: number, thick: number) => {
    const cx = avenueX(z),
      turn = avenueTurn(z),
      s = Math.sin(turn),
      k = Math.cos(turn),
      base = r.ground(cx, z);
    // Local: a across, up, b down the way.
    const at = (a: number, up: number, b = 0): P => [cx + a * k + b * s, base + up, z - a * s + b * k];
    for (const e of [-1, 1]) {
      const foot = at(e * (half + 0.03 * tall), 0),
        low = r.ground(foot[0], foot[2]) - 0.4;
      h.beam([foot[0], low, foot[2]], at(e * half * 0.985, tall * 0.94), thick, p.vermilion);
      h.box([foot[0], low + 0.7, foot[2]], [thick * 1.5, 1.2, thick * 1.5], p.plume, turn, 1, p.white);
    }
    // The tie beam, its wedge and tablet, and the lintel that turns up.
    h.beam(at(-half * 1.12, tall * 0.76), at(half * 1.12, tall * 0.76), thick * 0.75, p.vermilion);
    h.box(at(0, tall * 0.86, -thick * 0.45), [half * 0.13, tall * 0.13, thick * 0.4], p.plume, turn);
    h.box(at(0, tall * 0.86, -thick * 0.68), [half * 0.085, tall * 0.1, 0.06], p.gold, turn);
    const N = 6,
      curve = (i: number) => {
        const u = (2 * i) / N - 1;
        return [u * half * 1.26, tall * (0.965 + 0.055 * u * u)] as const;
      };
    for (let i = 0; i < N; i++) {
      const [[a, y], [b, w]] = [curve(i), curve(i + 1)];
      const d = thick * 0.55;
      const slab = (lo: number, hi: number, out: number, colour: string) =>
        h.block([at(a, y + lo, -out), at(a, y + lo, out), at(b, w + lo, out), at(b, w + lo, -out), at(a, y + hi, -out), at(a, y + hi, out), at(b, w + hi, out), at(b, w + hi, -out)], colour);
      slab(-thick * 0.45, thick * 0.35, d, p.vermilion);
      slab(thick * 0.35, thick * 0.75, d * 1.35, p.plume);
      slab(thick * 0.75, thick * 1.25, d * 1.3, p.white);
    }
  };
  torii_(AVENUE.from, 7.4, 10.2, 0.85);
  for (const z of torii) torii_(z, 6.3, 6.7, 0.5);
  for (const z of lanternRows)
    for (const s of [-1, 1]) {
      const x = avenueX(z) + s * LANTERN,
        y = r.ground(x, z);
      h.box([x, y + 0.15, z], [0.95, 0.5, 0.95], p.stone);
      h.box([x, y + 0.75, z], [0.38, 0.9, 0.38], p.stone, 0, 0.92);
      h.box([x, y + 1.25, z], [0.85, 0.16, 0.85], p.stone);
      h.box([x, y + 1.55, z], [0.52, 0.46, 0.52], p.stone, 0, 0.8);
      lit.box([x, y + 1.55, z], [0.56, 0.3, 0.3], p.lantern);
      lit.box([x, y + 1.55, z], [0.3, 0.3, 0.56], p.lantern);
      const roof: P[] = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([a, b]) => [x + a * 0.58, y + 1.8, z + b * 0.58]);
      for (let i = 0; i < 4; i++) h.tri(roof[i], roof[(i + 1) % 4], [x, y + 2.3, z], p.white, i % 2 ? 1 : 0.92);
      h.quad(roof[0], roof[1], roof[2], roof[3], p.stone);
    }
  // The foxes that keep the gate, upright on their stands, with red bibs.
  for (const s of [-1, 1]) {
    const x = s * 9.6,
      z = AVENUE.from - 3,
      y = r.ground(x, z);
    h.box([x, y + 0.6, z], [1.7, 1.8, 2], p.stone, 0, 1, p.white);
    const at = (a: number, up: number, b: number): P => [x + a, y + 1.5 + up, z + b];
    h.beam(at(0, 0, 0.45), at(0, 1.5, -0.25), 0.72, p.white);
    for (const e of [-1, 1]) {
      h.beam(at(e * 0.2, 0, -0.5), at(e * 0.17, 1.1, -0.35), 0.2, p.white);
      h.tri(at(e * 0.1, 2.05, -0.3), at(e * 0.32, 2, -0.25), at(e * 0.26, 2.55, -0.2), p.white);
      h.tri(at(e * 0.13, 2.05, -0.33), at(e * 0.28, 2.02, -0.3), at(e * 0.25, 2.4, -0.26), p.vermilion);
      h.box(at(e * 0.17, 1.93, -0.63), [0.12, 0.05, 0.06], p.plume);
    }
    h.box(at(0, 1.85, -0.35), [0.56, 0.5, 0.52], p.white);
    h.box(at(0, 1.73, -0.72), [0.24, 0.24, 0.4], p.white);
    h.box(at(0, 1.8, -0.94), [0.1, 0.08, 0.05], p.plume);
    h.box(at(0, 1.3, -0.52), [0.62, 0.42, 0.16], p.vermilion);
    h.beam(at(0, 0.2, 0.7), at(0, 1.7, 1.05), 0.4, p.white);
    h.beam(at(0, 1.6, 1.03), at(0, 2.2, 0.75), 0.26, p.white);
  }
}

// -- the village ------------------------------------------------------------
/** The inns of the hot springs and the lanterns over the street; returns
 *  where steam rises. */
function village(h: Heap, lit: Heap, r: Descent) {
  const steam: P[] = [],
    // The street was laid out for a way of 700 m.
    S = r.length - 700;
  /** An inn whose front looks along turn: floors of paper windows behind
   *  galleries, a roof of snow over each. */
  const inn = (x: number, z: number, turn: number, w: number, d: number, floors: number, seed: number) => {
    const s = Math.sin(turn),
      k = Math.cos(turn),
      F = 3.3;
    const y = Math.min(...[-1, 1].flatMap((i) => [-1, 1].map((j) => r.ground(x + (i * w) / 2, z + (j * d) / 2))));
    const at = (a: number, up: number, b: number): P => [x + a * k + b * s, y + up, z - a * s + b * k];
    const put = (t: Heap, a: number, up: number, b: number, size: P, colour: string, tint = 1) => t.box(at(a, up, b), size, colour, turn, tint);
    put(h, 0, 0.3, 0, [w + 0.4, 1.8, d + 0.4], p.stone);
    for (let f = 0; f < floors; f++) {
      const inset = f * 0.55,
        [a, b] = [w - inset * 2, d - inset * 2],
        low = 1.1 + f * F;
      put(h, 0, low + F / 2, 0, [a, F, b], p.timber, f % 2 ? 1.1 : 1);
      // The front and the two sides: panes of paper between dark posts.
      const n = Math.max(3, Math.round(a / 2)),
        m = Math.max(2, Math.round(b / 2.2));
      for (let i = 0; i < n; i++) {
        if (f === 0 && Math.abs(i - (n - 1) / 2) < 0.6) continue;
        if (noise(i + f * 9, seed) > 0.9) continue;
        put(lit, ((i + 0.5) / n - 0.5) * (a - 0.6), low + 1.55, b / 2, [((a - 0.6) / n) * 0.76, 1.55, 0.12], p.lamplight, 0.82 + 0.18 * noise(i, f + seed));
        put(h, ((i + 0.5) / n - 0.5) * (a - 0.6), low + 1.55, b / 2 + 0.05, [0.08, 1.55, 0.1], p.timber);
      }
      for (const e of [-1, 1])
        for (let i = 0; i < m; i++)
          if (noise(i + f * 5, seed + e) < 0.8) put(lit, (e * a) / 2, low + 1.55, ((i + 0.5) / m - 0.5) * (b - 0.6), [0.12, 1.35, ((b - 0.6) / m) * 0.66], p.lamplight, 0.75 + 0.2 * noise(i, f + seed));
      if (f) put(h, 0, low + 0.55, b / 2 + 0.45, [a + 0.6, 0.16, 0.12], p.vermilion);
      // The eaves over this floor, or the roof over the last.
      const top = low + F,
        last = f === floors - 1,
        out = last ? 1.7 : 1.15,
        rise = last ? 0.3 * d + 0.9 : 0.75,
        [ex, ez] = [a / 2 + out, b / 2 + out],
        [ix, iz] = last ? [a / 2 - b * 0.32, 0.05] : [a / 2 - 0.5, b / 2 - 0.5];
      const ring = (hx: number, hz: number, up: number) => [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([i, j]) => at(i * hx, up, j * hz));
      const [under, edge, ridge] = [ring(ex, ez, top - 0.28), ring(ex, ez, top + 0.2), ring(ix, iz, top + rise + 0.2)];
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        h.quad(under[i], under[j], edge[j], edge[i], p.timber, 1.25);
        h.quad(edge[i], edge[j], ridge[j], ridge[i], p.white, i % 2 ? 1 : 0.95);
      }
      h.quad(under[0], under[1], under[2], under[3], p.timber, 0.8);
      h.quad(ridge[0], ridge[1], ridge[2], ridge[3], p.white);
      if (last) for (const e of [-1, 1]) put(h, e * ix, top + rise + 0.45, 0, [0.5, 0.7, 0.5], p.plume);
    }
    // The way in: a curtain and two red lanterns.
    const door = d / 2 + 0.1;
    put(lit, 0, 2.1, door, [2, 2, 0.1], p.lamplight);
    for (const a of [-0.68, 0, 0.68]) put(h, a, 2.75, door + 0.12, [0.62, 0.95, 0.05], p.volcano, 0.8);
    for (const a of [-1.75, 1.75]) lantern(at(a, 3.1, door + 0.9), 0.5);
    steam.push(at(w * 0.3, 1.1 + floors * F + 1.6, -d * 0.2));
  };
  const lantern = ([x, y, z]: P, size: number) => {
    lit.box([x, y, z], [size, size * 1.15, size], p.coral);
    lit.box([x, y, z], [size * 1.12, size * 0.6, size * 1.12], p.sunlight);
    for (const e of [-1, 1]) h.box([x, y + e * size * 0.62, z], [size * 0.6, size * 0.14, size * 0.6], p.plume);
  };
  const UP = Math.PI;
  (
    [
      [27, 604, UP + 0.75, 9, 7, 2], [-27, 616, UP - 0.75, 10, 7, 2], [27, 636, UP + 0.8, 11, 7, 3], [-27, 650, UP - 0.8, 11, 7, 3],
      [28, 670, UP + 0.75, 10, 7, 2], [-28, 684, UP - 0.75, 10, 7, 3], [42, 622, UP + 0.6, 9, 7, 2], [-43, 634, UP - 0.6, 9, 7, 2],
      [44, 656, UP + 0.6, 10, 8, 3], [-44, 670, UP - 0.6, 10, 7, 2], [30, 716, UP + 0.55, 11, 8, 3], [-31, 728, UP - 0.5, 11, 8, 2],
      [50, 700, UP + 0.6, 9, 7, 2], [-52, 706, UP - 0.6, 9, 7, 2],
    ] as [number, number, number, number, number, number][]
  ).forEach(([x, z, turn, w, d, floors], i) => inn(x, z + S, turn, w, d, floors, i + 1));
  // The old bath house at the end of the street, and its red bridge.
  inn(0, 782 + S, UP, 27, 13, 4, 40);
  inn(-20, 779 + S, UP, 12, 9, 2, 41);
  inn(20, 779 + S, UP, 12, 9, 2, 42);
  const Z = 757 + S,
    bow = (u: number) => r.ground(0, Z) + 0.5 + 2.6 * (1 - u * u);
  for (let i = 0; i < 12; i++) {
    const [u, v] = [i / 6 - 1, (i + 1) / 6 - 1];
    h.block([[u * 9, bow(u) - 0.35, Z - 1.6], [u * 9, bow(u) - 0.35, Z + 1.6], [v * 9, bow(v) - 0.35, Z + 1.6], [v * 9, bow(v) - 0.35, Z - 1.6], [u * 9, bow(u), Z - 1.6], [u * 9, bow(u), Z + 1.6], [v * 9, bow(v), Z + 1.6], [v * 9, bow(v), Z - 1.6]], p.vermilionDark, 1, p.white);
    for (const e of [-1.6, 1.6]) {
      h.beam([u * 9, bow(u) + 1.1, Z + e], [v * 9, bow(v) + 1.1, Z + e], 0.2, p.vermilion);
      h.beam([u * 9, bow(u), Z + e], [u * 9, bow(u) + 1.3, Z + e], 0.2, p.vermilion);
    }
  }
  for (const [x, z] of [[-6, 768], [7, 768], [-14, 760], [15, 762]]) steam.push([x, r.ground(x, z + S), z + S]);
  // Lanterns on cords over the street.
  for (const z of [612 + S, 640 + S, 668 + S]) {
    const [a, b] = shrineLane(z),
      ends = [a - 1.5, b + 1.5].map((x): P => [x, r.ground(x, z) + 7, z]);
    for (const [x, y] of ends) h.beam([x, y - 7.3, z], [x, y + 0.2, z], 0.2, p.timber);
    const N = 9,
      hang = (u: number): P => [lerp(ends[0][0], ends[1][0], u), lerp(ends[0][1], ends[1][1], u) - 4.8 * u * (1 - u), z];
    for (let i = 0; i < N; i++) {
      h.beam(hang(i / N), hang((i + 1) / N), 0.05, p.plume);
      const [x, y] = hang((i + 0.5) / N);
      lantern([x, y - 0.6, z], 0.72);
    }
  }
  return steam;
}
