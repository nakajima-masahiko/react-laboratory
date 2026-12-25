import * as T from "three";
import type { Descent } from "./engine";
import { alpine as p } from "./palette";
import { bearModel } from "./bear-model";
import { BEAR_STRIDE } from "./bear-walk";
import { SIZE, STROLL, type Family } from "./cubs";
import { smooth } from "./traps";

// The mother bears and their cubs (cubs.ts). One bear off the scene is put
// into the pose of each in turn, and its parts are noted in one instanced
// mesh a shape: a dozen bears cost no more draw calls than one.
export function cubScenery(scene: T.Scene, r: Descent, families: readonly Family[], materials: T.Material[]) {
  const fur = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    dusk = new T.MeshBasicMaterial({
      color: p.shadow,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
  materials.push(fur, dusk);
  const { group, walk, face } = bearModel(fur, true)();
  const parts = group.children as T.Mesh[],
    count = families.length * 3;
  const shapes = [...new Set(parts.map((m) => m.geometry))];
  const crowd = shapes.map((g) => {
    const each = parts.filter((m) => m.geometry === g),
      mesh = new T.InstancedMesh(g, fur, each.length * count);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { each, mesh };
  });
  const disc = new T.CircleGeometry(1, 20);
  disc.rotateX(-Math.PI / 2);
  const shade = new T.InstancedMesh(disc, dusk, count);
  shade.frustumCulled = false;
  scene.add(shade);
  // The cubs are a little lighter than their mother.
  const young = new T.Color(1.22, 1.16, 1.08),
    grown = new T.Color(1, 1, 1);
  for (const { each, mesh } of crowd)
    for (let n = 0; n < count; n++)
      each.forEach((_, k) => mesh.setColorAt(n * each.length + k, n % 3 ? young : grown));
  const under = new T.Object3D();
  return () => {
    const calm = r.options.lowMotion;
    let used = 0;
    for (const f of families) {
      if (r.absent || f.z < r.z - 30 || f.z > r.z + 260) continue;
      const met = r.hug(f),
        since = met ? r.time - met.time : null;
      r.kin(f).forEach((k, i) => {
        const size = i ? SIZE.cub : SIZE.mother,
          // Standing still after a bump, or as good as still on its way.
          halt = since === null ? 0 : smooth(since / 0.2) * (1 - smooth((since - 2.4) / 0.4)),
          moving = Math.min(1, k.pace / (0.6 * STROLL)) * (1 - halt),
          down = since === null || met!.who !== i ? 0 : smooth(since / 0.35) * (1 - smooth((since - 1.7) / 0.9));
        const yaw = Math.atan2(-k.to.x, -k.to.z),
          reach = 0.6 * size;
        const y = r.ground(k.x, k.z),
          ahead = r.ground(k.x + k.to.x * reach, k.z + k.to.z * reach),
          behind = r.ground(k.x - k.to.x * reach, k.z - k.to.z * reach);
        group.position.set(k.x, (y + (ahead + behind) / 2) / 2, k.z);
        group.rotation.set(Math.atan2(ahead - behind, 2 * reach), yaw, 0, "YXZ");
        group.scale.setScalar(size);
        // It looks at whoever comes near, as far as its neck turns.
        const to = Math.atan2(k.x - r.x, k.z - r.z) - yaw,
          turn = Math.atan2(Math.sin(to), Math.cos(to)),
          heed = smooth((60 - Math.hypot(k.x - r.x, k.z - r.z)) / 25) * smooth((2.7 - Math.abs(turn)) / 0.7);
        face.scale.setScalar(i ? 1.32 : 1);
        walk({
          time: calm ? 0 : r.time + f.offset + i * 1.7,
          stride: k.walked / (BEAR_STRIDE * size) + i * 0.3,
          moving,
          down,
          look: Math.max(-0.9, Math.min(0.9, turn)) * heed,
          sniff: (1 - moving) * (1 - heed) * (1 - halt),
        });
        group.updateMatrixWorld(true);
        for (const { each, mesh } of crowd)
          each.forEach((m, n) => mesh.setMatrixAt(used * each.length + n, m.matrixWorld));
        // Colours go with the place in the list: mother, cub, cub.
        under.position.set(k.x, y + 0.04, k.z);
        under.rotation.set(Math.atan2(ahead - behind, 2 * reach), yaw, 0, "YXZ");
        under.scale.set(0.5 * size, 1, 0.95 * size);
        under.updateMatrix();
        shade.setMatrixAt(used, under.matrix);
        used++;
      });
    }
    for (const { each, mesh } of crowd) {
      mesh.count = used * each.length;
      mesh.instanceMatrix.needsUpdate = true;
    }
    shade.count = used;
    shade.instanceMatrix.needsUpdate = true;
  };
}
