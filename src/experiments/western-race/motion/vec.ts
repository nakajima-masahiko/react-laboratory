/** 三次元の小さな計算。右が +x、上が +y、進む向きが -z。長さの単位は m */
export type Vec3 = [number, number, number];

/** 位置と 3 本の軸。骨や鞍など、向きを持つ物の置き場所を表す */
export interface Frame { o: Vec3; x: Vec3; y: Vec3; z: Vec3 }

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
export const dist = (a: Vec3, b: Vec3): number => len(sub(a, b));
export const norm = (a: Vec3): Vec3 => scale(a, 1 / (len(a) || 1));
export const mixV = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export const D2R = Math.PI / 180;
export const TAU = Math.PI * 2;
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const frac = (v: number): number => v - Math.floor(v);

/** 前へ f、上へ h、右へ x の点 */
export const at = (f: number, h: number, x = 0): Vec3 => [x, h, -f];

/** [入力, 値] の点の間を結ぶ。soft なら点の前後をなめらかにする */
export type Curve = readonly (readonly [number, number])[];
export function curve(points: Curve, v: number, soft = false): number {
  if (v <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i];
    if (v <= x1) {
      const [x0, y0] = points[i - 1];
      return mix(y0, y1, soft ? smooth(x0, x1, v) : (v - x0) / (x1 - x0));
    }
  }
  return points[points.length - 1][1];
}

export const place = (f: Frame, p: Vec3): Vec3 => add(f.o, turn(f, p));
/** 向きだけを変える */
export const turn = (f: Frame, p: Vec3): Vec3 => add(add(scale(f.x, p[0]), scale(f.y, p[1])), scale(f.z, p[2]));
/** 枠の中での位置に直す */
export const local = (f: Frame, p: Vec3): Vec3 => {
  const d = sub(p, f.o);
  return [dot(d, f.x), dot(d, f.y), dot(d, f.z)];
};

/** 軸 axis（長さ 1）のまわりに回す */
export const spun = (v: Vec3, axis: Vec3, angle: number): Vec3 => {
  if (angle === 0) return v;
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return add(add(scale(v, c), scale(cross(axis, v), s)), scale(axis, dot(axis, v) * (1 - c)));
};

/** 鼻先が上がる向きの傾き pitch、右へ傾く roll（ラジアン） */
export function pitched(o: Vec3, pitch: number, roll = 0): Frame {
  const [c, s, cr, sr] = [Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
  const up: Vec3 = [0, c, s];
  const side: Vec3 = [1, 0, 0];
  return {
    o,
    x: add(scale(side, cr), scale(up, -sr)),
    y: add(scale(up, cr), scale(side, sr)),
    z: [0, -s, c],
  };
}

/** 骨の枠。根元 o から先へ伸びる向きが -y、横の軸が side に近い向き */
export function boneFrame(o: Vec3, end: Vec3, side: Vec3): Frame {
  const y = norm(sub(o, end));
  const x = norm(sub(side, scale(y, dot(side, y))));
  return { o, x, y, z: cross(x, y) };
}

/** 2 本の骨。届かないときは伸ばせるところまで伸ばす。pole は中間の関節が出る向き */
export function twoBone(root: Vec3, target: Vec3, a: number, b: number, pole: Vec3): { mid: Vec3; end: Vec3 } {
  const line = sub(target, root);
  const l = clamp(len(line), Math.abs(a - b) + 1e-4, a + b - 1e-5);
  const d = norm(line);
  const along = (a * a + l * l - b * b) / (2 * l);
  const out = Math.sqrt(Math.max(0, a * a - along * along));
  const side = norm(sub(pole, scale(d, dot(pole, d))));
  return { mid: add(root, add(scale(d, along), scale(side, out))), end: add(root, scale(d, l)) };
}
