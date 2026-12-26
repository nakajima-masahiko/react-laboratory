import * as T from "three";
import type { Descent } from "./engine";
import { emberIce } from "./ember-ice-scene";
import { emberLane, emberLine, FARTHER, geyserAt, geysers, GORGE, gorgeX, LAKE, lava, SHORE } from "./ember-run";
import { hoofed } from "./hoofed";
import { horseShapes } from "./horse-model";
import { alpine as p } from "./palette";
import { deerPose, STRIDE } from "./reindeer-pose";
import { smooth } from "./traps";
import { fence, heap, lerp, noise, peaks, plumes, water, type Heap, type P } from "./world-shapes";

// What stands and moves on EMBER RUN (ember-run.ts): the volcano over the sea,
// the river of lava, the geysers, the columns of the gorge with the waterfall,
// and the farm by the black beach with its horses. To look at only, but for
// the lava stacks on the piste, which are obstacles of the course.
export function emberScenery(scene: T.Scene, r: Descent, materials: T.Material[]) {
  const own = <M extends T.Material>(m: M) => (materials.push(m), m);
  const weather = r.course.weather ?? "clear",
    snowing = weather === "snowfall",
    haze = (scene.fog as T.Fog).color,
    dim = { clear: 0, dusk: 0.3, night: 0.72, snowfall: 0.55 }[weather];
  const solid = own(new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide })),
    clear = own(new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide, fog: snowing })),
    light = own(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: snowing })),
    far = own(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false }));

  const sea = new T.Mesh(water(haze, dim, snowing ? 320 : 1500), far);
  sea.frustumCulled = false;
  scene.add(sea);
  const still = heap(),
    fire = heap(),
    range = heap();
  if (!snowing) {
    peaks(range, FELLS, haze, dim, { snow: [p.white, "#8fb4de"], rock: ["#6d6a70", "#4a4f5e"] }, 0.05);
    volcano(range, haze, dim);
  }
  river(fire, still, r);
  gorge(still, r);
  const ice = emberIce(scene, r, materials, solid);
  const smokes = farm(still, fire, r);
  pools(still, fire, r);
  for (const side of [0, 1] as const) {
    fence(still, r, side, 6, 470, p.timber);
    fence(still, r, side, 700, 992, p.timber);
    fence(still, r, side, 1172, r.length + 24, p.timber);
  }
  for (const [h, m] of [[still, clear], [fire, light], [range, far]] as const) {
    const o = new T.Mesh(h.shape(), m);
    o.frustumCulled = false;
    scene.add(o);
  }
  const steam = plumes(scene, r, [...geysers.map((g): P => [g.x, r.ground(g.x, g.z) + 0.6, g.z]), ...smokes.springs], materials, 1.9),
    smoke = plumes(scene, r, smokes.chimneys, materials, 1);

  const many = (n: number, m: T.Material) => {
    const o = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), m, n);
    o.frustumCulled = false;
    scene.add(o);
    return o;
  };
  // Plates of crust that drift down the river, and what it throws up.
  const PLATES = 110,
    SPARKS = 130,
    crust = many(PLATES, own(new T.MeshBasicMaterial({ color: new T.Color(p.basaltDark).lerp(new T.Color(p.lava), 0.18), fog: snowing }))),
    sparks = many(SPARKS, own(new T.MeshBasicMaterial({ color: p.lavaHot, fog: snowing }))),
    // The volcano's own fountain, large and far away.
    BLAZE = 46,
    blaze = many(BLAZE, own(new T.MeshBasicMaterial({ color: new T.Color(p.lava).lerp(new T.Color(p.lavaHot), 0.2), fog: false }))),
    ash = many(26, own(new T.MeshBasicMaterial({ color: new T.Color("#5b5a66").lerp(haze, 0.2 + 0.5 * dim), fog: false })));
  blaze.visible = ash.visible = !snowing;
  // Water: the geysers and the fall.
  const JET = 46,
    spray = own(new T.MeshLambertMaterial({ color: p.white, transparent: true, opacity: 0.88 })),
    jets = many(geysers.length * JET, spray),
    FALL = 120,
    fall = many(FALL, spray);

  const coats: [string, string][] = [[p.dun, p.basaltDark], [p.serowPale, p.white], [p.basalt, p.basaltDark]],
    herd = coats.map(([a, b]) => hoofed(scene, horseShapes(a, b), 2, solid)),
    SIZE = 1.45;
  const o = new T.Object3D(),
    put = (m: T.InstancedMesh, i: number, x: number, y: number, z: number, size: number, tall = size) => {
      o.position.set(x, y, z);
      o.rotation.set(i, i * 2.1, 0);
      if (tall !== size) o.rotation.set(0, i, 0);
      o.scale.set(size, tall, size);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    };
  const along = lava.map((part) => part.map(([x, z], i) => ({ x, z, s: part.slice(0, i).reduce((sum, a, k) => sum + Math.hypot(part[k + 1][0] - a[0], part[k + 1][1] - a[1]), 0) })));
  const on = (k: number, s: number) => {
    const part = along[k],
      i = Math.max(0, Math.min(part.length - 2, part.findIndex((a) => a.s > s) - 1)),
      [a, b] = [part[i], part[i + 1]],
      u = (s - a.s) / (b.s - a.s);
    return { x: lerp(a.x, b.x, u), z: lerp(a.z, b.z, u) };
  };
  return () => {
    sea.position.set(0, 0, r.z);
    ice();
    steam();
    smoke();
    const calm = r.options.lowMotion,
      t = calm ? 0 : r.time;
    for (let i = 0; i < PLATES; i++) {
      const k = i % 3 ? 0 : 1,
        long = along[k].at(-1)!.s,
        { x, z } = on(k, (noise(i, 1) * long + t * 3.2) % long),
        side = (noise(i, 2) - 0.5) * 5.6;
      put(crust, i, x + side, emberLine(z) - 0.86, z, 0.5 + 0.9 * noise(i, 3), 0.12);
    }
    crust.instanceMatrix.needsUpdate = true;
    // Small fountains along the river, each in its own time.
    for (let i = 0; i < SPARKS; i++) {
      const n = i % 8,
        [x, z] = n < 6 ? [-21 - (n % 2) * 1.5, 46 + n * 38] : [LAKE.x + (n - 6.5) * 7, LAKE.z],
        u = (((t * 0.62 + noise(i, 4)) % 1) + 1) % 1,
        up = (0.55 + 0.45 * Math.sin(t * 0.9 + n * 2)) * (5 + 7 * noise(i, 5)),
        way = i * 2.4;
      put(sparks, i, x + Math.cos(way) * 2.6 * u * noise(i, 6), emberLine(z) - 0.8 + 4 * up * u * (1 - u), z + Math.sin(way) * 2.6 * u * noise(i, 6), (0.16 + 0.34 * noise(i, 7)) * (1.1 - u));
    }
    sparks.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < BLAZE; i++) {
      const u = (((t * 0.17 + noise(i, 1)) % 1) + 1) % 1,
        way = i * 2.4;
      put(blaze, i, CONE.x + Math.cos(way) * 62 * u * noise(i, 2), CONE.high - 26 + 330 * (0.5 + 0.5 * noise(i, 3)) * u * (1 - u), CONE.z - 20, (4 + 8 * noise(i, 4)) * (1.15 - u));
    }
    blaze.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < 26; i++) {
      const u = (i / 26 + t * 0.012) % 1;
      put(ash, i, CONE.x + 210 * u ** 1.6 + 14 * Math.sin(i * 3), CONE.high + 6 + 250 * u, CONE.z + 12 * Math.sin(i * 5), 15 + 52 * u * (0.8 + 0.4 * noise(i, 9)) * Math.min(1, (1 - u) * 6));
    }
    ash.instanceMatrix.needsUpdate = true;

    geysers.forEach((g, k) => {
      const u = geyserAt(g, r.z),
        y = r.ground(g.x, g.z);
      for (let i = 0; i < JET; i++) {
        // Up in one rush, a head that spreads, and down as rain.
        const v = i / JET,
          top = g.high * smooth(u * 3.4) * (1 - 0.75 * smooth((u - 0.62) / 0.38)),
          high = v * top,
          wob = Math.sin(t * 9 + i * 2.3) * 0.3,
          wide = 0.35 + 1.9 * v ** 2.2 * smooth(u * 2),
          size = (0.75 + 1.25 * v) * (0.7 + 0.5 * noise(i, k)) * Math.min(1, u * 12) * Math.min(1, (1 - u) * 4);
        o.position.set(g.x + Math.cos(i * 2.4) * wide + wob, y + 0.3 + high, g.z + Math.sin(i * 2.4) * wide);
        o.rotation.set(i, i, 0);
        o.scale.set(size + 0.0001, size * 1.35 + 0.0001, size + 0.0001);
        o.updateMatrix();
        jets.setMatrixAt(k * JET + i, o.matrix);
      }
    });
    jets.instanceMatrix.needsUpdate = true;
    const fx = gorgeX(GORGE.fall) + GORGE.half + 0.9,
      fy = r.ground(gorgeX(GORGE.fall), GORGE.fall);
    for (let i = 0; i < FALL; i++) {
      const foam = i > 92,
        u = (((t * (foam ? 0.9 : 0.75) + noise(i, 1)) % 1) + 1) % 1,
        across = (noise(i, 2) - 0.5) * 7;
      if (foam) put(fall, i, fx - 1.4 - 1.6 * u, fy + 0.2 + 2.4 * u * (1 - u), GORGE.fall + across * 1.2, 0.7 * (1.1 - u));
      else put(fall, i, fx - 0.5 - 1.1 * Math.sqrt(u), fy + 13.4 * (1 - u * u), GORGE.fall + across, 0.42, 1.7);
    }
    fall.instanceMatrix.needsUpdate = true;

    // Six horses run along outside the fence, down to the farm.
    const pace = Math.max(0, Math.min(1, (r.z - FARTHER - 600) / 40)) * (1 - Math.max(0, Math.min(1, (r.z - FARTHER - 742) / 60)));
    for (let i = 0; i < 6; i++) {
      const lead = 42 + (i % 3) * 7 + (i > 2 ? 3 : 0),
        z = Math.min(r.length + 14 + (i % 3) * 6 + (i > 2 ? 3 : 0), Math.max(FARTHER + 678 + (i % 3) * 7, r.z + lead) ),
        side = i > 2 ? 5.2 : 1.9,
        x = emberLane(z)[0] - 1.6 - side - 0.6 * Math.sin(i * 7),
        up = r.ground(x, z + 1) - r.ground(x, z - 1),
        run = calm ? 0 : r.speed > 1 ? pace : 0;
      herd[i % 3].put(i > 2 ? 1 : 0, {
        at: [x, r.ground(x, z), z],
        pitch: Math.atan(up / 2),
        yaw: Math.PI,
        scale: SIZE * (0.94 + 0.12 * noise(i, 6)),
        pose: deerPose((z + (run ? 0 : t * 0)) / (STRIDE * SIZE * 1.4) + i * 0.31, run),
        look: 0.3 * Math.sin(t * 0.8 + i * 2) * (1 - run),
      });
    }
    herd.forEach((h) => h.done());
  };
}
const CONE = { x: -165, z: 1400 + FARTHER, high: 390 };
const FELLS = [
  ...([[240, 1440, 280, 230], [470, 1330, 350, 270], [-520, 1300, 340, 280], [-790, 1150, 320, 320], [800, 1100, 340, 330]] as const).map(
    ([x, z, high, wide]): [number, number, number, number] => [x, z + FARTHER, high, wide],
  ),
  [-490, 1080, 240, 220], [510, 1040, 260, 230], [-480, 560, 280, 220], [500, 500, 290, 230], [-460, 20, 320, 230], [470, -20, 330, 230],
] as [number, number, number, number][];

/** The volcano: a black cone, snow in its folds, fire down its side. */
function volcano(h: Heap, haze: T.Color, dim: number) {
  const N = 9,
    M = 28,
    c = new T.Color(),
    paint = { black: new T.Color(p.basalt), snow: new T.Color(p.white), blue: new T.Color("#8fb4de"), fire: new T.Color(p.lava), hot: new T.Color(p.lavaHot) };
  const spot = (n: number, m: number): P => {
    const v = n / N,
      a = Math.PI + (Math.PI * 2 * m) / M,
      w = 26 + 300 * v ** 1.35 * (1 + 0.1 * Math.sin(m * 1.9));
    return [CONE.x + w * Math.cos(a), n === N ? -4 : CONE.high * (1 - v) ** 1.12 + (n ? 0 : 7 * Math.sin(m * 1.3)), CONE.z + w * 0.7 * Math.sin(a)];
  };
  for (let n = 0; n < N; n++)
    for (let m = 0; m < M; m++) {
      const [a, b, d, e] = [spot(n, m), spot(n, m + 1), spot(n + 1, m + 1), spot(n + 1, m)];
      const white = n > 0 && noise(m, Math.floor((n + (m % 3)) / 2)) > 0.56,
        sun = (a[0] + b[0]) / 2 < CONE.x + 30,
        lip = n === 0;
      c.copy(lip ? paint.hot : white ? (sun ? paint.snow : paint.blue) : paint.black)
        .multiplyScalar(lip || white ? 1 : (sun ? 0.8 : 0.55) + 0.15 * noise(n, m))
        .lerp(haze, lip ? 0 : Math.min(1, dim + (1 - dim) * (0.08 + 0.03 * n)));
      h.quad(a, b, d, e, c);
    }
  // Streams of fire that wind down the side one sees.
  for (const [from, long, wide] of [[7.4, 8, 0.34], [5.2, 5, 0.26], [9.3, 4, 0.22]] as const) {
    const at = (u: number, side: number): P => {
      const n = 1 + u * (long - 1),
        m = from + 0.35 * Math.sin(u * 7 + from) + side * wide * (0.6 + 0.4 * Math.sin(u * 11)) * (1 - 0.5 * u),
        v = n / N,
        a = Math.PI + (Math.PI * 2 * m) / M,
        w = 32 + 300 * v ** 1.35 * (1 + 0.1 * Math.sin(m * 1.9));
      return [CONE.x + w * Math.cos(a), CONE.high * (1 - v) ** 1.12 + 5, CONE.z + w * 0.7 * Math.sin(a)];
    };
    for (let k = 0; k < 16; k++) {
      c.copy(paint.hot).lerp(paint.fire, 0.25 + (0.75 * k) / 16);
      h.quad(at(k / 16, -1), at(k / 16, 1), at((k + 1) / 16, 1), at((k + 1) / 16, -1), c);
    }
  }
}
/** The lava between its black banks, and the two mouths under the bridge. */
function river(fire: Heap, h: Heap, r: Descent) {
  const hot = new T.Color(p.lavaHot),
    red = new T.Color(p.lava),
    c = new T.Color();
  for (const part of lava) {
    const line: { x: number; z: number; nx: number; nz: number }[] = [];
    for (let i = 0; i + 1 < part.length; i++)
      for (let k = 0; k < 5; k++) {
        const u = k / 5,
          [ax, az] = part[i],
          [bx, bz] = part[i + 1],
          long = Math.hypot(bx - ax, bz - az);
        line.push({ x: lerp(ax, bx, u), z: lerp(az, bz, u), nx: (bz - az) / long, nz: -(bx - ax) / long });
      }
    const bands = [-6.6, -5, -3.9, -2.2, 0, 2.2, 3.9, 5, 6.6];
    const at = (n: number, b: number): P => {
      const { x, z, nx, nz } = line[n],
        wide = bands[b] * (Math.abs(bands[b]) > 3 ? 1 + 0.12 * Math.sin(n * 1.7 + b) : 1),
        [px, pz] = [x + nx * wide, z + nz * wide];
      // The lava lies level; the banks go up over the edge of the snow.
      return [px, Math.abs(bands[b]) < 4 ? emberLine(z) - 0.95 : r.ground(px, pz) + (Math.abs(bands[b]) > 6 ? 0.06 : 0.5 + 0.5 * noise(n, b)), pz];
    };
    for (let n = 0; n + 1 < line.length; n++)
      for (let b = 0; b + 1 < bands.length; b++) {
        const v = [at(n, b), at(n + 1, b), at(n + 1, b + 1), at(n, b + 1)];
        const inside = Math.abs(bands[b] + bands[b + 1]) / 2;
        if (inside < 3.5) {
          c.copy(hot).lerp(red, Math.min(1, inside / 2.8 + 0.35 * noise(n, b)));
          fire.quad(v[0], v[1], v[2], v[3], c);
        } else h.quad(v[0], v[1], v[2], v[3], noise(n, b + 9) > 0.5 ? p.basalt : p.basaltDark);
      }
  }
  // The lake of fire.
  const y = emberLine(LAKE.z) - 0.9,
    ring = (w: number, up: number, n = 20) => Array.from({ length: n }, (_, i): P => [LAKE.x + w * Math.cos((i * 2 * Math.PI) / n), y + up, LAKE.z + w * Math.sin((i * 2 * Math.PI) / n)]);
  const [inner, outer, rim] = [ring(6, 0), ring(LAKE.r - 1, 0), ring(LAKE.r + 2.5, 2.2)];
  for (let i = 0; i < 20; i++) {
    const j = (i + 1) % 20;
    fire.tri([LAKE.x, y, LAKE.z], inner[j], inner[i], p.lavaHot);
    fire.quad(inner[i], inner[j], outer[j], outer[i], p.lava);
    h.quad(outer[i], outer[j], rim[j], rim[i], i % 2 ? p.basalt : p.basaltDark);
  }
  // Where it goes in under the bridge of snow, and where it comes out.
  for (const s of [-1, 1]) {
    const z = s < 0 ? 270 : 285,
      x = s * 11.6,
      top = emberLine(z);
    for (let k = -4; k <= 4; k++) h.box([x - s * 0.4, top - 0.35 - 0.06 * k * k, z + k * 1.1], [1.5, 1.1 + 0.05 * k * k, 1.15], k % 2 ? p.basalt : p.basaltPale, 0.1 * k, 1, p.white);
  }
}
/** Six-sided columns of basalt on both sides, step upon step, snow on each. */
function gorge(h: Heap, r: Descent) {
  const column = (x: number, z: number, w: number, foot: number, top: number, i: number) => {
    const tone = 0.75 + 0.5 * noise(i, 3),
      colour = [p.basalt, p.basaltPale, p.basaltDark][Math.floor(3 * noise(i, 5))];
    const ring = (y: number): P[] => Array.from({ length: 6 }, (_, k) => [x + w * Math.cos((k * Math.PI) / 3 + 0.26), y, z + w * Math.sin((k * Math.PI) / 3 + 0.26)]);
    const [a, b, d] = [ring(foot), ring(top), ring(top + 0.35)];
    for (let k = 0; k < 6; k++) {
      const n = (k + 1) % 6;
      h.quad(a[k], a[n], b[n], b[k], colour, tone * (0.85 + 0.15 * (k % 2)));
      h.quad(b[k], b[n], d[n], d[k], p.white);
      h.tri(d[k], d[n], [x, top + 0.4, z], p.white);
    }
  };
  let i = 0;
  for (const s of [-1, 1])
    for (const [row, out] of [0.3, 1.9, 3.5].entries())
      for (let z = GORGE.from - 6; z < GORGE.to + 4; z += 1.75) {
        i++;
        const zz = z + (row % 2) * 0.87,
          x = gorgeX(zz) + s * (GORGE.half + out),
          floor = r.ground(gorgeX(zz), zz),
          // Lower at both ends of the gorge, and where the water comes over.
          ends = smooth((zz - GORGE.from + 8) / 22) * smooth((GORGE.to + 6 - zz) / 22),
          fall = s > 0 && Math.abs(zz - GORGE.fall) < 3.8,
          tall = (fall ? 11.5 : 4.5 + row * 3.1 + 4.2 * noise(i, 1)) * (0.25 + 0.75 * ends);
        column(x, zz, 1.02, floor - 2, floor + tall, i);
      }
}
/** The pools of the geysers: blue water in rings of ochre. */
function pools(h: Heap, lit: Heap, r: Descent) {
  geysers.forEach((g, k) => {
    const n = 18,
      ring = (w: number, up: number) => Array.from({ length: n }, (_, i): P => {
        const a = (i * 2 * Math.PI) / n,
          far = w * (1 + 0.12 * Math.sin(i * 2.1 + k)),
          [x, z] = [g.x + far * Math.cos(a), g.z + far * Math.sin(a)];
        return [x, r.ground(x, z) + up, z];
      });
    const rings = [ring(0.7, 0.3), ring(2.2, 0.26), ring(3, 0.3), ring(3.9, 0.2), ring(4.7, 0.05)],
      tones = [p.spring, p.springRim, p.gold, p.stone];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      lit.tri(rings[0][i], rings[0][j], [g.x, r.ground(g.x, g.z) + 0.3, g.z], p.seaDeep, 1 - 0.6 * (r.course.weather === "night" ? 1 : 0));
      tones.forEach((c, b) => h.quad(rings[b][i], rings[b][j], rings[b + 1][j], rings[b + 1][i], c));
    }
  });
}
/** The farm: houses under turf, a church with a red roof, a hot spring, the
 *  black beach and the stacks in the surf. */
function farm(h: Heap, lit: Heap, r: Descent) {
  const chimneys: P[] = [],
    springs: P[] = [];
  const house = (x: number, along: number, turn: number, gables: number, size: number) => {
    const z = along + FARTHER,
      s = Math.sin(turn),
      k = Math.cos(turn),
      w = 5 * size,
      d = 9 * size,
      y = Math.min(r.ground(x, z), r.ground(x + 4 * k, z - 4 * s), r.ground(x - 4 * k, z + 4 * s)) - 0.2;
    for (let g = 0; g < gables; g++) {
      const off = (g - (gables - 1) / 2) * (w + 0.5),
        at = (a: number, up: number, b: number): P => [x + (a + off) * k + b * s, y + up * size, z - (a + off) * s + b * k],
        wall = [p.white, p.cabin, p.timber][g % 3];
      // Stone and turf at the sides, boards in the gable.
      h.block([at(-w / 2 - 0.5, 0, -d / 2), at(-w / 2 - 0.5, 0, d / 2), at(w / 2 + 0.5, 0, d / 2), at(w / 2 + 0.5, 0, -d / 2), at(-w / 2, 2.3, -d / 2), at(-w / 2, 2.3, d / 2), at(w / 2, 2.3, d / 2), at(w / 2, 2.3, -d / 2)], p.masonryDark);
      for (const e of [-1, 1]) {
        const b = e * (d / 2 + 0.1);
        h.quad(at(-w / 2 + 0.35, 0, b), at(w / 2 - 0.35, 0, b), at(w / 2 - 0.35, 2.5, b), at(-w / 2 + 0.35, 2.5, b), wall);
        h.tri(at(-w / 2 + 0.1, 2.4, b), at(w / 2 - 0.1, 2.4, b), at(0, 5.1, b), wall);
        const put = (a: number, up: number, ww: number, hh: number) => {
          h.box(at(a, up, b + e * 0.04), [ww + 0.35, (hh + 0.35) * size, 0.12], wall === p.white ? p.shutter : p.white, turn);
          lit.box(at(a, up, b + e * 0.1), [ww, hh * size, 0.12], p.lamplight, turn);
        };
        put(-0.95 * size, 1.5, 0.9 * size, 1);
        put(0.95 * size, 1.5, 0.9 * size, 1);
        put(0, 3.4, 0.8 * size, 0.8);
        // The roof: turf at its edge, snow over it.
        h.quad(at(0, 5.55, e * 0), at(e * (w / 2 + 0.75), 1.95, -d / 2 - 0.3), at(e * (w / 2 + 0.75), 1.95, d / 2 + 0.3), at(0, 5.55, 0), p.turf);
        for (const [up, colour] of [[0, p.turf], [0.3, p.white]] as const)
          h.quad(at(0, 5.2 + up, -d / 2 - 0.3), at(0, 5.2 + up, d / 2 + 0.3), at(e * (w / 2 + 0.75 - up), 1.95 + up, d / 2 + 0.3), at(e * (w / 2 + 0.75 - up), 1.95 + up, -d / 2 - 0.3), colour);
        for (const f of [-1, 1]) h.quad(at(0, 5.2, f * (d / 2 + 0.3)), at(0, 5.5, f * (d / 2 + 0.3)), at(e * (w / 2 + 0.45), 2.25, f * (d / 2 + 0.3)), at(e * (w / 2 + 0.75), 1.95, f * (d / 2 + 0.3)), p.turf);
      }
      if (!g) chimneys.push(at(0, 5.6, 0));
    }
  };
  const UP = Math.PI;
  house(33, 706, UP + 0.45, 3, 1);
  house(-37, 712, UP - 0.4, 2, 1.05);
  house(35, 752, UP + 0.3, 3, 1.1);
  house(-39, 796, UP - 0.25, 3, 1.1);
  // The church.
  {
    const [x, z] = [30, 806 + FARTHER],
      y = r.ground(x, z) - 0.3,
      turn = 0.22,
      s = Math.sin(turn),
      k = Math.cos(turn),
      at = (a: number, up: number, b: number): P => [x + a * k + b * s, y + up, z - a * s + b * k];
    h.box(at(0, 3, 4), [8, 6, 13], p.white, turn);
    for (const e of [-1, 1]) {
      h.quad(at(0, 10.4, -3), at(0, 10.4, 11), at(e * 4.7, 5.6, 11), at(e * 4.7, 5.6, -3), p.vermilion);
      h.tri(at(-4, 6, e < 0 ? -2.5 : 10.5), at(4, 6, e < 0 ? -2.5 : 10.5), at(0, 10.1, e < 0 ? -2.5 : 10.5), p.white);
      for (const b of [0, 3.5, 7]) lit.box(at(e * 4, 3.4, b), [0.2, 2.4, 1.2], p.lamplight, turn);
    }
    h.box(at(0, 6, -3.6), [3.6, 12, 3.4], p.white, turn);
    h.box(at(0, 12.1, -3.6), [4.2, 0.4, 4], p.vermilion, turn);
    const eave = [at(-1.9, 12.3, -5.4), at(-1.9, 12.3, -1.8), at(1.9, 12.3, -1.8), at(1.9, 12.3, -5.4)];
    for (let i = 0; i < 4; i++) h.tri(eave[i], eave[(i + 1) % 4], at(0, 19, -3.6), p.vermilion);
    h.beam(at(0, 18.8, -3.6), at(0, 21, -3.6), 0.2, p.amber);
    h.beam(at(-0.7, 20.2, -3.6), at(0.7, 20.2, -3.6), 0.2, p.amber);
    h.box(at(0, 1.6, -5.4), [1.7, 3.2, 0.2], p.timber, turn);
    lit.box(at(0, 8.6, -5.4), [1, 1.7, 0.2], p.lamplight, turn);
  }
  // The hot spring.
  const [px, pz] = [-30, 752 + FARTHER],
    level = Math.min(...[-8, 0, 8].map((d) => r.ground(px, pz + d))) + 0.5,
    round = (w: number, up: number) => Array.from({ length: 16 }, (_, i): P => [px + w * 0.8 * Math.cos((i * Math.PI) / 8), level + up, pz + w * Math.sin((i * Math.PI) / 8)]);
  const [pool, edge, foot] = [round(7, 0), round(8.4, 0.5), round(9.6, -3)];
  for (let i = 0; i < 16; i++) {
    const j = (i + 1) % 16;
    lit.tri([px, level, pz], pool[j], pool[i], p.spring, 0.9 - (r.course.weather === "night" ? 0.35 : 0));
    h.quad(pool[i], pool[j], edge[j], edge[i], p.basaltPale);
    h.quad(edge[i], edge[j], foot[j], foot[i], p.basaltDark);
  }
  springs.push([px - 2, level, pz - 3], [px + 2, level, pz + 3]);
  // The beach, with a line of foam, and the stacks beyond it.
  const strip = (from: number, to: number, up: number, colour: string) => {
    for (let x = -300; x < 300; x += 15) {
      const at = (xx: number, z: number): P => {
        const zz = z + 5 * Math.sin(xx * 0.045);
        return [xx, Math.max(0.1, r.ground(xx, zz)) + up, zz];
      };
      for (let k = 0; k < 4; k++) {
        const [a, b] = [lerp(from, to, k / 4), lerp(from, to, (k + 1) / 4)];
        h.quad(at(x, a), at(x, b), at(x + 15, b), at(x + 15, a), colour);
      }
    }
  };
  strip(SHORE - 62, SHORE + 2, 0.35, p.sand);
  strip(SHORE - 2, SHORE + 3, 0.5, p.white);
  strip(SHORE + 12, SHORE + 14, 0.25, p.white);
  for (const [x, z, tall, w] of [[44, 92, 44, 9], [62, 104, 30, 8], [30, 112, 23, 7], [-74, 120, 34, 11]] as const)
    for (let k = 0; k < 7; k++) {
      const a = k * 0.9,
        q = w * 0.55 * noise(k, x),
        up = tall * (k ? 0.45 + 0.5 * noise(k, z) : 1);
      const [cx, cz] = [x + q * Math.cos(a), SHORE + z + q * Math.sin(a)];
      h.block([[cx - w / 2, -3, cz - w / 2], [cx - w / 2, -3, cz + w / 2], [cx + w / 2, -3, cz + w / 2], [cx + w / 2, -3, cz - w / 2], [cx - w / 7, up, cz - w / 7], [cx - w / 7, up, cz + w / 7], [cx + w / 7, up, cz + w / 7], [cx + w / 7, up, cz - w / 7]], k % 2 ? p.basalt : p.basaltDark, 1, p.white);
    }
  return { chimneys, springs };
}
