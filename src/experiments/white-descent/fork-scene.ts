import * as T from "three";
import type { Fork } from "./bear-tricks";
import type { WaySign } from "./courses";
import type { Descent } from "./engine";
import { alpine as p } from "./palette";
import { pictures } from "./sign-pictures";

// Where a course divides: the forest road, packed snow between low posts, and
// a sign for each way.
export const dims = { clear: 1, snowfall: 0.92, dusk: 0.72, night: 0.42 };

type Board = WaySign["boards"][number];
// How high a sign is for its width, with a picture and without.
const heightOf = ({ picture }: Board) => (picture ? 312 : 224);
function board({ text, side, calm, picture }: Board) {
  const right = side > 0,
    high = heightOf({ text, side, picture }),
    colour = calm ? p.pine : p.coral;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = high;
  const c = canvas.getContext("2d")!;
  c.fillStyle = p.white;
  c.fillRect(0, 0, 512, high);
  c.fillStyle = colour;
  c.fillRect(12, 12, 488, high - 24);
  c.fillStyle = p.white;
  c.textAlign = "center";
  c.textBaseline = "middle";
  if (picture) {
    c.save();
    c.translate(side ? (right ? 190 : 322) : 256, 112);
    c.lineJoin = c.lineCap = "round";
    c.strokeStyle = p.white;
    pictures[picture](c, colour);
    c.restore();
    c.font = "900 78px sans-serif";
    c.fillText(text, 256, 252, 460);
  } else {
    c.font = `700 ${Math.min(132, 330 / text.length)}px "Hiragino Sans", "Noto Sans JP", sans-serif`;
    c.fillText(text, side ? (right ? 188 : 324) : 256, 118);
  }
  if (side) {
    // The arrow, on the side of the way.
    c.translate(right ? 418 : 94, 112);
    if (!right) c.scale(-1, 1);
    c.beginPath();
    for (const [x, y] of [[-56, -20], [0, -20], [0, -58], [58, 0], [0, 58], [0, 20], [-56, 20]]) c.lineTo(x, y);
    c.fill();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  // The course is drawn mirrored in x; turn the text back.
  map.wrapS = T.RepeatWrapping;
  map.repeat.x = -1;
  return map;
}

export function forkScenery(scene: T.Scene, r: Descent, fork: Fork, materials: T.Material[]) {
  const dim = dims[r.course.weather ?? "clear"];
  const own = <M extends T.Material>(m: M) => (materials.push(m), m);
  const wood = own(new T.MeshLambertMaterial({ color: p.bark })),
    cap = own(new T.MeshLambertMaterial({ color: p.white })),
    mark = own(new T.MeshLambertMaterial({ color: p.gold }));
  // The road: strips along it, groomed, so that its bends show from afar.
  const from = fork.signs - 14,
    to = fork.to - 8,
    rows = Math.round((to - from) / 2),
    across = 16;
  const at: number[] = [],
    tint: number[] = [],
    index: number[] = [],
    light = new T.Color(p.white),
    line = new T.Color(p.sky),
    c = new T.Color();
  const middle = (z: number) => fork.road(Math.max(fork.split, Math.min(fork.join, z)));
  for (let i = 0; i <= rows; i++) {
    const z = from + ((to - from) * i) / rows,
      // It opens from nothing and runs out the same way.
      open = Math.min(1, (z - from) / 14, (to - z) / 24);
    for (let k = 0; k <= across; k++) {
      const x = middle(z) + (k / across - 0.5) * 2 * (fork.half - 0.4) * open;
      at.push(x, r.ground(x, z) + 0.05, z);
      c.copy(light).lerp(line, k % 2 ? 0.62 : 0.24).multiplyScalar(dim);
      tint.push(c.r, c.g, c.b);
      if (i < rows && k < across) {
        const a = i * (across + 1) + k,
          b = a + across + 1;
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(at, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
  g.setIndex(index);
  scene.add(
    new T.Mesh(
      g,
      own(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })),
    ),
  );
  // Low posts along both edges, a yellow band and a cap of snow on each.
  const box = new T.BoxGeometry(1, 1, 1),
    spots: [number, number][] = [];
  for (let z = fork.split + 4; z < fork.join; z += 11) for (const side of [-1, 1]) spots.push([middle(z) + side * fork.half, z]);
  const o = new T.Object3D();
  for (const [material, up, w, h] of [
    [wood, 0.55, 0.16, 1.3],
    [mark, 0.95, 0.19, 0.2],
    [cap, 1.24, 0.24, 0.12],
  ] as const) {
    const m = new T.InstancedMesh(box, material, spots.length);
    spots.forEach(([x, z], i) => {
      o.position.set(x, r.ground(x, z) + up, z);
      o.scale.set(w, h, w);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.frustumCulled = false;
    scene.add(m);
  }
  signScenery(scene, r, [
    {
      x: fork.between - 1,
      z: fork.signs,
      boards: [
        { text: "林道", side: -1, calm: true },
        { text: "近道", side: 1 },
      ],
      hint: "",
    },
  ], materials);
}

/** Signs side by side where ways part, or one before a stretch, high enough to ski under. */
export function signScenery(scene: T.Scene, r: Descent, signs: readonly WaySign[], materials: T.Material[]) {
  const dim = dims[r.course.weather ?? "clear"];
  const own = <M extends T.Material>(m: M) => (materials.push(m), m);
  const wood = own(new T.MeshLambertMaterial({ color: p.bark })),
    cap = own(new T.MeshLambertMaterial({ color: p.white })),
    box = new T.BoxGeometry(1, 1, 1);
  const W = 6.4,
    LOW = 2.3;
  for (const { sign, ...b } of signs.flatMap((sign) => sign.boards.map((b) => ({ ...b, sign })))) {
    const { side } = b,
      H = (W * heightOf(b)) / 512,
      face = new T.PlaneGeometry(W, H),
      x = sign.x + side * (W / 2 + 0.5),
      z = sign.z,
      y = r.ground(x, z) + LOW + H / 2;
    const map = board(b),
      m = new T.Mesh(face, own(new T.MeshBasicMaterial({ map, color: new T.Color(dim, dim, dim) })));
    m.material.addEventListener("dispose", () => map.dispose());
    m.position.set(x, y, z);
    m.rotation.y = Math.PI;
    scene.add(m);
    const put = (material: T.Material, dx: number, dy: number, w: number, h: number, d: number) => {
      const part = new T.Mesh(box, material);
      part.position.set(x + dx, y + dy, z + 0.2);
      part.scale.set(w, h, d);
      scene.add(part);
    };
    for (const dx of [-W / 2 + 0.5, W / 2 - 0.5]) put(wood, dx, -(LOW + 0.4) / 2, 0.24, LOW + H + 0.4, 0.24);
    put(wood, 0, 0, W, H, 0.1);
    put(cap, 0, H / 2 + 0.12, W + 0.3, 0.26, 0.5);
  }
}
