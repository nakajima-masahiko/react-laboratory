import * as T from "three";
import type { Descent } from "./engine";
import { alpine as p } from "./palette";
import { fishAt, leapAt, leapTime, smooth, type Fish, type Pit } from "./traps";

// A frozen lake (Course.lake): clear ice, the holes broken in it, the ridges
// where the sheets meet, and the fish. All of it is drawn from the run, so
// what is seen is what can be touched.

/** Clear ice, seamless: depths of blue, white cracks and strings of bubbles. */
export function paintIce(ctx: CanvasRenderingContext2D, size: number, rand: () => number) {
  ctx.fillStyle = "rgba(38,120,168,0.42)";
  ctx.fillRect(0, 0, size, size);
  // Everything is drawn again over each edge, so that the tiles join.
  const tiled = (draw: () => void) => {
    for (const dx of [-size, 0, size])
      for (const dy of [-size, 0, size]) {
        ctx.save();
        ctx.translate(dx, dy);
        draw();
        ctx.restore();
      }
  };
  for (let i = 0; i < 14; i++) {
    const x = rand() * size,
      y = rand() * size,
      r = size * (0.1 + rand() * 0.16),
      c = rand() < 0.55 ? "12,58,98" : "150,214,236";
    tiled(() => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${c},0.34)`);
      g.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    });
  }
  ctx.lineCap = "round";
  const fine = size / 256;
  const crack = (x: number, y: number, a: number, long: number, wide: number) => {
    const line: [number, number][] = [[x, y]];
    for (let d = 0; d < long; d += size * 0.05) {
      a += (rand() - 0.5) * 0.7;
      x += Math.cos(a) * size * 0.05;
      y += Math.sin(a) * size * 0.05;
      line.push([x, y]);
    }
    tiled(() => {
      ctx.beginPath();
      line.forEach(([u, v], i) => (i ? ctx.lineTo(u, v) : ctx.moveTo(u, v)));
      // A soft edge under the bright line: the crack goes down into the ice.
      ctx.strokeStyle = "rgba(214,240,250,0.22)";
      ctx.lineWidth = wide * 3.4;
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.8)";
      ctx.lineWidth = wide;
      ctx.stroke();
    });
    if (wide > fine)
      for (let i = 2; i < line.length; i += 4)
        crack(...line[i], a + (rand() < 0.5 ? 1 : -1) * (0.7 + rand() * 0.5), long * 0.3, wide * 0.55);
  };
  for (let i = 0; i < 6; i++)
    crack(rand() * size, rand() * size, rand() * 2 * Math.PI, size * (0.4 + rand() * 0.5), 1.1 * fine);
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  for (let i = 0; i < 46; i++) {
    const x = rand() * size,
      y = rand() * size;
    tiled(() => {
      ctx.beginPath();
      ctx.arc(x, y, (0.4 + ((i * 7) % 5) * 0.2) * fine, 0, 2 * Math.PI);
      ctx.fill();
    });
  }
}

/** How far a hole has broken open for a skier at z: some always were. */
const thin = (i: number) => i % 3 === 1;
const broken = (pit: Pit, i: number, z: number) =>
  thin(i) ? smooth((62 - (pit.z - z)) / 14) : 1;

const ROUND = 14;
// Middle, open water, the lit edge of the ice, its rim, the snow round it.
const SHARES = [0, 0.55, 0.86, 1, 1.2];

export function holeScenery(
  scene: T.Object3D,
  r: Descent,
  pits: readonly Pit[],
  materials: T.Material[],
  // How far each is open now (0..1), and whether floes drift in it.
  openNow = (pit: Pit, i: number) => broken(pit, i, r.z),
  floes = true,
) {
  const at: number[] = [],
    index: number[] = [],
    each = 1 + 4 * ROUND;
  const jag = (n: number, k: number) => 1 + 0.1 * Math.sin(n * 5.3 + k * 2.4) * (k % 2 ? 1 : 0.6);
  const put = (x: number, z: number, up: number) => at.push(x, r.ground(x, z) + up, z);
  pits.forEach((pit, n) => {
    const from = n * each;
    put(pit.x, pit.z, 0.03);
    SHARES.slice(1).forEach((share, j) => {
      for (let k = 0; k < ROUND; k++) {
        const a = (k / ROUND) * 2 * Math.PI,
          d = pit.r * share * (j < 1 ? 1 : jag(n, k));
        put(pit.x + Math.cos(a) * d, pit.z + Math.sin(a) * d, j === 2 ? 0.14 : 0.03);
      }
    });
    for (let k = 0; k < ROUND; k++) {
      const on = (k + 1) % ROUND;
      index.push(from, from + 1 + on, from + 1 + k);
      for (let j = 0; j < 3; j++) {
        const a = from + 1 + j * ROUND;
        index.push(a + k, a + on, a + ROUND + k, a + on, a + ROUND + on, a + ROUND + k);
      }
    }
  });
  // Cracks run out from every hole, and floes drift in the open ones.
  const fixed = pits.length * each,
    tones: number[] = [];
  const tone = (c: T.Color, times: number) => {
    for (let i = 0; i < times; i++) tones.push(c.r, c.g, c.b);
  };
  const dim = { clear: 1, snowfall: 0.92, dusk: 0.72, night: 0.42 }[r.course.weather ?? "clear"];
  const paint = (c: string) => new T.Color(c).multiplyScalar(dim);
  const white = paint(p.white),
    ice = paint(p.haze),
    lit = paint(p.cerulean),
    shelf = paint(p.zenith),
    deep = paint(p.pit);
  pits.forEach((pit, n) => {
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * 2 * Math.PI + Math.sin(n * 3.1 + k * 1.9) * 0.45,
        long = pit.r * (1.6 + 0.55 * Math.sin(n * 1.7 + k * 2.9)),
        bend = a + 0.16 * Math.sin(n + k * 4.4),
        i = at.length / 3;
      const side = [-Math.sin(a) * 0.09, Math.cos(a) * 0.09];
      const x = pit.x + Math.cos(a) * pit.r,
        z = pit.z + Math.sin(a) * pit.r;
      put(x - side[0], z - side[1], 0.035);
      put(x + side[0], z + side[1], 0.035);
      put(pit.x + Math.cos(bend) * long, pit.z + Math.sin(bend) * long, 0.035);
      index.push(i, i + 1, i + 2);
      tone(white, 3);
    }
    if (thin(n) || !floes) return;
    for (let k = 0; k < 3; k++) {
      const a = n * 1.3 + k * 2.2,
        d = pit.r * 0.52,
        i = at.length / 3,
        wide = pit.r * (0.15 + 0.05 * Math.sin(n * 2.1 + k));
      for (let c = 0; c < 4; c++) {
        const turn = a + (c / 4) * 2 * Math.PI + 0.5 * Math.sin(n + c * 2.6);
        put(pit.x + Math.cos(a) * d + Math.cos(turn) * wide, pit.z + Math.sin(a) * d + Math.sin(turn) * wide, 0.09);
      }
      index.push(i, i + 2, i + 1, i, i + 3, i + 2);
      tone(k ? ice : white, 4);
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(at, 3));
  const colours = new T.Float32BufferAttribute([...new Array<number>(fixed * 3).fill(0), ...tones], 3);
  g.setAttribute("color", colours);
  g.setIndex(index);
  const m = new T.MeshBasicMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  materials.push(m);
  scene.add(new T.Mesh(g, m));
  const c = new T.Color(),
    seen = pits.map(() => -1);
  return () => {
    let fresh = false;
    pits.forEach((pit, n) => {
      const open = openNow(pit, n);
      if (open === seen[n]) return;
      seen[n] = open;
      fresh = true;
      for (let v = 0; v < each; v++) {
        const ring = v ? Math.floor((v - 1) / ROUND) + 1 : 0,
          k = v ? (v - 1) % ROUND : 0;
        if (ring >= 3) c.copy(white);
        else {
          // Seen from behind, the far edge shows the thickness of the ice.
          const far = Math.max(0, Math.sin((k / ROUND) * 2 * Math.PI));
          c.copy(deep);
          if (ring === 2) c.copy(shelf).lerp(lit, far);
          else if (ring === 1) c.lerp(shelf, 0.3 + 0.3 * far);
          // Thin ice: pale, starred with cracks, until it gives way.
          if (open < 1) c.lerp(ring && k % 3 === 0 ? white : ice, 1 - open);
        }
        colours.setXYZ(n * each + v, c.r, c.g, c.b);
      }
    });
    if (fresh) colours.needsUpdate = true;
  };
}

/** Slabs pushed up along every ridge: low, and skied over. */
export function ridgeScenery(scene: T.Scene, r: Descent, materials: T.Material[]) {
  const m = new T.MeshLambertMaterial({ color: p.haze, flatShading: true });
  materials.push(m);
  const at = r.course.cracks.flatMap((c) =>
    Array.from({ length: Math.floor((c.right - c.left) / 1.5) }, (_, i) => ({
      x: c.left + 0.7 + i * 1.5,
      z: c.start - 0.5,
    })),
  );
  const slabs = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), m, at.length);
  const o = new T.Object3D();
  at.forEach(({ x, z }, i) => {
    const s = Math.sin(i * 12.9);
    o.position.set(x + s * 0.4, r.ground(x, z) + 0.06, z + Math.sin(i * 7.3) * 0.3);
    o.rotation.set(-0.5 + s * 0.3, s * 0.8, Math.sin(i * 4.1) * 0.3);
    o.scale.set(1.1 + 0.5 * s, 0.13, 0.7 + 0.25 * Math.sin(i * 3.7));
    o.updateMatrix();
    slabs.setMatrixAt(i, o.matrix);
  });
  slabs.computeBoundingSphere();
  scene.add(slabs);
}

// Sections of a rainbow trout from the nose back: z, half width, half height.
const TROUT = [
  [0.72, 0.02, 0.02],
  [0.6, 0.075, 0.085],
  [0.42, 0.12, 0.15],
  [0.15, 0.145, 0.195],
  [-0.15, 0.13, 0.175],
  [-0.42, 0.075, 0.105],
  [-0.6, 0.035, 0.07],
];
const GIRTH = 10;
export function troutShapes() {
  const paint = (c: string) => new T.Color(c);
  const back = paint(p.troutBack),
    side = paint(p.trout),
    blush = paint(p.troutBlush),
    belly = paint(p.white);
  const build = (at: number[], tint: number[], index?: number[]) => {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(at, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
    if (index) g.setIndex(index);
    g.computeVertexNormals();
    return g;
  };
  const fins = (list: number[][][]) => {
    const at = list.flat(2);
    return { at, tint: Array.from({ length: at.length / 3 }, () => [blush.r, blush.g, blush.b]).flat() };
  };
  const at: number[] = [],
    tint: number[] = [],
    index: number[] = [];
  TROUT.forEach(([z, w, h], j) => {
    for (let k = 0; k < GIRTH; k++) {
      const a = (k / GIRTH) * 2 * Math.PI,
        up = Math.sin(a);
      at.push(Math.cos(a) * w, up * h, z);
      const c = up > 0.8 ? back : up > 0.3 ? side : up > -0.3 ? blush : belly;
      tint.push(c.r, c.g, c.b);
      if (j) {
        const on = (k + 1) % GIRTH,
          here = j * GIRTH,
          last = here - GIRTH;
        index.push(last + k, here + k, last + on, last + on, here + k, here + on);
      }
    }
  });
  const body = build(at, tint, index);
  const f = fins([
    [[0, 0.17, 0.2], [0, 0.36, -0.08], [0, 0.14, -0.18]],
    [[0, 0.1, -0.38], [0, 0.17, -0.5], [0, 0.07, -0.52]],
    [[0, -0.12, -0.25], [0, -0.27, -0.42], [0, -0.08, -0.42]],
    [[0.1, -0.08, 0.34], [0.32, -0.2, 0.14], [0.1, -0.1, 0.18]],
    [[-0.1, -0.08, 0.34], [-0.32, -0.2, 0.14], [-0.1, -0.1, 0.18]],
  ]);
  // The tail turns about its root.
  const t = fins([
    [[0, 0, 0.05], [0, 0.27, -0.3], [0, 0, -0.17]],
    [[0, 0, 0.05], [0, 0, -0.17], [0, -0.27, -0.3]],
  ]);
  return { body, fins: build(f.at, f.tint), tail: build(t.at, t.tint) };
}

const DROPS = 14;
const NEAR = 170;
/** Seconds the water stays thrown up. */
const SPLASH = 0.95;

export function fishScenery(scene: T.Scene, r: Descent, fish: readonly Fish[], materials: T.Material[]) {
  const skin = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    eye = new T.MeshLambertMaterial({ color: p.dark }),
    water = new T.MeshBasicMaterial({ color: p.white, transparent: true, opacity: 0.85, depthWrite: false });
  materials.push(skin, eye, water);
  const shapes = troutShapes(),
    ball = new T.SphereGeometry(0.028, 6, 5);
  const school = fish.map((f) => {
    const g = new T.Group(),
      tail = new T.Mesh(shapes.tail, skin);
    tail.position.z = -0.6;
    g.add(new T.Mesh(shapes.body, skin), new T.Mesh(shapes.fins, skin), tail);
    for (const x of [-0.085, 0.085]) {
      const e = new T.Mesh(ball, eye);
      e.position.set(x, 0.045, 0.55);
      g.add(e);
    }
    // Larger than life, to be seen at speed.
    g.scale.setScalar(1.5);
    g.visible = false;
    scene.add(g);
    return { f, g, tail };
  });
  const most = 24;
  const drops = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), water, most * DROPS),
    rings = new T.InstancedMesh(new T.RingGeometry(0.82, 1, 22).rotateX(-Math.PI / 2), water, most);
  drops.frustumCulled = rings.frustumCulled = false;
  scene.add(drops, rings);
  const o = new T.Object3D();
  return () => {
    const { time } = r,
      low = r.options.lowMotion;
    let splashes = 0;
    // Water thrown up at (x, z), age seconds ago.
    const splash = (x: number, z: number, age: number, size: number) => {
      if (age < 0 || age > SPLASH || splashes === most) return;
      const y = r.ground(x, z),
        n = splashes++,
        u = age / SPLASH;
      for (let k = 0; k < DROPS; k++) {
        const a = k * 2.4,
          out = (0.7 + 0.5 * Math.sin(k * 5.1)) * size,
          up = (3.1 + 1.4 * Math.sin(k * 3.7)) * Math.sqrt(size);
        const h = up * age - 4.9 * age * age;
        o.position.set(x + Math.cos(a) * out * (0.25 + age * 1.8), y + Math.max(0, h), z + Math.sin(a) * out * (0.25 + age * 1.8));
        o.rotation.set(0, 0, 0);
        o.scale.setScalar(h > 0 && !low ? 0.085 * size * (1.1 - u) : 0);
        o.updateMatrix();
        drops.setMatrixAt(n * DROPS + k, o.matrix);
      }
      ring(n, x, y, z, (0.35 + 1.5 * u) * size * (1 - u ** 4));
    };
    const ring = (n: number, x: number, y: number, z: number, s: number) => {
      o.position.set(x, y + 0.1, z);
      o.rotation.set(0, 0, 0);
      o.scale.setScalar(s);
      o.updateMatrix();
      rings.setMatrixAt(n, o.matrix);
    };
    for (const { f, g, tail } of school) {
      const near = f.from.z > r.z - 12 && f.from.z < r.z + NEAR;
      const at = near ? fishAt(f, time) : null;
      g.visible = at !== null;
      if (!near) continue;
      const t = leapAt(f, time),
        long = leapTime(f);
      splash(f.from.x, f.from.z, t, 0.8);
      splash(f.to.x, f.to.z, t - long, 1);
      // The water stirs just before a leap.
      const wait = f.every - t;
      if (wait < 0.7 && splashes < most) {
        const n = splashes++;
        ring(n, f.from.x, r.ground(f.from.x, f.from.z), f.from.z, 0.3 + (0.7 - wait));
        o.scale.setScalar(0);
        o.updateMatrix();
        for (let k = 0; k < DROPS; k++) drops.setMatrixAt(n * DROPS + k, o.matrix);
      }
      if (!at) continue;
      const dx = f.to.x - f.from.x,
        dz = f.to.z - f.from.z,
        rise = (4 * f.high * (1 - 2 * at.u)) / Math.hypot(dx, dz);
      g.position.set(at.x, r.ground(at.x, at.z) + at.up, at.z);
      g.rotation.set(-Math.atan(rise), Math.atan2(dx, dz), 0, "YXZ");
      const beat = low ? 0 : Math.sin(time * 26 + f.offset * 9);
      tail.rotation.y = 0.55 * beat;
      g.rotation.y += 0.1 * beat;
    }
    // The skier's own: going in, and out again.
    const sunk = r.sunk;
    if (sunk) splash(sunk.x, sunk.z, sunk.time, 1.7);
    drops.count = splashes * DROPS;
    rings.count = splashes;
    drops.instanceMatrix.needsUpdate = rings.instanceMatrix.needsUpdate = true;
  };
}
