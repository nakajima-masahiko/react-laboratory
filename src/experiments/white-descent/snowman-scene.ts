import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { blob, skin } from "./body-shapes";
import type { Descent } from "./engine";
import { alpine as p } from "./palette";
import type { Snowman } from "./traps";

// The snowmen of a course, drawn as three balls each: whole, they turn their
// heads after the skier; run into, the balls come apart and stay where they
// roll to.
const BALLS = [0.62, 1.42, 1.98];
const CHIPS = 14;

export function snowmanShapes() {
  const snow = new T.Color(p.white),
    shade = new T.Color(p.sky),
    dark = new T.Color(p.dark),
    red = new T.Color(p.coral),
    wood = new T.Color(p.rope);
  const ball = (r: number) =>
    skin(
      [-0.98, -0.8, -0.45, 0, 0.45, 0.8, 0.98].map((v) => {
        const w = r * Math.sqrt(1 - v * v);
        return [v * r, 0, 0, w, w];
      }),
      // Blue below, or white would be lost on white.
      (y) => snow.clone().lerp(shade, Math.max(0, 0.35 - (y / r) * 0.6)),
    );
  const join = (parts: T.BufferGeometry[]) => {
    const g = mergeGeometries(parts, false)!;
    parts.forEach((o) => o.dispose());
    return g;
  };
  const drum = (from: number, to: number, r: number, c: T.Color) =>
    skin([[from, 0, 0, r, r], [to, 0, 0, r * 0.94, r * 0.94]], () => c);
  const arm = (side: number) => {
    const g = skin([[0, 0, 0, 0.035, 0.035], [0.85, 0, 0, 0.022, 0.022]], () => wood);
    g.rotateZ(-side * 1.05);
    g.translate(side * 0.48, 0.12, 0);
    return g;
  };
  const carrot = skin([[0, 0, 0, 0.07, 0.07], [0.36, 0, 0, 0.012, 0.012]], () => red);
  carrot.rotateX(-Math.PI / 2);
  carrot.translate(0, 0, -0.36);
  // Faces look up the hill (-z), at whoever is coming.
  return [
    ball(0.84),
    join([
      ball(0.62),
      arm(-1),
      arm(1),
      ...[0.16, -0.08].map((y) => blob(dark, [0, y, -0.6], [0.055, 0.055, 0.04])),
      drum(0.36, 0.56, 0.47, red),
      blob(red, [0.24, 0.2, -0.52], [0.1, 0.26, 0.05], 0.15),
    ]),
    join([
      ball(0.45),
      carrot,
      ...[-1, 1].map((side) => blob(dark, [side * 0.16, 0.12, -0.4], [0.055, 0.065, 0.04])),
      ...[-2, -1, 0, 1, 2].map((i) =>
        blob(dark, [i * 0.075, -0.17 + 0.018 * i * i, -0.4 + 0.012 * i * i], [0.026, 0.026, 0.026]),
      ),
      drum(0.33, 0.38, 0.5, dark),
      drum(0.38, 0.74, 0.32, dark),
      drum(0.39, 0.47, 0.335, red),
    ]),
  ];
}

export function snowmanScenery(scene: T.Scene, r: Descent, snowmen: readonly Snowman[], materials: T.Material[]) {
  const m = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    powder = new T.MeshLambertMaterial({ color: p.white });
  materials.push(m, powder);
  const balls = snowmanShapes().map((g) => {
    const all = new T.InstancedMesh(g, m, snowmen.length);
    all.frustumCulled = false;
    scene.add(all);
    return all;
  });
  const chips = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), powder, CHIPS * 4);
  chips.frustumCulled = false;
  scene.add(chips);
  const o = new T.Object3D();
  const feet = snowmen.map((s) => r.ground(s.x, s.z));
  const whole = (i: number, look: number, sway: number) => {
    const s = snowmen[i];
    BALLS.forEach((y, k) => {
      o.position.set(s.x + sway * y * 0.3, feet[i] + y * s.s, s.z);
      o.rotation.set(0, k === 2 ? look : 0, -sway * 0.3);
      o.scale.setScalar(s.s);
      o.updateMatrix();
      balls[k].setMatrixAt(i, o.matrix);
    });
  };
  const apart = (i: number, since: number) => {
    const s = snowmen[i];
    BALLS.forEach((y, k) => {
      // Thrown down the hill, the head farthest, until each comes to rest.
      const side = Math.sin(i * 7.1 + k * 2.6),
        vz = (4 + k * 2.4) * (0.8 + 0.3 * Math.sin(i * 3.3 + k)),
        vx = side * (1.6 + k),
        up = 1.6 + k * 1.3,
        rest = 1.1 + k * 0.25,
        t = Math.min(since, rest),
        way = t - (t * t) / (2.6 * rest);
      const x = s.x + vx * way,
        z = s.z + vz * way,
        low = r.ground(x, z) + [0.45, 0.4, 0.36][k] * s.s,
        flown = feet[i] + y * s.s + up * t - 4.9 * t * t + (r.ground(x, z) - feet[i]) * 0.5;
      o.position.set(x, Math.max(low, flown), z);
      o.rotation.set(way * 2.2, 0, side * way * 0.8);
      o.scale.setScalar(s.s);
      o.updateMatrix();
      balls[k].setMatrixAt(i, o.matrix);
    });
  };
  // What was drawn last, so that nothing far away or at rest is drawn anew.
  const seen: ("whole" | "rest" | "moving")[] = snowmen.map(() => "moving");
  snowmen.forEach((_, i) => whole(i, 0, 0));
  return () => {
    const low = r.options.lowMotion;
    let fresh = false,
      puffs = 0;
    snowmen.forEach((s, i) => {
      const since = r.since(s),
        near = s.z > r.z - 20 && s.z < r.z + 90;
      if (since !== null) {
        if (seen[i] === "rest" && since > 2) return;
        seen[i] = since > 2 ? "rest" : "moving";
        apart(i, low ? 2 : since);
        fresh = true;
        if (since < 0.8 && puffs < 4 && !low) {
          for (let k = 0; k < CHIPS; k++) {
            const a = k * 2.4,
              out = 1.4 + Math.sin(k * 5.3);
            const h = (2.6 + 1.6 * Math.sin(k * 3.1)) * since - 4.9 * since * since + s.s;
            o.position.set(s.x + Math.cos(a) * out * since * 2, feet[i] + h, s.z + (3 + Math.sin(a) * out) * since * 2);
            o.rotation.set(0, 0, 0);
            o.scale.setScalar(0.16 * s.s * (1 - since / 0.8));
            o.updateMatrix();
            chips.setMatrixAt(puffs * CHIPS + k, o.matrix);
          }
          puffs++;
        }
        return;
      }
      if (!near && seen[i] === "whole") return;
      seen[i] = near ? "moving" : "whole";
      const look = near ? Math.max(-0.9, Math.min(0.9, Math.atan2(s.x - r.x, Math.max(3, s.z - r.z)))) : 0;
      whole(i, look, near && !low ? 0.12 * Math.sin(r.time * 2 + i * 1.9) : 0);
      fresh = true;
    });
    if (fresh) for (const b of balls) b.instanceMatrix.needsUpdate = true;
    chips.count = puffs * CHIPS;
    chips.instanceMatrix.needsUpdate = true;
  };
}
