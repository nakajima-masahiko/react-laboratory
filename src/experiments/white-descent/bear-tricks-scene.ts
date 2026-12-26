import * as T from "three";
import { bearModel } from "./bear-model";
import { shakerBear, snowfall, startler, type Shaker, type Sleeper } from "./bear-tricks";
import { BEAR_BOUND } from "./bear-walk";
import { SIZE as SIZES } from "./cubs";
import { dashAt, type Dasher } from "./dash";
import type { Descent } from "./engine";
import { alpine as p } from "./palette";
import { smooth } from "./traps";

// The bears asleep on the run, and those that shake a tree (bear-tricks.ts),
// drawn from the run itself.
const near = (z: number, r: Descent) => z > r.z - 30 && z < r.z + 260;

/** A "Z" of the sleeper's snoring, as it reads on the mirrored course. */
function letter() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const c = canvas.getContext("2d")!;
  c.font = "900 54px sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineWidth = 9;
  c.lineJoin = "round";
  c.strokeStyle = p.white;
  c.strokeText("Z", 32, 35);
  c.fillStyle = p.zenith;
  c.fillText("Z", 32, 35);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = T.RepeatWrapping;
  map.repeat.x = -1;
  return map;
}

export function sleeperScenery(scene: T.Scene, r: Descent, sleepers: readonly Sleeper[], materials: T.Material[]) {
  const fur = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    snow = new T.MeshLambertMaterial({ color: p.white, flatShading: true }),
    map = letter();
  materials.push(fur, snow);
  fur.addEventListener("dispose", () => map.dispose());
  const make = bearModel(fur, true, true),
    heap = new T.IcosahedronGeometry(1, 3);
  const SIZE = 2.35;
  const all = sleepers.map((s) => {
    const { group, nap } = make(),
      // Its head is toward the middle of the run, and a little up the hill.
      side = Math.sign(s.x) || 1,
      y = r.ground(s.x, s.z);
    group.scale.setScalar(SIZE);
    group.position.set(s.x - side * 0.4, y, s.z);
    group.rotation.y = side * 1.12;
    scene.add(group);
    // The hollow it has made in the snow, and the snow banked up before it.
    for (const [dx, dz, w, h, d] of [
      [0, -2.3, 3.1, 0.75, 1.7],
      [2.5 * side, 0.9, 1.5, 0.6, 1.6],
      [0, 2.2, 3, 0.5, 1.2],
    ]) {
      const m = new T.Mesh(heap, snow);
      const x = s.x + dx,
        z = s.z + dz;
      m.position.set(x, r.ground(x, z) - 0.12, z);
      m.scale.set(w, h, d);
      scene.add(m);
    }
    const zs = [0, 1, 2].map(() => {
      const m = new T.SpriteMaterial({ map, transparent: true, depthWrite: false });
      materials.push(m);
      const z = new T.Sprite(m);
      scene.add(z);
      return z;
    });
    return { s, group, nap, zs, side, y };
  });
  return () => {
    const calm = r.options.lowMotion;
    for (const { s, group, nap, zs, side, y } of all) {
      group.visible = !r.alone && near(s.z, r);
      const since = r.sinceBounce(s);
      if (group.visible) {
        // Pressed flat, then up past its shape and still again, like a drum.
        const ring = since === null ? 0 : Math.exp(-3.2 * since) * Math.cos(17 * since) * (calm ? 0.4 : 1);
        group.scale.set(SIZE * (1 + 0.14 * ring), SIZE * (1 - 0.42 * ring), SIZE * (1 + 0.14 * ring));
        const up = since === null ? 0 : smooth((since - 0.15) / 0.3) * (1 - smooth((since - 1.6) / 0.8));
        nap({ time: calm ? 0 : r.time + s.z, up });
      }
      zs.forEach((z, i) => {
        const u = (((calm ? 0.45 : r.time * 0.32) + i / 3) % 1 + 1) % 1;
        z.visible = group.visible && since === null;
        z.position.set(s.x - side * (2.1 + 0.9 * Math.sin(u * 5 + i)), y + 1.7 + 3.4 * u, s.z - 0.8);
        z.scale.setScalar(0.7 + 0.9 * u);
        z.material.opacity = Math.min(1, u * 6, (1 - u) * 3);
      });
    }
  };
}

const LUMPS = 40,
  PUFFS = 26,
  // Boughs: how high, how wide, how tall (m).
  TIERS = [
    [6.9, 2.7, 3.8],
    [9.1, 2.1, 3.5],
    [11.1, 1.4, 3],
  ];
export function shakerScenery(scene: T.Scene, r: Descent, shakers: readonly Shaker[], materials: T.Material[]) {
  const fur = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    snow = new T.MeshLambertMaterial({ color: p.white, flatShading: true }),
    pine = new T.MeshLambertMaterial({ color: p.pine, flatShading: true }),
    bark = new T.MeshLambertMaterial({ color: p.bark }),
    mist = new T.MeshBasicMaterial({ color: p.white, transparent: true, opacity: 0.4, depthWrite: false });
  materials.push(fur, snow, pine, bark, mist);
  const make = bearModel(fur),
    cone = new T.ConeGeometry(1, 1, 9),
    log = new T.CylinderGeometry(0.6, 1, 1, 8),
    lump = new T.IcosahedronGeometry(1, 1),
    disc = new T.CircleGeometry(1, 28);
  disc.rotateX(-Math.PI / 2);
  const o = new T.Object3D();
  const all = shakers.map((s, n) => {
    const y = r.ground(s.x, s.z),
      side = Math.sign(s.to.x - s.x),
      at = shakerBear(s);
    const { group: bear, rub } = make();
    bear.scale.setScalar(1.6);
    bear.position.set(at.x, r.ground(at.x, at.z), at.z);
    // Facing up the hill and toward the run.
    const facing = Math.atan2(at.x - s.to.x, 22);
    bear.rotation.y = facing;
    scene.add(bear);
    const tree = new T.Group();
    tree.position.set(s.x, y - 0.2, s.z);
    const part = (g: T.BufferGeometry, m: T.Material, up: number, w: number, h: number) => {
      const mesh = new T.Mesh(g, m);
      mesh.position.y = up;
      mesh.scale.set(w, h, w);
      tree.add(mesh);
      return mesh;
    };
    part(log, bark, 3.2, 0.42, 6.6);
    // Bare up to over the bear's head: its face shows from up the hill.
    for (const [up, w, h] of TIERS) part(cone, pine, up, w, h);
    const caps = TIERS.map(([up, w, h]) => part(cone, snow, up + h * 0.14, w * 0.88, h * 0.76));
    scene.add(tree);
    const lumps = new T.InstancedMesh(lump, snow, LUMPS),
      puffs = new T.InstancedMesh(lump, mist, PUFFS);
    lumps.frustumCulled = puffs.frustumCulled = false;
    scene.add(lumps, puffs);
    // Where it will come down: a shadow on the snow that grows darker.
    const dusk = new T.MeshBasicMaterial({ color: p.shadow, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
    materials.push(dusk);
    const shade = new T.Mesh(disc, dusk);
    const rise = (r.ground(s.to.x, s.z + 3) - r.ground(s.to.x, s.z - 3)) / 6;
    shade.position.set(s.to.x, r.ground(s.to.x, s.z) + 0.12, s.z);
    shade.scale.set(s.to.r, 1, s.to.r);
    shade.rotation.x = -Math.atan(rise);
    scene.add(shade);
    const bits = Array.from({ length: LUMPS }, (_, i) => {
      const a = i * 2.4 + n,
        d = Math.sqrt((i + 0.5) / LUMPS) * s.to.r * 0.94,
        x = s.to.x + Math.cos(a) * d,
        z = s.z + Math.sin(a) * d,
        tier = TIERS[i % 3];
      return {
        x,
        z,
        y: r.ground(x, z),
        // Where it lies on the boughs, on the side of the run.
        from: [side * tier[1] * 0.78 * Math.abs(Math.cos(a)), tier[0] - tier[2] * 0.26, tier[1] * 0.78 * Math.sin(a)],
        size: 0.3 + 0.38 * ((i * 0.37) % 1),
        late: 0.16 * ((i * 0.61) % 1),
      };
    });
    return { s, side, bear, facing, rub, tree, caps, lumps, puffs, shade, dusk, bits, y };
  });
  const partners = startlerScenery(scene, r, shakers, make, snow);
  return () => {
    partners();
    const calm = r.options.lowMotion;
    for (const { s, side, bear, facing, rub, tree, caps, lumps, puffs, shade, dusk, bits, y } of all) {
      const seen = near(s.z, r),
        come = r.shook(s),
        { sway, down } = snowfall(s, come);
      for (const m of [tree, lumps, puffs, shade]) m.visible = seen;
      bear.visible = seen && !r.alone;
      if (!seen) continue;
      // Push and let go, twice a second and a half of the engine's clock.
      const push = sway * Math.sin(r.time * 11),
        tilt = -side * ((calm ? 0.02 : 0.075) * push + 0.05 * sway);
      tree.rotation.z = tilt;
      // It turns its head to whoever comes, as far as its neck goes.
      const to = Math.atan2(bear.position.x - r.x, bear.position.z - r.z) - facing,
        turn = Math.atan2(Math.sin(to), Math.cos(to));
      rub({ time: calm ? 0 : r.time + s.z, push, look: Math.max(-0.9, Math.min(0.9, turn)) });
      const gone = smooth(down * 4);
      caps.forEach((m, i) => m.scale.setY(Math.max(0.001, TIERS[i][2] * 0.76 * (1 - gone))));
      caps.forEach((m) => (m.visible = gone < 0.98));
      dusk.opacity = 0.5 * sway * smooth((come === null ? 0 : come - (s.z - 72)) / 30) * (1 - smooth((down - 0.8) * 5));
      const cos = Math.cos(tilt),
        sin = Math.sin(tilt);
      bits.forEach((b, i) => {
        const [fx, fy, fz] = b.from,
          x0 = s.x + fx * cos - fy * sin,
          y0 = y + fx * sin + fy * cos,
          u = Math.max(0, Math.min(1, (down * 1.16 - b.late) / (1 - b.late * 0.5))),
          out = Math.min(1, Math.sqrt(u) * 1.15);
        o.position.set(x0 + (b.x - x0) * out, Math.max(b.y - 0.1 * b.size, y0 + (b.y - y0) * u + 3 * u * (1 - u)), s.z + fz + (b.z - s.z - fz) * out);
        // Down, it bursts and lies flat.
        const flat = Math.max(smooth((u - 0.9) * 10), 1 - smooth(u * 8));
        o.scale.set(b.size * (1 + 0.8 * flat), b.size * (1 - 0.7 * flat), b.size * (1 + 0.8 * flat));
        o.rotation.set(i + 3 * u, i * 2, 0);
        if (flat === 1) o.rotation.set(0, i, 0);
        o.updateMatrix();
        lumps.setMatrixAt(i, o.matrix);
      });
      lumps.instanceMatrix.needsUpdate = true;
      // Powder: a little off the boughs as they shake, a cloud as it lands.
      const since = come === null ? -1 : (come - s.z) / 16;
      puffs.count = calm ? 0 : PUFFS;
      for (let i = 0; i < PUFFS && !calm; i++) {
        const b = bits[i],
          burst = smooth((since + 0.18) * 6) * (1 - smooth((since - 0.35) / 0.9));
        if (burst > 0) {
          o.position.set(b.x, b.y + 0.4 + (1.2 + (i % 4) * 0.5) * smooth((since + 0.2) / 0.8), b.z);
          o.scale.setScalar(burst * (0.7 + (i % 5) * 0.22));
        } else {
          const u = (r.time * 0.9 + i * 0.381) % 1;
          o.position.set(s.x + b.from[0] * 1.25 + side * u, y + b.from[1] - 5 * u, s.z + b.from[2] * 1.3);
          o.scale.setScalar(sway * 0.16 * (1 - u));
        }
        o.rotation.set(0, 0, 0);
        o.updateMatrix();
        puffs.setMatrixAt(i, o.matrix);
      }
      puffs.instanceMatrix.needsUpdate = true;
    }
  };
}

/** Their partners across the run, down in the snow until the shaking begins. */
function startlerScenery(scene: T.Scene, r: Descent, shakers: readonly Shaker[], make: ReturnType<typeof bearModel>, snow: T.Material) {
  const SIZE = 1.6,
    // So deep that the ears and the eyes look out over the heap.
    DEEP = 2.55,
    CLODS = 14;
  const heap = new T.IcosahedronGeometry(1, 2),
    clod = new T.IcosahedronGeometry(1, 1),
    o = new T.Object3D();
  const all = shakers.flatMap((s) => {
    if (!s.scare) return [];
    const { group, startle } = make();
    group.scale.setScalar(SIZE);
    const mound = new T.Group(),
      { from, z } = s.scare,
      y = r.ground(from, z);
    // Banked up all round it, lowest where it looks out.
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 2 * Math.PI,
        m = new T.Mesh(heap, snow),
        x = from + Math.sin(a) * 1.15,
        at = z - Math.cos(a) * 1.05;
      m.position.set(x, r.ground(x, at) - 0.1, at);
      m.scale.set(0.85, 0.55 + 0.25 * (1 - Math.cos(a)), 0.8);
      mound.add(m);
    }
    const clods = new T.InstancedMesh(clod, snow, CLODS);
    clods.frustumCulled = false;
    scene.add(group, mound, clods);
    return [{ s, group, startle, mound, clods, y, x: from, walk: 0, moving: 0 }];
  });
  return () => {
    const calm = r.options.lowMotion;
    for (const b of all) {
      const at = startler(b.s, r.shook(b.s))!,
        { group, mound, clods } = b;
      group.visible = mound.visible = !r.alone && near(at.z, r);
      clods.visible = group.visible && at.up > 0 && at.up < 1;
      if (!group.visible) continue;
      b.walk += (at.x - b.x) * 2.6;
      b.moving += (Math.min(1, Math.abs(at.x - b.x) * 14) - b.moving) * 0.2;
      b.x = at.x;
      // A leap a little over the snow, then on its feet.
      const hop = calm ? 0 : 0.7 * Math.sin(Math.PI * smooth((at.up - 0.55) / 0.45));
      group.position.set(at.x, r.ground(at.x, at.z) - DEEP * (1 - Math.min(1, at.up * 1.5)) + hop, at.z);
      group.rotation.y = Math.max(-0.8, Math.min(0.8, Math.atan2(at.x - r.x, Math.max(4, at.z - r.z))));
      b.startle({ time: calm ? 0 : r.time + at.z, walk: b.walk, moving: calm ? 0 : b.moving, up: at.up });
      for (let i = 0; i < CLODS && clods.visible; i++) {
        const a = i * 2.4,
          out = 0.8 + (1.2 + 0.25 * (i % 5)) * at.up;
        o.position.set(b.s.scare!.from + Math.cos(a) * out, b.y + 0.4 + (2 + 0.4 * (i % 4)) * Math.sin(Math.PI * at.up), at.z + Math.sin(a) * out);
        o.scale.setScalar(0.16 + 0.05 * (i % 4));
        o.updateMatrix();
        clods.setMatrixAt(i, o.matrix);
      }
      clods.instanceMatrix.needsUpdate = true;
    }
  };
}

/** Bears that run to and fro across the run on all fours (dash.ts). */
export function dasherScenery(scene: T.Scene, r: Descent, dashers: readonly Dasher[], materials: T.Material[]) {
  const fur = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    dusk = new T.MeshBasicMaterial({ color: p.shadow, transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    powder = new T.MeshLambertMaterial({ color: p.white, flatShading: true });
  materials.push(fur, dusk, powder);
  const make = bearModel(fur, true),
    disc = new T.CircleGeometry(1, 20),
    clod = new T.IcosahedronGeometry(1, 0),
    size = SIZES.mother,
    KICKED = 14,
    o = new T.Object3D();
  disc.rotateX(-Math.PI / 2);
  const all = dashers.map((d) => {
    const { group, gallop } = make(),
      shade = new T.Mesh(disc, dusk),
      kicked = new T.InstancedMesh(clod, powder, KICKED);
    group.scale.setScalar(size);
    shade.scale.set(0.55 * size, 1, 1.05 * size);
    kicked.frustumCulled = false;
    scene.add(group, shade, kicked);
    return { d, group, gallop, shade, kicked };
  });
  return () => {
    const calm = r.options.lowMotion;
    for (const { d, group, gallop, shade, kicked } of all) {
      const seen = !r.alone && near(d.way.z, r);
      group.visible = shade.visible = seen;
      const k = dashAt(d, r.dashed(d));
      kicked.visible = seen && !calm && k.pace > 0;
      if (!seen) continue;
      const yaw = Math.atan2(-k.to.x, -k.to.z),
        bound = k.walked / (BEAR_BOUND * size),
        reach = 0.6 * size,
        tilt = Math.atan2(r.ground(k.x + k.to.x * reach, k.z + k.to.z * reach) - r.ground(k.x - k.to.x * reach, k.z - k.to.z * reach), 2 * reach),
        y = r.ground(k.x, k.z);
      // Off the snow between two bounds.
      const hop = k.pace * 0.16 * Math.max(0, Math.sin(2 * Math.PI * (bound - 0.66)));
      group.position.set(k.x, y + hop, k.z);
      shade.position.set(k.x, y + 0.04, k.z);
      for (const m of [group, shade]) m.rotation.set(tilt, yaw, 0, "YXZ");
      // It glances at whoever comes.
      const to = Math.atan2(k.x - r.x, k.z - r.z) - yaw,
        turn = Math.atan2(Math.sin(to), Math.cos(to));
      gallop({ time: calm ? 0 : r.time, bound, moving: k.pace, look: Math.max(-0.75, Math.min(0.75, turn)) });
      // Snow thrown up behind it.
      for (let i = 0; i < KICKED && kicked.visible; i++) {
        const u = (((bound * 1.5 + i * 0.381) % 1) + 1) % 1,
          side = Math.sin(i * 2.4) * 0.7,
          back = 0.6 + 2.6 * u;
        o.position.set(k.x - k.to.x * back - k.to.z * side, y + 0.1 + 2.6 * u * (1 - u), k.z - k.to.z * back + k.to.x * side);
        o.rotation.set(i, i * 2, 0);
        o.scale.setScalar((0.1 + 0.05 * (i % 4)) * (1 - 0.7 * u));
        o.updateMatrix();
        kicked.setMatrixAt(i, o.matrix);
      }
      kicked.instanceMatrix.needsUpdate = true;
    }
  };
}
