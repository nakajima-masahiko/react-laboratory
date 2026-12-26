import * as T from "three";
import { RING, type Bell } from "./bells";
import type { Descent } from "./engine";
import { alpine as p } from "./palette";

// The bells of bells.ts: each on a bough that a birch holds out over the way,
// swinging after it was rung, with a ring of light that spreads from it. The
// next one to ring shines.
const UP = 4;
const dims = { clear: 1, snowfall: 0.92, dusk: 0.8, night: 0.62 };

export function bellScenery(scene: T.Scene, r: Descent, bells: readonly Bell[], materials: T.Material[]) {
  const dim = dims[r.course.weather ?? "clear"];
  const wood = new T.MeshLambertMaterial({ color: p.bough }),
    frost = new T.MeshLambertMaterial({ color: p.white }),
    ribbon = new T.MeshLambertMaterial({ color: p.coral, side: T.DoubleSide }),
    bronze = new T.MeshLambertMaterial({ color: p.white, emissive: p.amber, emissiveIntensity: 0.3 * dim, side: T.DoubleSide }),
    light = new T.MeshBasicMaterial({ color: p.gold, transparent: true, opacity: 0.75, depthWrite: false, side: T.DoubleSide });
  materials.push(wood, frost, ribbon, bronze, light);
  const box = new T.BoxGeometry(1, 1, 1);
  const outline = [
    [0, 0.62], [0.13, 0.6], [0.23, 0.5], [0.28, 0.25], [0.34, 0.02], [0.47, -0.16], [0.5, -0.24], [0.42, -0.22],
  ].map(([x, y]) => new T.Vector2(x, y));
  const many = (g: T.BufferGeometry, m: T.Material, n = bells.length) => {
    const o = new T.InstancedMesh(g, m, n);
    o.frustumCulled = false;
    scene.add(o);
    return o;
  };
  const still = new T.Object3D();
  const put = (o: T.InstancedMesh, i: number) => {
    still.updateMatrix();
    o.setMatrixAt(i, still.matrix);
  };
  // The bough from the trunk to the bell, the snow on it, the cord.
  const arms = many(box, wood, bells.length * 2),
    snow = many(box, frost),
    ribbons = many(box, ribbon);
  const cup = many(new T.LatheGeometry(outline, 14), bronze),
    clapper = many(new T.IcosahedronGeometry(0.11, 1), wood),
    rings = many(new T.RingGeometry(0.93, 1, 40), light);
  const base = bells.map((b) => r.ground(b.trunk, b.z));
  bells.forEach((b, i) => {
    const inward = Math.sign(b.x - b.trunk),
      reach = Math.abs(b.x - b.trunk) + 0.5,
      top = base[i] + UP + 1.5;
    still.rotation.set(0, 0, inward * 0.05);
    still.position.set(b.trunk + (inward * reach) / 2, top, b.z);
    still.scale.set(reach, 0.16, 0.16);
    put(arms, i);
    still.position.y += 0.12;
    still.scale.set(reach * 0.94, 0.1, 0.2);
    put(snow, i);
    still.rotation.set(0, 0, 0);
    still.position.set(b.x, base[i] + UP + 1.05, b.z);
    still.scale.set(0.05, 0.9, 0.05);
    put(arms, bells.length + i);
  });
  const plain = new T.Color(p.amber).multiplyScalar(0.88),
    next = new T.Color(p.amber).lerp(new T.Color(p.gold), 0.4).multiplyScalar(1.25),
    done = new T.Color(p.amber).multiplyScalar(0.72);
  bells.forEach((_, i) => cup.setColorAt(i, plain));
  return () => {
    const calm = r.options.lowMotion;
    let first = true,
      waves = 0;
    bells.forEach((b, i) => {
      const since = r.sinceRung(b),
        waiting = since === null && b.z > r.z;
      cup.setColorAt(i, since !== null ? done : waiting && first && b.z < r.z + 70 ? next : plain);
      if (waiting) first = false;
      const idle = calm ? 0 : 0.05 * Math.sin(r.time * 1.4 + i * 1.7);
      const swing = since === null || calm ? idle : idle + 0.75 * Math.exp(-since * 0.9) * Math.cos(since * 5.2);
      const hang = base[i] + UP + 0.62,
        out = Math.sign(b.trunk - b.x);
      still.rotation.set(0, 0, out * swing);
      still.scale.setScalar(1.25);
      // About the point it hangs from.
      still.position.set(b.x + Math.sin(out * swing) * 0.78, hang - Math.cos(swing) * 0.78 + 0.16, b.z);
      put(cup, i);
      const far = 1.1;
      still.position.set(b.x + Math.sin(out * swing * 1.25) * far, hang - Math.cos(swing) * far + 0.1, b.z);
      put(clapper, i);
      still.position.y -= 0.45;
      still.scale.set(0.16, 0.62, 0.03);
      put(ribbons, i);
      if (since === null || since > 1.1) return;
      still.rotation.set(0, 0, 0);
      still.position.set(b.x, base[i] + UP, b.z);
      const wide = calm ? 1.6 : 0.8 + since * 3;
      still.scale.setScalar(Math.min(RING, wide));
      put(rings, waves++);
      light.opacity = 0.75 * (1 - since / 1.1);
    });
    rings.count = waves;
    if (cup.instanceColor) cup.instanceColor.needsUpdate = true;
    for (const o of [cup, clapper, ribbons, rings]) o.instanceMatrix.needsUpdate = true;
  };
}
