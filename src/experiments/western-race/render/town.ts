/** 町の大通り。正面だけ背の高い木造の店、板張りの歩道、ゴールの横断幕 */
import * as THREE from 'three';
import { LENGTH } from '../race/course';
import type { Solids } from './solids';

/** 店の正面と、歩道の端の、道の中央からの距離 */
const FRONT = 8.4;
export const WALK = 6.1;
/** 歩道の高さ */
export const WALK_TALL = 0.24;

interface Shop { name: string; long: number; tall: number; wall: string; trim: string; storeys: 1 | 2; style: 'false' | 'step' | 'gable' | 'brick' }
const LEFT: Shop[] = [
  { name: 'LIVERY STABLE', long: 12, tall: 7.4, wall: '#8c4a33', trim: '#d9c4a0', storeys: 1, style: 'gable' },
  { name: 'BLACKSMITH', long: 8, tall: 4.6, wall: '#7a6552', trim: '#4a382a', storeys: 1, style: 'false' },
  { name: 'GENERAL STORE', long: 11, tall: 6.4, wall: '#b98d55', trim: '#5b3522', storeys: 1, style: 'step' },
  { name: 'HOTEL', long: 13, tall: 8.6, wall: '#c9b28a', trim: '#6b3f2b', storeys: 2, style: 'false' },
  { name: 'BARBER', long: 7, tall: 4.9, wall: '#86999a', trim: '#e2d3b4', storeys: 1, style: 'step' },
  { name: 'SALOON', long: 13, tall: 8.4, wall: '#a65a3a', trim: '#ead9b5', storeys: 2, style: 'step' },
  { name: 'TELEGRAPH', long: 8, tall: 5, wall: '#a79a78', trim: '#4f3a29', storeys: 1, style: 'false' },
  { name: 'BANK', long: 11, tall: 7.2, wall: '#a5614a', trim: '#dccba8', storeys: 2, style: 'brick' },
];
const RIGHT: Shop[] = [
  { name: 'FEED & GRAIN', long: 12, tall: 6.6, wall: '#a8875c', trim: '#58402c', storeys: 1, style: 'gable' },
  { name: 'SADDLERY', long: 9, tall: 5.2, wall: '#6f7f6a', trim: '#e0d0ad', storeys: 1, style: 'step' },
  { name: 'ASSAY OFFICE', long: 8, tall: 5, wall: '#b57f58', trim: '#4b2e20', storeys: 1, style: 'false' },
  { name: 'PALACE THEATRE', long: 14, tall: 8.8, wall: '#8d5b58', trim: '#ecd9ac', storeys: 2, style: 'step' },
  { name: 'BAKERY', long: 7, tall: 4.8, wall: '#cbb48b', trim: '#7b4630', storeys: 1, style: 'false' },
  { name: 'SHERIFF', long: 9, tall: 5.2, wall: '#92745a', trim: '#3f2d22', storeys: 1, style: 'brick' },
  { name: 'DRY GOODS', long: 11, tall: 7.6, wall: '#7f8f99', trim: '#e6d8b8', storeys: 2, style: 'false' },
  { name: 'STAGE LINE', long: 11, tall: 6, wall: '#b2703f', trim: '#4a2e1e', storeys: 1, style: 'step' },
];
/** ゴールの判定台の看板 */
const JUDGES = 'JUDGES';
const NAMES = [...LEFT, ...RIGHT].map((s) => s.name).concat(JUDGES);

/** 看板の文字を 1 枚の絵にまとめる */
export function signTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const g = c.getContext('2d');
  if (g) {
    const h = c.height / NAMES.length;
    NAMES.forEach((name, i) => {
      const dark = i % 3 !== 1;
      g.fillStyle = dark ? '#3a241a' : '#e4d2a8';
      g.fillRect(0, i * h, 1024, h);
      g.strokeStyle = dark ? '#d8b878' : '#5a3322';
      g.lineWidth = 3;
      g.strokeRect(8, i * h + 5, 1008, h - 10);
      g.fillStyle = dark ? '#ecd3a0' : '#4a2618';
      g.font = `bold ${h * 0.66}px "Rockwell", "Roboto Slab", Georgia, serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(name, 512, (i + 0.54) * h, 940);
    });
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** 看板 1 枚。side が 1 なら右側の店 */
function sign(name: string, side: number, x: number, y: number, z: number, long: number, tall: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(long, tall);
  const i = NAMES.indexOf(name);
  const uv = g.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (i + 1 - uv.getY(k)) / NAMES.length);
  g.rotateY((-Math.PI / 2) * side);
  g.translate(x, y, z);
  return g;
}

function shop(s: Solids, b: Shop, side: number, x0: number, signs: THREE.BufferGeometry[]): void {
  const z = -(x0 + b.long / 2);
  const deep = 9;
  const X = (d: number) => side * d; // 道の中央からの距離
  const body = b.style === 'gable' ? b.tall * 0.62 : b.tall * 0.8;
  const long = b.long - 0.5;
  s.box(X(FRONT + deep / 2), 0, z, deep, body, long, b.wall);
  // 正面の飾り壁
  if (b.style === 'gable') {
    s.gable(X(FRONT + deep / 2), body, z, deep, long, b.tall, '#5d4334', b.wall, 'x');
    s.box(X(FRONT + 0.02), 0.2, z, 0.1, body * 0.8, 3.4, '#4b2d20');
    for (const k of [-1, 1]) s.beam([X(FRONT - 0.06), 0.3, z + k * 1.6], [X(FRONT - 0.06), body * 0.8, z - k * 1.6], 0.14, b.trim);
  } else {
    s.box(X(FRONT + 0.12), body - 0.3, z, 0.26, b.tall - body + 0.3, long, b.wall);
    if (b.style === 'step') s.box(X(FRONT + 0.12), b.tall, z, 0.26, 0.8, long * 0.5, b.wall);
    const top = b.tall + (b.style === 'step' ? 0.8 : 0);
    s.box(X(FRONT + 0.05), top, z, 0.5, 0.16, b.style === 'step' ? long * 0.5 + 0.2 : long + 0.2, b.trim);
    if (b.style === 'step') for (const k of [-1, 1]) s.box(X(FRONT + 0.05), b.tall, z + k * long * 0.376, 0.5, 0.14, long * 0.25, b.trim);
    if (b.style === 'brick') for (const k of [-1, 0, 1]) s.box(X(FRONT - 0.03), 0, z + k * (long / 2 - 0.25), 0.16, b.tall, 0.5, b.trim);
  }
  // 戸と窓。夕日を映す窓と、暗い窓がある
  const window = (w: number, y: number, h: number, dz: number, lit: boolean) => {
    s.box(X(FRONT - 0.02), y - 0.1, z + dz, 0.12, h + 0.2, w + 0.24, b.trim);
    s.box(X(FRONT - 0.06), y, z + dz, 0.12, h, w, lit ? '#ffce86' : '#2c2523');
    s.box(X(FRONT - 0.1), y, z + dz, 0.1, h, 0.07, b.trim);
    s.box(X(FRONT - 0.1), y + h / 2, z + dz, 0.1, 0.07, w, b.trim);
  };
  if (b.style !== 'gable') {
    s.box(X(FRONT - 0.02), 0.25, z, 0.14, 2.45, 1.5, b.trim);
    s.box(X(FRONT - 0.07), 0.25, z, 0.12, 2.25, 1.2, '#3b241a');
    for (const k of [-1, 1]) window(1.5, 1.0, 1.45, k * long * 0.29, (x0 + k) % 3 < 1.6);
  }
  if (b.storeys === 2) for (const k of [-1.5, -0.5, 0.5, 1.5]) window(0.95, 4.35, 1.5, k * long * 0.235, Math.floor(x0 + k * 2) % 3 === 0);

  // 歩道とひさし
  s.box(X((FRONT + WALK) / 2), 0, z, FRONT - WALK, WALK_TALL, b.long, '#9b7a55');
  const roof = b.storeys === 2 ? 3.35 : 3.0;
  if (b.style !== 'gable') {
    const [i, o] = [X(FRONT), X(WALK + 0.05)];
    const [n, f] = [z + long / 2, z - long / 2];
    const up = side > 0 ? [[o, n], [i, n], [i, f], [o, f]] : [[i, n], [o, n], [o, f], [i, f]];
    const p = up.map(([px, pz]): [number, number, number] => [px, px === i ? roof + 0.35 : roof, pz]);
    s.quad(p[0], p[1], p[2], p[3], '#75513a');
    s.quad(p[3], p[2], p[1], p[0], '#75513a', 0.55);
    s.box(o, roof - 0.16, z, 0.12, 0.18, long, b.trim);
    const posts = Math.max(2, Math.round(long / 3.4));
    for (let k = 0; k <= posts; k++) s.box(X(WALK + 0.12), 0.24, z + (k / posts - 0.5) * (long - 0.2), 0.14, roof - 0.35, 0.14, b.trim);
  }
  if (b.storeys === 2) {
    // 二階の手すり
    for (const h of [0.5, 0.95]) s.box(X(WALK + 0.1), roof + h, z, 0.07, 0.07, long, b.trim);
    for (let k = 0; k <= 10; k++) s.box(X(WALK + 0.1), roof, z + (k / 10 - 0.5) * long, 0.06, 1, 0.06, b.trim);
  }
  const at = b.style === 'gable' ? body * 0.92 : b.storeys === 2 ? b.tall - 0.95 : b.tall - 0.75;
  signs.push(sign(b.name, side, X(FRONT - (b.style === 'gable' ? 0.12 : 0.03)), at, z, Math.min(long * 0.78, 7.5), Math.min(1, long * 0.1)));
  // 道の両方から読める、突き出し看板はつけず、馬をつなぐ横木と樽を置く
  if (b.style !== 'gable' && x0 % 2 < 1.2) {
    for (const k of [-1.3, 1.3]) s.box(X(WALK - 0.22), 0, z + long * 0.28 + k, 0.11, 1.05, 0.11, '#6b4a32');
    s.box(X(WALK - 0.22), 0.92, z + long * 0.28, 0.1, 0.1, 3, '#7c573b');
  }
  for (let k = 0; k < 2; k++) {
    const bz = z - long * 0.36 + k * 0.75;
    s.box(X(FRONT - 0.5), 0.24, bz, 0.52, 0.8, 0.52, k ? '#7d5a3c' : '#8b4d33');
    s.box(X(FRONT - 0.5), 0.45, bz, 0.56, 0.07, 0.56, '#3d2f28');
  }
}

export const TOWN_FROM = 598;
export interface Lot { shop: Shop; side: -1 | 1; from: number }
/** どの店が、どちら側のどこから始まるか */
export function shops(): Lot[] {
  const lots: Lot[] = [];
  for (const [side, list] of [[-1, LEFT], [1, RIGHT]] as const) {
    let x = TOWN_FROM + (side > 0 ? 5 : 0);
    // 店の並びは、2 回目から左右の店を交互に選び、ゴールの先まで続ける
    for (let i = 0; x < LENGTH + 105; i++) {
      const shop = i < list.length ? list[i] : (i % 2 === 0 ? LEFT : RIGHT)[(i * 3 + (side > 0 ? 1 : 4)) % list.length];
      // ゴールのわきは空き地にして、判定台と見物人を置く
      if (x < LENGTH + 6 && x + shop.long > LENGTH - 3) x = LENGTH + 6;
      lots.push({ shop, side, from: x });
      x += shop.long + 0.4;
    }
  }
  return lots;
}
/** 町並み。chunk には、どこからどこまでの建物かを添えて渡す */
export function buildTown(chunk: (from: number, to: number, fill: (s: Solids, signs: THREE.BufferGeometry[]) => void) => void): void {
  for (const lot of shops()) chunk(lot.from, lot.from + lot.shop.long, (s, signs) => shop(s, lot.shop, lot.side, lot.from, signs));
  chunk(LENGTH, LENGTH + 5, judgeStand);
  chunk(LENGTH + 135, LENGTH + 160, church);
}

/** 判定人の足もと。コースの右への位置、高さ、コースに沿った距離 */
export const STAND = { x: -7.25, y: 1.3, s: LENGTH + 2.6 } as const;
/** 旗飾りのついた、木の判定台 */
function judgeStand(s: Solids, signs: THREE.BufferGeometry[]): void {
  const { x, y } = STAND;
  const z = -STAND.s;
  const [w, d] = [2.1, 2.4];
  s.box(x, y - 0.12, z, w, 0.12, d, '#a9835a');
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    s.box(x + a * (w / 2 - 0.08), 0, z + b * (d / 2 - 0.08), 0.14, y - 0.12, 0.14, '#6b4a32');
    // 正面の右前だけは、判定人が見えるように柱を立てない
    if (a < 0) s.box(x + a * (w / 2 - 0.08), y, z + b * (d / 2 - 0.08), 0.1, 2.5, 0.1, '#7b5638');
  }
  s.beam([x - w / 2 + 0.08, y + 2.45, z - d / 2], [x - w / 2 + 0.08, y + 2.45, z + d / 2], 0.1, '#7b5638');
  for (const h of [0.45, 0.85]) {
    s.box(x - w / 2 + 0.08, y + h, z, 0.06, 0.07, d, '#8a6442');
    for (const b of [-1, 1]) s.box(x, y + h, z + b * (d / 2 - 0.08), w, 0.07, 0.06, '#8a6442');
  }
  // 台の正面の布飾り
  const X = x + w / 2 + 0.02;
  const cloth = ['#a5352a', '#efe0bf', '#3d5468'];
  for (let k = 0; k < 9; k++) {
    const [a, b] = [z + d / 2 - (k / 9) * d, z + d / 2 - ((k + 1) / 9) * d];
    const hem = y - (k % 3 === 1 ? 0.66 : 0.54);
    s.quad([X, hem, a], [X, hem, b], [X, y - 0.02, b], [X, y - 0.02, a], cloth[k % 3]);
  }
  // 段
  for (let k = 0; k < 4; k++) s.box(x - w / 2 - 0.2 - 0.26 * k, 0, z, 0.28, y - 0.28 - 0.28 * k, 0.9, '#8a6442');
  signs.push(sign(JUDGES, -1, x - w / 2 + 0.16, y + 2.28, z, 2.1, 0.42));
}

function church(s: Solids): void {
  const [x, z] = [-17, -(LENGTH + 148)];
  const white = '#d8cbb4';
  s.box(x, 0, z, 9, 5, 15, white);
  s.gable(x, 5, z, 9, 15, 9, '#5a4a42', white);
  s.box(x, 0, z + 8.4, 3.4, 10.5, 3.4, white);
  s.box(x, 8, z + 10.15, 1.5, 1.7, 0.1, '#3a2c26');
  s.gable(x, 10.5, z + 8.4, 3.4, 3.4, 15.5, '#5a4a42', '#5a4a42');
  s.box(x, 0, z + 10.15, 1.7, 2.7, 0.12, '#5b3626');
}

/** ゴールの横断幕 */
export function finishBanner(): { frame: (s: Solids) => void; cloth: THREE.Mesh } {
  const frame = (s: Solids) => {
    for (const side of [-1, 1]) {
      s.box(side * 5.95, 0, -LENGTH, 0.24, 6, 0.24, '#7b5638');
      s.box(side * 5.95, 5.9, -LENGTH, 0.42, 0.24, 0.42, '#d9b26b');
      s.beam([side * 5.95, 0, -LENGTH + 1.6], [side * 5.95, 3.2, -LENGTH], 0.12, '#6b4a32');
    }
    s.box(0, 5.62, -LENGTH, 11.8, 0.1, 0.1, '#6b4a32');
  };
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#efe0bf';
    g.fillRect(0, 0, 1024, 128);
    g.fillStyle = '#a5352a';
    g.fillRect(0, 0, 1024, 13);
    g.fillRect(0, 115, 1024, 13);
    g.font = 'bold 84px "Rockwell", "Roboto Slab", Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('★  FINISH  ★', 512, 68, 900);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const plane = new THREE.PlaneGeometry(11.3, 1.35, 24, 3);
  const p = plane.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = p.getX(i) / 5.65;
    p.setY(i, p.getY(i) - 0.16 * (1 - k * k));
    p.setZ(i, 0.09 * Math.sin(k * 9));
  }
  plane.computeVertexNormals();
  // 逆光でも読めるように、布は少し光を通す
  const cloth = new THREE.Mesh(plane, new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.38, roughness: 0.95 }));
  // 裏からも読めるように、もう 1 枚を背中合わせに張る
  const back = new THREE.Mesh(plane, cloth.material);
  back.rotation.y = Math.PI;
  back.position.z = -0.03;
  cloth.add(back);
  cloth.position.set(0, 4.95, -LENGTH);
  return { frame, cloth };
}
