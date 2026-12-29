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
const hairlineAt = (look: Features, a: number) => along(HAIRLINE, a) + look.hairline * smooth(1.1, 0.6, a);

/** ひげの範囲の内側ほど大きい値 (m)。0 が縁 */
const CHEEK: [number, number][] = [[0, -0.079], [0.26, -0.076], [0.42, -0.058], [0.7, -0.046], [1.05, -0.03], [1.4, 0]];
function beardAt(kind: Features['beard'], x: number, y: number, z: number): number {
  const lip = 0.0062 - abs(y + 0.0525 + (x / 0.03) ** 2 * 0.007) - max(0, x - 0.027);
  const mustache = z < -0.05 ? lip : -1;
  if (kind === 'none') return -1;
  if (kind === 'mustache') return mustache;
  const jaw = min(along(CHEEK, azimuth(x, z)) - y, 0.012 - z, y + 0.128 - 0.42 * max(0, z + 0.055) - 0.006);
  if (kind === 'full') return max(mustache, jaw);
  // 顎ひげ。口の両脇を通って、口ひげとつなぐ
  const side = z < -0.05 ? min(0.0315 - x, x - 0.024, -0.05 - y, 0.01) : -1;
  return max(mustache, min(jaw, 0.0285 - x), side);
}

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
  const fixed = [null, null, new THREE.Color('#e2dad0'), new THREE.Color(look.iris), new THREE.Color('#080605'), null];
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
        if (look.style !== 'bald') c.lerp(hair, 0.5 * smooth(-0.012, 0.004, y - hairlineAt(look, azimuth(x, z))));
        c.lerp(hair, 0.55 * smooth(-0.004, 0.003, beardAt(look.beard, x, y, z)));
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

  const { normal } = face.attributes;
  const textured = new THREE.MeshStandardMaterial({ color: look.hair, vertexColors: true, roughness: 0.78, side: THREE.DoubleSide });
  const plain = new THREE.MeshStandardMaterial({ color: look.hair, roughness: 0.74, side: THREE.DoubleSide });
  let outline: ArrayLike<number> = pos;
  if (look.style !== 'bald') {
    const cap = shell(data, pos, normal, (x, y, z) => y - hairlineAt(look, azimuth(x, z)), 0.013, (x, y, z) => hairThickness(look, x, y, z));
    outline = cap.attributes.position.array;
    g.add(new THREE.Mesh(cap, textured));
  }
  if (look.beard !== 'none') {
    g.add(new THREE.Mesh(shell(data, pos, normal, (x, y, z) => beardAt(look.beard, x, y, z), 0.0035, (x, y, z) => 0.0032 + 0.002 * strandAt(x, y, z)), textured));
  }
  // 明るい髪の人も、眉は少し濃い
  const browMaterial = new THREE.MeshStandardMaterial({ color: new THREE.Color(look.hair).multiplyScalar(0.62), roughness: 0.8, side: THREE.DoubleSide });
  for (const s of [-1, 1]) g.add(new THREE.Mesh(browGeometry(data, pos, s, look.brow), browMaterial));
  if (look.style === 'tail') g.add(new THREE.Mesh(tailGeometry(pos), plain));
  if (look.style === 'bob') g.add(new THREE.Mesh(curtainGeometry(outline, -0.098, 0), plain));
  if (look.style === 'long') g.add(new THREE.Mesh(curtainGeometry(outline, -0.15, 0.004), plain));
  if (look.style === 'bun' || look.style === 'puff') {
    const puff = look.style === 'puff';
    const ball = new THREE.SphereGeometry(puff ? 0.058 : 0.032, puff ? 40 : 20, puff ? 28 : 14);
    const p = ball.attributes.position;
    if (puff) for (let i = 0; i < p.count; i++) {
      const k = 1 + 0.12 * (curlAt(p.getX(i), p.getY(i), p.getZ(i)) - 0.5);
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
    }
    ball.computeVertexNormals();
    const bun = new THREE.Mesh(ball, plain);
    const y = puff ? 0.088 : 0.07;
    bun.position.set(0, y, backOf(pos, y) + (puff ? 0.022 : 0.018));
    g.add(bun);
  }
  if (look.headband) {
    g.add(new THREE.Mesh(bandGeometry(outline, pos), new THREE.MeshStandardMaterial({ color: band, roughness: 0.85, side: THREE.DoubleSide })));
  }
  return g;
}

/** 巻き毛の凹凸 0..1 */
const curlAt = (x: number, y: number, z: number) => 0.5 + 0.5 * sin(x * 420 + 2 * sin(y * 190)) * sin(y * 400 + 2 * sin(z * 210)) * sin(z * 380 + 2 * sin(x * 170));

function hairThickness({ style }: Features, x: number, y: number, z: number): number {
  const top = smooth(0.05, 0.1, y);
  const strand = strandAt(x, y, z);
  switch (style) {
    case 'buzz': return 0.002;
    case 'swept': {
      // 片側で分けて、上を反対側へ流す
      const part = exp(-(((x - 0.032) / 0.006) ** 2)) * top;
      return 0.005 + top * (0.012 + 0.008 * smooth(0.03, -0.07, z) + 0.004 * strand) - 0.007 * part;
    }
    case 'straight': return 0.007 + 0.009 * top + 0.0025 * strand;
    case 'curly': return 0.008 + 0.012 * top + 0.011 * curlAt(x, y, z);
    case 'afro': return 0.017 + 0.021 * smooth(0, 0.09, y) + 0.006 * curlAt(x * 1.5, y * 1.5, z * 1.5);
    case 'bob':
    case 'long': return 0.007 + 0.006 * top + 0.001 * strand;
    default: return 0.005 + 0.003 * top + 0.0008 * strand;
  }
}

/** 皮膚を外へ持ち上げた面（髪とひげ）。縁では皮膚の下へ沈めて、境目を滑らかにする。over = 縁から内側への距離 */
function shell(
  { base, kind, index }: FaceData, pos: Float32Array, normal: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  over: (x: number, y: number, z: number) => number, soft: number, thick: (x: number, y: number, z: number) => number,
): THREE.BufferGeometry {
  const out = new Float32Array(pos.length);
  const shade = new Float32Array(pos.length);
  const on = new Uint8Array(kind.length);
  const sunk = soft * 0.3;
  for (let i = 0; i < kind.length; i++) {
    const [x, y, z] = [base[i * 3], base[i * 3 + 1], base[i * 3 + 2]];
    const inside = over(abs(x), y, z);
    on[i] = kind[i] === 0 && inside > -soft * 1.5 ? 1 : 0;
    const h = -sunk + (thick(x, y, z) + sunk) * smooth(-soft, soft, inside);
    // 前から後ろへ流れる細い筋
    const tone = 0.84 + 0.16 * sin(x * 620 + 2.2 * sin(z * 55) + 1.5 * sin(y * 70)) * smooth(0.0, 0.06, y);
    for (let k = 0; k < 3; k++) {
      out[i * 3 + k] = pos[i * 3 + k] + normal.getComponent(i, k) * h;
      shade[i * 3 + k] = tone;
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
function browGeometry({ kind, base }: FaceData, pos: Float32Array, side: number, thick: number): THREE.BufferGeometry {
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
    const w = 0.0036 * thick * smooth(-0.35, 0.25, t) * (1 - 0.68 * smooth(0.5, 1, t));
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

const STEPS = 72;
/** ある高さで頭を一周する輪の半径。中心は z = 0.01 */
function ringRadius(points: ArrayLike<number>[], heightAt: (a: number) => number): (step: number) => number {
  const around = new Float32Array(STEPS);
  const wrap = (s: number) => ((s % STEPS) + STEPS) % STEPS;
  for (const list of points) {
    for (let i = 0; i < list.length; i += 3) {
      const [x, y, z] = [list[i], list[i + 1], list[i + 2]];
      if (abs(y - heightAt(azimuth(x, z))) > 0.012) continue;
      const s = wrap(Math.round((Math.atan2(x, -(z - 0.01)) / (2 * PI)) * STEPS));
      around[s] = max(around[s], hypot(x, z - 0.01));
    }
  }
  return (s) => {
    let sum = 0;
    for (let k = -2; k <= 2; k++) sum += around[wrap(s + k)];
    return max(sum / 5, min(around[wrap(s)], sum / 5 + 0.002));
  };
}

/** 耳の前から後ろへ回って垂れる髪。wave = 毛先のうねり */
function curtainGeometry(cap: ArrayLike<number>, end: number, wave: number): THREE.BufferGeometry {
  const radius = ringRadius([cap], () => 0.034);
  const [rows, cols] = [24, 60];
  return grid(rows, cols, (r, c) => {
    const t = r / rows;
    const a = 1.12 + (c / cols) * (2 * PI - 2.24);
    const back = 0.5 - 0.5 * cos(a);
    const s = (a / (2 * PI)) * STEPS;
    const base = radius(Math.floor(s)) * (1 - (s % 1)) + radius(Math.floor(s) + 1) * (s % 1);
    // 首の方へ少し入り、毛先でまとまる
    const fall = smooth(0.25, 1, t);
    // 耳を覆う分だけ外へふくらませる
    const ear = 0.014 * exp(-(((min(a, 2 * PI - a) - 1.6) / 0.42) ** 2)) * smooth(0, 0.2, t) * smooth(0.95, 0.5, t);
    const d = base + ear + 0.003 * sin(t * PI) + 0.0012 * sin(a * 34) - fall * (0.006 + 0.022 * back) + wave * sin(t * 13 + a * 5);
    const y = 0.036 + (end - 0.036) * t + 0.012 * (1 - back) * t;
    return [sin(a) * d, y, 0.01 - cos(a) * d];
  });
}

/** ヘッドバンド。髪の上から頭を一周する */
function bandGeometry(cap: ArrayLike<number>, pos: Float32Array): THREE.BufferGeometry {
  const radius = ringRadius([cap, pos], bandY);
  const rows = 8;
  return weld(grid(rows, STEPS, (r, c) => {
    const s = c - STEPS / 2;
    const a = (s / STEPS) * 2 * PI;
    const v = (r / rows) * 2 - 1;
    const d = radius(s) + 0.0035 * (1 - v ** 6) + 0.0006;
    return [sin(a) * d, bandY(abs(a)) - v * 0.0125, 0.01 - cos(a) * d];
  }), rows, STEPS);
}
