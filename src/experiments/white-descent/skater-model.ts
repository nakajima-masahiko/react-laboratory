import * as T from "three";
import { blob, bone, join, mix, rod, skin } from "./body-shapes";
import type { Descent } from "./engine";
import { pairAt, SIT, type Pair } from "./lake-life";
import { alpine as p } from "./palette";
import { smooth } from "./traps";

// Red foxes that skate on their hind legs, hand in hand: the narrow muzzle and
// large ears of a fox, its dark stockings, a pale breast and a brush with a
// white tip that swings outward as they turn. Each wears a scarf and skates.
const SCALE = 1.25;
const HIP = 0.56;
const SHOULDER = 1.02;

function shapes(scarf: string) {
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

export function skaterScenery(scene: T.Scene, r: Descent, pairs: readonly Pair[], materials: T.Material[]) {
  const coat = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    dusk = new T.MeshBasicMaterial({
      color: p.ink,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
    line = new T.LineBasicMaterial({ color: p.white, transparent: true, opacity: 0.75 });
  materials.push(coat, dusk, line);
  const looks = [shapes(p.zenith), shapes(p.gold)],
    disc = new T.CircleGeometry(0.62, 18).rotateX(-Math.PI / 2);
  const add = (to: T.Object3D, g: T.BufferGeometry, x: number, y: number, z: number) => {
    const o = new T.Mesh(g, coat);
    o.position.set(x, y, z);
    to.add(o);
    return o;
  };
  const all = pairs.map((pair) => {
    const foxes = looks.map((shape) => {
      const whole = new T.Group(),
        trunk = new T.Group(),
        shade = new T.Mesh(disc, dusk);
      whole.rotation.order = "YXZ";
      whole.scale.setScalar(SCALE);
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
    });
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
        f.whole.position.set(at.x, y - down * (HIP - 0.13) * SCALE, at.z);
        f.whole.rotation.set(back, Math.atan2(-at.to.x, -at.to.z), 0);
        f.shade.position.set(at.x, y + 0.06, at.z);
        f.shade.rotation.x = Math.atan((r.ground(at.x, at.z - 1) - r.ground(at.x, at.z + 1)) / 2);
        f.trunk.position.y = HIP;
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
