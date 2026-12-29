/**
 * GNM Head から作った顔に、手作りの髪・眉・肌の色を付ける。
 * 形の出所と利用条件は faces/NOTICE.md。向きと単位は head.ts と同じ（顔は -z、目の高さが 0、m）。
 */
import * as THREE from 'three';
import type { Features } from '../players';
import type { FaceData } from './faces/load';
import { along, azimuth, bandY, grid, smooth, strandAt, weld } from './head';

const { abs, max, min, sin, cos, PI, hypot, exp } = Math;

/** 生え際の高さ。正面からの角度 0..π に対する値。額 → こめかみ → もみあげ → 耳の後ろ → えり足 */
const HAIRLINE: [number, number][] = [[0, 0.063], [0.5, 0.061], [0.8, 0.052], [1.05, 0.032], [1.3, 0.002], [1.5, -0.002], [1.68, 0.02], [1.95, 0.012], [2.3, -0.04], [PI, -0.056]];
const IRIS = '#4a3020';

export function gnmHeadGroup(data: FaceData, which: number, look: Features, band: string): THREE.Group {
  const g = new THREE.Group();
  const { kind, base, index } = data;
  const count = kind.length;
  const pos = data.faces[which].slice();
  // 首の切り口をすぼめて、首の筒の中へ隠す
  for (let i = 0; i < count; i++) {
    const [y, z] = [base[i * 3 + 1], base[i * 3 + 2]];
    const c = smooth(0.03, 0, y + 0.128 - 0.42 * max(0, z + 0.055)) * smooth(-0.045, -0.02, z);
    pos[i * 3] *= 1 - 0.3 * c;
    pos[i * 3 + 2] -= max(0, pos[i * 3 + 2] - 0.02) * 0.45 * c;
  }

  const skin = new THREE.Color(look.skin);
  const hair = new THREE.Color(look.hair);
  const fixed = [null, null, new THREE.Color('#e2dad0'), new THREE.Color(IRIS), new THREE.Color('#080605'), null];
  const color = new Float32Array(count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const [x, y, z] = [abs(base[i * 3]), base[i * 3 + 1], base[i * 3 + 2]];
    const own = fixed[kind[i]];
    if (own) c.copy(own);
    else {
      c.copy(skin);
      const front = smooth(-0.045, -0.07, z);
      const warm = front * (0.5 * exp(-((hypot(x - 0.042, y + 0.03) / 0.018) ** 2)) + 0.4 * exp(-((hypot(x, y + 0.036) / 0.012) ** 2)));
      c.g *= 1 - 0.12 * warm;
      c.b *= 1 - 0.13 * warm;
      if (kind[i] === 1) c.setRGB(c.r * 0.86, c.g * 0.64, c.b * 0.66);
      else if (kind[i] === 0) {
        const jaw = smooth(-0.036, -0.056, y + 0.25 * max(0, x - 0.03)) * smooth(0.012, -0.012, z) * smooth(-0.128, -0.1, y);
        c.lerp(hair, 0.4 * look.stubble * jaw);
        // 生え際の下の地肌
        c.lerp(hair, 0.5 * smooth(-0.012, 0.004, y - along(HAIRLINE, azimuth(x, z))));
      }
    }
    c.toArray(color, i * 3);
  }
  const face = new THREE.BufferGeometry();
  face.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  face.setAttribute('color', new THREE.BufferAttribute(color, 3));
  face.setIndex(new THREE.BufferAttribute(index, 1));
  face.computeVertexNormals();
  g.add(new THREE.Mesh(face, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56 })));

  const cap = hairCap(data, pos, face.attributes.normal, look);
  g.add(new THREE.Mesh(cap, new THREE.MeshStandardMaterial({ color: look.hair, vertexColors: true, roughness: 0.74, side: THREE.DoubleSide })));
  const plain = new THREE.MeshStandardMaterial({ color: look.hair, roughness: 0.74, side: THREE.DoubleSide });
  for (const s of [-1, 1]) g.add(new THREE.Mesh(browGeometry(data, pos, s), plain));
  if (look.style === 'tail') g.add(new THREE.Mesh(tailGeometry(pos), plain));
  if (look.style === 'bun') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.032, 20, 14), plain);
    bun.scale.set(1.05, 0.95, 0.85);
    bun.position.set(0, 0.07, backOf(pos, 0.07) + 0.018);
    g.add(bun);
  }
  if (look.headband) {
    g.add(new THREE.Mesh(bandGeometry(cap.attributes.position.array, pos), new THREE.MeshStandardMaterial({ color: band, roughness: 0.85, side: THREE.DoubleSide })));
  }
  return g;
}

/** 頭皮を外へ持ち上げた面。生え際では皮膚の下へ沈めて、境目を滑らかにする */
function hairCap(data: FaceData, pos: Float32Array, normal: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, look: Features): THREE.BufferGeometry {
  const { base, kind, index } = data;
  const out = new Float32Array(pos.length);
  const shade = new Float32Array(pos.length);
  const on = new Uint8Array(kind.length);
  const pulled = look.style === 'tail' || look.style === 'bun';
  for (let i = 0; i < kind.length; i++) {
    const [x, y, z] = [base[i * 3], base[i * 3 + 1], base[i * 3 + 2]];
    const over = y - along(HAIRLINE, azimuth(x, z));
    on[i] = kind[i] === 0 && over > -0.02 ? 1 : 0;
    const top = smooth(0.05, 0.1, y);
    const strand = strandAt(x, y, z);
    const thick = look.style === 'crop' ? 0.0035
      : pulled ? 0.005 + 0.004 * look.bulk * top + 0.0008 * strand
        : 0.005 + top * look.bulk * (0.007 + 0.004 * smooth(0.03, -0.06, z) + 0.004 * strand * sin(z * 90 + x * 40) ** 2) + 0.0012 * strand;
    const h = -0.004 + (thick + 0.004) * smooth(-0.014, 0.012, over);
    for (let k = 0; k < 3; k++) {
      out[i * 3 + k] = pos[i * 3 + k] + normal.getComponent(i, k) * h;
      shade[i * 3 + k] = 0.7 + 0.5 * strand ** 2 * smooth(0.02, 0.07, y);
    }
  }
  const faces: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    if (on[index[i]] && on[index[i + 1]] && on[index[i + 2]]) faces.push(index[i], index[i + 1], index[i + 2]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(out, 3));
  g.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

/** 眉。その顔の目の位置に合わせて、額の面に沿わせる */
function browGeometry({ kind, base }: FaceData, pos: Float32Array, side: number): THREE.BufferGeometry {
  let [ex, ey, n] = [0, 0, 0];
  const near: number[] = [];
  for (let i = 0; i < kind.length; i++) {
    const [x, y, z] = [base[i * 3] * side, base[i * 3 + 1], base[i * 3 + 2]];
    if (kind[i] === 2 && x > 0) { ex += pos[i * 3]; ey += pos[i * 3 + 1]; n++; }
    if (kind[i] === 0 && z < -0.03 && x > -0.004 && x < 0.066 && y > 0.004 && y < 0.045) near.push(i);
  }
  const [dx, dy] = [(ex / n) * side - 0.0315, ey / n];
  const depth = (x: number, y: number) => {
    let [sum, w] = [0, 0];
    for (const i of near) {
      const k = exp(-((pos[i * 3] - x) ** 2 + (pos[i * 3 + 1] - y) ** 2) / 5e-6);
      sum += k * pos[i * 3 + 2];
      w += k;
    }
    return sum / (w || 1);
  };
  return grid(16, 6, (r, c) => {
    const t = r / 16;
    const v = (c / 6) * 2 - 1;
    const x = side * (0.0125 + 0.0365 * t + dx);
    const w = 0.0038 * smooth(-0.35, 0.25, t) * (1 - 0.68 * smooth(0.5, 1, t));
    const y = 0.0195 + dy + 0.0045 * smooth(0, 0.7, t) - 0.0045 * smooth(0.62, 1, t) + side * v * w;
    return [x, y, depth(x, y) - 0.0016 * (1 - v * v) - 0.0002];
  });
}

/** その高さでの、頭のいちばん後ろの z */
function backOf(pos: Float32Array, y: number): number {
  let z = 0;
  for (let i = 0; i < pos.length; i += 3) if (abs(pos[i + 1] - y) < 0.008) z = max(z, pos[i + 2]);
  return z;
}

/** 後ろで束ねた髪 */
function tailGeometry(pos: Float32Array): THREE.BufferGeometry {
  const back = backOf(pos, 0.045);
  const line = new THREE.CatmullRomCurve3([[0.05, -0.008], [0.056, 0.022], [0.01, 0.046], [-0.07, 0.044], [-0.135, 0.032]].map(([y, z]) => new THREE.Vector3(0, y, back + z)));
  return grid(28, 14, (r, c) => {
    const t = r / 28;
    const a = (c / 14) * 2 * PI;
    const p = line.getPoint(t);
    const d = line.getTangent(t);
    // 根元は結び目で細く、先は細くまとまる
    const w = 0.023 * (0.42 + 0.58 * smooth(0.02, 0.3, t)) * (1 - 0.92 * smooth(0.55, 1, t) ** 1.5) * (1 + 0.06 * sin(a * 5 + t * 9));
    return [w * cos(a), p.y - d.z * w * 0.8 * sin(a), p.z + d.y * w * 0.8 * sin(a)];
  });
}

/** ヘッドバンド。髪の上から頭を一周する */
function bandGeometry(cap: ArrayLike<number>, pos: Float32Array): THREE.BufferGeometry {
  const steps = 72;
  const around = new Float32Array(steps);
  const spot = (x: number, z: number) => ((Math.round((Math.atan2(x, -(z - 0.01)) / (2 * PI)) * steps) % steps) + steps) % steps;
  for (const points of [cap, pos]) {
    for (let i = 0; i < points.length; i += 3) {
      const [x, y, z] = [points[i], points[i + 1], points[i + 2]];
      if (abs(y - bandY(azimuth(x, z))) < 0.012) around[spot(x, z)] = max(around[spot(x, z)], hypot(x, z - 0.01));
    }
  }
  const radius = (s: number) => {
    let sum = 0;
    for (let k = -2; k <= 2; k++) sum += around[(((s + k) % steps) + steps) % steps];
    return max(sum / 5, min(around[((s % steps) + steps) % steps], sum / 5 + 0.002));
  };
  const rows = 8;
  return weld(grid(rows, steps, (r, c) => {
    const s = c - steps / 2;
    const a = (s / steps) * 2 * PI;
    const v = (r / rows) * 2 - 1;
    const d = radius(s) + 0.0035 * (1 - v ** 6) + 0.0006;
    return [sin(a) * d, bandY(abs(a)) - v * 0.0125, 0.01 - cos(a) * d];
  }), rows, steps);
}
