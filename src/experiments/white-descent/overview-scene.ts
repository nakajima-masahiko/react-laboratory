import * as T from "three";
import type { Course } from "./courses";
import type { Descent } from "./engine";
import { alpine as p } from "./palette";
import { gateState, type GateState, type Marks, type Point } from "./ride-map";

// The pause card's 3D map: the whole course as a small model of its
// mountain, start at the upper left and finish at the lower right, as on
// the flat map. It has a renderer of its own, draws only when something
// changes, and reads the run without touching it.
//
// The model is not to scale, or a course fourteen times as long as it is
// wide would be a thread: x runs down the course, z to the skier's right.
const LONG = 10;
const WIDE = 3.1;
const FALL = 2.8;
// Snow shown past the boundary (m), and how much relief is kept there.
const BORDER = 26;
const RELIEF = 42;

export type OverviewView = {
  /** Where a place on the course is on the screen, in CSS px. */
  spot: (at: Point) => { x: number; y: number };
  width: number;
  height: number;
};
const gateColour: Record<GateState, string> = {
  passed: "#2e9d62",
  missed: "#d23c3c",
  next: p.coral,
  later: "#6d8793",
};

export function mountOverview(
  host: HTMLElement,
  run: {
    race: Descent;
    course: Course;
    marks: Marks;
    gates: boolean;
    path: readonly Point[];
  },
  onDraw: (view: OverviewView) => void,
  onLost: () => void,
) {
  const { race, course, marks, gates, path } = run;
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.appendChild(renderer.domElement);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(26, 1, 0.1, 100);
  scene.add(new T.HemisphereLight(p.white, "#9db9cc", 2.1));
  const sun = new T.DirectionalLight("#fff8ec", 1.5);
  sun.position.set(-5, 6, -3);
  scene.add(sun);

  const { half, length } = marks;
  const edge = half + BORDER,
    end = length + 30;
  const along = LONG / length,
    across = WIDE / 2 / edge;
  const middle = (z: number) => course.centre?.(z) ?? 0;
  const top = race.ground(middle(0), 0);
  const fall = FALL / Math.max(1, top - race.ground(middle(length), length));
  const place = (x: number, z: number, up = 0) => {
    const line = race.ground(middle(z), z);
    const relief = Math.max(-RELIEF, Math.min(RELIEF, race.ground(x, z) - line));
    return new T.Vector3(
      z * along - LONG / 2,
      (line - top) * fall + relief * across + FALL / 2 + up,
      x * across,
    );
  };

  const own: { dispose: () => void }[] = [];
  const keep = <D extends { dispose: () => void }>(it: D) => {
    own.push(it);
    return it;
  };
  const paint = (color: string) => keep(new T.MeshLambertMaterial({ color, flatShading: true }));

  // The snow, on the engine's own 10 m rows.
  const columns = Math.ceil((2 * edge) / 3.5),
    rows = Math.ceil(end / 10);
  const at: number[] = [],
    tint: number[] = [],
    faces: number[] = [];
  const colour = new T.Color();
  const outline: T.Vector3[] = [];
  for (let r = 0; r <= rows; r++)
    for (let c = 0; c <= columns; c++) {
      const x = -edge + (2 * edge * c) / columns,
        z = (end * r) / rows,
        v = place(x, z);
      at.push(v.x, v.y, v.z);
      if (c === 0 || c === columns) outline.push(v);
      const kind = course.snow(x, z);
      colour.set(Math.abs(x) > half ? "#b9d0dd" : kind === "ice" ? "#b5dcef" : kind === "powder" ? "#e6eff3" : p.white);
      tint.push(colour.r, colour.g, colour.b);
      if (r < rows && c < columns) {
        const a = r * (columns + 1) + c,
          b = a + columns + 1;
        faces.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  const snow = keep(new T.BufferGeometry());
  snow.setAttribute("position", new T.Float32BufferAttribute(at, 3));
  snow.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
  snow.setIndex(faces);
  snow.computeVertexNormals();
  scene.add(
    new T.Mesh(
      snow,
      keep(new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide })),
    ),
  );
  // The cut sides of the model, down to a base that falls with the course.
  const wall: number[] = [];
  const deep = (v: T.Vector3) => (-v.x / LONG) * FALL - 0.5;
  const panel = (a: T.Vector3, b: T.Vector3) => {
    const c = [a.x, Math.min(a.y, deep(a)), a.z],
      d = [b.x, Math.min(b.y, deep(b)), b.z];
    wall.push(a.x, a.y, a.z, ...c, b.x, b.y, b.z, b.x, b.y, b.z, ...c, ...d);
  };
  for (let r = 0; r < rows; r++)
    for (const side of [0, 1]) panel(outline[2 * r + side], outline[2 * r + 2 + side]);
  for (const r of [0, rows])
    for (let c = 0; c < columns; c++) {
      const i = (r * (columns + 1) + c) * 3;
      panel(new T.Vector3(...at.slice(i, i + 3)), new T.Vector3(...at.slice(i + 3, i + 6)));
    }
  const sides = keep(new T.BufferGeometry());
  sides.setAttribute("position", new T.Float32BufferAttribute(wall, 3));
  sides.computeVertexNormals();
  scene.add(
    new T.Mesh(sides, keep(new T.MeshLambertMaterial({ color: "#a9c3d3", side: T.DoubleSide }))),
  );

  // Trees and rocks, larger than life. Woods line the border as they do in
  // the game, except where the mountain falls away into cloud.
  const box = keep(new T.BoxGeometry(1, 1, 1));
  const still = new T.Object3D();
  const crowd = (geometry: T.BufferGeometry, color: string, spots: readonly Point[], size: number, up: number) => {
    const all = keep(new T.InstancedMesh(keep(geometry), paint(color), spots.length));
    spots.forEach(({ x, z }, i) => {
      still.position.copy(place(x, z, up));
      still.scale.setScalar(size * (0.8 + ((i * 7) % 5) / 10));
      still.updateMatrix();
      all.setMatrixAt(i, still.matrix);
    });
    scene.add(all);
  };
  const woods = course.clouds
    ? []
    : Array.from({ length: Math.floor(length / 11) }, (_, i) => ({
        x: (i % 2 ? 1 : -1) * (half + 9 + ((i * 37) % 14)),
        z: 8 + i * 11,
      })).filter(({ x, z }) => !course.lake?.(x, z));
  crowd(new T.ConeGeometry(0.42, 1.25, 6), p.pine, [...marks.trees, ...woods], 0.15, 0.08);
  crowd(new T.DodecahedronGeometry(0.5), p.bark, marks.rocks, 0.11, 0.03);

  const bar = (material: T.Material, v: T.Vector3, w: number, h: number, d: number, turn = 0) => {
    const m = new T.Mesh(box, material);
    m.position.copy(v);
    m.scale.set(w, h, d);
    m.rotation.x = turn;
    scene.add(m);
  };
  const slope = -Math.atan(FALL / LONG);
  const flat = (material: T.Material, x: number, z: number, w: number, d: number) => {
    const m = new T.Mesh(box, material);
    m.position.copy(place(x, z, 0.015));
    m.scale.set(w, 0.03, d);
    m.rotation.z = slope;
    scene.add(m);
  };
  const dark = paint(p.zenith),
    blue = paint(p.cerulean);
  for (const c of marks.cracks)
    flat(dark, (c.left + c.right) / 2, (c.start + c.end) / 2, 0.07, (c.right - c.left) * across);
  for (const h of marks.pits) flat(dark, h.x, h.z, 0.03, h.r * 2 * across);
  const brown = marks.bears.length || marks.families.length || marks.sleepers.length ? paint(p.bear) : dark;
  for (const b of marks.bears) bar(brown, place(b.x, b.z, 0.14), 0.1, 0.28, 0.14);
  for (const f of marks.families) {
    bar(brown, place(f.x, f.z, 0.09), 0.2, 0.15, 0.13);
    for (const side of [-1, 1]) bar(brown, place(f.x + side * 5, f.z + 6, 0.05), 0.1, 0.08, 0.07);
  }
  for (const s of marks.sleepers) bar(brown, place(s.x, s.z, 0.08), 0.13, 0.15, 0.34);
  for (const s of marks.shakers) bar(brown, place(s.x, s.z - 5, 0.12), 0.09, 0.24, 0.12);
  for (const d of marks.dashers) bar(brown, place(d.x, d.z, 0.08), 0.24, 0.13, 0.1);
  if (marks.road.length) {
    const track = paint(p.white);
    for (const q of marks.road) flat(track, q.x, q.z, 6.6 * along, 2 * marks.roadHalf * across);
  }
  if (marks.monkeys.length) {
    const face = marks.cubs ? brown : paint(p.macaqueFace);
    for (const m of marks.monkeys) bar(face, place(m.x, m.z, 0.1), 0.09, 0.2, 0.12);
  }
  if (marks.bridges.length) {
    const planks = paint(p.plank);
    for (const b of marks.bridges)
      for (let z = b.start; z < b.end; z += 5) flat(planks, b.x, z + 2.5, 4 * along, 2.3 * b.half * across);
  }
  if (marks.snowmen.length) {
    crowd(new T.SphereGeometry(0.5, 8, 6), p.sky, marks.snowmen, 0.1, 0.04);
    crowd(new T.SphereGeometry(0.5, 8, 6), p.white, marks.snowmen, 0.065, 0.11);
  }
  if (marks.furrows.length) {
    crowd(new T.IcosahedronGeometry(0.5, 1), p.white, marks.furrows.map((f) => f.from), 0.24, 0.12);
    const track = paint(p.shadow);
    for (const f of marks.furrows)
      for (let i = 0; i < 12; i++)
        flat(track, f.from.x + ((f.to.x - f.from.x) * i) / 12, f.from.z + ((f.to.z - f.from.z) * i) / 12, 0.04, 4.6 * across);
    for (const s of marks.slides) {
      const x = (s[2].x + s[5].x) / 2;
      flat(track, x, (s[0].z + s[4].z) / 2, (s[4].z - s[0].z) * along, Math.abs(s[2].x - s[5].x) * across);
    }
  }
  for (const z of marks.kickers) flat(blue, 0, z, 0.06, 26 * across);

  if (gates)
    marks.gates.forEach((g, i) => {
      const state = gateState(i, race.gate, race.missed);
      const material = paint(gateColour[state]);
      const w = Math.max(0.2, g.half * across),
        tall = state === "next" ? 0.42 : 0.28;
      const foot = place(g.x, g.z);
      if (state === "missed") {
        // A cross, so that it does not rest on colour alone.
        for (const turn of [-1, 1])
          bar(material, foot.clone().setY(foot.y + 0.17), 0.05, 0.44, 0.07, (turn * Math.PI) / 4);
        return;
      }
      for (const side of [-1, 1])
        bar(material, foot.clone().add(new T.Vector3(0, tall / 2, side * w)), 0.045, tall, 0.045);
      bar(material, foot.clone().setY(foot.y + tall - 0.05), 0.045, state === "next" ? 0.15 : 0.1, 2 * w);
    });
  const ink = paint(p.ink),
    coral = paint(p.coral);
  for (const [z, material] of [
    [0, ink],
    [length, coral],
  ] as const) {
    const reach = half * 0.62;
    for (const x of [-reach, reach]) bar(material, place(x, z, 0.26), 0.06, 0.56, 0.06);
    const beam = place(middle(z), z, 0.54);
    bar(material, beam.setZ(0), 0.07, 0.12, 2 * reach * across);
  }

  // The way skied so far.
  const way: T.Vector3[] = [];
  for (const { x, z } of path) {
    const v = place(x, Math.min(z, length), 0.035);
    if (!way.length || v.distanceTo(way[way.length - 1]) > 0.04) way.push(v);
  }
  if (way.length > 1)
    scene.add(
      new T.Mesh(
        keep(new T.TubeGeometry(new T.CatmullRomCurve3(way), Math.min(900, way.length * 2), 0.024, 5)),
        keep(new T.MeshBasicMaterial({ color: p.ink })),
      ),
    );

  // The camera keeps its height and goes round the model; the model is
  // fitted to the frame again at every angle.
  const PITCH = 0.5;
  const corners = outline.flatMap((v) => [v, new T.Vector3(v.x, Math.min(v.y, deep(v)), v.z)]);
  let yaw = 0,
    placed = false,
    width = 1,
    height = 1,
    frame = 0;
  const right = new T.Vector3(),
    up = new T.Vector3(),
    back = new T.Vector3();
  const fit = () => {
    back.set(
      Math.sin(yaw) * Math.cos(PITCH),
      Math.sin(PITCH),
      Math.cos(yaw) * Math.cos(PITCH),
    );
    camera.position.copy(back);
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    camera.matrixWorld.extractBasis(right, up, back);
    // Room for the pins above the start and at both ends.
    const tanY = Math.tan((camera.fov * Math.PI) / 360) * Math.max(0.5, 1 - 24 / height),
      tanX = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect * Math.max(0.5, 1 - 16 / width);
    // Each side of the frame bounds the camera's place: the corner that
    // reaches furthest past it, seen along that side's plane.
    const far = (axis: T.Vector3, sign: number, tan: number) =>
      corners.reduce((m, v) => Math.max(m, sign * v.dot(axis) + tan * v.dot(back)), -Infinity);
    const l = far(right, -1, tanX),
      r = far(right, 1, tanX),
      b = far(up, -1, tanY),
      t = far(up, 1, tanY);
    const away = Math.max((l + r) / (2 * tanX), (b + t) / (2 * tanY));
    camera.position
      .set(0, 0, 0)
      .addScaledVector(right, (r - l) / 2)
      .addScaledVector(up, (t - b) / 2 + away * 0.012)
      .addScaledVector(back, away);
    camera.updateMatrixWorld();
  };
  const spot = ({ x, z }: Point) => {
    const v = place(x, Math.max(0, Math.min(z, end)), 0.05).project(camera);
    return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height };
  };
  const draw = () => {
    frame = 0;
    fit();
    renderer.render(scene, camera);
    renderer.domElement.dataset.yaw = yaw.toFixed(2);
    onDraw({ spot, width, height });
  };
  const ask = () => {
    frame ||= requestAnimationFrame(draw);
  };
  const size = new ResizeObserver(() => {
    if (!host.clientWidth || !host.clientHeight) return;
    width = host.clientWidth;
    height = host.clientHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    // A wide frame starts side on, a narrow one looks more along the course.
    if (!placed) yaw = Math.max(-0.25, Math.min(0.75, 1.05 - 0.45 * camera.aspect));
    placed = true;
    ask();
  });
  size.observe(host);
  const lost = (e: Event) => {
    e.preventDefault();
    onLost();
  };
  renderer.domElement.addEventListener("webglcontextlost", lost);
  return {
    turn(by: number) {
      yaw += by;
      ask();
    },
    dispose() {
      cancelAnimationFrame(frame);
      size.disconnect();
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      own.forEach((it) => it.dispose());
      renderer.dispose();
      // Phones allow only a few contexts: give this one back at once.
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
