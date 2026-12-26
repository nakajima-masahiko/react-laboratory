import * as T from "three";
import type { Descent } from "./engine";
import { dims } from "./fork-scene";
import { alpine as p } from "./palette";

// Road signs that warn of bears: an amber diamond with a picture, and what it
// means on a plate below. They stand beside the way and stop nobody.
type Picture = (c: CanvasRenderingContext2D) => void;
const dot = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h = w, turn = 0) => {
  c.beginPath();
  c.ellipse(x, y, w, h, turn, 0, 2 * Math.PI);
  c.fill();
};
const stick = (c: CanvasRenderingContext2D, wide: number, ...points: [number, number][]) => {
  c.lineWidth = wide;
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  c.stroke();
};
// Each about 200 wide, round (0, 0).
const walking: Picture = (c) => {
  dot(c, 14, -8, 82, 44);
  dot(c, -34, -26, 42, 36);
  dot(c, -88, -14, 32, 27);
  dot(c, -114, -4, 18, 13);
  dot(c, -76, -42, 11);
  for (const [x, on] of [[-52, -14], [-20, 8], [44, -8], [76, 12]]) stick(c, 27, [x, 10], [x + on, 40], [x + on - 7, 64]);
};
const face: Picture = (c) => {
  for (const s of [-1, 1]) dot(c, s * 60, -56, 28);
  dot(c, 0, 0, 84, 74);
  c.fillStyle = p.amber;
  dot(c, 0, 28, 38, 29);
  for (const s of [-1, 1]) dot(c, s * 34, -14, 9);
  c.fillStyle = p.ink;
  dot(c, 0, 16, 15, 11);
  stick(c, 6, [0, 20], [0, 38]);
};
const throwing: Picture = (c) => {
  dot(c, 14, 34, 50, 48);
  dot(c, 2, -34, 40, 36);
  for (const s of [-1, 1]) dot(c, 2 + s * 28, -66, 13);
  stick(c, 24, [44, 10], [78, -30], [70, -62]);
  stick(c, 24, [-20, 16], [-60, 0]);
  for (const s of [-1, 1]) stick(c, 28, [14 + s * 24, 66], [6 + s * 52, 78]);
  c.fillStyle = p.white;
  dot(c, 66, -88, 25);
  c.lineWidth = 6;
  c.stroke();
};
const signs: [string, Picture][] = [
  ["BEWARE OF BEARS", walking],
  ["BEAR CROSSING", face],
  ["CAUTION: CUBS", throwing],
];
const WIDE = 512,
  HIGH = 640;
function board(text: string, picture: Picture) {
  const canvas = document.createElement("canvas");
  canvas.width = WIDE;
  canvas.height = HIGH;
  const c = canvas.getContext("2d")!;
  c.lineJoin = c.lineCap = "round";
  c.save();
  c.translate(WIDE / 2, 250);
  c.save();
  c.rotate(Math.PI / 4);
  for (const [half, colour] of [[172, p.ink], [160, p.amber]] as const) {
    c.fillStyle = colour;
    c.beginPath();
    c.roundRect(-half, -half, 2 * half, 2 * half, 26);
    c.fill();
  }
  c.restore();
  c.fillStyle = c.strokeStyle = p.ink;
  c.scale(1.12, 1.12);
  picture(c);
  c.restore();
  c.fillStyle = p.ink;
  c.beginPath();
  c.roundRect(4, 500, WIDE - 8, 132, 18);
  c.fill();
  c.fillStyle = p.amber;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = "900 80px sans-serif";
  c.fillText(text, WIDE / 2, 570, WIDE - 44);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  // The course is drawn mirrored in x; turn the text back.
  map.wrapS = T.RepeatWrapping;
  map.repeat.x = -1;
  return map;
}

export function warningScenery(scene: T.Scene, r: Descent, spots: readonly { x: number; z: number }[], materials: T.Material[]) {
  const dim = dims[r.course.weather ?? "clear"],
    W = 3.6,
    H = (W * HIGH) / WIDE,
    LOW = 1.1;
  const wood = new T.MeshLambertMaterial({ color: p.bark }),
    cap = new T.MeshLambertMaterial({ color: p.white, flatShading: true });
  materials.push(wood, cap);
  const plane = new T.PlaneGeometry(W, H),
    box = new T.BoxGeometry(1, 1, 1),
    heap = new T.IcosahedronGeometry(1, 1);
  const boards = signs.map(([text, picture]) => {
    const map = board(text, picture),
      m = new T.MeshBasicMaterial({ map, alphaTest: 0.5, color: new T.Color(dim, dim, dim) });
    m.addEventListener("dispose", () => map.dispose());
    materials.push(m);
    return m;
  });
  spots.forEach(({ x, z }, i) => {
    const y = r.ground(x, z),
      group = new T.Group();
    group.position.set(x, y, z);
    // Each a little askew in the snow.
    group.rotation.z = 0.05 * (i % 2 ? -1 : 1);
    const m = new T.Mesh(plane, boards[i % boards.length]);
    m.position.y = LOW + H / 2;
    m.rotation.y = Math.PI;
    group.add(m);
    const put = (g: T.BufferGeometry, material: T.Material, at: [number, number, number], size: [number, number, number]) => {
      const b = new T.Mesh(g, material);
      b.position.set(...at);
      b.scale.set(...size);
      group.add(b);
    };
    put(box, wood, [0, (LOW + H) / 2 - 0.4, 0.14], [0.22, LOW + H - 0.4, 0.2]);
    put(heap, cap, [0, LOW + H - 0.12, 0.05], [0.42, 0.16, 0.24]);
    put(heap, cap, [0, 0, 0], [0.9, 0.32, 0.7]);
    scene.add(group);
  });
}
