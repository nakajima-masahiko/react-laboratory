import type { WaySign } from "./courses";
import { alpine as p } from "./palette";

// The pictures on the signs of a birch wood, white on the colour of the
// board: each about 230 wide and 150 high, round (0, 0).
type Pen = CanvasRenderingContext2D;
const dot = (c: Pen, x: number, y: number, w: number, h = w, turn = 0) => {
  c.beginPath();
  c.ellipse(x, y, w, h, turn, 0, 2 * Math.PI);
  c.fill();
};
const line = (c: Pen, wide: number, ...points: [number, number][]) => {
  c.lineWidth = wide;
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  c.stroke();
};
// A birch: a pale trunk with dark rings.
const trunk = (c: Pen, x: number, y: number, long: number, wide: number, flat = false) => {
  c.save();
  c.translate(x, y);
  if (flat) c.rotate(Math.PI / 2);
  c.fillStyle = p.birch;
  c.beginPath();
  c.roundRect(-wide / 2, -long / 2, wide, long, wide / 3);
  c.fill();
  c.fillStyle = p.dark;
  for (let v = -long / 2 + 14, i = 0; v < long / 2 - 6; v += 24, i++) c.fillRect(i % 2 ? 0 : -wide / 2, v, wide / 2, 5);
  c.restore();
};

export const pictures: Record<NonNullable<WaySign["boards"][number]["picture"]>, (c: Pen, ground: string) => void> = {
  // Off a ramp and over a fallen birch.
  jump: (c) => {
    c.beginPath();
    for (const [x, y] of [[-118, 74], [-52, 34], [-46, 74]]) c.lineTo(x, y);
    c.fill();
    trunk(c, 34, 60, 104, 26, true);
    dot(c, 34, -58, 16);
    line(c, 24, [20, -36], [-2, -8]);
    line(c, 15, [-2, -8], [28, 0], [10, 20]);
    line(c, 10, [24, -30], [56, -20]);
    line(c, 9, [-34, 26], [62, 14], [74, 6]);
  },
  // A broad bend between the trees.
  round: (c) => {
    c.lineWidth = 34;
    c.beginPath();
    c.moveTo(34, 76);
    c.bezierCurveTo(30, 26, -72, 40, -62, -4);
    c.bezierCurveTo(-54, -36, 20, -20, 22, -66);
    c.stroke();
    for (const [x, y, s] of [[-108, 34, 0.9], [84, 8, 1.1], [-34, -38, 0.7]]) {
      trunk(c, x, y + 26 * s, 60 * s, 13 * s);
      c.fillStyle = p.frost;
      dot(c, x, y - 18 * s, 27 * s, 24 * s);
    }
  },
  owl: (c, ground) => {
    // Its wings spread, the round face in front.
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(s * 30, -22);
      c.quadraticCurveTo(s * 84, -66, s * 128, -34);
      for (const [x, y] of [[112, -8], [100, -14], [92, 14], [78, 6], [66, 32], [30, 34]]) c.lineTo(s * x, y);
      c.fill();
    }
    dot(c, 0, 20, 46, 54);
    dot(c, 0, -20, 58, 50);
    c.fillStyle = p.owl;
    for (const s of [-1, 1]) dot(c, s * 24, -20, 25, 30, s * 0.15);
    c.fillStyle = p.white;
    for (const s of [-1, 1]) dot(c, s * 24, -20, 18);
    c.fillStyle = p.dark;
    for (const s of [-1, 1]) dot(c, s * 22, -19, 11);
    c.fillStyle = p.amber;
    dot(c, 0, 4, 7, 12);
    c.strokeStyle = ground;
    for (const [x, y] of [[-16, 38], [16, 38], [0, 52]]) line(c, 5, [x - 8, y - 4], [x, y + 4], [x + 8, y - 4]);
  },
  bell: (c) => {
    c.fillStyle = c.strokeStyle = p.amber;
    dot(c, 0, -62, 11);
    dot(c, 0, 58, 14);
    c.beginPath();
    c.moveTo(-58, 46);
    c.quadraticCurveTo(-34, 28, -34, -10);
    c.bezierCurveTo(-34, -70, 34, -70, 34, -10);
    c.quadraticCurveTo(34, 28, 58, 46);
    c.closePath();
    c.fill();
    // Notes on both sides.
    c.fillStyle = c.strokeStyle = p.white;
    dot(c, -104, 24, 14, 11, -0.3);
    line(c, 7, [-92, 22], [-92, -34], [-74, -22]);
    dot(c, 82, 8, 14, 11, -0.3);
    dot(c, 122, 0, 14, 11, -0.3);
    line(c, 7, [94, 6], [94, -48], [134, -56], [134, -2]);
  },
};
