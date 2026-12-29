/**
 * 選手の頭。頭蓋・頬骨・下顎・鼻などの塊をなめらかに溶け合わせた形を、一枚の面に起こす。
 * 比率は人体の一般的な目安による（頭の高さの真ん中が目、目から顎の真ん中が鼻の下、幅は目 5 つぶん）。
 * 実在の人物には似せていない。顔は -z、上は +y、単位は m。
 */
import * as THREE from 'three';
import type { Vec3 } from '../motion/types';

export interface HeadKit {
  skin: string; hair: string; band: string;
  /** 無精ひげの濃さ 0..1 */
  stubble: number;
}

const { abs, max, min, sqrt, hypot, sin, cos, exp, PI } = Math;
const clamp = (v: number) => max(0, min(1, v));
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const bell = (v: number, width: number) => exp(-((v / width) ** 2));

// --- 形 -------------------------------------------------------------------

function ellipsoid(x: number, y: number, z: number, c: Vec3, r: Vec3): number {
  const a = (x - c[0]) / r[0];
  const b = (y - c[1]) / r[1];
  const d = (z - c[2]) / r[2];
  const k = sqrt(a * a + b * b + d * d);
  return (k * (k - 1)) / (hypot(a / r[0], b / r[1], d / r[2]) || 1e-9);
}
/** 太さの変わる棒 */
function rod(x: number, y: number, z: number, a: Vec3, b: Vec3, ra: number, rb: number): number {
  const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const t = clamp(((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / (ux * ux + uy * uy + uz * uz));
  return hypot(x - a[0] - ux * t, y - a[1] - uy * t, z - a[2] - uz * t) - ra - (rb - ra) * t;
}
/** なめらかに足す・削る */
const join = (a: number, b: number, k: number) => {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - (h * h * k) / 4;
};
const carve = (a: number, b: number, k: number) => -join(-a, b, k);

const EYE: Vec3 = [0.0315, -0.001, -0.0718];

function shape(sx: number, y: number, z: number): number {
  const x = abs(sx);
  // 頭蓋: 上から見ると後ろが広い卵形
  let d = ellipsoid(x, y, z, [0, 0.028, 0.02], [0.0755, 0.081, 0.087]);
  d = join(d, ellipsoid(x, y, z, [0, 0.036, -0.026], [0.062, 0.058, 0.059]), 0.03);
  // 顔の土台
  d = join(d, ellipsoid(x, y, z, [0, -0.034, -0.026], [0.056, 0.064, 0.057]), 0.026);
  // 上顎: 鼻の両脇を頬へつなぐ
  d = join(d, ellipsoid(x, y, z, [0.017, -0.034, -0.062], [0.024, 0.026, 0.0215]), 0.02);
  // 下顎: 耳の下から角を通って顎先へ
  d = join(d, rod(x, y, z, [0.053, -0.012, 0.004], [0.0415, -0.064, -0.004], 0.013, 0.012), 0.024);
  d = join(d, rod(x, y, z, [0.0415, -0.064, -0.004], [0.0145, -0.0985, -0.059], 0.012, 0.012), 0.03);
  d = join(d, ellipsoid(x, y, z, [0, -0.0995, -0.0665], [0.021, 0.0145, 0.0165]), 0.014);
  // 頬骨と、その下の締まり
  d = join(d, ellipsoid(x, y, z, [0.0445, -0.019, -0.05], [0.0175, 0.0125, 0.022]), 0.03);
  d = carve(d, ellipsoid(x, y, z, [0.0745, -0.055, -0.056], [0.0165, 0.022, 0.024]), 0.03);
  // 口元
  d = join(d, ellipsoid(x, y, z, [0, -0.064, -0.061], [0.029, 0.026, 0.0245]), 0.018);
  // 眼窩と眉の骨
  d = carve(d, ellipsoid(x, y, z, [0.0315, -0.001, -0.0935], [0.0175, 0.0105, 0.0165]), 0.01);
  d = join(d, rod(x, y, z, [0.012, 0.0165, -0.079], [0.042, 0.019, -0.066], 0.0055, 0.005), 0.012);
  // 鼻: 鼻すじ・鼻先・小鼻
  d = join(d, rod(x, y, z, [0, 0.009, -0.081], [0, -0.031, -0.1015], 0.0052, 0.0068), 0.011);
  d = join(d, rod(x, y, z, [0.005, -0.002, -0.0755], [0.0095, -0.034, -0.0845], 0.0055, 0.0075), 0.009);
  d = join(d, ellipsoid(x, y, z, [0, -0.0345, -0.1], [0.008, 0.0066, 0.0085]), 0.007);
  d = join(d, ellipsoid(x, y, z, [0.0112, -0.0375, -0.089], [0.0058, 0.006, 0.0088]), 0.006);
  // 唇と、下唇の下のくぼみ
  d = join(d, rod(x, y, z, [0.004, -0.0605, -0.0855], [0.021, -0.0632, -0.0765], 0.0041, 0.0018), 0.005);
  d = join(d, rod(x, y, z, [0, -0.0695, -0.0845], [0.018, -0.0655, -0.0775], 0.0052, 0.002), 0.005);
  d = carve(d, rod(x, y, z, [0, -0.0645, -0.0915], [0.024, -0.0638, -0.0795], 0.0012, 0.0008), 0.003);
  return carve(d, ellipsoid(x, y, z, [0, -0.0835, -0.092], [0.017, 0.0055, 0.0085]), 0.01);
}

/** 点 o から向き d へ伸ばした線が、頭の表面を出る距離。外側から近づく */
function reach(o: Vec3, dx: number, dy: number, dz: number, from = 0.17): number {
  let t = from;
  for (let i = 0; i < 40; i++) {
    const v = shape(o[0] + dx * t, o[1] + dy * t, o[2] + dz * t);
    if (abs(v) < 0.0001) break;
    t -= v * 0.75;
  }
  return t;
}

/** 顔の正面から見た (x, y) の、表面の z */
const faceZ = (x: number, y: number) => -reach([x, y, 0], 0, 0, -1, 0.14);

// --- 面づくり ---------------------------------------------------------------

/** 格子の面。at(行, 列) が頂点。wrap は列の端どうしがつながること */
export function grid(rows: number, cols: number, at: (r: number, c: number) => Vec3, tint?: (p: Vec3) => Vec3): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const index: number[] = [];
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const p = at(r, c);
      pos.push(...p);
      if (tint) col.push(...tint(p));
      if (r < rows && c < cols) {
        const i = r * (cols + 1) + c;
        const j = i + cols + 1;
        index.push(i, i + 1, j, i + 1, j + 1, j);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (tint) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
/** 一周する面の、つなぎ目の法線をそろえる */
export function weld(g: THREE.BufferGeometry, rows: number, cols: number): THREE.BufferGeometry {
  const n = g.attributes.normal;
  for (let r = 0; r <= rows; r++) {
    const [a, b] = [r * (cols + 1), r * (cols + 1) + cols];
    const v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z);
    n.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}

/** 正面からの角度 0..π に対する値を、点の間をなめらかにつないで返す */
export function along(table: [number, number][], a: number): number {
  let i = 0;
  while (i < table.length - 2 && table[i + 1][0] < a) i++;
  const [p, q] = [table[i], table[i + 1]];
  return p[1] + (q[1] - p[1]) * smooth(p[0], q[0], a);
}
/** 生え際の高さ。額 → こめかみ → もみあげ → 耳の上 → えり足 */
const HAIRLINE: [number, number][] = [[0, 0.057], [0.55, 0.058], [0.85, 0.048], [1.12, 0.03], [1.3, -0.018], [1.5, -0.012], [1.62, 0.022], [1.95, 0.012], [2.25, -0.045], [PI, -0.058]];
export const azimuth = (x: number, z: number) => Math.atan2(abs(x), -(z - 0.01));
export const bandY = (a: number) => 0.054 - 0.02 * (1 - cos(a)) * 0.5;

const CENTER: Vec3 = [0, -0.04, -0.012];

/** 皮膚の頂点。形の計算が重いので、左右対称を使って半分だけ求め、選手どうしで使い回す */
const skinPoints = new Map<number, Vec3>();

function skinGeometry(stubble: number): THREE.BufferGeometry {
  const [rows, cols] = [110, 128];
  const point = (r: number, c: number): Vec3 => {
    const known = skinPoints.get(r * 1000 + c);
    if (known) return known;
    if (c > cols / 2) {
      const [x, y, z] = point(r, cols - c);
      return [-x, y, z];
    }
    // 顔の側と、目から顎までの高さに頂点を集める
    const u = (c / cols) * 2 - 1;
    const a = PI * (0.5 * u + 0.5 * u * u * u);
    const v = r / rows;
    const t = PI * (v + 0.055 * sin(2 * PI * v));
    const [dx, dy, dz] = [sin(t) * sin(a), cos(t), -sin(t) * cos(a)];
    const d = reach(CENTER, dx, dy, dz);
    const p: Vec3 = [CENTER[0] + dx * d, CENTER[1] + dy * d, CENTER[2] + dz * d];
    skinPoints.set(r * 1000 + c, p);
    return p;
  };
  const g = grid(rows, cols, point, ([x, y, z]) => {
    const ax = abs(x);
    const front = smooth(-0.045, -0.07, z);
    // 唇
    const corner = clamp(1 - (ax / 0.0235) ** 2);
    const lip = front * smooth(0, 0.0012, 0.0088 * sqrt(corner) - abs(y + 0.0655)) * smooth(0, 0.15, corner);
    // 頬・鼻先・耳のわずかな赤み
    const warm = front * (0.5 * bell(hypot(ax - 0.042, y + 0.03), 0.018) + 0.45 * bell(hypot(ax, y + 0.036), 0.012));
    // 口と顎のまわりのひげの影
    const jaw = smooth(-0.036, -0.056, y + 0.25 * max(0, ax - 0.03)) * smooth(0.012, -0.012, z) * smooth(-0.128, -0.1, y);
    const beard = stubble * jaw * (1 - lip);
    // 刈り上げの地肌
    const a = azimuth(x, z);
    const scalp = smooth(-0.008, 0.008, y - along(HAIRLINE, a));
    const dark = (1 - 0.5 * beard) * (1 - 0.55 * scalp);
    return [dark * (1 - 0.2 * lip), dark * (1 - 0.42 * lip - 0.12 * warm), dark * (1 - 0.4 * lip - 0.13 * warm) * (1 + 0.1 * beard)];
  });
  return weld(g, rows, cols);
}

/** 毛束の濃淡 0..1 */
export const strandAt = (x: number, y: number, z: number) => 0.5 + 0.5 * sin(x * 430 + 7 * sin(z * 46 + y * 30) + 3 * sin(x * 170 + z * 60));

function hairGeometry(): THREE.BufferGeometry {
  const [rows, cols] = [80, 144];
  const o: Vec3 = [0, 0.02, 0.01];
  return weld(grid(rows, cols, (r, c) => {
    const s = (c / cols) * 2 * PI - PI;
    const t = PI * 0.78 * (r / rows);
    const [dx, dy, dz] = [sin(t) * sin(s), cos(t), -sin(t) * cos(s)];
    const d = reach(o, dx, dy, dz);
    const [x, y, z] = [o[0] + dx * d, o[1] + dy * d, o[2] + dz * d];
    const a = azimuth(x, z);
    const edge = smooth(-0.004, 0.012, y - along(HAIRLINE, a));
    // 横と後ろは短く、上は前へ行くほど長く立ち上げる。毛束の筋は前から後ろへ流す
    const top = smooth(0.066, 0.1, y);
    const strand = strandAt(x, y, z);
    const tuft = (0.5 + 0.5 * sin(z * 120 + 2.5 * sin(x * 110))) * (0.5 + 0.5 * sin(x * 160 + 2 * sin(z * 70)));
    let h = 0.003 + 0.0045 * smooth(0.055, 0.08, y) * smooth(0.112, 0.085, y) + 0.0016 * strand * smooth(0.055, 0.075, y) + top * (0.005 + 0.0065 * smooth(0.03, -0.06, z) + 0.0035 * strand + 0.0075 * tuft);
    // ヘッドバンドが押さえている所は薄い
    h = min(h, 0.0028 + 0.6 * max(0, abs(y - bandY(a)) - 0.011));
    const k = d + h * edge - 0.004 * (1 - edge);
    return [o[0] + dx * k, o[1] + dy * k + 0.002 * top * strand, o[2] + dz * k];
  }, ([x, y, z]) => {
    const k = 0.62 + 0.75 * strandAt(x, y, z) ** 2 * smooth(0.05, 0.08, y);
    return [k, k, k];
  }), rows, cols);
}

function bandGeometry(): THREE.BufferGeometry {
  const [rows, cols] = [8, 72];
  return weld(grid(rows, cols, (r, c) => {
    const s = (c / cols) * 2 * PI - PI;
    const [dx, dz] = [sin(s), -cos(s)];
    const v = (r / rows) * 2 - 1;
    const y = bandY(abs(s)) - v * 0.0125;
    const d = reach([0, y, 0.01], dx, 0, dz) + 0.0045 * (1 - v ** 6) + 0.0012;
    return [dx * d, y, 0.01 + dz * d];
  }), rows, cols);
}

/** 眉。顔の表面に沿わせた、先の細い帯 */
function browGeometry(side: number): THREE.BufferGeometry {
  return grid(16, 6, (r, c) => {
    const t = r / 16;
    const v = (c / 6) * 2 - 1;
    const x = 0.0115 + 0.0365 * t;
    const y = 0.0175 + 0.0048 * smooth(0, 0.7, t) - 0.0042 * smooth(0.62, 1, t);
    const w = 0.0042 * smooth(-0.35, 0.25, t) * (1 - 0.68 * smooth(0.5, 1, t));
    const q = y + side * v * w;
    return [side * x, q, faceZ(x, q) - 0.0014 * (1 - v * v) - 0.0001];
  });
}

/** 耳。縁の盛り上がりと、内側のくぼみを付けた板 */
function earGeometry(side: number): THREE.BufferGeometry {
  const [rows, cols] = [14, 36];
  return grid(rows, cols, (r, c) => {
    const k = r / rows;
    const a = (c / cols) * 2 * PI * side;
    const [ca, sa] = [cos(a), sin(a)];
    // 上が広く、耳たぶへ細くなる輪郭
    const wide = 0.0175 * (1 + 0.24 * sa) * (ca < 0 ? 0.8 : 1);
    const [z, y] = [k * ca * wide, k * sa * 0.031];
    const hollow = bell(hypot((z + 0.001) / 0.0085, (y + 0.003) / 0.013), 1);
    const rim = bell(k - 0.84, 0.13) * (sa < -0.7 ? 0.4 : 1) * (ca < -0.3 ? 0.35 : 1);
    const out = 0.0045 + 0.0036 * rim - 0.0068 * hollow - 0.009 * smooth(0.88, 1, k);
    return [side * out, y, z];
  });
}

// --- 組み立て ---------------------------------------------------------------

/** 目のまぶた。左右の軸で回る球の一部なので、合わせ目が自然なアーモンド形になる */
function lune(radius: number, from: number, to: number): THREE.BufferGeometry {
  return grid(8, 20, (r, c) => {
    const e = from + ((to - from) * r) / 8;
    const t = (c / 20) * PI;
    return [radius * cos(t), radius * sin(t) * sin(e), -radius * sin(t) * cos(e)];
  });
}
/** 目の玉の上に載せる丸（虹彩・瞳・光） */
const disc = (radius: number, angle: number) => new THREE.SphereGeometry(radius, 24, 5, 0, PI * 2, 0, angle).rotateX(-PI / 2);

const shared = { hair: null as THREE.BufferGeometry | null, band: null as THREE.BufferGeometry | null };

export function headGroup(kit: HeadKit): THREE.Group {
  const g = new THREE.Group();
  const mat = (color: THREE.ColorRepresentation, roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  const skin = mat(kit.skin, 0.58);
  const hair = mat(kit.hair, 0.72);
  const put = (geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D = g) => {
    const m = new THREE.Mesh(geometry, material);
    parent.add(m);
    return m;
  };
  put(skinGeometry(kit.stubble), mat(kit.skin, 0.58, { vertexColors: true }));
  put((shared.hair ??= hairGeometry()), mat(kit.hair, 0.72, { vertexColors: true }));
  put((shared.band ??= bandGeometry()), mat(kit.band, 0.85, { side: THREE.DoubleSide }));

  const white = mat('#d9d2c8', 0.35);
  const iris = mat('#5a3a22', 0.2);
  const pupil = mat('#0b0807', 0.12);
  const lash = mat('#1a110d', 0.8);
  const glint = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(s * EYE[0], EYE[1], EYE[2]);
    // 目尻をわずかに上げ、顔の丸みに合わせて外へ向ける
    eye.rotation.set(0, -s * 0.13, s * 0.07);
    eye.scale.set(1.16, 1, 1);
    const ball = new THREE.Group();
    ball.rotation.y = s * 0.13;
    put(new THREE.SphereGeometry(0.0118, 24, 18), white, eye);
    put(disc(0.01195, 0.53), iris, ball);
    put(disc(0.01205, 0.24), pupil, ball);
    put(disc(0.01215, 0.07).rotateX(0.2).rotateY(-0.16), glint, ball);
    eye.add(ball);
    put(lune(0.0126, 0.32, 1.7), skin, eye);
    put(lune(0.0129, 0.25, 0.35), lash, eye);
    put(lune(0.0124, -1.7, -0.33), skin, eye);
    g.add(eye);
    put(browGeometry(s), hair);
    const ear = put(earGeometry(s), skin);
    ear.position.set(s * 0.0715, -0.012, 0.012);
    ear.scale.setScalar(0.92);
    ear.rotation.set(0.16, s * -0.42, s * -0.08);
  }
  return g;
}
