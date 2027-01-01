/** 3次元ベクトルと補間の小さな道具 */
export type Vec = readonly number[];

export const vec = (x: number, y: number, z: number): Vec => [x, y, z];
export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
/** a + b * k */
export const mad = (a: Vec, b: Vec, k: number): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a: Vec) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: Vec): Vec => mul(a, 1 / (len(a) || 1));
export const mix = (a: Vec, b: Vec, k: number): Vec => mad(a, sub(b, a), k);
export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const smooth = (from: number, to: number, x: number) => {
  const k = clamp((x - from) / (to - from));
  return k * k * (3 - 2 * k);
};
export const DEG = Math.PI / 180;

/** 単位ベクトル同士の球面補間 */
export function slerp(a: Vec, b: Vec, k: number): Vec {
  const angle = Math.acos(clamp(dot(a, b), -1, 1));
  const s = Math.sin(angle);
  if (s < 1e-4) return unit(mix(a, b, k));
  return add(mul(a, Math.sin((1 - k) * angle) / s), mul(b, Math.sin(k * angle) / s));
}

/** 端点と傾きを指定するエルミート補間 */
export function hermite(p: number, q: number, m: number, n: number, h: number, u: number) {
  const u2 = u * u;
  const u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * p + (u3 - 2 * u2 + u) * h * m + (3 * u2 - 2 * u3) * q + (u3 - u2) * h * n;
}

/** [時刻, 値] の列を、行き過ぎのない滑らかな曲線でつなぐ */
export function curve(keys: number[][], t: number) {
  const last = keys.length - 1;
  if (t <= keys[0][0]) return keys[0][1];
  if (t >= keys[last][0]) return keys[last][1];
  let i = 0;
  while (t > keys[i + 1][0]) i++;
  const slope = (j: number) => {
    if (j <= 0 || j >= last) return 0;
    const a = (keys[j][1] - keys[j - 1][1]) / (keys[j][0] - keys[j - 1][0]);
    const b = (keys[j + 1][1] - keys[j][1]) / (keys[j + 1][0] - keys[j][0]);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const h = keys[i + 1][0] - keys[i][0];
  return hermite(keys[i][1], keys[i + 1][1], slope(i), slope(i + 1), h, (t - keys[i][0]) / h);
}

/** 2関節の逆運動学。根元 a と先端 c から中間関節の位置を返す */
export function solveJoint(a: Vec, c: Vec, upper: number, lower: number, pole: Vec): Vec {
  const line = sub(c, a);
  const d = Math.min(len(line), upper + lower - 1e-4);
  const n = unit(line);
  const x = (upper * upper - lower * lower + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, upper * upper - x * x));
  return mad(mad(a, n, x), unit(mad(pole, n, -dot(pole, n))), h);
}
