import * as T from "three";
import { blob, join, skin } from "./body-shapes";
import type { Descent } from "./engine";
import { PIPE_FENCE, PIPE_LIP, pipeShare, type Pipe } from "./festival";
import { alpine as p } from "./palette";

// The festival round the half-pipe: lanterns in the wood and along the lips,
// stalls by the way round, and the animals that watch from the banks.
const c = (s: string) => new T.Color(s);
const noise = (i: number, k: number) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export function festivalScenery(scene: T.Scene, r: Descent, pipe: Pipe, materials: T.Material[]) {
  const own = <M extends T.Material>(m: M) => (materials.push(m), m);
  const plain = own(new T.MeshLambertMaterial({ vertexColors: true, flatShading: true })),
    glow = own(new T.MeshBasicMaterial({ color: p.white, fog: false })),
    wood = own(new T.MeshLambertMaterial({ color: p.bark })),
    box = new T.BoxGeometry(1, 1, 1);
  // In the light of the lanterns.
  plain.color.setScalar(2);
  const spot = new T.Object3D();
  const many = (g: T.BufferGeometry, m: T.Material, list: { x: number; y: number; z: number; s?: [number, number, number]; turn?: number; paint?: string }[]) => {
    const o = new T.InstancedMesh(g, m, list.length);
    list.forEach(({ x, y, z, s = [1, 1, 1], turn = 0, paint }, i) => {
      spot.position.set(x, y, z);
      spot.scale.set(...s);
      spot.rotation.set(0, turn, 0);
      spot.updateMatrix();
      o.setMatrixAt(i, spot.matrix);
      if (paint) o.setColorAt(i, c(paint));
    });
    o.frustumCulled = false;
    o.userData.keep = true;
    scene.add(o);
    return o;
  };
  // Lanterns: down both sides of the wood at the top, then along the lips.
  const paints = [p.lantern, p.coral, p.lantern, p.blossom, p.lantern, p.haze];
  const lights: { x: number; y: number; z: number; paint: string }[] = [],
    posts: { x: number; y: number; z: number; s: [number, number, number] }[] = [];
  const hang = (x: number, z: number, tall: number, i: number) => {
    const y = r.ground(x, z);
    posts.push({ x, y: y + tall / 2, z, s: [0.1, tall, 0.1] });
    lights.push({ x, y: y + tall, z, paint: paints[i % paints.length] });
  };
  const end = r.course.length;
  for (let z = 8, i = 0; z < pipe.start; z += 9, i++) for (const side of [-1, 1]) hang(side * (13 + 2 * noise(i, side)), z, 2.4, i);
  for (let z = pipe.start + 18, i = 0; z < end; z += 7, i++) {
    // Higher over the crossing and beside the last slope, so that they are
    // seen over those who stand there.
    const low = pipeShare(pipe, z) > 0.15;
    if (low || (z > pipe.end && i % 2)) for (const side of [-1, 1]) hang(side * (PIPE_LIP + 0.6), z, low ? 1.7 + 0.5 * (i % 2) : 2.6, i + (side > 0 ? 2 : 0));
  }
  // A ring of them round the place past the finish where all meet.
  const meet = end + 26,
    ring = Array.from({ length: 15 }, (_, i) => ((i / 14) * 1.7 - 0.85) * (Math.PI / 2));
  for (const [i, a] of ring.entries()) hang(22 * Math.sin(a), meet + 20 * Math.cos(a), 2.6 + 0.6 * (i % 2), i);
  many(new T.SphereGeometry(0.34, 10, 8), glow, lights.map((l) => ({ ...l, s: [1, 1.2, 1] })));
  many(box, wood, posts);
  // Their light: soft discs that face the skier.
  {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d")!,
      halo = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    halo.addColorStop(0, "rgba(255,255,255,.75)");
    halo.addColorStop(0.3, "rgba(255,255,255,.25)");
    halo.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, 64, 64);
    const map = new T.CanvasTexture(canvas),
      g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(lights.flatMap((l) => [l.x, l.y, l.z]), 3));
    g.setAttribute("color", new T.Float32BufferAttribute(lights.flatMap((l) => c(l.paint).toArray()), 3));
    const m = own(new T.PointsMaterial({ map, size: 3.4, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    m.addEventListener("dispose", () => (map.dispose(), g.dispose()));
    const halos = new T.Points(g, m);
    halos.frustumCulled = false;
    scene.add(halos);
  }
  // Stalls beside the way round, their counters lit.
  const stalls = Array.from({ length: Math.floor((pipe.end - pipe.start - 90) / 62) }, (_, i) => ({ x: -PIPE_FENCE - 4.5, z: pipe.start + 72 + i * 62, paint: [p.coral, p.zenith, p.amber, p.blossom][i % 4] })).filter(({ z }) => pipeShare(pipe, z) > 0.9);
  const at = stalls.map((s) => ({ ...s, y: r.ground(s.x, s.z) }));
  many(box, wood, at.flatMap(({ x, y, z }) => [
    { x, y: y + 0.6, z, s: [2.2, 1.2, 4] as [number, number, number] },
    ...[-1.9, 1.9].map((d) => ({ x: x - 0.9, y: y + 1.6, z: z + d, s: [0.14, 3.2, 0.14] as [number, number, number] })),
  ]));
  const tent = own(new T.MeshLambertMaterial({ color: p.white, emissive: p.white, emissiveIntensity: 0.1 }));
  many(box, tent, at.flatMap(({ x, y, z, paint }) => Array.from({ length: 6 }, (_, k) => ({ x: x - 0.2, y: y + 3.3, z: z - 2 + 0.8 * k, s: [3.2, 0.22, 0.8] as [number, number, number], paint: k % 2 ? p.white : paint }))));
  many(box, glow, at.map(({ x, y, z }) => ({ x: x - 1.12, y: y + 2.2, z, s: [0.1, 0.7, 3.4], paint: p.lantern })));

  // Those who watch: hares and penguins in caps, that hop with joy.
  const white = c(p.white),
    dark = c(p.dark);
  const hare = join([
    skin([[0, 0, 0, 0.2, 0.2], [0.25, 0, 0, 0.23, 0.22], [0.5, 0, 0, 0.13, 0.13], [0.56, 0, 0, 0.06, 0.06]], () => c(p.cerulean)),
    blob(white, [0, 0.72, 0], [0.2, 0.19, 0.19]),
    blob(white, [-0.08, 1.02, 0], [0.045, 0.2, 0.035], 0.12),
    blob(white, [0.08, 1.02, 0], [0.045, 0.2, 0.035], -0.12),
    blob(dark, [-0.07, 0.74, -0.17], [0.024, 0.036, 0.02]),
    blob(dark, [0.07, 0.74, -0.17], [0.024, 0.036, 0.02]),
    blob(c(p.blossom), [0, 0.68, -0.19], [0.02, 0.016, 0.02]),
  ]);
  const bird = join([
    // After those that play (penguin-model.ts), plainer.
    skin([[0, 0, 0, 0.17, 0.16], [0.2, 0, 0, 0.25, 0.23], [0.42, 0, 0, 0.23, 0.21], [0.58, 0, 0, 0.17, 0.16], [0.7, 0, 0, 0.11, 0.11]], (y, x, z) => (z < -0.2 && Math.abs(x) < 0.85 ? (y > 0.5 ? c(p.gold) : white) : c(p.penguin))),
    blob(c(p.penguin), [0, 0.79, 0], [0.13, 0.13, 0.14]),
    blob(dark, [0, 0.775, -0.19], [0.022, 0.02, 0.11]),
    blob(c(p.amber), [-0.105, 0.77, 0.01], [0.035, 0.065, 0.05]),
    blob(c(p.amber), [0.105, 0.77, 0.01], [0.035, 0.065, 0.05]),
    blob(c(p.penguin), [-0.25, 0.36, 0.02], [0.028, 0.2, 0.06], -0.22),
    blob(c(p.penguin), [0.25, 0.36, 0.02], [0.028, 0.2, 0.06], 0.22),
    blob(c(p.coral), [0, 0.9, 0.01], [0.13, 0.07, 0.13]),
    blob(white, [0, 0.98, 0.01], [0.045, 0.045, 0.045]),
  ]);
  const crowd = [hare, bird].map((shape, kind) => {
    const list: { x: number; y: number; z: number; turn: number; tall: number; beat: number }[] = [];
    for (let i = 0; i < 280; i++) {
      const side = noise(i, 3 + kind) < 0.5 ? -1 : 1,
        z = pipe.start + 30 + noise(i, 5 + kind) * (end - pipe.start - 38),
        x = side * (PIPE_LIP + 1.6 + noise(i, 7 + kind) * 3.6);
      // Not where the ways cross.
      if (z < pipe.end && pipeShare(pipe, z) < 0.6) continue;
      // Facing the pipe, and a little up the hill.
      list.push({ x, y: r.ground(x, z) - 0.04, z, turn: side * (Math.PI / 2 - 0.5), tall: 1.15 + 0.35 * noise(i, 9), beat: noise(i, 11) });
    }
    // Those who look on from behind as the skier is received.
    for (let i = 0; i < 16; i++) {
      const a = (((i + kind / 2) / 16) * 1.6 - 0.8) * (Math.PI / 2),
        x = (16 + 2 * noise(i, 13 + kind)) * Math.sin(a),
        z = meet + (15 + 2 * noise(i, 13 + kind)) * Math.cos(a);
      list.push({ x, y: r.ground(x, z) - 0.04, z, turn: a, tall: 1.25 + 0.3 * noise(i, 15), beat: noise(i, 17) });
    }
    return { mesh: many(shape, plain, list), list };
  });
  return () => {
    if (r.options.lowMotion) return;
    for (const { mesh, list } of crowd) {
      list.forEach((o, i) => {
        if (o.z < r.z - 25 || o.z > r.z + 130) return;
        const hop = Math.abs(Math.sin((r.time * 2.1 + o.beat) * Math.PI));
        spot.position.set(o.x, o.y + 0.32 * hop, o.z);
        spot.scale.set(o.tall, o.tall * (0.94 + 0.08 * hop), o.tall);
        spot.rotation.set(0, o.turn, 0);
        spot.updateMatrix();
        mesh.setMatrixAt(i, spot.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
}
