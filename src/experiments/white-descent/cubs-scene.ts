import * as T from "three";
import type { Descent } from "./engine";
import { alpine as p } from "./palette";
import { bearModel } from "./bear-model";
import { BEAR_STRIDE } from "./bear-walk";
import type { Brood } from "./brood";
import { SIZE, STROLL, type Family, type Kin } from "./cubs";
import { smooth } from "./traps";

// The mother bears and their cubs (cubs.ts), and the cubs that romp (brood.ts). One bear off the scene is put
// into the pose of each in turn, and its parts are noted in one instanced
// mesh a shape: a dozen bears cost no more draw calls than one.
export function cubScenery(scene: T.Scene, r: Descent, families: readonly Family[], broods: readonly Brood[], materials: T.Material[]) {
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
  const { group, walk, tussle, face } = bearModel(fur, true)();
  const parts = group.children as T.Mesh[],
    count = (families.length + broods.length) * 3;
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
  let used = 0;
  // Puts one on the snow, nose first, and tells how near a skier it heeds is.
  const stand = (k: Kin, i: number, rise = 0, roll = 0) => {
    const size = i ? SIZE.cub : SIZE.mother,
      yaw = Math.atan2(-k.to.x, -k.to.z),
      reach = 0.6 * size;
    const y = r.ground(k.x, k.z),
      ahead = r.ground(k.x + k.to.x * reach, k.z + k.to.z * reach),
      behind = r.ground(k.x - k.to.x * reach, k.z - k.to.z * reach),
      tilt = Math.atan2(ahead - behind, 2 * reach);
    group.position.set(k.x, (y + (ahead + behind) / 2) / 2 + rise, k.z);
    group.rotation.set(tilt + roll, yaw, 0, "YXZ");
    group.scale.setScalar(size);
    face.scale.setScalar(i ? 1.32 : 1);
    under.position.set(k.x, y + 0.04, k.z);
    under.rotation.set(tilt, yaw, 0, "YXZ");
    under.scale.set(0.5 * size, 1, 0.95 * size);
    // It looks at whoever comes near, as far as its neck turns.
    const to = Math.atan2(k.x - r.x, k.z - r.z) - yaw,
      turn = Math.atan2(Math.sin(to), Math.cos(to)),
      heed = smooth((60 - Math.hypot(k.x - r.x, k.z - r.z)) / 25) * smooth((2.7 - Math.abs(turn)) / 0.7);
    return { size, heed, look: Math.max(-0.9, Math.min(0.9, turn)) * heed };
  };
  // Colours go with the place in the list: mother, cub, cub.
  const note = () => {
    group.updateMatrixWorld(true);
    for (const { each, mesh } of crowd)
      each.forEach((m, n) => mesh.setMatrixAt(used * each.length + n, m.matrixWorld));
    under.updateMatrix();
    shade.setMatrixAt(used, under.matrix);
    used++;
  };
  const near = (z: number) => z > r.z - 30 && z < r.z + 260;
  return () => {
    const calm = r.options.lowMotion;
    used = 0;
    for (const f of families) {
      if (r.absent || !near(f.z)) continue;
      const met = r.hug(f),
        since = met ? r.time - met.time : null;
      r.kin(f).forEach((k, i) => {
        // Standing still after a bump, or as good as still on its way.
        const halt = since === null ? 0 : smooth(since / 0.2) * (1 - smooth((since - 2.4) / 0.4)),
          moving = Math.min(1, k.pace / (0.6 * STROLL)) * (1 - halt),
          down = since === null || met!.who !== i ? 0 : smooth(since / 0.35) * (1 - smooth((since - 1.7) / 0.9));
        const { size, look, heed } = stand(k, i);
        walk({
          time: calm ? 0 : r.time + f.offset + i * 1.7,
          stride: k.walked / (BEAR_STRIDE * size) + i * 0.3,
          moving,
          down,
          look,
          sniff: (1 - moving) * (1 - heed) * (1 - halt),
        });
        note();
      });
    }
    for (const b of broods) {
      if (r.alone || !near(b.z)) continue;
      const { kin, romp } = r.brood(b),
        time = calm ? 0 : r.time + b.offset;
      kin.forEach((k, i) => {
        if (!i) {
          // Sitting she watches the cubs; afterwards the skier.
          const { size, look } = stand(k, i);
          walk({
            time,
            stride: k.walked / (BEAR_STRIDE * size),
            moving: Math.min(1, k.pace / (0.6 * STROLL)),
            down: romp.sits,
            look: romp.sits > 0.5 ? 0.35 * Math.sin(time * 0.7) : look,
            sniff: 0,
          });
        } else {
          const down = romp.down[i - 1],
            upon = romp.upon[i - 1],
            // A hop onto the other one, and rolled on its back.
            hop = calm ? 0 : 0.35 * Math.sin(Math.PI * Math.min(1, upon * 1.0001)) + 0.06 * romp.play * (1 - down) * Math.abs(Math.sin(time * 6.3 + i)),
            roll = 0.95 * down * (1 + 0.12 * Math.sin(time * 5) * romp.play);
          stand(k, i, hop + 0.32 * down, roll);
          tussle({ time: time + (i - 1) * 0.6, down, upon, play: calm ? 0 : romp.play });
        }
        note();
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
