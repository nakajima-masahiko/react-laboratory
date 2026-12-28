/**
 * 塊をなめらかに溶け合わせた形を、骨で動く 1 枚の面に起こす。
 *
 * 形は「表面までの距離」を返す塊の集まりで書く。塊ごとに骨を決めておくと、
 * 面の頂点がどの骨にどれだけ付いていくかも、塊までの近さから自動で決まる。
 */
import * as THREE from 'three';
import type { Vec3 } from '../motion/vec';

/** 表面までの距離。内側が負 */
export type Field = (x: number, y: number, z: number) => number;
interface Blob { d: Field; k: number; bone: number; cut: boolean; c: Vec3; r: number }

const { abs, min, max, sqrt, hypot, exp } = Math;
const join = (a: number, b: number, k: number) => {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - (h * h * k) / 4;
};

export function ellipsoid(c: Vec3, r: Vec3, axes?: { x: Vec3; y: Vec3; z: Vec3 }): Field {
  return (px, py, pz) => {
    let [x, y, z] = [px - c[0], py - c[1], pz - c[2]];
    if (axes) {
      const { x: X, y: Y, z: Z } = axes;
      [x, y, z] = [x * X[0] + y * X[1] + z * X[2], x * Y[0] + y * Y[1] + z * Y[2], x * Z[0] + y * Z[1] + z * Z[2]];
    }
    const [a, b, d] = [x / r[0], y / r[1], z / r[2]];
    const k = sqrt(a * a + b * b + d * d);
    return k < 1e-6 ? -min(r[0], r[1], r[2]) : (k * (k - 1)) / hypot(a / r[0], b / r[1], d / r[2]);
  };
}
/** 太さの変わる棒。flatten で左右の厚みだけを変える */
export function rod(a: Vec3, b: Vec3, ra: number, rb: number, flatten = 1): Field {
  const [ux, uy, uz] = [(b[0] - a[0]) / flatten, b[1] - a[1], b[2] - a[2]];
  const l = ux * ux + uy * uy + uz * uz;
  const s = min(1, 0.4 + 0.6 * flatten);
  return (x, y, z) => {
    const [px, py, pz] = [(x - a[0]) / flatten, y - a[1], z - a[2]];
    const t = max(0, min(1, (px * ux + py * uy + pz * uz) / l));
    return (hypot(px - ux * t, py - uy * t, pz - uz * t) - ra - (rb - ra) * t) * s;
  };
}

export class Shape {
  private readonly blobs: Blob[] = [];
  /** 左右対称な形は、右半分だけを書く */
  readonly mirror: boolean;
  constructor(mirror = false) { this.mirror = mirror; }

  add(d: Field, bone: number, k: number, c: Vec3, r: number, cut = false): this {
    this.blobs.push({ d, bone, k, c, r, cut });
    return this;
  }
  rod(bone: number, a: Vec3, b: Vec3, ra: number, rb: number, k = 0.03, flatten = 1): this {
    const c: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    return this.add(rod(a, b, ra, rb, flatten), bone, k, c, hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2 + max(ra, rb));
  }
  ball(bone: number, c: Vec3, r: Vec3, k = 0.03, axes?: { x: Vec3; y: Vec3; z: Vec3 }): this {
    return this.add(ellipsoid(c, r, axes), bone, k, c, max(...r));
  }
  /** 削る */
  carve(d: Field, k: number, c: Vec3, r: number): this {
    return this.add(d, -1, k, c, r, true);
  }

  /** 形をすっぽり囲む箱 */
  box(): [Vec3, Vec3] {
    const lo: Vec3 = [9, 9, 9];
    const hi: Vec3 = [-9, -9, -9];
    for (const b of this.blobs) {
      if (b.cut) continue;
      for (const i of [0, 1, 2] as const) {
        lo[i] = min(lo[i], b.c[i] - b.r - 0.02);
        hi[i] = max(hi[i], b.c[i] + b.r + 0.02);
      }
    }
    return [lo, hi];
  }

  readonly at: Field = (sx, y, z) => {
    const x = this.mirror ? abs(sx) : sx;
    let d = 9;
    for (const b of this.blobs) {
      const away = hypot(x - b.c[0], y - b.c[1], z - b.c[2]) - b.r;
      // 遠くて影響しない塊は飛ばす
      if (b.cut ? away * 0.55 > b.k - d : away * 0.55 > d + b.k) continue;
      const v = b.d(x, y, z);
      d = b.cut ? -join(-d, v, b.k) : d > 8 ? v : join(d, v, b.k);
    }
    return d;
  };

  /** 点に近い塊の骨と、その距離 */
  near(x: number, y: number, z: number, out: Map<number, number>): void {
    out.clear();
    for (const b of this.blobs) {
      if (b.cut) continue;
      if (hypot(x - b.c[0], y - b.c[1], z - b.c[2]) - b.r > 0.16) continue;
      const v = b.d(x, y, z);
      const old = out.get(b.bone);
      if (old === undefined || v < old) out.set(b.bone, v);
    }
  }
}

const CORNERS = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]] as const;
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const;

export interface Surface { position: Float32Array; normal: Float32Array; index: Uint32Array }

/** 距離の場から面を起こす。表面の近くのます目だけを計算する */
export function polygonize(field: Field, lo: Vec3, hi: Vec3, cell: number, mirror = false): Surface {
  const B = 4;
  const size = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell / B) * B + 1);
  const [nx, ny, nz] = size;
  // 左右対称なら、x = 0 が格子の真ん中に来るようにそろえる
  const ox = mirror ? (-(nx - 1) / 2) * cell : lo[0];
  const id = (x: number, y: number, z: number) => x + nx * (y + ny * z);
  const grid = new Float32Array(nx * ny * nz).fill(NaN);
  const active: number[] = [];
  const span = B * cell;
  const sample = (x: number, y: number, z: number) => {
    const i = id(x, y, z);
    if (Number.isNaN(grid[i])) {
      const v = field(ox + x * cell, lo[1] + y * cell, lo[2] + z * cell) || 1e-7;
      grid[i] = v;
      if (mirror) grid[id(nx - 1 - x, y, z)] = v;
    }
  };
  for (let z = 0; z < nz - 1; z += B) for (let y = 0; y < ny - 1; y += B) for (let x = 0; x < nx - 1; x += B) {
    const d = field(ox + x * cell + span / 2, lo[1] + y * cell + span / 2, lo[2] + z * cell + span / 2);
    if (abs(d) > span * 1.35) continue;
    active.push(x, y, z);
    for (let k = 0; k <= B; k++) for (let j = 0; j <= B; j++) for (let i = 0; i <= B; i++) sample(x + i, y + j, z + k);
  }
  const vertexAt = new Int32Array(nx * ny * nz).fill(-1);
  const pos: number[] = [];
  const nor: number[] = [];
  const index: number[] = [];
  const v = new Float64Array(8);
  const e = cell * 0.35;
  for (let a = 0; a < active.length; a += 3) {
    for (let k = 0; k < B; k++) for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) {
      const [x, y, z] = [active[a] + i, active[a + 1] + j, active[a + 2] + k];
      let inside = 0;
      for (let c = 0; c < 8; c++) {
        v[c] = grid[id(x + CORNERS[c][0], y + CORNERS[c][1], z + CORNERS[c][2])];
        if (v[c] < 0) inside++;
      }
      if (inside === 0 || inside === 8) continue;
      let [sx, sy, sz, n] = [0, 0, 0, 0];
      for (const [p, q] of EDGES) {
        if (v[p] < 0 === v[q] < 0) continue;
        const t = v[p] / (v[p] - v[q]);
        sx += CORNERS[p][0] + (CORNERS[q][0] - CORNERS[p][0]) * t;
        sy += CORNERS[p][1] + (CORNERS[q][1] - CORNERS[p][1]) * t;
        sz += CORNERS[p][2] + (CORNERS[q][2] - CORNERS[p][2]) * t;
        n++;
      }
      let [px, py, pz] = [ox + (x + sx / n) * cell, lo[1] + (y + sy / n) * cell, lo[2] + (z + sz / n) * cell];
      const gx = field(px + e, py, pz) - field(px - e, py, pz);
      const gy = field(px, py + e, pz) - field(px, py - e, pz);
      const gz = field(px, py, pz + e) - field(px, py, pz - e);
      const g = hypot(gx, gy, gz) || 1;
      // 格子のでこぼこを、本当の表面へ寄せて消す
      const step = max(-cell * 0.6, min(cell * 0.6, (field(px, py, pz) * 2 * e) / g));
      px -= (gx / g) * step; py -= (gy / g) * step; pz -= (gz / g) * step;
      vertexAt[id(x, y, z)] = pos.length / 3;
      pos.push(px, py, pz);
      nor.push(gx / g, gy / g, gz / g);
    }
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) index.push(a, c, b, a, d, c); else index.push(a, b, c, a, c, d);
  };
  for (let a = 0; a < active.length; a += 3) {
    for (let k = 0; k < B; k++) for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) {
      const [x, y, z] = [active[a] + i, active[a + 1] + j, active[a + 2] + k];
      const here = grid[id(x, y, z)] < 0;
      const V = (dx: number, dy: number, dz: number) => vertexAt[id(x - dx, y - dy, z - dz)];
      if (y > 0 && z > 0 && here !== grid[id(x + 1, y, z)] < 0) quad(V(0, 1, 1), V(0, 0, 1), V(0, 0, 0), V(0, 1, 0), !here);
      if (x > 0 && z > 0 && here !== grid[id(x, y + 1, z)] < 0) quad(V(1, 0, 1), V(1, 0, 0), V(0, 0, 0), V(0, 0, 1), !here);
      if (x > 0 && y > 0 && here !== grid[id(x, y, z + 1)] < 0) quad(V(1, 1, 0), V(0, 1, 0), V(0, 0, 0), V(1, 0, 0), !here);
    }
  }
  return { position: new Float32Array(pos), normal: new Float32Array(nor), index: new Uint32Array(index) };
}

export type Paint = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => Vec3;
/** 骨ごとの、なじませる幅（m）。大きいほど、隣の骨との境目がゆるやかになる */
export type Softness = (bone: number) => number;

/** 面に、色と骨の重みを付ける */
export function skinned(surface: Surface, shape: Shape, soft: Softness, paint?: Paint, adjust?: (w: Map<number, number>, x: number, y: number, z: number) => void): THREE.BufferGeometry {
  const { position, normal, index } = surface;
  const n = position.length / 3;
  const color = paint ? new Float32Array(n * 3) : null;
  const bones = new Uint16Array(n * 4);
  const weights = new Float32Array(n * 4);
  const found = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const [x, y, z] = [position[i * 3], position[i * 3 + 1], position[i * 3 + 2]];
    shape.near(shape.mirror ? abs(x) : x, y, z, found);
    let best = 9;
    for (const d of found.values()) best = min(best, d);
    for (const [b, d] of found) found.set(b, exp(-(d - best) / soft(b)));
    adjust?.(found, x, y, z);
    const top = [...found].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = top.reduce((s, [, w]) => s + w, 0) || 1;
    top.forEach(([b, w], k) => { bones[i * 4 + k] = b; weights[i * 4 + k] = w / total; });
    if (color && paint) color.set(paint(x, y, z, normal[i * 3], normal[i * 3 + 1], normal[i * 3 + 2]), i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  if (color) g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}

export function rigid(surface: Surface, paint?: Paint): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(surface.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(surface.normal, 3));
  if (paint) {
    const { position: p, normal: q } = surface;
    const color = new Float32Array(p.length);
    for (let i = 0; i < p.length; i += 3) color.set(paint(p[i], p[i + 1], p[i + 2], q[i], q[i + 1], q[i + 2]), i);
    g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  }
  g.setIndex(new THREE.BufferAttribute(surface.index, 1));
  return g;
}
