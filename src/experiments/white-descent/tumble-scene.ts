import * as T from "three";
import { rollerAt, slideFront, slideShare, type Roller, type Slide } from "./comers";
import type { Descent } from "./engine";
import { alpine as p } from "./palette";
import { smooth } from "./traps";

// The snow that comes down from the side (comers.ts): great snowballs and
// avalanches. Before a ball moves, its furrow already shows the way it will
// take, and the ball itself lies in sight at the upper end.
const dims = { clear: 1, snowfall: 0.92, dusk: 0.72, night: 0.42 };
const PUFFS = 420;
const LUMPS = 130;

/** A lumpy ball with twigs in it, so that one can see it turn. */
export function ballShape() {
  const g = new T.IcosahedronGeometry(1, 3);
  g.deleteAttribute("uv");
  const at = g.getAttribute("position"),
    tint = new Float32Array(at.count * 3),
    white = new T.Color(p.white),
    blue = new T.Color(p.sky),
    bark = new T.Color(p.bough),
    needle = new T.Color(p.pine),
    c = new T.Color(),
    v = new T.Vector3();
  const twigs = Array.from({ length: 13 }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / 13,
      a = i * 2.4;
    return new T.Vector3(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
  });
  const middle = new T.Vector3();
  for (let i = 0; i < at.count; i += 3) {
    middle.set(0, 0, 0);
    for (let k = 0; k < 3; k++) middle.add(v.fromBufferAttribute(at, i + k));
    middle.normalize();
    const n = Math.sin(middle.x * 7 + middle.y * 3) * Math.cos(middle.z * 6 - middle.y * 5);
    c.copy(white).lerp(blue, 0.3 + 0.35 * n);
    const twig = twigs.findIndex((t) => t.dot(middle) > 0.988);
    if (twig >= 0) c.copy(twig % 3 ? needle : bark);
    for (let k = 0; k < 3; k++) {
      v.fromBufferAttribute(at, i + k);
      const bump = 1 + 0.05 * Math.sin(v.x * 9 + v.y * 4) * Math.cos(v.z * 8);
      at.setXYZ(i + k, v.x * bump, v.y * bump, v.z * bump);
      tint.set([c.r, c.g, c.b], (i + k) * 3);
    }
  }
  g.setAttribute("color", new T.BufferAttribute(tint, 3));
  g.computeVertexNormals();
  return g;
}

export function tumbleScenery(
  scene: T.Scene,
  r: Descent,
  balls: readonly Roller[],
  slides: readonly Slide[],
  materials: T.Material[],
) {
  const dim = dims[r.course.weather ?? "clear"];
  const snow = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    lumpy = new T.MeshLambertMaterial({ color: p.white, flatShading: true }),
    powder = new T.MeshLambertMaterial({ color: p.white, emissive: p.sky, emissiveIntensity: 0.28 * dim, flatShading: true }),
    dark = new T.MeshBasicMaterial({
      color: p.ink,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
  materials.push(snow, lumpy, powder, dark);
  const many = (g: T.BufferGeometry, m: T.Material, n: number) => {
    const all = new T.InstancedMesh(g, m, n);
    all.frustumCulled = false;
    scene.add(all);
    return all;
  };
  furrows();
  const chunk = new T.IcosahedronGeometry(1, 0),
    round = new T.CircleGeometry(1, 28);
  round.rotateX(-Math.PI / 2);
  const ball = many(ballShape(), snow, Math.max(1, balls.length)),
    shade = many(round, dark, Math.max(1, balls.length)),
    puffs = many(new T.IcosahedronGeometry(1, 1), powder, PUFFS),
    lumps = slides.map(() => many(chunk, lumpy, LUMPS));
  const o = new T.Object3D(),
    axis = new T.Vector3(),
    gone = new T.Matrix4().makeScale(0, 0, 0);
  let used = 0;
  const puff = (x: number, y: number, z: number, size: number, turn = 0) => {
    if (used >= PUFFS || size <= 0.02) return;
    o.position.set(x, y, z);
    o.rotation.set(turn, turn * 1.7, 0);
    o.scale.setScalar(size);
    o.updateMatrix();
    puffs.setMatrixAt(used++, o.matrix);
  };

  // The way of each ball, drawn on the snow from the first: a blue furrow
  // between two banks, wide as the ball.
  function furrows() {
    const at: number[] = [],
      tint: number[] = [];
    const deep = new T.Color(p.shadow).lerp(new T.Color(p.cerulean), 0.35).multiplyScalar(dim),
      bank = new T.Color(p.white).multiplyScalar(dim);
    for (const b of balls) {
      const long = Math.hypot(b.to.x - b.from.x, b.to.z - b.from.z),
        nx = (b.to.x - b.from.x) / long,
        nz = (b.to.z - b.from.z) / long,
        n = Math.ceil(long / 2);
      const spot = (i: number, across: number) => {
        const s = (long * i) / n,
          x = b.from.x + nx * s - nz * across,
          z = b.from.z + nz * s + nx * across;
        return [x, r.rim(x, z) + 0.13, z];
      };
      const w = b.r * 0.5;
      for (let i = 0; i < n; i++) {
        // Not over the edge of a gorge.
        if (r.overDrop(spot(i + 1, 0)[0], spot(i + 1, 0)[2] + w)) break;
        for (const [a, c, colour] of [
          [-w - 0.45, -w, bank],
          [-w, 0, deep],
          [0, w, deep],
          [w, w + 0.45, bank],
        ] as const) {
          const [q1, q2, q3, q4] = [spot(i, a), spot(i, c), spot(i + 1, a), spot(i + 1, c)];
          at.push(...q1, ...q2, ...q3, ...q2, ...q4, ...q3);
          for (let k = 0; k < 6; k++) tint.push(colour.r, colour.g, colour.b);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(at, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
    const m = new T.MeshBasicMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    materials.push(m);
    scene.add(new T.Mesh(g, m));
  }

  function roll(b: Roller, i: number, low: boolean) {
    const come = r.come(b),
      here = rollerAt(b, come),
      far = b.from.z > r.z + 330 || b.to.z < r.z - 60;
    const over = come !== null && here.u >= 1,
      // Seconds since its end, at a skier's usual pace.
      after = over ? (come - b.by) / 24 : 0;
    const dx = b.to.x - b.from.x,
      dz = b.to.z - b.from.z,
      long = Math.hypot(dx, dz);
    if (far || (over && (b.end === "burst" || after > 1.8))) {
      ball.setMatrixAt(i, gone);
      shade.setMatrixAt(i, gone);
    } else {
      // Off the edge it falls, and goes on turning.
      const fall = over ? 4.9 * after * after : 0,
        pace = long / ((b.by - b.at) / 24),
        way = here.way + after * pace,
        x = b.from.x + (dx / long) * way,
        z = b.from.z + (dz / long) * way,
        // A tremble before it goes.
        y = r.rim(x, z) + b.r * 0.94 - fall,
        shake = come === null && !low && b.at - r.z < 25 ? 0.03 * Math.sin(r.time * 40) : 0;
      o.position.set(x + shake, y, z);
      o.quaternion.setFromAxisAngle(axis.set(dz / long, 0, -dx / long), way / b.r);
      o.scale.setScalar(b.r);
      o.updateMatrix();
      ball.setMatrixAt(i, o.matrix);
      const tip = (r.rim(x, z - 1) - r.rim(x, z + 1)) / 2,
        side = (r.rim(x + 1, z) - r.rim(x - 1, z)) / 2;
      o.position.set(x, r.rim(x, z) + 0.1, z);
      o.rotation.set(Math.atan(tip), 0, Math.atan(side));
      o.scale.set(b.r * 1.15, 1, b.r * 1.15);
      o.updateMatrix();
      shade.setMatrixAt(i, over ? gone : o.matrix);
      // Powder flies up behind it, most of all as it breaks away.
      if (come !== null && !over && !low)
        for (let k = 0; k < 16; k++) {
          const u = (r.time * 1.3 + k * 0.618) % 1,
            back = here.way - u * (6 + b.r) - b.r * 0.4;
          if (back < 0) continue;
          const px = b.from.x + (dx / long) * back + Math.sin(k * 5.1) * b.r * 0.9,
            pz = b.from.z + (dz / long) * back + Math.cos(k * 3.7) * b.r * 0.9;
          puff(px, r.rim(px, pz) + 0.3 + u * (1 - u) * (2.5 + b.r), pz, (1 - u) * (0.25 + b.r * 0.16), k);
        }
    }
    // Where it ends: it bursts against the ridge, or down in the gorge.
    const burst = b.end === "burst" ? after : after - 1.3;
    if (over && !far && burst >= 0 && burst < 1.4 && !low) {
      const deep = b.end === "fall" ? 9 : 0,
        ex = b.to.x + (b.end === "fall" ? (dx / long) * 14 : 0),
        ez = b.to.z + (b.end === "fall" ? 8 : 0),
        ey = r.rim(ex, ez) - deep;
      for (let k = 0; k < 44; k++) {
        const a = k * 2.4,
          out = (3 + (k % 7)) * (b.end === "fall" ? 1.5 : 1),
          up = (4 + ((k * 5) % 9)) * (b.end === "fall" ? 2 : 1);
        puff(
          ex + Math.cos(a) * out * burst,
          Math.max(ey - 1, ey + b.r * 0.6 + up * burst - 4.9 * burst * burst),
          ez + Math.sin(a) * out * burst * 0.8,
          (0.25 + 0.22 * b.r * (0.5 + (k % 4) * 0.2)) * (1 - burst / 1.4),
          k + burst * 3,
        );
      }
    }
  }

  function pour(s: Slide, i: number, low: boolean) {
    const mesh = lumps[i],
      share = slideShare(s, r.come(s)),
      far = s.z > r.z + 330 || s.z < r.z - 60;
    mesh.visible = !far;
    if (far) return;
    const span = Math.abs(s.start - s.x);
    // The snow that has come so far: lumps all the way from where it began.
    // Before it goes they lie there as a slab ready to break off.
    for (let k = 0; k < LUMPS; k++) {
      const f = (k * 0.618034) % 1,
        a = (k * 0.7548777) % 1,
        z = s.z + (2 * a - 1) * s.half * 0.96,
        end = slideFront(s, Math.max(share, 0.12), z),
        x = end + (s.start - end) * f,
        big = (0.55 + ((k * 7) % 5) * 0.2) * (share ? 1 : 0.8),
        stir = share > 0 && share < 1 && !low ? Math.sin(r.time * 9 + k) : 0;
      o.position.set(x, r.rim(x, z) + big * 0.3 + Math.max(0, stir) * 0.6, z);
      o.rotation.set(k + share * span * 0.4, k * 2, 0);
      o.scale.set(big * 1.25, big * 0.85, big * 1.1);
      o.updateMatrix();
      mesh.setMatrixAt(k, o.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    // The cloud that runs ahead of it, and thins once it lies still.
    const come = r.come(s);
    if (come === null || low) return;
    const rest = 1 - smooth((come - s.by) / 45),
      grown = smooth(share * 6) * rest;
    if (!grown) return;
    for (let k = 0; k < 74; k++) {
      const z = s.z + (((k * 0.618034) % 1) * 2 - 1) * s.half * 1.02,
        lag = ((k * 0.7548777) % 1) ** 1.6 * Math.min(22, span * share),
        x = slideFront(s, share, z) + s.side * lag,
        churn = 0.5 + 0.5 * Math.sin(r.time * 4.2 + k * 1.9);
      puff(x, r.rim(x, z) + 0.7 + churn * 1.3 + lag * 0.09, z, (0.9 + ((k * 3) % 5) * 0.36 + churn * 0.4) * grown, k + r.time * 0.8);
    }
  }
  return () => {
    const low = r.options.lowMotion;
    used = 0;
    balls.forEach((b, i) => roll(b, i, low));
    slides.forEach((s, i) => pour(s, i, low));
    puffs.count = used;
    for (const m of [ball, shade, puffs]) m.instanceMatrix.needsUpdate = true;
  };
}
