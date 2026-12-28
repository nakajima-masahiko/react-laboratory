/** 計算した骨の置き場所を、three.js の骨と描画物へ渡す */
import * as THREE from 'three';
import { add, cross, norm, scale, sub } from '../motion/vec';
import type { Frame, Vec3 } from '../motion/vec';

export const matrixOf = ({ o, x, y, z }: Frame, out = new THREE.Matrix4()): THREE.Matrix4 =>
  out.set(x[0], y[0], z[0], o[0], x[1], y[1], z[1], o[1], x[2], y[2], z[2], o[2], 0, 0, 0, 1);

/** 親子のない骨の束。どの骨も、毎コマ置き場所をそのまま受け取る */
export class Armature {
  readonly group = new THREE.Group();
  readonly skeleton: THREE.Skeleton;
  private readonly bones: THREE.Bone[];

  constructor(bind: Frame[]) {
    this.bones = bind.map((f) => {
      const b = new THREE.Bone();
      b.matrixAutoUpdate = false;
      matrixOf(f, b.matrix);
      this.group.add(b);
      return b;
    });
    this.skeleton = new THREE.Skeleton(this.bones, bind.map((f) => matrixOf(f).invert()));
  }

  skin(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.SkinnedMesh {
    const m = new THREE.SkinnedMesh(geometry, material);
    m.bind(this.skeleton, new THREE.Matrix4());
    m.frustumCulled = false;
    m.castShadow = true;
    m.receiveShadow = true;
    this.group.add(m);
    return m;
  }

  /** 骨に固定した物を付ける。形は骨の枠の中で作る */
  fix(bone: number, ...items: THREE.Object3D[]): void {
    this.bones[bone].add(...items);
    items.forEach(shadowed);
  }

  update(frames: Frame[]): void {
    frames.forEach((f, i) => {
      matrixOf(f, this.bones[i].matrix);
      this.bones[i].matrixWorldNeedsUpdate = true;
    });
  }
}

export function shadowed(o: THREE.Object3D): void {
  o.traverse((c) => {
    if (c instanceof THREE.Mesh) { c.castShadow = true; c.receiveShadow = true; }
  });
}

/** 中心線に沿って張る、平たい筒の束。たてがみ・尾・手綱に使う。頂点だけを毎コマ書き換える */
export class Strands {
  readonly mesh: THREE.Mesh;
  private readonly pos: THREE.BufferAttribute;
  private readonly nor: THREE.BufferAttribute;
  private readonly rows: number;
  private readonly around: number;

  constructor(count: number, rows: number, material: THREE.Material, tint?: (strand: number, row: number) => Vec3, around = 5) {
    this.rows = rows;
    this.around = around;
    const n = count * rows * around;
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.nor = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const index: number[] = [];
    const color = new Float32Array(n * 3).fill(1);
    for (let s = 0; s < count; s++) for (let r = 0; r < rows; r++) for (let a = 0; a < around; a++) {
      const i = (s * rows + r) * around + a;
      if (tint) color.set(tint(s, r / (rows - 1)), i * 3);
      if (r === rows - 1) continue;
      const j = (s * rows + r) * around + ((a + 1) % around);
      index.push(i, j, i + around, j, j + around, i + around);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.pos);
    g.setAttribute('normal', this.nor);
    g.setAttribute('color', new THREE.BufferAttribute(color, 3));
    g.setIndex(index);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  recolor(tint: (strand: number, row: number) => Vec3): void {
    const color = this.mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
    for (let i = 0; i < color.count; i++) {
      const r = Math.floor(i / this.around);
      color.setXYZ(i, ...tint(Math.floor(r / this.rows), (r % this.rows) / (this.rows - 1)));
    }
    color.needsUpdate = true;
  }

  /** wide は幅、thick は厚み。face は平たい面の向き */
  set(strand: number, line: Vec3[], face: Vec3, wide: (t: number) => number, thick: (t: number) => number): void {
    for (let r = 0; r < this.rows; r++) {
      const t = r / (this.rows - 1);
      const p = line[r];
      const d = norm(sub(line[Math.min(r + 1, this.rows - 1)], line[Math.max(r - 1, 0)]));
      const u = norm(cross(d, face));
      const v = cross(u, d);
      const [w, h] = [wide(t), thick(t)];
      for (let a = 0; a < this.around; a++) {
        const [c, s] = [Math.cos((a / this.around) * Math.PI * 2), Math.sin((a / this.around) * Math.PI * 2)];
        const i = (strand * this.rows + r) * this.around + a;
        this.pos.setXYZ(i, ...add(p, add(scale(u, c * w), scale(v, s * h))));
        this.nor.setXYZ(i, ...norm(add(scale(u, c * h), scale(v, s * w))));
      }
    }
  }
  commit(): void {
    this.pos.needsUpdate = true;
    this.nor.needsUpdate = true;
  }
}

/** 面の外側に沿う革ひも。平面の中で中心から外へ伸ばした線が、面を出る所をつなぐ */
export function strapAround(field: (x: number, y: number, z: number) => number, c: Vec3, u: Vec3, v: Vec3, half: number, lift: number, from = 0, to = Math.PI * 2, start = 0.5): THREE.BufferGeometry {
  const steps = 56;
  const w = norm(cross(u, v));
  const pos: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = from + ((to - from) * i) / steps;
    const d = add(scale(u, Math.cos(a)), scale(v, Math.sin(a)));
    [-half, half].forEach((s) => {
      const o = add(c, scale(w, s));
      let r = start;
      for (let k = 0; k < 50; k++) {
        const e = field(o[0] + d[0] * r, o[1] + d[1] * r, o[2] + d[2] * r);
        if (Math.abs(e) < 0.0004) break;
        r -= e * 0.8;
      }
      for (const h of [lift, -0.004]) pos.push(...add(o, scale(d, r + h)));
    });
    if (i === steps) continue;
    const k = i * 4;
    // 外の面と、両わきの厚み
    for (const [p, q] of [[0, 2], [1, 0], [2, 3]]) index.push(k + p, k + p + 4, k + q, k + q, k + p + 4, k + q + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

/** 世界（馬の枠）で作った形を、骨の枠の中の形に直す */
export const toBone = (g: THREE.BufferGeometry, bone: Frame): THREE.BufferGeometry => g.applyMatrix4(matrixOf(bone).invert());
