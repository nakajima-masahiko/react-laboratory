import * as T from "three";
import { blob, join, mix, skin } from "./body-shapes";
import type { Descent } from "./engine";
import { breachAt, breachTime, LORD, shadowAt, type Lord } from "./lake-life";
import { holeScenery } from "./lake-scene";
import { alpine as p } from "./palette";
import { smooth } from "./traps";

// The lord of a lake (lake-life.ts), drawn from the run: a huchen as long as a
// boat. First its shadow under the ice, then cracks where it will come up and
// go down, then the fish itself, with water and broken ice round it.

// From the tail to the nose, for a body one metre long: along, half its width
// and half its height.
const BODY = [
  [-0.45, 0.012, 0.045],
  [-0.4, 0.022, 0.04],
  [-0.3, 0.038, 0.055],
  [-0.15, 0.062, 0.088],
  [0, 0.075, 0.105],
  [0.13, 0.076, 0.104],
  [0.25, 0.069, 0.09],
  [0.33, 0.062, 0.077],
  [0.4, 0.052, 0.058],
  [0.45, 0.038, 0.038],
  [0.475, 0.018, 0.018],
];
function shapes() {
  const paint = (c: string) => new T.Color(c);
  const side = paint(p.huchen),
    back = paint(p.huchenBack),
    fin = paint(p.huchenFin),
    white = paint(p.white),
    dark = paint(p.dark);
  // Rings laid closer together, so that it bends softly.
  const fine = BODY.flatMap(([y, w, h], i) => {
    const next = BODY[i + 1];
    return next ? [[y, w, h], [(y + next[0]) / 2, (w + next[1]) / 2, (h + next[2]) / 2]] : [[y, w, h]];
  });
  const trunk = skin(
    fine.map(([y, w, h]) => [y, 0, 0, w, h]),
    (y, _x, down) => {
      const up = -down,
        // Small dark spots over the back, and its cheeks a little rosy.
        spot = up > 0.15 && up < 0.95 && Math.sin(y * 97) * Math.sin(up * 17 + y * 31) > 0.42;
      const tone = up > 0.5 ? back : up > -0.2 ? mix(side, back, (up + 0.2) * 0.8) : white;
      return spot && y < 0.36 ? dark : y < -0.38 ? mix(tone, fin, 0.6) : tone;
    },
  );
  trunk.rotateX(Math.PI / 2);
  // A wide mouth that seems to smile, and round eyes.
  const face: T.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    face.push(
      blob(white, [s * 0.047, 0.024, 0.385], [0.012, 0.019, 0.019]),
      blob(dark, [s * 0.055, 0.025, 0.388], [0.008, 0.013, 0.013]),
      blob(white, [s * 0.061, 0.031, 0.392], [0.003, 0.004, 0.004]),
    );
    for (let i = 0; i < 6; i++) {
      const v = i / 5;
      face.push(
        blob(dark, [s * (0.026 + 0.03 * v), -0.012 + 0.016 * v * v, 0.468 - 0.1 * v], [0.006, 0.003, 0.013]),
      );
    }
  }
  const at: number[] = [],
    tint: number[] = [];
  const blade = (points: number[][]) => {
    // A fan, both sides drawn.
    for (let i = 1; i + 1 < points.length; i++)
      for (const q of [points[0], points[i], points[i + 1]]) {
        at.push(...q);
        const c = q === points[0] ? mix(fin, back, 0.35) : fin;
        tint.push(c.r, c.g, c.b);
      }
  };
  blade([[0, 0.08, 0.06], [0, 0.17, 0.0], [0, 0.155, -0.08], [0, 0.08, -0.09]]);
  blade([[0, 0.045, -0.27], [0, 0.085, -0.33], [0, 0.04, -0.325]]);
  blade([[0, -0.06, -0.2], [0, -0.135, -0.3], [0, -0.1, -0.33], [0, -0.045, -0.29]]);
  blade([[0, 0, -0.41], [0, 0.15, -0.56], [0, 0.03, -0.53], [0, -0.03, -0.53], [0, -0.15, -0.56]]);
  for (const s of [-1, 1]) {
    blade([[s * 0.06, -0.04, 0.28], [s * 0.17, -0.1, 0.18], [s * 0.14, -0.1, 0.13], [s * 0.06, -0.05, 0.21]]);
    blade([[s * 0.04, -0.08, 0], [s * 0.1, -0.14, -0.08], [s * 0.04, -0.08, -0.06]]);
  }
  const fins = new T.BufferGeometry();
  fins.setAttribute("position", new T.Float32BufferAttribute(at, 3));
  fins.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
  fins.computeVertexNormals();
  const whole = join([trunk, join(face)].map((g) => g.toNonIndexed()));
  const g = join([whole, fins]);
  g.scale(LORD.long, LORD.long, LORD.long);
  return g;
}

/** The outline of a fish from above, nose to +z, one metre long. */
function shadowShape() {
  const at: number[] = [],
    index: number[] = [];
  const half = (z: number) => {
    if (z < -0.4) return 0.02 + (-0.4 - z) * 0.75;
    const i = Math.max(1, BODY.findIndex((b) => b[0] >= z)),
      [a, b] = [BODY[i - 1], BODY[i]];
    return (a[1] + ((b[1] - a[1]) * (z - a[0])) / (b[0] - a[0])) * 1.75;
  };
  const ROWS = 40;
  for (let i = 0; i <= ROWS; i++) {
    const z = -0.55 + (1.02 * i) / ROWS,
      w = half(z);
    at.push(-w, 0, z, w, 0, z);
    if (i) index.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i - 1, 2 * i, 2 * i + 1);
  }
  // The fins at its breast.
  for (const s of [-1, 1]) {
    const n = at.length / 3;
    at.push(s * 0.1, 0, 0.29, s * 0.32, 0, 0.12, s * 0.12, 0, 0.16);
    index.push(n, n + 1, n + 2);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  g.scale(LORD.long, 1, LORD.long);
  return g;
}

const DROPS = 90;
const SHARDS = 26;
/** Seconds the water stays thrown up, and from where on the cracks show (m). */
const SPLASH = 1.7;
const WARN = 78;

export function lordScenery(scene: T.Scene, r: Descent, lords: readonly Lord[], materials: T.Material[]) {
  const hide = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide }),
    water = new T.MeshBasicMaterial({ color: p.white, transparent: true, opacity: 0.88, depthWrite: false }),
    ice = new T.MeshLambertMaterial({ color: p.haze, flatShading: true });
  materials.push(hide, water, ice);
  const rest = shapes(),
    flat = shadowShape(),
    still = rest.getAttribute("position").array.slice(),
    level = flat.getAttribute("position").array.slice();
  const all = lords.map((l) => {
    const body = new T.Mesh(rest.clone(), hide),
      dusk = new T.MeshBasicMaterial({
        color: p.pit,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
      shadow = new T.Mesh(flat.clone(), dusk);
    materials.push(dusk);
    body.rotation.order = shadow.rotation.order = "YXZ";
    body.frustumCulled = shadow.frustumCulled = false;
    // One hole each, for both open at their own time.
    const holes = [l.out, l.in].map((at, i) => {
      const g = new T.Group(),
        from = i ? breachTime(l) : 0;
      const step = holeScenery(
        g,
        r,
        [{ ...at, r: LORD.hole }],
        materials,
        () => {
          const t = r.sinceLeap(l);
          return t === null ? 0 : smooth((t - from + 0.05) / 0.12);
        },
        false,
      );
      scene.add(g);
      return { g, step };
    });
    scene.add(body, shadow);
    return { l, body, shadow, dusk, holes };
  });
  const drops = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), water, 2 * DROPS),
    shards = new T.InstancedMesh(new T.BoxGeometry(1, 0.16, 0.8), ice, 2 * SHARDS);
  drops.frustumCulled = shards.frustumCulled = false;
  scene.add(drops, shards);
  const o = new T.Object3D();
  return () => {
    const low = r.options.lowMotion;
    let wet = 0,
      broken = 0;
    const burst = (at: { x: number; z: number }, age: number, size: number, ices: boolean) => {
      if (age < 0 || age > SPLASH || wet + DROPS > 2 * DROPS) return;
      const y = r.ground(at.x, at.z);
      for (let k = 0; k < DROPS; k++) {
        const a = k * 2.4,
          out = (1.4 + 1.3 * Math.sin(k * 5.1) ** 2) * size,
          up = (4.2 + 4.6 * Math.sin(k * 3.7) ** 2) * size,
          h = up * age - 4.9 * age * age;
        o.position.set(at.x + Math.cos(a) * out * (0.7 + age * 1.5), y + Math.max(0, h), at.z + Math.sin(a) * out * (0.7 + age * 1.5));
        o.rotation.set(0, 0, 0);
        o.scale.setScalar(h > 0 && !(low && k % 3) ? (0.1 + 0.12 * Math.sin(k * 1.9) ** 2) * (1.15 - age / SPLASH) : 0);
        o.updateMatrix();
        drops.setMatrixAt(wet++, o.matrix);
      }
      if (!ices) return;
      // Slabs of ice that fly, come down and lie there until they fade.
      for (let k = 0; k < SHARDS; k++) {
        const a = k * 2.4 + 0.7,
          out = 2.2 + 2 * Math.sin(k * 7.7) ** 2,
          up = 3 + 3.6 * Math.sin(k * 2.3) ** 2,
          t = Math.min(age, up / 4.9),
          turn = 5 * Math.sin(k * 4.1) * t;
        const x = at.x + Math.cos(a) * (LORD.hole * 0.6 + out * t * 1.4),
          z = at.z + Math.sin(a) * (LORD.hole * 0.6 + out * t * 1.4);
        o.position.set(x, r.ground(x, z) + 0.08 + Math.max(0, up * t - 4.9 * t * t), z);
        o.rotation.set(turn, k, turn * 0.7);
        o.scale.setScalar((0.4 + 0.75 * Math.sin(k * 3.3) ** 2) * (1 - smooth((age - 1.3) / 0.4)));
        o.updateMatrix();
        shards.setMatrixAt(broken++, o.matrix);
      }
    };
    for (const { l, body, shadow, dusk, holes } of all) {
      const near = !r.calm && l.out.z > r.z - 25 && l.from < r.z + 5,
        t = r.sinceLeap(l),
        long = breachTime(l),
        gone = t === null ? -1 : t - long;
      for (const { g, step } of holes) {
        g.visible = near && l.out.z < r.z + WARN;
        if (g.visible) step();
      }
      const at = near ? breachAt(l, t) : null;
      body.visible = at !== null;
      shadow.visible = false;
      if (!near) continue;
      if (t !== null) {
        burst(l.out, t, 1, true);
        burst(l.in, gone, 1.15, true);
      }
      if (at) {
        const flat = Math.hypot(at.to.x, at.to.z);
        body.position.set(at.x, r.ground(at.x, at.z) + at.up, at.z);
        body.rotation.set(-Math.atan2(at.to.up, flat), Math.atan2(at.to.x, at.to.z), 0.25 * Math.sin(at.u * Math.PI));
        // It bends along its way through the air, and beats its tail.
        const set = body.geometry.getAttribute("position") as T.BufferAttribute,
          arch = 0.035 + 0.03 * Math.sin(at.u * Math.PI),
          beat = low ? 0 : 0.55;
        for (let i = 0; i < set.count; i++) {
          const z = still[3 * i + 2],
            tail = Math.max(0, 1.6 - z) / 6.4;
          set.setXYZ(
            i,
            still[3 * i] + beat * tail * tail * Math.sin(z * 0.75 + t! * 11),
            still[3 * i + 1] - arch * z * z,
            z,
          );
        }
        set.needsUpdate = true;
      }
      // Under the ice: before the leap, and away from the hole after it.
      const before = t === null ? shadowAt(l, r.z) : null,
        away = gone > 0.15 && gone < 2.6;
      if (!before && !away) continue;
      const leap = Math.atan2(l.in.x - l.out.x, l.in.z - l.out.z),
        s = before ?? {
          x: l.in.x + Math.sin(leap) * gone * 5,
          z: l.in.z + Math.cos(leap) * gone * 5,
          heading: leap,
          near: 1 - smooth(gone / 2.6),
        };
      const across = (r.ground(s.x + 2, s.z) - r.ground(s.x - 2, s.z)) / 4,
        down = (r.ground(s.x, s.z + 4) - r.ground(s.x, s.z - 4)) / 8;
      // Laid on the ice: turned first, then tilted with it.
      shadow.position.set(s.x, r.ground(s.x, s.z) + 0.05, s.z);
      shadow.quaternion
        .setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(-across, 1, -down).normalize())
        .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), s.heading));
      shadow.scale.setScalar(0.9 + 0.4 * s.near);
      dusk.opacity = 0.7 * s.near;
      shadow.visible = true;
      const set = shadow.geometry.getAttribute("position") as T.BufferAttribute;
      for (let i = 0; i < set.count; i++) {
        const z = level[3 * i + 2],
          tail = Math.max(0, 2.4 - z) / 7;
        set.setX(i, level[3 * i] + (low ? 0 : 0.45) * tail * tail * Math.sin(z * 0.7 + r.time * 5));
      }
      set.needsUpdate = true;
    }
    drops.count = wet;
    shards.count = broken;
    drops.instanceMatrix.needsUpdate = shards.instanceMatrix.needsUpdate = true;
  };
}
