import * as T from "three";
import { blob, bone, join, mix, rod, skin } from "./body-shapes";
import type { Descent } from "./engine";
import { pairAt, racerAt, SIT, type Pair, type Skateway } from "./lake-life";
import { paintIce } from "./lake-scene";
import { alpine as p } from "./palette";
import { smooth } from "./traps";

// Red foxes that skate on their hind legs, hand in hand: the narrow muzzle and
// large ears of a fox, its dark stockings, a pale breast and a brush with a
// white tip that swings outward as they turn. Each wears a scarf and skates.
export const FOX_SCALE = 1.25;
/** How high its hips are, before it is scaled. */
export const HIP = 0.56;
const SHOULDER = 1.02;

export function foxShapes(scarf: string) {
  const c = (s: string) => new T.Color(s);
  const red = c(p.fox),
    pale = c(p.foxPale),
    dark = c(p.foxDark),
    white = c(p.white),
    wool = c(scarf),
    steel = c(p.sky);
  // Upright, the breast toward -z.
  const trunk = skin(
    [
      [-0.1, 0, 0.02, 0.07, 0.07],
      [-0.04, 0, 0.01, 0.135, 0.125],
      [0.08, 0, 0, 0.15, 0.14],
      [0.22, 0, 0, 0.13, 0.125],
      [0.36, 0, 0, 0.135, 0.12],
      [0.46, 0, 0, 0.12, 0.1],
      [0.54, 0, -0.01, 0.075, 0.075],
      [0.6, 0, -0.015, 0.06, 0.06],
    ],
    (_y, x, back) => (back < -0.35 && Math.abs(x) < 0.8 ? pale : red),
  );
  const collar = new T.TorusGeometry(0.095, 0.042, 7, 16);
  collar.rotateX(Math.PI / 2 - 0.12);
  collar.translate(0, 0.53, -0.01);
  collar.deleteAttribute("uv");
  collar.setAttribute(
    "color",
    new T.Float32BufferAttribute(
      Array.from({ length: collar.getAttribute("position").count }, () => [wool.r, wool.g, wool.b]).flat(),
      3,
    ),
  );
  const body = join([trunk, collar, rod([0.05, 0.52, 0.08], [0.13, 0.27, 0.2], 0.042, 0.05, wool)]);
  // The head about the nape.
  const head: T.BufferGeometry[] = [
    blob(red, [0, 0.12, -0.02], [0.145, 0.125, 0.135]),
    blob(red, [0, 0.1, -0.14], [0.08, 0.07, 0.09]),
    blob(red, [0, 0.085, -0.22], [0.045, 0.042, 0.08]),
    blob(pale, [0, 0.06, -0.17], [0.05, 0.04, 0.11]),
    blob(dark, [0, 0.105, -0.3], [0.024, 0.02, 0.018]),
  ];
  for (const s of [-1, 1]) {
    head.push(
      blob(pale, [s * 0.1, 0.06, -0.06], [0.062, 0.06, 0.075]),
      blob(dark, [s * 0.072, 0.145, -0.132], [0.024, 0.033, 0.02]),
      blob(white, [s * 0.078, 0.156, -0.147], [0.007, 0.008, 0.006]),
    );
    const ear = skin(
      [
        [0, 0, 0, 0.062, 0.03],
        [0.08, 0, 0, 0.05, 0.024],
        [0.15, 0, 0, 0.026, 0.014],
        [0.19, 0, 0, 0.005, 0.005],
      ],
      (y, x, back) => (back < -0.3 && Math.abs(x) < 0.75 && y < 0.15 ? pale : y > 0.09 ? dark : red),
    );
    ear.rotateZ(-s * 0.3);
    ear.translate(s * 0.088, 0.2, 0.01);
    head.push(ear);
  }
  const sock = (v: number) => (v > 0.45 ? dark : red);
  const arm = join([
    bone(0.5, [[0, 0.055, 0.055], [0.4, 0.042, 0.042], [0.85, 0.034, 0.034], [1, 0.03, 0.03]], sock),
    blob(dark, [0, -0.51, -0.01], [0.042, 0.045, 0.042]),
  ]);
  const thigh = bone(0.27, [[0, 0.085, 0.1], [0.4, 0.075, 0.085], [1, 0.045, 0.045]], () => red);
  const shin = join([
    bone(0.22, [[0, 0.046, 0.048], [0.6, 0.034, 0.036], [1, 0.034, 0.036]], () => dark),
    // The skate: a boot, and a blade that turns up in front.
    blob(wool, [0, -0.23, -0.03], [0.05, 0.055, 0.095]),
    rod([0, -0.315, 0.09], [0, -0.315, -0.13], 0.012, 0.012, steel),
    rod([0, -0.315, -0.13], [0, -0.285, -0.165], 0.012, 0.01, steel),
    rod([0, -0.26, 0.04], [0, -0.315, 0.04], 0.012, 0.012, steel),
    rod([0, -0.26, -0.09], [0, -0.315, -0.09], 0.012, 0.012, steel),
  ]);
  // The brush hangs from its root along -y.
  const brush = skin(
    [
      [0, 0, 0, 0.035, 0.035],
      [-0.12, 0, 0.01, 0.07, 0.07],
      [-0.3, 0, 0.03, 0.115, 0.115],
      [-0.48, 0, 0.03, 0.11, 0.11],
      [-0.6, 0, 0.01, 0.075, 0.075],
      [-0.7, 0, 0, 0.012, 0.012],
    ],
    (y) => (y < -0.5 ? white : mix(red, dark, (-0.1 - y) * 0.4)),
  );
  return { body, head: join(head), arm, thigh, shin, brush };
}

const materialsOf = () => ({
  coat: new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
  dusk: new T.MeshBasicMaterial({
    color: p.ink,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  }),
});
const disc = new T.CircleGeometry(0.62, 18).rotateX(-Math.PI / 2);
/** One fox in the scene, with its joints. */
export function foxFigure(scene: T.Scene, shape: ReturnType<typeof foxShapes>, coat: T.Material, dusk: T.Material) {
  const add = (to: T.Object3D, g: T.BufferGeometry, x: number, y: number, z: number) => {
    const o = new T.Mesh(g, coat);
    o.position.set(x, y, z);
    to.add(o);
    return o;
  };
  const whole = new T.Group(),
    trunk = new T.Group(),
    shade = new T.Mesh(disc, dusk);
  whole.rotation.order = "YXZ";
  whole.scale.setScalar(FOX_SCALE);
  trunk.position.y = HIP;
  scene.add(whole, shade);
  whole.add(trunk);
  add(trunk, shape.body, 0, 0, 0);
  // A little large for its body, as a cub's.
  const head = add(trunk, shape.head, 0, 0.58, -0.02);
  head.scale.setScalar(1.22);
  const legs = [-1, 1].map((s) => {
    const thigh = add(whole, shape.thigh, s * 0.08, HIP, 0);
    return { thigh, shin: add(thigh, shape.shin, 0, -0.27, 0), s };
  });
  return {
    whole,
    shade,
    trunk,
    legs,
    head,
    arms: [-1, 1].map((s) => add(trunk, shape.arm, s * 0.12, SHOULDER - HIP, -0.02)),
    brush: add(trunk, shape.brush, 0, -0.03, 0.1),
  };
}

export function skaterScenery(scene: T.Scene, r: Descent, pairs: readonly Pair[], materials: T.Material[]) {
  const { coat, dusk } = materialsOf(),
    line = new T.LineBasicMaterial({ color: p.white, transparent: true, opacity: 0.75 });
  materials.push(coat, dusk, line);
  const looks = [foxShapes(p.zenith), foxShapes(p.gold)];
  const all = pairs.map((pair) => {
    const foxes = looks.map((shape) => foxFigure(scene, shape, coat, dusk));
    // What their blades have cut into the ice: the circle of their middle.
    const ring = new T.BufferGeometry().setFromPoints(
      Array.from({ length: 73 }, (_, i) => {
        const a = (i / 72) * 2 * Math.PI,
          x = pair.x + Math.cos(a) * (pair.round + 0.5 * Math.sin(a * 11)),
          z = pair.z + Math.sin(a) * (pair.round + 0.5 * Math.sin(a * 11));
        return new T.Vector3(x, r.ground(x, z) + 0.05, z);
      }),
    );
    const cut = new T.Line(ring, line);
    scene.add(cut);
    return { pair, foxes, cut };
  });
  return () => {
    for (const { pair, foxes, cut } of all) {
      const near = !r.calm && pair.z > r.z - 30 && pair.z < r.z + 190;
      cut.visible = near;
      for (const f of foxes) f.whole.visible = f.shade.visible = near;
      if (!near) continue;
      const since = r.sinceParted(pair),
        down = since === null ? 0 : smooth(since / 0.3) * (1 - smooth((since - SIT + 0.7) / 0.7)),
        time = r.dance(pair),
        low = r.options.lowMotion;
      pairAt(pair, time).foxes.forEach((at, i) => {
        const f = foxes[i],
          y = r.ground(at.x, at.z),
          // Leaning back against each other as they turn; on their seats, up.
          back = 0.14 * (1 - down),
          step = low ? 0 : Math.sin(time * 4.8 + i * Math.PI);
        f.whole.position.set(at.x, y - down * (HIP - 0.13) * FOX_SCALE, at.z);
        f.whole.rotation.set(back, Math.atan2(-at.to.x, -at.to.z), 0);
        f.shade.position.set(at.x, y + 0.06, at.z);
        f.shade.rotation.x = Math.atan((r.ground(at.x, at.z - 1) - r.ground(at.x, at.z + 1)) / 2);
        f.trunk.rotation.set(-0.12 * down, 0, 0);
        for (const { thigh, shin, s } of f.legs) {
          // One foot pushes while the other glides.
          const push = 0.32 * Math.max(0, step * s);
          thigh.rotation.set((0.18 + push * 0.5) * (1 - down) + 1.45 * down, 0, s * (0.08 + push * 0.7 + 0.25 * down));
          shin.rotation.x = -(0.3 + push * 1.6) * (1 - down) - 0.05 * down;
        }
        f.arms.forEach((arm, k) => {
          const s = k ? 1 : -1,
            wave = down && since !== null && !low ? 0.3 * Math.sin(since * 7 + k) * down : 0;
          // Out to the paws of the other; let go, down on the ice behind.
          arm.rotation.set((1.5 - back) * (1 - down) - 0.5 * down + wave, 0, s * (0.02 + 0.45 * down));
        });
        // A merry nod; giddy on the ice.
        const giddy = since !== null && !low ? Math.sin(since * 6 + i) * down : 0;
        f.head.rotation.set(-0.1 + 0.06 * step, 0.35 * giddy, 0.22 * giddy + (i ? -1 : 1) * 0.1 * (1 - down));
        f.brush.rotation.set(-(0.95 + 0.12 * step) * (1 - down) - 1.35 * down, 0, 0.18 * step);
      });
    }
  };
}

/** Metres of one stroke with each foot. */
const STROKE = 8;

// The frozen stream, and the two foxes that race the skier down it: bent low,
// arms swinging, one behind the other. Past the finish they leap for joy if
// they were first; if not, they drop onto the ice.
export function racerScenery(scene: T.Scene, r: Descent, s: Skateway, materials: T.Material[]) {
  const { coat, dusk } = materialsOf();
  materials.push(coat, dusk);
  drawStream(scene, r, s, materials);
  const foxes = [foxShapes(p.gold), foxShapes(p.zenith)].map((shape) => ({
    ...foxFigure(scene, shape, coat, dusk),
    x: 0,
    z: 0,
  }));
  let clock = -1,
    lead = 0,
    side = 1,
    since = 0,
    last = 0;
  return () => {
    const near = !r.calm && r.z > s.wait - 190,
      done = r.phase === "finished",
      low = r.options.lowMotion;
    for (const f of foxes) f.whole.visible = f.shade.visible = near;
    if (!near) return;
    const dt = r.time - clock,
      // After a retry or a jump in a replay they are where they belong.
      fresh = clock < 0 || dt < 0 || dt > 0.4,
      soft = fresh ? 1 : 1 - Math.exp(-dt * 3.2);
    clock = r.time;
    // Over the line the skier stands still: what counts is how fast they came.
    lead += (racerAt(s, r.z, (done && r.exitSpeed) || r.speed) - r.z - lead) * (r.z < s.wait ? 1 : soft);
    // The clock of the run stops at the finish; they glide out and cheer.
    const now = performance.now() / 1000;
    since = done ? since + Math.min(0.1, now - last) : 0;
    last = now;
    const first = r.z + lead,
      won = lead > 0,
      // To a stop beside the skier, where both can be seen.
      halt = smooth(since / 1.5);
    foxes.forEach((f, i) => {
      const z = Math.max(s.wait - i * 1.5, first - 3.2 * i) * (1 - halt) + (r.z + 3 + 0.8 * i) * halt,
        lane = s.way(z) + (r.z < s.wait - 20 ? (i ? -1 : 1) * 0.8 : 0),
        going = smooth((z - s.wait) / 14) * (1 - halt),
        beat = low ? 0 : (z / STROKE) * Math.PI + i * 0.9;
      // Clear of the skier, on the side they are on.
      const off = lane - r.x;
      if (!i && (fresh || Math.abs(off) > 3.4)) side = Math.sign(off) || 1;
      const reach = Math.abs(z - r.z) < 9 && !done ? Math.max(2.5, off * side) * side : off,
        x = r.x + reach * (1 - halt) + (1.8 + 1.15 * i) * halt;
      f.x = fresh || done ? x : f.x + (x - f.x) * Math.min(1, soft * 1.6);
      f.z = z;
      const sway = 0.45 * Math.sin(beat) * going,
        at = f.x + sway,
        y = r.ground(at, z),
        slope = Math.atan((r.ground(at, z - 1) - r.ground(at, z + 1)) / 2),
        down = done && !won ? smooth((since - 1.6 - 0.25 * i) / 0.35) : 0,
        joy = done && won ? smooth((since - 1.5) / 0.3) : 0,
        hop = joy && !low ? Math.abs(Math.sin(since * 5 + i)) * 0.45 * joy : 0,
        bent = going * (1 - down);
      f.whole.position.set(at, y + hop - (0.1 * bent + (HIP - 0.13) * down) * FOX_SCALE, z);
      // Waiting, they look back up at the skier; then down the stream.
      const ahead = Math.atan2(s.way(z) - s.way(z + 4), -4),
        wait = 1 - smooth((z - s.wait) / 3);
      f.whole.rotation.set(-slope * 0.8 * going, ahead + (0.9 - 1.8 * i) * wait + (Math.PI + 0.25) * halt, 0.1 * Math.cos(beat) * going);
      f.shade.position.set(at, y + 0.08, z);
      f.shade.rotation.x = slope;
      const bend = 0.95 * bent + 0.12 * (1 - bent);
      f.trunk.rotation.set(-bend, 0.18 * Math.sin(beat) * bent, 0);
      for (const { thigh, shin, s: k } of f.legs) {
        // The one that pushes goes out to the side and back.
        const push = Math.max(0, Math.sin(beat) * -k) * bent;
        thigh.rotation.set((0.85 - 0.75 * push) * bent + 1.45 * down, 0, k * (0.06 + 0.75 * push + 0.25 * down));
        shin.rotation.x = -(1.25 - 0.75 * push) * bent - 0.05 * down;
      }
      f.arms.forEach((arm, n) => {
        const k = n ? 1 : -1,
          swing = 0.95 * Math.sin(beat) * k;
        arm.rotation.set(
          (bend + swing) * bent + 3 * joy - 0.5 * down + (0.15 + 0.5 * wait * (1 - i)) * (1 - bent) * (1 - joy),
          0,
          k * (0.12 + 0.35 * joy + 0.45 * down),
        );
      });
      const giddy = down && !low ? Math.sin(since * 5 + i) : 0;
      f.head.rotation.set(0.72 * bent - 0.35 * down + 0.2 * joy, 0.4 * giddy * down, 0);
      f.brush.rotation.set(-(0.5 + 0.12 * Math.sin(beat)) * bent - 1.35 * down - 0.7 * (1 - bent) * (1 - down), 0, 0.3 * Math.sin(beat) * going);
    });
  };
}

function drawStream(scene: T.Scene, r: Descent, s: Skateway, materials: T.Material[]) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const c = canvas.getContext("2d")!;
  c.fillStyle = p.sky;
  c.fillRect(0, 0, 256, 256);
  let seed = 7;
  paintIce(c, 256, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  const strip = (from: number, cols: [number, number][], m: T.Material) => {
    const at: number[] = [],
      uv: number[] = [],
      index: number[] = [],
      rows = Math.round((s.to - from) / 2.5);
    for (let i = 0; i <= rows; i++) {
      const z = from + i * 2.5;
      cols.forEach(([d, up], k) => {
        // An uneven bank, as drifts leave it.
        const x = s.way(z) + d + (up > 0.1 ? 0.12 * Math.sin(i * 2.7 + d) : 0);
        at.push(x, r.ground(x, z) + up, z);
        uv.push(x / 14, z / 14);
        if (i && k) {
          const n = i * cols.length + k,
            b = n - cols.length;
          index.push(b - 1, n - 1, b, b, n - 1, n);
        }
      });
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(at, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    materials.push(m);
    scene.add(new T.Mesh(g, m));
  };
  const over = { side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  strip(
    s.from,
    [-1, -0.5, 0, 0.5, 1].map((u) => [u * s.half, 0.05]),
    new T.MeshLambertMaterial({ map, ...over }),
  );
  const bank = new T.MeshLambertMaterial({ color: p.white, ...over });
  for (const k of [-1, 1])
    // Not on the lake itself.
    strip(s.from + 15, [[k * (s.half - 0.05), 0.05], [k * (s.half + 0.25), 0.22], [k * (s.half + 0.9), 0.02]], bank);
}
