import * as T from "three";
import type { Descent } from "./engine";
import { ravine, overGap } from "./trial";

// The full course (#150 phase 4b) reuses the fox and the finish
// celebration. There the fox is scenery only: physics stays as the locked
// verification contract pins it, and the fox bolts before it could touch
// the skier.
export function adventure(
  scene: T.Scene,
  r: Descent,
  materials: T.Material[],
  full = false,
) {
  const { start, end, half } = ravine;
  const ice = new T.MeshBasicMaterial({
    color: 0x3697c7,
    side: T.DoubleSide,
    vertexColors: true,
  });
  materials.push(ice);
  if (!full) drawRavine();
  const cube = new T.BoxGeometry(),
    ball = new T.SphereGeometry(1, 12, 8);
  const palette = [
    "#ff633f",
    "#fff8df",
    "#11374b",
    "#ffbe28",
    "#008698",
    "#a7eaff",
    // Deer and rabbits (#153), added last so the indices above keep.
    "#8b5a3a",
    "#f4f6f8",
  ].map((color) => {
    const m = new T.MeshLambertMaterial({ color });
    materials.push(m);
    return m;
  });
  function part(
    parent: T.Object3D,
    c: number,
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    d: number,
    geo: T.BufferGeometry = cube,
  ) {
    const o = new T.Mesh(geo, palette[c]);
    o.position.set(x, y, z);
    o.scale.set(a, b, d);
    parent.add(o);
    return o;
  }
  if (!full) markRavine();
  const fox = new T.Group();
  fox.scale.setScalar(0.78);
  scene.add(fox);
  part(fox, 0, 0, 0.65, 0, 0.75, 0.4, 0.35, ball);
  part(fox, 0, 0.53, 1, 0, 0.41, 0.39, 0.4, ball);
  part(fox, 1, 0.79, 0.91, 0, 0.3, 0.18, 0.25, ball);
  part(fox, 2, 1.07, 0.97, 0, 0.09, 0.08, 0.09, ball);
  const tail = part(fox, 0, -1, 0.67, 0, 0.68, 0.27, 0.28, ball);
  part(fox, 1, -1.54, 0.78, 0, 0.25, 0.22, 0.23, ball);
  const feet: T.Mesh[] = [];
  for (const side of [-1, 1]) {
    part(
      fox,
      0,
      0.52,
      1.34,
      side * 0.23,
      0.15,
      0.42,
      0.17,
      new T.ConeGeometry(1, 1, 4),
    );
    part(fox, 2, 0.78, 1.08, side * 0.27, 0.064, 0.075, 0.06, ball);
    for (const x of [-0.42, 0.38])
      feet.push(part(fox, 2, x, 0.31, side * 0.18, 0.18, 0.53, 0.18));
  }
  // Rabbits and deer beside the piste (#153 SNOW GARDEN). Scenery only:
  // they stand clear of every line and never touch the physics. A rabbit
  // hops on the spot, a deer lifts its head now and then.
  const animals = (full ? (r.course.animals ?? []) : []).map((a, i) => {
    const g = new T.Group();
    scene.add(g);
    g.position.set(a.x, r.ground(a.x, a.z), a.z);
    // Facing the piste.
    g.rotation.y = a.x < 0 ? -0.4 : Math.PI + 0.4;
    let head: T.Object3D;
    if (a.kind === "rabbit") {
      g.scale.setScalar(1.25);
      part(g, 7, 0, 0.3, 0, 0.34, 0.28, 0.26, ball);
      head = part(g, 7, 0.3, 0.55, 0, 0.19, 0.18, 0.17, ball);
      for (const side of [-1, 1])
        part(head, 7, 0.1, 1.3, side * 0.35, 0.22, 1.3, 0.3, ball);
      part(head, 2, 0.95, 0.15, 0, 0.12, 0.12, 0.12, ball);
      part(g, 7, -0.35, 0.36, 0, 0.1, 0.1, 0.1, ball);
    } else {
      part(g, 6, 0, 1.15, 0, 1.25, 0.55, 0.5);
      for (const x of [-0.48, 0.48])
        for (const side of [-1, 1]) part(g, 6, x, 0.45, side * 0.17, 0.11, 0.95, 0.11);
      part(g, 6, 0.62, 1.55, 0, 0.22, 0.6, 0.22).rotation.z = -0.5;
      head = new T.Group();
      head.position.set(0.82, 1.85, 0);
      g.add(head);
      part(head, 6, 0.18, 0, 0, 0.42, 0.22, 0.22);
      part(head, 2, 0.42, -0.02, 0, 0.07, 0.07, 0.07, ball);
      for (const side of [-1, 1]) {
        part(head, 2, -0.02, 0.32, side * 0.14, 0.05, 0.45, 0.05).rotation.x = side * 0.35;
        part(head, 2, 0.05, 0.5, side * 0.24, 0.2, 0.05, 0.05);
      }
      part(g, 7, -0.66, 1.25, 0, 0.1, 0.18, 0.16);
    }
    return { ...a, g, head, phase: i * 1.7 };
  });
  function animate() {
    for (const a of animals) {
      const near = Math.abs(a.z - r.z) < 160;
      a.g.visible = near;
      if (!near || r.options.lowMotion) continue;
      const t = r.time + a.phase;
      if (a.kind === "rabbit")
        a.g.position.y =
          r.ground(a.x, a.z) + Math.max(0, Math.sin(t * 5)) * 0.28 * (Math.sin(t * 0.7) > 0 ? 1 : 0);
      else a.head.rotation.z = Math.sin(t * 0.6) > 0.6 ? 0.5 : 0;
    }
  }
  const reward = new T.Group();
  scene.add(reward);
  const halves = [-1, 1].map((side) =>
    part(
      reward,
      3,
      0,
      0,
      0,
      0.54,
      0.54,
      0.54,
      new T.SphereGeometry(1, 18, 12, side < 0 ? 0 : Math.PI, Math.PI),
    ),
  );
  const paper = Array.from({ length: 56 }, (_, i) =>
    part(reward, i % 6, 0, 0, 0, 0.055, i % 4 === 0 ? 0.43 : 0.13, 0.025),
  );
  function drawRavine() {
    const edges = [
      [-half, start],
      [0, start],
      [half, start],
      [half, end],
      [0, end],
      [-half, end],
      [-half, start],
    ];
    for (let i = 1; i < edges.length; i++) {
      const [x, z] = edges[i - 1],
        [u, v] = edges[i];
      const y = r.ground(x, z),
        w = r.ground(u, v);
      const geo = new T.BufferGeometry();
      geo.setAttribute(
        "position",
        new T.Float32BufferAttribute(
          [x, y, z, u, w, v, x, y - 12, z, u, w - 12, v],
          3,
        ),
      );
      geo.setAttribute(
        "color",
        new T.Float32BufferAttribute(
          [1, 1, 1, 1, 1, 1, 0.06, 0.13, 0.25, 0.06, 0.13, 0.25],
          3,
        ),
      );
      geo.setIndex([0, 1, 2, 2, 1, 3]);
      scene.add(new T.Mesh(geo, ice));
    }
  }
  function markRavine() {
    part(scene, 2, 0, r.ground(0, start) - 12, 105, 20, 0.1, 10);
    for (const side of [-1, 1]) {
      for (const z of [start, end]) {
        const x = side * half,
          y = r.ground(x, z);
        part(scene, 2, x, y + 1, z, 0.11, 2, 0.11);
        part(scene, 4, x + side * 0.65, y + 1.6, z, 1.3, 0.65, 0.1);
        part(scene, 1, x + side * 0.65, y + 1.6, z, 1.3, 0.1, 0.12);
      }
      for (let i = 0; i < 10; i++) {
        const x = side * (i + 0.5);
        part(scene, 5, x, r.ground(x, start), start, 0.99, 0.22, 0.42);
        part(scene, 1, x, r.ground(x, end), end, 1, 0.19, 0.33);
      }
    }
  }
  // Full course: the fox starts across when the skier is 95 m short of its
  // line and bolts away at 11 m. It runs on the race clock, so pausing
  // freezes it and a retry starts it over.
  const runs = r.course.foxes.map((c) => ({
    ...c,
    from: -1,
    escape: undefined as { x: number; at: number; sign: number } | undefined,
  }));
  let clock = 0;
  function scenery() {
    if (r.time < clock)
      for (const run of runs) {
        run.from = -1;
        run.escape = undefined;
      }
    clock = r.time;
    const run = runs.find((c) => r.z < c.z + 9 && c.z - r.z < 125) ?? runs[0];
    if (run.from < 0 && r.z >= run.z - 95) run.from = r.time;
    const elapsed = run.from < 0 ? 0 : r.time - run.from;
    let x = run.escape
      ? run.escape.x + run.escape.sign * (r.time - run.escape.at) * 23
      : run.sign * (-31 + elapsed * 8.6);
    x = Math.max(-r.half - 13, Math.min(r.half + 13, x));
    if (!run.escape && elapsed > 0 && Math.hypot(r.x - x, r.z - run.z) < 11)
      run.escape = { x, at: r.time, sign: Math.sign(x - r.x) || run.sign };
    return { x, z: run.z, sign: run.escape?.sign ?? run.sign, elapsed };
  }
  let elapsed = 0;
  let resetPose: (() => void) | undefined;
  return (
    dt: number,
    skier: T.Group,
    body: T.Group,
    camera: T.PerspectiveCamera,
    shadow: T.Object3D,
  ) => {
    animate();
    const f = full ? scenery() : r.fox;
    fox.visible = full
      ? f.elapsed > 0 && Math.abs(f.z - r.z) < 125 && r.z < f.z + 9
      : Math.abs(f.z - r.z) < 125 && r.z < 278;
    fox.position.set(
      f.x,
      r.ground(f.x, f.z) + 0.26 * Math.abs(Math.sin(f.elapsed * 10)),
      f.z,
    );
    fox.rotation.y = f.sign < 0 ? Math.PI : 0;
    tail.rotation.z = -0.2 + 0.15 * Math.sin(f.elapsed * 10);
    feet.forEach(
      (foot, i) =>
        (foot.rotation.z = Math.sin(f.elapsed * 10 + i * Math.PI) * 0.65),
    );
    if (!full) shadow.visible = !overGap(r.x, r.z);
    const won = r.phase === "finished";
    reward.visible = won;
    elapsed = won ? elapsed + dt : 0;
    if (!won) {
      resetPose?.();
      resetPose = undefined;
      return;
    }
    if (!resetPose) {
      const neutral = body.children
        .slice(0, 6)
        .map((o) => ({ o, p: o.position.clone(), q: o.quaternion.clone() }));
      resetPose = () =>
        neutral.forEach(({ o, p, q }) => {
          o.position.copy(p);
          o.quaternion.copy(q);
        });
    }
    const low = r.options.lowMotion;
    const t = low ? 2 : elapsed,
      turn = Math.min(1, t / 1.15),
      ease = turn * turn * (3 - 2 * turn);
    const rise = Math.min(1, Math.max(0, (t - 0.68) * 2.6));
    const y = r.ground(r.x, r.z);
    skier.position.y = y + 0.07 + (low ? 0 : Math.sin(turn * Math.PI) * 0.8);
    skier.rotation.set(0, Math.PI * ease, 0);
    body.position.set(0, 1.03, 0);
    body.rotation.set(0.04, 0, 0);
    for (const side of [-1, 1]) {
      const arm = body.children[side < 0 ? 0 : 3],
        glove = body.children[side < 0 ? 1 : 4],
        pole = body.children[side < 0 ? 2 : 5];
      const angle = side * (0.45 + rise * 2.1);
      arm.rotation.z = angle;
      arm.position.set(
        side * 0.32 + 0.22 * Math.sin(angle),
        0.56 - 0.22 * Math.cos(angle),
        0.04,
      );
      glove.position.set(
        side * 0.32 + 0.49 * Math.sin(angle),
        0.56 - 0.49 * Math.cos(angle),
        0.14,
      );
      pole.position.copy(glove.position);
      pole.position.x += side * 0.28;
      pole.position.y -= 0.59;
      pole.position.z -= 0.26;
      pole.rotation.set(0.43, 0, side * 0.44);
    }
    camera.clearViewOffset();
    // Full course on a portrait screen: stand further back and aim below the
    // skier, so skier and kusudama sit between the HUD and the finish card.
    const portrait = full && camera.aspect < 0.84;
    const back = portrait ? 2.1 : 1;
    camera.position.set(r.x, y + 3.8 * back, r.z + (-8 + ease * 3.3) * back);
    camera.lookAt(r.x, y + 1.03 - (portrait ? 2.3 : 0), r.z);
    reward.position.set(r.x, y + 3.15, r.z + 0.4);
    const split = Math.min(1, t * 2);
    halves.forEach((o, i) => {
      o.position.set((i ? 1 : -1) * split * 1.35, 0.2 * split, 0);
      o.rotation.x = split * 1.3;
      o.visible = t < 1.9 && !low;
    });
    paper.forEach((o, i) => {
      const age = Math.max(0, t - 0.12 - (i % 5) * 0.05);
      o.visible = low ? i < 10 : age < 2.6;
      o.position.set(
        (i % 2 ? 1 : -1) * (0.35 + age * (0.6 + (i % 9) * 0.2)),
        age * (1.8 + (i % 7) * 0.52) - 2.7 * age * age,
        Math.sin(i * 4) * 0.87,
      );
      o.rotation.set(age * 7, i + age * 4, age * 5 + i);
    });
  };
}
