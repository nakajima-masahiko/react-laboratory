import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const D2R = Math.PI / 180;
const DOWN = new THREE.Vector3(0, -1, 0);

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const ease = (t: number) => t * t * (3 - 2 * t);
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** 位相差を -0.5〜0.5 に折り返す */
export const wrapPhase = (x: number) => x - Math.round(x);

/** [位相, 値] の点列をなめらかに補間する */
export type Keyframes = [number, number][];
export function keyframe(points: Keyframes, x: number): number {
  for (let i = 1; i < points.length; i++) {
    if (x <= points[i][0]) {
      const [x0, y0] = points[i - 1], [x1, y1] = points[i];
      return y0 + (y1 - y0) * ease((x - x0) / (x1 - x0));
    }
  }
  return points[points.length - 1][1];
}

/** 決まった並びを返す乱数（木や花の配置を毎回同じにする） */
export function createRandom(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export const material = (color: number, options: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.78, ...options });

export function mesh(geometry: THREE.BufferGeometry, mat: THREE.Material) {
  const object = new THREE.Mesh(geometry, mat);
  object.castShadow = true;
  return object;
}

export function ellipsoid(sx: number, sy: number, sz: number, mat: THREE.Material, segments = 20) {
  const object = mesh(new THREE.SphereGeometry(1, segments, Math.round(segments * 0.7)), mat);
  object.scale.set(sx, sy, sz);
  return object;
}

/** 根元(y0)から先(y1)へ -Y 方向に伸びる先細りの円柱。aim() で関節間に向ける */
export function taper(r0: number, r1: number, y0: number, y1: number, mat: THREE.Material) {
  const length = y1 - y0;
  const geometry = new THREE.CylinderGeometry(r0, r1, length, 16);
  geometry.translate(0, -(y0 + length / 2), 0);
  return mesh(geometry, mat);
}

/** -Y を from→to に向けて置く */
export function aim(object: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) {
  object.position.copy(from);
  object.quaternion.setFromUnitVectors(DOWN, to.clone().sub(from).normalize());
}

/** 2本の骨のIK。届かないときは先端を根元側へ引き寄せる */
export function twoBoneIK(root: THREE.Vector3, target: THREE.Vector3, a: number, b: number, pole: THREE.Vector3) {
  const end = target.clone();
  const d = end.clone().sub(root);
  let length = d.length();
  const reach = a + b - 1e-4;
  if (length > reach) { d.setLength(reach); end.copy(root).add(d); length = reach; }
  const dir = d.clone().normalize();
  const cos = clamp((a * a + length * length - b * b) / (2 * a * length), -1, 1);
  const along = a * cos, height = Math.sqrt(Math.max(0, a * a - along * along));
  const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  return { mid: root.clone().addScaledVector(dir, along).addScaledVector(side, height), end };
}

/** 8の字の散歩道。弧長 s から位置と進行方向を返す */
export function createFigureEight() {
  const count = 2400, points: THREE.Vector2[] = [], lengths = [0];
  for (let i = 0; i <= count; i++) { const u = i / count * TAU; points.push(new THREE.Vector2(4.4 * Math.sin(u), 2.9 * Math.sin(2 * u))); }
  for (let i = 1; i <= count; i++) lengths.push(lengths[i - 1] + points[i].distanceTo(points[i - 1]));
  const total = lengths[count];
  return (distance: number) => {
    const s = ((distance % total) + total) % total;
    let lo = 0, hi = count;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (lengths[m] <= s) lo = m; else hi = m; }
    const t = (s - lengths[lo]) / (lengths[hi] - lengths[lo] || 1);
    const d = points[hi].clone().sub(points[lo]);
    return { p: points[lo].clone().lerp(points[hi], t), heading: Math.atan2(d.x, d.y) };
  };
}
export type PathSampler = ReturnType<typeof createFigureEight>;
