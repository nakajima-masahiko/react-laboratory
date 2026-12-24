import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Descent } from "./engine";
import { alpine as p } from "./palette";
import type { Bridge } from "./traps";

// The rope bridges of a course (Course.bridges). The planks lie on the very
// surface the skier stands on, and are left out where the course has a crack.
const PLANK = 0.62;
const TOWER = 7.6;

export function bridgeScenery(scene: T.Scene, r: Descent, bridges: readonly Bridge[], materials: T.Material[]) {
  const wood = new T.MeshLambertMaterial({ color: p.white, flatShading: true }),
    rope = new T.MeshLambertMaterial({ color: p.rope, flatShading: true }),
    post = new T.MeshLambertMaterial({ color: p.plank, flatShading: true }),
    flag = new T.MeshLambertMaterial({ color: p.coral, side: T.DoubleSide }),
    cap = new T.MeshLambertMaterial({ color: p.white, flatShading: true });
  materials.push(wood, rope, post, flag, cap);
  const box = new T.BoxGeometry(1, 1, 1),
    o = new T.Object3D();
  const cuts = r.course.cracks;
  const steps = bridges.map((b) => {
    const parts = new Map<T.Material, T.BufferGeometry[]>();
    const add = (m: T.Material, g: T.BufferGeometry) => parts.set(m, [...(parts.get(m) ?? []), g]);
    const block = (m: T.Material, x: number, y: number, z: number, w: number, h: number, d: number) =>
      add(m, box.clone().scale(w, h, d).translate(x, y, z));
    // A length of rope from a to b.
    const up = new T.Vector3(0, 1, 0);
    const tie = (a: T.Vector3, to: T.Vector3, thick: number) => {
      const way = to.clone().sub(a);
      const g = new T.CylinderGeometry(thick, thick, way.length(), 5, 1, true);
      g.translate(0, way.length() / 2, 0);
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, way.normalize()));
      g.translate(a.x, a.y, a.z);
      add(rope, g);
    };
    const deck = (z: number) => r.ground(b.x, z);
    const long = b.end - b.start,
      mid = (b.start + b.end) / 2;
    for (const side of [-1, 1]) {
      const x = b.x + side * (b.half + 0.45);
      for (const z of [b.start - 0.4, b.end + 0.4]) {
        const y = deck(z);
        block(post, x, y + TOWER / 2 - 1.5, z, 0.5, TOWER + 3, 0.5);
        block(cap, x, y + TOWER + 0.12, z, 0.7, 0.28, 0.7);
      }
      // The main rope hangs from tower to tower, low over the middle.
      const main = (z: number) => {
        const u = (z - mid) / (long / 2),
          tops = deck(b.start) + (deck(b.end) - deck(b.start)) * ((z - b.start) / long) + TOWER - 0.3;
        return Math.max(deck(z) + 1.7, tops - (1 - u * u) * (TOWER - 2.6));
      };
      const n = Math.round(long / 3.5);
      const at = (i: number) => b.start + (long * i) / n;
      for (let i = 0; i < n; i++) {
        const [z, on] = [at(i), at(i + 1)];
        tie(new T.Vector3(x, main(z), z), new T.Vector3(x, main(on), on), 0.085);
        tie(new T.Vector3(x, deck(z) + 0.95, z), new T.Vector3(x, deck(on) + 0.95, on), 0.05);
        tie(new T.Vector3(x, deck(z) - 0.08, z), new T.Vector3(x, deck(on) - 0.08, on), 0.08);
        if (i) tie(new T.Vector3(x, deck(z) - 0.1, z), new T.Vector3(x, main(z), z), 0.035);
        // Bunting along the hand rope.
        const g = new T.BufferGeometry(),
          c = (z + on) / 2,
          y = deck(c) + 0.93;
        g.setAttribute("position", new T.Float32BufferAttribute([x, y, c - 0.4, x, y, c + 0.4, x, y - 0.6, c], 3));
        g.computeVertexNormals();
        add(flag, g);
      }
    }
    for (const z of [b.start - 0.4, b.end + 0.4]) {
      block(post, b.x, deck(z) + TOWER - 0.6, z, 2 * b.half + 1.6, 0.4, 0.4);
      block(cap, b.x, deck(z) + TOWER - 0.3, z, 2 * b.half + 1.7, 0.2, 0.55);
    }
    const group = new T.Group();
    for (const [m, list] of parts) {
      group.add(new T.Mesh(mergeGeometries(list, false)!, m));
      list.forEach((g) => g.dispose());
    }
    const zs: number[] = [];
    for (let z = b.start - 0.3; z <= b.end + 0.4; z += PLANK)
      if (!cuts.some((c) => z > c.start && z < c.end)) zs.push(z);
    const planks = new T.InstancedMesh(box, wood, zs.length);
    planks.frustumCulled = false;
    const bare = new T.Color(p.plank),
      frost = new T.Color(p.snow),
      c = new T.Color();
    const lay = (bob: (z: number) => number) => {
      zs.forEach((z, i) => {
        const n = Math.sin(i * 12.9);
        o.position.set(b.x + n * 0.12, deck(z) - 0.05 + bob(z), z);
        o.rotation.set(Math.atan(deck(z - 0.5) - deck(z + 0.5)), n * 0.012, 0);
        o.scale.set(2 * b.half + 0.5 + 0.3 * Math.sin(i * 7.7), 0.12, PLANK - 0.1);
        o.updateMatrix();
        planks.setMatrixAt(i, o.matrix);
      });
      planks.instanceMatrix.needsUpdate = true;
    };
    zs.forEach((_, i) => planks.setColorAt(i, c.copy(bare).lerp(frost, 0.22 + 0.2 * Math.sin(i * 4.7))));
    lay(() => 0);
    group.add(planks);
    scene.add(group);
    let still = true;
    return () => {
      group.visible = r.z < b.end + 40 && r.z > b.start - 420;
      const on = r.z > b.start - 2 && r.z < b.end + 6 && r.grounded && !r.options.lowMotion;
      if (!on) {
        if (!still) lay(() => 0);
        still = true;
        return;
      }
      still = false;
      // A wave runs along the planks; under the skis they stay where they are.
      const strong = 0.09 * Math.min(1, r.speed / 12);
      lay((z) => {
        const d = z - r.z;
        return strong * Math.sin(d * 0.9 - r.time * 10) * Math.exp(-Math.abs(d) / 14) * (1 - Math.exp(-((d / 2.5) ** 2)));
      });
    };
  });
  return () => steps.forEach((step) => step());
}
